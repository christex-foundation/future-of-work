import type { NextApiHandler, NextApiRequest, NextApiResponse } from 'next';
import { NextResponse } from 'next/server';

export const FEATURE_DISABLED = {
  error: {
    code: 'feature_disabled',
    message: 'This action is disabled.',
  },
} as const;

// post-launch: re-enable with a DB guarantee
export function isPostLaunchFeatureDisabled(): boolean {
  return true;
}

export function featureDisabledAppResponse(): NextResponse | null {
  if (!isPostLaunchFeatureDisabled()) {
    return null;
  }
  return NextResponse.json(FEATURE_DISABLED, { status: 503 });
}

export function gatePagesHandler(handler: NextApiHandler): NextApiHandler {
  return async (req: NextApiRequest, res: NextApiResponse) => {
    if (isPostLaunchFeatureDisabled()) {
      res.status(503).json(FEATURE_DISABLED);
      return;
    }
    return handler(req, res);
  };
}
