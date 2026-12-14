'use client';

import { useEffect } from 'react';

// Opening a submission from a notification link reads it.
export default function MarkReadOnView({
  action,
}: {
  action: () => Promise<void>;
}) {
  useEffect(() => {
    void action();
  }, [action]);
  return null;
}
