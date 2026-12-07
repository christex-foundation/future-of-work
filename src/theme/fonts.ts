import localFont from 'next/font/local';

const fontSans = localFont({
  src: [
    {
      path: '../../public/fonts/Inter-latin-variable.woff2',
      style: 'normal',
    },
    {
      path: '../../public/fonts/Inter-latin-variable-italic.woff2',
      style: 'italic',
    },
  ],
  display: 'swap',
  adjustFontFallback: 'Arial',
  preload: true,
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
