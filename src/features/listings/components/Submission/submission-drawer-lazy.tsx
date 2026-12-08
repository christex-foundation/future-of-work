// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Christex Foundation
import dynamic from 'next/dynamic';
import type { ComponentType } from 'react';

import type { SubmissionDrawerProps } from './SubmissionDrawer';

export const SubmissionDrawerLazy: ComponentType<SubmissionDrawerProps> =
  dynamic(
    () => import('./SubmissionDrawer').then((mod) => mod.SubmissionDrawer),
    { ssr: false },
  );
