// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Christex Foundation
import { describe, expect, it } from 'vitest';

import { appendPaymentDetail } from '@/features/sponsor-dashboard/utils/paymentRecord';

const RECORDED_AT = '2026-12-12T11:00:00.000Z';
const ACTOR = 'user-1';
const PAYMENT = { txId: 'tx-1', amount: 10, tranche: 1 };

describe('appendPaymentDetail', () => {
  it('[AC:#242/I242-17] first entry carries recordedBy and recordedAt', () => {
    const entries = appendPaymentDetail([], PAYMENT, ACTOR, RECORDED_AT);
    expect(entries).toEqual([
      {
        txId: 'tx-1',
        amount: 10,
        tranche: 1,
        recordedBy: ACTOR,
        recordedAt: RECORDED_AT,
      },
    ]);
  });

  it('[AC:#242/I242-17] same txId twice leaves one entry', () => {
    const first = appendPaymentDetail([], PAYMENT, ACTOR, RECORDED_AT);
    const second = appendPaymentDetail(
      first,
      { ...PAYMENT, amount: 99 },
      'user-2',
      '2026-12-13T00:00:00.000Z',
    );
    expect(second).toHaveLength(1);
    expect(second).toEqual(first);
  });

  it('[AC:#242/I242-17] a different txId adds a correction', () => {
    const first = appendPaymentDetail([], PAYMENT, ACTOR, RECORDED_AT);
    const second = appendPaymentDetail(
      first,
      { txId: 'tx-2', amount: 12, tranche: 1 },
      'user-2',
      '2026-12-13T00:00:00.000Z',
    );
    expect(second).toEqual([
      {
        txId: 'tx-1',
        amount: 10,
        tranche: 1,
        recordedBy: ACTOR,
        recordedAt: RECORDED_AT,
      },
      {
        txId: 'tx-2',
        amount: 12,
        tranche: 1,
        correction: {
          recordedBy: 'user-2',
          recordedAt: '2026-12-13T00:00:00.000Z',
          previousTxId: 'tx-1',
          previousAmount: 10,
        },
      },
    ]);
  });
});
