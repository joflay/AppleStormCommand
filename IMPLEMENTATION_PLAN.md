# Apple Storm Command — implementation plan

## Product contract

Apple Storm Command will be a local-first, deterministic Next.js prototype with two connected experiences:

- `/dashboard` is the primary demo surface: a storm manager command center with 90 synthetic storm requests, a map, an operations queue, request details, response-plan generation, approvals, overrides, impact metrics, and demo reset.
- `/request` is the homeowner intake surface: a safety-forward form, optional voice-assisted field population, preliminary structured analysis, and a confirmation result that links into the new manager record.
- `/` is a concise case-study landing page linking the two flows.

The app will use PostgreSQL as its system of record. JSON files will only be used as deterministic source fixtures for seeding; the running application will read and write requests, analyses, activity, inspectors, availability, and assignments through PostgreSQL.

All customer, property, insurance, storm, and operating data will be visibly labeled synthetic. AI output will be presented as preliminary triage support, never as a roof diagnosis, repair authorization, or insurance decision.

## Proposed architecture

```mermaid
flowchart LR
    UI[Next.js App Router UI] --> API[Route handlers and server actions]
    API --> VALIDATION[Zod validation]
    API --> DB[(PostgreSQL)]
    API --> ANALYSIS[Intake analysis service]
    ANALYSIS --> OPENAI[OpenAI Responses API]
    UI --> VOICE[Realtime voice agent over WebRTC]
    VOICE --> REALTIME[OpenAI Realtime API]
    API --> SCHEDULER[Deterministic scheduling engine]
    SCHEDULER --> DB
    DB --> MAP[Leaflet command map]
    DB --> QUEUE[Operations queue and detail drawer]
    DB --> ITINERARY[Approved contractor itinerary]
    ITINERARY --> GMAIL[Gmail SMTP after manager command]
```

### Application stack

- Next.js App Router with TypeScript
- Tailwind CSS and accessible, locally owned UI components
- Leaflet with live OpenStreetMap tiles
- PostgreSQL through a server-only typed repository layer
- SQL migrations and a deterministic seed/reset transaction
- Zod at every server boundary and for model output
- OpenAI Responses API on the server with required `OPENAI_API_KEY` and `OPENAI_MODEL` configuration
- OpenAI Realtime API over WebRTC for voice intake, using a server-created session so the standard API key never reaches the browser
- Pure TypeScript deterministic scheduling engine
- Nodemailer with server-only Gmail app-password authentication for explicit
  manager-triggered contractor itinerary delivery

### PostgreSQL ownership

The proposed isolated schema is `apple_storm_command`. The application will own only objects inside that schema. Reset Demo will run a transaction that preserves current requests and clears scheduling state inside that schema; it will never drop the database or touch other schemas.

Proposed core tables:

- `storm_events`
- `storm_requests`
- `request_availability_windows`
- `request_analyses`
- `request_photos`
- `inspectors`
- `inspector_working_windows`
- `assignments`
- `activity_events`
- `plan_runs`
- `plan_recommendations`
- `itinerary_email_deliveries`

Analyses and scheduler explanations will retain structured JSONB snapshots so a Loom demonstration remains internally consistent after edits.

## Scheduling contract

The scheduling engine will be deterministic and explainable:

1. Exclude records missing address, coordinates, contact method, or a usable availability window.
2. Rank eligible work by urgency, active leak, adjuster timing, and wait age.
3. Keep reported hazards in the contractor briefing without creating a separate
   emergency-review state or planning hold.
4. Match property and response capabilities.
5. Keep every call owned by the single primary owner of its neighborhood zone.
   Allow multiple zones per inspector and backup inspectors per zone; give the
   primary owner the first compatible scheduling opportunity for standard and
   low-priority calls, while high-priority calls compare qualified primary and
   backup slots together to use the earliest response capacity.
6. Respect inspector working windows, existing assignments, daily capacity, and homeowner availability.
7. Prefer the qualified inspector with the lowest incremental Haversine travel distance.
8. Preserve a travel buffer between appointments.
9. Store a reason for every recommendation and an explicit exception reason for every request without a compatible appointment.

Zone ownership is automatic: every call inherits its zone’s primary inspector,
and only a zone may be unstaffed. Generation creates a decision-support draft
for appointment inspector, time, and route only. It never creates an
appointment, changes a workflow stage, or communicates a commitment to a
homeowner. Only manager approval creates the scheduled assignment and changes
the request to `inspection_scheduled`.

## Delivery phases

### Phase 1 — foundation

- Scaffold the Next.js application and design system
- Add environment validation
- Add PostgreSQL migrations, seed/reset commands, and repository boundary
- Define shared domain and Zod schemas
- Add exactly 90 deterministic synthetic requests across the hardcoded
  Pearland–Manvel service area, including Sarah Mitchell. Pair synthetic caller
  identities and reports with verified public street addresses inside their
  matching focus zones.

### Phase 2 — manager command center

- Build the responsive dashboard shell and summary metrics
- Add Leaflet map centered at `29.5636, -95.2860`, clusters, status markers, filters, legend, and fit bounds
- Add sortable/filterable request queue
- Add request detail drawer, timeline, and manual status controls

