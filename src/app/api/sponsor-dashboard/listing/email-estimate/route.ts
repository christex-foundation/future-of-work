import { headers } from 'next/headers';
import { NextResponse } from 'next/server';
import { z } from 'zod';

import { skillsArraySchema } from '@/interface/skills';
import logger from '@/lib/server/log';

import { validateSession } from '@/features/auth/utils/getSponsorSession';
import { getEmailEstimate } from '@/features/listing-builder/components/Form/Boost/server-queries';

const BodySchema = z.object({
  skills: skillsArraySchema,
  region: z.string().optional().nullable(),
});

// nosemgrep: christex.scs.rule1.deny-by-default -- session via getUserSession/validateSession; requireAuth later
export async function POST(request: Request) {
  const sessionResult = await validateSession(await headers());
  if ('error' in sessionResult) {
    return sessionResult.error;
  }

  try {
    const json = await request.json();
    const { skills, region } = BodySchema.parse(json);

    const count = await getEmailEstimate(skills, region);
    return NextResponse.json({ count });
  } catch (error) {
    logger.error('email-estimate error', error);
    return NextResponse.json({ error: 'Bad Request' }, { status: 400 });
  }
}
