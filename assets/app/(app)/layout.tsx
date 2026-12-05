import type { Metadata } from 'next';

import Link from 'next/link';
import { Suspense } from 'react';

import { getProfileContext } from 'utils/profile';

import { fontVariables } from '../(site)/_components/fonts';
import { initials } from './_components/appStyles';
import MobileMenu from './_components/mobileMenu';
import NavBar, { sidebarClass } from './_components/navbar';
import { TileBand } from './_components/tileBand';

const footerLinkClass =
  'inline-flex min-h-11 items-center hover:text-fd-navy hover:underline';

export default function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div
      className={`${fontVariables} min-h-screen bg-white font-geist text-sm leading-[1.45] text-fd-navy`}
    >
      <Suspense fallback={<NavBarFallback />}>
        <AuthenticatedNavBar />
      </Suspense>

      {/* Content is centred in the space beside the sidebar, up to 1,360px. */}
      <div className="flex min-h-screen min-w-0 flex-col lg:pl-[240px] app-bar:pt-14 app-rail:pl-[72px]">
        <main className="mx-auto w-full min-w-0 max-w-[1360px] flex-1 px-[clamp(16px,3vw,40px)] pb-10 pt-7 app-bar:pt-4">
          {children}
        </main>

        <footer className="mx-auto flex w-full max-w-[1360px] flex-wrap gap-x-5 px-[clamp(16px,3vw,40px)] pb-4 text-xs text-fd-slate">
          <a
            href="https://github.com/mjhale/formdelegate"
            className={footerLinkClass}
            target="_blank"
            rel="noopener"
          >
            GitHub
          </a>
          <Link href="/privacy" className={footerLinkClass} prefetch={false}>
            Privacy Policy
          </Link>
          <Link href="/tos" className={footerLinkClass} prefetch={false}>
            Terms of Service
          </Link>
          <Link href="/contact" className={footerLinkClass} prefetch={false}>
            Contact
          </Link>
        </footer>

        {/* Phones close each page with the marketing site's band of tiles. */}
        <div
          aria-hidden="true"
          className="hidden overflow-hidden app-bar:block"
        >
          <TileBand size={64} />
        </div>
      </div>
    </div>
  );
}

async function AuthenticatedNavBar() {
  const { profile, selectedTeam } = await getProfileContext();
  const teams = profile.memberships.map((membership, index) => ({
    id: membership.team.id,
    name: membership.team.name || `Team ${index + 1}`,
  }));
  const planName = selectedTeam.subscriptions?.[0]?.plan?.name || 'Free';
  const name = profile.user.name || profile.user.email;

  return (
    <>
      <NavBar
        email={profile.user.email}
        name={name}
        selectedTeamId={selectedTeam.id}
        teams={teams}
        workspaceSubtitle={`${planName} workspace`}
      />
      <MobileMenu avatar={initials(name)} />
    </>
  );
}

function NavBarFallback() {
  return (
    <>
      <div aria-hidden="true" className={sidebarClass} />
      <div
        aria-hidden="true"
        className="fixed inset-x-0 top-0 z-30 hidden h-14 bg-fd-navy app-bar:block"
      />
    </>
  );
}

export const metadata: Metadata = {
  title: 'Form Delegate',
  description:
    'Form Delegate is a simple and secure form management solution for surveys, registrations, feedback, and more. No server code required.',
};
