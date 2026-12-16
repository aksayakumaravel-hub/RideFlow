'use client';

import React, { useState } from 'react';
import { CreditCard, ShieldCheck, Smartphone, Wallet, X } from 'lucide-react';
import { apiFetch } from '@/lib/api';
import { PaymentMethodType, Ride } from '@/lib/types';

interface PaymentModalProps {
  ride: Ride;
  walletBalance: number;
  onSuccess: (updatedRide: Ride) => void;
  onClose: () => void;
}

export function PaymentModal({
  ride,
  walletBalance,
  onSuccess,
  onClose,
}: PaymentModalProps) {
  const [method, setMethod] = useState<PaymentMethodType>(ride.paymentMethod || 'CARD');
  const [cardNumber, setCardNumber] = useState('4242 4242 4242 4242');
  const [expiry, setExpiry] = useState('12/28');
  const [cvc, setCvc] = useState('424');
  const [upiId, setUpiId] = useState('rider@okaxis');
  const [processing, setProcessing] = useState(false);
  const [error, setError] = useState('');

  const amount = ride.finalFare ?? ride.estimatedFare;

  const handlePay = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setProcessing(true);

    try {
      const intentRes = await apiFetch<{ paymentIntentId: string }>(
        '/api/payments/create-intent',
        {
          method: 'POST',
          body: JSON.stringify({ rideId: ride.id }),
        }
      );

      const res = await apiFetch<{ ride: Ride }>('/api/payments/process', {
        method: 'POST',
        body: JSON.stringify({
          rideId: ride.id,
          method,
          cardLast4: cardNumber.replace(/\s+/g, '').slice(-4),
          upiId: method === 'UPI' ? upiId : undefined,
          paymentIntentId: intentRes.paymentIntentId,
        }),
      });

      onSuccess(res.ride);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Payment failed.');
    } finally {
      setProcessing(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl max-w-md w-full shadow-2xl border border-slate-200 overflow-hidden">
        <div className="bg-slate-900 text-white px-6 py-4 flex items-center justify-between">
          <div>
            <h3 className="font-bold text-lg">Complete Ride Payment</h3>
            <p className="text-xs text-slate-400">Powered by Stripe Checkout</p>
          </div>
          <button onClick={onClose} className="text-slate-400 hover:text-white">
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handlePay} className="p-6 space-y-5">
          <div className="bg-slate-50 rounded-xl p-4 border border-slate-200 flex items-center justify-between">
            <div>
              <p className="text-xs text-slate-500">Total Amount Due</p>
              <p className="text-2xl font-extrabold text-slate-900">${amount.toFixed(2)}</p>
            </div>
            <div className="text-right text-xs text-slate-500">
              <p>{ride.distanceKm} km</p>
              <p>{ride.durationMins} mins</p>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-2">
            {[
              { id: 'CARD' as const, label: 'Card', icon: CreditCard },
              { id: 'UPI' as const, label: 'UPI', icon: Smartphone },
              { id: 'WALLET' as const, label: 'Wallet', icon: Wallet },
            ].map((item) => {
              const Icon = item.icon;
              const active = method === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setMethod(item.id)}
                  className={`flex flex-col items-center gap-1 p-3 rounded-xl border text-xs font-semibold transition ${
                    active
                      ? 'border-sky-600 bg-sky-50 text-sky-700'
                      : 'border-slate-200 hover:border-slate-300 text-slate-600'
                  }`}
                >
                  <Icon className="w-4 h-4" />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </div>

          {method === 'CARD' && (
            <div className="space-y-3">
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  Card Number
                </label>
                <input
                  type="text"
                  required
                  value={cardNumber}
                  onChange={(e) => setCardNumber(e.target.value)}
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">
                    Expiry
                  </label>
                  <input
                    type="text"
                    required
                    value={expiry}
                    onChange={(e) => setExpiry(e.target.value)}
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">
                    CVC
                  </label>
                  <input
                    type="text"
                    required
                    value={cvc}
                    onChange={(e) => setCvc(e.target.value)}
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300"
                  />
                </div>
              </div>
            </div>
          )}

          {method === 'UPI' && (
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                UPI ID
              </label>
              <input
                type="text"
                required
                value={upiId}
                onChange={(e) => setUpiId(e.target.value)}
                placeholder="yourname@bank"
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300"
              />
            </div>
          )}

          {method === 'WALLET' && (
            <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-800">
              Available RideFlow Wallet Balance:{' '}
              <span className="font-bold">${walletBalance.toFixed(2)}</span>
            </div>
          )}

          {error && (
            <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-700">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={processing}
            className="w-full py-3 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-semibold text-sm flex items-center justify-center gap-2 disabled:opacity-60 transition"
          >
            <ShieldCheck className="w-4 h-4 text-emerald-400" />
            <span>{processing ? 'Processing Payment...' : `Pay $${amount.toFixed(2)} Securely`}</span>
          </button>
        </form>
      </div>
    </div>
  );
}
