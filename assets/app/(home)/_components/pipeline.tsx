import { LogoMark } from './logo';
import { Tile, palette as c, type TileSpec } from './tiles';

const destinations: {
  name: string;
  status: string;
  icon: Omit<TileSpec, 'col' | 'row'>;
}[] = [
  {
    name: 'Email',
    status: 'Sent',
    icon: { bg: c.navy, shape: 'tl', fill: c.coral },
  },
  {
    name: 'Webhook',
    status: '200 OK',
    icon: { bg: c.brick, shape: 'dot', fill: c.peach },
  },
  {
    name: 'AI workflow',
    status: 'Done',
    icon: { bg: c.coral, shape: 'hB', fill: c.navy },
  },
];

const tag = 'text-fd-coral';
const attr = 'text-[#9fb0c8]';

function CodeCard() {
  return (
    <figure className="m-0 flex min-w-0 flex-col overflow-hidden rounded-2xl bg-fd-navy shadow-[0_30px_60px_-20px_rgba(19,32,58,0.5)]">
      <figcaption className="flex items-center gap-2 border-b border-white/10 px-[18px] py-3.5 font-geist-mono text-xs text-[#9fb0c8]">
        <span
          aria-hidden="true"
          className="size-2.5 rounded-full bg-[#34445f]"
        />
        <span
          aria-hidden="true"
          className="size-2.5 rounded-full bg-[#34445f]"
        />
        <span
          aria-hidden="true"
          className="size-2.5 rounded-full bg-[#34445f]"
        />
        <span className="ml-2">contact.html</span>
      </figcaption>
      <pre className="m-0 flex-1 whitespace-pre-wrap break-words px-[22px] pb-[26px] pt-[22px] font-geist-mono text-sm leading-[1.75] text-[#d7e0ee]">
        <span className={tag}>{'<form'}</span>{' '}
        <span className="rounded bg-fd-coral/15 px-1 py-0.5 text-[#ffd9c6]">
          action="https://www.formdelegate.com/f/7c1e…"
        </span>
        {'\n      '}
        <span className={attr}>method="POST"</span>
        <span className={tag}>{'>'}</span>
        {'\n  '}
        <span className={tag}>{'<input'}</span>{' '}
        <span className={attr}>name="email" type="email"</span>
        <span className={tag}>{'>'}</span>
        {'\n  '}
        <span className={tag}>{'<textarea'}</span>{' '}
        <span className={attr}>name="message"</span>
        <span className={tag}>{'></textarea>'}</span>
        {'\n  '}
        <span className={tag}>{'<button>'}</span>Send
        <span className={tag}>{'</button>'}</span>
        {'\n'}
        <span className={tag}>{'</form>'}</span>
      </pre>
    </figure>
  );
}

function Connector() {
  const port =
    'absolute size-3 rounded-full border-[3px] border-white bg-fd-coral';

  return (
    <div
      aria-hidden="true"
      className="relative z-[2] flex h-[72px] items-center justify-center lg:h-auto"
    >
      <span className="absolute -bottom-1.5 -top-1.5 left-1/2 -ml-px w-0.5 bg-fd-coral lg:-left-1.5 lg:-right-1.5 lg:bottom-auto lg:top-1/2 lg:ml-0 lg:-mt-px lg:h-0.5 lg:w-auto" />
      <span
        className={`${port} -top-1.5 left-1/2 -ml-1.5 lg:-left-1.5 lg:top-1/2 lg:-mt-1.5 lg:ml-0`}
      />
      <span className="relative flex size-[60px] items-center justify-center rounded-full border-2 border-fd-coral bg-white shadow-[0_12px_28px_-10px_rgba(19,32,58,0.45)]">
        <LogoMark size={26} />
      </span>
      <svg
        width="12"
        height="12"
        viewBox="0 0 12 12"
        className="absolute bottom-2.5 left-1/2 -ml-1.5 rotate-90 lg:bottom-auto lg:left-auto lg:right-2.5 lg:top-1/2 lg:-mt-1.5 lg:ml-0 lg:rotate-0"
      >
        <path
          d="M3 1.5 8 6l-5 4.5"
          fill="none"
          stroke="#f3a07f"
          strokeWidth="2.2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
      <span
        className={`${port} -bottom-1.5 left-1/2 -ml-1.5 lg:-right-1.5 lg:bottom-auto lg:left-auto lg:top-1/2 lg:-mt-1.5 lg:ml-0`}
      />
    </div>
  );
}

function SubmissionCard() {
  return (
    <div className="flex min-w-0 flex-col overflow-hidden rounded-2xl bg-white shadow-[0_30px_60px_-20px_rgba(19,32,58,0.45)]">
      <div className="flex items-center justify-between gap-3 border-b border-fd-line px-[18px] py-3">
        <span className="flex items-center gap-2.5 text-sm font-semibold">
          <span
            aria-hidden="true"
            className="size-2 rounded-full bg-[#2f9e6b]"
          />
          New submission
        </span>
        <span className="text-[13px] text-fd-slate">just now</span>
      </div>
      <div className="flex-1 px-[22px] pb-[22px] pt-[18px]">
        <p className="text-[15px] leading-normal">
          “Could we set up a call next week?”
        </p>
        <p className="mt-1 text-[13px] text-fd-slate">ada@example.com</p>
        <ul className="mt-5 flex flex-col gap-2">
          {destinations.map((destination) => (
            <li
              key={destination.name}
              className="flex items-center justify-between rounded-[10px] border border-fd-line px-3.5 py-3 text-sm"
            >
              <span className="flex items-center gap-2.5 font-semibold">
                <span
                  aria-hidden="true"
                  className="flex size-5 overflow-hidden rounded-[5px]"
                >
                  <svg width="20" height="20" viewBox="0 0 160 160">
                    <Tile tile={destination.icon} size={160} />
                  </svg>
                </span>
                {destination.name}
              </span>
              <span className="font-medium text-[#2f7d58]">
                {destination.status}
              </span>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

export default function Pipeline() {
  return (
    <div className="mt-[72px] grid grid-cols-1 lg:grid-cols-[minmax(0,1.15fr)_96px_minmax(0,1fr)]">
      <CodeCard />
      <Connector />
      <SubmissionCard />
    </div>
  );
}
