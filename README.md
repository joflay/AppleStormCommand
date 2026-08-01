# Apple Storm Command

Apple Storm Command is an independent, synthetic case-study prototype for
coordinating a concentrated storm-response surge. It turns homeowner reports
into preliminary, manager-reviewable triage and builds explainable inspection
recommendations across hardcoded focus zones in Pearland and Manvel, Texas.

The product separates automatic call ownership from appointment creation.
Every call inherits the primary inspector assigned to its neighborhood zone.
The deterministic seed gives each zone one backup inspector, while managers may
change coverage. Calls are never assigned independently. A response plan
recommends an appointment inspector and time but does not create an appointment,
change a request stage, or make a promise. A storm manager reviews and edits
that plan, and only explicit approval creates the scheduled assignment.

## Problem addressed

After severe weather, an operations team may receive more requests than it can
review and route manually. The useful decisions are connected: which reports
may involve immediate danger, which active leaks should move first, what
information is missing, which inspector is qualified, when the homeowner is
available, and how to reduce avoidable travel.

This prototype makes those constraints visible without presenting AI output as
a diagnosis, insurance decision, or autonomous dispatch.

## Architecture

```mermaid
flowchart LR
    HOME["Homeowner /request"] --> FORM["Editable text intake"]
    HOME --> VOICE["Realtime voice agent<br/>WebRTC"]
    VOICE --> TOKEN["Server-issued ephemeral token"]
    TOKEN --> RT["OpenAI Realtime API"]
    FORM --> INTAKE["POST /api/intake"]
    INTAKE --> ZOD["Zod validation"]
    ZOD --> RESP["OpenAI Responses API<br/>structured text output"]
    ZOD --> GEO["Live Nominatim exact-address lookup"]
    GEO --> ZONE["Active PostgreSQL polygon match"]
    ZOD --> PHOTO["Photo validation<br/>no OpenAI processing"]
    RESP --> TX["Atomic PostgreSQL transaction"]
    ZONE --> TX
    PHOTO --> TX
    TX --> DB[("PostgreSQL<br/>apple_storm_command schema")]
    DB --> DASH["Manager /dashboard"]
    DASH --> COVERAGE["Manager-assigned zone coverage"]
    COVERAGE --> OWNER["One primary owner per staffed zone"]
    OWNER --> DB
    OWNER --> PLAN["Deterministic priority planner"]
    PLAN --> DRAFT["Editable draft recommendations"]
    DRAFT --> APPROVE{"Explicit manager approval"}
    APPROVE --> DB
    TX --> CUSTOMER_CONFIRMATION[Customer booking confirmation email]
    APPROVE --> CUSTOMER_APPOINTMENT[Customer appointment email]
    DB --> ITINERARY["Approved daily contractor itinerary"]
    DASH --> SEND{"Explicit manager send command"}
    ITINERARY --> SEND
    SEND --> GMAIL["Gmail SMTP over TLS"]
    DASH --> MAP["Live OpenStreetMap tiles"]
```

### Main surfaces

- `/` — concise prototype landing page.
- `/request` — safety-forward homeowner form with OpenAI Realtime voice
  assistance, safe photo upload, structured analysis, and a confirmation view.
- `/status` — confirmation-number and email protected homeowner dashboard for
  priority context, request progress, and manager-approved inspection details.
- `/dashboard` — storm-manager map, metrics, filtered queue, request review,
  draft response planning, overrides, approvals, and reset.

### Core stack

- Next.js App Router, React, TypeScript, Tailwind CSS
- PostgreSQL through `pg`
- Zod validation at API and model-output boundaries
- OpenAI Responses API for text-only structured intake analysis
- OpenAI Realtime API and Agents SDK over browser WebRTC for voice intake
- Leaflet with live OpenStreetMap tiles and server-side Nominatim geocoding
- Pure TypeScript deterministic scheduling logic
- Nodemailer with server-only Gmail app-password authentication for customer
  confirmations, appointment notifications, and manager-triggered contractor
  itineraries

## Hardcoded demonstration area

The prototype accepts only addresses inside its active neighborhood polygons:

- Pearland, Texas — ZIP `77584`
- Manvel, Texas — ZIP `77578`
- Map center `29.5636, -95.3200`
- Map zoom `12`
- Timezone `America/Chicago`

