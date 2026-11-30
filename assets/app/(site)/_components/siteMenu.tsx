'use client';

import Link from 'next/link';
import { Suspense, useEffect, useId, useRef, useState } from 'react';

import NavLink from './navLink';
import { isExternal, siteNav } from './siteNav';

const itemClass =
  'flex min-h-11 items-center text-[17px] font-medium text-fd-navy transition-colors hover:text-brand';
const signInClass =
  'flex min-h-11 flex-1 items-center justify-center rounded-full border border-fd-line px-4 text-[15px] font-medium text-fd-navy transition-colors hover:text-brand';

// The phone menu: a button in the header that opens a list of every page in
// siteNav. It is hidden from the `sm` breakpoint, where the header shows its
// links directly.
export default function SiteMenu() {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const panelId = useId();

  useEffect(() => {
    if (!open) return;

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpen(false);
        buttonRef.current?.focus();
      }
    };
    const onPointerDown = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    };

    document.addEventListener('keydown', onKeyDown);
    document.addEventListener('pointerdown', onPointerDown);
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('pointerdown', onPointerDown);
    };
  }, [open]);

  const close = () => setOpen(false);

  return (
    <div
      ref={rootRef}
      className="sm:hidden"
      onBlur={(event) => {
        // Close when keyboard focus moves on past the menu.
        if (
          event.relatedTarget &&
          !event.currentTarget.contains(event.relatedTarget)
        ) {
          close();
        }
      }}
    >
      <button
        ref={buttonRef}
        type="button"
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => setOpen((value) => !value)}
        className="-mr-2.5 flex size-11 items-center justify-center rounded-full text-fd-navy"
      >
        <span className="sr-only">Menu</span>
        <svg
          width="22"
          height="22"
          viewBox="0 0 22 22"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          aria-hidden="true"
        >
          {open ? (
            <path d="M5 5l12 12M17 5L5 17" />
          ) : (
            <path d="M3 7h16M3 15h16" />
          )}
        </svg>
      </button>
      {open && (
        <div
          id={panelId}
          className="absolute inset-x-0 top-full border-y border-fd-line bg-white px-6 pb-6 pt-2 shadow-[0_24px_40px_-24px_rgba(13,27,62,0.35)]"
        >
          <nav aria-label="Menu" className="grid grid-cols-2 gap-x-6">
            {siteNav.map((group) => (
              <div
                key={group.title}
                className="mt-4 first:col-span-2"
                role="group"
                aria-label={group.title}
              >
                <span className="text-xs font-semibold uppercase tracking-[0.06em] text-fd-slate">
                  {group.title}
                </span>
                <ul>
                  {group.links.map((link) => (
                    <li key={link.name}>
                      {isExternal(link.href) ? (
                        <a
                          href={link.href}
                          target="_blank"
                          rel="noopener"
                          className={itemClass}
                        >
                          {link.name}
                        </a>
                      ) : (
                        <Link
                          href={link.href}
                          onClick={close}
                          className={itemClass}
                        >
                          {link.name}
                        </Link>
                      )}
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </nav>
          <div className="mt-5 flex gap-3 border-t border-fd-line pt-5">
            <Suspense
              fallback={
                <Link href="/login" className={signInClass}>
                  Sign in
                </Link>
              }
            >
              <NavLink
                href="/login"
                name="Sign in"
                onClick={close}
                className={signInClass}
              />
            </Suspense>
            <Link
              href="/signup"
              onClick={close}
              // The header already shows this button from 375px.
              className="flex min-h-11 flex-1 items-center justify-center whitespace-nowrap rounded-full bg-fd-navy px-4 text-[15px] font-medium text-white transition-colors hover:bg-fd-night min-[375px]:hidden"
            >
              Start for free
            </Link>
          </div>
        </div>
      )}
    </div>
  );
}
