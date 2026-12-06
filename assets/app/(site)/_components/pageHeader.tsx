// Header for the inner marketing pages: a title block with a piece of
// mid-century art beside it (below it on small screens).
export default function PageHeader({
  eyebrow,
  title,
  lead,
  art,
}: {
  eyebrow: string;
  title: React.ReactNode;
  lead: string;
  art: React.ReactNode;
}) {
  return (
    <section className="relative overflow-hidden border-b border-fd-sand">
      <div className="relative mx-auto max-w-[1200px] px-6 pb-14 pt-16 lg:pb-20 lg:pt-20">
        <div className="lg:max-w-[54%]">
          <p className="font-medium text-xs uppercase tracking-[0.06em] text-brand">
            {eyebrow}
          </p>
          <h1 className="mt-4 font-display text-display-md font-semibold">
            {title}
          </h1>
          <p className="mt-5 max-w-[520px] text-lg leading-[1.5] text-fd-slate">
            {lead}
          </p>
        </div>
      </div>
      <div className="relative h-28 lg:absolute lg:inset-y-0 lg:right-0 lg:h-auto lg:w-[40%]">
        {art}
      </div>
    </section>
  );
}
