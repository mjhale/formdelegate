import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import type Form from 'types/form';

import { Plus } from 'lucide-react';
import { cacheLife, cacheTag } from 'next/cache';
import Link from 'next/link';
import { Suspense } from 'react';

import { formsCacheTag } from 'utils/cacheTags';
import { getProfileContext } from 'utils/profile';
import { publicFormEndpoint } from 'utils/publicFormEndpoint';
import { serverApiHost } from 'utils/serverApiHost';

import { appTextLinkClass } from '../_components/appStyles';
import { ButtonLink } from '../_components/button';
import {
  Card,
  CardDescription,
  CardHeader,
  CardTitle,
} from '../_components/card';
import EmptyState from '../_components/emptyState';
import PageHeader, { Tag } from '../_components/pageHeader';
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

export default async function FormsPage() {
  return (
    <>
      <PageHeader
        eyebrow={<TeamEyebrow />}
        title="Forms"
        description="The endpoints that receive submissions from your websites."
        actions={
          <ButtonLink variant="primary" href="/forms/new">
            <Plus aria-hidden="true" />
            Create form
          </ButtonLink>
        }
      />

      <Suspense fallback={<FormsSkeleton />}>
        <FormsList />
      </Suspense>
    </>
  );
}

async function FormsList() {
  const forms = await fetchForms();
  const restrictedForms = forms.filter(
    (form) => form.submission_source_policy === 'restricted'
  ).length;
  const verifiedForms = forms.filter((form) => form.verified).length;

  return (
    <div className="mt-6 flex flex-wrap items-start gap-4">
      <Card id="form-endpoints" className="flex-[3_1_560px] scroll-mt-20">
        <CardHeader>
          <div>
            <CardTitle>Form endpoints</CardTitle>
            <CardDescription>
              Use an endpoint as the action of your website’s form.
            </CardDescription>
          </div>
          <p className="font-geist-mono text-xs text-[#3b4658]">
            {forms.length.toLocaleString()}{' '}
            {forms.length === 1 ? 'form' : 'forms'}
          </p>
        </CardHeader>

        {forms.length > 0 ? (
          forms.map((form) => (
            <div
              className="flex flex-wrap items-center gap-x-6 gap-y-3 px-5 py-[18px] [&+&]:border-t [&+&]:border-fd-line"
              key={form.id}
            >
              <div className="min-w-0 flex-[1_1_200px]">
                <Link
                  href={`/forms/${form.id}`}
                  className="-my-2.5 inline-flex min-h-11 items-center break-words text-[17px] font-semibold tracking-[-0.01em] no-underline hover:text-brand focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
                >
                  {form.name}
                </Link>
                <p className="mt-1 flex flex-wrap gap-x-2.5 gap-y-1 text-[13px] text-fd-slate">
                  <span>Created {formatDate(form.inserted_at)}</span>
                  <span className="tabular-nums">
                    {form.submission_count.toLocaleString()} submissions
                  </span>
                </p>
                <p className="mt-2 flex flex-wrap gap-1.5">
                  {form.verified ? (
                    <Tag tone="success">verified</Tag>
                  ) : (
                    <Tag tone="warning">pending verification</Tag>
                  )}
                  <Tag>
                    {form.submission_source_policy === 'restricted'
                      ? 'approved websites only'
                      : 'any website'}
                  </Tag>
                </p>
              </div>
              <div className="flex min-h-11 min-w-0 flex-[2_1_320px] items-center gap-2 rounded-[10px] border border-fd-line bg-[#fafbfc] pl-3.5 pr-1.5">
                <code
                  className="min-w-0 flex-1 truncate font-geist-mono text-xs text-[#3b4658]"
                  title={publicFormEndpoint(form.id)}
                >
                  {publicFormEndpoint(form.id)}
                </code>
                <CopyToClipboardButton
                  form={{ id: form.id, name: form.name }}
                />
              </div>
              <div className="flex gap-2">
                <ButtonLink
                  href={`/forms/${form.id}/edit`}
                  aria-label={`Edit ${form.name}`}
                >
                  Edit
                </ButtonLink>
                <ButtonLink href={`/submissions?form[]=${form.id}`}>
                  View submissions
                </ButtonLink>
              </div>
            </div>
          ))
        ) : (
          <EmptyState
            title="Create your first form"
            description="Add an endpoint and connect it to your website to start receiving submissions."
            href="/forms/new"
            action="Create form"
          />
        )}
      </Card>

      <Card className="flex-[1_1_280px]">
        <CardHeader>
          <CardTitle>Protection overview</CardTitle>
        </CardHeader>
        <ProtectionMeter
          label="Verified endpoints"
          description="Forms that have completed endpoint verification."
          count={verifiedForms}
          total={forms.length}
          barClassName="bg-fd-navy"
        />
        <ProtectionMeter
          label="Restricted source policies"
          description="Forms limited to approved browser hostnames."
          count={restrictedForms}
          total={forms.length}
          barClassName="bg-brand"
        >
          <a href="#form-endpoints" className={`${appTextLinkClass} mt-1.5`}>
            Review forms
          </a>
        </ProtectionMeter>
      </Card>
    </div>
  );
}

function ProtectionMeter({
  barClassName,
  children,
  count,
  description,
  label,
  total,
}: {
  barClassName: string;
  children?: ReactNode;
  count: number;
  description: string;
  label: string;
  total: number;
}) {
  const percent = total ? Math.round((count / total) * 100) : 0;

  return (
    <div className="px-5 py-[18px] [&+&]:border-t [&+&]:border-fd-line">
      <p className="flex justify-between gap-3 font-semibold">
        {label}
        <span className="font-geist-mono text-[13px] font-normal">
          {count} of {total}
        </span>
      </p>
      <p className="mb-2.5 mt-0.5 text-[13px] text-fd-slate">{description}</p>
      <div
        role="meter"
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={total}
        aria-valuenow={count}
        className="h-2 overflow-hidden rounded-full bg-fd-line"
      >
        <div
          className={`h-full ${barClassName}`}
          style={{ width: `${percent}%` }}
        />
      </div>
      {children}
    </div>
  );
}

function formatDate(value: string) {
  return new Intl.DateTimeFormat('en-US', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(new Date(value));
}

export const metadata: Metadata = {
  title: 'Forms - Form Delegate',
  description: 'View your Form Delegate forms.',
};
