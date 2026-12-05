import type { ComponentProps } from 'react';

import clsx from 'clsx';
import Link from 'next/link';

type ButtonAppearance = {
  size?: 'default' | 'small' | 'icon';
  variant?: 'default' | 'primary' | 'danger';
};

// Pills in the marketing site's system: white with a grey border by default,
// navy for the main action, dark red text for destructive ones.
const variants = {
  default:
    'border-[#d5dbe3] bg-white text-fd-navy hover:border-fd-slate aria-disabled:hover:border-[#d5dbe3] disabled:hover:border-[#d5dbe3]',
  primary:
    'border-fd-navy bg-fd-navy text-white hover:bg-fd-night aria-disabled:hover:bg-fd-navy disabled:hover:bg-fd-navy',
  danger:
    'border-[#f1c4bf] bg-white text-[#8d302b] hover:border-[#8d302b] aria-disabled:hover:border-[#f1c4bf] disabled:hover:border-[#f1c4bf]',
};

const sizes = {
  default: 'min-h-11 px-[18px] text-sm',
  small: 'min-h-9 px-3.5 text-[13px]',
  icon: 'size-11 p-0 text-sm',
};

export function buttonClasses({
  className,
  size = 'default',
  variant = 'default',
}: ButtonAppearance & { className?: string } = {}) {
  return clsx(
    'inline-flex shrink-0 cursor-pointer items-center justify-center gap-2 whitespace-nowrap rounded-full border font-medium leading-none no-underline transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand disabled:cursor-not-allowed disabled:opacity-45 aria-disabled:cursor-not-allowed aria-disabled:opacity-45 [&>svg]:size-4 [&>svg]:shrink-0',
    variants[variant],
    sizes[size],
    className
  );
}

export function Button({
  className,
  size,
  variant,
  ...props
}: ComponentProps<'button'> & ButtonAppearance) {
  return (
    <button
      className={buttonClasses({ className, size, variant })}
      {...props}
    />
  );
}

export function ButtonLink({
  className,
  size,
  variant,
  ...props
}: ComponentProps<typeof Link> & ButtonAppearance) {
  return (
    <Link className={buttonClasses({ className, size, variant })} {...props} />
  );
}

export function ButtonAnchor({
  className,
  size,
  variant,
  ...props
}: ComponentProps<'a'> & ButtonAppearance) {
  return (
    <a className={buttonClasses({ className, size, variant })} {...props} />
  );
}
