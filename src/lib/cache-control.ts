/**
 * Personal and authenticated responses. Public homepage APIs keep
 * their own Cache-Control; do not apply this as `/api/:path*`.
 */
export const PERSONAL_CACHE_CONTROL = 'private, no-store';

export const setPersonalCacheControl = (res: {
  setHeader: (name: string, value: string) => unknown;
}): void => {
  res.setHeader('Cache-Control', PERSONAL_CACHE_CONTROL);
};
