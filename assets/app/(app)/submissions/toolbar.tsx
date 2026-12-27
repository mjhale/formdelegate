'use client';

import type { FormFilterMetadata } from './formFilterSummary';
import { CircleAlert, Download, Search, X } from 'lucide-react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useRef, useState } from 'react';
import { useDebouncedCallback } from 'use-debounce';

import {
  searchSubmissionParams,
  setFailedDeliveryFilter,
  setSubmissionFormFilters,
  setSubmissionView,
  submissionsHref,
  type SubmissionView,
} from './filterParams';
import FormFilterPicker from './formFilterPicker';

const iconClass =
  'grid size-10 shrink-0 place-items-center rounded-full text-fd-slate hover:bg-fd-cream hover:text-fd-navy max-md:size-11';

function TabCount({ count }: { count?: number }) {
  if (!count) return null;
  return (
    <span className="ml-1 rounded bg-[#eef1f5] px-1.5 py-0.5 tabular-nums text-fd-navy max-[360px]:hidden">
      {count}
    </span>
  );
}

const tabClass =
  'border-b-2 border-transparent text-fd-slate aria-pressed:border-fd-flame aria-pressed:text-fd-navy';

export default function Toolbar({
  teamId,
  forms,
  summary,
  view,
  failedOnly,
  reviewCount,
  unreadCount,
  onSelection,
}: {
  teamId: string;
  forms?: FormFilterMetadata[];
  summary?: string;
  view: SubmissionView;
  failedOnly: boolean;
  reviewCount?: number;
  unreadCount?: number;
  onSelection: (value: Set<string> | null) => void;
}) {
  const params = useSearchParams();
  const router = useRouter();
  const formIds = params.getAll('form[]');
  const query = params.get('query') ?? '';
  const [searching, setSearching] = useState(false);
  const searchInput = useRef<HTMLInputElement>(null);
  const showSearch = searching || !!query;
  // Another tab can change the workspace cookie while this inbox is open.
  const exportParams = new URLSearchParams({ teamId, view });
  if (failedOnly) exportParams.set('delivery', 'failed');
  if (query) exportParams.set('query', query);
  for (const id of formIds) exportParams.append('form[]', id);
  function navigate(next: URLSearchParams) {
    onSelection(null);
    router.replace(submissionsHref(next), { scroll: false });
  }
  const search = useDebouncedCallback((term: string) => {
    navigate(searchSubmissionParams(new URLSearchParams(params), term));
  }, 350);
  function chooseForms(ids: string[]) {
    search.cancel();
    navigate(setSubmissionFormFilters(new URLSearchParams(params), ids));
  }
  function show(next: SubmissionView) {
    search.cancel();
    navigate(setSubmissionView(new URLSearchParams(params), next));
  }
  const title =
    view === 'review'
      ? 'Needs review'
      : view === 'spam'
        ? 'Spam'
        : formIds.length === 1
          ? forms?.find((f) => f.id === formIds[0])?.name
          : 'Inbox';
  return (
    <header className="shrink-0 app-bar:md:mb-4 min-[56rem]:mb-6 app-bar:border-b app-bar:border-fd-line app-bar:bg-white">
      <div className="flex min-h-11 items-center gap-x-1 max-sm:flex-wrap app-bar:min-h-12 app-bar:pl-3 app-bar:pr-1">
        <h1 className="mr-auto truncate font-display text-4xl font-medium tracking-tight app-bar:sr-only">
          {title || 'Inbox'}
        </h1>
        <div className="mr-auto hidden items-stretch gap-3 self-stretch text-xs font-medium app-bar:flex max-[370px]:gap-1.5">
          <button
            type="button"
            aria-pressed={view === 'inbox'}
            className={tabClass}
            onClick={() => show('inbox')}
          >
            Inbox <TabCount count={unreadCount} />
          </button>
          <button
            type="button"
            aria-pressed={view === 'review'}
            className={tabClass}
            onClick={() => show('review')}
          >
            Needs review <TabCount count={reviewCount} />
          </button>
          <button
            type="button"
            aria-pressed={view === 'spam'}
            className={tabClass}
            onClick={() => show('spam')}
          >
            Spam
          </button>
        </div>
        {/* The sidebar's form list is the filter where the sidebar shows. */}
        <div
          className={
            view === 'inbox'
              ? 'flex min-w-0 items-center gap-3 max-sm:order-last max-sm:basis-full max-sm:justify-between max-sm:pr-2 min-[56rem]:shrink-0'
              : 'hidden min-w-0 max-w-[28%] app-bar:block'
          }
        >
          <div className="hidden min-w-0 max-w-40 app-bar:block">
            <FormFilterPicker
              key={formIds.join(':')}
              forms={forms}
              summary={summary}
              selectedFormIds={formIds}
              onApply={chooseForms}
              onClear={() => chooseForms([])}
            />
          </div>
          {view === 'inbox' && (
            <button
              type="button"
              aria-pressed={failedOnly}
              className="flex min-h-11 shrink-0 items-center gap-1.5 rounded-full border border-fd-line px-3 text-xs font-medium text-fd-slate hover:border-fd-slate aria-pressed:border-[#f1c4bf] aria-pressed:bg-[#fdecea] aria-pressed:text-[#8d302b] md:min-h-9"
              onClick={() => {
                // The visible search can be ahead of the debounced URL.
                search.cancel();
                const next = searchSubmissionParams(
                  new URLSearchParams(params),
                  searchInput.current?.value ?? query
                );
                navigate(setFailedDeliveryFilter(next, !failedOnly));
              }}
            >
              <CircleAlert aria-hidden="true" size={15} />
              Failed deliveries
              {failedOnly && <X aria-hidden="true" size={14} />}
            </button>
          )}
        </div>
        {/* Only successful responses have an attachment header. Let the
            browser display the error message if the export is too large. */}
        <a
          href={`/submissions/export?${exportParams}`}
          aria-label="Export these submissions as CSV"
          title="Export as CSV"
          // The phone bar has no room beside the view tabs and form filter.
          className={`${iconClass} max-md:hidden`}
        >
          <Download size={17} />
        </a>
        <button
          type="button"
          aria-label={showSearch ? 'Close search' : 'Search inbox'}
          aria-expanded={showSearch}
          onClick={() => {
            search.cancel();
            setSearching(!showSearch);
            if (query)
              navigate(searchSubmissionParams(new URLSearchParams(params)));
          }}
          className={iconClass}
        >
          {showSearch ? <X size={17} /> : <Search size={17} />}
        </button>
      </div>
      {showSearch && (
        <form
          role="search"
          className="flex items-center gap-1 px-3 pb-3 min-[56rem]:px-0 min-[56rem]:pb-0 min-[56rem]:pt-4"
          onSubmit={(event) => {
            event.preventDefault();
            search.cancel();
            navigate(
              searchSubmissionParams(
                new URLSearchParams(params),
                new FormData(event.currentTarget).get('query')?.toString()
              )
            );
          }}
        >
          <input
            ref={searchInput}
            autoFocus={searching}
            aria-label="Search submissions"
            type="search"
            name="query"
            placeholder="Search inbox"
            defaultValue={query}
            className="h-11 min-w-0 flex-1 rounded-lg border border-fd-line px-3 text-base md:text-sm"
            onChange={(event) => search(event.currentTarget.value)}
          />
        </form>
      )}
    </header>
  );
}
