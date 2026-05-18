# GROWTH-ANALYSIS.md

## Move 1 — Growth Scenario

TrackFlow receives traffic from 50,000 users. Each user generates 200 events per day.

**Daily events calculation**

50,000 users × 200 events per user per day = **10,000,000 events per day**

Assumptions used for projections:

- Events table grows directly from event ingestion: 10,000,000 rows/day.
- Sessions table assumes 5 sessions per user per day: 50,000 × 5 = 250,000 rows/day.
- Feature usage table stores daily aggregate rows. Assuming 100 tracked features per tenant per day: 100 rows/day for the demo tenant.
- Month = 30 days for arithmetic consistency.
- Year = 365 days.

## Row Count Projections

| Table | Daily Growth | 12 Months / 365 Days | 24 Months / 730 Days | 36 Months / 1095 Days |
|---|---:|---:|---:|---:|
| events | 10,000,000/day | 3,650,000,000 | 7,300,000,000 | 10,950,000,000 |
| sessions | 250,000/day | 91,250,000 | 182,500,000 | 273,750,000 |
| feature_usage_daily | 100/day | 36,500 | 73,000 | 109,500 |

## Queries That Break First

### 1. events table

**File:** `src/routes/analytics.js`  
**Route:** `GET /analytics/dashboard`  
**Query:**

```sql
SELECT event_name, COUNT(*)::bigint AS total
FROM events
WHERE tenant_id = $1
  AND created_at >= NOW() - ($2::int * INTERVAL '1 day')
GROUP BY event_name
ORDER BY total DESC
LIMIT 20;
```

**Why it breaks:** Without partitioning and a composite `(tenant_id, created_at)` index, this query scans a very large hot events table every dashboard load. At 10 million new rows per day, a 30-day dashboard touches up to 300 million event rows.

### 2. sessions table

**File:** `src/routes/sessions.js`  
**Route:** `GET /sessions/user/:userId`  
**Query:**

```sql
SELECT * FROM sessions
WHERE tenant_id = $1
  AND user_id = $2
  AND started_at >= NOW() - ($3::int * INTERVAL '1 day')
ORDER BY started_at DESC
LIMIT 200;
```

**Why it breaks:** Without a composite `(tenant_id, user_id, started_at)` index, the database must scan a growing sessions table and sort matching records. At 91.25 million rows after 12 months, this becomes expensive.

### 3. feature_usage_daily table

**File:** `src/routes/features.js`  
**Route:** `GET /features/usage`  
**Query:**

```sql
SELECT feature_key, SUM(usage_count)::bigint AS total_usage
FROM feature_usage_daily
WHERE tenant_id = $1
  AND usage_date >= CURRENT_DATE - $2::int
GROUP BY feature_key
ORDER BY total_usage DESC;
```

**Why it breaks:** This table is smaller because it is aggregated, but it still needs `(tenant_id, usage_date)` indexing to avoid scanning historical aggregate rows for every dashboard query.

## Move 2 — Scalability Risks

### Risk 1 — Dashboard event aggregation scans too much data

- **Table:** events
- **Query:** dashboard event count grouped by event_name
- **Unacceptable threshold:** 50,000,000+ rows
- **Mechanism:** Sequential scan or large index scan over an unpartitioned table. Without date partitions, even time-window queries must search a huge physical table.
- **Fix:** Monthly range partitioning on `created_at` plus `(tenant_id, created_at DESC)` and `(tenant_id, event_name, created_at DESC)` indexes.

### Risk 2 — User event history becomes slow

- **Table:** events
- **Query:** `GET /events/user/:userId`
- **Unacceptable threshold:** 100,000,000+ rows
- **Mechanism:** Missing composite index on `(tenant_id, user_id, created_at)` causes full scans or inefficient filtering when reading recent activity for a single user.
- **Fix:** Add `(tenant_id, user_id, created_at DESC)` index and date partition pruning.

### Risk 3 — Active user count is expensive

- **Table:** events
- **Query:** `COUNT(DISTINCT user_id)` in `GET /analytics/dashboard`
- **Unacceptable threshold:** 300,000,000 rows for a 30-day window
- **Mechanism:** Distinct aggregation requires scanning many event rows and building a hash/sort set of unique users.
- **Fix:** Route read load to replica, restrict by tenant/date, prune partitions, and consider future daily active user rollup tables.

### Risk 4 — Session lookups degrade as sessions grow

- **Table:** sessions
- **Query:** `GET /sessions/user/:userId`
- **Unacceptable threshold:** 50,000,000+ rows
- **Mechanism:** Missing composite index leads to scan plus sort on `started_at`.
- **Fix:** Add `(tenant_id, user_id, started_at DESC)` index.

### Risk 5 — Primary database overloaded by mixed reads and writes

- **Tables:** events, sessions, feature_usage_daily
- **Queries:** all SELECT-heavy analytics routes plus INSERT-heavy ingestion routes
- **Unacceptable threshold:** when event ingestion reaches sustained 10,000,000 inserts/day and dashboards run frequently
- **Mechanism:** A single database handles writes, reads, aggregations, and sorting. Long reads compete with inserts for CPU, memory, and I/O.
- **Fix:** Route SELECT queries through `REPLICA_DB_URL`; keep INSERT/UPDATE/DELETE on `PRIMARY_DB_URL`.
