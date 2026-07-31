import { getDashboardData } from "@/lib/dashboard/get-dashboard-data";
import { getDatabasePool } from "@/lib/db/pool";
import { dateKeyInTimeZone } from "@/lib/domain/time";
import { buildItineraryEmail } from "@/lib/itineraries/email-template";
import { getInspectorItinerary } from "@/lib/itineraries/inspector-itinerary";

async function smokeItinerary(): Promise<void> {
  const data = await getDashboardData();
  const contractor = data.inspectors.find(
    ({ fullName }) => fullName === "Jordan Lee",
  );

  if (!contractor) {
    throw new Error("Jordan Lee is missing from the active contractor list.");
  }
  if (contractor.email !== "clarkkentapple820@gmail.com") {
    throw new Error(
      `Jordan Lee has an unexpected itinerary address: ${contractor.email}.`,
    );
  }

  const serviceDate =
    contractor.nextItineraryServiceDate ??
    dateKeyInTimeZone(
      new Date(data.generatedAt),
      data.stormEvent.timezone,
    );
  const expectedStopCount = contractor.nextItineraryServiceDate
    ? contractor.nextItineraryStopCount
    : contractor.scheduledToday;
  const itinerary = await getInspectorItinerary({
    inspectorId: contractor.id,
    serviceDate,
  });
  const email = buildItineraryEmail(itinerary);

  if (itinerary.assignments.length !== expectedStopCount) {
    throw new Error(
      "The itinerary stop count does not match the dashboard route count.",
    );
  }
  if (!email.text || !email.html || !email.subject) {
    throw new Error("The itinerary email template was not rendered.");
  }

  console.log(
    JSON.stringify(
      {
        contractor: itinerary.inspector.fullName,
        recipient: itinerary.inspector.email,
        serviceDate: itinerary.serviceDate,
        approvedStops: itinerary.assignments.length,
        subject: email.subject,
        gmailDeliveryAttempted: false,
      },
      null,
      2,
    ),
  );
  await getDatabasePool().end();
}

smokeItinerary().catch((error: unknown) => {
  console.error("Contractor itinerary smoke test failed.");
  console.error(error);
  process.exitCode = 1;
});
