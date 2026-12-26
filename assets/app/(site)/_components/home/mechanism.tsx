import type { ReactNode } from 'react';

import clsx from 'clsx';
import { RotateCcw, CodeXml, Play, X } from 'lucide-react';
import { useEffect, useRef } from 'react';

import {
  closeClass,
  focusClass,
  headingClass,
  sheetBodyClass,
  sheetClass,
  sheetHeaderClass,
  wrapClass,
} from './styles';

import { SendKey, FilingPress, InboxBell, Rail } from './objects';

const setupLinkClass = clsx(
  focusClass,
  'inline-flex min-h-12 items-center justify-center gap-2 text-[15px] leading-[1.15] font-[530] whitespace-nowrap [&:hover]:text-brand',
  'max-[720px]:min-h-11 max-[720px]:text-[14px]'
);

type SetupProps = {
  watchSetup: (opener: HTMLButtonElement) => void;
};

function CodeExample({ watchSetup }: SetupProps) {
  const opener = useRef<HTMLButtonElement>(null);
  const sheet = useRef<HTMLDialogElement>(null);
  return (
    <>
      <button
        type="button"
        className={setupLinkClass}
        ref={opener}
        aria-haspopup="dialog"
        onClick={(event) => {
          event.currentTarget.focus({ preventScroll: true });
          sheet.current?.showModal();
        }}
      >
        <CodeXml size={20} aria-hidden="true" />
        See the HTML
      </button>
      <dialog
        className={clsx(sheetClass, 'short-dialog:max-h-[94dvh]')}
        ref={sheet}
        aria-labelledby="code-title"
        onClick={(e) => {
          if (e.target === e.currentTarget) sheet.current?.close();
        }}
      >
        <div
          className={clsx(
            sheetBodyClass,
            'short-dialog:px-4 short-dialog:pt-0 short-dialog:pb-3.5'
          )}
        >
          <div
            className={clsx(
              sheetHeaderClass,
              'short-dialog:sticky short-dialog:top-0 short-dialog:bg-white short-dialog:pt-3 short-dialog:pb-2'
            )}
          >
            <h3
              id="code-title"
              className="text-balance font-display text-[34px] leading-[1.07] font-[550] tracking-[-0.025em] max-[720px]:text-[29px] short-dialog:text-[25px]"
            >
              Connect your HTML form
            </h3>
            <button
              className={clsx(closeClass, focusClass)}
              type="button"
              aria-label="Close example"
              onClick={() => sheet.current?.close()}
            >
              <X />
            </button>
          </div>
          <p
            className={clsx(
              'mt-4 mb-6 text-[16px] leading-[1.6] text-fd-muted',
              'short-dialog:mt-1 short-dialog:mb-3.5 short-dialog:text-[15px] short-dialog:leading-[1.45] short-dialog:text-pretty'
            )}
          >
            In Forms, copy your form’s URL and paste it into <code>action</code>
            . Use <code>POST</code> and give each field a name.
          </p>
          <figure className="mb-3.5 overflow-hidden rounded-xl bg-fd-navy text-[#dce4ee] short-dialog:mb-1.5">
            <figcaption
              className={clsx(
                'flex items-center gap-[7px] border-b border-[#ffffff22] px-5 py-3 font-mono text-[14px] text-[#d3dce9]',
                '[&>span]:size-[9px] [&>span]:rounded-full [&>span]:bg-[#68758e] [&>span:last-child]:mr-[7px]',
                'short-dialog:px-3 short-dialog:py-2 short-dialog:text-[13px]'
              )}
            >
              <span />
              <span />
              <span /> repair.html
            </figcaption>
            <pre
              className={clsx(
                'px-5 py-[18px] text-[14px] leading-[1.72] whitespace-pre-wrap wrap-anywhere [&_b]:font-medium [&_b]:text-fd-coral',
                'max-[720px]:p-[15px] max-[720px]:text-[13px]',
                'short-dialog:px-3 short-dialog:py-2.5 short-dialog:text-[13px] short-dialog:leading-[1.45]'
              )}
            >
              <code>
                <b>{'<form '}</b>
                <mark className="rounded-[4px] bg-[#f3a07f20] box-decoration-clone p-0.5 text-fd-peach">
                  action="https://
                  <wbr />
                  www.formdelegate.com
                  <wbr />
                  /f/YOUR_ID"
                </mark>
                {'\n      '}method="POST"<b>{'>'}</b>
                {'\n  '}
                <b>{'<input '}</b>name="name"<b>{'>'}</b>
                {'\n  '}
                <b>{'<input '}</b>name="email" type="email"<b>{'>'}</b>
                {'\n  '}
                <b>{'<input '}</b>name="Drive"<b>{'>'}</b>
                {'\n  '}
                <b>{'<textarea '}</b>name="message"<b>{'></textarea>'}</b>
                {'\n  '}
                <b>{'<button>'}</b>Send request<b>{'</button>'}</b>
                {'\n'}
                <b>{'</form>'}</b>
              </code>
            </pre>
          </figure>
          <button
            type="button"
            className={clsx(
              setupLinkClass,
              'max-[356px]:text-left max-[356px]:text-[13px] max-[356px]:whitespace-normal'
            )}
            onClick={() => {
              sheet.current?.close();
              watchSetup(opener.current!);
            }}
            aria-haspopup="dialog"
          >
            <Play size={15} fill="currentColor" aria-hidden="true" />
            Watch the AI setup
          </button>
        </div>
      </dialog>
    </>
  );
}

