// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Christex Foundation

import { getURL } from '@/utils/validUrl';

const teamInviteSignupPath = (token: string): string =>
  `earn/signup?invite=${token}`;

/**
 * Absolute accept-invite URL from the configured public origin.
 */
export const teamInviteUrl = (token: string): string =>
  `${getURL()}${teamInviteSignupPath(token)}`;
