import type { Metadata } from 'next';

import { Geist, Geist_Mono } from 'next/font/google';

import SiteFooter from './_components/siteFooter';
import SiteHeader from './_components/siteHeader';

const geist = Geist({
  subsets: ['latin'],
  variable: '--font-geist',
});

const geistMono = Geist_Mono({
  subsets: ['latin'],
  variable: '--font-geist-mono',
});

export default function HomeLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div
      className={`${geist.variable} ${geistMono.variable} min-h-screen w-full overflow-hidden bg-white font-geist text-fd-navy`}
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
