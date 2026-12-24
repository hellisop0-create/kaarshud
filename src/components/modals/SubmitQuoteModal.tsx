import React, { useState } from 'react';
import { X } from 'lucide-react';
import { JobRequest } from '../../types/marketplace';

import { formatCurrency } from '../../utils/formatters';
import { useLocale } from '../../context/LocaleContext';

interface SubmitQuoteModalProps {
  job: JobRequest | null;
  onClose: () => void;
  onSubmit: (data: { price: number; estimatedDuration: string; description: string }) => Promise<void>;
}

export function SubmitQuoteModal({ job, onClose, onSubmit }: SubmitQuoteModalProps) {
  const { t } = useLocale();
  const [price, setPrice] = useState('');
  const [duration, setDuration] = useState('2-3 hours');
  const [description, setDescription] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  if (!job) return null;

  const parsedPrice = Number(price);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const numericPrice = Number(price);
    if (!numericPrice || numericPrice <= 0) {
      setError('Enter a valid quote amount in EUR.');
      return;
    }
    if (description.trim().length < 5) {
      setError('Please describe what is included in your quote.');
      return;
    }
    setSubmitting(true);
    setError('');
    try {
      await onSubmit({
        price: numericPrice,
        estimatedDuration: duration.trim(),
        description: description.trim(),
      });
      setPrice('');
      setDescription('');
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to submit quote.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#060A11]/80 backdrop-blur-md"
      role="dialog"
      aria-modal="true"
      aria-labelledby="quote-modal-title"
    >
      <div className="max-w-lg w-full bc-surface-elevated rounded-2xl p-6 space-y-5 bc-blue-glow">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 id="quote-modal-title" className="text-xl font-bold text-[var(--bc-text-primary)]">
              {t('Submit Quote')}
            </h2>
            <p className="text-sm text-[#8CC8FF] mt-1">
              {job.title} · {job.approximateLocation}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t('Close')}
            className="p-2.5 min-w-[40px] min-h-[40px] rounded-xl text-[var(--bc-text-secondary)] hover:text-[var(--bc-text-primary)] hover:bg-[var(--bc-bg-elevated)] cursor-pointer flex items-center justify-center"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-[var(--bc-text-secondary)] mb-1.5">
                {t('Quote Price (EUR)')}
              </label>
              <input
                type="number"
                min="1"
                step="0.01"
                required
                value={price}
                onChange={(e) => setPrice(e.target.value)}
                placeholder="185"
                className="bc-input"
              />
              {parsedPrice > 0 && (
                <p className="text-[11px] text-[var(--bc-text-secondary)] mt-1 tabular-nums">
                  {t('Customer sees:')} {formatCurrency(parsedPrice)}
                </p>
              )}
            </div>
            <div>
              <label className="block text-xs font-medium text-[var(--bc-text-secondary)] mb-1.5">
                {t('Estimated Duration')}
              </label>
              <input
                type="text"
                required
                maxLength={80}
                value={duration}
                onChange={(e) => setDuration(e.target.value)}
                placeholder={t('2-3 hours')}
                className="bc-input"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-[var(--bc-text-secondary)] mb-1.5">
              {t('Scope & Materials Breakdown')}
            </label>
            <textarea
              rows={4}
              required
              maxLength={1500}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder={t('Outline labor, parts included, and warranty coverage...')}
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
              {submitting ? t('Sending...') : t('Send Quote')}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
