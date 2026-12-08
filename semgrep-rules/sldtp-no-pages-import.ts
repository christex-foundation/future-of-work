// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Christex Foundation
export function fixtures(): void {}

// ok: sldtp-no-pages-import
import { findListingForReport } from '@/lib/server/data/reports';
// ruleid: sldtp-no-pages-import
import health from '@/pages/api/health';
// ok: sldtp-no-pages-import
import { PLATFORM_MODULE } from '@/sldtp/platform';

// ruleid: sldtp-no-pages-import
import home from '../../../pages/index';

void health;
void home;
void PLATFORM_MODULE;
void findListingForReport;
