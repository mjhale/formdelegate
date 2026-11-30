import type { Metadata } from 'next';

import { cookies } from 'next/headers';
import { Suspense } from 'react';

import { invitationAcceptancePath, safeRedirectPath } from 'utils/destination';

import {
  InvitationAuthActions,
  TeamInvitationAuthContext,
} from '_components/teamInvitationAuthContext';
import AuthCard, { authTitleClass } from '../../_components/authCard';
import AcceptInvitationForm from './acceptInvitationForm';

export default function AcceptTeamInvitationPage({
  searchParams,
}: {
  searchParams: Promise<{ token?: string }>;
}) {
  return (
    <>
      <Suspense fallback={<InvitationFallback />}>
        <InvitationContent searchParams={searchParams} />
      </Suspense>
    </>
  );
}

async function InvitationContent({
  searchParams,
}: {
  searchParams: Promise<{ token?: string }>;
}) {
  const { token } = await searchParams;
  const cookieStore = await cookies();
  const isSignedIn =
    Boolean(cookieStore.get('access_token')?.value) &&
    Boolean(cookieStore.get('user_id')?.value);

  const destination = token
    ? safeRedirectPath(invitationAcceptancePath(token), '')
    : '';

  return (
    <AuthCard>
      {!token ? (
        <>
          <h1 className={authTitleClass}>Team Invitation</h1>
          <p className="text-center text-[15px] text-fd-slate">
            Invitation link is missing.
          </p>
        </>
      ) : isSignedIn ? (
        <>
          <h1 className={authTitleClass}>Team Invitation</h1>
          <AcceptInvitationForm token={token} />
        </>
      ) : (
        <SignedOutInvitation destination={destination} />
      )}
    </AuthCard>
  );
}

function InvitationFallback() {
  return (
    <div className="h-52 animate-pulse rounded-[18px] border border-fd-sand bg-white/90" />
  );
}

function SignedOutInvitation({ destination }: { destination: string }) {
  const destinationParams = new URLSearchParams({ destination }).toString();

  return (
    <div className="space-y-5">
      <TeamInvitationAuthContext action="accept" />
      <InvitationAuthActions
        loginHref={`/login?${destinationParams}`}
        signupHref={`/signup?${destinationParams}`}
      />
    </div>
  );
}

export const metadata: Metadata = {
  title: 'Accept Team Invitation - Form Delegate',
  description: 'Accept a Form Delegate team invitation.',
};
