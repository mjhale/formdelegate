import PageHeader from './pageHeader';

// Shared frame for the long-form legal pages. The policy text itself is
// passed in unchanged; this only sets its typography.
export default function LegalPage({
  title,
  lead,
  art,
  children,
}: {
  title: string;
  lead: string;
  art: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <>
      <PageHeader eyebrow="Legal" title={title} lead={lead} art={art} />
      <div className="mx-auto max-w-[1200px] px-6 py-16">
        <div className="flex max-w-[760px] flex-col gap-y-10 text-[17px] leading-[1.65] text-[#3b4658] [&_a]:font-medium [&_a]:text-fd-navy [&_a]:decoration-fd-coral [&_a]:decoration-2 [&_a]:underline-offset-4 [&_h2]:text-2xl [&_h2]:font-semibold [&_h2]:leading-tight [&_h2]:tracking-[-0.02em] [&_h2]:text-fd-navy [&_h3]:text-[19px] [&_h3]:font-semibold [&_h3]:text-fd-navy [&_li]:mt-2 [&_ul]:list-outside [&_ul]:pl-5">
          {children}
        </div>
      </div>
    </>
  );
}
