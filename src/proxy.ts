import type { NextRequest } from 'next/server';
import { NextResponse } from 'next/server';
import { readFileSync } from 'node:fs';
import path from 'node:path';

import { applyApiCacheControl } from '@/lib/cache-control';
import { REQUEST_ID_HEADER, requestIdFromHeader } from '@/lib/request-id';
import {
  applyContentSecurityPolicy,
  isMissingProductionCspHashes,
  parseCspManifest,
} from '@/lib/security-headers';

let cachedCspHashes: readonly string[] | undefined;
let missingCspHashesLogged = false;

function warnIfProductionCspHashesMissing(hashes: readonly string[]): void {
  if (missingCspHashesLogged) {
    return;
  }
  if (!isMissingProductionCspHashes(process.env.NODE_ENV ?? '', hashes)) {
    return;
  }
  missingCspHashesLogged = true;
  console.error(
    'CSP script hashes missing from the proxy bundle. Inline bootstrap scripts will be blocked.',
  );
}

function cspScriptHashes(): readonly string[] {
  if (cachedCspHashes !== undefined) {
    return cachedCspHashes;
  }
  const files = [
    path.join(process.cwd(), '.next', 'csp-manifest.json'),
    path.join(process.cwd(), '.next', 'server', 'csp-manifest.json'),
  ];
  for (const file of files) {
    try {
      const raw = readFileSync(/*turbopackIgnore: true*/ file, 'utf8');
      cachedCspHashes = parseCspManifest(raw).hashes;
      warnIfProductionCspHashesMissing(cachedCspHashes);
      return cachedCspHashes;
    } catch {}
  }
  cachedCspHashes = [];
  warnIfProductionCspHashesMissing(cachedCspHashes);
  return cachedCspHashes;
}

export function proxy(request: NextRequest): NextResponse {
  const requestId = requestIdFromHeader(request.headers.get(REQUEST_ID_HEADER));
  const requestHeaders = new Headers(request.headers);
  requestHeaders.set(REQUEST_ID_HEADER, requestId);
  const response = NextResponse.next({
    request: {
      headers: requestHeaders,
    },
  });
  response.headers.set(REQUEST_ID_HEADER, requestId);
  if (request.nextUrl.pathname.startsWith('/api/')) {
    applyApiCacheControl(request.nextUrl.pathname, response.headers);
  }
  applyContentSecurityPolicy(
    response.headers,
    process.env.NODE_ENV ?? '',
    cspScriptHashes(),
  );
  return response;
}

export const config = {
  matcher: [
    '/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)',
  ],
};
