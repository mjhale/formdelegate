import type { Metadata } from 'next';
import type Form from 'types/form';

import { Plus } from 'lucide-react';
import { cacheLife, cacheTag } from 'next/cache';
import Link from 'next/link';
import { Suspense } from 'react';

import { formsCacheTag } from 'utils/cacheTags';
import { getProfileContext } from 'utils/profile';
import { publicFormEndpoint } from 'utils/publicFormEndpoint';
import { serverApiHost } from 'utils/serverApiHost';

import AsyncPanelErrorBoundary from '../_components/asyncPanelErrorBoundary';
import EmailVerificationWarning from '../_components/emailVerificationWarning';
import FormMark from '../_components/formMark';
import { ButtonLink } from '../_components/button';

import EmptyState from '../_components/emptyState';
import { Tag } from '../_components/pageHeader';
import { FormsSkeleton } from '../_components/skeletons';
import TeamEyebrow from '../_components/teamEyebrow';
import CopyToClipboardButton from './copyToClipboardButton';

async function fetchForms(): Promise<Form[]> {
  'use cache: private';
  cacheLife({ stale: 60 * 5 });

  const { accessToken, selectedTeam } = await getProfileContext();
  cacheTag(formsCacheTag(selectedTeam.id));

  const res = await fetch(
    `${serverApiHost}/v1/teams/${selectedTeam.id}/forms`,
    {
      cache: 'no-store',
      headers: {
        Accept: 'application/json',
        Authorization: `Bearer ${accessToken}`,
      },
    }
  );

  if (!res.ok) throw new Error('Unable to fetch forms.');

  const { data } = await res.json();
  return data;
}

export default function FormsPage() {
  return (
    <>
      <AsyncPanelErrorBoundary title="Unable to check email verification.">
        <Suspense fallback={null}>
          <div className="mx-auto max-w-[1080px]">
            <EmailVerificationWarning className="mb-6" />
          </div>
        </Suspense>
      </AsyncPanelErrorBoundary>
      <Suspense fallback={<FormsSkeleton />}>
        <FormsList />
      </Suspense>
    </>
  );
}

async function FormsList() {
  const forms = await fetchForms();
  return (
    <div className="mx-auto max-w-[1080px]">
      <header className="mb-6 flex items-center justify-between gap-3">
        <div>
          <p className="text-xs font-medium uppercase tracking-widest text-fd-slate">
            <TeamEyebrow />
          </p>
          <h1 className="mt-1 font-display text-4xl font-medium tracking-tight">
            Forms
          </h1>
        </div>
        {forms.length > 0 && (
          <ButtonLink variant="primary" href="/forms/new">
            <Plus aria-hidden="true" />
            Create form
          </ButtonLink>
        )}
      </header>
      {forms.length === 0 ? (
        <EmptyState
          title="Create your first form"
          description="Add an endpoint and connect it to your website to start receiving submissions."
          href="/forms/new"
          action="Create form"
        />
      ) : (
        <ul className="divide-y divide-fd-line border-y border-fd-line">
          {forms.map((form, i) => (
            <li
              key={form.id}
              className="flex flex-wrap items-center gap-x-6 gap-y-3 py-5"
            >
              <div className="min-w-0 flex-[1_1_260px]">
                <Link
                  className="inline-flex min-h-11 max-w-full items-center gap-2.5 text-lg font-semibold hover:underline"
                  href={`/forms/${form.id}/edit`}
                >
                  <FormMark index={i} />
                  <span className="[overflow-wrap:anywhere]">{form.name}</span>
                </Link>
                <p className="flex flex-wrap items-center gap-2 text-xs text-fd-slate">
                  <Tag tone={form.verified ? 'success' : 'warning'}>
                    {form.verified ? 'Verified' : 'Pending verification'}
                  </Tag>
                  {form.submission_count.toLocaleString()}{' '}
                  {form.submission_count === 1 ? 'submission' : 'submissions'}
                </p>
              </div>
              <div className="min-w-0 flex-[2_1_380px]">
                <div className="flex items-center gap-2 rounded-lg bg-[#f5f6f8] px-3 py-1">
                  <code className="min-w-0 flex-1 font-mono text-xs [overflow-wrap:anywhere]">
                    {publicFormEndpoint(form.id)}
                  </code>
                  <CopyToClipboardButton
                    form={{ id: form.id, name: form.name }}
                  />
                </div>
                <div className="flex flex-wrap gap-5 text-[13px] font-medium [&>a]:inline-flex [&>a]:min-h-11 [&>a]:items-center [&>a:hover]:underline">
                  <Link
                    href={`/forms/${form.id}/edit`}
                    aria-label={`Edit ${form.name}`}
                  >
                    Settings
                  </Link>
                  <Link href={`/forms/${form.id}`}>Overview</Link>
                  <Link href={`/submissions?form[]=${form.id}`}>
                    Open inbox
                  </Link>
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export const metadata: Metadata = {
  title: 'Forms - Form Delegate',
  description: 'View your Form Delegate forms.',
};
