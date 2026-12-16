import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Calendar, Camera, CheckCircle2, Heart, IndianRupee, MapPin, QrCode } from 'lucide-react';
import { useAuth, Wedding } from '../context/AuthContext';
import { Navbar } from '../components/Navbar';
import { apiFetch } from '../lib/api';
import { compressImageFile } from '../lib/imageCompress';
import { checkPlaceClient } from '../lib/validators';

export const SetupPage: React.FC = () => {
  const { user, loading: authLoading, refreshSession } = useAuth();
  const navigate = useNavigate();

  const [form, setForm] = useState({
    brideName: '',
    groomName: '',
    weddingDate: '2026-12-20',
    venue: '',
    city: '',
    welcomeMessage:
      'Your blessings and presence mean everything to us as we begin this new chapter together!',
    upiId: '',
    upiPayeeName: '',
    upiNote: '',
    subscriptionTier: 'royal' as 'starter' | 'royal' | 'heritage',
  });
  const [qrCodeFile, setQrCodeFile] = useState<File | null>(null);
  const [qrCodePreview, setQrCodePreview] = useState<string>('');
  const [couplePhoto, setCouplePhoto] = useState<File | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [createdWedding, setCreatedWedding] = useState<Wedding | null>(null);

  useEffect(() => {
    if (!authLoading && !user) {
      navigate('/login');
      return;
    }
    if (user) {
      setForm((f) => ({
        ...f,
        brideName: f.brideName || user.bride_name,
        groomName: f.groomName || user.groom_name,
        upiPayeeName: f.upiPayeeName || `${user.groom_name} & ${user.bride_name}`,
      }));
    }
  }, [user, authLoading, navigate]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    const venueErr = checkPlaceClient(form.venue, 'Wedding Venue', true);
    if (venueErr) {
      setError(venueErr);
      return;
    }
    const cityErr = checkPlaceClient(form.city, 'City', true);
    if (cityErr) {
      setError(cityErr);
      return;
    }
    if (!qrCodeFile) {
      setError('Please upload your QR code image (mandatory).');
      return;
    }
    setSubmitting(true);

    try {
      const fd = new FormData();
      fd.append('brideName', form.brideName);
      fd.append('groomName', form.groomName);
      fd.append('weddingDate', form.weddingDate);
      fd.append('venue', form.venue);
      fd.append('city', form.city);
      fd.append('welcomeMessage', form.welcomeMessage);
      fd.append('upiId', form.upiId);
      fd.append('upiPayeeName', form.upiPayeeName);
      fd.append('upiNote', form.upiNote);
      fd.append('subscriptionTier', form.subscriptionTier);
      const compressedQr = await compressImageFile(qrCodeFile);
      fd.append('qrCode', compressedQr);
      if (couplePhoto) {
        const compressedCouple = await compressImageFile(couplePhoto);
        fd.append('couplePhoto', compressedCouple);
      }

      const res = await apiFetch<{ wedding: Wedding }>('/api/weddings', {
        method: 'POST',
        body: fd,
      });
      await refreshSession();
      setCreatedWedding(res.wedding);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not create wedding profile');
    } finally {
      setSubmitting(false);
    }
  };

  if (createdWedding) {
    return (
      <div className="botanical-ivory-bg min-h-screen">
        <Navbar />
        <div className="mx-auto max-w-2xl px-4 pb-16 pt-28">
          <div className="rounded-3xl border-2 border-[#C5AD82] bg-white p-8 text-center shadow-botanical sm:p-10">
            <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-[#EEF1EC] text-[#667765]">
              <CheckCircle2 className="h-9 w-9" />
            </div>
            <h1 className="font-cormorant mt-5 text-4xl font-semibold text-[#34372F]">
              Your Wedding Book Is Live!
            </h1>
            <p className="mt-2 text-sm text-[#77776F]">
              {createdWedding.groom_name} &amp; {createdWedding.bride_name} • Wedding ID:{' '}
              <strong className="font-dashboard text-[#34372F]">
                {createdWedding.wedding_code}
              </strong>
            </p>
            <div className="mt-5 rounded-2xl border border-[#E4DFD2] bg-[#F8F6EF] p-4 text-sm">
              <p className="text-xs uppercase tracking-wider text-[#777B55]">Public Guest URL</p>
              <p className="font-dashboard mt-1 text-sm font-semibold text-[#667765]">
                {window.location.origin}/w/{createdWedding.slug}
              </p>
            </div>
            <div className="mt-7 flex flex-wrap justify-center gap-3">
              <button
                type="button"
                onClick={() => navigate('/dashboard/qr')}
                className="rounded-full bg-[#667765] px-6 py-3 text-sm font-semibold text-white shadow-sage transition hover:bg-[#777B55]"
              >
                Open QR Code &amp; Poster
              </button>
              <button
                type="button"
                onClick={() => navigate(`/w/${createdWedding.slug}`)}
                className="rounded-full border border-[#C5AD82] bg-[#F1EEE5] px-6 py-3 text-sm font-semibold text-[#34372F] transition hover:bg-white"
              >
                Preview Guest QR Page
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="botanical-ivory-bg min-h-screen">
      <Navbar />
      <div className="mx-auto max-w-4xl px-4 pb-16 pt-28">
        <div className="rounded-3xl border border-[#E4DFD2] bg-white p-7 shadow-botanical sm:p-10">
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#E4DFD2] pb-6">
            <div>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-[#EEF1EC] px-3 py-1 text-xs font-semibold text-[#667765]">
                <Heart className="h-3.5 w-3.5 text-[#C5AD82]" strokeWidth={1.75} />
                Wedding Profile Setup
              </span>
              <h1 className="font-cormorant mt-2 text-3xl font-semibold text-[#34372F] sm:text-4xl">
                Personalize Your Wedding Book
              </h1>
            </div>
            <span className="rounded-xl border border-[#E4DFD2] bg-[#F8F6EF] px-3.5 py-2 text-xs font-medium text-[#77776F]">
              Generates Unique Wedding ID &amp; QR Code
            </span>
          </div>

          <form onSubmit={handleSubmit} className="mt-7 space-y-6">
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-[#77776F]">
                  Bride&apos;s Name *
                </label>
                <input
                  type="text"
                  required
                  value={form.brideName}
                  onChange={(e) => setForm({ ...form, brideName: e.target.value })}
                  className="mt-1.5 w-full rounded-xl border border-[#E4DFD2] bg-[#F8F6EF] px-4 py-2.5 text-sm text-[#34372F] outline-none transition focus:border-[#899889] focus:bg-white"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-[#77776F]">
                  Groom&apos;s Name *
                </label>
                <input
                  type="text"
                  required
                  value={form.groomName}
                  onChange={(e) => setForm({ ...form, groomName: e.target.value })}
                  className="mt-1.5 w-full rounded-xl border border-[#E4DFD2] bg-[#F8F6EF] px-4 py-2.5 text-sm text-[#34372F] outline-none transition focus:border-[#899889] focus:bg-white"
                />
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-3">
              <div>
                <label className="flex items-center gap-1 text-xs font-semibold uppercase tracking-wider text-[#77776F]">
                  <Calendar className="h-3.5 w-3.5 text-[#C5AD82]" /> Wedding Date *
                </label>
                <input
                  type="date"
                  required
                  value={form.weddingDate}
                  onChange={(e) => setForm({ ...form, weddingDate: e.target.value })}
                  className="mt-1.5 w-full rounded-xl border border-[#E4DFD2] bg-[#F8F6EF] px-4 py-2.5 text-sm text-[#34372F] outline-none focus:border-[#899889] focus:bg-white"
                />
              </div>
              <div>
                <label className="flex items-center gap-1 text-xs font-semibold uppercase tracking-wider text-[#77776F]">
                  <MapPin className="h-3.5 w-3.5 text-[#C5AD82]" /> Wedding Venue *
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g., Bolgatty Palace"
                  value={form.venue}
                  onChange={(e) => setForm({ ...form, venue: e.target.value })}
                  className="mt-1.5 w-full rounded-xl border border-[#E4DFD2] bg-[#F8F6EF] px-4 py-2.5 text-sm text-[#34372F] outline-none focus:border-[#899889] focus:bg-white"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-[#77776F]">
                  City *
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g., Kochi, Kerala"
                  value={form.city}
                  onChange={(e) => setForm({ ...form, city: e.target.value })}
                  className="mt-1.5 w-full rounded-xl border border-[#E4DFD2] bg-[#F8F6EF] px-4 py-2.5 text-sm text-[#34372F] outline-none focus:border-[#899889] focus:bg-white"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-[#77776F]">
                Wedding Welcome Message *
              </label>
              <textarea
                rows={3}
                required
                value={form.welcomeMessage}
                onChange={(e) => setForm({ ...form, welcomeMessage: e.target.value })}
                className="mt-1.5 w-full rounded-xl border border-[#E4DFD2] bg-[#F8F6EF] px-4 py-2.5 text-sm text-[#34372F] outline-none focus:border-[#899889] focus:bg-white"
              />
            </div>

            <div>
              <label className="flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed border-[#E4DFD2] bg-[#F8F6EF] p-5 text-center transition hover:border-[#899889]">
                <Camera className="h-6 w-6 text-[#667765]" />
                <span className="mt-2 text-xs font-semibold text-[#34372F]">
                  {couplePhoto ? couplePhoto.name : 'Upload Bride & Groom Photograph (Optional)'}
                </span>
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  className="hidden"
                  onChange={(e) => setCouplePhoto(e.target.files?.[0] || null)}
                />
              </label>
            </div>

            <div className="rounded-2xl border border-[#E4DFD2] bg-[#F1EEE5] p-5">
              <h3 className="font-display flex items-center gap-2 text-lg font-bold text-[#34372F]">
                <IndianRupee className="h-4 w-4 text-[#667765]" />
                UPI Payment Configuration
              </h3>
              <p className="mt-1 text-xs text-[#77776F]">
                Enter your personal UPI ID (e.g., name@paytm, name@okicici) and upload your personal payment QR code. 100% of guest blessings go directly into your bank account with zero gateway fees.
              </p>
              <div className="mt-4 grid gap-4 sm:grid-cols-3">
                <input
                  type="text"
                  placeholder="Personal UPI ID (e.g., name@paytm)"
                  value={form.upiId}
                  onChange={(e) => setForm({ ...form, upiId: e.target.value })}
                  className="rounded-xl border border-[#E4DFD2] bg-white px-3.5 py-2.5 text-sm outline-none focus:border-[#899889]"
                />
                <input
                  type="text"
                  placeholder="Payee Name"
                  value={form.upiPayeeName}
                  onChange={(e) => setForm({ ...form, upiPayeeName: e.target.value })}
                  className="rounded-xl border border-[#E4DFD2] bg-white px-3.5 py-2.5 text-sm outline-none focus:border-[#899889]"
                />
                <select
                  value={form.subscriptionTier}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      subscriptionTier: e.target.value as 'starter' | 'royal' | 'heritage',
                    })
                  }
                  className="rounded-xl border border-[#E4DFD2] bg-white px-3.5 py-2.5 text-sm outline-none focus:border-[#899889]"
                >
                  <option value="starter">Starter Plan (Free)</option>
                  <option value="royal">Royal Wedding Plan (₹1,999)</option>
                  <option value="heritage">Heritage Suite (₹4,999)</option>
                </select>
              </div>
              <div className="mt-4">
                <label className="flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed border-[#667765] bg-[#EEF1EC]/80 p-5 text-center transition hover:border-[#34372F]">
                  {qrCodePreview ? (
                    <img
                      src={qrCodePreview}
                      alt="Uploaded QR code preview"
                      className="h-24 w-24 rounded-xl border border-[#E4DFD2] bg-white object-contain p-1"
                    />
                  ) : (
                    <QrCode className="h-6 w-6 text-[#667765]" />
                  )}
                  <span className="mt-2 text-xs font-semibold text-[#34372F]">
                    {qrCodeFile
                      ? qrCodeFile.name
                      : 'Upload Payment QR Code (GPay / PhonePe / Paytm Scanner) *'}
                  </span>
                  <span className="mt-0.5 text-[11px] text-[#77776F]">
                    Mandatory • Guests scan this QR code directly on your wedding page
                  </span>
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    className="hidden"
                    onChange={(e) => {
                      const file = e.target.files?.[0] || null;
                      setQrCodeFile(file);
                      setQrCodePreview(file ? URL.createObjectURL(file) : '');
                      if (file) setError('');
                    }}
                  />
                </label>
              </div>
            </div>

            {error && (
              <p className="rounded-xl bg-rose-50 px-4 py-2.5 text-xs font-medium text-rose-700">
                {error}
              </p>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="w-full rounded-xl bg-[#667765] py-3.5 text-xs font-bold uppercase tracking-[0.16em] text-white shadow-sage transition duration-300 hover:bg-[#777B55] disabled:opacity-60"
            >
              {submitting ? 'Creating Wedding Book & QR Code...' : 'Create Wedding Profile & Generate QR'}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
};
