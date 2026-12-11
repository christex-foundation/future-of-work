#!/usr/bin/env node
// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Christex Foundation

/**
 * Published open listing that prisma/seed.ts upserts. staging-perf
 * navigates to this slug so the lab path cannot drift from seed.
 */
export const QA_PUBLISHED_LISTING_SLUG = 'qa-open-bounty';

export const QA_PUBLISHED_LISTING_PATH = `/earn/listing/${QA_PUBLISHED_LISTING_SLUG}`;
