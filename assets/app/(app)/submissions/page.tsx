import type { SubmissionsSearchParams } from './filterParams';
import type { Metadata } from 'next';
import type { ProfileContext } from 'utils/profile';

import { redirect } from 'next/navigation';
import Link from 'next/link';
import { Suspense } from 'react';

import {
  buildSubmissionApiSearchParams,
  parseSubmissionFormIds,
} from './filterParams';
import { formFilterSummary } from './formFilterSummary';
import {
  INVALID_FORM_FILTER,
  numericPaginationHeader,
  submissionApiErrorType,
  submissionFilterRecoveryHref,
} from './submissionResponse';
import { getFormNames, getReviewCount } from './mailbox';
import { getProfileContext } from 'utils/profile';
import { serverApiHost } from 'utils/serverApiHost';

import { textLinkClass } from '../../(site)/_components/formStyles';
import { SubmissionsSkeleton } from '../_components/skeletons';

import Submissions from './submissions';

async function fetchSubmissions(
  profileContext: ProfileContext,
  page: number,
  query: string,
  formIds: string[],
  review: boolean
) {
  const { accessToken, selectedTeam } = profileContext;
  const params = buildSubmissionApiSearchParams({
    page,
    query,
    formIds,
    review,
  });
  const res = await fetch(
    `${serverApiHost}/v1/teams/${selectedTeam.id}/submissions?${params.toString()}`,
    {
      cache: 'no-store',
      headers: {
        Accept: 'application/json',
        Authorization: `Bearer ${accessToken}`,
      },
    }
  );
  const payload = await res.json();
  if (!res.ok) {
    const errorType = submissionApiErrorType(payload);
    if (res.status === 400 && errorType === INVALID_FORM_FILTER)
      return { errorType } as const;
    throw new Error(`Unable to load submissions (HTTP ${res.status})`);
  }
  const limit = numericPaginationHeader(res.headers.get('per-page'));
  const total = numericPaginationHeader(res.headers.get('total'));

  const { data } = payload;
  return { data, pagination: { limit, total } };
}

export default function SubmissionsPage({
  searchParams,
}: {
  searchParams?: Promise<SubmissionsSearchParams>;
}) {
  return (
    <Suspense fallback={<SubmissionsSkeleton />}>
      <SubmissionsContent searchParams={searchParams} />
    </Suspense>
  );
}

async function SubmissionsContent({
  searchParams,
}: {
  searchParams?: Promise<SubmissionsSearchParams>;
}) {
  const resolvedSearchParams = await searchParams;
  const query = resolvedSearchParams?.query || '';
  const page = Number(resolvedSearchParams?.page);
  const currentPage = Number.isSafeInteger(page) && page > 0 ? page : 1;
  const review = resolvedSearchParams?.review === 'true';
  const selectedForms = parseSubmissionFormIds(resolvedSearchParams);
  const profileContext = await getProfileContext();
  const [result, forms, reviewCount] = await Promise.all([
    fetchSubmissions(profileContext, currentPage, query, selectedForms, review),
    getFormNames(),
    getReviewCount(),
  ]);
  if ('errorType' in result) {
    return (
      <>
        <h1 className="font-display text-3xl font-semibold">Inbox</h1>
        <div className="mt-6 rounded-xl border border-[#f6d6ca] bg-[#fff6f2] p-4">
          <p>The form filter in this URL is invalid.</p>
          <Link
            className={`mt-2 inline-block ${textLinkClass}`}
            href={submissionFilterRecoveryHref(query)}
          >
            View all submissions
          </Link>
        </div>
      </>
    );
  }
  // Reviewing the last item on a page can remove that page.
  const { limit, total } = result.pagination;
  if (!result.data.length && currentPage > 1 && limit > 0) {
    const lastPage = Math.max(1, Math.ceil(total / limit));
    if (lastPage < currentPage) {
      const params = buildSubmissionApiSearchParams({
        page: lastPage,
        query,
        formIds: selectedForms,
        review,
      });
      redirect(`/submissions?${params}`);
    }
  }
  return (
    <Submissions
      key={JSON.stringify([
        profileContext.selectedTeam.id,
        review,
        selectedForms,
      ])}
      teamId={profileContext.selectedTeam.id}
      reviewCount={reviewCount}
      currentPage={currentPage}
      review={review}
      positionOffset={(currentPage - 1) * result.pagination.limit}
      repliesEnabled={process.env.FORMDELEGATE_ENABLE_INBOX_REPLIES === 'true'}
      submissions={result.data}
      pagination={result.pagination}
      formFilterSummary={formFilterSummary(selectedForms, forms)}
      forms={forms}
    />
  );
}

export const metadata: Metadata = {
  title: 'Inbox - Form Delegate',
  description: 'View and manage your form submissions.',
};
