import React, { useState } from 'react';
import { Star, X, Loader2 } from 'lucide-react';
import { Booking } from '../../types/marketplace';
import { useLocale } from '../../context/LocaleContext';

interface RateExperienceModalProps {
  booking: Booking | null;
  onClose: () => void;
  onSubmit: (rating: number, comment: string) => Promise<void>;
}

export function RateExperienceModal({ booking, onClose, onSubmit }: RateExperienceModalProps) {
  const { t } = useLocale();
  const [rating, setRating] = useState(5);
  const [hovered, setHovered] = useState(0);
  const [comment, setComment] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  if (!booking) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setSubmitting(true);
    setError('');
    try {
      await onSubmit(rating, comment.trim());
      setComment('');
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to submit review.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#060A11]/80 backdrop-blur-md"
      role="dialog"
      aria-modal="true"
      aria-labelledby="rate-exp-title"
    >
      <div className="max-w-md w-full bc-surface-elevated rounded-2xl p-6 space-y-5 bc-blue-glow">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 id="rate-exp-title" className="text-xl font-bold text-[var(--bc-text-primary)]">
              {t('Rate Your Experience')}
            </h2>
            <p className="text-sm text-[var(--bc-text-secondary)] mt-1">
              {booking.professionalName} · {booking.title}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t('Close modal')}
            className="p-2.5 min-w-[40px] min-h-[40px] rounded-xl text-[var(--bc-text-secondary)] hover:text-[var(--bc-text-primary)] hover:bg-[var(--bc-bg-elevated)] cursor-pointer flex items-center justify-center"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-[var(--bc-text-secondary)] mb-2">
              {t('Your Rating')}
            </label>
            <div className="flex items-center gap-2">
              {[1, 2, 3, 4, 5].map((star) => {
                const active = (hovered || rating) >= star;
                return (
                  <button
                    key={star}
                    type="button"
                    onMouseEnter={() => setHovered(star)}
                    onMouseLeave={() => setHovered(0)}
                    onClick={() => setRating(star)}
                    aria-label={`${star} star${star > 1 ? 's' : ''}`}
                    className="p-2 min-w-[44px] min-h-[44px] rounded-xl hover:bg-[var(--bc-bg-elevated)] transition-colors cursor-pointer flex items-center justify-center"
                  >
                    <Star
                      className={`w-7 h-7 transition-colors ${
                        active ? 'fill-[#F5B942] text-[#F5B942]' : 'text-[var(--bc-border)]'
                      }`}
                    />
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <label
              htmlFor="review-comment"
              className="block text-xs font-medium text-[var(--bc-text-secondary)] mb-1.5"
            >
              {t('Written Review (Optional)')}
            </label>
            <textarea
              id="review-comment"
              rows={4}
              maxLength={1200}
              value={comment}
              onChange={(e) => setComment(e.target.value)}
              placeholder={t('Share how the work went, punctuality, and quality...')}
              className="bc-input min-h-[110px]"
            />
          </div>

          {error && <p className="text-xs text-[#EF5350]">{t(error)}</p>}

          <div className="flex items-center justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="bc-btn-secondary px-4 py-2 min-h-[42px] rounded-xl text-sm font-medium cursor-pointer"
            >
              {t('Cancel')}
            </button>
            <button
              type="submit"
              disabled={submitting}
              aria-busy={submitting}
              className="bc-btn-primary px-5 py-2 min-h-[42px] rounded-xl disabled:opacity-50 text-sm font-semibold cursor-pointer"
            >
              {submitting && <Loader2 className="mr-2 inline h-4 w-4 animate-spin" />}
              {submitting ? t('Submitting...') : t('Submit Review')}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
