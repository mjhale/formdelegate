import type { Metadata } from 'next';
import type {
  BillingCountUsage,
  BillingStorageUsage,
  BillingUsage,
  BillingUsageStatus,
} from 'types/user';

import { cacheLife, cacheTag } from 'next/cache';
import { Suspense } from 'react';

import { plansCacheTag } from 'utils/cacheTags';
import { getProfileContext } from 'utils/profile';
import { serverApiHost } from 'utils/serverApiHost';

import AccountNav from '../../_components/accountNav';
import { type TagTone } from '../../_components/appStyles';
import {
  Card,
  CardDescription,
  CardHeader,
  CardTitle,
} from '../../_components/card';
import PageHeader, { Tag } from '../../_components/pageHeader';
import SettingRow from '../../_components/settingRow';
import { BillingSkeleton } from '../../_components/skeletons';
import PlanSubscribeButton from './planSubscribeButton';
import StripePortalButton from './stripePortalButton';

async function fetchPlans() {
  'use cache: private';
  cacheLife('hours');
  cacheTag(plansCacheTag);

  const { accessToken } = await getProfileContext();
  const res = await fetch(`${serverApiHost}/v1/plans`, {
    cache: 'no-store',
    headers: {
      Accept: 'application/json',
      Authorization: `Bearer ${accessToken}`,
    },
  });

  if (!res.ok) throw new Error('Unable to fetch plans.');
  const { data } = await res.json();
  return data;
}

async function fetchBillingUsage(
  accessToken: string,
  teamId: string
): Promise<BillingUsage> {
  const res = await fetch(`${serverApiHost}/v1/teams/${teamId}/billing/usage`, {
    cache: 'no-store',
    headers: {
      Accept: 'application/json',
      Authorization: `Bearer ${accessToken}`,
    },
  });

  if (!res.ok) throw new Error('Unable to fetch billing usage.');
  const { data } = await res.json();
  return data;
}

export default async function BillingPage() {
  return (
    <Suspense fallback={<BillingFallback />}>
      <BillingContent />
    </Suspense>
  );
}

