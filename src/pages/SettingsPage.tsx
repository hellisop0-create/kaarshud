import React, { useState } from 'react';
import { Bell, ChevronRight, KeyRound, LogOut, Moon, Sun } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useLocale } from '../context/LocaleContext';
import { useTheme } from '../context/ThemeContext';
import { requestPushPermissionAndToken, savePushToken } from '../services/notifications/notificationService';
import { sendPasswordReset } from '../services/auth/authService';
import { CustomSelect } from '../components/common/CustomSelect';

export function SettingsPage() {
  const { firebaseUser, signOut } = useAuth();
  const { language, setLanguage, t } = useLocale();
  const { theme, setTheme } = useTheme();
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');

  const enablePush = async () => {
    setError('');
    const result = await requestPushPermissionAndToken();
    if (result.token) {
      if (!firebaseUser?.uid) {
        setError('Please sign in before enabling browser notifications.');
        return;
      }
      try {
        await savePushToken(firebaseUser.uid, result.token);
        setNotice('Browser notifications are enabled.');
      } catch {
        setError('Permission was granted, but the push token could not be saved. Please try again.');
      }
    } else setError(result.reason || 'Notifications could not be enabled.');
  };

  const recoverAccount = async () => {
    if (!firebaseUser?.email) return;
    setError('');
    try {
      await sendPasswordReset(firebaseUser.email);
      setNotice(`Recovery email sent to ${firebaseUser.email}.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to send recovery email.');
    }
  };

  return (
    <div className="max-w-[820px] mx-auto px-3.5 sm:px-6 pt-5 pb-10 space-y-5">
      <div>
        <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#2684FF]">{t('Account')}</p>
        <h1 className="mt-1 text-2xl font-bold text-[var(--bc-text-primary)]">{t('Settings')}</h1>
        <p className="mt-1 text-sm text-[var(--bc-text-secondary)]">Control your experience, alerts, and account security in one place.</p>
      </div>

      <section className="bc-surface rounded-2xl p-4 sm:p-5 space-y-4">
        <h2 className="text-sm font-semibold text-[var(--bc-text-primary)]">Appearance & language</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="rounded-xl border border-[var(--bc-border)] p-3">
            <p className="text-xs font-medium text-[var(--bc-text-secondary)]">Theme</p>
            <div className="mt-2 flex gap-2">
              <button type="button" onClick={() => setTheme('light')} className={`flex-1 rounded-lg px-3 py-2 text-xs font-medium ${theme === 'light' ? 'bg-[#2684FF] text-white' : 'bc-btn-secondary'}`}><Sun className="inline w-4 h-4 mr-1" /> Light</button>
              <button type="button" onClick={() => setTheme('dark')} className={`flex-1 rounded-lg px-3 py-2 text-xs font-medium ${theme === 'dark' ? 'bg-[#2684FF] text-white' : 'bc-btn-secondary'}`}><Moon className="inline w-4 h-4 mr-1" /> Dark</button>
            </div>
          </div>
          <label className="rounded-xl border border-[var(--bc-border)] p-3">
            <span className="text-xs font-medium text-[var(--bc-text-secondary)]">Language</span>
            <select value={language} onChange={(e) => setLanguage(e.target.value as 'en' | 'fr')} className="hidden">
              <option value="en">English</option><option value="fr">Français</option>
            </select>
            <CustomSelect
              value={language}
              onChange={(value) => setLanguage(value as 'en' | 'fr')}
              options={[{ value: 'en', label: 'English' }, { value: 'fr', label: 'Français' }]}
              ariaLabel="Language"
              className="mt-2"
            />
          </label>
        </div>
      </section>

      <section className="bc-surface rounded-2xl p-4 sm:p-5 space-y-2">
        <h2 className="text-sm font-semibold text-[var(--bc-text-primary)]">Notifications</h2>
        <p className="text-xs text-[var(--bc-text-secondary)]">Get urgent alerts when a nearby client posts a matching job, receives your quote, or sends a message.</p>
        <button type="button" onClick={() => void enablePush()} className="bc-btn-secondary inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-medium"><Bell className="w-4 h-4 text-[#2684FF]" /> Enable browser alerts</button>
      </section>

      <section className="bc-surface rounded-2xl p-4 sm:p-5 space-y-3">
        <h2 className="text-sm font-semibold text-[var(--bc-text-primary)]">Help, policies & safety</h2>
        <p className="text-xs text-[var(--bc-text-secondary)]">Find support or review the rules that keep the marketplace safe.</p>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          <Link to="/support" className="bc-btn-primary inline-flex items-center justify-center rounded-xl px-4 py-2.5 text-xs font-semibold">Help & Support <ChevronRight className="ml-1 w-4 h-4" /></Link>
          <Link to="/report" className="bc-btn-secondary inline-flex items-center justify-center rounded-xl px-4 py-2.5 text-xs font-medium">Report a problem <ChevronRight className="ml-1 w-4 h-4" /></Link>
          <Link to="/terms" className="bc-btn-secondary inline-flex items-center justify-center rounded-xl px-4 py-2.5 text-xs font-medium">Terms & Conditions <ChevronRight className="ml-1 w-4 h-4" /></Link>
          <Link to="/privacy" className="bc-btn-secondary inline-flex items-center justify-center rounded-xl px-4 py-2.5 text-xs font-medium">Privacy Policy <ChevronRight className="ml-1 w-4 h-4" /></Link>
          <Link to="/refunds" className="bc-btn-secondary inline-flex items-center justify-center rounded-xl px-4 py-2.5 text-xs font-medium">Cancellation Policy <ChevronRight className="ml-1 w-4 h-4" /></Link>
        </div>
      </section>

      <section className="bc-surface rounded-2xl p-4 sm:p-5 space-y-2">
        <h2 className="text-sm font-semibold text-[var(--bc-text-primary)]">Account & security</h2>
        <p className="text-xs text-[var(--bc-text-secondary)]">Signed in as {firebaseUser?.email || 'your account'}.</p>
        <div className="grid gap-2 sm:grid-cols-2">
          <button type="button" onClick={() => void recoverAccount()} className="bc-btn-secondary inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-xs font-medium"><KeyRound className="w-4 h-4" /> Send recovery email</button>
          <Link to="/profile" className="bc-btn-secondary inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-xs font-medium">Edit personal details <ChevronRight className="w-4 h-4" /></Link>
        </div>
      </section>

      {notice && <p className="text-xs text-[#00B96B]">{notice}</p>}
      {error && <p className="text-xs text-[#EF5350]">{error}</p>}
      <button type="button" onClick={() => void signOut()} className="inline-flex items-center gap-2 rounded-xl bg-[#EF5350]/10 border border-[#EF5350]/30 px-4 py-2.5 text-xs font-semibold text-[#EF5350]"><LogOut className="w-4 h-4" /> Sign out</button>
    </div>
  );
}
