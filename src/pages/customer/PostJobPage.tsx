import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Upload,
  Lock,
  CheckCircle2,
  AlertCircle,
  ArrowLeft,
  LocateFixed,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useMarketplace } from '../../context/MarketplaceContext';
import { createJobRequest } from '../../services/jobs/jobService';
import { uploadFileToStorage } from '../../services/firebase/storage';
import { createNotification } from '../../services/notifications/notificationService';
import { FRENCH_CITY_PRESETS, SUPPORTED_COUNTRIES } from '../../config/marketplace';
import { CustomSelect } from '../../components/common/CustomSelect';
import { FrenchLocationSelect } from '../../components/common/FrenchLocationSelect';
import { FrenchLocation } from '../../utils/frenchLocations';
import { requestBrowserLocation, resolveCityCoordinates } from '../../utils/geolocation';
import { isValidFrenchPostalCode, VALIDATION_LIMITS } from '../../utils/validation';
import { useLocale } from '../../context/LocaleContext';

export function PostJobPage() {
  const { t } = useLocale();
  const { firebaseUser, userProfile } = useAuth();
  const { categories, settings } = useMarketplace();
  const navigate = useNavigate();

  const activeCategories = categories.filter((c) => c.active);

  const [title, setTitle] = useState('');
  const [categoryId, setCategoryId] = useState(activeCategories[0]?.id || 'plumbing');
  const [description, setDescription] = useState('');
  const [requirements, setRequirements] = useState('');
  const [country, setCountry] = useState('France');
  const [city, setCity] = useState(userProfile?.location || '');
  const [postcode, setPostcode] = useState(userProfile?.postcode || '');
  const [coords, setCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [exactAddress, setExactAddress] = useState('');
  const [preferredDate, setPreferredDate] = useState('');
  const [matchingRadiusKm, setMatchingRadiusKm] = useState(
    settings.defaultMatchingRadiusKm || 3
  );
  const [photos, setPhotos] = useState<FileList | null>(null);
  const [previews, setPreviews] = useState<string[]>([]);

  const [detectingLoc, setDetectingLoc] = useState(false);
  const [locHint, setLocHint] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const categoryOptions = useMemo(
    () => activeCategories.map((cat) => ({ label: cat.name, value: cat.id })),
    [activeCategories]
  );

  const countryOptions = useMemo(
    () => SUPPORTED_COUNTRIES.map((c) => ({ label: c, value: c })),
    []
  );

  const radiusOptions = useMemo(
    () =>
      [1, 2, 3, 4, 5]
        .filter((r) => r <= (settings.maxMatchingRadiusKm || 5))
        .map((r) => ({ label: `Within ${r} km`, value: String(r) })),
    [settings.maxMatchingRadiusKm]
  );

  useEffect(() => {
    if (!photos || photos.length === 0) {
      setPreviews([]);
      return;
    }
    const urls = Array.from(photos)
      .slice(0, VALIDATION_LIMITS.maxJobPhotos)
      .map((f) => URL.createObjectURL(f));
    setPreviews(urls);
    return () => {
      urls.forEach((u) => URL.revokeObjectURL(u));
    };
  }, [photos]);

  const handleUseCurrentLocation = async () => {
    setDetectingLoc(true);
    setLocHint('');
    const result = await requestBrowserLocation();
    setDetectingLoc(false);
    if (result.ok) {
      setCoords({ lat: result.lat, lng: result.lng });
      if (!city.trim()) setCity(result.nearestCity.name);
      if (!postcode.trim()) setPostcode(result.nearestCity.postcodePrefix);
      setLocHint(`Detected coordinates near ${result.nearestCity.name}.`);
    } else {
      setLocHint(result.message);
    }
  };

  const handleCityInput = (val: string) => {
    setCity(val);
    setCoords(null);
    const match = FRENCH_CITY_PRESETS.find((c) => c.name.toLowerCase() === val.trim().toLowerCase());
    if (match) {
      if (!postcode.trim()) setPostcode(match.postcodePrefix);
      setCoords({ lat: match.lat, lng: match.lng });
    }
  };

  const handleSelectLocation = (location: FrenchLocation) => {
    setCity(location.name);
    setCoords({ lat: location.lat, lng: location.lng });
    const preset = FRENCH_CITY_PRESETS.find((item) => item.name === location.name);
    if (city.trim().toLocaleLowerCase('fr') !== location.name.toLocaleLowerCase('fr')) {
      setPostcode(preset?.postcodePrefix || '');
    }
  };
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!firebaseUser) {
      navigate('/login');
      return;
    }

    if (title.trim().length < VALIDATION_LIMITS.jobTitleMin) {
      setError('Job title must be at least 4 characters.');
      return;
    }
    if (description.trim().length < VALIDATION_LIMITS.jobDescriptionMin) {
      setError('Please enter a detailed job description (at least 10 characters).');
      return;
    }
    if (city.trim().length < 2) {
      setError('Please enter your French city or district.');
      return;
    }
    if (!isValidFrenchPostalCode(postcode)) {
      setError('Please enter a valid 5-digit French postal code (e.g., 75001).');
      return;
    }
    if (exactAddress.trim().length < VALIDATION_LIMITS.exactAddressMin) {
      setError('Please enter the exact service street address (kept private until booking).');
      return;
    }

    setSubmitting(true);
    setError('');
    try {
      const selectedCategory =
        activeCategories.find((c) => c.id === categoryId) || activeCategories[0];
      const resolved = coords || resolveCityCoordinates(city, postcode) || FRENCH_CITY_PRESETS[0];

      const tempJobKey = `job_${Date.now()}`;
      const uploadedPhotos: string[] = [];
      if (photos && photos.length > 0) {
        for (const file of Array.from(photos).slice(0, VALIDATION_LIMITS.maxJobPhotos)) {
          const url = await uploadFileToStorage(
            `jobs/${firebaseUser.uid}/${tempJobKey}`,
            file
          );
          uploadedPhotos.push(url);
        }
      }

      const jobId = await createJobRequest({
        customerId: firebaseUser.uid,
        customerName: userProfile?.fullName || firebaseUser.displayName || 'Customer',
        customerPhoto: userProfile?.photoUrl || firebaseUser.photoURL || '',
        title: title.trim(),
        categoryId: selectedCategory?.id || 'plumbing',
        categoryName: selectedCategory?.name || 'Plumbing',
        description: description.trim(),
        requirements: requirements.trim(),
        photos: uploadedPhotos,
        approximateLocation: city.trim(),
        country,
        exactAddress: exactAddress.trim(),
        postcode: postcode.trim(),
        lat: resolved.lat,
        lng: resolved.lng,
        preferredDate,
        matchingRadiusKm: Math.min(
          settings.maxMatchingRadiusKm || 5,
          Math.max(1, matchingRadiusKm)
        ),
      });

      await createNotification({
        userId: firebaseUser.uid,
        type: 'job_posted',
        title: 'Job Request Published',
        body: `"${title.trim()}" is live for approved ${selectedCategory?.name || 'trade'} pros within ${matchingRadiusKm} km.`,
        link: '/customer',
      });

      if (jobId) {
        window.dispatchEvent(new CustomEvent('kaarshud:job-posted'));
        navigate('/customer');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to post job request.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="max-w-[820px] mx-auto px-3.5 sm:px-6 pt-4 pb-8 space-y-5">
      <button
        type="button"
        onClick={() => navigate(-1)}
        className="inline-flex items-center gap-1.5 min-h-[36px] text-sm text-[var(--bc-text-secondary)] hover:text-[var(--bc-text-primary)] cursor-pointer"
      >
        <ArrowLeft className="w-4 h-4" />
        <span>{t('Back')}</span>
      </button>

      <div className="space-y-1.5">
        <h1 className="text-2xl font-bold text-[var(--bc-text-primary)]">
          {t('Post a Home Service Job')}
        </h1>
        <p className="text-sm text-[var(--bc-text-secondary)]">
          {t('Find approved professionals within')} {settings.defaultMatchingRadiusKm}–
          {settings.maxMatchingRadiusKm} {t('km for your service request.')}
        </p>
      </div>

      <form
        onSubmit={handleSubmit}
        className="bc-surface rounded-2xl p-5 sm:p-7 space-y-5"
      >
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="sm:col-span-2">
            <label className="block text-xs font-medium text-[var(--bc-text-secondary)] mb-1.5">
              {t('Job Title')}
            </label>
            <input
              type="text"
              required
              maxLength={VALIDATION_LIMITS.jobTitleMax}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder={t('e.g., Replace leaking kitchen sink mixer and shutoff valve')}
              className="bc-input"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-[var(--bc-text-secondary)] mb-1.5">
              {t('Service Category')}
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
              {t('Preferred Service Date')}
            </label>
            <input
              type="date"
              value={preferredDate}
              onChange={(e) => setPreferredDate(e.target.value)}
              className="bc-input"
            />
          </div>
        </div>

        <div>
          <label className="block text-xs font-medium text-[var(--bc-text-secondary)] mb-1.5">
            {t('Detailed Description')}
          </label>
          <textarea
            rows={4}
            required
            maxLength={VALIDATION_LIMITS.jobDescriptionMax}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder={t('Describe the issue, measurements, fixtures involved, and current condition...')}
            className="bc-input min-h-[112px]"
          />
        </div>

        {/* France Location Section */}
        <div className="p-4 rounded-xl bg-[var(--bc-bg-secondary)] border border-[var(--bc-border)] space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-semibold text-[var(--bc-text-primary)]">
              {t('Service Location (France)')}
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

          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3.5">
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
                onChange={handleCityInput}
                onSelect={handleSelectLocation}
                ariaLabel={t('City')}
                placeholder={t('Paris, Lyon...')}
                required
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[var(--bc-text-secondary)] mb-1">
                {t('Postal Code')}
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

            <div>
              <label className="block text-xs font-medium text-[var(--bc-text-secondary)] mb-1">
                {t('Radius (km)')}
              </label>
              <CustomSelect
                ariaLabel={t('Radius (km)')}
                value={String(matchingRadiusKm)}
                onChange={(val) => setMatchingRadiusKm(Number(val))}
                options={radiusOptions}
              />
            </div>
          </div>

          {locHint && <p className="text-xs text-[var(--bc-text-secondary)]">{locHint}</p>}
        </div>

        <div>
          <label className="block text-xs font-medium text-[var(--bc-text-secondary)] mb-1.5">
            <span className="inline-flex items-center gap-1.5">
              <Lock className="w-3.5 h-3.5 text-[#00B96B]" />
              {t('Exact Street Address (Private until booking)')}
            </span>
          </label>
          <input
            type="text"
            required
            maxLength={VALIDATION_LIMITS.exactAddressMax}
            value={exactAddress}
            onChange={(e) => setExactAddress(e.target.value)}
            placeholder="14 Rue de Rivoli, Apt 4"
            className="bc-input"
          />
        </div>

        <div>
          <label className="block text-xs font-medium text-[var(--bc-text-secondary)] mb-1.5">
            {t('Additional Requirements (Optional)')}
          </label>
          <input
            type="text"
            maxLength={VALIDATION_LIMITS.requirementsMax}
            value={requirements}
            onChange={(e) => setRequirements(e.target.value)}
            placeholder={t('e.g., Bring replacement supply line, digicode available after booking')}
            className="bc-input"
          />
        </div>

        <div className="space-y-3">
          <label className="block text-xs font-medium text-[var(--bc-text-secondary)]">
            {t('Job Photos (Up to 6 images)')}
          </label>
          <label className="bc-upload-zone">
            <Upload className="w-4 h-4 text-[#2684FF] shrink-0" />
            <span>
              {photos && photos.length > 0
                ? `${photos.length} photo(s) selected`
                : t('Click to upload photos of the work area...')}
            </span>
            <input
              type="file"
              multiple
              accept="image/*"
              onChange={(e) => setPhotos(e.target.files)}
              className="hidden"
            />
          </label>
          {previews.length > 0 && (
            <div className="grid grid-cols-3 sm:grid-cols-6 gap-2.5">
              {previews.map((src, idx) => (
                <div
                  key={idx}
                  className="aspect-square rounded-xl overflow-hidden border border-[var(--bc-border)]"
                >
                  <img
                    src={src}
                    alt={`Selected preview ${idx + 1}`}
                    className="w-full h-full object-cover"
                  />
                </div>
              ))}
            </div>
          )}
        </div>

        {error && (
          <div className="flex items-start gap-2.5 p-3.5 rounded-xl bg-[#EF5350]/10 border border-[#EF5350]/30 text-xs text-[#EF5350]">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pt-3 border-t border-[var(--bc-border)]">
          <span className="inline-flex items-center gap-1.5 text-xs text-[var(--bc-text-secondary)]">
            <CheckCircle2 className="w-4 h-4 text-[#00B96B]" />
            {t('Only approved professionals can respond to service requests')}
          </span>
          <button
            type="submit"
            disabled={submitting}
            aria-busy={submitting}
            className="bc-btn-primary px-6 py-2.5 min-h-[44px] rounded-xl disabled:opacity-50 text-sm font-semibold whitespace-nowrap shrink-0 cursor-pointer"
          >
            {submitting ? t('Publishing...') : t('Publish Job Request')}
          </button>
        </div>
      </form>
    </div>
  );
}
