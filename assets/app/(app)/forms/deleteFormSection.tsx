'use client';

import { useActionState } from 'react';

import { deleteForm } from './actions';

import { Button as ActionButton } from '../_components/button';
import { useHydrated } from '../submissions/localTime';
import EditorSection, { editorErrorClass } from './editorSection';

export default function DeleteFormSection({
  formId,
  formName,
}: {
  formId: string;
  formName: string;
}) {
  // Wait for the confirmation handler before allowing a native submit.
  const hydrated = useHydrated();
  const [error, formAction, pending] = useActionState<string | null>(
    deleteForm.bind(null, formId),
    null
  );
  return (
    <EditorSection
      id="delete-form-heading"
      title="Delete form"
      description={
        <p>
          This form will stop accepting submissions immediately. You can restore
          it with its submissions and settings for 7 days. After that, the form
          and its files will be permanently deleted.
        </p>
      }
    >
      <form
        action={formAction}
        onSubmit={(event) => {
          if (
            !window.confirm(
              `Delete “${formName}”? You can restore it for 7 days from Recently deleted.`
            )
          )
            event.preventDefault();
        }}
      >
        <ActionButton
          type="submit"
          disabled={!hydrated || pending}
          variant="danger"
        >
          {pending ? 'Deleting…' : 'Delete this form'}
        </ActionButton>
        {error && (
          <p role="alert" className={`mt-3 ${editorErrorClass}`}>
            {error}
          </p>
        )}
      </form>
    </EditorSection>
  );
}
