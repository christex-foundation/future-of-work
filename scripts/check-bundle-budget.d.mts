// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Christex Foundation

export const extractJs: (text: string) => Set<string>;
export const normRoute: (route: string) => string;
export const pagesHtmlRel: (route: string) => string;
export const eagerScriptFilesFromHtml: (html: string) => Set<string>;
export const eagerFilesFor: (
  buildManifest: unknown,
  appPages: unknown,
  route: string,
  html?: string,
) => Set<string>;
