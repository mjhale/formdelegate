import type Submission from 'types/submission';

import { notFound } from 'next/navigation';
import { Suspense } from 'react';
import { z } from 'zod';

import { getProfileContext } from 'utils/profile';
import { serverApiHost } from 'utils/serverApiHost';

import Link from 'next/link';

import { SubmissionsSkeleton } from '../../../_components/skeletons';
import { ExpandedSubmissionView } from '../../submission';

type Params = Promise<{ teamId: string; submissionId: string }>;

export default function SubmissionPage({ params }: { params: Params }) {
  return (
    <Suspense fallback={<SubmissionsSkeleton />}>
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

  return (
    <section>
      <Link className="text-sm text-brand-deep underline" href="/submissions">
        Back to submissions
      </Link>

      <h1 className="my-4 text-2xl font-semibold">{submission.form.name}</h1>

      <ExpandedSubmissionView id="submission-details" submission={submission} />
    </section>
  );
}
