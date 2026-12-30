import type { SubmissionsSearchParams } from './filterParams';
import type { Metadata } from 'next';
import type { ProfileContext } from 'utils/profile';

import { notFound, redirect } from 'next/navigation';
import Link from 'next/link';
import { Suspense } from 'react';

import {
  buildSubmissionApiSearchParams,
  paginateSubmissionParams,
  parseSubmissionFormIds,
  parseSubmissionView,
  setSubmissionView,
  submissionsHref,
} from './filterParams';
import { formFilterSummary } from './formFilterSummary';
import {
  INVALID_FORM_FILTER,
  numericPaginationHeader,
  submissionApiErrorType,
  submissionFilterRecoveryHref,
} from './submissionResponse';
import { getFormNames, getViewCounts } from './mailbox';
import { getProfileContext } from 'utils/profile';
import { serverApiHost } from 'utils/serverApiHost';

import { textLinkClass } from '../../(site)/_components/formStyles';
import { selectTeam } from '../actions';
import { Button } from '../_components/button';
import { SubmissionsSkeleton } from '../_components/skeletons';
import UsageBanner from '../_components/usageBanner';

import Submissions from './submissions';

async function fetchSubmissions(
  profileContext: ProfileContext,
  params: URLSearchParams
) {
  const { accessToken, selectedTeam } = profileContext;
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
  const view = parseSubmissionView(resolvedSearchParams);
  const selectedForms = parseSubmissionFormIds(resolvedSearchParams);
  const params = buildSubmissionApiSearchParams({
    page: currentPage,
    query,
    formIds: selectedForms,
    view,
    delivery: resolvedSearchParams?.delivery,
  });
  const failedOnly = params.has('delivery');
  const profileContext = await getProfileContext();
  // An alert can name a different workspace. Confirm before switching so
  // the sidebar, results and their actions all refer to the same team.
  const alertTeam = failedOnly && resolvedSearchParams?.teamId;
  if (alertTeam && alertTeam !== profileContext.selectedTeam.id) {
    const membership = profileContext.profile.memberships.find(
      ({ team }) => team.id === alertTeam
    );
    if (!membership) notFound();
    return (
      <section className="mx-auto max-w-lg px-5 py-10">
        <h1 className="font-display text-3xl font-semibold">
          Failed deliveries
        </h1>
        <p className="my-4 [overflow-wrap:anywhere]">
          Switch to {membership.team.name} to view this alert.
        </p>
        <form action={selectTeam} className="flex flex-wrap items-center gap-4">
          <input type="hidden" name="team_id" value={membership.team.id} />
          <Button variant="primary" type="submit">
            Switch workspace
          </Button>
          <Link className={textLinkClass} href="/submissions">
            Stay in this inbox
          </Link>
        </form>
      </section>
    );
  }
  const [result, forms, counts] = await Promise.all([
    fetchSubmissions(profileContext, params),
    getFormNames(),
    getViewCounts(),
  ]);
  if ('errorType' in result) {
    return (
      <div className="mx-auto max-w-[1080px] px-[clamp(16px,3vw,40px)] py-7">
        <h1 className="font-display text-3xl font-semibold">Inbox</h1>
        <div className="mt-6 rounded-xl border border-[#f6d6ca] bg-[#fff6f2] p-4">
          <p>The form filter in this URL is invalid.</p>
          <Link
            className={`mt-2 inline-block ${textLinkClass}`}
            href={submissionFilterRecoveryHref(query)}
          >
            Open inbox
          </Link>
        </div>
      </div>
    );
  }
  // Reviewing the last item on a page can remove that page.
  const { limit, total } = result.pagination;
  if (!result.data.length && currentPage > 1 && limit > 0) {
    const lastPage = Math.max(1, Math.ceil(total / limit));
    if (lastPage < currentPage) {
      if (alertTeam) params.set('teamId', alertTeam);
      redirect(
        submissionsHref(
          paginateSubmissionParams(setSubmissionView(params, view), lastPage)
        )
      );
    }
  }
  return (
    <Submissions
      key={JSON.stringify([
        profileContext.selectedTeam.id,
        profileContext.profile.user.id,
        view,
        selectedForms,
        failedOnly,
      ])}
      notice={
        <Suspense fallback={null}>
          <UsageBanner className="mb-4 max-md:mx-3 max-md:mt-3" />
        </Suspense>
      }
      unverified={!profileContext.profile.user.confirmed_at}
      teamId={profileContext.selectedTeam.id}
      reviewCount={counts?.review}
      unreadCount={counts?.unread}
      currentPage={currentPage}
      currentUserId={profileContext.profile.user.id}
      view={view}
      failedOnly={failedOnly}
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
