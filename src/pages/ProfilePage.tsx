import React, { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Bell,
  Upload,
  CheckCircle2,
  LayoutDashboard,
  ArrowRight,
  LocateFixed,
  Settings,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useMarketplace } from '../context/MarketplaceContext';
import { updateUserProfile } from '../services/auth/authService';
import { uploadFileToStorage } from '../services/firebase/storage';
import { FRENCH_CITY_PRESETS, SUPPORTED_COUNTRIES } from '../config/marketplace';
import { ResilientImage } from '../components/common/ResilientImage';
import { CustomSelect } from '../components/common/CustomSelect';
import { FrenchLocationSelect } from '../components/common/FrenchLocationSelect';
import { FrenchLocation } from '../utils/frenchLocations';
import { formatRelativeTime } from '../utils/formatters';
import { requestBrowserLocation } from '../utils/geolocation';
import { isValidFrenchPhoneNumber, isValidFrenchPostalCode } from '../utils/validation';
import { listCustomerJobs } from '../services/jobs/jobService';
import { JobRequest } from '../types/marketplace';
import { useLocale } from '../context/LocaleContext';

export function ProfilePage() {
  const { t } = useLocale();
  const { firebaseUser, userProfile, effectiveRole, refreshProfile } = useAuth();
  const { notifications, unreadNotificationsCount, markNotifRead } = useMarketplace();
  const navigate = useNavigate();

  const [fullName, setFullName] = useState(
    userProfile?.fullName || firebaseUser?.displayName || ''
  );
  const [phone, setPhone] = useState(userProfile?.phone || '');
  const [country, setCountry] = useState('France');
  const [location, setLocation] = useState(userProfile?.location || '');
  const [postcode, setPostcode] = useState(userProfile?.postcode || '');
  const [photoFile, setPhotoFile] = useState<File | null>(null);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const [detectingLoc, setDetectingLoc] = useState(false);
  const [postedJobs, setPostedJobs] = useState<JobRequest[]>([]);

  React.useEffect(() => {
    if (effectiveRole !== 'customer' || !firebaseUser?.uid) return;
    void listCustomerJobs(firebaseUser.uid).then(setPostedJobs).catch(() => setPostedJobs([]));
  }, [effectiveRole, firebaseUser?.uid]);

  const countryOptions = useMemo(
    () => SUPPORTED_COUNTRIES.map((c) => ({ label: c, value: c })),
    []
  );

  const handleUseCurrentLocation = async () => {
    setDetectingLoc(true);
    setError('');
    setNotice('');
    const res = await requestBrowserLocation();
    setDetectingLoc(false);
    if (res.ok) {
      setLocation(res.nearestCity.name);
      if (!postcode.trim()) setPostcode(res.nearestCity.postcodePrefix);
      setNotice(`Detected nearby city: ${res.nearestCity.name}. Save changes to update your profile.`);
    } else {
      setNotice(res.message);
    }
  };

  const handleCityInput = (val: string) => {
    setLocation(val);
    const match = FRENCH_CITY_PRESETS.find((c) => c.name.toLowerCase() === val.trim().toLowerCase());
    if (match && !postcode.trim()) {
      setPostcode(match.postcodePrefix);
    }
  };

  const handleSelectLocation = (selected: FrenchLocation) => {
    setLocation(selected.name);
    const preset = FRENCH_CITY_PRESETS.find((item) => item.name === selected.name);
    setPostcode(preset?.postcodePrefix || '');
  };
  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!firebaseUser) return;
    setError('');
    setNotice('');

    if (postcode.trim() && !isValidFrenchPostalCode(postcode)) {
      setError('French postal code must be 5 digits (e.g., 75001).');
      return;
    }

    if (phone.trim() && !isValidFrenchPhoneNumber(phone)) {
      setError('Please enter a valid French phone number (for example, +33 6 12 34 56 78).');
      return;
    }

    setSaving(true);
    try {
      let photoUrl = userProfile?.photoUrl;
      if (photoFile) {
        photoUrl = await uploadFileToStorage(`avatars/${firebaseUser.uid}`, photoFile);
      }
      await updateUserProfile(firebaseUser.uid, {
        fullName,
        phone,
        country,
        location,
        postcode,
        photoUrl,
      });
      await refreshProfile();
      setNotice('Profile saved successfully.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save profile.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="max-w-[760px] mx-auto px-3.5 sm:px-6 pt-4 pb-6 space-y-4">
      <div className="bc-surface rounded-2xl p-4 sm:p-5 flex items-center gap-3.5">
        <div className="w-14 h-14 rounded-full overflow-hidden border border-[var(--bc-border)] shrink-0">
          <ResilientImage
            src={userProfile?.photoUrl || firebaseUser?.photoURL || ''}
            alt={fullName || 'Account'}
            fallbackLabel={(fullName || 'BC').slice(0, 2)}
          />
        </div>
        <div className="min-w-0 flex-1">
          <h1 className="text-lg font-bold text-[var(--bc-text-primary)] truncate">
            {userProfile?.fullName || firebaseUser?.displayName}
          </h1>
          <p className="text-xs text-[var(--bc-text-secondary)] mt-0.5 capitalize truncate">
            {effectiveRole} · {firebaseUser?.email}
          </p>
        </div>
      </div>

      <Link
        to="/settings"
        className="bc-surface rounded-2xl p-4 flex items-center justify-between gap-3 hover:border-[#4D4F55] transition-colors"
      >
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-[#2684FF]/10 text-[#2684FF] flex items-center justify-center">
            <Settings className="w-5 h-5" />
          </div>
          <div>
            <p className="text-sm font-semibold text-[var(--bc-text-primary)]">Settings</p>
            <p className="text-xs text-[var(--bc-text-secondary)]">Alerts, appearance, language & account security</p>
          </div>
        </div>
        <ArrowRight className="w-4 h-4 text-[#2684FF]" />
      </Link>

      {effectiveRole === 'customer' && (
        <Link
          to="/customer"
          className="bc-surface rounded-2xl p-4 flex items-center justify-between gap-3 hover:border-[#4D4F55] transition-colors"
        >
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-[var(--bc-bg-elevated)] text-[#2684FF] flex items-center justify-center">
              <LayoutDashboard className="w-5 h-5" />
            </div>
            <div>
              <p className="text-sm font-semibold text-[var(--bc-text-primary)]">My Posted Jobs</p>
              <p className="text-xs text-[var(--bc-text-secondary)]">View jobs you posted</p>
            </div>
          </div>
          <ArrowRight className="w-4 h-4 text-[#2684FF]" />
        </Link>
      )}

      {effectiveRole !== 'professional' && effectiveRole !== 'admin' && (
        <section className="bc-surface rounded-2xl p-4 sm:p-5 space-y-3">
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-sm font-semibold text-[var(--bc-text-primary)]">My Posted Jobs</h2>
            <Link to="/customer" className="bc-btn-secondary rounded-lg px-3 py-1.5 text-xs font-semibold text-[#2684FF]">
              View My Posted Jobs
            </Link>
          </div>
          {postedJobs.length === 0 ? (
            <p className="text-xs text-[var(--bc-text-secondary)]">You have not posted any jobs yet.</p>
          ) : (
            <div className="divide-y divide-[var(--bc-border)]">
              {postedJobs.map((job) => (
                <div key={job.id} className="py-3 first:pt-0 last:pb-0 flex items-center justify-between gap-3">
                  <div className="min-w-0"><p className="text-sm font-medium truncate">{job.title}</p><p className="text-xs text-[var(--bc-text-secondary)]">{job.categoryName} · {job.status}</p></div>
                  <span className="text-xs text-[var(--bc-text-secondary)] shrink-0">{job.approximateLocation}</span>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      <Link
        to={
          effectiveRole === 'admin'
            ? '/admin'
            : effectiveRole === 'professional'
            ? '/professional'
            : '/customer'
        }
        className="bc-surface rounded-2xl p-4 flex items-center justify-between gap-3 hover:border-[#4D4F55] transition-colors"
      >
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-10 h-10 rounded-xl bg-[var(--bc-bg-elevated)] text-[#2684FF] flex items-center justify-center shrink-0">
            <LayoutDashboard className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <p className="text-sm font-semibold text-[var(--bc-text-primary)]">
              {effectiveRole === 'admin'
                ? 'Admin Management Console'
                : effectiveRole === 'professional'
                ? 'Professional Hub & Level Progress'
                : 'My Jobs, Quotes & Bookings'}
            </p>
            <p className="text-xs text-[var(--bc-text-secondary)] truncate">
              Open your {effectiveRole} dashboard
            </p>
          </div>
        </div>
        <ArrowRight className="w-4 h-4 text-[#2684FF] shrink-0" />
      </Link>

      {/* Notifications Center */}
      <section className="bc-surface rounded-2xl p-4 sm:p-5 space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Bell className="w-4 h-4 text-[#2684FF]" />
            <h2 className="text-sm font-semibold text-[var(--bc-text-primary)]">
              {t('Notifications')}
            </h2>
          </div>
          <span className="text-xs text-[var(--bc-text-secondary)] tabular-nums">
            {unreadNotificationsCount} {t('unread')}
          </span>
        </div>

        {notifications.length === 0 ? (
          <p className="text-xs text-[var(--bc-text-secondary)]">{t('No notifications yet.')}</p>
        ) : (
          <div className="divide-y divide-[var(--bc-border)] max-h-64 overflow-y-auto">
            {notifications.slice(0, 6).map((n) => (
              <button
                key={n.id}
                type="button"
                onClick={() => {
                  if (!n.read) void markNotifRead(n.id);
                  if (n.link) navigate(n.link);
                }}
                className={`w-full text-left py-2.5 px-2 rounded-lg transition-colors hover:bg-[var(--bc-bg-elevated)] cursor-pointer ${
                  !n.read ? 'bg-[#2684FF]/10' : ''
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-[var(--bc-text-primary)] truncate">
                    {n.title}
                  </span>
                  <span className="text-[11px] text-[var(--bc-text-secondary)] shrink-0">
                    {formatRelativeTime(n.createdAt)}
                  </span>
                </div>
                <p className="text-xs text-[var(--bc-text-secondary)] mt-0.5 line-clamp-2">
                  {n.body}
                </p>
              </button>
            ))}
          </div>
        )}
      </section>

      <form onSubmit={handleSave} className="bc-surface rounded-2xl p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-semibold text-[var(--bc-text-primary)]">{t('Account Settings')}</h2>
          <button
            type="button"
            onClick={handleUseCurrentLocation}
            disabled={detectingLoc}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#2684FF]/15 text-[#2684FF] text-xs font-medium hover:bg-[#2684FF]/25 cursor-pointer"
          >
            <LocateFixed className="w-3.5 h-3.5" />
            <span>{detectingLoc ? t('Detecting...') : t('Use my location')}</span>
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <div>
            <label className="block text-xs font-medium text-[var(--bc-text-secondary)] mb-1.5">
              {t('Full Name')}
            </label>
            <input
              type="text"
              required
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              className="bc-input"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[var(--bc-text-secondary)] mb-1.5">
              {t('Phone Number')}
            </label>
            <input
              type="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="+33 6 12 34 56 78"
              className="bc-input"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[var(--bc-text-secondary)] mb-1.5">
              {t('Country')}
            </label>
            <CustomSelect
              ariaLabel={t('Country')}
              value={country}
              onChange={setCountry}
              options={countryOptions}
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[var(--bc-text-secondary)] mb-1.5">
              {t('City (France)')}
            </label>
              <FrenchLocationSelect
              value={location}
              onChange={handleCityInput}
              onSelect={handleSelectLocation}
              ariaLabel={t('City (France)')}
              placeholder={t('e.g., Paris, Lyon, Marseille')}
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[var(--bc-text-secondary)] mb-1.5">
              {t('Postal Code (5 digits)')}
            </label>
            <input
              type="text"
              inputMode="numeric"
              maxLength={5}
              value={postcode}
              onChange={(e) => setPostcode(e.target.value.replace(/\D/g, '').slice(0, 5))}
              placeholder="75001"
              className="bc-input"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[var(--bc-text-secondary)] mb-1.5">
              {t('Update Avatar')}
            </label>
            <label className="bc-upload-zone">
              <Upload className="w-4 h-4 text-[#2684FF] shrink-0" />
              <span className="truncate">{photoFile ? photoFile.name : t('Choose image...')}</span>
              <input
                type="file"
                accept="image/*"
                onChange={(e) => setPhotoFile(e.target.files?.[0] || null)}
                className="hidden"
              />
            </label>
          </div>
        </div>

        {error && <p className="text-xs text-[#EF5350]">{t(error)}</p>}
        {notice && (
          <p className="inline-flex items-center gap-1.5 text-xs text-[#00B96B]">
            <CheckCircle2 className="w-4 h-4" />
            <span>{t(notice)}</span>
          </p>
        )}

        <div>
          <button
            type="submit"
            disabled={saving}
            aria-busy={saving}
            className="bc-btn-primary px-5 py-2.5 min-h-[44px] rounded-xl text-sm font-semibold cursor-pointer"
          >
            {saving ? t('Saving...') : t('Save Changes')}
          </button>
        </div>
      </form>

      <section>
        {effectiveRole === 'customer' && (
          <p className="text-xs text-[var(--bc-text-secondary)] pt-1">
            <Link to="/apply-pro" className="text-[#2684FF] hover:underline">
              {t('Want to work with us? Apply as a Professional')}
            </Link>
          </p>
        )}
      </section>
    </div>
  );
}
