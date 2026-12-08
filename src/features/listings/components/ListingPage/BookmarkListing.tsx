import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Bookmark } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { toast } from 'sonner';

import { useAuth } from '@/features/auth/use-auth';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { ASSET_URL } from '@/constants/ASSET_URL';
import posthog from '@/lib/analytics';
import { api } from '@/lib/api';
import { useUser } from '@/store/user';
import { cn } from '@/utils/cn';

import { AuthWrapper } from '@/features/auth/components/AuthWrapper';

import { listingBookmarksQuery } from '../../queries/listing-bookmark-status';

interface Props {
  id: string;
  isTemplate?: boolean;
}

const toggleBookmark = async (id: string): Promise<void> => {
  await api.post('/api/listings/bookmark/toggle', { listingId: id });
};

const PENDING_BOOKMARK_INTENT_KEY = 'listing-bookmark-pending-intent';

interface StoredBookmarkIntent {
  readonly listingId: string;
  readonly desiredState: boolean;
}

const readStoredBookmarkIntent = (listingId: string): boolean | undefined => {
  if (typeof window === 'undefined') {
    return undefined;
  }
  const rawIntent = window.sessionStorage.getItem(PENDING_BOOKMARK_INTENT_KEY);
  if (!rawIntent) {
    return undefined;
  }
  try {
    const parsedIntent = JSON.parse(rawIntent) as StoredBookmarkIntent;
    return parsedIntent.listingId === listingId
      ? parsedIntent.desiredState
      : undefined;
  } catch {
    window.sessionStorage.removeItem(PENDING_BOOKMARK_INTENT_KEY);
    return undefined;
  }
};

const writeStoredBookmarkIntent = (intent: StoredBookmarkIntent): void => {
  if (typeof window === 'undefined') {
    return;
  }
  window.sessionStorage.setItem(
    PENDING_BOOKMARK_INTENT_KEY,
    JSON.stringify(intent),
  );
};

const clearStoredBookmarkIntent = (listingId: string): void => {
  if (typeof window === 'undefined') {
    return;
  }
  const rawIntent = window.sessionStorage.getItem(PENDING_BOOKMARK_INTENT_KEY);
  if (!rawIntent) {
    return;
  }
  try {
    const parsedIntent = JSON.parse(rawIntent) as StoredBookmarkIntent;
    if (parsedIntent.listingId === listingId) {
      window.sessionStorage.removeItem(PENDING_BOOKMARK_INTENT_KEY);
    }
  } catch {
    window.sessionStorage.removeItem(PENDING_BOOKMARK_INTENT_KEY);
  }
};

