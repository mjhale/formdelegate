'use client';

import clsx from 'clsx';
import { Menu, X } from 'lucide-react';
import { usePathname } from 'next/navigation';
import { useEffect, useRef } from 'react';

import { LogoMark } from '../../(site)/_components/logo';

import { setMenuOpen, useMenuOpen } from './menuState';

const titles: Array<[string, string]> = [
  ['/dashboard', 'Dashboard'],
  ['/submissions', 'Submissions'],
  ['/forms', 'Forms'],
  ['/account/billing', 'Billing'],
  ['/account/team', 'Team'],
  ['/account', 'Profile'],
  ['/support', 'Support'],
];

function pageTitle(pathname: string) {
  return (
    titles.find(
      ([href]) => pathname === href || pathname.startsWith(`${href}/`)
    )?.[1] || 'Form Delegate'
  );
}

const iconButtonClass =
  'grid size-11 shrink-0 place-items-center rounded-[10px] text-fd-cream focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-fd-coral [&_svg]:size-[22px]';

// The navy top bar shown on phones and on short screens below the desktop
// breakpoint, with the button that opens the sidebar as a menu.
export default function MobileMenu({ avatar }: { avatar: string }) {
  const pathname = usePathname();
  const isOpen = useMenuOpen();
  const openButtonRef = useRef<HTMLButtonElement>(null);
  const wasOpen = useRef(false);

  // A new page closes the menu.
  useEffect(() => {
    setMenuOpen(false);
  }, [pathname]);

  useEffect(() => {
    const barQuery = window.matchMedia(
      '(max-width: 767.98px), (max-width: 1023.98px) and (max-height: 699.98px)'
    );
    const closeOutsideBar = () => {
      if (!barQuery.matches) setMenuOpen(false);
    };
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setMenuOpen(false);
    };

    barQuery.addEventListener('change', closeOutsideBar);
    window.addEventListener('keydown', closeOnEscape);
    return () => {
      barQuery.removeEventListener('change', closeOutsideBar);
      window.removeEventListener('keydown', closeOnEscape);
      setMenuOpen(false);
    };
  }, []);

  // Give focus back to the menu button when the menu closes.
  useEffect(() => {
    if (wasOpen.current && !isOpen) openButtonRef.current?.focus();
    wasOpen.current = isOpen;
  }, [isOpen]);

  return (
    <>
      <button
        aria-label="Close menu"
        className={clsx(
          'fixed inset-0 z-[35] hidden bg-fd-night/50 transition-opacity duration-200 motion-reduce:transition-none app-bar:block',
          isOpen
            ? 'pointer-events-auto opacity-100'
            : 'pointer-events-none opacity-0'
        )}
        onClick={() => setMenuOpen(false)}
        tabIndex={-1}
        type="button"
      />
      <header className="fixed inset-x-0 top-0 z-30 hidden h-14 items-center gap-1.5 bg-fd-navy px-2 text-fd-cream app-bar:flex">
        <button
          aria-controls="primary-navigation"
          aria-expanded={isOpen}
          aria-label="Open menu"
          className={iconButtonClass}
          onClick={() => setMenuOpen(true)}
          ref={openButtonRef}
          type="button"
        >
          <Menu aria-hidden="true" />
        </button>
        <span className="flex min-w-0 items-center gap-2 text-[17px] font-semibold tracking-[-0.02em]">
          <LogoMark reversed size={18} />
          <span className="truncate">{pageTitle(pathname)}</span>
        </span>
        <span
          aria-hidden="true"
          className="ml-auto mr-2 grid size-8 shrink-0 place-items-center rounded-full bg-fd-peach text-[11px] font-semibold text-fd-navy"
        >
          {avatar}
        </span>
      </header>
    </>
  );
}

// The close button at the top of the menu, where the menu button sat.
export function MenuCloseButton() {
  const isOpen = useMenuOpen();
  const ref = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (isOpen) ref.current?.focus();
  }, [isOpen]);

  return (
    <button
      aria-label="Close menu"
      className={`${iconButtonClass} hidden app-bar:grid`}
      onClick={() => setMenuOpen(false)}
      ref={ref}
      type="button"
    >
      <X aria-hidden="true" />
    </button>
  );
}
