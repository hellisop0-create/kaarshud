import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Award,
  Briefcase,
  CalendarCheck,
  Upload,
  AlertTriangle,
  XCircle,
  Clock,
  Star,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useMarketplace } from '../../context/MarketplaceContext';
import {
  getMyLevelUpgradeRequests,
  requestLevelUpgrade,
  submitProfessionalApplication,
  toggleProfessionalAvailability,
} from '../../services/professionals/professionalService';
import { listNearbyMatchingJobs, MatchedJobResult } from '../../services/jobs/jobService';
import { listProfessionalQuotes, submitQuote, updateQuoteStatus } from '../../services/quotes/quoteService';
import { listBookingsForUser, updateBookingStatus } from '../../services/bookings/bookingService';
import { listAcceptedHireRequestsForUser } from '../../services/chat/chatService';
import { listCompletionReportsForProfessional } from '../../services/completionService';
import { listProfessionalReviews } from '../../services/reviews/reviewService';
import { createNotification } from '../../services/notifications/notificationService';
import { uploadFileToStorage } from '../../services/firebase/storage';
import { FRENCH_CITY_PRESETS, LEVEL_NAMES } from '../../config/marketplace';
import { Booking, JobRequest, LevelUpgradeRequest, Quote, Review } from '../../types/marketplace';
import { JobFeedCard } from '../../components/cards/JobFeedCard';
import { HorizontalScroller } from '../../components/common/HorizontalScroller';
import { SubmitQuoteModal } from '../../components/modals/SubmitQuoteModal';
import { ApplicationReviewModal } from '../../components/modals/ApplicationReviewModal';
import { ResilientImage } from '../../components/common/ResilientImage';
import { LevelText, StatusText } from '../../components/common/StatusText';
import { CardSkeleton, EmptyState } from '../../components/common/Feedback';
import { CustomSelect } from '../../components/common/CustomSelect';
import { FrenchLocationSelect } from '../../components/common/FrenchLocationSelect';
import { FrenchLocation } from '../../utils/frenchLocations';
import { formatCurrency, formatRelativeTime } from '../../utils/formatters';
import { resolveCityCoordinates } from '../../utils/geolocation';
import { isValidFrenchPostalCode } from '../../utils/validation';
import { useLocale } from '../../context/LocaleContext';