async function BillingContent() {
  const { accessToken, profile, selectedTeam } = await getProfileContext();
  const [plans, billingUsage] = await Promise.all([
    fetchPlans(),
    fetchBillingUsage(accessToken, selectedTeam.id),
  ]);

  let currentSubscriptionPlanId = billingUsage.plan?.id;
  if (!currentSubscriptionPlanId) {
    currentSubscriptionPlanId = plans.find((plan) => plan.name === 'Free')?.id;
  }

  const sortedPlans = [...plans].sort((a, b) =>
    a.limit_submissions > b.limit_submissions ? 1 : -1
  );

  return (
    <>
      <PageHeader
        eyebrow="Account"
        title="Billing"
        description="Review your plan, usage and payment settings."
        actions={<StripePortalButton />}
      />

      <AccountNav />

      <Card className="mt-5">
        <CardHeader>
          <div>
            <CardTitle>Current plan</CardTitle>
            <CardDescription>
              {billingUsage.plan.name} plan · period ends{' '}
              {formatDate(billingUsage.period.ended_at)}
            </CardDescription>
          </div>
          <StatusTag status={overallStatus(billingUsage)} hideOk />
        </CardHeader>
        <SettingRow label="Plan" hint="Your current workspace subscription.">
          <strong className="text-base font-semibold">
            {billingUsage.plan.name}
          </strong>
        </SettingRow>
        <UsageRow
          label="Forms"
          hint={limitLabel(billingUsage.usage.forms)}
          used={`${billingUsage.usage.forms.used.toLocaleString()} used`}
          percent={countPercent(billingUsage.usage.forms)}
          status={billingUsage.usage.forms.status}
        />
        <UsageRow
          label="Monthly submissions"
          hint={limitLabel(billingUsage.usage.submissions)}
          used={`${billingUsage.usage.submissions.used.toLocaleString()} used`}
          percent={countPercent(billingUsage.usage.submissions)}
          status={billingUsage.usage.submissions.status}
        />
        <UsageRow
          label="Storage"
          hint={`${formatBytes(billingUsage.usage.storage.limit_bytes)} included`}
          used={`${formatBytes(billingUsage.usage.storage.used_bytes)} used`}
          percent={storagePercent(billingUsage.usage.storage)}
          status={billingUsage.usage.storage.status}
        />
      </Card>

      <Card className="mt-4">
        <CardHeader>
          <div>
            <CardTitle>Available plans</CardTitle>
            <CardDescription>
              Compare workspace limits and change plans when you need more room.
            </CardDescription>
          </div>
        </CardHeader>
        <ul className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,240px),1fr))] gap-3.5 p-5">
          {sortedPlans.map((plan) => {
            const current = plan.id === currentSubscriptionPlanId;

            return (
              <li
                key={plan.id}
                className={`flex flex-col rounded-[14px] p-5 ${
                  current
                    ? 'bg-fd-navy text-white'
                    : 'border border-fd-sand bg-white'
                }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <h3 className="text-[32px] font-semibold leading-none tracking-[-0.04em]">
                    {plan.name}
                  </h3>
                  {current ? <Tag tone="warning">current plan</Tag> : null}
                </div>
                <ul
                  className={`mt-4 space-y-1.5 ${current ? 'text-[#e8ecf2]' : 'text-[#3b4658]'}`}
                >
                  <li>
                    {plan.limit_forms === 0
                      ? 'Unlimited'
                      : plan.limit_forms.toLocaleString()}{' '}
                    forms
                  </li>
                  <li>
                    {plan.limit_submissions.toLocaleString()} submissions a
                    month
                  </li>
                  <li>{formatBytes(plan.limit_storage)} storage</li>
                </ul>
                {!current ? (
                  <div className="mt-auto pt-5">
                    <PlanSubscribeButton
                      currentSubscriptionPlanId={currentSubscriptionPlanId}
                      plan={plan}
                      user={profile.user}
                    />
                  </div>
                ) : null}
              </li>
            );
          })}
        </ul>
      </Card>
    </>
  );
}

function UsageRow({
  hint,
  label,
  percent,
  status,
  used,
}: {
  hint: string;
  label: string;
  percent: number;
  status: BillingUsageStatus;
  used: string;
}) {
  const alarming =
    status === 'warning' || status === 'over_limit' || status === 'blocked';

  return (
    <SettingRow label={label} hint={hint}>
      <div
        aria-hidden="true"
        className="h-2 min-w-[120px] flex-1 overflow-hidden rounded-full bg-fd-line"
      >
        <div
          className={`h-full ${alarming ? 'bg-brand' : 'bg-fd-navy'}`}
          style={{ width: `${percent}%` }}
        />
      </div>
      <span className="font-geist-mono text-[13px]">{used}</span>
      <StatusTag status={status} />
    </SettingRow>
  );
}

function countPercent(usage: BillingCountUsage) {
  return usage.limit ? Math.min((usage.used / usage.limit) * 100, 100) : 0;
}

function storagePercent(usage: BillingStorageUsage) {
  return usage.limit_bytes
    ? Math.min((usage.used_bytes / usage.limit_bytes) * 100, 100)
    : 0;
}

function StatusTag({
  hideOk = false,
  status,
}: {
  hideOk?: boolean;
  status: BillingUsageStatus;
}) {
  if (hideOk && status === 'ok') return null;

  const tone: Record<BillingUsageStatus, TagTone> = {
    unlimited: 'neutral',
    ok: 'success',
    warning: 'warning',
    over_limit: 'danger',
    blocked: 'danger',
  };

  return <Tag tone={tone[status]}>{statusLabel(status)}</Tag>;
}

function overallStatus(billingUsage: BillingUsage): BillingUsageStatus {
  const statuses = [
    billingUsage.usage.forms.status,
    billingUsage.usage.submissions.status,
    billingUsage.usage.storage.status,
  ];

  if (statuses.includes('blocked')) return 'blocked';
  if (statuses.includes('over_limit')) return 'over_limit';
  if (statuses.includes('warning')) return 'warning';
  return 'ok';
}

function limitLabel(usage: BillingCountUsage) {
  if (usage.status === 'unlimited') return 'Unlimited on this plan';
  return `${usage.limit.toLocaleString()} included`;
}

function statusLabel(status: BillingUsageStatus) {
  switch (status) {
    case 'blocked':
      return 'blocked';
    case 'over_limit':
      return 'over limit';
    case 'warning':
      return 'near limit';
    case 'unlimited':
      return 'unlimited';
    default:
      return 'within limit';
  }
}

function formatDate(value: string) {
  return new Intl.DateTimeFormat('en-US', { dateStyle: 'medium' }).format(
    new Date(value)
  );
}

function formatBytes(value: number) {
  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  let amount = value;
  let unitIndex = 0;

  while (amount >= 1000 && unitIndex < units.length - 1) {
    amount /= 1000;
    unitIndex += 1;
  }

  return `${amount.toLocaleString('en-US', {
    maximumFractionDigits: amount >= 10 || unitIndex === 0 ? 0 : 1,
  })} ${units[unitIndex]}`;
}

function BillingFallback() {
  return <BillingSkeleton />;
}

export const metadata: Metadata = {
  title: 'Manage Billing and Subscription Details - Form Delegate',
  description:
    'Manage your Form Delegate billing and subscription information.',
};
