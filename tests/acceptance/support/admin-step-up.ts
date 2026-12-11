// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Christex Foundation
// Observable admin step-up contract for #316. Paths come from ADR-0006,
// docs/architecture/data-flow.md, and I316's named action types.
import type { APIRequestContext, APIResponse } from '@playwright/test';
import { SEED } from './data';
import type { Account } from './env';

export const STEP_UP_INIT_PATH = '/api/me/step-up/init';
export const STEP_UP_PATH = '/api/me/step-up';
export const AUDIT_PATH = '/api/admin/audit';

export type AdminActionName = 'approve' | 'reject' | 'role-change' | 'export';

export type StepUpWindow = 'standard' | 'sensitive';

export interface AdminAction {
  readonly name: AdminActionName;
  readonly method: 'GET' | 'POST' | 'PATCH';
  readonly path: string;
  readonly body: Readonly<Record<string, unknown>> | undefined;
  readonly readPath: string;
  readonly window: StepUpWindow;
}

/**
 * I316-1 action types: approve, reject, role change.
 * Export is the ADR-0006 15-minute window case.
 */
export const QUEUE_AND_ROLE_ACTIONS: readonly AdminAction[] = [
  {
    name: 'approve',
    method: 'POST',
    path: `/api/admin/sponsors/${SEED.sponsorPending.slug}/approve`,
    body: { id: SEED.sponsorPending.id },
    readPath: `/api/admin/sponsors/${SEED.sponsorPending.slug}`,
    window: 'standard',
  },
  {
    name: 'reject',
    method: 'POST',
    path: `/api/admin/sponsors/${SEED.sponsorPending.slug}/reject`,
    body: { id: SEED.sponsorPending.id },
    readPath: `/api/admin/sponsors/${SEED.sponsorPending.slug}`,
    window: 'standard',
  },
  {
    name: 'role-change',
    method: 'PATCH',
    path: `/api/admin/users/${SEED.talent2.id}/role`,
    body: { role: 'USER' },
    readPath: `/api/admin/users/${SEED.talent2.id}`,
    window: 'sensitive',
  },
];

export const EXPORT_ACTION: AdminAction = {
  name: 'export',
  method: 'GET',
  path: '/api/admin/learn/exports/scores.csv',
  body: undefined,
  readPath: '/api/admin/learn/exports/scores.csv',
  window: 'sensitive',
};

export const STEP_UP_GATED_ACTIONS: readonly AdminAction[] = [
  ...QUEUE_AND_ROLE_ACTIONS,
  EXPORT_ACTION,
];

export function actionNamed(name: AdminActionName): AdminAction {
  const found = STEP_UP_GATED_ACTIONS.find((action) => action.name === name);
  if (found === undefined) {
    throw new Error(`missing admin action ${name}`);
  }
  return found;
}

export interface ResourceSnapshot {
  readonly status: number;
  readonly body: unknown;
}

export interface InspectedResponse {
  readonly status: number;
  readonly location: string | undefined;
  readonly body: unknown;
}

export function isFiveXx(status: number): boolean {
  return status >= 500 && status <= 599;
}

function errorToken(body: unknown): string | undefined {
  if (typeof body !== 'object' || body === null) {
    return undefined;
  }
  const record = body as Record<string, unknown>;
  if (typeof record.kind === 'string') {
    return record.kind;
  }
  const error = record.error;
  if (typeof error === 'string') {
    return error;
  }
  if (typeof error === 'object' && error !== null) {
    const nested = error as Record<string, unknown>;
    if (typeof nested.code === 'string') {
      return nested.code;
    }
  }
  return undefined;
}

/**
 * I316-1: 401, 403, or a step-up-required body or redirect.
 * A 5xx is never a pass. A 404 is the missing-feature fail.
 */
export function isStepUpRefusal(inspected: InspectedResponse): boolean {
  if (isFiveXx(inspected.status)) {
    return false;
  }
  if (inspected.status === 401 || inspected.status === 403) {
    return true;
  }
  const token = errorToken(inspected.body);
  if (token === 'step_up_required') {
    return true;
  }
  const location = inspected.location ?? '';
  if (
    inspected.status >= 300 &&
    inspected.status < 400 &&
    location.toLowerCase().includes('step-up')
  ) {
    return true;
  }
  return false;
}

export async function inspectResponse(
  response: APIResponse,
): Promise<InspectedResponse> {
  const status = response.status();
  const location = response.headers().location;
  const contentType = response.headers()['content-type'] ?? '';
  if (contentType.includes('json')) {
    return { status, location, body: await response.json() };
  }
  const text = await response.text();
  if (text.length === 0) {
    return { status, location, body: null };
  }
  try {
    return { status, location, body: JSON.parse(text) as unknown };
  } catch {
    return { status, location, body: null };
  }
}

export async function readSnapshot(
  request: APIRequestContext,
  path: string,
): Promise<ResourceSnapshot> {
  const response = await request.get(path, { maxRedirects: 0 });
  const inspected = await inspectResponse(response);
  return { status: inspected.status, body: inspected.body };
}

export async function sendAdminAction(
  request: APIRequestContext,
  action: AdminAction,
): Promise<InspectedResponse> {
  const response = await request.fetch(action.path, {
    method: action.method,
    ...(action.body === undefined ? {} : { data: action.body }),
    maxRedirects: 0,
  });
  return inspectResponse(response);
}

/**
 * Second-factor emailed code from the Privy test login. Not login itself.
 * ADR-0006: a fresh iat is not proof of step-up.
 */
export async function completeStepUp(
  request: APIRequestContext,
  account: Account,
): Promise<InspectedResponse> {
  await request.post(STEP_UP_INIT_PATH, { maxRedirects: 0 });
  const response = await request.post(STEP_UP_PATH, {
    data: { code: account.otp },
    maxRedirects: 0,
  });
  return inspectResponse(response);
}

export function auditRowCount(snapshot: ResourceSnapshot): number {
  const body = snapshot.body;
  if (Array.isArray(body)) {
    return body.length;
  }
  if (typeof body === 'object' && body !== null) {
    const record = body as Record<string, unknown>;
    if (Array.isArray(record.rows)) {
      return record.rows.length;
    }
    if (Array.isArray(record.items)) {
      return record.items.length;
    }
  }
  return 0;
}
