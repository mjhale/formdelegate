import type { ReactNode } from 'react';

// The editor's sections, in page order. The jump list beside the editor
// links to these ids.
export const editorSections = [
  { id: 'general-settings-heading', title: 'Basics' },
  { id: 'allowed-websites-heading', title: 'Websites' },
  { id: 'spam-filter-heading', title: 'Spam filtering' },
  { id: 'email-integrations-heading', title: 'Email' },
  { id: 'outbound-webhooks-heading', title: 'Webhooks' },
  { id: 'delete-form-heading', title: 'Delete form' },
] as const;

type SectionTitle = (typeof editorSections)[number]['title'];

// One settings section: an open card with its title, a line on what it
// controls, and its fields. Every section stays on the page, so nothing is
// hidden behind a disclosure.
export default function EditorSection({
  children,
  description,
  id,
  title,
  invalid = false,
}: {
  children: ReactNode;
  description?: ReactNode;
  id: string;
  title: SectionTitle;
  invalid?: boolean;
}) {
  return (
    <section
      id={id}
      aria-labelledby={`${id}-title`}
      data-invalid={invalid || undefined}
      className="min-w-0 scroll-mt-20 rounded-[18px] border border-fd-sand bg-white p-5 sm:p-8"
    >
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h2 id={`${id}-title`} className="text-lg font-semibold">
          {title}
        </h2>
        {invalid && <p className="text-meta text-[#b3261e]">Check settings</p>}
      </div>
      {description && (
        <div className="mt-1 max-w-[60ch] space-y-1.5 text-fd-slate">
          {description}
        </div>
      )}
      <div className="mt-6 flex min-w-0 flex-col gap-5 text-fd-navy">
        {children}
      </div>
    </section>
  );
}

export const editorLabelClass = 'font-medium text-fd-navy';
export const editorHintClass = 'text-meta text-fd-slate';
export const editorErrorClass = 'text-sm text-[#b3261e]';
