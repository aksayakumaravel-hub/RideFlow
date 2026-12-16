'use client';

import React, { useEffect, useRef, useState } from 'react';
import { Crosshair, MapPin, Search } from 'lucide-react';
import { GeoPoint } from '@/lib/types';

export const PRESET_LOCATIONS: GeoPoint[] = [
  { address: 'Times Square, Manhattan, NY', lat: 40.758, lng: -73.9855 },
  { address: 'Grand Central Terminal, NY', lat: 40.7527, lng: -73.9772 },
  { address: 'Empire State Building, NY', lat: 40.7484, lng: -73.9857 },
  { address: 'Central Park South, NY', lat: 40.7661, lng: -73.9776 },
  { address: 'SoHo Broadway, NY', lat: 40.7233, lng: -74.003 },
  { address: 'Wall Street Financial District, NY', lat: 40.7074, lng: -74.0113 },
  { address: 'Brooklyn Bridge Plaza, NY', lat: 40.7061, lng: -73.9969 },
  { address: 'Penn Station, Midtown NY', lat: 40.7506, lng: -73.9935 },
];

interface LocationSearchProps {
  label: string;
  placeholder: string;
  value: GeoPoint | null;
  onChange: (point: GeoPoint) => void;
  dotColor?: string;
  allowGPS?: boolean;
}

export function LocationSearch({
  label,
  placeholder,
  value,
  onChange,
  dotColor = 'bg-emerald-500',
  allowGPS = false,
}: LocationSearchProps) {
  const [query, setQuery] = useState(value?.address || '');
  const [results, setResults] = useState<GeoPoint[]>([]);
  const [open, setOpen] = useState(false);
  const [searching, setSearching] = useState(false);
  const wrapperRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setQuery(value?.address || '');
  }, [value?.address]);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (wrapperRef.current && !wrapperRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  useEffect(() => {
    const trimmed = query.trim();
    if (!open) return;

    const presetMatches = PRESET_LOCATIONS.filter((p) =>
      p.address.toLowerCase().includes(trimmed.toLowerCase())
    );

    if (trimmed.length < 3) {
      setResults(presetMatches.length > 0 ? presetMatches : PRESET_LOCATIONS.slice(0, 5));
      return;
    }

    const timer = setTimeout(async () => {
      setSearching(true);
      try {
        const res = await fetch(
          `https://nominatim.openstreetmap.org/search?format=json&limit=5&q=${encodeURIComponent(
            trimmed
          )}`
        );
        if (!res.ok) throw new Error('Nominatim unavailable');
        const data = await res.json();
        const remote: GeoPoint[] = data.map(
          (item: { display_name: string; lat: string; lon: string }) => ({
            address: item.display_name.split(',').slice(0, 3).join(','),
            lat: Number(item.lat),
            lng: Number(item.lon),
          })
        );
        setResults([...presetMatches.slice(0, 2), ...remote].slice(0, 6));
      } catch {
        setResults(presetMatches);
      } finally {
        setSearching(false);
      }
    }, 350);

    return () => clearTimeout(timer);
  }, [query, open]);

  const handleUseCurrentLocation = () => {
    if (!navigator.geolocation) return;
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const lat = Number(pos.coords.latitude.toFixed(5));
        const lng = Number(pos.coords.longitude.toFixed(5));
        onChange({ address: `Current GPS (${lat}, ${lng})`, lat, lng });
        setOpen(false);
      },
      () => {
        onChange(PRESET_LOCATIONS[0]);
        setOpen(false);
      }
    );
  };

  return (
    <div ref={wrapperRef} className="relative">
      <label className="block text-xs font-semibold text-slate-600 mb-1">{label}</label>
      <div className="relative flex items-center">
        <span className={`absolute left-3 w-2.5 h-2.5 rounded-full ${dotColor}`} />
        <input
          type="text"
          value={query}
          onFocus={() => setOpen(true)}
          onChange={(e) => {
            setQuery(e.target.value);
            setOpen(true);
          }}
          placeholder={placeholder}
          className="w-full pl-8 pr-9 py-2.5 text-sm rounded-xl border border-slate-200 bg-white focus:outline-none focus:ring-2 focus:ring-sky-500 focus:border-sky-500"
        />
        {allowGPS ? (
          <button
            type="button"
            onClick={handleUseCurrentLocation}
            title="Use current GPS location"
            className="absolute right-2.5 p-1 text-slate-400 hover:text-sky-600 transition"
          >
            <Crosshair className="w-4 h-4" />
          </button>
        ) : (
          <Search className="absolute right-3 w-4 h-4 text-slate-400 pointer-events-none" />
        )}
      </div>

      {open && (
        <div className="absolute left-0 right-0 mt-1 bg-white rounded-xl border border-slate-200 shadow-xl z-50 max-h-60 overflow-y-auto">
          {searching && (
            <div className="px-3 py-2 text-xs text-slate-400">Searching locations...</div>
          )}
          {results.length === 0 && !searching ? (
            <div className="px-3 py-2 text-xs text-slate-500">
              No matches found. You can also click directly on the map!
            </div>
          ) : (
            results.map((item, idx) => (
              <button
                key={`${item.address}-${idx}`}
                type="button"
                onClick={() => {
                  onChange(item);
                  setQuery(item.address);
                  setOpen(false);
                }}
                className="w-full text-left px-3 py-2.5 text-xs hover:bg-sky-50 flex items-center gap-2 border-b last:border-none border-slate-100"
              >
                <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                <span className="truncate text-slate-700 font-medium">{item.address}</span>
              </button>
            ))
          )}
        </div>
      )}
    </div>
  );
}
