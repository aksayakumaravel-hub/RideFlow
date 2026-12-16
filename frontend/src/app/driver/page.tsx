'use client';

import React, { useCallback, useEffect, useState } from 'react';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import {
  Check,
  DollarSign,
  MapPin,
  Navigation,
  Power,
  Star,
  TrendingUp,
  X,
} from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { useSocket } from '@/context/SocketContext';
import { apiFetch } from '@/lib/api';
import { DriverProfile, GeoPoint, ReviewRecord, Ride } from '@/lib/types';
import { StatusBadge } from '@/components/StatusBadge';

const MapView = dynamic(() => import('@/components/MapView'), {
  ssr: false,
  loading: () => (
    <div className="h-[400px] rounded-2xl bg-slate-200 animate-pulse flex items-center justify-center text-sm text-slate-500">
      Loading Driver Map...
    </div>
  ),
});

export default function DriverDashboardPage() {
  const { user, loading: authLoading, refreshUser } = useAuth();
  const { socket, pushToast } = useSocket();

  const [isOnline, setIsOnline] = useState(true);
  const [requests, setRequests] = useState<Ride[]>([]);
  const [activeRide, setActiveRide] = useState<Ride | null>(null);
  const [driverLoc, setDriverLoc] = useState<{ lat: number; lng: number }>({
    lat: 40.7484,
    lng: -73.9857,
  });
  const [routeCoords, setRouteCoords] = useState<[number, number][]>([]);
  const [simulatingGps, setSimulatingGps] = useState(false);

  const [otpInput, setOtpInput] = useState('');
  const [earnings, setEarnings] = useState<{
    profile: DriverProfile | null;
    todayEarnings: number;
    reviews: ReviewRecord[];
  }>({ profile: null, todayEarnings: 0, reviews: [] });

  const [error, setError] = useState('');

  const loadDriverState = useCallback(async () => {
    if (!user || (user.role !== 'DRIVER' && user.role !== 'ADMIN')) return;
    try {
      const [activeRes, reqRes, earnRes] = await Promise.all([
        apiFetch<{ ride: Ride | null }>('/api/driver/active'),
        apiFetch<{ requests: Ride[] }>('/api/driver/requests'),
        apiFetch<{
          profile: DriverProfile | null;
          todayEarnings: number;
          reviews: ReviewRecord[];
        }>('/api/driver/earnings'),
      ]);
      setActiveRide(activeRes.ride);
      setRequests(reqRes.requests);
      setEarnings(earnRes);
      if (earnRes.profile) {
        setIsOnline(earnRes.profile.isOnline);
        setDriverLoc({
          lat: earnRes.profile.currentLat,
          lng: earnRes.profile.currentLng,
        });
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load driver console.');
    }
  }, [user]);

  useEffect(() => {
    loadDriverState();
  }, [loadDriverState]);

  // Listen for live incoming ride requests & cancellations
  useEffect(() => {
    if (!socket) return;

    const onNewRequest = (ride: Ride) => {
      setRequests((prev) => [ride, ...prev.filter((r) => r.id !== ride.id)]);
      pushToast('New Ride Request!', `${ride.pickupAddress} → ${ride.dropoffAddress}`, 'RIDE');
    };

    const onRideTaken = ({ rideId }: { rideId: string }) => {
      setRequests((prev) => prev.filter((r) => r.id !== rideId));
    };

    const onRideUpdated = (ride: Ride) => {
      if (activeRide && ride.id === activeRide.id) {
        if (ride.status === 'CANCELLED' || ride.status === 'COMPLETED') {
          setActiveRide(null);
          setSimulatingGps(false);
          loadDriverState();
        } else {
          setActiveRide(ride);
        }
      }
    };

    socket.on('ride:new_request', onNewRequest);
    socket.on('ride:taken', onRideTaken);
    socket.on('ride:cancelled_request', onRideTaken);
    socket.on('ride:updated', onRideUpdated);

    return () => {
      socket.off('ride:new_request', onNewRequest);
      socket.off('ride:taken', onRideTaken);
      socket.off('ride:cancelled_request', onRideTaken);
      socket.off('ride:updated', onRideUpdated);
    };
  }, [socket, activeRide, loadDriverState, pushToast]);

  // Join active ride room
  useEffect(() => {
    if (!socket || !activeRide) return;
    socket.emit('ride:join', activeRide.id);
    return () => {
      socket.emit('ride:leave', activeRide.id);
    };
  }, [socket, activeRide?.id]);

  // Real-time GPS movement simulator along route polyline so rider sees smooth live movement!
  useEffect(() => {
    if (!simulatingGps || !activeRide || !socket) return;

    const pathPoints: [number, number][] =
      routeCoords.length > 2
        ? routeCoords
        : [
            [driverLoc.lat, driverLoc.lng],
            [activeRide.pickupLat, activeRide.pickupLng],
            [activeRide.dropoffLat, activeRide.dropoffLng],
          ];

    let step = 0;
    const interval = setInterval(() => {
      step = Math.min(pathPoints.length - 1, step + Math.max(1, Math.floor(pathPoints.length / 20)));
      const [lat, lng] = pathPoints[step];
      setDriverLoc({ lat, lng });
      const remainingRatio = Math.max(0.1, 1 - step / Math.max(1, pathPoints.length - 1));
      const etaMins = Math.max(1, Math.round(activeRide.durationMins * remainingRatio));
      socket.emit('driver:location_update', {
        lat,
        lng,
        rideId: activeRide.id,
        etaMins,
      });
      if (step >= pathPoints.length - 1) {
        setSimulatingGps(false);
      }
    }, 1500);

    return () => clearInterval(interval);
  }, [simulatingGps, activeRide, socket, routeCoords, driverLoc.lat, driverLoc.lng]);

  const toggleAvailability = async () => {
    const next = !isOnline;
    await apiFetch('/api/driver/availability', {
      method: 'PATCH',
      body: JSON.stringify({ isOnline: next, lat: driverLoc.lat, lng: driverLoc.lng }),
    });
    setIsOnline(next);
    socket?.emit('driver:availability', next);
    refreshUser();
  };

  const handleAccept = async (rideId: string) => {
    setError('');
    try {
      const res = await apiFetch<{ ride: Ride }>(`/api/driver/rides/${rideId}/accept`, {
        method: 'POST',
      });
      setActiveRide(res.ride);
      setRequests((prev) => prev.filter((r) => r.id !== rideId));
      pushToast('Ride Accepted', 'Navigate to pickup location.', 'RIDE');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not accept ride.');
      loadDriverState();
    }
  };

  const handleDecline = async (rideId: string) => {
    await apiFetch(`/api/driver/rides/${rideId}/decline`, { method: 'POST' });
    setRequests((prev) => prev.filter((r) => r.id !== rideId));
  };

  const handleTransition = async (status: 'ARRIVING' | 'IN_PROGRESS' | 'COMPLETED') => {
    if (!activeRide) return;
    setError('');
    try {
      const res = await apiFetch<{ ride: Ride }>(`/api/driver/rides/${activeRide.id}/status`, {
        method: 'PATCH',
        body: JSON.stringify({
          status,
          ...(status === 'IN_PROGRESS' && otpInput ? { otpCode: otpInput.trim() } : {}),
        }),
      });
      if (status === 'COMPLETED') {
        setActiveRide(null);
        setSimulatingGps(false);
        setOtpInput('');
        pushToast('Trip Completed!', 'Earnings updated in your ledger.', 'PAYMENT');
        loadDriverState();
      } else {
        setActiveRide(res.ride);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Status update failed.');
    }
  };

  if (authLoading) return <div className="p-8 text-center text-sm text-slate-500">Loading...</div>;
  if (!user || (user.role !== 'DRIVER' && user.role !== 'ADMIN')) {
    return (
      <div className="max-w-lg mx-auto my-16 bg-white p-8 rounded-3xl border text-center space-y-4">
        <p className="font-bold text-lg">Driver Console Access Required</p>
        <p className="text-sm text-slate-500">
          Sign in with a Driver account (or use the 1-click Demo Driver login) to accept rides.
        </p>
        <Link
          href="/login"
          className="inline-block px-6 py-3 rounded-xl bg-slate-900 text-white text-sm font-semibold"
        >
          Sign In as Driver
        </Link>
      </div>
    );
  }

  const activeStops: GeoPoint[] = activeRide
    ? JSON.parse(activeRide.stopsJson || '[]')
    : [];

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 space-y-6">
      {/* Top KPI & Online Toggle Bar */}
      <div className="bg-slate-900 text-white rounded-3xl p-5 sm:p-6 flex flex-wrap items-center justify-between gap-4 shadow-lg">
        <div>
          <p className="text-xs text-slate-400">Driver Console • {user.name}</p>
          <h1 className="text-xl font-extrabold mt-0.5">
            {earnings.profile
              ? `${earnings.profile.vehicleColor} ${earnings.profile.vehicleMake} ${earnings.profile.vehicleModel} (${earnings.profile.plateNumber})`
              : 'Ready to Drive'}
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-4">
          <div className="px-4 py-2 rounded-2xl bg-slate-800/80 border border-slate-700 text-xs">
            <p className="text-slate-400 flex items-center gap-1">
              <DollarSign className="w-3.5 h-3.5 text-emerald-400" /> Total Earnings
            </p>
            <p className="text-lg font-extrabold text-emerald-400">
              ${(earnings.profile?.totalEarnings || 0).toFixed(2)}
            </p>
          </div>

          <div className="px-4 py-2 rounded-2xl bg-slate-800/80 border border-slate-700 text-xs">
            <p className="text-slate-400 flex items-center gap-1">
              <TrendingUp className="w-3.5 h-3.5 text-sky-400" /> Trips / Rating
            </p>
            <p className="text-lg font-extrabold">
              {earnings.profile?.totalTrips || 0} •{' '}
              <span className="text-amber-400">
                {(earnings.profile?.ratingAvg || 5).toFixed(1)}★
              </span>
            </p>
          </div>

          <button
            onClick={toggleAvailability}
            className={`px-5 py-3 rounded-2xl font-bold text-xs inline-flex items-center gap-2 transition ${
              isOnline
                ? 'bg-emerald-500 hover:bg-emerald-400 text-slate-950'
                : 'bg-slate-700 hover:bg-slate-600 text-white'
            }`}
          >
            <Power className="w-4 h-4" />
            <span>{isOnline ? 'ONLINE • Accepting Rides' : 'OFFLINE • Go Online'}</span>
          </button>
        </div>
      </div>

      {error && (
        <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold">
          {error}
        </div>
      )}

      <div className="grid lg:grid-cols-12 gap-6 items-start">
        {/* Left: Active Ride OR Incoming Requests */}
        <div className="lg:col-span-5 space-y-5">
          {activeRide ? (
            <div className="bg-white rounded-3xl border border-slate-200 p-6 shadow-soft space-y-5">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-xs text-slate-400 font-bold uppercase">Active Assignment</p>
                  <div className="mt-1">
                    <StatusBadge status={activeRide.status} />
                  </div>
                </div>
                <div className="text-right">
                  <p className="text-xl font-extrabold text-emerald-600">
                    ${activeRide.estimatedFare.toFixed(2)}
                  </p>
                  <p className="text-xs text-slate-500">
                    {activeRide.distanceKm} km • {activeRide.durationMins} mins
                  </p>
                </div>
              </div>

              <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200 text-xs space-y-2">
                <p className="font-bold text-slate-900">
                  Rider: {activeRide.rider?.name}{' '}
                  {activeRide.rider?.phone ? `(${activeRide.rider.phone})` : ''}
                </p>
                <p>
                  <span className="font-bold text-emerald-700">Pickup:</span>{' '}
                  {activeRide.pickupAddress}
                </p>
                {activeStops.map((s, i) => (
                  <p key={i}>
                    <span className="font-bold text-amber-600">Stop {i + 1}:</span> {s.address}
                  </p>
                ))}
                <p>
                  <span className="font-bold text-rose-700">Drop-off:</span>{' '}
                  {activeRide.dropoffAddress}
                </p>
              </div>

              {/* Live GPS Stream Control */}
              <div className="p-3.5 rounded-2xl bg-sky-50 border border-sky-200 flex items-center justify-between gap-3">
                <div className="text-xs">
                  <p className="font-bold text-sky-900">Live GPS Location Broadcast</p>
                  <p className="text-sky-700">Streams live coordinates to Rider map</p>
                </div>
                <button
                  type="button"
                  onClick={() => setSimulatingGps((s) => !s)}
                  className={`px-3 py-2 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 ${
                    simulatingGps
                      ? 'bg-amber-500 text-slate-950'
                      : 'bg-sky-600 text-white hover:bg-sky-500'
                  }`}
                >
                  <Navigation className="w-3.5 h-3.5" />
                  <span>{simulatingGps ? 'Streaming GPS...' : 'Simulate Drive'}</span>
                </button>
              </div>

              {/* Trip Status Transition Controls */}
              <div className="space-y-3">
                {activeRide.status === 'ACCEPTED' && (
                  <button
                    onClick={() => handleTransition('ARRIVING')}
                    className="w-full py-3 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-sm"
                  >
                    Mark as Arrived at Pickup
                  </button>
                )}

                {['ACCEPTED', 'ARRIVING'].includes(activeRide.status) && (
                  <div className="space-y-2 pt-2 border-t">
                    <label className="block text-xs font-semibold text-slate-600">
                      Rider 4-Digit OTP (Optional / Verify: {activeRide.otpCode})
                    </label>
                    <div className="flex gap-2">
                      <input
                        type="text"
                        maxLength={4}
                        value={otpInput}
                        onChange={(e) => setOtpInput(e.target.value)}
                        placeholder={`Enter OTP (${activeRide.otpCode})`}
                        className="flex-1 px-3 py-2 text-sm rounded-xl border border-slate-300 font-mono"
                      />
                      <button
                        onClick={() => handleTransition('IN_PROGRESS')}
                        className="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-sm"
                      >
                        Start Ride
                      </button>
                    </div>
                  </div>
                )}

                {activeRide.status === 'IN_PROGRESS' && (
                  <button
                    onClick={() => handleTransition('COMPLETED')}
                    className="w-full py-3.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-extrabold text-sm"
                  >
                    Complete Ride & Calculate Final Fare
                  </button>
                )}
              </div>
            </div>
          ) : (
            <div className="bg-white rounded-3xl border border-slate-200 p-5 shadow-soft space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="font-bold text-lg">Incoming Ride Requests</h2>
                <button
                  onClick={loadDriverState}
                  className="text-xs text-sky-600 font-semibold hover:underline"
                >
                  Refresh
                </button>
              </div>

              {requests.length === 0 ? (
                <div className="p-8 text-center bg-slate-50 rounded-2xl border border-dashed border-slate-300 text-xs text-slate-500 space-y-1">
                  <MapPin className="w-6 h-6 text-slate-400 mx-auto" />
                  <p className="font-semibold text-slate-700">No pending ride requests right now</p>
                  <p>New rider bookings will appear here instantly via WebSockets.</p>
                </div>
              ) : (
                <div className="space-y-3">
                  {requests.map((req) => (
                    <div
                      key={req.id}
                      className="p-4 rounded-2xl border border-slate-200 bg-slate-50 space-y-3"
                    >
                      <div className="flex items-center justify-between">
                        <div>
                          <span className="text-xs font-bold px-2 py-0.5 rounded bg-slate-900 text-white">
                            {req.rideType}
                          </span>
                          <span className="ml-2 text-xs text-slate-500">
                            {req.pickupDistanceKm ?? 1.2} km to pickup
                          </span>
                        </div>
                        <span className="text-lg font-extrabold text-emerald-700">
                          ${req.estimatedFare.toFixed(2)}
                        </span>
                      </div>

                      <div className="text-xs space-y-1">
                        <p className="truncate">
                          <span className="font-bold text-emerald-700">From:</span>{' '}
                          {req.pickupAddress}
                        </p>
                        <p className="truncate">
                          <span className="font-bold text-rose-700">To:</span>{' '}
                          {req.dropoffAddress}
                        </p>
                        <p className="text-slate-500">
                          Rider: {req.rider?.name} • {req.distanceKm} km ({req.durationMins} mins) •{' '}
                          {req.paymentMethod}
                        </p>
                      </div>

                      <div className="grid grid-cols-2 gap-2">
                        <button
                          onClick={() => handleDecline(req.id)}
                          className="py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-100 text-xs font-bold text-slate-700 inline-flex items-center justify-center gap-1"
                        >
                          <X className="w-3.5 h-3.5" /> Decline
                        </button>
                        <button
                          onClick={() => handleAccept(req.id)}
                          className="py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold inline-flex items-center justify-center gap-1"
                        >
                          <Check className="w-3.5 h-3.5" /> Accept Ride
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Recent Rider Reviews */}
          <div className="bg-white rounded-3xl border border-slate-200 p-5 shadow-soft space-y-3">
            <h3 className="font-bold text-sm flex items-center gap-1.5">
              <Star className="w-4 h-4 text-amber-400 fill-amber-400" />
              Recent Rider Feedback
            </h3>
            {earnings.reviews.length === 0 ? (
              <p className="text-xs text-slate-500">No reviews yet.</p>
            ) : (
              <div className="space-y-2.5">
                {earnings.reviews.slice(0, 4).map((rev) => (
                  <div key={rev.id} className="p-3 rounded-xl bg-slate-50 border text-xs">
                    <div className="flex items-center justify-between font-semibold">
                      <span>{rev.rider?.name || 'Rider'}</span>
                      <span className="text-amber-600">{rev.rating}/5 ★</span>
                    </div>
                    {rev.comment && <p className="text-slate-600 mt-1">{rev.comment}</p>}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Right: Navigation Map */}
        <div className="lg:col-span-7 bg-white rounded-3xl border border-slate-200 p-3 shadow-soft">
          <MapView
            pickup={
              activeRide
                ? {
                    address: activeRide.pickupAddress,
                    lat: activeRide.pickupLat,
                    lng: activeRide.pickupLng,
                  }
                : requests[0]
                ? {
                    address: requests[0].pickupAddress,
                    lat: requests[0].pickupLat,
                    lng: requests[0].pickupLng,
                  }
                : null
            }
            dropoff={
              activeRide
                ? {
                    address: activeRide.dropoffAddress,
                    lat: activeRide.dropoffLat,
                    lng: activeRide.dropoffLng,
                  }
                : requests[0]
                ? {
                    address: requests[0].dropoffAddress,
                    lat: requests[0].dropoffLat,
                    lng: requests[0].dropoffLng,
                  }
                : null
            }
            stops={activeStops}
            driverLocation={driverLoc}
            onRouteCalculated={(m) => setRouteCoords(m.coords)}
            heightClass="h-[520px]"
          />
        </div>
      </div>
    </div>
  );
}
