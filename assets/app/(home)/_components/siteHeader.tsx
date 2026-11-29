import Link from 'next/link';
import { Suspense } from 'react';

import NavLink from '../../(marketing)/_components/navLink';
import { LogoMark } from './logo';

const linkClass = 'text-fd-navy transition-colors hover:text-brand';

export default function SiteHeader() {
  return (
    <header className="relative z-10 mx-auto flex max-w-[1200px] flex-wrap items-center gap-x-8 gap-y-3 px-6 py-5">
      <Link
        href="/"
        className="flex items-center gap-2.5 text-lg font-semibold tracking-[-0.03em] text-fd-navy"
      >
        <LogoMark />
        Form Delegate
      </Link>
      <nav
        aria-label="Primary"
        className="order-last flex w-full gap-6 text-[15px] font-medium sm:order-none sm:w-auto sm:flex-1"
      >
        <Link href="/faq" className={linkClass}>
          FAQ
        </Link>
        <Link href="/pricing" className={linkClass}>
          Pricing
        </Link>
      </nav>
      <div className="ml-auto flex items-center gap-2.5 sm:ml-0">
        <Suspense
          fallback={
            <Link
              href="/login"
              className={`px-3.5 py-2.5 text-[15px] font-medium ${linkClass}`}
            >
              Sign in
            </Link>
          }
        >
          <NavLink
            href="/login"
            name="Sign in"
            className={`px-3.5 py-2.5 text-[15px] font-medium ${linkClass}`}
          />
        </Suspense>
        <Link
          href="/signup"
          className="rounded-full bg-fd-navy px-4 py-2.5 text-[15px] font-medium text-white transition-colors hover:bg-fd-night"
        >
          Start for free
        </Link>
      </div>
    </header>
  );
}
