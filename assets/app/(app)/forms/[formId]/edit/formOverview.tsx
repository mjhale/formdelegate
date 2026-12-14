import type Form from 'types/form';
import type Submission from 'types/submission';

import Link from 'next/link';
import { Suspense } from 'react';

import { getProfileContext } from 'utils/profile';
import { serverApiHost } from 'utils/serverApiHost';

import LocalTime from '../../../submissions/localTime';
import { messageParts } from '../../../submissions/messageParts';
import { protectionNotes } from '../../protection';

const dateOptions = {
  month: 'short',
  day: 'numeric',
  year: 'numeric',
} as const;

// What the form has received, above its settings: a line of numbers and the
// newest submissions in its inbox.
export default function FormOverview({ form }: { form: Form }) {
  const warnings = protectionNotes(form).filter((note) => note.warning);
  return (
    <section aria-label="Form activity" className="mb-6">
      <p className="flex flex-wrap gap-x-2 gap-y-1 text-[13px] text-fd-slate">
        <span>
          <strong className="font-semibold tabular-nums text-fd-navy">
            {form.submission_count.toLocaleString()}
          </strong>{' '}
          {form.submission_count === 1 ? 'submission' : 'submissions'}
        </span>
        <span>
          · Created{' '}
          <LocalTime dateTime={form.inserted_at} options={dateOptions} />
        </span>
        <span>
          · Updated{' '}
          <LocalTime dateTime={form.updated_at} options={dateOptions} />
        </span>
      </p>
      {warnings.length > 0 && (
        <p className="mt-3 rounded-lg border border-[#f3c9b4] bg-[#fff6f2] px-3.5 py-2.5 text-[13px]">
          {warnings.map((note) => note.label).join('. ')}. You can change this
          in the settings below.
        </p>
      )}
      <Suspense fallback={null}>
        <LatestSubmissions formId={form.id} />
      </Suspense>
    </section>
  );
}

async function LatestSubmissions({ formId }: { formId: string }) {
  const { accessToken, selectedTeam } = await getProfileContext();
  const params = new URLSearchParams({ view: 'inbox', page_size: '3' });
  params.append('form[]', formId);
  let latest: Submission[] = [];
  try {
    const response = await fetch(
      `${serverApiHost}/v1/teams/${selectedTeam.id}/submissions?${params}`,
      {
        cache: 'no-store',
        headers: {
          Accept: 'application/json',
          Authorization: `Bearer ${accessToken}`,
        },
      }
    );
    if (response.ok) latest = (await response.json()).data ?? [];
  } catch {
    // The settings below still work without the latest submissions.
  }
  if (latest.length === 0) return null;
  return (
    <>
      <h2 className="mt-5 text-[13px] font-medium text-fd-slate">
        Latest submissions
      </h2>
      <ul className="mt-1 divide-y divide-fd-line border-y border-fd-line">
        {latest.slice(0, 3).map((submission) => {
          const { sender, body, extra } = messageParts(submission);
          const preview =
            body || extra.map(([key, value]) => `${key}: ${value}`).join(' · ');
          return (
            <li key={submission.id}>
              <Link
                href={`/submissions/${selectedTeam.id}/${submission.id}`}
                className="flex min-h-11 items-baseline gap-3 py-2.5 hover:bg-[#fafaf9]"
              >
                <span
                  className={`w-[30%] max-w-48 shrink-0 truncate ${submission.read === false ? 'font-semibold' : ''}`}
                >
                  {sender}
                </span>
                <span className="min-w-0 flex-1 truncate text-[13px] text-fd-slate">
                  {preview}
                </span>
                <LocalTime
                  dateTime={submission.inserted_at}
                  options={{ month: 'short', day: 'numeric' }}
                  className="shrink-0 text-xs tabular-nums text-fd-slate"
                />
              </Link>
            </li>
          );
        })}
      </ul>
    </>
  );
}
