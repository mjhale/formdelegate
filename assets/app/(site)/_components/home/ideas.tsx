import clsx from 'clsx';
import { useEffect, useRef, useState } from 'react';

import { palette as c } from '../tiles';
import { exampleLinkClass } from './styles';

import { FlowerMark, RecordMark } from './marks';

const controlClass =
  'relative flex size-[44px] flex-none items-center justify-center';
const underlineClass = 'pointer-events-none absolute bottom-0 h-0.5 w-[26px]';

type Examples = {
  showInbox: () => void;
  showBouquet: (query: string) => void;
};

const bow = 'gingham bow';

// Small printer's marks for the examples, cut from the same shapes as the frieze.
const ideas = [
  {
    name: 'Searchable inbox',
    line: ({ showInbox }: Examples) => (
      <>
        Get a{' '}
        <a className={exampleLinkClass} href="#inbox" onClick={showInbox}>
          searchable inbox
        </a>{' '}
        with spam filtering.
      </>
    ),
    mark: (
      <>
        <path d="M-13-12H13V9H-13Z" fill={c.coral} />
        <path d="M-7-6H7M-7 0H2" stroke={c.brick} strokeWidth="3" />
        <path d="M-18 2H-6A6 6 0 0 0 6 2H18V15H-18Z" fill={c.navy} />
      </>
    ),
  },
  {
    name: 'Wedding playlist',
    line: () => 'Turn wedding RSVPs into a playlist.',
    mark: (
      <g transform="scale(1.16)">
        <RecordMark />
        <path
          d="M-11-1A11 11 0 0 1-4-10"
          fill="none"
          stroke={c.peach}
          strokeWidth="1.6"
          className="groove"
        />
      </g>
    ),
  },
  {
    name: 'CRM leads',
    line: () => 'Send new leads straight to your CRM.',
    mark: (
      <>
        <path d="M-13-15H15V10H-13Z" fill={c.brick} />
        <path d="M-17-9H11V15H-17Z" fill={c.navy} />
        <path d="M-11-1H5M-11 6H0" stroke={c.peach} strokeWidth="3.5" />
      </>
    ),
  },
  {
    name: 'Bakery preorders',
    line: () => 'Text the baker tomorrow’s croissant count.',
    mark: (
      <>
        <path d="M-18-6Q-23 8-9 16L-5 4H5L9 16Q23 8 18-6Z" fill={c.brick} />
        <path d="M-7-12Q-19-12-19 2L-7 7H7L19 2Q19-12 7-12Z" fill={c.flame} />
        <path d="M-11-11Q0-20 11-11L4 6H-4Z" fill={c.coral} />
      </>
    ),
  },
  {
    name: 'Cat adoptions',
    line: () => 'Match shelter cats with sunny windowsills.',
    mark: (
      <>
        <path d="M-17-16L-6-7H6L17-16V1A17 15 0 0 1-17 1Z" fill={c.navy} />
        <circle cx="-8" cy="1" r="3" fill={c.peach} />
        <circle cx="8" cy="1" r="3" fill={c.peach} className="wink" />
        <path d="M-4 6H4L0 10Z" fill={c.coral} />
      </>
    ),
  },
  {
    name: 'Bouquet orders',
    line: ({ showBouquet }: Examples) => (
      <>
        Find Bea’s order by its{' '}
        <a
          className={exampleLinkClass}
          href="#inbox"
          onClick={(event) => {
            event.preventDefault();
            showBouquet(bow);
          }}
        >
          {bow}
        </a>
        .
      </>
    ),
    mark: (
      <g className="petals">
        <FlowerMark />
      </g>
    ),
  },
];

