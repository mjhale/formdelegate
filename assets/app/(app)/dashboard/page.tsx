import type { SpamActivityDay } from './spamAnalysis';
import type { Metadata } from 'next';

import { MailWarning, Plus } from 'lucide-react';
import { cookies } from 'next/headers';
import Link from 'next/link';
import { connection } from 'next/server';
import { Suspense } from 'react';

import { fetchSignedInProfile, getProfileContext } from 'utils/profile';
import { serverApiHost } from 'utils/serverApiHost';

import {
  appTextLinkClass,
  monoLabelClass,
  monoTypeClass,
} from '../_components/appStyles';
import AsyncPanelErrorBoundary from '../_components/asyncPanelErrorBoundary';
import { ButtonLink } from '../_components/button';
import {
  Card,
  CardDescription,
  CardHeader,
  CardTitle,
} from '../_components/card';
import PageHeader, { Tag } from '../_components/pageHeader';
import { DashboardSkeleton } from '../_components/skeletons';
import TeamEyebrow from '../_components/teamEyebrow';
import SpamAnalysis from './spamAnalysis';
import SubmissionActivity from './submissionActivity';

type ActivityDay = SpamActivityDay;

async function getDashboardData() {
  const { accessToken, selectedTeam } = await getProfileContext();
  const headers = {
    Accept: 'application/json',
    Authorization: `Bearer ${accessToken}`,
  };

  const [activityResponse, formsResponse] = await Promise.all([
    fetch(
      `${serverApiHost}/v1/teams/${selectedTeam.id}/submissions/recent_activity`,
      { cache: 'no-store', headers }
    ),
    fetch(`${serverApiHost}/v1/teams/${selectedTeam.id}/forms`, {
      cache: 'no-store',
      headers,
    }),
  ]);

  if (!activityResponse.ok) {
    throw new Error('Unable to load submission activity.');
  }

  const activityPayload = await activityResponse.json();
  const formsPayload = formsResponse.ok
    ? await formsResponse.json()
    : { data: [] };

  return {
    activity: (activityPayload.data || []) as ActivityDay[],
    formCount:
      formsResponse.ok && Array.isArray(formsPayload.data)
        ? formsPayload.data.length
        : null,
  };
}

export default async function DashboardPage() {
  return (
    <>
      <PageHeader
        eyebrow={<TeamEyebrow />}
        title="Dashboard"
        description="Incoming submissions, your forms and what has changed."
        actions={
          <ButtonLink variant="primary" href="/forms/new">
            <Plus aria-hidden="true" />
            Create form
          </ButtonLink>
        }
      />

      <AsyncPanelErrorBoundary title="Unable to check email verification.">
        <Suspense fallback={null}>
          <EmailVerificationWarning />
        </Suspense>
      </AsyncPanelErrorBoundary>

      <AsyncPanelErrorBoundary title="Unable to load dashboard activity.">
        <Suspense fallback={<DashboardFallback />}>
          <DashboardContent />
        </Suspense>
      </AsyncPanelErrorBoundary>
    </>
  );
}

async function EmailVerificationWarning() {
  const cookieStore = await cookies();
  const accessToken = cookieStore.get('access_token')?.value;
  const userId = cookieStore.get('user_id')?.value;

  // Bypass the private profile cache so confirmation is reflected on reload.
  const { user } = await fetchSignedInProfile(accessToken, userId);

  if (user.confirmed_at) return null;

  return (
    <section
      aria-labelledby="email-verification-heading"
      className="mt-6 flex items-start gap-3 rounded-[14px] border border-[#f3c9b4] bg-[#fff6f2] p-4 text-fd-navy"
      role="status"
    >
      <MailWarning
        aria-hidden="true"
        className="mt-0.5 size-5 shrink-0 text-brand"
      />
      <div className="min-w-0">
        <h2
          id="email-verification-heading"
          className="text-[15px] font-semibold"
        >
          Please verify your email address
        </h2>
        <p className="mt-1 text-sm leading-6 text-[#3b4658]">
          You can create and configure forms, but form submissions will not be
          accepted until you verify your email address. Check your inbox for the
          confirmation link.
        </p>
        <Link
          href="/user-confirmation/request"
          className={`${appTextLinkClass} text-sm`}
        >
          Request a new verification email
        </Link>
      </div>
    </section>
  );
}

