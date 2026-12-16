import React from 'react';

const STYLES: Record<string, string> = {
  REQUESTED: 'bg-amber-100 text-amber-800 border-amber-200',
  ACCEPTED: 'bg-sky-100 text-sky-800 border-sky-200',
  ARRIVING: 'bg-indigo-100 text-indigo-800 border-indigo-200',
  IN_PROGRESS: 'bg-emerald-100 text-emerald-800 border-emerald-200',
  COMPLETED: 'bg-slate-900 text-white border-slate-900',
  CANCELLED: 'bg-rose-100 text-rose-800 border-rose-200',
  PAID: 'bg-emerald-100 text-emerald-800 border-emerald-200',
  SUCCEEDED: 'bg-emerald-100 text-emerald-800 border-emerald-200',
  PENDING: 'bg-amber-100 text-amber-800 border-amber-200',
  FAILED: 'bg-rose-100 text-rose-800 border-rose-200',
  ACTIVE: 'bg-red-600 text-white border-red-700 animate-pulse',
  ACKNOWLEDGED: 'bg-amber-500 text-white border-amber-600',
  RESOLVED: 'bg-emerald-100 text-emerald-800 border-emerald-200',
  OPEN: 'bg-sky-100 text-sky-800 border-sky-200',
  CLOSED: 'bg-slate-200 text-slate-700 border-slate-300',
};

export function StatusBadge({ status }: { status: string }) {
  const cls = STYLES[status] || 'bg-slate-100 text-slate-700 border-slate-200';
  return (
    <span
      className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold border ${cls}`}
    >
      {status.replace(/_/g, ' ')}
    </span>
  );
}
