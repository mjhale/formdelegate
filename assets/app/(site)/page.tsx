'use client';

import clsx from 'clsx';
import Link from 'next/link';
import { useLayoutEffect, useRef, useState } from 'react';

import { headingClass, wrapClass } from './_components/home/styles';

import FeatureCards from './_components/featureCards';
import HeroArt from './_components/heroArt';
import Pipeline from './_components/pipeline';
import InboxArt from './_components/home/inboxArt';
import SampleInbox from './_components/home/sampleInbox';

import './_components/home/home.css';

export default function IndexPage() {
  const [visit, setVisit] = useState(0);
  const home = useRef<HTMLDivElement>(null);

  // Next keeps the homepage mounted on navigation. Its dialogs are transient.
  useLayoutEffect(() => {
    const root = home.current!;
    return () => {
      root.querySelector<HTMLDialogElement>('dialog[open]')?.close();
    };
  }, []);

  return (
    <div ref={home} className="fd-home">
      <section className="relative overflow-hidden">
        <HeroArt />
        <div className="relative mx-auto max-w-[1200px] px-6 pb-24 pt-10 sm:pt-[88px]">
          <div className="max-w-[640px] xl:max-w-[min(660px,50%)]">
            <h1 className="font-display text-display-lg font-semibold">
              <span className="block whitespace-nowrap">HTML forms,</span>
              <span className="block whitespace-nowrap text-brand">
                no backend.
              </span>
            </h1>
            <p className="mt-7 max-w-[460px] text-xl text-fd-slate">
              Point your form at one URL. Get a{' '}
              <a
                href="#inbox"
                className="text-fd-navy underline decoration-fd-coral underline-offset-4"
                onClick={() => setVisit((n) => n + 1)}
              >
                searchable inbox
              </a>{' '}
              with spam filtering.
            </p>
            <div className="mt-9 flex flex-wrap gap-3">
              <Link
                href="/signup"
                className="inline-flex min-h-12 items-center rounded-full bg-fd-navy px-[22px] text-base font-medium text-white transition-colors hover:bg-fd-night"
              >
                Start for free →
              </Link>
              <Link
                href="/pricing"
                className="inline-flex min-h-12 items-center rounded-full border border-[#d5dbe3] bg-white px-[22px] text-base font-medium text-fd-navy transition-colors hover:border-fd-navy"
              >
                See pricing
              </Link>
            </div>
          </div>
          <Pipeline />
        </div>
      </section>

      <section
        id="inbox"
        tabIndex={-1}
        className="relative overflow-hidden bg-fd-cream py-[clamp(62px,6.5vw,98px)] focus:outline-none max-[720px]:py-[52px]"
        aria-labelledby="inbox-title"
      >
        <div className={clsx(wrapClass, 'scroll-mt-8 max-[486px]:scroll-mt-5')}>
          <div className="mb-8 grid grid-cols-[minmax(0,1fr)_auto] gap-x-7 max-[768px]:mb-[22px] max-[620px]:gap-x-4">
            <h2 id="inbox-title" className={headingClass}>
              {'Every answer. '}
              <span className="whitespace-nowrap text-brand max-[620px]:block">
                One inbox.
              </span>
            </h2>
            <p className="col-start-1 mt-3.5 max-w-[650px] text-[18px] leading-[1.45] max-[768px]:mt-3 max-[768px]:text-[16px] max-[768px]:text-balance max-[620px]:col-span-full">
              Open a sample request and preview a reply.
            </p>
            <InboxArt />
          </div>
          <SampleInbox key={visit} />
        </div>
      </section>
      <FeatureCards />
    </div>
  );
}
