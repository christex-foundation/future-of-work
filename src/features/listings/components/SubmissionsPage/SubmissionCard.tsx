import { useQuery } from '@tanstack/react-query';
import { ArrowUpRight } from 'lucide-react';
import Link from 'next/link';

import { Button } from '@/components/ui/button';
import { ASSET_URL } from '@/constants/ASSET_URL';
import type { User } from '@/interface/user';
import { ogImageQuery } from '@/queries/og';
import { getURLSanitized } from '@/utils/getURLSanitized';

import { EarnAvatar } from '@/features/talent/components/EarnAvatar';

import type { Rewards } from '../../types';
import { Badge } from './Badge';

interface Props {
  readonly winner: boolean;
  readonly winnerPosition?: keyof Rewards | undefined;
  readonly talent: User;
  readonly id: string;
  readonly link: string;
}

export const SubmissionCard = ({
  winnerPosition,
  winner,
  talent,
  link,
}: Props) => {
  const { data: ogData } = useQuery(ogImageQuery(link));

  return (
    <div className="relative w-full cursor-pointer overflow-hidden rounded-md bg-white md:w-60">
      <div className="mb-2 flex w-full justify-between gap-2">
        <Link href={`/earn/t/${talent?.username}`}>
          <div className="flex gap-2">
            <EarnAvatar
              className="h-6 w-6"
              id={talent?.id}
              avatar={talent?.photo || undefined}
            />
            <p className="max-w-[8rem] overflow-hidden text-base font-medium text-ellipsis whitespace-nowrap text-gray-900">
              {talent?.firstName} {talent?.lastName}
            </p>
          </div>
        </Link>
        {winner && (
          <div className="grow pr-1">
            <div className="ml-auto w-fit">
              <Badge position={winnerPosition} />
            </div>
          </div>
        )}
      </div>

      <div className="block w-full">
        <img
          className="h-48 w-full rounded-sm object-contain"
          alt={'card'}
          src={
            ogData === 'error'
              ? ASSET_URL + '/bg/og.svg'
              : ogData?.images?.[0]?.url || ASSET_URL + '/bg/og.svg'
          }
          onError={(e) => {
            e.currentTarget.onerror = null;
            e.currentTarget.src = ASSET_URL + '/bg/og.svg';
          }}
        />
      </div>

      <Link
        href={getURLSanitized(link)}
        rel="noopener noreferrer"
        target="_blank"
      >
        <Button
          variant="outline"
          className="mt-1 w-full border-gray-300 py-5 font-medium text-gray-400"
        >
          <p className="ml-24 text-base">View</p>
          <ArrowUpRight className="ml-16 h-5 w-5 rotate-45 text-gray-400" />
        </Button>
      </Link>
    </div>
  );
};
