'use client';

import { useEffect, useRef } from 'react';

import { palette as c } from './tiles';

// "One endpoint, every destination": vertical stems, each carrying a
// half-circle cup, turn at their base and run along one line into a single
// hub at the bottom centre of the section (after Lucienne Day's mid-century
// textile prints).

// Height of the shared base line and hub above the bottom of the section.
const BASE = 40;

// x is measured from the centre of the section; height is how far the cup
// sits above the bottom edge. The first rows fit in the strip below the
// demo; the rest rise beside it and only show on wider screens.
const stems: { x: number; height: number; r: number; fill: string }[] = [
  { x: 0, height: 215, r: 38, fill: c.brick },

  { x: -130, height: 150, r: 30, fill: c.coral },
  { x: -265, height: 245, r: 40, fill: c.navy },
  { x: -400, height: 130, r: 28, fill: c.flame },
  { x: -520, height: 225, r: 36, fill: c.peach },
  { x: -672, height: 470, r: 30, fill: c.brick },
  { x: -800, height: 250, r: 40, fill: c.peach },
  { x: -930, height: 620, r: 44, fill: c.navy },
  { x: -1060, height: 380, r: 34, fill: c.flame },
  { x: -1190, height: 700, r: 40, fill: c.coral },
  { x: -1320, height: 300, r: 36, fill: c.brick },
  { x: -1450, height: 540, r: 44, fill: c.peach },
  { x: -1580, height: 420, r: 34, fill: c.navy },

  { x: 140, height: 250, r: 36, fill: c.peach },
  { x: 270, height: 140, r: 30, fill: c.navy },
  { x: 395, height: 235, r: 40, fill: c.flame },
  { x: 530, height: 150, r: 32, fill: c.coral },
  { x: 676, height: 600, r: 28, fill: c.navy },
  { x: 805, height: 330, r: 42, fill: c.brick },
  { x: 935, height: 680, r: 38, fill: c.peach },
  { x: 1065, height: 450, r: 44, fill: c.flame },
  { x: 1195, height: 240, r: 32, fill: c.navy },
  { x: 1325, height: 590, r: 40, fill: c.coral },
  { x: 1455, height: 360, r: 36, fill: c.brick },
  { x: 1585, height: 510, r: 30, fill: c.peach },
];

// Straight down from the cup, a rounded turn toward the centre, then along
// the base line to the hub. Stems further out take a wider turn.
function stemPath(x: number, height: number) {
  if (x === 0) {
    return `M0 ${-height}V${-BASE}`;
  }

  const turn = Math.min(90, Math.max(20, Math.abs(x) * 0.3));
  const inward = x > 0 ? x - turn : x + turn;

  return `M${x} ${-height}V${-BASE - turn}Q${x} ${-BASE} ${inward} ${-BASE}H0`;
}

// One run of the animation: a ring closes in on the hub (a submission arriving),
// the hub beats, then a pulse travels up every stem at the same speed and
// disappears into its cup (the submission being delivered).
const CYCLE = 4.6; // seconds
const INTAKE = 0.6; // seconds before the pulses leave the hub
const SPEED = 600; // pixels per second
const SCROLL_DELAY = 700; // milliseconds between scrolling in and playing

function stemLength(x: number, height: number) {
  if (x === 0) {
    return height - BASE;
  }

  const turn = Math.min(90, Math.max(20, Math.abs(x) * 0.3));

  // Vertical run, the rounded turn (about 1.62 x its radius), then the base.
  return height - BASE - turn + 1.62 * turn + (Math.abs(x) - turn);
}

// The stem paths are drawn cup-to-hub, so the pulse runs them backwards.
function pulseTiming(x: number, height: number) {
  const start = INTAKE / CYCLE;
  const end = Math.min(0.98, start + stemLength(x, height) / SPEED / CYCLE);
  const fade = 0.012;
  const t = (value: number) => value.toFixed(3);

  return {
    motion: `0;${t(start)};${t(end)};1`,
    opacity: `0;${t(start)};${t(start + fade)};${t(end - fade)};${t(end)};1`,
  };
}

const beat = `0;${(INTAKE / CYCLE).toFixed(3)};${((INTAKE + 0.5) / CYCLE).toFixed(3)};1`;

