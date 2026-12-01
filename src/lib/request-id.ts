export const REQUEST_ID_HEADER = 'x-request-id';

const MIN_LENGTH = 8;
const MAX_LENGTH = 128;
const TOKEN = /^[A-Za-z0-9._-]+$/;

export function acceptedRequestId(
  value: string | null | undefined,
): string | null {
  if (value === null || value === undefined) {
    return null;
  }
  const token = value.trim();
  if (token.length < MIN_LENGTH || token.length > MAX_LENGTH) {
    return null;
  }
  if (!TOKEN.test(token)) {
    return null;
  }
  return token;
}

export function requestIdFromHeader(value: string | null | undefined): string {
  return acceptedRequestId(value) ?? crypto.randomUUID();
}

export function requestIdFromNodeHeader(
  value: string | readonly string[] | undefined,
): string {
  const first = Array.isArray(value) ? value[0] : value;
  return requestIdFromHeader(first);
}