The deterministic storm demo seed contains 30 requests in each of Pearland
Town Center, Pomona and SouthLake. Every seed request uses
a real public street address and mapped point inside the named zone. Retained
points were exact-matched with the U.S. Census Geocoder or public
OpenStreetMap data; expansion points come from the official Brazoria County
public-safety address layer. Names, contact details, descriptions, claims and
insurance data remain fictional and have no relationship to actual occupants
or property owners.

Every homeowner-submitted request is verified server-side through live
OpenStreetMap Nominatim geocoding. The returned house number, street, city,
state and ZIP must match the submission, and at least one returned point must
fall inside exactly one active neighborhood polygon loaded from PostgreSQL.
No hash, random placement, city-center point or other geocoding fallback is
used. A failed, unmatched, out-of-zone or ambiguously zoned address is rejected
before a request is saved. Successful and unsuccessful Nominatim responses are
used from PostgreSQL cache for 30 days; expired entries are purged on a later
lookup. Provider calls are serialized across app instances at no more than one
start per 1.1 seconds.

The address, city, state and ZIP are sent to the configured Nominatim service
for verification. Map tiles are always loaded from live OpenStreetMap; there
is no offline map or address-location fallback. The browser defaults to the
canonical `tile.openstreetmap.org` endpoint and displays a retryable error when
live tiles cannot load. The tile, geocoder, and application-identification
settings are configurable without a code change.

