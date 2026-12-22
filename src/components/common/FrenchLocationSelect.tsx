import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Check, ChevronDown, MapPin } from 'lucide-react';
import { FrenchLocation, FRENCH_LOCATIONS } from '../../utils/frenchLocations';
import { useLocale } from '../../context/LocaleContext';

const normalizeSearch = (value: string) =>
  value.toLocaleLowerCase('fr').normalize('NFD').replace(/[\u0300-\u036f]/g, '');

interface FrenchLocationSelectProps {
  value: string;
  onChange: (value: string) => void;
  onSelect: (location: FrenchLocation) => void;
  placeholder?: string;
  ariaLabel: string;
  required?: boolean;
}

export function FrenchLocationSelect({
  value,
  onChange,
  onSelect,
  placeholder,
  ariaLabel,
  required = false,
}: FrenchLocationSelectProps) {
  const { t } = useLocale();
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);
  const rootRef = useRef<HTMLDivElement>(null);
  const listId = 'french-location-options';

  const results = useMemo(() => {
    const query = normalizeSearch(value.trim());
    const uniqueLocations = FRENCH_LOCATIONS.filter(
      (location, index, all) => all.findIndex((item) => item.name === location.name) === index
    );

    if (!query) return uniqueLocations;
    return uniqueLocations.filter((location) =>
      normalizeSearch(`${location.name} ${location.region}`).includes(query)
    );
  }, [value]);

  useEffect(() => {
    const handlePointerDown = (event: MouseEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    };
    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleEscape);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleEscape);
    };
  }, []);

  const selectLocation = (location: FrenchLocation) => {
    onChange(location.name);
    onSelect(location);
    setOpen(false);
  };

  return (
    <div ref={rootRef} className="relative">
      <MapPin className="pointer-events-none absolute left-3.5 top-3.5 z-10 h-4 w-4 text-[var(--bc-text-secondary)]" aria-hidden="true" />
      <input
        type="text"
        required={required}
        role="combobox"
        aria-label={ariaLabel}
        aria-autocomplete="list"
        aria-expanded={open}
        aria-controls={listId}
        autoComplete="off"
        value={value}
        onFocus={() => setOpen(true)}
        onChange={(event) => {
          onChange(event.target.value);
          setOpen(true);
          setActiveIndex(0);
        }}
        onKeyDown={(event) => {
          if (event.key === 'ArrowDown') {
            event.preventDefault();
            setOpen(true);
            setActiveIndex((index) => Math.min(index + 1, results.length - 1));
          } else if (event.key === 'ArrowUp') {
            event.preventDefault();
            setActiveIndex((index) => Math.max(index - 1, 0));
          } else if (event.key === 'Enter' && open && results[activeIndex]) {
            event.preventDefault();
            selectLocation(results[activeIndex]);
          }
        }}
        placeholder={placeholder || t('Search French cities...')}
        className="bc-input bc-input-icon pr-10"
      />
      <ChevronDown className={`pointer-events-none absolute right-3.5 top-3.5 h-4 w-4 text-[var(--bc-text-secondary)] transition-transform ${open ? 'rotate-180' : ''}`} aria-hidden="true" />
      {open && (
        <div id={listId} role="listbox" className="absolute z-40 mt-2 max-h-64 w-full overflow-y-auto rounded-xl border border-[var(--bc-border)] bg-[var(--bc-bg-card)] p-1.5 shadow-xl">
          {results.length === 0 ? (
            <p className="px-3 py-2.5 text-sm text-[var(--bc-text-secondary)]">{t('No locations found')}</p>
          ) : results.map((location, index) => (
            <button
              key={location.id}
              type="button"
              role="option"
              aria-selected={value === location.name}
              onMouseEnter={() => setActiveIndex(index)}
              onClick={() => selectLocation(location)}
              className={`flex min-h-10 w-full items-center justify-between gap-3 rounded-lg px-3 py-2 text-left text-sm transition-colors hover:bg-[var(--bc-bg-elevated)] ${activeIndex === index ? 'bg-[var(--bc-bg-elevated)]' : ''}`}
            >
              <span className="min-w-0 truncate font-medium text-[var(--bc-text-primary)]">
                {location.name}
                <span className="ml-1.5 font-normal text-[var(--bc-text-secondary)]">{location.region}</span>
              </span>
              {value === location.name && <Check className="h-4 w-4 shrink-0 text-[#2684FF]" aria-hidden="true" />}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
