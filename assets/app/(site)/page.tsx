'use client';

import type { Playback } from './_components/home/filmPlayer';
import type { SampleForm } from './_components/home/sampleData';

import clsx from 'clsx';
import { ArrowRight, Play } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';

import { showcase, setupStart, workshop } from './_components/home/films';
import {
  actionSizeClass,
  darkPillClass,
  focusClass,
  linkClass,
  pillClass,
  smallActionClass,
  exampleLinkClass,
  headingClass,
  wrapClass,
} from './_components/home/styles';

import HeroArt from './_components/heroArt';
import { Mechanism } from './_components/home/mechanism';
import FilmPlayer from './_components/home/filmPlayer';
import Showcase from './_components/home/showcase';
import InboxArt from './_components/home/inboxArt';
import SampleInbox from './_components/home/sampleInbox';

import './_components/home/home.css';
import './_components/home/player.css';

const heroButtonClass = clsx(
  pillClass,
  focusClass,
  actionSizeClass,
  smallActionClass,
  'max-[831px]:min-h-11 max-[831px]:gap-[5px] max-[831px]:px-[13px] max-[831px]:text-[14px]',
  'max-[720px]:min-h-12 max-[720px]:gap-2 max-[720px]:px-[17px] max-[720px]:text-[15px]'
);

