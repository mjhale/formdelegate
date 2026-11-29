import type { Metadata } from 'next';

import Link from 'next/link';
import { Suspense } from 'react';

import {
  isInvitationAcceptanceDestination,
  safeRedirectPath,
} from 'utils/destination';

import {
  InvitationAccountSwitchLink,
  TeamInvitationAuthContext,
} from '_components/teamInvitationAuthContext';
import { textLinkClass } from '../../(site)/_components/formStyles';
import AuthCard, {
  authNoteClass,
  authTitleClass,
} from '../_components/authCard';
import LoginForm from './form';

export default function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ destination?: string }>;
}) {
  return (
    <Suspense fallback={<LoginPageFallback />}>
      <LoginPageContent searchParams={searchParams} />
    </Suspense>
  );
}

async function LoginPageContent({
  searchParams,
}: {
  searchParams: Promise<{ destination?: string }>;
}) {
  const { destination } = await searchParams;
  const safeDestination = safeRedirectPath(destination, '');
  const isInvitationLogin = isInvitationAcceptanceDestination(safeDestination);
  const signupHref = safeDestination
    ? `/signup?${new URLSearchParams({ destination: safeDestination }).toString()}`
    : '/signup';
  const resetHref = isInvitationLogin
    ? `/reset-password?${new URLSearchParams({ destination: safeDestination }).toString()}`
    : '/reset-password';

  return (
    <>
      <AuthCard>
        {isInvitationLogin ? (
          <TeamInvitationAuthContext action="login" className="mb-6" />
        ) : (
          <h1 className={authTitleClass}>Sign In</h1>
        )}
        <LoginForm
          destination={safeDestination}
          submitLabel={isInvitationLogin ? 'Sign in to accept' : 'Login'}
        />
        <p className="pt-5 text-right text-sm text-fd-slate">
          Forgot your password?{' '}
          <Link href={resetHref} className={textLinkClass}>
            Reset it
          </Link>
          {isInvitationLogin ? ', then return to this invitation.' : null}
        </p>
      </AuthCard>
      {isInvitationLogin ? (
        <div className="mt-6">
          <InvitationAccountSwitchLink
            href={signupHref}
            label="Need a Form Delegate account for this invitation?"
            linkText="Create one instead"
          />
        </div>
      ) : (
        <p className={authNoteClass}>
          Don't have an account?{' '}
          <Link href={signupHref} className={textLinkClass}>
            Sign up
          </Link>
        </p>
      )}
    </>
  );
}

function LoginPageFallback() {
  return (
    <AuthCard>
      <div className="mx-auto h-8 w-28 animate-pulse rounded-md bg-[#eef1f5]" />
      <div className="mt-6 h-52 animate-pulse rounded-[10px] bg-[#f4f6f9]" />
    </AuthCard>
  );
}

export const metadata: Metadata = {
  title: 'Log In - Form Delegate',
  description: 'Log in to the Form Delegate service and manage your forms.',
};
