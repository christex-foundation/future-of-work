// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Christex Foundation

type RequiredKeys<T extends object> = {
  readonly [K in keyof T as undefined extends T[K] ? never : K]: T[K];
};

type OptionalKeys<T extends object> = {
  readonly [K in keyof T as undefined extends T[K] ? K : never]?: Exclude<
    T[K],
    undefined
  >;
};

export type OmitUndefined<T extends object> = RequiredKeys<T> & OptionalKeys<T>;

/**
 * Drop keys whose value is `undefined` so the object satisfies
 * `exactOptionalPropertyTypes`. `null` and other falsy values are kept.
 */
export const omitUndefined = <T extends object>(obj: T): OmitUndefined<T> => {
  const out: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(obj)) {
    if (value !== undefined) {
      out[key] = value;
    }
  }
  return out as OmitUndefined<T>;
};