async function DashboardContent() {
  await connection();
  const { activity, formCount } = await getDashboardData();
  const recentActivity = activity.slice(-30);
  const totalSubmissions = sumSubmissions(activity.slice(-240));
  const recentSubmissions = sumSubmissions(recentActivity);
  const latestSubmissionDay = [...activity]
    .reverse()
    .find((day) => Number(day.submission_count) > 0)?.day;

  return (
    <>
      <div className="mt-6 grid grid-cols-1 gap-3.5 sm:grid-cols-2 xl:grid-cols-4">
        <Metric
          featured
          label="Submissions · 240 days"
          note={`${recentSubmissions.toLocaleString()} in the last 30 days`}
          value={totalSubmissions.toLocaleString()}
        />
        <Metric
          label="Submissions · 30 days"
          note="Across the last 30 days"
          value={recentSubmissions.toLocaleString()}
        />
        <Metric
          label="Forms"
          note={
            formCount === null
              ? 'Form count unavailable'
              : 'Available in this workspace'
          }
          value={formCount === null ? '—' : formCount.toLocaleString()}
        />
        <Metric
          label="Last submission"
          note={
            latestSubmissionDay
              ? formatDate(latestSubmissionDay)
              : 'No submissions yet'
          }
          value={
            latestSubmissionDay ? relativeDayLabel(latestSubmissionDay) : '—'
          }
        />
      </div>

      {/* Side by side, the two cards stretch to the same height. */}
      <div className="mt-4 flex flex-wrap gap-4">
        <SubmissionActivity
          activity={activity}
          className="flex min-w-0 flex-[3_1_520px] flex-col"
        />
        <SpamAnalysis
          activity={activity}
          className="flex min-w-0 flex-[1_1_300px] flex-col"
        />
      </div>

      <Card className="mt-4">
        <CardHeader>
          <div>
            <CardTitle>Product updates</CardTitle>
            <CardDescription>What’s changed in Form Delegate.</CardDescription>
          </div>
        </CardHeader>
        <ul className="divide-y divide-fd-line">
          {productUpdates.map((update) => (
            <li
              key={update.title}
              className="flex flex-wrap gap-x-5 gap-y-2 px-5 py-[18px]"
            >
              <Tag tone="success" className="w-[50px] self-start text-center">
                added
              </Tag>
              <div className="min-w-0 flex-[1_1_320px]">
                <h3 className="text-[15px] font-semibold">{update.title}</h3>
                <p className="mt-1 max-w-[640px] text-fd-slate">
                  {update.description}
                </p>
                <Link href={update.href} className={appTextLinkClass}>
                  {update.action}
                </Link>
              </div>
            </li>
          ))}
        </ul>
      </Card>
    </>
  );
}

const productUpdates = [
  {
    title: 'Self-service billing management',
    description:
      'Added a dedicated Billing page to review your plan and usage, with access to the billing portal for subscription management.',
    href: '/account/billing',
    action: 'View billing settings',
  },
  {
    title: 'Per-form website restrictions',
    description:
      'Forms can now limit browser submissions to approved hostnames, including wildcard subdomains. Configure allowed websites in the form editor.',
    href: '/forms',
    action: 'View form settings',
  },
];

function Metric({
  featured = false,
  label,
  note,
  value,
}: {
  featured?: boolean;
  label: string;
  note: string;
  value: string;
}) {
  return (
    <article
      className={`relative min-h-[124px] overflow-hidden rounded-[18px] px-5 py-[18px] ${
        featured ? 'bg-fd-peach' : 'border border-fd-sand bg-white'
      }`}
    >
      {featured && (
        <svg
          aria-hidden="true"
          viewBox="0 0 84 84"
          className="absolute right-0 top-0 size-[84px]"
        >
          <path d="M0 0H84V84A84 84 0 0 1 0 0Z" className="fill-fd-navy" />
        </svg>
      )}
      <h2
        className={`relative ${featured ? `${monoTypeClass} text-[11px] tracking-[0.08em] text-[#3b4658]` : monoLabelClass}`}
      >
        {label}
      </h2>
      <p className="relative mt-3 text-[40px] font-semibold leading-none tracking-[-0.04em]">
        {value}
      </p>
      <p className="relative mt-2 text-[13px] text-[#3b4658]">{note}</p>
    </article>
  );
}

function DashboardFallback() {
  return <DashboardSkeleton />;
}

function sumSubmissions(activity: ActivityDay[]) {
  return activity.reduce(
    (total, day) => total + Math.max(0, Number(day.submission_count) || 0),
    0
  );
}

function relativeDayLabel(dateKey: string) {
  const date = parseDateKey(dateKey);
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const difference = Math.max(
    0,
    Math.round((today.getTime() - date.getTime()) / 86_400_000)
  );

  if (difference === 0) return 'Today';
  if (difference === 1) return '1d';
  return `${difference}d`;
}

function formatDate(dateKey: string) {
  return new Intl.DateTimeFormat('en-US', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(parseDateKey(dateKey));
}

function parseDateKey(dateKey: string) {
  const [year, month, day] = dateKey.split('-').map(Number);
  return new Date(year, month - 1, day);
}

export const metadata: Metadata = {
  title: 'Account Dashboard - Form Delegate',
  description: 'An overview of your Form Delegate account and service status.',
};
