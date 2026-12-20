'use client';

import { useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';
import { Button } from '../_components/button';
import useRefreshOnReturn from '../_components/useRefreshOnReturn';

export default function CheckSubmissions() {
  const router = useRouter();
  const [checking, startTransition] = useTransition();
  const [checked, setChecked] = useState(false);
  useRefreshOnReturn();

  return (
    <>
      <Button
        className="mt-5"
        variant="primary"
        type="button"
        disabled={checking}
        onClick={() =>
          startTransition(() => {
            setChecked(true);
            router.refresh();
          })
        }
      >
        {checking ? 'Checking…' : 'Check for submissions'}
      </Button>
      <span role="status" className="text-sm text-fd-slate">
        {checked && !checking && 'No new submissions yet.'}
      </span>
    </>
  );
}
