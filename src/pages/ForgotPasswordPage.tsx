import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, CheckCircle2, Lock, Mail, Send, ShieldCheck } from 'lucide-react';
import { Navbar } from '../components/Navbar';
import { BotanicalCorner, BotanicalDivider } from '../components/BotanicalDecor';
import { apiFetch } from '../lib/api';
import { supabase } from '../lib/supabase';

export const ForgotPasswordPage: React.FC = () => {
  const [email, setEmail] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [sentTo, setSentTo] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSentTo('');

    const normalized = email.trim().toLowerCase();
    if (!normalized || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalized)) {
      setError('Please enter a valid registered email address.');
      return;
    }

    if (!supabase) {
      setError('Supabase Authentication is not configured in this environment.');
      return;
    }

    setLoading(true);
    try {
      await apiFetch('/api/auth/prepare-recovery', {
        method: 'POST',
        body: JSON.stringify({ email: normalized }),
      });

      const redirectTo = `${window.location.origin}/reset-password`;
      const { error: resetError } = await supabase.auth.resetPasswordForEmail(normalized, {
        redirectTo,
      });

      if (resetError) {
        throw new Error(resetError.message || 'Could not send password reset email.');
      }

      setSentTo(normalized);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Network error while requesting password reset. Please try again.'
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="botanical-ivory-bg min-h-screen">
      <Navbar />
      <div className="mx-auto flex min-h-screen max-w-5xl items-center justify-center px-4 pb-12 pt-24">
        <div className="grid w-full overflow-hidden rounded-3xl border border-[#E4DFD2] bg-white shadow-botanical lg:grid-cols-2">
          <div className="botanical-sage-gradient relative flex flex-col justify-between overflow-hidden p-8 text-white sm:p-12">
            <BotanicalCorner className="pointer-events-none absolute right-0 top-0 h-32 w-32 text-white/20" />
            <div className="relative">
              <div className="inline-flex items-center gap-2 rounded-full border border-[#C5AD82]/60 bg-white/10 px-3.5 py-1 text-xs font-medium text-[#F8F6EF] backdrop-blur-sm">
                <Lock className="h-3.5 w-3.5 text-[#C5AD82]" />
                Supabase Password Recovery
              </div>
              <h1 className="font-cormorant mt-6 text-4xl font-semibold sm:text-5xl">
                Recover Your Wedding Book Access
              </h1>
              <p className="mt-3 text-sm leading-relaxed text-[#F1EEE5]/90">
                Enter your registered email address and we will send you a secure, one-time
                password recovery link via Supabase Authentication.
              </p>
            </div>
            <div className="relative mt-8 space-y-2.5 text-xs text-[#F1EEE5]/90">
              <p>✓ Single-use expiring recovery link</p>
              <p>✓ Your wedding records &amp; guest gifts remain completely safe</p>
              <p>✓ Instant login after updating your password</p>
            </div>
          </div>

          <div className="p-8 sm:p-12">
            <Link
              to="/login"
              className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-[#667765] hover:underline"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Back to Login
            </Link>

            <h2 className="font-display mt-5 text-2xl font-semibold text-[#34372F]">
              Forgot Password
            </h2>
            <p className="mt-1 text-xs text-[#77776F]">
              Enter the email address associated with your couple or admin account.
            </p>

            <BotanicalDivider className="my-5" />

            {sentTo ? (
              <div className="space-y-4 rounded-2xl border border-[#C5AD82]/50 bg-[#EEF1EC] p-5 text-[#34372F]">
                <div className="flex items-start gap-3">
                  <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-[#667765]" />
                  <div>
                    <h3 className="text-sm font-semibold">Reset Link Sent!</h3>
                    <p className="mt-1 text-xs leading-relaxed text-[#77776F]">
                      We sent a password recovery email to{' '}
                      <strong className="text-[#34372F]">{sentTo}</strong>. Open the link in your
                      inbox to set a new password.
                    </p>
                  </div>
                </div>
                <div className="flex flex-wrap gap-3 pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      setSentTo('');
                      setError('');
                    }}
                    className="rounded-full border border-[#667765] px-4 py-2 text-xs font-semibold text-[#667765] transition hover:bg-[#667765] hover:text-white"
                  >
                    Send Another Link
                  </button>
                  <Link
                    to="/login"
                    className="rounded-full bg-[#667765] px-5 py-2 text-xs font-semibold text-white transition hover:bg-[#777B55]"
                  >
                    Return to Sign In
                  </Link>
                </div>
              </div>
            ) : (
              <form onSubmit={handleSubmit} className="space-y-4">
                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-[#77776F]">
                    Registered Email Address
                  </label>
                  <div className="relative mt-1.5">
                    <Mail className="absolute left-3.5 top-3.5 h-4 w-4 text-[#899889]" />
                    <input
                      type="email"
                      required
                      autoComplete="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="you@example.com"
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
                  className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#667765] py-3.5 text-xs font-bold uppercase tracking-[0.16em] text-white shadow-sage transition duration-300 hover:bg-[#777B55] disabled:opacity-60"
                >
                  <Send className="h-3.5 w-3.5" />
                  {loading ? 'Sending Reset Link...' : 'Send Reset Link'}
                </button>
              </form>
            )}

            <div className="mt-6 flex items-center justify-center gap-1.5 text-[11px] text-[#77776F]">
              <ShieldCheck className="h-3.5 w-3.5 text-[#C5AD82]" />
              <span>Secured by Supabase Authentication</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
