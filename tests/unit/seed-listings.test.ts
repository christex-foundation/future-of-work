// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Christex Foundation
import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

import {
  QA_SHARE_CARD_LONG_TITLE,
  QA_SHARE_CARD_NON_LATIN_TITLE,
} from '../../prisma/seed';

const seedSource = fs.readFileSync(
  path.join(process.cwd(), 'prisma/seed.ts'),
  'utf8',
);

describe('seed listing titles', () => {
  it('[AC:#242/I242-11] seed defines qa-winners-pending and resets announce state', () => {
    expect(seedSource).toContain("'qa-winners-pending'");
    expect(seedSource).toContain('resetWinnersPendingListing');
    expect(seedSource).toContain(
      "flag: 'open' | 'winners' | 'draft' | 'closed'",
    );
  });

  it('[AC:#242/I242-17] seed defines qa-paid-project and resets payment state', () => {
    expect(seedSource).toContain("'qa-paid-project'");
    expect(seedSource).toContain('resetPaymentState');
    expect(seedSource).toContain('ID.subPay');
    expect(seedSource).toContain(
      'resetPaymentState(prisma, [ID.subW, ID.subPay])',
    );
    expect(seedSource).toContain(
      'id: { in: [ID.subW, ID.subR, ID.subP1, ID.subP2, ID.subPay] }',
    );
  });

  it('[AC:#274/I274-5] the share-card long title is exactly 300 characters', () => {
    expect(QA_SHARE_CARD_LONG_TITLE).toHaveLength(300);
    expect(QA_SHARE_CARD_LONG_TITLE.startsWith('QA share-card title')).toBe(
      true,
    );
  });

  it('[AC:#274/I274-5] the share-card non-Latin title mixes Arabic and Krio', () => {
    expect(QA_SHARE_CARD_NON_LATIN_TITLE).toMatch(/[\u0600-\u06FF]/);
    expect(QA_SHARE_CARD_NON_LATIN_TITLE).toMatch(/Mek wi tek di wok kam/);
  });
});
