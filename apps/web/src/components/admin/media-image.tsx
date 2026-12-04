/**
 * Image frame with broken-image fallback for catalogue media.
 */

'use client';

import { catalogueAssetUrl } from '@/lib/services/catalogue.service';
import { useState, type CSSProperties } from 'react';

export function MediaImage({
  src,
  alt,
  style,
  className = 'veyora-image-frame',
}: {
  src: string | null | undefined;
  alt: string;
  style?: CSSProperties;
  className?: string;
}) {
  const [failedSource, setFailedSource] = useState<string | null>(null);

  const source = src ? catalogueAssetUrl(src) : undefined;
  return (
    <div className={className} style={style}>
      {source && source !== failedSource ? (
        <img src={source} alt={alt} onError={() => setFailedSource(source)} loading="lazy" />
      ) : (
        <div
          style={{
            width: '100%',
            height: '100%',
            minHeight: '72px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            color: '#718096',
            fontSize: '0.75rem',
            fontWeight: 600,
            letterSpacing: '0.04em',
            textTransform: 'uppercase',
            background: '#edf2f7',
          }}
        >
          No image
        </div>
      )}
    </div>
  );
}
