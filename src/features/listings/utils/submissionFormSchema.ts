import { z } from 'zod';

import { URL_REGEX } from '@/constants/URL_REGEX';
import type { User } from '@/interface/user';
import { getURLSanitized } from '@/utils/getURLSanitized';

import { extractSocialUsername } from '@/features/social/utils/extractUsername';
import { tweetLinkRegex } from '@/features/social/utils/regex';
import { telegramUsernameSchema } from '@/features/social/utils/schema';

import type { Listing } from '../types';

export type SubmissionFormValues = {
  link: string;
  tweet: string;
  otherInfo: string;
  ask: number | null;
  telegram: string;
  eligibilityAnswers: Array<{
    question: string;
    answer: string;
  }>;
};

/**
 * Initial react-hook-form values. `link` and `tweet` must be present so the
 * typeform can unmount those steps without dropping bounty URLs on submit.
 */
export function submissionFormDefaultValues(
  listing: Listing,
  user: User | null,
): SubmissionFormValues {
  return {
    link: '',
    tweet: '',
    otherInfo: '',
    ask: null,
    telegram: user?.telegram || '',
    eligibilityAnswers:
      Array.isArray(listing.eligibility) && listing.eligibility.length > 0
        ? listing.eligibility.map((question) => ({
            question: question.question,
            answer: '',
          }))
        : [],
  };
}

const projectTelegramSchema = z.preprocess((value) => {
  if (typeof value !== 'string') return value;
  return extractSocialUsername('telegram', value) || value;
}, telegramUsernameSchema);

/**
 * The submission typeform shows a visual `https://` addon. Canonicalize so a
 * host-only value still matches {@link URL_REGEX} after parse.
 */
const canonicalizeSubmissionUrl = (value: unknown): unknown => {
  if (typeof value !== 'string') return value;
  const trimmed = value.trim();
  if (trimmed === '') return '';
  return getURLSanitized(trimmed);
};

const requiredSubmissionLinkSchema = z.preprocess(
  canonicalizeSubmissionUrl,
  z.string().superRefine((value, ctx) => {
    if (value === '') {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'Add a valid link to continue',
      });
      return;
    }
    if (!URL_REGEX.test(value)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'Invalid URL',
      });
    }
  }),
);

const optionalSubmissionLinkSchema = z.preprocess(
  canonicalizeSubmissionUrl,
  z
    .union([z.literal(''), z.string().regex(URL_REGEX, 'Invalid URL')])
    .optional(),
);

const submissionSchema = (
  listing: Listing,
  minRewardAsk: number,
  maxRewardAsk: number,
  _user: User | null,
  _options?: { isAgent?: boolean },
) =>
  z
    .object({
      link:
        listing?.type === 'project'
          ? optionalSubmissionLinkSchema
          : requiredSubmissionLinkSchema,
      tweet: z.preprocess((value) => {
        if (typeof value !== 'string') return value;
        return value.trim();
      }, z
        .union([
          z.literal(''),
          z.string().regex(tweetLinkRegex, 'Invalid tweet link'),
        ])
        .optional()),
      otherInfo: z.string().optional(),
      ask: z
        .union([
          z
            .number()
            .min(0)
            .refine(
              (val) => {
                const decimalPlaces = (val.toString().split('.')[1] || '')
                  .length;
                return decimalPlaces <= 4;
              },
              { message: 'Maximum 4 decimal places allowed' },
            ),
          z.null(),
        ])
        .optional(),
      eligibilityAnswers: z
        .array(
          z.object({
            question: z.string(),
            answer: z.string(),
          }),
        )
        .optional(),
      telegram:
        listing?.type === 'project'
          ? projectTelegramSchema
          : z.string().nullable().optional(),
    })
    .superRefine((data, ctx) => {
      if (listing.type === 'project' && listing.compensationType !== 'fixed') {
        if (data.ask === undefined || data.ask === null || !data.ask) {
          ctx.addIssue({
            code: 'custom',
            path: ['ask'],
            message: 'Compensation is required',
          });
        } else if (
          listing.compensationType === 'range' &&
          data.ask < minRewardAsk
        ) {
          ctx.addIssue({
            code: 'custom',
            path: ['ask'],
            message: `Compensation must be at least ${minRewardAsk}`,
          });
        } else if (
          listing.compensationType === 'range' &&
          data.ask > maxRewardAsk
        ) {
          ctx.addIssue({
            code: 'custom',
            path: ['ask'],
            message: `Compensation cannot exceed ${maxRewardAsk}`,
          });
        }
      }

      const hasEligibilityQuestions =
        Array.isArray(listing.eligibility) && listing.eligibility.length > 0;

      if (hasEligibilityQuestions) {
        if (!data.eligibilityAnswers || data.eligibilityAnswers.length === 0) {
          ctx.addIssue({
            code: 'custom',
            path: ['eligibilityAnswers'],
            message: 'Eligibility answers are required for this listing',
          });
        } else {
          listing?.eligibility?.forEach((question, index) => {
            const byQuestion = data.eligibilityAnswers?.find(
              (entry) => entry.question === question.question,
            );
            const byIndex = data.eligibilityAnswers?.[index];
            const answer = (byQuestion?.answer ?? byIndex?.answer)?.trim();
            const optional = Boolean(question.optional);
            if (!optional && !answer) {
              ctx.addIssue({
                code: 'custom',
                path: ['eligibilityAnswers', index, 'answer'],
                message: `Required`,
              });
            }
            if (answer && (question.isLink || question.type === 'link')) {
              const urlResult = z
                .string()
                .regex(URL_REGEX, 'Invalid URL')
                .safeParse(getURLSanitized(answer));
              if (!urlResult.success) {
                ctx.addIssue({
                  code: z.ZodIssueCode.custom,
                  message: 'Please enter a valid URL',
                  path: ['eligibilityAnswers', index, 'answer'],
                });
              }
            }
          });
        }
      }
    });

export { submissionSchema };
