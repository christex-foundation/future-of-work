#!/usr/bin/env node
// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Christex Foundation
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const E2E_SECRET_NAMES = [
  'PRIVY_TEST_TALENT_EMAIL',
  'PRIVY_TEST_BUSINESS_EMAIL',
  'PRIVY_TEST_ADMIN_EMAIL',
  'PRIVY_TEST_TALENT_OTP',
  'PRIVY_TEST_BUSINESS_OTP',
  'PRIVY_TEST_ADMIN_OTP',
  'PRIVY_TEST_OTP',
  'MAIL_CAPTURE_SECRET',
  'VERCEL_AUTOMATION_BYPASS_SECRET',
  'FEEPAYER_PRIVATE_KEY',
];

/**
 * Exact, URL-encoded, and base64 forms GitHub will not mask by default.
 */
export function secretMaskForms(value) {
  if (typeof value !== 'string' || value.length === 0) {
    return [];
  }
  return [
    value,
    encodeURIComponent(value),
    Buffer.from(value, 'utf8').toString('base64'),
  ];
}

const writeMask = (value) => {
  if (value.length === 0) {
    return;
  }
  process.stdout.write(`::add-mask::${value}\n`);
};

export function maskE2eSecrets(env) {
  const lines = [];
  for (const name of E2E_SECRET_NAMES) {
    for (const form of secretMaskForms(env[name] ?? '')) {
      lines.push(`::add-mask::${form}`);
    }
  }
  return lines;
}

const invokedAsCli = () => {
  const entry = process.argv[1];
  if (entry === undefined) return false;
  return path.resolve(entry) === fileURLToPath(import.meta.url);
};

if (invokedAsCli()) {
  for (const line of maskE2eSecrets(process.env)) {
    const value = line.slice('::add-mask::'.length);
    writeMask(value);
  }
}
