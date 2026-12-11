import { InfoIcon } from 'lucide-react';
import { useEffect } from 'react';
import { useWatch } from 'react-hook-form';

import { Button } from '@/components/ui/button';
import { DateTimePicker } from '@/components/ui/datetime-picker';
import {
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from '@/components/ui/form';
import { Tooltip } from '@/components/ui/tooltip';
import { dayjs } from '@/utils/dayjs';

import { DEADLINE_FORMAT } from '../../constants';
import { useListingForm } from '../../hooks';
import { omitUndefined } from '../../utils/omit-undefined';

const quickOptions = [
  { label: '1 Week', value: 7 },
  { label: '2 Weeks', value: 14 },
];

export function WinnerAnnouncementDate() {
  const form = useListingForm();
  const deadline = useWatch({ name: 'deadline', control: form.control });

  const minDate = deadline
    ? dayjs(deadline).add(1, 'day').startOf('day').toDate()
    : undefined;
  const maxDate = deadline
    ? dayjs(deadline).add(30, 'day').startOf('day').toDate()
    : undefined;

  const handleQuickSelect = (days: number, autoSave: boolean = true) => {
    if (!deadline) return;
    const newDate = dayjs(deadline).add(days, 'day').endOf('day').toDate();
    form.setValue(
      'commitmentDate',
      dayjs(newDate).format(DEADLINE_FORMAT).replace('Z', ''),
    );
    form.clearErrors('commitmentDate');
    if (autoSave) form.saveDraft();
  };

  useEffect(() => {
    if (!deadline) return;
    if (form.getValues('commitmentDate')) return;
    handleQuickSelect(14, false);
  }, [deadline, form]);

  return (
    <FormField
      name="commitmentDate"
      control={form.control}
      render={({ field }) => (
        <FormItem className="gap-2">
          <div className="flex items-center gap-2">
            <FormLabel isRequired className="text-[#5C5147]">
              Winner Announcement (
              {Intl.DateTimeFormat().resolvedOptions().timeZone})
            </FormLabel>
            <Tooltip
              content={
                'You can only select a date up to 30 days after the deadline. This is the date you commit to announcing winners.'
              }
            >
              <InfoIcon className="h-3 w-3 text-[#8B8173]" />
            </Tooltip>
          </div>
          <div className="flex rounded-md border border-[#E6DCC9] bg-[#FBF7EF] has-focus:ring-1 has-focus:ring-[#2C3A2E] has-[data-[state=open]]:ring-1 has-[data-[state=open]]:ring-[#2C3A2E]">
            <DateTimePicker
              value={field.value ? new Date(field.value) : undefined}
              onChange={(date, uiOnly) => {
                if (date) {
                  const formattedDate = dayjs(date).format(
                    'YYYY-MM-DDTHH:mm:ss.SSS',
                  );
                  field.onChange(formattedDate);
                } else {
                  field.onChange(undefined);
                }
                if (!uiOnly) {
                  form.saveDraft();
                }
              }}
              use12HourFormat
              hideSeconds
              {...omitUndefined({ min: minDate, max: maxDate })}
              classNames={{ trigger: 'border-0 bg-transparent' }}
              minDateTooltipContent="Must be at least 1 day after the deadline"
              maxDateTooltipContent="Cannot be more than 30 days after the deadline"
            />
          </div>
          <div className="flex flex-wrap gap-2">
            {quickOptions.map((option) => (
              <Button
                key={option.value}
                variant="outline"
                size="sm"
                className="h-fit w-fit border-[#D9CCB2] bg-[#FFFDF8] px-2 py-1 text-[#2C3A2E] hover:bg-[#F2EAD9]"
                onClick={() => handleQuickSelect(option.value)}
                disabled={!deadline}
              >
                <span>{option.label}</span>
              </Button>
            ))}
          </div>
          <FormMessage />
        </FormItem>
      )}
    />
  );
}
