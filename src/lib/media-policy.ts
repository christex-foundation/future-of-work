// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Christex Foundation
import { ASSET_URL } from '@/constants/ASSET_URL';

const UPLOAD_SEGMENT = '/upload/';
const FULL_QUALITY = 'f_auto,q_auto';
const SAVE_DATA_QUALITY = 'f_auto,q_auto:eco,dpr_1';

export type SaveDataInput = {
  readonly header: string | undefined;
  readonly connectionSaveData: boolean | undefined;
};

export type CloudinaryDeliveryOptions = {
  readonly saveData: boolean;
  readonly extra: readonly string[];
};

const DEFAULT_OPTIONS: CloudinaryDeliveryOptions = {
  saveData: false,
  extra: [],
};

const OG_SHARE_WIDTH = 'w_1200';
const OG_SHARE_OPTIONS: CloudinaryDeliveryOptions = {
  saveData: false,
  extra: [OG_SHARE_WIDTH],
};

/**
 * True when the client asked for a lighter payload via the Save-Data hint.
 */
export function prefersSaveData(input: SaveDataInput): boolean {
  if (
    input.header !== undefined &&
    input.header.trim().toLowerCase() === 'on'
  ) {
    return true;
  }
  return input.connectionSaveData === true;
}

export function readConnectionSaveData(): boolean {
  if (typeof navigator === 'undefined') {
    return false;
  }
  const connection = (
    navigator as Navigator & {
      connection?: { saveData?: boolean };
    }
  ).connection;
  return connection?.saveData === true;
}

function transformString(options: CloudinaryDeliveryOptions): string {
  const parts = [
    options.saveData ? SAVE_DATA_QUALITY : FULL_QUALITY,
    ...options.extra,
  ].filter((part) => part.length > 0);
  return parts.join(',');
}

function hasDeliveryTransforms(afterUpload: string): boolean {
  const first = afterUpload.split('/')[0] ?? '';
  return first.includes('f_auto') || first.includes('q_auto');
}

function insertTransforms(url: string, transform: string): string {
  const at = url.indexOf(UPLOAD_SEGMENT);
  if (at === -1) {
    return url;
  }
  const after = url.slice(at + UPLOAD_SEGMENT.length);
  if (hasDeliveryTransforms(after)) {
    return url;
  }
  return `${url.slice(0, at + UPLOAD_SEGMENT.length)}${transform}/${after}`;
}

/**
 * Inserts f_auto,q_auto (or the Save-Data set) after /upload/ on Cloudinary URLs.
 */
export function cloudinaryDeliveryUrl(
  src: string,
  options: CloudinaryDeliveryOptions = DEFAULT_OPTIONS,
): string {
  const transform = transformString(options);
  if (src.includes('res.cloudinary.com')) {
    return insertTransforms(src, transform);
  }
  const trimmed = src.replace(/^\/+/, '');
  const base = ASSET_URL.replace(/\/+$/, '');
  return insertTransforms(`${base}/${trimmed}`, transform);
}

/**
 * Delivery transforms for `og:image`. Cloudinary URLs get f_auto, q_auto
 * and a width. Same-origin share-card URLs are left unchanged.
 */
export function ogShareImageUrl(src: string): string {
  if (!src.includes('res.cloudinary.com')) {
    return src;
  }
  return cloudinaryDeliveryUrl(src, OG_SHARE_OPTIONS);
}
