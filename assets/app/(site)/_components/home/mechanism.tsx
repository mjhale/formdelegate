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

import { PhoneAlert, RequestForm, SavedRequests } from './objects';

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

// Three across on wide screens. On tablets each drawing sits beside its text,
// and on phones above it.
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
    <li
      className={clsx(
        'text-center',
        'max-[960px]:grid max-[960px]:grid-cols-[1.1fr_1fr] max-[960px]:items-center max-[960px]:gap-6 max-[960px]:text-left',
        'max-[600px]:block max-[600px]:text-center'
      )}
    >
      <div className="relative mx-auto w-full max-w-[420px]">{children}</div>
      <div className="mx-auto max-w-[330px] pt-7 max-[960px]:mx-0 max-[960px]:p-0 max-[600px]:mx-auto max-[600px]:pt-4">
        <h3 className="text-balance font-display text-2xl font-semibold">
          {title}
        </h3>
        <p className="mt-2 text-base text-pretty text-fd-muted">
          {description}
        </p>
      </div>
    </li>
  );
}

// `run` starts a step's animations and `hold` pauses them on the first frame.
// Both start over, even if the step has already played.
function restart(steps: Element[], ...state: string[]) {
  steps.forEach((step) => step.classList.remove('run', 'hold'));
  void (steps[0] as HTMLElement).offsetWidth;
  steps.forEach((step) => step.classList.add(...state));
}
const play = (steps: Element[]) => restart(steps, 'run');
const hold = (steps: Element[]) => restart(steps, 'run', 'hold');

export function Mechanism({ watchSetup }: SetupProps) {
  const stage = useRef<HTMLOListElement>(null);
  const observer = useRef<IntersectionObserver>(null);

  // Side by side, the steps are one sequence. Stacked, each plays on its own
  // as the visitor reaches it, since they rarely fit on the screen together.
  function groups() {
    const steps = [...stage.current!.children];
    return window.matchMedia('(width >= 960px)').matches
      ? [steps]
      : steps.map((step) => [step]);
  }

  function playInView(waiting: Element[][]) {
    observer.current?.disconnect();
    const observe = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          const group = waiting.find((steps) => steps[0] === e.target);
          // A short landscape screen may never show 80% of a drawing.
          if (
            group &&
            (e.intersectionRatio >= 0.8 ||
              e.intersectionRect.height >= window.innerHeight * 0.7)
          ) {
            observe.unobserve(e.target);
            play(group);
          }
        }
      },
      { threshold: Array.from({ length: 21 }, (_, i) => i / 20) }
    );
    waiting.forEach((steps) => observe.observe(steps[0]));
    observer.current = observe;
  }

  function replay() {
    const [first, ...rest] = groups();
    play(first);
    rest.forEach(hold);
    playInView(rest);
  }

  useEffect(() => {
    const steps = [...stage.current!.children];
    const wide = window.matchMedia('(width >= 960px)');

    // Hold drawings that are still below the screen on their first frame, so
    // none is seen finished before it plays.
    groups()
      .filter(([first]) => first.getBoundingClientRect().top > innerHeight)
      .forEach(hold);

    // Tall screens can show all three steps before the visitor scrolls.
    function watchAfterScroll() {
      if (window.scrollY <= 0) return;
      window.removeEventListener('scroll', watchAfterScroll);
      // The visitor may have pressed Send or Replay before scrolling.
      if (!observer.current) playInView(groups());
    }
    // The order of play depends on the layout. Finish when it changes.
    function settle() {
      observer.current?.disconnect();
      observer.current = null;
      steps.forEach((step) => step.classList.remove('run', 'hold'));
    }

    window.addEventListener('scroll', watchAfterScroll, { passive: true });
    wide.addEventListener('change', settle);
    watchAfterScroll(); // The browser may have already scrolled to #how-it-works.
    return () => {
      window.removeEventListener('scroll', watchAfterScroll);
      wide.removeEventListener('change', settle);
      settle();
    };
  }, []);
  return (
    <section
      className="overflow-hidden bg-fd-cream pt-[clamp(54px,5vw,80px)] pb-[clamp(68px,6.2vw,92px)] focus:outline-none max-[720px]:pt-12 max-[720px]:pb-[52px]"
      id="how-it-works"
      aria-labelledby="how-title"
      tabIndex={-1}
    >
      <div className={wrapClass}>
        <div
          className={clsx(
            'flex items-center justify-between gap-4',
            'max-[720px]:flex-wrap max-[720px]:items-start max-[720px]:gap-2'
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
              onClick={replay}
              title="Replay animation"
              aria-label="Replay the submission animation"
            >
              <RotateCcw size={18} />
            </button>
          </div>
        </div>
        <ol
          role="list"
          className="steps mt-[clamp(28px,3vw,44px)] grid grid-cols-3 max-[960px]:mx-auto max-[960px]:max-w-[760px] max-[960px]:grid-cols-1 max-[960px]:gap-12"
          ref={stage}
        >
          <Step
            title="Connect your form"
            description="Use our simple instructions to point your form to us."
          >
            <RequestForm />
            {/* Covers the drawn Send button, with room for a thumb. */}
            <button
              type="button"
              className={clsx(
                focusClass,
                'absolute top-[70.6%] left-1/4 h-[19.6%] w-1/2 rounded-xl motion-reduce:hidden'
              )}
              aria-label="Send a sample through the animation"
              title="Follow a sample submission"
              onClick={replay}
            />
          </Step>
          <Step
            title="Save each submission"
            description="We save the details in one place and set suspected spam aside."
          >
            <SavedRequests />
          </Step>
          <Step
            title="Get the message"
            description="Receive the requests and integrate them into your existing systems and workflows."
          >
            <PhoneAlert />
          </Step>
        </ol>
      </div>
    </section>
  );
}
