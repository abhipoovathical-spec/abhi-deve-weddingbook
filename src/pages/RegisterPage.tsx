import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowRight, BookHeart, Heart, ShieldCheck } from 'lucide-react';
import { apiFetch, setAuthToken } from '../lib/api';
import { supabase } from '../lib/supabase';
import { checkEmailClient, checkPhoneClient } from '../lib/validators';
import { useAuth } from '../context/AuthContext';
import { Navbar } from '../components/Navbar';
import { BotanicalCorner } from '../components/BotanicalDecor';

export const RegisterPage: React.FC = () => {
  const { refreshSession } = useAuth();
  const navigate = useNavigate();
  const [form, setForm] = useState({
    brideName: '',
    groomName: '',
    email: '',
    mobile: '',
    password: '',
    confirmPassword: '',
  });
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    const emailErr = checkEmailClient(form.email);
    if (emailErr) {
      setError(emailErr);
      return;
    }
    const phoneErr = checkPhoneClient(form.mobile, true);
    if (phoneErr) {
      setError(phoneErr);
      return;
    }
    if (form.password !== form.confirmPassword) {
      setError('Passwords do not match.');
      return;
    }
    setLoading(true);
    try {
      const cleanedForm = {
        ...form,
        brideName: form.brideName.trim(),
        groomName: form.groomName.trim(),
        email: form.email.trim().toLowerCase(),
        mobile: form.mobile.trim(),
      };
      await apiFetch('/api/public/verify-contact', {
        method: 'POST',
        body: JSON.stringify({ email: cleanedForm.email, mobile: cleanedForm.mobile }),
      });
      const reg = await apiFetch<{
        token?: string;
        supabaseSession?: { access_token: string; refresh_token: string } | null;
      }>('/api/auth/register', {
        method: 'POST',
        body: JSON.stringify(cleanedForm),
      });
      if (reg.token) setAuthToken(reg.token);
      if (supabase && reg.supabaseSession?.access_token && reg.supabaseSession?.refresh_token) {
        await supabase.auth.setSession(reg.supabaseSession).catch(() => undefined);
      }
      await refreshSession();
      navigate('/setup');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Registration failed');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="botanical-ivory-bg min-h-screen">
      <Navbar />
      <div className="mx-auto flex min-h-screen max-w-5xl items-center justify-center px-4 pb-12 pt-24">
        <div className="grid w-full overflow-hidden rounded-3xl border border-[#E4DFD2] bg-white shadow-botanical lg:grid-cols-5">
          <div className="botanical-sage-gradient relative flex flex-col justify-between overflow-hidden p-8 text-white lg:col-span-2">
            <BotanicalCorner className="pointer-events-none absolute right-0 top-0 h-28 w-28 text-white/20" />
            <div className="relative">
              <div className="inline-flex h-11 w-11 items-center justify-center rounded-2xl border border-[#C5AD82]/60 bg-white/15 text-[#F8F6EF]">
                <Heart className="h-5 w-5" />
              </div>
              <h1 className="font-cormorant mt-5 text-4xl font-semibold">
                Begin Your Digital Wedding Book
              </h1>
              <p className="mt-3 text-sm leading-relaxed text-[#F1EEE5]/90">
                Register your couple account in seconds. Next, you’ll customize your wedding profile
                and receive your unique Wedding ID and scannable QR code.
              </p>
            </div>
            <div className="relative mt-8 space-y-2.5 text-xs text-[#F1EEE5]/90">
              <p>✓ Unique Wedding ID (e.g., WB-2026-0002)</p>
              <p>✓ Printable Reception QR Poster PDF</p>
              <p>✓ Private Couple Dashboard &amp; Family Sharing</p>
            </div>
          </div>

          <div className="p-8 sm:p-10 lg:col-span-3">
            <div className="flex items-center gap-2 text-[#34372F]">
              <BookHeart className="h-6 w-6 text-[#667765]" />
              <h2 className="font-display text-2xl font-semibold">Couple Registration</h2>
            </div>

            <form onSubmit={handleSubmit} className="mt-6 space-y-4">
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
                    placeholder="e.g., Priya Nair"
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
                    placeholder="e.g., Rahul Menon"
                    className="mt-1.5 w-full rounded-xl border border-[#E4DFD2] bg-[#F8F6EF] px-4 py-2.5 text-sm text-[#34372F] outline-none transition focus:border-[#899889] focus:bg-white"
                  />
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-[#77776F]">
                    Email Address *
                  </label>
                  <input
                    type="email"
                    required
                    value={form.email}
                    onChange={(e) => setForm({ ...form, email: e.target.value })}
                    placeholder="couple@example.com"
                    className="mt-1.5 w-full rounded-xl border border-[#E4DFD2] bg-[#F8F6EF] px-4 py-2.5 text-sm text-[#34372F] outline-none transition focus:border-[#899889] focus:bg-white"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-[#77776F]">
                    Mobile Number *
                  </label>
                  <input
                    type="tel"
                    required
                    value={form.mobile}
                    onChange={(e) => setForm({ ...form, mobile: e.target.value })}
                    placeholder="+91 98470 12345"
                    className="mt-1.5 w-full rounded-xl border border-[#E4DFD2] bg-[#F8F6EF] px-4 py-2.5 text-sm text-[#34372F] outline-none transition focus:border-[#899889] focus:bg-white"
                  />
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-[#77776F]">
                    Password *
                  </label>
                  <input
                    type="password"
                    required
                    minLength={8}
                    value={form.password}
                    onChange={(e) => setForm({ ...form, password: e.target.value })}
                    placeholder="Min 8 characters"
                    className="mt-1.5 w-full rounded-xl border border-[#E4DFD2] bg-[#F8F6EF] px-4 py-2.5 text-sm text-[#34372F] outline-none transition focus:border-[#899889] focus:bg-white"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-[#77776F]">
                    Confirm Password *
                  </label>
                  <input
                    type="password"
                    required
                    minLength={8}
                    value={form.confirmPassword}
                    onChange={(e) => setForm({ ...form, confirmPassword: e.target.value })}
                    placeholder="Re-enter password"
                    className="mt-1.5 w-full rounded-xl border border-[#E4DFD2] bg-[#F8F6EF] px-4 py-2.5 text-sm text-[#34372F] outline-none transition focus:border-[#899889] focus:bg-white"
                  />
                </div>
              </div>

              {error && (
                <p className="rounded-xl bg-rose-50 px-4 py-2.5 text-xs font-medium text-rose-700">
                  {error}
                </p>
              )}

              <button
                type="submit"
                disabled={loading}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#667765] py-3.5 text-xs font-bold uppercase tracking-[0.15em] text-white shadow-sage transition duration-300 hover:bg-[#777B55] disabled:opacity-60"
              >
                {loading ? 'Creating Account...' : 'Continue to Wedding Profile Setup'}
                <ArrowRight className="h-4 w-4" />
              </button>
            </form>

            <div className="mt-5 flex items-center justify-between border-t border-[#E4DFD2] pt-4 text-xs text-[#77776F]">
              <span>
                Already registered?{' '}
                <Link to="/login" className="font-semibold text-[#667765] underline decoration-[#C5AD82]">
                  Sign in
                </Link>
              </span>
              <span className="inline-flex items-center gap-1">
                <ShieldCheck className="h-3.5 w-3.5 text-[#C5AD82]" /> Encrypted Session
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
