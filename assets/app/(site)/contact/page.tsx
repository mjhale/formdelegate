import type { Metadata } from 'next';

import Link from 'next/link';

import MessageForm from '_components/messageForm';

import { textLinkClass } from '../_components/formStyles';
import { Waves } from '../_components/midCentury';
import PageHeader from '../_components/pageHeader';

export default async function ContactPage() {
  const CONTACT_FORM_ENDPOINT = process.env.NEXT_PUBLIC_CONTACT_FORM_ENDPOINT;

  return (
    <>
      <PageHeader
        eyebrow="Contact"
        title="Contact us"
        lead="Tell us what you are building or what went wrong, and we'll get back to you by email."
        art={<Waves />}
      />

      <div className="mx-auto grid max-w-[1200px] gap-x-16 gap-y-12 px-6 py-20 lg:grid-cols-[minmax(0,560px)_minmax(0,1fr)]">
        <MessageForm
          endpoint={CONTACT_FORM_ENDPOINT}
          formLabel="Contact form"
        />

        <aside className="flex flex-col gap-5 lg:max-w-[360px] lg:justify-self-end">
          <div className="rounded-[18px] bg-fd-cream p-7">
            <h2 className="text-xl font-semibold tracking-[-0.01em]">
              Looking for a quick answer?
            </h2>
            <p className="mt-2 text-[15px] leading-[1.5] text-fd-slate">
              The{' '}
              <Link href="/faq" className={textLinkClass}>
                FAQ
              </Link>{' '}
              covers setup, spam filtering, email notifications and plan limits.
            </p>
          </div>
          <div className="rounded-[18px] border border-fd-sand p-7">
            <h2 className="text-xl font-semibold tracking-[-0.01em]">
              Found a bug?
            </h2>
            <p className="mt-2 text-[15px] leading-[1.5] text-fd-slate">
              Form Delegate is open source. You can also report problems on{' '}
              <a
                href="https://github.com/mjhale/formdelegate"
                target="_blank"
                rel="noopener"
                className={textLinkClass}
              >
                GitHub
              </a>
              .
            </p>
          </div>
        </aside>
      </div>
    </>
  );
}

export const metadata: Metadata = {
  title: 'Contact Us - Form Delegate',
  description: 'Need to contact Form Delegate? Send us a message at any time.',
};
