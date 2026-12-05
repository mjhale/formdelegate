'use client';

import { useFormStatus } from 'react-dom';

import { deleteForm } from './actions';

import { Button as ActionButton } from '../_components/button';
import EditorSection from './editorSection';

function DeleteButton() {
  const { pending } = useFormStatus();
  return (
    <ActionButton type="submit" disabled={pending} variant="danger">
      {pending ? 'Deleting…' : 'Delete this form'}
    </ActionButton>
  );
}

export default function DeleteFormSection({
  formId,
  formName,
}: {
  formId: string;
  formName: string;
}) {
  return (
    <EditorSection
      id="delete-form-heading"
      title="Delete form"
      description={
        <p>
          Deleting a form removes its endpoint. Websites still posting to it
          will get an error.
        </p>
      }
    >
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#f1c4bf] bg-[#fdecea] px-[18px] py-4">
        <p className="text-[#8d302b]">This cannot be undone.</p>
        <form
          action={deleteForm.bind(null, formId)}
          onSubmit={(event) => {
            if (
              !window.confirm(
                `Permanently delete “${formName}”? This cannot be undone.`
              )
            )
              event.preventDefault();
          }}
        >
          <DeleteButton />
        </form>
      </div>
    </EditorSection>
  );
}
