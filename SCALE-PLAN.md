# SCALE-PLAN.md

## 1. Growth Projections

TrackFlow adds 10,000,000 event rows per day.

| Table | 12 Months | 24 Months | 36 Months | First Query to Break |
|---|---:|---:|---:|---|
| events | 3,650,000,000 | 7,300,000,000 | 10,950,000,000 | `GET /analytics/dashboard` event aggregation |
| sessions | 91,250,000 | 182,500,000 | 273,750,000 | `GET /sessions/user/:userId` recent sessions |
| feature_usage_daily | 36,500 | 73,000 | 109,500 | `GET /features/usage` historical feature totals |

The events table is the largest and highest-risk table because every user action creates a new row. The dashboard query breaks first because it aggregates recent events and runs repeatedly for analytics views.

## 2. Three-Strategy Summary

### Strategy A — Partitioning

The `events` table is range partitioned by `created_at` with monthly partitions.

**Why date is the partition key:** Most analytics queries filter by recent time windows such as last 7, 30, or 90 days. Date partitioning allows PostgreSQL to prune old partitions and scan only the partitions relevant to the requested window.

**Why not user_id:** User-based partitions would scatter time-window dashboard queries across many partitions. TrackFlow analytics are time-based first and user-specific second.

**Why monthly, not yearly:** Yearly partitions would still hold billions of rows. Daily partitions create too many partitions to manage. Monthly partitions balance pruning efficiency and operational simplicity.

**Effect on common queries:**

1. `GET /analytics/dashboard` scans only recent monthly partitions instead of the entire events table.
2. `GET /events/user/:userId` uses partition pruning by `created_at` and the `(tenant_id, user_id, created_at)` index.
3. `GET /events/count` uses partition pruning plus `(tenant_id, event_name, created_at)` index when event_name is provided.

### Strategy B — Archiving

Raw events older than 90 days are cold data. They are moved into `events_archive` using `sql/archive-events.sql`.

**Archive query:**

```sql
INSERT INTO events_archive (...)
SELECT ... FROM events
WHERE created_at < NOW() - INTERVAL '90 days'
ON CONFLICT (event_id, created_at) DO NOTHING;

DELETE FROM events
WHERE created_at < NOW() - INTERVAL '90 days';
```

**Trigger schedule:** Run nightly through cron, Render cron job, Railway scheduled job, GitHub Actions, or a managed scheduler.

**Queryable compliance data:** Archived rows remain queryable through `events_archive`. Compliance reports can query archive tables directly without slowing hot analytics paths.

**Expected hot table reduction:** Without archiving, 12 months = 3.65 billion event rows. With 90-day hot retention, hot events ≈ 90 × 10,000,000 = 900,000,000 rows. This removes about 2.75 billion rows from the hot table after one year.

### Strategy C — Read Replica Routing

The database layer exposes two functions:

- `queryWrite()` uses `PRIMARY_DB_URL`
- `queryRead()` uses `REPLICA_DB_URL`

Read-only routes use the replica. Write routes use the primary.

**Read routes:**

- `GET /events/user/:userId`
- `GET /events/count`
- `GET /sessions/user/:userId`
- `GET /features/usage`
- `GET /analytics/dashboard`

**Write routes:**

- `POST /events`
- `POST /sessions`
- `POST /features/usage`

The dashboard generates the most read load because it performs multiple aggregations over recent event data. Moving it to a replica reduces CPU and I/O pressure on the primary database so ingestion writes remain fast.

## 3. Implementation Order

### First — Add indexes and partitioning

This directly addresses the largest table and the queries that will fail first. The events table grows by 10 million rows per day, so partition pruning is the most urgent structural change.

### Second — Add archiving

Once partitioning exists, old data can be moved out safely. Archiving reduces hot-table size and keeps recent analytics fast.

### Third — Add read replica routing

Replica routing protects the primary under read load. It is most useful after query shape and table size are already controlled.

## 4. Trade-offs and Risks

### Partitioning risk

Partitioning adds operational complexity. If future partitions are not created, inserts can fall into the default partition or fail depending on configuration.

**Mitigation:** Maintain a scheduled monthly partition creation job and monitor rows entering the default partition.

### Archiving risk

Archive jobs can create stale analytics if product teams later expect dashboards to include older than 90 days of raw events.

**Mitigation:** Keep dashboard defaults at 30/90 days and create separate compliance endpoints for `events_archive`.

### Read replica risk

Replicas can lag behind the primary. A user may write an event and not see it instantly in analytics.

**Mitigation:** Use primary reads for read-after-write flows if needed. Analytics can tolerate small lag because dashboards are aggregate views.
