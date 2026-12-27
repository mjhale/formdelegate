import type { Metadata } from 'next';

import { cacheLife, cacheTag } from 'next/cache';
import { notFound } from 'next/navigation';
import { Suspense } from 'react';
import { z } from 'zod';

import { reverifyEmailIntegration, updateForm } from '../../actions';
import { formCacheTag, formsCacheTag } from 'utils/cacheTags';
import { getProfileContext } from 'utils/profile';
import { serverApiHost } from 'utils/serverApiHost';

import { FormEditorSkeleton } from '../../../_components/skeletons';
import DeleteFormSection from '../../deleteFormSection';
import FormOverview from './formOverview';
import Form from '../../form';
import { getFormNames } from '../../../submissions/mailbox';

export default function EditFormPage({
  params,
}: {
  params: Promise<{ formId: string }>;
}) {
  return (
    <Suspense fallback={<FormEditorSkeleton existing />}>
      <EditForm params={params} />
    </Suspense>
  );
}

async function EditForm({ params }: { params: Promise<{ formId: string }> }) {
  const { formId } = await params;
  if (!z.uuid().safeParse(formId).success) notFound();

  const [form, forms] = await Promise.all([fetchForm(formId), getFormNames()]);
  if (!form) notFound();

  // Delivery activity can change independently of unsaved form edits.
  const { delivery_summary, ...settings } = form;
  return (
    <>
      {/* Saved server changes must replace Activity-preserved form defaults. */}
      <Form
        key={JSON.stringify(settings)}
        form={settings}
        forms={forms}
        overview={
          <FormOverview form={settings} deliveries={delivery_summary} />
        }
        after={<DeleteFormSection formId={form.id} formName={form.name} />}
        saveFormAction={updateForm}
        reverifyEmailIntegrationAction={reverifyEmailIntegration}
      />
    </>
  );
}

async function fetchForm(formId: string) {
  'use cache: private';
  cacheLife({ stale: 60 * 5 });

  const { accessToken, selectedTeam } = await getProfileContext();
  cacheTag(
    formsCacheTag(selectedTeam.id),
    formCacheTag(selectedTeam.id, formId)
  );

  const res = await fetch(
    `${serverApiHost}/v1/teams/${selectedTeam.id}/forms/${formId}`,
    {
      cache: 'no-store',
      headers: {
        Accept: 'application/json',
        Authorization: `Bearer ${accessToken}`,
      },
    }
  );

  if (res.status === 404 || res.status === 403) return null;
  if (!res.ok) {
    throw new Error('Unable to fetch form.');
  }

  const { data } = await res.json();
  return data;
}

export const metadata: Metadata = {
  title: 'Edit Form Details - Form Delegate',
  description: 'Manage your form as well as any integrations.',
};
