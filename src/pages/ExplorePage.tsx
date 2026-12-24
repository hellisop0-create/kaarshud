import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Search, MapPin, X, ArrowRightLeft, Star } from 'lucide-react';
import { listApprovedProfessionals } from '../services/professionals/professionalService';
import { ProfessionalProfile } from '../types/marketplace';
import { useMarketplace } from '../context/MarketplaceContext';
import { useAuth } from '../context/AuthContext';
import { FRENCH_LOCATIONS } from '../utils/frenchLocations';
import { ProfessionalCard } from '../components/cards/ProfessionalCard';
import { CardSkeleton, EmptyState } from '../components/common/Feedback';
import { HorizontalScroller } from '../components/common/HorizontalScroller';
import { CustomSelect } from '../components/common/CustomSelect';
import { useLocale } from '../context/LocaleContext';

export function ExplorePage() {
  const { t } = useLocale();
  const [searchParams, setSearchParams] = useSearchParams();
  const initialCategory = searchParams.get('category') || 'all';
  const initialQuery = searchParams.get('q') || '';

  const { categories, openChatWithParticipant, openLoginRequiredModal } = useMarketplace();
  const { firebaseUser, userProfile } = useAuth();
  const navigate = useNavigate();

  useEffect(() => {
    if (userProfile?.role === 'professional') navigate('/professional', { replace: true });
  }, [navigate, userProfile?.role]);

  if (userProfile?.role === 'professional') return null;

  const [professionals, setProfessionals] = useState<ProfessionalProfile[]>([]);
  const [loading, setLoading] = useState(true);
  const [queryText, setQueryText] = useState(initialQuery);
  const [selectedCategory, setSelectedCategory] = useState(initialCategory);
  const [selectedArea, setSelectedArea] = useState('all');
  const [minimumRating, setMinimumRating] = useState('0');
  const [availableOnly, setAvailableOnly] = useState(false);
  const [sortBy, setSortBy] = useState('rating');
  const [compareList, setCompareList] = useState<ProfessionalProfile[]>([]);
  const [openingPostJob, setOpeningPostJob] = useState(false);

  useEffect(() => {
    setLoading(true);
    listApprovedProfessionals({
      categoryId: selectedCategory !== 'all' ? selectedCategory : undefined,
      limitCount: 50,
    })
      .then(setProfessionals)
      .catch(() => setProfessionals([]))
      .finally(() => setLoading(false));
  }, [selectedCategory]);

  const filtered = useMemo(() => {
    const q = queryText.trim().toLowerCase();
    const results = professionals.filter((pro) => {
      if (selectedArea !== 'all' && pro.serviceArea !== selectedArea) return false;
      if (pro.averageRating < Number(minimumRating)) return false;
      if (availableOnly && !pro.available) return false;
      if (!q) return true;
      return (
        pro.fullName.toLowerCase().includes(q) ||
        pro.categoryName.toLowerCase().includes(q) ||
        pro.serviceArea.toLowerCase().includes(q) ||
        pro.skills.some((s) => s.toLowerCase().includes(q))
      );
    });
    return results.sort((a, b) => sortBy === 'experience' ? b.experienceYears - a.experienceYears : sortBy === 'jobs' ? b.completedJobs - a.completedJobs : b.averageRating - a.averageRating);
  }, [professionals, queryText, selectedArea, minimumRating, availableOnly, sortBy]);

  const handleToggleCompare = (pro: ProfessionalProfile) => {
    setCompareList((prev) => {
      if (prev.some((p) => p.id === pro.id)) {
        return prev.filter((p) => p.id !== pro.id);
      }
      if (prev.length >= 3) {
        return [...prev.slice(1), pro];
      }
      return [...prev, pro];
    });
  };

  const handleCategoryChange = (catId: string) => {
    setSelectedCategory(catId);
    const next = new URLSearchParams(searchParams);
    if (catId === 'all') next.delete('category');
    else next.set('category', catId);
    setSearchParams(next);
  };

  const activeCategories = categories.filter((c) => c.active);

  const categoryOptions = useMemo(
    () => [
      { label: t('All Service Categories'), value: 'all' },
      ...activeCategories.map((cat) => ({
        label: cat.name,
        value: cat.id,
      })),
    ],
    [activeCategories, t]
  );

  const areaOptions = useMemo(
    () => [
      { label: t('All French Cities'), value: 'all' },
      ...FRENCH_LOCATIONS.filter((location, index, all) => all.findIndex((item) => item.name === location.name) === index).map((location) => ({
        label: `${location.name} - ${location.region}`,
        value: location.name,
      })),
    ],
    [t]
  );

  return (
    <div className="max-w-[1120px] mx-auto px-3.5 sm:px-6 pt-4 pb-8 space-y-5">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h1 className="text-lg sm:text-xl font-bold text-[var(--bc-text-primary)]">
            {t('Explore Professionals')}
          </h1>
          <p className="text-xs text-[var(--bc-text-secondary)] mt-0.5">
            {t('Verified tradespeople sorted by ratings and level')}
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            setOpeningPostJob(true);
            if (!firebaseUser) {
              openLoginRequiredModal({ type: 'navigate', path: '/customer/post-job' });
              return;
            }
            navigate('/customer/post-job');
          }}
          aria-busy={openingPostJob}
          disabled={openingPostJob}
          className="bc-btn-primary px-4 py-2 min-h-[40px] rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
        >
          {openingPostJob ? t('Loading...') : t('Post Job')}
        </button>
      </div>

      {/* Filters Bar */}
      <div className="bc-surface rounded-2xl p-4 grid grid-cols-1 md:grid-cols-12 gap-3">
        <div className="md:col-span-5 relative">
          <Search className="w-4 h-4 absolute left-3.5 top-3.5 text-[var(--bc-text-secondary)]" />
          <input
            type="text"
            value={queryText}
            onChange={(e) => setQueryText(e.target.value)}
            placeholder={t('Search by name, skill, or trade...')}
            className="bc-input bc-input-icon"
          />
        </div>

        <div className="md:col-span-4">
          <CustomSelect
            ariaLabel={t('Filter by category')}
            value={selectedCategory}
            onChange={handleCategoryChange}
            options={categoryOptions}
          />
        </div>

        <div className="md:col-span-3">
          <CustomSelect
            ariaLabel={t('Filter by location')}
            value={selectedArea}
            onChange={setSelectedArea}
            options={areaOptions}
            searchable
            searchPlaceholder={t('Search French cities...')}
            noResultsText={t('No locations found')}
            icon={<MapPin className="w-4 h-4" />}
          />
        </div>
        <div className="md:col-span-4"><CustomSelect ariaLabel="Minimum rating" value={minimumRating} onChange={setMinimumRating} options={[{label:'Any rating',value:'0'},{label:'4+ stars',value:'4'},{label:'4.5+ stars',value:'4.5'}]} icon={<Star className="w-4 h-4" />} /></div>
        <div className="md:col-span-4"><CustomSelect ariaLabel="Sort professionals" value={sortBy} onChange={setSortBy} options={[{label:'Top rated',value:'rating'},{label:'Most experienced',value:'experience'},{label:'Most completed jobs',value:'jobs'}]} /></div>
        <label className="md:col-span-4 flex items-center gap-2 px-3 text-sm text-[var(--bc-text-secondary)]"><input type="checkbox" checked={availableOnly} onChange={(e) => setAvailableOnly(e.target.checked)} className="h-4 w-4 accent-[#2684FF]" /> Available professionals only</label>
      </div>

      {/* Side-by-Side Comparison Panel */}
      {compareList.length > 0 && (
        <section className="bc-surface-elevated rounded-2xl p-5 space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-sm font-semibold text-[var(--bc-text-primary)]">
              <ArrowRightLeft className="w-4 h-4 text-[#4DA3FF]" />
              <span>
                {t('Comparing')} {compareList.length} {t(compareList.length > 1 ? 'Professionals' : 'Professional')}
              </span>
            </div>
            <button
              type="button"
              onClick={() => setCompareList([])}
              className="text-xs text-[var(--bc-text-secondary)] hover:text-[var(--bc-text-primary)] cursor-pointer"
            >
              {t('Clear comparison')}
            </button>
          </div>
          <HorizontalScroller>
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="border-b border-[var(--bc-border)] text-[var(--bc-text-secondary)]">
                  <th className="py-2 pr-4 font-medium">{t('Metric')}</th>
                  {compareList.map((p) => (
                    <th key={p.id} className="py-2 px-3 font-semibold text-[var(--bc-text-primary)]">
                      <div className="flex items-center justify-between gap-2">
                        <span>{p.fullName}</span>
                        <button
                          type="button"
                          onClick={() => handleToggleCompare(p)}
                          aria-label={`Remove ${p.fullName}`}
                          className="text-[var(--bc-text-secondary)] hover:text-[#EF5350] cursor-pointer"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--bc-border)] tabular-nums">
                <tr>
                  <td className="py-2.5 pr-4 text-[var(--bc-text-secondary)]">{t('Category')}</td>
                  {compareList.map((p) => (
                    <td key={p.id} className="py-2.5 px-3">{p.categoryName}</td>
                  ))}
                </tr>
                <tr>
                  <td className="py-2.5 pr-4 text-[var(--bc-text-secondary)]">{t('Level')}</td>
                  {compareList.map((p) => (
                    <td key={p.id} className="py-2.5 px-3 text-[#4DA3FF] font-semibold">
                      Level {p.level}
                    </td>
                  ))}
                </tr>
                <tr>
                  <td className="py-2.5 pr-4 text-[var(--bc-text-secondary)]">{t('Average Rating')}</td>
                  {compareList.map((p) => (
                    <td key={p.id} className="py-2.5 px-3">
                      {p.averageRating > 0 ? `${p.averageRating.toFixed(1)} (${p.reviewCount})` : 'New'}
                    </td>
                  ))}
                </tr>
                <tr>
                  <td className="py-2.5 pr-4 text-[var(--bc-text-secondary)]">{t('Completed Jobs')}</td>
                  {compareList.map((p) => (
                    <td key={p.id} className="py-2.5 px-3">{p.completedJobs}</td>
                  ))}
                </tr>
                <tr>
                  <td className="py-2.5 pr-4 text-[var(--bc-text-secondary)]">{t('Satisfied Clients')}</td>
                  {compareList.map((p) => (
                    <td key={p.id} className="py-2.5 px-3">{p.satisfiedClients}</td>
                  ))}
                </tr>
                <tr>
                  <td className="py-2.5 pr-4 text-[var(--bc-text-secondary)]">{t('Experience')}</td>
                  {compareList.map((p) => (
                    <td key={p.id} className="py-2.5 px-3">{p.experienceYears} years</td>
                  ))}
                </tr>
              </tbody>
            </table>
          </HorizontalScroller>
        </section>
      )}

      {/* Results Grid */}
      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          <CardSkeleton />
          <CardSkeleton />
          <CardSkeleton />
        </div>
      ) : filtered.length === 0 ? (
        <EmptyState
          icon={Search}
          title={t('No matching approved professionals')}
          description={t('Try clearing your search filters or post a job request so nearby tradespeople can respond when approved.')}
          actionLabel={t('Post a Job Request')}
          onAction={() => {
            if (!firebaseUser) {
              openLoginRequiredModal({ type: 'navigate', path: '/customer/post-job' });
              return;
            }
            navigate('/customer/post-job');
          }}
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {filtered.map((pro) => (
            <ProfessionalCard
              key={pro.id}
              professional={pro}
              onChat={async (p) => {
                if (!firebaseUser) {
                  openLoginRequiredModal({
                    type: 'open_chat',
                    professionalId: p.userId,
                    professionalName: p.fullName,
                    professionalPhoto: p.photoUrl || '',
                    fallbackPath: `/professionals/${p.id}`,
                  });
                  return;
                }
                const conv = await openChatWithParticipant({
                  customerId: firebaseUser.uid,
                  customerName: userProfile?.fullName || firebaseUser.displayName || 'Customer',
                  customerPhoto: userProfile?.photoUrl || firebaseUser.photoURL || '',
                  professionalId: p.userId,
                  professionalName: p.fullName,
                  professionalPhoto: p.photoUrl || '',
                });
                if (conv && window.innerWidth < 768) navigate('/chats');
              }}
            />
          ))}
        </div>
      )}
    </div>
  );
}
