import { AsyncLocalStorage } from 'node:async_hooks';

import { acceptedRequestId } from '@/lib/request-id';

type Store = {
  readonly requestId: string;
};

type RequestIdReader = () => string | null;

type LogGlobals = typeof globalThis & {
  __fowRequestId?: RequestIdReader;
};

const storage = new AsyncLocalStorage<Store>();
const logGlobals = globalThis as LogGlobals;

let readNext: RequestIdReader = () => null;

function readBoundRequestId(): string | null {
  const bound = storage.getStore()?.requestId;
  if (bound !== undefined) {
    return bound;
  }
  try {
    return readNext();
  } catch {
    return null;
  }
}

export function currentRequestId(): string | null {
  return readBoundRequestId();
}

logGlobals.__fowRequestId = readBoundRequestId;

export function enterRequestId(requestId: string): void {
  const accepted = acceptedRequestId(requestId);
  if (accepted === null) {
    return;
  }
  storage.enterWith({ requestId: accepted });
}

export function runWithRequestId<TResult>(
  requestId: string,
  fn: () => TResult,
): TResult {
  const accepted = acceptedRequestId(requestId);
  if (accepted === null) {
    return fn();
  }
  return storage.run({ requestId: accepted }, fn);
}

export function installNextRequestIdReader(reader: RequestIdReader): void {
  readNext = reader;
}
