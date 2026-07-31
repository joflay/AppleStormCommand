ALTER TABLE __SCHEMA__.inspector_zone_assignments
  ADD COLUMN IF NOT EXISTS is_primary boolean NOT NULL DEFAULT false;

UPDATE __SCHEMA__.inspector_zone_assignments
SET is_primary = false;

WITH ranked_coverage AS (
  SELECT
    coverage.inspector_id,
    coverage.neighborhood_zone_id,
    row_number() OVER (
      PARTITION BY coverage.neighborhood_zone_id
      ORDER BY coverage.created_at, coverage.inspector_id
    ) AS ownership_rank
  FROM __SCHEMA__.inspector_zone_assignments AS coverage
  INNER JOIN __SCHEMA__.inspectors AS inspector
    ON inspector.id = coverage.inspector_id
   AND inspector.active = true
  INNER JOIN __SCHEMA__.neighborhood_zones AS zone
    ON zone.id = coverage.neighborhood_zone_id
   AND zone.active = true
)
UPDATE __SCHEMA__.inspector_zone_assignments AS coverage
SET is_primary = true
FROM ranked_coverage
WHERE ranked_coverage.inspector_id = coverage.inspector_id
  AND ranked_coverage.neighborhood_zone_id =
    coverage.neighborhood_zone_id
  AND ranked_coverage.ownership_rank = 1;

CREATE UNIQUE INDEX IF NOT EXISTS inspector_zone_one_primary_owner
  ON __SCHEMA__.inspector_zone_assignments (neighborhood_zone_id)
  WHERE is_primary = true;

CREATE INDEX IF NOT EXISTS inspector_zone_primary_by_inspector
  ON __SCHEMA__.inspector_zone_assignments (
    inspector_id,
    neighborhood_zone_id
  )
  WHERE is_primary = true;
