ALTER TABLE __SCHEMA__.storm_requests
  ADD COLUMN IF NOT EXISTS availability_preference text NOT NULL DEFAULT 'custom';

ALTER TABLE __SCHEMA__.storm_requests
  DROP CONSTRAINT IF EXISTS storm_requests_availability_preference_check;

ALTER TABLE __SCHEMA__.storm_requests
  ADD CONSTRAINT storm_requests_availability_preference_check
  CHECK (availability_preference IN ('custom', 'next_available'));
