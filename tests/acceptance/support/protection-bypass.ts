// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Christex Foundation
import type {
  APIRequestContext,
  APIResponse,
  BrowserContext,
  Request,
} from '@playwright/test';
import { isAllowedProtectionBypassHost } from '../../../scripts/protection-bypass-host';
import { assertAllowedHost, targetBaseUrl } from './env';

export const PROTECTION_BYPASS_HEADER = 'x-vercel-protection-bypass';

const MUTATING_METHODS = [
  'delete',
  'fetch',
  'get',
  'head',
  'patch',
  'post',
  'put',
] as const;

const METHOD_BY_PROP = {
  delete: 'DELETE',
  get: 'GET',
  head: 'HEAD',
  patch: 'PATCH',
  post: 'POST',
  put: 'PUT',
} as const;

/** Playwright's default `maxRedirects` for APIRequestContext. */
export const DEFAULT_MAX_REDIRECTS = 20;

const REDIRECT_STATUSES = new Set([301, 302, 303, 307, 308]);

const REQUEST_BODY_HEADER_NAMES = new Set([
  'content-encoding',
  'content-language',
  'content-length',
  'content-location',
  'content-type',
]);

type FetchOptions = NonNullable<Parameters<APIRequestContext['fetch']>[1]>;

const splitHostList = (raw: string | undefined): string[] =>
  (raw ?? '')
    .split(',')
    .map((host) => host.trim().toLowerCase())
    .filter((host) => host.length > 0);

export function protectionBypassSecret(): string {
  return (process.env.VERCEL_AUTOMATION_BYPASS_SECRET ?? '').trim();
}

export function resolveAgainstBase(url: string, baseUrl: string): string {
  return new URL(url, baseUrl).href;
}

/**
 * True only for the E2E origin, and only when that origin is on the staging
 * allowlist. Third-party hosts and redirects off-origin never match.
 */
export function shouldAttachProtectionBypass(
  requestUrl: string,
  baseUrl: string = targetBaseUrl(),
): boolean {
  if (protectionBypassSecret().length === 0) {
    return false;
  }
  let requestOrigin: string;
  let baseOrigin: string;
  let hostname: string;
  try {
    const resolved = new URL(requestUrl, baseUrl);
    requestOrigin = resolved.origin;
    baseOrigin = new URL(baseUrl).origin;
    hostname = resolved.hostname;
  } catch {
    return false;
  }
  if (requestOrigin !== baseOrigin) {
    return false;
  }
  try {
    assertAllowedHost(requestOrigin);
  } catch {
    return false;
  }
  return isAllowedProtectionBypassHost(
    hostname,
    splitHostList(process.env.PRODUCTION_HOST),
    splitHostList(process.env.STAGING_ALLOWED_HOSTS),
  );
}

export function protectionBypassHeadersFor(
  requestUrl: string,
  baseUrl: string,
  headers: Readonly<Record<string, string>> | undefined = {},
): Record<string, string> {
  const next: Record<string, string> = {};
  for (const [name, value] of Object.entries(headers)) {
    if (name.toLowerCase() === PROTECTION_BYPASS_HEADER) {
      continue;
    }
    next[name] = value;
  }
  if (shouldAttachProtectionBypass(requestUrl, baseUrl)) {
    next[PROTECTION_BYPASS_HEADER] = protectionBypassSecret();
  }
  return next;
}

function hrefOf(url: string | Request, baseUrl: string): string {
  if (typeof url === 'string') {
    return resolveAgainstBase(url, baseUrl);
  }
  return url.url();
}

function locationHeader(response: APIResponse): string | undefined {
  for (const [name, value] of Object.entries(response.headers())) {
    if (name.toLowerCase() === 'location' && value.length > 0) {
      return value;
    }
  }
  return undefined;
}

function dropBodyHeaders(
  headers: Readonly<Record<string, string>> | undefined,
): Record<string, string> {
  const next: Record<string, string> = {};
  for (const [name, value] of Object.entries(headers ?? {})) {
    if (REQUEST_BODY_HEADER_NAMES.has(name.toLowerCase())) {
      continue;
    }
    next[name] = value;
  }
  return next;
}

/**
 * Fetch redirect method/body: 301/302 POST → GET and drop body; 303 → GET
 * (HEAD stays HEAD) and drop body; 307/308 keep method and body.
 */
export function redirectHopMethodAndBody(
  status: number,
  method: string,
  options: FetchOptions,
): { readonly method: string; readonly options: FetchOptions } {
  const upper = method.toUpperCase();
  const rewriteToGet =
    ((status === 301 || status === 302) && upper === 'POST') ||
    (status === 303 && upper !== 'GET' && upper !== 'HEAD');
  if (!rewriteToGet) {
    return { method: upper, options };
  }
  const next: FetchOptions = { ...options };
  delete next.data;
  delete next.form;
  delete next.multipart;
  next.headers = dropBodyHeaders(options.headers);
  return { method: 'GET', options: next };
}

