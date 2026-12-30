'use client';

import type { DeletedForm } from 'types/form';
import { useActionState } from 'react';

import { Button } from '../_components/button';
import { useHydrated } from '../submissions/localTime';
import { manageDeletedForm } from './actions';

export default function DeletedFormActions({
  form,
  undo = false,
  canPurge = false,
}: {
  form: DeletedForm;
  undo?: boolean;
  canPurge?: boolean;
}) {
  // A native POST before hydration would skip the permanent-delete prompt.
  const hydrated = useHydrated();
  const [error, action, pending] = useActionState<string | null, FormData>(
    manageDeletedForm.bind(null, form.id, form.deletion_generation),
    null
  );

  return (
    <form action={action} aria-busy={pending} className="min-w-0">
      <div className="flex flex-wrap gap-2">
        <Button
          type="submit"
          name="intent"
          value="restore"
          disabled={pending}
          aria-label={undo ? 'Undo' : `Restore ${form.name}`}
        >
          {undo ? 'Undo' : 'Restore'}
        </Button>
        {canPurge && (
          <Button
            type="submit"
            name="intent"
            value="purge"
            variant="danger"
            disabled={!hydrated || pending}
            aria-label={`Delete now: ${form.name}`}
            onClick={(event) => {
              if (
                !window.confirm(
                  `Permanently delete “${form.name}” and all its submissions and files now? This cannot be undone.`
                )
              )
                event.preventDefault();
            }}
          >
            Delete now
          </Button>
        )}
      </div>
      {error && (
        <p role="alert" className="mt-2 max-w-md text-sm text-[#b3261e]">
          {error}
        </p>
      )}
    </form>
  );
}
