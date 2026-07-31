"use client";

import {
  LoaderCircle,
  Move,
  Plus,
  Save,
  Undo2,
  X,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type {
  Map as LeafletMap,
  Marker as LeafletMarker,
} from "leaflet";

import type {
  DashboardNeighborhoodZone,
  DashboardRequest,
} from "@/lib/dashboard/types";
import { coordinateIsInsidePolygon } from "@/lib/domain/neighborhood-zone-geometry";
import { PEARLAND_SERVICE_AREA } from "@/lib/domain/service-area";

const OPENSTREETMAP_TILE_URL =
  process.env.NEXT_PUBLIC_OPENSTREETMAP_TILE_URL ??
  "https://tile.openstreetmap.org/{z}/{x}/{y}.png";

function markerColor(request: DashboardRequest): string {
  if (["inspection_completed", "completed"].includes(request.stage)) {
    return "#59615b";
  }

  if (request.assignment) {
    return "#476780";
  }

  if (request.analysis.urgency === "high") {
    return "#d3543f";
  }

  if (request.analysis.urgency === "low") {
    return "#9da39e";
  }

  return "#d89b3c";
}

type ZoneVertices = DashboardNeighborhoodZone["vertices"];

type DashboardMapProps = {
  center: [number, number];
  requests: DashboardRequest[];
  zones: DashboardNeighborhoodZone[];
  selectedRequestId: string | null;
  onSelectRequest: (requestId: string) => void;
  onCreateZone: (name: string, vertices: ZoneVertices) => Promise<void>;
  onUpdateZone: (zoneId: string, vertices: ZoneVertices) => Promise<void>;
};

export function DashboardMap({
  center,
  requests,
  zones,
  selectedRequestId,
  onSelectRequest,
  onCreateZone,
  onUpdateZone,
}: DashboardMapProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const draftVerticesRef = useRef<ZoneVertices | null>(null);
  const creationVerticesRef = useRef<ZoneVertices>([]);
  const undoCreationVertexRef = useRef<(() => void) | null>(null);
  const dirtyRef = useRef(false);
  const viewRef = useRef<{
    latitude: number;
    longitude: number;
    zoom: number;
  } | null>(null);
  const [editingZoneId, setEditingZoneId] = useState<string | null>(
    null,
  );
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [editError, setEditError] = useState<string | null>(null);
  const [creatingZone, setCreatingZone] = useState(false);
  const [newZoneName, setNewZoneName] = useState("");
  const [creationVertexCount, setCreationVertexCount] = useState(0);
  const [createError, setCreateError] = useState<string | null>(null);
  const [mapStatus, setMapStatus] = useState<
    "loading" | "ready" | "error"
  >("loading");
  const [mapError, setMapError] = useState<string | null>(null);
  const [mapRetryKey, setMapRetryKey] = useState(0);
  const editingZone =
    zones.find(({ id }) => id === editingZoneId) ?? null;

  useEffect(() => {
    if (!containerRef.current) {
      return;
    }

    let disposed = false;
    let cleanup: (() => void) | undefined;
    let registeredUndo: (() => void) | null = null;
    let mapInstance: LeafletMap | null = null;
    let tileTimeoutId: number | undefined;

    setMapStatus("loading");
    setMapError(null);

    void import("leaflet")
      .then((leafletModule) => {
        if (disposed || !containerRef.current) {
          return;
        }

        const L = leafletModule.default ?? leafletModule;
      const savedView = viewRef.current;
      const map = L.map(containerRef.current, {
        zoomControl: false,
        attributionControl: true,
        minZoom: 10,
      }).setView(
        savedView
          ? [savedView.latitude, savedView.longitude]
          : center,
        savedView?.zoom ?? 12,
      );
      mapInstance = map;

      L.control.zoom({ position: "bottomright" }).addTo(map);
      const tileLayer = L.tileLayer(OPENSTREETMAP_TILE_URL, {
        attribution:
          '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
        maxZoom: 19,
      });
      let failedTileCount = 0;
      let receivedTile = false;
      const markTileReady = () => {
        if (disposed || receivedTile) {
          return;
        }
        receivedTile = true;
        setMapStatus("ready");
        setMapError(null);
      };
      const markTileError = () => {
        if (disposed || receivedTile) {
          return;
        }
        failedTileCount += 1;
        if (failedTileCount >= 3) {
          setMapStatus("error");
          setMapError(
            "Live OpenStreetMap tiles could not be loaded. Check this browser's network or content-blocking settings, then retry.",
          );
        }
      };

      tileLayer.on("tileload", markTileReady);
      tileLayer.on("tileerror", markTileError);
      tileLayer.addTo(map);
      tileTimeoutId = window.setTimeout(() => {
        if (!disposed && !receivedTile) {
          setMapStatus("error");
          setMapError(
            "Live OpenStreetMap tiles did not respond. Check the network connection, then retry.",
          );
        }
      }, 12_000);

      const bounds = L.latLngBounds([]);

      function markZoneDirty() {
        dirtyRef.current = true;
        setDirty(true);
        setEditError(null);
      }

      for (const zone of zones) {
        const isEditing = zone.id === editingZoneId;
        const vertices =
          isEditing && draftVerticesRef.current
            ? draftVerticesRef.current
            : zone.vertices;
        const latLngs = vertices.map(
          ({ latitude, longitude }) =>
            [latitude, longitude] as [number, number],
        );
        const visibleRequests = requests.filter((request) =>
          coordinateIsInsidePolygon(request, vertices),
        );
        const urgentCount = visibleRequests.filter(
          (request) => request.analysis.urgency === "high",
        ).length;
        const ownershipLabel = zone.owner
          ? `Owner: ${zone.owner.inspectorName}`
          : "Unstaffed";
        const zoneColor =
          !zone.owner
            ? "#d89b3c"
            : urgentCount > 0 || isEditing
            ? zone.accentColor
            : "#626862";
        const polygon = L.polygon(latLngs, {
          className: "asc-neighborhood-zone",
          color: zoneColor,
          weight: isEditing ? 3 : 1.5,
          opacity: isEditing ? 1 : 0.7,
          fillColor: zoneColor,
          fillOpacity: isEditing ? 0.13 : 0.055,
          dashArray: isEditing ? undefined : "5 5",
          interactive: !creatingZone,
        }).addTo(map);

        polygon.bindTooltip(
          `${zone.name} · ${ownershipLabel} · ${visibleRequests.length} visible`,
          {
            permanent: true,
            direction: "center",
            className: "asc-neighborhood-label",
          },
        );
        const updateZoneTooltip = (nextVertices: ZoneVertices) => {
          const visibleCount = requests.filter((request) =>
            coordinateIsInsidePolygon(request, nextVertices),
          ).length;
          polygon.setTooltipContent(
            `${zone.name} · ${ownershipLabel} · ${visibleCount} visible`,
          );
        };

        if (!creatingZone) {
          polygon.on("click", (event) => {
            L.DomEvent.stopPropagation(event);
            if (isEditing) {
              return;
            }
            if (
              dirtyRef.current &&
              !window.confirm(
                "Discard the unsaved neighborhood-zone changes?",
              )
            ) {
              return;
            }

            draftVerticesRef.current = zone.vertices.map((vertex) => ({
              ...vertex,
            }));
            dirtyRef.current = false;
            setDirty(false);
            setEditError(null);
            setEditingZoneId(zone.id);
          });
        }
        bounds.extend(polygon.getBounds());

        if (!isEditing) {
          continue;
        }

        polygon.bringToFront();
        const vertexIcon = L.divIcon({
          className: "asc-zone-handle-shell",
          html: '<span class="asc-zone-vertex-handle"></span>',
          iconSize: [18, 18],
          iconAnchor: [9, 9],
        });
        const moveIcon = L.divIcon({
          className: "asc-zone-handle-shell",
          html: '<span class="asc-zone-move-handle" aria-hidden="true">✥</span>',
          iconSize: [34, 34],
          iconAnchor: [17, 17],
        });
        const vertexMarkers: LeafletMarker[] = [];
        const moveMarker = L.marker(
          polygon.getBounds().getCenter(),
          {
            icon: moveIcon,
            draggable: true,
            keyboard: true,
            title: `Drag to move the entire ${zone.name} neighborhood zone`,
            zIndexOffset: 1_100,
          },
        ).addTo(map);

        vertices.forEach((vertex, index) => {
          const marker = L.marker(
            [vertex.latitude, vertex.longitude],
            {
              icon: vertexIcon,
              draggable: true,
              keyboard: true,
              title: `Drag vertex ${index + 1} to reshape ${zone.name}`,
              zIndexOffset: 1_200,
            },
          ).addTo(map);

          marker.on("drag", () => {
            const point = marker.getLatLng();
            const current =
              draftVerticesRef.current ?? vertices.map((item) => ({
                ...item,
              }));
            const next = current.map((item, itemIndex) =>
              itemIndex === index
                ? {
                    latitude: point.lat,
                    longitude: point.lng,
                  }
                : item,
            );
            draftVerticesRef.current = next;
            polygon.setLatLngs(
              next.map(({ latitude, longitude }) => [
                latitude,
                longitude,
              ]),
            );
            updateZoneTooltip(next);
            moveMarker?.setLatLng(polygon.getBounds().getCenter());
            markZoneDirty();
          });
          vertexMarkers.push(marker);
        });

        let moveOrigin:
          | {
              latitude: number;
              longitude: number;
              vertices: ZoneVertices;
            }
          | undefined;

        moveMarker.on("dragstart", () => {
          const point = moveMarker.getLatLng();
          moveOrigin = {
            latitude: point.lat,
            longitude: point.lng,
            vertices: (
              draftVerticesRef.current ?? vertices
            ).map((vertex) => ({ ...vertex })),
          };
        });
        moveMarker.on("drag", () => {
          if (!moveOrigin) {
            return;
          }

          const point = moveMarker.getLatLng();
          const latitudeDelta = point.lat - moveOrigin.latitude;
          const longitudeDelta = point.lng - moveOrigin.longitude;
          const next = moveOrigin.vertices.map((vertex) => ({
            latitude: vertex.latitude + latitudeDelta,
            longitude: vertex.longitude + longitudeDelta,
          }));
          draftVerticesRef.current = next;
          polygon.setLatLngs(
            next.map(({ latitude, longitude }) => [
              latitude,
              longitude,
            ]),
          );
          updateZoneTooltip(next);
          vertexMarkers.forEach((marker, index) => {
            const vertex = next[index]!;
            marker.setLatLng([vertex.latitude, vertex.longitude]);
          });
          markZoneDirty();
        });
      }

      for (const request of requests) {
        const selected = request.id === selectedRequestId;
        const color = markerColor(request);
        const icon = L.divIcon({
          className: "asc-map-marker-shell",
          html: `<span class="asc-map-marker${selected ? " is-selected" : ""}" style="--marker-color:${color}"><span></span></span>`,
          iconSize: [28, 28],
          iconAnchor: [14, 14],
        });
        const marker = L.marker(
          [request.latitude, request.longitude],
          {
            icon,
            title: `${request.confirmationNumber} — ${request.fullName}`,
            interactive: !creatingZone,
            keyboard: !creatingZone,
          },
        );
        if (!creatingZone) {
          marker.on("click", () => onSelectRequest(request.id));
        }
        marker.addTo(map);
        bounds.extend([request.latitude, request.longitude]);
      }

      if (creatingZone) {
        const mapContainer = map.getContainer();
        mapContainer.classList.add("asc-zone-drawing");
        const creationShape = L.polygon([], {
          className: "asc-neighborhood-zone is-creating",
          color: "#c8342e",
          weight: 3,
          opacity: 1,
          fillColor: "#c8342e",
          fillOpacity: 0,
          dashArray: "7 5",
          interactive: false,
        }).addTo(map);
        const creationMarkers: LeafletMarker[] = [];
        const creationVertexIcon = L.divIcon({
          className: "asc-zone-handle-shell",
          html: '<span class="asc-zone-vertex-handle"></span>',
          iconSize: [18, 18],
          iconAnchor: [9, 9],
        });

        function updateCreationShape() {
          const vertices = creationVerticesRef.current;
          creationShape.setLatLngs(
            vertices.map(({ latitude, longitude }) => [
              latitude,
              longitude,
            ]),
          );
          creationShape.setStyle({
            fillOpacity: vertices.length >= 3 ? 0.15 : 0,
          });
        }

        function createVertexMarker(
          vertex: ZoneVertices[number],
          index: number,
        ): LeafletMarker {
          const marker = L.marker(
            [vertex.latitude, vertex.longitude],
            {
              icon: creationVertexIcon,
              draggable: true,
              keyboard: true,
              title: `Drag vertex ${index + 1} to position the new neighborhood zone`,
              zIndexOffset: 1_300,
            },
          ).addTo(map);

          marker.on("drag", () => {
            const point = marker.getLatLng();
            creationVerticesRef.current =
              creationVerticesRef.current.map(
                (currentVertex, vertexIndex) =>
                  vertexIndex === index
                    ? {
                        latitude: point.lat,
                        longitude: point.lng,
                      }
                    : currentVertex,
              );
            updateCreationShape();
            setCreateError(null);
          });

          return marker;
        }

        creationVerticesRef.current.forEach((vertex, index) => {
          creationMarkers.push(createVertexMarker(vertex, index));
        });
        updateCreationShape();

        map.on("click", (event) => {
          if (creationVerticesRef.current.length >= 24) {
            setCreateError(
              "A neighborhood zone can contain at most 24 vertices.",
            );
            return;
          }

          const zoneBounds =
            PEARLAND_SERVICE_AREA.neighborhoodZoneBounds;
          if (
            event.latlng.lat < zoneBounds.south ||
            event.latlng.lat > zoneBounds.north ||
            event.latlng.lng < zoneBounds.west ||
            event.latlng.lng > zoneBounds.east
          ) {
            setCreateError(
              "Place every vertex inside the Pearland–Manvel demonstration service area.",
            );
            return;
          }

          const vertex = {
            latitude: event.latlng.lat,
            longitude: event.latlng.lng,
          };
          const index = creationVerticesRef.current.length;
          creationVerticesRef.current = [
            ...creationVerticesRef.current,
            vertex,
          ];
          creationMarkers.push(createVertexMarker(vertex, index));
          updateCreationShape();
          setCreationVertexCount(creationVerticesRef.current.length);
          setCreateError(null);
        });

        registeredUndo = () => {
          if (creationVerticesRef.current.length === 0) {
            return;
          }

          creationVerticesRef.current =
            creationVerticesRef.current.slice(0, -1);
          creationMarkers.pop()?.remove();
          updateCreationShape();
          setCreationVertexCount(creationVerticesRef.current.length);
          setCreateError(null);
        };
        undoCreationVertexRef.current = registeredUndo;
      }

      if (!savedView) {
        if (bounds.isValid()) {
          map.fitBounds(bounds.pad(0.08), {
            maxZoom: 13,
            animate: false,
          });
        }
      }

      const selectedRequest = requests.find(
        (request) => request.id === selectedRequestId,
      );

      if (selectedRequest) {
        map.panTo(
          [selectedRequest.latitude, selectedRequest.longitude],
          { animate: true },
        );
      }

      const rememberView = () => {
        const mapCenter = map.getCenter();
        viewRef.current = {
          latitude: mapCenter.lat,
          longitude: mapCenter.lng,
          zoom: map.getZoom(),
        };
      };
      map.on("moveend zoomend", rememberView);
      window.setTimeout(() => map.invalidateSize(), 0);
      cleanup = () => {
        if (tileTimeoutId !== undefined) {
          window.clearTimeout(tileTimeoutId);
        }
        rememberView();
        map.getContainer().classList.remove("asc-zone-drawing");
        if (undoCreationVertexRef.current === registeredUndo) {
          undoCreationVertexRef.current = null;
        }
        map.remove();
      };
      })
      .catch((error: unknown) => {
        console.error("Unable to initialize the dashboard map", error);
        mapInstance?.remove();
        mapInstance = null;
        if (!disposed) {
          setMapStatus("error");
          setMapError(
            "The interactive map could not start. Retry the map or reload the dashboard.",
          );
        }
      });

    return () => {
      disposed = true;
      if (tileTimeoutId !== undefined) {
        window.clearTimeout(tileTimeoutId);
      }
      cleanup?.();
    };
  }, [
    center,
    creatingZone,
    editingZoneId,
    onSelectRequest,
    mapRetryKey,
    requests,
    selectedRequestId,
    zones,
  ]);

  function cancelEditing() {
    draftVerticesRef.current = null;
    dirtyRef.current = false;
    setDirty(false);
    setEditError(null);
    setEditingZoneId(null);
  }

  function startCreating() {
    creationVerticesRef.current = [];
    setCreationVertexCount(0);
    setNewZoneName("");
    setCreateError(null);
    setCreatingZone(true);
  }

  function cancelCreating() {
    creationVerticesRef.current = [];
    undoCreationVertexRef.current = null;
    setCreationVertexCount(0);
    setNewZoneName("");
    setCreateError(null);
    setCreatingZone(false);
  }

  async function saveCreating() {
    const name = newZoneName.trim();
    const vertices = creationVerticesRef.current;

    if (name.length < 2) {
      setCreateError("Enter a neighborhood zone name.");
      return;
    }
    if (vertices.length < 3) {
      setCreateError(
        "Place at least three vertices on the map before saving.",
      );
      return;
    }

    setSaving(true);
    setCreateError(null);
    try {
      await onCreateZone(
        name,
        vertices.map((vertex) => ({ ...vertex })),
      );
      creationVerticesRef.current = [];
      undoCreationVertexRef.current = null;
      setCreationVertexCount(0);
      setNewZoneName("");
      setCreatingZone(false);
    } catch (error) {
      setCreateError(
        error instanceof Error
          ? error.message
          : "The neighborhood zone could not be created.",
      );
    } finally {
      setSaving(false);
    }
  }

  async function saveEditing() {
    if (
      !editingZoneId ||
      !draftVerticesRef.current ||
      !dirtyRef.current
    ) {
      return;
    }

    setSaving(true);
    setEditError(null);
    try {
      await onUpdateZone(editingZoneId, draftVerticesRef.current);
      draftVerticesRef.current = null;
      dirtyRef.current = false;
      setDirty(false);
      setEditingZoneId(null);
    } catch (error) {
      setEditError(
        error instanceof Error
          ? error.message
          : "The neighborhood zone could not be saved.",
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="relative h-full min-h-[420px] w-full overflow-hidden bg-[#e9ece7]">
      <div
        ref={containerRef}
        className="h-full w-full"
        aria-label="Map of synthetic storm requests and editable neighborhood focus zones in Pearland and Manvel, Texas"
      />
      {mapStatus === "loading" ? (
        <div className="pointer-events-none absolute inset-0 z-[650] grid place-items-center bg-white/55 backdrop-blur-[1px]">
          <span className="inline-flex items-center gap-2 rounded-xl border border-white bg-white/95 px-3 py-2 text-xs font-semibold text-slate-700 shadow-lg">
            <LoaderCircle className="size-4 animate-spin text-[var(--brand)]" />
            Loading live OpenStreetMap…
          </span>
        </div>
      ) : null}
      {mapStatus === "error" ? (
        <div className="absolute inset-x-3 top-3 z-[760] rounded-xl border border-amber-200 bg-white/96 p-3 shadow-xl backdrop-blur">
          <p className="text-xs font-bold text-amber-950">
            Live map unavailable
          </p>
          <p className="mt-1 text-[11px] leading-4 text-amber-900">
            {mapError}
          </p>
          <button
            type="button"
            onClick={() => setMapRetryKey((current) => current + 1)}
            className="mt-2 inline-flex h-8 items-center gap-1.5 rounded-lg bg-[var(--charcoal)] px-3 text-[11px] font-bold text-white"
          >
            <Undo2 className="size-3" />
            Retry live map
          </button>
        </div>
      ) : null}
      <div className="pointer-events-none absolute left-3 top-3 z-[700] max-w-[330px]">
        {editingZone ? (
          <div className="pointer-events-auto rounded-xl border border-red-200 bg-white/96 p-3 shadow-xl backdrop-blur">
            <div className="flex items-start gap-2.5">
              <span className="mt-0.5 grid size-8 shrink-0 place-items-center rounded-lg bg-[var(--brand-soft)] text-[var(--brand)]">
                <Move className="size-4" />
              </span>
              <div>
                <p className="text-xs font-bold">
                  Editing {editingZone.name}
                </p>
                <p className="mt-1 text-[10px] leading-4 text-[var(--ink-muted)]">
                  Drag a red vertex to reshape the boundary. Drag the center
                  ✥ handle to move the entire neighborhood zone.
                </p>
              </div>
            </div>
            {editError ? (
              <p className="mt-2 rounded-lg bg-red-50 px-2.5 py-2 text-[10px] leading-4 text-red-800">
                {editError}
              </p>
            ) : null}
            <div className="mt-3 grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={cancelEditing}
                disabled={saving}
                className="inline-flex h-9 items-center justify-center gap-1.5 rounded-lg border border-[var(--line)] bg-white text-[11px] font-semibold disabled:opacity-50"
              >
                <X className="size-3.5" />
                Cancel
              </button>
              <button
                type="button"
                onClick={() => void saveEditing()}
                disabled={!dirty || saving}
                className="inline-flex h-9 items-center justify-center gap-1.5 rounded-lg bg-[var(--brand)] text-[11px] font-bold text-white disabled:opacity-45"
              >
                {saving ? (
                  <LoaderCircle className="size-3.5 animate-spin" />
                ) : (
                  <Save className="size-3.5" />
                )}
                Save zone
              </button>
            </div>
          </div>
        ) : creatingZone ? (
          <form
            className="pointer-events-auto rounded-xl border border-red-200 bg-white/96 p-3 shadow-xl backdrop-blur"
            onSubmit={(event) => {
              event.preventDefault();
              void saveCreating();
            }}
          >
            <div className="flex items-start gap-2.5">
              <span className="mt-0.5 grid size-8 shrink-0 place-items-center rounded-lg bg-[var(--brand-soft)] text-[var(--brand)]">
                <Plus className="size-4" />
              </span>
              <div className="min-w-0 flex-1">
                <label
                  htmlFor="new-zone-name"
                  className="text-xs font-bold"
                >
                  New neighborhood zone
                </label>
                <input
                  id="new-zone-name"
                  autoFocus
                  maxLength={80}
                  value={newZoneName}
                  onChange={(event) => {
                    setNewZoneName(event.target.value);
                    setCreateError(null);
                  }}
                  placeholder="Zone name"
                  className="mt-2 h-9 w-full rounded-lg border border-[var(--line)] bg-white px-2.5 text-xs outline-none focus:border-[var(--brand)]"
                />
                <p className="mt-2 text-[10px] leading-4 text-[var(--ink-muted)]">
                  Click the map to place vertices. Drag any red vertex to
                  adjust it. The final edge closes automatically.
                </p>
                <p className="mt-1 text-[10px] font-bold text-slate-600">
                  {creationVertexCount} vertices · minimum 3
                </p>
              </div>
            </div>
            {createError ? (
              <p className="mt-2 rounded-lg bg-red-50 px-2.5 py-2 text-[10px] leading-4 text-red-800">
                {createError}
              </p>
            ) : null}
            <div className="mt-3 grid grid-cols-3 gap-2">
              <button
                type="button"
                onClick={cancelCreating}
                disabled={saving}
                className="inline-flex h-9 items-center justify-center gap-1 rounded-lg border border-[var(--line)] bg-white text-[10px] font-semibold disabled:opacity-50"
              >
                <X className="size-3.5" />
                Cancel
              </button>
              <button
                type="button"
                onClick={() => undoCreationVertexRef.current?.()}
                disabled={creationVertexCount === 0 || saving}
                className="inline-flex h-9 items-center justify-center gap-1 rounded-lg border border-[var(--line)] bg-white text-[10px] font-semibold disabled:opacity-45"
              >
                <Undo2 className="size-3.5" />
                Undo
              </button>
              <button
                type="submit"
                disabled={
                  newZoneName.trim().length < 2 ||
                  creationVertexCount < 3 ||
                  saving
                }
                className="inline-flex h-9 items-center justify-center gap-1 rounded-lg bg-[var(--brand)] text-[10px] font-bold text-white disabled:opacity-45"
              >
                {saving ? (
                  <LoaderCircle className="size-3.5 animate-spin" />
                ) : (
                  <Save className="size-3.5" />
                )}
                Save
              </button>
            </div>
          </form>
        ) : (
          <div className="pointer-events-auto rounded-lg border border-white/70 bg-white/88 p-2.5 text-[10px] font-semibold text-slate-700 shadow-md backdrop-blur">
            <p>Click a neighborhood zone to move or reshape it.</p>
            <button
              type="button"
              onClick={startCreating}
              className="mt-2 inline-flex h-8 items-center gap-1.5 rounded-lg bg-[var(--charcoal)] px-2.5 text-[10px] font-bold text-white"
            >
              <Plus className="size-3.5" />
              Add neighborhood zone
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
