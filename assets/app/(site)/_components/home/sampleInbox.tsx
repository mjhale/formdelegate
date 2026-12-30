import type { SampleForm } from './sampleData';

import clsx from 'clsx';
import { useRef, useState } from 'react';
import {
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  Reply,
  Search,
  X,
} from 'lucide-react';

import { filmPosts, lenaReply } from './sampleData';
import {
  closeClass,
  darkPillClass,
  linkClass,
  pillClass,
  sheetBodyClass,
  sheetClass,
  sheetHeaderClass,
} from './styles';

import Highlight, { searchPreview } from '../../../(app)/submissions/highlight';
import { Flower, RecordMark } from './marks';

const focusClass =
  'focus-visible:outline-2 focus-visible:-outline-offset-[3px]';
const inboxFocusClass = `${focusClass} focus-visible:outline-fd-navy`;
const barClass = 'flex min-h-[65px] items-center border-b border-fd-line';
const pagerButtonClass = clsx(
  inboxFocusClass,
  'inline-flex min-h-11 min-w-11 items-center justify-center rounded-full text-fd-navy',
  'aria-disabled:cursor-default aria-disabled:opacity-[0.36] aria-disabled:focus-visible:text-fd-slate aria-disabled:focus-visible:opacity-100',
  'aria-[disabled=false]:[&:hover]:bg-fd-cream'
);
const noteLabelClass = 'pr-4 text-[14px] font-[520] text-fd-slate';

type Entry = {
  form: SampleForm;
  time: string;
  fields: Record<string, string>;
  reply: string;
};
const names = { stems: 'Stem Club', relay: 'Turntable repairs' };

// The first two records come straight from the film fixtures. The others
// give visitors a second match when they search for a color or drive type.
const examples: Entry[] = [
  {
    form: 'stems',
    time: '10:44',
    fields: filmPosts.stems,
    reply: 'When would you like to pick up your bouquet?',
  },
  {
    form: 'relay',
    time: '10:42',
    fields: filmPosts.relay,
    reply: lenaReply,
  },
  {
    form: 'stems',
    time: '10:36',
    fields: {
      email: 'jo@example.test',
      Flowers: 'Tulips',
      Color: 'Yellow',
      Stems: '12',
      Finish: 'Natural twine',
    },
    reply: 'Would you like us to wrap the tulips in paper?',
  },
  {
    form: 'relay',
    time: '10:25',
    fields: {
      name: 'Max Zhou',
      email: 'max@example.test',
      Drive: 'Direct drive',
      message:
        'The left speaker cuts out when I lower the arm. Can I bring the deck in on Friday?',
    },
    reply: 'Friday works. Can you bring the cables with you?',
  },
  {
    form: 'stems',
    time: '9:41',
    fields: {
      email: 'mira@example.test',
      Flowers: 'Poppies',
      Color: 'Pink',
      Stems: '6',
      Finish: 'Blue gingham bow',
    },
    reply: 'Would you like us to include a card?',
  },
  {
    form: 'relay',
    time: '7:36',
    fields: {
      name: 'Olive Reed',
      email: 'olive@example.test',
      Drive: 'Belt drive',
      message:
        'My records sound a little fast, even with the speed set to 33. Could you check it?',
    },
    reply: 'Does it also run fast at 45?',
  },
];

const requests = examples.map(({ form, time, fields, reply }) => {
  const { name, email, message, ...extras } = fields;
  const text =
    message ||
    [
      fields.Stems,
      fields.Color.toLowerCase(),
      fields.Flowers.toLowerCase(),
    ].join(' ') +
      ' · ' +
      fields.Finish;
  return {
    form,
    time,
    sender: name || email,
    email,
    message,
    text,
    reply,
    fields: Object.entries(fields),
    extras: Object.entries(extras),
  };
});
type SampleRequest = (typeof requests)[number];

