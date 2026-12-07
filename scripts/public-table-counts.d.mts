export type TableCount = {
  readonly table: string;
  readonly count: number;
};

export type CountMismatch = {
  readonly table: string;
  readonly first: number | undefined;
  readonly second: number | undefined;
};

export interface PublicTableCountClient {
  query(sql: string): Promise<{
    readonly rows: readonly Record<string, unknown>[];
  }>;
}

export function loadCounts(
  client: PublicTableCountClient,
): Promise<TableCount[]>;

export function diffCounts(
  first: readonly TableCount[],
  second: readonly TableCount[],
): CountMismatch[];

export function formatCountLines(
  heading: string,
  counts: readonly TableCount[],
): string;
