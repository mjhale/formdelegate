import type { ReactNode } from 'react';

// One band of the form editor: the heading and explanation on the left, the
// fields on the right. The columns stack when there isn't room for both.
export default function EditorSection({
  children,
  description,
  id,
  title,
}: {
  children: ReactNode;
  description: ReactNode;
  id: string;
  title: string;
}) {
  return (
    <section
      aria-labelledby={id}
      className="flex min-w-0 flex-wrap gap-x-10 gap-y-4 border-t border-fd-sand py-7"
    >
      <div className="min-w-0 flex-[1_1_220px]">
        <h2
          id={id}
          className="text-lg font-semibold tracking-[-0.01em] text-fd-navy"
        >
          {title}
        </h2>
        <div className="mt-1.5 space-y-2 text-fd-slate">{description}</div>
      </div>
      <div className="flex min-w-0 flex-[2_1_420px] flex-col gap-4">
        {children}
      </div>
    </section>
  );
}

// Shared class names for the editor's controls.
export const editorLabelClass = 'font-medium text-fd-navy';
export const editorHintClass = 'text-[13px] text-fd-slate';
export const editorErrorClass = 'text-sm text-[#b3261e]';