export const BookmarkListing = ({ id, isTemplate = false }: Props) => {
  const { authenticated } = useAuth();
  const { user, isLoading: isUserLoading } = useUser();

  const queryClient = useQueryClient();

  const { data: bookmarks = [] } = useQuery(listingBookmarksQuery(id));

  const actualIsBookmarked = !!bookmarks.find(
    (entry) => entry.userId === user?.id,
  );
  const [optimisticIsBookmarked, setOptimisticIsBookmarked] = useState<
    boolean | undefined
  >(undefined);
  const [pendingBookmarkIntent, setPendingBookmarkIntent] = useState<
    boolean | undefined
  >(() => readStoredBookmarkIntent(id));

  const clearPendingBookmarkIntent = useCallback((): void => {
    setPendingBookmarkIntent(undefined);
    clearStoredBookmarkIntent(id);
  }, [id]);

  useEffect(() => {
    if (
      optimisticIsBookmarked !== undefined &&
      actualIsBookmarked === optimisticIsBookmarked
    ) {
      setOptimisticIsBookmarked(undefined);
    }
  }, [actualIsBookmarked, optimisticIsBookmarked]);

  const { mutate: mutateBookmark, isPending: isBookmarkMutating } = useMutation(
    {
      mutationFn: () => toggleBookmark(id),
      onMutate: () => {
        const newBookmarkState = !actualIsBookmarked;
        setOptimisticIsBookmarked(newBookmarkState);
        return { newBookmarkState };
      },
      onSuccess: (_data, _variables, context) => {
        queryClient.invalidateQueries({
          queryKey: listingBookmarksQuery(id).queryKey,
        });
        queryClient.invalidateQueries({
          queryKey: ['your-bookmarks'],
        });
        queryClient.invalidateQueries({
          queryKey: ['listings', 'bookmarks'],
        });
        toast.success(
          context?.newBookmarkState ? 'Bookmarked' : 'Bookmark removed',
        );
      },
      onError: () => {
        setOptimisticIsBookmarked(undefined);
        toast.error('Error occurred while updating bookmark');
      },
    },
  );

  const avatars = [
    { name: 'Abhishek', src: `${ASSET_URL}/pfps/t1.webp` },
    { name: 'Pratik', src: `${ASSET_URL}/pfps/md2.webp` },
    { name: 'Yash', src: `${ASSET_URL}/pfps/fff1.webp` },
  ];

  const handleToggleBookmark = (): void => {
    clearPendingBookmarkIntent();
    mutateBookmark();
  };
  useEffect(() => {
    if (
      pendingBookmarkIntent === undefined ||
      !authenticated ||
      isUserLoading ||
      !user?.id ||
      isBookmarkMutating
    ) {
      return;
    }

    if (actualIsBookmarked === pendingBookmarkIntent) {
      clearPendingBookmarkIntent();
      return;
    }

    mutateBookmark(undefined, {
      onSettled: () => {
        clearPendingBookmarkIntent();
      },
    });
  }, [
    authenticated,
    pendingBookmarkIntent,
    actualIsBookmarked,
    mutateBookmark,
    isBookmarkMutating,
    isUserLoading,
    user?.id,
    clearPendingBookmarkIntent,
  ]);

  const isBookmarked =
    optimisticIsBookmarked !== undefined
      ? optimisticIsBookmarked
      : actualIsBookmarked;

  const baseDisplayCount = bookmarks.length + 1;
  const optimisticDelta =
    optimisticIsBookmarked !== undefined
      ? optimisticIsBookmarked && !actualIsBookmarked
        ? 1
        : !optimisticIsBookmarked && actualIsBookmarked
          ? -1
          : 0
      : 0;

  let displayCount = baseDisplayCount + optimisticDelta;

  if (pendingBookmarkIntent === true && actualIsBookmarked) {
    displayCount = Math.min(displayCount, baseDisplayCount);
  }

  const avatarCount = Math.min(displayCount, avatars.length);

  return (
    <div className="flex items-center gap-2">
      <p className="text-slate-500">{displayCount}</p>
      <div className="flex -space-x-3">
        {avatars.slice(0, avatarCount).map((avatar) => (
          <div key={avatar.name}>
            <Avatar className="h-6 w-6 border-2 border-white md:h-8 md:w-8">
              <AvatarImage src={avatar.src} alt={avatar.name || ''} />
              <AvatarFallback>{avatar.name}</AvatarFallback>
            </Avatar>
          </div>
        ))}
      </div>
      <div className="flex items-start">
        <AuthWrapper
          showCompleteProfileModal
          completeProfileModalBodyText="Please complete your profile before bookmarking a listing."
          onClick={() => {
            const desiredBookmarkState = true;
            setPendingBookmarkIntent(desiredBookmarkState);
            writeStoredBookmarkIntent({
              listingId: id,
              desiredState: desiredBookmarkState,
            });
          }}
        >
          <Button
            className={cn(
              'ph-no-capture gap-2 border-slate-300 text-[0.9rem] font-medium text-slate-500 hover:bg-slate-200 hover:text-slate-500',
              'h-8 w-auto p-0 px-2 transition-transform duration-150 hover:scale-[1.02] active:scale-[0.98] sm:h-10 sm:px-3',
            )}
            variant="outline"
            disabled={isTemplate}
            onClick={() => {
              posthog.capture(
                isBookmarked ? 'remove bookmark_listing' : 'bookmark_listing',
              );
              handleToggleBookmark();
            }}
            aria-label="Bookmark"
          >
            <div className="flex items-center gap-2">
              {isBookmarked ? (
                <Bookmark fill="#90A1B9" className="text-slate-400" />
              ) : (
                <Bookmark />
              )}
              <span className="hidden md:block">
                {isBookmarked ? (
                  <span className="text-slate-500">Bookmarked</span>
                ) : (
                  <span>Bookmark</span>
                )}
              </span>
            </div>
          </Button>
        </AuthWrapper>
      </div>
    </div>
  );
};
