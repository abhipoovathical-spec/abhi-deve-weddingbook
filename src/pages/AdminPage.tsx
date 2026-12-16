import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Activity,
  AlertTriangle,
  BookHeart,
  CheckCircle2,
  Database,
  Lock,
  Heart,
  ShieldCheck,
  Trash2,
  UserPlus,
  Users,
} from 'lucide-react';
import { isAdminRole, useAuth } from '../context/AuthContext';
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
    aiUpiOcr: string;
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

interface AdminAccountRow {
  id: string;
  full_name: string;
  email: string;
  mobile: string;
  role: 'admin' | 'sub_admin';
  is_active: number | boolean;
  created_at: string;
}

export const AdminPage: React.FC = () => {
  const { user, loading: authLoading } = useAuth();
  const navigate = useNavigate();

  const isSuperAdmin = user?.role === 'admin';

  const [overview, setOverview] = useState<AdminOverview | null>(null);
  const [weddings, setWeddings] = useState<AdminWeddingRow[]>([]);
  const [issues, setIssues] = useState<ReportedIssue[]>([]);
  const [adminAccounts, setAdminAccounts] = useState<AdminAccountRow[]>([]);
  const [subName, setSubName] = useState('');
  const [subEmail, setSubEmail] = useState('');
  const [subMobile, setSubMobile] = useState('');
  const [subPassword, setSubPassword] = useState('');
  const [subError, setSubError] = useState('');
  const [subMsg, setSubMsg] = useState('');
  const [subSaving, setSubSaving] = useState(false);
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
      if (user?.role === 'admin') {
        const subs = await apiFetch<{ admins: AdminAccountRow[] }>('/api/admin/sub-admins');
        setAdminAccounts(subs.admins || []);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!authLoading && (!user || !isAdminRole(user.role))) {
      navigate('/login');
      return;
    }
    if (isAdminRole(user?.role)) loadAll();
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

  const handleAddSubAdmin = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubError('');
    setSubMsg('');
    setSubSaving(true);
    try {
      await apiFetch('/api/admin/sub-admins', {
        method: 'POST',
        body: JSON.stringify({
          fullName: subName,
          email: subEmail,
          mobile: subMobile,
          password: subPassword,
        }),
      });
      setSubName('');
      setSubEmail('');
      setSubMobile('');
      setSubPassword('');
      setSubMsg('Sub-Admin added successfully.');
      await loadAll();
    } catch (err) {
      setSubError(err instanceof Error ? err.message : 'Failed to create Sub-Admin');
    } finally {
      setSubSaving(false);
    }
  };

  const toggleSubAdminStatus = async (adminId: string, currentlyActive: boolean) => {
    await apiFetch(`/api/admin/sub-admins/${adminId}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ isActive: !currentlyActive }),
    });
    loadAll();
  };

  const deleteSubAdmin = async (adminId: string) => {
    await apiFetch(`/api/admin/sub-admins/${adminId}`, {
      method: 'DELETE',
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
              {isSuperAdmin ? 'Super Admin (Main Role)' : 'Sub-Admin Operations Console'}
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
              <Heart className="h-3.5 w-3.5 text-[#C5AD82]" strokeWidth={1.75} />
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
                {isSuperAdmin
                  ? 'Super Admin Active: Main role access with Sub-Admin management & full site control.'
                  : 'Sub-Admin Active: Platform operations & wedding support enabled.'}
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
                <p className="text-sm font-bold text-[#34372F]">Direct UPI + AI OCR Verification</p>
                <p className="text-xs text-[#77776F]">
                  {overview.integrations.aiUpiOcr === 'gemini_ocr_active'
                    ? 'Gemini 2.5 Flash Receipt Verification Active (0% Fee Direct UPI)'
                    : 'Set GEMINI_API_KEY in .env / Vercel to enable AI screenshot verification'}
                </p>
              </div>
            </div>
            <span
              className={`rounded-full px-3 py-1 text-xs font-semibold ${
                overview.integrations.aiUpiOcr === 'gemini_ocr_active'
                  ? 'bg-[#EEF1EC] text-[#667765]'
                  : 'bg-[#F1EEE5] text-[#777B55]'
              }`}
            >
              {overview.integrations.aiUpiOcr === 'gemini_ocr_active' ? 'AI Active' : 'Key Missing'}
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

        {/* Sub-Admin Management (Super Admin Only) */}
        {isSuperAdmin && (
          <div className="mt-8 overflow-hidden rounded-3xl border border-[#E4DFD2] bg-white shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E4DFD2] px-6 py-4">
              <div>
                <h2 className="font-display flex items-center gap-2 text-xl font-bold text-[#34372F]">
                  <UserPlus className="h-5 w-5 text-[#667765]" />
                  Sub-Admin Management
                </h2>
                <p className="text-xs text-[#77776F]">
                  Only the Super Admin holds the main role and can add, suspend, or remove Sub-Admins.
                </p>
              </div>
            </div>

            <div className="grid gap-6 p-6 lg:grid-cols-12">
              <form onSubmit={handleAddSubAdmin} className="space-y-3 lg:col-span-5">
                <p className="text-xs font-bold uppercase tracking-wider text-[#667765]">
                  Add New Sub-Admin
                </p>
                {subError && (
                  <p className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
                    {subError}
                  </p>
                )}
                {subMsg && (
                  <p className="rounded-xl border border-[#899889]/40 bg-[#EEF1EC] px-3 py-2 text-xs text-[#34372F]">
                    {subMsg}
                  </p>
                )}
                <input
                  type="text"
                  required
                  value={subName}
                  onChange={(e) => setSubName(e.target.value)}
                  placeholder="Sub-Admin Full Name"
                  className="w-full rounded-xl border border-[#E4DFD2] bg-[#FAF7F0] px-3.5 py-2.5 text-sm text-[#34372F] outline-none focus:border-[#667765]"
                />
                <input
                  type="email"
                  required
                  value={subEmail}
                  onChange={(e) => setSubEmail(e.target.value)}
                  placeholder="Sub-Admin Email (e.g. name@gmail.com)"
                  className="w-full rounded-xl border border-[#E4DFD2] bg-[#FAF7F0] px-3.5 py-2.5 text-sm text-[#34372F] outline-none focus:border-[#667765]"
                />
                <input
                  type="tel"
                  required
                  value={subMobile}
                  onChange={(e) => setSubMobile(e.target.value)}
                  placeholder="10-digit Mobile Number"
                  className="w-full rounded-xl border border-[#E4DFD2] bg-[#FAF7F0] px-3.5 py-2.5 text-sm text-[#34372F] outline-none focus:border-[#667765]"
                />
                <input
                  type="password"
                  required
                  minLength={8}
                  value={subPassword}
                  onChange={(e) => setSubPassword(e.target.value)}
                  placeholder="Password (min 8 characters)"
                  className="w-full rounded-xl border border-[#E4DFD2] bg-[#FAF7F0] px-3.5 py-2.5 text-sm text-[#34372F] outline-none focus:border-[#667765]"
                />
                <button
                  type="submit"
                  disabled={subSaving}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#667765] px-4 py-2.5 text-xs font-semibold uppercase tracking-wider text-white transition hover:bg-[#777B55] disabled:opacity-60"
                >
                  <UserPlus className="h-4 w-4" />
                  {subSaving ? 'Creating Sub-Admin...' : 'Add Sub-Admin'}
                </button>
              </form>

              <div className="space-y-3 lg:col-span-7">
                <p className="text-xs font-bold uppercase tracking-wider text-[#667765]">
                  Admin Roster ({adminAccounts.length})
                </p>
                <div className="divide-y divide-[#E4DFD2]/70 rounded-2xl border border-[#E4DFD2]">
                  {adminAccounts.map((adm) => {
                    const active = adm.is_active === true || adm.is_active === 1;
                    const isMain = adm.role === 'admin';
                    return (
                      <div
                        key={adm.id}
                        className="flex flex-wrap items-center justify-between gap-3 px-4 py-3"
                      >
                        <div>
                          <div className="flex items-center gap-2">
                            <p className="text-sm font-bold text-[#34372F]">{adm.full_name}</p>
                            <span
                              className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase ${
                                isMain
                                  ? 'bg-[#667765] text-white'
                                  : 'bg-[#F1EEE5] text-[#34372F]'
                              }`}
                            >
                              {isMain ? 'Super Admin' : 'Sub-Admin'}
                            </span>
                            {!active && (
                              <span className="rounded-full bg-red-100 px-2 py-0.5 text-[10px] font-semibold text-red-700">
                                Suspended
                              </span>
                            )}
                          </div>
                          <p className="text-xs text-[#77776F]">
                            {adm.email} • {adm.mobile}
                          </p>
                        </div>

                        {isMain ? (
                          <span className="text-xs font-semibold text-[#667765]">
                            Protected Main Role
                          </span>
                        ) : (
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => toggleSubAdminStatus(adm.id, active)}
                              className="rounded-lg border border-[#E4DFD2] bg-[#FAF7F0] px-3 py-1.5 text-xs font-semibold text-[#34372F] hover:border-[#899889]"
                            >
                              {active ? 'Suspend' : 'Activate'}
                            </button>
                            <button
                              type="button"
                              onClick={() => deleteSubAdmin(adm.id)}
                              className="inline-flex items-center gap-1 rounded-lg border border-red-200 bg-red-50 px-2.5 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-100"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                              Remove
                            </button>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        )}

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
