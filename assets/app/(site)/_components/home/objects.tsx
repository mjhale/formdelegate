import { palette as c } from '../tiles';

const objectClass =
  'block w-[54%] overflow-visible max-[720px]:w-full max-[720px]:max-w-[154px]';

// The key travels just far enough to cover its lower edge.
export function SendKey() {
  return (
    <svg
      className="block w-full overflow-visible"
      viewBox="0 0 240 168"
      aria-hidden="true"
    >
      <rect x="9" y="46" width="222" height="94" rx="47" fill={c.brick} />
      <g className="keycap">
        <rect x="9" y="35" width="222" height="94" rx="47" fill={c.navy} />
        <text
          className="font-display text-[49px] font-semibold tracking-[-0.026em]"
          x="88"
          y="99"
          textAnchor="middle"
          fill={c.cream}
        >
          Send
        </text>
        <path
          className="origin-[182px_82px] max-[720px]:rotate-90"
          d="M161 82H201M183 64L201 82L183 100"
          fill="none"
          stroke={c.coral}
          strokeWidth="8"
        />
      </g>
    </svg>
  );
}

function Slip() {
  return (
    <>
      <path d="M94 114H211V123H94Z" fill={c.coral} />
      <path d="M191 114H211V134Z" fill={c.flame} />
    </>
  );
}

export function FilingPress() {
  return (
    <svg className={objectClass} viewBox="0 0 240 168" aria-hidden="true">
      <path
        d="M43 140V59A48 48 0 0 1 91 11H142V54H113A29 29 0 0 0 84 83V140Z"
        fill={c.navy}
      />
      <path d="M43 68H84V128A41 41 0 0 1 43 87Z" fill={c.flame} />
      <g className="head">
        <path d="M140 37H162V90H140Z" fill={c.navy} />
        <path d="M115 93A36 21 0 0 1 187 93Z" fill={c.brick} />
        <path d="M111 93H191V102H111Z" fill={c.navy} />
      </g>
      <path d="M72 11H149A48 48 0 0 1 197 59H72Z" fill={c.flame} />
      <path d="M149 11A48 48 0 0 1 197 59H149Z" fill={c.coral} />
      <path d="M23 132H201V150H41A18 18 0 0 1 23 132Z" fill={c.navy} />
      <path d="M84 123H193V132H84Z" fill={c.brick} />
      {/* A new slip replaces the stamped one in a single, forward feed. */}
      <svg
        x="84"
        y="110"
        width="143"
        height="27"
        viewBox="84 110 143 27"
        overflow="hidden"
      >
        <g className="print-paper">
          <Slip />
          <g transform="translate(-144 0)">
            <Slip />
          </g>
          <path
            className="ink opacity-0"
            d="M127 114H143V123H127Z"
            fill={c.navy}
          />
        </g>
      </svg>
      <g className="flywheel origin-[72px_53px]">
        <circle cx="72" cy="53" r="47" fill={c.navy} />
        <path d="M25 53A47 47 0 0 1 119 53Z" fill={c.brick} />
        <path d="M72 6A47 47 0 0 1 119 53H72Z" fill={c.coral} />
        <g fill="none" strokeWidth="10">
          <path d="M72 24A29 29 0 0 0 43 53" stroke={c.peach} />
          <path d="M101 53A29 29 0 0 1 72 82" stroke={c.coral} />
        </g>
        <circle cx="72" cy="53" r="13" fill={c.cream} />
      </g>
    </svg>
  );
}

export function InboxBell() {
  return (
    <svg className={objectClass} viewBox="0 0 240 168" aria-hidden="true">
      <g className="plunger" fill={c.navy}>
        <rect x="114" y="16" width="12" height="30" />
        <rect x="99" y="9" width="42" height="14" rx="7" />
      </g>
      <g className="chime origin-[120px_126px]">
        <path d="M37 132V119A83 83 0 0 1 203 119V132Z" fill={c.coral} />
        <path d="M120 36A83 83 0 0 1 203 119V132H120Z" fill={c.flame} />
        <path
          d="M58 113A62 62 0 0 1 111 57"
          fill="none"
          stroke={c.peach}
          strokeWidth="11"
        />
      </g>
      <path
        d="M24 150A24 24 0 0 1 48 126H192A24 24 0 0 1 216 150Z"
        fill={c.navy}
      />
      <path
        className="ring-lines origin-[120px_119px] opacity-0"
        d="M38 62A100 100 0 0 1 76 29M164 29A100 100 0 0 1 202 62"
        fill="none"
        stroke={c.brick}
        strokeWidth="7"
      />
    </svg>
  );
}

export function Rail({ order }: { order: 1 | 2 }) {
  return (
    <span
      className={`rail pointer-events-none bg-brand/60 line-${order}`}
      aria-hidden="true"
    >
      <span className="post absolute inset-0 opacity-0">
        <svg
          viewBox="0 0 36 24"
          className="absolute top-1/2 left-0 w-[clamp(24px,2.6vw,36px)] max-w-none -translate-1/2 max-[720px]:top-0 max-[720px]:left-1/2 max-[720px]:w-6"
        >
          <path fill={c.brick} d="M0 0H36V24H0Z" />
          <path fill={c.flame} d="M0 24L18 7L36 24Z" />
          <path fill={c.peach} d="M0 0H36L18 15Z" />
          {order === 2 && (
            <>
              <circle cx="18" cy="14" r="5.5" fill={c.navy} />
              <circle cx="18" cy="14" r="1.9" fill={c.coral} />
            </>
          )}
        </svg>
      </span>
    </span>
  );
}
