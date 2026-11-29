import type { Metadata } from 'next';

import Link from 'next/link';
import { Suspense } from 'react';

import {
  isInvitationAcceptanceDestination,
  safeRedirectPath,
} from 'utils/destination';

import { textLinkClass } from '../../(site)/_components/formStyles';
import AuthCard, { authNoteClass } from '../_components/authCard';
import ResetPassword from './resetPassword';
import ResetRequest from './resetRequest';

export default function ResetPasswordPage({
  searchParams,
}: {
  searchParams: Promise<{ destination?: string; token?: string }>;
}) {
  return (
    <Suspense fallback={<ResetPasswordFallback />}>
      <ResetPasswordContent searchParams={searchParams} />
    </Suspense>
  );
}

async function ResetPasswordContent({
  searchParams,
}: {
  searchParams: Promise<{ destination?: string; token?: string }>;
}) {
  const { destination, token } = await searchParams;
  const safeDestination = safeRedirectPath(destination, '');
  const isInvitationReset = isInvitationAcceptanceDestination(safeDestination);
  const signupHref = isInvitationReset
    ? `/signup?${new URLSearchParams({ destination: safeDestination }).toString()}`
    : '/signup';

  return (
    <>
      <AuthCard>
        {token ? (
          <ResetPassword token={token} />
        ) : (
          <ResetRequest isInvitationReset={isInvitationReset} />
        )}
      </AuthCard>
      <p className={authNoteClass}>
        Don't have an account?{' '}
        <Link href={signupHref} className={textLinkClass}>
          Sign up
        </Link>
      </p>
    </>
  );
}

function ResetPasswordFallback() {
  return (
    <AuthCard>
      <div className="h-56 animate-pulse rounded-[10px] bg-[#f4f6f9]" />
    </AuthCard>
  );
}

export const metadata: Metadata = {
  title: 'Reset Password - Form Delegate',
  description:
    'Forgot your password? Reset it or contact support for additional help.',
};
