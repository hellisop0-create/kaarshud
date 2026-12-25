import React, { useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Search, X, Briefcase, ArrowRight, Plus } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useMarketplace } from '../context/MarketplaceContext';
import { listPublicOpenJobs } from '../services/jobs/jobService';
import { listProfessionalQuotes, submitQuote } from '../services/quotes/quoteService';
import { createNotification } from '../services/notifications/notificationService';
import { JobRequest, Quote } from '../types/marketplace';
import { calculateDistanceKm } from '../utils/geohash';
import { resolveCityCoordinates } from '../utils/geolocation';
import { formatCurrency } from '../utils/formatters';
import { JobFeedCard } from '../components/cards/JobFeedCard';
import { SubmitQuoteModal } from '../components/modals/SubmitQuoteModal';
import { CustomerProfileModal } from '../components/modals/CustomerProfileModal';
import { CardSkeleton, EmptyState } from '../components/common/Feedback';
import { useLocale } from '../context/LocaleContext';
import heroImage from '../assets/images/hero_blue_collor_1797311884061.jpg';

export function LandingPage() {
  const { t } = useLocale();
  const { firebaseUser, userProfile, professionalProfile, authReady, loadingProfile } = useAuth();
  const { categories, openChatWithParticipant, openLoginRequiredModal } = useMarketplace();
  const navigate = useNavigate();

  const [searchTerm, setSearchTerm] = useState('');
  // Keep the controlled input immediate while allowing the heavier job
  // filtering/card rerender to yield to user interaction.
  const deferredSearchTerm = useDeferredValue(searchTerm);
  const [jobs, setJobs] = useState<JobRequest[]>([]);
  const [myQuotes, setMyQuotes] = useState<Quote[]>([]);
  const [loading, setLoading] = useState(true);
  const hasLoadedJobs = useRef(false);
  const [expandedJobId, setExpandedJobId] = useState<string | null>(null);
  const [chatLoadingJobId, setChatLoadingJobId] = useState<string | null>(null);
  const [quoteModalJob, setQuoteModalJob] = useState<JobRequest | null>(null);
  const [profileCustomer, setProfileCustomer] = useState<{
    id: string;
    name: string;
    photo?: string;
    location: string;
  } | null>(null);
  const [heroImageReady, setHeroImageReady] = useState(false);

  useEffect(() => {
    const enableHeroImage = () => setHeroImageReady(true);
    if (document.readyState === 'complete') {
      const timer = window.setTimeout(enableHeroImage, 300);
      return () => window.clearTimeout(timer);
    }
    window.addEventListener('load', enableHeroImage, { once: true });
    return () => window.removeEventListener('load', enableHeroImage);
  }, []);

  const isApprovedPro = professionalProfile?.status === 'approved';
  const isWorker = userProfile?.role === 'professional' || Boolean(professionalProfile);
  const roleReady = authReady && (!firebaseUser || !loadingProfile);
  const canShowClientActions = roleReady && !isWorker;

  const loadJobs = useCallback(async () => {
    if (!hasLoadedJobs.current) setLoading(true);
    try {
      const openJobs = await listPublicOpenJobs(30);
      setJobs(openJobs);
      if (firebaseUser?.uid && isApprovedPro) {
        const quotes = await listProfessionalQuotes(firebaseUser.uid).catch(() => []);
        setMyQuotes(quotes);
      } else {
        setMyQuotes([]);
      }
    } catch {
      setJobs([]);
    } finally {
      hasLoadedJobs.current = true;
      setLoading(false);
    }
  }, [firebaseUser?.uid, isApprovedPro]);

  useEffect(() => {
    void loadJobs();
  }, [loadJobs]);

  const referenceCoords = useMemo(() => {
    if (professionalProfile?.lat && professionalProfile?.lng) {
      return { lat: professionalProfile.lat, lng: professionalProfile.lng };
    }
    if (userProfile?.location || userProfile?.postcode) {
      return resolveCityCoordinates(userProfile.location || '', userProfile.postcode);
    }
    return null;
  }, [professionalProfile?.lat, professionalProfile?.lng, userProfile?.location, userProfile?.postcode]);

  const normalizedQuery = deferredSearchTerm.trim().toLowerCase();

  const matchingCategories = useMemo(() => {
    if (!normalizedQuery) return [];
    return categories
      .filter(
        (c) =>
          c.active &&
          (c.name.toLowerCase().includes(normalizedQuery) ||
            (c.description || '').toLowerCase().includes(normalizedQuery))
      )
      .slice(0, 3);
  }, [categories, normalizedQuery]);

  const featuredCategories = useMemo(
    () =>
      categories
        .filter((category) => category.active)
        .sort(
          (a, b) =>
            Number(b.popular) - Number(a.popular) || a.displayOrder - b.displayOrder
        )
        .slice(0, 4),
    [categories]
  );

  const filteredJobs = useMemo(() => {
    const withDistance = jobs.map((job) => ({
      job,
      distanceKm:
        referenceCoords && typeof job.lat === 'number' && typeof job.lng === 'number'
          ? calculateDistanceKm(referenceCoords.lat, referenceCoords.lng, job.lat, job.lng)
          : undefined,
    }));

    if (!normalizedQuery) return withDistance;

    return withDistance.filter(({ job }) => {
      const haystack = `${job.title} ${job.categoryName} ${job.description} ${job.approximateLocation} ${job.postcode}`.toLowerCase();
      return haystack.includes(normalizedQuery);
    });
  }, [jobs, normalizedQuery, referenceCoords]);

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
    await loadJobs();
  };

  const handlePostJob = () => {
    if (!firebaseUser) {
      openLoginRequiredModal({ type: 'navigate', path: '/customer/post-job' });
      return;
    }
    navigate('/customer/post-job');
  };

  return (
    <div className="max-w-[1120px] mx-auto px-3.5 sm:px-6 pt-3 sm:pt-5 pb-8 space-y-7 sm:space-y-9">
      <section className="relative isolate overflow-hidden rounded-3xl border border-[var(--bc-border)] bg-[#10151f] p-5 sm:p-8">
        <div aria-hidden="true" className="pointer-events-none absolute inset-0 -z-10">
          {heroImageReady && (
            <img
              src={heroImage}
              alt=""
              width="1797"
              height="1200"
              fetchPriority="low"
              loading="lazy"
              decoding="async"
              sizes="(max-width: 1120px) 100vw, 1120px"
              style={{ transform: 'scaleX(-1)' }}
              className="absolute inset-0 h-full w-full object-cover opacity-[0.45]"
            />
          )}
          <div className="absolute inset-0 bg-gradient-to-r from-[#10151f]/95 via-[#10151f]/80 to-[#10151f]/60" />
        </div>
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-16 -top-24 -z-10 h-64 w-64 rounded-full bg-[#2684FF]/[0.08] blur-3xl"
        />
        <div className="max-w-2xl space-y-4">
          <span className="bc-badge-verified">
            <span className="h-1.5 w-1.5 rounded-full bg-[var(--bc-success)]" />
            {t('Trusted local professionals')}
          </span>
          <div className="space-y-2.5">
            <h1 className="font-display text-3xl sm:text-4xl font-bold tracking-[-0.04em] leading-tight text-white">
              {t('Home projects, handled by the right pros.')}
            </h1>
            <p className="max-w-xl text-sm sm:text-base leading-relaxed text-white/75">
              {t('Find trusted professionals, compare quotes, and get your next project moving.')}
            </p>
          </div>
          <div className={!roleReady ? 'min-h-12' : undefined}>
          {!roleReady ? (
            <div className="flex gap-2.5 pt-1" aria-label={t('Loading...')}>
              <span className="h-11 w-36 animate-pulse rounded-xl bg-white/20" />
              <span className="h-11 w-32 animate-pulse rounded-xl bg-white/10" />
            </div>
          ) : canShowClientActions ? <div className="grid w-full max-w-md grid-cols-2 gap-2 pt-1">
            <Link
              to="/explore"
              className="bc-btn-primary inline-flex min-h-11 min-w-0 w-full items-center justify-center gap-1.5 rounded-xl px-2 py-2.5 text-xs font-semibold whitespace-nowrap sm:gap-2 sm:px-3 sm:text-sm"
            >
              {t('Explore services')}
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
            <button
              type="button"
              onClick={handlePostJob}
              className="bc-btn-secondary inline-flex min-h-11 min-w-0 w-full items-center justify-center gap-1.5 rounded-xl border border-[#4DA3FF]/60 bg-[#172436]/85 px-2 py-2.5 text-xs font-semibold whitespace-nowrap sm:gap-2 sm:px-3 sm:text-sm cursor-pointer"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              {t('Post a job')}
            </button>
          </div> : null}
          </div>
        </div>
      </section>

      {/* Search Bar */}
      <div className="space-y-2">
        <div className="relative">
          <Search
            className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-[var(--bc-text-secondary)] pointer-events-none"
            aria-hidden="true"
          />
          <input
            type="search"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder={t('Search services or jobs...')}
            aria-label={t('Search services or jobs')}
            className="bc-input bc-input-icon pr-10 bg-[var(--bc-bg-secondary)]"
          />
          {searchTerm && (
            <button
              type="button"
              onClick={() => setSearchTerm('')}
              aria-label={t('Clear search')}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 rounded-lg text-[var(--bc-text-secondary)] hover:text-[var(--bc-text-primary)] cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        {matchingCategories.length > 0 && (
          <div className="flex flex-wrap items-center gap-2 px-1">
            <span className="text-xs text-[var(--bc-text-secondary)]">{t('Services')}</span>
            {matchingCategories.map((cat) => (
              <Link
                key={cat.id}
                to={`/explore?category=${cat.id}`}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[var(--bc-bg-card)] border border-[var(--bc-border)] text-xs font-medium text-[#2684FF] hover:border-[#2684FF] transition-colors"
              >
                <span>{cat.name}</span>
                <ArrowRight className="w-3 h-3" />
              </Link>
            ))}
          </div>
        )}
      </div>

      {canShowClientActions && featuredCategories.length > 0 && <section aria-labelledby="featured-services-heading" className="space-y-3">
          <>
          <div className="flex items-end justify-between gap-3">
            <div>
              <p className="text-xs font-medium uppercase tracking-[0.12em] text-[var(--bc-text-secondary)]">
                {t('Find your specialist')}
              </p>
              <h2
                id="featured-services-heading"
                className="mt-1 font-display text-lg sm:text-xl font-bold tracking-tight"
              >
                {t('Popular services')}
              </h2>
            </div>
            <Link
              to="/explore"
              className="inline-flex min-h-10 items-center gap-1 text-sm font-medium text-[var(--bc-text-secondary)] transition-colors hover:text-[var(--bc-text-primary)]"
            >
              {t('See all')}
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {featuredCategories.map((category, index) => (
              <Link
                key={category.id}
                to={`/explore?category=${category.id}`}
                className="bc-service-card group flex min-h-24 items-center gap-4"
              >
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[var(--bc-bg-elevated)] font-display text-sm font-bold text-[var(--bc-text-secondary)]">
                  {String(index + 1).padStart(2, '0')}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block font-display text-sm font-semibold text-[var(--bc-text-primary)]">
                    {category.name}
                  </span>
                  {category.description && (
                    <span className="mt-1 block line-clamp-1 text-xs leading-relaxed text-[var(--bc-text-secondary)]">
                      {category.description}
                    </span>
                  )}
                </span>
                <ArrowRight
                  className="h-4 w-4 shrink-0 text-[var(--bc-text-secondary)] transition-transform group-hover:translate-x-0.5 group-hover:text-[var(--bc-text-primary)]"
                  aria-hidden="true"
                />
              </Link>
            ))}
          </div>
          </>
      </section>}

      {/* Marketplace job feed is visible to customers and approved workers. */}
      <section aria-label="Client job posts" className="min-h-[360px] space-y-3">
        <div className="flex items-end justify-between gap-3">
          <div>
            <p className="text-xs font-medium uppercase tracking-[0.12em] text-[var(--bc-text-secondary)]">
              {t('Marketplace')}
            </p>
            <h2 className="mt-1 font-display text-lg sm:text-xl font-bold tracking-tight">
              {t('Latest job requests')}
            </h2>
          </div>
          {!loading && (
            <span className="font-mono-tabular text-xs text-[var(--bc-text-secondary)]">
              {filteredJobs.length} {t('open')}
            </span>
          )}
        </div>
        {loading ? (
          <CardSkeleton rows={4} />
        ) : filteredJobs.length === 0 ? (
          <EmptyState
            icon={Briefcase}
            title={normalizedQuery ? t('No matching jobs found') : t('No open jobs posted yet')}
            description={
              normalizedQuery
                ? `No open jobs matched "${searchTerm.trim()}". Try another trade or explore local pros.`
                : t('Client service requests will appear here as soon as they are posted.')
            }
            actionLabel={
              normalizedQuery
                ? t('Clear Search')
                : !canShowClientActions
                ? undefined
                : t('Post a Job')
            }
            onAction={
              normalizedQuery
                ? () => setSearchTerm('')
                : !canShowClientActions
                ? undefined
                : handlePostJob
            }
          />
        ) : (
          filteredJobs.map(({ job, distanceKm }) => {
            const isOwnJob = firebaseUser?.uid === job.customerId;
            const normalizeCategory = (value?: string) =>
              (value || '').trim().toLowerCase().replace(/[^a-z0-9]/g, '');
            const workerCategory = normalizeCategory(professionalProfile?.categoryId);
            const workerCategoryName = normalizeCategory(professionalProfile?.categoryName);
            const jobCategory = normalizeCategory(job.categoryId);
            const jobCategoryName = normalizeCategory(job.categoryName);
            const isCompatible = Boolean(
              professionalProfile &&
              (jobCategory === workerCategory ||
                jobCategoryName === workerCategoryName ||
                jobCategory === workerCategoryName ||
                jobCategoryName === workerCategory)
            );
            return (
              <JobFeedCard
                key={job.id}
                job={job}
                distanceKm={distanceKm}
                expanded={expandedJobId === job.id}
                onToggleExpand={() =>
                  setExpandedJobId((prev) => (prev === job.id ? null : job.id))
                }
                onViewProfile={() =>
                  setProfileCustomer({
                    id: job.customerId,
                    name: job.customerName,
                    photo: job.customerPhoto,
                    location: job.approximateLocation,
                  })
                }
                isOwnJob={isOwnJob}
                actionHint={
                  !firebaseUser
                    ? 'Log in as an approved professional to chat.'
                    : professionalProfile && !isOwnJob && !isCompatible
                    ? 'Chat is available for matching trade categories only.'
                    : !isApprovedPro && !isOwnJob
                    ? 'Verified professionals can chat on open jobs.'
                    : undefined
                }
                onChatNow={
                  !firebaseUser
                    ? () =>
                        openLoginRequiredModal({
                          type: 'open_chat',
                          customerId: job.customerId,
                          customerName: job.customerName,
                          customerPhoto: job.customerPhoto || '',
                          jobId: job.id,
                          fallbackPath: '/',
                        })
                    : isApprovedPro && professionalProfile && !isOwnJob && isCompatible
                    ? () => {
                        setChatLoadingJobId(job.id);
                        void openChatWithParticipant({
                          customerId: job.customerId,
                          customerName: job.customerName,
                          customerPhoto: job.customerPhoto || '',
                          professionalId: professionalProfile.userId,
                          professionalName: professionalProfile.fullName,
                          professionalPhoto: professionalProfile.photoUrl || '',
                          jobId: job.id,
                        }).then((conv) => {
                          if (conv && window.innerWidth < 768) {
                            navigate('/chats');
                          }
                        }).finally(() => setChatLoadingJobId(null));
                      }
                    : undefined
                }
                chatLoading={chatLoadingJobId === job.id}
              />
            );
          })
        )}
      </section>

      <CustomerProfileModal
        customer={profileCustomer}
        openJobs={jobs}
        onClose={() => setProfileCustomer(null)}
      />

      <SubmitQuoteModal
        job={quoteModalJob}
        onClose={() => setQuoteModalJob(null)}
        onSubmit={handleQuoteSubmit}
      />
    </div>
  );
}