function Step({
  children,
  title,
  description,
}: {
  children: ReactNode;
  title: string;
  description: string;
}) {
  return (
    <article
      className={clsx(
        'grid grid-cols-1 content-start justify-items-center text-center',
        'max-[720px]:min-h-[clamp(118px,28vw,140px)] max-[720px]:grid-cols-[33%_62%] max-[720px]:content-stretch max-[720px]:items-center max-[720px]:justify-between max-[720px]:text-left',
        'max-[390px]:grid-cols-[31%_64%] max-[356px]:min-h-[132px]'
      )}
    >
      <div className="relative flex aspect-[2.55] w-full items-center justify-center max-[720px]:aspect-auto max-[720px]:self-stretch">
        {children}
      </div>
      <div className="max-w-[345px] px-3.5 pt-5 max-[1101px]:px-4 max-[831px]:px-3 max-[720px]:w-full max-[720px]:p-0">
        <h3
          className={clsx(
            'text-balance font-display text-[clamp(25px,2.02vw,30px)] leading-[1.15] font-[550] tracking-[-0.022em]',
            'max-[976px]:text-[24px] max-[831px]:text-[22px] max-[720px]:text-[clamp(21px,4.6vw,27px)] max-[390px]:text-[20px] max-[356px]:text-[19px]'
          )}
        >
          {title}
        </h3>
        <p
          className={clsx(
            'mx-auto mt-2.5 text-[16px] leading-[1.6] text-pretty text-fd-muted max-[1101px]:max-w-[280px] max-[1101px]:text-[15px] max-[831px]:text-[14px]',
            'max-[720px]:mx-0 max-[720px]:mt-1.5 max-[720px]:max-w-[315px] max-[720px]:text-[clamp(14.5px,3.5vw,16px)] max-[720px]:leading-[1.48]',
            'max-[390px]:text-[14px] max-[356px]:text-[13.5px]'
          )}
        >
          {description}
        </p>
      </div>
    </article>
  );
}

export function Mechanism({ watchSetup }: SetupProps) {
  const stage = useRef<HTMLDivElement>(null);
  function play() {
    const el = stage.current;
    if (!el || window.matchMedia('(prefers-reduced-motion: reduce)').matches)
      return;
    el.classList.remove('in-motion');
    void el.offsetWidth;
    el.classList.add('in-motion');
  }
  useEffect(() => {
    const target = stage.current!;
    // A 320px landscape viewport can show only 69% of the stacked steps.
    const threshold = 0.65;
    const observe = new IntersectionObserver(
      (entries) => {
        if (
          entries.some(
            (e) => e.isIntersecting && e.intersectionRatio >= threshold
          )
        ) {
          observe.disconnect();
          if (!target.classList.contains('in-motion')) play();
        }
      },
      { threshold }
    );

    // Tall screens can show all three steps before the visitor scrolls.
    function watchAfterScroll() {
      if (window.scrollY <= 0) return;
      window.removeEventListener('scroll', watchAfterScroll);
      observe.observe(target);
    }

    window.addEventListener('scroll', watchAfterScroll, { passive: true });
    watchAfterScroll(); // The browser may have already scrolled to #how-it-works.
    return () => {
      window.removeEventListener('scroll', watchAfterScroll);
      observe.disconnect();
    };
  }, []);
  return (
    <section
      className="bg-fd-cream pt-[clamp(54px,5vw,80px)] pb-[clamp(68px,6.2vw,92px)] focus:outline-none max-[720px]:pt-12 max-[720px]:pb-[52px]"
      id="how-it-works"
      aria-labelledby="how-title"
      tabIndex={-1}
    >
      <div className={wrapClass}>
        <div
          className={clsx(
            'flex items-center justify-between gap-4',
            'max-[720px]:relative max-[720px]:mx-auto max-[720px]:w-full max-[720px]:max-w-[540px] max-[720px]:flex-wrap max-[720px]:items-start max-[720px]:gap-2'
          )}
        >
          <h2 id="how-title" className={headingClass}>
            From form to inbox.
          </h2>
          <div className="flex items-center gap-5 max-[720px]:w-full max-[720px]:justify-between">
            <CodeExample watchSetup={watchSetup} />
            <button
              type="button"
              className={clsx(closeClass, focusClass, 'motion-reduce:hidden')}
              onClick={play}
              title="Replay animation"
              aria-label="Replay the submission animation"
            >
              <RotateCcw size={18} />
            </button>
          </div>
        </div>
        <div
          className={clsx(
            'steps relative -mx-[18px] mt-[clamp(34px,3.5vw,55px)] grid grid-cols-3 gap-0',
            'max-[720px]:mx-auto max-[720px]:mt-[18px] max-[720px]:max-w-[540px] max-[720px]:auto-rows-fr max-[720px]:grid-cols-1 max-[720px]:gap-5'
          )}
          ref={stage}
        >
          <Step
            title="Connect your form"
            description="Use our simple instructions to point your form to us."
          >
            <button
              type="button"
              className={clsx(
                focusClass,
                'send-key block w-[54%] overflow-visible rounded-[15%] motion-reduce:hidden max-[720px]:w-full max-[720px]:max-w-[154px]'
              )}
              aria-label="Send a sample through the animation"
              title="Follow a sample submission"
              onClick={play}
            >
              <SendKey />
            </button>
            <span className="still-key hidden w-[54%] overflow-visible motion-reduce:block max-[720px]:w-full max-[720px]:max-w-[154px]">
              <SendKey />
            </span>
            <Rail order={1} />
          </Step>
          <Step
            title="Save each submission"
            description="We save the details in one place and set suspected spam aside."
          >
            <FilingPress />
            <Rail order={2} />
          </Step>
          <Step
            title="Get the message"
            description="Receive the requests and integrate them into your existing systems and workflows."
          >
            <InboxBell />
          </Step>
        </div>
      </div>
    </section>
  );
}
