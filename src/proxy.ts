import type { NextRequest } from 'next/server';
import { NextResponse } from 'next/server';

import { applyApiCacheControl } from '@/lib/cache-control';
import { REQUEST_ID_HEADER, requestIdFromHeader } from '@/lib/request-id';
import { applyContentSecurityPolicy } from '@/lib/security-headers';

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
  applyContentSecurityPolicy(response.headers, process.env.NODE_ENV ?? '');
  return response;
}

export const config = {
  matcher: [
    '/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)',
  ],
};
