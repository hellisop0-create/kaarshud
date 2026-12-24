import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { Star, MapPin, MessageSquare } from 'lucide-react';
import { ProfessionalProfile } from '../../types/marketplace';
import { ResilientImage } from '../common/ResilientImage';
import { LevelText } from '../common/StatusText';
import { useLocale } from '../../context/LocaleContext';

interface ProfessionalCardProps {
  professional: ProfessionalProfile;
  onChat?: (pro: ProfessionalProfile) => void | Promise<void>;
  compareSelected?: boolean;
  onToggleCompare?: (pro: ProfessionalProfile) => void;
}

export function ProfessionalCard({
  professional,
  onChat,
  compareSelected,
  onToggleCompare,
}: ProfessionalCardProps) {
  const { t } = useLocale();
  const [openingProfile, setOpeningProfile] = useState(false);
  const [openingChat, setOpeningChat] = useState(false);
  return (
    <article className="bc-surface rounded-xl p-4 sm:p-5 flex flex-col justify-between gap-4 hover:border-[#4D4F55] transition-colors">
      <div className="space-y-3.5">
        <div className="flex items-start gap-3">
          <div className="w-12 h-12 rounded-full overflow-hidden shrink-0 border border-[var(--bc-border)]">
            <ResilientImage
              src={professional.photoUrl}
              alt={professional.fullName}
              fallbackLabel={professional.fullName.slice(0, 2)}
            />
          </div>
          <div className="min-w-0 flex-1">
            <h3 className="text-base font-semibold text-[var(--bc-text-primary)] truncate">
              {professional.fullName}
            </h3>
            <p className="text-xs text-[var(--bc-text-secondary)] mt-0.5 truncate">
              {t(professional.categoryName)} · {professional.experienceYears} {t('years experience')}
            </p>
            <div className="flex items-center gap-3 mt-1.5 text-xs">
              <LevelText level={professional.level} />
              <span className="inline-flex items-center gap-1 text-[var(--bc-text-primary)] font-medium tabular-nums">
                <Star className="w-3.5 h-3.5 fill-[#F5B942] text-[#F5B942]" />
                {professional.averageRating > 0 ? professional.averageRating.toFixed(1) : 'New'}
                <span className="text-[var(--bc-text-secondary)] font-normal">
                  ({professional.reviewCount})
                </span>
              </span>
            </div>
          </div>
        </div>

        <p className="text-sm text-[var(--bc-text-secondary)] line-clamp-2 leading-relaxed">
          {professional.bio ||
            t(`Verified ${professional.categoryName.toLowerCase()} specialist serving ${professional.serviceArea}.`)}
        </p>

        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-[var(--bc-text-secondary)] tabular-nums">
          <span className="inline-flex items-center gap-1">
            <MapPin className="w-3.5 h-3.5 text-[#4DA3FF]" />
            {professional.serviceArea}
          </span>
          <span aria-hidden="true">·</span>
          <span>{professional.completedJobs} {t('jobs')}</span>
          <span aria-hidden="true">·</span>
          <span>{professional.satisfiedClients} {t('satisfied')}</span>
        </div>
      </div>

      <div className="pt-3.5 border-t border-[var(--bc-border)] flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Link
            to={`/professionals/${professional.id}`}
            onClick={() => setOpeningProfile(true)}
            aria-busy={openingProfile}
            aria-label={openingProfile ? t('Loading...') : t('View Profile')}
            className="bc-btn-primary inline-flex items-center justify-center px-3.5 py-2 min-h-[40px] rounded-xl text-xs font-semibold whitespace-nowrap shrink-0"
          >
            {openingProfile ? t('Loading...') : t('View Profile')}
          </Link>
          {onChat && (
            <button
              type="button"
              onClick={async () => {
                if (openingChat) return;
                setOpeningChat(true);
                try {
                  await onChat(professional);
                } finally {
                  setOpeningChat(false);
                }
              }}
              aria-busy={openingChat}
              data-persist-loading={openingChat ? 'true' : undefined}
              disabled={openingChat}
              className="bc-btn-secondary inline-flex items-center gap-1.5 px-3 py-2 min-h-[40px] rounded-xl text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer"
            >
              <MessageSquare className="w-3.5 h-3.5 text-[#4DA3FF]" />
              <span>{openingChat ? t('Loading...') : t('Chat')}</span>
            </button>
          )}
        </div>
        {onToggleCompare && (
          <button
            type="button"
            onClick={() => onToggleCompare(professional)}
            className={`text-xs font-medium px-2.5 py-2 min-h-[36px] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              compareSelected
                ? 'bg-[#2684FF]/15 text-[#4DA3FF] border border-[#2684FF]/30'
                : 'text-[var(--bc-text-secondary)] hover:text-[var(--bc-text-primary)]'
            }`}
          >
            {compareSelected ? 'Comparing' : 'Compare'}
          </button>
        )}
      </div>
    </article>
  );
}
