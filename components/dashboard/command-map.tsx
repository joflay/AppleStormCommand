"use client";

import { useEffect, useRef } from "react";
import type {
  CircleMarker,
  Map as LeafletMap,
  TileLayer,
} from "leaflet";

import type { DashboardRequest } from "@/lib/dashboard/types";
import { SERVICE_AREA } from "@/lib/domain/service-area";

const OPENSTREETMAP_TILE_URL =
  process.env.NEXT_PUBLIC_OPENSTREETMAP_TILE_URL ??
  "https://tile.openstreetmap.org/{z}/{x}/{y}.png";

function markerColor(request: DashboardRequest): string {
  if (
    request.stage === "completed" ||
    request.stage === "inspection_completed"
  ) {
    return "#4f5651";
  }
  if (request.assignment) {
    return "#35775a";
  }
  if (request.analysis.urgency === "high") {
    return "#d4682d";
  }
  return "#5d7180";
}

export function CommandMap({
  requests,
  selectedRequestId,
  onSelectRequest,
}: {
  requests: DashboardRequest[];
  selectedRequestId: string | null;
  onSelectRequest: (requestId: string) => void;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<LeafletMap | null>(null);
  const tileLayerRef = useRef<TileLayer | null>(null);
  const markerRefs = useRef<CircleMarker[]>([]);

  useEffect(() => {
    let disposed = false;

    async function initializeMap() {
      if (!containerRef.current) {
        return;
      }

      const L = await import("leaflet");
      if (disposed || !containerRef.current) {
        return;
      }

      mapRef.current?.remove();
      const map = L.map(containerRef.current, {
        zoomControl: false,
        attributionControl: true,
      });
      mapRef.current = map;
      L.control.zoom({ position: "bottomright" }).addTo(map);
      tileLayerRef.current = L.tileLayer(
        OPENSTREETMAP_TILE_URL,
        {
          maxZoom: 18,
          attribution: "&copy; OpenStreetMap contributors",
        },
      ).addTo(map);

      for (const neighborhood of SERVICE_AREA.neighborhoods) {
        L.circle([neighborhood.latitude, neighborhood.longitude], {
          radius: 1_150,
          color: "#69736b",
          weight: 1,
          opacity: 0.24,
          fillColor: "#f7f8f6",
          fillOpacity: 0.14,
          interactive: false,
        })
          .addTo(map)
          .bindTooltip(neighborhood.name, {
            permanent: true,
            direction: "center",
            className: "neighborhood-label",
            opacity: 0.9,
          });
      }

      const markers = requests.map((request) => {
        const selected = request.id === selectedRequestId;
        const marker = L.circleMarker([request.latitude, request.longitude], {
          radius: selected ? 10 : 7,
          color: selected ? "#161817" : "#ffffff",
          weight: selected ? 3 : 2,
          fillColor: markerColor(request),
          fillOpacity: 0.96,
        });
        marker
          .addTo(map)
          .bindTooltip(
            `<strong>${request.confirmationNumber}</strong><br/>${request.fullName}`,
            { direction: "top", offset: [0, -6] },
          )
          .on("click", () => onSelectRequest(request.id));
        return marker;
      });
      markerRefs.current = markers;

      if (requests.length > 0) {
        const bounds = L.latLngBounds(
          requests.map((request) => [request.latitude, request.longitude]),
        );
        map.fitBounds(bounds, {
          padding: [28, 28],
          maxZoom: 13,
        });
      } else {
        map.setView(
          [
            SERVICE_AREA.map.center.latitude,
            SERVICE_AREA.map.center.longitude,
          ],
          SERVICE_AREA.map.zoom,
        );
      }
    }

    void initializeMap();

    return () => {
      disposed = true;
      markerRefs.current = [];
      tileLayerRef.current = null;
      mapRef.current?.remove();
      mapRef.current = null;
    };
  }, [onSelectRequest, requests, selectedRequestId]);

  return (
    <div className="relative h-full min-h-[390px] overflow-hidden rounded-[15px] bg-[#e8ece8]">
      <div
        ref={containerRef}
        className="absolute inset-0"
        aria-label="Map of synthetic Pearland and Manvel storm requests"
      />
      <div className="pointer-events-none absolute bottom-3 left-3 z-[500] flex flex-wrap gap-2 rounded-xl border border-white/80 bg-white/90 p-2 text-[10px] font-semibold text-slate-700 shadow-lg backdrop-blur">
        {[
          ["#d4682d", "High priority"],
          ["#5d7180", "Standard"],
          ["#35775a", "Scheduled"],
          ["#4f5651", "Completed"],
        ].map(([color, label]) => (
          <span key={label} className="flex items-center gap-1.5">
            <span
              className="size-2 rounded-full ring-2 ring-white"
              style={{ backgroundColor: color }}
            />
            {label}
          </span>
        ))}
      </div>
    </div>
  );
}
