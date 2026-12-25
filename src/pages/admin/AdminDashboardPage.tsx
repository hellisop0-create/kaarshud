import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  LayoutDashboard,
  Users,
  Briefcase,
  Award,
  Layers,
  Settings,
  ClipboardList,
  Handshake,
  Search,
  Check,
  X,
  Ban,
  RotateCcw,
  ExternalLink,
  LoaderCircle,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useMarketplace } from '../../context/MarketplaceContext';
import {
  adminListBookings,
  adminListDealOffers,
  adminListWorkCompletionReports,
  adminListJobs,
  adminListLogs,
  adminListProfessionals,
  adminListPromotionRequests,
  adminListQuotes,
  adminListReviews,
  adminListUsers,
  adminReviewProfessional,
  adminReviewPromotion,
  adminSaveCategory,
  adminSavePlatformSettings,
  adminSeedDefaultCategories,
  adminUpdateUserStatus,
  adminSendTestBroadcast,
} from '../../services/admin/adminService';
import {
  AdminLog,
  Booking,
  ChatMessage,
  JobRequest,
  LevelUpgradeRequest,
  ProfessionalProfile,
  ProfessionalStatus,
  Quote,
  Review,
  UserAccount,
  WorkCompletionReport,
} from '../../types/marketplace';
import { StatusText } from '../../components/common/StatusText';
import { CardSkeleton } from '../../components/common/Feedback';
import { formatCurrency, formatDateTime } from '../../utils/formatters';
import { useLocale } from '../../context/LocaleContext';
import { HorizontalScroller } from '../../components/common/HorizontalScroller';

type AdminTab =
  | 'overview'
  | 'professionals'
  | 'promotions'
  | 'customers'
  | 'marketplace'
  | 'deals'
  | 'workdone'
  | 'closeddeals'
  | 'completedjobs'
  | 'earnings'
  | 'settings'
  | 'logs';

function AdminNavScroller({ children }: { children: React.ReactNode }) {
  const contentRef = useRef<HTMLDivElement>(null);
  const trackRef = useRef<HTMLDivElement>(null);
  const [metrics, setMetrics] = useState({ width: 100, left: 0, visible: false });
  const [dragging, setDragging] = useState(false);

  const updateMetrics = useCallback(() => {
    const content = contentRef.current;
    if (!content) return;
    const maxScroll = content.scrollWidth - content.clientWidth;
    const width = maxScroll > 0 ? Math.max(18, (content.clientWidth / content.scrollWidth) * 100) : 100;
    const left = maxScroll > 0 ? (content.scrollLeft / maxScroll) * (100 - width) : 0;
    setMetrics({ width, left, visible: maxScroll > 0 });
  }, []);

  useEffect(() => {
    const content = contentRef.current;
    if (!content) return;
    updateMetrics();
    content.addEventListener('scroll', updateMetrics, { passive: true });
    window.addEventListener('resize', updateMetrics);
    return () => {
      content.removeEventListener('scroll', updateMetrics);
      window.removeEventListener('resize', updateMetrics);
    };
  }, [updateMetrics]);

  const scrollFromPointer = (clientX: number) => {
    const content = contentRef.current;
    const track = trackRef.current;
    if (!content || !track) return;
    const rect = track.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
    content.scrollLeft = ratio * (content.scrollWidth - content.clientWidth);
  };

  return (
    <div className="bc-custom-slider">
      <div ref={contentRef} className="bc-custom-slider-content flex lg:flex-col gap-1 overflow-x-auto pb-1 lg:pb-0">
        {children}
      </div>
      <div
        ref={trackRef}
        className={`bc-custom-slider-track${metrics.visible ? '' : ' is-hidden'}`}
        onPointerDown={(event) => {
          setDragging(true);
          scrollFromPointer(event.clientX);
        }}
        onPointerMove={(event) => {
          if (dragging) scrollFromPointer(event.clientX);
        }}
        onPointerUp={() => setDragging(false)}
        onPointerLeave={() => setDragging(false)}
      >
        <span
          className="bc-custom-slider-thumb"
          style={{ width: `${metrics.width}%`, left: `${metrics.left}%` }}
          onPointerDown={(event) => {
            event.stopPropagation();
            setDragging(true);
          }}
        />
      </div>
    </div>
  );
}

