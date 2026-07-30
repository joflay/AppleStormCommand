export type GeographicCoordinate = {
  latitude: number;
  longitude: number;
};

export function coordinateIsInsidePolygon(
  coordinate: GeographicCoordinate,
  vertices: readonly GeographicCoordinate[],
): boolean {
  const boundaryTolerance = 1e-10;
  let inside = false;

  for (
    let currentIndex = 0, previousIndex = vertices.length - 1;
    currentIndex < vertices.length;
    previousIndex = currentIndex++
  ) {
    const current = vertices[currentIndex]!;
    const previous = vertices[previousIndex]!;
    const segmentLongitude = current.longitude - previous.longitude;
    const segmentLatitude = current.latitude - previous.latitude;
    const coordinateLongitude =
      coordinate.longitude - previous.longitude;
    const coordinateLatitude = coordinate.latitude - previous.latitude;
    const crossProduct =
      coordinateLongitude * segmentLatitude -
      coordinateLatitude * segmentLongitude;
    const dotProduct =
      coordinateLongitude * segmentLongitude +
      coordinateLatitude * segmentLatitude;
    const segmentLengthSquared =
      segmentLongitude * segmentLongitude +
      segmentLatitude * segmentLatitude;

    if (
      Math.abs(crossProduct) <= boundaryTolerance &&
      dotProduct >= -boundaryTolerance &&
      dotProduct <= segmentLengthSquared + boundaryTolerance
    ) {
      return true;
    }

    const crossesLatitude =
      current.latitude > coordinate.latitude !==
      previous.latitude > coordinate.latitude;

    if (!crossesLatitude) {
      continue;
    }

    const boundaryLongitude =
      ((previous.longitude - current.longitude) *
        (coordinate.latitude - current.latitude)) /
        (previous.latitude - current.latitude) +
      current.longitude;

    if (coordinate.longitude < boundaryLongitude) {
      inside = !inside;
    }
  }

  return inside;
}
