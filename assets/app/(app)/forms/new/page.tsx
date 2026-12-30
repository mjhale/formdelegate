import type { Metadata } from 'next';
import { getProfileContext } from 'utils/profile';
import EmailVerificationWarning from '../../_components/emailVerificationWarning';
import { Suspense } from 'react';

import { createForm } from '../actions';

import { FormEditorSkeleton } from '../../_components/skeletons';
import Form from '../form';

export default function NewFormPage() {
  return (
    <Suspense fallback={<FormEditorSkeleton />}>
      <NewForm />
    </Suspense>
  );
}

async function NewForm() {
  const { profile } = await getProfileContext();
  return (
    <Form
      form={null}
      overview={
        !profile.user.confirmed_at ? (
          <EmailVerificationWarning className="mb-6" />
        ) : null
      }
      saveFormAction={createForm}
    />
  );
}

export const metadata: Metadata = {
  title: 'Create Form - Form Delegate',
  description: 'Manage your Form Delegate account details.',
};
