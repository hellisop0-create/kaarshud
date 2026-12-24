import React, { useEffect, useRef, useState } from 'react';
import {
  MapPin,
  Calendar,
  ChevronDown,
  ChevronUp,
  MessageSquare,
  User,
  LoaderCircle,
  X,
  ChevronLeft,
  ChevronRight,
  ZoomIn,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { JobRequest } from '../../types/marketplace';
import { ResilientImage } from '../common/ResilientImage';
import { useLocale } from '../../context/LocaleContext';
import { formatRelativeTime } from '../../utils/formatters';

interface JobFeedCardProps {
  job: JobRequest;
  distanceKm?: number;
  expanded: boolean;
  onToggleExpand: () => void;
  onViewProfile?: () => void;
  onChatNow?: () => void;
  chatLoading?: boolean;
  isOwnJob?: boolean;
  actionHint?: string;
  hideExpandControl?: boolean;
}

export function JobFeedCard({
  job,
  distanceKm,
  expanded,
  onToggleExpand,
  onViewProfile,
  onChatNow,
  chatLoading = false,
  isOwnJob = false,
  actionHint,
  hideExpandControl = false,
}: JobFeedCardProps) {
  const { t } = useLocale();
  const cardRef = useRef<HTMLElement>(null);
  const photos = job.photos || [];
  const [galleryIndex, setGalleryIndex] = useState<number | null>(null);
  const [zoomed, setZoomed] = useState(false);
  const clientInitials = (job.customerName || 'C')
    .split(' ')
    .map((p) => p[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  useEffect(() => {
    if (!expanded || !cardRef.current) return;

    // Let React mount the expanded content first, then keep the opened card
    // in view so users do not have to manually scroll back to it.
    const timeout = window.setTimeout(() => {
      const card = cardRef.current;
      if (!card) return;

      const rect = card.getBoundingClientRect();
      const viewportHeight = window.innerHeight;
      const centeredTop = (viewportHeight - rect.height) / 2;
      const targetY = Math.max(0, window.scrollY + rect.top - Math.max(24, centeredTop));

      window.scrollTo({ top: targetY, behavior: 'smooth' });
    }, 240);

    return () => window.clearTimeout(timeout);
  }, [expanded]);

  useEffect(() => {
    if (!expanded) return;

    const handleOutsidePointer = (event: PointerEvent) => {
      const target = event.target as Node;
      if (!cardRef.current?.contains(target)) {
        onToggleExpand();
      }
    };

    document.addEventListener('pointerdown', handleOutsidePointer);
    return () => document.removeEventListener('pointerdown', handleOutsidePointer);
  }, [expanded, onToggleExpand]);

  useEffect(() => {
    if (galleryIndex === null) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setGalleryIndex(null);
      if (event.key === 'ArrowLeft') setGalleryIndex((i) => i === null ? null : (i - 1 + photos.length) % photos.length);
      if (event.key === 'ArrowRight') setGalleryIndex((i) => i === null ? null : (i + 1) % photos.length);
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [galleryIndex, photos.length]);

  return (
    <article
      ref={cardRef}
      className={`bc-surface rounded-xl overflow-hidden transition-colors duration-150 ${
        expanded ? 'border-[#4D4F55]' : ''
      } scroll-mt-20`}
    >
      <div className="p-4 space-y-3">
        {/* Top Row: Client Avatar + Job Title + Posted Time */}
        <div className="flex items-start gap-3">
          <div className="w-9 h-9 rounded-full overflow-hidden border border-[var(--bc-border)] shrink-0 bg-[var(--bc-bg-elevated)] flex items-center justify-center text-xs font-semibold text-[#2684FF]">
            {job.customerPhoto ? (
              <ResilientImage
                src={job.customerPhoto}
                alt={job.customerName}
                fallbackLabel={clientInitials}
              />
            ) : (
              <span>{clientInitials}</span>
            )}
          </div>

          <div className="min-w-0 flex-1">
            <div className="flex items-start justify-between gap-2">
              <h3 className="text-[15px] font-semibold text-[var(--bc-text-primary)] leading-snug">
                {job.title}
              </h3>
              <span className="text-[11px] text-[var(--bc-text-secondary)] whitespace-nowrap shrink-0 pt-0.5">
                {formatRelativeTime(job.createdAt)}
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-[var(--bc-text-secondary)] mt-1">
              <span className="text-[#2684FF] font-medium">{job.categoryName}</span>
              <span aria-hidden="true">·</span>
              <span className="inline-flex items-center gap-1">
                <MapPin className="w-3 h-3 text-[#2684FF]" />
                {job.approximateLocation}
                {job.postcode ? ` (${job.postcode})` : ''}
              </span>
              {typeof distanceKm === 'number' && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono-tabular">
                    {distanceKm.toFixed(1)} km
                  </span>
                </>
              )}
            </div>
          </div>
        </div>

        {/* Short Job Description (collapsed) */}
        {!expanded && !hideExpandControl && (
          <p className="text-sm text-[var(--bc-text-secondary)] line-clamp-2 leading-relaxed">
            {job.description}
          </p>
        )}

        {/* Uploaded Photo Thumbnails Only When Customer Uploaded Photos */}
        {!expanded && photos.length > 0 && (
          <div className="flex flex-wrap items-center gap-2">
            {photos.slice(0, 3).map((photo, idx) => (
              <button
                key={idx}
                type="button"
                onClick={() => { setGalleryIndex(idx); setZoomed(false); }}
                className="w-14 h-14 rounded-lg overflow-hidden border border-[var(--bc-border)] shrink-0"
              >
                <ResilientImage src={photo} alt={`${job.title} photo ${idx + 1}`} />
              </button>
            ))}
            {photos.length > 3 && <button type="button" onClick={() => { setGalleryIndex(3); setZoomed(false); }} className="w-14 h-14 rounded-lg border border-[var(--bc-border)] bg-[var(--bc-bg-elevated)] text-xs font-semibold text-[var(--bc-text-primary)]">+{photos.length - 3}</button>}
          </div>
        )}

        {/* Compact Footer: Customer Name + View More */}
        {!expanded && (
          <div className="flex items-center justify-between gap-3 pt-0.5">
            <span className="text-xs text-[var(--bc-text-secondary)] truncate">
              {job.customerName}
            </span>
            <button
              type="button"
              onClick={onToggleExpand}
              aria-expanded={false}
              className="inline-flex items-center gap-1 px-3 py-1.5 min-h-[36px] rounded-xl bc-btn-secondary text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer"
            >
              <span>{t('View More')}</span>
              <ChevronDown className="w-3.5 h-3.5" />
            </button>
          </div>
        )}
      </div>

      {/* Smooth Downward Expanded Card Details */}
      <AnimatePresence initial={false}>
        {expanded && (
          <motion.div
            key="expanded-details"
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
            className="overflow-hidden"
          >
            <div className="px-4 pb-4 pt-3 border-t border-[var(--bc-border)] bg-[var(--bc-bg-secondary)] space-y-3.5">
              {photos.length > 0 && (
                <div className="flex flex-wrap items-center gap-2">
                  {photos.slice(0, 3).map((photo, idx) => (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => { setGalleryIndex(idx); setZoomed(false); }}
                      className="h-16 w-16 rounded-lg overflow-hidden border border-[var(--bc-border)]"
                    >
                      <ResilientImage src={photo} alt={`${job.title} photo ${idx + 1}`} />
                    </button>
                  ))}
                  {photos.length > 3 && <button type="button" onClick={() => { setGalleryIndex(3); setZoomed(false); }} className="h-16 w-16 rounded-lg border border-[var(--bc-border)] bg-[var(--bc-bg-elevated)] text-xs font-semibold text-[var(--bc-text-primary)]">+{photos.length - 3}</button>}
                </div>
              )}

              <div className="space-y-1">
                <h4 className="text-xs font-semibold text-[var(--bc-text-secondary)]">
                  {t('Description')}
                </h4>
                <p className="text-sm text-[var(--bc-text-primary)] leading-relaxed whitespace-pre-line">
                  {job.description}
                </p>
              </div>

              {job.requirements && (
                <div className="space-y-1">
                  <h4 className="text-xs font-semibold text-[var(--bc-text-secondary)]">
                    {t('Customer Requirements')}
                  </h4>
                  <p className="text-sm text-[var(--bc-text-primary)]">{job.requirements}</p>
                </div>
              )}

              <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-[var(--bc-text-secondary)]">
                <span>{t('Client')}: {job.customerName}</span>
                {typeof distanceKm === 'number' && (
                  <span>{t('Distance')}: ~{distanceKm.toFixed(1)} km</span>
                )}
                <span className="inline-flex items-center gap-1">
                  <Calendar className="w-3.5 h-3.5 text-[#2684FF]" />
                  {t('Preferred date')}: {job.preferredDate || t('Flexible')}
                </span>
              </div>

              {actionHint && !isOwnJob && (
                <p className="text-xs text-[var(--bc-text-secondary)]">{actionHint}</p>
              )}

              <div className="flex flex-wrap items-center justify-between gap-2 pt-2.5 border-t border-[var(--bc-border)]">
                <div className="flex flex-wrap items-center gap-2">
                  {onViewProfile && (
                    <button
                      type="button"
                      onClick={onViewProfile}
                      className="bc-btn-secondary inline-flex items-center gap-1.5 px-3 py-2 min-h-[40px] rounded-xl text-xs font-medium whitespace-nowrap cursor-pointer"
                    >
                      <User className="w-3.5 h-3.5 text-[#2684FF]" />
                      <span>{t('View Profile')}</span>
                    </button>
                  )}

                  {onChatNow && !isOwnJob && (
                    <button
                      type="button"
                      onClick={onChatNow}
                      disabled={chatLoading}
                      className="bc-btn-primary inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[40px] rounded-xl text-xs font-semibold whitespace-nowrap cursor-pointer disabled:opacity-60 disabled:cursor-wait"
                    >
                      {chatLoading ? <LoaderCircle className="w-3.5 h-3.5 animate-spin" /> : <MessageSquare className="w-3.5 h-3.5" />}
                      <span>{chatLoading ? t('Opening chat...') : t('Chat Now')}</span>
                    </button>
                  )}

                </div>

                {!hideExpandControl && <button
                  type="button"
                  onClick={onToggleExpand}
                  aria-expanded={true}
                  className="inline-flex items-center gap-1 px-3 py-2 min-h-[40px] rounded-xl text-xs font-medium text-[var(--bc-text-secondary)] hover:text-[var(--bc-text-primary)] whitespace-nowrap cursor-pointer ml-auto"
                >
                  <span>{t('Show Less')}</span>
                  <ChevronUp className="w-3.5 h-3.5" />
                </button>}
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {galleryIndex !== null && photos.length > 0 && (
        <div className="fixed inset-0 z-[130] bg-black/90 flex items-center justify-center p-4" role="dialog" aria-modal="true" aria-label="Job image gallery">
          <button type="button" onClick={() => setGalleryIndex(null)} aria-label="Back to job" className="absolute left-4 top-4 z-10 rounded-xl bg-white/10 px-3 py-2 text-sm font-semibold text-white hover:bg-white/20">← Back</button>
          <button type="button" onClick={() => setGalleryIndex(null)} aria-label="Close gallery" className="absolute right-4 top-4 z-10 rounded-full bg-white/10 p-2 text-white hover:bg-white/20"><X className="w-5 h-5" /></button>
          <button type="button" onClick={() => setGalleryIndex((galleryIndex - 1 + photos.length) % photos.length)} aria-label="Previous image" className="absolute left-3 sm:left-8 z-10 rounded-full border-2 border-white/80 bg-black/75 p-3 text-white shadow-2xl hover:bg-black"><ChevronLeft className="h-6 w-6" /></button>
          <button type="button" onClick={() => setGalleryIndex((galleryIndex + 1) % photos.length)} aria-label="Next image" className="absolute right-3 sm:right-8 z-10 rounded-full border-2 border-white/80 bg-black/75 p-3 text-white shadow-2xl hover:bg-black"><ChevronRight className="h-6 w-6" /></button>
          <button type="button" onClick={() => setZoomed((value) => !value)} aria-label="Zoom image" className="absolute bottom-5 right-5 rounded-xl bg-white/10 p-3 text-white hover:bg-white/20"><ZoomIn className="w-5 h-5" /></button>
          <img src={photos[galleryIndex]} alt={`${job.title} photo ${galleryIndex + 1}`} onClick={() => setZoomed((value) => !value)} className={`max-h-[88vh] max-w-[88vw] rounded-xl object-contain transition-transform duration-200 cursor-zoom-in ${zoomed ? 'scale-150 cursor-zoom-out' : ''}`} />
          <span className="absolute bottom-5 left-1/2 -translate-x-1/2 rounded-lg bg-black/50 px-3 py-1.5 text-xs text-white">{galleryIndex + 1} / {photos.length}</span>
        </div>
      )}
    </article>
  );
}
