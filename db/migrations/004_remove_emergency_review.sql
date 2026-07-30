UPDATE __SCHEMA__.request_analyses
SET
  urgency = CASE
    WHEN urgency = 'emergency_review' THEN 'high'
    ELSE urgency
  END,
  recommended_next_action = CASE
    WHEN recommended_next_action = 'human_safety_review'
      THEN 'priority_inspection'
    ELSE recommended_next_action
  END,
  validated_payload = jsonb_set(
    jsonb_set(
      validated_payload,
      '{urgency}',
      CASE
        WHEN validated_payload ->> 'urgency' = 'emergency_review'
          THEN '"high"'::jsonb
        ELSE validated_payload -> 'urgency'
      END
    ),
    '{recommendedNextAction}',
    CASE
      WHEN validated_payload ->> 'recommendedNextAction' =
        'human_safety_review'
        THEN '"priority_inspection"'::jsonb
      ELSE validated_payload -> 'recommendedNextAction'
    END
  )
WHERE urgency = 'emergency_review'
   OR recommended_next_action = 'human_safety_review';

UPDATE __SCHEMA__.storm_requests
SET
  safety_hold_status = 'not_required',
  safety_cleared_at = NULL,
  safety_cleared_by = NULL,
  updated_at = now()
WHERE safety_hold_status <> 'not_required';

DELETE FROM __SCHEMA__.activity_events
WHERE event_type IN ('safety_hold_created', 'safety_hold_cleared');

ALTER TABLE __SCHEMA__.request_analyses
  DROP CONSTRAINT IF EXISTS request_analyses_urgency_check;

ALTER TABLE __SCHEMA__.request_analyses
  ADD CONSTRAINT request_analyses_urgency_check
  CHECK (urgency IN ('high', 'standard', 'low'));

ALTER TABLE __SCHEMA__.request_analyses
  DROP CONSTRAINT IF EXISTS request_analyses_recommended_next_action_check;

ALTER TABLE __SCHEMA__.request_analyses
  ADD CONSTRAINT request_analyses_recommended_next_action_check
  CHECK (
    recommended_next_action IN (
      'emergency_tarping_review',
      'priority_inspection',
      'standard_inspection',
      'request_more_information'
    )
  );
