'use client';

import clsx from 'clsx';
import Link from 'next/link';
import { X } from 'lucide-react';
import { usePathname } from 'next/navigation';
import { useEffect, useRef } from 'react';

import { LogoMark } from '../../(site)/_components/logo';

import { setMenuOpen, useMenuOpen } from './menuState';

const iconButtonClass =
  'grid size-11 shrink-0 place-items-center rounded-[10px] text-fd-cream focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-fd-coral [&_svg]:size-[22px]';

// The avatar opens workspace and account navigation on phones and tablets.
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
    const barQuery = window.matchMedia('(width < 56rem)');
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
        <Link
          href="/submissions"
          className="ml-1 flex min-h-11 items-center gap-1.5 text-sm font-semibold tracking-tight"
        >
          <LogoMark reversed size={19} /> Form Delegate
        </Link>
        <nav
          aria-label="Workspace"
          className="mx-auto flex h-full items-stretch gap-3.5 text-[13px] font-medium max-[360px]:gap-2"
        >
          {['Inbox', 'Forms'].map((label) => {
            const href = label === 'Forms' ? '/forms' : '/submissions';
            const active = pathname.startsWith(href);
            return (
              <Link
                key={label}
                href={href}
                aria-current={active ? 'page' : undefined}
                className={clsx(
                  'flex items-center border-b-2 pt-0.5',
                  active
                    ? 'border-fd-coral'
                    : 'border-transparent text-[#c6d1e0]'
                )}
              >
                {label}
              </Link>
            );
          })}
        </nav>
        <button
          aria-controls="primary-navigation"
          aria-expanded={isOpen}
          aria-label="Open menu"
          className={iconButtonClass}
          onClick={() => setMenuOpen(true)}
          ref={openButtonRef}
          type="button"
        >
          <span className="grid size-7 place-items-center rounded-full bg-fd-peach text-xs font-semibold text-fd-navy">
            {avatar}
          </span>
        </button>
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
