# Apple Storm Command — current product brief

This document describes the implemented prototype. The [README](README.md) is
the operational guide for setup, environment variables, the demo walkthrough,
and production considerations.

## Product

Apple Storm Command is an independent case-study prototype for coordinating a
concentrated storm-response surge. It turns homeowner reports into preliminary,
manager-reviewable triage and explainable inspection recommendations. All
people, reports, claims, and operating data are synthetic; the seed uses real
public street addresses only to provide realistic map and geocoding behavior.

The prototype separates zone ownership from appointment creation. Every request
inherits the primary inspector for its neighborhood zone. A response plan
proposes an appointment inspector and time, but only explicit manager approval
creates a scheduled assignment or changes the request stage.

## User-facing surfaces

- `/` — case-study landing page.
- `/request` — homeowner intake with safety guidance, optional Realtime voice
  assistance, editable fields, optional photos, and submission confirmation.
- `/status` — confirmation-number and email protected request-status view.
- `/dashboard` — manager map, metrics, queue, request review, zone coverage,
  response-plan drafts, approvals, overrides, itinerary delivery, and reset.

The application exposes two intake analysis paths:

- `POST /api/intake/analyze` validates a JSON submission and returns a
  preliminary analysis without saving a request.
- `POST /api/intake` validates a multipart submission, analyzes it, verifies
  the address, and saves the request and photos in one transaction.

Other route handlers support request lookup, photo retrieval, zone editing,
inspector coverage, plan generation and approval, information review, demo
reset, and manager-triggered itinerary delivery.

## Service area and seed

The active service area is hardcoded to:

- Pearland, Texas — ZIP `77584`
- Manvel, Texas — ZIP `77578`
- Timezone: `America/Chicago`
- Map center: `29.5636, -95.3200`
- Initial zones: Pearland Town Center, Pomona, and SouthLake

The deterministic seed contains 90 requests, 30 per zone, six fictional
inspectors, and two initial coverage records per zone: one primary owner and
one backup. Managers may add, remove, or transfer coverage and may create,
reshape, or move active neighborhood polygons.

New homeowner addresses are checked with live Nominatim geocoding. The exact
house number, street, city, state, and ZIP must match, and a returned point must
fall inside exactly one active PostgreSQL zone. Failed, ambiguous, unmatched,
or out-of-zone addresses are rejected; the application never invents a map
coordinate.

## Intake and safety

OpenAI Responses API structured output is required for intake analysis. The
server validates the result with Zod. The model receives only the text and
operational fields needed for triage; it does not receive names, contact
details, street addresses, claim numbers, or photo data.

OpenAI Realtime voice intake uses a short-lived server-issued client secret
over browser WebRTC. It writes confirmed facts into the same editable form as
typed intake. Raw audio is not stored, and voice-derived values remain subject
to the normal validation and manager-review flow.

Photos are validated in the browser and server, stored as PostgreSQL `bytea`,
and limited to four JPEG, PNG, or WebP files of 5 MB each. They are available
for manager review but are not sent to OpenAI.

The interface tells homeowners not to climb onto a roof or enter an unsafe
area. High-priority reports remain eligible for inspection recommendations;
there is no separate emergency-review or safety-hold workflow. Reported hazards
are retained in the contractor briefing, and the prototype does not contact
emergency services, utilities, homeowners, or insurance carriers.

## Response planning

`Generate Response Plan` runs a deterministic TypeScript scheduler. It:

1. Excludes requests missing essential information or a usable availability
   window.
2. Ranks urgency, priority score, and wait age.
3. Matches property and operational capabilities.
4. Respects homeowner availability, inspector work windows, existing
   assignments, daily limits, and a 20-minute travel/setup buffer.
5. Gives the zone owner the first opportunity for standard and low-priority
   calls. High-priority calls compare the owner and qualified backups for the
   earliest compatible response.
6. Uses Haversine distance as a route-ranking signal, not a driving-time
   estimate.
7. Stores an explanation for every recommendation and a reason for every
   exception.

Generation writes only a plan draft. Editing or restoring a recommendation does
not change zone ownership. Approval is the only path that creates an assignment
and changes a request to `inspection_scheduled`.

An explicit manager action can send the next upcoming daily itinerary for a
contractor. Only active approved or overridden assignments are included, and
the delivery is recorded in `itinerary_email_deliveries`.

## Persistence and reset

The application owns only the configured `apple_storm_command` PostgreSQL
schema. Migrations create the schema objects, while the seed and reset scripts
provide deterministic demo data.

`Reset Demo` removes newly submitted customer requests and dependent records,
restores the current seeded customer set, and clears active/cancelled
assignments, response-plan drafts, plan-related activity, and itinerary
delivery records in a transaction. `db:sync-hurricane` updates an
already-running demo while preserving retained request history and expanding
the three active zones to 30 requests each.

## Verification

```bash
npm run typecheck
npm run lint
npm test
npm run build
```

Database verification and smoke scripts are available through the `db:*`
commands listed in the README. Unit tests cover geocoding normalization,
neighborhood matching, seed invariants, customer-status presentation,
itinerary rendering, and scheduling constraints.

## Deliberate prototype limits

- There is no authentication, authorization, or actor identity system.
- OpenAI, PostgreSQL, Nominatim, and live OpenStreetMap tiles are runtime
  dependencies; there is no fabricated AI, address, or map fallback.
- Haversine distance is not road-network routing.
- Photos are not machine-interpreted evidence.
- The app does not make insurance, diagnosis, repair, emergency-dispatch, SMS,
  customer-email, or customer-appointment decisions.
- The public Nominatim endpoint is suitable only for this low-volume prototype.
