'use client';

import React, { useState } from 'react';
import { Star, X } from 'lucide-react';
import { apiFetch } from '@/lib/api';
import { Ride } from '@/lib/types';

interface RatingModalProps {
  ride: Ride;
  onSubmitted: () => void;
  onClose: () => void;
}

export function RatingModal({ ride, onSubmitted, onClose }: RatingModalProps) {
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError('');
    try {
      await apiFetch('/api/reviews', {
        method: 'POST',
        body: JSON.stringify({
          rideId: ride.id,
          rating,
          comment: comment.trim() || undefined,
        }),
      });
      onSubmitted();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to submit rating.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl max-w-md w-full shadow-2xl border border-slate-200 overflow-hidden">
        <div className="px-6 py-4 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
          <h3 className="font-bold text-slate-900">Rate Your Driver</h3>
          <button onClick={onClose} className="text-slate-400 hover:text-slate-700">
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-5">
          <div className="text-center">
            <p className="text-sm font-semibold text-slate-800">
              How was your ride with {ride.driver?.name || 'your driver'}?
            </p>
            <p className="text-xs text-slate-500 mt-1">
              {ride.pickupAddress} → {ride.dropoffAddress}
            </p>

            <div className="flex items-center justify-center gap-2 mt-4">
              {[1, 2, 3, 4, 5].map((star) => (
                <button
                  key={star}
                  type="button"
                  onClick={() => setRating(star)}
                  className="p-1 transition-transform hover:scale-110"
                >
                  <Star
                    className={`w-8 h-8 ${
                      star <= rating
                        ? 'fill-amber-400 text-amber-400'
                        : 'text-slate-300'
                    }`}
                  />
                </button>
              ))}
            </div>
            <p className="text-xs font-semibold text-amber-600 mt-1">{rating} out of 5 stars</p>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">
              Feedback (optional)
            </label>
            <textarea
              rows={3}
              value={comment}
              onChange={(e) => setComment(e.target.value)}
              placeholder="Clean car, polite driver, smooth route..."
              className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-sky-500"
            />
          </div>

          {error && (
            <div className="p-3 rounded-lg bg-rose-50 text-rose-700 text-xs">{error}</div>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="w-full py-3 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-semibold text-sm transition disabled:opacity-60"
          >
            {submitting ? 'Submitting Review...' : 'Submit Rating & Finish'}
          </button>
        </form>
      </div>
    </div>
  );
}
