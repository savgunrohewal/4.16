import { Router } from 'express';
import { queryRead } from '../db/pool.js';

const router = Router();

router.get('/dashboard', async (req, res, next) => {
  try {
    const { tenant_id, days = 30 } = req.query;
    if (!tenant_id) return res.status(400).json({ error: 'tenant_id query parameter is required' });

    const [eventTotals, activeUsers, featureUsage] = await Promise.all([
      queryRead(
        `SELECT event_name, COUNT(*)::bigint AS total
         FROM events
         WHERE tenant_id = $1 AND created_at >= NOW() - ($2::int * INTERVAL '1 day')
         GROUP BY event_name
         ORDER BY total DESC
         LIMIT 20`,
        [tenant_id, days]
      ),
      queryRead(
        `SELECT COUNT(DISTINCT user_id)::bigint AS active_users
         FROM events
         WHERE tenant_id = $1 AND created_at >= NOW() - ($2::int * INTERVAL '1 day')`,
        [tenant_id, days]
      ),
      queryRead(
        `SELECT feature_key, SUM(usage_count)::bigint AS total_usage
         FROM feature_usage_daily
         WHERE tenant_id = $1 AND usage_date >= CURRENT_DATE - $2::int
         GROUP BY feature_key
         ORDER BY total_usage DESC
         LIMIT 10`,
        [tenant_id, days]
      )
    ]);

    res.json({
      event_totals: eventTotals.rows,
      active_users: activeUsers.rows[0].active_users,
      feature_usage: featureUsage.rows
    });
  } catch (error) {
    next(error);
  }
});

export default router;
