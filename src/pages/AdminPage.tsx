import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Activity,
  AlertTriangle,
  BookHeart,
  CheckCircle2,
  Database,
  Lock,
  ShieldCheck,
  Sparkles,
  Users,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { apiFetch } from '../lib/api';
import { Navbar } from '../components/Navbar';

interface AdminOverview {
  totals: {
    totalWeddings: number;
    activeWeddings: number;
    totalUsers: number;
    totalGuestSubmissions: number;
    totalVerifiedPayments: number;
    openIssues: number;
    subscriptionRevenueInr: number;
  };
  integrations: {
    razorpay: string;
    supabase: string;
  };
}

interface AdminWeddingRow {
  id: string;
  wedding_code: string;
  slug: string;
  bride_name: string;
  groom_name: string;
  city: string;
  owner_email: string;
  status: 'active' | 'suspended' | 'archived';
  is_demo: number;
  subscription_id: string | null;
  plan_name: 'starter' | 'royal' | 'heritage' | null;
  subscription_status: 'trial' | 'active' | 'past_due' | 'cancelled' | null;
  amount_inr: number | null;
  submission_count: number;
}

interface ReportedIssue {
  id: string;
  wedding_code: string | null;
  reporter_email: string;
  subject: string;
  description: string;
  status: 'open' | 'in_review' | 'resolved';
  created_at: string;
}

