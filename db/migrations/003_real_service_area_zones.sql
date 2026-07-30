UPDATE __SCHEMA__.storm_events
SET
  name = 'Pearland–Manvel Hail Surge',
  market_name = 'Pearland–Manvel Storm Response Zone',
  center_longitude = -95.32
WHERE status = 'active';

DELETE FROM __SCHEMA__.neighborhood_zones AS zone
USING __SCHEMA__.storm_events AS event
WHERE zone.storm_event_id = event.id
  AND event.status = 'active'
  AND lower(zone.name) IN (
    'shadow creek',
    'silverlake',
    'old townsite'
  );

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
  zone.vertices,
  '#c8342e',
  true,
  zone.sort_order
FROM __SCHEMA__.storm_events AS event
CROSS JOIN (
  VALUES
    (
      'Southdown',
      jsonb_build_array(
        jsonb_build_object('latitude', 29.5805, 'longitude', -95.3839),
        jsonb_build_object('latitude', 29.5805, 'longitude', -95.359),
        jsonb_build_object('latitude', 29.574, 'longitude', -95.3578),
        jsonb_build_object('latitude', 29.5687, 'longitude', -95.364),
        jsonb_build_object('latitude', 29.5685, 'longitude', -95.3839)
      ),
      0
    ),
    (
      'Green Tee',
      jsonb_build_array(
        jsonb_build_object('latitude', 29.5758, 'longitude', -95.241),
        jsonb_build_object('latitude', 29.5756, 'longitude', -95.229),
        jsonb_build_object('latitude', 29.568, 'longitude', -95.221),
        jsonb_build_object('latitude', 29.557, 'longitude', -95.221),
        jsonb_build_object('latitude', 29.554, 'longitude', -95.238),
        jsonb_build_object('latitude', 29.555, 'longitude', -95.247),
        jsonb_build_object('latitude', 29.568, 'longitude', -95.247)
      ),
      1
    ),
    (
      'Pearland Town Center',
      jsonb_build_array(
        jsonb_build_object('latitude', 29.5615, 'longitude', -95.403),
        jsonb_build_object('latitude', 29.5615, 'longitude', -95.388),
        jsonb_build_object('latitude', 29.5585, 'longitude', -95.3835),
        jsonb_build_object('latitude', 29.551, 'longitude', -95.3835),
        jsonb_build_object('latitude', 29.5505, 'longitude', -95.395),
        jsonb_build_object('latitude', 29.5525, 'longitude', -95.403)
      ),
      2
    ),
    (
      'Pomona',
      jsonb_build_array(
        jsonb_build_object('latitude', 29.536, 'longitude', -95.417),
        jsonb_build_object('latitude', 29.536, 'longitude', -95.387),
        jsonb_build_object('latitude', 29.511, 'longitude', -95.387),
        jsonb_build_object('latitude', 29.511, 'longitude', -95.417)
      ),
      3
    )
) AS zone(name, vertices, sort_order)
WHERE event.status = 'active'
ON CONFLICT (storm_event_id, name) DO UPDATE
SET
  vertices = EXCLUDED.vertices,
  accent_color = EXCLUDED.accent_color,
  active = true,
  sort_order = EXCLUDED.sort_order,
  updated_at = now();