export default function StemsArt() {
  const svgRef = useRef<SVGSVGElement>(null);
  const hubRef = useRef<HTMLSpanElement>(null);

  // The animation plays once each time it is triggered: a moment after the
  // hub scrolls into view, and whenever the pointer moves onto the hub.
  const play = () => {
    svgRef.current
      ?.querySelectorAll<SVGAnimationElement>('animate, animateMotion')
      .forEach((animation) => animation.beginElement());
  };

  useEffect(() => {
    const hub = hubRef.current;

    if (!hub) {
      return;
    }

    let timer: ReturnType<typeof setTimeout> | undefined;

    const observer = new IntersectionObserver(
      ([entry]) => {
        clearTimeout(timer);

        if (entry.isIntersecting) {
          timer = setTimeout(play, SCROLL_DELAY);
        }
      },
      // Only counts once the hub is a quarter of the way up the screen.
      { rootMargin: '0px 0px -25% 0px' }
    );

    observer.observe(hub);

    return () => {
      clearTimeout(timer);
      observer.disconnect();
    };
  }, []);

  return (
    <>
      <svg
        ref={svgRef}
        aria-hidden="true"
        className="absolute inset-0 h-full w-full"
        preserveAspectRatio="none"
      >
        {/* Origin at the bottom-centre of the section. */}
        <svg x="50%" y="100%" overflow="visible">
          <g className="max-md:scale-[0.7]">
            {stems.map((stem) => (
              <path
                key={`stem-${stem.x}`}
                d={stemPath(stem.x, stem.height)}
                fill="none"
                stroke={c.navy}
                strokeWidth={1.75}
              />
            ))}
            {/* Moving parts are hidden for visitors who ask for less motion. */}
            <g className="motion-reduce:hidden">
              {stems.map((stem) => {
                const timing = pulseTiming(stem.x, stem.height);

                return (
                  <circle
                    key={`pulse-${stem.x}`}
                    r={4}
                    fill={c.flame}
                    opacity={0}
                  >
                    <animateMotion
                      path={stemPath(stem.x, stem.height)}
                      dur={`${CYCLE}s`}
                      begin="indefinite"
                      calcMode="linear"
                      keyPoints="1;1;0;0"
                      keyTimes={timing.motion}
                    />
                    <animate
                      attributeName="opacity"
                      dur={`${CYCLE}s`}
                      begin="indefinite"
                      values="0;0;1;1;0;0"
                      keyTimes={timing.opacity}
                    />
                  </circle>
                );
              })}
            </g>
            {stems.map((stem) => (
              <path
                key={`cup-${stem.x}`}
                d={`M${stem.x - stem.r} ${-stem.height}A${stem.r} ${stem.r} 0 0 0 ${stem.x + stem.r} ${-stem.height}Z`}
                fill={stem.fill}
              />
            ))}
            <g className="motion-reduce:hidden">
              {/* Arriving: a ring closes in on the hub. */}
              <circle
                cy={-BASE}
                r={15}
                fill="none"
                stroke={c.flame}
                strokeWidth={2}
                opacity={0}
              >
                <animate
                  attributeName="r"
                  dur={`${CYCLE}s`}
                  begin="indefinite"
                  values="46;15;15"
                  keyTimes={`0;${(INTAKE / CYCLE).toFixed(3)};1`}
                />
                <animate
                  attributeName="opacity"
                  dur={`${CYCLE}s`}
                  begin="indefinite"
                  values="0;0.8;0;0"
                  keyTimes={`0;${(INTAKE / CYCLE / 2).toFixed(3)};${(INTAKE / CYCLE).toFixed(3)};1`}
                />
              </circle>
              {/* Delivering: a ring spreads out as the pulses leave. */}
              <circle
                cy={-BASE}
                r={15}
                fill="none"
                stroke={c.navy}
                strokeWidth={1.5}
                opacity={0}
              >
                <animate
                  attributeName="r"
                  dur={`${CYCLE}s`}
                  begin="indefinite"
                  values="15;15;40;40"
                  keyTimes={beat}
                />
                <animate
                  attributeName="opacity"
                  dur={`${CYCLE}s`}
                  begin="indefinite"
                  values="0;0.6;0;0"
                  keyTimes={beat}
                />
              </circle>
            </g>
            <circle
              cy={-BASE}
              r={15}
              fill={c.cream}
              stroke={c.navy}
              strokeWidth={1.75}
            />
            <circle cy={-BASE} r={8} fill={c.navy} />
            {/* The hub's centre swells as the pulses leave. */}
            <circle
              cy={-BASE}
              r={8}
              fill={c.navy}
              className="motion-reduce:hidden"
            >
              <animate
                attributeName="r"
                dur={`${CYCLE}s`}
                begin="indefinite"
                values="8;11;8;8"
                keyTimes={beat}
              />
            </circle>
          </g>
        </svg>
      </svg>
      {/* Sits over the hub: hovering it replays the animation, and it marks
          where the hub is for the scroll check above. */}
      <span
        ref={hubRef}
        aria-hidden="true"
        onMouseEnter={play}
        className="absolute bottom-[18px] left-1/2 z-10 -ml-[22px] size-11 rounded-full max-md:bottom-[6px]"
      />
    </>
  );
}
