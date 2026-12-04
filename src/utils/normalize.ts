/**
 * Lower-case a unique-key value before write or lookup.
 * Used for email, username, listing/sponsor/template slugs, and referralCode.
 */
export const lower = (s: string): string => s.toLowerCase();
