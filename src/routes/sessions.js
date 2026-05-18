import { Router } from 'express';
import { queryRead, queryWrite } from '../db/pool.js';

const router = Router();

router.post('/', async (req, res, next) => {
  try {
    const { tenant_id, user_id, started_at, ended_at, device, ip_hash } = req.body;
    if (!tenant_id || !user_id) return res.status(400).json({ error: 'tenant_id and user_id are required' });

    const result = await queryWrite(
      `INSERT INTO sessions (tenant_id, user_id, started_at, ended_at, device, ip_hash)
       VALUES ($1, $2, COALESCE($3::timestamptz, NOW()), $4, $5, $6)
       RETURNING *`,
      [tenant_id, user_id, started_at || null, ended_at || null, device || null, ip_hash || null]
    );
    res.status(201).json(result.rows[0]);
  } catch (error) {
    next(error);
  }
});

router.get('/user/:userId', async (req, res, next) => {
  try {
    const { tenant_id, days = 30 } = req.query;
    if (!tenant_id) return res.status(400).json({ error: 'tenant_id query parameter is required' });

    const result = await queryRead(
      `SELECT * FROM sessions
       WHERE tenant_id = $1 AND user_id = $2 AND started_at >= NOW() - ($3::int * INTERVAL '1 day')
       ORDER BY started_at DESC
       LIMIT 200`,
      [tenant_id, req.params.userId, days]
    );
    res.json(result.rows);
  } catch (error) {
    next(error);
  }
});

export default router;
