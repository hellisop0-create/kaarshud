import React, { useEffect, useState } from 'react';
import { resolveStorageFileUrl } from '../../services/firebase/storage';
import { Wrench } from 'lucide-react';

interface ResilientImageProps {
  src?: string;
  alt: string;
  className?: string;
  fallbackLabel?: string;
  priority?: boolean;
  width?: number;
  height?: number;
}

export function ResilientImage({
  src,
  alt,
  className = 'w-full h-full object-cover',
  fallbackLabel,
  priority = false,
  width,
  height,
}: ResilientImageProps) {
  const [failed, setFailed] = useState(false);
  const [resolvedSrc, setResolvedSrc] = useState('');

  useEffect(() => {
    let active = true;
    setFailed(false);
    setResolvedSrc('');
    if (src) {
      void resolveStorageFileUrl(src)
        .then((url) => { if (active) setResolvedSrc(url); })
        .catch(() => { if (active) setFailed(true); });
    }
    return () => { active = false; };
  }, [src]);

  if (!src || failed) {
    return (
      <div
        className={`flex flex-col items-center justify-center gap-2 bg-gradient-to-br from-[#172436] via-[#1D2D42] to-[#111A27] text-[#8CC8FF] ${className}`}
        role="img"
        aria-label={alt}
      >
        <Wrench className="w-6 h-6 opacity-70" aria-hidden="true" />
        {fallbackLabel && (
          <span className="text-xs font-medium text-[#A7B5C7] px-2 text-center truncate max-w-full">
            {fallbackLabel}
          </span>
        )}
      </div>
    );
  }

  if (!resolvedSrc) {
    return <div className={`bg-[var(--bc-border)]/30 animate-pulse ${className}`} role="img" aria-label={alt} />;
  }

  return (
    <img
      src={resolvedSrc}
      alt={alt}
      referrerPolicy="no-referrer"
      loading={priority ? 'eager' : 'lazy'}
      fetchPriority={priority ? 'high' : 'auto'}
      decoding={priority ? 'sync' : 'async'}
      width={width}
      height={height}
      onError={() => setFailed(true)}
      className={className}
    />
  );
}
