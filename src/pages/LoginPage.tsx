import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { BookHeart, KeyRound, Lock, Mail, ShieldCheck, Sparkles } from 'lucide-react';
import { apiFetch } from '../lib/api';
import { useAuth, Wedding } from '../context/AuthContext';
import { Navbar } from '../components/Navbar';
import { BotanicalCorner } from '../components/BotanicalDecor';
import { LUXURY_EASE } from '../components/PageTransition';

export const LoginPage: React.FC = () => {
  const { refreshSession } = useAuth();
  const navigate = useNavigate();
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const [forgotOpen, setForgotOpen] = useState(false);
  const [resetEmail, setResetEmail] = useState('');
  const [resetToken, setResetToken] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [resetMsg, setResetMsg] = useState('');

  const submitLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const data = await apiFetch<{ user: { role: string }; weddings: Wedding[] }>(
        '/api/auth/login',
        {
          method: 'POST',
          body: JSON.stringify({ identifier, password }),
        }
      );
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
    try {
      const data = await apiFetch<{ message: string; devResetToken?: string }>(
        '/api/auth/forgot-password',
        {
          method: 'POST',
          body: JSON.stringify({ email: resetEmail }),
        }
      );
      setResetMsg(data.message);
      if (data.devResetToken) setResetToken(data.devResetToken);
    } catch (err) {
      setResetMsg(err instanceof Error ? err.message : 'Failed to request reset');
    }
  };

  const completeReset = async (e: React.FormEvent) => {
    e.preventDefault();
    setResetMsg('');
    try {
      const data = await apiFetch<{ message: string }>('/api/auth/reset-password', {
        method: 'POST',
        body: JSON.stringify({ token: resetToken, newPassword }),
      });
      setResetMsg(data.message);
      setTimeout(() => setForgotOpen(false), 1200);
    } catch (err) {
      setResetMsg(err instanceof Error ? err.message : 'Reset failed');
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
                Private Couple &amp; Admin Access Only
              </div>
              <h1 className="font-cormorant mt-6 text-4xl font-semibold sm:text-5xl">
                Welcome Back to Your Wedding Book
              </h1>
              <p className="mt-3 text-sm leading-relaxed text-[#F1EEE5]/90">
                Sign in with your registered email or mobile number to manage guest records, verify
                UPI contributions, view gift photos, or administer platform accounts.
              </p>
            </div>

            {/* Clearly labeled Demo Credentials for testing */}
            <div className="relative mt-8 rounded-2xl border border-white/20 bg-[#34372F]/25 p-5 text-xs backdrop-blur-md">
              <p className="flex items-center gap-1.5 font-semibold uppercase tracking-wider text-[#C5AD82]">
                <Sparkles className="h-3.5 w-3.5" /> Demo Accounts (Sample Development Data)
              </p>
              <div className="mt-3 space-y-2">
                <button
                  type="button"
                  onClick={() => {
                    setIdentifier('rahul.priya@weddingbook.in');
                    setPassword('Password@123');
                  }}
                  className="flex w-full items-center justify-between gap-2 rounded-xl bg-white/10 px-3 py-2 text-left transition hover:bg-white/20"
                >
                  <span className="min-w-0 flex-1">
                    <strong className="block text-white">Couple Demo: Rahul &amp; Priya</strong>
                    <span className="block break-all text-[#F1EEE5]/80">
                      rahul.priya@weddingbook.in / Password@123
                    </span>
                  </span>
                  <span className="shrink-0 rounded-full bg-[#C5AD82] px-2.5 py-0.5 text-[10px] font-bold text-[#34372F]">
                    Fill
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setIdentifier('admin@weddingbook.in');
                    setPassword('Admin@123');
                  }}
                  className="flex w-full items-center justify-between gap-2 rounded-xl bg-white/10 px-3 py-2 text-left transition hover:bg-white/20"
                >
                  <span className="min-w-0 flex-1">
                    <strong className="block text-white">Platform Admin Demo</strong>
                    <span className="block break-all text-[#F1EEE5]/80">admin@weddingbook.in / Admin@123</span>
                  </span>
                  <span className="shrink-0 rounded-full bg-[#F8F6EF] px-2.5 py-0.5 text-[10px] font-bold text-[#34372F]">
                    Fill
                  </span>
                </button>
              </div>
            </div>
          </div>

          {/* Right Form */}
          <div className="p-8 sm:p-12">
            <div className="flex items-center gap-2.5 text-[#34372F]">
              <BookHeart className="h-6 w-6 text-[#667765]" />
              <span className="font-display text-2xl font-semibold">Couple / Admin Sign In</span>
            </div>
            <p className="mt-1 text-xs text-[#77776F]">
              Guests scanning a wedding QR never need to log in.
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
                    placeholder="rahul.priya@weddingbook.in or 9847001122"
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
              <h3 className="font-display text-xl font-bold text-[#34372F]">Reset Password</h3>
              <p className="mt-1 text-xs text-[#77776F]">
                Enter your registered email to generate a reset token.
              </p>
              <form onSubmit={requestReset} className="mt-4 space-y-3">
                <input
                  type="email"
                  required
                  value={resetEmail}
                  onChange={(e) => setResetEmail(e.target.value)}
                  placeholder="Registered email address"
                  className="w-full rounded-xl border border-[#E4DFD2] bg-[#F8F6EF] px-3.5 py-2.5 text-sm outline-none focus:border-[#899889]"
                />
                <button
                  type="submit"
                  className="w-full rounded-xl bg-[#C5AD82] py-2.5 text-xs font-bold text-[#34372F] transition hover:bg-[#DDD0B6]"
                >
                  Generate Reset Token
                </button>
              </form>

              {resetToken && (
                <form onSubmit={completeReset} className="mt-4 space-y-3 border-t border-[#E4DFD2] pt-4">
                  <input
                    type="text"
                    required
                    value={resetToken}
                    onChange={(e) => setResetToken(e.target.value)}
                    placeholder="Reset Token"
                    className="w-full rounded-xl border border-[#E4DFD2] px-3.5 py-2 text-xs font-mono"
                  />
                  <input
                    type="password"
                    required
                    minLength={8}
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="New Password (min 8 chars)"
                    className="w-full rounded-xl border border-[#E4DFD2] px-3.5 py-2 text-sm"
                  />
                  <button
                    type="submit"
                    className="w-full rounded-xl bg-[#667765] py-2.5 text-xs font-semibold text-white"
                  >
                    Update Password
                  </button>
                </form>
              )}

              {resetMsg && (
                <p className="mt-3 rounded-lg bg-[#F8F6EF] px-3 py-2 text-xs text-[#34372F]">
                  {resetMsg}
                </p>
              )}

              <button
                type="button"
                onClick={() => setForgotOpen(false)}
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
