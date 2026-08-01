import assert from "node:assert/strict";
import test from "node:test";

import {
  customerRequestLookupSchema,
  getCustomerPriorityPresentation,
  getCustomerProgressSteps,
} from "@/lib/customer/types";

test("customer lookup accepts both seeded and live confirmation formats", () => {
  assert.equal(
    customerRequestLookupSchema.parse({
      confirmationNumber: "asc-0001",
      email: "HOMEOWNER@example.com",
    }).confirmationNumber,
    "ASC-0001",
  );
  assert.equal(
    customerRequestLookupSchema.parse({
      confirmationNumber: "asc-20260731-abc123",
      email: "HOMEOWNER@example.com",
    }).confirmationNumber,
    "ASC-20260731-ABC123",
  );
});

test("customer priority wording distinguishes urgent, standard, and routine work", () => {
  assert.equal(getCustomerPriorityPresentation("high").label, "High priority");
  assert.equal(
    getCustomerPriorityPresentation("standard").label,
    "Standard priority",
  );
  assert.equal(getCustomerPriorityPresentation("low").label, "Routine priority");
});

test("an information follow-up is the active homeowner next step", () => {
  const steps = getCustomerProgressSteps({
    stage: "additional_information_needed",
    hasAppointment: false,
  });

  assert.equal(steps[1]?.title, "More information needed");
  assert.equal(steps[1]?.state, "active");
  assert.equal(steps[2]?.state, "upcoming");
});

test("a manager-approved inspection makes scheduling the active next step", () => {
  const steps = getCustomerProgressSteps({
    stage: "inspection_scheduled",
    hasAppointment: true,
  });

  assert.equal(steps[1]?.state, "complete");
  assert.equal(steps[2]?.title, "Inspection scheduled");
  assert.equal(steps[2]?.state, "active");
});

test("a completed inspection is not presented as an upcoming appointment", () => {
  const steps = getCustomerProgressSteps({
    stage: "inspection_completed",
    hasAppointment: true,
  });

  assert.equal(steps[2]?.title, "Inspection completed");
  assert.equal(steps[2]?.state, "complete");
  assert.equal(steps[3]?.state, "active");
});
