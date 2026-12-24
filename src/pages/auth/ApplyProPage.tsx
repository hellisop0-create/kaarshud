import React, { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Mail,
  Lock,
  User as UserIcon,
  Phone,
  Upload,
  CheckCircle2,
  AlertCircle,
  ArrowRight,
  LocateFixed,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useMarketplace } from '../../context/MarketplaceContext';
import {
  registerWithEmail,
  signInWithGoogleAccount,
  ensureUserProfile,
} from '../../services/auth/authService';
import { submitProfessionalApplication } from '../../services/professionals/professionalService';
import { uploadFileToStorage } from '../../services/firebase/storage';
import { FRENCH_CITY_PRESETS, SUPPORTED_COUNTRIES } from '../../config/marketplace';
import { ApplicationReviewModal } from '../../components/modals/ApplicationReviewModal';
import { CustomSelect } from '../../components/common/CustomSelect';
import { FrenchLocationSelect } from '../../components/common/FrenchLocationSelect';
import { FrenchLocation } from '../../utils/frenchLocations';
import { requestBrowserLocation, resolveCityCoordinates } from '../../utils/geolocation';
import { isValidEmail, isValidFrenchPhoneNumber, isValidFrenchPostalCode } from '../../utils/validation';
import { useLocale } from '../../context/LocaleContext';

