import { headers } from 'next/headers';
import type { NextRequest } from 'next/server';
import { NextResponse } from 'next/server';

import { internalErrorBody } from '@/lib/server/api-error';

import { getUserSession } from '@/features/auth/utils/getUserSession';
import { creditAggregate } from '@/features/credits/utils/creditAggregate';

export async function GET /* nosemgrep: christex.scs.rule1.deny-by-default -- getUserSession gates this route */(
  _request: NextRequest,
) {
  try {
    const headersList = await headers();
    const sessionResponse = await getUserSession(headersList);

    if (sessionResponse.status !== 200 || !sessionResponse.data) {
      return NextResponse.json(
        { error: sessionResponse.error },
        { status: sessionResponse.status },
      );
    }

    const { userId } = sessionResponse.data;

    if (!userId) {
      return NextResponse.json({ error: 'Missing userId' }, { status: 400 });
    }

    const balance = await creditAggregate(userId);

    return NextResponse.json({ balance });
  } catch (error: any) {
    return NextResponse.json(internalErrorBody(error), { status: 500 });
  }
}