export default function IndexPage() {
  const [request, setRequest] = useState<{
    id?: SampleForm;
    count: number;
  }>({
    count: 0,
  });
  const [movie, setMovie] = useState<Playback>();
  const home = useRef<HTMLDivElement>(null);
  const inbox = useRef<HTMLDivElement>(null);
  const lastFocusedRequest = useRef(0);

  // Next keeps the homepage mounted on navigation. Its dialogs are transient.
  useLayoutEffect(() => {
    const root = home.current!;
    return () => {
      root.querySelector<HTMLDialogElement>('dialog[open]')?.close();
      setMovie(undefined);
    };
  }, []);

  function watch(options: Omit<Playback, 'compact'>) {
    setMovie({
      ...options,
      compact: window.matchMedia(
        '(max-width: 860px) and (orientation: portrait)'
      ).matches,
    });
  }

  function open(form?: SampleForm) {
    setRequest((old) => ({ id: form, count: old.count + 1 }));
  }

  useEffect(() => {
    // The inbox link uses normal anchor navigation. Only a handoff to a
    // specific request should move directly to the reader.
    if (!request.id || lastFocusedRequest.current === request.count) return;
    const target = inbox.current!;
    const handle = requestAnimationFrame(() => {
      const sender = target.querySelector<HTMLElement>('#sample-sender');
      if (!sender) return;
      lastFocusedRequest.current = request.count;
      sender.focus({ preventScroll: true });
      // On short screens the inbox heading can fill the viewport by itself.
      const short = window.innerHeight < 440;
      (short ? sender : target).scrollIntoView({
        block: short ? 'center' : 'start',
        behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches
          ? 'instant'
          : 'smooth',
      });
    });
    return () => cancelAnimationFrame(handle);
  }, [request]);
  return (
    <div ref={home} className="fd-home">
      <section
        className="relative isolate overflow-hidden max-[720px]:flex max-[720px]:flex-col"
        aria-labelledby="headline"
      >
        <HeroArt />
        <div
          className={clsx(
            wrapClass,
            'hero-grid grid grid-cols-[45%] items-center justify-between py-[46px]',
            'max-[976px]:min-h-[410px] max-[976px]:grid-cols-[46%] max-[976px]:pt-[35px] max-[976px]:pb-[50px]',
            'max-[831px]:min-h-[375px] max-[831px]:pt-[26px] max-[831px]:pb-8',
            'max-[720px]:min-h-0 max-[720px]:grid-cols-1 max-[720px]:justify-items-center max-[720px]:pt-9 max-[720px]:pb-5',
            'max-[486px]:pt-[33px] max-[486px]:pb-[18px]'
          )}
        >
          <div className="headline max-[720px]:w-full max-[720px]:max-w-[510px]">
            <h1
              id="headline"
              className={clsx(
                'text-balance font-display text-[clamp(64px,6.68vw,90px)] leading-[0.99] font-semibold tracking-[-0.037em]',
                'max-[976px]:text-[6.8vw] max-[720px]:text-[clamp(50px,14.2vw,76px)] max-[720px]:leading-[1.015]'
              )}
            >
              <span className="block whitespace-nowrap">HTML forms,</span>
              <span className="block whitespace-nowrap text-brand">
                no backend.
              </span>
            </h1>

            <p className="mt-[26px] mb-8 max-w-[445px] text-[20px] leading-[1.55] text-pretty text-fd-muted max-[1101px]:max-w-[410px] max-[1101px]:text-[19px] max-[976px]:mt-5 max-[976px]:mb-6 max-[976px]:text-[17px] max-[831px]:mt-[18px] max-[831px]:mb-[22px] max-[831px]:text-[16px] max-[720px]:mb-6 max-[720px]:max-w-[413px] max-[720px]:text-[clamp(17px,4.4vw,19px)] max-[720px]:leading-[1.5] max-[356px]:text-[16px]">
              Point your form at one URL. Get a{' '}
              <a
                className={exampleLinkClass}
                href="#inbox"
                onClick={() => open()}
              >
                searchable inbox
              </a>{' '}
              with spam filtering.
            </p>
            <div className="actions flex flex-wrap items-center gap-3.5 max-[976px]:gap-2.5 max-[831px]:gap-[7px] max-[720px]:gap-2.5 max-[390px]:gap-2">
              <Link
                className={clsx(heroButtonClass, darkPillClass)}
                href="/signup"
              >
                Start for free <ArrowRight aria-hidden="true" size={18} />
              </Link>
              <button
                type="button"
                className={clsx(
                  heroButtonClass,
                  'border border-[#ccd1d9] bg-white [&:hover]:border-fd-navy'
                )}
                onClick={(e) =>
                  watch({ film: workshop, opener: e.currentTarget })
                }
                aria-haspopup="dialog"
                aria-label={`Watch demo, Make It Send, ${workshop.duration} seconds`}
              >
                <Play
                  size={15}
                  strokeWidth={2}
                  fill="currentColor"
                  aria-hidden="true"
                />
                Watch demo
              </button>
            </div>
          </div>
        </div>
      </section>
      <Mechanism
        watchSetup={(opener) =>
          watch({ film: workshop, opener, at: setupStart })
        }
      />
      <Showcase
        watch={(opener, poster) => watch({ film: showcase, opener, poster })}
        open={() => open('stems')}
      />
      <section
        id="inbox"
        tabIndex={-1}
        className="relative overflow-hidden bg-fd-cream py-[clamp(62px,6.5vw,98px)] focus:outline-none max-[720px]:py-[52px]"
        aria-labelledby="inbox-title"
      >
        <div
          ref={inbox}
          className={clsx(wrapClass, 'scroll-mt-8 max-[486px]:scroll-mt-5')}
        >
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
          <SampleInbox key={request.count} initial={request.id} />
        </div>
      </section>
      <section
        className={clsx(
          wrapClass,
          'flex items-center justify-between gap-4 py-[74px] max-[976px]:py-[58px]',
          'max-[768px]:flex-col max-[768px]:text-center max-[720px]:gap-[22px] max-[720px]:py-[52px]'
        )}
        aria-labelledby="get-started"
      >
        <div>
          <h2
            id="get-started"
            className="text-balance font-display text-[clamp(36px,3.2vw,50px)] leading-[1.07] font-medium tracking-[-0.033em] max-[831px]:text-[34px] max-[486px]:text-[clamp(28px,8vw,38px)]"
          >
            Connect your first form.
          </h2>
          <p className="mt-2.5 text-base text-balance text-fd-muted">
            100 free submissions a month. No credit card required.
          </p>
        </div>
        <div className="flex shrink-0 flex-wrap items-center gap-3.5 max-[976px]:gap-2.5">
          <Link
            href="/signup"
            className={clsx(
              pillClass,
              darkPillClass,
              actionSizeClass,
              focusClass
            )}
          >
            Start for free <ArrowRight size={18} aria-hidden="true" />
          </Link>
          <Link href="/pricing" className={clsx(linkClass, focusClass)}>
            See pricing
          </Link>
        </div>
      </section>
      {movie && (
        <FilmPlayer
          {...movie}
          onClose={(form) => {
            setMovie(undefined);
            if (form) open(form);
          }}
        />
      )}
    </div>
  );
}
