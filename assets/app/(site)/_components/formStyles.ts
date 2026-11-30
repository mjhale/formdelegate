// Shared form styles for the public pages (sign-up, sign-in, contact).

export const fieldClass = 'flex flex-col gap-1.5';

export const labelClass = 'text-sm font-medium text-fd-navy';

export const inputClass =
  'w-full appearance-none rounded-[10px] border border-[#d5dbe3] bg-white px-3.5 py-2.5 text-base text-fd-navy outline-none transition-shadow focus:border-fd-navy focus:ring-2 focus:ring-fd-coral/60';

export const errorClass = 'text-sm text-[#b3261e]';

export const alertClass =
  'rounded-[10px] border border-[#f1c4bf] bg-[#fdecea] p-3.5 text-sm text-[#8d302b]';

export const primaryButtonClass =
  'inline-flex min-h-12 w-full cursor-pointer items-center justify-center rounded-full bg-fd-navy px-[22px] text-base font-medium text-white transition-colors hover:bg-fd-night focus:outline-hidden focus-visible:ring-2 focus-visible:ring-fd-coral focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60 aria-disabled:cursor-not-allowed aria-disabled:opacity-60';

export const textLinkClass =
  'font-medium text-fd-navy underline decoration-fd-coral decoration-2 underline-offset-4 hover:text-brand';

// For a text link that is the only route to a page ("Sign up", "Reset it"):
// the same look, with a 44px-tall hit area that does not move the text.
export const tapLinkClass = `-my-3 inline-block py-3 ${textLinkClass}`;
