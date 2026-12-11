import { useQuery } from '@tanstack/react-query';
import dynamic from 'next/dynamic';
import { useRouter } from 'next/router';
import type { ReactNode } from 'react';
import { useMemo } from 'react';

import { useAuth } from '@/features/auth/use-auth';
import { Default } from '@/layouts/Default';
import { Meta } from '@/layouts/Meta';
import { cn } from '@/utils/cn';
import { getURL } from '@/utils/validUrl';

import { BannerCarousel } from '@/features/home/components/Banner';
import { OpportunityBanner } from '@/features/home/components/OpportunityBanner';
import { UserStatsBanner } from '@/features/home/components/UserStatsBanner';
import { userCountQuery } from '@/features/home/queries/user-count';
import type { ParsedOpportunityTags } from '@/features/listings/utils/parse-opportunity-tags';

interface SkillData {
  readonly name: string;
  readonly type: 'parent' | 'subskill';
  readonly parent?: string | undefined;
}

interface CategoryData {
  readonly name: string;
  readonly slug: string;
}

interface HomeProps {
  readonly children: ReactNode;
  readonly type:
    | 'listing'
    | 'skill'
    | 'skill-all'
    | 'category'
    | 'category-all'
    | 'opportunity';
  readonly skillData?: SkillData | undefined;
  readonly categoryData?: CategoryData | undefined;
  readonly opportunityTags?: ParsedOpportunityTags | undefined;
  readonly listingType?: 'bounties' | 'projects' | undefined;
  readonly potentialSession?: boolean | undefined;
  readonly meta?: ReactNode | undefined;
}

type CategoryTypes = 'content' | 'development' | 'design' | 'other' | 'all';

const CategoryBanner = dynamic(() =>
  import('@/features/home/components/CategoryBanner').then(
    (mod) => mod.CategoryBanner,
  ),
);

const SkillBanner = dynamic(() =>
  import('@/features/home/components/SkillBanner').then(
    (mod) => mod.SkillBanner,
  ),
);

const TypeBanner = dynamic(() =>
  import('@/features/home/components/TypeBanner').then((mod) => mod.TypeBanner),
);

const HomeSideBar = dynamic(() =>
  import('@/features/home/components/SideBar').then((mod) => mod.HomeSideBar),
);

export function Home({
  children,
  type,
  skillData,
  categoryData,
  opportunityTags,
  listingType,
  potentialSession = false,
  meta,
}: HomeProps) {
  const router = useRouter();
  const { authenticated } = useAuth();

  const { data: totalUsers } = useQuery(userCountQuery);

  const currentCategory = useMemo(() => {
    const categoryParam = router.query.category?.toString().toLowerCase();
    const isAllPage = router.asPath.includes('/all');

    if (isAllPage) {
      if (
        !categoryParam ||
        categoryParam === 'all' ||
        categoryParam === 'for you'
      ) {
        return 'all';
      }
      if (
        categoryParam === 'development' ||
        categoryParam === 'design' ||
        categoryParam === 'content' ||
        categoryParam === 'other'
      ) {
        return categoryParam as CategoryTypes;
      }
      return null;
    }
    return null;
  }, [router.query.category, router.asPath]);

  return (
    <Default
      className="bg-white"
      meta={
        meta || (
          <Meta
            title="Future of Work | Sierra Leone's Digital Marketplace for Work"
            description="Find paid work, bounties, quests, and projects on Future of Work — Sierra Leone's digital marketplace connecting talent with real opportunities. Built by Christex Foundation."
            canonical={`${getURL()}earn`}
          />
        )
      }
    >
      {(type === 'skill' || type === 'skill-all') && skillData && (
        <SkillBanner skillName={skillData.name} skillType={skillData.type} />
      )}
      {(type === 'category' || type === 'category-all') && categoryData && (
        <CategoryBanner
          category={categoryData.name.toLowerCase() as CategoryTypes}
        />
      )}
      {type === 'opportunity' && opportunityTags && (
        <OpportunityBanner tags={opportunityTags} />
      )}
      {type === 'listing' && listingType && <TypeBanner type={listingType} />}
      {!!currentCategory &&
        type !== 'skill' &&
        type !== 'skill-all' &&
        type !== 'category' &&
        type !== 'category-all' && (
          <CategoryBanner category={currentCategory} />
        )}
      <div className={cn('mx-auto w-full px-2 lg:px-6')}>
        <div className="mx-auto w-full max-w-7xl p-0">
          <div className="flex items-start justify-between">
            <div className="w-full lg:border-r lg:border-slate-100">
              <div className="w-full lg:pr-6">
                {!currentCategory && type === 'listing' && !listingType && (
                  <div className="pt-3">
                    {potentialSession || authenticated ? (
                      <UserStatsBanner />
                    ) : (
                      <BannerCarousel totalUsers={totalUsers?.totalUsers} />
                    )}
                  </div>
                )}
                {children}
              </div>
            </div>
            <div className="hidden lg:flex">
              <HomeSideBar />
            </div>
          </div>
        </div>
      </div>
    </Default>
  );
}
