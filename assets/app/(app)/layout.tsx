import type { Metadata } from 'next';

import Link from 'next/link';
import { Suspense } from 'react';

import { getProfileContext } from 'utils/profile';

import { displayFontVariable } from '../(site)/_components/displayFont';
import { initials } from './_components/appStyles';
import MobileMenu from './_components/mobileMenu';
import NavBar, { sidebarClass } from './_components/navbar';
import { PageHeaderSkeleton } from './_components/skeletons';
import UsageBanner from './_components/usageBanner';
import WorkspaceContent from './_components/workspaceContent';
import { DetailViewProvider } from './submissions/detailView';
import { getFormNames, getViewCounts } from './submissions/mailbox';

const footerLinkClass =
  'inline-flex min-h-11 items-center hover:text-fd-navy hover:underline';

export default function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div
      className={`${displayFontVariable} min-h-screen bg-white font-sans text-sm text-fd-navy`}
    >
      <DetailViewProvider>
        <Suspense fallback={<NavBarFallback />}>
          <AuthenticatedNavBar />
        </Suspense>

        <div className="flex min-h-screen min-w-0 flex-col min-[56rem]:pl-[clamp(196px,18vw,232px)] app-bar:pt-14">
          <Suspense
            fallback={
              <div className="p-6">
                <PageHeaderSkeleton />
              </div>
            }
          >
            <WorkspaceContent
              notice={
                <Suspense fallback={null}>
                  <UsageBanner className="mx-auto mb-6 max-w-[1080px]" />
                </Suspense>
              }
              footer={
                <footer className="mx-auto w-full max-w-[1360px] px-[clamp(16px,3vw,40px)] pb-4 text-xs text-fd-slate">
                  {/* In the same 1080px column as every page above it. */}
                  <div className="mx-auto flex max-w-[1080px] flex-wrap gap-x-5">
                    <a
                      href="https://github.com/mjhale/formdelegate"
                      className={footerLinkClass}
                      target="_blank"
                      rel="noopener"
                    >
                      GitHub
                    </a>
                    <Link
                      href="/privacy"
                      className={footerLinkClass}
                      prefetch={false}
                    >
                      Privacy Policy
                    </Link>
                    <Link
                      href="/tos"
                      className={footerLinkClass}
                      prefetch={false}
                    >
                      Terms of Service
                    </Link>
                    <Link
                      href="/contact"
                      className={footerLinkClass}
                      prefetch={false}
                    >
                      Contact
                    </Link>
                  </div>
                </footer>
              }
            >
              {children}
            </WorkspaceContent>
          </Suspense>
        </div>
      </DetailViewProvider>
    </div>
  );
}

async function AuthenticatedNavBar() {
  const { profile, selectedTeam } = await getProfileContext();
  const [forms, counts] = await Promise.all([getFormNames(), getViewCounts()]);
  const teams = profile.memberships.map((membership, index) => ({
    id: membership.team.id,
    name: membership.team.name || `Team ${index + 1}`,
  }));
  const planName = selectedTeam.subscriptions?.[0]?.plan?.name || 'Free';
  const name = profile.user.name || profile.user.email;

  return (
    <>
      <NavBar
        forms={forms ?? []}
        counts={counts}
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
