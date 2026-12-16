'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { HelpCircle, MessageSquarePlus, Send } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { apiFetch } from '@/lib/api';
import { Ride, SupportTicket } from '@/lib/types';
import { StatusBadge } from '@/components/StatusBadge';

const FAQS = [
  {
    q: 'How are cancellation fees calculated?',
    a: 'Cancelling before a driver accepts or within 2 minutes of acceptance is completely free. A small $4.50 fee applies if you cancel after the grace period once the driver is en route.',
  },
  {
    q: 'How do I download my tax receipt?',
    a: 'Visit Rides & Receipts from the top menu and click "Download PDF Receipt" on any trip.',
  },
  {
    q: 'How does the Emergency SOS button work?',
    a: 'During any active ride, pressing Emergency SOS shares a live GPS tracking link with your saved Emergency Contacts and alerts the RideFlow Safety Desk immediately.',
  },
];

export default function SupportPage() {
  const { user, loading: authLoading } = useAuth();
  const [tickets, setTickets] = useState<SupportTicket[]>([]);
  const [rides, setRides] = useState<Ride[]>([]);

  const [category, setCategory] = useState('PAYMENT');
  const [priority, setPriority] = useState('MEDIUM');
  const [rideId, setRideId] = useState('');
  const [subject, setSubject] = useState('');
  const [description, setDescription] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [successMsg, setSuccessMsg] = useState('');
  const [error, setError] = useState('');

  const loadData = useCallback(async () => {
    if (!user) return;
    try {
      const [tRes, rRes] = await Promise.all([
        apiFetch<{ tickets: SupportTicket[] }>('/api/support'),
        apiFetch<{ rides: Ride[] }>('/api/rides/history'),
      ]);
      setTickets(tRes.tickets);
      setRides(rRes.rides);
    } catch {
      // ignore
    }
  }, [user]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError('');
    setSuccessMsg('');
    try {
      await apiFetch('/api/support', {
        method: 'POST',
        body: JSON.stringify({
          category,
          priority,
          rideId: rideId || undefined,
          subject,
          description,
        }),
      });
      setSubject('');
      setDescription('');
      setRideId('');
      setSuccessMsg('Support ticket submitted! Our team will respond shortly.');
      loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to submit ticket.');
    } finally {
      setSubmitting(false);
    }
  };

  if (authLoading) return <div className="p-8 text-center text-sm text-slate-500">Loading...</div>;
  if (!user) {
    return (
      <div className="max-w-lg mx-auto my-16 bg-white p-8 rounded-2xl border text-center space-y-4">
        <p className="font-bold text-lg">Sign in to access Help & Support</p>
        <Link href="/login" className="inline-block px-5 py-2.5 rounded-xl bg-slate-900 text-white text-sm font-semibold">
          Sign In
        </Link>
      </div>
    );
  }

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-8 space-y-8">
      <div>
        <h1 className="text-2xl font-extrabold text-slate-900">Help Center & Customer Support</h1>
        <p className="text-sm text-slate-500">
          Report lost items, fare/payment issues, or safety concerns.
        </p>
      </div>

      {/* FAQs */}
      <div className="grid md:grid-cols-3 gap-4">
        {FAQS.map((f) => (
          <div key={f.q} className="bg-white rounded-2xl border border-slate-200 p-5 space-y-2">
            <HelpCircle className="w-5 h-5 text-sky-600" />
            <h3 className="font-bold text-sm text-slate-900">{f.q}</h3>
            <p className="text-xs text-slate-600 leading-relaxed">{f.a}</p>
          </div>
        ))}
      </div>

      <div className="grid lg:grid-cols-12 gap-6 items-start">
        {/* Create Ticket Form */}
        <form
          onSubmit={handleSubmit}
          className="lg:col-span-5 bg-white rounded-2xl border border-slate-200 p-6 space-y-4 shadow-sm"
        >
          <div className="flex items-center gap-2">
            <MessageSquarePlus className="w-5 h-5 text-sky-600" />
            <h2 className="font-bold text-lg">Submit a Support Ticket</h2>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Category</label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300"
              >
                <option value="PAYMENT">Payment Issue</option>
                <option value="LOST_ITEM">Lost Item</option>
                <option value="FARE">Fare / Promo Dispute</option>
                <option value="DRIVER">Driver Feedback</option>
                <option value="SAFETY">Safety Concern</option>
                <option value="APP_BUG">App Issue</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Priority</label>
              <select
                value={priority}
                onChange={(e) => setPriority(e.target.value)}
                className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300"
              >
                <option value="LOW">Low</option>
                <option value="MEDIUM">Medium</option>
                <option value="HIGH">High</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">
              Related Ride (Optional)
            </label>
            <select
              value={rideId}
              onChange={(e) => setRideId(e.target.value)}
              className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300"
            >
              <option value="">General inquiry (no specific ride)</option>
              {rides.map((r) => (
                <option key={r.id} value={r.id}>
                  {new Date(r.requestedAt).toLocaleDateString()} — {r.pickupAddress} →{' '}
                  {r.dropoffAddress}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Subject</label>
            <input
              type="text"
              required
              minLength={4}
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              placeholder="Brief summary of the issue"
              className="w-full px-3.5 py-2 text-sm rounded-xl border border-slate-300"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Description</label>
            <textarea
              required
              minLength={10}
              rows={4}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Describe what happened so our team can assist quickly..."
              className="w-full px-3.5 py-2 text-sm rounded-xl border border-slate-300"
            />
          </div>

          {successMsg && (
            <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-800">
              {successMsg}
            </div>
          )}
          {error && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="w-full py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-sm font-semibold inline-flex items-center justify-center gap-2"
          >
            <Send className="w-4 h-4" />
            <span>{submitting ? 'Submitting...' : 'Submit Ticket'}</span>
          </button>
        </form>

        {/* My Tickets */}
        <div className="lg:col-span-7 bg-white rounded-2xl border border-slate-200 p-6 space-y-4 shadow-sm">
          <h2 className="font-bold text-lg">Your Support Tickets</h2>
          {tickets.length === 0 ? (
            <p className="text-xs text-slate-500">You have not submitted any tickets yet.</p>
          ) : (
            <div className="space-y-3">
              {tickets.map((t) => (
                <div key={t.id} className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <StatusBadge status={t.status} />
                      <span className="text-xs font-bold text-slate-500">{t.category}</span>
                    </div>
                    <span className="text-[11px] text-slate-400">
                      {new Date(t.createdAt).toLocaleString()}
                    </span>
                  </div>
                  <h3 className="font-bold text-sm text-slate-900">{t.subject}</h3>
                  <p className="text-xs text-slate-600">{t.description}</p>
                  {t.adminReply && (
                    <div className="p-3 rounded-xl bg-sky-50 border border-sky-200 text-xs text-sky-950 mt-2">
                      <span className="font-bold">Support Reply:</span> {t.adminReply}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
