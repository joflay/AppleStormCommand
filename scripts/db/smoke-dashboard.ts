import { getDashboardData } from "@/lib/dashboard/get-dashboard-data";
import { getDatabasePool } from "@/lib/db/pool";

async function smokeDashboard(): Promise<void> {
  const data = await getDashboardData();

  if (data.requests.length !== 60) {
    throw new Error(
      `Dashboard expected 60 requests, received ${data.requests.length}.`,
    );
  }
  if (data.inspectors.length !== 4) {
    throw new Error(
      `Dashboard expected 4 inspectors, received ${data.inspectors.length}.`,
    );
  }
  if (data.neighborhoodZones.length < 4) {
    throw new Error(
      `Dashboard expected at least 4 neighborhood zones, received ${data.neighborhoodZones.length}.`,
    );
  }
  const requiredZoneNames = new Set([
    "Southdown",
    "Green Tee",
    "Pearland Town Center",
    "Pomona",
  ]);
  for (const zone of data.neighborhoodZones) {
    requiredZoneNames.delete(zone.name);
  }
  if (requiredZoneNames.size > 0) {
    throw new Error(
      `Dashboard is missing required neighborhood zones: ${[...requiredZoneNames].join(", ")}.`,
    );
  }
  if (
    data.neighborhoodZones.some(({ name }) =>
      ["Shadow Creek", "Silverlake", "Old Townsite"].includes(name),
    )
  ) {
    throw new Error("Dashboard returned a retired neighborhood zone.");
  }
  if (
    data.neighborhoodZones.some(({ vertices }) => vertices.length < 3)
  ) {
    throw new Error(
      "Dashboard returned a neighborhood zone without a usable polygon.",
    );
  }
  if (!data.requests.some(({ fullName }) => fullName === "Sarah Mitchell")) {
    throw new Error("Dashboard data is missing Sarah Mitchell.");
  }
  for (const zoneName of [
    "Southdown",
    "Green Tee",
    "Pearland Town Center",
    "Pomona",
  ]) {
    const requestCount = data.requests.filter(
      ({ neighborhood }) => neighborhood === zoneName,
    ).length;
    if (requestCount !== 15) {
      throw new Error(
        `Dashboard expected 15 requests in ${zoneName}, received ${requestCount}.`,
      );
    }
  }

  console.log(
    JSON.stringify(
      {
        stormEvent: data.stormEvent.name,
        requests: data.requests.length,
        inspectors: data.inspectors.length,
        neighborhoodZones: data.neighborhoodZones.map(
          ({ name, vertices }) => ({
            name,
            vertices: vertices.length,
          }),
        ),
        metrics: data.metrics,
        urgencyCounts: data.urgencyCounts,
      },
      null,
      2,
    ),
  );
  await getDatabasePool().end();
}

smokeDashboard().catch((error: unknown) => {
  console.error("Dashboard data smoke test failed.");
  console.error(error);
  process.exitCode = 1;
});
