'use client';

import type { FormFilterMetadata } from './formFilterSummary';
import type { Dispatch, SetStateAction } from 'react';

import { ChevronLeft, ChevronRight, Search } from 'lucide-react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useSyncExternalStore } from 'react';
import { useDebouncedCallback } from 'use-debounce';

import { markSelectedAsHam, markSelectedAsSpam } from './actions';
import {
  clearSubmissionFormFilters,
  paginateSubmissionParams,
  searchSubmissionParams,
  setSubmissionFormFilters,
} from './filterParams';

import { iconPillClass, pillClass } from '../_components/appStyles';
import FormFilterPicker from './formFilterPicker';
import SubmissionsHeading from './heading';

export default function Toolbar({
  teamName,
  selectedSubmissionList,
  setSelectedSubmissionList,
  paginationMetadata,
  formFilterSummary,
  forms,
}: {
  teamName?: string;
  selectedSubmissionList: Set<string>;
  setSelectedSubmissionList: Dispatch<SetStateAction<Set<string>>>;
  paginationMetadata: { limit: number; total: number; offset: number };
  formFilterSummary?: string;
  forms?: FormFilterMetadata[];
}) {
  const searchParams = useSearchParams();
  const pathname = usePathname();
  const { replace } = useRouter();
  const { total, limit } = paginationMetadata;
  const currentPage = Number(searchParams.get('page')) || 1;
  const itemIndexFloor = total === 0 ? 0 : (currentPage - 1) * limit + 1;
  const itemIndexCeiling =
    total === 0 ? 0 : Math.min(itemIndexFloor + limit - 1, total);
  const selectedFormIds = searchParams.getAll('form[]');
  const selectedCount = selectedSubmissionList.size;
  const narrow = useNarrowScreen();

  const replaceWithParams = (params: URLSearchParams) => {
    const paramsString = params.toString();
    replace(paramsString ? `${pathname}?${paramsString}` : pathname);
  };
  const resetSelection = () => setSelectedSubmissionList(new Set<string>());
  const handleMarkSelectedAsSpam = async (formData: FormData) => {
    await markSelectedAsSpam(formData);
    resetSelection();
  };
  const handleMarkSelectedAsHam = async (formData: FormData) => {
    await markSelectedAsHam(formData);
    resetSelection();
  };
  const handleSearch = (term?: string) => {
    replaceWithParams(
      searchSubmissionParams(new URLSearchParams(searchParams), term)
    );
    resetSelection();
  };
  const debouncedSearch = useDebouncedCallback(
    (term: string) => handleSearch(term),
    400
  );
  const handleClearFormFilters = () => {
    replaceWithParams(
      clearSubmissionFormFilters(new URLSearchParams(searchParams))
    );
    resetSelection();
  };
  const handleApplyFormFilters = (formIds: string[]) => {
    replaceWithParams(
      setSubmissionFormFilters(new URLSearchParams(searchParams), formIds)
    );
    resetSelection();
  };
  const handlePageChange = (requestedPage: number) => {
    replaceWithParams(
      paginateSubmissionParams(new URLSearchParams(searchParams), requestedPage)
    );
    resetSelection();
  };

  return (
    <div className="flex flex-col gap-5 app-bar:gap-3">
      <header className="flex flex-wrap items-center gap-x-7 gap-y-4 app-bar:gap-y-3">
        <SubmissionsHeading teamName={teamName} />
        <form
          className="relative min-w-0 max-w-[640px] flex-[1_1_320px] app-bar:max-w-none app-bar:flex-[1_1_100%]"
          id="submissions_search"
          role="search"
          action={(formData) =>
            handleSearch(formData.get('search')?.toString())
          }
        >
          <label className="sr-only" htmlFor="submissions-search-input">
            Search submissions
          </label>
          <Search
            aria-hidden="true"
            className="pointer-events-none absolute left-[18px] top-1/2 size-4 -translate-y-1/2 text-fd-slate"
          />
          <input
            className="h-[52px] w-full appearance-none rounded-full border border-[#d5dbe3] bg-white pl-[46px] pr-5 text-base text-fd-navy outline-none transition-shadow placeholder:text-[#6b7686] focus:border-fd-navy focus:ring-2 focus:ring-fd-coral/60 app-bar:h-[46px] app-rail:h-12"
            defaultValue={searchParams?.get('query')?.toString()}
            id="submissions-search-input"
            name="search"
            onChange={(event) => debouncedSearch(event.target.value)}
            placeholder={
              narrow
                ? 'Search submissions'
                : 'Search every sender, message and field value'
            }
            type="search"
          />
        </form>

        <div className="ml-auto hidden items-center gap-2 lg:flex">
          <PageCount
            floor={itemIndexFloor}
            ceiling={itemIndexCeiling}
            total={total}
          />
          <PageButtons
            canGoBack={itemIndexFloor > 1}
            canGoForward={itemIndexCeiling < total}
            onChange={(delta) => handlePageChange(currentPage + delta)}
          />
        </div>
      </header>

      <div className="flex flex-wrap items-center gap-x-4 gap-y-2.5">
        <FormFilterPicker
          forms={forms}
          key={selectedFormIds.join(':')}
          onApply={handleApplyFormFilters}
          onClear={handleClearFormFilters}
          selectedFormIds={selectedFormIds}
          summary={formFilterSummary}
        />

        <div
          aria-label="Bulk submission actions"
          className="ml-auto flex flex-wrap items-center gap-2"
          role="group"
        >
          <span
            aria-live="polite"
            className="font-geist-mono text-xs text-fd-slate"
          >
            {selectedCount > 0 ? `${selectedCount} selected` : null}
          </span>
          <button
            className={pillClass}
            disabled={selectedCount === 0}
            form="submissions_management"
            formAction={handleMarkSelectedAsHam}
            type="submit"
          >
            Approve
          </button>
          <button
            className={pillClass}
            disabled={selectedCount === 0}
            form="submissions_management"
            formAction={handleMarkSelectedAsSpam}
            type="submit"
          >
            Mark as junk
          </button>
        </div>

        {/* Tablet and an unfolded iPhone Duo keep the page controls here. */}
        <div className="hidden items-center gap-2 md:flex lg:hidden">
          <PageCount
            floor={itemIndexFloor}
            ceiling={itemIndexCeiling}
            total={total}
          />
          <PageButtons
            canGoBack={itemIndexFloor > 1}
            canGoForward={itemIndexCeiling < total}
            onChange={(delta) => handlePageChange(currentPage + delta)}
          />
        </div>
      </div>

      {/* On phones the page controls sit on their own row. */}
      <div className="flex items-center justify-between gap-2 md:hidden">
        <PageCount
          floor={itemIndexFloor}
          ceiling={itemIndexCeiling}
          total={total}
        />
        <PageButtons
          canGoBack={itemIndexFloor > 1}
          canGoForward={itemIndexCeiling < total}
          onChange={(delta) => handlePageChange(currentPage + delta)}
        />
      </div>
    </div>
  );
}

