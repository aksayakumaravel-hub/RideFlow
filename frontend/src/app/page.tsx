'use client';

import React from 'react';
import Link from 'next/link';
import {
  ArrowRight,
  Car,
  CreditCard,
  MapPin,
  ShieldAlert,
  Star,
  Zap,
} from 'lucide-react';
import { useAuth } from '@/context/AuthContext';

export default function HomePage() {
  const { user } = useAuth();

  const primaryHref = user
    ? user.role === 'DRIVER'
      ? '/driver'
      : user.role === 'ADMIN'
      ? '/admin'
      : '/rider'
    : '/login';

  return (
    <div className="bg-slate-950 text-white">
      {/* Hero Section */}
      <section className="relative overflow-hidden">
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_top_right,_rgba(14,165,233,0.22),_transparent_50%)]" />
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-20 lg:py-28 relative">
          <div className="grid lg:grid-cols-2 gap-12 items-center">
            <div className="space-y-6">
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-sky-500/10 border border-sky-500/30 text-sky-300 text-xs font-semibold">
                <Zap className="w-3.5 h-3.5" />
                <span>Real-Time GPS Tracking • Stripe Payments • Multi-Stop Rides</span>
              </div>
              <h1 className="text-4xl sm:text-5xl lg:text-6xl font-extrabold tracking-tight leading-tight">
                Your city ride,{' '}
                <span className="text-transparent bg-clip-text bg-gradient-to-r from-sky-400 to-emerald-400">
                  reimagined
                </span>{' '}
                in real time.
              </h1>
              <p className="text-slate-300 text-lg max-w-xl leading-relaxed">
                Request multi-stop rides with transparent dynamic fare estimates, watch your driver
                arrive live on interactive maps, pay via Stripe, Card, UPI, or Wallet, and ride
                protected by one-tap Emergency SOS.
              </p>

              <div className="flex flex-wrap gap-3 pt-2">
                <Link
                  href={primaryHref}
                  className="inline-flex items-center gap-2 px-6 py-3.5 rounded-xl bg-sky-500 hover:bg-sky-400 text-slate-950 font-bold text-sm transition shadow-lg shadow-sky-500/25"
                >
                  <span>{user ? 'Open Your Dashboard' : 'Book a Ride Now'}</span>
                  <ArrowRight className="w-4 h-4" />
                </Link>
                {!user && (
                  <Link
                    href="/register"
                    className="inline-flex items-center gap-2 px-6 py-3.5 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-700 text-white font-semibold text-sm transition"
                  >
                    <span>Drive or Ride — Sign Up</span>
                  </Link>
                )}
              </div>

              <div className="grid grid-cols-3 gap-4 pt-6 border-t border-slate-800/80 max-w-md">
                <div>
                  <p className="text-2xl font-extrabold text-white">4 Tiers</p>
                  <p className="text-xs text-slate-400">Moto, Go, Premier & XL</p>
                </div>
                <div>
                  <p className="text-2xl font-extrabold text-emerald-400">&lt; 3 min</p>
                  <p className="text-xs text-slate-400">Live driver dispatch</p>
                </div>
                <div>
                  <p className="text-2xl font-extrabold text-sky-400">24/7 SOS</p>
                  <p className="text-xs text-slate-400">Live contact sharing</p>
                </div>
              </div>
            </div>

            <div className="bg-slate-900/90 border border-slate-800 rounded-3xl p-6 sm:p-8 shadow-2xl space-y-5">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-xs uppercase tracking-wider text-sky-400 font-bold">
                    Live Platform Capabilities
                  </p>
                  <h2 className="text-xl font-bold mt-1">End-to-End Ride Ecosystem</h2>
                </div>
                <Car className="w-8 h-8 text-sky-400" />
              </div>

              <div className="grid sm:grid-cols-2 gap-3.5">
                {[
                  {
                    icon: MapPin,
                    title: 'Interactive Routing',
                    desc: 'OpenStreetMap + OSRM multi-stop route polylines & live GPS markers.',
                  },
                  {
                    icon: CreditCard,
                    title: 'Stripe & Receipts',
                    desc: 'Pay via Card, UPI, or Wallet and download PDF tax receipts.',
                  },
                  {
                    icon: Star,
                    title: 'Verified Ratings',
                    desc: '1–5 star driver reviews, OTP trip start, and promo code discounts.',
                  },
                  {
                    icon: ShieldAlert,
                    title: 'SOS & Support Desk',
                    desc: 'Emergency live tracking links and admin support ticket center.',
                  },
                ].map((feat) => {
                  const Icon = feat.icon;
                  return (
                    <div
                      key={feat.title}
                      className="p-4 rounded-2xl bg-slate-950/70 border border-slate-800"
                    >
                      <Icon className="w-5 h-5 text-sky-400 mb-2" />
                      <h3 className="font-semibold text-sm">{feat.title}</h3>
                      <p className="text-xs text-slate-400 mt-1 leading-relaxed">{feat.desc}</p>
                    </div>
                  );
                })}
              </div>

              <div className="rounded-2xl bg-gradient-to-r from-sky-500/15 to-emerald-500/15 border border-sky-500/30 p-4 flex items-center justify-between gap-4">
                <div>
                  <p className="text-xs font-semibold text-sky-300">Promo Code Ready</p>
                  <p className="text-sm font-bold">
                    Use <span className="font-mono bg-slate-950 px-2 py-0.5 rounded">WELCOME50</span>{' '}
                    for 50% off your first ride
                  </p>
                </div>
                <Link
                  href={primaryHref}
                  className="shrink-0 px-3.5 py-2 rounded-lg bg-white text-slate-950 text-xs font-bold hover:bg-slate-200 transition"
                >
                  Try Now
                </Link>
              </div>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
