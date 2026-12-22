import React, { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Search,
  Plus,
  MessageSquare,
  CalendarCheck,
  Briefcase,
  Star,
  Check,
  X,
  AlertCircle,
  Trash2,
  Loader2,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useMarketplace } from '../../context/MarketplaceContext';
import { listCustomerJobs, updateJobStatus } from '../../services/jobs/jobService';
import { listCustomerQuotes, updateQuoteStatus } from '../../services/quotes/quoteService';
import {
  createBookingFromQuote,
  listBookingsForUser,
  updateBookingStatus,
} from '../../services/bookings/bookingService';
import { submitBookingReview } from '../../services/reviews/reviewService';
import { createNotification } from '../../services/notifications/notificationService';
import { Booking, JobRequest, Quote } from '../../types/marketplace';
import { StatusText, LevelText } from '../../components/common/StatusText';
import { CardSkeleton, EmptyState } from '../../components/common/Feedback';
import { CustomSelect } from '../../components/common/CustomSelect';
import { ConfirmBookingModal } from '../../components/modals/ConfirmBookingModal';
import { RateExperienceModal } from '../../components/modals/RateExperienceModal';
import { formatCurrency, formatRelativeTime } from '../../utils/formatters';
import { useLocale } from '../../context/LocaleContext';

export function CustomerDashboardPage() {
  const { t } = useLocale();
  const { firebaseUser, userProfile } = useAuth();
  const {
    categories,
    settings,
    conversations,
    openChatWithParticipant,
    openExistingConversation,
  } = useMarketplace();
  const navigate = useNavigate();

  const [search, setSearch] = useState('');
  const [jobCategoryFilter, setJobCategoryFilter] = useState('all');
  const [jobStatusFilter, setJobStatusFilter] = useState<'all' | 'completed' | 'not_completed' | 'deleted'>('all');
  const [jobs, setJobs] = useState<JobRequest[]>([]);
  const [quotes, setQuotes] = useState<Quote[]>([]);
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [loading, setLoading] = useState(true);

  const [bookingQuote, setBookingQuote] = useState<Quote | null>(null);
  const [reviewBooking, setReviewBooking] = useState<Booking | null>(null);
  const [feedback, setFeedback] = useState('');
  const [removingJobId, setRemovingJobId] = useState<string | null>(null);
  const [pendingActionId, setPendingActionId] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    if (!firebaseUser?.uid) return;
    setLoading(true);
    try {
      const [myJobs, myQuotes, myBookings] = await Promise.all([
        listCustomerJobs(firebaseUser.uid).catch(() => []),
        listCustomerQuotes(firebaseUser.uid).catch(() => []),
        listBookingsForUser(firebaseUser.uid, 'customerId').catch(() => []),
      ]);
      setJobs(myJobs);
      setQuotes(myQuotes);
      setBookings(myBookings);
    } finally {
      setLoading(false);
    }
  }, [firebaseUser?.uid]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const handleRemoveJob = async (job: JobRequest) => {
    if (!firebaseUser || !['open', 'quoted'].includes(job.status)) return;
    if (!window.confirm(t('Confirm remove job'))) return;

    setRemovingJobId(job.id);
    try {
      await updateJobStatus(job.id, 'cancelled');
      setJobs((current) => current.map((item) => item.id === job.id ? { ...item, status: 'cancelled' } : item));
      setQuotes((current) => current.filter((quote) => quote.jobId !== job.id));
      setFeedback(t('Job removed'));
    } catch {
      setFeedback(t('Could not remove job'));
    } finally {
      setRemovingJobId(null);
    }
  };
  const handleOpenChat = async (
    actionId: string,
    params: Parameters<typeof openChatWithParticipant>[0]
  ) => {
    setPendingActionId(actionId);
    try {
      await openChatWithParticipant(params);
    } catch {
      setFeedback(t('Could not complete action'));
    } finally {
      setPendingActionId(null);
    }
  };
  const handleDeclineQuote = async (quote: Quote) => {
    const actionId = `decline-${quote.id}`;
    setPendingActionId(actionId);
    try {
      await updateQuoteStatus(quote.id, 'declined');
      await createNotification({
        userId: quote.professionalId,
        type: 'quote_declined',
        title: 'Quote Declined',
        body: `Your quote for "${quote.jobTitle}" was declined by the customer.`,
        link: '/professional',
      });
      setFeedback('Quote declined.');
      await loadData();
    } catch {
      setFeedback(t('Could not complete action'));
    } finally {
      setPendingActionId(null);
    }
  };

  const handleConfirmBooking = async (appointmentDate: string) => {
    if (!bookingQuote || !firebaseUser) return;
    const job = jobs.find((j) => j.id === bookingQuote.jobId);
    await createBookingFromQuote({
      quote: bookingQuote,
      customerName: userProfile?.fullName || firebaseUser.displayName || 'Customer',
      categoryName: job?.categoryName || 'Home Service',
      appointmentDate,
      paymentProviderConfigured: settings.paymentProviderConfigured,
    });
    await createNotification({
      userId: bookingQuote.professionalId,
      type: 'booking_confirmed',
      title: 'Booking Confirmed',
      body: `Your quote for "${bookingQuote.jobTitle}" was accepted for ${appointmentDate}.`,
      link: '/professional/bookings',
    });
    setFeedback('Booking confirmed! Exact service address has been shared with your professional.');
    await loadData();
  };

  const handleMarkCompleted = async (booking: Booking) => {
    const actionId = `complete-${booking.id}`;
    setPendingActionId(actionId);
    try {
      await updateBookingStatus(booking.id, 'completed', booking.jobId);
      await createNotification({
        userId: booking.professionalId,
        type: 'booking_completed',
        title: 'Job Marked Completed',
        body: `"${booking.title}" was marked completed by ${booking.customerName}.`,
        link: '/professional/bookings',
      });
      await loadData();
      setReviewBooking({ ...booking, status: 'completed' });
    } catch {
      setFeedback(t('Could not complete action'));
    } finally {
      setPendingActionId(null);
    }
  };

  const handleSubmitReview = async (rating: number, comment: string) => {
    if (!reviewBooking || !firebaseUser) return;
    await submitBookingReview({
      bookingId: reviewBooking.id,
      jobId: reviewBooking.jobId,
      customerId: firebaseUser.uid,
      customerName: userProfile?.fullName || firebaseUser.displayName || 'Customer',
      professionalId: reviewBooking.professionalId,
      rating,
      comment,
    });
    await createNotification({
      userId: reviewBooking.professionalId,
      type: 'new_review',
      title: 'New Customer Review',
      body: `${userProfile?.fullName || 'A customer'} left a ${rating}-star review for "${reviewBooking.title}".`,
      link: `/professionals/${reviewBooking.professionalId}`,
    });
    setFeedback('Thank you! Your verified review has been published.');
    await loadData();
  };

  const filteredJobs = jobs.filter((job) => {
    const matchesCategory = jobCategoryFilter === 'all' || job.categoryId === jobCategoryFilter;
    const matchesStatus =
      jobStatusFilter === 'all' ||
      (jobStatusFilter === 'completed' && job.status === 'completed') ||
      (jobStatusFilter === 'deleted' && job.status === 'cancelled') ||
      (jobStatusFilter === 'not_completed' && !['completed', 'cancelled'].includes(job.status));
    return matchesCategory && matchesStatus;
  });

  return (
    <div className="max-w-[1120px] mx-auto px-3.5 sm:px-6 pt-4 pb-8 space-y-6">
      {/* Compact Top Bar */}
      <section className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="space-y-0.5">
          <h1 className="text-xl font-bold text-[var(--bc-text-primary)]">
            My Jobs & Bookings
          </h1>
          <p className="text-xs text-[var(--bc-text-secondary)]">
            {userProfile?.location
              ? `${userProfile.location}${userProfile.postcode ? ` (${userProfile.postcode})` : ''}`
              : userProfile?.country || 'France'}
          </p>
        </div>

        <div className="flex items-center gap-2.5 w-full sm:w-auto">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              navigate(`/explore?q=${encodeURIComponent(search.trim())}`);
            }}
            className="flex-1 sm:w-64"
          >
            <div className="relative">
              <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-[var(--bc-text-secondary)]" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={t('Search local pros...')}
                className="bc-input bc-input-icon"
              />
            </div>
          </form>

          <Link
            to="/customer/post-job"
            className="bc-btn-primary inline-flex items-center justify-center gap-1.5 px-4 py-2.5 min-h-[44px] rounded-xl text-xs font-semibold whitespace-nowrap shrink-0"
          >
            <Plus className="w-4 h-4" />
            <span>{t('Post Job')}</span>
          </Link>
        </div>
      </section>

      {feedback && (
        <div className="bc-surface-elevated rounded-xl px-4 py-3 flex items-center justify-between gap-3 text-sm text-[#00B96B]">
          <span>{feedback}</span>
          <button
            type="button"
            onClick={() => setFeedback('')}
            className="text-xs text-[var(--bc-text-secondary)] hover:text-[var(--bc-text-primary)] cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

      {loading ? (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <CardSkeleton rows={4} />
          <CardSkeleton rows={4} />
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Job Requests */}
          <section className="lg:col-span-7 space-y-4">
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-lg font-semibold text-[var(--bc-text-primary)]">
                  Your Job Requests
                </h2>
                <span className="text-xs text-[var(--bc-text-secondary)] tabular-nums">{filteredJobs.length} job{filteredJobs.length === 1 ? '' : 's'}</span>
              </div>
              <div className="flex flex-wrap items-center gap-2 w-full">
                <CustomSelect
                  value={jobCategoryFilter}
                  onChange={setJobCategoryFilter}
                  options={[{ value: 'all', label: 'All categories' }, ...categories.filter((category) => category.active).map((category) => ({ value: category.id, label: category.name }))]}
                  ariaLabel="Filter posted jobs by category"
                  className="flex-1 min-w-0 sm:min-w-[170px]"
                />
                <CustomSelect
                  value={jobStatusFilter}
                  onChange={(value) => setJobStatusFilter(value as typeof jobStatusFilter)}
                  options={[
                    { value: 'all', label: 'All jobs' },
                    { value: 'not_completed', label: 'Not completed' },
                    { value: 'completed', label: 'Completed' },
                    { value: 'deleted', label: 'Deleted' },
                  ]}
                  ariaLabel="Filter posted jobs by status"
                  className="flex-1 min-w-0 sm:min-w-[150px]"
                />
              </div>
            </div>

            {filteredJobs.length === 0 ? (
              <EmptyState
                icon={Briefcase}
                title={jobStatusFilter === 'deleted' ? 'No deleted jobs here' : jobStatusFilter === 'completed' ? 'No completed jobs here' : jobStatusFilter === 'not_completed' ? 'No active jobs here' : t('No job requests yet')}
                description="Post your first service request to find verified professionals within 3–5 km."
                actionLabel={jobStatusFilter === 'all' ? 'Post a Job' : undefined}
                onAction={jobStatusFilter === 'all' ? () => navigate('/customer/post-job') : undefined}
              />
            ) : (
              <div className="space-y-4">
                {filteredJobs.map((job) => {
                  const jobQuotes = quotes.filter((q) => q.jobId === job.id);
                  return (
                    <div key={job.id} className="bc-surface rounded-2xl p-5 space-y-4">
                      <div className="flex items-start justify-between gap-4">
                        <div className="space-y-1">
                          <h3 className="text-base font-semibold text-[var(--bc-text-primary)]">
                            {job.title}
                          </h3>
                          <p className="text-xs text-[var(--bc-text-secondary)]">
                            {job.categoryName} · {job.approximateLocation} ·{' '}
                            {formatRelativeTime(job.createdAt)}
                          </p>
                        </div>
                        <div className="flex items-center gap-2">
                          {(job.status === 'open' || job.status === 'quoted') && (
                            <button
                              type="button"
                              onClick={() => void handleRemoveJob(job)}
                              disabled={removingJobId === job.id}
                              aria-label={`${t('Remove job')}: ${job.title}`}
                              title={t('Remove job')}
                              className="inline-flex items-center gap-1.5 rounded-xl border border-[#EF5350]/35 px-2.5 py-2 text-xs font-medium text-[#EF5350] transition-colors hover:border-[#EF5350]/60 hover:bg-[#EF5350]/10 disabled:cursor-wait disabled:opacity-50"
                            >
                              {removingJobId === job.id ? (
                                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                              ) : (
                                <Trash2 className="h-3.5 w-3.5" />
                              )}
                              <span>{removingJobId === job.id ? t('Removing...') : t('Remove job')}</span>
                            </button>
                          )}
                          <StatusText status={job.status} />
                        </div>
                      </div>
                      <p className="text-sm text-[var(--bc-text-secondary)] line-clamp-2 leading-relaxed">
                        {job.description}
                      </p>

                      {false && jobQuotes.length > 0 && (
                        <div className="pt-3 border-t border-[var(--bc-border)] space-y-3">
                          <p className="text-xs font-semibold text-[#8CC8FF]">
                            Incoming Quotes ({jobQuotes.length})
                          </p>
                          <div className="divide-y divide-[var(--bc-border)]">
                            {jobQuotes.map((quote) => (
                              <div key={quote.id} className="py-3 first:pt-0 last:pb-0 space-y-2">
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                  <div className="flex items-center gap-2.5">
                                    <Link
                                      to={`/professionals/${quote.professionalId}`}
                                      className="text-sm font-semibold text-[#4DA3FF] hover:text-[#8CC8FF] hover:underline"
                                    >
                                      {quote.professionalName}
                                    </Link>
                                    <LevelText level={quote.professionalLevel} />
                                  </div>
                                  <div className="flex items-center gap-3">
                                    <span className="text-base font-bold font-mono-tabular text-[var(--bc-text-primary)]">
                                      {formatCurrency(quote.price)}
                                    </span>
                                    <StatusText status={quote.status} />
                                  </div>
                                </div>
                                <p className="text-xs text-[var(--bc-text-secondary)]">
                                  Est. {quote.estimatedDuration} · {quote.description}
                                </p>
                                <div className="flex flex-wrap items-center gap-2 pt-1">
                                  <button
                                    type="button"
                                    onClick={() =>
                                      void handleOpenChat(`quote-chat-${quote.id}`, {
                                        customerId: firebaseUser!.uid,
                                        customerName: userProfile?.fullName || 'Customer',
                                        customerPhoto: userProfile?.photoUrl || '',
                                        professionalId: quote.professionalId,
                                        professionalName: quote.professionalName,
                                        professionalPhoto: quote.professionalPhoto || '',
                                        jobId: job.id,
                                      })
                                    }
                                    disabled={pendingActionId === `quote-chat-${quote.id}`}
                                    className="bc-btn-secondary inline-flex items-center gap-1.5 px-3 py-2 min-h-[38px] rounded-xl text-xs font-medium disabled:opacity-50 cursor-pointer"
                                  >
                                    {pendingActionId === `quote-chat-${quote.id}` ? (
                                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                    ) : (
                                      <MessageSquare className="w-3.5 h-3.5 text-[#4DA3FF]" />
                                    )}
                                    <span>{pendingActionId === `quote-chat-${quote.id}` ? t('Opening chat...') : t('Chat')}</span>
                                  </button>
                                  {quote.status === 'pending' && (
                                    <>
                                      <button
                                        type="button"
                                        onClick={() => setBookingQuote(quote)}
                                        className="bc-btn-primary inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[38px] rounded-xl text-xs font-semibold cursor-pointer"
                                      >
                                        <Check className="w-3.5 h-3.5" />
                                        <span>{t('Accept & Book')}</span>
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => void handleDeclineQuote(quote)}
                                        disabled={pendingActionId === `decline-${quote.id}`}
                                        className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[38px] rounded-xl border border-[var(--bc-border)] text-xs font-medium text-[#EF5350] hover:bg-[#EF5350]/10 disabled:opacity-50 cursor-pointer"
                                      >
                                        {pendingActionId === `decline-${quote.id}` ? (
                                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                        ) : (
                                          <X className="w-3.5 h-3.5" />
                                        )}
                                        <span>{pendingActionId === `decline-${quote.id}` ? t('Declining...') : t('Decline')}</span>
                                      </button>
                                    </>
                                  )}
                                </div>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          {/* Bookings & Recent Chats */}
          <div className="lg:col-span-5 space-y-6">
            {false && <section className="space-y-4">
              <h2 className="text-lg font-semibold text-[var(--bc-text-primary)]">
                Your Bookings
              </h2>
              {bookings.length === 0 ? (
                <div className="bc-surface rounded-2xl p-6 text-center space-y-2">
                  <CalendarCheck className="w-7 h-7 mx-auto text-[#4DA3FF]" />
                  <p className="text-sm font-medium text-[var(--bc-text-primary)]">
                    No active bookings yet
                  </p>
                  <p className="text-xs text-[var(--bc-text-secondary)]">
                    Your active bookings will appear here.
                  </p>
                </div>
              ) : (
                <div className="space-y-3">
                  {bookings.map((b) => (
                    <div key={b.id} className="bc-surface rounded-2xl p-4 sm:p-5 space-y-3">
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <h3 className="text-sm font-semibold text-[var(--bc-text-primary)]">
                            {b.title}
                          </h3>
                          <p className="text-xs text-[var(--bc-text-secondary)] mt-0.5">
                            {b.professionalName} · {b.appointmentDate.replace('T', ' ')}
                          </p>
                        </div>
                        <span className="text-sm font-bold font-mono-tabular text-[var(--bc-text-primary)]">
                          {formatCurrency(b.agreedPrice)}
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                        <StatusText status={b.status} />
                        <span className="text-[var(--bc-text-secondary)]">
                          Payment:{' '}
                          {b.paymentStatus === 'provider_not_configured'
                            ? 'Provider not configured'
                            : b.paymentStatus.replace(/_/g, ' ')}
                        </span>
                      </div>

                      {b.paymentStatus === 'provider_not_configured' && (
                        <p className="flex items-center gap-1.5 text-[11px] text-[var(--bc-text-secondary)]">
                          <AlertCircle className="w-3.5 h-3.5 text-[#F5B942] shrink-0" />
                          Online payment processor is awaiting configuration; settle on completion.
                        </p>
                      )}

                      <div className="flex flex-wrap items-center gap-2 pt-2.5 border-t border-[var(--bc-border)]">
                        <button
                          type="button"
                          onClick={() =>
                            void handleOpenChat(`booking-chat-${b.id}`, {
                              customerId: b.customerId,
                              customerName: b.customerName,
                              professionalId: b.professionalId,
                              professionalName: b.professionalName,
                              jobId: b.jobId,
                            })
                          }
                          disabled={pendingActionId === `booking-chat-${b.id}`}
                          className="bc-btn-secondary inline-flex items-center gap-1.5 px-3 py-2 min-h-[38px] rounded-xl text-xs font-medium disabled:opacity-50 cursor-pointer"
                        >
                          {pendingActionId === `booking-chat-${b.id}` && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                          {pendingActionId === `booking-chat-${b.id}` ? t('Opening chat...') : t('Open Chat')}
                        </button>
                        {(b.status === 'confirmed' || b.status === 'in_progress') && (
                          <button type="button" onClick={() => void handleMarkCompleted(b)} disabled={pendingActionId === `complete-${b.id}`} className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[38px] rounded-xl bg-[#00B96B] hover:bg-[#00B96B]/90 text-white text-xs font-semibold disabled:opacity-50 cursor-pointer">{pendingActionId === `complete-${b.id}` && <Loader2 className="h-3.5 w-3.5 animate-spin" />}{pendingActionId === `complete-${b.id}` ? t('Marking complete...') : t('Mark Completed')}</button>
                        )}
                        {b.status === 'completed' && !b.reviewed && (
                          <button
                            type="button"
                            onClick={() => setReviewBooking(b)}
                            className="bc-btn-primary inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[38px] rounded-xl text-xs font-semibold cursor-pointer"
                          >
                            <Star className="w-3.5 h-3.5" />
                            <span>{t('Rate Experience')}</span>
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>}

            {/* Recent Conversations */}
            <section className="space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-lg font-semibold text-[var(--bc-text-primary)]">
                  Recent Conversations
                </h2>
                <Link to="/chats" className="text-xs text-[#4DA3FF] hover:text-[#8CC8FF]">
                  View inbox
                </Link>
              </div>
              {conversations.length === 0 ? (
                <div className="bc-surface rounded-2xl p-5 text-xs text-[var(--bc-text-secondary)]">
                  No recent conversations yet.
                </div>
              ) : (
                <div className="bc-surface rounded-2xl divide-y divide-[var(--bc-border)] overflow-hidden">
                  {conversations.slice(0, 4).map((c) => (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => openExistingConversation(c.id)}
                      className="w-full text-left px-4 py-3.5 min-h-[56px] hover:bg-[var(--bc-bg-elevated)] transition-colors flex items-center justify-between gap-3 cursor-pointer"
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-[var(--bc-text-primary)] truncate">
                          {c.professionalName}
                        </p>
                        <p className="text-xs text-[var(--bc-text-secondary)] truncate">
                          {c.lastMessage}
                        </p>
                      </div>
                      <span className="text-[11px] text-[var(--bc-text-secondary)] shrink-0">
                        {formatRelativeTime(c.lastMessageAt)}
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </section>
          </div>
        </div>
      )}

      <ConfirmBookingModal
        quote={bookingQuote}
        onClose={() => setBookingQuote(null)}
        onConfirm={handleConfirmBooking}
      />

      <RateExperienceModal
        booking={reviewBooking}
        onClose={() => setReviewBooking(null)}
        onSubmit={handleSubmitReview}
      />
    </div>
  );
}
