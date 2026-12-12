'use client';

import clsx from 'clsx';
import { Inbox, ShieldCheck, SlidersHorizontal } from 'lucide-react';
import Link from 'next/link';
import { usePathname, useSearchParams } from 'next/navigation';

import type { FormFilterMetadata } from '../submissions/formFilterSummary';
import FormMark from './formMark';
import { setMenuOpen } from './menuState';

export default function WorkspaceLinks({
  forms,
  reviewCount,
}: {
  forms: FormFilterMetadata[];
  reviewCount?: number;
}) {
  const path = usePathname();
  const params = useSearchParams();
  const editing = path.startsWith('/forms');
  const inbox = path.startsWith('/submissions');
  const review = inbox && params.get('review') === 'true';
  const selected = params.getAll('form[]');
  const items = [
    {
      label: 'Inbox',
      icon: Inbox,
      href: '/submissions',
      active: inbox && !review && !selected.length,
    },
    {
      label: 'Needs review',
      icon: ShieldCheck,
      href: '/submissions?review=true',
      active: review,
      count: reviewCount,
    },
    {
      label: 'Forms',
      icon: SlidersHorizontal,
      href: '/forms',
      active: editing,
    },
  ];
  const linkClass = (active: boolean) =>
    clsx(
      'flex min-h-11 items-center gap-2.5 rounded-lg px-3 text-[13px] font-medium app-bar:text-sm',
      active
        ? 'bg-fd-cream text-fd-navy'
        : 'text-[#e6ecf5] hover:bg-white/10 hover:text-white'
    );
  return (
    <nav
      aria-label="Sections"
      className="mt-4 flex min-h-40 flex-1 flex-col gap-0.5 overflow-y-auto px-3"
    >
      {items.map(({ label, icon: Icon, href, active, count }) => (
        <Link
          key={href}
          onClick={() => setMenuOpen(false)}
          href={href}
          className={linkClass(active)}
          aria-current={active ? 'page' : undefined}
        >
          <Icon className="size-4 shrink-0" aria-hidden="true" />
          {label}
          {count != null && count > 0 && (
            <span
              className={clsx(
                'ml-auto rounded-md px-1.5 py-0.5 text-xs tabular-nums',
                active ? 'bg-fd-peach' : 'bg-white/15'
              )}
            >
              {count}
            </span>
          )}
        </Link>
      ))}
      {forms.length > 0 && (
        <p className="mb-1 mt-6 px-3 text-xs font-medium uppercase tracking-widest text-[#afbdd1]">
          {editing ? 'Edit form' : 'By form'}
        </p>
      )}
      {forms.map(({ id, name }, index) => {
        const active = editing
          ? path.split('/')[2] === id
          : inbox && selected.includes(id);
        return (
          <Link
            key={id}
            prefetch={false}
            href={editing ? `/forms/${id}/edit` : `/submissions?form[]=${id}`}
            onClick={() => setMenuOpen(false)}
            className={linkClass(active)}
            aria-current={active ? 'true' : undefined}
          >
            <FormMark index={index} />
            <span className="truncate" title={name}>
              {name}
            </span>
          </Link>
        );
      })}
    </nav>
  );
}
