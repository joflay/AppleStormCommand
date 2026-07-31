export const PEARLAND_SERVICE_AREA = {
  name: "Pearland–Manvel Storm Response Zone",
  city: "Pearland",
  cities: ["Pearland", "Manvel"] as const,
  state: "TX",
  stateName: "Texas",
  zipCodes: ["77584", "77578"] as const,
  center: {
    latitude: 29.5636,
    longitude: -95.32,
  },
  defaultZoom: 12,
  timezone: "America/Chicago",
  neighborhoodZoneBounds: {
    south: 29.45,
    west: -95.5,
    north: 29.68,
    east: -95.12,
  },
} as const;

export type ServiceAreaZipCode =
  (typeof PEARLAND_SERVICE_AREA.zipCodes)[number];

export type ServiceAreaCity =
  (typeof PEARLAND_SERVICE_AREA.cities)[number];

export type ServiceAreaCoordinate = {
  latitude: number;
  longitude: number;
};

export type NeighborhoodCluster = {
  name: string;
  city: ServiceAreaCity;
  zipCodes: readonly ServiceAreaZipCode[];
  latitude: number;
  longitude: number;
  zoneVertices: readonly ServiceAreaCoordinate[];
};

export const SERVICE_AREA_NEIGHBORHOODS = [
  {
    name: "Southdown",
    city: "Pearland",
    zipCodes: ["77584"],
    latitude: 29.5744,
    longitude: -95.3717,
    zoneVertices: [
      { latitude: 29.5805, longitude: -95.3839 },
      { latitude: 29.5805, longitude: -95.359 },
      { latitude: 29.574, longitude: -95.3578 },
      { latitude: 29.5687, longitude: -95.364 },
      { latitude: 29.5685, longitude: -95.3839 },
    ],
  },
  {
    name: "Pearland Town Center",
    city: "Pearland",
    zipCodes: ["77584"],
    latitude: 29.5555,
    longitude: -95.3939,
    zoneVertices: [
      { latitude: 29.5615, longitude: -95.403 },
      { latitude: 29.5615, longitude: -95.388 },
      { latitude: 29.5585, longitude: -95.3835 },
      { latitude: 29.551, longitude: -95.3835 },
      { latitude: 29.5505, longitude: -95.395 },
      { latitude: 29.5525, longitude: -95.403 },
    ],
  },
  {
    name: "Pomona",
    city: "Manvel",
    zipCodes: ["77578"],
    latitude: 29.5287,
    longitude: -95.4002,
    zoneVertices: [
      { latitude: 29.536, longitude: -95.417 },
      { latitude: 29.536, longitude: -95.387 },
      { latitude: 29.511, longitude: -95.387 },
      { latitude: 29.511, longitude: -95.417 },
    ],
  },
  {
    name: "SouthLake",
    city: "Manvel",
    zipCodes: ["77578"],
    latitude: 29.54235,
    longitude: -95.39497,
    zoneVertices: [
      {
        latitude: 29.548166564804674,
        longitude: -95.40022986397655,
      },
      {
        latitude: 29.548259899350874,
        longitude: -95.3899525737816,
      },
      {
        latitude: 29.5364430606043,
        longitude: -95.38954301410845,
      },
      {
        latitude: 29.53649906783685,
        longitude: -95.40042404837955,
      },
    ],
  },
] as const satisfies readonly NeighborhoodCluster[];

export const SERVICE_AREA = {
  name: PEARLAND_SERVICE_AREA.name,
  city: PEARLAND_SERVICE_AREA.city,
  cities: PEARLAND_SERVICE_AREA.cities,
  state: PEARLAND_SERVICE_AREA.state,
  timezone: PEARLAND_SERVICE_AREA.timezone,
  supportedZipCodes: PEARLAND_SERVICE_AREA.zipCodes,
  map: {
    center: PEARLAND_SERVICE_AREA.center,
    zoom: PEARLAND_SERVICE_AREA.defaultZoom,
  },
  neighborhoods: SERVICE_AREA_NEIGHBORHOODS,
} as const;

export type ServiceAreaNeighborhood =
  (typeof SERVICE_AREA.neighborhoods)[number];

export type ServiceAreaNeighborhoodName =
  ServiceAreaNeighborhood["name"];

export function isSupportedServiceAreaZipCode(
  value: string,
): value is ServiceAreaZipCode {
  return PEARLAND_SERVICE_AREA.zipCodes.some(
    (zipCode) => zipCode === value,
  );
}

export function isSupportedServiceAreaLocation(input: {
  city: string;
  state: string;
  zipCode: string;
}): boolean {
  const city = input.city.trim().toLowerCase();
  const zipCode = input.zipCode.slice(0, 5);

  return (
    input.state.toUpperCase() === PEARLAND_SERVICE_AREA.state &&
    isSupportedServiceAreaZipCode(zipCode) &&
    PEARLAND_SERVICE_AREA.cities.some(
      (supportedCity) => supportedCity.toLowerCase() === city,
    ) &&
    SERVICE_AREA_NEIGHBORHOODS.some(
      (neighborhood) =>
        neighborhood.city.toLowerCase() === city &&
        neighborhood.zipCodes.some(
          (supportedZipCode) => supportedZipCode === zipCode,
        ),
    )
  );
}
