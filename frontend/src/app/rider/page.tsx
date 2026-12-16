'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import {
  AlertTriangle,
  Car,
  CheckCircle2,
  CreditCard,
  Download,
  MapPin,
  Navigation,
  Phone,
  Plus,
  ShieldAlert,
  Star,
  Tag,
  Trash2,
  XCircle,
} from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { useSocket } from '@/context/SocketContext';
import { apiFetch, downloadReceiptPdf } from '@/lib/api';
import {
  FareTierOption,
  GeoPoint,
  PaymentMethodType,
  PromoCode,
  Ride,
  RideType,
} from '@/lib/types';
import { LocationSearch, PRESET_LOCATIONS } from '@/components/LocationSearch';
import { StatusBadge } from '@/components/StatusBadge';
import { PaymentModal } from '@/components/PaymentModal';
import { RatingModal } from '@/components/RatingModal';

const MapView = dynamic(() => import('@/components/MapView'), {
  ssr: false,
  loading: () => (
    <div className="h-[440px] rounded-2xl bg-slate-200 animate-pulse flex items-center justify-center text-sm text-slate-500">
      Loading Interactive Map...
    </div>
  ),
});

export default function RiderDashboardPage() {
  const { user, loading: authLoading, refreshUser } = useAuth();
  const { socket, pushToast } = useSocket();

  const [pickup, setPickup] = useState<GeoPoint | null>(PRESET_LOCATIONS[0]);
  const [dropoff, setDropoff] = useState<GeoPoint | null>(PRESET_LOCATIONS[3]);
  const [stops, setStops] = useState<GeoPoint[]>([]);
  const [mapSelectTarget, setMapSelectTarget] = useState<'pickup' | 'dropoff' | 'stop'>('dropoff');

  const [routeMetrics, setRouteMetrics] = useState<{
    distanceKm: number;
    durationMins: number;
  } | null>(null);

  const [tiers, setTiers] = useState<FareTierOption[]>([]);
  const [selectedTier, setSelectedTier] = useState<RideType>('GO');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethodType>('CARD');
  const [promoCode, setPromoCode] = useState('');
  const [appliedPromo, setAppliedPromo] = useState<string | null>(null);
  const [promoError, setPromoError] = useState<string | null>(null);
  const [availablePromos, setAvailablePromos] = useState<PromoCode[]>([]);
  const [surgeMultiplier, setSurgeMultiplier] = useState(1);

  const [activeRide, setActiveRide] = useState<Ride | null>(null);
  const [driverLiveLoc, setDriverLiveLoc] = useState<{ lat: number; lng: number } | null>(null);
  const [liveEta, setLiveEta] = useState<number | null>(null);

  const [estimating, setEstimating] = useState(false);
  const [booking, setBooking] = useState(false);
  const [error, setError] = useState('');

  const [sosTrackingUrl, setSosTrackingUrl] = useState<string | null>(null);
  const [showPaymentModal, setShowPaymentModal] = useState(false);
  const [showRatingModal, setShowRatingModal] = useState(false);

  const fetchActiveRide = useCallback(async () => {
    if (!user) return;
    try {
      const res = await apiFetch<{ ride: Ride | null }>('/api/rides/active');
      setActiveRide(res.ride);
      if (res.ride?.driver?.driverProfile) {
        setDriverLiveLoc({
          lat: res.ride.driver.driverProfile.currentLat,
          lng: res.ride.driver.driverProfile.currentLng,
        });
      }
    } catch {
      // ignore
    }
  }, [user]);

  useEffect(() => {
    fetchActiveRide();
    if (user) {
      apiFetch<{ promos: PromoCode[] }>('/api/promos')
        .then((r) => setAvailablePromos(r.promos))
        .catch(() => {});
    }
  }, [fetchActiveRide, user]);

  // Socket.IO live ride status & GPS updates
  useEffect(() => {
    if (!socket || !activeRide) return;

    socket.emit('ride:join', activeRide.id);

    const onRideUpdated = (updated: Ride) => {
      if (updated.id === activeRide.id) {
        setActiveRide(updated);
        if (updated.driver?.driverProfile) {
          setDriverLiveLoc({
            lat: updated.driver.driverProfile.currentLat,
            lng: updated.driver.driverProfile.currentLng,
          });
        }
        if (updated.status === 'COMPLETED' && updated.paymentStatus !== 'PAID') {
          setShowPaymentModal(true);
        }
      }
    };

    const onDriverLocation = (payload: {
      rideId: string;
      lat: number;
      lng: number;
      etaMins?: number | null;
    }) => {
      if (payload.rideId === activeRide.id) {
        setDriverLiveLoc({ lat: payload.lat, lng: payload.lng });
        if (payload.etaMins != null) setLiveEta(payload.etaMins);
      }
    };

    socket.on('ride:updated', onRideUpdated);
    socket.on('driver:location', onDriverLocation);

    return () => {
      socket.emit('ride:leave', activeRide.id);
      socket.off('ride:updated', onRideUpdated);
      socket.off('driver:location', onDriverLocation);
    };
  }, [socket, activeRide?.id]);

  const fetchEstimates = useCallback(
    async (promoOverride?: string) => {
      if (!pickup || !dropoff || !user) return;
      setEstimating(true);
      setPromoError(null);
      try {
        const res = await apiFetch<{
          distanceKm: number;
          durationMins: number;
          surgeMultiplier: number;
          promoApplied: string | null;
          promoError: string | null;
          tiers: FareTierOption[];
        }>('/api/rides/estimate', {
          method: 'POST',
          body: JSON.stringify({
            pickup,
            dropoff,
            stops,
            promoCode: promoOverride !== undefined ? promoOverride : promoCode || undefined,
            distanceKm: routeMetrics?.distanceKm,
            durationMins: routeMetrics?.durationMins,
          }),
        });
        setTiers(res.tiers);
        setSurgeMultiplier(res.surgeMultiplier);
        setAppliedPromo(res.promoApplied);
        setPromoError(res.promoError);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to calculate fare.');
      } finally {
        setEstimating(false);
      }
    },
    [pickup, dropoff, stops, promoCode, routeMetrics, user]
  );

  useEffect(() => {
    if (!activeRide && pickup && dropoff && user) {
      fetchEstimates();
    }
  }, [pickup, dropoff, stops, activeRide, user, fetchEstimates]);

  const handleMapClick = (lat: number, lng: number) => {
    if (activeRide) return;
    const point: GeoPoint = {
      address: `Pinned (${lat.toFixed(4)}, ${lng.toFixed(4)})`,
      lat,
      lng,
    };
    if (mapSelectTarget === 'pickup') {
      setPickup(point);
      setMapSelectTarget('dropoff');
    } else if (mapSelectTarget === 'stop') {
      if (stops.length < 4) setStops((prev) => [...prev, point]);
      setMapSelectTarget('dropoff');
    } else {
      setDropoff(point);
    }
  };

  const handleBookRide = async () => {
    if (!pickup || !dropoff) return;
    setError('');
    setBooking(true);
    try {
      const res = await apiFetch<{ ride: Ride }>('/api/rides', {
        method: 'POST',
        body: JSON.stringify({
          pickup,
          dropoff,
          stops,
          rideType: selectedTier,
          paymentMethod,
          promoCode: appliedPromo || undefined,
          distanceKm: routeMetrics?.distanceKm,
          durationMins: routeMetrics?.durationMins,
        }),
      });
      setActiveRide(res.ride);
      setSosTrackingUrl(null);
      pushToast('Ride Requested', 'Broadcasting your request to nearby drivers...', 'RIDE');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not book ride.');
    } finally {
      setBooking(false);
    }
  };

  const handleCancelRide = async () => {
    if (!activeRide) return;
    try {
      const res = await apiFetch<{ ride: Ride; cancellationFee: number }>(
        `/api/rides/${activeRide.id}/cancel`,
        {
          method: 'POST',
          body: JSON.stringify({ reason: 'Cancelled by rider from dashboard' }),
        }
      );
      pushToast(
        'Ride Cancelled',
        res.cancellationFee > 0
          ? `Late cancellation fee: $${res.cancellationFee.toFixed(2)}`
          : 'Ride cancelled with no fee.',
        'RIDE'
      );
      setActiveRide(null);
      setDriverLiveLoc(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to cancel ride.');
    }
  };

  const handleTriggerSos = async () => {
    if (!activeRide) return;
    try {
      const lat = driverLiveLoc?.lat || activeRide.pickupLat;
      const lng = driverLiveLoc?.lng || activeRide.pickupLng;
      const res = await apiFetch<{ trackingPath: string; sharedContacts: { name: string }[] }>(
        '/api/sos',
        {
          method: 'POST',
          body: JSON.stringify({
            rideId: activeRide.id,
            lat,
            lng,
            message: 'Rider triggered Emergency SOS from active trip!',
          }),
        }
      );
      const fullUrl = `${window.location.origin}${res.trackingPath}`;
      setSosTrackingUrl(fullUrl);
      pushToast(
        'SOS ALERT SENT',
        `Emergency tracking shared with ${res.sharedContacts.length} contact(s) & Safety Desk.`,
        'SOS'
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to trigger SOS.');
    }
  };

  const activeMapStops = useMemo(() => {
    if (!activeRide) return stops;
    try {
      return JSON.parse(activeRide.stopsJson || '[]') as GeoPoint[];
    } catch {
      return [];
    }
  }, [activeRide, stops]);

  if (authLoading) return <div className="p-8 text-center text-sm text-slate-500">Loading...</div>;
  if (!user) {
    return (
      <div className="max-w-lg mx-auto my-16 bg-white p-8 rounded-3xl border text-center space-y-4">
        <Car className="w-10 h-10 text-sky-500 mx-auto" />
        <h1 className="text-xl font-bold">Sign in to book a cab</h1>
        <p className="text-sm text-slate-500">
          Use a quick demo Rider account or register to start booking multi-stop rides.
        </p>
        <Link
          href="/login"
          className="inline-block px-6 py-3 rounded-xl bg-slate-900 text-white text-sm font-semibold"
        >
          Go to Sign In
        </Link>
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6">
      <div className="grid lg:grid-cols-12 gap-6 items-start">
        {/* Left Control Panel */}
        <div className="lg:col-span-5 space-y-5">
          {!activeRide ? (
            <div className="bg-white rounded-3xl border border-slate-200 p-5 sm:p-6 shadow-soft space-y-5">
              <div className="flex items-center justify-between">
                <div>
                  <h1 className="text-xl font-extrabold text-slate-900">Book a Ride</h1>
                  <p className="text-xs text-slate-500">
                    Search addresses or click on the map to pin points
                  </p>
                </div>
                {surgeMultiplier > 1 && (
                  <span className="text-[11px] font-bold px-2.5 py-1 rounded-full bg-amber-100 text-amber-800">
                    {surgeMultiplier}x Demand
                  </span>
                )}
              </div>

              {/* Map Click Mode Pills */}
              <div className="flex items-center gap-1.5 text-[11px]">
                <span className="text-slate-500 font-medium">Map click sets:</span>
                {(['pickup', 'stop', 'dropoff'] as const).map((target) => (
                  <button
                    key={target}
                    type="button"
                    onClick={() => setMapSelectTarget(target)}
                    className={`px-2.5 py-1 rounded-lg font-semibold capitalize transition ${
                      mapSelectTarget === target
                        ? 'bg-slate-900 text-white'
                        : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                    }`}
                  >
                    {target}
                  </button>
                ))}
              </div>

              {/* Locations + Multi-stop */}
              <div className="space-y-3">
                <LocationSearch
                  label="Pickup Location"
                  placeholder="Enter pickup address"
                  value={pickup}
                  onChange={setPickup}
                  dotColor="bg-emerald-500"
                  allowGPS
                />

                {stops.map((stop, idx) => (
                  <div key={idx} className="flex items-end gap-2">
                    <div className="flex-1">
                      <LocationSearch
                        label={`Stop ${idx + 1}`}
                        placeholder="Intermediate stop"
                        value={stop}
                        onChange={(p) =>
                          setStops((prev) => prev.map((item, i) => (i === idx ? p : item)))
                        }
                        dotColor="bg-amber-500"
                      />
                    </div>
                    <button
                      type="button"
                      onClick={() => setStops((prev) => prev.filter((_, i) => i !== idx))}
                      className="p-2.5 rounded-xl border border-slate-200 text-slate-400 hover:text-rose-600 mb-0.5"
                      title="Remove stop"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ))}

                {stops.length < 4 && (
                  <button
                    type="button"
                    onClick={() => setStops((prev) => [...prev, PRESET_LOCATIONS[2]])}
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-sky-600 hover:text-sky-700"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Add Intermediate Stop</span>
                  </button>
                )}

                <LocationSearch
                  label="Drop-off Destination"
                  placeholder="Where are you heading?"
                  value={dropoff}
                  onChange={setDropoff}
                  dotColor="bg-rose-500"
                />
              </div>

              {/* Ride Tiers */}
              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-bold text-slate-700">Choose Ride Option</span>
                  {estimating && <span className="text-sky-600">Calculating fares...</span>}
                </div>

                <div className="space-y-2">
                  {tiers.map((t) => {
                    const active = selectedTier === t.tier;
                    return (
                      <button
                        key={t.tier}
                        type="button"
                        onClick={() => setSelectedTier(t.tier)}
                        className={`w-full p-3 rounded-2xl border text-left transition flex items-center justify-between ${
                          active
                            ? 'border-slate-900 bg-slate-900 text-white shadow-md'
                            : 'border-slate-200 hover:border-slate-300 bg-white'
                        }`}
                      >
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="font-bold text-sm">{t.name}</span>
                            <span
                              className={`text-[10px] px-1.5 py-0.5 rounded font-semibold ${
                                active
                                  ? 'bg-sky-500/20 text-sky-300'
                                  : 'bg-slate-100 text-slate-600'
                              }`}
                            >
                              {t.capacity} seats • {t.etaMins} min away
                            </span>
                          </div>
                          <p
                            className={`text-[11px] mt-0.5 ${
                              active ? 'text-slate-300' : 'text-slate-500'
                            }`}
                          >
                            {t.tagline}
                          </p>
                        </div>

                        <div className="text-right">
                          <p className="font-extrabold text-base">${t.estimatedFare.toFixed(2)}</p>
                          {t.discountAmount > 0 && (
                            <p className="text-[10px] line-through text-emerald-400">
                              ${t.subtotal.toFixed(2)}
                            </p>
                          )}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Promo Code */}
              <div className="space-y-2">
                <div className="flex gap-2">
                  <div className="relative flex-1">
                    <Tag className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-3" />
                    <input
                      type="text"
                      value={promoCode}
                      onChange={(e) => setPromoCode(e.target.value.toUpperCase())}
                      placeholder="Promo code (e.g. WELCOME50)"
                      className="w-full pl-8 pr-3 py-2 text-xs rounded-xl border border-slate-300 uppercase"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => fetchEstimates(promoCode)}
                    className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-xs font-bold text-slate-800"
                  >
                    Apply
                  </button>
                </div>
                {appliedPromo && (
                  <p className="text-[11px] text-emerald-600 font-semibold">
                    Promo {appliedPromo} applied!
                  </p>
                )}
                {promoError && <p className="text-[11px] text-rose-600">{promoError}</p>}
                {availablePromos.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {availablePromos.slice(0, 3).map((p) => (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => {
                          setPromoCode(p.code);
                          fetchEstimates(p.code);
                        }}
                        className="text-[10px] px-2 py-0.5 rounded-md bg-sky-50 border border-sky-200 text-sky-700 font-mono font-semibold hover:bg-sky-100"
                      >
                        {p.code}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {/* Payment Method */}
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  Payment Method
                </label>
                <div className="grid grid-cols-4 gap-2">
                  {(['CARD', 'UPI', 'WALLET', 'CASH'] as const).map((pm) => (
                    <button
                      key={pm}
                      type="button"
                      onClick={() => setPaymentMethod(pm)}
                      className={`py-2 rounded-xl border text-xs font-bold transition ${
                        paymentMethod === pm
                          ? 'border-sky-600 bg-sky-50 text-sky-800'
                          : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                      }`}
                    >
                      {pm}
                    </button>
                  ))}
                </div>
              </div>

              {error && (
                <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700">
                  {error}
                </div>
              )}

              <button
                type="button"
                disabled={booking || !pickup || !dropoff}
                onClick={handleBookRide}
                className="w-full py-3.5 rounded-2xl bg-sky-500 hover:bg-sky-400 text-slate-950 font-extrabold text-sm shadow-lg shadow-sky-500/20 transition disabled:opacity-50"
              >
                {booking ? 'Requesting Driver...' : 'Confirm & Request Ride'}
              </button>
            </div>
          ) : (
            /* Active Ride Live Status Card */
            <div className="bg-white rounded-3xl border border-slate-200 p-5 sm:p-6 shadow-soft space-y-5">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-[11px] uppercase tracking-wider font-bold text-slate-400">
                    Trip #{activeRide.id.slice(0, 8)}
                  </p>
                  <div className="mt-1 flex items-center gap-2">
                    <StatusBadge status={activeRide.status} />
                    <StatusBadge status={activeRide.paymentStatus} />
                  </div>
                </div>
                <div className="text-right">
                  <p className="text-xl font-extrabold text-slate-900">
                    ${(activeRide.finalFare ?? activeRide.estimatedFare).toFixed(2)}
                  </p>
                  <p className="text-xs text-slate-500">
                    {activeRide.distanceKm} km • {liveEta ?? activeRide.durationMins} min
                  </p>
                </div>
              </div>

              {/* Boarding OTP */}
              {['REQUESTED', 'ACCEPTED', 'ARRIVING'].includes(activeRide.status) && (
                <div className="p-3.5 rounded-2xl bg-sky-50 border border-sky-200 flex items-center justify-between">
                  <div>
                    <p className="text-xs font-bold text-sky-900">Trip Start PIN (OTP)</p>
                    <p className="text-[11px] text-sky-700">
                      Share this 4-digit code with your driver at pickup
                    </p>
                  </div>
                  <span className="font-mono text-xl font-black tracking-widest px-3 py-1 bg-white rounded-xl border border-sky-300 text-slate-900">
                    {activeRide.otpCode}
                  </span>
                </div>
              )}

              {/* Driver Info */}
              {activeRide.driver ? (
                <div className="p-4 rounded-2xl bg-slate-900 text-white flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <img
                      src={
                        activeRide.driver.avatarUrl ||
                        `https://api.dicebear.com/9.x/avataaars/svg?seed=${activeRide.driver.name}`
                      }
                      alt={activeRide.driver.name}
                      className="w-12 h-12 rounded-xl bg-slate-800 object-cover"
                    />
                    <div>
                      <p className="font-bold text-sm flex items-center gap-1.5">
                        {activeRide.driver.name}
                        <span className="inline-flex items-center gap-0.5 text-xs text-amber-400">
                          <Star className="w-3.5 h-3.5 fill-amber-400" />
                          {activeRide.driver.driverProfile?.ratingAvg.toFixed(1) || '5.0'}
                        </span>
                      </p>
                      {activeRide.driver.driverProfile && (
                        <p className="text-xs text-slate-300">
                          {activeRide.driver.driverProfile.vehicleColor}{' '}
                          {activeRide.driver.driverProfile.vehicleMake}{' '}
                          {activeRide.driver.driverProfile.vehicleModel} •{' '}
                          <span className="font-mono font-bold text-sky-400">
                            {activeRide.driver.driverProfile.plateNumber}
                          </span>
                        </p>
                      )}
                    </div>
                  </div>
                  {activeRide.driver.phone && (
                    <a
                      href={`tel:${activeRide.driver.phone}`}
                      className="p-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-sky-400"
                      title="Call driver"
                    >
                      <Phone className="w-4 h-4" />
                    </a>
                  )}
                </div>
              ) : (
                <div className="p-4 rounded-2xl bg-amber-50 border border-amber-200 text-xs text-amber-900 flex items-center gap-3">
                  <Navigation className="w-5 h-5 text-amber-600 animate-spin" />
                  <div>
                    <p className="font-bold">Searching for nearest available driver...</p>
                    <p className="text-amber-700">
                      Open a Driver tab (or sign in as Driver) to accept this request in real time.
                    </p>
                  </div>
                </div>
              )}

              {/* Route Summary */}
              <div className="bg-slate-50 rounded-2xl p-3.5 text-xs space-y-2 border border-slate-200">
                <p>
                  <span className="font-bold text-emerald-700">Pickup:</span>{' '}
                  {activeRide.pickupAddress}
                </p>
                {activeMapStops.map((s, i) => (
                  <p key={i}>
                    <span className="font-bold text-amber-600">Stop {i + 1}:</span> {s.address}
                  </p>
                ))}
                <p>
                  <span className="font-bold text-rose-700">Drop-off:</span>{' '}
                  {activeRide.dropoffAddress}
                </p>
              </div>

              {/* SOS Tracking Link Banner */}
              {sosTrackingUrl && (
                <div className="p-3.5 rounded-2xl bg-red-50 border border-red-300 text-xs space-y-1">
                  <p className="font-bold text-red-800 flex items-center gap-1.5">
                    <AlertTriangle className="w-4 h-4" />
                    SOS Alert Active — Live Location Shared
                  </p>
                  <Link
                    href={sosTrackingUrl}
                    target="_blank"
                    className="text-red-700 underline break-all font-mono"
                  >
                    {sosTrackingUrl}
                  </Link>
                </div>
              )}

              {error && (
                <div className="p-3 rounded-xl bg-rose-50 text-rose-700 text-xs">{error}</div>
              )}

              {/* Action Buttons */}
              <div className="flex flex-wrap gap-2.5">
                {['ACCEPTED', 'ARRIVING', 'IN_PROGRESS'].includes(activeRide.status) && (
                  <button
                    type="button"
                    onClick={handleTriggerSos}
                    className="flex-1 py-2.5 px-4 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-extrabold inline-flex items-center justify-center gap-1.5 shadow-lg shadow-red-500/25"
                  >
                    <ShieldAlert className="w-4 h-4" />
                    <span>Emergency SOS</span>
                  </button>
                )}

                {['REQUESTED', 'ACCEPTED', 'ARRIVING'].includes(activeRide.status) && (
                  <button
                    type="button"
                    onClick={handleCancelRide}
                    className="flex-1 py-2.5 px-4 rounded-xl border border-rose-300 bg-rose-50 hover:bg-rose-100 text-rose-700 text-xs font-bold inline-flex items-center justify-center gap-1.5"
                  >
                    <XCircle className="w-4 h-4" />
                    <span>Cancel Ride</span>
                  </button>
                )}

                {activeRide.status === 'COMPLETED' && activeRide.paymentStatus !== 'PAID' && (
                  <button
                    type="button"
                    onClick={() => setShowPaymentModal(true)}
                    className="w-full py-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-bold inline-flex items-center justify-center gap-2"
                  >
                    <CreditCard className="w-4 h-4" />
                    <span>
                      Pay ${(activeRide.finalFare ?? activeRide.estimatedFare).toFixed(2)} via
                      Stripe
                    </span>
                  </button>
                )}

                {activeRide.status === 'COMPLETED' &&
                  activeRide.paymentStatus === 'PAID' &&
                  !activeRide.review && (
                    <button
                      type="button"
                      onClick={() => setShowRatingModal(true)}
                      className="flex-1 py-3 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-extrabold inline-flex items-center justify-center gap-1.5"
                    >
                      <Star className="w-4 h-4" />
                      <span>Rate Driver</span>
                    </button>
                  )}

                {activeRide.status === 'COMPLETED' && activeRide.paymentStatus === 'PAID' && (
                  <>
                    <button
                      type="button"
                      onClick={() => downloadReceiptPdf(activeRide.id)}
                      className="flex-1 py-3 rounded-xl bg-slate-900 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5"
                    >
                      <Download className="w-4 h-4" />
                      <span>PDF Receipt</span>
                    </button>
                    {activeRide.review && (
                      <button
                        type="button"
                        onClick={() => setActiveRide(null)}
                        className="w-full py-2.5 rounded-xl bg-sky-500 text-slate-950 text-xs font-extrabold flex items-center justify-center gap-1.5"
                      >
                        <CheckCircle2 className="w-4 h-4" />
                        <span>Book Another Ride</span>
                      </button>
                    )}
                  </>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Right Interactive Map */}
        <div className="lg:col-span-7 space-y-3">
          <div className="bg-white rounded-3xl border border-slate-200 p-3 shadow-soft">
            <MapView
              pickup={
                activeRide
                  ? {
                      address: activeRide.pickupAddress,
                      lat: activeRide.pickupLat,
                      lng: activeRide.pickupLng,
                    }
                  : pickup
              }
              dropoff={
                activeRide
                  ? {
                      address: activeRide.dropoffAddress,
                      lat: activeRide.dropoffLat,
                      lng: activeRide.dropoffLng,
                    }
                  : dropoff
              }
              stops={activeMapStops}
              driverLocation={driverLiveLoc}
              onMapClick={handleMapClick}
              onRouteCalculated={(m) =>
                setRouteMetrics({ distanceKm: m.distanceKm, durationMins: m.durationMins })
              }
              heightClass="h-[520px]"
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 px-2 text-xs text-slate-500">
            <div className="flex items-center gap-3">
              <span className="inline-flex items-center gap-1">
                <MapPin className="w-3.5 h-3.5 text-emerald-500" /> Pickup
              </span>
              <span className="inline-flex items-center gap-1">
                <MapPin className="w-3.5 h-3.5 text-amber-500" /> Stops
              </span>
              <span className="inline-flex items-center gap-1">
                <MapPin className="w-3.5 h-3.5 text-rose-500" /> Drop-off
              </span>
            </div>
            {routeMetrics && (
              <span className="font-semibold text-slate-700">
                Route: {routeMetrics.distanceKm} km • ~{routeMetrics.durationMins} mins
              </span>
            )}
          </div>
        </div>
      </div>

      {showPaymentModal && activeRide && (
        <PaymentModal
          ride={activeRide}
          walletBalance={user.walletBalance}
          onSuccess={async (updatedRide) => {
            setActiveRide(updatedRide);
            setShowPaymentModal(false);
            await refreshUser();
            if (!updatedRide.review) setShowRatingModal(true);
          }}
          onClose={() => setShowPaymentModal(false)}
        />
      )}

      {showRatingModal && activeRide && (
        <RatingModal
          ride={activeRide}
          onSubmitted={async () => {
            setShowRatingModal(false);
            await fetchActiveRide();
            setActiveRide(null);
            setDriverLiveLoc(null);
            pushToast('Thank You!', 'Your rating has been saved.', 'RIDE');
          }}
          onClose={() => setShowRatingModal(false)}
        />
      )}
    </div>
  );
}
