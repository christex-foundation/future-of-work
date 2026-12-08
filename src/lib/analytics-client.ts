// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Christex Foundation
import posthog from 'posthog-js';
import type { PostHogInterface } from 'posthog-js';

import { getURL } from '@/utils/validUrl';

import type { AnalyticsClient } from './analytics';

declare global {
  interface Window {
    posthog: PostHogInterface;
  }
}

export const initPosthog = (): AnalyticsClient => {
  posthog.init(process.env.NEXT_PUBLIC_POSTHOG_KEY!, {
    api_host: `${getURL()}docs-keep`,
    ui_host: process.env.NEXT_PUBLIC_POSTHOG_HOST || 'https://app.posthog.com',
    autocapture: false,
    logs: {
      captureConsoleLogs: true,
    },
    loaded: (instance) => {
      if (process.env.NODE_ENV !== 'production') instance.debug();
      window.posthog = instance;
    },
    defaults: '2025-05-24',
    capture_pageview: 'history_change',
    capture_pageleave: true,
  });
  return posthog as AnalyticsClient;
};
