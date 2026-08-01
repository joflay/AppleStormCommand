import { getDashboardData } from "@/lib/dashboard/get-dashboard-data";
import { getDatabasePool } from "@/lib/db/pool";

async function smokeDashboard(): Promise<void> {
  const data = await getDashboardData();

  if (data.requests.length !== 90) {
    throw new Error(
      `Dashboard expected 90 requests, received ${data.requests.length}.`,
    );
  }
  if (data.inspectors.length !== 6) {
    throw new Error(
      `Dashboard expected 6 inspectors, received ${data.inspectors.length}.`,
    );
  }
  if (
    data.inspectors.some(
      ({ zoneIds, zoneNames }) =>
        zoneIds.length !== 1 || zoneNames.length !== 1,
    )
  ) {
    throw new Error(
      "Dashboard expected one seeded neighborhood zone per inspector.",
    );
  }
  if (data.neighborhoodZones.some(({ coverageCount }) => coverageCount !== 2)) {
    throw new Error(
      "Dashboard expected two inspectors assigned to every neighborhood zone.",
    );
  }
  if (data.neighborhoodZones.length !== 3) {
    throw new Error(
      `Dashboard expected 3 neighborhood zones, received ${data.neighborhoodZones.length}.`,
    );
  }
  const requiredZoneNames = new Set([
    "Pearland Town Center",
    "Pomona",
    "SouthLake",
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
      [
        "Shadow Creek",
        "Silverlake",
        "Old Townsite",
        "Green Tee",
        "Southdown",
      ].includes(
        name,
      ),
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
  if (data.neighborhoodZones.some(({ owner }) => !owner)) {
    throw new Error(
      "Every seeded neighborhood zone must have a primary owner.",
    );
  }
  if (data.requests.some(({ owner }) => !owner)) {
    throw new Error(
      "Every seeded call must inherit a primary inspector from its zone.",
    );
  }
  const ownerByNeighborhood = new Map(
    data.neighborhoodZones.map((zone) => [
      zone.name,
      zone.owner?.inspectorId ?? null,
    ]),
  );
  if (
    data.requests.some(
      (request) =>
        request.owner?.inspectorId !==
        ownerByNeighborhood.get(request.neighborhood),
    )
  ) {
    throw new Error(
      "A dashboard call does not match its neighborhood-zone owner.",
    );
  }
  if (!data.requests.some(({ fullName }) => fullName === "Sarah Mitchell")) {
    throw new Error("Dashboard data is missing Sarah Mitchell.");
  }
  for (const zoneName of ["Pearland Town Center", "Pomona", "SouthLake"]) {
    const requestCount = data.requests.filter(
      ({ neighborhood }) => neighborhood === zoneName,
    ).length;
    if (requestCount !== 30) {
      throw new Error(
        `Dashboard expected 30 requests in ${zoneName}, received ${requestCount}.`,
      );
    }
  }

  console.log(
    JSON.stringify(
      {
        stormEvent: data.stormEvent.name,
        requests: data.requests.length,
        inspectors: data.inspectors.length,
        inspectorZoneCoverage: data.inspectors.map(
          ({
            fullName,
            zoneNames,
            primaryZoneNames,
            ownedOpenCalls,
            ownedAwaitingSchedule,
          }) => ({
            inspector: fullName,
            zones: zoneNames,
            primaryZones: primaryZoneNames,
            ownedOpenCalls,
            ownedAwaitingSchedule,
          }),
        ),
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