### Phase 3 — response planning

- Implement and unit-test Haversine distance and scheduling constraints
- Generate draft assignments and exception queue
- Add full/individual approval, reassignment, time override, and restore
- Add simulated before/after impact metrics with clear labeling
- Add transactional deterministic reset

### Phase 4 — homeowner intake and analysis

- Build validated intake form, safety notice, photo handling, and accessibility states
- Add an OpenAI Realtime voice agent over WebRTC that interviews the homeowner and populates editable intake fields
- Add required server-side OpenAI structured analysis with strict schema validation
- Return a clear, recoverable intake-analysis error while preserving homeowner form input
- Persist the request and link its result to the selected manager record

### Phase 5 — verification and handoff

- Lint, typecheck, unit tests, and production build
- Exercise intake, scheduling, constraint, map-selection, override, and reset flows
- Add README, Mermaid architecture, setup, demo walkthrough, limitations, and production extensions

## Confirmed decisions

1. The application may create and truncate objects only within the isolated `apple_storm_command` PostgreSQL schema.
2. The service area is the hardcoded Pearland–Manvel Storm Response Zone from
   `project.md`: Pearland ZIP code `77584` and Manvel ZIP code `77578`; center
   `29.5636, -95.3200`; zoom `12`; timezone `America/Chicago`. The active
   zones are Pearland Town Center, Pomona and SouthLake.
3. The application uses real current time. Seed timestamps are generated relative to the current Pearland calendar date, and the response plan spans today plus the next two Pearland calendar dates, including weekends.
4. Inspections are preferentially scheduled before an adjuster appointment when feasible, without violating urgency, availability, or capability constraints.
5. Every appointment includes its estimated duration plus a 20-minute travel/setup buffer. Haversine distance is a ranking signal, not a road-speed estimate.
6. Uploaded photos are stored in PostgreSQL `bytea` with a 5 MB per-image limit.
7. Photos are never sent to OpenAI. The preliminary intake analysis uses homeowner-provided text and structured form values only.
8. Voice intake uses the OpenAI Realtime API over WebRTC. The standard project API key stays server-side. Raw audio is not stored; voice-derived values remain editable before submission.
9. The OpenAI API is assumed to be properly configured and available. There is no AI fallback mode.
10. The map uses live OpenStreetMap tiles and has no offline or styled-map fallback.
11. Contractor itinerary email is never automatic. A manager explicitly sends
    the next upcoming daily itinerary, and only active approved or overridden
    assignments are included. Each send uses a unique standalone dispatch
    identity. `clarkkentapple820@gmail.com` is assigned to Clark Kent for the
    live delivery demonstration.
12. Every staffed neighborhood zone has exactly one primary inspector, and all
    calls dynamically inherit that owner. Calls are never independently
    unassigned; a zone with no primary inspector is represented as unstaffed.
    Appointment creation remains subject to explicit manager approval.

## Confirmed site-safety policy

There is no separate emergency-review urgency, manager safety hold, or safety
clearance workflow. Time-sensitive reports are high priority and remain
eligible for contractor recommendations. Reported hazards are included in the
contractor briefing so the assigned professional can assess site safety. The
homeowner still receives instructions not to enter an unsafe area and to
contact emergency services or the relevant utility for immediate danger; the
prototype does not make those calls.

## Confirmed ownership and appointment policy

Call ownership is automatic and zone-derived. Each staffed neighborhood zone
has one primary inspector; every call in that zone immediately inherits that
owner, and changing the primary owner changes ownership for the zone’s calls.
Backup coverage remains available for reviewed appointment overrides. “Generate
Response Plan” calculates appointment inspector/time/route recommendations but
does not create appointments. Only explicit approval persists the scheduled
assignment, changes the workflow stage, and makes the appointment count as
scheduled. Removing an inspector's zone coverage cancels only that inspector's
not-yet-started appointments in the removed zone and returns those calls to the
priority planner; replacements still require explicit review and approval.

## Definition of the primary demo

At a standard laptop resolution, the under-three-minute path will be:

1. Open `/dashboard` and show the 90-request storm surge, live filters,
   map clusters, and high-priority queue.
2. Open Sarah Mitchell and show the preliminary analysis, active leak, claim stage, and missing information.
3. Generate the response plan and show assignment reasoning, exceptions, and simulated impact.
4. Approve one assignment and demonstrate an override.
5. Open `/request`, load the sample voice narrative, submit it, and jump to the new dashboard record.
6. Reset Demo and confirm current requests remain while schedule assignments are cleared.

## Explicit user override

The configured OpenAI API is a required runtime dependency. The application will not include deterministic intake analysis, Demo AI Mode, or fabricated analysis results. `OPENAI_API_KEY`, `OPENAI_MODEL`, and the Realtime model configuration are assumed to be correctly configured. Structured intake analysis uses text and structured form values only; photos are not sent to OpenAI. An unexpected transport or validation error produces an actionable error state and preserves the homeowner's form input for retry.
