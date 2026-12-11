// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Christex Foundation
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

const post = vi.hoisted(() => vi.fn());

vi.mock('@/lib/api', () => ({
  api: { post },
}));

import { StepUpPrompt } from './components/StepUpPrompt';

describe('StepUpPrompt', () => {
  it('renders a Send code button and does not send on render', () => {
    const html = renderToStaticMarkup(createElement(StepUpPrompt));

    expect(html).toContain('Send code');
    expect(html).toContain('type="button"');
    expect(post).not.toHaveBeenCalled();
  });
});
