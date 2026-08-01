Build a polished, working prototype called **Apple Storm Command**, an AI-assisted storm-response coordination system concept for Apple Roofing.

## 1. Objective

Demonstrate how Apple Roofing could manage a sudden, geographically concentrated surge of inspection requests following a hurricane, hailstorm, or other severe-weather event.

The system should transform incomplete homeowner reports into structured requests, prioritize urgent cases, display demand geographically, and recommend efficient inspection schedules based on:

* Urgency
* Location
* Homeowner availability
* Insurance-claim stage
* Inspector capacity
* Estimated appointment duration

This is a prototype for a Gauge Capital AI Builder case study. It must be visually impressive and understandable in a 2–3 minute Loom demonstration.

## 2. Core product concept

The application has two connected interfaces:

1. **Homeowner Intake Portal**
2. **Storm Manager Command Center**

The central demo should show 90 chaotic post-storm requests being transformed into a prioritized, geographically organized inspection plan.

## 3. Technology stack

Use a simple, reliable stack optimized for a local demonstration:

* Next.js with TypeScript
* Tailwind CSS
* A clean component library such as shadcn/ui
* Leaflet with OpenStreetMap for the manager map
* The already-active PostgreSQL database identified by `DATABASE_URL`
* OpenAI API for structured intake analysis
* Zod for validating AI-generated structured output
* OpenAI Realtime API voice intake over browser WebRTC
* A required, correctly configured OpenAI API key with no AI fallback mode

The application must run with:

```bash
npm install
npm run dev
```

Provide a `.env.example` containing:

```text
OPENAI_API_KEY=
OPENAI_MODEL=
```

Do not require authentication, paid map credentials, external databases, or proprietary Apple Roofing data.

## 4. Required pages

### `/`

Create a short prototype landing page containing:

* Product name: Apple Storm Command
* Subtitle: “Turn post-storm demand into a coordinated response.”
* Brief description
* “Submit Storm Request” button
* “Open Manager Dashboard” button
* A small disclaimer that this is an independent case-study prototype using synthetic data

### `/request`

Create the homeowner storm-intake experience.

Required fields:

* Full name
* Phone number
* Email
* Street address
* City
* State
* ZIP code
* Property type:

  * Residential
  * Multifamily
  * Commercial
* Date of storm
* Description of visible problems
* Active interior water intrusion:

  * Yes
  * No
  * Unsure
* Missing or visibly displaced shingles:

  * Yes
  * No
  * Unsure
* Tree or structural impact:

  * Yes
  * No
  * Unsure
* Has temporary protection or tarping been installed?
* Photo upload
* Availability windows for an inspection
* Insurance carrier
* Insurance claim status:

  * Not opened
  * Opened
  * Adjuster visit scheduled
  * Coverage decision pending
  * Approved
* Claim number, when available
* Adjuster appointment date, when available
* Preferred communication:

  * Phone
  * Text
  * Email

Include a prominent safety notice:

> Do not climb onto your roof or enter an unsafe area. Only report conditions you can safely observe from the ground or inside the property.

### User Voice intake

Include a voice-intake control if it can be implemented reliably.

The user should be able to record or simulate a statement such as:

> “We lost shingles above the garage and water is dripping through the guest-room ceiling. I opened a claim with State Farm, but the adjuster has not contacted me. I’m available tomorrow afternoon.”

The application should transcribe or simulate transcription and populate the relevant fields.

We should be able to prioritize calls by urgency, someone's broken fence is not as critical as a water main leak, and a customer needing urgent work from the first available vendor.

Voice is a secondary feature. Do not sacrifice the dashboard or scheduling functionality to perfect it.

### Intake result

After submission, show:

* Confirmation number
* AI-generated summary
* Assigned urgency
* Extracted issues
* Missing-information questions
* Recommended next action
* Current request status
* Customer-facing confirmation message

Include buttons to:

* Return to the home page
* Open the submitted request in the manager dashboard

## 5. AI intake analysis

Create an endpoint similar to:

