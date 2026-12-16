'use client';

import React, { useEffect, useRef } from 'react';
import L from 'leaflet';
import { GeoPoint } from '@/lib/types';

interface MapViewProps {
  pickup?: GeoPoint | null;
  dropoff?: GeoPoint | null;
  stops?: GeoPoint[];
  driverLocation?: { lat: number; lng: number } | null;
  onMapClick?: (lat: number, lng: number) => void;
  onRouteCalculated?: (metrics: {
    distanceKm: number;
    durationMins: number;
    coords: [number, number][];
  }) => void;
  heightClass?: string;
}

function createPinIcon(color: string, label: string) {
  return L.divIcon({
    className: 'custom-map-pin',
    html: `<div style="background:${color};color:#fff;width:28px;height:28px;border-radius:9999px;display:flex;align-items:center;justify-content:center;font-size:12px;font-weight:700;border:2.5px solid #fff;box-shadow:0 4px 10px rgba(0,0,0,0.35);">${label}</div>`,
    iconSize: [28, 28],
    iconAnchor: [14, 14],
  });
}

function createCarIcon() {
  return L.divIcon({
    className: 'custom-car-pin',
    html: `<div style="background:#0f172a;color:#38bdf8;width:34px;height:34px;border-radius:10px;display:flex;align-items:center;justify-content:center;font-size:16px;border:2.5px solid #38bdf8;box-shadow:0 6px 14px rgba(15,23,42,0.45);">🚕</div>`,
    iconSize: [34, 34],
    iconAnchor: [17, 17],
  });
}

export default function MapView({
  pickup,
  dropoff,
  stops = [],
  driverLocation,
  onMapClick,
  onRouteCalculated,
  heightClass = 'h-[420px]',
}: MapViewProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const layerGroupRef = useRef<L.LayerGroup | null>(null);
  const driverMarkerRef = useRef<L.Marker | null>(null);
  const onMapClickRef = useRef(onMapClick);
  const onRouteRef = useRef(onRouteCalculated);

  onMapClickRef.current = onMapClick;
  onRouteRef.current = onRouteCalculated;

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const map = L.map(containerRef.current, {
      center: [40.754, -73.984],
      zoom: 13,
      zoomControl: true,
    });

    L.tileLayer('https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png', {
      attribution: '&copy; OpenStreetMap &copy; CARTO',
      maxZoom: 19,
    }).addTo(map);

    const layerGroup = L.layerGroup().addTo(map);
    map.on('click', (e: L.LeafletMouseEvent) => {
      if (onMapClickRef.current) {
        onMapClickRef.current(e.latlng.lat, e.latlng.lng);
      }
    });

    mapRef.current = map;
    layerGroupRef.current = layerGroup;

    return () => {
      map.remove();
      mapRef.current = null;
      layerGroupRef.current = null;
      driverMarkerRef.current = null;
    };
  }, []);

  // Update markers & OSRM road route
  useEffect(() => {
    const map = mapRef.current;
    const group = layerGroupRef.current;
    if (!map || !group) return;

    group.clearLayers();

    const points: [number, number][] = [];
    if (pickup) {
      L.marker([pickup.lat, pickup.lng], { icon: createPinIcon('#10b981', 'P') })
        .bindPopup(`<b>Pickup:</b> ${pickup.address}`)
        .addTo(group);
      points.push([pickup.lat, pickup.lng]);
    }

    stops.forEach((s, idx) => {
      L.marker([s.lat, s.lng], { icon: createPinIcon('#f59e0b', `${idx + 1}`) })
        .bindPopup(`<b>Stop ${idx + 1}:</b> ${s.address}`)
        .addTo(group);
      points.push([s.lat, s.lng]);
    });

    if (dropoff) {
      L.marker([dropoff.lat, dropoff.lng], { icon: createPinIcon('#ef4444', 'D') })
        .bindPopup(`<b>Drop-off:</b> ${dropoff.address}`)
        .addTo(group);
      points.push([dropoff.lat, dropoff.lng]);
    }

    let cancelled = false;

    async function drawRoute() {
      if (points.length < 2) {
        if (points.length === 1) {
          map?.setView(points[0], 14);
        }
        return;
      }

      const waypoints = [pickup!, ...stops, dropoff!].filter(Boolean);
      const osrmCoords = waypoints.map((w) => `${w.lng},${w.lat}`).join(';');

      try {
        const res = await fetch(
          `https://router.project-osrm.org/route/v1/driving/${osrmCoords}?overview=full&geometries=geojson`
        );
        if (!res.ok) throw new Error('OSRM unavailable');
        const json = await res.json();
        const route = json.routes?.[0];
        if (!route || cancelled) throw new Error('No route found');

        const latLngs: [number, number][] = route.geometry.coordinates.map(
          ([lng, lat]: [number, number]) => [lat, lng]
        );

        const polyline = L.polyline(latLngs, {
          color: '#0284c7',
          weight: 5,
          opacity: 0.9,
        }).addTo(group!);

        map!.fitBounds(polyline.getBounds().pad(0.2));

        if (onRouteRef.current) {
          onRouteRef.current({
            distanceKm: Number((route.distance / 1000).toFixed(2)),
            durationMins: Math.max(3, Math.round(route.duration / 60)),
            coords: latLngs,
          });
        }
      } catch {
        if (cancelled || !group || !map) return;
        // Fallback straight-line polyline if OSRM is unreachable
        const fallbackLine = L.polyline(points, {
          color: '#0284c7',
          weight: 4,
          dashArray: '8, 8',
        }).addTo(group);
        map.fitBounds(fallbackLine.getBounds().pad(0.25));
      }
    }

    drawRoute();

    return () => {
      cancelled = true;
    };
  }, [pickup, dropoff, stops]);

  // Update live driver GPS marker smoothly
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    if (!driverLocation) {
      if (driverMarkerRef.current) {
        driverMarkerRef.current.remove();
        driverMarkerRef.current = null;
      }
      return;
    }

    if (!driverMarkerRef.current) {
      driverMarkerRef.current = L.marker([driverLocation.lat, driverLocation.lng], {
        icon: createCarIcon(),
      })
        .bindPopup('<b>Driver Live Location</b>')
        .addTo(map);
    } else {
      driverMarkerRef.current.setLatLng([driverLocation.lat, driverLocation.lng]);
    }
  }, [driverLocation]);

  return (
    <div
      ref={containerRef}
      className={`w-full ${heightClass} rounded-2xl overflow-hidden border border-slate-200 shadow-inner bg-slate-100`}
    />
  );
}
