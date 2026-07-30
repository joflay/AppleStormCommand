CREATE TABLE IF NOT EXISTS __SCHEMA__.storm_events (
  id uuid PRIMARY KEY,
  name text NOT NULL,
  event_type text NOT NULL CHECK (event_type IN ('hurricane', 'hailstorm', 'windstorm', 'severe_weather')),
  occurred_on date NOT NULL,
  market_name text NOT NULL,
  timezone text NOT NULL,
  center_latitude double precision NOT NULL,
  center_longitude double precision NOT NULL,
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'closed')),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS __SCHEMA__.inspectors (
  id uuid PRIMARY KEY,
  full_name text NOT NULL,
  initials text NOT NULL,
  phone text NOT NULL,
  email text NOT NULL,
  base_label text NOT NULL,
  base_latitude double precision NOT NULL,
  base_longitude double precision NOT NULL,
  capabilities text[] NOT NULL DEFAULT '{}',
  max_daily_appointments integer NOT NULL CHECK (max_daily_appointments BETWEEN 1 AND 20),
  accent_color text NOT NULL,
  active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS __SCHEMA__.storm_requests (
  id uuid PRIMARY KEY,
  confirmation_number text NOT NULL UNIQUE,
  storm_event_id uuid NOT NULL REFERENCES __SCHEMA__.storm_events(id),
  full_name text NOT NULL,
  phone text NOT NULL,
  email text NOT NULL,
  street_address text NOT NULL,
  city text NOT NULL,
  state char(2) NOT NULL,
  zip_code text NOT NULL,
  neighborhood text NOT NULL,
  latitude double precision NOT NULL,
  longitude double precision NOT NULL,
  property_type text NOT NULL CHECK (property_type IN ('residential', 'multifamily', 'commercial')),
  storm_date date NOT NULL,
  description text NOT NULL,
  active_interior_water_intrusion text NOT NULL CHECK (active_interior_water_intrusion IN ('yes', 'no', 'unsure')),
  missing_or_displaced_shingles text NOT NULL CHECK (missing_or_displaced_shingles IN ('yes', 'no', 'unsure')),
  tree_or_structural_impact text NOT NULL CHECK (tree_or_structural_impact IN ('yes', 'no', 'unsure')),
  temporary_protection_installed text NOT NULL CHECK (temporary_protection_installed IN ('yes', 'no', 'unsure')),
  insurance_carrier text NOT NULL DEFAULT '',
  claim_status text NOT NULL CHECK (
    claim_status IN (
      'not_opened',
      'opened',
      'adjuster_visit_scheduled',
      'coverage_decision_pending',
      'approved'
    )
  ),
  claim_number text NOT NULL DEFAULT '',
  adjuster_appointment_at timestamptz,
  preferred_communication text NOT NULL CHECK (preferred_communication IN ('phone', 'text', 'email')),
  stage text NOT NULL DEFAULT 'intake_received' CHECK (
    stage IN (
      'intake_received',
      'additional_information_needed',
      'inspection_scheduled',
      'inspection_completed',
      'adjuster_coordination',
      'scope_or_coverage_pending',
      'repair_ready_to_schedule',
      'repair_scheduled',
      'completed'
    )
  ),
  priority_score integer NOT NULL DEFAULT 0 CHECK (priority_score BETWEEN 0 AND 1000),
  essential_information_complete boolean NOT NULL DEFAULT true,
  safety_hold_status text NOT NULL DEFAULT 'not_required' CHECK (
    safety_hold_status IN ('not_required', 'pending', 'cleared')
  ),
  safety_cleared_at timestamptz,
  safety_cleared_by text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (
    (safety_hold_status <> 'cleared' AND safety_cleared_at IS NULL)
    OR
    (safety_hold_status = 'cleared' AND safety_cleared_at IS NOT NULL AND safety_cleared_by IS NOT NULL)
  )
);

CREATE TABLE IF NOT EXISTS __SCHEMA__.request_availability_windows (
  id uuid PRIMARY KEY,
  request_id uuid NOT NULL REFERENCES __SCHEMA__.storm_requests(id) ON DELETE CASCADE,
  start_at timestamptz NOT NULL,
  end_at timestamptz NOT NULL,
  label text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (end_at > start_at)
);

CREATE TABLE IF NOT EXISTS __SCHEMA__.request_analyses (
  id uuid PRIMARY KEY,
  request_id uuid NOT NULL REFERENCES __SCHEMA__.storm_requests(id) ON DELETE CASCADE,
  source text NOT NULL DEFAULT 'openai' CHECK (source IN ('openai', 'manual', 'seeded')),
  model text NOT NULL,
  summary text NOT NULL,
  urgency text NOT NULL CHECK (urgency IN ('emergency_review', 'high', 'standard', 'low')),
  active_leak boolean,
  recommended_next_action text NOT NULL CHECK (
    recommended_next_action IN (
      'human_safety_review',
      'emergency_tarping_review',
      'priority_inspection',
      'standard_inspection',
      'request_more_information'
    )
  ),
  estimated_inspection_minutes integer NOT NULL CHECK (estimated_inspection_minutes BETWEEN 15 AND 240),
  required_capabilities text[] NOT NULL DEFAULT '{}',
  missing_information text[] NOT NULL DEFAULT '{}',
  validated_payload jsonb NOT NULL,
  confidence numeric(4, 3) NOT NULL CHECK (confidence BETWEEN 0 AND 1),
  is_current boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS request_analyses_one_current
  ON __SCHEMA__.request_analyses (request_id)
  WHERE is_current;

CREATE TABLE IF NOT EXISTS __SCHEMA__.request_photos (
  id uuid PRIMARY KEY,
  request_id uuid NOT NULL REFERENCES __SCHEMA__.storm_requests(id) ON DELETE CASCADE,
  file_name text NOT NULL,
  content_type text NOT NULL CHECK (content_type IN ('image/jpeg', 'image/png', 'image/webp')),
  byte_size integer NOT NULL CHECK (byte_size BETWEEN 1 AND 5242880),
  content bytea NOT NULL,
  alt_text text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS __SCHEMA__.inspector_working_windows (
  id uuid PRIMARY KEY,
  inspector_id uuid NOT NULL REFERENCES __SCHEMA__.inspectors(id) ON DELETE CASCADE,
  start_at timestamptz NOT NULL,
  end_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (end_at > start_at)
);

CREATE TABLE IF NOT EXISTS __SCHEMA__.plan_runs (
  id uuid PRIMARY KEY,
  storm_event_id uuid NOT NULL REFERENCES __SCHEMA__.storm_events(id),
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'partially_approved', 'approved', 'superseded')),
  before_metrics jsonb NOT NULL,
  projected_metrics jsonb NOT NULL,
  generated_at timestamptz NOT NULL DEFAULT now(),
  approved_at timestamptz
);

CREATE TABLE IF NOT EXISTS __SCHEMA__.plan_recommendations (
  id uuid PRIMARY KEY,
  plan_run_id uuid NOT NULL REFERENCES __SCHEMA__.plan_runs(id) ON DELETE CASCADE,
  request_id uuid NOT NULL REFERENCES __SCHEMA__.storm_requests(id) ON DELETE CASCADE,
  recommended_inspector_id uuid REFERENCES __SCHEMA__.inspectors(id),
  recommended_start_at timestamptz,
  recommended_end_at timestamptz,
  selected_inspector_id uuid REFERENCES __SCHEMA__.inspectors(id),
  selected_start_at timestamptz,
  selected_end_at timestamptz,
  incremental_miles numeric(7, 2),
  explanation text NOT NULL,
  exception_reason text,
  status text NOT NULL DEFAULT 'recommended' CHECK (
    status IN ('recommended', 'approved', 'declined', 'exception')
  ),
  is_overridden boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (plan_run_id, request_id),
  CHECK (
    (status = 'exception' AND exception_reason IS NOT NULL)
    OR
    (status <> 'exception' AND recommended_inspector_id IS NOT NULL)
  )
);

CREATE TABLE IF NOT EXISTS __SCHEMA__.assignments (
  id uuid PRIMARY KEY,
  request_id uuid NOT NULL REFERENCES __SCHEMA__.storm_requests(id) ON DELETE CASCADE,
  inspector_id uuid NOT NULL REFERENCES __SCHEMA__.inspectors(id),
  plan_recommendation_id uuid REFERENCES __SCHEMA__.plan_recommendations(id),
  start_at timestamptz NOT NULL,
  end_at timestamptz NOT NULL,
  status text NOT NULL CHECK (status IN ('approved', 'overridden', 'completed', 'cancelled')),
  explanation text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (end_at > start_at)
);

CREATE UNIQUE INDEX IF NOT EXISTS assignments_one_active_per_request
  ON __SCHEMA__.assignments (request_id)
  WHERE status IN ('approved', 'overridden');

CREATE INDEX IF NOT EXISTS assignments_inspector_schedule
  ON __SCHEMA__.assignments (inspector_id, start_at, end_at)
  WHERE status IN ('approved', 'overridden');

CREATE TABLE IF NOT EXISTS __SCHEMA__.activity_events (
  id uuid PRIMARY KEY,
  request_id uuid NOT NULL REFERENCES __SCHEMA__.storm_requests(id) ON DELETE CASCADE,
  event_type text NOT NULL,
  title text NOT NULL,
  detail text NOT NULL,
  actor_name text NOT NULL,
  metadata jsonb NOT NULL DEFAULT '{}',
  occurred_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS storm_requests_operations_queue
  ON __SCHEMA__.storm_requests (storm_event_id, stage, priority_score DESC, created_at);

CREATE INDEX IF NOT EXISTS storm_requests_neighborhood
  ON __SCHEMA__.storm_requests (storm_event_id, neighborhood);

CREATE INDEX IF NOT EXISTS request_availability_lookup
  ON __SCHEMA__.request_availability_windows (request_id, start_at);

CREATE INDEX IF NOT EXISTS activity_events_timeline
  ON __SCHEMA__.activity_events (request_id, occurred_at DESC);
