import { toast } from 'sonner';

import { dayjs } from '@/utils/dayjs';

import type { CreditEntry } from '../components/CreditLog';

const isSpamEntry = (entry: CreditEntry): boolean => {
  return entry.type === 'SPAM_PENALTY';
};

export const canDispute = (
  entry: CreditEntry,
  allEntries: CreditEntry[],
  showToast: boolean = false,
): boolean => {
  if (!isSpamEntry(entry)) return false;

  const createdAt = dayjs(entry.createdAt);
  const now = dayjs();
  const daysSinceCreation = now.diff(createdAt, 'days');

  if (daysSinceCreation > 7) {
    if (showToast) {
      toast.error('You can only dispute within 7 days of the penalty');
    }
    return false;
  }

  const hasExistingDispute = allEntries.some(
    (existingEntry) =>
      existingEntry.submission?.id === entry.submission?.id &&
      existingEntry.type === 'SPAM_DISPUTE',
  );

  if (hasExistingDispute) {
    if (showToast) {
      toast.error("You've already submitted a dispute for this submission");
    }
    return false;
  }

  return true;
};
