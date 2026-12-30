import type { ReactNode } from 'react';

import { palette as c } from '../tiles';

// Three drawings, each 384 by 320, of one request on its way from a form to a
// phone. On wide screens they sit edge to edge, so a card can fly from one
// drawing into the next. Positions here are where everything comes to rest;
// home.css moves the pieces into place.

const line = '#e3e8ee';
const muted = '#445167';

function Scene({ children }: { children: ReactNode }) {
  return (
    <svg
      className="block w-full overflow-visible font-sans"
      viewBox="0 0 384 320"
      aria-hidden="true"
    >
      {children}
    </svg>
  );
}

type CardProps = {
  x: number;
  y: number;
  width: number;
  height: number;
  radius: number;
  fill?: string;
  // 1 floats well above the page. Smaller values sit closer to it.
  lift?: number;
};

// Twelve steps from wide to tight, so faint that no edge shows.
const spreads = Array.from({ length: 12 }, (_, i) => 15 * (1 - i / 12) ** 1.6);

// The shadow is drawn from stacked shapes. An SVG or CSS blur would be redrawn
// on every frame while the card moves.
function Card({
  x,
  y,
  width,
  height,
  radius,
  fill = '#fff',
  lift = 1,
}: CardProps) {
  return (
    <>
      {spreads.map((step) => {
        const spread = step * lift;
        return (
          <rect
            key={step}
            x={x - spread}
            y={y - spread + 6 * lift}
            width={width + spread * 2}
            height={height + spread * 2}
            rx={radius + spread}
            fill={c.navy}
            opacity="0.0085"
          />
        );
      })}
      <rect x={x} y={y} width={width} height={height} rx={radius} fill={fill} />
    </>
  );
}

// The dotted path a card follows from the drawing on the left.
function Route({ d }: { d: string }) {
  return (
    <path
      className="route max-[960px]:hidden"
      d={d}
      fill="none"
      stroke={c.coral}
      strokeWidth="2.5"
      strokeLinecap="round"
      strokeDasharray="0.1 8"
    />
  );
}

export function RequestForm() {
  return (
    <Scene>
      <Card x={72} y={22} width={240} height={276} radius={18} />
      <text x="96" y="58" fontSize="17" fontWeight="650" fill={c.navy}>
        Repair request
      </text>
      <g fontSize="12" fontWeight="500" fill={muted}>
        <text x="96" y="86">
          Name
        </text>
        <text x="96" y="150">
          Message
        </text>
      </g>
      <g fill="#fff" stroke={line} strokeWidth="1.5">
        <rect x="96" y="94" width="192" height="36" rx="9" />
        <rect x="96" y="158" width="192" height="62" rx="9" />
      </g>
      <g fontSize="13.5" fill={c.navy}>
        <text className="typed typed-1" x="108" y="117">
          Lena Ortiz
        </text>
        <text className="typed typed-2" x="108" y="184">
          The platter slows down
        </text>
        <text className="typed typed-3" x="108" y="204">
          after ten minutes.
        </text>
      </g>
      <g className="send">
        <rect x="96" y="236" width="192" height="40" rx="11" fill={c.brick} />
        <g
          fontSize="14.5"
          fontWeight="600"
          fill="#fff"
          textAnchor="middle"
          stroke="none"
        >
          <text className="send-label" x="192" y="261">
            Send
          </text>
          <g className="sent-label opacity-0">
            <text x="201" y="261">
              Sent
            </text>
            <path
              d="M169 256l4 4 7.5-8"
              fill="none"
              stroke="#fff"
              strokeWidth="2.2"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </g>
        </g>
      </g>
      <g className="cursor">
        <path
          d="M250 256v21l5.2-4.7 3.5 7.9 4.3-1.9-3.5-7.7h7z"
          fill={c.navy}
          stroke="#fff"
          strokeWidth="1.8"
          strokeLinejoin="round"
        />
      </g>
    </Scene>
  );
}

function Row({
  y,
  initial,
  color,
  name,
  text,
  children,
}: {
  y: number;
  initial: string;
  color: string;
  name: string;
  text: string;
  children?: ReactNode;
}) {
  return (
    <>
      {/* Low enough that no row shades the one below. */}
      <Card x={60} y={y} width={264} height={54} radius={14} lift={0.45} />
      <circle cx="88" cy={y + 27} r="15" fill={color} />
      <text
        x="88"
        y={y + 32}
        fontSize="13.5"
        fontWeight="600"
        fill={c.navy}
        textAnchor="middle"
      >
        {initial}
      </text>
      <text x="114" y={y + 23.5} fontSize="13.5" fontWeight="600" fill={c.navy}>
        {name}
      </text>
      <text x="114" y={y + 40.5} fontSize="12" fill={muted}>
        {text}
      </text>
      {children}
    </>
  );
}

