import type { Metadata } from 'next';

import Link from 'next/link';

import { textLinkClass } from '../../(site)/_components/formStyles';
import AuthCard, { authTitleClass } from '../_components/authCard';

export default function AccountSetupRequiredPage() {
  return (
    <AuthCard>
      <h1 className={authTitleClass}>Account setup required</h1>
      <p className="text-[15px] leading-[1.5] text-fd-slate">
        Your account is signed in, but it is not attached to a team yet. Contact
        support so we can finish setting up your workspace.
      </p>
      <div className="mt-6 flex justify-end">
        <Link href="/contact" className={`text-sm ${textLinkClass}`}>
          Contact support
        </Link>
      </div>
    </AuthCard>
  );
}

export const metadata: Metadata = {
  title: 'Account Setup Required - Form Delegate',
  description: 'This account needs a team before it can use Form Delegate.',
};
