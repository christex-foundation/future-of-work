import dynamic from 'next/dynamic';
import React from 'react';
import type { Control, FieldValues, Path } from 'react-hook-form';

import { cn } from '@/utils/cn';

import {
  FormControl,
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from './form';
import { TokenInput } from './token-input';

const RichEditor = dynamic(
  () => import('../shared/rich-editor-lazy').then((mod) => mod.RichEditorLazy),
  { ssr: false },
);

interface FormFieldWrapperProps<T extends FieldValues> {
  control: Control<T>;
  name: Path<T>;
  label?: React.ReactNode | undefined;
  description?: React.ReactNode | undefined;
  isRequired?: boolean | undefined;
  children?: React.ReactNode | undefined;
  isRichEditor?: boolean | undefined;
  isTokenInput?: boolean | undefined;
  token?: string | undefined;
  richEditorPlaceholder?: string | undefined;
  className?: string | undefined;
  onChange?: ((e: any) => void) | undefined;
  isPro?: boolean | undefined;
}

export function FormFieldWrapper<T extends FieldValues>({
  control,
  name,
  label,
  description,
  isRequired,
  children,
  isRichEditor = false,
  isTokenInput = false,
  token,
  richEditorPlaceholder,
  className,
  onChange,
  isPro = false,
}: FormFieldWrapperProps<T>) {
  return (
    <FormField
      control={control}
      name={name}
      render={({ field }) => (
        <FormItem className={cn('flex flex-col gap-2', className)}>
          <div>
            {label && <FormLabel isRequired={isRequired}>{label}</FormLabel>}
            {description && <FormDescription>{description}</FormDescription>}
          </div>
          <div>
            <FormControl>
              {isRichEditor ? (
                <RichEditor
                  id={name}
                  value={field.value || ''}
                  onChange={(e) => {
                    field.onChange(e);
                    onChange?.(e);
                  }}
                  error={false}
                  placeholder={richEditorPlaceholder}
                  isPro={isPro}
                />
              ) : isTokenInput ? (
                <TokenInput
                  token={token}
                  value={field.value}
                  onChange={(e) => {
                    field.onChange(e);
                    onChange?.(e);
                  }}
                  isPro={isPro}
                />
              ) : (
                React.cloneElement(children as React.ReactElement<any>, {
                  ...field,
                  onChange: (e: any) => {
                    field.onChange(e);
                    onChange?.(e);
                  },
                  className: cn(
                    (children as React.ReactElement<any>).props?.className,
                    isPro && 'focus-visible:ring-zinc-400',
                  ),
                })
              )}
            </FormControl>
            <FormMessage className="pt-1" />
          </div>
        </FormItem>
      )}
    />
  );
}
