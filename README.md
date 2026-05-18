# TrackFlow Scale Design

TrackFlow is a Node.js + PostgreSQL event-tracking and analytics API redesigned for scale using:

- PostgreSQL range partitioning on the `events` table
- 90-day hot data retention with archive migration SQL
- Read replica routing for SELECT queries
- Composite indexes for tenant and time-window queries
- Growth analysis and architecture documentation

## Tech Stack

- Node.js
- Express.js
- PostgreSQL
- pg
- dotenv

## Project Structure

```txt
trackflow-scale-design/
├── src/
│   ├── db/pool.js
│   ├── routes/events.js
│   ├── routes/sessions.js
│   ├── routes/features.js
│   ├── routes/analytics.js
│   └── server.js
├── sql/
│   ├── schema.sql
│   ├── archive-events.sql
│   └── create-next-partitions.sql
├── GROWTH-ANALYSIS.md
├── SCALE-PLAN.md
├── package.json
├── .env.example
└── README.md
```

## Setup

```bash
npm install
cp .env.example .env
```

Create a PostgreSQL database named `trackflow`, then run:

```bash
npm run db:schema
npm start
```

For local testing, `PRIMARY_DB_URL` and `REPLICA_DB_URL` can point to the same database.

## Environment Variables

```env
PORT=3000
PRIMARY_DB_URL=postgres://postgres:postgres@localhost:5432/trackflow
REPLICA_DB_URL=postgres://postgres:postgres@localhost:5432/trackflow
```

## API Endpoints

### Health

```http
GET /
```

### Events

```http
POST /events
GET /events/user/:userId?tenant_id=<tenant_id>&days=30
GET /events/count?tenant_id=<tenant_id>&event_name=click&days=30
```

### Sessions

```http
POST /sessions
GET /sessions/user/:userId?tenant_id=<tenant_id>&days=30
```

### Feature Usage

```http
POST /features/usage
GET /features/usage?tenant_id=<tenant_id>&days=30
```

### Analytics

```http
GET /analytics/dashboard?tenant_id=<tenant_id>&days=30
```

## Example Event Request

```bash
curl -X POST http://localhost:3000/events \
  -H "Content-Type: application/json" \
  -d '{
    "tenant_id":"00000000-0000-0000-0000-000000000001",
    "user_id":"10000000-0000-0000-0000-000000000001",
    "event_name":"button_clicked",
    "feature_key":"checkout",
    "properties":{"button":"pay_now"}
  }'
```

## Archive Job

Run manually:

```bash
npm run db:archive
```

Recommended production schedule: nightly cron job.

## Live Deployment

Add your deployed Render or Railway URL here:

```txt
Live URL: <your-live-url>
```

## Pull Request Title

```txt
feat: TrackFlow scale architecture — partitioning + archiving + read replica plan
```

## Suggested Commit Message

```bash
git add .
git commit -m "feat: scale design — table partitioning, archive strategy, read replica routing"
git push origin refactor/scale-design
```
