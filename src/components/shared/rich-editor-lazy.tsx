// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Christex Foundation
import dynamic from 'next/dynamic';
import type { ComponentType } from 'react';

import type { RichEditorProps } from './RichEditor';

export const RichEditorLazy: ComponentType<RichEditorProps> = dynamic(
  () => import('./RichEditor').then((mod) => mod.RichEditor),
  { ssr: false },
);
