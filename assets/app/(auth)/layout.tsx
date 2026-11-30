import Link from 'next/link';

import { fontVariables } from '../(site)/_components/fonts';
import { LogoMark } from '../(site)/_components/logo';
import { Stripes } from '../(site)/_components/midCentury';

const footerLinks = [
  { name: 'Privacy Policy', href: '/privacy' },
  { name: 'Terms of Service', href: '/tos' },
  { name: 'Contact', href: '/contact' },
];

export default function AuthLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div
      className={`${fontVariables} flex min-h-screen flex-col bg-fd-cream font-geist text-fd-navy`}
    >
      <header className="flex justify-center px-6 pb-9 pt-12">
        <Link
          href="/"
          className="flex min-h-11 items-center gap-2.5 text-xl font-semibold tracking-[-0.03em] text-fd-navy"
        >
          <LogoMark size={30} />
          Form Delegate
        </Link>
      </header>
      <main className="mx-auto w-full max-w-[472px] flex-1 px-6 pb-16">
        {children}
      </main>
      <footer>
        <nav
          aria-label="Footer"
          className="flex flex-wrap justify-center gap-x-6 gap-y-2 px-6 pb-8 text-[13px] text-fd-slate max-lg:gap-x-2 max-lg:gap-y-0 max-lg:pb-5"
        >
          <a
            href="https://github.com/mjhale/formdelegate"
            target="_blank"
            rel="noopener"
            className="transition-colors hover:text-fd-navy max-lg:inline-flex max-lg:min-h-11 max-lg:items-center max-lg:px-2"
          >
            GitHub
          </a>
          {footerLinks.map((link) => (
            <Link
              key={link.href}
              href={link.href}
              prefetch={false}
              className="transition-colors hover:text-fd-navy max-lg:inline-flex max-lg:min-h-11 max-lg:items-center max-lg:px-2"
            >
              {link.name}
            </Link>
          ))}
        </nav>
        <div className="relative h-16" aria-hidden="true">
          <Stripes />
        </div>
      </footer>
    </div>
  );
}
