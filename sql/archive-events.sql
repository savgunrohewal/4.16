BEGIN;

INSERT INTO events_archive (
  event_id, tenant_id, user_id, session_id, event_name, feature_key, properties, created_at
)
SELECT event_id, tenant_id, user_id, session_id, event_name, feature_key, properties, created_at
FROM events
WHERE created_at < NOW() - INTERVAL '90 days'
ON CONFLICT (event_id, created_at) DO NOTHING;

DELETE FROM events
WHERE created_at < NOW() - INTERVAL '90 days';

COMMIT;
