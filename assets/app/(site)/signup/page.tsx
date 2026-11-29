import type { Metadata } from 'next';

import { Check } from 'lucide-react';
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
import { Waves } from '../_components/midCentury';
import SignupForm from './form';

const benefits = [
  'Free for up to 100 submissions a month',
  'No credit card required',
  'Unlimited forms',
];

export default function SignupPage({
  searchParams,
}: {
  searchParams: Promise<{ destination?: string }>;
}) {
  return (
    <Suspense fallback={<SignupPageFallback />}>
      <SignupPageContent searchParams={searchParams} />
    </Suspense>
  );
}

async function SignupPageContent({
  searchParams,
}: {
  searchParams: Promise<{ destination?: string }>;
}) {
  const { destination } = await searchParams;
  const safeDestination = safeRedirectPath(destination, '');
  const isInvitationSignup = isInvitationAcceptanceDestination(safeDestination);
  const loginHref = safeDestination
    ? `/login?${new URLSearchParams({ destination: safeDestination }).toString()}`
    : '/login';

  if (isInvitationSignup) {
    return (
      <div className="bg-fd-cream px-6 py-16">
        <div className="mx-auto max-w-xl rounded-[18px] border border-fd-sand bg-white p-7 shadow-[0_30px_60px_-30px_rgba(19,32,58,0.35)]">
          <TeamInvitationAuthContext action="signup" className="mb-6" />
          <SignupForm
            destination={safeDestination}
            submitLabel="Create account to accept"
          />
        </div>
        <div className="mt-6">
          <InvitationAccountSwitchLink
            href={loginHref}
            label="Already have the invited email on an account?"
            linkText="Sign in instead"
          />
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto grid max-w-[1200px] gap-10 px-6 py-14 lg:grid-cols-[minmax(0,1fr)_minmax(0,460px)] lg:gap-16 lg:py-20">
      <section className="relative flex min-h-[320px] flex-col overflow-hidden rounded-[24px] bg-fd-cream lg:min-h-[640px]">
        <div className="relative z-[1] p-8 lg:p-11">
          <p className="font-geist-mono text-xs uppercase tracking-[0.1em] text-brand">
            Sign up
          </p>
          <h1 className="mt-4 text-[clamp(34px,4.2vw,54px)] font-semibold leading-[1] tracking-[-0.04em]">
            Create your account.
          </h1>
          <p className="mt-5 max-w-[420px] text-lg leading-[1.5] text-fd-slate">
            Your first form can be taking submissions in a few minutes.
          </p>
          <ul className="mt-7 flex flex-col gap-3 text-[15px]">
            {benefits.map((benefit) => (
              <li key={benefit} className="flex items-start gap-2.5">
                <Check
                  aria-hidden="true"
                  size={18}
                  strokeWidth={2.4}
                  className="mt-0.5 shrink-0 text-brand"
                />
                {benefit}
              </li>
            ))}
          </ul>
        </div>
        <div className="relative mt-auto h-40 lg:h-[300px]">
          <Waves />
        </div>
      </section>

      <section aria-label="Sign-up form" className="lg:py-6">
        <SignupForm destination={safeDestination} />
        <p className="mt-6 text-center text-[15px] text-fd-slate">
          Already have an account?{' '}
          <Link
            href={loginHref}
            className="font-medium text-fd-navy underline decoration-fd-coral decoration-2 underline-offset-4 hover:text-brand"
          >
            Sign in
          </Link>
        </p>
      </section>
    </div>
  );
}

function SignupPageFallback() {
  return (
    <div className="mx-auto grid max-w-[1200px] gap-10 px-6 py-14 lg:grid-cols-[minmax(0,1fr)_minmax(0,460px)] lg:gap-16 lg:py-20">
      <div className="min-h-[320px] animate-pulse rounded-[24px] bg-fd-cream lg:min-h-[640px]" />
      <div className="h-96 animate-pulse rounded-[18px] bg-[#f4f6f9]" />
    </div>
  );
}

export const metadata: Metadata = {
  title: 'Create an Account - Form Delegate',
  description:
    'Sign up for Form Delegate with no credit card required and start processing your HTML forms for free.',
};
