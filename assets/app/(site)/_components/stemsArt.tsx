'use client';

import { useCallback, useEffect, useRef } from 'react';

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

// One run of the animation: a ring closes in on the hub (a submission
// arriving), the hub beats, then a streak of light runs up every stem at the
// same speed. As each streak lands, its cup sweeps open into a full circle,
// a dot settles in its centre and a ring ripples outward.
const CYCLE = 5.4; // seconds
const INTAKE = 0.6; // seconds before the streaks leave the hub
const SPEED = 600; // pixels per second
const STREAK = 110; // length of each streak, in pixels
const SCROLL_DELAY = 350; // milliseconds between scrolling in and playing
// Playing it again first runs the whole thing backwards, much faster: dots
// shrink, cups fold shut and the streaks run back down into the hub.
const REWIND = 1.3; // seconds

function stemLength(x: number, height: number) {
  if (x === 0) {
    return height - BASE;
  }

  const turn = Math.min(90, Math.max(20, Math.abs(x) * 0.3));

  // Vertical run, the rounded turn (about 1.62 x its radius), then the base.
  return height - BASE - turn + 1.62 * turn + (Math.abs(x) - turn);
}

const t = (value: number) => value.toFixed(3);
// A moment of the run, as the matching moment of the rewind.
const back = (value: number) => t(1 - value);

// Key moments for one stem, as fractions of the whole run.
function stemTiming(x: number, height: number) {
  const length = stemLength(x, height);
  const start = INTAKE / CYCLE;
  // When the streak's head reaches the cup.
  const arrive = Math.min(0.8, start + length / SPEED / CYCLE);

  return { length, start, arrive };
}

// Dot that settles in the middle of a filled cup: always a contrasting colour.
function centreColor(fill: string) {
  if (fill === c.navy) {
    return c.coral;
  }

  return fill === c.peach || fill === c.coral ? c.navy : c.cream;
}

const EASE = '0.3 0 0.2 1';
const LINEAR = '0 0 1 1';

const beat = `0;${(INTAKE / CYCLE).toFixed(3)};${((INTAKE + 0.5) / CYCLE).toFixed(3)};1`;