```text
POST /api/intake/analyze
```

The AI must convert homeowner language and optional photo information into validated structured JSON.

Suggested schema:

```typescript
type IntakeAnalysis = {
  summary: string;
  detectedIssues: string[];
  activeLeak: boolean | null;
  visibleExteriorDamage: string[];
  safetySignals: string[];
  urgency: "high" | "standard" | "low";
  urgencyReasons: string[];
  recommendedNextAction:
    | "emergency_tarping_review"
    | "priority_inspection"
    | "standard_inspection"
    | "request_more_information";
  estimatedInspectionMinutes: number;
  requiredCapabilities: string[];
  missingInformation: string[];
  followUpQuestions: string[];
  inspectorBrief: string;
  customerConfirmation: string;
  confidence: number;
};
```

Validate the response with Zod. If validation fails, retry once and then use the deterministic fallback.

### AI safety requirements

The AI must not:

* Determine insurance coverage
* Promise that a claim will be approved
* Produce a final roofing diagnosis
* Tell the homeowner to climb onto the roof
* Authorize repairs
* Replace a professional inspection
* Treat image analysis as conclusive

All AI results should say that they are preliminary and require professional review.

## 6. Deterministic demo analysis

If no API key is configured, use rule-based analysis that recognizes terms such as:

* “Water,” “leak,” or “dripping” → active-leak signal
* “Tree,” “collapse,” “ceiling sagging,” or “electrical” → high-priority
  contractor briefing
* “Missing shingles” → visible exterior-damage signal
* “Tarp” → temporary-protection status
* “Adjuster” → adjuster-related claim stage
* “Claim number” → open claim
* “Tomorrow afternoon” → sample availability window

The demo mode must return realistic structured output matching the AI schema.

## 7. Manager dashboard

Create `/dashboard`.

The dashboard should feel like an operations command center used during a storm-response surge.

### Summary cards

Display:

* Total incoming requests
* Unscheduled inspections
* High-priority cases
* Active-leak reports
* Requests missing information
* Inspections scheduled today
* Average projected response time
* Current inspector utilization

### Main map

## Hardcoded demonstration service area

The prototype will operate exclusively within a hardcoded storm-response
service area covering focused neighborhoods in Pearland and Manvel, Texas.

Service-area configuration:

- Name: Pearland–Manvel Storm Response Zone
- Cities:
  - Pearland
  - Manvel
- State: Texas
- Supported ZIP codes:
  - 77584
  - 77578
- Default map center:
  - Latitude: 29.5636
  - Longitude: -95.3200
- Default map zoom: 12

Initial neighborhood focus zones:

- Pearland Town Center
- Pomona
- SouthLake

Each staffed neighborhood zone has exactly one primary inspector and one backup
inspector. Every call inside that zone automatically inherits the primary
owner; calls are not assigned independently. If no primary inspector exists,
represent the zone—not each call inside it—as unstaffed.


Use different marker colors for:

* High priority
* Standard
* Scheduled
* Completed

Features:

* Click a marker to open the request summary
* Filter markers
* Show primary zone owner
* Show scheduled time
* Display neighborhood clusters
* Fit map bounds to all active requests
* Include a legend

### Request queue

Provide a sortable table containing:

* Request ID
* Customer
* Address
* Neighborhood
* Urgency
* Active leak
* Claim stage
* Availability
* Status
* Primary zone owner
* Scheduled time

Filters:

* Urgency
* Status
* Neighborhood
* Claim stage
* Active leak
* Primary zone owner
* Unscheduled only

Sorting:

* Priority score
* Oldest request
* Newest request
* Scheduled time
* Neighborhood

### Request detail drawer or page

When a request is selected, show:

* Customer and property information
* Original homeowner description
* Uploaded photo preview
* AI-generated summary
* Detected issues
* Urgency and reasoning
* Insurance-claim stage
* Availability windows
* Missing information
* AI-generated follow-up questions
* Inspector briefing
* Activity timeline
* Scheduling controls
* Manual override controls

## 8. Scheduling engine

