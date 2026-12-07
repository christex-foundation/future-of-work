// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Christex Foundation
export function fixtures(): void {}

// ok: sldtp-import-through-index
import { AUTH_MODULE } from '@/sldtp/auth';
// ruleid: sldtp-import-through-index
import { AUTH_MODULE as deepAuth } from '@/sldtp/auth/types';

// ok: sldtp-import-through-index
import { AUTH_MODULE as relAuth } from '../auth';
// ruleid: sldtp-import-through-index
import { AUTH_MODULE as relDeepAuth } from '../auth/types';
// ok: sldtp-import-through-index
import { AUTH_MODULE as localTypes } from './types';

void deepAuth;
void relDeepAuth;
void AUTH_MODULE;
void relAuth;
void localTypes;
