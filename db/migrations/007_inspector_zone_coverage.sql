CREATE TABLE IF NOT EXISTS __SCHEMA__.inspector_zone_assignments (
  inspector_id uuid NOT NULL
    REFERENCES __SCHEMA__.inspectors(id) ON DELETE CASCADE,
  neighborhood_zone_id uuid NOT NULL
    REFERENCES __SCHEMA__.neighborhood_zones(id) ON DELETE CASCADE,
  assigned_by text NOT NULL DEFAULT 'Storm Manager',
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (inspector_id, neighborhood_zone_id)
);

CREATE INDEX IF NOT EXISTS inspector_zone_assignments_by_zone
  ON __SCHEMA__.inspector_zone_assignments (neighborhood_zone_id, inspector_id);

INSERT INTO __SCHEMA__.inspector_zone_assignments (
  inspector_id,
  neighborhood_zone_id,
  assigned_by
)
SELECT
  inspector.id,
  zone.id,
  'Demo Manager'
FROM (
  VALUES
    ('Jordan Lee', 'Southdown'),
    ('Maya Rodriguez', 'Green Tee'),
    ('Devon Brooks', 'Pearland Town Center'),
    ('Avery Patel', 'Pomona')
) AS coverage(inspector_name, zone_name)
INNER JOIN __SCHEMA__.inspectors AS inspector
  ON inspector.full_name = coverage.inspector_name
 AND inspector.active = true
INNER JOIN __SCHEMA__.neighborhood_zones AS zone
  ON zone.name = coverage.zone_name
 AND zone.active = true
INNER JOIN __SCHEMA__.storm_events AS event
  ON event.id = zone.storm_event_id
 AND event.status = 'active'
ON CONFLICT (inspector_id, neighborhood_zone_id) DO NOTHING;
