import Link from 'next/link';

import { sourceHref } from '@/lib/source-url';

import NamedLogo from './NamedLogo';

const PLATFORM_LINKS = [
  { label: 'Find Work', href: '/earn' },
  { label: 'Post a Task', href: '/earn/new/sponsor' },
];

const CONNECT_LINKS = [
  { label: 'Get in Touch', href: 'mailto:eng@christex.foundation' },
  { label: 'Christex Foundation', href: 'https://christex.foundation' },
];

function isExternalHref(href: string): boolean {
  return /^(https?:|mailto:|tel:)/i.test(href);
}

function FooterColumn({
  title,
  links,
}: {
  title: string;
  links: { label: string; href: string }[];
}) {
  return (
    <div className="flex flex-col items-start gap-4">
      <p className="font-secondary text-[11px] font-bold tracking-[0.22em] text-[#e6a12b] uppercase">
        {title}
      </p>
      {links.map((l) => {
        const external = isExternalHref(l.href);
        return (
          <Link
            key={l.label}
            href={l.href}
            {...(external
              ? { target: '_blank', rel: 'noopener noreferrer' }
              : {})}
            className="font-secondary text-[15px] font-medium text-[#f4eee3]/80 transition-colors hover:text-[#f4eee3]"
          >
            {l.label}
          </Link>
        );
      })}
    </div>
  );
}

export default function Footer() {
  return (
    <footer className="st-footer-container relative right-1/2 left-1/2 z-10 col-span-5 h-fit w-screen -translate-x-1/2 overflow-hidden rounded-t-[48px]">
      {/* large faded FOW mark watermark */}
      <div
        className="pointer-events-none absolute -bottom-16 left-2 z-0 select-none md:left-12"
        aria-hidden="true"
      >
        <span className="font-secondary flex items-end text-[200px] leading-[0.8] font-semibold tracking-[-0.04em] text-[#f4eee3] opacity-[0.07] md:text-[300px]">
          f
          <svg
            className="mb-[30px] ml-1 h-[104px] w-[104px] md:mb-[44px] md:h-[156px] md:w-[156px]"
            viewBox="0 0 74 74"
          >
            <defs>
              <linearGradient id="footerSunMark" x1="0" y1="1" x2="0" y2="0">
                <stop offset="0" stopColor="#A6371C" />
                <stop offset=".5" stopColor="#CE4A2B" />
                <stop offset="1" stopColor="#E6A12B" />
              </linearGradient>
            </defs>
            <circle cx="37" cy="40" r="22" fill="url(#footerSunMark)" />
            <rect x="8" y="40" width="58" height="4" fill="#F4EEE3" />
            <g stroke="#E6A12B" strokeWidth="3.4" strokeLinecap="round">
              <line x1="37" y1="6" x2="37" y2="13" />
              <line x1="14" y1="15" x2="19" y2="20" />
              <line x1="60" y1="15" x2="55" y2="20" />
            </g>
          </svg>
        </span>
      </div>

      <div className="relative z-10 mx-auto flex max-w-[1120px] flex-col gap-12 px-10 pt-16 pb-12 md:flex-row md:justify-between md:px-16 lg:pt-20">
        {/* brand */}
        <div className="flex max-w-[340px] flex-col gap-5">
          <NamedLogo />
          <p className="font-primary text-[15px] leading-[1.55] text-[#e7d3c1]/75">
            Sierra Leone&apos;s digital marketplace for work — confident, human,
            and built to be trusted.
          </p>
        </div>

        {/* links */}
        <div className="flex gap-14 sm:gap-20">
          <FooterColumn title="Platform" links={PLATFORM_LINKS} />
          <FooterColumn title="Connect" links={CONNECT_LINKS} />
        </div>
      </div>

      {/* bottom bar */}
      <div className="relative z-10 border-t border-[#f4eee3]/10">
        <div className="mx-auto flex max-w-[1120px] flex-col gap-2 px-10 py-6 md:px-16">
          <p className="font-primary text-[13px] text-[#e7d3c1]/55">
            © 2026 Future of Work · Built by Christex Foundation ·{' '}
            <a
              href={sourceHref()}
              rel="noopener noreferrer"
              className="underline-offset-2 hover:text-[#e7d3c1]/80 hover:underline"
            >
              Source
            </a>
          </p>
        </div>
      </div>
    </footer>
  );
}
