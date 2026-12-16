'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Car, Chrome, Github, Lock, Mail, Sparkles } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';

export default function LoginPage() {
  const { login, socialLogin } = useAuth();
  const router = useRouter();
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const routeByRole = (role: string) => {
    if (role === 'DRIVER') router.push('/driver');
    else if (role === 'ADMIN') router.push('/admin');
    else router.push('/rider');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const u = await login(identifier, password);
      routeByRole(u.role);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Login failed.');
    } finally {
      setLoading(false);
    }
  };

  const handleDemoLogin = async (email: string) => {
    setError('');
    setLoading(true);
    try {
      const u = await login(email, 'Password123!');
      routeByRole(u.role);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Demo login failed.');
    } finally {
      setLoading(false);
    }
  };

  const handleSocial = async (provider: 'GOOGLE' | 'GITHUB') => {
    setError('');
    setLoading(true);
    try {
      const u = await socialLogin({
        provider,
        email: provider === 'GOOGLE' ? 'google.rider@rideflow.app' : 'github.rider@rideflow.app',
        name: provider === 'GOOGLE' ? 'Jordan Google' : 'Taylor GitHub',
        role: 'RIDER',
      });
      routeByRole(u.role);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Social sign-in failed.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-[calc(100vh-4rem)] flex items-center justify-center p-4 bg-slate-100">
      <div className="max-w-md w-full bg-white rounded-3xl shadow-soft border border-slate-200 p-6 sm:p-8 space-y-6">
        <div className="text-center">
          <div className="w-12 h-12 rounded-2xl bg-slate-900 text-sky-400 flex items-center justify-center mx-auto mb-3">
            <Car className="w-6 h-6" />
          </div>
          <h1 className="text-2xl font-extrabold text-slate-900">Welcome back to RideFlow</h1>
          <p className="text-sm text-slate-500 mt-1">
            Sign in with email or phone number to continue
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">
              Email or Phone Number
            </label>
            <div className="relative">
              <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
              <input
                type="text"
                required
                value={identifier}
                onChange={(e) => setIdentifier(e.target.value)}
                placeholder="rider@rideflow.app or +15550101001"
                className="w-full pl-10 pr-3.5 py-2.5 text-sm rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-sky-500"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Password</label>
            <div className="relative">
              <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
              <input
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full pl-10 pr-3.5 py-2.5 text-sm rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-sky-500"
              />
            </div>
          </div>

          {error && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full py-3 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-semibold text-sm transition disabled:opacity-60"
          >
            {loading ? 'Signing in...' : 'Sign In'}
          </button>
        </form>

        <div className="relative flex items-center justify-center">
          <span className="border-t border-slate-200 w-full" />
          <span className="bg-white px-3 text-xs text-slate-400 font-medium">OR</span>
          <span className="border-t border-slate-200 w-full" />
        </div>

        <div className="grid grid-cols-2 gap-3">
          <button
            type="button"
            disabled={loading}
            onClick={() => handleSocial('GOOGLE')}
            className="flex items-center justify-center gap-2 py-2.5 rounded-xl border border-slate-300 hover:bg-slate-50 text-xs font-semibold text-slate-700 transition"
          >
            <Chrome className="w-4 h-4 text-sky-600" />
            <span>Google</span>
          </button>
          <button
            type="button"
            disabled={loading}
            onClick={() => handleSocial('GITHUB')}
            className="flex items-center justify-center gap-2 py-2.5 rounded-xl border border-slate-300 hover:bg-slate-50 text-xs font-semibold text-slate-700 transition"
          >
            <Github className="w-4 h-4 text-slate-900" />
            <span>GitHub</span>
          </button>
        </div>

        {/* Quick Demo Access */}
        <div className="bg-sky-50 border border-sky-200 rounded-2xl p-4 space-y-2.5">
          <div className="flex items-center gap-1.5 text-xs font-bold text-sky-800">
            <Sparkles className="w-3.5 h-3.5" />
            <span>One-Click Demo Accounts</span>
          </div>
          <div className="grid grid-cols-3 gap-2">
            <button
              type="button"
              onClick={() => handleDemoLogin('rider@rideflow.app')}
              className="py-2 px-2 rounded-lg bg-white border border-sky-200 hover:border-sky-400 text-xs font-semibold text-slate-800 transition"
            >
              Rider
            </button>
            <button
              type="button"
              onClick={() => handleDemoLogin('driver@rideflow.app')}
              className="py-2 px-2 rounded-lg bg-white border border-sky-200 hover:border-sky-400 text-xs font-semibold text-slate-800 transition"
            >
              Driver
            </button>
            <button
              type="button"
              onClick={() => handleDemoLogin('admin@rideflow.app')}
              className="py-2 px-2 rounded-lg bg-white border border-sky-200 hover:border-sky-400 text-xs font-semibold text-slate-800 transition"
            >
              Admin
            </button>
          </div>
        </div>

        <p className="text-center text-xs text-slate-500">
          Don&apos;t have an account?{' '}
          <Link href="/register" className="text-sky-600 font-semibold hover:underline">
            Create an account
          </Link>
        </p>
      </div>
    </div>
  );
}
