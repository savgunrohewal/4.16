DROP TABLE IF EXISTS events_archive CASCADE;
DROP TABLE IF EXISTS events CASCADE;
DROP TABLE IF EXISTS feature_usage_daily CASCADE;
DROP TABLE IF EXISTS sessions CASCADE;
DROP TABLE IF EXISTS app_users CASCADE;
DROP TABLE IF EXISTS tenants CASCADE;

CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE TABLE tenants (
  tenant_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  plan TEXT NOT NULL DEFAULT 'free',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE app_users (
  user_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES tenants(tenant_id) ON DELETE CASCADE,
  external_user_id TEXT NOT NULL,
  email TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (tenant_id, external_user_id)
);

CREATE TABLE sessions (
  session_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES tenants(tenant_id) ON DELETE CASCADE,
  user_id UUID NOT NULL,
  started_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  ended_at TIMESTAMPTZ,
  device TEXT,
  ip_hash TEXT,
  FOREIGN KEY (tenant_id, user_id) REFERENCES app_users(tenant_id, user_id) ON DELETE CASCADE
);

-- Largest write-heavy table: partitioned by created_at so time-window analytics can prune old partitions.
-- Largest write-heavy table: partitioned by created_at so time-window analytics can prune old partitions.
-- Largest write-heavy table: partitioned by created_at so time-window analytics can prune old partitions.
-- Largest write-heavy table: partitioned by created_at so time-window analytics can prune old partitions.

CREATE TABLE events (
  event_id UUID DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES tenants(tenant_id) ON DELETE CASCADE,
  user_id UUID NOT NULL,
  session_id UUID,
  event_name TEXT NOT NULL,
  feature_key TEXT,
  properties JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (event_id, created_at),
  FOREIGN KEY (tenant_id, user_id) REFERENCES app_users(tenant_id, user_id) ON DELETE CASCADE
) PARTITION BY RANGE (created_at);

CREATE TABLE events_2026_05 PARTITION OF events
  FOR VALUES FROM ('2026-05-01') TO ('2026-06-01');

CREATE TABLE events_2026_06 PARTITION OF events
  FOR VALUES FROM ('2026-06-01') TO ('2026-07-01');

CREATE TABLE events_2026_07 PARTITION OF events
  FOR VALUES FROM ('2026-07-01') TO ('2026-08-01');

CREATE TABLE events_default PARTITION OF events DEFAULT;

CREATE TABLE events_archive (
  event_id UUID NOT NULL,
  tenant_id UUID NOT NULL,
  user_id UUID NOT NULL,
  session_id UUID,
  event_name TEXT NOT NULL,
  feature_key TEXT,
  properties JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL,
  archived_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (event_id, created_at)
);

CREATE TABLE feature_usage_daily (
  tenant_id UUID NOT NULL REFERENCES tenants(tenant_id) ON DELETE CASCADE,
  feature_key TEXT NOT NULL,
  usage_date DATE NOT NULL DEFAULT CURRENT_DATE,
  usage_count BIGINT NOT NULL DEFAULT 0,
  PRIMARY KEY (tenant_id, feature_key, usage_date)
);

CREATE INDEX idx_app_users_tenant_created ON app_users (tenant_id, created_at DESC);
CREATE INDEX idx_sessions_tenant_user_started ON sessions (tenant_id, user_id, started_at DESC);
CREATE INDEX idx_sessions_tenant_started ON sessions (tenant_id, started_at DESC);

CREATE INDEX idx_events_tenant_created ON events (tenant_id, created_at DESC);
CREATE INDEX idx_events_tenant_user_created ON events (tenant_id, user_id, created_at DESC);
CREATE INDEX idx_events_tenant_event_created ON events (tenant_id, event_name, created_at DESC);
CREATE INDEX idx_events_tenant_feature_created ON events (tenant_id, feature_key, created_at DESC);

CREATE INDEX idx_events_archive_tenant_created ON events_archive (tenant_id, created_at DESC);
CREATE INDEX idx_feature_usage_tenant_date ON feature_usage_daily (tenant_id, usage_date DESC);

INSERT INTO tenants (tenant_id, name, plan)
VALUES ('00000000-0000-0000-0000-000000000001', 'Demo Tenant', 'pro');

INSERT INTO app_users (user_id, tenant_id, external_user_id, email)
VALUES
('10000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000001', 'user_001', 'user001@example.com'),
('10000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-000000000001', 'user_002', 'user002@example.com');
