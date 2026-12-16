import React, { useEffect, useState } from 'react';
import { Camera, QrCode, Save, Shield, Trash2, UserPlus } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { apiFetch } from '../../lib/api';
import { compressImageFile } from '../../lib/imageCompress';

interface WeddingMember {
  id: string;
  invited_email: string;
  role: 'owner' | 'admin' | 'viewer';
  status: 'pending' | 'active' | 'revoked';
  full_name: string | null;
}

export const SettingsTab: React.FC = () => {
  const { activeWedding, refreshSession } = useAuth();
  const [form, setForm] = useState({
    brideName: '',
    groomName: '',
    weddingDate: '',
    venue: '',
    city: '',
    welcomeMessage: '',
    upiId: '',
    upiPayeeName: '',
    upiNote: '',
  });
  const [saving, setSaving] = useState(false);
  const [saveMsg, setSaveMsg] = useState('');
  const [qrCodeFile, setQrCodeFile] = useState<File | null>(null);
  const [couplePhoto, setCouplePhoto] = useState<File | null>(null);

  // Family Access
  const [members, setMembers] = useState<WeddingMember[]>([]);
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteRole, setInviteRole] = useState<'viewer' | 'admin'>('viewer');
  const [memberMsg, setMemberMsg] = useState('');

  useEffect(() => {
    if (!activeWedding) return;
    setForm({
      brideName: activeWedding.bride_name,
      groomName: activeWedding.groom_name,
      weddingDate: activeWedding.wedding_date,
      venue: activeWedding.venue,
      city: activeWedding.city,
      welcomeMessage: activeWedding.welcome_message,
      upiId: activeWedding.upi_id || '',
      upiPayeeName: activeWedding.upi_payee_name || '',
      upiNote: activeWedding.upi_note || '',
    });
    apiFetch<{ members: WeddingMember[] }>(`/api/weddings/${activeWedding.id}/members`).then(
      (res) => setMembers(res.members)
    );
  }, [activeWedding]);

  if (!activeWedding) return null;

  const canEdit = activeWedding.access_role !== 'viewer';

  const saveWedding = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setSaveMsg('');
    try {
      const fd = new FormData();
      Object.entries(form).forEach(([k, v]) => fd.append(k, v));
      if (qrCodeFile) fd.append('qrCode', await compressImageFile(qrCodeFile));
      if (couplePhoto) fd.append('couplePhoto', await compressImageFile(couplePhoto));
      await apiFetch(`/api/weddings/${activeWedding.id}`, { method: 'PUT', body: fd });
      setQrCodeFile(null);
      setCouplePhoto(null);
      await refreshSession();
      setSaveMsg('Wedding profile & UPI settings saved.');
    } catch (err) {
      setSaveMsg(err instanceof Error ? err.message : 'Failed to save settings');
    } finally {
      setSaving(false);
    }
  };

  const inviteMember = async (e: React.FormEvent) => {
    e.preventDefault();
    setMemberMsg('');
    try {
      const res = await apiFetch<{ members: WeddingMember[] }>(
        `/api/weddings/${activeWedding.id}/members`,
        {
          method: 'POST',
          body: JSON.stringify({ email: inviteEmail, role: inviteRole }),
        }
      );
      setMembers(res.members);
      setInviteEmail('');
      setMemberMsg('Family member invited successfully.');
    } catch (err) {
      setMemberMsg(err instanceof Error ? err.message : 'Could not invite member');
    }
  };

  const revokeMember = async (memberId: string) => {
    await apiFetch(`/api/weddings/${activeWedding.id}/members/${memberId}`, { method: 'DELETE' });
    setMembers((prev) =>
      prev.map((m) => (m.id === memberId ? { ...m, status: 'revoked' } : m))
    );
  };

  return (
    <div className="font-dashboard grid gap-8 lg:grid-cols-2">
      {/* Wedding Profile & UPI Settings */}
      <div className="rounded-3xl border border-[#E4DFD2] bg-white p-6 shadow-sm sm:p-7">
        <h2 className="font-display text-2xl font-bold text-[#34372F]">Wedding Settings</h2>
        <p className="mt-1 text-xs text-[#77776F]">
          Your Access Role: <strong className="uppercase text-[#667765]">{activeWedding.access_role || 'owner'}</strong>
        </p>

        <form onSubmit={saveWedding} className="mt-5 space-y-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <input
              type="text"
              disabled={!canEdit}
              value={form.groomName}
              onChange={(e) => setForm({ ...form, groomName: e.target.value })}
              placeholder="Groom's Name"
              className="rounded-xl border border-[#E4DFD2] bg-[#F8F6EF] px-3.5 py-2.5 text-sm outline-none focus:border-[#899889] focus:bg-white"
            />
            <input
              type="text"
              disabled={!canEdit}
              value={form.brideName}
              onChange={(e) => setForm({ ...form, brideName: e.target.value })}
              placeholder="Bride's Name"
              className="rounded-xl border border-[#E4DFD2] bg-[#F8F6EF] px-3.5 py-2.5 text-sm outline-none focus:border-[#899889] focus:bg-white"
            />
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            <input
              type="date"
              disabled={!canEdit}
              value={form.weddingDate}
              onChange={(e) => setForm({ ...form, weddingDate: e.target.value })}
              className="rounded-xl border border-[#E4DFD2] bg-[#F8F6EF] px-3 py-2.5 text-sm"
            />
            <input
              type="text"
              disabled={!canEdit}
              value={form.venue}
              onChange={(e) => setForm({ ...form, venue: e.target.value })}
              placeholder="Venue"
              className="rounded-xl border border-[#E4DFD2] bg-[#F8F6EF] px-3 py-2.5 text-sm"
            />
            <input
              type="text"
              disabled={!canEdit}
              value={form.city}
              onChange={(e) => setForm({ ...form, city: e.target.value })}
              placeholder="City"
              className="rounded-xl border border-[#E4DFD2] bg-[#F8F6EF] px-3 py-2.5 text-sm"
            />
          </div>

          <textarea
            rows={3}
            disabled={!canEdit}
            value={form.welcomeMessage}
            onChange={(e) => setForm({ ...form, welcomeMessage: e.target.value })}
            className="w-full rounded-xl border border-[#E4DFD2] bg-[#F8F6EF] px-3.5 py-2.5 text-sm"
          />

          <div className="rounded-2xl border border-[#E4DFD2] bg-[#F8F6EF] p-3.5">
            <p className="mb-2 text-xs font-semibold text-[#34372F]">
              UPI Payment Configuration (0%-Fee Direct to Your Bank)
            </p>
            <div className="grid gap-3 sm:grid-cols-2">
              <input
                type="text"
                disabled={!canEdit}
                value={form.upiId}
                onChange={(e) => setForm({ ...form, upiId: e.target.value })}
                placeholder="Personal UPI ID (e.g., name@paytm, name@okicici)"
                className="rounded-xl border border-[#E4DFD2] bg-white px-3.5 py-2.5 text-sm"
              />
              <input
                type="text"
                disabled={!canEdit}
                value={form.upiPayeeName}
                onChange={(e) => setForm({ ...form, upiPayeeName: e.target.value })}
                placeholder="UPI Payee Name"
                className="rounded-xl border border-[#E4DFD2] bg-white px-3.5 py-2.5 text-sm"
              />
            </div>
            <label className="mt-3 flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-[#667765] bg-[#EEF1EC]/70 px-3.5 py-2.5 text-xs font-medium text-[#34372F] transition hover:border-[#34372F]">
              <QrCode className="h-4 w-4 text-[#667765]" />
              <span className="truncate">
                {qrCodeFile
                  ? qrCodeFile.name
                  : 'Upload Payment QR Code (GPay / PhonePe / Paytm Scanner) *'}
              </span>
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                disabled={!canEdit}
                className="hidden"
                onChange={(e) => setQrCodeFile(e.target.files?.[0] || null)}
              />
            </label>
          </div>

          <div>
            <label className="flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-[#C5AD82] bg-[#F8F6EF] px-3.5 py-2.5 text-xs font-medium text-[#34372F] transition hover:border-[#667765]">
              <Camera className="h-4 w-4 text-[#667765]" />
              <span className="truncate">
                {couplePhoto ? couplePhoto.name : 'Upload Bride & Groom Photograph (Optional)'}
              </span>
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                disabled={!canEdit}
                className="hidden"
                onChange={(e) => setCouplePhoto(e.target.files?.[0] || null)}
              />
            </label>
          </div>

          {saveMsg && (
            <p className="rounded-xl bg-[#EEF1EC] px-3.5 py-2 text-xs font-medium text-[#667765]">
              {saveMsg}
            </p>
          )}

          {canEdit && (
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-2 rounded-full bg-[#667765] px-6 py-2.5 text-sm font-semibold text-white transition hover:bg-[#777B55] disabled:opacity-60"
            >
              <Save className="h-4 w-4" />
              {saving ? 'Saving...' : 'Save Wedding Settings'}
            </button>
          )}
        </form>
      </div>

      {/* Family Access Control */}
      <div className="rounded-3xl border border-[#E4DFD2] bg-white p-6 shadow-sm sm:p-7">
        <div className="flex items-center gap-2 text-[#34372F]">
          <Shield className="h-5 w-5 text-[#C5AD82]" />
          <h2 className="font-display text-2xl font-bold">Family Access</h2>
        </div>
        <p className="mt-1 text-xs text-[#77776F]">
          Invite parents or trusted family members by email with Viewer or Administrator access.
        </p>

        {canEdit && (
          <form onSubmit={inviteMember} className="mt-5 flex flex-col gap-2 sm:flex-row">
            <input
              type="email"
              required
              value={inviteEmail}
              onChange={(e) => setInviteEmail(e.target.value)}
              placeholder="family.member@example.com"
              className="w-full min-w-0 flex-1 rounded-xl border border-[#E4DFD2] bg-[#F8F6EF] px-3.5 py-2.5 text-sm outline-none focus:border-[#899889]"
            />
            <select
              value={inviteRole}
              onChange={(e) => setInviteRole(e.target.value as 'viewer' | 'admin')}
              className="w-full rounded-xl border border-[#E4DFD2] bg-white px-3 py-2.5 text-sm sm:w-auto"
            >
              <option value="viewer">Viewer (Read-Only)</option>
              <option value="admin">Administrator</option>
            </select>
            <button
              type="submit"
              className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#C5AD82] px-4 py-2.5 text-xs font-bold text-[#34372F] transition hover:bg-[#DDD0B6]"
            >
              <UserPlus className="h-4 w-4" /> Invite
            </button>
          </form>
        )}

        {memberMsg && (
          <p className="mt-3 rounded-xl bg-[#F8F6EF] px-3 py-2 text-xs text-[#667765]">
            {memberMsg}
          </p>
        )}

        <div className="mt-6 space-y-2.5">
          {members.map((m) => (
            <div
              key={m.id}
              className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#E4DFD2] bg-[#F8F6EF] px-4 py-3 text-sm"
            >
              <div className="min-w-0 flex-1">
                <p className="truncate font-semibold text-[#34372F]">
                  {m.full_name || m.invited_email}
                </p>
                <p className="break-all text-xs text-[#77776F]">
                  {m.invited_email} • <span className="uppercase">{m.role}</span> •{' '}
                  <span
                    className={
                      m.status === 'revoked' ? 'text-rose-600' : 'text-[#667765]'
                    }
                  >
                    {m.status}
                  </span>
                </p>
              </div>
              {canEdit && m.role !== 'owner' && m.status !== 'revoked' && (
                <button
                  type="button"
                  onClick={() => revokeMember(m.id)}
                  className="inline-flex items-center gap-1 rounded-lg bg-rose-50 px-2.5 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-100"
                >
                  <Trash2 className="h-3.5 w-3.5" /> Revoke
                </button>
              )}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
