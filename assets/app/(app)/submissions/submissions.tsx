'use client';

import type { FormFilterMetadata } from './formFilterSummary';
import type SubmissionType from 'types/submission';

import { useRouter, useSearchParams } from 'next/navigation';
import { useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';

import {
  deleteSelected,
  markRead,
  markSelectedAsHam,
  markSelectedAsSpam,
  retryDelivery,
} from './actions';
import {
  submissionsHref,
  paginateSubmissionParams,
  type SubmissionView,
} from './filterParams';
import CheckSubmissions from './checkSubmissions';
import InboxReader from './inboxReader';
import { useDeliveryRetry } from './delivery';
import EmailVerificationWarning from '../_components/emailVerificationWarning';
import Toolbar from './toolbar';

export default function Submissions({
  notice,
  unverified,
  teamId,
  positionOffset,
  submissions,
  pagination,
  formFilterSummary,
  forms,
  repliesEnabled,
  view,
  failedOnly,
  reviewCount,
  unreadCount,
  currentPage,
  currentUserId,
}: {
  notice?: React.ReactNode;
  unverified: boolean;
  teamId: string;
  positionOffset: number;
  submissions: SubmissionType[];
  pagination: { limit: number; total: number };
  formFilterSummary?: string;
  forms?: FormFilterMetadata[];
  repliesEnabled: boolean;
  view: SubmissionView;
  failedOnly: boolean;
  reviewCount?: number;
  unreadCount?: number;
  currentPage: number;
  currentUserId: number;
}) {
  const params = useSearchParams();
  const router = useRouter();
  const retry = useDeliveryRetry(
    view === 'inbox' ? retryDelivery.bind(null, teamId) : undefined,
    failedOnly ? { teamId, currentUserId } : undefined
  );
  const [selection, setSelection] = useState<Set<string> | null>(null);
  const [readerPage, setReaderPage] = useState<{
    page: number;
    last: boolean;
  } | null>(null);
  const selected = new Set(
    submissions.filter((s) => selection?.has(s.id)).map((s) => s.id)
  );
  const allSelected =
    submissions.length > 0 && selected.size === submissions.length;
  const { total, limit } = pagination;
  const pageChange = (delta: number, read = false) => {
    const page = currentPage + delta;
    setSelection(null);
    setReaderPage(read ? { page, last: delta < 0 } : null);
    router.replace(
      submissionsHref(
        paginateSubmissionParams(new URLSearchParams(params), page)
      ),
      { scroll: false }
    );
  };
  const paging = limit > 0 && total > limit;
  const formIds = params.getAll('form[]');
  const firstForm =
    view === 'inbox' && !params.get('query') && formIds.length === 1
      ? forms?.find(
          (form) => form.id === formIds[0] && form.submission_count === 0
        )
      : undefined;
  const filtered = Boolean(
    failedOnly || params.get('query') || formFilterSummary
  );
  return (
    <InboxReader
      key={currentPage}
      initialMessage={
        readerPage?.page === currentPage
          ? readerPage.last
            ? 'last'
            : 'first'
          : undefined
      }
      onPage={paging ? pageChange : undefined}
      toolbar={
        <>
          <Toolbar
            teamId={teamId}
            view={view}
            failedOnly={failedOnly}
            reviewCount={reviewCount}
            unreadCount={unreadCount}
            forms={forms}
            summary={formFilterSummary}
            onSelection={setSelection}
          />
          {notice}
          {unverified && (
            <EmailVerificationWarning className="mb-4 max-md:mx-3 max-md:mt-3" />
          )}
        </>
      }
      pagination={
        paging && (
          <div className="ml-auto flex items-center justify-between text-xs tabular-nums text-fd-slate">
            <button
              type="button"
              className="grid size-11 shrink-0 place-items-center disabled:opacity-30"
              aria-label="Previous page"
              disabled={currentPage === 1}
              onClick={() => pageChange(-1)}
            >
              <ChevronLeft size={16} />
            </button>
            {positionOffset + 1}–{positionOffset + submissions.length} of{' '}
            {total}
            <button
              type="button"
              className="grid size-11 shrink-0 place-items-center disabled:opacity-30"
              aria-label="Next page"
              disabled={positionOffset + submissions.length >= total}
              onClick={() => pageChange(1)}
            >
              <ChevronRight size={16} />
            </button>
          </div>
        )
      }
      forms={forms}
      filtered={filtered}
      firstForm={firstForm}
      unverified={unverified}
      checkSubmissions={<CheckSubmissions />}
      query={params.get('query') ?? undefined}
      currentUserId={currentUserId}
      view={view}
      repliesEnabled={repliesEnabled}
      positionOffset={positionOffset}
      onApprove={markSelectedAsHam.bind(null, teamId)}
      onSpam={markSelectedAsSpam.bind(null, teamId)}
      onDelete={deleteSelected.bind(null, teamId, null)}
      onRead={view === 'inbox' ? markRead.bind(null, teamId) : undefined}
      retry={retry}
      total={total}
      submissions={submissions}
      selecting={selection !== null}
      selected={selected}
      onSelection={setSelection}
      allSelected={allSelected}
      toggleAll={() =>
        setSelection(new Set(allSelected ? [] : submissions.map((s) => s.id)))
      }
    />
  );
}
