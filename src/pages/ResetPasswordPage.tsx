import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  ShieldCheck,
} from 'lucide-react';
import { Navbar } from '../components/Navbar';
import { BotanicalCorner, BotanicalDivider } from '../components/BotanicalDecor';
import { apiFetch } from '../lib/api';
import { supabase } from '../lib/supabase';

function evaluatePasswordStrength(pw: string): { valid: boolean; message: string } {
  if (pw.length < 8) {
    return { valid: false, message: 'Password must be at least 8 characters long.' };
  }
  if (!/[A-Z]/.test(pw) || !/[a-z]/.test(pw) || !/[0-9]/.test(pw)) {
    return {
      valid: false,
      message: 'Include at least one uppercase letter, one lowercase letter, and one number.',
    };
  }
  return { valid: true, message: 'Strong password' };
}

export const ResetPasswordPage: React.FC = () => {
  const navigate = useNavigate();

  const [checkingSession, setCheckingSession] = useState(true);
  const [hasRecoverySession, setHasRecoverySession] = useState(false);
  const [sessionError, setSessionError] = useState('');

  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showNew, setShowNew] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  useEffect(() => {
    if (!supabase) {
      setSessionError('Supabase Authentication is not configured.');
      setCheckingSession(false);
      return;
    }
    const sb = supabase;

    const searchParams = new URLSearchParams(window.location.search);
    const hashParams = new URLSearchParams(window.location.hash.replace(/^#/, ''));
    const urlError =
      searchParams.get('error_description') ||
      hashParams.get('error_description') ||
      searchParams.get('error') ||
      hashParams.get('error');

    if (urlError) {
      setSessionError(
        decodeURIComponent(urlError.replace(/\+/g, ' ')) ||
          'This password recovery link is invalid or has expired.'
      );
      setCheckingSession(false);
      return;
    }

    let mounted = true;

    const {
      data: { subscription },
    } = sb.auth.onAuthStateChange((event, session) => {
      if (!mounted) return;
      if (event === 'PASSWORD_RECOVERY' || (event === 'SIGNED_IN' && session)) {
        setHasRecoverySession(true);
        setSessionError('');
        setCheckingSession(false);
      }
    });

    const verifyRecovery = async () => {
      try {
        const code = searchParams.get('code');
        if (code) {
          const { data, error } = await sb.auth.exchangeCodeForSession(code);
          if (!mounted) return;
          if (error || !data.session) {
            setSessionError('This password recovery link has expired or has already been used.');
          } else {
            setHasRecoverySession(true);
          }
          setCheckingSession(false);
          return;
        }

        // Wait briefly so detectSessionInUrl finishes parsing hash tokens if present
        await new Promise((r) => setTimeout(r, 250));
        const { data, error } = await sb.auth.getSession();
        if (!mounted) return;

        if (!error && data.session) {
          setHasRecoverySession(true);
        } else {
          setSessionError(
            'No active password recovery session found. Please request a new reset link.'
          );
        }
      } catch {
        if (mounted) {
          setSessionError('Unable to verify recovery session. Please request a new reset link.');
        }
      } finally {
        if (mounted) setCheckingSession(false);
      }
    };

    verifyRecovery();

    return () => {
      mounted = false;
      subscription.unsubscribe();
    };
  }, []);

  const strength = evaluatePasswordStrength(newPassword);

  const handleReset = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');

    if (!supabase || !hasRecoverySession) {
      setFormError('Unauthorized or expired recovery session. Request a new reset link.');
      return;
    }

    if (!strength.valid) {
      setFormError(strength.message);
      return;
    }

    if (newPassword !== confirmPassword) {
      setFormError('Passwords do not match.');
      return;
    }

    setSubmitting(true);
    try {
      const { data: sessionData } = await supabase.auth.getSession();
      const accessToken = sessionData.session?.access_token || '';

      const { error: updateError } = await supabase.auth.updateUser({
        password: newPassword,
      });

      if (updateError) {
        throw new Error(updateError.message || 'Could not update password.');
      }

      if (accessToken) {
        await apiFetch('/api/auth/mark-supabase-reset', {
          method: 'POST',
          body: JSON.stringify({ accessToken }),
        }).catch(() => undefined);
      }

      // Close recovery session so link/session cannot be reused
      await supabase.auth.signOut().catch(() => undefined);

      setSuccessMsg('Password updated successfully! Redirecting to login...');
      setTimeout(() => {
        navigate('/login', { replace: true });
      }, 1800);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Failed to update password.');
    } finally {
      setSubmitting(false);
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
                Secure Password Reset
              </div>
              <h1 className="font-cormorant mt-6 text-4xl font-semibold sm:text-5xl">
                Create a New Password
              </h1>
              <p className="mt-3 text-sm leading-relaxed text-[#F1EEE5]/90">
                Choose a strong new password for your Wedding Book account. Once updated, your old
                password will immediately stop working.
              </p>
            </div>
            <div className="relative mt-8 space-y-2.5 text-xs text-[#F1EEE5]/90">
              <p>✓ Verified recovery session required</p>
              <p>✓ Minimum 8 characters with uppercase, lowercase &amp; number</p>
              <p>✓ Recovery link expires after single use</p>
            </div>
          </div>

          <div className="p-8 sm:p-12">
            <h2 className="font-display text-2xl font-semibold text-[#34372F]">Reset Password</h2>
            <p className="mt-1 text-xs text-[#77776F]">
              Enter and confirm your new Wedding Book password below.
            </p>

            <BotanicalDivider className="my-5" />

            {checkingSession ? (
              <div className="rounded-2xl border border-[#E4DFD2] bg-[#F8F6EF] p-6 text-center text-sm text-[#77776F]">
                Verifying your password recovery session...
              </div>
            ) : !hasRecoverySession ? (
              <div className="space-y-4 rounded-2xl border border-rose-200 bg-rose-50 p-5 text-rose-800">
                <div className="flex items-start gap-3">
                  <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-rose-600" />
                  <div>
                    <h3 className="text-sm font-semibold">Invalid or Expired Link</h3>
                    <p className="mt-1 text-xs leading-relaxed">
                      {sessionError ||
                        'This password reset link is invalid, expired, or has already been used.'}
                    </p>
                  </div>
                </div>
                <div className="flex flex-wrap gap-3">
                  <Link
                    to="/forgot-password"
                    className="rounded-full bg-[#667765] px-5 py-2 text-xs font-semibold text-white transition hover:bg-[#777B55]"
                  >
                    Request New Reset Link
                  </Link>
                  <Link
                    to="/login"
                    className="rounded-full border border-[#E4DFD2] bg-white px-4 py-2 text-xs font-semibold text-[#34372F] transition hover:border-[#667765]"
                  >
                    Back to Login
                  </Link>
                </div>
              </div>
            ) : successMsg ? (
              <div className="space-y-3 rounded-2xl border border-[#C5AD82]/50 bg-[#EEF1EC] p-5 text-[#34372F]">
                <div className="flex items-start gap-3">
                  <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-[#667765]" />
                  <div>
                    <h3 className="text-sm font-semibold">Password Updated!</h3>
                    <p className="mt-1 text-xs text-[#77776F]">{successMsg}</p>
                  </div>
                </div>
              </div>
            ) : (
              <form onSubmit={handleReset} className="space-y-4">
                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-[#77776F]">
                    New Password
                  </label>
                  <div className="relative mt-1.5">
                    <KeyRound className="absolute left-3.5 top-3.5 h-4 w-4 text-[#899889]" />
                    <input
                      type={showNew ? 'text' : 'password'}
                      required
                      minLength={8}
                      autoComplete="new-password"
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      placeholder="Min 8 chars (A-Z, a-z, 0-9)"
                      className="w-full rounded-xl border border-[#E4DFD2] bg-[#F8F6EF] py-3 pl-10 pr-11 text-sm text-[#34372F] outline-none transition focus:border-[#899889] focus:bg-white"
                    />
                    <button
                      type="button"
                      onClick={() => setShowNew((v) => !v)}
                      aria-label={showNew ? 'Hide new password' : 'Show new password'}
                      className="absolute right-3 top-3 text-[#77776F] hover:text-[#34372F]"
                    >
                      {showNew ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                  {newPassword && (
                    <p
                      className={`mt-1.5 text-[11px] font-medium ${
                        strength.valid ? 'text-[#667765]' : 'text-amber-700'
                      }`}
                    >
                      {strength.message}
                    </p>
                  )}
                </div>

                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-[#77776F]">
                    Confirm New Password
                  </label>
                  <div className="relative mt-1.5">
                    <KeyRound className="absolute left-3.5 top-3.5 h-4 w-4 text-[#899889]" />
                    <input
                      type={showConfirm ? 'text' : 'password'}
                      required
                      minLength={8}
                      autoComplete="new-password"
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder="Re-enter your new password"
                      className="w-full rounded-xl border border-[#E4DFD2] bg-[#F8F6EF] py-3 pl-10 pr-11 text-sm text-[#34372F] outline-none transition focus:border-[#899889] focus:bg-white"
                    />
                    <button
                      type="button"
                      onClick={() => setShowConfirm((v) => !v)}
                      aria-label={showConfirm ? 'Hide confirm password' : 'Show confirm password'}
                      className="absolute right-3 top-3 text-[#77776F] hover:text-[#34372F]"
                    >
                      {showConfirm ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                </div>

                {formError && (
                  <p className="rounded-xl bg-rose-50 px-4 py-2.5 text-xs font-medium text-rose-700">
                    {formError}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full rounded-xl bg-[#667765] py-3.5 text-xs font-bold uppercase tracking-[0.16em] text-white shadow-sage transition duration-300 hover:bg-[#777B55] disabled:opacity-60"
                >
                  {submitting ? 'Updating Password...' : 'Update Password'}
                </button>
              </form>
            )}

            <div className="mt-6 flex items-center justify-center gap-1.5 text-[11px] text-[#77776F]">
              <ShieldCheck className="h-3.5 w-3.5 text-[#C5AD82]" />
              <span>Protected by Supabase Auth session verification</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
