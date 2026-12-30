'use client';

import type Submission from 'types/submission';
import type { SubmissionView } from './filterParams';
import type { FormFilterMetadata } from './formFilterSummary';
import clsx from 'clsx';
import {
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  ListChecks,
  Paperclip,
  Trash2,
} from 'lucide-react';
import Link from 'next/link';
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';

import EmptyState from '../_components/emptyState';
import FormMark from '../_components/formMark';
import { Tag } from '../_components/pageHeader';
import type { DeliveryRetry } from './delivery';
import Highlight, { searchPreview } from './highlight';
import { viewLabels } from './filterParams';
import { useHydrated } from './localTime';
import {
  confirmDelete,
  DeleteForm,
  messageParts,
  SubmissionDetailsView,
  type ReviewAction,
  useModeration,
} from './submission';

const desktopQuery = '(width >= 48rem)';
function subscribeToWidth(change: () => void) {
  const media = window.matchMedia(desktopQuery);
  media.addEventListener('change', change);
  return () => media.removeEventListener('change', change);
}

// Full touch height on phones; shorter beside a pointer, so the pills sit
// inside the bar with room around them.
const bulkButton =
  'min-h-11 md:min-h-8 disabled:opacity-45 rounded-full border border-[#d5dbe3] bg-white px-3 md:px-2.5 font-medium hover:border-fd-slate';
const iconButton =
  'grid size-11 shrink-0 place-items-center rounded-full hover:bg-fd-cream disabled:opacity-35';
