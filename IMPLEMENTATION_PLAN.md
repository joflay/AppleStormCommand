# Apple Storm Command — implementation record

The initial implementation is complete. This record keeps the architecture,
invariants, and remaining verification work visible; the [README](README.md)
and [current product brief](project.md) contain the user-facing documentation.

## Architecture

```mermaid
flowchart LR
    UI[Next.js App Router UI] --> API[Route handlers]
    API --> VALIDATION[Zod validation]
    API --> DB[(PostgreSQL<br/>apple_storm_command)]
    API --> ANALYSIS[Structured intake analysis]
    ANALYSIS --> OPENAI[OpenAI Responses API]
    UI --> VOICE[Realtime voice over WebRTC]
    VOICE --> TOKEN[Server-issued client secret]
    TOKEN --> REALTIME[OpenAI Realtime API]
    API --> PLANNER[Deterministic scheduling engine]
    PLANNER --> DB
    DB --> MAP[Leaflet map]
    DB --> QUEUE[Manager queue and detail drawer]
    DB --> ITINERARY[Approved contractor itinerary]
    ITINERARY --> GMAIL[Gmail SMTP after manager command]
```

The stack is Next.js App Router, React, TypeScript, Tailwind CSS, Leaflet,
PostgreSQL through `pg`, Zod, OpenAI Responses and Realtime APIs, and
Nodemailer for explicit contractor itinerary delivery. JSON is used only for
structured payloads and deterministic seed data; PostgreSQL is the running
system of record.

## Data contract

The application owns only the configured PostgreSQL schema. The migration
history currently provides:

- storm events, requests, availability, analyses, and photos;
- inspectors, working windows, zone coverage, and primary ownership;
- response-plan drafts, recommendations, approved assignments, and activity;
- Nominatim cache/rate state; and
- contractor itinerary delivery history.

The service area is Pearland ZIP `77584` and Manvel ZIP `77578`, in
`America/Chicago`, with the initial zones Pearland Town Center, Pomona, and
SouthLake. The seed has exactly 90 requests, 30 per zone, and six inspectors.
Each initial zone has one primary owner and one backup inspector, but managers
can change coverage or leave a zone unstaffed.

## Scheduling invariants

The planner is deterministic and never calls an LLM. It excludes incomplete
requests, ranks urgency and wait age, matches capabilities, respects all
availability and capacity constraints, applies a 20-minute travel/setup
buffer, and uses Haversine distance to rank compatible route insertions.

Zone ownership is automatic. Standard and low-priority calls try the primary
owner first; high-priority calls compare qualified primary and backup capacity.
Plan generation writes drafts only. Draft edits remain reversible and do not
create appointments. Explicit approval creates the assignment and changes the
request stage.

## Safety and privacy contract

- Intake analysis is required and validated against the shared Zod schema.
- OpenAI receives text and operational fields, not contact details, addresses,
  claim numbers, or photos.
- Voice uses a short-lived browser client secret; the standard API key remains
  server-side and raw audio is not stored.
- Address verification uses live exact-match Nominatim results and active zone
  polygons. No fabricated coordinates are accepted.
- Reported hazards are briefing context, not a safety clearance or diagnosis.

## Operations

`Reset Demo` removes newly submitted requests and dependent records, restores
the current seeded customers, and clears schedule state. `db:sync-hurricane` updates an existing seeded event and brings
the three active zones to 30 requests each without rebuilding the whole schema.

The manager may explicitly send a contractor's next upcoming itinerary. The
server rebuilds the route from active approved or overridden assignments at
send time; drafts and unapproved work are excluded.

## Verification checklist

```bash
npm run typecheck
npm run lint
npm test
npm run build
```

Database migration, verification, seed/reset, geocoding, scheduling, dashboard,
zone, and itinerary smoke scripts are exposed as `npm run db:*` commands. The
remaining production work is outside this prototype: authentication and roles,
managed geocoding, road routing, durable jobs, object storage and photo
scanning, customer communications, observability, and disaster recovery.
