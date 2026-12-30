'use client';

import { useSyncExternalStore } from 'react';

const subscribe = () => () => {};
const clientSnapshot = () => true;
const serverSnapshot = () => false;

// False on the server and in the first client render, then true. Use it to
// show anything that depends on the reader's locale or time zone.
export function useHydrated() {
  return useSyncExternalStore(subscribe, clientSnapshot, serverSnapshot);
}

export default function LocalTime({
  dateTime,
  options,
  className,
}: {
  dateTime: string;
  options?: Intl.DateTimeFormatOptions;
  className?: string;
}) {
  const hydrated = useHydrated();

  // Locale data and time zones can differ between Node and the browser.
  // Keep the first render identical, then display the reader's local time.
  return (
    <time dateTime={dateTime} className={className}>
      {hydrated
        ? new Date(dateTime).toLocaleString('en-US', options)
        : `${dateTime.slice(0, 16).replace('T', ' ')} UTC`}
    </time>
  );
}
