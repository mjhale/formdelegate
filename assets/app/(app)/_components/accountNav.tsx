'use client';

import clsx from 'clsx';
import Link from 'next/link';
import { usePathname } from 'next/navigation';

const tabs = [
  { href: '/account', label: 'Profile', exact: true },
  { href: '/account/billing', label: 'Billing' },
  { href: '/account/team', label: 'Team' },
];

// A segmented control between the three account pages.
export default function AccountNav() {
  const pathname = usePathname();

  return (
    <nav
      aria-label="Account sections"
      className="mt-6 flex w-fit max-w-full flex-wrap gap-1 rounded-full bg-[#eef1f5] p-1"
    >
      {tabs.map((tab) => {
        const active = tab.exact
          ? pathname === tab.href
          : pathname === tab.href || pathname.startsWith(`${tab.href}/`);

        return (
          <Link
            className={clsx(
              'inline-flex min-h-11 items-center rounded-full px-4 text-sm lg:min-h-9 no-underline transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand',
              active
                ? 'bg-white font-semibold text-fd-navy shadow-[0_1px_2px_rgba(19,32,58,0.08)]'
                : 'text-[#3b4658] hover:text-fd-navy'
            )}
            href={tab.href}
            aria-current={active ? 'page' : undefined}
            key={tab.href}
          >
            {tab.label}
          </Link>
        );
      })}
    </nav>
  );
}
