// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Christex Foundation

export const CLIENT_ERROR_PATH = '/api/client-error';

export const CLIENT_ERROR_MAX_BYTES = 4096;

export const CLIENT_ERROR_KINDS = ['error', 'unhandledrejection'] as const;

export type ClientErrorKind = (typeof CLIENT_ERROR_KINDS)[number];

export const CLIENT_ERROR_NAME_MAX = 128;

export const CLIENT_ERROR_MESSAGE_MAX = 1024;

export const CLIENT_ERROR_STACK_MAX = 2048;

export type ClientErrorReport = {
  readonly kind: ClientErrorKind;
  readonly name: string;
  readonly message: string;
  readonly stack: string | undefined;
};
