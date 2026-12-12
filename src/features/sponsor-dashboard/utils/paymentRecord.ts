export type PaymentDetailEntry = {
  readonly txId: string;
  readonly amount: number;
  readonly tranche: number;
  readonly recordedBy?: string;
  readonly recordedAt?: string;
  readonly correction?: {
    readonly recordedBy: string;
    readonly recordedAt: string;
    readonly previousTxId: string;
    readonly previousAmount: number;
  };
};

type IncomingPayment = {
  readonly txId: string;
  readonly amount: number;
  readonly tranche: number;
};

function asEntries(value: unknown): PaymentDetailEntry[] {
  if (!Array.isArray(value)) return [];
  return value.filter(
    (entry): entry is PaymentDetailEntry =>
      !!entry &&
      typeof entry === 'object' &&
      typeof entry.txId === 'string' &&
      typeof entry.amount === 'number' &&
      typeof entry.tranche === 'number',
  );
}

/**
 * Appends a payment. The first entry for a tranche stores who recorded it and
 * when. The same txId for that tranche is a no-op. A different txId appends a
 * correction. Earlier objects are not edited.
 */
export function appendPaymentDetail(
  existing: unknown,
  incoming: IncomingPayment,
  recordedBy: string,
  recordedAt: string = new Date().toISOString(),
): PaymentDetailEntry[] {
  const prior = asEntries(existing);
  const previous = [...prior]
    .reverse()
    .find((entry) => entry.tranche === incoming.tranche);
  if (previous && previous.txId === incoming.txId) {
    return prior;
  }
  const next: PaymentDetailEntry = previous
    ? {
        txId: incoming.txId,
        amount: incoming.amount,
        tranche: incoming.tranche,
        correction: {
          recordedBy,
          recordedAt,
          previousTxId: previous.txId,
          previousAmount: previous.amount,
        },
      }
    : {
        txId: incoming.txId,
        amount: incoming.amount,
        tranche: incoming.tranche,
        recordedBy,
        recordedAt,
      };
  return [...prior, next];
}

/** Latest amount for each tranche. A correction replaces the earlier amount in the total only. */
export function totalLatestPaymentAmount(
  entries: readonly PaymentDetailEntry[],
): number {
  const latest = new Map<number, number>();
  for (const entry of entries) {
    latest.set(entry.tranche, entry.amount);
  }
  let total = 0;
  for (const amount of latest.values()) total += amount;
  return total;
}

export function maxPaymentTranche(existing: unknown): number {
  return asEntries(existing).reduce(
    (max, entry) => Math.max(max, entry.tranche),
    0,
  );
}
