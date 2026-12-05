// Shared class names for the signed-in app, in the marketing site's system
// (the `fd` colours in tailwind.config.js, Geist and Geist Mono).

// Geist Mono capitals. There is no class merging here, so a label with its
// own size, tracking or colour starts from this, not from monoLabelClass.
export const monoTypeClass = 'font-geist-mono uppercase';

// A small uppercase label in Geist Mono: eyebrows, section names, field keys.
export const monoLabelClass = `${monoTypeClass} text-[11px] tracking-[0.08em] text-fd-slate`;

const pillBase =
  'inline-flex min-h-11 items-center justify-center gap-2 whitespace-nowrap rounded-full border px-3.5 text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand disabled:cursor-not-allowed disabled:opacity-45 [&_svg]:size-4 [&_svg]:shrink-0';

// A white pill with a grey border, the default action.
export const pillClass = `${pillBase} border-[#d5dbe3] bg-white text-fd-navy enabled:hover:border-fd-slate`;

// A navy pill, the main action in a group.
export const primaryPillClass = `${pillBase} border-fd-navy bg-fd-navy text-white enabled:hover:bg-fd-night`;

// A round 44px icon button with a grey border.
export const iconPillClass =
  'inline-grid size-11 shrink-0 place-items-center rounded-full border border-[#d5dbe3] bg-white text-fd-navy transition-colors enabled:hover:border-fd-slate focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand disabled:cursor-not-allowed disabled:opacity-45 [&_svg]:size-4';

export function initials(value: string) {
  const parts = value.trim().split(/\s+/).filter(Boolean);

  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[parts.length - 1][0]}`.toLocaleUpperCase();
  }

  return value.slice(0, 2).toLocaleUpperCase();
}

// The site's underlined text link: coral underline, 44px tap height.
export const appTextLinkClass =
  'inline-flex min-h-11 items-center font-medium text-fd-navy underline decoration-fd-coral decoration-2 underline-offset-4 hover:text-brand focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand';

// Small status chips in Geist Mono.
const tagBase =
  'inline-block whitespace-nowrap rounded px-2 py-[3px] font-geist-mono text-[11px] leading-[1.4]';

export const tagClasses = {
  neutral: `${tagBase} bg-[#eef1f5] text-fd-slate`,
  success: `${tagBase} bg-[#eef5ee] text-[#2c6b3d]`,
  warning: `${tagBase} bg-fd-peach text-fd-navy`,
  danger: `${tagBase} bg-[#fdecea] text-[#8d302b]`,
} as const;

export type TagTone = keyof typeof tagClasses;
