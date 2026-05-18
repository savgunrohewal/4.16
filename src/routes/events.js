import { Router } from 'express';
import { queryRead, queryWrite } from '../db/pool.js';

const router = Router();

router.post('/', async (req, res, next) => {
  try {
    const { tenant_id, user_id, session_id, event_name, feature_key, properties = {}, created_at } = req.body;
    if (!tenant_id || !user_id || !event_name) {
      return res.status(400).json({ error: 'tenant_id, user_id and event_name are required' });
    }

    const result = await queryWrite(
      `INSERT INTO events (tenant_id, user_id, session_id, event_name, feature_key, properties, created_at)
       VALUES ($1, $2, $3, $4, $5, $6, COALESCE($7::timestamptz, NOW()))
       RETURNING event_id, tenant_id, user_id, session_id, event_name, feature_key, properties, created_at`,
      [tenant_id, user_id, session_id || null, event_name, feature_key || null, properties, created_at || null]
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
      `SELECT event_id, tenant_id, user_id, session_id, event_name, feature_key, properties, created_at
       FROM events
       WHERE tenant_id = $1
         AND user_id = $2
         AND created_at >= NOW() - ($3::int * INTERVAL '1 day')
       ORDER BY created_at DESC
       LIMIT 500`,
      [tenant_id, req.params.userId, days]
    );

    res.json(result.rows);
  } catch (error) {
    next(error);
  }
});

router.get('/count', async (req, res, next) => {
  try {
    const { tenant_id, event_name, days = 30 } = req.query;
    if (!tenant_id) return res.status(400).json({ error: 'tenant_id query parameter is required' });

    const result = await queryRead(
      `SELECT COUNT(*)::bigint AS total
       FROM events
       WHERE tenant_id = $1
         AND ($2::text IS NULL OR event_name = $2)
         AND created_at >= NOW() - ($3::int * INTERVAL '1 day')`,
      [tenant_id, event_name || null, days]
    );

    res.json(result.rows[0]);
  } catch (error) {
    next(error);
  }
});

export default router;
