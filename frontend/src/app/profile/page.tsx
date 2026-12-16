'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  CheckCircle2,
  CreditCard,
  Plus,
  Shield,
  Trash2,
  User as UserIcon,
  Wallet,
} from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { apiFetch } from '@/lib/api';
import { EmergencyContact, PaymentMethodRecord, RideType } from '@/lib/types';

export default function ProfilePage() {
  const { user, loading: authLoading, refreshUser } = useAuth();
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [avatarUrl, setAvatarUrl] = useState('');

  // Driver fields
  const [vehicleMake, setVehicleMake] = useState('');
  const [vehicleModel, setVehicleModel] = useState('');
  const [vehicleColor, setVehicleColor] = useState('');
  const [plateNumber, setPlateNumber] = useState('');
  const [vehicleType, setVehicleType] = useState<RideType>('GO');

  const [paymentMethods, setPaymentMethods] = useState<PaymentMethodRecord[]>([]);
  const [contacts, setContacts] = useState<EmergencyContact[]>([]);

  // New Payment Method
  const [pmType, setPmType] = useState<'CARD' | 'UPI'>('CARD');
  const [pmLabel, setPmLabel] = useState('');
  const [pmLast4, setPmLast4] = useState('');
  const [pmUpi, setPmUpi] = useState('');

  // New Emergency Contact
  const [ecName, setEcName] = useState('');
  const [ecPhone, setEcPhone] = useState('');
  const [ecRelation, setEcRelation] = useState('');

  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  const loadData = useCallback(async () => {
    if (!user) return;
    setName(user.name);
    setPhone(user.phone || '');
    setAvatarUrl(user.avatarUrl || '');
    if (user.driverProfile) {
      setVehicleMake(user.driverProfile.vehicleMake);
      setVehicleModel(user.driverProfile.vehicleModel);
      setVehicleColor(user.driverProfile.vehicleColor);
      setPlateNumber(user.driverProfile.plateNumber);
      setVehicleType(user.driverProfile.vehicleType);
    }

    const [pmRes, ecRes] = await Promise.all([
      apiFetch<{ paymentMethods: PaymentMethodRecord[] }>('/api/users/payment-methods'),
      apiFetch<{ contacts: EmergencyContact[] }>('/api/users/emergency-contacts'),
    ]);
    setPaymentMethods(pmRes.paymentMethods);
    setContacts(ecRes.contacts);
  }, [user]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  if (authLoading) return <div className="p-8 text-center text-sm text-slate-500">Loading...</div>;
  if (!user) {
    return (
      <div className="max-w-lg mx-auto my-16 bg-white p-8 rounded-2xl border text-center space-y-4">
        <p className="font-bold text-lg">Sign in to manage your profile</p>
        <Link href="/login" className="inline-block px-5 py-2.5 rounded-xl bg-slate-900 text-white text-sm font-semibold">
          Sign In
        </Link>
      </div>
    );
  }

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setMessage('');
    setError('');
    try {
      await apiFetch('/api/users/profile', {
        method: 'PATCH',
        body: JSON.stringify({
          name,
          phone,
          avatarUrl,
          ...(user.role === 'DRIVER'
            ? { vehicleMake, vehicleModel, vehicleColor, plateNumber, vehicleType }
            : {}),
        }),
      });
      await refreshUser();
      setMessage('Profile updated successfully.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update profile.');
    } finally {
      setSaving(false);
    }
  };

  const handleTopup = async (amount: number) => {
    await apiFetch('/api/users/wallet/topup', {
      method: 'POST',
      body: JSON.stringify({ amount }),
    });
    await refreshUser();
    setMessage(`Added $${amount} to your RideFlow Wallet!`);
  };

  const handleAddPaymentMethod = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    try {
      await apiFetch('/api/users/payment-methods', {
        method: 'POST',
        body: JSON.stringify({
          type: pmType,
          label: pmLabel,
          last4: pmType === 'CARD' ? pmLast4 : undefined,
          upiId: pmType === 'UPI' ? pmUpi : undefined,
          isDefault: true,
        }),
      });
      setPmLabel('');
      setPmLast4('');
      setPmUpi('');
      loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not add payment method.');
    }
  };

  const handleDeletePm = async (id: string) => {
    await apiFetch(`/api/users/payment-methods/${id}`, { method: 'DELETE' });
    loadData();
  };

  const handleAddContact = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    try {
      await apiFetch('/api/users/emergency-contacts', {
        method: 'POST',
        body: JSON.stringify({ name: ecName, phone: ecPhone, relation: ecRelation }),
      });
      setEcName('');
      setEcPhone('');
      setEcRelation('');
      loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not add emergency contact.');
    }
  };

  const handleDeleteContact = async (id: string) => {
    await apiFetch(`/api/users/emergency-contacts/${id}`, { method: 'DELETE' });
    loadData();
  };

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold text-slate-900">Profile, Wallet & Safety</h1>
        <p className="text-sm text-slate-500">
          Update your personal info, payment methods, and emergency SOS contacts.
        </p>
      </div>

      {message && (
        <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-semibold flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4" />
          <span>{message}</span>
        </div>
      )}
      {error && (
        <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold">
          {error}
        </div>
      )}

      <div className="grid lg:grid-cols-2 gap-6">
        {/* Personal Details Form */}
        <form
          onSubmit={handleSaveProfile}
          className="bg-white rounded-2xl border border-slate-200 p-6 space-y-4 shadow-sm"
        >
          <div className="flex items-center gap-3">
            <UserIcon className="w-5 h-5 text-sky-600" />
            <h2 className="font-bold text-lg">Personal Details</h2>
          </div>

          <div className="flex items-center gap-4">
            <img
              src={avatarUrl || `https://api.dicebear.com/9.x/avataaars/svg?seed=${user.name}`}
              alt={user.name}
              className="w-14 h-14 rounded-2xl bg-slate-100 border border-slate-200 object-cover"
            />
            <div className="text-xs">
              <p className="font-bold text-slate-900 text-sm">{user.email}</p>
              <p className="text-slate-500">Role: {user.role}</p>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Full Name</label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full px-3.5 py-2 text-sm rounded-xl border border-slate-300"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Phone Number</label>
            <input
              type="text"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              className="w-full px-3.5 py-2 text-sm rounded-xl border border-slate-300"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">
              Profile Picture URL
            </label>
            <input
              type="url"
              value={avatarUrl}
              onChange={(e) => setAvatarUrl(e.target.value)}
              placeholder="https://..."
              className="w-full px-3.5 py-2 text-sm rounded-xl border border-slate-300"
            />
          </div>

          {user.role === 'DRIVER' && (
            <div className="pt-2 border-t border-slate-100 space-y-3">
              <p className="text-xs font-bold text-slate-500 uppercase">Vehicle Details</p>
              <div className="grid grid-cols-2 gap-3">
                <input
                  type="text"
                  value={vehicleMake}
                  onChange={(e) => setVehicleMake(e.target.value)}
                  placeholder="Make"
                  className="px-3 py-2 text-sm rounded-lg border border-slate-300"
                />
                <input
                  type="text"
                  value={vehicleModel}
                  onChange={(e) => setVehicleModel(e.target.value)}
                  placeholder="Model"
                  className="px-3 py-2 text-sm rounded-lg border border-slate-300"
                />
                <input
                  type="text"
                  value={vehicleColor}
                  onChange={(e) => setVehicleColor(e.target.value)}
                  placeholder="Color"
                  className="px-3 py-2 text-sm rounded-lg border border-slate-300"
                />
                <input
                  type="text"
                  value={plateNumber}
                  onChange={(e) => setPlateNumber(e.target.value)}
                  placeholder="Plate #"
                  className="px-3 py-2 text-sm rounded-lg border border-slate-300"
                />
              </div>
            </div>
          )}

          <button
            type="submit"
            disabled={saving}
            className="w-full py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-sm font-semibold transition"
          >
            {saving ? 'Saving...' : 'Save Profile Changes'}
          </button>
        </form>

        {/* Wallet & Payment Methods */}
        <div className="space-y-6">
          <div className="bg-slate-900 text-white rounded-2xl p-6 shadow-sm flex items-center justify-between">
            <div>
              <p className="text-xs text-slate-400 flex items-center gap-1.5">
                <Wallet className="w-4 h-4 text-emerald-400" />
                RideFlow Wallet Balance
              </p>
              <p className="text-3xl font-extrabold mt-1">${user.walletBalance.toFixed(2)}</p>
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => handleTopup(25)}
                className="px-3 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-bold"
              >
                +$25
              </button>
              <button
                type="button"
                onClick={() => handleTopup(50)}
                className="px-3 py-2 rounded-xl bg-sky-500 hover:bg-sky-400 text-slate-950 text-xs font-bold"
              >
                +$50
              </button>
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 p-6 space-y-4 shadow-sm">
            <div className="flex items-center gap-2">
              <CreditCard className="w-5 h-5 text-sky-600" />
              <h2 className="font-bold text-lg">Saved Payment Methods</h2>
            </div>

            <div className="space-y-2">
              {paymentMethods.map((pm) => (
                <div
                  key={pm.id}
                  className="flex items-center justify-between p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs"
                >
                  <div>
                    <p className="font-bold text-slate-800">
                      {pm.label}{' '}
                      {pm.isDefault && (
                        <span className="ml-1 text-[10px] bg-sky-100 text-sky-700 px-1.5 py-0.5 rounded">
                          Default
                        </span>
                      )}
                    </p>
                    <p className="text-slate-500">
                      {pm.type}
                      {pm.last4 ? ` •••• ${pm.last4}` : ''}
                      {pm.upiId ? ` • ${pm.upiId}` : ''}
                    </p>
                  </div>
                  <button
                    onClick={() => handleDeletePm(pm.id)}
                    className="p-1.5 text-slate-400 hover:text-rose-600"
                    title="Remove"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>

            <form onSubmit={handleAddPaymentMethod} className="pt-2 border-t space-y-2.5">
              <p className="text-xs font-semibold text-slate-600">Add Payment Method</p>
              <div className="grid grid-cols-3 gap-2">
                <select
                  value={pmType}
                  onChange={(e) => setPmType(e.target.value as 'CARD' | 'UPI')}
                  className="px-2.5 py-2 text-xs rounded-lg border border-slate-300"
                >
                  <option value="CARD">Card</option>
                  <option value="UPI">UPI</option>
                </select>
                <input
                  type="text"
                  required
                  value={pmLabel}
                  onChange={(e) => setPmLabel(e.target.value)}
                  placeholder="Label (Personal)"
                  className="col-span-2 px-2.5 py-2 text-xs rounded-lg border border-slate-300"
                />
              </div>
              <div className="flex gap-2">
                {pmType === 'CARD' ? (
                  <input
                    type="text"
                    required
                    maxLength={4}
                    value={pmLast4}
                    onChange={(e) => setPmLast4(e.target.value)}
                    placeholder="Last 4 digits (e.g. 4242)"
                    className="flex-1 px-2.5 py-2 text-xs rounded-lg border border-slate-300"
                  />
                ) : (
                  <input
                    type="text"
                    required
                    value={pmUpi}
                    onChange={(e) => setPmUpi(e.target.value)}
                    placeholder="UPI ID (name@bank)"
                    className="flex-1 px-2.5 py-2 text-xs rounded-lg border border-slate-300"
                  />
                )}
                <button
                  type="submit"
                  className="px-3.5 py-2 rounded-lg bg-slate-900 text-white text-xs font-semibold inline-flex items-center gap-1"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Add
                </button>
              </div>
            </form>
          </div>
        </div>
      </div>

      {/* Emergency Contacts */}
      <div className="bg-white rounded-2xl border border-slate-200 p-6 space-y-4 shadow-sm">
        <div className="flex items-center gap-2">
          <Shield className="w-5 h-5 text-rose-600" />
          <h2 className="font-bold text-lg">Emergency SOS Contacts</h2>
        </div>
        <p className="text-xs text-slate-500">
          When you press the SOS button during a ride, your live location link is immediately
          shared with these trusted contacts.
        </p>

        <div className="grid sm:grid-cols-2 md:grid-cols-3 gap-3">
          {contacts.map((c) => (
            <div
              key={c.id}
              className="p-3.5 rounded-xl bg-rose-50/50 border border-rose-200 flex items-center justify-between text-xs"
            >
              <div>
                <p className="font-bold text-slate-900">{c.name}</p>
                <p className="text-slate-600">{c.phone}</p>
                <p className="text-[11px] text-rose-700 font-medium">{c.relation}</p>
              </div>
              <button
                onClick={() => handleDeleteContact(c.id)}
                className="p-1.5 text-slate-400 hover:text-rose-600"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          ))}
        </div>

        <form onSubmit={handleAddContact} className="grid sm:grid-cols-4 gap-2 pt-2">
          <input
            type="text"
            required
            value={ecName}
            onChange={(e) => setEcName(e.target.value)}
            placeholder="Contact Name"
            className="px-3 py-2 text-xs rounded-lg border border-slate-300"
          />
          <input
            type="text"
            required
            value={ecPhone}
            onChange={(e) => setEcPhone(e.target.value)}
            placeholder="Phone (+1555...)"
            className="px-3 py-2 text-xs rounded-lg border border-slate-300"
          />
          <input
            type="text"
            required
            value={ecRelation}
            onChange={(e) => setEcRelation(e.target.value)}
            placeholder="Relation (Sibling, Parent)"
            className="px-3 py-2 text-xs rounded-lg border border-slate-300"
          />
          <button
            type="submit"
            className="px-4 py-2 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-xs font-semibold"
          >
            Add Emergency Contact
          </button>
        </form>
      </div>
    </div>
  );
}
