// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Christex Foundation
import type {
  APIRequestContext,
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

type RequestInitHeaders = {
  readonly headers?: Readonly<Record<string, string>>;
};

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
        const method = Reflect.get(target, prop, receiver) as (
          url: string | Request,
          options?: RequestInitHeaders,
        ) => ReturnType<APIRequestContext['get']>;
        return (url: string | Request, options?: RequestInitHeaders) => {
          const href = hrefOf(url, baseUrl);
          return method.call(target, url, {
            ...options,
            headers: protectionBypassHeadersFor(
              href,
              baseUrl,
              options?.headers,
            ),
          });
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

export async function attachProtectionBypassRoute(
  context: BrowserContext,
  baseUrl: string,
): Promise<void> {
  await context.route('**/*', async (route, request) => {
    await route.continue({
      headers: protectionBypassHeadersFor(
        request.url(),
        baseUrl,
        request.headers(),
      ),
    });
  });
}
