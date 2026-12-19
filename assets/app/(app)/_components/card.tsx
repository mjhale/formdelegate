import type { ComponentPropsWithoutRef } from 'react';

import clsx from 'clsx';

// A white panel with a sand border and 18px corners, as on the marketing
// site. The header is plain, with a hairline under it: blush is kept for
// things that need attention.
export function Card({
  className,
  ...props
}: ComponentPropsWithoutRef<'section'>) {
  return (
    <section
      className={clsx(
        'min-w-0 overflow-hidden rounded-[18px] border border-fd-sand bg-white',
        className
      )}
      {...props}
    />
  );
}

export function CardHeader({
  className,
  ...props
}: ComponentPropsWithoutRef<'div'>) {
  return (
    <div
      className={clsx(
        'flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-b border-fd-line px-5 py-3.5',
        className
      )}
      {...props}
    />
  );
}

export function CardTitle({
  className,
  ...props
}: ComponentPropsWithoutRef<'h2'>) {
  return (
    <h2
      className={clsx('m-0 text-base font-semibold text-fd-navy', className)}
      {...props}
    />
  );
}

export function CardDescription({
  className,
  ...props
}: ComponentPropsWithoutRef<'p'>) {
  return (
    <p
      className={clsx('m-0 mt-0.5 text-meta text-[#3b4658]', className)}
      {...props}
    />
  );
}

export function CardBody({
  className,
  ...props
}: ComponentPropsWithoutRef<'div'>) {
  return <div className={clsx('p-5', className)} {...props} />;
}

// A labelled row inside a card: the label and hint on the left, the value or
// action on the right. Rows after the first get a hairline above.
export function CardRow({
  className,
  ...props
}: ComponentPropsWithoutRef<'div'>) {
  return (
    <div
      className={clsx(
        'flex flex-wrap items-center gap-x-6 gap-y-2.5 px-5 py-4 [&+&]:border-t [&+&]:border-fd-line',
        className
      )}
      {...props}
    />
  );
}
