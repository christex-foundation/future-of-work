import { currentRequestId } from '@/lib/request-context';
import { requestIdFromHeader } from '@/lib/request-id';
import logger from '@/lib/server/log';

export const INTERNAL_ERROR_MESSAGE = 'Internal server error';

export type InternalErrorBody = {
  readonly error: string;
  readonly requestId: string;
};

function detailsForLog(error: unknown): unknown {
  if (error instanceof Error) {
    return {
      name: error.name,
      message: error.message,
      code: 'code' in error ? error.code : undefined,
    };
  }
  return error;
}

/**
 * Maps unknown or Prisma failures to a generic 500 body. Logs the real error
 * with the request id. Callers always respond with status 500.
 */
export function internalErrorBody(error: unknown): InternalErrorBody {
  const requestId = currentRequestId() ?? requestIdFromHeader(null);
  logger.error('api.internal_error', {
    requestId,
    error: detailsForLog(error),
  });
  return {
    error: INTERNAL_ERROR_MESSAGE,
    requestId,
  };
}
