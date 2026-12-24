import React, { useState } from 'react';
import { X, Calendar, Loader2 } from 'lucide-react';
import { Quote } from '../../types/marketplace';
import { formatCurrency } from '../../utils/formatters';
import { useLocale } from '../../context/LocaleContext';

interface ConfirmBookingModalProps {
  quote: Quote | null;
  onClose: () => void;
  onConfirm: (appointmentDate: string) => Promise<void>;
}

export function ConfirmBookingModal({ quote, onClose, onConfirm }: ConfirmBookingModalProps) {
  const { t } = useLocale();
  const [appointmentDate, setAppointmentDate] = useState(() => {
    const tomorrow = new Date(Date.now() + 86400000);
    return tomorrow.toISOString().slice(0, 16);
  });
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  if (!quote) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!appointmentDate) {
      setError('Select a preferred appointment date and time.');
      return;
    }
    setSubmitting(true);
    setError('');
    try {
      await onConfirm(appointmentDate);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to create booking.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#060A11]/80 backdrop-blur-md"
      role="dialog"
      aria-modal="true"
      aria-labelledby="confirm-booking-title"
    >
      <div className="max-w-md w-full bc-surface-elevated rounded-2xl p-6 space-y-5 bc-blue-glow">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 id="confirm-booking-title" className="text-xl font-bold text-[var(--bc-text-primary)]">
              {t('Confirm Booking')}
            </h2>
            <p className="text-sm text-[#8CC8FF] mt-1 font-medium tabular-nums">
              {quote.professionalName} · {formatCurrency(quote.price)}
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
          <div className="p-3.5 rounded-xl bg-[var(--bc-bg-secondary)] border border-[var(--bc-border)] text-xs text-[var(--bc-text-secondary)] leading-relaxed">
            {t('Accepting this quote shares your service address securely with')} {quote.professionalName}{' '}
            {t('and creates an active booking. Payment is settled upon completion once a payment provider is configured.')}
          </div>

          <div>
            <label className="block text-xs font-medium text-[var(--bc-text-secondary)] mb-1.5">
              <span className="inline-flex items-center gap-1.5">
                <Calendar className="w-3.5 h-3.5 text-[#4DA3FF]" />
                {t('Appointment Date & Time')}
              </span>
            </label>
            <input
              type="datetime-local"
              required
              value={appointmentDate}
              onChange={(e) => setAppointmentDate(e.target.value)}
              className="bc-input"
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
              {submitting ? t('Confirming...') : t('Accept & Book')}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
