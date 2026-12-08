import React, { useEffect, useState } from 'react';
import { ShieldCheck } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { apiFetch } from '../../lib/api';

interface MonetaryContribution {
  id: string;
  guest_name: string;
  guest_mobile: string | null;
  amount: number;
  razorpay_payment_id: string | null;
  transaction_ref: string | null;
  provider_mode: string;
  status: string;
  verified_at: string | null;
  created_at: string;
  is_demo: number;
}

export const MonetaryTab: React.FC = () => {
  const { activeWedding } = useAuth();
  const [rows, setRows] = useState<MonetaryContribution[]>([]);
  const [confirmedTotal, setConfirmedTotal] = useState(0);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!activeWedding) return;
    setLoading(true);
    apiFetch<{ contributions: MonetaryContribution[]; confirmedTotal: number }>(
      `/api/dashboard/${activeWedding.id}/monetary`
    )
      .then((res) => {
        setRows(res.contributions);
        setConfirmedTotal(res.confirmedTotal);
      })
      .finally(() => setLoading(false));
  }, [activeWedding?.id]);

  return (
    <div className="font-dashboard space-y-6">
      <div className="botanical-sage-gradient flex flex-wrap items-center justify-between gap-4 rounded-3xl border border-[#C5AD82]/60 p-6 text-white shadow-sage">
        <div>
          <p className="text-xs font-semibold uppercase tracking-widest text-[#F1EEE5]">
            Confirmed Verified Total
          </p>
          <p className="mt-1 text-4xl font-bold">
            ₹{Number(confirmedTotal).toLocaleString('en-IN')}
          </p>
          <p className="mt-1 text-xs text-[#F1EEE5]/85">
            Only server-verified Razorpay / UPI transactions are counted in this total.
          </p>
        </div>
        <div className="inline-flex items-center gap-2 rounded-2xl border border-white/25 bg-white/10 px-4 py-2.5 text-xs font-medium text-[#F8F6EF] backdrop-blur-sm">
          <ShieldCheck className="h-4 w-4 text-[#C5AD82]" />
          Webhook &amp; HMAC Protected
        </div>
      </div>

      {/* Mobile Card List (320px - 767px) */}
      <div className="space-y-3 md:hidden">
        {loading ? (
          <div className="rounded-2xl border border-[#E4DFD2] bg-white p-6 text-center text-sm text-[#77776F]">
            Loading monetary contributions...
          </div>
        ) : rows.length === 0 ? (
          <div className="rounded-2xl border border-[#E4DFD2] bg-white p-6 text-center text-sm text-[#77776F]">
            No monetary contributions yet.
          </div>
        ) : (
          rows.map((r) => (
            <div key={r.id} className="rounded-2xl border border-[#E4DFD2] bg-white p-4 shadow-sm">
              <div className="flex items-start justify-between gap-2">
                <p className="font-semibold text-[#34372F]">{r.guest_name}</p>
                <span className="font-bold text-[#667765]">
                  ₹{Number(r.amount).toLocaleString('en-IN')}
                </span>
              </div>
              <p className="mt-1 break-all font-mono text-[11px] text-[#77776F]">
                ID: {r.razorpay_payment_id || 'Pending'} • Ref: {r.transaction_ref || '—'}
              </p>
              <div className="mt-2.5 flex items-center justify-between text-xs">
                <span className="text-[#77776F]">
                  {(r.verified_at || r.created_at).slice(0, 10)}
                </span>
                <span
                  className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                    r.status === 'verified'
                      ? 'bg-[#EEF1EC] text-[#667765]'
                      : r.status === 'failed'
                      ? 'bg-rose-50 text-rose-700'
                      : 'bg-[#F1EEE5] text-[#777B55]'
                  }`}
                >
                  {r.status.toUpperCase()}
                </span>
              </div>
            </div>
          ))
        )}
      </div>

      {/* Desktop / Tablet Table (768px+) */}
      <div className="hidden overflow-hidden rounded-3xl border border-[#E4DFD2] bg-white shadow-sm md:block">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-[#F1EEE5] text-xs uppercase tracking-wider text-[#34372F]">
              <tr>
                <th className="px-5 py-3.5">Guest Name</th>
                <th className="px-5 py-3.5">Contribution Amount</th>
                <th className="px-5 py-3.5">Payment ID</th>
                <th className="px-5 py-3.5">Transaction Reference</th>
                <th className="px-5 py-3.5">Payment Date</th>
                <th className="px-5 py-3.5">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E4DFD2]/60">
              {loading ? (
                <tr>
                  <td colSpan={6} className="px-5 py-8 text-center text-[#77776F]">
                    Loading monetary contributions...
                  </td>
                </tr>
              ) : rows.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-5 py-8 text-center text-[#77776F]">
                    No monetary contributions yet.
                  </td>
                </tr>
              ) : (
                rows.map((r) => (
                  <tr key={r.id} className="transition hover:bg-[#F8F6EF]">
                    <td className="px-5 py-3.5 font-semibold text-[#34372F]">
                      {r.guest_name}
                      {r.is_demo === 1 && (
                        <span className="ml-2 rounded bg-[#F1EEE5] px-1.5 py-0.5 text-[10px] text-[#777B55]">
                          Demo
                        </span>
                      )}
                    </td>
                    <td className="px-5 py-3.5 font-bold text-[#667765]">
                      ₹{Number(r.amount).toLocaleString('en-IN')}
                    </td>
                    <td className="px-5 py-3.5 font-mono text-xs text-[#77776F]">
                      {r.razorpay_payment_id || 'Pending'}
                    </td>
                    <td className="px-5 py-3.5 font-mono text-xs text-[#77776F]">
                      {r.transaction_ref || '—'}
                    </td>
                    <td className="px-5 py-3.5 text-xs text-[#77776F]">
                      {(r.verified_at || r.created_at).slice(0, 10)}
                    </td>
                    <td className="px-5 py-3.5">
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                          r.status === 'verified'
                            ? 'bg-[#EEF1EC] text-[#667765]'
                            : r.status === 'failed'
                            ? 'bg-rose-50 text-rose-700'
                            : 'bg-[#F1EEE5] text-[#777B55]'
                        }`}
                      >
                        {r.status.toUpperCase()}
                      </span>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
