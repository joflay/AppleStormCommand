import { coordinateIsInsidePolygon } from "@/lib/domain/neighborhood-zone-geometry";
import type { NeighborhoodZoneVertex } from "@/lib/domain/schemas";
import type { ExactGeocodingCandidate } from "@/lib/intake/address-geocoding";

export type MatchableNeighborhoodZone = {
  id: string;
  name: string;
  vertices: readonly NeighborhoodZoneVertex[];
};

export type MatchedNeighborhoodLocation = ExactGeocodingCandidate & {
  neighborhood: string;
  neighborhoodZoneId: string;
};

export function matchAddressToNeighborhoodZone(
  candidates: readonly ExactGeocodingCandidate[],
  zones: readonly MatchableNeighborhoodZone[],
): MatchedNeighborhoodLocation {
  const inZoneCandidates = candidates.flatMap((candidate) => {
    const matchingZones = zones.filter((zone) =>
      coordinateIsInsidePolygon(candidate, zone.vertices),
    );

    if (matchingZones.length > 1) {
      throw new Error(
        "The verified address falls inside overlapping active neighborhood zones. A manager must resolve the zone boundaries before this request can be saved.",
      );
    }

    const zone = matchingZones[0];
    return zone ? [{ candidate, zone }] : [];
  });

  if (inZoneCandidates.length === 0) {
    throw new Error(
      "The verified address is not inside an active neighborhood focus zone. The request was not saved.",
    );
  }

  const matchingZoneIds = new Set(
    inZoneCandidates.map(({ zone }) => zone.id),
  );

  if (matchingZoneIds.size > 1) {
    throw new Error(
      "OpenStreetMap returned address points in more than one active neighborhood zone. Check the address or have a manager review the zone boundaries.",
    );
  }

  const selected = inZoneCandidates[0]!;

  return {
    ...selected.candidate,
    neighborhood: selected.zone.name,
    neighborhoodZoneId: selected.zone.id,
  };
}
