import clsx from 'clsx';
import { useEffect, useRef, useState } from 'react';

import { palette as c } from '../tiles';
import { focusClass } from './styles';

import { FlowerMark, RecordMark } from './marks';

type Arrival = 'ready' | 'playing' | 'idle';

// Both marks come from the form list. Lena arrives first, then Bea.
// Only the paper moves. Both slips pass behind the lip of the tray.
export default function InboxArt() {
  const art = useRef<SVGSVGElement>(null);
  const [arrival, setArrival] = useState<Arrival>();

  useEffect(() => {
    const node = art.current;
    if (!node) return;
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
    let observer: IntersectionObserver | undefined;

    // Start once when the notch becomes visible. Subsequent plays are intentional.
    if (!reduced.matches && 'IntersectionObserver' in window) {
      const threshold = 0.85;
      observer = new IntersectionObserver(
        ([entry], current) => {
          if (entry.intersectionRatio < threshold) {
            setArrival('ready');
            return;
          }
          current.disconnect();
          setArrival('playing');
        },
        { threshold }
      );
      observer.observe(node);
    }

    const changeMotion = () => {
      observer?.disconnect();
      setArrival(reduced.matches ? undefined : 'idle');
    };
    reduced.addEventListener('change', changeMotion);
    return () => {
      observer?.disconnect();
      reduced.removeEventListener('change', changeMotion);
    };
  }, []);

  function replay() {
    if (arrival === 'idle') setArrival('playing');
  }

  return (
    <span
      className={clsx(
        'relative col-start-2 row-[1/3] -mt-3 w-[clamp(140px,15vw,202px)] self-end',
        'max-[620px]:row-[1] max-[620px]:-mt-[5px] max-[620px]:w-[clamp(84px,26vw,142px)] max-[620px]:self-center'
      )}
    >
      <svg
        className="inbox-art pointer-events-none block h-auto w-full overflow-visible select-none"
        data-arrival={arrival}
        viewBox="0 0 256 144"
        aria-hidden="true"
        focusable="false"
        ref={art}
      >
        <g className="request-slip relay-slip">
          <g transform="translate(125 22) rotate(8)">
            <path d="M0 0H83L102 19V102H0Z" fill={c.coral} />
            <path d="M83 0L102 19H83Z" fill={c.brick} />
            <g transform="translate(55 34) scale(1.6)">
              <RecordMark />
            </g>
          </g>
        </g>
        <g
          className="request-slip stems-slip"
          onAnimationEnd={() => setArrival('idle')}
        >
          <g transform="translate(23 46) rotate(-5)">
            <path d="M0 0H101L120 19V91H0Z" fill={c.peach} />
            <path d="M101 0L120 19H101Z" fill={c.flame} />
            <g transform="translate(32 28) scale(1.1)">
              <FlowerMark />
            </g>
            <path d="M63 24H97M63 34H86" stroke={c.brick} strokeWidth="4.5" />
          </g>
        </g>
        <path
          d="M12 99H78A16 16 0 0 0 94 115H148A16 16 0 0 0 164 99H244V144H12Z"
          fill={c.navy}
        />
        <path d="M199 99A45 45 0 0 0 244 144V99Z" fill={c.brick} />
        <path d="M221 99A23 23 0 0 0 244 122V99Z" fill={c.flame} />
      </svg>
      {arrival && arrival !== 'ready' && (
        <button
          type="button"
          className={clsx(
            focusClass,
            'absolute inset-0 size-full appearance-none rounded-md border-0 bg-transparent p-0 motion-reduce:hidden'
          )}
          aria-label="Replay the inbox animation"
          aria-disabled={arrival === 'playing'}
          onPointerEnter={(event) => {
            if (event.pointerType === 'mouse' && !event.buttons) replay();
          }}
          onClick={replay}
        />
      )}
    </span>
  );
}