function snippet(item: SampleRequest, needle: string) {
  if (!needle) return item.text;
  // The signed-in search also matches the keys of the submitted fields.
  const match = item.fields.find(([key]) => key.toLowerCase().includes(needle));
  if (match && !item.text.toLowerCase().includes(needle))
    return match.join(': ');
  return searchPreview(item.text, item.fields, needle);
}

function FormName({
  form,
  variant,
}: {
  form: SampleForm;
  variant: 'list' | 'reader' | 'mobile';
}) {
  return (
    <span
      className={clsx(
        'items-center [&_svg]:shrink-0',
        variant === 'list' &&
          'inline-flex gap-[5px] text-[12px] font-[460] whitespace-nowrap text-fd-slate [&_svg]:size-4',
        variant === 'reader' &&
          'inline-flex gap-[9px] font-[560] max-[768px]:hidden [&_svg]:size-7',
        variant === 'mobile' &&
          'mb-3 flex gap-[9px] text-[15px] font-[560] min-[768px]:hidden [&_svg]:size-[23px]'
      )}
    >
      {form === 'stems' ? (
        <Flower />
      ) : (
        <svg viewBox="-16 -16 32 32" width="32" height="32" aria-hidden="true">
          <RecordMark />
        </svg>
      )}
      {names[form]}
    </span>
  );
}

function FieldList({
  rows,
  query,
  all = false,
}: {
  rows: SampleRequest['fields'];
  all?: boolean;
  query: string;
}) {
  return (
    <dl
      className={clsx(
        'grid gap-[13px] max-[768px]:gap-[11px]',
        all ? 'mt-1.5 mb-4 text-[15px]' : 'mt-[25px] max-[768px]:mt-[19px]'
      )}
    >
      {rows.map(([label, value]) => (
        <div
          className="grid grid-cols-[minmax(70px,24%)_minmax(0,1fr)] gap-x-4 max-[768px]:grid-cols-[minmax(72px,26%)_minmax(0,1fr)] max-[768px]:gap-x-3"
          key={label}
        >
          <dt className={clsx('text-fd-slate', all && 'font-mono text-[13px]')}>
            <Highlight text={label} query={query} />
          </dt>
          <dd className="font-medium">
            <Highlight text={value} query={query} />
          </dd>
        </div>
      ))}
    </dl>
  );
}

function ReplyPreview({ item }: { item: SampleRequest }) {
  const modal = useRef<HTMLDialogElement>(null);
  return (
    <>
      <button
        className={clsx(
          pillClass,
          darkPillClass,
          focusClass,
          'mt-3 min-h-11 px-[19px] text-[15px] focus-visible:outline-fd-peach max-[768px]:mt-[7px]'
        )}
        type="button"
        aria-haspopup="dialog"
        onClick={(event) => {
          // Give WebKit a focus target to restore after a pointer click.
          event.currentTarget.focus({ preventScroll: true });
          modal.current?.showModal();
        }}
      >
        <Reply size={17} aria-hidden="true" /> Preview reply
      </button>
      <dialog
        className={clsx(sheetClass, 'max-w-[510px] wrap-anywhere')}
        ref={modal}
        aria-labelledby="reply-title"
        onClick={(e) => {
          if (e.target === e.currentTarget) modal.current?.close();
        }}
      >
        <div className={sheetBodyClass}>
          <div className={sheetHeaderClass}>
            <h3
              id="reply-title"
              className="text-balance font-display text-[29px] leading-[1.22] font-[610] tracking-[-0.026em] max-[371px]:text-[23px]"
            >
              Reply in your mail app
            </h3>
            <button
              className={clsx(closeClass, inboxFocusClass)}
              type="button"
              aria-label="Close reply preview"
              onClick={() => modal.current?.close()}
            >
              <X aria-hidden="true" />
            </button>
          </div>
          <p className="mt-3.5 mb-6 text-[16px] leading-[1.6] text-fd-muted">
            Reply opens a blank email with the sender’s address filled in. You
            write the message.
          </p>
          <div className="[&>div+div]:border-t [&>div+div]:border-[#e8d6c7] rounded-xl bg-fd-cream px-[21px] text-[17px] [&>div]:py-[18px]">
            <div>
              <span className={noteLabelClass}>To</span> {item.email}
            </div>
            <div>
              <span className={clsx(noteLabelClass, 'mb-1.5 block')}>
                Example reply
              </span>
              {item.reply}
            </div>
          </div>
        </div>
      </dialog>
    </>
  );
}