Address sources were checked on July 30–31, 2026. Residential candidates were
cross-checked against public property listings and batch-matched through the
[U.S. Census Geocoder](https://www.census.gov/data/developers/data-sets/Geocoding-services.html).
Town Center points are derived from
[OpenStreetMap contributors](https://www.openstreetmap.org/copyright), with the
primary address and mixed-use classification corroborated by the
[official Pearland Town Center site](https://www.pearlandtowncenter.com/about).
[Pomona HOA](https://www.pomonahoa.com/communityinformation) identifies Pomona
as part of Manvel's extraterritorial jurisdiction. The expanded exact points
were selected from the
[Brazoria County Address Points layer](https://maps.brazoriacountytx.gov/arcgis/rest/services/Landscape/landscapeadditional_public/MapServer/0)
and checked against the stored polygons.

## PostgreSQL ownership

The application uses the already-provisioned PostgreSQL database identified by
`DATABASE_URL`. It creates and owns only the configured
`apple_storm_command` schema. It does not create, drop, or reset the containing
database and does not touch objects in other schemas.

The schema contains storm events, requests, availability, analysis history,
photo bytes, inspectors, work windows, plan drafts, recommendations,
inspector-to-zone coverage, manager-approved assignments, activity history,
contractor-itinerary delivery history, and the Nominatim response cache/rate
state. Uploaded images are stored
as PostgreSQL `bytea`; each image is limited to 5 MB.

`Reset Demo` removes newly submitted customer requests and dependent records,
restores the deterministic current customer set, and clears active schedule
assignments, response-plan drafts, assignment activity, and itinerary delivery
records in a transaction. The database reset command remains available for
rebuilding the deterministic 90-request seed across three focus zones and six
fictional inspectors.

## Setup

Requirements:

- Node.js 22 or newer
- An active PostgreSQL database and connection URL
- A configured OpenAI project key with access to the selected text model; add
  Realtime model access to use voice intake
- A Gmail account with 2-Step Verification and an app password if email
  notifications are being demonstrated

Install and configure:

```bash
npm install
```

If the workspace does not already provide `.env` or `.env.local`, copy
`.env.example` to one of those names and set its values. Do not overwrite an
existing connection file. Then initialize only the isolated application schema:

```bash
npm run db:migrate
npm run db:reset
npm run db:verify
npm run db:smoke-geocoding
npm run db:smoke-plan
npm run db:smoke-dashboard
npm run db:smoke-itinerary
npm run dev
```

Open `http://localhost:3000`.

For an already-running pre-hurricane demo that must preserve retained call and
schedule history, run `npm run db:sync-hurricane` instead of `db:reset`. The
sync removes Green Tee and its dependent calls, expands every retained zone to
30 calls, updates the event and analyses, and is safe to rerun.

### Environment variables

| Variable | Required | Meaning |
| --- | --- | --- |
| `DATABASE_URL` | Yes | Connection to the existing PostgreSQL database |
| `DB_SCHEMA` | No | App-owned schema; defaults to `apple_storm_command` |
| `DATABASE_SSL` | No | `true` only when the database requires TLS; defaults to `false` |
| `NOMINATIM_BASE_URL` | No | Defaults to `https://nominatim.openstreetmap.org`; change for a managed or self-hosted compatible service |
| `NOMINATIM_USER_AGENT` | No | Defaults to the application-specific `AppleStormCommand/0.1 (storm intake address verification)` identifier |
| `NEXT_PUBLIC_OPENSTREETMAP_TILE_URL` | No | Browser tile template; defaults to `https://tile.openstreetmap.org/{z}/{x}/{y}.png` |
| `OPENAI_API_KEY` | Yes | Server-only standard project key |
| `OPENAI_MODEL` | Yes | Structured-output-capable Responses API model |
| `OPENAI_REALTIME_MODEL` | For voice | Realtime voice model; example config uses `gpt-realtime-2.1` |
| `gmail_user` | For email | Server-only Gmail sender address for customer and contractor notifications |
| `gmail_app_password` | For email | Server-only Gmail app password; spaces are accepted and removed |

The database scripts read `.env` and then apply optional `.env.local`
overrides. Next.js loads both files using the same precedence. Both files are
ignored by Git.

### Intake API behavior

`POST /api/intake/analyze` validates a JSON intake payload and returns the
OpenAI-backed analysis without persisting it. The `/request` page uses
`POST /api/intake` instead: it validates the multipart payload, verifies the
address, stores optional photos, and persists the request and analysis
atomically.

## AI behavior

### Structured intake

Submission sends only the text and structured operational fields needed for
triage. It omits the homeowner's name, phone, email, street address, claim
number, photo bytes, file names, and photo metadata from the model input. The
Responses API is constrained to the Zod-backed `IntakeAnalysis` schema.

The prompt prohibits diagnosis, repair authorization, insurance-coverage
decisions, unsafe inspection instructions, and claim promises. All output is
labeled preliminary and subject to professional and manager review.

There is intentionally no deterministic AI fallback, Demo AI Mode, or
fabricated response. OpenAI configuration is a required runtime dependency. An
unexpected API or validation error leaves the editable form intact and displays
the error.

### Realtime voice

The browser requests a short-lived Realtime client secret from
`/api/realtime/token`. The standard OpenAI key stays on the server. A Realtime
function tool updates the same visible, editable form fields used by typed
intake. Raw audio is not stored by this application.

The voice agent starts with the safety notice, gathers one fact at a time, and
does not discuss photo contents. There is no simulated voice fallback.

### Photos

The browser and server accept up to four JPEG, PNG, or WebP images, 5 MB each.
They are previewed locally, validated, and stored in PostgreSQL for a manager to
view. Photos are never included in either OpenAI API request.

## Site-safety messaging

There is no separate emergency-review category, manager safety hold, or safety
clearance workflow. Time-sensitive reports are classified as high priority and
remain eligible for a contractor recommendation. Specific reported hazards are
retained in the analysis and contractor briefing so the assigned professional
can make their own site-safety assessment.

The interface still tells the homeowner not to enter an unsafe area and to
contact emergency services or the appropriate utility for immediate danger.
The prototype does not contact or dispatch them.

## Scheduling approach

`Generate Response Plan` uses no LLM. The planner:

1. Excludes requests lacking essential information.
2. Keeps call ownership with the primary zone owner. Standard and low-priority
   calls give that owner the first scheduling opportunity; high-priority calls
   compare qualified primary and backup slots together and use the earliest
   response slot, balancing inspectors when times tie.
3. Ranks urgency first, then priority score and wait age, so higher-priority
   work consumes each zone's available capacity first.
4. Matches residential, multifamily, commercial, emergency-tarping assessment,
   and insurance-documentation capabilities.
5. Respects real homeowner availability, inspector work windows, existing
   assignments, and daily capacity.
6. Prefers an inspection before a known adjuster appointment when feasible.
7. Preserves a 20-minute travel/setup buffer.
8. Uses Haversine distance to rank the nearest qualified route insertion.
9. Returns an explanation for every recommendation and a reason for every
   exception.

Coverage is many-to-many, but ownership is not ambiguous: an inspector can own
several zones, while each staffed zone has exactly one primary owner and may
have backup inspectors. Calls dynamically inherit the primary owner; the only
unassigned operational object is an unstaffed zone. Assigning the first
inspector staffs a zone automatically. Managers can transfer ownership with
**Make owner** or remove all coverage to leave the zone unstaffed. Saving
coverage supersedes any open response-plan draft so recommendations are rebuilt
against current ownership. Removing an inspector from a zone also returns that
inspector's not-yet-started approved appointments in the removed zone to the
priority queue; the manager must review and approve their replacements.

The same panel exposes an explicit itinerary-email command for contractors with
a real delivery address and at least one upcoming manager-approved stop. The
panel shows the next approved route and its daily capacity, while the server
rebuilds that service date from active `approved` or `overridden` assignments at
send time and orders stops by appointment time. Every delivery receives a
unique dispatch subject, Message-ID, and entity reference so mail clients treat
repeat sends as standalone messages. Both HTML and plain-text versions are
delivered through Gmail over TLS, and the result is recorded in
`itinerary_email_deliveries`. Draft recommendations and unapproved work are
never included. The demo recipient
`clarkkentapple820@gmail.com` is assigned to Clark Kent; the remaining
`example.com` inspector addresses are visibly delivery-disabled.

The planning horizon is the current service-area calendar date plus the
following two dates. Weekends are treated like any other configured working
date.

Generation writes only `plan_runs` and `plan_recommendations`. Reassigning the
proposed appointment inspector or changing a time edits only that draft and
does not alter the call’s zone owner. An `assignment` row and
`inspection_scheduled` stage are created only by explicit approval.

## Demo walkthrough

1. Open `/dashboard` and review the 90-request Pearland–Manvel storm
   surge, metrics, live map, filters, and inspector capacity.
2. Under **Inspector capacity**, edit each inspector's neighborhood-zone
   coverage. One inspector may cover several zones and zones may have backups.
3. Add and name a neighborhood focus zone by placing at least three vertices,
   or click an existing zone to reshape it with the red boundary vertices or
   move it with the center handle. Save and refresh to show the
   PostgreSQL-backed geometry persists.
4. Open Sarah Mitchell to show her active leak, preliminary analysis, claim
   state, missing information, and timeline.
5. Generate a response plan and review zone-routed recommendations ordered by
   priority, projected metrics, and the exception queue.
6. Edit an inspector or appointment time, restore the original recommendation,
   and approve one reviewed recommendation.
7. Under **Inspector capacity**, explicitly send Clark Kent’s approved
   itinerary to `clarkkentapple820@gmail.com`.
8. Open `/request`, conduct a Realtime voice intake or type the report, add an
   optional safe photo, submit, and open the new database-backed dashboard
   record.
9. Demonstrate a manager information review.
10. Use `Reset Demo` to clear the current schedule while keeping the requests.

## Verification

```bash
npm run typecheck
npm run lint
npm test
npm run build
```

Scheduling unit tests cover zone isolation, backup zone coverage, priority
ordering within constrained capacity, capability matching, availability,
incomplete exceptions, immutability, and Haversine behavior.

## Known prototype limitations

- All people, storm reports, claims, events, metrics, and contact details are
  synthetic. Seed street addresses are real public locations and do not imply
  that any named person lives at, owns, or reported damage at that property.
- There is no authentication or role-based authorization.
- The service area and initial neighborhood focus zones are hardcoded; managers
  can move or reshape the zone polygons and save those boundaries to
  PostgreSQL.
- Haversine distance is not street routing or an arrival-time estimate.
- Live map display and new-address intake require access to OpenStreetMap tile
  and Nominatim services respectively.
- The default public Nominatim endpoint is appropriate only for this
  end-user-triggered prototype volume; a production deployment should point
  `NOMINATIM_BASE_URL` to capacity controlled by the operator.
- OpenAI is required; there is no AI or voice fallback.
- The app sends no SMS, emergency call, or utility dispatch. Customer booking
  and appointment emails are sent through the configured Gmail account; an
  appointment is only committed after explicit manager approval.
- Photos are manager-viewed records, not machine-interpreted evidence.
- This is not a roofing diagnosis, repair authorization, or insurance decision.

## Suggested production extensions

- Add identity, roles, audit-grade actor attribution, and CSRF controls.
- Use encrypted object storage with signed URLs, malware scanning, retention
  rules, and image-access logs.
- Replace the public prototype Nominatim endpoint with managed or self-hosted
  geocoding capacity and formalize address-data retention.
- Add road-network routing and inspector mobile check-in.
- Add general-purpose assignment rescheduling and richer customer email
  notification preferences.
- Add observability, rate limiting, durable OpenAI job handling, consent and
  retention controls, accessibility testing, and disaster-recovery procedures.
