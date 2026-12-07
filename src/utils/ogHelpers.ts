import { readFile } from 'node:fs/promises';
import path from 'node:path';

const OG_FONT_FILES: Readonly<Record<string, string>> = {
  '400': 'Inter-latin-400.woff2',
  '500': 'Inter-latin-500.woff2',
  '600': 'Inter-latin-600.woff2',
  '700': 'Inter-latin-700.woff2',
};

const ogFontCache = new Map<string, ArrayBuffer>();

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
  if (weight !== undefined && weight in OG_FONT_FILES) {
    return weight;
  }
  return '400';
}

/**
 * Loads a self-hosted Inter woff2 for next/og. The family string still
 * carries a wght so existing callers keep their weight.
 */
async function loadOgFont(font: string, _text = ''): Promise<ArrayBuffer> {
  const weight = ogFontWeight(font);
  const cached = ogFontCache.get(weight);
  if (cached) {
    return cached;
  }
  const fileName = OG_FONT_FILES[weight] ?? 'Inter-latin-400.woff2';
  const filePath = path.join(process.cwd(), 'public/fonts', fileName);
  const buf = await readFile(filePath);
  const data = buf.buffer.slice(
    buf.byteOffset,
    buf.byteOffset + buf.byteLength,
  ) as ArrayBuffer;
  ogFontCache.set(weight, data);
  return data;
}

export { formatNumber, formatString, loadOgFont };
