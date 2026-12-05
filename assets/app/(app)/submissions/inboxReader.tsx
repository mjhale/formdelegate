'use client';

import type Submission from 'types/submission';
import type { FileUploadField } from 'types/submission';

import clsx from 'clsx';
import {
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  Inbox,
  Paperclip,
  Send,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';

import { textLinkClass } from '../../(site)/_components/formStyles';
import {
  monoLabelClass,
  monoTypeClass,
  pillClass,
  primaryPillClass,
} from '../_components/appStyles';
import EmptyState from '../_components/emptyState';
import LocalTime, { useHydrated } from './localTime';
import ModerationDetails, {
  isHeld,
  moderationLabel,
} from './moderationDetails';

type Message = {
  id: string;
  sender: string;
  email?: string;
  form: string;
  body: string;
  date: string;
  held: boolean;
  files: FileUploadField[];
  fields: Array<[string, string]>;
  source: Submission;
};

const fileList = (value: Submission['data'][string]) =>
  typeof value === 'string' ? [] : Array.isArray(value) ? value : [value];

function toMessage(s: Submission): Message {
  const entries = Object.entries(s.data || {});

  return {
    id: s.id,
    sender: s.sender || 'Anonymous',
    email:
      typeof s.data.email === 'string'
        ? s.data.email
        : s.sender?.includes('@')
          ? s.sender
          : undefined,
    form: s.form.name,
    body:
      s.body ||
      Object.values(s.data)
        .filter((value) => typeof value === 'string')
        .join('\n'),
    date: s.inserted_at,
    held: isHeld(s),
    files: entries.flatMap(([, value]) => fileList(value)),
    fields: entries.filter(
      (entry): entry is [string, string] => typeof entry[1] === 'string'
    ),
    source: s,
  };
}

const dividerClass = 'border-[#eef1f5]';

export default function InboxReader({
  submissions,
  selected,
  onSelection,
  allSelected,
  toggleAll,
  repliesEnabled = false,
  positionOffset = 0,
  total,
  onApprove,
  onJunk,
}: {
  repliesEnabled?: boolean;
  submissions: Submission[];
  selected: Set<string>;
  onSelection: (value: Set<string>) => void;
  allSelected: boolean;
  toggleAll: () => void;
  positionOffset?: number;
  total?: number;
  // Server actions that take `submissionSelect` ids, as the bulk buttons do.
  onApprove?: (formData: FormData) => Promise<void>;
  onJunk?: (formData: FormData) => Promise<void>;
}) {
  const [activeId, setActiveId] = useState<string | null>(null);
  const [mobileReader, setMobileReader] = useState(false);
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const hydrated = useHydrated();
  const sectionRef = useRef<HTMLElement>(null);
  const messages = submissions.map(toMessage);
  const activeIndex = Math.max(
    0,
    messages.findIndex((m) => m.id === activeId)
  );
  const active = messages[activeIndex];
  const draft = active ? drafts[active.id] || '' : '';

  // On a phone the reader replaces the list, so show the top of whichever
  // pane is now open.
  const shownPane = useRef(`${mobileReader}:${activeId}`);
  useEffect(() => {
    const pane = `${mobileReader}:${activeId}`;
    if (shownPane.current === pane) return;
    shownPane.current = pane;
    if (
      window.matchMedia('(max-width: 767.98px)').matches &&
      sectionRef.current
    ) {
      sectionRef.current.scrollIntoView({ block: 'start' });
    }
  }, [mobileReader, activeId]);

  const open = (id: string) => {
    setActiveId(id);
    setMobileReader(true);
  };

  return (
    <section
      aria-label="Submission inbox"
      className="grid min-w-0 scroll-mt-14 overflow-hidden rounded-[18px] border border-fd-sand bg-white md:grid-cols-[minmax(280px,0.8fr)_minmax(0,1.6fr)] app-bar:md:grid-cols-2 max-md:-mx-[clamp(16px,3vw,40px)] max-md:rounded-none max-md:border-x-0"
      ref={sectionRef}
    >
      <div
        className={clsx(
          mobileReader ? 'hidden md:flex' : 'flex',
          'min-w-0 flex-col md:border-r',
          dividerClass
        )}
      >
        <div className="flex min-h-12 shrink-0 items-center gap-2 bg-fd-blush pl-1.5 pr-[18px]">
          <label className="grid size-11 shrink-0 cursor-pointer place-items-center">
            <input
              type="checkbox"
              aria-label="Select all submissions on this page"
              checked={allSelected}
              disabled={messages.length === 0}
              onChange={toggleAll}
              className="size-4 cursor-pointer accent-fd-navy"
            />
          </label>
          <span className="font-semibold">Inbox</span>
          <span className="ml-auto font-geist-mono text-xs text-[#3b4658]">
            {messages.length} on this page
          </span>
        </div>
        <form
          id="submissions_management"
          className="md:max-h-[calc(100dvh-240px)] md:min-h-[420px] md:overflow-y-auto"
        >
          {messages.map((m, index) => {
            const day = hydrated ? dayLabel(m.date) : null;
            const showDay =
              day !== null &&
              (index === 0 || dayLabel(messages[index - 1].date) !== day);
            const isActive = active?.id === m.id;

            return (
              <div key={m.id}>
                {showDay && (
                  <p
                    className={`${monoLabelClass} border-t bg-[#fafbfc] px-[18px] pb-1.5 pt-2.5 ${dividerClass}`}
                  >
                    {day}
                  </p>
                )}
                <div
                  className={clsx(
                    'relative flex items-start gap-1 border-t py-2 pl-1.5 pr-[18px]',
                    dividerClass,
                    isActive ? 'bg-[#fff6f2]' : 'hover:bg-[#fafbfc]'
                  )}
                >
                  <label className="relative z-10 grid size-11 shrink-0 cursor-pointer place-items-center">
                    <input
                      aria-label={`Select submission from ${m.sender}`}
                      type="checkbox"
                      name="submissionSelect"
                      value={m.id}
                      checked={selected.has(m.id)}
                      onChange={(e) => {
                        const next = new Set(selected);
                        if (e.target.checked) next.add(m.id);
                        else next.delete(m.id);
                        onSelection(next);
                      }}
                      className="size-4 cursor-pointer accent-fd-navy"
                    />
                  </label>
                  <button
                    type="button"
                    aria-pressed={isActive}
                    onClick={() => open(m.id)}
                    className="min-w-0 flex-1 py-[5px] text-left after:absolute after:inset-0 focus-visible:outline-none focus-visible:after:outline focus-visible:after:outline-2 focus-visible:after:outline-offset-[-2px] focus-visible:after:outline-brand"
                  >
                    <span className="flex items-baseline justify-between gap-3">
                      <span
                        className={clsx(
                          'truncate',
                          isActive
                            ? 'font-semibold'
                            : 'font-medium text-[#3b4658]'
                        )}
                      >
                        {m.sender}
                      </span>
                      <span className="flex shrink-0 items-center gap-1.5 font-geist-mono text-xs text-fd-slate">
                        {m.files.length > 0 && (
                          <Paperclip
                            aria-label="Has attachments"
                            className="size-3.5"
                          />
                        )}
                        <ListTime dateTime={m.date} hydrated={hydrated} />
                      </span>
                    </span>
                    <span
                      className={`${monoTypeClass} mt-[3px] block truncate text-[11px] tracking-[0.06em] text-fd-slate`}
                    >
                      {m.form}
                    </span>
                    <span className="mt-[5px] line-clamp-2 text-[#3b4658]">
                      {m.held && <HeldChip label={moderationLabel(m.source)} />}
                      {m.body}
                    </span>
                  </button>
                </div>
              </div>
            );
          })}
          {!messages.length && (
            <EmptyState
              title="No submissions to show"
              description="Try a different search or form filter. New submissions will appear here when they arrive."
              href="/submissions"
              action="Clear search and filters"
            />
          )}
        </form>
      </div>
      <div
        aria-live="polite"
        className={clsx(
          mobileReader ? 'flex' : 'hidden md:flex',
          'min-w-0 flex-col'
        )}
      >
        {active ? (
          <>
            <div
              className={`flex min-h-12 flex-wrap items-center gap-1 border-b px-2 md:px-[clamp(8px,1.5vw,20px)] ${dividerClass}`}
            >
              <button
                type="button"
                onClick={() => setMobileReader(false)}
                aria-label="Back to inbox"
                className="grid size-11 place-items-center md:hidden"
              >
                <ArrowLeft aria-hidden="true" className="size-[18px]" />
              </button>
              <button
                type="button"
                aria-label="Previous submission"
                className="grid size-11 place-items-center disabled:opacity-35"
                disabled={activeIndex === 0}
                onClick={() => open(messages[activeIndex - 1].id)}
              >
                <ChevronLeft aria-hidden="true" className="size-4" />
              </button>
              <button
                type="button"
                aria-label="Next submission"
                className="grid size-11 place-items-center disabled:opacity-35"
                disabled={activeIndex >= messages.length - 1}
                onClick={() => open(messages[activeIndex + 1].id)}
              >
                <ChevronRight aria-hidden="true" className="size-4" />
              </button>
              <span className="font-geist-mono text-xs text-fd-slate">
                {positionOffset + activeIndex + 1} of {total ?? messages.length}
              </span>
              {!active.held && onJunk && (
                <form action={onJunk} className="ml-auto flex pr-1.5">
                  <input
                    name="submissionSelect"
                    type="hidden"
                    value={active.id}
                  />
                  <button
                    className="min-h-11 font-medium text-fd-slate hover:text-fd-navy"
                    type="submit"
                  >
                    Mark as junk
                  </button>
                </form>
              )}
            </div>
            <div className="px-[clamp(18px,3vw,40px)] pb-9 pt-7 max-md:pt-[22px]">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className={monoLabelClass}>
                    {active.form} ·{' '}
                    <LocalTime
                      dateTime={active.date}
                      options={{
                        month: 'short',
                        day: 'numeric',
                        hour: 'numeric',
                        minute: '2-digit',
                      }}
                    />
                  </p>
                  <h2 className="mt-2 text-[26px] font-semibold leading-[1.1] tracking-[-0.03em] [overflow-wrap:anywhere]">
                    {active.sender}
                  </h2>
                  <p className="mt-1.5 text-fd-slate [overflow-wrap:anywhere]">
                    {active.email || 'No email address provided'}
                  </p>
                </div>
                {active.email && (
                  <a className={pillClass} href={`mailto:${active.email}`}>
                    Reply in your mail app
                  </a>
                )}
              </div>

              {active.held && (
                <div className="mt-5">
                  <ModerationDetails submission={active.source}>
                    {onApprove && onJunk && (
                      <ReviewActions
                        id={active.id}
                        onApprove={onApprove}
                        onJunk={onJunk}
                      />
                    )}
                  </ModerationDetails>
                </div>
              )}

              <p className="mt-6 max-w-[640px] whitespace-pre-wrap text-[17px] leading-[1.6] [overflow-wrap:anywhere]">
                {active.body}
              </p>

              {active.files.length > 0 && (
                <div className="mt-[22px] flex flex-wrap gap-2.5">
                  {active.files.map((file, index) => (
                    <a
                      className="flex min-h-[52px] max-w-full items-center gap-2.5 rounded-[10px] border border-fd-line px-3.5 py-2 text-fd-navy no-underline hover:border-fd-slate"
                      href={file.url}
                      key={`${file.url}-${index}`}
                      rel="noreferrer"
                      target="_blank"
                    >
                      <Paperclip
                        aria-hidden="true"
                        className="size-3.5 shrink-0"
                      />
                      <span className="min-w-0">
                        <span className="block font-medium [overflow-wrap:anywhere]">
                          {file.file_name}
                        </span>
                        <span className="block font-geist-mono text-[11px] text-fd-slate">
                          {file.field_name} · {formatBytes(file.file_size)}
                        </span>
                      </span>
                    </a>
                  ))}
                </div>
              )}

              {active.fields.length > 0 && (
                <>
                  <h3 className={`${monoLabelClass} mt-[30px]`}>Fields</h3>
                  <dl className="mt-2.5 flex flex-col gap-2.5">
                    {active.fields.map(([key, value]) => (
                      <Field key={key} label={key} value={value} />
                    ))}
                  </dl>
                </>
              )}

              <details
                className={`mt-6 border-t pt-1.5 ${dividerClass}`}
                key={active.id}
              >
                <summary
                  className={`${monoLabelClass} flex min-h-11 cursor-pointer items-center`}
                >
                  Sender details and spam check
                </summary>
                <dl className="mt-1 flex flex-col gap-2 font-geist-mono text-xs text-[#3b4658]">
                  <Field
                    label="IP address"
                    value={active.source.sender_ip || 'Not recorded'}
                  />
                  <Field
                    label="Referrer"
                    value={active.source.sender_referrer || 'Not recorded'}
                  />
                  <Field
                    label="User agent"
                    value={active.source.sender_user_agent || 'Not recorded'}
                  />
                </dl>
                {!active.held && (
                  <div className="mt-4">
                    <ModerationDetails submission={active.source} />
                  </div>
                )}
              </details>

              {repliesEnabled && (
                <>
                  <form
                    className="mt-6 overflow-hidden rounded-xl border border-[#d5dbe3] focus-within:border-fd-navy"
                    onSubmit={(e) => e.preventDefault()}
                  >
                    <label
                      className={`block border-b bg-[#fafbfc] px-4 py-2.5 font-medium ${dividerClass}`}
                      htmlFor="inline-reply"
                    >
                      Reply to {active.email || '—'}
                    </label>
                    <textarea
                      id="inline-reply"
                      value={draft}
                      onChange={(e) =>
                        setDrafts({ ...drafts, [active.id]: e.target.value })
                      }
                      placeholder={
                        active.email
                          ? 'Write a reply'
                          : 'No email address is available for this submission.'
                      }
                      disabled={!active.email}
                      rows={5}
                      className="block w-full resize-y border-0 bg-transparent px-4 py-3.5 text-[15px] leading-6 outline-hidden disabled:opacity-50"
                    />
                    <div
                      className={`flex flex-wrap items-center justify-between gap-2.5 border-t px-4 py-2.5 ${dividerClass}`}
                    >
                      <button
                        type="submit"
                        disabled
                        className={primaryPillClass}
                      >
                        <Send aria-hidden="true" />
                        Send reply
                      </button>
                      <p className="text-[13px] text-fd-slate">
                        Email sending not connected
                      </p>
                    </div>
                  </form>
                  <p className="mt-2 text-[13px] text-fd-slate">
                    You can draft a reply here. Drafts stay here while switching
                    messages. Refreshing clears them.
                  </p>
                </>
              )}
            </div>
          </>
        ) : (
          <div className="flex min-h-96 flex-col items-center justify-center gap-3 text-fd-slate">
            <Inbox aria-hidden="true" size={28} />
            <p>Select a submission to read it.</p>
          </div>
        )}
      </div>
    </section>
  );
}

// Approve or junk one held submission, with the same actions as the bulk
// buttons above the inbox.
function ReviewActions({
  id,
  onApprove,
  onJunk,
}: {
  id: string;
  onApprove: (formData: FormData) => Promise<void>;
  onJunk: (formData: FormData) => Promise<void>;
}) {
  return (
    <div className="flex flex-wrap gap-2">
      <form action={onApprove}>
        <input name="submissionSelect" type="hidden" value={id} />
        <button className={primaryPillClass} type="submit">
          Approve
        </button>
      </form>
      <form action={onJunk}>
        <input name="submissionSelect" type="hidden" value={id} />
        <button className={pillClass} type="submit">
          Mark as junk
        </button>
      </form>
    </div>
  );
}

function HeldChip({ label }: { label: string }) {
  return (
    <span
      className={clsx(
        'mr-1.5 inline-block rounded px-1.5 py-px align-[1px] font-geist-mono text-[11px] leading-[1.4]',
        label === 'Spam'
          ? 'bg-[#fdecea] text-[#9a3a33]'
          : 'bg-fd-peach text-fd-navy'
      )}
    >
      {label}
    </span>
  );
}

function Field({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex flex-wrap gap-x-4 gap-y-1">
      <dt className="flex-[0_0_120px] pt-0.5 font-geist-mono text-xs text-fd-slate [overflow-wrap:anywhere]">
        {label}
      </dt>
      <dd className="min-w-0 flex-[1_1_220px] [overflow-wrap:anywhere]">
        {value}
      </dd>
    </div>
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

function dayLabel(dateTime: string) {
  const date = new Date(dateTime);
  const today = new Date();
  const yesterday = new Date(today);
  yesterday.setDate(today.getDate() - 1);

  if (date.toDateString() === today.toDateString()) return 'Today';
  if (date.toDateString() === yesterday.toDateString()) return 'Yesterday';

  return date.toLocaleDateString('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: date.getFullYear() === today.getFullYear() ? undefined : 'numeric',
  });
}

function formatBytes(bytes: number) {
  if (!Number.isFinite(bytes)) return '';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}
