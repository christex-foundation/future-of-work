// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Christex Foundation
export function fixtures(): void {}

// ok: sldtp-data-access-layer
import { findListingForReport } from '@/lib/server/data/reports';
// ruleid: sldtp-data-access-layer
import { prisma } from '@/prisma';

void prisma;
void findListingForReport;
