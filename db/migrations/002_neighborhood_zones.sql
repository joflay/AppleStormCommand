CREATE TABLE IF NOT EXISTS __SCHEMA__.neighborhood_zones (
  id uuid PRIMARY KEY,
  storm_event_id uuid NOT NULL REFERENCES __SCHEMA__.storm_events(id) ON DELETE CASCADE,
  name text NOT NULL,
  vertices jsonb NOT NULL,
  accent_color text NOT NULL DEFAULT '#c8342e',
  active boolean NOT NULL DEFAULT true,
  sort_order integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (storm_event_id, name),
  CHECK (jsonb_typeof(vertices) = 'array'),
  CHECK (jsonb_array_length(vertices) BETWEEN 3 AND 24)
);

CREATE INDEX IF NOT EXISTS neighborhood_zones_active_event
  ON __SCHEMA__.neighborhood_zones (storm_event_id, sort_order)
  WHERE active;

INSERT INTO __SCHEMA__.neighborhood_zones (
  id,
  storm_event_id,
  name,
  vertices,
  accent_color,
  active,
  sort_order
)
SELECT
  md5(event.id::text || ':neighborhood-zone:' || zone.name)::uuid,
  event.id,
  zone.name,
  jsonb_build_array(
    jsonb_build_object(
      'latitude', zone.center_latitude + 0.009,
      'longitude', zone.center_longitude - 0.004
    ),
    jsonb_build_object(
      'latitude', zone.center_latitude + 0.006,
      'longitude', zone.center_longitude + 0.009
    ),
    jsonb_build_object(
      'latitude', zone.center_latitude - 0.002,
      'longitude', zone.center_longitude + 0.012
    ),
    jsonb_build_object(
      'latitude', zone.center_latitude - 0.009,
      'longitude', zone.center_longitude + 0.005
    ),
    jsonb_build_object(
      'latitude', zone.center_latitude - 0.007,
      'longitude', zone.center_longitude - 0.009
    ),
    jsonb_build_object(
      'latitude', zone.center_latitude + 0.002,
      'longitude', zone.center_longitude - 0.012
    )
  ),
  '#c8342e',
  true,
  zone.sort_order
FROM __SCHEMA__.storm_events AS event
CROSS JOIN (
  VALUES
    ('Shadow Creek', 29.5767::double precision, -95.4072::double precision, 0),
    ('Silverlake', 29.5728::double precision, -95.3655::double precision, 1),
    ('Southdown', 29.5517::double precision, -95.3498::double precision, 2),
    ('Old Townsite', 29.5635::double precision, -95.2861::double precision, 3),
    ('Green Tee', 29.5760::double precision, -95.2382::double precision, 4)
) AS zone(name, center_latitude, center_longitude, sort_order)
WHERE event.status = 'active'
ON CONFLICT (storm_event_id, name) DO NOTHING;
