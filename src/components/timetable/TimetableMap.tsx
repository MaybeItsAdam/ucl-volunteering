"use client";

import { useEffect, useRef, useState } from "react";
import type { LayerGroup, Map as LeafletMap, Marker } from "leaflet";
import "leaflet/dist/leaflet.css";
import "maplibre-gl/dist/maplibre-gl.css";
import { openLayer } from "@/lib/layers";
import type { Point } from "@/lib/placeKey";

/** One thing listed in a pin's popup. */
export interface PinItem {
  id: string;
  title: string;
  href: string;
  external: boolean;
  /** Regular sessions and directory places are green; events are blue. */
  kind: "session" | "place" | "event";
  location: string | null;
  /** The grey line under the title: when, and who runs it. */
  detail: string;
}

export interface PinGroup {
  key: string;
  point: Point;
  items: PinItem[];
}

// UCL's main quad: where the map starts when nothing is pinned yet.
const UCL: [number, number] = [51.5246, -0.134];

// OpenFreeMap: free vector maps that need no key. The credit is the one it asks for.
const styleUrl = (dark: boolean) => `https://tiles.openfreemap.org/styles/${dark ? "dark" : "positron"}`;
const OSM_CREDIT = '<a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>';
const ATTRIBUTION = `<a href="https://openfreemap.org">OpenFreeMap</a> <a href="https://www.openmaptiles.org/">&copy; OpenMapTiles</a> Data from ${OSM_CREDIT}`;

// The vector map draws with WebGL; without it, OpenStreetMap's own picture tiles.
const hasWebGL = () => {
  const canvas = document.createElement("canvas");
  return Boolean(canvas.getContext("webgl2") || canvas.getContext("webgl"));
};

const isDark = () =>
  document.documentElement.dataset.theme === "dark" ||
  (document.documentElement.dataset.theme !== "light" && window.matchMedia("(prefers-color-scheme: dark)").matches);

const escape = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

function popupHtml(group: PinGroup): string {
  const rows = group.items
    .slice(0, 8)
    .map(
      (i) =>
        `<li><a href="${escape(i.href)}"${i.external ? ' target="_blank" rel="noreferrer"' : ""}>${escape(i.title)}</a>` +
        `<span>${escape(i.detail)}</span></li>`,
    )
    .join("");
  const more = group.items.length > 8 ? `<p>and ${group.items.length - 8} more</p>` : "";
  return `<div class="tt-popup"><strong>${escape(group.items[0].location ?? "")}</strong><ul>${rows}</ul>${more}</div>`;
}

/**
 * Places on a map (the timetable's week, or /opportunities). One pin per spot, numbered when several things
 * happen there; the selected item's pin is highlighted and opened. Leaflet
 * touches `window`, so it is loaded inside the effect, never on the server.
 */
export function TimetableMap({
  groups,
  selectedId,
  onSelect,
  className = "tt-map",
  label = "Map of this week's places",
}: {
  groups: PinGroup[];
  selectedId: string | null;
  onSelect: (itemId: string) => void;
  className?: string;
  label?: string;
}) {
  const box = useRef<HTMLDivElement>(null);
  const map = useRef<LeafletMap | null>(null);
  const layer = useRef<LayerGroup | null>(null);
  const markers = useRef(new Map<string, Marker>());
  const lib = useRef<typeof import("leaflet") | null>(null);
  const fitted = useRef("");
  const [ready, setReady] = useState(false);
  // The latest callback, so redrawing pins doesn't depend on its identity.
  const select = useRef(onSelect);
  useEffect(() => {
    select.current = onSelect;
  });

  // The map itself, once.
  useEffect(() => {
    let cancelled = false;
    let observer: MutationObserver | null = null;
    let closeLayer: (() => void) | null = null;
    void Promise.all([import("leaflet"), import("@maplibre/maplibre-gl-leaflet")]).then(([L, { maplibreGL }]) => {
      if (cancelled || !box.current) return;
      lib.current = L;
      const el = box.current;
      const m = L.map(el, { zoomControl: true, attributionControl: true, scrollWheelZoom: false, minZoom: 2, maxZoom: 19 }).setView(UCL, 13);
      let dark = isDark();
      el.dataset.tiles = dark ? "dark" : "light";
      const vector = hasWebGL()
        ? maplibreGL({ style: styleUrl(dark), attributionControl: { customAttribution: ATTRIBUTION } }).addTo(m)
        : null;
      if (!vector) L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", { attribution: `&copy; ${OSM_CREDIT}`, maxZoom: 19 }).addTo(m);
      // Follow the site's light/dark switch.
      observer = new MutationObserver(() => {
        if (isDark() === dark) return;
        dark = isDark();
        el.dataset.tiles = dark ? "dark" : "light";
        vector?.getMaplibreMap().setStyle(styleUrl(dark));
      });
      observer.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
      // Back closes an open popup first.
      m.on("popupopen", () => {
        closeLayer?.();
        closeLayer = openLayer(() => m.closePopup());
      });
      m.on("popupclose", () => closeLayer?.());
      layer.current = L.layerGroup().addTo(m);
      map.current = m;
      // Leaflet measures its box once; a sticky sidebar settles after first paint.
      requestAnimationFrame(() => m.invalidateSize());
      setReady(true);
    });
    return () => {
      cancelled = true;
      observer?.disconnect();
      closeLayer?.();
      map.current?.remove();
      map.current = null;
    };
  }, []);

  // The pins, whenever the week or the filters change.
  useEffect(() => {
    const L = lib.current;
    const m = map.current;
    if (!ready || !L || !m || !layer.current) return;
    layer.current.clearLayers();
    markers.current.clear();
    for (const group of groups) {
      const count = group.items.length;
      const icon = L.divIcon({
        className: "tt-pin-wrap",
        html: `<span class="tt-pin${group.items.some((i) => i.kind !== "event") ? " tt-pin-session" : ""}">${count > 1 ? count : ""}</span>`,
        iconSize: [26, 26],
        iconAnchor: [13, 13],
      });
      const marker = L.marker([group.point.lat, group.point.lng], { icon, title: group.items[0].location ?? "" })
        .bindPopup(popupHtml(group), { maxWidth: 280 })
        .on("click", () => select.current(group.items[0].id));
      marker.addTo(layer.current);
      for (const item of group.items) markers.current.set(item.id, marker);
    }
    // Fit to the pins when the set of places changes, not on every filter tweak within it.
    const signature = groups.map((g) => g.key).join("|");
    if (groups.length && signature !== fitted.current) {
      fitted.current = signature;
      const bounds = L.latLngBounds(groups.map((g) => [g.point.lat, g.point.lng] as [number, number]));
      m.fitBounds(bounds, { padding: [30, 30], maxZoom: 15 });
    }
  }, [groups, ready]);

  // The selected item's pin.
  useEffect(() => {
    const marker = selectedId ? markers.current.get(selectedId) : undefined;
    if (!marker || !map.current) return;
    map.current.panTo(marker.getLatLng(), { animate: true });
    marker.openPopup();
  }, [selectedId, groups, ready]);

  return <div ref={box} className={className} role="region" aria-label={label} />;
}
