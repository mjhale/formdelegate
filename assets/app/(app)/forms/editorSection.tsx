import {
  ChevronDown,
  Globe,
  Mail,
  ShieldCheck,
  SlidersHorizontal,
  Trash2,
  Webhook,
} from 'lucide-react';
import type { ReactNode } from 'react';

const icons = {
  Basics: SlidersHorizontal,
  Websites: Globe,
  'Spam filtering': ShieldCheck,
  Email: Mail,
  Webhooks: Webhook,
  'Delete form': Trash2,
};

// Native disclosures keep every registered input mounted while editing other sections.
export default function EditorSection({
  children,
  description,
  id,
  title,
  summary,
  initiallyOpen = false,
  invalid = false,
}: {
  children: ReactNode;
  description?: ReactNode;
  id: string;
  title: keyof typeof icons;
  summary?: string;
  initiallyOpen?: boolean;
  invalid?: boolean;
}) {
  const Icon = icons[title];
  const danger = title === 'Delete form';
  return (
    <details
      open={initiallyOpen}
      name={danger ? undefined : 'form-settings'}
      data-invalid={invalid || undefined}
      className={
        danger
          ? 'group/section mt-6 text-fd-slate'
          : 'group/section min-w-0 scroll-mt-16 border-b border-fd-line'
      }
    >
      <summary
        id={id}
        className={
          danger
            ? 'flex min-h-11 w-fit cursor-pointer list-none items-center gap-2 text-xs hover:text-brand [&::-webkit-details-marker]:hidden'
            : 'grid min-h-[60px] cursor-pointer list-none grid-cols-[24px_minmax(0,1fr)_18px] items-center gap-x-3 gap-y-1 py-3 hover:bg-[#fafaf9] sm:grid-cols-[24px_minmax(148px,36%)_minmax(0,1fr)_18px] sm:px-2 [&::-webkit-details-marker]:hidden'
        }
      >
        <Icon aria-hidden="true" size={danger ? 14 : 17} />
        <h2 className="font-medium">{title}</h2>
        {!danger && (
          <span
            className={`col-start-2 truncate text-[13px] group-open/section:hidden sm:col-start-3 ${invalid ? 'text-[#b3261e]' : 'text-fd-slate'}`}
          >
            {invalid ? 'Check settings' : summary}
          </span>
        )}
        <ChevronDown
          className="col-start-3 row-start-1 row-end-3 text-fd-slate group-open/section:rotate-180 sm:col-start-4 sm:row-end-2"
          size={16}
          aria-hidden="true"
        />
      </summary>
      <div className="flex min-w-0 flex-col gap-4 pb-6 pt-1 text-fd-navy sm:px-11">
        {description && (
          <div className="space-y-1.5 text-[13px] text-fd-slate">
            {description}
          </div>
        )}
        {children}
      </div>
    </details>
  );
}

export const editorLabelClass = 'font-medium text-fd-navy';
export const editorHintClass = 'text-meta text-fd-slate';
export const editorErrorClass = 'text-sm text-[#b3261e]';
