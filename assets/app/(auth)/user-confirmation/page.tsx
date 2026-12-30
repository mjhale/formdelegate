import { serverApiHost } from 'utils/serverApiHost';
import type { Metadata } from 'next';

import { cookies } from 'next/headers';
import Link from 'next/link';
import { Suspense } from 'react';

import {
  primaryButtonClass,
  textLinkClass,
} from '../../(site)/_components/formStyles';
import AuthCard from '../_components/authCard';

async function verifyConfirmationToken(token: string) {
  const accessToken = (await cookies()).get('access_token')?.value;

  try {
    const res = await fetch(
      `${serverApiHost}/v1/users/confirm?token=${token}`,
      {
        cache: 'no-store',
        headers: {
          Accept: 'application/json',
          Authorization: `Bearer ${accessToken}`,
        },
      }
    );

    const data = await res.json();

    if (!res.ok) {
      if (data?.error?.type === 'INVALID_OR_EXPIRED_TOKEN') {
        return {
          message: (
            <>
              Your confirmation link is no longer valid. Please request a{' '}
              <Link href="/user-confirmation/request" className={textLinkClass}>
                new confirmation link
              </Link>
              .
            </>
          ),
        };
      } else {
        return {
          message: (
            <>
              Error: Unable to verify your confirmation link. Please request a{' '}
              <Link href="/user-confirmation/request" className={textLinkClass}>
                new confirmation link
              </Link>
              .
            </>
          ),
        };
      }
    }

    return {
      message: (
        <>
          <p>You've confirmed your account!</p>
          <Link
            className={primaryButtonClass + ' mt-5'}
            href="/submissions"
            prefetch={false}
          >
            Continue to inbox
          </Link>
        </>
      ),
    };
  } catch (e) {
    return {
      message: (
        <>
          <p>
            Unable to confirm account. Please request a{' '}
            <Link href="/user-confirmation/request" className={textLinkClass}>
              new confirmation link
            </Link>{' '}
            or{' '}
            <Link href="/support" className={textLinkClass}>
              contact support
            </Link>{' '}
            if the issue persists.
          </p>
        </>
      ),
    };
  }
}

export default function UserConfirmationPage({
  searchParams,
}: {
  searchParams: Promise<{ token?: string }>;
}) {
  return (
    <>
      <Suspense fallback={<ConfirmationFallback />}>
        <ConfirmationContent searchParams={searchParams} />
      </Suspense>
    </>
  );
}

async function ConfirmationContent({
  searchParams,
}: {
  searchParams: Promise<{ token?: string }>;
}) {
  const { token } = await searchParams;

  if (!token) {
    return (
      <AuthCard className="text-center text-base">
        Please check your email for a verification request.
      </AuthCard>
    );
  }

  const confirmation = await verifyConfirmationToken(token);

  return (
    <AuthCard className="text-center text-base">
      {!!confirmation?.message && confirmation.message}
    </AuthCard>
  );
}

function ConfirmationFallback() {
  return (
    <div className="h-24 animate-pulse rounded-[18px] border border-fd-sand bg-white/90" />
  );
}

export const metadata: Metadata = {
  title: 'Account Confirmation - Form Delegate',
  description: 'Confirm and secure your Form Delegate account.',
};
