import Link from 'next/link';
import { Suspense } from 'react';

import NavLink from './navLink';
import { LogoMark } from './logo';
import SiteMenu from './siteMenu';
import { headerLinks } from './siteNav';

const linkClass = 'text-fd-navy transition-colors hover:text-brand';

const navLinkClass = `inline-flex min-h-11 items-center px-2 ${linkClass}`;
const signInClass = `hidden min-h-11 items-center px-3.5 text-[15px] font-medium sm:inline-flex ${linkClass}`;

// On phones the header is one row: logo, sign-up and a menu button that
// lists every page. From `sm` the header links and sign-in show directly.
export default function SiteHeader() {
  return (
    <header className="relative z-20 mx-auto flex max-w-[1200px] items-center gap-x-2 px-6 py-2.5 sm:flex-wrap sm:gap-x-8 sm:gap-y-3 sm:py-5">
      <Link
        href="/"
        className="mr-auto flex min-h-11 items-center gap-2.5 whitespace-nowrap text-lg font-semibold tracking-[-0.03em] text-fd-navy sm:mr-0"
      >
        <LogoMark />
        Form Delegate
      </Link>
      <nav
        aria-label="Primary"
        className="-ml-2 hidden gap-2 text-[15px] font-medium sm:flex sm:flex-1"
      >
        {headerLinks.map((link) => (
          <Link key={link.href} href={link.href} className={navLinkClass}>
            {link.name}
          </Link>
        ))}
      </nav>
      <div className="flex items-center gap-2.5">
        <Suspense
          fallback={
            <Link href="/login" className={signInClass}>
              Sign in
            </Link>
          }
        >
          <NavLink href="/login" name="Sign in" className={signInClass} />
        </Suspense>
        <Link
          href="/signup"
          className="inline-flex min-h-11 items-center whitespace-nowrap rounded-full bg-fd-navy px-3.5 text-[15px] font-medium text-white transition-colors hover:bg-fd-night max-[374px]:hidden sm:px-4"
        >
          Start for free
        </Link>
      </div>
      <SiteMenu />
    </header>
  );
}