export default function Ideas(actions: Examples) {
  const group = useRef<HTMLDivElement>(null);
  const [current, setCurrent] = useState(0);
  const [playing, setPlaying] = useState(true);
  const [visible, setVisible] = useState<boolean>();

  useEffect(() => {
    let inView = false;
    const update = () => setVisible(inView && !document.hidden);
    const observer = new IntersectionObserver(
      ([entry]) => {
        inView = entry.intersectionRatio >= 0.6;
        update();
      },
      { threshold: 0.6 }
    );
    observer.observe(group.current!);
    document.addEventListener('visibilitychange', update);
    return () => {
      document.removeEventListener('visibilitychange', update);
      observer.disconnect();
    };
  }, []);

  // The little underline is the clock. Pausing its CSS animation also
  // pauses the example, without a second timer to keep in sync.
  return (
    <div
      className="ideas mb-6 max-[976px]:mb-[18px] max-[720px]:mb-5"
      ref={group}
      data-visible={visible}
      data-playing={playing}
    >
      <p
        className={clsx(
          'mt-[26px] max-w-[445px] text-xl leading-[1.55] tracking-normal text-pretty text-fd-muted',
          'max-[1101px]:max-w-[410px] max-[1101px]:text-[1.1875rem] max-[976px]:mt-5 max-[976px]:text-[1.0625rem]',
          'max-[831px]:mt-[18px] max-[831px]:text-base min-[720px]:max-[831px]:-mr-2 min-[720px]:max-[831px]:tracking-[-0.015em]',
          'max-[720px]:max-w-[413px] max-[720px]:text-[clamp(1rem,4.35vw,1.1875rem)] max-[720px]:leading-[1.5] max-[720px]:tracking-[-0.012em]'
        )}
      >
        Point your form at one URL.{' '}
        {/* Overlap all six lines so a longer example never moves the actions. */}
        <span className="grid">
          {ideas.map((idea, i) => (
            <span
              key={idea.name}
              className="idea col-start-1 row-start-1 text-balance text-fd-navy [&[inert]]:pointer-events-none [&[inert]]:invisible [&[inert]]:opacity-0"
              id={'idea-' + i}
              inert={current !== i}
            >
              {idea.line(actions)}
            </span>
          ))}
        </span>
      </p>
      <div
        className={clsx(
          'idea-tools mt-3 -ml-[9px] flex items-center gap-2.5 max-[976px]:mt-2',
          'max-[366px]:-mx-[17px] max-[366px]:justify-center max-[366px]:gap-1',
          visible === undefined && 'invisible'
        )}
      >
        <div
          role="radiogroup"
          aria-label="What you can do with a form"
          className="idea-marks flex items-center"
        >
          {ideas.map((idea, i) => (
            <label
              key={idea.name}
              className={clsx(
                controlClass,
                'group has-focus-visible:rounded-lg has-focus-visible:outline-2 has-focus-visible:-outline-offset-2 has-focus-visible:outline-brand',
                current === i &&
                  'after:pointer-events-none after:absolute after:bottom-0 after:h-0.5 after:w-[26px]',
                current === i &&
                  (playing ? 'after:bg-fd-coral' : 'after:bg-brand')
              )}
            >
              <input
                className="absolute inset-0 size-full cursor-pointer touch-manipulation opacity-0"
                name="example"
                type="radio"
                aria-label={idea.name}
                aria-describedby={'idea-' + i}
                value={i}
                checked={i === current}
                onClick={() => setPlaying(false)}
                onChange={() => {
                  setCurrent(i);
                  setPlaying(false);
                }}
              />
              <svg
                className={clsx(
                  'pointer-events-none group-hover:transform-[translateY(-2px)_scale(1.12)]',
                  current === i
                    ? 'transform-[translateY(-1px)_scale(1.12)]'
                    : 'transform-[scale(0.86)]'
                )}
                aria-hidden="true"
                viewBox="-20 -20 40 40"
                width="28"
                height="28"
              >
                {idea.mark}
              </svg>
              {current === i && (
                <span
                  className={clsx(
                    underlineClass,
                    'idea-clock z-1 origin-left bg-brand'
                  )}
                  aria-hidden="true"
                  onAnimationEnd={() => {
                    if (visible && playing) setCurrent((i + 1) % ideas.length);
                  }}
                />
              )}
            </label>
          ))}
        </div>
        <button
          className={clsx(
            controlClass,
            'text-fd-muted before:absolute before:-left-0.5 before:h-[17px] before:border-l before:border-[#ccd1d9] [&:hover]:text-brand motion-reduce:hidden',
            'focus-visible:rounded-lg focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-brand'
          )}
          type="button"
          aria-label={playing ? 'Pause examples' : 'Play examples'}
          onClick={() => setPlaying(!playing)}
        >
          <svg
            aria-hidden="true"
            width="16"
            height="16"
            viewBox="0 0 16 16"
            fill="currentColor"
          >
            <path
              d={
                playing ? 'M3 2H6.5V14H3ZM9.5 2H13V14H9.5Z' : 'M3 1L15 8L3 15Z'
              }
            />
          </svg>
        </button>
      </div>
    </div>
  );
}