function omitFetchKeys(
  options: FetchOptions,
  keys: readonly (keyof FetchOptions)[],
): FetchOptions {
  const next: FetchOptions = { ...options };
  for (const key of keys) {
    delete next[key];
  }
  return next;
}

async function fetchFollowingRedirects(
  request: APIRequestContext,
  url: string | Request,
  options: FetchOptions | undefined,
  baseUrl: string,
  method: string,
): Promise<APIResponse> {
  const requestedMax = options?.maxRedirects ?? DEFAULT_MAX_REDIRECTS;
  let currentUrl = hrefOf(url, baseUrl);
  let currentMethod = method.toUpperCase();
  let currentOptions: FetchOptions = omitFetchKeys({ ...(options ?? {}) }, [
    'maxRedirects',
    'method',
  ]);

  for (let hops = 0; ; hops += 1) {
    const response = await request.fetch(currentUrl, {
      ...currentOptions,
      method: currentMethod,
      headers: protectionBypassHeadersFor(
        currentUrl,
        baseUrl,
        currentOptions.headers,
      ),
      maxRedirects: 0,
    });
    const status = response.status();
    const shouldFollow = requestedMax > 0 && REDIRECT_STATUSES.has(status);
    if (!shouldFollow) {
      return response;
    }
    if (hops >= requestedMax) {
      await response.dispose();
      throw new Error('Max redirect count exceeded');
    }
    const location = locationHeader(response);
    if (location === undefined) {
      return response;
    }
    const nextUrl = new URL(location, currentUrl).href;
    await response.dispose();
    const next = redirectHopMethodAndBody(
      status,
      currentMethod,
      currentOptions,
    );
    currentMethod = next.method;
    currentOptions = omitFetchKeys(next.options, ['params']);
    currentUrl = nextUrl;
  }
}

/**
 * Follows redirects by hand (`maxRedirects: 0` on every underlying call) so
 * each hop re-checks origin before attaching {@link PROTECTION_BYPASS_HEADER}.
 */
export function wrapRequestContext(
  request: APIRequestContext,
  baseUrl: string,
): APIRequestContext {
  return new Proxy(request, {
    get(target, prop, receiver) {
      if (
        typeof prop === 'string' &&
        (MUTATING_METHODS as readonly string[]).includes(prop)
      ) {
        return (url: string | Request, options?: FetchOptions) => {
          const method =
            prop === 'fetch'
              ? String(options?.method ?? 'GET')
              : METHOD_BY_PROP[prop as keyof typeof METHOD_BY_PROP];
          return fetchFollowingRedirects(target, url, options, baseUrl, method);
        };
      }
      const value = Reflect.get(target, prop, receiver) as unknown;
      if (typeof value === 'function') {
        return value.bind(target);
      }
      return value;
    },
  });
}

function explicitRouteHeaders(
  requestUrl: string,
  baseUrl: string,
  requestHeaders: Readonly<Record<string, string>>,
): Record<string, string | undefined> {
  const headers: Record<string, string | undefined> = {};
  for (const [name, value] of Object.entries(requestHeaders)) {
    if (name.toLowerCase() === PROTECTION_BYPASS_HEADER) {
      continue;
    }
    headers[name] = value;
  }
  if (shouldAttachProtectionBypass(requestUrl, baseUrl)) {
    headers[PROTECTION_BYPASS_HEADER] = protectionBypassSecret();
  } else {
    headers[PROTECTION_BYPASS_HEADER] = undefined;
  }
  return headers;
}

function definedHeaders(
  headers: Readonly<Record<string, string | undefined>>,
): Record<string, string> {
  const next: Record<string, string> = {};
  for (const [name, value] of Object.entries(headers)) {
    if (value !== undefined) {
      next[name] = value;
    }
  }
  return next;
}

/**
 * Always passes an explicit full headers object. Off-origin hops copy
 * `request.headers()` and delete the bypass key (including `undefined` so
 * Playwright's merge strips it). Chromium reapplies `route.continue({
 * headers })` onto redirect hops without re-entering this handler, so an
 * allowed-origin hop is `fetch({ maxRedirects: 0 })` + `fulfill`. The
 * browser then requests the next URL, and this handler runs again.
 */
export async function attachProtectionBypassRoute(
  context: BrowserContext,
  baseUrl: string,
): Promise<void> {
  await context.route('**/*', async (route, request) => {
    const headers = explicitRouteHeaders(
      request.url(),
      baseUrl,
      request.headers(),
    );
    if (shouldAttachProtectionBypass(request.url(), baseUrl)) {
      const response = await route.fetch({
        headers: definedHeaders(headers),
        maxRedirects: 0,
      });
      await route.fulfill({ response });
      return;
    }
    await route.continue({
      headers: headers as Record<string, string>,
    });
  });
}
