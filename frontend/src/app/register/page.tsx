'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Car, UserCheck } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { RideType } from '@/lib/types';

export default function RegisterPage() {
  const { register } = useAuth();
  const router = useRouter();
  const [role, setRole] = useState<'RIDER' | 'DRIVER'>('RIDER');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');

  // Driver Vehicle Fields
  const [vehicleMake, setVehicleMake] = useState('Toyota');
  const [vehicleModel, setVehicleModel] = useState('Camry');
  const [vehicleColor, setVehicleColor] = useState('Silver');
  const [plateNumber, setPlateNumber] = useState('');
  const [vehicleType, setVehicleType] = useState<RideType>('GO');
  const [licenseNumber, setLicenseNumber] = useState('');

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);

    try {
      const user = await register({
        name,
        email,
        phone,
        password,
        role,
        ...(role === 'DRIVER'
          ? {
              vehicleMake,
              vehicleModel,
              vehicleColor,
              plateNumber,
              vehicleType,
              licenseNumber,
            }
          : {}),
      });
      router.push(user.role === 'DRIVER' ? '/driver' : '/rider');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Registration failed.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-[calc(100vh-4rem)] flex items-center justify-center p-4 bg-slate-100">
      <div className="max-w-lg w-full bg-white rounded-3xl shadow-soft border border-slate-200 p-6 sm:p-8 space-y-6">
        <div className="text-center">
          <h1 className="text-2xl font-extrabold text-slate-900">Create your RideFlow account</h1>
          <p className="text-sm text-slate-500 mt-1">Choose whether you want to ride or drive</p>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <button
            type="button"
            onClick={() => setRole('RIDER')}
            className={`p-3.5 rounded-2xl border text-left transition flex items-center gap-3 ${
              role === 'RIDER'
                ? 'border-sky-600 bg-sky-50 text-sky-900'
                : 'border-slate-200 hover:border-slate-300'
            }`}
          >
            <UserCheck className="w-5 h-5 text-sky-600 shrink-0" />
            <div>
              <p className="font-bold text-sm">Rider</p>
              <p className="text-[11px] text-slate-500">Book & track rides</p>
            </div>
          </button>

          <button
            type="button"
            onClick={() => setRole('DRIVER')}
            className={`p-3.5 rounded-2xl border text-left transition flex items-center gap-3 ${
              role === 'DRIVER'
                ? 'border-sky-600 bg-sky-50 text-sky-900'
                : 'border-slate-200 hover:border-slate-300'
            }`}
          >
            <Car className="w-5 h-5 text-sky-600 shrink-0" />
            <div>
              <p className="font-bold text-sm">Driver</p>
              <p className="text-[11px] text-slate-500">Accept rides & earn</p>
            </div>
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Full Name</label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Alex Morgan"
                className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-slate-300"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                Phone Number
              </label>
              <input
                type="tel"
                required
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+15551234567"
                className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-slate-300"
              />
            </div>
          </div>

          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                Email Address
              </label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-slate-300"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Password</label>
              <input
                type="password"
                required
                minLength={6}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Min 6 characters"
                className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-slate-300"
              />
            </div>
          </div>

          {role === 'DRIVER' && (
            <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-3">
              <p className="text-xs font-bold uppercase tracking-wider text-slate-600">
                Vehicle & License Information
              </p>
              <div className="grid grid-cols-2 gap-3">
                <input
                  type="text"
                  required
                  value={vehicleMake}
                  onChange={(e) => setVehicleMake(e.target.value)}
                  placeholder="Make (e.g. Toyota)"
                  className="px-3 py-2 text-sm rounded-lg border border-slate-300 bg-white"
                />
                <input
                  type="text"
                  required
                  value={vehicleModel}
                  onChange={(e) => setVehicleModel(e.target.value)}
                  placeholder="Model (e.g. Camry)"
                  className="px-3 py-2 text-sm rounded-lg border border-slate-300 bg-white"
                />
                <input
                  type="text"
                  required
                  value={vehicleColor}
                  onChange={(e) => setVehicleColor(e.target.value)}
                  placeholder="Color"
                  className="px-3 py-2 text-sm rounded-lg border border-slate-300 bg-white"
                />
                <input
                  type="text"
                  required
                  value={plateNumber}
                  onChange={(e) => setPlateNumber(e.target.value)}
                  placeholder="Plate (NYC-1234)"
                  className="px-3 py-2 text-sm rounded-lg border border-slate-300 bg-white"
                />
                <select
                  value={vehicleType}
                  onChange={(e) => setVehicleType(e.target.value as RideType)}
                  className="px-3 py-2 text-sm rounded-lg border border-slate-300 bg-white"
                >
                  <option value="MOTO">Moto (2-Wheeler)</option>
                  <option value="GO">Cab Go (Mini/Sedan)</option>
                  <option value="PREMIER">Cab Premier (Executive)</option>
                  <option value="XL">Cab XL (SUV)</option>
                </select>
                <input
                  type="text"
                  required
                  value={licenseNumber}
                  onChange={(e) => setLicenseNumber(e.target.value)}
                  placeholder="Driver License #"
                  className="px-3 py-2 text-sm rounded-lg border border-slate-300 bg-white"
                />
              </div>
            </div>
          )}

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
            {loading ? 'Creating account...' : `Sign Up as ${role === 'DRIVER' ? 'Driver' : 'Rider'}`}
          </button>
        </form>

        <p className="text-center text-xs text-slate-500">
          Already registered?{' '}
          <Link href="/login" className="text-sky-600 font-semibold hover:underline">
            Sign in here
          </Link>
        </p>
      </div>
    </div>
  );
}