function Message({ item, query }: { item: SampleRequest; query: string }) {
  return (
    <div className="px-(--inset) pt-7 pb-[30px] max-[768px]:pt-[19px] max-[768px]:pb-[22px]">
      <FormName form={item.form} variant="mobile" />
      <p className="flex flex-wrap items-center gap-x-2.5 gap-y-[3px] text-[13px] text-fd-slate max-[768px]:gap-x-[7px] max-[768px]:text-[12px] max-[371px]:block">
        <span>Oct 14, 2026, {item.time} AM</span>{' '}
        <span className="inline-flex items-center gap-2.5 before:size-[3px] before:rounded-full before:bg-current max-[768px]:gap-[7px] max-[371px]:mt-[3px] max-[371px]:block max-[371px]:before:hidden">
          Passed the spam filter
        </span>
      </p>
      <h3
        className={clsx(
          'mt-[13px] scroll-mt-4 text-[26px] leading-[1.22] font-[610] tracking-[-0.026em]',
          'focus-visible:w-fit focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-brand',
          'max-[768px]:mt-4 max-[768px]:text-[clamp(20px,5.6vw,24px)]'
        )}
        id="sample-sender"
        tabIndex={-1}
      >
        <Highlight text={item.sender} query={query} />
      </h3>
      {item.email !== item.sender && (
        <p className="mt-[3px] text-fd-slate">
          <Highlight text={item.email} query={query} />
        </p>
      )}
      {item.message && (
        <p className="mt-[26px] max-w-[48ch] text-[18px] leading-[1.52] text-pretty max-[768px]:mt-[17px] max-[768px]:text-[17px]">
          <Highlight text={item.message} query={query} />
        </p>
      )}
      <FieldList rows={item.extras} query={query} />
      <details className="group mt-6 border-t border-fd-line max-[768px]:mt-[19px]">
        <summary
          className={clsx(
            inboxFocusClass,
            'flex min-h-[50px] cursor-pointer list-none items-center justify-between gap-2 text-[14px] font-[520] text-fd-slate [&:hover]:text-fd-navy [&::-webkit-details-marker]:hidden'
          )}
        >
          All submitted fields{' '}
          <ChevronDown
            className="group-open:rotate-180"
            size={17}
            aria-hidden="true"
          />
        </summary>
        <FieldList all rows={item.fields} query={query} />
      </details>
      <ReplyPreview item={item} />
    </div>
  );
}

function reveal(control: HTMLElement | null) {
  if (!control?.offsetWidth) return;
  control.focus({ preventScroll: true });
  control.scrollIntoView({ block: 'nearest', behavior: 'instant' });
}

