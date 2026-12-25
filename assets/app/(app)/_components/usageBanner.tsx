import type { BillingUsage } from 'types/user';

import Link from 'next/link';

import { getProfileContext } from 'utils/profile';
import { serverApiHost } from 'utils/serverApiHost';

import { appTextLinkClass } from './appStyles';
import { usageBannerMessage } from './usageBannerMessage';

// Shown once a team nears or passes what its plan includes, so nobody learns
// about a limit from a rejected submission.
export default async function UsageBanner({
  className = '',
}: {
  className?: string;
}) {
  const { accessToken, selectedTeam } = await getProfileContext();

  let usage: BillingUsage['usage'];
  try {
    const res = await fetch(
      `${serverApiHost}/v1/teams/${selectedTeam.id}/billing/usage`,
      {
        cache: 'no-store',
        headers: {
          Accept: 'application/json',
          Authorization: `Bearer ${accessToken}`,
        },
      }
    );
    if (!res.ok) return null;
    usage = (await res.json()).data.usage;
  } catch {
    // The banner is advisory; a usage lookup failure must not break the page.
    return null;
  }

  const message = usageBannerMessage(usage);
  if (!message) return null;

  return (
    <section
      role="status"
      className={`flex flex-wrap items-center justify-between gap-x-4 rounded-[14px] border border-[#f3c9b4] bg-[#fff6f2] px-4 py-1 text-fd-navy ${className}`}
    >
      <p className="py-2">{message}</p>
      <Link
        href="/account/billing"
        className={`${appTextLinkClass} text-sm`}
        prefetch={false}
      >
        Review usage
      </Link>
    </section>
  );
}