export default function InboxReader({
  submissions,
  selected,
  onSelection,
  allSelected,
  toggleAll,
  repliesEnabled = false,
  positionOffset = 0,
  total = submissions.length,
  onApprove,
  onSpam,
  onDelete,
  onRead,
  retry = {},
  forms,
  toolbar,
  pagination,
  view = 'inbox',
  filtered,
  firstForm,
  unverified = false,
  checkSubmissions,
  query,
  currentUserId,
  selecting = false,
  onPage,
  initialMessage,
}: {
  submissions: Submission[];
  selected: Set<string>;
  onSelection: (value: Set<string> | null) => void;
  allSelected: boolean;
  toggleAll: () => void;
  repliesEnabled?: boolean;
  positionOffset?: number;
  total?: number;
  onApprove?: ReviewAction;
  onSpam?: ReviewAction;
  onDelete?: ReviewAction;
  // Given in views that track what the member has read.
  onRead?: (ids: string[], read: boolean) => Promise<void>;
  retry?: DeliveryRetry;
  forms?: FormFilterMetadata[];
  toolbar?: React.ReactNode;
  pagination?: React.ReactNode;
  view?: SubmissionView;
  filtered?: boolean;
  firstForm?: FormFilterMetadata;
  unverified?: boolean;
  checkSubmissions?: React.ReactNode;
  // The search the list answers, to show where it matched.
  query?: string;
  currentUserId?: number;
  selecting?: boolean;
  onPage?: (delta: number, read: boolean) => void;
  initialMessage?: 'first' | 'last';
}) {
  const [activeId, setActiveId] = useState<string | null>(
    initialMessage === 'last' ? (submissions.at(-1)?.id ?? null) : null
  );
  const [mobileReader, setMobileReader] = useState(!!initialMessage);
  const desktop = useSyncExternalStore(
    subscribeToWidth,
    () => window.matchMedia(desktopQuery).matches,
    () => false
  );
  const readerOpen = desktop || mobileReader;
  const { moderating, moderate } = useModeration();
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  // The submission the member marked unread while it was open.
  const [keptUnread, setKeptUnread] = useState<string | null>(null);
  const markedRead = useRef(new Set<string>());
  const hydrated = useHydrated();
  const reader = useRef<HTMLDivElement>(null);
  const activeRow = useRef<HTMLButtonElement>(null);
  const activeIndex = Math.max(
    0,
    submissions.findIndex((s) => s.id === activeId)
  );
  const active = submissions[activeIndex];
  const position = positionOffset + activeIndex + 1;
  const formIndex = (id: string) =>
    forms?.findIndex((form) => form.id === id) ?? 0;

  useEffect(() => {
    if (!active?.id || !readerOpen) return;
    if (reader.current) reader.current.scrollTop = 0;
    if (!desktop) {
      reader.current?.querySelector('button')?.focus({ preventScroll: true });
    } else {
      activeRow.current?.scrollIntoView({ block: 'nearest' });
    }
  }, [active?.id, readerOpen, desktop]);

  // Showing a submission in the reader reads it. On a phone the reader only
  // shows after a row is opened.
  const activeUnread = active?.read === false && active.id !== keptUnread;
  useEffect(() => {
    if (!onRead || !readerOpen || !active || !activeUnread) return;
    if (markedRead.current.has(active.id)) return;
    markedRead.current.add(active.id);
    void onRead([active.id], true);
  }, [onRead, active, activeUnread, readerOpen]);

  function changeReadState(ids: string[], read: boolean) {
    for (const id of ids) {
      if (read) markedRead.current.add(id);
      else markedRead.current.delete(id);
    }
    if (active && ids.includes(active.id)) {
      setKeptUnread(read ? null : active.id);
    }
    void onRead?.(ids, read);
  }

  function open(id: string) {
    setKeptUnread(null);
    setActiveId(id);
    setMobileReader(true);
  }
  function move(delta: number) {
    const next = submissions[activeIndex + delta];
    if (next) open(next.id);
    else onPage?.(delta, true);
  }
  function back() {
    setMobileReader(false);
    requestAnimationFrame(() =>
      activeRow.current?.focus({ preventScroll: true })
    );
  }
  const empty = firstForm ? (
    <EmptyState
      title="Waiting for your first submission"
      description={
        unverified
          ? 'Verify your email before sending a test from your website.'
          : `Submit a test through ${firstForm.name} on your website, then check here. If it’s missing, look in Needs review or Spam.`
      }
      href="/submissions"
      action="Clear form filter"
    >
      {!unverified && checkSubmissions}
    </EmptyState>
  ) : filtered ? (
    <EmptyState
      title="No matching submissions"
      description="Try another search or change the filters."
      action="Clear search and filters"
      href={view === 'inbox' ? '/submissions' : `/submissions?view=${view}`}
    />
  ) : view === 'spam' ? (
    <EmptyState
      title="No spam"
      description="Submissions caught as spam are kept here, away from your inbox."
      href="/submissions"
      action="Open inbox"
    />
  ) : view === 'review' ? (
    <EmptyState
      title="All caught up"
      description="No submissions need review."
      href="/submissions"
      action="Open inbox"
    />
  ) : forms?.length === 0 ? (
    <EmptyState
      title="Create your first form"
      description="Connect a form to start receiving submissions here."
      action="Create form"
      href="/forms/new"
    />
  ) : (
    <EmptyState
      title="No submissions to show"
      description={
        unverified
          ? 'Verify your email before sending a test from your website.'
          : 'Send a test from your website to see it here.'
      }
      href="/forms"
      action="View forms"
    >
      {!unverified && checkSubmissions}
    </EmptyState>
  );

  // Only what makes sense for the view: spam can't be approved into spam,
  // and delivered submissions don't need approving.
  const bulkActions: [string, ReviewAction | undefined][] =
    view === 'spam'
      ? [['Not spam', onApprove]]
      : view === 'review'
        ? [
            ['Approve', onApprove],
            ['Mark as spam', onSpam],
          ]
        : [['Mark as spam', onSpam]];
  const selectedUnread = submissions.some(
    (s) => selected.has(s.id) && s.read === false
  );

  return (
    <section
      aria-label="Submission inbox"
      className="mx-auto h-dvh w-full min-w-0 max-w-[1360px] overflow-x-hidden overflow-y-auto app-bar:h-[calc(100dvh-3.5rem)] md:h-[calc(100dvh-3.75rem)] md:px-[clamp(16px,3vw,40px)] md:pb-2 min-[56rem]:pt-7 app-bar:md:h-[calc(100dvh-7.25rem)]"
    >
      {/* The same 1080px column as Forms and the account pages: the page
          heading, then the list and the open submission in one panel. */}
      <div className="mx-auto flex h-full max-w-[1080px] flex-col">
        <div className={active && mobileReader ? 'max-md:hidden' : undefined}>
          {toolbar}
        </div>
        {retry.feedback &&
          !submissions.some((s) => s.id === retry.submissionId) &&
          retry.feedback}
        <div
          className={clsx(
            'grid flex-1 overflow-hidden md:rounded-[18px] md:border md:border-fd-sand md:bg-white',
            // Keep a row and the footer reachable below wrapped filters and banners.
            active && selecting ? 'min-h-72' : 'min-h-36',
            active && 'md:grid-cols-[minmax(280px,36%)_minmax(0,1fr)]'
          )}
        >
          <div
            className={clsx(
              'min-h-0 min-w-0 flex-col md:border-r md:border-fd-line',
              active && mobileReader ? 'hidden md:flex' : 'flex'
            )}
          >
            {active && selecting && (
              <div className="flex min-h-11 shrink-0 items-start gap-2 border-b border-fd-line bg-fd-cream px-3 py-1.5 text-xs">
                <label className="flex min-h-11 shrink-0 cursor-pointer items-center gap-2 md:min-h-8">
                  <input
                    type="checkbox"
                    aria-label="Select all submissions on this page"
                    checked={allSelected}
                    onChange={toggleAll}
                    className="size-4 accent-fd-navy"
                  />
                  {selected.size ? `${selected.size} selected` : 'Select all'}
                </label>
                {/* The footer's Select button leaves this mode. */}
                <div className="flex min-w-0 flex-1 flex-wrap gap-x-2 gap-y-1.5">
                  {selected.size > 0 && (
                    <>
                      {onRead && (
                        <button
                          type="button"
                          className={bulkButton}
                          onClick={() => {
                            changeReadState([...selected], selectedUnread);
                            onSelection(null);
                          }}
                        >
                          {selectedUnread ? 'Mark read' : 'Mark unread'}
                        </button>
                      )}
                      {bulkActions.map(
                        ([label, action]) =>
                          action && (
                            <button
                              key={label}
                              type="submit"
                              form="submissions_management"
                              disabled={moderating}
                              className={bulkButton}
                              formAction={async (data) => {
                                await moderate(action, data);
                                onSelection(null);
                              }}
                            >
                              {label}
                            </button>
                          )
                      )}
                    </>
                  )}
                </div>
              </div>
            )}
            <form
              id="submissions_management"
              className="min-h-0 flex-1 overflow-y-auto [scrollbar-width:thin] max-md:bg-white"
            >
              {submissions.map((s) => {
                const { sender, body, extra, files, fields } = messageParts(s);
                const isActive = readerOpen && active === s;
                // The open submission reads as read at once, before the server
                // confirms it. Phones hide the list while the reader is open.
                const unread =
                  !!onRead &&
                  s.read === false &&
                  (!isActive || s.id === keptUnread);
                const preview = searchPreview(
                  body ||
                    extra
                      .map(([key, value]) => `${key}: ${value}`)
                      .join(' · ') ||
                    files[0]?.file_name ||
                    'No text',
                  fields,
                  query
                );
                return (
                  <div
                    key={s.id}
                    className={clsx(
                      'flex items-center border-b border-fd-line',
                      isActive
                        ? 'md:bg-fd-blush md:shadow-[inset_3px_0_0_#e0634f]'
                        : 'hover:bg-[#fafaf9]'
                    )}
                  >
                    {selecting && (
                      <label className="grid w-10 shrink-0 cursor-pointer place-items-center self-stretch">
                        <input
                          aria-label={`Select submission from ${sender}`}
                          type="checkbox"
                          name="submissionSelect"
                          value={s.id}
                          checked={selected.has(s.id)}
                          onChange={(e) => {
                            const next = new Set(selected);
                            if (e.currentTarget.checked) next.add(s.id);
                            else next.delete(s.id);
                            onSelection(next);
                          }}
                          className="size-4 accent-fd-navy"
                        />
                      </label>
                    )}
                    <button
                      type="button"
                      aria-pressed={isActive}
                      ref={active === s ? activeRow : undefined}
                      onClick={() => open(s.id)}
                      className={clsx(
                        'grid min-w-0 flex-1 gap-1.5 py-4 pr-5 text-left focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-brand',
                        selecting ? 'pl-1' : 'pl-5'
                      )}
                    >
                      <span className="flex min-w-0 items-center gap-2.5">
                        <span
                          className={clsx(
                            'flex min-w-0 items-center gap-2',
                            unread ? 'font-semibold' : 'font-normal',
                            // The open row is bold in every view. Beside
                            // the reader, unread is the dot alone.
                            isActive && 'md:font-semibold'
                          )}
                        >
                          {unread && (
                            <span className="size-2 shrink-0 rounded-full bg-fd-flame">
                              <span className="sr-only">Unread</span>
                            </span>
                          )}
                          <span className="truncate">
                            <Highlight text={sender} query={query} />
                          </span>
                        </span>
                        <span className="flex min-w-0 max-w-[45%] shrink-0 items-center gap-1.5 text-xs text-fd-slate">
                          <FormMark small index={formIndex(s.form.id)} />
                          <span className="truncate">{s.form.name}</span>
                        </span>
                        <span className="ml-auto shrink-0 text-xs tabular-nums text-fd-slate">
                          <ListTime
                            dateTime={s.inserted_at}
                            hydrated={hydrated}
                          />
                        </span>
                      </span>
                      <span className="flex min-w-0 items-center gap-2">
                        {view === 'inbox' && s.delivery_state === 'failed' && (
                          <Tag tone="danger" className="shrink-0">
                            Delivery failed
                          </Tag>
                        )}
                        <span
                          className={clsx(
                            'truncate text-[13px]',
                            unread ? 'text-fd-navy' : 'text-fd-slate'
                          )}
                        >
                          <Highlight text={preview} query={query} />
                        </span>
                        {files.length > 0 && (
                          <Paperclip
                            aria-label="Has attachments"
                            className="ml-auto size-3.5 shrink-0 text-fd-slate"
                          />
                        )}
                      </span>
                    </button>
                  </div>
                );
              })}
              {!active && empty}
            </form>
            {active && (
              <div className="flex shrink-0 flex-wrap items-center justify-between border-t border-fd-line bg-white px-4 text-xs text-fd-slate">
                <button
                  className={clsx(
                    'flex min-h-11 items-center gap-1.5',
                    selecting && 'font-medium text-fd-navy'
                  )}
                  type="button"
                  aria-label="Select submissions"
                  aria-pressed={selecting}
                  onClick={() => onSelection(selecting ? null : new Set())}
                >
                  <ListChecks size={15} />
                  Select
                </button>
                {/* Deleting sits apart from the routine actions in the bar
                    above, which has no room for a fourth. */}
                {onDelete && selected.size > 0 && (
                  <button
                    type="submit"
                    form="submissions_management"
                    disabled={moderating}
                    className="mr-auto flex min-h-11 items-center gap-1.5 whitespace-nowrap pl-4 hover:text-brand disabled:opacity-45"
                    onClick={(event) => {
                      if (!confirmDelete(selected.size)) event.preventDefault();
                    }}
                    formAction={async (data) => {
                      await moderate(onDelete, data);
                      onSelection(null);
                    }}
                  >
                    <Trash2 size={15} />
                    Delete {selected.size}
                    <span className="sr-only">
                      {selected.size === 1
                        ? ' selected submission'
                        : ' selected submissions'}
                    </span>
                  </button>
                )}
                {pagination ||
                  (!selecting && (
                    <span className="whitespace-nowrap">
                      End of{' '}
                      {filtered ? 'results' : viewLabels[view].toLowerCase()}
                    </span>
                  ))}
              </div>
            )}
          </div>
          {active && (
            <div
              ref={reader}
              className={clsx(
                'min-h-0 min-w-0 overflow-y-auto px-[clamp(18px,3vw,40px)]',
                !mobileReader && 'hidden md:block'
              )}
            >
              {/* As wide as the submission below, so the pager stays beside it. */}
              <div className="flex min-h-16 items-center justify-between gap-2 border-b border-fd-line max-md:min-h-12">
                <button
                  type="button"
                  onClick={back}
                  aria-label={`Back to ${viewLabels[view].toLowerCase()}`}
                  className="flex min-h-11 items-center gap-1.5 font-medium md:hidden"
                >
                  <ArrowLeft size={16} className="shrink-0" />
                  {viewLabels[view]}
                </button>
                <Link
                  href={`/forms/${active.form.id}/edit`}
                  className="hidden min-w-0 items-center gap-2 font-medium hover:underline md:flex"
                >
                  <FormMark index={formIndex(active.form.id)} />
                  <span className="truncate">{active.form.name}</span>
                </Link>
                <div className="flex items-center gap-0.5 text-xs tabular-nums text-fd-slate md:shrink-0">
                  {/* Here, not among the reply actions, which have no room
                      for it beside a narrow list. */}
                  {onDelete && (
                    <DeleteForm
                      key={active.id}
                      id={active.id}
                      action={(data) => moderate(onDelete, data)}
                      disabled={moderating}
                    />
                  )}
                  <button
                    type="button"
                    className={iconButton}
                    disabled={position <= 1 || (!onPage && activeIndex === 0)}
                    aria-label="Previous submission"
                    onClick={() => move(-1)}
                  >
                    <ChevronLeft size={16} />
                  </button>
                  {position} of {Math.max(position, total)}
                  <button
                    type="button"
                    className={iconButton}
                    disabled={
                      activeIndex === submissions.length - 1 &&
                      (!onPage || position >= total)
                    }
                    aria-label="Next submission"
                    onClick={() => move(1)}
                  >
                    <ChevronRight size={16} />
                  </button>
                </div>
              </div>
              <SubmissionDetailsView
                key={active.id}
                submission={active}
                retry={retry}
                formIndex={formIndex(active.form.id)}
                onApprove={onApprove && ((data) => moderate(onApprove, data))}
                onSpam={onSpam && ((data) => moderate(onSpam, data))}
                moderating={moderating}
                currentUserId={currentUserId}
                onMarkUnread={
                  onRead && active.id !== keptUnread
                    ? () => changeReadState([active.id], false)
                    : undefined
                }
              >
                {repliesEnabled && (
                  <details className="mt-5">
                    <summary className="cursor-pointer font-medium">
                      Write a draft
                    </summary>
                    <label className="mt-4 block" htmlFor="inline-reply">
                      Draft to{' '}
                      {messageParts(active).email || 'unavailable address'}
                    </label>
                    <textarea
                      id="inline-reply"
                      className="mt-2 block w-full rounded-lg border border-fd-line p-3 text-base"
                      rows={5}
                      disabled={!messageParts(active).email}
                      value={drafts[active.id] || ''}
                      onChange={(e) =>
                        setDrafts({ ...drafts, [active.id]: e.target.value })
                      }
                    />
                    <p className="mt-2 text-xs text-fd-slate">
                      Email sending not connected. You can draft a reply here.
                      Drafts stay here while switching submissions on this page.
                      Refreshing clears them.
                    </p>
                  </details>
                )}
              </SubmissionDetailsView>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}

// The time beside each row: a clock time today, otherwise a date. The
// server render shows a UTC date so the first client render matches it.
function ListTime({
  dateTime,
  hydrated,
}: {
  dateTime: string;
  hydrated: boolean;
}) {
  if (!hydrated) {
    return <time dateTime={dateTime}>{dateTime.slice(5, 10)}</time>;
  }

  const date = new Date(dateTime);
  const sameDay = date.toDateString() === new Date().toDateString();

  return (
    <time dateTime={dateTime}>
      {sameDay
        ? date.toLocaleTimeString('en-US', {
            hour: 'numeric',
            minute: '2-digit',
          })
        : date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}
    </time>
  );
}
