import type Submission from 'types/submission';

import { notFound } from 'next/navigation';
import { Suspense } from 'react';
import { z } from 'zod';

import { getProfileContext } from 'utils/profile';
import { serverApiHost } from 'utils/serverApiHost';

import { isHeld, isSpam } from '../../moderationDetails';
import {
  viewLabels,
  setSubmissionView,
  submissionsHref,
} from '../../filterParams';
import PageHeader from '../../../_components/pageHeader';
import { SubmissionSkeleton } from '../../../_components/skeletons';
import SubmissionPermalink from '../../submissionPermalink';

type Params = Promise<{ teamId: string; submissionId: string }>;

export default function SubmissionPage({ params }: { params: Params }) {
  return (
    <Suspense fallback={<SubmissionSkeleton />}>
      <SubmissionDetails params={params} />
    </Suspense>
  );
}

async function SubmissionDetails({ params }: { params: Params }) {
  const { teamId, submissionId } = await params;
  if (
    !z.uuid().safeParse(teamId).success ||
    !z.uuid().safeParse(submissionId).success
  ) {
    notFound();
  }

  const { accessToken, profile } = await getProfileContext();
  if (!profile.memberships.some(({ team }) => team.id === teamId)) {
    notFound();
  }

  const response = await fetch(
    `${serverApiHost}/v1/teams/${teamId}/submissions/${submissionId}`,
    {
      cache: 'no-store',
      headers: {
        Accept: 'application/json',
        Authorization: `Bearer ${accessToken}`,
      },
    }
  );
  if ([403, 404].includes(response.status)) {
    notFound();
  }
  if (!response.ok) throw new Error('Unable to load submission.');
  const { data: submission }: { data: Submission } = await response.json();

  const view = isSpam(submission)
    ? 'spam'
    : isHeld(submission)
      ? 'review'
      : 'inbox';
  return (
    <section className="mx-auto max-w-3xl">
      <PageHeader
        back={{
          href: submissionsHref(setSubmissionView(new URLSearchParams(), view)),
          label: viewLabels[view],
        }}
        title={submission.form.name}
      />
      <SubmissionPermalink
        key={`${teamId}-${profile.user.id}-${submission.id}-${view}`}
        teamId={teamId}
        submission={submission}
        view={view}
        currentUserId={profile.user.id}
      />
    </section>
  );
}