export default function StemsArt() {
  const svgRef = useRef<SVGSVGElement>(null);
  const hubRef = useRef<HTMLSpanElement>(null);

  const phase = useRef<'fresh' | 'busy' | 'played'>('fresh');
  const phaseTimer = useRef<ReturnType<typeof setTimeout>>(undefined);

  // The animation plays once each time it is triggered: a moment after the
  // hub scrolls into view, and whenever the pointer moves onto the hub. If it
  // has already played, it rewinds first and then plays straight away.
  const play = useCallback(() => {
    const begin = (selector: string) => {
      svgRef.current
        ?.querySelectorAll<SVGAnimationElement>(selector)
        .forEach((animation) => animation.beginElement());
    };

    if (phase.current === 'busy') {
      return;
    }

    const forward = () => {
      begin('animate:not(.rewind)');
      phaseTimer.current = setTimeout(() => {
        phase.current = 'played';
      }, CYCLE * 1000);
    };

    if (phase.current === 'played') {
      begin('animate.rewind');
      phaseTimer.current = setTimeout(forward, REWIND * 1000);
    } else {
      forward();
    }

    phase.current = 'busy';
  }, []);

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
      // Only counts once the hub has cleared the bottom edge of the screen.
      { rootMargin: '0px 0px -8% 0px' }
    );

    observer.observe(hub);

    return () => {
      clearTimeout(timer);
      clearTimeout(phaseTimer.current);
      observer.disconnect();
    };
  }, [play]);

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
                const { length, start, arrive } = stemTiming(
                  stem.x,
                  stem.height
                );
                // The stem paths run cup-to-hub and are measured as length 1,
                // so the streak starts past the hub end and slides to the cup.
                const streak = STREAK / length;
                const drained = Math.min(0.99, arrive + streak / 2);
                const values = `-1.05;-1.05;0;${t(streak + 0.05)};${t(streak + 0.05)}`;
                const keyTimes = `0;${t(start)};${t(arrive)};${t(drained)};1`;

                return [
                  { width: 10, opacity: 0.22 },
                  { width: 3.5, opacity: 1 },
                ].map((layer) => (
                  <path
                    key={`streak-${stem.x}-${layer.width}`}
                    d={stemPath(stem.x, stem.height)}
                    pathLength={1}
                    fill="none"
                    stroke={c.flame}
                    strokeWidth={layer.width}
                    strokeOpacity={layer.opacity}
                    strokeLinecap="round"
                    strokeDasharray={`${t(streak)} 3`}
                    strokeDashoffset={-1.05}
                  >
                    <animate
                      attributeName="stroke-dashoffset"
                      dur={`${CYCLE}s`}
                      begin="indefinite"
                      calcMode="spline"
                      values={values}
                      keyTimes={keyTimes}
                      keySplines={`${LINEAR};0.35 0 0.35 1;${LINEAR};${LINEAR}`}
                    />
                    <animate
                      className="rewind"
                      attributeName="stroke-dashoffset"
                      dur={`${REWIND}s`}
                      begin="indefinite"
                      calcMode="spline"
                      values={`${t(streak + 0.05)};${t(streak + 0.05)};0;-1.05;-1.05`}
                      keyTimes={`0;${back(drained)};${back(arrive)};${back(start)};1`}
                      keySplines={`${LINEAR};${LINEAR};0.35 0 0.35 1;${LINEAR}`}
                    />
                  </path>
                ));
              })}
            </g>
            {stems.map((stem) => (
              <path
                key={`cup-${stem.x}`}
                d={`M${stem.x - stem.r} ${-stem.height}A${stem.r} ${stem.r} 0 0 0 ${stem.x + stem.r} ${-stem.height}Z`}
                fill={stem.fill}
              />
            ))}
            {/* Delivered: as its streak lands, each cup sweeps open from one
                side to the other into a full circle, a ring ripples out from
                it and a dot settles in its centre. The circle and dot stay
                until the animation is played again. */}
            <g className="motion-reduce:hidden">
              {stems.map((stem) => {
                const { arrive } = stemTiming(stem.x, stem.height);
                const y = -stem.height;
                const half = stem.r / 2;
                // A thick arc at half the radius covers the top half-disc, so
                // revealing the stroke sweeps it open like a fan. It starts
                // 1.5px below the flat edge to overlap the lower half and
                // avoid a hairline between the two.
                const sweepsFromLeft = stem.x <= 0;
                const from = sweepsFromLeft ? stem.x - half : stem.x + half;
                const to = sweepsFromLeft ? stem.x + half : stem.x - half;
                const arc = `M${from} ${y + 1.5}V${y}A${half} ${half} 0 0 ${sweepsFromLeft ? 1 : 0} ${to} ${y}V${y + 1.5}`;
                const dot = stem.r * 0.3;

                return (
                  <g key={`bloom-${stem.x}`}>
                    <circle
                      cx={stem.x}
                      cy={y}
                      r={stem.r}
                      fill="none"
                      stroke={stem.fill}
                      strokeWidth={2}
                      opacity={0}
                    >
                      <animate
                        attributeName="r"
                        dur={`${CYCLE}s`}
                        begin="indefinite"
                        calcMode="spline"
                        values={`${stem.r};${stem.r};${t(stem.r * 1.9)};${t(stem.r * 1.9)}`}
                        keyTimes={`0;${t(arrive + 0.05)};${t(arrive + 0.19)};1`}
                        keySplines={`${LINEAR};0.1 0.6 0.3 1;${LINEAR}`}
                      />
                      <animate
                        attributeName="opacity"
                        dur={`${CYCLE}s`}
                        begin="indefinite"
                        values="0;0;0.6;0;0"
                        keyTimes={`0;${t(arrive + 0.05)};${t(arrive + 0.06)};${t(arrive + 0.19)};1`}
                      />
                    </circle>
                    <path
                      d={arc}
                      pathLength={1}
                      fill="none"
                      stroke={stem.fill}
                      strokeWidth={stem.r}
                      strokeDasharray="1 1"
                      strokeDashoffset={1}
                    >
                      <animate
                        attributeName="stroke-dashoffset"
                        dur={`${CYCLE}s`}
                        begin="indefinite"
                        fill="freeze"
                        calcMode="spline"
                        values="1;1;0;0"
                        keyTimes={`0;${t(arrive)};${t(arrive + 0.085)};1`}
                        keySplines={`${LINEAR};${EASE};${LINEAR}`}
                      />
                      <animate
                        className="rewind"
                        attributeName="stroke-dashoffset"
                        dur={`${REWIND}s`}
                        begin="indefinite"
                        fill="freeze"
                        calcMode="spline"
                        values="0;0;1;1"
                        keyTimes={`0;${back(arrive + 0.085)};${back(arrive)};1`}
                        keySplines={`${LINEAR};${EASE};${LINEAR}`}
                      />
                    </path>
                    <circle
                      cx={stem.x}
                      cy={y}
                      r={0}
                      fill={centreColor(stem.fill)}
                    >
                      <animate
                        attributeName="r"
                        dur={`${CYCLE}s`}
                        begin="indefinite"
                        fill="freeze"
                        calcMode="spline"
                        values={`0;0;${t(dot * 1.45)};${t(dot)};${t(dot)}`}
                        keyTimes={`0;${t(arrive + 0.06)};${t(arrive + 0.11)};${t(arrive + 0.16)};1`}
                        keySplines={`${LINEAR};0.2 0.8 0.3 1;0.4 0 0.6 1;${LINEAR}`}
                      />
                      <animate
                        className="rewind"
                        attributeName="r"
                        dur={`${REWIND}s`}
                        begin="indefinite"
                        fill="freeze"
                        values={`${t(dot)};${t(dot)};0;0`}
                        keyTimes={`0;${back(arrive + 0.16)};${back(arrive + 0.06)};1`}
                      />
                    </circle>
                  </g>
                );
              })}
            </g>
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
                {/* Rewinding: the ring opens back out as the streaks return. */}
                <animate
                  className="rewind"
                  attributeName="r"
                  dur={`${REWIND}s`}
                  begin="indefinite"
                  values="15;15;46"
                  keyTimes={`0;${back(INTAKE / CYCLE)};1`}
                />
                <animate
                  className="rewind"
                  attributeName="opacity"
                  dur={`${REWIND}s`}
                  begin="indefinite"
                  values="0;0;0.8;0"
                  keyTimes={`0;${back(INTAKE / CYCLE)};${back(INTAKE / CYCLE / 2)};1`}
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
      {/* Sits over the hub: hovering it with a mouse replays the animation
          (a tap does nothing), and it marks where the hub is for the scroll
          check above. */}
      <span
        ref={hubRef}
        aria-hidden="true"
        onPointerEnter={(event) => {
          if (event.pointerType === 'mouse') play();
        }}
        className="absolute bottom-[18px] left-1/2 z-10 -ml-[22px] size-11 rounded-full max-md:bottom-[6px]"
      />
    </>
  );
}
