import type React from 'react';

import { cloudinaryDeliveryUrl } from '@/lib/media-policy';

interface ExternalImageProps {
  className?: string | undefined;
  src: string;
  alt: string | undefined;
  style?: React.CSSProperties | undefined;
  loading?: 'lazy' | 'eager' | undefined;
  decoding?: 'async' | 'sync' | undefined;
  transformations?: Record<string, string | number> | undefined;
  width?: number | string | undefined;
  height?: number | string | undefined;
}

export const ExternalImage = ({
  className,
  src,
  alt,
  style,
  loading = 'lazy',
  decoding = 'async',
  transformations,
  width,
  height,
}: ExternalImageProps) => {
  const extra = transformations
    ? Object.entries(transformations).map(([key, value]) => `${key}_${value}`)
    : [];
  if (typeof width === 'number') {
    extra.push(`w_${width}`);
  }

  const cloudinaryUrl = cloudinaryDeliveryUrl(src, {
    saveData: false,
    extra,
  });

  return (
    <img
      src={cloudinaryUrl}
      alt={alt}
      className={className}
      style={style}
      loading={loading}
      referrerPolicy="no-referrer"
      decoding={decoding}
      width={width}
      height={height}
    />
  );
};
