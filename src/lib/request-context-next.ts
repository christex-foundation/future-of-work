import { acceptedRequestId } from '@/lib/request-id';

type RequestIdReader = () => string | null;

let installed = false;

export async function bindNextRequestIdReader(
  install: (reader: RequestIdReader) => void,
): Promise<void> {
  if (installed) {
    return;
  }
  const asyncLocalStorage = (globalThis as { AsyncLocalStorage?: unknown })
    .AsyncLocalStorage;
  if (typeof asyncLocalStorage !== 'function') {
    return;
  }
  try {
    const { workUnitAsyncStorage } = await import(
      'next/dist/server/app-render/work-unit-async-storage.external'
    );
    install(() => {
      const current = workUnitAsyncStorage.getStore();
      if (
        current?.type !== 'request' &&
        current?.type !== 'prerender-runtime'
      ) {
        return null;
      }
      return acceptedRequestId(current.headers?.get('x-request-id'));
    });
  } catch {
    return;
  }
  installed = true;
}