function PageCount({
  floor,
  ceiling,
  total,
}: {
  floor: number;
  ceiling: number;
  total: number;
}) {
  return (
    <span className="whitespace-nowrap font-geist-mono text-xs text-fd-slate">
      {floor}–{ceiling} of {total}
    </span>
  );
}

function PageButtons({
  canGoBack,
  canGoForward,
  onChange,
}: {
  canGoBack: boolean;
  canGoForward: boolean;
  onChange: (delta: number) => void;
}) {
  return (
    <span className="flex gap-2">
      <button
        aria-label="Previous page"
        className={iconPillClass}
        disabled={!canGoBack}
        onClick={() => onChange(-1)}
        type="button"
      >
        <ChevronLeft aria-hidden="true" />
      </button>
      <button
        aria-label="Next page"
        className={iconPillClass}
        disabled={!canGoForward}
        onClick={() => onChange(1)}
        type="button"
      >
        <ChevronRight aria-hidden="true" />
      </button>
    </span>
  );
}

const narrowQuery = '(max-width: 767.98px)';

// True on a phone, where the full search placeholder does not fit.
function useNarrowScreen() {
  return useSyncExternalStore(
    (onChange) => {
      const query = window.matchMedia(narrowQuery);
      query.addEventListener('change', onChange);
      return () => query.removeEventListener('change', onChange);
    },
    () => window.matchMedia(narrowQuery).matches,
    () => false
  );
}
