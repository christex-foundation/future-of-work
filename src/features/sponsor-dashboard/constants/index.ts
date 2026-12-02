import type { BountyType } from '@/prisma/enums';

type LabelMenuOption = {
  readonly label: string;
  readonly value: string;
  readonly hidden?: boolean;
  readonly aiOnly?: boolean;
};

export const labelMenuOptions = (
  type: BountyType | undefined,
): LabelMenuOption[] => [
  { label: 'Unreviewed', value: 'Unreviewed' },
  ...(type !== 'project' ? [{ label: 'Reviewed', value: 'Reviewed' }] : []),
  { label: 'Shortlisted', value: 'Shortlisted' },
  ...(type === 'project' || type === 'bounty'
    ? [
        { label: 'Mid Quality', value: 'Mid_Quality' },
        { label: 'Low Quality', value: 'Low_Quality' },
      ]
    : []),
  { label: 'Spam', value: 'Spam', hidden: true },
  ...(type === 'bounty'
    ? [
        {
          label: 'Inaccessible',
          value: 'Inaccessible',
          hidden: true,
          aiOnly: true,
        },
        {
          label: 'Needs Review',
          value: 'Needs_Review',
          hidden: true,
          aiOnly: true,
        },
      ]
    : []),
];
