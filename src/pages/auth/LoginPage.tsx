import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { Mail, Lock, AlertCircle, CheckCircle2, ArrowRight } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import {
  sendPasswordReset,
  signInWithEmail,
  signInWithGoogleAccount,
  ensureUserProfile,
} from '../../services/auth/authService';
import { isValidEmail } from '../../utils/validation';
import { usePostAuthRedirect } from '../../hooks/usePostAuthRedirect';
import { useLocale } from '../../context/LocaleContext';

export function LoginPage() {
  const { t } = useLocale();
  const { setPendingSignupRole, refreshProfile } = useAuth();
  const [mode, setMode] = useState<'login' | 'forgot'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  usePostAuthRedirect(false);

  const handleGoogleSignIn = async () => {
    setError('');
    setNotice('');
    setLoading(true);
    try {
      setPendingSignupRole('customer');
      const user = await signInWithGoogleAccount();
      await ensureUserProfile(user, { role: 'customer' });
      await refreshProfile();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Google sign-in failed.');
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setNotice('');

    if (!isValidEmail(email)) {
      setError('Please enter a valid email address.');
      return;
    }

    if (mode === 'forgot') {
      setLoading(true);
      try {
        await sendPasswordReset(email);
        setNotice('Password reset instructions have been sent to your email.');
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Unable to send reset link.');
      } finally {
        setLoading(false);
      }
      return;
    }

    if (password.length < 6) {
      setError('Password must be at least 6 characters.');
      return;
    }

    setLoading(true);
    try {
      await signInWithEmail(email, password);
      await refreshProfile();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Invalid email or password.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="max-w-[440px] mx-auto px-3.5 sm:px-6 pt-6 pb-10">
      <div className="bc-surface rounded-2xl p-6 sm:p-7 space-y-5">
        <div className="space-y-1">
          <h1 className="text-2xl font-bold text-[var(--bc-text-primary)]">
            {mode === 'forgot' ? t('Forgot Password') : t('Welcome Back')}
          </h1>
          <p className="text-xs text-[var(--bc-text-secondary)]">
            {mode === 'forgot'
              ? t('Enter your email to receive a password reset link.')
              : t('Sign in to continue to Kaarshud.')}
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-[var(--bc-text-secondary)] mb-1.5">
              {t('Email')}
            </label>
            <div className="relative">
              <Mail className="w-4 h-4 absolute left-3.5 top-3.5 text-[var(--bc-text-secondary)]" />
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="name@example.com"
                className="bc-input bc-input-icon"
              />
            </div>
          </div>

          {mode === 'login' && (
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="text-xs font-medium text-[var(--bc-text-secondary)]">
                  {t('Password')}
                </label>
                <button
                  type="button"
                  onClick={() => {
                    setMode('forgot');
                    setError('');
                    setNotice('');
                  }}
                  className="text-xs text-[#2684FF] hover:underline cursor-pointer"
                >
                  {t('Forgot Password')}
                </button>
              </div>
              <div className="relative">
                <Lock className="w-4 h-4 absolute left-3.5 top-3.5 text-[var(--bc-text-secondary)]" />
                <input
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder={t('Enter your password')}
                  className="bc-input bc-input-icon"
                />
              </div>
            </div>
          )}

          {error && (
            <div className="flex items-start gap-2.5 p-3 rounded-xl bg-[#EF5350]/10 border border-[#EF5350]/30 text-xs text-[#EF5350]">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{t(error)}</span>
            </div>
          )}

          {notice && (
            <div className="flex items-start gap-2.5 p-3 rounded-xl bg-[#00B96B]/10 border border-[#00B96B]/30 text-xs text-[#00B96B]">
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{t(notice)}</span>
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            aria-busy={loading}
            className="bc-btn-primary w-full inline-flex items-center justify-center gap-2 px-5 py-3 min-h-[44px] rounded-xl disabled:opacity-50 text-sm font-semibold cursor-pointer"
          >
            <span>
              {loading
                ? t('Please wait...')
                : mode === 'forgot'
                ? t('Send Reset Link')
                : t('Login')}
            </span>
            <ArrowRight className="w-4 h-4" />
          </button>

          {mode === 'forgot' && (
            <button
              type="button"
              onClick={() => {
                setMode('login');
                setError('');
                setNotice('');
              }}
              className="w-full text-center text-xs text-[var(--bc-text-secondary)] hover:text-[var(--bc-text-primary)] py-1.5 cursor-pointer"
            >
              {t('Back to Login')}
            </button>
          )}
        </form>

        {mode === 'login' && (
          <>
            <div className="relative flex items-center py-0.5">
              <div className="flex-1 border-t border-[var(--bc-border)]" />
              <span className="px-3 text-xs text-[var(--bc-text-secondary)]">{t('or')}</span>
              <div className="flex-1 border-t border-[var(--bc-border)]" />
            </div>

            <button
              type="button"
              onClick={handleGoogleSignIn}
              disabled={loading}
              className="bc-btn-secondary w-full flex items-center justify-center gap-3 px-4 py-3 min-h-[44px] rounded-xl text-sm font-semibold cursor-pointer"
            >
              <svg className="w-4 h-4" viewBox="0 0 24 24" aria-hidden="true">
                <path
                  fill="#4285F4"
                  d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17z"
                />
                <path
                  fill="#34A853"
                  d="M12 24c3.3 0 6.08-1.09 8.1-2.96l-3.88-3.05c-1.1.74-2.51 1.18-4.22 1.18-3.24 0-5.99-2.19-6.97-5.14H1.02v3.14C3.05 21.2 7.23 24 12 24z"
                />
                <path
                  fill="#FBBC05"
                  d="M5.03 14.03A7.22 7.22 0 0 1 4.65 12c0-.71.13-1.4.38-2.03V6.83H1.02A11.99 11.99 0 0 0 0 12c0 1.94.46 3.77 1.02 5.17l4.01-3.14z"
                />
                <path
                  fill="#EA4335"
                  d="M12 4.75c1.8 0 3.41.62 4.68 1.84l3.51-3.51C18.07 1.19 15.3 0 12 0 7.23 0 3.05 2.8 1.02 6.83l4.01 3.14c.98-2.95 3.73-5.22 6.97-5.22z"
                />
              </svg>
              <span>{t('Continue with Google')}</span>
            </button>

            <div className="pt-2 border-t border-[var(--bc-border)] text-center">
              <Link
                to="/register"
                className="text-xs font-medium text-[#2684FF] hover:underline"
              >
                {t('Create an Account')}
              </Link>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
