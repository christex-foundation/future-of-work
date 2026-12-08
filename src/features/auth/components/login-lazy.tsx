// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Christex Foundation
import dynamic from 'next/dynamic';
import type { ComponentType } from 'react';

import type { LoginProps } from './Login';

export const LoginLazy: ComponentType<LoginProps> = dynamic(
  () => import('./Login').then((mod) => mod.Login),
  { ssr: false },
);
