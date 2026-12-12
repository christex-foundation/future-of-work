// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Christex Foundation
export const REDACTED: string;
export const SCRUB_SECRET_NAMES: readonly string[];
export const COOKIE_NAMES: readonly string[];
export const STORAGE_KEYS: readonly string[];

export function secretValuesFromEnv(
  env: NodeJS.ProcessEnv | Readonly<Record<string, string | undefined>>,
): string[];
export function isForbiddenArtifactPath(rel: string): boolean;
export function isUnmaskedScreenshot(rel: string): boolean;
export function scrubText(text: string, secrets: readonly string[]): string;
export function scrubTree(root: string, secrets: readonly string[]): void;
export function findGuardHits(
  text: string,
  secrets: readonly string[],
): string[];
export function guardTree(
  root: string,
  secrets: readonly string[],
  prefix?: string,
  findings?: { readonly file: string; readonly pattern: string }[],
): { readonly file: string; readonly pattern: string }[];
export function existingDirs(dirs: readonly string[]): string[];
export function scrubDirs(
  dirs: readonly string[],
  env: NodeJS.ProcessEnv | Readonly<Record<string, string | undefined>>,
): void;
export function guardDirs(
  dirs: readonly string[],
  env: NodeJS.ProcessEnv | Readonly<Record<string, string | undefined>>,
): { readonly file: string; readonly pattern: string }[];
