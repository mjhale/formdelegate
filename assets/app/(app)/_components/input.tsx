import type { ComponentProps } from 'react';

import clsx from 'clsx';

// The site's 44px text field: a 10px radius, a grey border and a navy focus
// ring. `compact` is 36px tall; `search` leaves room for a leading icon.
export const inputBaseClass =
  'w-full rounded-[10px] border border-[#d5dbe3] bg-white text-[15px] text-fd-navy outline-hidden transition-shadow placeholder:text-[#6b7686] focus:border-fd-navy focus:ring-2 focus:ring-fd-coral/60 disabled:cursor-not-allowed disabled:bg-[#fafbfc] disabled:text-fd-slate';

export function Input({
  className,
  compact = false,
  search = false,
  ...props
}: ComponentProps<'input'> & { compact?: boolean; search?: boolean }) {
  return (
    <input
      className={clsx(
        inputBaseClass,
        compact ? 'min-h-9 py-1.5' : 'min-h-11 py-2.5',
        search ? 'pl-[38px] pr-3.5' : 'px-3.5',
        className
      )}
      {...props}
    />
  );
}
