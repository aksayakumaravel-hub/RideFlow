'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  CreditCard,
  Download,
  FileText,
  Printer,
  Star,
} from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { apiFetch, downloadReceiptPdf } from '@/lib/api';
import { Ride } from '@/lib/types';
import { StatusBadge } from '@/components/StatusBadge';
import { PaymentModal } from '@/components/PaymentModal';
import { RatingModal } from '@/components/RatingModal';

export default function HistoryPage() {
  const { user, loading: authLoading, refreshUser } = useAuth();
  const [rides, setRides] = useState<Ride[]>([]);
  const [filter, setFilter] = useState<'ALL' | 'COMPLETED' | 'CANCELLED'>('ALL');
  const [loading, setLoading] = useState(true);
  const [payRide, setPayRide] = useState<Ride | null>(null);
  const [rateRide, setRateRide] = useState<Ride | null>(null);

  const loadHistory = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    try {
      const res = await apiFetch<{ rides: Ride[] }>(`/api/rides/history?status=${filter}`);
      setRides(res.rides);
    } finally {
      setLoading(false);
    }
  }, [user, filter]);

  useEffect(() => {
    loadHistory();
  }, [loadHistory]);

  if (authLoading) return <div className="p-8 text-center text-sm text-slate-500">Loading...</div>;
  if (!user) {
    return (
      <div className="max-w-lg mx-auto my-16 bg-white p-8 rounded-2xl border text-center space-y-4">
        <p className="font-bold text-lg">Please sign in to view your ride history</p>
        <Link href="/login" className="inline-block px-5 py-2.5 rounded-xl bg-slate-900 text-white text-sm font-semibold">
          Sign In
        </Link>
      </div>
    );
  }

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 no-print">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900">Ride History & Receipts</h1>
          <p className="text-sm text-slate-500">
            Review past trips, fare breakdowns, and download official PDF tax receipts.
          </p>
        </div>

        <div className="flex items-center gap-2 bg-white p-1 rounded-xl border border-slate-200">
          {(['ALL', 'COMPLETED', 'CANCELLED'] as const).map((tab) => (
            <button
              key={tab}
              onClick={() => setFilter(tab)}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition ${
                filter === tab ? 'bg-slate-900 text-white' : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              {tab}
            </button>
          ))}
        </div>
      </div>

      {loading ? (
        <div className="bg-white rounded-2xl border p-12 text-center text-sm text-slate-500">
          Loading rides...
        </div>
      ) : rides.length === 0 ? (
        <div className="bg-white rounded-2xl border p-12 text-center space-y-3">
          <FileText className="w-10 h-10 text-slate-300 mx-auto" />
          <p className="font-semibold text-slate-700">No rides found for this filter</p>
          <Link
            href={user.role === 'DRIVER' ? '/driver' : '/rider'}
            className="inline-block px-4 py-2 rounded-xl bg-sky-500 text-slate-950 text-xs font-bold"
          >
            Go to Dashboard
          </Link>
        </div>
      ) : (
        <div className="space-y-4">
          {rides.map((ride) => {
            const stops = JSON.parse(ride.stopsJson || '[]') as { address: string }[];
            const total = ride.finalFare ?? ride.estimatedFare;
            return (
              <div
                key={ride.id}
                className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm space-y-4"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <StatusBadge status={ride.status} />
                      <StatusBadge status={ride.paymentStatus} />
                      <span className="text-xs font-semibold text-slate-500">
                        {ride.rideType} • {ride.distanceKm} km • {ride.durationMins} mins
                      </span>
                    </div>
                    <p className="text-xs text-slate-400">
                      {new Date(ride.requestedAt).toLocaleString()}
                      {ride.payment?.receiptNumber ? ` • Receipt #${ride.payment.receiptNumber}` : ''}
                    </p>
                  </div>

                  <div className="text-right">
                    <p className="text-xl font-extrabold text-slate-900">${total.toFixed(2)}</p>
                    <p className="text-xs text-slate-500">{ride.paymentMethod}</p>
                  </div>
                </div>

                <div className="grid md:grid-cols-2 gap-4 bg-slate-50 rounded-xl p-3.5 text-xs">
                  <div className="space-y-1.5">
                    <p>
                      <span className="font-bold text-emerald-700">Pickup:</span>{' '}
                      {ride.pickupAddress}
                    </p>
                    {stops.map((s, i) => (
                      <p key={i}>
                        <span className="font-bold text-amber-600">Stop {i + 1}:</span> {s.address}
                      </p>
                    ))}
                    <p>
                      <span className="font-bold text-rose-700">Drop-off:</span>{' '}
                      {ride.dropoffAddress}
                    </p>
                  </div>
                  <div className="space-y-1 text-slate-600 md:text-right">
                    {ride.driver && (
                      <p>
                        <span className="font-semibold">Driver:</span> {ride.driver.name}{' '}
                        {ride.driver.driverProfile
                          ? `(${ride.driver.driverProfile.vehicleMake} ${ride.driver.driverProfile.vehicleModel} • ${ride.driver.driverProfile.plateNumber})`
                          : ''}
                      </p>
                    )}
                    <p>
                      Base ${ride.baseFare.toFixed(2)} + Distance/Time ${ride.distanceFare.toFixed(2)}
                      {ride.discountAmount > 0 ? ` - Promo $${ride.discountAmount.toFixed(2)}` : ''}
                    </p>
                    {ride.review && (
                      <p className="inline-flex items-center gap-1 text-amber-600 font-semibold">
                        <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-400" />
                        Rated {ride.review.rating}/5
                        {ride.review.comment ? ` — "${ride.review.comment}"` : ''}
                      </p>
                    )}
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-end gap-2 no-print">
                  {user.role === 'RIDER' &&
                    ride.status === 'COMPLETED' &&
                    ride.paymentStatus !== 'PAID' && (
                      <button
                        onClick={() => setPayRide(ride)}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold"
                      >
                        <CreditCard className="w-3.5 h-3.5" />
                        <span>Pay Now</span>
                      </button>
                    )}

                  {user.role === 'RIDER' &&
                    ride.status === 'COMPLETED' &&
                    !ride.review &&
                    ride.driverId && (
                      <button
                        onClick={() => setRateRide(ride)}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-semibold"
                      >
                        <Star className="w-3.5 h-3.5" />
                        <span>Rate Driver</span>
                      </button>
                    )}

                  <button
                    onClick={() => downloadReceiptPdf(ride.id)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Download PDF Receipt</span>
                  </button>

                  <button
                    onClick={() => window.print()}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-300 hover:bg-slate-50 text-slate-700 text-xs font-semibold"
                  >
                    <Printer className="w-3.5 h-3.5" />
                    <span>Print</span>
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {payRide && (
        <PaymentModal
          ride={payRide}
          walletBalance={user.walletBalance}
          onSuccess={async () => {
            setPayRide(null);
            await refreshUser();
            loadHistory();
          }}
          onClose={() => setPayRide(null)}
        />
      )}

      {rateRide && (
        <RatingModal
          ride={rateRide}
          onSubmitted={() => {
            setRateRide(null);
            loadHistory();
          }}
          onClose={() => setRateRide(null)}
        />
      )}
    </div>
  );
}