export function SavedRequests() {
  return (
    <Scene>
      <Route d="M-72 256C-14 256 -4 49 56 49" />
      <g className="folder">
        <path
          d="M100 252a10 10 0 0 1 10-10h42l10 10h112a10 10 0 0 1 10 10v36h-184z"
          fill={c.coral}
        />
        <g className="spam">
          <g transform="rotate(-3 192 252)">
            <Card x={114} y={226} width={156} height={52} radius={11} />
            <text x="128" y="247" fontSize="12.5" fontWeight="600" fill={muted}>
              Rank #1 on search!!!
            </text>
          </g>
        </g>
        <path
          d="M96 268a8 8 0 0 1 8-8h176a8 8 0 0 1 8 8l-4 36a10 10 0 0 1-10 9h-164a10 10 0 0 1-10-9z"
          fill={c.peach}
        />
        <text
          x="192"
          y="291"
          fontSize="13.5"
          fontWeight="600"
          fill={c.navy}
          textAnchor="middle"
        >
          Spam
        </text>
      </g>
      <g className="older older-2">
        <Row
          y={150}
          initial="O"
          color={c.peach}
          name="Olive Reed"
          text="Records sound too fast"
        />
      </g>
      <g className="older older-1">
        <Row
          y={86}
          initial="M"
          color={c.coral}
          name="Max Zhou"
          text="Left speaker cuts out"
        />
      </g>
      <g className="glide">
        <g className="rise">
          <Row
            y={22}
            initial="L"
            color={c.peach}
            name="Lena Ortiz"
            text="The platter slows down"
          >
            <g className="saved">
              <circle cx="300" cy="49" r="10" fill={c.navy} />
              <path
                d="M295.5 49.3l3.2 3.2 6-6.5"
                fill="none"
                stroke="#fff"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </g>
          </Row>
        </g>
      </g>
    </Scene>
  );
}

export function PhoneAlert() {
  return (
    <Scene>
      <Route d="M-56 49C6 49 0 170 66 170" />
      <g className="phone">
        <Card
          x={116}
          y={14}
          width={152}
          height={292}
          radius={30}
          fill={c.navy}
        />
        <clipPath id="phone-screen">
          <rect x="122" y="20" width="140" height="280" rx="24" />
        </clipPath>
        <g clipPath="url(#phone-screen)">
          <path d="M122 20h140v280h-140z" fill={c.peach} />
          <circle cx="240" cy="290" r="104" fill={c.coral} />
        </g>
        <rect x="172" y="29" width="40" height="11" rx="5.5" fill={c.navy} />
        <text
          className="font-display"
          x="192"
          y="88"
          fontSize="34"
          fontWeight="500"
          letterSpacing="-0.8"
          fill={c.navy}
          textAnchor="middle"
        >
          10:42
        </text>
      </g>
      <g className="chip chip-1">
        <Card x={248} y={228} width={92} height={38} radius={19} />
        <g fill="none" stroke={c.brick} strokeWidth="1.9">
          <rect x="263" y="240.5" width="17" height="13" rx="3" />
          <path d="M263.5 242.5l8 5.8 8-5.8" strokeLinejoin="round" />
        </g>
        <text x="288" y="251.5" fontSize="13" fontWeight="600" fill={c.navy}>
          Email
        </text>
      </g>
      <g className="chip chip-2">
        <Card x={34} y={248} width={114} height={38} radius={19} />
        <path
          d="M55 261.5l-5.5 5.5 5.5 5.5M64 261.5l5.5 5.5-5.5 5.5"
          fill="none"
          stroke={c.brick}
          strokeWidth="1.9"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <text x="78" y="271.5" fontSize="13" fontWeight="600" fill={c.navy}>
          Webhook
        </text>
      </g>
      <g className="glide">
        <g className="rise">
          <Card x={70} y={138} width={244} height={64} radius={17} />
          <rect x="83" y="151" width="38" height="38" rx="10" fill={c.brick} />
          <g fill="none" stroke="#fff" strokeWidth="2.2">
            <rect x="92" y="163" width="20" height="14.5" rx="3" />
            <path d="M92.5 165l9.5 7 9.5-7" strokeLinejoin="round" />
          </g>
          <text x="133" y="166" fontSize="13.5" fontWeight="600" fill={c.navy}>
            Lena Ortiz
          </text>
          <text x="300" y="166" fontSize="11.5" fill={muted} textAnchor="end">
            now
          </text>
          <text x="133" y="184" fontSize="12.5" fill={muted}>
            The platter slows down
          </text>
        </g>
      </g>
    </Scene>
  );
}
