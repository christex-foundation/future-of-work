import { NextResponse } from 'next/server';

export const FEATURE_DISABLED = {
  error: {
    code: 'feature_disabled',
    message: 'This action is disabled.',
  },
} as const;

// post-launch: re-enable with a DB guarantee
function isPostLaunchFeatureDisabled(): boolean {
  return true;
}

export function featureDisabledAppResponse(): NextResponse | null {
  if (!isPostLaunchFeatureDisabled()) {
    return null;
  }
  return NextResponse.json(FEATURE_DISABLED, { status: 503 });
}
