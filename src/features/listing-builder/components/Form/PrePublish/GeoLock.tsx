import { useEffect } from 'react';
import { useWatch } from 'react-hook-form';

import { RegionCombobox } from '@/components/shared/RegionCombobox';
import {
  FormControl,
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from '@/components/ui/form';

import { useListingForm } from '../../../hooks';

export function GeoLock() {
  const form = useListingForm();
  const region = useWatch({
    control: form.control,
    name: 'region',
  });
  const normalizedRegion = region?.trim();

  useEffect(() => {
    if (normalizedRegion) {
      return;
    }

    form.setValue('region', 'Global', {
      shouldDirty: true,
      shouldValidate: true,
    });
    form.clearErrors('region');
  }, [form, normalizedRegion]);

  return (
    <FormField
      name="region"
      control={form?.control}
      render={({ field }) => {
        return (
          <FormItem className="gap-2">
            <div className="flex flex-row items-center justify-between gap-4">
              <div className="grow">
                <FormLabel className="">Geo-locking</FormLabel>
                <FormDescription className="flex gap-1">
                  {field.value === 'Global' ? (
                    'Anyone in the world can participate'
                  ) : (
                    <>
                      Participation restricted to{' '}
                      {field.value?.charAt(0).toUpperCase() +
                        field.value?.slice(1).toLowerCase()}
                    </>
                  )}
                </FormDescription>
              </div>
              <FormControl className="flex items-center">
                <RegionCombobox
                  global
                  value={field.value}
                  onChange={(e) => {
                    field.onChange(e);
                    form.clearErrors('region');
                    form.saveDraft();
                  }}
                  regions
                />
              </FormControl>
            </div>
            <FormMessage />
          </FormItem>
        );
      }}
    />
  );
}