export function ApplyProPage() {
  const { t } = useLocale();
  const { firebaseUser, userProfile, professionalProfile, setPendingSignupRole, refreshProfile } =
    useAuth();
  const { categories } = useMarketplace();
  const navigate = useNavigate();

  const activeCategories = categories.filter((c) => c.active);

  const [fullName, setFullName] = useState(userProfile?.fullName || firebaseUser?.displayName || '');
  const [email, setEmail] = useState(firebaseUser?.email || '');
  const [phone, setPhone] = useState(userProfile?.phone || '');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [photoFile, setPhotoFile] = useState<File | null>(null);

  const [categoryId, setCategoryId] = useState(activeCategories[0]?.id || 'plumbing');
  const [skillsText, setSkillsText] = useState('');
  const [experienceYears, setExperienceYears] = useState('3');
  const [country, setCountry] = useState<string>('France');
  const [city, setCity] = useState('');
  const [postcode, setPostcode] = useState('');
  const [coords, setCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [serviceAreasText, setServiceAreasText] = useState('');
  const [bio, setBio] = useState('');
  const [qualificationsText, setQualificationsText] = useState('');
  const [certFiles, setCertFiles] = useState<FileList | null>(null);
  const [insuranceFile, setInsuranceFile] = useState<File | null>(null);

  const [detectingLoc, setDetectingLoc] = useState(false);
  const [locHint, setLocHint] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [showReviewModal, setShowReviewModal] = useState(false);

  const categoryOptions = useMemo(
    () => activeCategories.map((cat) => ({ label: cat.name, value: cat.id })),
    [activeCategories]
  );

  const countryOptions = useMemo(
    () => SUPPORTED_COUNTRIES.map((c) => ({ label: c, value: c })),
    []
  );

  useEffect(() => {
    if (firebaseUser) {
      if (!fullName && (userProfile?.fullName || firebaseUser.displayName)) {
        setFullName(userProfile?.fullName || firebaseUser.displayName || '');
      }
      if (!email && firebaseUser.email) setEmail(firebaseUser.email);
      if (!phone && userProfile?.phone) setPhone(userProfile.phone);
    }
  }, [firebaseUser, userProfile, fullName, email, phone]);

  useEffect(() => {
    if (professionalProfile && !showReviewModal) {
      navigate('/professional', { replace: true });
    }
  }, [professionalProfile, showReviewModal, navigate]);

  const handleUseCurrentLocation = async () => {
    setDetectingLoc(true);
    setLocHint('');
    const result = await requestBrowserLocation();
    setDetectingLoc(false);
    if (result.ok) {
      setCoords({ lat: result.lat, lng: result.lng });
      if (!city.trim()) setCity(result.nearestCity.name);
      if (!postcode.trim()) setPostcode(result.nearestCity.postcodePrefix);
      setLocHint(`Detected coordinates near ${result.nearestCity.name} (${result.lat}, ${result.lng}).`);
    } else {
      setLocHint(result.message);
    }
  };

  const handleSelectCity = (location: FrenchLocation) => {
    setCity(location.name);
    setCoords({ lat: location.lat, lng: location.lng });
    const preset = FRENCH_CITY_PRESETS.find((item) => item.name === location.name);
    setPostcode(preset?.postcodePrefix || '');
    if (!serviceAreasText.trim()) setServiceAreasText(location.name);
  };
  const handleGoogleContinue = async () => {
    setError('');
    setLoading(true);
    try {
      setPendingSignupRole('professional');
      const user = await signInWithGoogleAccount();
      await ensureUserProfile(user, { role: 'professional', country: 'France' });
      await refreshProfile();
      setNotice('Google account connected. Complete your credentials below and submit.');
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

    if (fullName.trim().length < 2) {
      setError('Please enter your full name.');
      return;
    }

    if (!isValidFrenchPhoneNumber(phone)) {
      setError('Please enter a valid French phone number (for example, +33 6 12 34 56 78).');
      return;
    }
    if (!firebaseUser) {
      if (!isValidEmail(email)) {
        setError('Please enter a valid email address.');
        return;
      }
      if (password.length < 6) {
        setError('Password must be at least 6 characters.');
        return;
      }
      if (password !== confirmPassword) {
        setError('Passwords do not match.');
        return;
      }
    }
    if (city.trim().length < 2) {
      setError('Please select or enter your French city or service area.');
      return;
    }
    if (!isValidFrenchPostalCode(postcode)) {
      setError('Please enter a valid 5-digit French postal code (e.g., 75001).');
      return;
    }

    setLoading(true);
    try {
      let activeUser = firebaseUser;
      if (!activeUser) {
        setPendingSignupRole('professional');
        activeUser = await registerWithEmail({
          email,
          password,
          fullName,
          phone,
          location: city.trim(),
          country,
          postcode: postcode.trim(),
          role: 'professional',
        });

        if (!activeUser.emailVerified) {
          setNotice(
            'Account created! Please verify your email via the link sent to your inbox, then sign in to finalize your professional application, or click Continue with Google.'
          );
          setLoading(false);
          return;
        }
      }

      if (!activeUser.emailVerified) {
        setError('Please verify your email before submitting your worker application.');
        return;
      }
      await activeUser.getIdToken(true);

      let photoUrl = userProfile?.photoUrl || activeUser.photoURL || '';
      if (photoFile) {
        photoUrl = await uploadFileToStorage(`avatars/${activeUser.uid}`, photoFile);
      }

      const uploadedCerts: string[] = [];
      if (certFiles) {
        for (const file of Array.from(certFiles).slice(0, 5)) {
          const url = await uploadFileToStorage(`credentials/${activeUser.uid}`, file);
          uploadedCerts.push(url);
        }
      }
      let insuranceUrl = '';
      if (insuranceFile) {
        insuranceUrl = await uploadFileToStorage(`credentials/${activeUser.uid}`, insuranceFile);
      }

      const selectedCat =
        activeCategories.find((c) => c.id === categoryId) || activeCategories[0];
      const resolved = coords || resolveCityCoordinates(city, postcode) || FRENCH_CITY_PRESETS[0];

      const areas = serviceAreasText
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);

      await submitProfessionalApplication({
        userId: activeUser.uid,
        fullName: fullName.trim(),
        photoUrl,
        categoryId: selectedCat?.id || 'plumbing',
        categoryName: selectedCat?.name || 'Plumbing',
        skills: skillsText
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean),
        experienceYears: Number(experienceYears) || 1,
        bio: bio.trim(),
        serviceArea: city.trim(),
        country,
        postcode: postcode.trim(),
        lat: resolved.lat,
        lng: resolved.lng,
        serviceAreas: areas.length > 0 ? areas : [city.trim()],
        qualifications: qualificationsText
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean),
        certificates: uploadedCerts,
        insuranceDocUrl: insuranceUrl,
      });

      await refreshProfile();
      setShowReviewModal(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to submit application.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="max-w-[680px] mx-auto px-3.5 sm:px-6 pt-4 pb-10">
      <div className="bc-surface rounded-2xl p-5 sm:p-7 space-y-5">
        <div className="space-y-1">
          <h1 className="text-2xl font-bold text-[var(--bc-text-primary)]">
            {t('Apply as a Professional')}
          </h1>
          <p className="text-xs text-[var(--bc-text-secondary)]">
            {t('Submit your trade details and credentials in France. All new profiles start at Level 0 and require admin verification before receiving jobs.')}
          </p>
        </div>

        {!firebaseUser && (
          <button
            type="button"
            onClick={handleGoogleContinue}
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
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-[var(--bc-text-secondary)] mb-1.5">
                {t('Full Name')}
              </label>
              <div className="relative">
                <UserIcon className="w-4 h-4 absolute left-3.5 top-3.5 text-[var(--bc-text-secondary)]" />
                <input
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Luc Moreau"
                  className="bc-input bc-input-icon"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-[var(--bc-text-secondary)] mb-1.5">
                {t('Phone Number')}
              </label>
              <div className="relative">
                <Phone className="w-4 h-4 absolute left-3.5 top-3.5 text-[var(--bc-text-secondary)]" />
                <input
                  type="tel"
                  required
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="+33 6 12 34 56 78"
                  className="bc-input bc-input-icon"
                />
              </div>
            </div>
          </div>

          {!firebaseUser && (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="sm:col-span-3">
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

              <div>
                <label className="block text-xs font-medium text-[var(--bc-text-secondary)] mb-1.5">
                  {t('Password')}
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 absolute left-3.5 top-3.5 text-[var(--bc-text-secondary)]" />
                  <input
                    type="password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder={t('Min 6 chars')}
                    className="bc-input bc-input-icon"
                  />
                </div>
              </div>

              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-[var(--bc-text-secondary)] mb-1.5">
                  {t('Confirm Password')}
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 absolute left-3.5 top-3.5 text-[var(--bc-text-secondary)]" />
                  <input
                    type="password"
                    required
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Repeat password"
                    className="bc-input bc-input-icon"
                  />
                </div>
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-medium text-[var(--bc-text-secondary)] mb-1.5">
                Service Category
              </label>
              <CustomSelect
                ariaLabel="Service Category"
                value={categoryId}
                onChange={setCategoryId}
                options={categoryOptions}
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[var(--bc-text-secondary)] mb-1.5">
                Experience (Years)
              </label>
              <input
                type="number"
                min="0"
                max="60"
                required
                value={experienceYears}
                onChange={(e) => setExperienceYears(e.target.value)}
                className="bc-input"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[var(--bc-text-secondary)] mb-1.5">
                Profile Photo
              </label>
              <label className="bc-upload-zone">
                <Upload className="w-4 h-4 text-[#2684FF] shrink-0" />
                <span className="truncate">{photoFile ? photoFile.name : 'Choose photo...'}</span>
                <input
                  type="file"
                  accept="image/*"
                  onChange={(e) => setPhotoFile(e.target.files?.[0] || null)}
                  className="hidden"
                />
              </label>
            </div>
          </div>

          {/* France Location Section with Optional Geolocation */}
          <div className="p-4 rounded-xl bg-[var(--bc-bg-secondary)] border border-[var(--bc-border)] space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-semibold text-[var(--bc-text-primary)]">
                {t('Base Location (France)')}
              </span>
              <button
                type="button"
                onClick={handleUseCurrentLocation}
                disabled={detectingLoc}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#2684FF]/15 text-[#2684FF] text-xs font-medium hover:bg-[#2684FF]/25 cursor-pointer"
              >
                <LocateFixed className="w-3.5 h-3.5" />
                <span>{detectingLoc ? t('Detecting...') : t('Use my current location')}</span>
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-medium text-[var(--bc-text-secondary)] mb-1">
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
                <label className="block text-xs font-medium text-[var(--bc-text-secondary)] mb-1">
                  {t('City')}
                </label>
              <FrenchLocationSelect
                  value={city}
                  onChange={(value) => { setCity(value); setCoords(null); }}
                  onSelect={handleSelectCity}
                  ariaLabel={t('City')}
                  placeholder={t('e.g., Paris, Lyon')}
                  required
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[var(--bc-text-secondary)] mb-1">
                  {t('Postal Code (5 digits)')}
                </label>
                <input
                  type="text"
                  required
                  inputMode="numeric"
                  maxLength={5}
                  value={postcode}
                  onChange={(e) => setPostcode(e.target.value.replace(/\D/g, '').slice(0, 5))}
                  placeholder="75001"
                  className="bc-input"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-[var(--bc-text-secondary)] mb-1">
                {t('Service Areas (French cities / departments, comma-separated)')}
              </label>
              <input
                type="text"
                value={serviceAreasText}
                onChange={(e) => setServiceAreasText(e.target.value)}
                placeholder={t('Paris, Boulogne-Billancourt, Hauts-de-Seine (92)')}
                className="bc-input"
              />
            </div>

            {locHint && <p className="text-xs text-[var(--bc-text-secondary)]">{locHint}</p>}
          </div>

          <div>
            <label className="block text-xs font-medium text-[var(--bc-text-secondary)] mb-1.5">
              {t('Skills (comma-separated)')}
            </label>
            <input
              type="text"
              value={skillsText}
              onChange={(e) => setSkillsText(e.target.value)}
              placeholder={t('Pipe repair, Leak detection, Boiler installation')}
              className="bc-input"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-[var(--bc-text-secondary)] mb-1.5">
              {t('Qualifications & Certifications (comma-separated)')}
            </label>
            <input
              type="text"
              value={qualificationsText}
              onChange={(e) => setQualificationsText(e.target.value)}
              placeholder={t('CAP Installateur Sanitaire, RGE Qualibat')}
              className="bc-input"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-[var(--bc-text-secondary)] mb-1.5">
              {t('Short Bio')}
            </label>
            <textarea
              rows={3}
              value={bio}
              onChange={(e) => setBio(e.target.value)}
              placeholder={t('Describe your trade background and work standards...')}
              className="bc-input min-h-[92px]"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-[var(--bc-text-secondary)] mb-1.5">
                {t('Certificates & Qualifications (PDF or Image)')}
              </label>
              <label className="bc-upload-zone">
                <Upload className="w-4 h-4 text-[#2684FF] shrink-0" />
                <span className="truncate">
                  {certFiles && certFiles.length > 0
                    ? `${certFiles.length} file(s) selected`
                    : 'Upload certificates...'}
                </span>
                <input
                  type="file"
                  multiple
                  accept="image/*,.pdf"
                  onChange={(e) => setCertFiles(e.target.files)}
                  className="hidden"
                />
              </label>
            </div>

            <div>
              <label className="block text-xs font-medium text-[var(--bc-text-secondary)] mb-1.5">
                Insurance Document (Optional)
              </label>
              <label className="bc-upload-zone">
                <Upload className="w-4 h-4 text-[#2684FF] shrink-0" />
                <span className="truncate">
                  {insuranceFile ? insuranceFile.name : 'Upload policy...'}
                </span>
                <input
                  type="file"
                  accept="image/*,.pdf"
                  onChange={(e) => setInsuranceFile(e.target.files?.[0] || null)}
                  className="hidden"
                />
              </label>
            </div>
          </div>

          {error && (
            <div className="flex items-start gap-2.5 p-3 rounded-xl bg-[#EF5350]/10 border border-[#EF5350]/30 text-xs text-[#EF5350]">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {notice && (
            <div className="flex items-start gap-2.5 p-3 rounded-xl bg-[#00B96B]/10 border border-[#00B96B]/30 text-xs text-[#00B96B]">
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{notice}</span>
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            aria-busy={loading}
            className="bc-btn-primary w-full inline-flex items-center justify-center gap-2 px-5 py-3 min-h-[44px] rounded-xl disabled:opacity-50 text-sm font-semibold cursor-pointer"
          >
            <span>{loading ? 'Submitting application...' : 'Submit Professional Application'}</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </form>

        <div className="pt-2 border-t border-[var(--bc-border)] text-center text-xs text-[var(--bc-text-secondary)]">
          Looking for home services instead?{' '}
          <Link to="/register" className="text-[#2684FF] hover:underline font-medium">
            Create a customer account
          </Link>
        </div>
      </div>

      <ApplicationReviewModal
        open={showReviewModal}
        onContinue={() => {
          setShowReviewModal(false);
          navigate('/professional', { replace: true });
        }}
      />
    </div>
  );
}
