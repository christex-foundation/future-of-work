import Link from 'next/link';

import { cn } from '@/utils/cn';
import { omitUndefined } from '@/utils/omit-undefined';

type ListingTabLinkProps = {
  href: string;
  text: string;
  isActive: boolean;
  subText?: string | undefined;
  onClick?: (() => void) | undefined;
  className?: string | undefined;
  isPro?: boolean | undefined;
};

export const ListingTabLink = ({
  href,
  text,
  isActive,
  onClick,
  className,
  subText,
}: ListingTabLinkProps) => {
  return (
    <Link
      className={cn(
        'ph-no-capture flex h-full items-center gap-2 border-b-2 px-0.5 text-[14.5px] font-medium no-underline transition-colors',
        isActive
          ? 'border-[#C4502E] text-[#221A14]'
          : 'border-transparent text-[#5C5147] hover:text-[#221A14]',
        className,
      )}
      href={href}
      {...omitUndefined({ onClick })}
    >
      {text}
      {subText && (
        <span className="rounded-full bg-[#C4502E]/12 px-2 py-px text-[11px] font-semibold text-[#C4502E]">
          {subText}
        </span>
      )}
    </Link>
  );
};
