import type { Metadata } from 'next';

import { displayFontVariable } from './_components/displayFont';
import SiteFooter from './_components/siteFooter';
import SiteHeader from './_components/siteHeader';

export default function SiteLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div
      className={`${displayFontVariable} min-h-screen w-full overflow-hidden bg-white font-sans text-fd-navy`}
    >
      <SiteHeader />
      <main>{children}</main>
      <SiteFooter />
    </div>
  );
}

export const metadata: Metadata = {
  title: 'HTML Forms, No Backend - Form Delegate',
  description:
    'Point your HTML form at one URL. Form Delegate stores every submission, filters spam, emails your team, and sends submissions to your tools and AI workflows.',
};
