import localFont from 'next/font/local';

/**
 * Inter is the app UI face. `_app` also mounts Daybreak, so Inter is not
 * preloaded here: a true preload would land on `/` and blow the 90 KB P4
 * font cap. App routes still get the family through `--font-sans` with
 * `display: swap`. Italic is synthesised.
 */
const fontSans = localFont({
  src: '../../public/fonts/Inter-latin-variable.woff2',
  display: 'swap',
  adjustFontFallback: 'Arial',
  preload: false,
  fallback: ['ui-sans-serif', 'system-ui', 'sans-serif'],
  weight: '100 900',
  variable: '--font-sans',
});

const fontMono = localFont({
  src: [
    {
      path: '../../public/fonts/JetBrainsMono-latin-variable.woff2',
      style: 'normal',
    },
    {
      path: '../../public/fonts/JetBrainsMono-latin-variable-italic.woff2',
      style: 'italic',
    },
  ],
  display: 'swap',
  adjustFontFallback: false,
  preload: false,
  fallback: ['ui-monospace', 'Courier New', 'monospace'],
  weight: '100 800',
  variable: '--font-mono',
});

export const fontVariables = [fontSans.variable, fontMono.variable].join(' ');
