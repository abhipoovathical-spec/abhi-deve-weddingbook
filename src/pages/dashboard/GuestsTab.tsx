import React, { useEffect, useState } from 'react';
import { Eye, Search, X } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { apiFetch } from '../../lib/api';

interface GuestRecord {
  guest_id: string;
  full_name: string;
  address: string | null;
  mobile: string | null;
  preferred_language: string;
  is_demo: number;
  created_at: string;
  gift_id: string;
  gift_type: 'monetary' | 'physical';
  gift_name: string | null;
  gift_description: string | null;
  estimated_value: number | null;
  gift_amount: number | null;
  gift_status: string;
  razorpay_payment_id: string | null;
  transaction_ref: string | null;
  payment_status: string | null;
  provider_mode: string | null;
  photos: Array<{ id: string; file_url: string; file_name: string }>;
}

export const GuestsTab: React.FC = () => {
  const { activeWedding } = useAuth();
  const [guests, setGuests] = useState<GuestRecord[]>([]);
  const [search, setSearch] = useState('');
  const [giftType, setGiftType] = useState('all');
  const [dateFilter, setDateFilter] = useState('');
  const [sort, setSort] = useState('newest');
  const [selected, setSelected] = useState<GuestRecord | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!activeWedding) return;
    setLoading(true);
    const params = new URLSearchParams({
      search,
      giftType,
      date: dateFilter,
      sort,
    });
    apiFetch<{ guests: GuestRecord[] }>(
      `/api/dashboard/${activeWedding.id}/guests?${params.toString()}`
    )
      .then((res) => setGuests(res.guests))
      .finally(() => setLoading(false));
  }, [activeWedding?.id, search, giftType, dateFilter, sort]);

  return (
    <div className="font-dashboard space-y-5">
      <div className="rounded-3xl border border-[#E4DFD2] bg-white p-5 shadow-sm">
        <div className="grid gap-3 md:grid-cols-4">
          <div className="relative md:col-span-2">
            <Search className="absolute left-3.5 top-3 h-4 w-4 text-[#899889]" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search by guest name, place, or gift..."
              className="w-full rounded-xl border border-[#E4DFD2] bg-[#F8F6EF] py-2.5 pl-10 pr-3 text-sm text-[#34372F] outline-none focus:border-[#899889] focus:bg-white"
            />
          </div>
          <select
            value={giftType}
            onChange={(e) => setGiftType(e.target.value)}
            className="rounded-xl border border-[#E4DFD2] bg-[#F8F6EF] px-3 py-2.5 text-sm text-[#34372F] outline-none focus:border-[#899889]"
          >
            <option value="all">All Gift Types</option>
            <option value="monetary">Monetary (UPI)</option>
            <option value="physical">Physical Gifts</option>
          </select>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            <input
              type="date"
              value={dateFilter}
              onChange={(e) => setDateFilter(e.target.value)}
              className="w-full rounded-xl border border-[#E4DFD2] bg-[#F8F6EF] px-2.5 py-2 text-xs text-[#34372F] outline-none"
            />
            <select
              value={sort}
              onChange={(e) => setSort(e.target.value)}
              className="w-full rounded-xl border border-[#E4DFD2] bg-[#F8F6EF] px-2.5 py-2 text-xs text-[#34372F] outline-none"
            >
              <option value="newest">Newest</option>
              <option value="amount_desc">Amount: High-Low</option>
              <option value="amount_asc">Amount: Low-High</option>
              <option value="name_asc">Name: A-Z</option>
            </select>
          </div>
        </div>
      </div>

      {/* Mobile Card List (320px - 767px) */}
      <div className="space-y-3 md:hidden">
        {loading ? (
          <div className="rounded-2xl border border-[#E4DFD2] bg-white p-6 text-center text-sm text-[#77776F]">
            Loading guest records...
          </div>
        ) : guests.length === 0 ? (
          <div className="rounded-2xl border border-[#E4DFD2] bg-white p-6 text-center text-sm text-[#77776F]">
            No guest records match your filter.
          </div>
        ) : (
          guests.map((g) => (
            <div
              key={g.guest_id}
              className="rounded-2xl border border-[#E4DFD2] bg-white p-4 shadow-sm"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="font-semibold text-[#34372F]">{g.full_name}</p>
                  <p className="text-xs text-[#77776F]">{g.address || 'Address not provided'}</p>
                </div>
                <span
                  className={`shrink-0 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                    g.gift_type === 'monetary'
                      ? 'bg-[#EEF1EC] text-[#667765]'
                      : 'bg-[#F1EEE5] text-[#777B55]'
                  }`}
                >
                  {g.gift_type === 'monetary' ? 'UPI' : 'Physical'}
                </span>
              </div>
              <div className="mt-3 flex items-center justify-between border-t border-[#E4DFD2]/70 pt-3 text-xs">
                <div>
                  <span className="font-bold text-[#34372F]">
                    {g.gift_type === 'monetary'
                      ? `₹${Number(g.gift_amount || 0).toLocaleString('en-IN')}`
                      : g.estimated_value
                      ? `~₹${Number(g.estimated_value).toLocaleString('en-IN')}`
                      : g.gift_name || 'Gift'}
                  </span>
                  <span className="ml-2 text-[#77776F]">• {g.created_at.slice(0, 10)}</span>
                </div>
                <button
                  type="button"
                  onClick={() => setSelected(g)}
                  className="inline-flex items-center gap-1 rounded-lg border border-[#E4DFD2] bg-[#F8F6EF] px-2.5 py-1.5 text-xs font-medium text-[#667765]"
                >
                  <Eye className="h-3.5 w-3.5" /> View
                </button>
              </div>
            </div>
          ))
        )}
      </div>

      {/* Desktop / Tablet Table (768px+) */}
      <div className="hidden overflow-hidden rounded-3xl border border-[#E4DFD2] bg-white shadow-sm md:block">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-[#667765] text-xs uppercase tracking-wider text-[#F8F6EF]">
              <tr>
                <th className="px-5 py-3.5">Guest Name</th>
                <th className="px-5 py-3.5">Address</th>
                <th className="px-5 py-3.5">Gift Type</th>
                <th className="px-5 py-3.5">Amount / Value</th>
                <th className="px-5 py-3.5">Date</th>
                <th className="px-5 py-3.5">Status</th>
                <th className="px-5 py-3.5 text-right">Details</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E4DFD2]/60">
              {loading ? (
                <tr>
                  <td colSpan={7} className="px-5 py-8 text-center text-[#77776F]">
                    Loading guest records...
                  </td>
                </tr>
              ) : guests.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-5 py-8 text-center text-[#77776F]">
                    No guest records match your filter.
                  </td>
                </tr>
              ) : (
                guests.map((g) => (
                  <tr key={g.guest_id} className="transition hover:bg-[#F8F6EF]">
                    <td className="px-5 py-3.5 font-semibold text-[#34372F]">
                      {g.full_name}
                      {g.is_demo === 1 && (
                        <span className="ml-2 rounded bg-[#F1EEE5] px-1.5 py-0.5 text-[10px] font-medium text-[#777B55]">
                          Demo
                        </span>
                      )}
                    </td>
                    <td className="px-5 py-3.5 text-[#77776F]">{g.address || '—'}</td>
                    <td className="px-5 py-3.5">
                      <span
                        className={`rounded-full px-2.5 py-1 text-xs font-semibold ${
                          g.gift_type === 'monetary'
                            ? 'bg-[#EEF1EC] text-[#667765]'
                            : 'bg-[#F1EEE5] text-[#777B55]'
                        }`}
                      >
                        {g.gift_type === 'monetary' ? 'Monetary UPI' : 'Physical Gift'}
                      </span>
                    </td>
                    <td className="px-5 py-3.5 font-semibold text-[#34372F]">
                      {g.gift_type === 'monetary'
                        ? `₹${Number(g.gift_amount || 0).toLocaleString('en-IN')}`
                        : g.estimated_value
                        ? `~₹${Number(g.estimated_value).toLocaleString('en-IN')}`
                        : g.gift_name || 'Gift'}
                    </td>
                    <td className="px-5 py-3.5 text-xs text-[#77776F]">
                      {g.created_at.slice(0, 10)}
                    </td>
                    <td className="px-5 py-3.5">
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                          (g.payment_status || g.gift_status) === 'verified' ||
                          g.gift_status === 'recorded'
                            ? 'bg-[#EEF1EC] text-[#667765]'
                            : 'bg-[#F1EEE5] text-[#777B55]'
                        }`}
                      >
                        {(g.payment_status || g.gift_status).toUpperCase()}
                      </span>
                    </td>
                    <td className="px-5 py-3.5 text-right">
                      <button
                        type="button"
                        onClick={() => setSelected(g)}
                        className="inline-flex items-center gap-1 rounded-lg border border-[#E4DFD2] bg-[#F8F6EF] px-2.5 py-1 text-xs font-medium text-[#667765] transition hover:border-[#899889] hover:bg-white"
                      >
                        <Eye className="h-3.5 w-3.5" /> View
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Individual Guest Details Modal */}
      {selected && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#34372F]/60 p-4 backdrop-blur-sm">
          <div className="relative max-h-[90dvh] w-full max-w-lg overflow-y-auto rounded-3xl border border-[#E4DFD2] bg-white p-6 shadow-2xl">
            <button
              type="button"
              onClick={() => setSelected(null)}
              className="absolute right-4 top-4 rounded-full p-1.5 text-[#77776F] hover:bg-[#F1EEE5]"
            >
              <X className="h-5 w-5" />
            </button>
            <h3 className="font-display text-2xl font-bold text-[#34372F]">{selected.full_name}</h3>
            <p className="text-xs text-[#77776F]">
              Recorded {selected.created_at.slice(0, 16).replace('T', ' ')}
            </p>
            <div className="mt-4 space-y-2 rounded-2xl border border-[#E4DFD2] bg-[#F8F6EF] p-4 text-sm text-[#34372F]">
              <p>
                <strong>Address:</strong> {selected.address || 'Not provided'}
              </p>
              <p>
                <strong>Mobile:</strong> {selected.mobile || 'Not provided'}
              </p>
              <p>
                <strong>Gift Type:</strong>{' '}
                {selected.gift_type === 'monetary' ? 'Monetary Contribution' : 'Physical Gift'}
              </p>
              {selected.gift_type === 'monetary' ? (
                <>
                  <p>
                    <strong>Amount:</strong> ₹{Number(selected.gift_amount || 0).toLocaleString('en-IN')}
                  </p>
                  {selected.gift_description && (
                    <p>
                      <strong>Message:</strong> {selected.gift_description}
                    </p>
                  )}
                  <p>
                    <strong>UTR / Transaction Ref:</strong>{' '}
                    <span className="font-mono text-xs">
                      {selected.transaction_ref || selected.razorpay_payment_id || '—'}
                    </span>
                  </p>
                </>
              ) : (
                <>
                  <p>
                    <strong>Gift Name:</strong> {selected.gift_name}
                  </p>
                  {selected.gift_description && (
                    <p>
                      <strong>Description:</strong> {selected.gift_description}
                    </p>
                  )}
                  {selected.estimated_value && (
                    <p>
                      <strong>Estimated Value:</strong> ₹
                      {Number(selected.estimated_value).toLocaleString('en-IN')}
                    </p>
                  )}
                </>
              )}
            </div>
            {selected.photos.length > 0 && (
              <div className="mt-4">
                <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-[#77776F]">
                  Gift Photographs
                </p>
                <div className="grid grid-cols-3 gap-2">
                  {selected.photos.map((p) => (
                    <img
                      key={p.id}
                      src={p.file_url}
                      alt={p.file_name}
                      loading="lazy"
                      className="h-24 w-full rounded-xl border border-[#E4DFD2] object-cover"
                    />
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
