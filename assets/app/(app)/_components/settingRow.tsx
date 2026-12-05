import type { ReactNode } from 'react';

// A row in a settings card: what the setting is on the left, its value or
// action on the right. On narrow screens the value drops below.
export default function SettingRow({
  children,
  hint,
  label,
}: {
  children?: ReactNode;
  hint?: ReactNode;
  label: ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-center gap-x-6 gap-y-2.5 px-5 py-4 [&+&]:border-t [&+&]:border-fd-line">
      <div className="min-w-0 flex-[1_1_220px]">
        <p className="font-semibold">{label}</p>
        {hint && <p className="mt-0.5 text-[13px] text-fd-slate">{hint}</p>}
      </div>
      {children && (
        <div className="flex min-w-0 flex-[2_1_280px] flex-wrap items-center justify-end gap-x-4 gap-y-2.5">
          {children}
        </div>
      )}
    </div>
  );
}
