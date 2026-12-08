import { useIsFetching, useQueryClient } from '@tanstack/react-query';
import { useAtomValue, useSetAtom } from 'jotai';
import { ChevronLeft, Eye, Loader2 } from 'lucide-react';
import { useRouter } from 'next/router';
import posthog from '@/lib/analytics';
import { useWatch } from 'react-hook-form';

import { useAuth } from '@/features/auth/use-auth';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { Tooltip } from '@/components/ui/tooltip';
import { cn } from '@/utils/cn';

import { UserMenu } from '@/features/navbar/components/UserMenu';

import {
  hideAutoSaveAtom,
  isDraftSavingAtom,
  isEditingAtom,
  previewAtom,
} from '../../atoms';
import { useListingForm } from '../../hooks';
import { PrePublish } from '../Form/PrePublish/Modal';
import { StatusBadge } from './StatusBadge';

export function Header() {
  const { authenticated, ready } = useAuth();
  const router = useRouter();

  const isDraftSaving = useAtomValue(isDraftSavingAtom);
  const setShowPreview = useSetAtom(previewAtom);
  const form = useListingForm();
  const id = useWatch({
    control: form.control,
    name: 'id',
  });
  const slug = useWatch({
    control: form.control,
    name: 'slug',
  });
  const isEditing = useAtomValue(isEditingAtom);
  const hideAutoSave = useAtomValue(hideAutoSaveAtom);
  const isSlugLoading = useIsFetching({ queryKey: ['slug'] }) > 0;
  const queryClient = useQueryClient();

  return (
    <div className="sticky top-0 z-50 hidden border-b border-[#E6DCC9] bg-[#FFF9EF]/95 backdrop-blur md:block">
      <div className={cn('mx-auto flex w-full justify-between px-8 py-3')}>
        <div className="flex items-center gap-6">
          <Button
            variant="outline"
            className="border-[#D9CCB2] bg-[#FFFDF8] text-[#2C3A2E] hover:bg-[#F2EAD9]"
            onClick={() => {
              queryClient.invalidateQueries({
                queryKey: ['sponsor-dashboard-listing', slug],
              });
              router.push('/earn/dashboard/listings');
            }}
          >
            <ChevronLeft /> Go Back
          </Button>
        </div>

        <div className="flex flex-1 items-center justify-end gap-4 py-2">
          {!ready && (
            <div className="flex items-center gap-2">
              <Skeleton className="h-10 w-10 rounded-full" />
              <Skeleton className="h-4 w-20" />
            </div>
          )}
          {ready && authenticated && (
            <>
              {!isEditing && (
                <p className="w-20 text-sm font-medium text-slate-400">
                  {isDraftSaving ? (
                    <Loader2 className="mx-auto h-4 w-4 animate-spin" />
                  ) : (
                    <>{!hideAutoSave && id ? 'auto saved' : ''}</>
                  )}
                </p>
              )}
              <StatusBadge />
              {!isEditing && (
                <Tooltip
                  content={'Please fix slug to visit preview'}
                  disabled={!form.formState.errors.slug}
                >
                  <Button
                    variant="outline"
                    className="ph-no-capture border-[#D9CCB2] bg-[#FFFDF8] text-[#5C5147] hover:bg-[#F2EAD9]"
                    disabled={
                      isDraftSaving ||
                      !id ||
                      !!form.formState.errors.slug ||
                      isSlugLoading ||
                      hideAutoSave
                    }
                    onClick={() => {
                      posthog.capture('preview_listing');
                      setShowPreview(true);
                    }}
                  >
                    <Eye />
                    Preview
                  </Button>
                </Tooltip>
              )}
              <PrePublish />
              <UserMenu />
            </>
          )}
        </div>
      </div>
    </div>
  );
}
