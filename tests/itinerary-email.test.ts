import assert from "node:assert/strict";
import test from "node:test";

import { buildItineraryEmail } from "@/lib/itineraries/email-template";
import type { InspectorItinerary } from "@/lib/itineraries/inspector-itinerary";
import { buildSeedScenario } from "@/lib/seed/scenario";

function itinerary(): InspectorItinerary {
  return {
    inspector: {
      id: "9f9bcbbd-192c-4fca-bb5f-af278e2a5f91",
      fullName: "Jordan Lee",
      email: "clarkkentapple820@gmail.com",
    },
    stormEvent: {
      id: "0e80cbda-917c-4868-8c23-489fc2263695",
      name: "Pearland–Manvel Hurricane Wind Surge",
      marketName: "Pearland–Manvel Storm Response Zone",
      timezone: "America/Chicago",
    },
    serviceDate: "2026-07-30",
    assignments: [
      {
        assignmentId: "90cfeb1b-cf01-4b8a-b910-60305374570e",
        startAt: "2026-07-30T14:00:00.000Z",
        endAt: "2026-07-30T15:00:00.000Z",
        status: "approved",
        confirmationNumber: "ASC-0001",
        customerName: "Test <script>alert(1)</script> Customer",
        customerPhone: "(281) 555-1200",
        customerEmail: "customer@example.com",
        preferredCommunication: "text",
        streetAddress: "123 Main Street",
        city: "Pearland",
        state: "TX",
        zipCode: "77584",
        neighborhood: "Southdown",
        latitude: 29.56,
        longitude: -95.32,
        propertyType: "residential",
        priorityScore: 820,
        urgency: "high",
        activeLeak: true,
        summary: "Active leak reported above the guest room.",
        inspectorBrief: "Document conditions from safe access points.",
        insuranceCarrier: "State Farm",
        claimStatus: "opened",
        claimNumber: "SYN-74000",
        adjusterAppointmentAt: "2026-07-31T19:00:00.000Z",
      },
    ],
  };
}

test("contractor itinerary email includes approved stop details", () => {
  const email = buildItineraryEmail(itinerary());

  assert.match(email.subject, /Thursday, July 30, 2026 itinerary/);
  assert.match(email.text, /9:00 AM CDT–10:00 AM CDT/);
  assert.match(email.text, /123 Main Street, Pearland, TX 77584/);
  assert.match(email.text, /Hello Jordan Lee/);
  assert.match(email.html, /Open map/);
  assert.match(email.html, /Active leak:<\/strong> Reported/);
});

test("contractor itinerary HTML escapes customer-provided content", () => {
  const email = buildItineraryEmail(itinerary());

  assert.doesNotMatch(email.html, /<script>alert\(1\)<\/script>/);
  assert.match(
    email.html,
    /Test &lt;script&gt;alert\(1\)&lt;\/script&gt; Customer/,
  );
});

test("each itinerary dispatch can use a standalone email subject", () => {
  const first = buildItineraryEmail(itinerary(), {
    dispatchReference: "A1B2C3D4",
  });
  const second = buildItineraryEmail(itinerary(), {
    dispatchReference: "E5F6G7H8",
  });

  assert.notEqual(first.subject, second.subject);
  assert.match(first.subject, /Dispatch A1B2C3D4/);
  assert.match(first.text, /Dispatch reference: A1B2C3D4/);
  assert.match(first.html, /Dispatch reference: A1B2C3D4/);
});

test("the deliverable contractor email is assigned to Jordan Lee", () => {
  const jordan = buildSeedScenario(
    new Date("2026-07-30T15:00:00.000Z"),
  ).inspectors.find(({ fullName }) => fullName === "Jordan Lee");

  assert.equal(jordan?.email, "clarkkentapple820@gmail.com");
});
