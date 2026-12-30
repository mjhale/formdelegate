import type { BillingUsage, BillingUsageStatus } from 'types/user';

type Resource = 'submissions' | 'storage';

const severity: Record<BillingUsageStatus, number> = {
  unlimited: 0,
  ok: 0,
  warning: 1,
  over_limit: 2,
  blocked: 3,
};

export function usageBannerMessage(
  usage: BillingUsage['usage']
): string | null {
  const resources: Resource[] = ['submissions', 'storage'];
  const worst = resources.reduce((current, resource) =>
    severity[usage[resource].status] > severity[usage[current].status]
      ? resource
      : current
  );

  switch (usage[worst].status) {
    case 'blocked':
      return worst === 'storage'
        ? 'Your team has reached the most storage its plan accepts. New submissions with file uploads are being rejected.'
        : 'Your team has reached the most submissions its plan accepts this billing period. New submissions are being rejected.';
    case 'over_limit':
      return `Your team is over the ${worst} included in its plan. Submissions are still accepted for now.`;
    case 'warning':
      return `Your team has used more than 80% of the ${worst} included in its plan.`;
    default:
      return null;
  }
}
