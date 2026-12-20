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
import { tapLinkClass } from '../_components/formStyles';
import { Waves } from '../_components/midCentury';
import SignupForm from './form';

const benefits = [
  'Free for up to 100 submissions a month',
  'No credit card required',
  'Unlimited forms',
  'Invite your team to share forms and submissions',
];

// Shown inside the cream panel on wide screens and below the form on
// narrow ones, so a phone visitor reaches the first field sooner.
function Benefits({ className }: { className: string }) {
  return (
    <ul className={`flex-col gap-3 text-base ${className}`}>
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
  );
}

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
          >
            <div className="mt-6">
              <InvitationAccountSwitchLink
                href={loginHref}
                label="Already have the invited email on an account?"
                linkText="Sign in instead"
              />
            </div>
          </SignupForm>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto grid max-w-[1200px] grid-cols-1 gap-7 px-6 pb-14 pt-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,460px)] lg:gap-16 lg:py-20">
      <section className="relative flex flex-col overflow-hidden rounded-[24px] bg-fd-cream lg:min-h-[640px]">
        <div className="relative z-[1] p-6 lg:p-11">
          <p className="font-medium text-xs uppercase tracking-[0.06em] text-brand">
            Sign up
          </p>
          <h1 className="mt-4 font-display text-display-md font-semibold">
            Create your account.
          </h1>
          <p className="mt-3 max-w-[420px] text-lg text-fd-slate lg:mt-5">
            Your first form can be taking submissions in a few minutes.
          </p>
          <Benefits className="mt-7 hidden lg:flex" />
        </div>
        <div className="relative mt-auto hidden h-[300px] lg:block">
          <Waves />
        </div>
      </section>

      <section aria-label="Sign-up form" className="lg:py-6">
        <SignupForm destination={safeDestination}>
          <p className="mt-6 text-center text-base text-fd-slate">
            Already have an account?{' '}
            <Link href={loginHref} className={tapLinkClass}>
              Sign in
            </Link>
          </p>
        </SignupForm>
        {/* The cream panel's second half on narrow screens: the benefits
            over the same wave art the wide layout uses. */}
        <div className="relative mt-8 overflow-hidden rounded-[24px] bg-fd-cream lg:hidden">
          <div className="relative z-[1] p-6">
            <Benefits className="flex" />
          </div>
          <div className="relative h-[150px]">
            <Waves />
          </div>
        </div>
      </section>
    </div>
  );
}

function SignupPageFallback() {
  return (
    <div className="mx-auto grid max-w-[1200px] gap-7 px-6 pb-14 pt-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,460px)] lg:gap-16 lg:py-20">
      <div className="min-h-[190px] animate-pulse rounded-[24px] bg-fd-cream lg:min-h-[640px]" />
      <div className="h-96 animate-pulse rounded-[18px] bg-[#f4f6f9]" />
    </div>
  );
}

export const metadata: Metadata = {
  title: 'Create an Account - Form Delegate',
  description:
    'Sign up for Form Delegate with no credit card required and start processing your HTML forms for free.',
};
