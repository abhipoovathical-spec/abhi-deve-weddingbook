import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { BookHeart, Heart, KeyRound, Lock, Mail, ShieldCheck } from 'lucide-react';
import { apiFetch, setAuthToken } from '../lib/api';
import { supabase } from '../lib/supabase';
import { isAdminRole, useAuth, Wedding } from '../context/AuthContext';
import { Navbar } from '../components/Navbar';
import { BotanicalCorner, BotanicalDivider } from '../components/BotanicalDecor';

export const LoginPage: React.FC = () => {
  const { user, weddings, loading: authLoading, refreshSession } = useAuth();
  const navigate = useNavigate();

  useEffect(() => {
    if (authLoading || !user) return;
    if (isAdminRole(user.role)) {
      navigate('/admin', { replace: true });
    } else if (!weddings || weddings.length === 0) {
      navigate('/setup', { replace: true });
    } else {
      navigate('/dashboard', { replace: true });
    }
  }, [authLoading, user, weddings, navigate]);
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const submitLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const cleanIdentifier = identifier.trim();
      const normalizedIdentifier = cleanIdentifier.includes('@')
        ? cleanIdentifier.toLowerCase()
        : cleanIdentifier;
      const data = await apiFetch<{
        user: { role: string };
        token?: string;
        supabaseSession?: { access_token: string; refresh_token: string } | null;
        weddings: Wedding[];
      }>('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({ identifier: normalizedIdentifier, password }),
      });
      if (data.token) setAuthToken(data.token);
      if (supabase && data.supabaseSession?.access_token && data.supabaseSession?.refresh_token) {
        await supabase.auth.setSession(data.supabaseSession).catch(() => undefined);
      }
      await refreshSession();
      if (isAdminRole(data.user.role)) {
        navigate('/admin');
      } else if (!data.weddings || data.weddings.length === 0) {
        navigate('/setup');
      } else {
        navigate('/dashboard');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Login failed');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="botanical-ivory-bg min-h-screen">
      <Navbar />
      <div className="mx-auto flex min-h-screen max-w-6xl items-center justify-center px-4 pb-12 pt-24">
        <div className="grid w-full overflow-hidden rounded-3xl border border-[#E4DFD2] bg-white shadow-botanical lg:grid-cols-2">
          {/* Left Sage Botanical Panel */}
          <div className="botanical-sage-gradient relative flex flex-col justify-between overflow-hidden p-8 text-white sm:p-12">
            <BotanicalCorner className="pointer-events-none absolute right-0 top-0 h-32 w-32 text-white/20" />
            <div className="relative">
              <div className="inline-flex items-center gap-2 rounded-full border border-[#C5AD82]/60 bg-white/10 px-3.5 py-1 text-xs font-medium text-[#F8F6EF] backdrop-blur-sm">
                <Lock className="h-3.5 w-3.5 text-[#C5AD82]" />
                Private Couple &amp; Admin Access
              </div>
              <h1 className="font-cormorant mt-6 text-4xl font-semibold sm:text-5xl">
                Welcome Back to Your Wedding Book
              </h1>
              <p className="mt-3 text-sm leading-relaxed text-[#F1EEE5]/90">
                Sign in with your registered email or mobile number to manage guest records, verify
                UPI contributions, design animated wedding cards, or administer platform accounts.
              </p>
            </div>

            <div className="relative mt-10 rounded-2xl border border-white/20 bg-white/10 p-5 text-xs backdrop-blur-md">
              <p className="flex items-center gap-1.5 font-semibold uppercase tracking-wider text-[#C5AD82]">
                <Heart className="h-3.5 w-3.5" strokeWidth={1.75} /> Every Gift Has a Story
              </p>
              <BotanicalDivider className="my-3" />
              <ul className="space-y-2 text-[#F1EEE5]/90">
                <li>• Server-verified UPI &amp; physical gift tracking</li>
                <li>• Printable Wedding QR posters &amp; Excel/PDF exports</li>
                <li>• Animated shareable Wedding Invitation Cards</li>
              </ul>
            </div>
          </div>

          {/* Right Form */}
          <div className="p-8 sm:p-12">
            <div className="flex items-center gap-2.5 text-[#34372F]">
              <BookHeart className="h-6 w-6 text-[#667765]" />
              <span className="font-display text-2xl font-semibold">Couple / Admin Sign In</span>
            </div>
            <p className="mt-1 text-xs text-[#77776F]">
              Guests scanning a wedding QR or opening an invitation card never need to log in.
            </p>

            <form onSubmit={submitLogin} className="mt-7 space-y-5">
              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-[#77776F]">
                  Email Address or Mobile Number
                </label>
                <div className="relative mt-1.5">
                  <Mail className="absolute left-3.5 top-3.5 h-4 w-4 text-[#899889]" />
                  <input
                    type="text"
                    required
                    value={identifier}
                    onChange={(e) => setIdentifier(e.target.value)}
                    placeholder="Enter your email or mobile number"
                    className="w-full rounded-xl border border-[#E4DFD2] bg-[#F8F6EF] py-3 pl-10 pr-4 text-sm text-[#34372F] outline-none transition focus:border-[#899889] focus:bg-white"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-[#77776F]">
                  Password
                </label>
                <div className="relative mt-1.5">
                  <KeyRound className="absolute left-3.5 top-3.5 h-4 w-4 text-[#899889]" />
                  <input
                    type="password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter your password"
                    className="w-full rounded-xl border border-[#E4DFD2] bg-[#F8F6EF] py-3 pl-10 pr-4 text-sm text-[#34372F] outline-none transition focus:border-[#899889] focus:bg-white"
                  />
                </div>
                <div className="mt-2 flex justify-end">
                  <Link
                    to="/forgot-password"
                    className="text-xs font-medium text-[#667765] underline-offset-4 hover:underline"
                  >
                    Forgot Password?
                  </Link>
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
                className="w-full rounded-xl bg-[#667765] py-3.5 text-xs font-bold uppercase tracking-[0.16em] text-white shadow-sage transition duration-300 hover:bg-[#777B55] disabled:opacity-60"
              >
                {loading ? 'Signing in...' : 'Sign In Securely'}
              </button>
            </form>

            <div className="mt-6 border-t border-[#E4DFD2] pt-5 text-center text-sm text-[#77776F]">
              New couple planning your wedding?{' '}
              <Link
                to="/register"
                className="font-semibold text-[#667765] underline decoration-[#C5AD82] underline-offset-4"
              >
                Create Your Wedding Book
              </Link>
            </div>

            <div className="mt-4 flex items-center justify-center gap-1.5 text-[11px] text-[#77776F]">
              <ShieldCheck className="h-3.5 w-3.5 text-[#C5AD82]" />
              <span>Protected with bcrypt hashing &amp; HttpOnly session cookies</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
