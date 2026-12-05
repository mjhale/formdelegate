import type { Metadata } from 'next';
import type Form from 'types/form';

import { cacheLife, cacheTag } from 'next/cache';
import Link from 'next/link';
import { Suspense } from 'react';

import { formCacheTag, formsCacheTag } from 'utils/cacheTags';
import { getProfileContext } from 'utils/profile';
import { publicFormEndpoint } from 'utils/publicFormEndpoint';
import { serverApiHost } from 'utils/serverApiHost';

import { Tile, palette } from '../../../(site)/_components/tiles';
import {
  appTextLinkClass,
  monoLabelClass,
  monoTypeClass,
} from '../../_components/appStyles';
import { ButtonLink } from '../../_components/button';
import { Card, CardHeader, CardTitle } from '../../_components/card';
import PageHeader, { Tag } from '../../_components/pageHeader';
import { FormDetailsSkeleton } from '../../_components/skeletons';
import CopyToClipboardButton from '../copyToClipboardButton';

export default function ShowFormPage({
  params,
}: {
  params: Promise<{ formId: string }>;
}) {
  return (
    <>
      <Suspense fallback={<FormDetailsSkeleton />}>
        <FormDetails params={params} />
      </Suspense>
    </>
  );
}

async function FormDetails({
  params,
}: {
  params: Promise<{ formId: string }>;
}) {
  const { formId } = await params;
  const form = await fetchForm(formId);

  const restricted = form.submission_source_policy === 'restricted';
  const hosts = form.hosts ?? [];
  const editHref = `/forms/${form.id}/edit`;
  const submissionsHref = `/submissions?form[]=${form.id}`;

  return (
    <>
      <PageHeader
        back={{ href: '/forms', label: 'Forms' }}
        eyebrow="Form overview"
        title={form.name}
        description="Your endpoint, verification status and submission access at a glance."
        actions={
          <>
            <ButtonLink href={editHref}>Edit form</ButtonLink>
            <ButtonLink variant="primary" href={submissionsHref}>
              View submissions
            </ButtonLink>
          </>
        }
      />

      <section
        aria-labelledby="endpoint-heading"
        className="mt-6 flex flex-wrap overflow-hidden rounded-[18px] bg-fd-navy text-fd-cream"
      >
        <div className="min-w-0 flex-[999_1_420px] px-[26px] py-6 max-sm:px-5">
          <h2
            id="endpoint-heading"
            className={`${monoTypeClass} text-xs tracking-[0.08em] text-[#b9c5d8]`}
          >
            Form endpoint
          </h2>
          <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-3">
            <code className="min-w-0 flex-[1_1_320px] font-geist-mono text-lg [overflow-wrap:anywhere]">
              {publicFormEndpoint(form.id)}
            </code>
            <CopyToClipboardButton
              appearance="cream"
              form={{ id: form.id, name: form.name }}
            />
          </div>
          <p className="mt-3 text-[#b9c5d8]">
            Use this URL as the action of your website’s form.
          </p>
        </div>
        <svg
          aria-hidden="true"
          viewBox="0 0 232 116"
          className="h-[116px] max-w-[232px] flex-[1_0_232px] self-end"
        >
          <Tile
            tile={{ bg: palette.peach, shape: 'br', fill: palette.brick }}
            size={116}
          />
          <Tile
            tile={{
              col: 1,
              bg: palette.flame,
              shape: 'dot',
              fill: palette.cream,
            }}
            size={116}
          />
        </svg>
      </section>

      <dl className="mt-4 grid grid-cols-1 gap-3.5 sm:grid-cols-3">
        {[
          ['Submissions received', form.submission_count.toLocaleString()],
          ['Created', formatDate(form.inserted_at)],
          ['Last updated', formatDate(form.updated_at)],
        ].map(([label, value]) => (
          <div
            key={label}
            className="rounded-[18px] border border-fd-sand px-5 py-4"
          >
            <dt className={monoLabelClass}>{label}</dt>
            <dd className="mt-2.5 text-[26px] font-semibold tracking-[-0.03em] tabular-nums">
              {value}
            </dd>
          </div>
        ))}
      </dl>

      <div className="mt-4 flex flex-wrap items-start gap-4">
        <Card
          aria-labelledby="verification-heading"
          className="flex-[1_1_320px]"
        >
          <CardHeader>
            <CardTitle id="verification-heading">Verification</CardTitle>
            {form.verified ? (
              <Tag tone="success">verified</Tag>
            ) : (
              <Tag tone="warning">pending verification</Tag>
            )}
          </CardHeader>
          <div className="px-5 py-[18px]">
            <p className="text-[#3b4658]">
              {form.verified
                ? 'This endpoint is verified and accepts submissions. New submissions appear in your inbox as they arrive.'
                : 'This endpoint has not completed verification yet. Review its configuration for the current setup.'}
            </p>
            {!form.verified && (
              <Link href={editHref} className={appTextLinkClass}>
                Review configuration
              </Link>
            )}
          </div>
        </Card>

        <Card aria-labelledby="source-heading" className="flex-[1_1_320px]">
          <CardHeader>
            <CardTitle id="source-heading">Website access</CardTitle>
            <Tag>{restricted ? 'approved websites only' : 'any website'}</Tag>
          </CardHeader>
          <div className="px-5 py-[18px]">
            <p className="text-[#3b4658]">
              {restricted
                ? 'Browser submissions are accepted from these hosts.'
                : 'This endpoint accepts submissions from any website.'}
            </p>
            {hosts.length > 0 && (
              <>
                {!restricted && (
                  <h3 className={`${monoLabelClass} mt-4`}>
                    Saved hosts · inactive
                  </h3>
                )}
                <ul className="mt-2 divide-y divide-fd-line">
                  {hosts.map((host) => (
                    <li
                      key={host}
                      className="break-all py-2.5 font-geist-mono text-[13px]"
                    >
                      {host}
                    </li>
                  ))}
                </ul>
                <p className="mt-1 text-[13px] text-fd-slate">
                  {restricted
                    ? 'Wildcard rules match subdomains, not the apex domain.'
                    : 'Saved host rules only apply when website restrictions are enabled.'}
                </p>
              </>
            )}
            {restricted && hosts.length === 0 && (
              <p className="mt-3 rounded-[10px] border border-[#f3c9b4] bg-[#fff6f2] p-3 text-sm">
                No allowed hosts are configured. Add a website in form settings.
              </p>
            )}
            <Link href={editHref} className={`${appTextLinkClass} mt-1.5`}>
              Change allowed websites
            </Link>
          </div>
        </Card>
      </div>
    </>
  );
}

function formatDate(value: string) {
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? 'Not available'
    : new Intl.DateTimeFormat('en-US', {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
      }).format(date);
}

async function fetchForm(formId: string): Promise<Form> {
  'use cache: private';
  cacheLife({ stale: 60 * 5 });

  const { accessToken, selectedTeam } = await getProfileContext();
  cacheTag(
    formsCacheTag(selectedTeam.id),
    formCacheTag(selectedTeam.id, formId)
  );

  const res = await fetch(
    `${serverApiHost}/v1/teams/${selectedTeam.id}/forms/${formId}`,
    {
      cache: 'no-store',
      headers: {
        Accept: 'application/json',
        Authorization: `Bearer ${accessToken}`,
      },
    }
  );

  if (!res.ok) {
    throw new Error('Unable to fetch form.');
  }

  const { data } = await res.json();

  return data;
}

export const metadata: Metadata = {
  title: 'Form Details - Form Delegate',
  description: 'View details and stats on your form.',
};
