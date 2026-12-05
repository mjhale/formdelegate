import type Submission from 'types/submission';

import { notFound } from 'next/navigation';
import { Suspense } from 'react';
import { z } from 'zod';

import { getProfileContext } from 'utils/profile';
import { serverApiHost } from 'utils/serverApiHost';

import { pillClass } from '../../../_components/appStyles';
import PageHeader from '../../../_components/pageHeader';
import { SubmissionsSkeleton } from '../../../_components/skeletons';
import { SubmissionDetailsView } from '../../submission';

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

  const email =
    typeof submission.data?.email === 'string'
      ? submission.data.email
      : submission.sender?.includes('@')
        ? submission.sender
        : undefined;

  return (
    <section>
      <PageHeader
        actions={
          email && (
            <a className={pillClass} href={`mailto:${email}`}>
              Reply in your mail app
            </a>
          )
        }
        back={{ href: '/submissions', label: 'Submissions' }}
        description={email && email !== submission.sender ? email : undefined}
        eyebrow={submission.form.name}
        title={submission.sender || 'Anonymous'}
      />

      <SubmissionDetailsView id="submission-details" submission={submission} />
    </section>
  );
}