Create a “Generate Response Plan” button.

When clicked, the system should recommend assignments and appointment times for all eligible unscheduled requests.

Use deterministic, explainable scheduling logic—not an LLM—to generate the schedule.

### Inputs

* Request priority
* Geographic coordinates
* Homeowner availability
* Inspector working hours
* Estimated inspection duration
* Required capabilities
* Existing assignments
* Adjuster appointment, if applicable

### Inspectors

Seed six fictional inspectors with:

* Name
* Home/base location
* Working hours
* Capabilities
* Maximum daily appointments
* Existing assignments

Example capabilities:

* Residential inspection
* Commercial inspection
* Emergency tarping assessment
* Multifamily inspection
* Insurance documentation

### Scheduling approach

A reasonable heuristic is sufficient:

1. Remove requests lacking essential information.
2. Sort eligible requests by urgency and waiting time.
3. Group requests geographically.
4. Match capability requirements.
5. Respect homeowner availability.
6. Keep call ownership with the neighborhood zone’s primary inspector. Give
   that owner the first compatible slot for standard and low-priority calls.
7. For high-priority calls, compare compatible primary and backup slots together
   so the earliest response capacity is used and high-priority work is shared.
8. Minimize travel distance within each inspector’s route.
9. Leave requests without a compatible appointment in an exception queue.

Use the Haversine formula for approximate travel distance. Exact real-world routing is not required.

### Explainability

For every recommendation, display an explanation such as:

> Assigned to Clark Kent because this request is high priority, falls within the homeowner’s availability, requires residential storm-inspection capability, and is 0.8 miles from Clark’s preceding appointment.

### Manager controls

Allow the manager to:

* Approve the full plan
* Approve individual assignments
* Override the proposed appointment inspector with another inspector covering
  the same zone
* Change appointment time
* Mark a request as requiring additional information
* Restore the original recommended schedule
* Email an inspector’s approved daily itinerary on explicit manager command
* Drag and drop assignments if practical

## 9. Workflow stages

Support these request stages:

1. Intake received
2. Additional information needed
3. Inspection scheduled
4. Inspection completed
5. Adjuster coordination
6. Scope or coverage pending
7. Repair ready to schedule
8. Repair scheduled
9. Completed

Only stages one through three need complete interactive functionality. Later stages may be represented in seeded records and timelines.

## 10. Synthetic data

Generate exactly 90 realistic synthetic storm requests: 30 in each
active neighborhood zone.

Requirements:

* Cluster requests across three to five neighborhoods
* Include multiple urgency levels
* Include active leaks
* Include missing shingles
* Include tree-impact cases
* Include incomplete submissions
* Include different claim stages
* Include overlapping and conflicting availability windows
* Include a mixture of residential, multifamily and commercial properties
* Include some already scheduled and completed requests
* Include creation timestamps spread across the previous 48 hours
* Use real, publicly verifiable street addresses located within the matching
  neighborhood focus zone
* Use fictional names, phone numbers, emails, storm reports and insurance
  information; none of the synthetic identities or reports represent the
  occupants or owners of the real addresses

All people, contact details, claims and storm reports must be clearly synthetic.

Include one predefined demo request:

```text
Customer: Sarah Mitchell
Description: We lost shingles above the garage and water is dripping through the guest-room ceiling. I opened a claim with State Farm, but the adjuster has not contacted me. I am available tomorrow afternoon.
Property type: Residential
Availability: Tomorrow, 12:00 PM–5:00 PM
Claim status: Opened
```

Expected analysis:

* Active leak: true
* Urgency: high
* Recommended action: priority inspection or emergency-tarping review
* Claim stage: opened, adjuster not scheduled
* Missing information: claim number and safe ground-level photos, if absent

## 11. Simulated performance comparison

Include a “Response Plan Impact” panel comparing the unorganized queue against the proposed schedule.

Use clearly labeled simulated metrics:

* Unscheduled requests before and after
* High-priority requests scheduled
* Average inspections per inspector
* Approximate travel miles
* Average projected time to inspection
* Inspector utilization
* Requests requiring additional information

