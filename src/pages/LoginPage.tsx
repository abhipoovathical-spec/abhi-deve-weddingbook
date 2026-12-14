import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { BookHeart, KeyRound, Lock, Mail, ShieldCheck, Sparkles } from 'lucide-react';
import { apiFetch, setAuthToken } from '../lib/api';
import { useAuth, Wedding } from '../context/AuthContext';
import { Navbar } from '../components/Navbar';
import { BotanicalCorner, BotanicalDivider } from '../components/BotanicalDecor';
import { LUXURY_EASE } from '../components/PageTransition';

export const LoginPage: React.FC = () => {
  const { user, weddings, loading: authLoading, refreshSession } = useAuth();
  const navigate = useNavigate();

  useEffect(() => {
    if (authLoading || !user) return;
    if (user.role === 'admin') {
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

  const [forgotOpen, setForgotOpen] = useState(false);
  const [resetEmail, setResetEmail] = useState('');
  const [otpSent, setOtpSent] = useState(false);
  const [otpCode, setOtpCode] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [resetMsg, setResetMsg] = useState('');
  const [resetError, setResetError] = useState('');
  const [resetBusy, setResetBusy] = useState(false);

  const submitLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const data = await apiFetch<{ user: { role: string }; token?: string; weddings: Wedding[] }>(
        '/api/auth/login',
        {
          method: 'POST',
          body: JSON.stringify({ identifier, password }),
        }
      );
      if (data.token) setAuthToken(data.token);
      await refreshSession();
      if (data.user.role === 'admin') {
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

  const requestReset = async (e: React.FormEvent) => {
    e.preventDefault();
    setResetMsg('');
    setResetError('');
    setResetBusy(true);
    try {
      const data = await apiFetch<{ message: string }>(
        '/api/auth/forgot-password',
        {
          method: 'POST',
          body: JSON.stringify({ email: resetEmail }),
        }
      );
      setResetMsg(data.message);
      setOtpSent(true);
    } catch (err) {
      setResetError(err instanceof Error ? err.message : 'Failed to send OTP');
    } finally {
      setResetBusy(false);
    }
  };

  const completeReset = async (e: React.FormEvent) => {
    e.preventDefault();
    setResetMsg('');
    setResetError('');
    setResetBusy(true);
    try {
      const data = await apiFetch<{ message: string }>('/api/auth/reset-password', {
        method: 'POST',
        body: JSON.stringify({ email: resetEmail, otp: otpCode, newPassword }),
      });
      setResetMsg(data.message);
      setTimeout(() => {
        setForgotOpen(false);
        setOtpSent(false);
        setOtpCode('');
        setNewPassword('');
        setResetMsg('');
      }, 1400);
    } catch (err) {
      setResetError(err instanceof Error ? err.message : 'Reset failed');
    } finally {
      setResetBusy(false);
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
                <Sparkles className="h-3.5 w-3.5" /> Every Gift Has a Story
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
                <div className="flex items-center justify-between">
                  <label className="block text-xs font-semibold uppercase tracking-wider text-[#77776F]">
                    Password
                  </label>
                  <button
                    type="button"
                    onClick={() => setForgotOpen(true)}
                    className="text-xs font-medium text-[#667765] hover:underline"
                  >
                    Forgot Password?
                  </button>
                </div>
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

      <AnimatePresence>
        {forgotOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-center justify-center bg-[#34372F]/60 p-4 backdrop-blur-sm"
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.96, y: 10 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 8 }}
              transition={{ duration: 0.28, ease: LUXURY_EASE }}
              className="max-h-[90dvh] w-full max-w-md overflow-y-auto rounded-2xl border border-[#E4DFD2] bg-white p-6 shadow-2xl"
            >
              <h3 className="font-display text-xl font-bold text-[#34372F]">Forgot Password</h3>
              <p className="mt-1 text-xs text-[#77776F]">
                {otpSent
                  ? 'Enter the 6-digit OTP sent to your registered Gmail and choose a new password.'
                  : 'Enter your registered Gmail to receive a 6-digit verification OTP.'}
              </p>

              {!otpSent ? (
                <form onSubmit={requestReset} className="mt-4 space-y-3">
                  <label className="block text-xs font-semibold uppercase tracking-wider text-[#77776F]">
                    Enter your registered Gmail
                  </label>
                  <input
                    type="email"
                    required
                    value={resetEmail}
                    onChange={(e) => setResetEmail(e.target.value)}
                    placeholder="yourname@gmail.com"
                    className="w-full rounded-xl border border-[#E4DFD2] bg-[#F8F6EF] px-3.5 py-2.5 text-sm outline-none focus:border-[#899889]"
                  />
                  <button
                    type="submit"
                    disabled={resetBusy}
                    className="w-full rounded-xl bg-[#C5AD82] py-2.5 text-xs font-bold uppercase tracking-wider text-[#34372F] transition hover:bg-[#DDD0B6] disabled:opacity-60"
                  >
                    {resetBusy ? 'Sending OTP...' : 'Send 6-Digit OTP'}
                  </button>
                </form>
              ) : (
                <form onSubmit={completeReset} className="mt-4 space-y-3">
                  <div>
                    <label className="block text-xs font-semibold uppercase tracking-wider text-[#77776F]">
                      6-Digit Gmail OTP
                    </label>
                    <input
                      type="text"
                      inputMode="numeric"
                      maxLength={6}
                      required
                      value={otpCode}
                      onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                      placeholder="123456"
                      className="mt-1 w-full rounded-xl border border-[#E4DFD2] bg-[#F8F6EF] px-3.5 py-2.5 text-center font-mono text-lg tracking-[0.4em] outline-none focus:border-[#899889]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold uppercase tracking-wider text-[#77776F]">
                      New Password
                    </label>
                    <input
                      type="password"
                      required
                      minLength={8}
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      placeholder="Min 8 characters"
                      className="mt-1 w-full rounded-xl border border-[#E4DFD2] bg-[#F8F6EF] px-3.5 py-2.5 text-sm outline-none focus:border-[#899889]"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={resetBusy}
                    className="w-full rounded-xl bg-[#667765] py-3 text-xs font-bold uppercase tracking-wider text-white transition hover:bg-[#777B55] disabled:opacity-60"
                  >
                    {resetBusy ? 'Updating Password...' : 'Update Your Password'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setOtpSent(false);
                      setResetError('');
                      setResetMsg('');
                    }}
                    className="w-full text-center text-xs font-medium text-[#667765] hover:underline"
                  >
                    Resend / Change Gmail
                  </button>
                </form>
              )}

              {resetError && (
                <p className="mt-3 rounded-lg bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700">
                  {resetError}
                </p>
              )}

              {resetMsg && (
                <p className="mt-3 rounded-lg bg-[#EEF1EC] px-3 py-2 text-xs font-medium text-[#667765]">
                  {resetMsg}
                </p>
              )}

              <button
                type="button"
                onClick={() => {
                  setForgotOpen(false);
                  setOtpSent(false);
                  setResetError('');
                  setResetMsg('');
                }}
                className="mt-4 w-full text-center text-xs text-[#77776F] hover:underline"
              >
                Close
              </button>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};
