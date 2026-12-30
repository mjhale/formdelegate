'use client';

import clsx from 'clsx';
import { Inbox, OctagonX, ShieldCheck, SlidersHorizontal } from 'lucide-react';
import Link from 'next/link';
import { usePathname, useSearchParams } from 'next/navigation';

import { useDetailView } from '../submissions/detailView';
import {
  type SubmissionView,
  parseSubmissionView,
  setSubmissionFormFilters,
  setSubmissionView,
  submissionsHref,
} from '../submissions/filterParams';
import type { FormFilterMetadata } from '../submissions/formFilterSummary';
import type { ViewCounts } from '../submissions/mailbox';
import FormMark from './formMark';
import { setMenuOpen } from './menuState';

export default function WorkspaceLinks({
  forms,
  counts,
}: {
  forms: FormFilterMetadata[];
  counts?: ViewCounts;
}) {
  const path = usePathname();
  const params = useSearchParams();
  const inbox = path === '/submissions';
  const detailView = useDetailView();
  const view = inbox
    ? parseSubmissionView({
        view: params.get('view'),
        review: params.get('review'),
      })
    : path.startsWith('/submissions/')
      ? detailView
      : undefined;
  const filters = new URLSearchParams(inbox ? params : undefined);
  const viewHref = (next: SubmissionView) =>
    submissionsHref(setSubmissionView(filters, next));
  const selected = params.getAll('form[]');
  const items = [
    {
      label: 'Inbox',
      icon: Inbox,
      href: viewHref('inbox'),
      active: view === 'inbox',
      count: counts?.unread,
    },
    {
      label: 'Needs review',
      icon: ShieldCheck,
      href: viewHref('review'),
      active: view === 'review',
      count: counts?.review,
    },
    // Spam needs nobody, so its count stays quiet.
    {
      label: 'Spam',
      icon: OctagonX,
      href: viewHref('spam'),
      active: view === 'spam',
      count: counts?.spam,
      quiet: true,
    },
    {
      label: 'Forms',
      icon: SlidersHorizontal,
      href: '/forms',
      active: path.startsWith('/forms'),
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
      {items.map(({ label, icon: Icon, href, active, count, quiet }) => (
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
                'ml-auto rounded-md py-0.5 text-xs tabular-nums',
                quiet
                  ? !active && 'text-[#afbdd1]'
                  : ['px-1.5', active ? 'bg-fd-peach' : 'bg-white/15']
              )}
            >
              {count}
            </span>
          )}
        </Link>
      ))}
      {forms.length > 0 && (
        <p className="mb-1 mt-6 px-3 text-xs font-medium uppercase tracking-widest text-[#afbdd1]">
          By form
        </p>
      )}
      {forms.map(({ id, name }, index) => {
        // Always a filter on the current view. Choosing the active form
        // again clears it.
        const active = inbox && selected.includes(id);
        const unread = counts?.unreadByForm[id];
        return (
          <Link
            key={id}
            prefetch={false}
            href={submissionsHref(
              setSubmissionFormFilters(
                setSubmissionView(filters, view ?? 'inbox'),
                active && selected.length === 1 ? [] : [id]
              )
            )}
            onClick={() => setMenuOpen(false)}
            className={linkClass(active)}
            aria-current={active ? 'true' : undefined}
          >
            <FormMark index={index} />
            <span className="truncate" title={name}>
              {name}
            </span>
            {unread != null && unread > 0 && (
              <span
                className={clsx(
                  'ml-auto text-xs tabular-nums',
                  !active && 'text-[#afbdd1]'
                )}
              >
                {unread}
                <span className="sr-only"> unread</span>
              </span>
            )}
          </Link>
        );
      })}
    </nav>
  );
}
