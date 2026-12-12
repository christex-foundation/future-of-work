import localFont from 'next/font/local';

/**
 * Daybreak first-view preload (P4). Fraunces roman + Hanken only.
 * Italic uses the browser's synthesised slant so the italic file is not
 * in this set.
 */
export const HOME_PRELOAD_FONTS = [
  'public/fonts/Fraunces-latin-variable.woff2',
  'public/fonts/HankenGrotesk-latin-variable.woff2',
] as const;

/**
 * Satoshi Variable Font - Primary font for ST body text
 * Supports weights 300-900 (use font-weight to control)
 */
const satoshi = localFont({
  src: [
    {
      path: '../../public/fonts/Satoshi-Variable.woff2',
      style: 'normal',
    },
  ],
  variable: '--font-satoshi',
  display: 'swap',
  weight: '300 900',
  preload: false,
});

/**
 * Archivo Semi Expanded - Secondary font for ST headings
 * Multiple weights for different heading styles
 */
const archivo = localFont({
  src: [
    {
      path: '../../public/fonts/Archivo_SemiExpanded-Regular.woff2',
      weight: '400',
      style: 'normal',
    },
    {
      path: '../../public/fonts/Archivo_SemiExpanded-SemiBold.woff2',
      weight: '600',
      style: 'normal',
    },
    {
      path: '../../public/fonts/Archivo_SemiExpanded-Bold.woff2',
      weight: '700',
      style: 'normal',
    },
  ],
  variable: '--font-archivo',
  display: 'swap',
  preload: false,
});

/**
 * DM Sans Variable Font - Used for specific ST heading styles
 * Supports weights 100-900 (use font-weight to control)
 */
const dmSans = localFont({
  src: '../../public/fonts/DMSans-Variable.woff2',
  variable: '--font-dm-sans',
  display: 'swap',
  weight: '100 900',
  preload: false,
});

/**
 * Fraunces - Serif display font for the Future of Work brand.
 * Used for hero/section headings and the wordmark (matches the design system).
 * Italic is synthesised; the italic file is not loaded.
 */
const fraunces = localFont({
  src: '../../public/fonts/Fraunces-latin-variable.woff2',
  variable: '--font-fraunces',
  display: 'swap',
  weight: '100 900',
  preload: true,
});

/**
 * Bricolage Grotesque - Chunky display font for the "Pop" listing detail theme.
 */
const bricolage = localFont({
  src: '../../public/fonts/BricolageGrotesque-latin-variable.woff2',
  variable: '--font-bricolage',
  display: 'swap',
  weight: '200 800',
  preload: false,
});

/**
 * Manrope - Friendly body font paired with Bricolage on the "Pop" listing theme.
 */
const manrope = localFont({
  src: '../../public/fonts/Manrope-latin-variable.woff2',
  variable: '--font-manrope',
  display: 'swap',
  weight: '200 800',
  preload: false,
});

/**
 * Hanken Grotesk - Calm grotesk body font for the Daybreak landing,
 * paired with Fraunces (matches the agreed design system).
 */
const hanken = localFont({
  src: '../../public/fonts/HankenGrotesk-latin-variable.woff2',
  variable: '--font-hanken',
  display: 'swap',
  weight: '100 900',
  preload: true,
});

/**
 * Combined font class names for applying to ST pages
 */
export const stFontVariables = [
  satoshi.variable,
  archivo.variable,
  dmSans.variable,
  fraunces.variable,
  bricolage.variable,
  manrope.variable,
  hanken.variable,
].join(' ');