export default function SampleInbox({
  initial,
  initialQuery = '',
}: {
  initial?: SampleForm;
  initialQuery?: string;
}) {
  const [query, setQuery] = useState(initialQuery);
  const [selected, setSelected] = useState(
    () => requests.find((item) => item.form === initial) || requests[0]
  );
  const [reading, setReading] = useState(Boolean(initial));
  const list = useRef<HTMLUListElement>(null);
  const back = useRef<HTMLButtonElement>(null);
  const needle = query.trim().toLowerCase();
  const results = requests.filter((item) =>
    item.fields.some(
      ([key, value]) =>
        key.toLowerCase().includes(needle) ||
        value.toLowerCase().includes(needle)
    )
  );
  const active = results.includes(selected) ? selected : results[0];
  const position = results.indexOf(active);

  function open(item: SampleRequest) {
    setSelected(item);
    setReading(true);
    requestAnimationFrame(() => {
      if (back.current?.offsetWidth) return reveal(back.current);
      document
        .getElementById('sample-sender')
        ?.scrollIntoView({ block: 'nearest' });
    });
  }
  function returnToList() {
    setReading(false);
    requestAnimationFrame(() =>
      reveal(list.current?.querySelector('button[aria-pressed=true]'))
    );
  }
  function search(value: string) {
    setReading(false);
    if (!value && active) setSelected(active);
    setQuery(value);
  }
  function step(delta: number) {
    const next = results[position + delta];
    if (next) setSelected(next);
  }
  const count = results.length;
  const showReader = reading && !!active;
  return (
    <div
      className={clsx(
        'relative isolate grid min-h-[520px] grid-cols-[minmax(280px,36%)_minmax(0,1fr)] overflow-hidden rounded-[18px] border border-fd-sand bg-white',
        'text-[16px] leading-[1.45] shadow-[0_3px_0_rgb(65_38_28/0.03)] [&_mark]:rounded-[3px]',
        'max-[768px]:block max-[768px]:min-h-0 max-[768px]:rounded-[15px]',
        !active &&
          'content-start before:col-start-2 before:row-start-1 before:border-b before:border-fd-line max-[768px]:before:hidden'
      )}
    >
      <div
        className={clsx(
          '@container min-w-0 border-r border-fd-line max-[768px]:border-0',
          showReader && 'max-[768px]:hidden'
        )}
      >
        <div
          className={clsx(
            barClass,
            'gap-1.5 py-2 pr-4 pl-[21px] has-[input:focus]:shadow-[inset_0_-2px] has-[input:focus]:shadow-brand',
            'max-[768px]:min-h-14 max-[768px]:py-1.5 narrow-inbox:pr-[9px] narrow-inbox:pl-[15px]'
          )}
        >
          <label className="flex min-w-0 flex-1 items-center gap-2.5 text-fd-slate narrow-inbox:gap-[7px]">
            <Search className="flex-none" size={18} aria-hidden="true" />
            <input
              className="h-11 w-full min-w-0 bg-transparent text-base/[1.45] text-fd-navy outline-none placeholder:text-fd-slate placeholder:opacity-100 [&::-webkit-search-cancel-button]:hidden"
              type="search"
              aria-label="Search sample inbox"
              placeholder="Search inbox"
              value={query}
              onChange={(e) => search(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Escape') {
                  e.preventDefault();
                  search('');
                }
              }}
            />
          </label>
          <button
            type="button"
            className={clsx(
              inboxFocusClass,
              'min-h-11 min-w-[52px] px-[5px] text-[14px] font-[560] text-brand underline decoration-fd-coral underline-offset-4 [&:hover]:decoration-current narrow-inbox:text-[13px]'
            )}
            onClick={() => search(query ? '' : 'belt')}
          >
            {query ? 'Clear' : 'Try “belt”'}
          </button>
        </div>
        <ul ref={list} aria-label="Sample requests">
          {results.map((item) => (
            <li
              className="border-t border-fd-line first:border-t-0"
              key={item.email}
            >
              <button
                className={clsx(
                  inboxFocusClass,
                  'grid min-h-[76px] w-full min-w-0 grid-cols-1 content-center gap-[5px] px-5 py-3.5 text-left',
                  'narrow-inbox:gap-1 narrow-inbox:px-4 narrow-inbox:py-3 min-[768px]:narrow-inbox:gap-0.5 min-[768px]:narrow-inbox:py-[9px]',
                  item === active
                    ? 'bg-fd-blush shadow-[inset_3px_0_0] shadow-fd-flame max-[768px]:bg-inherit max-[768px]:shadow-none'
                    : '[&:hover]:bg-[#fcfaf7]'
                )}
                type="button"
                aria-pressed={item === active}
                onClick={() => open(item)}
              >
                <span className="flex items-center gap-2.5 narrow-inbox:grid narrow-inbox:grid-cols-[minmax(0,1fr)_auto] narrow-inbox:gap-[5px] min-[768px]:narrow-inbox:gap-0.5">
                  <span
                    className={clsx(
                      'text-[15px] tracking-[-0.012em] wrap-anywhere narrow-inbox:col-span-full narrow-inbox:row-start-2 max-[768px]:narrow-inbox:text-[16px]',
                      item === active
                        ? 'font-[650] max-[768px]:font-[530]'
                        : 'font-[520]'
                    )}
                  >
                    <Highlight text={item.sender} query={query} />
                  </span>
                  <FormName form={item.form} variant="list" />
                  <span className="ml-auto text-[12px] whitespace-nowrap text-fd-slate tabular-nums">
                    {item.time} AM
                  </span>
                </span>
                <span className="truncate text-[14px] text-fd-slate [&_mark]:font-[530]">
                  <Highlight text={snippet(item, needle)} query={query} />
                </span>
              </button>
            </li>
          ))}
        </ul>
      </div>
      {!active && (
        <div className="col-span-full px-[22px] py-24 text-center text-fd-slate max-[768px]:px-4 max-[768px]:py-[54px]">
          <p>No matching requests.</p>
          <button
            type="button"
            className={clsx(inboxFocusClass, linkClass, 'mt-1 text-fd-navy')}
            onClick={() => {
              search('');
              returnToList();
            }}
          >
            Show all requests
          </button>
        </div>
      )}
      {/* Keep the reader and any open reply visible across rotation. */}
      {active && (
        <article
          className={clsx(
            'min-w-0 wrap-anywhere [--inset:clamp(26px,3vw,40px)] max-[768px]:[--inset:clamp(16px,5vw,28px)]',
            !showReader && 'max-[768px]:hidden'
          )}
          aria-labelledby="sample-sender"
          onFocus={() => setReading(true)}
        >
          <div
            className={clsx(
              barClass,
              'justify-between gap-3 pr-[calc(var(--inset)-14px)] pl-(--inset) max-[768px]:min-h-[52px] max-[768px]:gap-[5px] max-[768px]:pr-[7px]'
            )}
          >
            <button
              type="button"
              className={clsx(
                inboxFocusClass,
                'hidden min-h-11 min-w-11 items-center justify-center gap-1.5 text-[15px] font-[570] max-[768px]:flex'
              )}
              aria-label="Back to inbox"
              ref={back}
              onClick={returnToList}
            >
              <ArrowLeft size={16} aria-hidden="true" /> Inbox
            </button>
            <FormName form={active.form} variant="reader" />
            <div className="flex items-center gap-0.5 text-[13px] whitespace-nowrap text-fd-slate tabular-nums max-[768px]:gap-0">
              <button
                type="button"
                className={pagerButtonClass}
                aria-label="Previous submission"
                aria-disabled={position === 0}
                onClick={() => step(-1)}
              >
                <ChevronLeft size={18} aria-hidden="true" />
              </button>
              <span>
                {position + 1} of {count}
              </span>
              <button
                type="button"
                className={pagerButtonClass}
                aria-label="Next submission"
                aria-disabled={position + 1 === count}
                onClick={() => step(1)}
              >
                <ChevronRight size={18} aria-hidden="true" />
              </button>
            </div>
          </div>
          <Message key={active.email} item={active} query={needle} />
        </article>
      )}
      <span className="sr-only" role="status">
        {active ? (
          <>
            <span
              className={clsx('hidden', !showReader && 'max-[768px]:inline')}
            >
              {count} {count === 1 ? 'request' : 'requests'}
            </span>
            <span className={clsx(!showReader && 'max-[768px]:hidden')}>
              {position + 1} of {count}, {active.sender}
            </span>
          </>
        ) : (
          'No matching requests'
        )}
      </span>
    </div>
  );
}