export function AdminDashboardPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const initialTab = (searchParams.get('tab') as AdminTab) || 'overview';

  const { firebaseUser } = useAuth();
  const { t } = useLocale();
  const { categories, settings, refreshMarketplaceConfig } = useMarketplace();

  const [tab, setTab] = useState<AdminTab>(initialTab);
  const [loading, setLoading] = useState(true);
  const [users, setUsers] = useState<UserAccount[]>([]);
  const [professionals, setProfessionals] = useState<ProfessionalProfile[]>([]);
  const [proFilter, setProFilter] = useState<'all' | ProfessionalStatus>('all');
  const [jobs, setJobs] = useState<JobRequest[]>([]);
  const [quotes, setQuotes] = useState<Quote[]>([]);
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [dealOffers, setDealOffers] = useState<ChatMessage[]>([]);
  const [workDoneReports, setWorkDoneReports] = useState<WorkCompletionReport[]>([]);
  const [workDoneFilter, setWorkDoneFilter] = useState<'pending' | 'awaiting' | 'done'>('awaiting');
  const [dealOffersLoadError, setDealOffersLoadError] = useState('');
  const [reviews, setReviews] = useState<Review[]>([]);
  const [promotions, setPromotions] = useState<LevelUpgradeRequest[]>([]);
  const [logs, setLogs] = useState<AdminLog[]>([]);

  const [customerSearch, setCustomerSearch] = useState('');
  const [rejectTarget, setRejectTarget] = useState<{
    type: 'pro' | 'promo';
    item: ProfessionalProfile | LevelUpgradeRequest;
  } | null>(null);
  const [rejectReason, setRejectReason] = useState('');
  const [statusNotice, setStatusNotice] = useState('');
  const [pendingAction, setPendingAction] = useState<string | null>(null);

  // Settings form state
  const [defaultRadius, setDefaultRadius] = useState(settings.defaultMatchingRadiusKm);
  const [maxRadius, setMaxRadius] = useState(settings.maxMatchingRadiusKm);
  const [lvl1, setLvl1] = useState(settings.levelThresholds.level1);
  const [lvl2, setLvl2] = useState(settings.levelThresholds.level2);
  const [lvl3, setLvl3] = useState(settings.levelThresholds.level3);
  const [lvl4, setLvl4] = useState(settings.levelThresholds.level4);
  const [areasText, setAreasText] = useState(settings.supportedAreas.join(', '));

  // New category state
  const [newCatName, setNewCatName] = useState('');
  const [newCatDesc, setNewCatDesc] = useState('');

  useEffect(() => {
    const paramTab = searchParams.get('tab') as AdminTab;
    if (
      ['overview', 'professionals', 'promotions', 'customers', 'marketplace', 'deals', 'workdone', 'closeddeals', 'completedjobs', 'earnings', 'settings', 'logs'].includes(
        paramTab
      )
    ) {
      setTab(paramTab);
    }
  }, [searchParams]);

  const loadAll = useCallback(async () => {
    setLoading(true);
    setDealOffersLoadError('');
    try {
      const [u, p, j, q, b, d, wd, r, pr, l] = await Promise.all([
        adminListUsers().catch(() => []),
        adminListProfessionals().catch(() => []),
        adminListJobs().catch(() => []),
        adminListQuotes().catch(() => []),
        adminListBookings().catch(() => []),
        adminListDealOffers().catch((error: unknown) => {
          setDealOffersLoadError(
            error instanceof Error ? error.message : 'Could not load deal offers.'
          );
          return [];
        }),
        adminListWorkCompletionReports().catch(() => []),
        adminListReviews().catch(() => []),
        adminListPromotionRequests().catch(() => []),
        adminListLogs().catch(() => []),
      ]);
      setUsers(u);
      setProfessionals(p);
      setJobs(j);
      setQuotes(q);
      setBookings(b);
      setDealOffers(d);
      setWorkDoneReports(wd);
      setReviews(r);
      setPromotions(pr);
      setLogs(l);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  useEffect(() => {
    setDefaultRadius(settings.defaultMatchingRadiusKm);
    setMaxRadius(settings.maxMatchingRadiusKm);
    setLvl1(settings.levelThresholds.level1);
    setLvl2(settings.levelThresholds.level2);
    setLvl3(settings.levelThresholds.level3);
    setLvl4(settings.levelThresholds.level4);
    setAreasText(settings.supportedAreas.join(', '));
  }, [settings]);

  const switchTab = (next: AdminTab) => {
    setTab(next);
    setSearchParams(next === 'overview' ? {} : { tab: next });
  };

  const adminId = firebaseUser?.uid || '';
  const adminEmail = firebaseUser?.email || '';

  const filteredCustomers = useMemo(() => {
    const q = customerSearch.trim().toLowerCase();
    return users.filter(
      (u) =>
        !q ||
        u.fullName.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q) ||
        (u.location || '').toLowerCase().includes(q)
    );
  }, [users, customerSearch]);

  const filteredProfessionals = useMemo(() => {
    if (proFilter === 'all') return professionals;
    return professionals.filter((p) => p.status === proFilter);
  }, [professionals, proFilter]);

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    await adminSavePlatformSettings({
      settings: {
        defaultMatchingRadiusKm: Math.min(maxRadius, Math.max(1, defaultRadius)),
        maxMatchingRadiusKm: Math.min(5, Math.max(1, maxRadius)),
        levelThresholds: {
          level1: Number(lvl1) || 80,
          level2: Number(lvl2) || 180,
          level3: Number(lvl3) || 320,
          level4: Number(lvl4) || 500,
        },
        supportedAreas: areasText
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean),
        paymentProviderConfigured: settings.paymentProviderConfigured,
      },
      adminId,
      adminEmail,
    });
    await refreshMarketplaceConfig();
    setStatusNotice('Platform settings saved and logged.');
    await loadAll();
  };

  const handleAddCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCatName.trim()) return;
    const slug = newCatName
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '');
    await adminSaveCategory({
      category: {
        id: slug,
        name: newCatName.trim(),
        slug,
        description: newCatDesc.trim(),
        iconName: 'Wrench',
        active: true,
        popular: false,
        displayOrder: categories.length + 1,
      },
      adminId,
      adminEmail,
    });
    try {
      setNewCatName('');
      setNewCatDesc('');
      await refreshMarketplaceConfig();
      setStatusNotice('Service category saved.');
    } catch (error) {
      setStatusNotice(error instanceof Error ? error.message : 'Could not refresh service categories.');
    }
  };

  const handleRejectSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rejectTarget) return;
    if (rejectTarget.type === 'pro') {
      const pro = rejectTarget.item as ProfessionalProfile;
      await adminReviewProfessional({
        profId: pro.id,
        status: 'rejected',
        rejectionReason: rejectReason.trim(),
        adminId,
        adminEmail,
      });
    } else {
      const req = rejectTarget.item as LevelUpgradeRequest;
      await adminReviewPromotion({
        request: req,
        decision: 'rejected',
        rejectionReason: rejectReason.trim(),
        adminId,
        adminEmail,
      });
    }
    setRejectTarget(null);
    setRejectReason('');
    await loadAll();
  };

  const navItems: { id: AdminTab; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
    { id: 'overview', label: 'Overview', icon: LayoutDashboard },
    { id: 'professionals', label: 'Professionals', icon: Briefcase },
    { id: 'promotions', label: 'Promotions', icon: Award },
    { id: 'customers', label: 'Customers', icon: Users },
    { id: 'marketplace', label: 'Marketplace', icon: Layers },
    { id: 'deals', label: 'Deal Offers', icon: Handshake },
    { id: 'workdone', label: 'Work Done', icon: Check },
    { id: 'closeddeals', label: 'Closed Deals', icon: Check },
    { id: 'earnings', label: 'Worker Earnings', icon: Briefcase },
    { id: 'settings', label: 'Settings', icon: Settings },
    { id: 'logs', label: 'Audit Logs', icon: ClipboardList },
  ];

  const stats = [
    { label: 'Total Customers', value: users.filter((u) => u.role === 'customer').length },
    { label: 'Total Professionals', value: professionals.length },
    {
      label: 'Pending Applications',
      value: professionals.filter((p) => p.status === 'pending').length,
      accent: 'text-[#F5B942]',
    },
    {
      label: 'Approved Pros',
      value: professionals.filter((p) => p.status === 'approved').length,
      accent: 'text-[#00B96B]',
    },
    {
      label: 'Suspended Pros',
      value: professionals.filter((p) => p.status === 'suspended').length,
    },
    {
      label: 'Active Jobs',
      value: jobs.filter((j) => ['open', 'quoted', 'booked'].includes(j.status)).length,
      accent: 'text-[#4DA3FF]',
    },
    {
      label: 'Completed Jobs',
      value: new Set(bookings.filter((b) => b.status === 'completed').map((b) => b.jobId)).size + new Set(workDoneReports.map((r) => r.requestId)).size,
      onClick: () => switchTab('completedjobs'),
    },
    {
      label: 'Active Bookings',
      value: bookings.filter((b) => ['pending', 'confirmed', 'in_progress'].includes(b.status))
        .length,
    },
    { label: 'Total Reviews', value: reviews.length },
    {
      label: 'Pending Promotions',
      value: promotions.filter((p) => p.status === 'pending').length,
      accent: 'text-[#8CC8FF]',
    },
  ];

  const hireRequests = dealOffers
    .filter((offer) => offer.type === 'hire_request')
    .sort((a, b) => {
      const aTime = a.createdAt && 'toDate' in a.createdAt ? a.createdAt.toDate().getTime() : 0;
      const bTime = b.createdAt && 'toDate' in b.createdAt ? b.createdAt.toDate().getTime() : 0;
      return bTime - aTime;
    });
  const pendingHireRequests = hireRequests.filter(
    (request) => !workDoneReports.some((report) => report.requestId === request.id)
  );
  const filteredWorkDoneReports = [...workDoneReports]
    .filter((report) => (workDoneFilter === 'done' ? Boolean(report.rating) : workDoneFilter === 'awaiting' ? !report.rating : false))
    .sort((a, b) => {
      const aTime = a.createdAt && 'toDate' in a.createdAt ? a.createdAt.toDate().getTime() : a.createdAt instanceof Date ? a.createdAt.getTime() : 0;
      const bTime = b.createdAt && 'toDate' in b.createdAt ? b.createdAt.toDate().getTime() : b.createdAt instanceof Date ? b.createdAt.getTime() : 0;
      return bTime - aTime;
    });
  const closedBookings = bookings.filter((booking) => booking.status === 'completed');
  const uniqueCompletedBookings = Array.from(new Map(closedBookings.map((booking) => [booking.jobId, booking])).values());
  const uniqueCompletedReports = Array.from(new Map(workDoneReports.map((report) => [report.requestId, report])).values());
  const completedDealCount = uniqueCompletedBookings.length + uniqueCompletedReports.length;
  const completedCategoryCounts = [...uniqueCompletedBookings.map((b) => b.categoryName || 'Uncategorised'), ...uniqueCompletedReports.map((r) => jobs.find((j) => j.id === r.jobId)?.categoryName || 'Legacy / Uncategorized')].reduce<Record<string, number>>((counts, category) => {
    counts[category] = (counts[category] || 0) + 1;
    return counts;
  }, {});
  const workerEarnings = professionals.map((worker) => {
    const bookingEarnings = closedBookings.filter((booking) => booking.professionalId === worker.userId);
    const chatEarnings = workDoneReports.filter((report) => report.professionalId === worker.userId);
    return {
      worker,
      amount: bookingEarnings.reduce((sum, booking) => sum + booking.agreedPrice, 0) + chatEarnings.reduce((sum, report) => sum + report.amount, 0),
      deals: bookingEarnings.length + chatEarnings.length,
    };
  }).filter((entry) => entry.deals > 0).sort((a, b) => b.amount - a.amount);

  return (
    <div className="max-w-[1280px] mx-auto px-4 sm:px-6 py-8">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Sidebar Navigation */}
        <aside className="lg:col-span-3 bc-surface-elevated rounded-2xl p-3 space-y-1 bc-blue-glow">
          <div className="px-3 py-3 border-b border-[var(--bc-border)] mb-2">
            <p className="text-[11px] font-semibold text-[#8CC8FF]">{t('Kaarshud Operations')}</p>
            <h1 className="text-base font-bold text-[var(--bc-text-primary)] mt-0.5">
              Admin Console
            </h1>
            <p className="text-xs text-[var(--bc-text-secondary)] truncate">{adminEmail}</p>
          </div>
          <AdminNavScroller>
              {navItems.map((item) => {
              const Icon = item.icon;
              const active = tab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => switchTab(item.id)}
                  className={`flex items-center gap-2.5 px-3.5 py-2.5 min-h-[42px] rounded-xl text-sm font-medium whitespace-nowrap transition-all cursor-pointer ${
                    active
                      ? 'bc-btn-primary font-semibold'
                      : 'text-[var(--bc-text-secondary)] hover:text-[var(--bc-text-primary)] hover:bg-[var(--bc-bg-elevated)]'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span>{t(item.label)}</span>
                </button>
              );
              })}
          </AdminNavScroller>
        </aside>

        {/* Main Panel */}
        <div className="lg:col-span-9 space-y-6">
          {statusNotice && (
            <div className="bc-surface-elevated rounded-xl px-4 py-3 flex items-center justify-between text-xs text-[#00B96B]">
              <span>{statusNotice}</span>
              <button
                type="button"
                onClick={() => setStatusNotice('')}
                className="text-[var(--bc-text-secondary)] hover:text-[var(--bc-text-primary)] cursor-pointer"
              >
                Dismiss
              </button>
            </div>
          )}

          {loading ? (
            <CardSkeleton rows={5} />
          ) : tab === 'overview' ? (
            <section className="space-y-6">
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4 tabular-nums">
                {stats.map((s) => (
                  <div key={s.label} onClick={s.onClick} className={`bc-surface rounded-2xl p-4 space-y-1 ${s.onClick ? 'cursor-pointer hover:border-[#4DA3FF]/60' : ''}`}>
                    <p className="text-xs text-[var(--bc-text-secondary)]">{s.label}</p>
                    <p className={`text-2xl font-bold ${s.accent || 'text-[var(--bc-text-primary)]'}`}>
                      {s.value}
                    </p>
                  </div>
                ))}
              </div>

              <div className="bc-surface rounded-2xl p-6 space-y-3">
                <h2 className="text-base font-semibold text-[var(--bc-text-primary)]">
                  Recent Admin Audit Activity
                </h2>
                {logs.length === 0 ? (
                  <p className="text-xs text-[var(--bc-text-secondary)]">
                    No admin actions recorded yet.
                  </p>
                ) : (
                  <div className="divide-y divide-[var(--bc-border)] text-xs">
                    {logs.slice(0, 6).map((log) => (
                      <div key={log.id} className="py-2.5 flex items-center justify-between gap-4">
                        <span className="text-[var(--bc-text-primary)]">
                          <strong className="text-[#8CC8FF]">{log.action}</strong> · {log.details}
                        </span>
                        <span className="text-[var(--bc-text-secondary)] shrink-0">
                          {formatDateTime(log.createdAt)}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </section>
          ) : tab === 'professionals' ? (
            <section className="space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <h2 className="text-xl font-bold text-[var(--bc-text-primary)]">
                  Professional Applications & Directory
                </h2>
                <HorizontalScroller className="flex items-center gap-1.5">
                  {(['all', 'pending', 'approved', 'rejected', 'suspended'] as const).map(
                    (statusKey) => (
                      <button
                        key={statusKey}
                        type="button"
                        onClick={() => setProFilter(statusKey)}
                        className={`px-3 py-1.5 min-h-[36px] rounded-xl text-xs font-medium capitalize whitespace-nowrap transition-colors cursor-pointer ${
                          proFilter === statusKey
                            ? 'bc-btn-primary'
                            : 'bc-btn-secondary text-[var(--bc-text-secondary)]'
                        }`}
                      >
                        {statusKey}
                      </button>
                    )
                  )}
                </HorizontalScroller>
              </div>

              {filteredProfessionals.length === 0 ? (
                <div className="bc-surface rounded-2xl p-6 text-sm text-[var(--bc-text-secondary)]">
                  No professional profiles match this filter.
                </div>
              ) : (
                filteredProfessionals.map((pro) => (
                  <div key={pro.id} className="bc-surface rounded-2xl p-5 space-y-4">
                    <div className="flex flex-wrap items-start justify-between gap-4">
                      <div>
                        <h3 className="text-base font-semibold text-[var(--bc-text-primary)]">
                          {pro.fullName}
                        </h3>
                        <p className="text-xs text-[var(--bc-text-secondary)] mt-0.5">
                          {pro.categoryName} · {pro.serviceArea} · {pro.experienceYears} yrs · Level{' '}
                          {pro.level}
                        </p>
                      </div>
                      <StatusText status={pro.status} />
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs text-[var(--bc-text-secondary)]">
                      <div>
                        <span className="font-semibold text-[var(--bc-text-primary)]">Skills:</span>{' '}
                        {pro.skills.join(', ') || 'None listed'}
                      </div>
                      <div>
                        <span className="font-semibold text-[var(--bc-text-primary)]">
                          Qualifications:
                        </span>{' '}
                        {pro.qualifications.join(', ') || 'None listed'}
                      </div>
                    </div>

                    {pro.certificates.length > 0 && (
                      <div className="flex flex-wrap gap-3 text-xs">
                        {pro.certificates.map((url, idx) => (
                          <a
                            key={idx}
                            href={url}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 text-[#4DA3FF] hover:text-[#8CC8FF] hover:underline"
                          >
                            <span>Certificate {idx + 1}</span>
                            <ExternalLink className="w-3 h-3" />
                          </a>
                        ))}
                      </div>
                    )}

                    <div className="flex flex-wrap items-center gap-2 pt-2.5 border-t border-[var(--bc-border)]">
                      {pro.status !== 'approved' && (
                        <button
                          type="button"
                          onClick={() => {
                            setPendingAction(`approve-pro-${pro.id}`);
                            void adminReviewProfessional({
                              profId: pro.id,
                              status: 'approved',
                              adminId,
                              adminEmail,
                            }).then(loadAll).finally(() => setPendingAction(null));
                          }}
                          disabled={pendingAction === `approve-pro-${pro.id}`}
                          aria-busy={pendingAction === `approve-pro-${pro.id}`}
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[38px] rounded-xl bg-[#00B96B] hover:bg-[#00B96B]/90 text-white text-xs font-semibold cursor-pointer disabled:opacity-60 disabled:cursor-wait"
                        >
                          {pendingAction === `approve-pro-${pro.id}` ? <LoaderCircle className="w-3.5 h-3.5 animate-spin" /> : <Check className="w-3.5 h-3.5" />}
                          <span>{pendingAction === `approve-pro-${pro.id}` ? 'Approving...' : 'Approve'}</span>
                        </button>
                      )}
                      {pro.status === 'pending' && (
                        <button
                          type="button"
                          onClick={() => setRejectTarget({ type: 'pro', item: pro })}
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[38px] rounded-xl border border-[#EF5350]/40 text-[#EF5350] hover:bg-[#EF5350]/10 text-xs font-semibold cursor-pointer"
                        >
                          <X className="w-3.5 h-3.5" />
                          <span>Reject</span>
                        </button>
                      )}
                      {pro.status === 'approved' && (
                        <button
                          type="button"
                          onClick={() => {
                            setPendingAction(`suspend-pro-${pro.id}`);
                            void adminReviewProfessional({
                              profId: pro.id,
                              status: 'suspended',
                              rejectionReason: 'Suspended by administrator',
                              adminId,
                              adminEmail,
                            }).then(loadAll).finally(() => setPendingAction(null));
                          }}
                          disabled={pendingAction === `suspend-pro-${pro.id}`}
                          aria-busy={pendingAction === `suspend-pro-${pro.id}`}
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[38px] rounded-xl border border-[#EF5350]/40 text-[#EF5350] hover:bg-[#EF5350]/10 text-xs font-semibold cursor-pointer disabled:opacity-60 disabled:cursor-wait"
                        >
                          {pendingAction === `suspend-pro-${pro.id}` ? <LoaderCircle className="w-3.5 h-3.5 animate-spin" /> : <Ban className="w-3.5 h-3.5" />}
                          <span>{pendingAction === `suspend-pro-${pro.id}` ? 'Suspending...' : 'Suspend'}</span>
                        </button>
                      )}
                    </div>
                  </div>
                ))
              )}
            </section>
          ) : tab === 'promotions' ? (
            <section className="space-y-4">
              <h2 className="text-xl font-bold text-[var(--bc-text-primary)]">
                Level Promotion Requests
              </h2>
              {promotions.length === 0 ? (
                <div className="bc-surface rounded-2xl p-6 text-sm text-[var(--bc-text-secondary)]">
                  No level upgrade requests submitted yet.
                </div>
              ) : (
                promotions.map((req) => (
                  <div key={req.id} className="bc-surface rounded-2xl p-5 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-4">
                      <div>
                        <h3 className="text-base font-semibold text-[var(--bc-text-primary)]">
                          {req.professionalName}
                        </h3>
                        <p className="text-xs text-[var(--bc-text-secondary)] tabular-nums mt-0.5">
                          Level {req.currentLevel} → Level {req.requestedLevel} ·{' '}
                          {req.satisfiedClients} satisfied clients · {req.completedJobs} completed
                          jobs · {req.averageRating.toFixed(1)} rating
                        </p>
                      </div>
                      <StatusText status={req.status} />
                    </div>
                    {req.status === 'pending' && (
                      <div className="flex items-center gap-2 pt-2.5 border-t border-[var(--bc-border)]">
                        <button
                          type="button"
                          onClick={() =>
                            void adminReviewPromotion({
                              request: req,
                              decision: 'approved',
                              adminId,
                              adminEmail,
                            }).then(loadAll)
                          }
                          className="px-4 py-2 min-h-[38px] rounded-xl bg-[#00B96B] hover:bg-[#00B96B]/90 text-white text-xs font-semibold cursor-pointer"
                        >
                          Approve Promotion
                        </button>
                        <button
                          type="button"
                          onClick={() => setRejectTarget({ type: 'promo', item: req })}
                          className="px-4 py-2 min-h-[38px] rounded-xl border border-[#EF5350]/40 text-[#EF5350] hover:bg-[#EF5350]/10 text-xs font-semibold cursor-pointer"
                        >
                          Reject
                        </button>
                      </div>
                    )}
                  </div>
                ))
              )}
            </section>
          ) : tab === 'customers' ? (
            <section className="space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <h2 className="text-xl font-bold text-[var(--bc-text-primary)]">
                  User Accounts
                </h2>
                <div className="relative w-full sm:w-64">
                  <Search className="w-4 h-4 absolute left-3.5 top-3.5 text-[var(--bc-text-secondary)]" />
                  <input
                    type="text"
                    value={customerSearch}
                    onChange={(e) => setCustomerSearch(e.target.value)}
                    placeholder="Search users..."
                    className="bc-input bc-input-icon text-xs"
                  />
                </div>
              </div>

              <div className="bc-surface rounded-2xl overflow-x-auto">
                <table className="w-full text-left text-xs border-collapse">
                  <thead>
                    <tr className="border-b border-[var(--bc-border)] text-[var(--bc-text-secondary)]">
                      <th className="py-3.5 px-4 font-medium">Name</th>
                      <th className="py-3.5 px-4 font-medium">Email</th>
                      <th className="py-3.5 px-4 font-medium">Role</th>
                      <th className="py-3.5 px-4 font-medium">Status</th>
                      <th className="py-3.5 px-4 font-medium text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--bc-border)]">
                    {filteredCustomers.map((u) => (
                      <tr key={u.uid} className="hover:bg-[var(--bc-bg-elevated)]/50">
                        <td className="py-3.5 px-4 font-medium text-[var(--bc-text-primary)]">
                          {u.fullName}
                        </td>
                        <td className="py-3.5 px-4 text-[var(--bc-text-secondary)]">{u.email}</td>
                        <td className="py-3.5 px-4 capitalize text-[var(--bc-text-secondary)]">
                          {u.role}
                        </td>
                        <td className="py-3.5 px-4">
                          <StatusText status={u.accountStatus} />
                        </td>
                        <td className="py-3.5 px-4 text-right">
                          {u.accountStatus === 'active' ? (
                            <button
                              type="button"
                              onClick={() =>
                                void adminUpdateUserStatus({
                                  userId: u.uid,
                                  accountStatus: 'suspended',
                                  adminId,
                                  adminEmail,
                                }).then(loadAll)
                              }
                              className="inline-flex items-center gap-1 text-[#EF5350] hover:underline cursor-pointer"
                            >
                              <Ban className="w-3.5 h-3.5" />
                              <span>Suspend</span>
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() =>
                                void adminUpdateUserStatus({
                                  userId: u.uid,
                                  accountStatus: 'active',
                                  adminId,
                                  adminEmail,
                                }).then(loadAll)
                              }
                              className="inline-flex items-center gap-1 text-[#00B96B] hover:underline cursor-pointer"
                            >
                              <RotateCcw className="w-3.5 h-3.5" />
                              <span>Restore</span>
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          ) : tab === 'marketplace' ? (
            <section className="space-y-6">
              <div className="bc-surface rounded-2xl p-6 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <h2 className="text-lg font-semibold text-[var(--bc-text-primary)]">
                    Service Categories ({categories.length})
                  </h2>
                  <button
                    type="button"
                    onClick={() =>
                      void adminSeedDefaultCategories(adminId, adminEmail).then(() => {
                        void refreshMarketplaceConfig();
                        setStatusNotice('Default 11 service categories synced to Firestore.');
                      })
                    }
                    className="bc-btn-secondary px-3.5 py-2 min-h-[38px] rounded-xl text-xs font-medium text-[#8CC8FF] cursor-pointer"
                  >
                    Sync Default Categories
                  </button>
                </div>

                <form onSubmit={handleAddCategory} className="grid grid-cols-1 sm:grid-cols-12 gap-3">
                  <input
                    type="text"
                    required
                    value={newCatName}
                    onChange={(e) => setNewCatName(e.target.value)}
                    placeholder="Category name (e.g., Solar Maintenance)"
                    className="sm:col-span-4 bc-input text-xs"
                  />
                  <input
                    type="text"
                    value={newCatDesc}
                    onChange={(e) => setNewCatDesc(e.target.value)}
                    placeholder="Short description..."
                    className="sm:col-span-6 bc-input text-xs"
                  />
                  <button
                    type="submit"
                    className="sm:col-span-2 bc-btn-primary px-4 py-2 min-h-[44px] rounded-xl text-xs font-semibold cursor-pointer"
                  >
                    Add Category
                  </button>
                </form>

                <div className="divide-y divide-[var(--bc-border)] text-xs">
                  {categories.map((cat) => (
                    <div key={cat.id} className="py-3 flex items-center justify-between gap-4">
                      <div>
                        <span className="font-semibold text-[var(--bc-text-primary)]">
                          {cat.name}
                        </span>
                        <span className="text-[var(--bc-text-secondary)] ml-2">
                          {cat.description}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          void adminSaveCategory({
                            category: { ...cat, active: !cat.active },
                            adminId,
                            adminEmail,
                          }).then(refreshMarketplaceConfig)
                        }
                        className={`px-3 py-1.5 rounded-lg text-xs font-medium cursor-pointer ${
                          cat.active
                            ? 'text-[#00B96B] bg-[#00B96B]/10'
                            : 'text-[#EF5350] bg-[#EF5350]/10'
                        }`}
                      >
                        {cat.active ? 'Active' : 'Disabled'}
                      </button>
                    </div>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div className="bc-surface rounded-2xl p-5 space-y-3">
                  <h3 className="text-sm font-semibold text-[var(--bc-text-primary)]">
                    Recent Jobs ({jobs.length})
                  </h3>
                  <div className="divide-y divide-[var(--bc-border)] text-xs">
                    {jobs.slice(0, 6).map((j) => (
                      <div key={j.id} className="py-2.5 flex items-center justify-between gap-2">
                        <span className="truncate text-[var(--bc-text-primary)]">{j.title}</span>
                        <StatusText status={j.status} />
                      </div>
                    ))}
                  </div>
                </div>
                <div className="bc-surface rounded-2xl p-5 space-y-3">
                  <h3 className="text-sm font-semibold text-[var(--bc-text-primary)]">
                    Recent Bookings ({bookings.length}) · Quotes ({quotes.length})
                  </h3>
                  <div className="divide-y divide-[var(--bc-border)] text-xs">
                    {bookings.slice(0, 6).map((b) => (
                      <div key={b.id} className="py-2.5 flex items-center justify-between gap-2">
                        <span className="truncate text-[var(--bc-text-primary)]">
                          {b.title} ({formatCurrency(b.agreedPrice)})
                        </span>
                        <StatusText status={b.status} />
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </section>
          ) : tab === 'deals' ? (
            <section className="bc-surface min-w-0 overflow-hidden rounded-2xl p-4 sm:p-6 space-y-4">
              <div>
                <h2 className="text-xl font-bold text-[var(--bc-text-primary)]">{t('Chat Deal Offers')}</h2>
                <p className="text-xs text-[var(--bc-text-secondary)] mt-1">{t('Offers sent between customers and professionals. Up to 500 most recent offers are shown.')}</p>
                <div className="mt-3 flex flex-wrap gap-2 text-xs">
                  <span className="rounded-lg bg-[#00B96B]/10 px-3 py-2 font-semibold text-[#00B96B]">
                    {t('Accepted deals:')} {dealOffers.filter((offer) => offer.offerStatus === 'accepted').length}
                  </span>
                  <span className="rounded-lg bg-[var(--bc-bg-elevated)] px-3 py-2 font-semibold text-[var(--bc-text-secondary)]">
                    {t('Total offers:')} {dealOffers.length}
                  </span>
                </div>
              </div>
              {dealOffersLoadError ? (
                <p className="rounded-xl bg-[#EF5350]/10 px-4 py-3 text-sm text-[#EF5350]">
                  Deal offers could not be loaded: {dealOffersLoadError}
                </p>
              ) : dealOffers.length === 0 ? (
                <p className="py-5 text-sm text-[var(--bc-text-secondary)]">{t('No chat price offers yet.')}</p>
              ) : (
                <div className="divide-y divide-[var(--bc-border)]">
                  {dealOffers.map((offer) => (
                    <div key={`${offer.conversationId}-${offer.id}`} className="min-w-0 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="min-w-0 flex-1">
                        <p className="break-words font-semibold text-[var(--bc-text-primary)]">
                          {offer.offerCustomerName || 'Customer'} <span className="text-[var(--bc-text-secondary)]">↔</span> {offer.offerProfessionalName || 'Professional'}
                        </p>
                        <p className="break-words text-xs text-[var(--bc-text-secondary)] mt-1">
                          {offer.senderName} offered {formatCurrency(offer.offerAmount || 0)} · {formatDateTime(offer.createdAt)}
                        </p>
                        <p className="mt-1 break-all text-[11px] text-[var(--bc-text-secondary)]">Conversation: {offer.conversationId}</p>
                      </div>
                      <span className={`shrink-0 self-start sm:self-auto rounded-full px-3 py-1.5 text-xs font-semibold ${offer.offerStatus === 'accepted' ? 'bg-[#00B96B]/10 text-[#00B96B]' : offer.offerStatus === 'rejected' ? 'bg-[#EF5350]/10 text-[#EF5350]' : 'bg-[#F5B942]/10 text-[#F5B942]'}`}>
                        {offer.offerStatus || 'pending'}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </section>
          ) : tab === 'workdone' ? (
            <section className="bc-surface min-w-0 overflow-hidden rounded-2xl p-4 sm:p-6 space-y-4">
              <div>
                <h2 className="text-xl font-bold text-[var(--bc-text-primary)]">Work Done Reports</h2>
                <p className="text-xs text-[var(--bc-text-secondary)] mt-1">Clients who confirmed that their hired work is complete. Reports awaiting review are shown here.</p>
              </div>
              <div className="flex flex-wrap gap-2">
                {([
                  ['pending', 'Pending', pendingHireRequests.length],
                  ['awaiting', 'Awaiting Review', workDoneReports.filter((report) => !report.rating).length],
                  ['done', 'Done', workDoneReports.filter((report) => Boolean(report.rating)).length],
                ] as const).map(([key, label, count]) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setWorkDoneFilter(key)}
                    className={`rounded-lg px-3 py-2 text-xs font-semibold ${workDoneFilter === key ? 'bc-btn-primary' : 'bg-[var(--bc-bg-elevated)] text-[var(--bc-text-secondary)]'}`}
                  >
                    {label} ({count})
                  </button>
                ))}
              </div>
              {workDoneFilter !== 'pending' && filteredWorkDoneReports.length > 0 && (
                <div className="divide-y divide-[var(--bc-border)] rounded-xl border border-[var(--bc-border)] px-4">
                  {filteredWorkDoneReports.map((report) => (
                    <div key={report.id} className="py-4 space-y-1">
                      <p className="font-semibold text-[var(--bc-text-primary)]">{report.customerName} ↔ {report.professionalName}</p>
                      <p className="text-sm text-[var(--bc-text-primary)]">{report.workDetails || 'Completed hired work'}</p>
                      <p className="text-xs text-[var(--bc-text-secondary)]">{formatCurrency(report.amount)} · Scheduled: {report.scheduledTime || 'Not specified'}</p>
                      <span className="inline-flex rounded-full bg-[#F5B942]/10 px-3 py-1 text-xs font-semibold text-[#F5B942]">{report.rating ? `Reviewed: ${report.rating}/5` : 'Awaiting review'}</span>
                    </div>
                    ))}
                </div>
              )}
              {workDoneFilter === 'pending' && (pendingHireRequests.length === 0 ? <p className="py-5 text-sm text-[var(--bc-text-secondary)]">No pending work yet.</p> : (
                <div className="divide-y divide-[var(--bc-border)]">
                  {pendingHireRequests.map((request) => {
                    const report = workDoneReports.find((item) => item.requestId === request.id);
                    const today = new Date();
                    const todayKey = [today.getFullYear(), String(today.getMonth() + 1).padStart(2, '0'), String(today.getDate()).padStart(2, '0')].join('-');
                    const dealDay = request.hireDateTime?.slice(0, 10) || '';
                    const status = request.offerStatus === 'rejected' ? 'declined' : dealDay < todayKey ? 'expired' : report ? (report.rating ? 'work done' : 'work done — awaiting review') : 'pending';
                    const statusClass = status === 'work done' ? 'bg-[#00B96B]/10 text-[#00B96B]' : status === 'declined' ? 'bg-[#EF5350]/10 text-[#EF5350]' : status === 'expired' ? 'bg-[var(--bc-bg-elevated)] text-[var(--bc-text-secondary)]' : 'bg-[#F5B942]/10 text-[#F5B942]';
                    return (
                    <div key={request.id} className="py-4 space-y-1">
                      <p className="font-semibold text-[var(--bc-text-primary)]">{request.offerCustomerName || 'Customer'} ↔ {request.offerProfessionalName || 'Professional'}</p>
                      <p className="text-sm text-[var(--bc-text-primary)]">{request.hireDetails || 'Hire request'}</p>
                      <p className="text-xs text-[var(--bc-text-secondary)]">{formatCurrency(request.offerAmount || 0)} · Scheduled: {request.hireDateTime || 'Not specified'} · Sent {formatDateTime(request.createdAt)}{report?.rating ? ` · Rating: ${report.rating}/5` : ''}</p>
                      <span className={`inline-flex rounded-full px-3 py-1 text-xs font-semibold ${statusClass}`}>{status}</span>
                    </div>
                    );
                  })}
                </div>
              ))}
            </section>
          ) : tab === 'completedjobs' ? (
            <section className="bc-surface rounded-2xl p-4 sm:p-6 space-y-4">
              <div><h2 className="text-xl font-bold text-[var(--bc-text-primary)]">Completed Jobs by Category</h2><p className="mt-1 text-xs text-[var(--bc-text-secondary)]">Verified completed bookings and chat deals grouped by service category.</p></div>
              {Object.keys(completedCategoryCounts).length === 0 ? <p className="py-5 text-sm text-[var(--bc-text-secondary)]">No completed jobs yet.</p> : <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{Object.entries(completedCategoryCounts).sort(([, a], [, b]) => b - a).map(([category, count]) => <div key={category} className="rounded-xl border border-[var(--bc-border)] bg-[var(--bc-bg-card)] p-4"><p className="text-sm font-semibold text-[var(--bc-text-primary)]">{category}</p><p className="mt-1 text-2xl font-bold text-[#00B96B]">{count}</p><p className="text-xs text-[var(--bc-text-secondary)]">completed job{count === 1 ? '' : 's'}</p></div>)}</div>}
            </section>
          ) : tab === 'closeddeals' ? (
            <section className="bc-surface min-w-0 overflow-hidden rounded-2xl p-4 sm:p-6 space-y-4">
              <div>
                <h2 className="text-xl font-bold text-[var(--bc-text-primary)]">Closed Deals</h2>
                <p className="text-xs text-[var(--bc-text-secondary)] mt-1">
                  Completed jobs and the customer, worker, and final agreed amount for each deal.
                </p>
              </div>
              {closedBookings.length === 0 && workDoneReports.length === 0 ? (
                <p className="py-5 text-sm text-[var(--bc-text-secondary)]">No closed deals yet.</p>
              ) : (
                <div className="space-y-4">
                  {workDoneReports.map((report) => {
                    const customer = users.find((user) => user.uid === report.customerId);
                    const worker = professionals.find((pro) => pro.userId === report.professionalId);
                    return (
                      <article key={`report-${report.id}`} className="rounded-xl border border-[var(--bc-border)] p-4 space-y-3">
                        <div className="flex flex-wrap items-start justify-between gap-3">
                          <div><h3 className="font-semibold text-[var(--bc-text-primary)]">{report.workDetails || 'Completed hired work'}</h3><p className="text-xs text-[var(--bc-text-secondary)]">Chat deal · Closed</p></div>
                          <span className="rounded-lg bg-[#00B96B]/10 px-3 py-1.5 text-sm font-bold text-[#00B96B]">{formatCurrency(report.amount)}</span>
                        </div>
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                          <div className="rounded-lg bg-[var(--bc-bg-secondary)] p-3 space-y-1"><p className="font-semibold">Client</p><p>{report.customerName}</p><p>{customer?.email || 'Email unavailable'}</p><p>{customer?.phone || 'Phone unavailable'}</p><p>{customer?.location || customer?.postcode || 'Location unavailable'}</p></div>
                          <div className="rounded-lg bg-[var(--bc-bg-secondary)] p-3 space-y-1"><p className="font-semibold">Worker</p><p>{report.professionalName}</p><p>{worker?.categoryName || 'Professional'}</p><p>{worker?.serviceArea || worker?.postcode || 'Service area unavailable'}</p></div>
                        </div>
                        <p className="text-xs text-[var(--bc-text-secondary)]">Scheduled: {report.scheduledTime || 'Not specified'} · {report.rating ? `Rating: ${report.rating}/5` : 'Awaiting review'}</p>
                      </article>
                    );
                  })}
                  {closedBookings
                    .map((booking) => {
                      const customer = users.find((user) => user.uid === booking.customerId);
                      const worker = professionals.find((pro) => pro.userId === booking.professionalId);
                      return (
                        <article key={booking.id} className="rounded-xl border border-[var(--bc-border)] p-4 space-y-3">
                          <div className="flex flex-wrap items-start justify-between gap-3">
                            <div>
                              <h3 className="font-semibold text-[var(--bc-text-primary)]">{booking.title}</h3>
                              <p className="text-xs text-[var(--bc-text-secondary)]">{booking.categoryName} · Completed deal</p>
                            </div>
                            <span className="rounded-lg bg-[#00B96B]/10 px-3 py-1.5 text-sm font-bold text-[#00B96B]">
                              {formatCurrency(booking.agreedPrice)}
                            </span>
                          </div>
                          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                            <div className="rounded-lg bg-[var(--bc-bg-secondary)] p-3 space-y-1">
                              <p className="font-semibold text-[var(--bc-text-primary)]">Client</p>
                              <p>{booking.customerName}</p>
                              <p>{customer?.email || 'Email unavailable'}</p>
                              <p>{customer?.phone || 'Phone unavailable'}</p>
                              <p>{customer?.location || customer?.postcode || 'Location unavailable'}</p>
                            </div>
                            <div className="rounded-lg bg-[var(--bc-bg-secondary)] p-3 space-y-1">
                              <p className="font-semibold text-[var(--bc-text-primary)]">Worker</p>
                              <p>{booking.professionalName}</p>
                              <p>{worker?.categoryName || 'Professional'}</p>
                              <p>{worker?.serviceArea || worker?.postcode || 'Service area unavailable'}</p>
                              <p>{worker?.status === 'approved' ? 'Approved professional' : 'Professional profile'}</p>
                            </div>
                          </div>
                          <p className="text-xs text-[var(--bc-text-secondary)]">
                            Appointment: {booking.appointmentDate} · Payment: {booking.paymentStatus}
                          </p>
                        </article>
                      );
                    })}
                </div>
              )}
            </section>
          ) : tab === 'earnings' ? (
            <section className="bc-surface min-w-0 overflow-hidden rounded-2xl p-4 sm:p-6 space-y-4">
              <div>
                <h2 className="text-xl font-bold text-[var(--bc-text-primary)]">Worker Earnings</h2>
                <p className="text-xs text-[var(--bc-text-secondary)] mt-1">Total earned from completed bookings and completed chat deals.</p>
              </div>
              {workerEarnings.length === 0 ? (
                <p className="py-5 text-sm text-[var(--bc-text-secondary)]">No worker earnings yet.</p>
              ) : (
                <div className="divide-y divide-[var(--bc-border)]">
                  {workerEarnings.map(({ worker, amount, deals }) => (
                    <div key={worker.userId} className="py-4 flex flex-wrap items-center justify-between gap-4">
                      <div>
                        <p className="font-semibold text-[var(--bc-text-primary)]">{worker.fullName}</p>
                        <p className="text-xs text-[var(--bc-text-secondary)]">{worker.categoryName} · {worker.serviceArea} · {deals} completed deal{deals === 1 ? '' : 's'}</p>
                      </div>
                      <p className="text-lg font-bold font-mono-tabular text-[#00B96B]">{formatCurrency(amount)}</p>
                    </div>
                  ))}
                </div>
              )}
            </section>
          ) : tab === 'settings' ? (
            <div className="space-y-5">
            <form onSubmit={handleSaveSettings} className="bc-surface rounded-2xl p-6 space-y-5">
              <h2 className="text-xl font-bold text-[var(--bc-text-primary)]">
                Platform Matching & Level Configuration
              </h2>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-[var(--bc-text-secondary)] mb-1.5">
                    Default Matching Radius (km)
                  </label>
                  <input
                    type="number"
                    min="1"
                    max="5"
                    value={defaultRadius}
                    onChange={(e) => setDefaultRadius(Number(e.target.value))}
                    className="bc-input"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[var(--bc-text-secondary)] mb-1.5">
                    Maximum Initial Radius (km, capped at 5 km)
                  </label>
                  <input
                    type="number"
                    min="1"
                    max="5"
                    value={maxRadius}
                    onChange={(e) => setMaxRadius(Number(e.target.value))}
                    className="bc-input"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                <div>
                  <label className="block text-xs font-medium text-[var(--bc-text-secondary)] mb-1.5">
                    Level 1 Clients
                  </label>
                  <input
                    type="number"
                    min="1"
                    value={lvl1}
                    onChange={(e) => setLvl1(Number(e.target.value))}
                    className="bc-input"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[var(--bc-text-secondary)] mb-1.5">
                    Level 2 Clients
                  </label>
                  <input
                    type="number"
                    min="1"
                    value={lvl2}
                    onChange={(e) => setLvl2(Number(e.target.value))}
                    className="bc-input"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[var(--bc-text-secondary)] mb-1.5">
                    Level 3 Clients
                  </label>
                  <input
                    type="number"
                    min="1"
                    value={lvl3}
                    onChange={(e) => setLvl3(Number(e.target.value))}
                    className="bc-input"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[var(--bc-text-secondary)] mb-1.5">
                    Level 4 Clients
                  </label>
                  <input
                    type="number"
                    min="1"
                    value={lvl4}
                    onChange={(e) => setLvl4(Number(e.target.value))}
                    className="bc-input"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-[var(--bc-text-secondary)] mb-1.5">
                  Supported Service Areas (comma-separated)
                </label>
                <input
                  type="text"
                  value={areasText}
                  onChange={(e) => setAreasText(e.target.value)}
                  className="bc-input"
                />
              </div>

              <button
                type="submit"
                className="bc-btn-primary px-6 py-2.5 min-h-[44px] rounded-xl text-sm font-semibold cursor-pointer"
              >
                Save Platform Settings
              </button>
            </form>
            <section className="bc-surface rounded-2xl p-6 space-y-4">
              <h2 className="text-xl font-bold text-[var(--bc-text-primary)]">Test browser notifications</h2>
              <p className="text-sm text-[var(--bc-text-secondary)]">Send a test notification to every user with browser alerts enabled.</p>
              <button type="button" onClick={async () => { const result = await adminSendTestBroadcast('Kaarshud test alert', 'This browser notification was sent by the admin.'); setStatusNotice(`Test sent to ${result.users} users (${result.tokens} push tokens).`); }} className="bc-btn-primary px-6 py-2.5 min-h-[44px] rounded-xl text-sm font-semibold cursor-pointer">Send test notification to everyone</button>
            </section>
            </div>
          ) : (
            <section className="bc-surface rounded-2xl p-6 space-y-4">
              <h2 className="text-xl font-bold text-[var(--bc-text-primary)]">
                Immutable Admin Audit Logs
              </h2>
              <div className="divide-y divide-[var(--bc-border)] text-xs">
                {logs.length === 0 ? (
                  <p className="py-4 text-[var(--bc-text-secondary)]">No logs recorded yet.</p>
                ) : (
                  logs.map((l) => (
                    <div
                      key={l.id}
                      className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                    >
                      <div>
                        <span className="font-semibold text-[#4DA3FF]">{l.action}</span>
                        <span className="text-[var(--bc-text-secondary)] mx-2">·</span>
                        <span className="text-[var(--bc-text-primary)]">{l.details}</span>
                        <p className="text-[11px] text-[var(--bc-text-secondary)] mt-0.5">
                          By {l.adminEmail} on {l.targetType}/{l.targetId}
                        </p>
                      </div>
                      <span className="text-[11px] text-[var(--bc-text-secondary)] shrink-0">
                        {formatDateTime(l.createdAt)}
                      </span>
                    </div>
                  ))
                )}
              </div>
            </section>
          )}
        </div>
      </div>

      {/* Rejection Reason Modal */}
      {rejectTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#060A11]/80 backdrop-blur-md"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={handleRejectSubmit}
            className="max-w-md w-full bc-surface-elevated rounded-2xl p-6 space-y-4 bc-blue-glow"
          >
            <h3 className="text-lg font-bold text-[var(--bc-text-primary)]">
              Provide Rejection Reason
            </h3>
            <textarea
              rows={3}
              required
              value={rejectReason}
              onChange={(e) => setRejectReason(e.target.value)}
              placeholder="Explain clearly what needs to be updated..."
              className="bc-input min-h-[96px]"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setRejectTarget(null)}
                className="bc-btn-secondary px-4 py-2 min-h-[40px] rounded-xl text-xs font-medium cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 min-h-[40px] rounded-xl bg-[#EF5350] hover:bg-[#EF5350]/90 text-white text-xs font-semibold cursor-pointer"
              >
                Confirm Rejection
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
