declare module 'next/dist/server/app-render/work-unit-async-storage.external' {
  type RequestStoreHeaders = {
    get(name: string): string | null;
  };

  type RequestStore = {
    readonly type?: string;
    readonly headers?: RequestStoreHeaders;
  };

  export const workUnitAsyncStorage: {
    getStore(): RequestStore | undefined;
    run<TResult>(store: RequestStore, fn: () => TResult): TResult;
  };
}
