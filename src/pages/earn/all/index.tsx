import type { GetServerSideProps } from 'next';
import dynamic from 'next/dynamic';

import { ASSET_URL } from '@/constants/ASSET_URL';
import { Default } from '@/layouts/Default';
import { Meta } from '@/layouts/Meta';
import { getURL } from '@/utils/validUrl';

const HomepagePop = dynamic(
  () =>
    import('@/features/conversion-popups/components/HomepagePop').then(
      (mod) => mod.HomepagePop,
    ),
  { ssr: false },
);

const DaybreakAllListings = dynamic(() =>
  import('@/features/listings/components/DaybreakAllListings').then(
    (mod) => mod.DaybreakAllListings,
  ),
);

interface HomePageProps {
  readonly potentialSession: boolean;
}

export default function AllListingsPage({ potentialSession }: HomePageProps) {
  return (
    <Default
      className="bg-[#FBF7EF]"
      meta={
        <Meta
          title="All Crypto Opportunities | Web3 Bounties & Jobs | Future of Work"
          description="Browse all crypto bounties, web3 jobs, and Solana opportunities. Find remote work in blockchain development, design, content, and more. Earn cryptocurrency for your skills."
          canonical={`${getURL()}earn/all/`}
          og={ASSET_URL + `/og/og.png`}
        />
      }
    >
      <HomepagePop />
      <div className="mx-auto w-full px-4 lg:px-12">
        <div className="mx-auto w-full max-w-[88rem]">
          <DaybreakAllListings potentialSession={potentialSession} />
        </div>
      </div>
    </Default>
  );
}

export const getServerSideProps: GetServerSideProps<HomePageProps> = async ({
  req,
}) => {
  const cookies = req.headers.cookie || '';

  const cookieExists = /(^|;)\s*user-id-hint=/.test(cookies);

  return { props: { potentialSession: cookieExists } };
};
