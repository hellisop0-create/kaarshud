import React, { useEffect, useState } from 'react';
import { useParams, useNavigate, Link, useLocation } from 'react-router-dom';
import {
  ArrowLeft,
  Star,
  MapPin,
  Award,
  CheckCircle2,
  MessageSquare,
  FileCheck,
} from 'lucide-react';
import { getProfessionalProfile } from '../services/professionals/professionalService';
import { listProfessionalReviews } from '../services/reviews/reviewService';
import { ProfessionalProfile, Review } from '../types/marketplace';
import { useAuth } from '../context/AuthContext';
import { useMarketplace } from '../context/MarketplaceContext';
import { LEVEL_NAMES } from '../config/marketplace';
import { ResilientImage } from '../components/common/ResilientImage';
import { LevelText, StatusText } from '../components/common/StatusText';
import { CardSkeleton, EmptyState } from '../components/common/Feedback';
import { formatRelativeTime } from '../utils/formatters';
import { useLocale } from '../context/LocaleContext';
import { listCompletionReportsForProfessional } from '../services/completionService';

export function ProfessionalPublicProfilePage() {
  const { t } = useLocale();
  const { profId } = useParams<{ profId: string }>();
  const { firebaseUser, userProfile, isAdmin } = useAuth();
  const { openChatWithParticipant, openLoginRequiredModal } = useMarketplace();
  const navigate = useNavigate();
  const location = useLocation();
  const backPath = (location.state as { from?: string } | null)?.from || '/explore';
  const openedFromChat = backPath === '/chats';

  const [pro, setPro] = useState<ProfessionalProfile | null>(null);
  const [reviews, setReviews] = useState<Review[]>([]);
  const [completionCount, setCompletionCount] = useState(0);
  const [satisfiedCount, setSatisfiedCount] = useState(0);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!profId) return;
    setLoading(true);
    Promise.all([
      getProfessionalProfile(profId).catch(() => null),
      listProfessionalReviews(profId).catch(() => []),
      listCompletionReportsForProfessional(profId).catch(() => []),
    ])
      .then(([profile, revList, completionReports]) => {
        setPro(profile);
        setReviews(revList);
        setCompletionCount(completionReports.length);
        setSatisfiedCount(completionReports.filter((report) => Number(report.rating) >= 4).length);
      })
      .finally(() => setLoading(false));
  }, [profId]);

  if (loading) {
    return (
      <div className="max-w-[1000px] mx-auto px-4 sm:px-6 py-10 space-y-6">
        <CardSkeleton rows={5} />
      </div>
    );
  }

  const canView =
    pro && (pro.status === 'approved' || pro.userId === firebaseUser?.uid || isAdmin);

  if (!pro || !canView) {
    return (
      <div className="max-w-[1000px] mx-auto px-4 sm:px-6 py-12">
        <EmptyState
          icon={Award}
          title={t('Professional profile unavailable')}
          description="This profile is either pending admin verification or not publicly accessible."
          actionLabel={t('Back to Explore')}
          onAction={() => navigate('/explore')}
        />
      </div>
    );
  }

  const calculatedRating =
    reviews.length > 0
      ? reviews.reduce((sum, r) => sum + r.rating, 0) / reviews.length
      : pro.averageRating;
  const completedJobs = Math.max(pro.completedJobs || 0, completionCount);
  const satisfiedClients = Math.max(
    pro.satisfiedClients || 0,
    satisfiedCount,
    reviews.filter((review) => review.rating >= 4).length
  );

  return (
    <div className="max-w-[1000px] mx-auto px-4 sm:px-6 py-8 space-y-8">
      <Link
        to={backPath}
        className="inline-flex items-center gap-1.5 text-sm text-[var(--bc-text-secondary)] hover:text-[var(--bc-text-primary)] transition-colors"
      >
        <ArrowLeft className="w-4 h-4" />
        <span>{t('Back to Chat')}</span>
      </Link>

      {/* Profile Header */}
      <section className="bc-surface-elevated rounded-2xl p-6 sm:p-8 space-y-6 bc-blue-glow">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-6">
          <div className="flex items-start gap-4">
            <div className="w-20 h-20 rounded-2xl overflow-hidden shrink-0 border border-[var(--bc-border)] ring-1 ring-[#4DA3FF]/25">
              <ResilientImage
                src={pro.photoUrl}
                alt={pro.fullName}
                fallbackLabel={pro.fullName.slice(0, 2)}
              />
            </div>
            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center gap-3">
                <h1 className="text-2xl font-bold text-[var(--bc-text-primary)]">
                  {pro.fullName}
                </h1>
                <StatusText status={pro.status} />
              </div>
              <p className="text-sm text-[var(--bc-text-secondary)]">
                {t(pro.categoryName)} · {pro.experienceYears} {t('years experience')} ·{' '}
                  {t(LEVEL_NAMES[pro.level] || `Level ${pro.level}`)}
              </p>
              <div className="flex flex-wrap items-center gap-4 text-xs pt-1">
                <LevelText level={pro.level} />
                <span className="inline-flex items-center gap-1 text-[var(--bc-text-primary)] font-semibold tabular-nums">
                  <Star className="w-4 h-4 fill-[#F5B942] text-[#F5B942]" />
                  {calculatedRating > 0 ? calculatedRating.toFixed(1) : 'New'}
                  <span className="text-[var(--bc-text-secondary)] font-normal">
                    ({Math.max(reviews.length, pro.reviewCount)} {t('reviews')})
                  </span>
                </span>
                <span className="inline-flex items-center gap-1 text-[var(--bc-text-secondary)]">
                  <MapPin className="w-3.5 h-3.5 text-[#4DA3FF]" />
                  {pro.serviceArea}
                </span>
              </div>
            </div>
          </div>

          {!openedFromChat && <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => {
                if (!firebaseUser) {
                  openLoginRequiredModal({
                    type: 'open_chat',
                    professionalId: pro.userId,
                    professionalName: pro.fullName,
                    professionalPhoto: pro.photoUrl || '',
                    fallbackPath: `/professionals/${pro.id}`,
                  });
                  return;
                }
                void openChatWithParticipant({
                  customerId: firebaseUser.uid,
                  customerName: userProfile?.fullName || firebaseUser.displayName || 'Customer',
                  customerPhoto: userProfile?.photoUrl || firebaseUser.photoURL || '',
                  professionalId: pro.userId,
                  professionalName: pro.fullName,
                  professionalPhoto: pro.photoUrl || '',
                }).then((conv) => {
                  if (conv && window.innerWidth < 768) {
                    navigate('/chats');
                  }
                });
              }}
              className="bc-btn-primary inline-flex items-center gap-2 px-4 py-2.5 min-h-[44px] rounded-xl text-sm font-semibold whitespace-nowrap shrink-0 cursor-pointer"
            >
              <MessageSquare className="w-4 h-4" />
              <span>{t('Message')} {pro.fullName.split(' ')[0]}</span>
            </button>
          </div>}
        </div>

        {/* Key Stats */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 pt-6 border-t border-[var(--bc-border)] tabular-nums">
          <div>
            <p className="text-xs text-[var(--bc-text-secondary)]">{t('Completed Jobs')}</p>
            <p className="text-xl font-bold text-[var(--bc-text-primary)] mt-0.5">
              {completedJobs}
            </p>
          </div>
          <div>
            <p className="text-xs text-[var(--bc-text-secondary)]">{t('Satisfied Clients')}</p>
            <p className="text-xl font-bold text-[var(--bc-text-primary)] mt-0.5">
              {satisfiedClients}
            </p>
          </div>
          <div>
            <p className="text-xs text-[var(--bc-text-secondary)]">{t('Professional Tier')}</p>
            <p className="text-xl font-bold text-[#4DA3FF] mt-0.5">Level {pro.level}</p>
          </div>
          <div>
            <p className="text-xs text-[var(--bc-text-secondary)]">{t('Service Areas')}</p>
            <p className="text-sm font-semibold text-[var(--bc-text-primary)] mt-1">
              {pro.serviceAreas?.join(', ') || pro.serviceArea}
            </p>
          </div>
        </div>
      </section>

      {/* Bio, Skills & Qualifications */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-6">
        <section className="md:col-span-7 bc-surface rounded-2xl p-6 space-y-4">
          <h2 className="text-lg font-semibold text-[var(--bc-text-primary)]">{t('About')}</h2>
          <p className="text-sm text-[var(--bc-text-secondary)] leading-relaxed whitespace-pre-line">
            {pro.bio || `Verified ${pro.categoryName} specialist on Kaarshud.`}
          </p>

          <div className="pt-4 border-t border-[var(--bc-border)] space-y-2">
            <h3 className="text-xs font-semibold text-[#8CC8FF]">{t('Core Skills & Services')}</h3>
            <p className="text-sm text-[var(--bc-text-primary)]">
              {pro.skills.length > 0 ? pro.skills.join(' · ') : pro.categoryName}
            </p>
          </div>
        </section>

        <section className="md:col-span-5 bc-surface rounded-2xl p-6 space-y-4">
          <h2 className="text-lg font-semibold text-[var(--bc-text-primary)]">
            Qualifications & Credentials
          </h2>
          <ul className="space-y-2.5 text-sm text-[var(--bc-text-secondary)]">
            {pro.qualifications.length > 0 ? (
              pro.qualifications.map((q, i) => (
                <li key={i} className="flex items-start gap-2">
                  <CheckCircle2 className="w-4 h-4 text-[#00B96B] shrink-0 mt-0.5" />
                  <span className="text-[var(--bc-text-primary)]">{q}</span>
                </li>
              ))
            ) : (
              <li>{t('Trade credentials verified during onboarding.')}</li>
            )}
          </ul>
          {pro.certificates.length > 0 && (
            <div className="pt-3 border-t border-[var(--bc-border)] space-y-2">
              <p className="text-xs font-semibold text-[var(--bc-text-secondary)]">
                Uploaded Certificates ({pro.certificates.length})
              </p>
              <div className="flex items-center gap-2 text-xs text-[#00B96B]">
                <FileCheck className="w-4 h-4" />
                <span>{t('Documents verified by Kaarshud Admin')}</span>
              </div>
            </div>
          )}
        </section>
      </div>

      {/* Verified Customer Reviews */}
      <section className="bc-surface rounded-2xl p-6 space-y-5">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-semibold text-[var(--bc-text-primary)]">
            Verified Customer Reviews
          </h2>
          <span className="text-xs text-[var(--bc-text-secondary)] tabular-nums">
            {reviews.length} review{reviews.length === 1 ? '' : 's'}
          </span>
        </div>

        {reviews.length === 0 ? (
          <p className="text-sm text-[var(--bc-text-secondary)]">
            No written reviews yet. Reviews appear automatically once customers complete a booking.
          </p>
        ) : (
          <div className="divide-y divide-[var(--bc-border)]">
            {reviews.map((rev) => (
              <div key={rev.id} className="py-4 first:pt-0 last:pb-0 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-semibold text-[var(--bc-text-primary)]">
                    {rev.customerName}
                  </span>
                  <span className="text-xs text-[var(--bc-text-secondary)]">
                    {formatRelativeTime(rev.createdAt)}
                  </span>
                </div>
                <div className="flex items-center gap-1">
                  {[1, 2, 3, 4, 5].map((n) => (
                    <Star
                      key={n}
                      className={`w-3.5 h-3.5 ${
                        n <= rev.rating
                          ? 'fill-[#F5B942] text-[#F5B942]'
                          : 'text-[var(--bc-border)]'
                      }`}
                    />
                  ))}
                </div>
                {rev.comment && (
                  <p className="text-sm text-[var(--bc-text-secondary)] leading-relaxed">
                    {rev.comment}
                  </p>
                )}
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
