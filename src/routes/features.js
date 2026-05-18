import { Router } from 'express';
import { queryRead, queryWrite } from '../db/pool.js';

const router = Router();

router.post('/usage', async (req, res, next) => {
  try {
    const { tenant_id, feature_key, usage_date, usage_count = 1 } = req.body;
    if (!tenant_id || !feature_key) return res.status(400).json({ error: 'tenant_id and feature_key are required' });

    const result = await queryWrite(
      `INSERT INTO feature_usage_daily (tenant_id, feature_key, usage_date, usage_count)
       VALUES ($1, $2, COALESCE($3::date, CURRENT_DATE), $4)
       ON CONFLICT (tenant_id, feature_key, usage_date)
       DO UPDATE SET usage_count = feature_usage_daily.usage_count + EXCLUDED.usage_count
       RETURNING *`,
      [tenant_id, feature_key, usage_date || null, usage_count]
    );
    res.status(201).json(result.rows[0]);
  } catch (error) {
    next(error);
  }
});

router.get('/usage', async (req, res, next) => {
  try {
    const { tenant_id, days = 30 } = req.query;
    if (!tenant_id) return res.status(400).json({ error: 'tenant_id query parameter is required' });

    const result = await queryRead(
      `SELECT feature_key, SUM(usage_count)::bigint AS total_usage
       FROM feature_usage_daily
       WHERE tenant_id = $1 AND usage_date >= CURRENT_DATE - $2::int
       GROUP BY feature_key
       ORDER BY total_usage DESC`,
      [tenant_id, days]
    );
    res.json(result.rows);
  } catch (error) {
    next(error);
  }
});

export default router;
