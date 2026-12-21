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

import EmailVerificationWarning from '../_components/emailVerificationWarning';
import FormMark from '../_components/formMark';
import { ButtonLink } from '../_components/button';

import EmptyState from '../_components/emptyState';
import { Tag } from '../_components/pageHeader';
import { FormsSkeleton } from '../_components/skeletons';
import CopyToClipboardButton from './copyToClipboardButton';
import { formOpeningTag } from './connectionInstructions';
import { protectionNotes } from './protection';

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

function FirstSubmission({
  form,
  verified,
}: {
  form: Form;
  verified: boolean;
}) {
  const html = formOpeningTag(form.id);
  return (
    <details className="mt-3">
      <summary className="cursor-pointer py-3 font-medium text-brand">
        Connect your website
      </summary>
      <p className="leading-relaxed text-fd-slate">
        Add the action and method below to your opening form tag. Keep your
        existing fields and give each a name.
      </p>
      <div className="mt-3 rounded-xl bg-fd-navy p-4 text-fd-cream">
        <code className="block select-all break-all font-mono text-xs">
          {html}
        </code>
        <div className="mt-3">
          <CopyToClipboardButton
            form={{ id: form.id, name: form.name }}
            kind="html"
            appearance="cream"
          />
        </div>
      </div>
      <p className="mt-3 leading-relaxed text-fd-slate">
        {verified
          ? 'Submit a test on your website, then open this form’s inbox.'
          : 'Verify your email before sending a test from your website.'}
      </p>
    </details>
  );
}

export default function FormsPage() {
  return (
    <Suspense fallback={<FormsSkeleton />}>
      <FormsList />
    </Suspense>
  );
}

async function FormsList() {
  const [{ profile }, forms] = await Promise.all([
    getProfileContext(),
    fetchForms(),
  ]);
  return (
    <div className="mx-auto max-w-[1080px]">
      <header className="mb-8 flex items-center justify-between gap-3">
        <h1 className="font-display text-4xl font-medium tracking-tight">
          Forms
        </h1>
        {forms.length > 0 && (
          <ButtonLink variant="primary" href="/forms/new">
            <Plus aria-hidden="true" />
            Create form
          </ButtonLink>
        )}
      </header>
      {!profile.user.confirmed_at && (
        <EmailVerificationWarning className="mb-6" />
      )}
      {forms.length === 0 ? (
        <EmptyState
          title="Create your first form"
          description="Add an endpoint and connect it to your website to start receiving submissions."
          href="/forms/new"
          action="Create form"
        />
      ) : (
        <ul className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,340px),1fr))] gap-6">
          {forms.map((form, i) => (
            <li
              key={form.id}
              className="flex min-w-0 flex-col rounded-[18px] border border-fd-sand bg-white p-6 sm:p-7"
            >
              <h2 className="text-xl font-semibold">
                <Link
                  className="inline-flex min-h-11 max-w-full items-center gap-3 hover:underline"
                  href={`/forms/${form.id}/edit`}
                >
                  <FormMark index={i} />
                  <span className="[overflow-wrap:anywhere]">{form.name}</span>
                </Link>
              </h2>
              <p className="mt-4 text-3xl font-semibold tabular-nums">
                {form.submission_count.toLocaleString()}
              </p>
              <p className="text-fd-slate">
                {form.submission_count === 1 ? 'submission' : 'submissions'}
              </p>
              <div className="mt-6 flex items-center gap-2 rounded-xl bg-[#f5f6f8] py-1 pl-4 pr-2">
                <code
                  className="min-w-0 flex-1 truncate font-mono text-xs"
                  title={publicFormEndpoint(form.id)}
                >
                  {publicFormEndpoint(form.id)}
                </code>
                <CopyToClipboardButton
                  form={{ id: form.id, name: form.name }}
                />
              </div>
              <div className="mt-3">
                <CopyToClipboardButton
                  form={{ id: form.id, name: form.name }}
                  kind="ai"
                  appearance="outline"
                />
                {form.submission_count === 0 && (
                  <p className="mt-2 text-sm text-fd-slate">
                    Paste into Codex or another coding assistant to connect your
                    form.
                  </p>
                )}
              </div>
              {form.submission_count === 0 && (
                <FirstSubmission
                  form={form}
                  verified={!!profile.user.confirmed_at}
                />
              )}
              <p className="mt-4 flex flex-wrap gap-2">
                {protectionNotes(form).map(({ label, warning }) => (
                  <Tag key={label} tone={warning ? 'warning' : 'neutral'}>
                    {label}
                  </Tag>
                ))}
              </p>
              <div className="mt-auto flex flex-wrap gap-2.5 pt-7">
                <ButtonLink
                  aria-label={`Open inbox for ${form.name}`}
                  href={`/submissions?form[]=${form.id}`}
                >
                  Open inbox
                </ButtonLink>
                <ButtonLink
                  href={`/forms/${form.id}/edit`}
                  aria-label={`Settings for ${form.name}`}
                >
                  Settings
                </ButtonLink>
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
