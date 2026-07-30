ALTER TABLE __SCHEMA__.storm_requests
  DROP COLUMN IF EXISTS safety_hold_status,
  DROP COLUMN IF EXISTS safety_cleared_at,
  DROP COLUMN IF EXISTS safety_cleared_by;