export const AdminPage: React.FC = () => {
  const { user, loading: authLoading } = useAuth();
  const navigate = useNavigate();

  const [overview, setOverview] = useState<AdminOverview | null>(null);
  const [weddings, setWeddings] = useState<AdminWeddingRow[]>([]);
  const [issues, setIssues] = useState<ReportedIssue[]>([]);
  const [loading, setLoading] = useState(true);

  const loadAll = async () => {
    setLoading(true);
    try {
      const [ov, wd, iss] = await Promise.all([
        apiFetch<AdminOverview>('/api/admin/overview'),
        apiFetch<{ weddings: AdminWeddingRow[] }>('/api/admin/weddings'),
        apiFetch<{ issues: ReportedIssue[] }>('/api/admin/issues'),
      ]);
      setOverview(ov);
      setWeddings(wd.weddings);
      setIssues(iss.issues);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!authLoading && (!user || user.role !== 'admin')) {
      navigate('/login');
      return;
    }
    if (user?.role === 'admin') loadAll();
  }, [user, authLoading, navigate]);

  const updateWeddingStatus = async (weddingId: string, status: AdminWeddingRow['status']) => {
    await apiFetch(`/api/admin/weddings/${weddingId}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    });
    loadAll();
  };

  const updateSubscription = async (
    subscriptionId: string,
    planName: 'starter' | 'royal' | 'heritage',
    status: 'trial' | 'active' | 'past_due' | 'cancelled'
  ) => {
    await apiFetch(`/api/admin/subscriptions/${subscriptionId}`, {
      method: 'PATCH',
      body: JSON.stringify({ planName, status }),
    });
    loadAll();
  };

  const updateIssueStatus = async (issueId: string, status: ReportedIssue['status']) => {
    await apiFetch(`/api/admin/issues/${issueId}`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    });
    loadAll();
  };

  if (loading || !overview) {
    return (
      <div className="botanical-ivory-bg min-h-screen">
        <Navbar />
        <div className="pt-32 text-center text-sm text-[#77776F]">Loading Admin Console...</div>
      </div>
    );
  }

  return (
    <div className="botanical-ivory-bg font-dashboard min-h-screen pb-16">
      <Navbar />
      <main className="mx-auto max-w-7xl px-4 pt-24 sm:px-6 lg:px-8 2xl:max-w-[1440px] min-[2400px]:max-w-[1680px]">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[#667765] px-3.5 py-1 text-xs font-semibold text-white">
              <ShieldCheck className="h-3.5 w-3.5 text-[#C5AD82]" />
              Platform Administrator Console
            </span>
            <h1 className="font-cormorant mt-2 text-4xl font-semibold text-[#34372F]">
              Wedding Book Operations
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <Link
              to="/cards"
              className="inline-flex items-center gap-2 rounded-full bg-[#667765] px-5 py-2.5 text-xs font-semibold uppercase tracking-wider text-white shadow-sage transition hover:bg-[#777B55]"
            >
              <Sparkles className="h-3.5 w-3.5 text-[#C5AD82]" />
              Wedding Card Creator
            </Link>
            <Link
              to="/dashboard"
              className="inline-flex items-center gap-2 rounded-full border border-[#E4DFD2] bg-white px-5 py-2.5 text-xs font-semibold uppercase tracking-wider text-[#34372F] transition hover:border-[#899889]"
            >
              Manage Weddings
            </Link>
            <div className="flex items-center gap-2 rounded-2xl border border-[#E4DFD2] bg-white px-4 py-2.5 text-xs text-[#77776F]">
              <Lock className="h-4 w-4 text-[#667765]" />
              <span>
                Owner Access Active: Full site updates, wedding management &amp; card creation enabled.
              </span>
            </div>
          </div>
        </div>

        {/* Platform Stats */}
        <div className="mt-7 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[
            { label: 'Total Registered Weddings', value: overview.totals.totalWeddings, icon: BookHeart },
            { label: 'Total Registered Users', value: overview.totals.totalUsers, icon: Users },
            { label: 'Total Guest Submissions', value: overview.totals.totalGuestSubmissions, icon: Activity },
            {
              label: 'Subscription Revenue',
              value: `₹${Number(overview.totals.subscriptionRevenueInr).toLocaleString('en-IN')}`,
              icon: CheckCircle2,
            },
          ].map((stat) => (
            <div
              key={stat.label}
              className="rounded-3xl border border-[#E4DFD2] bg-white p-6 shadow-sm"
            >
              <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wider text-[#77776F]">
                <span>{stat.label}</span>
                <stat.icon className="h-4 w-4 text-[#667765]" />
              </div>
              <p className="mt-3 text-3xl font-bold text-[#34372F]">{stat.value}</p>
            </div>
          ))}
        </div>

        {/* Integration Health Monitor */}
        <div className="mt-6 grid gap-4 sm:grid-cols-2">
          <div className="flex items-center justify-between rounded-2xl border border-[#E4DFD2] bg-white p-5">
            <div className="flex items-center gap-3">
              <Activity className="h-5 w-5 text-[#667765]" />
              <div>
                <p className="text-sm font-bold text-[#34372F]">Razorpay Payment Integration</p>
                <p className="text-xs text-[#77776F]">
                  {overview.integrations.razorpay === 'live_configured'
                    ? 'Live Razorpay Keys Configured & Active'
                    : 'Test Verification Mode (Configure RAZORPAY_KEY_ID & SECRET in .env)'}
                </p>
              </div>
            </div>
            <span
              className={`rounded-full px-3 py-1 text-xs font-semibold ${
                overview.integrations.razorpay === 'live_configured'
                  ? 'bg-[#EEF1EC] text-[#667765]'
                  : 'bg-[#F1EEE5] text-[#777B55]'
              }`}
            >
              {overview.integrations.razorpay === 'live_configured' ? 'Live' : 'Test Mode'}
            </span>
          </div>

          <div className="flex items-center justify-between rounded-2xl border border-[#E4DFD2] bg-white p-5">
            <div className="flex items-center gap-3">
              <Database className="h-5 w-5 text-[#667765]" />
              <div>
                <p className="text-sm font-bold text-[#34372F]">Database Engine</p>
                <p className="text-xs text-[#77776F]">
                  {overview.integrations.supabase === 'connected'
                    ? 'Supabase PostgreSQL + RLS Active'
                    : 'Local SQLite Active (Supabase PostgreSQL schema ready in supabase/schema.sql)'}
                </p>
              </div>
            </div>
            <span className="rounded-full bg-[#EEF1EC] px-3 py-1 text-xs font-semibold text-[#667765]">
              Healthy
            </span>
          </div>
        </div>

        {/* Manage Wedding Accounts & Subscriptions */}
        <div className="mt-8 overflow-hidden rounded-3xl border border-[#E4DFD2] bg-white shadow-sm">
          <div className="border-b border-[#E4DFD2] px-5 py-4 sm:px-6">
            <h2 className="font-display text-xl font-bold text-[#34372F]">
              Wedding Accounts &amp; Subscriptions
            </h2>
          </div>

          {/* Mobile Card List (320px - 767px) */}
          <div className="divide-y divide-[#E4DFD2]/60 md:hidden">
            {weddings.map((w) => (
              <div key={w.id} className="space-y-3 p-4">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="font-mono text-xs font-semibold text-[#667765]">{w.wedding_code}</p>
                    <p className="font-semibold text-[#34372F]">
                      {w.groom_name} &amp; {w.bride_name}
                    </p>
                    <p className="break-all text-xs text-[#77776F]">{w.owner_email}</p>
                  </div>
                  <span className="rounded-full bg-[#F1EEE5] px-2.5 py-0.5 text-xs font-semibold text-[#34372F]">
                    {w.submission_count} gifts
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  {w.subscription_id && (
                    <select
                      value={w.plan_name || 'royal'}
                      onChange={(e) =>
                        updateSubscription(
                          w.subscription_id!,
                          e.target.value as 'starter' | 'royal' | 'heritage',
                          w.subscription_status || 'active'
                        )
                      }
                      className="rounded-lg border border-[#E4DFD2] bg-[#F8F6EF] px-2 py-1.5 text-xs font-medium"
                    >
                      <option value="starter">Starter (Free)</option>
                      <option value="royal">Royal (₹1,999)</option>
                      <option value="heritage">Heritage (₹4,999)</option>
                    </select>
                  )}
                  <select
                    value={w.status}
                    onChange={(e) =>
                      updateWeddingStatus(w.id, e.target.value as AdminWeddingRow['status'])
                    }
                    className="rounded-lg border border-[#E4DFD2] bg-white px-2 py-1.5 text-xs font-semibold"
                  >
                    <option value="active">Active</option>
                    <option value="suspended">Suspended</option>
                    <option value="archived">Archived</option>
                  </select>
                </div>
              </div>
            ))}
          </div>

          <div className="hidden overflow-x-auto md:block">
            <table className="w-full text-left text-sm">
              <thead className="bg-[#F1EEE5] text-xs uppercase tracking-wider text-[#34372F]">
                <tr>
                  <th className="px-5 py-3">Wedding ID</th>
                  <th className="px-5 py-3">Couple</th>
                  <th className="px-5 py-3">Owner Email</th>
                  <th className="px-5 py-3">Submissions</th>
                  <th className="px-5 py-3">Subscription Plan</th>
                  <th className="px-5 py-3">Account Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E4DFD2]/60">
                {weddings.map((w) => (
                  <tr key={w.id} className="hover:bg-[#F8F6EF]">
                    <td className="px-5 py-3.5 font-mono text-xs font-semibold text-[#667765]">
                      {w.wedding_code}
                      {w.is_demo === 1 && (
                        <span className="ml-2 rounded bg-[#F1EEE5] px-1.5 py-0.5 text-[10px] text-[#777B55]">
                          Demo
                        </span>
                      )}
                    </td>
                    <td className="px-5 py-3.5 font-semibold text-[#34372F]">
                      {w.groom_name} &amp; {w.bride_name}
                      <span className="block text-xs font-normal text-[#77776F]">{w.city}</span>
                    </td>
                    <td className="px-5 py-3.5 text-xs text-[#77776F]">{w.owner_email}</td>
                    <td className="px-5 py-3.5 text-xs font-semibold text-[#34372F]">
                      {w.submission_count}
                    </td>
                    <td className="px-5 py-3.5">
                      {w.subscription_id ? (
                        <select
                          value={w.plan_name || 'royal'}
                          onChange={(e) =>
                            updateSubscription(
                              w.subscription_id!,
                              e.target.value as 'starter' | 'royal' | 'heritage',
                              w.subscription_status || 'active'
                            )
                          }
                          className="rounded-lg border border-[#E4DFD2] bg-[#F8F6EF] px-2.5 py-1 text-xs font-medium"
                        >
                          <option value="starter">Starter (Free)</option>
                          <option value="royal">Royal (₹1,999)</option>
                          <option value="heritage">Heritage (₹4,999)</option>
                        </select>
                      ) : (
                        '—'
                      )}
                    </td>
                    <td className="px-5 py-3.5">
                      <select
                        value={w.status}
                        onChange={(e) =>
                          updateWeddingStatus(w.id, e.target.value as AdminWeddingRow['status'])
                        }
                        className="rounded-lg border border-[#E4DFD2] bg-white px-2.5 py-1 text-xs font-semibold"
                      >
                        <option value="active">Active</option>
                        <option value="suspended">Suspended</option>
                        <option value="archived">Archived</option>
                      </select>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* Reported Issues */}
        <div className="mt-8 overflow-hidden rounded-3xl border border-[#E4DFD2] bg-white shadow-sm">
          <div className="flex items-center justify-between border-b border-[#E4DFD2] px-6 py-4">
            <h2 className="font-display flex items-center gap-2 text-xl font-bold text-[#34372F]">
              <AlertTriangle className="h-5 w-5 text-[#C5AD82]" />
              Reported Issues ({overview.totals.openIssues} Open)
            </h2>
          </div>
          <div className="divide-y divide-[#E4DFD2]/60">
            {issues.map((iss) => (
              <div key={iss.id} className="flex flex-wrap items-center justify-between gap-4 px-6 py-4">
                <div>
                  <p className="text-sm font-bold text-[#34372F]">
                    {iss.subject}{' '}
                    {iss.wedding_code && (
                      <span className="ml-2 font-mono text-xs text-[#667765]">
                        ({iss.wedding_code})
                      </span>
                    )}
                  </p>
                  <p className="mt-0.5 text-xs text-[#77776F]">{iss.description}</p>
                  <p className="mt-1 text-[11px] text-[#777B55]">
                    From: {iss.reporter_email} • {iss.created_at.slice(0, 10)}
                  </p>
                </div>
                <select
                  value={iss.status}
                  onChange={(e) =>
                    updateIssueStatus(iss.id, e.target.value as ReportedIssue['status'])
                  }
                  className="rounded-xl border border-[#E4DFD2] bg-[#F8F6EF] px-3 py-1.5 text-xs font-semibold"
                >
                  <option value="open">Open</option>
                  <option value="in_review">In Review</option>
                  <option value="resolved">Resolved</option>
                </select>
              </div>
            ))}
          </div>
        </div>
      </main>
    </div>
  );
};
