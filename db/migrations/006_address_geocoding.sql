CREATE TABLE IF NOT EXISTS __SCHEMA__.address_geocoding_cache (
  cache_key text PRIMARY KEY,
  provider text NOT NULL CHECK (provider = 'nominatim'),
  query_payload jsonb NOT NULL,
  response_payload jsonb NOT NULL,
  fetched_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL,
  CHECK (jsonb_typeof(query_payload) = 'object'),
  CHECK (jsonb_typeof(response_payload) = 'array'),
  CHECK (expires_at > fetched_at)
);

CREATE INDEX IF NOT EXISTS address_geocoding_cache_expiration
  ON __SCHEMA__.address_geocoding_cache (expires_at);

CREATE TABLE IF NOT EXISTS __SCHEMA__.geocoding_provider_state (
  provider text PRIMARY KEY CHECK (provider = 'nominatim'),
  last_request_started_at timestamptz
);

INSERT INTO __SCHEMA__.geocoding_provider_state (
  provider,
  last_request_started_at
)
VALUES ('nominatim', NULL)
ON CONFLICT (provider) DO NOTHING;
