import { createRateLimiter } from './redis';

export const aiGenerateRateLimiter = createRateLimiter({
  tokens: 20,
  window: '1 m',
  prefix: 'ratelimit:ai_generate',
});

export const agentRegisterRateLimiter = createRateLimiter({
  tokens: 60,
  window: '1 h',
  prefix: 'ratelimit:agent_register',
});

export const agentSubmitRateLimiter = createRateLimiter({
  tokens: 60,
  window: '1 h',
  prefix: 'ratelimit:agent_submit',
});

export const agentCommentRateLimiter = createRateLimiter({
  tokens: 120,
  window: '1 h',
  prefix: 'ratelimit:agent_comment',
});

export const agentClaimRateLimiter = createRateLimiter({
  tokens: 20,
  window: '10 m',
  prefix: 'ratelimit:agent_claim',
});

export const agentRevokeRateLimiter = createRateLimiter({
  tokens: 20,
  window: '10 m',
  prefix: 'ratelimit:agent_revoke',
});

export const ogMetadataRateLimiter = createRateLimiter({
  tokens: 60,
  window: '1 m',
  prefix: 'ratelimit:og_metadata',
});

export const walletPriceRateLimiter = createRateLimiter({
  tokens: 60,
  window: '1 m',
  prefix: 'ratelimit:wallet_price',
  onUnavailable: 'deny',
});

export const supportEmailRateLimiter = createRateLimiter({
  tokens: 5,
  window: '1 h',
  prefix: 'ratelimit:support_email',
});

export const reportListingRateLimiter = createRateLimiter({
  tokens: 5,
  window: '1 h',
  prefix: 'ratelimit:report_listing',
});

export const clientErrorRateLimiter = createRateLimiter({
  tokens: 20,
  window: '1 m',
  prefix: 'ratelimit:client_error',
});

export const inviteVerifyRateLimiter = createRateLimiter({
  tokens: 20,
  window: '10 m',
  prefix: 'ratelimit:invite_verify',
});

export const stepUpInitRateLimiter = createRateLimiter({
  tokens: 5,
  window: '15 m',
  prefix: 'ratelimit:step_up_init',
  onUnavailable: 'deny',
});

export const stepUpVerifyRateLimiter = createRateLimiter({
  tokens: 10,
  window: '15 m',
  prefix: 'ratelimit:step_up_verify',
  onUnavailable: 'deny',
});
