import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const OG_FONT_URLS: Readonly<Record<string, URL>> = {
  '400': new URL('../assets/og-fonts/inter-latin-400.woff', import.meta.url),
  '500': new URL('../assets/og-fonts/inter-latin-500.woff', import.meta.url),
  '600': new URL('../assets/og-fonts/inter-latin-600.woff', import.meta.url),
  '700': new URL('../assets/og-fonts/inter-latin-700.woff', import.meta.url),
};

const ogFontCache = new Map<string, ArrayBuffer>();

const FALLBACK_PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
  'base64',
);

const formatString = (str: string, maxLength: number): string =>
  str?.length > maxLength ? `${str.slice(0, maxLength)}...` : str;

const formatNumber = (num: string): string => {
  const number = Number(num);

  if (isNaN(number)) {
    return '0';
  }

  if (number >= 1000000) {
    return `${(number / 1000000).toLocaleString('en-us', { maximumFractionDigits: 2 })}m`;
  } else if (number >= 10000) {
    return `${(number / 1000).toLocaleString('en-us', { maximumFractionDigits: 2 })}k`;
  } else {
    return number.toLocaleString('en-us', { maximumFractionDigits: 2 });
  }
};

function ogFontWeight(font: string): string {
  const match = /wght@(\d+)/.exec(font);
  const weight = match?.[1];
  if (weight !== undefined && weight in OG_FONT_URLS) {
    return weight;
  }
  return '400';
}

/**
 * Inter latin WOFF for `next/og`. Satori rejects WOFF2 (`wOF2`).
 */
async function loadOgFont(font: string, _text = ''): Promise<ArrayBuffer> {
  const weight = ogFontWeight(font);
  const cached = ogFontCache.get(weight);
  if (cached) {
    return cached;
  }
  const url = OG_FONT_URLS[weight] ?? OG_FONT_URLS['400'];
  if (url === undefined) {
    throw new Error(`Unknown OG font weight ${weight}`);
  }
  const buf = await readFile(fileURLToPath(url));
  const data = buf.buffer.slice(
    buf.byteOffset,
    buf.byteOffset + buf.byteLength,
  ) as ArrayBuffer;
  ogFontCache.set(weight, data);
  return data;
}

function ogFallbackImageResponse(): Response {
  return new Response(FALLBACK_PNG, {
    status: 200,
    headers: {
      'content-type': 'image/png',
      'cache-control': 'no-store',
    },
  });
}

/**
 * Same 404 for missing, unpublished, and malformed listing ids so the
 * response cannot fingerprint a draft.
 */
function ogMissingListingResponse(): Response {
  return new Response(null, {
    status: 404,
    headers: {
      'cache-control': 'no-store',
    },
  });
}

/**
 * Consume `ImageResponse` so a Satori throw cannot 500 after GET returns.
 */
async function finalizeOgImageResponse(image: Response): Promise<Response> {
  try {
    const body = await image.arrayBuffer();
    return new Response(body, {
      status: image.status,
      headers: image.headers,
    });
  } catch {
    return ogFallbackImageResponse();
  }
}

export {
  finalizeOgImageResponse,
  formatNumber,
  formatString,
  loadOgFont,
  ogFallbackImageResponse,
  ogMissingListingResponse,
};
