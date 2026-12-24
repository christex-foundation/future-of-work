import { openrouter } from '@openrouter/ai-sdk-provider';
import { convertToModelMessages, streamText } from 'ai';
import { headers } from 'next/headers';
import type { NextRequest } from 'next/server';
import { NextResponse } from 'next/server';
import { ZodError } from 'zod';

import { getOpenRouterModel } from '@/lib/openrouter-model';
import { aiGenerateRateLimiter } from '@/lib/ratelimit';
import { checkAndApplyRateLimitApp } from '@/lib/rateLimiterService';
import { internalErrorBody } from '@/lib/server/api-error';
import logger from '@/lib/server/log';
import { getTokenBySymbol } from '@/server/tokenList';
import { safeStringify } from '@/utils/safeStringify';

import { getSponsorSession } from '@/features/auth/utils/getSponsorSession';
import { autoGenerateChatSchema } from '@/features/listing-builder/components/AutoGenerate/schema';

import { getDescriptionPrompt } from './prompts';

export async function POST /* nosemgrep: christex.scs.rule1.deny-by-default -- getSponsorSession gates this route */(
  req: NextRequest,
) {
  try {
    const session = await getSponsorSession(await headers());

    if (session.error || !session.data) {
      return NextResponse.json(
        { error: session.error },
        { status: session.status },
      );
    }

    const userId = session.data.userId;

    const rateLimitResponse = await checkAndApplyRateLimitApp({
      limiter: aiGenerateRateLimiter,
      identifier: userId,
      routeName: 'aiGenerateDescription',
    });

    if (rateLimitResponse) {
      return rateLimitResponse;
    }

    const parsed = await autoGenerateChatSchema.parseAsync(await req.json());
    const { messages, listingType, company, token, tokenUsdAmount } = parsed;
    logger.debug('Request body: ', safeStringify(parsed));

    const tokenMetadata = await getTokenBySymbol(token, {
      includeInactive: true,
    });

    const systemPrompt = getDescriptionPrompt(listingType, {
      company,
      token,
      tokenName: tokenMetadata?.tokenName,
      tokenUsdAmount,
    });

    const result = streamText({
      model: openrouter(getOpenRouterModel(), {
        extraBody: {
          plugins: [
            {
              id: 'web',
              max_results: 3,
            },
          ],
        },
      }),
      system: systemPrompt,
      messages: convertToModelMessages(messages),
      headers: {
        'HTTP-Referer': process.env.NEXT_PUBLIC_SITE_URL,
        'X-Title': 'Future of Work - AI Listing Builder',
      },
    });

    return result.toUIMessageStreamResponse();
  } catch (error) {
    if (error instanceof ZodError) {
      logger.error('Validation error:', safeStringify(error.errors));
      return new Response(
        JSON.stringify({
          error: 'Invalid input data',
          details: error.flatten(),
        }),
        {
          status: 400,
          headers: { 'Content-Type': 'application/json' },
        },
      );
    }

    return NextResponse.json(internalErrorBody(error), { status: 500 });
  }
}
