import React, { useEffect, useState } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Bell, CheckCircle2, Gift, IndianRupee, ShieldCheck, Users } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { apiFetch } from '../../lib/api';

interface OverviewResponse {
  stats: {
    totalGuests: number;
    totalMonetaryAmount: number;
    totalPhysicalGifts: number;
    totalVerifiedPayments: number;
    totalGiftPhotos: number;
  };
  giftDistribution: Array<{ name: string; value: number }>;
  dailyActivity: Array<{
    day: string;
    monetaryTotal: number;
    totalSubmissions: number;
    physicalCount: number;
  }>;
  notifications: Array<{
    id: string;
    title: string;
    message: string;
    type: string;
    is_read: number;
    created_at: string;
  }>;
}

const PIE_COLORS = ['#667765', '#C5AD82'];

export const OverviewTab: React.FC = () => {
  const { activeWedding } = useAuth();
  const [data, setData] = useState<OverviewResponse | null>(null);
  const [loading, setLoading] = useState(true);

  const loadOverview = () => {
    if (!activeWedding) return;
    setLoading(true);
    apiFetch<OverviewResponse>(`/api/dashboard/${activeWedding.id}/overview`)
      .then(setData)
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    loadOverview();
  }, [activeWedding?.id]);

  const markNotificationsRead = async () => {
    if (!activeWedding) return;
    await apiFetch(`/api/dashboard/${activeWedding.id}/notifications/read`, { method: 'POST' });
    loadOverview();
  };

  if (loading || !data) {
    return <div className="py-12 text-center text-sm text-[#77776F]">Loading wedding analytics...</div>;
  }

  const cards = [
    {
      label: 'Total Registered Guests',
      value: data.stats.totalGuests,
      icon: Users,
      sub: 'Guests recorded in Wedding Book',
    },
    {
      label: 'Total Monetary Contributions',
      value: `₹${Number(data.stats.totalMonetaryAmount).toLocaleString('en-IN')}`,
      icon: IndianRupee,
      sub: 'Strictly verified payments only',
    },
    {
      label: 'Total Physical Gifts',
      value: data.stats.totalPhysicalGifts,
      icon: Gift,
      sub: `${data.stats.totalGiftPhotos} gift photos archived`,
    },
    {
      label: 'Total Verified Payments',
      value: data.stats.totalVerifiedPayments,
      icon: ShieldCheck,
      sub: 'Server-verified UPI transactions',
    },
  ];

  return (
    <div className="font-dashboard space-y-7">
      {/* Stat Cards */}
      <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-4">
        {cards.map((c) => (
          <div
            key={c.label}
            className="rounded-3xl border border-[#E4DFD2] bg-white p-6 shadow-sm transition duration-300 hover:-translate-y-0.5 hover:border-[#899889] hover:shadow-botanical"
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wider text-[#77776F]">
                {c.label}
              </span>
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#EEF1EC] text-[#667765]">
                <c.icon className="h-5 w-5" />
              </div>
            </div>
            <p className="mt-3 text-3xl font-bold text-[#34372F]">{c.value}</p>
            <p className="mt-1 text-xs text-[#77776F]">{c.sub}</p>
          </div>
        ))}
      </div>

      {/* Charts Row */}
      <div className="grid gap-6 lg:grid-cols-3">
        {/* Contributions Overview */}
        <div className="min-w-0 rounded-3xl border border-[#E4DFD2] bg-white p-5 shadow-sm sm:p-6 lg:col-span-2">
          <h2 className="font-display text-xl font-bold text-[#34372F]">Contributions Overview</h2>
          <p className="text-xs text-[#77776F]">Verified UPI contribution trend by day (₹)</p>
          <div className="mt-4 h-56 w-full sm:h-64">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={data.dailyActivity}>
                <defs>
                  <linearGradient id="wbSage" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#667765" stopOpacity={0.35} />
                    <stop offset="95%" stopColor="#667765" stopOpacity={0.02} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#E4DFD2" />
                <XAxis dataKey="day" tick={{ fontSize: 11, fill: '#77776F' }} />
                <YAxis tick={{ fontSize: 11, fill: '#77776F' }} />
                <Tooltip />
                <Area
                  type="monotone"
                  dataKey="monetaryTotal"
                  name="Verified UPI (₹)"
                  stroke="#667765"
                  strokeWidth={2.5}
                  fill="url(#wbSage)"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Gift Type Distribution */}
        <div className="min-w-0 rounded-3xl border border-[#E4DFD2] bg-white p-5 shadow-sm sm:p-6">
          <h2 className="font-display text-xl font-bold text-[#34372F]">Gift Type Distribution</h2>
          <p className="text-xs text-[#77776F]">Monetary vs Physical gifts</p>
          <div className="mt-4 h-56 w-full sm:h-64">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={data.giftDistribution}
                  dataKey="value"
                  nameKey="name"
                  cx="50%"
                  cy="50%"
                  innerRadius={52}
                  outerRadius={82}
                  paddingAngle={4}
                >
                  {data.giftDistribution.map((entry, index) => (
                    <Cell key={entry.name} fill={PIE_COLORS[index % PIE_COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip />
              </PieChart>
            </ResponsiveContainer>
          </div>
          <div className="flex justify-center gap-4 text-xs text-[#34372F]">
            {data.giftDistribution.map((d, idx) => (
              <span key={d.name} className="inline-flex items-center gap-1.5">
                <span
                  className="h-2.5 w-2.5 rounded-full"
                  style={{ backgroundColor: PIE_COLORS[idx % PIE_COLORS.length] }}
                />
                {d.name}: <strong>{d.value}</strong>
              </span>
            ))}
          </div>
        </div>
      </div>

      {/* Daily Activity Bar Chart + Recent Notifications */}
      <div className="grid gap-6 lg:grid-cols-2">
        <div className="min-w-0 rounded-3xl border border-[#E4DFD2] bg-white p-5 shadow-sm sm:p-6">
          <h2 className="font-display text-xl font-bold text-[#34372F]">
            Daily Contribution Activity
          </h2>
          <p className="text-xs text-[#77776F]">Guest submissions per day</p>
          <div className="mt-4 h-56 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data.dailyActivity}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E4DFD2" />
                <XAxis dataKey="day" tick={{ fontSize: 11, fill: '#77776F' }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#77776F' }} />
                <Tooltip />
                <Bar
                  dataKey="totalSubmissions"
                  name="Guest Submissions"
                  fill="#C5AD82"
                  radius={[8, 8, 0, 0]}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="rounded-3xl border border-[#E4DFD2] bg-white p-6 shadow-sm">
          <div className="flex items-center justify-between">
            <h2 className="font-display flex items-center gap-2 text-xl font-bold text-[#34372F]">
              <Bell className="h-5 w-5 text-[#C5AD82]" />
              Recent Activity &amp; Alerts
            </h2>
            <button
              type="button"
              onClick={markNotificationsRead}
              className="text-xs font-medium text-[#667765] hover:underline"
            >
              Mark all read
            </button>
          </div>
          <div className="mt-4 max-h-56 space-y-2.5 overflow-y-auto pr-1">
            {data.notifications.length === 0 ? (
              <p className="text-xs text-[#77776F]">No notifications yet.</p>
            ) : (
              data.notifications.map((n) => (
                <div
                  key={n.id}
                  className={`rounded-2xl border p-3.5 text-xs ${
                    n.is_read
                      ? 'border-[#E4DFD2] bg-[#F8F6EF]/60'
                      : 'border-[#C5AD82] bg-[#F1EEE5]'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="inline-flex items-center gap-1.5 font-semibold text-[#34372F]">
                      <CheckCircle2 className="h-3.5 w-3.5 text-[#667765]" />
                      {n.title}
                    </span>
                    <span className="text-[10px] text-[#77776F]">
                      {n.created_at.slice(0, 10)}
                    </span>
                  </div>
                  <p className="mt-1 text-[#77776F]">{n.message}</p>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
