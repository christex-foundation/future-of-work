// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Christex Foundation

const PNG_SIGNATURE = Buffer.from([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
]);

const LEAK_TEXT =
  /prisma|postgres|sqlstate|p202\d|database_url|econnrefused|stack trace|\bat Object\.|\bat async |password|secret|invocation/i;

export interface ImageSize {
  readonly width: number;
  readonly height: number;
}

/** IHDR width and height, or undefined when the body is not a PNG. */
export function pngDimensions(body: Buffer): ImageSize | undefined {
  if (body.length < 24) {
    return undefined;
  }
  if (!body.subarray(0, 8).equals(PNG_SIGNATURE)) {
    return undefined;
  }
  return {
    width: body.readUInt32BE(16),
    height: body.readUInt32BE(20),
  };
}

/**
 * Public lifetime in seconds from Cache-Control (`public` plus max-age or
 * s-maxage). Undefined when the header is missing, is not public, or has
 * no positive lifetime.
 */
export function publicCacheLifetimeSeconds(
  cacheControl: string,
): number | undefined {
  const parts = cacheControl
    .split(',')
    .map((part) => part.trim().toLowerCase())
    .filter((part) => part.length > 0);
  if (!parts.includes('public')) {
    return undefined;
  }
  for (const part of parts) {
    const match = /^(?:s-maxage|max-age)=(\d+)$/.exec(part);
    const value = match?.[1];
    if (value === undefined) {
      continue;
    }
    const seconds = Number(value);
    if (seconds > 0) {
      return seconds;
    }
  }
  return undefined;
}

export function metaContent(
  html: string,
  property: string,
): string | undefined {
  const escaped = property.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const propertyThenContent = new RegExp(
    `<meta[^>]+(?:property|name)=["']${escaped}["'][^>]*content=["']([^"']+)["']`,
    'i',
  );
  const contentThenProperty = new RegExp(
    `<meta[^>]+content=["']([^"']+)["'][^>]*(?:property|name)=["']${escaped}["']`,
    'i',
  );
  const match =
    propertyThenContent.exec(html) ?? contentThenProperty.exec(html);
  const raw = match?.[1];
  if (raw === undefined) {
    return undefined;
  }
  return raw.replaceAll('&amp;', '&');
}

export function listingOgPath(id: string): string {
  return `/api/dynamic-og/listing?id=${encodeURIComponent(id)}`;
}

export function shareCardLeaks(
  body: Buffer,
  unpublishedTitle: string,
): readonly string[] {
  const text = body.toString('utf8');
  const hits: string[] = [];
  if (unpublishedTitle.length > 0 && text.includes(unpublishedTitle)) {
    hits.push('unpublished listing title');
  }
  if (LEAK_TEXT.test(text)) {
    hits.push('stack, database, or secret text');
  }
  return hits;
}