export function ProfessionalDashboardPage({
  defaultSection = 'overview',
}: {
  defaultSection?: 'overview' | 'jobs' | 'bookings';
}) {
  const { t } = useLocale();
  const { firebaseUser, userProfile, professionalProfile, refreshProfile } = useAuth();
  const { categories, settings, openChatWithParticipant } = useMarketplace();

  const [section, setSection] = useState<'overview' | 'jobs' | 'bookings' | 'profile'>(
    defaultSection
  );
  const [matchedJobs, setMatchedJobs] = useState<MatchedJobResult[]>([]);
  const [expandedJobId, setExpandedJobId] = useState<string | null>(null);
  const [myQuotes, setMyQuotes] = useState<Quote[]>([]);
  const [myBookings, setMyBookings] = useState<Booking[]>([]);
  const [acceptedHireRequests, setAcceptedHireRequests] = useState<Array<Awaited<ReturnType<typeof listAcceptedHireRequestsForUser>>[number]>>([]);
  const [completionReports, setCompletionReports] = useState<Awaited<ReturnType<typeof listCompletionReportsForProfessional>>>([]);
  const [myReviews, setMyReviews] = useState<Review[]>([]);
  const [promotionRequests, setPromotionRequests] = useState<LevelUpgradeRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [pendingBookingAction, setPendingBookingAction] = useState<string | null>(null);
  const [bookingFilter, setBookingFilter] = useState<'active' | 'completed' | 'all'>('active');

  const [quoteModalJob, setQuoteModalJob] = useState<JobRequest | null>(null);
  const [promoNotice, setPromoNotice] = useState('');
  const [promoError, setPromoError] = useState('');

  // Onboarding / Resubmission form state
  const activeCategories = categories.filter((c) => c.active);
  const categoryOptions = useMemo(
    () => activeCategories.map((c) => ({ label: c.name, value: c.id })),
    [activeCategories]
  );

  const [fullName, setFullName] = useState(
    professionalProfile?.fullName || userProfile?.fullName || firebaseUser?.displayName || ''
  );
  const [categoryId, setCategoryId] = useState(
    professionalProfile?.categoryId || activeCategories[0]?.id || 'plumbing'
  );
  const [experienceYears, setExperienceYears] = useState(
    String(professionalProfile?.experienceYears ?? 4)
  );
  const [serviceArea, setServiceArea] = useState(
    professionalProfile?.serviceArea || userProfile?.location || ''
  );
  const [serviceAreaCoords, setServiceAreaCoords] = useState<{ lat: number; lng: number } | null>(
    professionalProfile ? { lat: professionalProfile.lat, lng: professionalProfile.lng } : null
  );
  const [postcode, setPostcode] = useState(
    professionalProfile?.postcode || userProfile?.postcode || ''
  );
  const [skillsText, setSkillsText] = useState(
    professionalProfile?.skills?.join(', ') || ''
  );
  const [qualificationsText, setQualificationsText] = useState(
    professionalProfile?.qualifications?.join(', ') || ''
  );
  const [bio, setBio] = useState(professionalProfile?.bio || '');
  const [photoFile, setPhotoFile] = useState<File | null>(null);
  const [certFiles, setCertFiles] = useState<FileList | null>(null);
  const [insuranceFile, setInsuranceFile] = useState<File | null>(null);
  const [submittingApp, setSubmittingApp] = useState(false);
  const [appError, setAppError] = useState('');
  const [showReviewModal, setShowReviewModal] = useState(false);
  const [editingRejected, setEditingRejected] = useState(false);

  useEffect(() => {
    setSection(defaultSection);
  }, [defaultSection]);

  useEffect(() => {
    if (professionalProfile) {
      setFullName(professionalProfile.fullName);
      setCategoryId(professionalProfile.categoryId);
      setExperienceYears(String(professionalProfile.experienceYears));
      setServiceArea(professionalProfile.serviceArea);
      setServiceAreaCoords({ lat: professionalProfile.lat, lng: professionalProfile.lng });
      setPostcode(professionalProfile.postcode || '');
      setSkillsText(professionalProfile.skills.join(', '));
      setQualificationsText(professionalProfile.qualifications.join(', '));
      setBio(professionalProfile.bio);
    }
  }, [professionalProfile]);

  const loadWorkspace = useCallback(async () => {
    if (!firebaseUser?.uid || !professionalProfile) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const [quotesList, bookingsList, hireRequestsList, completionReportsList, reviewsList, promoList] = await Promise.all([
        listProfessionalQuotes(firebaseUser.uid).catch(() => []),
        listBookingsForUser(firebaseUser.uid, 'professionalId').catch(() => []),
        listAcceptedHireRequestsForUser(firebaseUser.uid).catch(() => []),
        listCompletionReportsForProfessional(firebaseUser.uid).catch(() => []),
        listProfessionalReviews(firebaseUser.uid).catch(() => []),
        getMyLevelUpgradeRequests(firebaseUser.uid).catch(() => []),
      ]);
      setMyQuotes(quotesList);
      setMyBookings(bookingsList);
      setAcceptedHireRequests(hireRequestsList);
      setCompletionReports(completionReportsList);
      setMyReviews(reviewsList);
      setPromotionRequests(promoList);

      if (professionalProfile.status === 'approved') {
        const nearby = await listNearbyMatchingJobs(
          professionalProfile,
          settings.maxMatchingRadiusKm || 5
        ).catch(() => []);
        setMatchedJobs(nearby);
      } else {
        setMatchedJobs([]);
      }
    } finally {
      setLoading(false);
    }
  }, [firebaseUser?.uid, professionalProfile, settings.maxMatchingRadiusKm]);

  useEffect(() => {
    void loadWorkspace();
  }, [loadWorkspace]);

  useEffect(() => {
    if (section === 'profile') {
      window.scrollTo({ top: 0, left: 0, behavior: 'auto' });
    }
  }, [section]);

  useEffect(() => {
    const refreshOnReturn = () => {
      if (document.visibilityState === 'visible') void loadWorkspace();
    };
    window.addEventListener('focus', refreshOnReturn);
    document.addEventListener('visibilitychange', refreshOnReturn);
    const timer = window.setInterval(refreshOnReturn, 30000);
    return () => {
      window.removeEventListener('focus', refreshOnReturn);
      document.removeEventListener('visibilitychange', refreshOnReturn);
      window.clearInterval(timer);
    };
  }, [loadWorkspace]);

  const handleSelectServiceLocation = (location: FrenchLocation) => {
    setServiceArea(location.name);
    setServiceAreaCoords({ lat: location.lat, lng: location.lng });
    const preset = FRENCH_CITY_PRESETS.find((item) => item.name === location.name);
    setPostcode(preset?.postcodePrefix || '');
  };

  const handleMarkBookingCompleted = async (booking: Booking) => {
    const actionId = `complete-${booking.id}`;
    setPendingBookingAction(actionId);
    try {
      await updateBookingStatus(booking.id, 'completed', booking.jobId);
      await createNotification({
        userId: booking.customerId,
        type: 'booking_completed',
        title: 'Booking completed',
        body: `"${booking.title}" was marked completed by ${booking.professionalName}.`,
        link: '/customer',
      });
      await loadWorkspace();
    } finally {
      setPendingBookingAction(null);
    }
  };

  const handleSubmitApplication = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!firebaseUser) return;
    if (serviceArea.trim().length < 2) {
      setAppError('Please enter your French city or service area.');
      return;
    }
    if (!isValidFrenchPostalCode(postcode)) {
      setAppError('Please enter a valid 5-digit French postal code (e.g., 75001).');
      return;
    }
    setSubmittingApp(true);
    setAppError('');
    try {
      let photoUrl = professionalProfile?.photoUrl || userProfile?.photoUrl || '';
      if (photoFile) {
        photoUrl = await uploadFileToStorage(`avatars/${firebaseUser.uid}`, photoFile);
      }

      const uploadedCerts = [...(professionalProfile?.certificates || [])];
      if (certFiles) {
        for (const file of Array.from(certFiles).slice(0, 5)) {
          const url = await uploadFileToStorage(`credentials/${firebaseUser.uid}`, file);
          uploadedCerts.push(url);
        }
      }

      let insuranceUrl = professionalProfile?.insuranceDocUrl || '';
      if (insuranceFile) {
        insuranceUrl = await uploadFileToStorage(`credentials/${firebaseUser.uid}`, insuranceFile);
      }

      const cat = activeCategories.find((c) => c.id === categoryId) || activeCategories[0];
      const resolved =
        serviceAreaCoords || resolveCityCoordinates(serviceArea, postcode) || FRENCH_CITY_PRESETS[0];

      await submitProfessionalApplication({
        userId: firebaseUser.uid,
        fullName: fullName.trim(),
        photoUrl,
        categoryId: cat?.id || 'plumbing',
        categoryName: cat?.name || 'Plumbing',
        skills: skillsText.split(',').map((s) => s.trim()).filter(Boolean),
        experienceYears: Number(experienceYears) || 1,
        bio: bio.trim(),
        serviceArea: serviceArea.trim(),
        country: 'France',
        postcode: postcode.trim(),
        lat: resolved.lat,
        lng: resolved.lng,
        serviceAreas: [serviceArea.trim()],
        qualifications: qualificationsText.split(',').map((s) => s.trim()).filter(Boolean),
        certificates: uploadedCerts,
        insuranceDocUrl: insuranceUrl,
        isResubmission: professionalProfile?.status === 'rejected',
      });

      await refreshProfile();
      setEditingRejected(false);
      setShowReviewModal(true);
    } catch (err) {
      setAppError(err instanceof Error ? err.message : 'Unable to submit application.');
    } finally {
      setSubmittingApp(false);
    }
  };

  const handleQuoteSubmit = async (data: {
    price: number;
    estimatedDuration: string;
    description: string;
  }) => {
    if (!quoteModalJob || !professionalProfile) return;
    await submitQuote({
      jobId: quoteModalJob.id,
      jobTitle: quoteModalJob.title,
      customerId: quoteModalJob.customerId,
      professional: professionalProfile,
      price: data.price,
      estimatedDuration: data.estimatedDuration,
      description: data.description,
    });
    await createNotification({
      userId: quoteModalJob.customerId,
      type: 'new_quote',
      title: 'New Quote Received',
      body: `${professionalProfile.fullName} quoted ${formatCurrency(data.price)} for "${quoteModalJob.title}".`,
      link: '/customer',
    });
    await loadWorkspace();
  };

  const handleRequestPromotion = async () => {
    if (!professionalProfile) return;
    setPromoError('');
    setPromoNotice('');
    try {
      await requestLevelUpgrade(professionalProfile);
      setPromoNotice(
        `Your Level ${professionalProfile.level + 1} promotion request has been submitted. Please wait while admin reviews your achievements.`
      );
      await loadWorkspace();
    } catch (err) {
      setPromoError(err instanceof Error ? err.message : 'Unable to submit promotion request.');
    }
  };

  // Case 1: User hasn't submitted a professional application yet (e.g. Google Sign-In) or editing rejected application
  if (!professionalProfile || (professionalProfile.status === 'rejected' && editingRejected) || section === 'profile') {
    return (
      <div className="max-w-[820px] mx-auto px-4 sm:px-6 py-8 space-y-6">
        {professionalProfile && section === 'profile' && (
          <button
            type="button"
            onClick={() => setSection('overview')}
            className="inline-flex items-center gap-2 text-sm font-semibold text-[var(--bc-text-secondary)] hover:text-[var(--bc-text-primary)]"
          >
            ← Back to Professional Hub
          </button>
        )}
        <div className="space-y-1.5">
          <p className="text-xs font-semibold text-[#8CC8FF]">{t('Kaarshud Verification')}</p>
          <h1 className="text-2xl sm:text-3xl font-bold text-[var(--bc-text-primary)]">
            {professionalProfile?.status === 'rejected'
              ? 'Update & Resubmit Application'
              : 'Complete Your Professional Application'}
          </h1>
          <p className="text-sm text-[var(--bc-text-secondary)]">
            Submit your trade category, experience, and qualification documents for admin verification.
          </p>
        </div>

        <form
          onSubmit={handleSubmitApplication}
          className="bc-surface-elevated rounded-2xl p-6 sm:p-8 space-y-5 bc-blue-glow"
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-[var(--bc-text-secondary)] mb-1.5">
                Full Name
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
                Primary Service Category
              </label>
              <CustomSelect
                ariaLabel="Primary Service Category"
                value={categoryId}
                onChange={setCategoryId}
                options={categoryOptions}
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[var(--bc-text-secondary)] mb-1.5">
                Primary City (France)
              </label>
              <FrenchLocationSelect
                value={serviceArea}
                onChange={(value) => { setServiceArea(value); setServiceAreaCoords(null); }}
                onSelect={handleSelectServiceLocation}
                ariaLabel={t('Primary City (France)')}
                placeholder={t('e.g., Paris, Lyon')}
                required
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-[var(--bc-text-secondary)] mb-1.5">
                  Experience (yrs)
                </label>
                <input
                  type="number"
                  min="0"
                  max="60"
                  value={experienceYears}
                  onChange={(e) => setExperienceYears(e.target.value)}
                  className="bc-input"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[var(--bc-text-secondary)] mb-1.5">
                  Postal Code (5 digits)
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
          </div>

          <div>
            <label className="block text-xs font-medium text-[var(--bc-text-secondary)] mb-1.5">
              Skills & Services (comma-separated)
            </label>
            <input
              type="text"
              value={skillsText}
              onChange={(e) => setSkillsText(e.target.value)}
              className="bc-input"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-[var(--bc-text-secondary)] mb-1.5">
              Qualifications & Licenses (comma-separated)
            </label>
            <input
              type="text"
              value={qualificationsText}
              onChange={(e) => setQualificationsText(e.target.value)}
              className="bc-input"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-[var(--bc-text-secondary)] mb-1.5">
              Bio & Work Guarantee
            </label>
            <textarea
              rows={3}
              value={bio}
              onChange={(e) => setBio(e.target.value)}
              className="bc-input min-h-[96px]"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <label className="bc-upload-zone">
              <Upload className="w-4 h-4 text-[#4DA3FF] shrink-0" />
              <span className="truncate">{photoFile ? photoFile.name : 'Profile photo'}</span>
              <input
                type="file"
                accept="image/*"
                onChange={(e) => setPhotoFile(e.target.files?.[0] || null)}
                className="hidden"
              />
            </label>
            <label className="bc-upload-zone">
              <Upload className="w-4 h-4 text-[#4DA3FF] shrink-0" />
              <span className="truncate">
                {certFiles?.length ? `${certFiles.length} cert(s)` : 'Certificates / Diplomas'}
              </span>
              <input
                type="file"
                multiple
                accept="image/*,.pdf"
                onChange={(e) => setCertFiles(e.target.files)}
                className="hidden"
              />
            </label>
            <label className="bc-upload-zone">
              <Upload className="w-4 h-4 text-[#4DA3FF] shrink-0" />
              <span className="truncate">
                {insuranceFile ? insuranceFile.name : 'Insurance (optional)'}
              </span>
              <input
                type="file"
                accept="image/*,.pdf"
                onChange={(e) => setInsuranceFile(e.target.files?.[0] || null)}
                className="hidden"
              />
            </label>
          </div>

          {appError && <p className="text-xs text-[#EF5350]">{appError}</p>}

          <div className="flex items-center justify-end gap-3 pt-2">
            {editingRejected && (
              <button
                type="button"
                onClick={() => setEditingRejected(false)}
                className="bc-btn-secondary px-4 py-2.5 min-h-[42px] rounded-xl text-sm font-medium cursor-pointer"
              >
                Cancel
              </button>
            )}
            <button
              type="submit"
              disabled={submittingApp}
              aria-busy={submittingApp}
              className="bc-btn-primary px-6 py-2.5 min-h-[44px] rounded-xl disabled:opacity-50 text-sm font-semibold cursor-pointer"
            >
              {submittingApp ? 'Submitting...' : 'Submit Application'}
            </button>
          </div>
        </form>

        <ApplicationReviewModal
          open={showReviewModal}
          onContinue={() => setShowReviewModal(false)}
        />
      </div>
    );
  }

  // Compute level promotion eligibility
  const thresholds = settings.levelThresholds;
  const nextLevel = professionalProfile.level + 1;
  const requiredClients =
    nextLevel === 1
      ? thresholds.level1
      : nextLevel === 2
      ? thresholds.level2
      : nextLevel === 3
      ? thresholds.level3
      : nextLevel === 4
      ? thresholds.level4
      : Infinity;
  // Use the persisted counters when available, but include the freshly loaded
  // workspace records so the dashboard remains accurate while counters sync.
  const completedBookingCount = myBookings.filter((booking) => booking.status === 'completed').length;
  const effectiveCompletedJobs = Math.max(
    professionalProfile.completedJobs || 0,
    completedBookingCount + completionReports.length
  );
  const effectiveSatisfiedClients = Math.max(
    professionalProfile.satisfiedClients || 0,
    completionReports.length,
    myReviews.length
  );

  const progressPct =
    professionalProfile.level >= 4 || !Number.isFinite(requiredClients)
      ? 100
      : Math.min(100, Math.round((effectiveSatisfiedClients / requiredClients) * 100));

  const pendingPromo = promotionRequests.find((r) => r.status === 'pending');
  const latestRejectedPromo = promotionRequests.find(
    (r) => r.status === 'rejected' && r.requestedLevel === nextLevel
  );
  const isEligibleForPromotion =
    professionalProfile.status === 'approved' &&
    professionalProfile.level < 4 &&
    effectiveSatisfiedClients >= requiredClients &&
    !pendingPromo;

  const completedEarnings = myBookings
    .filter((b) => b.status === 'completed')
    .reduce((sum, b) => sum + b.agreedPrice, 0) + completionReports.reduce((sum, report) => sum + report.amount, 0);

  return (
    <div className="max-w-[1120px] mx-auto px-3.5 sm:px-6 pt-4 pb-8 space-y-6">
      {/* Pro Summary */}
      <section className="bc-surface rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-start gap-3.5">
          <div className="w-14 h-14 rounded-full overflow-hidden border border-[var(--bc-border)] shrink-0">
            <ResilientImage
              src={professionalProfile.photoUrl}
              alt={professionalProfile.fullName}
              fallbackLabel={professionalProfile.fullName.slice(0, 2)}
            />
          </div>
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="text-lg font-bold text-[var(--bc-text-primary)]">
                {professionalProfile.fullName}
              </h1>
              <StatusText status={professionalProfile.status} />
            </div>
            <p className="text-xs text-[var(--bc-text-secondary)]">
              {professionalProfile.categoryName} · {professionalProfile.serviceArea} ·{' '}
              {LEVEL_NAMES[professionalProfile.level]}
            </p>
            <div className="flex items-center gap-3 text-xs pt-0.5 tabular-nums">
              <LevelText level={professionalProfile.level} />
              <span className="text-[var(--bc-text-secondary)]">
                {effectiveSatisfiedClients}/{requiredClients === Infinity ? '—' : requiredClients} satisfied clients
              </span>
            </div>
          </div>
        </div>

        {professionalProfile.status === 'approved' && (
          <button
            type="button"
            onClick={() =>
              void toggleProfessionalAvailability(
                professionalProfile.id,
                !professionalProfile.available
              ).then(refreshProfile)
            }
            className={`px-4 py-2 min-h-[40px] rounded-xl border text-xs font-semibold transition-colors cursor-pointer w-fit ${
              professionalProfile.available
                ? 'border-[#00B96B]/45 bg-[#00B96B]/12 text-[#00B96B]'
                : 'border-[var(--bc-border)] bg-[var(--bc-bg-secondary)] text-[var(--bc-text-secondary)]'
            }`}
          >
            {professionalProfile.available ? 'Available for Matching' : 'Paused Matching'}
          </button>
        )}
      </section>

      {/* Non-Approved Gates */}
      {professionalProfile.status === 'pending' && (
        <section className="bc-surface rounded-2xl p-6 sm:p-8 flex items-start gap-4">
          <Clock className="w-6 h-6 text-[#F5B942] shrink-0 mt-0.5" />
          <div className="space-y-1.5">
            <h2 className="text-lg font-semibold text-[var(--bc-text-primary)]">
              Application Under Review
            </h2>
            <p className="text-sm text-[var(--bc-text-secondary)] leading-relaxed">
              Your professional application is currently pending verification by the Kaarshud
              admin team. Until approved, your profile is hidden from public searches and nearby
              job feeds and quote submissions are locked.
            </p>
          </div>
        </section>
      )}

      {professionalProfile.status === 'rejected' && (
        <section className="bc-surface rounded-2xl p-6 sm:p-8 space-y-4">
          <div className="flex items-start gap-3">
            <XCircle className="w-6 h-6 text-[#EF5350] shrink-0 mt-0.5" />
            <div className="space-y-1">
              <h2 className="text-lg font-semibold text-[var(--bc-text-primary)]">
                Application Requires Updates
              </h2>
              <p className="text-sm text-[#EF5350]">
                Reason: {professionalProfile.rejectionReason || 'Please review your credentials.'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setEditingRejected(true)}
            className="bc-btn-primary px-5 py-2.5 min-h-[42px] rounded-xl text-sm font-semibold cursor-pointer"
          >
            Edit & Resubmit Application
          </button>
        </section>
      )}

      {professionalProfile.status === 'suspended' && (
        <section className="bc-surface rounded-2xl p-6 flex items-start gap-3">
          <AlertTriangle className="w-6 h-6 text-[#EF5350] shrink-0 mt-0.5" />
          <div>
            <h2 className="text-base font-semibold text-[var(--bc-text-primary)]">
              Professional Account Suspended
            </h2>
            <p className="text-sm text-[var(--bc-text-secondary)] mt-1">
              Marketplace access has been temporarily suspended by an administrator.
            </p>
          </div>
        </section>
      )}

      {/* Approved Dashboard Metrics & Navigation */}
      {professionalProfile.status === 'approved' && (
        <>
          <div className="grid grid-cols-2 lg:grid-cols-5 gap-4 tabular-nums">
            <div className="bc-surface rounded-2xl p-4 space-y-1">
              <p className="text-xs text-[var(--bc-text-secondary)]">{t('Completed Jobs')}</p>
              <p className="text-2xl font-bold text-[var(--bc-text-primary)]">
                {effectiveCompletedJobs}
              </p>
            </div>
            <div className="bc-surface rounded-2xl p-4 space-y-1">
              <p className="text-xs text-[var(--bc-text-secondary)]">{t('Satisfied Clients')}</p>
              <p className="text-2xl font-bold text-[#4DA3FF]">
                {effectiveSatisfiedClients}
              </p>
            </div>
            <div className="bc-surface rounded-2xl p-4 space-y-1">
              <p className="text-xs text-[var(--bc-text-secondary)]">{t('Average Rating')}</p>
              <p className="text-2xl font-bold text-[var(--bc-text-primary)] flex items-center gap-1.5">
                <Star className="w-5 h-5 fill-[#F5B942] text-[#F5B942]" />
                {professionalProfile.averageRating > 0
                  ? professionalProfile.averageRating.toFixed(1)
                  : 'New'}
              </p>
            </div>
            <div className="bc-surface rounded-2xl p-4 space-y-1">
              <p className="text-xs text-[var(--bc-text-secondary)]">{t('Active Bookings')}</p>
              <p className="text-2xl font-bold text-[var(--bc-text-primary)]">
                {myBookings.filter((b) => ['pending', 'confirmed', 'in_progress'].includes(b.status)).length}
              </p>
            </div>
            <div className="bc-surface rounded-2xl p-4 space-y-1 col-span-2 lg:col-span-1">
              <p className="text-xs text-[var(--bc-text-secondary)]">{t('Completed Volume')}</p>
              <p className="text-2xl font-bold text-[#00B96B] font-mono-tabular">
                {formatCurrency(completedEarnings)}
              </p>
            </div>
          </div>

          {/* 5-Level Progression Card (Levels 0-4, 80 satisfied clients for Level 1) */}
          <section className="bc-surface rounded-2xl p-5 space-y-4">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div className="space-y-1">
                <div className="flex items-center gap-2 text-sm font-semibold text-[#2684FF]">
                  <Award className="w-4 h-4" />
                  <span>{t('Five-Tier Professional Progression')}</span>
                </div>
                <p className="text-sm text-[var(--bc-text-primary)] tabular-nums">
                  Current Tier: <strong>Level {professionalProfile.level}</strong>{' '}
                  {professionalProfile.level < 4 ? (
                    <span className="text-[var(--bc-text-secondary)]">
                      · {effectiveSatisfiedClients} / {requiredClients} satisfied clients
                      for Level {nextLevel} (Admin approval required)
                    </span>
                  ) : (
                    <span className="text-[#00B96B]">· Maximum Premier Partner tier reached</span>
                  )}
                </p>
              </div>

              {pendingPromo ? (
                <span className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#F5B942]/15 border border-[#F5B942]/30 text-[#F5B942] text-xs font-semibold">
                  <Clock className="w-4 h-4" />
                  <span>Awaiting Admin Approval (Level {pendingPromo.requestedLevel})</span>
                </span>
              ) : isEligibleForPromotion ? (
                <button
                  type="button"
                  onClick={handleRequestPromotion}
                  className="bc-btn-primary px-5 py-2.5 min-h-[42px] rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Request Level Upgrade
                </button>
              ) : null}
            </div>

            {/* Visual Level Progress Bar */}
            <div className="space-y-2">
              <div className="h-2.5 w-full rounded-full bg-[var(--bc-bg-secondary)] border border-[var(--bc-border)] overflow-hidden">
                <div
                  className="h-full rounded-full bg-[#2684FF] transition-all duration-300"
                  style={{ width: `${progressPct}%` }}
                />
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[var(--bc-text-secondary)] tabular-nums">
                <span>{t('Level 0 · Start')}</span>
                <span>Level 1 · {thresholds.level1} clients</span>
                <span>Level 2 · {thresholds.level2} clients</span>
                <span>Level 3 · {thresholds.level3} clients</span>
                <span>Level 4 · {thresholds.level4} clients</span>
              </div>
            </div>

            {promoNotice && (
              <p className="text-xs text-[#00B96B] bg-[#00B96B]/10 border border-[#00B96B]/25 px-3.5 py-2.5 rounded-xl">
                {promoNotice}
              </p>
            )}
            {promoError && <p className="text-xs text-[#EF5350]">{promoError}</p>}
            {latestRejectedPromo && (
              <p className="text-xs text-[#EF5350]">
                Previous Level {nextLevel} promotion request declined:{' '}
                {latestRejectedPromo.rejectionReason || 'Contact admin for details.'}
              </p>
            )}
          </section>

          {/* Segmented Section Tabs */}
          <HorizontalScroller className="mt-3 flex items-center gap-1.5 p-1.5 rounded-xl bg-[var(--bc-bg-secondary)] border border-[var(--bc-border)] max-w-full w-fit">
            {(
              [
                ['overview', 'Overview'],
                ['jobs', `Nearby Jobs (${matchedJobs.length})`],
                ['bookings', `Bookings (${myBookings.filter((booking) => ['pending', 'confirmed', 'in_progress'].includes(booking.status)).length})`],
                ['profile', 'Edit Profile'],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setSection(key)}
                className={`px-4 py-2 min-h-[40px] rounded-lg text-xs font-semibold whitespace-nowrap transition-all cursor-pointer ${
                  section === key
                    ? 'bc-btn-primary'
                    : 'text-[var(--bc-text-secondary)] hover:text-[var(--bc-text-primary)]'
                }`}
              >
                {label}
              </button>
            ))}
          </HorizontalScroller>

          {loading ? (
            <CardSkeleton rows={4} />
          ) : section === 'jobs' ? (
            <section className="space-y-4">
              {matchedJobs.length === 0 ? (
                <EmptyState
                  icon={Briefcase}
                  title={t('No nearby matching jobs right now')}
                  description="Open customer requests across all categories will appear here, sorted by distance."
                />
              ) : (
                matchedJobs.map(({ job, distanceKm }) => (
                  <JobFeedCard
                    key={job.id}
                    job={job}
                    distanceKm={distanceKm}
                    expanded={expandedJobId === job.id}
                    onToggleExpand={() =>
                      setExpandedJobId((prev) => (prev === job.id ? null : job.id))
                    }
                    onChatNow={() =>
                      void openChatWithParticipant({
                        customerId: job.customerId,
                        customerName: job.customerName,
                        professionalId: professionalProfile.userId,
                        professionalName: professionalProfile.fullName,
                        professionalPhoto: professionalProfile.photoUrl || '',
                        jobId: job.id,
                      })
                    }
                  />
                ))
              )}
            </section>
          ) : section === 'bookings' ? (
            <section className="space-y-4">
              <div className="bc-surface rounded-2xl p-4 sm:p-5 space-y-3">
                <div className="flex items-center justify-between gap-3">
                  <div><h2 className="text-lg font-semibold text-[var(--bc-text-primary)]">Nearby Jobs</h2><p className="text-xs text-[var(--bc-text-secondary)]">Matching client jobs near your service area.</p></div>
                  <span className="text-xs text-[var(--bc-text-secondary)]">{matchedJobs.length}</span>
                </div>
                {matchedJobs.length === 0 ? <p className="text-sm text-[var(--bc-text-secondary)]">No nearby matching jobs right now.</p> : matchedJobs.slice(0, 5).map(({ job, distanceKm }) => (
                  <div key={job.id} className="flex items-center justify-between gap-3 border-t border-[var(--bc-border)] pt-3">
                    <div className="min-w-0"><p className="text-sm font-semibold truncate">{job.title}</p><p className="text-xs text-[var(--bc-text-secondary)]">{job.categoryName} · {distanceKm.toFixed(1)} km</p></div>
                    <button type="button" onClick={() => void openChatWithParticipant({ customerId: job.customerId, customerName: job.customerName, professionalId: professionalProfile.userId, professionalName: professionalProfile.fullName, professionalPhoto: professionalProfile.photoUrl || '', jobId: job.id })} className="bc-btn-secondary rounded-xl px-3 py-2 text-xs font-semibold">Chat</button>
                  </div>
                ))}
              </div>
              <div className="bc-surface rounded-2xl p-4 sm:p-5 space-y-3">
                <div className="flex items-center justify-between gap-3">
                  <div><h2 className="text-lg font-semibold text-[var(--bc-text-primary)]">My Bookings</h2><p className="text-xs text-[var(--bc-text-secondary)]">Manage your active and completed work.</p></div>
                  <button type="button" onClick={() => void loadWorkspace()} className="bc-btn-secondary rounded-xl px-3 py-2 text-xs font-semibold">Refresh</button>
                </div>
                <div className="flex flex-wrap gap-2">
                  {(['active', 'completed', 'all'] as const).map((filter) => <button key={filter} type="button" onClick={() => setBookingFilter(filter)} className={`rounded-lg px-3 py-2 text-xs font-semibold ${bookingFilter === filter ? 'bc-btn-primary' : 'bg-[var(--bc-bg-elevated)] text-[var(--bc-text-secondary)]'}`}>{filter[0].toUpperCase() + filter.slice(1)}</button>)}
                </div>
              </div>
              {myBookings.length === 0 && acceptedHireRequests.length === 0 ? (
                <EmptyState
                  icon={CalendarCheck}
                  title={t('No bookings yet')}
                  description={t('Accepted customer quotes will appear here.')}
                />
              ) : (
                <>
                {acceptedHireRequests
                  .slice()
                  .sort((a, b) => new Date(b.message.hireDateTime || '').getTime() - new Date(a.message.hireDateTime || '').getTime())
                  .map(({ message, conversation }) => (
                  <div key={message.id} className="bc-surface rounded-2xl border border-[#4DA3FF]/30 p-4 sm:p-5 space-y-2">
                    <div className="flex items-start justify-between gap-3"><div><h3 className="text-sm font-semibold text-[var(--bc-text-primary)]">{message.hireDetails || 'Chat hire request'}</h3><p className="text-xs text-[var(--bc-text-secondary)] mt-0.5">{conversation.customerName} · {message.hireDateTime}</p></div><span className="text-sm font-bold font-mono-tabular">{formatCurrency(message.offerAmount || 0)}</span></div>
                    <StatusText status="confirmed" />
                    <p className="text-xs text-[#00B96B]">Hire accepted — work is active.</p>
                    {completionReports.find((report) => report.requestId === message.id)?.rating && <p className="text-xs font-semibold text-[#F5B942]">Client rating: {completionReports.find((report) => report.requestId === message.id)?.rating}/5</p>}
                  </div>
                  ))}
                {myBookings
                  .filter((booking) => bookingFilter === 'all' || (bookingFilter === 'completed' ? booking.status === 'completed' : booking.status !== 'completed'))
                  .slice()
                  .sort((a, b) => {
                    const getTime = (booking: Booking) => {
                      if (booking.createdAt && typeof booking.createdAt === 'object' && 'seconds' in booking.createdAt) return Number(booking.createdAt.seconds) * 1000;
                      return new Date(booking.appointmentDate).getTime() || 0;
                    };
                    return getTime(b) - getTime(a);
                  })
                  .map((booking) => (
                  <div key={booking.id} className="bc-surface rounded-2xl p-4 sm:p-5 space-y-3">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <h3 className="text-sm font-semibold text-[var(--bc-text-primary)]">{booking.title}</h3>
                        <p className="text-xs text-[var(--bc-text-secondary)] mt-0.5">
                          {booking.customerName} · {booking.appointmentDate.replace('T', ' ')}
                        </p>
                      </div>
                      <span className="text-sm font-bold font-mono-tabular text-[var(--bc-text-primary)]">
                        {formatCurrency(booking.agreedPrice)}
                      </span>
                    </div>
                    <StatusText status={booking.status} />
                    <div className="flex flex-wrap gap-2 pt-2.5 border-t border-[var(--bc-border)]">
                      {(booking.status === 'confirmed' || booking.status === 'in_progress') && (
                        <button
                          type="button"
                          onClick={() => void handleMarkBookingCompleted(booking)}
                          disabled={pendingBookingAction === `complete-${booking.id}`}
                          aria-busy={pendingBookingAction === `complete-${booking.id}`}
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[38px] rounded-xl bg-[#00B96B] hover:bg-[#00B96B]/90 text-white text-xs font-semibold disabled:opacity-50 cursor-pointer"
                        >
                          {pendingBookingAction === `complete-${booking.id}` ? t('Marking complete...') : t('Mark Completed')}
                        </button>
                      )}
                    </div>
                  </div>
                  ))}
                </>
              )}
            </section>
          ) : (
            <section className="space-y-4">
              <div className="bc-surface rounded-2xl p-4 sm:p-5 space-y-3">
                <div className="flex items-center justify-between gap-3">
                  <div><h2 className="text-lg font-semibold text-[var(--bc-text-primary)]">Nearby Jobs</h2><p className="text-xs text-[var(--bc-text-secondary)]">Fresh jobs matching your category and service area.</p></div>
                  <button type="button" onClick={() => void loadWorkspace()} className="bc-btn-secondary rounded-xl px-3 py-2 text-xs font-semibold">Refresh</button>
                </div>
                {matchedJobs.length === 0 ? <p className="py-4 text-sm text-[var(--bc-text-secondary)]">No nearby matching jobs right now.</p> : matchedJobs.slice(0, 6).map(({ job, distanceKm }) => (
                  <div key={job.id} className="flex items-center justify-between gap-3 border-t border-[var(--bc-border)] pt-3">
                    <div className="min-w-0"><p className="text-sm font-semibold truncate">{job.title}</p><p className="text-xs text-[var(--bc-text-secondary)]">{job.categoryName} · {distanceKm.toFixed(1)} km</p></div>
                    <button type="button" onClick={() => void openChatWithParticipant({ customerId: job.customerId, customerName: job.customerName, professionalId: professionalProfile.userId, professionalName: professionalProfile.fullName, professionalPhoto: professionalProfile.photoUrl || '', jobId: job.id })} className="bc-btn-primary rounded-xl px-3 py-2 text-xs font-semibold">Chat</button>
                  </div>
                ))}
              </div>
            </section>
          )}
        </>
      )}
    </div>
  );
}
