CREATE TABLE IF NOT EXISTS __SCHEMA__.itinerary_email_deliveries (
  id uuid PRIMARY KEY,
  inspector_id uuid NOT NULL
    REFERENCES __SCHEMA__.inspectors(id) ON DELETE CASCADE,
  service_date date NOT NULL,
  recipient_email text NOT NULL,
  assignment_count integer NOT NULL CHECK (assignment_count > 0),
  delivery_status text NOT NULL CHECK (
    delivery_status IN ('sent', 'failed')
  ),
  provider_message_id text,
  error_message text,
  requested_by text NOT NULL DEFAULT 'Storm Manager',
  requested_at timestamptz NOT NULL DEFAULT now(),
  completed_at timestamptz NOT NULL DEFAULT now(),
  CHECK (
    (
      delivery_status = 'sent'
      AND provider_message_id IS NOT NULL
      AND error_message IS NULL
    )
    OR
    (
      delivery_status = 'failed'
      AND provider_message_id IS NULL
      AND error_message IS NOT NULL
    )
  )
);

CREATE INDEX IF NOT EXISTS itinerary_email_deliveries_inspector_date
  ON __SCHEMA__.itinerary_email_deliveries (
    inspector_id,
    service_date,
    requested_at DESC
  );

UPDATE __SCHEMA__.inspectors
SET
  email = 'clarkkentapple820@gmail.com',
  updated_at = now()
WHERE full_name = 'Jordan Lee'
  AND active = true;
