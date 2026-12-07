// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Christex Foundation
const logger = {
  debug: (..._args: unknown[]): void => {},
  info: (..._args: unknown[]): void => {},
  warn: (..._args: unknown[]): void => {},
  error: (..._args: unknown[]): void => {},
};

export function fixtures(): void {
  // ruleid: no-personal-data-in-logs
  logger.info('signup', { email: 'ada@example.com' });
  // ruleid: no-personal-data-in-logs
  logger.warn('profile', { phone: '+15551212' });
  // ruleid: no-personal-data-in-logs
  logger.error('kyc', { nin: 'X' });
  // ruleid: no-personal-data-in-logs
  logger.debug('report', { gender: 'X' });
  // ruleid: no-personal-data-in-logs
  logger.info('report', { disability: 'X' });
  // ruleid: no-personal-data-in-logs
  logger.info('profile', { dateOfBirth: '1970-01-01' });
  // ruleid: no-personal-data-in-logs
  logger.info('profile', { address: '1 Example St' });
  // ruleid: no-personal-data-in-logs
  logger.info('nested', { user: { email: 'ada@example.com' } });
  const email = 'ada@example.com';
  // ruleid: no-personal-data-in-logs
  logger.info('shorthand', { email });

  // ok: no-personal-data-in-logs
  logger.info('signup', { userId: 'user-1' });
  // ok: no-personal-data-in-logs
  logger.warn('email skipped', { type: 'welcome', userId: 'user-1' });
  // ok: no-personal-data-in-logs
  logger.error('Email skipped: type=support, userId=undefined');
  // ok: no-personal-data-in-logs
  logger.info({ event: 'ready', count: 1 });
}
