// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Christex Foundation
import type { ReactNode } from 'react';
import { isValidElement } from 'react';

import { isMailCaptureEnabled } from '@/lib/mail-capture';
import logger from '@/lib/server/log';

import type { SendEmailInput } from './resend';

function recipientsOf(to: SendEmailInput['to']): readonly string[] {
  if (typeof to === 'string') {
    return [to.toLowerCase()];
  }
  return to.map((address) => address.toLowerCase());
}

function attrMarkup(props: Record<string, unknown>): string {
  let out = '';
  for (const [key, value] of Object.entries(props)) {
    if (key === 'children' || value == null || value === false) {
      continue;
    }
    if (typeof value !== 'string') {
      continue;
    }
    out += ` ${key}="${value.replace(/"/g, '&quot;')}"`;
  }
  return out;
}

function renderNode(node: ReactNode): string {
  if (node == null || typeof node === 'boolean') {
    return '';
  }
  if (typeof node === 'string' || typeof node === 'number') {
    return String(node);
  }
  if (Array.isArray(node)) {
    return node.map(renderNode).join('');
  }
  if (!isValidElement(node)) {
    return '';
  }
  const props = node.props as Record<string, unknown>;
  const type = node.type;
  if (typeof type === 'function') {
    return renderNode(
      (type as (next: Record<string, unknown>) => ReactNode)(props),
    );
  }
  if (typeof type !== 'string') {
    return renderNode(props.children as ReactNode);
  }
  if (type === 'br') {
    return '<br/>';
  }
  return `<${type}${attrMarkup(props)}>${renderNode(props.children as ReactNode)}</${type}>`;
}

function renderCapturedBody(input: SendEmailInput): string {
  if (input.text !== undefined) {
    return input.text;
  }
  if (input.react !== undefined) {
    return renderNode(input.react);
  }
  return '';
}

/**
 * Writes the rendered message when capture is enabled. Failures stay captured
 * and never send. The log line does not include the address or body.
 */
export async function persistCapturedMail(
  input: SendEmailInput,
): Promise<void> {
  if (!isMailCaptureEnabled()) {
    return;
  }
  try {
    const { insertCapturedMail } = await import(
      '@/lib/server/data/captured-mail'
    );
    const body = renderCapturedBody(input);
    for (const to of recipientsOf(input.to)) {
      await insertCapturedMail({
        to,
        subject: input.subject,
        body,
        template: input.template,
      });
    }
  } catch {
    logger.error('Email capture persist failed');
  }
}
