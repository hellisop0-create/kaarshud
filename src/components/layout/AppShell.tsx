
import React, { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { BrandWordmark } from '../common/Logo';
import { MobileBottomNav } from '../navigation/MobileBottomNav';
import { FloatingChatButton } from '../navigation/FloatingChatButton';
import { DesktopChatDock } from '../chat/DesktopChatDock';
import { LoginRequiredModal } from '../modals/LoginRequiredModal';
import { useLocale } from '../../context/LocaleContext';
import { requestPushPermissionAndToken } from '../../services/notifications/notificationService';
import { savePushToken } from '../../services/notifications/notificationService';
import { useAuth } from '../../context/AuthContext';
import { Bell, X, ShieldAlert } from 'lucide-react';

const NOTIFICATION_PROMPT_KEY = 'kaarshud_notification_prompt_dismissed';

export function AppShell({
  children,
}: {
  children: React.ReactNode;
  hideFooter?: boolean;
}) {
  const { language, setLanguage, t } = useLocale();
  const { firebaseUser, userProfile, authReady, loadingProfile } = useAuth();
  const [open, setOpen] = useState(false);
  const [locationError, setLocationError] = useState('');
  const [showNotificationPrompt, setShowNotificationPrompt] = useState(false);
  const [notificationMessage, setNotificationMessage] = useState('');
  const [notificationPromptClosing, setNotificationPromptClosing] = useState(false);
  const [enablingNotifications, setEnablingNotifications] = useState(false);
  const [showClientPaymentWarning, setShowClientPaymentWarning] = useState(false);
  const [jobPostedToast, setJobPostedToast] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleJobPosted = () => {
      setJobPostedToast(true);
      window.setTimeout(() => setJobPostedToast(false), 3000);
    };
    window.addEventListener('kaarshud:job-posted', handleJobPosted);
    return () => window.removeEventListener('kaarshud:job-posted', handleJobPosted);
  }, []);

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (
        dropdownRef.current &&
        !dropdownRef.current.contains(event.target as Node)
      ) {
        setOpen(false);
      }
    }

    function handleEscape(event: KeyboardEvent) {
      if (event.key === 'Escape') setOpen(false);
    }

    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleEscape);

    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleEscape);
    };
  }, []);

  useEffect(() => {
    if (authReady && !loadingProfile && userProfile?.role === 'customer') {
      const timer = window.setTimeout(() => setShowClientPaymentWarning(true), 3500);
      return () => window.clearTimeout(timer);
    } else if (userProfile?.role !== 'customer') {
      setShowClientPaymentWarning(false);
    }
  }, [authReady, loadingProfile, userProfile?.role]);

  useEffect(() => {
    if (!('Notification' in window) || Notification.permission !== 'default') return;
    try {
      if (localStorage.getItem(NOTIFICATION_PROMPT_KEY) === 'true') return;
    } catch {
      // Continue if browser storage is unavailable.
    }
    const timer = window.setTimeout(() => setShowNotificationPrompt(true), 2500);
    return () => window.clearTimeout(timer);
  }, []);

  const dismissNotificationPrompt = () => {
    if (enablingNotifications) return;
    setNotificationPromptClosing(true);
    window.setTimeout(() => setShowNotificationPrompt(false), 220);
    try {
      localStorage.setItem(NOTIFICATION_PROMPT_KEY, 'true');
    } catch {
      // Ignore storage restrictions.
    }
  };

  const enableNotifications = async () => {
    if (enablingNotifications) return;
    setEnablingNotifications(true);
    const result = await requestPushPermissionAndToken();
    if (result.token && firebaseUser?.uid) {
      await savePushToken(firebaseUser.uid, result.token);
    }
    if (result.token || ('Notification' in window && Notification.permission === 'granted')) {
      try {
        localStorage.setItem(NOTIFICATION_PROMPT_KEY, 'true');
      } catch {
        // Ignore storage restrictions.
      }
      setNotificationPromptClosing(true);
      window.setTimeout(() => setShowNotificationPrompt(false), 220);
    } else {
      setNotificationMessage(result.reason || 'Notifications could not be enabled.');
      setEnablingNotifications(false);
    }
  };

  useEffect(() => {
    const handleLocationError = (event: Event) => {
      setLocationError((event as CustomEvent<string>).detail);
    };

    window.addEventListener('kaarshud:location-error', handleLocationError);
    return () => window.removeEventListener('kaarshud:location-error', handleLocationError);
  }, []);
  const languages = [
    { value: 'en', label: 'English' },
    { value: 'fr', label: 'Français' },
  ];

  const selectedLanguage =
    languages.find((item) => item.value === language) || languages[0];

  return (
    <div className="min-h-screen flex flex-col bc-app-bg text-[var(--bc-text-primary)]">
      <div className="w-full max-w-[1120px] mx-auto px-3.5 sm:px-6 pt-3 safe-top flex items-center justify-between">
        <Link
          to="/"
          aria-label={t('Kaarshud Home')}
          className="inline-flex items-center"
        >
          <BrandWordmark size="sm" />
        </Link>

        <div className="relative w-[145px]" ref={dropdownRef}>
          <button
            type="button"
            onClick={() => setOpen((previous) => !previous)}
            aria-haspopup="listbox"
            aria-expanded={open}
            className="bc-dropdown-trigger"
          >
            <span>{selectedLanguage.label}</span>

            <svg
              className={`bc-dropdown-chevron w-4 h-4 ${
                open ? 'rotate-180' : ''
              }`}
              viewBox="0 0 20 20"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.8"
            >
              <path d="m5 7.5 5 5 5-5" />
            </svg>
          </button>

          {open && (
            <div
              className="bc-dropdown-menu"
              role="listbox"
              aria-label="Select language"
            >
              {languages.map((item) => (
                <button
                  key={item.value}
                  type="button"
                  role="option"
                  aria-selected={language === item.value}
                  onClick={() => {
                    setLanguage(item.value as 'en' | 'fr');
                    setOpen(false);
                  }}
                  className="bc-dropdown-option"
                >
                  <span>{item.label}</span>

                  {language === item.value && (
                    <svg
                      className="w-4 h-4"
                      viewBox="0 0 20 20"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2"
                    >
                      <path d="m4 10 4 4 8-8" />
                    </svg>
                  )}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      <main className="flex-1 pb-24">{children}</main>
      <footer className="border-t border-[var(--bc-border)] px-4 py-6 text-xs text-[var(--bc-text-secondary)]"><div className="mx-auto flex max-w-[1120px] flex-wrap items-center justify-between gap-3"><span>© {new Date().getFullYear()} Kaarshud</span><nav aria-label="Legal and support links" className="flex flex-wrap gap-2"><Link className="rounded-lg border border-[var(--bc-border)] px-3 py-2 hover:border-[#2684FF] hover:text-[#2684FF]" to="/terms">Terms & Conditions</Link><Link className="rounded-lg border border-[var(--bc-border)] px-3 py-2 hover:border-[#2684FF] hover:text-[#2684FF]" to="/privacy">Privacy Policy</Link><Link className="rounded-lg border border-[var(--bc-border)] px-3 py-2 hover:border-[#2684FF] hover:text-[#2684FF]" to="/refunds">Cancellation Policy</Link><Link className="rounded-lg border border-[var(--bc-border)] px-3 py-2 hover:border-[#2684FF] hover:text-[#2684FF]" to="/report">Report a Problem</Link><Link className="rounded-lg bg-[#2684FF] px-3 py-2 font-semibold text-white hover:bg-[#1769d2]" to="/support">Help & Support</Link></nav></div></footer>

      <FloatingChatButton />
      <MobileBottomNav />
      <DesktopChatDock />
      {locationError && (
        <div
          className="fixed inset-0 z-[100] flex items-center justify-center bg-black/60 backdrop-blur-sm p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="location-error-title"
          onClick={() => setLocationError('')}
        >
          <div
            className="w-full max-w-sm rounded-2xl border border-[var(--bc-border)] bg-[var(--bc-bg-card)] p-6 shadow-2xl"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-full bg-red-500/10 text-[var(--bc-error)]">
              <span className="text-xl font-bold" aria-hidden="true">!</span>
            </div>
            <h2 id="location-error-title" className="text-lg font-bold text-[var(--bc-text-primary)]">
              Location unavailable
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-[var(--bc-text-secondary)]">{locationError}</p>
            <button
              type="button"
              onClick={() => setLocationError('')}
              className="mt-5 w-full rounded-xl bg-[var(--bc-cta-bg)] px-4 py-3 text-sm font-semibold text-[var(--bc-cta-text)]"
            >
              OK
            </button>
          </div>
        </div>
      )}
      <LoginRequiredModal />
      {jobPostedToast && <div role="status" aria-live="polite" className="fixed right-4 top-5 z-[120] rounded-xl border border-[#00B96B]/40 bg-[#00B96B] px-4 py-3 text-sm font-semibold text-white shadow-2xl">Job posted successfully!</div>}
      {showClientPaymentWarning && (
        <div
          className="fixed inset-0 z-[110] flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-labelledby="client-payment-warning-title"
        >
          <div className="w-full max-w-md rounded-2xl border border-[#D99B26]/40 bg-[var(--bc-bg-card)] p-6 shadow-2xl">
            <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-[#D99B26]/15 text-[#D99B26]">
              <ShieldAlert className="h-6 w-6" aria-hidden="true" />
            </div>
            <h2 id="client-payment-warning-title" className="text-lg font-bold text-[var(--bc-text-primary)]">Important safety warning</h2>
            <p className="mt-2 text-sm leading-relaxed text-[var(--bc-text-secondary)]">
              Never pay first to the worker. Get your work done, then pay.
            </p>
            <button
              type="button"
              onClick={() => setShowClientPaymentWarning(false)}
              className="mt-5 w-full rounded-xl bg-[var(--bc-cta-bg)] px-4 py-3 text-sm font-semibold text-[var(--bc-cta-text)]"
            >
              I understand
            </button>
          </div>
        </div>
      )}
      {showNotificationPrompt && (
        <div className={`fixed bottom-24 right-4 z-50 w-[min(360px,calc(100vw-2rem))] bc-surface rounded-2xl border border-[var(--bc-border)] p-4 shadow-2xl transition-all duration-200 ease-out ${notificationPromptClosing ? 'translate-y-3 opacity-0' : 'translate-y-0 opacity-100'}`}>
          <button
            type="button"
            onClick={dismissNotificationPrompt}
            disabled={enablingNotifications}
            aria-label="Cancel notification prompt"
            className="absolute right-3 top-3 rounded-lg p-1 text-[var(--bc-text-secondary)] hover:bg-[var(--bc-bg-elevated)] disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
          <div className="flex gap-3 pr-5">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#2684FF]/15 text-[#2684FF]">
              <Bell className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-sm font-semibold text-[var(--bc-text-primary)]">Stay connected</h2>
              <p className="mt-1 text-xs leading-relaxed text-[var(--bc-text-secondary)]">
                Get alerts when a client posts a matching job, sends a quote update, or messages you.
              </p>
            </div>
          </div>
          {notificationMessage && <p className="mt-3 text-xs text-[var(--bc-text-secondary)]">{notificationMessage}</p>}
          <div className="mt-4 flex gap-2">
            <button type="button" disabled={enablingNotifications} onClick={() => void enableNotifications()} className="bc-btn-primary flex-1 rounded-xl px-3 py-2.5 text-xs font-semibold disabled:opacity-70 disabled:cursor-wait cursor-pointer">{enablingNotifications ? 'Enabling…' : 'Enable'}</button>
            <button type="button" disabled={enablingNotifications} onClick={dismissNotificationPrompt} className="bc-btn-secondary flex-1 rounded-xl px-3 py-2.5 text-xs font-semibold disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer">Cancel</button>
          </div>
        </div>
      )}
    </div>
  );
}
