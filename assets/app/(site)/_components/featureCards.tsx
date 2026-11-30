import { Tile, palette as c } from './tiles';

const card =
  'flex min-w-0 flex-col overflow-hidden rounded-[18px] border border-fd-sand bg-white';

function CardText({ title, body }: { title: string; body: string }) {
  return (
    <div className="px-7 pb-[26px] pt-[22px]">
      <h3 className="text-[19px] font-semibold tracking-[-0.01em]">{title}</h3>
      <p className="mt-1.5 text-[15px] text-fd-slate">{body}</p>
    </div>
  );
}

const inboxRows = [
  ['ada@example.com', 'Contact', 'now'],
  ['sam@example.org', 'Sign-up', '12m'],
  ['lee@example.net', 'Feedback', '1h'],
];

function Arrow() {
  return (
    <svg width="28" height="12" viewBox="0 0 28 12" aria-hidden="true">
      <path
        d="M0 6h24m-5-5 5 5-5 5"
        fill="none"
        stroke="#13203a"
        strokeWidth="1.5"
      />
    </svg>
  );
}

export default function FeatureCards() {
  return (
    <section
      aria-label="Features"
      className="mx-auto max-w-[1200px] px-6 pb-28 pt-24"
    >
      <div className="flex flex-wrap gap-5">
        <article className={`${card} flex-[2_1_560px]`}>
          <div
            className="bg-fd-blush px-5 pt-5 sm:px-7 sm:pt-7"
            aria-hidden="true"
          >
            <div className="rounded-t-xl bg-white pt-1.5">
              {inboxRows.map(([email, form, time], index) => (
                <div
                  key={email}
                  className={`grid grid-cols-[minmax(0,1fr)_auto] gap-3 px-3.5 py-3 text-sm min-[360px]:grid-cols-[minmax(0,1fr)_64px_32px] sm:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)_60px] sm:px-[18px] ${index > 0 ? 'border-t border-[#eef1f5]' : ''}`}
                >
                  <span className="truncate font-medium">{email}</span>
                  <span className="text-fd-slate">{form}</span>
                  <span className="text-right text-fd-slate max-[359px]:hidden">
                    {time}
                  </span>
                </div>
              ))}
            </div>
          </div>
          <CardText
            title="One inbox"
            body="Search and export every submission."
          />
        </article>

        <article className={`${card} flex-[1_1_320px]`}>
          <div
            className="flex flex-1 flex-col justify-center gap-2.5 bg-fd-blush p-7"
            aria-hidden="true"
          >
            <div className="flex justify-between gap-2.5 rounded-[10px] bg-white px-3.5 py-3 text-[13px]">
              <span className="text-[#6b7686] line-through">
                CHEAP followers!!!
              </span>
              <span className="font-geist-mono text-[11px] text-[#9a3a33]">
                filtered
              </span>
            </div>
            <div className="flex justify-between gap-2.5 rounded-[10px] bg-white px-3.5 py-3 text-[13px]">
              <span>Question about invoices</span>
              <span className="font-geist-mono text-[11px] text-[#2f7d58]">
                delivered
              </span>
            </div>
          </div>
          <CardText title="No spam" body="Filtered automatically." />
        </article>

        <article className={`${card} flex-[1_1_320px]`}>
          <div
            className="flex flex-1 flex-col justify-center bg-fd-blush p-7"
            aria-hidden="true"
          >
            <div className="flex flex-col gap-1.5 rounded-[10px] bg-white p-3.5 text-[13px]">
              <span className="text-fd-slate">To: you, your team</span>
              <span className="font-semibold">New submission: Contact</span>
            </div>
          </div>
          <CardText
            title="Email your team"
            body="As many recipients as you need."
          />
        </article>

        <article className={`${card} flex-[2_1_560px]`}>
          <div
            className="relative flex min-h-[150px] flex-1 items-center overflow-hidden"
            aria-hidden="true"
          >
            <svg
              viewBox="0 0 800 160"
              preserveAspectRatio="xMaxYMid slice"
              className="absolute inset-0 h-full w-full"
            >
              <rect width="800" height="160" fill="#fbeee3" />
              <Tile tile={{ col: 2, shape: 'br', fill: c.coral }} size={160} />
              <Tile
                tile={{ col: 3, bg: c.navy, shape: 'dot', fill: c.flame }}
                size={160}
              />
              <Tile
                tile={{ col: 4, bg: c.brick, shape: 'tl', fill: c.peach }}
                size={160}
              />
            </svg>
            <div className="relative flex flex-wrap items-center gap-2.5 p-7">
              <span className="rounded-full bg-white px-4 py-2.5 text-sm font-medium">
                Submission
              </span>
              <Arrow />
              <span className="rounded-full bg-white px-4 py-2.5 text-sm font-medium">
                Webhook
              </span>
              <Arrow />
              <span className="rounded-full bg-fd-navy px-4 py-2.5 text-sm font-medium text-white">
                AI workflow
              </span>
            </div>
          </div>
          <CardText
            title="Integrations and AI"
            body="Send submissions to your tools and workflows."
          />
        </article>
      </div>
    </section>
  );
}
