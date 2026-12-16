'use client';

import React, { useEffect, useState } from 'react';
import dynamic from 'next/dynamic';
import { useParams } from 'next/navigation';
import { ShieldAlert } from 'lucide-react';
import { API_URL } from '@/lib/api';
import { StatusBadge } from '@/components/StatusBadge';

const MapView = dynamic(() => import('@/components/MapView'), { ssr: false });

interface PublicSosData {
  id: string;
  lat: number;
  lng: number;
  message: string;
  status: string;
  createdAt: string;
  user: { name: string; phone?: string | null };
  ride: {
    id: string;
    pickupAddress: string;
    dropoffAddress: string;
    status: string;
    driver?: {
      name: string;
      phone?: string | null;
      driverProfile?: {
        vehicleMake: string;
        vehicleModel: string;
        vehicleColor: string;
        plateNumber: string;
        currentLat: number;
        currentLng: number;
      };
    };
  };
}

export default function PublicSosTrackingPage() {
  const params = useParams<{ id: string }>();
  const [alert, setAlert] = useState<PublicSosData | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!params?.id) return;
    fetch(`${API_URL}/api/sos/public/${params.id}`)
      .then(async (res) => {
        if (!res.ok) throw new Error('SOS tracking record not found.');
        const json = await res.json();
        setAlert(json.alert);
      })
      .catch((err) => setError(err.message));
  }, [params?.id]);

  if (error) {
    return <div className="max-w-lg mx-auto my-16 p-6 bg-white rounded-2xl border text-center text-rose-600">{error}</div>;
  }
  if (!alert) {
    return <div className="p-8 text-center text-sm text-slate-500">Loading emergency tracking...</div>;
  }

  return (
    <div className="max-w-4xl mx-auto px-4 py-8 space-y-5">
      <div className="bg-red-600 text-white rounded-2xl p-5 flex items-center justify-between gap-4 shadow-lg">
        <div className="flex items-center gap-3">
          <ShieldAlert className="w-8 h-8 shrink-0" />
          <div>
            <h1 className="font-extrabold text-lg">Live Emergency SOS Tracking</h1>
            <p className="text-xs text-red-100">
              Rider: {alert.user.name} {alert.user.phone ? `(${alert.user.phone})` : ''} • Triggered{' '}
              {new Date(alert.createdAt).toLocaleString()}
            </p>
          </div>
        </div>
        <StatusBadge status={alert.status} />
      </div>

      <div className="bg-white rounded-2xl border p-4 grid sm:grid-cols-2 gap-4 text-xs">
        <div className="space-y-1">
          <p className="font-bold text-slate-900">Trip Route</p>
          <p>Pickup: {alert.ride.pickupAddress}</p>
          <p>Drop-off: {alert.ride.dropoffAddress}</p>
        </div>
        {alert.ride.driver && (
          <div className="space-y-1">
            <p className="font-bold text-slate-900">Assigned Driver & Vehicle</p>
            <p>
              {alert.ride.driver.name}{' '}
              {alert.ride.driver.phone ? `(${alert.ride.driver.phone})` : ''}
            </p>
            {alert.ride.driver.driverProfile && (
              <p>
                {alert.ride.driver.driverProfile.vehicleColor}{' '}
                {alert.ride.driver.driverProfile.vehicleMake}{' '}
                {alert.ride.driver.driverProfile.vehicleModel} • Plate:{' '}
                <strong>{alert.ride.driver.driverProfile.plateNumber}</strong>
              </p>
            )}
          </div>
        )}
      </div>

      <MapView
        pickup={{ address: 'SOS Pin Location', lat: alert.lat, lng: alert.lng }}
        driverLocation={
          alert.ride.driver?.driverProfile
            ? {
                lat: alert.ride.driver.driverProfile.currentLat,
                lng: alert.ride.driver.driverProfile.currentLng,
              }
            : { lat: alert.lat, lng: alert.lng }
        }
        heightClass="h-[420px]"
      />
    </div>
  );
}
