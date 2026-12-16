'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  Activity,
  AlertTriangle,
  Car,
  DollarSign,
  Plus,
  ShieldAlert,
  Tag,
  Ticket,
  Users,
} from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { useSocket } from '@/context/SocketContext';
import { apiFetch } from '@/lib/api';
import { PromoCode, Ride, SosAlert, SupportTicket, User } from '@/lib/types';
import { StatusBadge } from '@/components/StatusBadge';

interface AdminOverview {
  stats: {
    totalUsers: number;
    totalDrivers: number;
    onlineDrivers: number;
    totalRides: number;
    activeRides: number;
    completedRides: number;
    grossVolume: number;
    platformRevenue: number;
    activeSosCount: number;
    openTicketsCount: number;
  };
  recentRides: Ride[];
  sosAlerts: SosAlert[];
  supportTickets: SupportTicket[];
  users: User[];
  promos: PromoCode[];
}

export default function AdminDashboardPage() {
  const { user, loading: authLoading } = useAuth();
  const { socket } = useSocket();
  const [data, setData] = useState<AdminOverview | null>(null);
  const [replyDrafts, setReplyDrafts] = useState<Record<string, string>>({});

  // Promo creation
  const [promoCode, setPromoCode] = useState('');
  const [promoDesc, setPromoDesc] = useState('');
  const [promoType, setPromoType] = useState<'PERCENT' | 'FIXED'>('PERCENT');
  const [promoVal, setPromoVal] = useState('25');

  const loadOverview = useCallback(async () => {
    if (!user || user.role !== 'ADMIN') return;
    const res = await apiFetch<AdminOverview>('/api/admin/overview');
    setData(res);
  }, [user]);

  useEffect(() => {
    loadOverview();
  }, [loadOverview]);

  useEffect(() => {
    if (!socket) return;
    const refresh = () => loadOverview();
    socket.on('sos:alert', refresh);
    return () => {
      socket.off('sos:alert', refresh);
    };
  }, [socket, loadOverview]);

  if (authLoading) return <div className="p-8 text-center text-sm text-slate-500">Loading...</div>;
  if (!user || user.role !== 'ADMIN') {
    return (
      <div className="max-w-lg mx-auto my-16 bg-white p-8 rounded-2xl border text-center space-y-4">
        <ShieldAlert className="w-10 h-10 text-rose-500 mx-auto" />
        <p className="font-bold text-lg">Admin Console Access Required</p>
        <Link href="/login" className="inline-block px-5 py-2.5 rounded-xl bg-slate-900 text-white text-sm font-semibold">
          Sign In as Admin
        </Link>
      </div>
    );
  }

  const handleSosUpdate = async (id: string, status: 'ACKNOWLEDGED' | 'RESOLVED') => {
    await apiFetch(`/api/sos/${id}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    });
    loadOverview();
  };

  const handleTicketReply = async (id: string, status: 'IN_PROGRESS' | 'RESOLVED') => {
    const adminReply = replyDrafts[id] || 'Issue reviewed by RideFlow Support.';
    await apiFetch(`/api/support/${id}/reply`, {
      method: 'PATCH',
      body: JSON.stringify({ status, adminReply }),
    });
    loadOverview();
  };

  const handleCreatePromo = async (e: React.FormEvent) => {
    e.preventDefault();
    await apiFetch('/api/admin/promos', {
      method: 'POST',
      body: JSON.stringify({
        code: promoCode,
        description: promoDesc,
        discountType: promoType,
        discountValue: Number(promoVal),
      }),
    });
    setPromoCode('');
    setPromoDesc('');
    loadOverview();
  };

  const handleTogglePromo = async (id: string) => {
    await apiFetch(`/api/admin/promos/${id}/toggle`, { method: 'PATCH' });
    loadOverview();
  };

  const handleToggleUser = async (id: string) => {
    await apiFetch(`/api/admin/users/${id}/toggle`, { method: 'PATCH' });
    loadOverview();
  };

  if (!data) return <div className="p-8 text-center text-sm text-slate-500">Loading metrics...</div>;

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-8">
      <div>
        <h1 className="text-2xl font-extrabold text-slate-900">Admin Operations Console</h1>
        <p className="text-sm text-slate-500">
          Monitor live SOS alerts, support tickets, promo codes, and platform KPIs.
        </p>
      </div>

      {/* KPI Grid */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
        {[
          { label: 'Riders / Drivers', value: `${data.stats.totalUsers} / ${data.stats.totalDrivers}`, icon: Users, color: 'text-sky-600' },
          { label: 'Online Drivers', value: data.stats.onlineDrivers, icon: Car, color: 'text-emerald-600' },
          { label: 'Total / Active Rides', value: `${data.stats.totalRides} (${data.stats.activeRides})`, icon: Activity, color: 'text-indigo-600' },
          { label: 'Gross Volume', value: `$${data.stats.grossVolume.toFixed(2)}`, icon: DollarSign, color: 'text-emerald-600' },
          { label: 'Active SOS / Tickets', value: `${data.stats.activeSosCount} / ${data.stats.openTicketsCount}`, icon: AlertTriangle, color: 'text-rose-600' },
        ].map((kpi) => {
          const Icon = kpi.icon;
          return (
            <div key={kpi.label} className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm">
              <div className="flex items-center justify-between text-xs text-slate-500">
                <span>{kpi.label}</span>
                <Icon className={`w-4 h-4 ${kpi.color}`} />
              </div>
              <p className="text-xl font-extrabold text-slate-900 mt-1">{kpi.value}</p>
            </div>
          );
        })}
      </div>

      {/* SOS Emergency Monitor */}
      <div className="bg-white rounded-2xl border border-slate-200 p-6 space-y-4 shadow-sm">
        <h2 className="font-bold text-lg flex items-center gap-2 text-rose-700">
          <ShieldAlert className="w-5 h-5" />
          Emergency SOS Alerts
        </h2>
        {data.sosAlerts.length === 0 ? (
          <p className="text-xs text-slate-500">No SOS alerts recorded.</p>
        ) : (
          <div className="space-y-3">
            {data.sosAlerts.map((sos) => (
              <div
                key={sos.id}
                className="p-4 rounded-xl bg-rose-50/60 border border-rose-200 flex flex-wrap items-center justify-between gap-4 text-xs"
              >
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <StatusBadge status={sos.status} />
                    <span className="font-bold text-slate-900">
                      {sos.user?.name} ({sos.user?.phone || sos.user?.email})
                    </span>
                  </div>
                  <p className="text-slate-700">{sos.message}</p>
                  <p className="text-slate-500">
                    Coords: {sos.lat.toFixed(4)}, {sos.lng.toFixed(4)} •{' '}
                    <Link href={`/sos/${sos.id}`} className="underline text-rose-700 font-semibold">
                      Open Live SOS Map
                    </Link>
                  </p>
                </div>
                {sos.status !== 'RESOLVED' && (
                  <div className="flex gap-2">
                    {sos.status === 'ACTIVE' && (
                      <button
                        onClick={() => handleSosUpdate(sos.id, 'ACKNOWLEDGED')}
                        className="px-3 py-1.5 rounded-lg bg-amber-500 text-slate-950 font-bold"
                      >
                        Acknowledge
                      </button>
                    )}
                    <button
                      onClick={() => handleSosUpdate(sos.id, 'RESOLVED')}
                      className="px-3 py-1.5 rounded-lg bg-emerald-600 text-white font-bold"
                    >
                      Resolve
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Support Tickets & Promo Manager */}
      <div className="grid lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-7 bg-white rounded-2xl border border-slate-200 p-6 space-y-4 shadow-sm">
          <h2 className="font-bold text-lg flex items-center gap-2">
            <Ticket className="w-5 h-5 text-sky-600" />
            Customer Support Tickets
          </h2>
          <div className="space-y-3 max-h-[500px] overflow-y-auto">
            {data.supportTickets.map((t) => (
              <div key={t.id} className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-2 text-xs">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <StatusBadge status={t.status} />
                    <span className="font-bold">{t.category}</span>
                    <span className="text-slate-500">by {t.user?.name}</span>
                  </div>
                  <span className="text-slate-400">{new Date(t.createdAt).toLocaleDateString()}</span>
                </div>
                <p className="font-bold text-slate-900">{t.subject}</p>
                <p className="text-slate-600">{t.description}</p>
                {t.adminReply && (
                  <p className="p-2 rounded bg-sky-50 text-sky-900">
                    <strong>Current Reply:</strong> {t.adminReply}
                  </p>
                )}
                <div className="flex gap-2 pt-1">
                  <input
                    type="text"
                    value={replyDrafts[t.id] || ''}
                    onChange={(e) =>
                      setReplyDrafts((prev) => ({ ...prev, [t.id]: e.target.value }))
                    }
                    placeholder="Type support reply..."
                    className="flex-1 px-3 py-1.5 rounded-lg border border-slate-300 bg-white"
                  />
                  <button
                    onClick={() => handleTicketReply(t.id, 'IN_PROGRESS')}
                    className="px-3 py-1.5 rounded-lg bg-sky-600 text-white font-semibold"
                  >
                    Reply
                  </button>
                  <button
                    onClick={() => handleTicketReply(t.id, 'RESOLVED')}
                    className="px-3 py-1.5 rounded-lg bg-emerald-600 text-white font-semibold"
                  >
                    Resolve
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Promo Codes & User Status */}
        <div className="lg:col-span-5 space-y-6">
          <div className="bg-white rounded-2xl border border-slate-200 p-6 space-y-4 shadow-sm">
            <h2 className="font-bold text-lg flex items-center gap-2">
              <Tag className="w-5 h-5 text-sky-600" />
              Promo Codes
            </h2>
            <form onSubmit={handleCreatePromo} className="space-y-2.5 text-xs">
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="text"
                  required
                  value={promoCode}
                  onChange={(e) => setPromoCode(e.target.value.toUpperCase())}
                  placeholder="Code (FLASH30)"
                  className="px-3 py-2 rounded-lg border border-slate-300 uppercase"
                />
                <div className="flex gap-1">
                  <select
                    value={promoType}
                    onChange={(e) => setPromoType(e.target.value as 'PERCENT' | 'FIXED')}
                    className="px-2 py-2 rounded-lg border border-slate-300"
                  >
                    <option value="PERCENT">%</option>
                    <option value="FIXED">$</option>
                  </select>
                  <input
                    type="number"
                    required
                    value={promoVal}
                    onChange={(e) => setPromoVal(e.target.value)}
                    className="w-full px-2 py-2 rounded-lg border border-slate-300"
                  />
                </div>
              </div>
              <div className="flex gap-2">
                <input
                  type="text"
                  required
                  value={promoDesc}
                  onChange={(e) => setPromoDesc(e.target.value)}
                  placeholder="Description"
                  className="flex-1 px-3 py-2 rounded-lg border border-slate-300"
                />
                <button
                  type="submit"
                  className="px-3 py-2 rounded-lg bg-slate-900 text-white font-semibold inline-flex items-center gap-1"
                >
                  <Plus className="w-3.5 h-3.5" /> Add
                </button>
              </div>
            </form>

            <div className="space-y-2">
              {data.promos.map((p) => (
                <div
                  key={p.id}
                  className="flex items-center justify-between p-2.5 rounded-xl bg-slate-50 border text-xs"
                >
                  <div>
                    <span className="font-mono font-bold text-slate-900">{p.code}</span>
                    <span className="ml-2 text-slate-500">{p.description}</span>
                  </div>
                  <button
                    onClick={() => handleTogglePromo(p.id)}
                    className={`px-2 py-1 rounded text-[11px] font-bold ${
                      p.isActive ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-200 text-slate-600'
                    }`}
                  >
                    {p.isActive ? 'Active' : 'Disabled'}
                  </button>
                </div>
              ))}
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 p-6 space-y-3 shadow-sm">
            <h2 className="font-bold text-lg">Users & Drivers</h2>
            <div className="space-y-2 max-h-64 overflow-y-auto">
              {data.users.map((u) => (
                <div
                  key={u.id}
                  className="flex items-center justify-between p-2.5 rounded-xl bg-slate-50 border text-xs"
                >
                  <div>
                    <p className="font-bold text-slate-900">
                      {u.name}{' '}
                      <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-slate-200">
                        {u.role}
                      </span>
                    </p>
                    <p className="text-slate-500">{u.email}</p>
                  </div>
                  {u.id !== user.id && (
                    <button
                      onClick={() => handleToggleUser(u.id)}
                      className={`px-2.5 py-1 rounded text-[11px] font-bold ${
                        u.isActive ? 'bg-emerald-100 text-emerald-800' : 'bg-rose-100 text-rose-700'
                      }`}
                    >
                      {u.isActive ? 'Active' : 'Suspended'}
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
