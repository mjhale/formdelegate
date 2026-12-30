export const wrapClass =
  'relative mx-auto w-full max-w-[1200px] px-6 max-[390px]:px-[19px]';

export const headingClass =
  'text-balance font-display text-[clamp(42px,4.05vw,58px)] leading-[1.07] font-medium tracking-[-0.033em] max-[831px]:text-[38px] max-[486px]:text-[clamp(31px,9.35vw,42px)]';

export const focusClass =
  'focus-visible:outline-3 focus-visible:outline-offset-[5px] focus-visible:outline-brand';

export const linkClass =
  'inline-flex min-h-12 items-center justify-center gap-2 px-1.5 text-[15px] leading-[1.15] font-[530] whitespace-nowrap underline decoration-fd-coral decoration-[1.5px] underline-offset-[5px] [&:hover]:text-brand';

export const pillClass =
  'inline-flex items-center justify-center gap-2 rounded-full leading-[1.15] font-[530] whitespace-nowrap transition-[background-color,border-color] duration-200 ease-[ease]';

export const darkPillClass = 'bg-fd-navy text-white [&:hover]:bg-[#273b62]';

export const sheetClass =
  'm-auto max-h-[90dvh] w-[min(660px,94vw)] overscroll-contain rounded-[20px] border-0 bg-white text-fd-navy backdrop:bg-[rgb(13_26_46/0.8)]';

export const sheetBodyClass = 'p-7 max-[720px]:p-[22px] max-[390px]:p-[18px]';

export const sheetHeaderClass = 'flex items-center justify-between gap-3';

export const closeClass =
  'grid size-11 shrink-0 place-items-center rounded-full border border-[#13203a40] [&:hover]:border-fd-navy [&:hover]:bg-white';

export const actionSizeClass =
  'min-h-12 px-[22px] text-[16px] max-[976px]:min-h-[46px] max-[976px]:px-[17px] max-[976px]:text-[15px]';

export const smallActionClass =
  'max-[390px]:gap-1.5 max-[390px]:px-3.5 max-[390px]:text-[14px] max-[356px]:px-[11px] max-[356px]:text-[13px]';

export const exampleLinkClass = `whitespace-nowrap text-fd-navy underline decoration-fd-coral decoration-[1.5px] underline-offset-[5px] [&:hover]:text-brand ${focusClass}`;
