import { formatNumberWithSuffix } from '@/utils/formatNumberWithSuffix';

interface CompensationAmountType {
  compensationType?: 'fixed' | 'range' | 'variable' | undefined;
  rewardAmount?: number | undefined;
  minRewardAsk?: number | undefined;
  maxRewardAsk?: number | undefined;
  className?: string | undefined;
}

export const SponsorPrize = ({
  compensationType,
  rewardAmount,
  minRewardAsk,
  maxRewardAsk,
  className,
}: CompensationAmountType) => {
  return (
    <p className={className}>
      {(() => {
        switch (compensationType) {
          case 'fixed':
            return <>{formatNumberWithSuffix(rewardAmount!, 2, true)}</>;
          case 'range':
            return (
              <>
                {`${formatNumberWithSuffix(minRewardAsk!)}-${formatNumberWithSuffix(maxRewardAsk!)}`}
              </>
            );
          case 'variable':
            return <>Variable</>;
          default:
            return null;
        }
      })()}
    </p>
  );
};