Do not claim these results represent Apple Roofing’s actual performance.

## 12. Visual design

The application should look polished and professional enough for a hiring-case video.

Design direction:

* Clean storm-operations dashboard
* White, charcoal, muted gray and restrained red accents
* Strong information hierarchy
* Modern cards, filters, badges and tables
* Responsive layout
* Attractive loading states
* Toast confirmations
* Empty states
* No unfinished placeholder components
* No obviously AI-generated filler text
* Accessible contrast and form labels

Do not copy Apple Roofing’s exact logo or imply that the prototype is an official product.

Use this label in the footer:

> Independent case-study prototype created for demonstration purposes. Not an official Apple Roofing product. All customer and operational data are synthetic.

## 13. Demo reset

Add a visible “Reset Demo” control that preserves the current requests and
clears:

* Active and cancelled schedule assignments
* Response-plan drafts and recommendations
* Assignment activity and itinerary delivery records

The demo should return to a clean scheduling state without changing request
data or inspector/zone coverage.

## 14. Reliability requirements

* No runtime errors
* No broken navigation
* Live OpenStreetMap geocoding is required; rejected or unavailable lookups
  produce a retryable error and never use fabricated coordinates
* No dependency on paid map APIs
* OpenAI is assumed to be configured and available; there is no AI fallback
* Validate all AI output
* Handle empty or malformed submissions
* Display helpful loading and error states
* Ensure Leaflet renders correctly under Next.js
* Never expose the OpenAI API key to the browser
* Keep all secrets server-side

## 15. Required documentation

Create a README containing:

* Product overview
* Problem being addressed
* Architecture
* Setup instructions
* Environment variables
* AI behavior
* Scheduling approach
* Safety limitations
* Demo walkthrough
* Known prototype limitations
* Suggested production extensions

Also include a concise architecture diagram in Mermaid.

## 16. Testing and verification

Before declaring completion:

* Run linting
* Run the production build
* Test the homeowner submission flow
* Test Demo AI Mode
* Test submission with a configured AI key if available
* Test “Generate Response Plan”
* Confirm schedule respects availability
* Confirm capability matching
* Confirm high-priority requests are scheduled first
* Confirm incomplete requests enter the exception queue
* Confirm map markers open the correct records
* Confirm Reset Demo keeps current requests and clears schedule assignments
* Confirm the primary flow works at a standard laptop resolution

## 17. Acceptance criteria

The prototype is complete when:

1. A homeowner can submit a storm-damage request.
2. Voice or text input can be converted into structured intake information.
3. The request receives a preliminary AI summary and urgency classification.
4. The new request appears on the manager map and in the queue.
5. The dashboard contains exactly 90 synthetic storm requests, 30
   in each active neighborhood zone.
6. The manager can generate an inspection-response plan.
7. Assignments account for priority, location, availability and inspector capability.
8. Every suggested assignment includes an explanation.
9. The manager can override a recommendation.
10. Simulated before-and-after operational metrics are displayed.
11. The complete primary flow can be demonstrated in under three minutes.
12. The application uses the configured OpenAI API for text analysis and the
    OpenAI Realtime API for voice intake, with no fabricated fallback.
13. The application clearly distinguishes preliminary AI recommendations from professional roofing and insurance decisions.

## 18. Scope discipline

Prioritize in this order:

1. Manager dashboard and map
2. Seeded storm-surge data
3. Response-plan generation
4. Homeowner intake
5. AI structured analysis
6. Request details and overrides
7. Voice intake
8. Additional visual polish

Do not spend time building:

* Authentication
* Real customer accounts
* Payments
* Actual insurance-carrier integrations
* Real CRM integrations
* Production SMS or bulk customer email delivery
* Exact road-network routing
* Autonomous insurance decisions
* Autonomous roof-damage diagnoses
* The complete repair and construction lifecycle

Start by creating a short implementation plan, then build the application incrementally. Verify each core flow before adding optional features.
