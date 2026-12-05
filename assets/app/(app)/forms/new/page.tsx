import type { Metadata } from 'next';
import { connection } from 'next/server';
import { Suspense } from 'react';

import { createForm } from '../actions';

import {
  FormEditorSkeleton,
  PageHeaderSkeleton,
} from '../../_components/skeletons';
import Form from '../form';

export default function NewFormPage() {
  return (
    <Suspense
      fallback={
        <>
          <PageHeaderSkeleton />
          <FormEditorSkeleton />
        </>
      }
    >
      <NewForm />
    </Suspense>
  );
}

async function NewForm() {
  // Prerendering otherwise leaves this action-backed editor empty.
  await connection();

  return <Form form={null} saveFormAction={createForm} />;
}

export const metadata: Metadata = {
  title: 'Create Form - Form Delegate',
  description: 'Manage your Form Delegate account details.',
};
