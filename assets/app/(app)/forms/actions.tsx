'use server';

import { revalidatePath, updateTag } from 'next/cache';
import { redirect, RedirectType } from 'next/navigation';
import { z } from 'zod';

import { getBackendValidationMessages } from './backendValidation';
import { serializeFormPayload } from './emailProviderPayload';
import { createFormSchema, updateFormSchema } from './formSchema';
import { getReverifyFailureStatusUpdate } from './reverifyPolicy';
import { formCacheTag, formsCacheTag, profileCacheTag } from 'utils/cacheTags';
import { getProfileContext } from 'utils/profile';
import { serverApiHost } from 'utils/serverApiHost';

const reverifyEmailIntegrationSchema = z.object({
  formId: z.string().uuid(),
  integrationId: z.string().uuid(),
  integrationIndex: z.number().int().nonnegative(),
  reverifyRequestId: z.string().min(1),
});

export async function updateForm(_currentState, formData) {
  // @TODO: Use native FormData when RHF supports server actions in stable
  // const formId = formData.get('id');
  // const rawFormData = Object.fromEntries(
  //   Array.from(formData).filter(([key]) => !key.startsWith('$ACTION_'))
  // );
  // const data = {};
  // for (const [key, val] of Object.entries(formData)) {
  //   set(data, key, val);
  // }

  const { accessToken, selectedTeam } = await getProfileContext();

  const validatedData = updateFormSchema.safeParse(formData);

  if (!validatedData.success) {
    return {
      message: 'Failed to update form due to field errors.',
      errors: validatedData.error.format(),
    };
  }

  try {
    const res = await fetch(
      `${serverApiHost}/v1/teams/${selectedTeam.id}/forms/${validatedData.data.id}`,
      {
        body: JSON.stringify({
          form: serializeFormPayload(validatedData.data, formData),
        }),
        method: 'PUT',
        headers: {
          Accept: 'application/json',
          'Content-Type': 'application/json',
          Authorization: `Bearer ${accessToken}`,
        },
      }
    );

    if (!res.ok) {
      const validationErrorState = await getBackendValidationErrorState(
        res,
        'Failed to update form due to validation errors.',
        { existingForm: true }
      );

      if (validationErrorState) {
        return validationErrorState;
      }

      throw new Error(
        `Network response failure while updating form ${validatedData.data.id}`
      );
    }
  } catch (error) {
    throw new Error(
      `Fetch Error: Failed to update form ${validatedData.data.id}`
    );
  }

  updateTag(formsCacheTag(selectedTeam.id));
  updateTag(formCacheTag(selectedTeam.id, validatedData.data.id));
  revalidatePath(`/forms/${validatedData.data.id}/edit`);
  redirect('/forms');
}

export async function reverifyEmailIntegration(_currentState, payload) {
  const validatedData = reverifyEmailIntegrationSchema.safeParse(payload);

  if (!validatedData.success) {
    return {
      message: 'Failed to reverify email provider due to field errors.',
      errors: {
        _errors: ['Persisted email integration is required to reverify.'],
      },
    };
  }

  const { accessToken, selectedTeam } = await getProfileContext();
  const { formId, integrationId, integrationIndex, reverifyRequestId } =
    validatedData.data;

  try {
    const res = await fetch(
      `${serverApiHost}/v1/teams/${selectedTeam.id}/forms/${formId}/email_integrations/${integrationId}/verify`,
      {
        method: 'POST',
        headers: {
          Accept: 'application/json',
          'Content-Type': 'application/json',
          Authorization: `Bearer ${accessToken}`,
        },
      }
    );

    if (!res.ok) {
      const validationErrorState = await getBackendValidationErrorState(
        res,
        'Failed to reverify email provider.',
        {
          existingForm: true,
          integrationId,
          integrationIndex,
          reverifyRequestId,
        }
      );

      if (validationErrorState) {
        return validationErrorState;
      }

      throw new Error(
        `Network response failure while reverifying email integration ${integrationId}`
      );
    }
  } catch (error) {
    throw new Error(
      `Fetch Error: Failed to reverify email integration ${integrationId}`
    );
  }

  updateTag(formsCacheTag(selectedTeam.id));
  updateTag(formCacheTag(selectedTeam.id, formId));
  redirect(`/forms/${formId}/edit`);
}

export async function createForm(_currentState, formData) {
  const { accessToken, selectedTeam } = await getProfileContext();
  const validatedData = createFormSchema.safeParse(formData);

  if (!validatedData.success) {
    return {
      message: 'Failed to create form due to field errors.',
      errors: validatedData.error.format(),
    };
  }

  try {
    const res = await fetch(
      `${serverApiHost}/v1/teams/${selectedTeam.id}/forms`,
      {
        body: JSON.stringify({
          form: serializeFormPayload(validatedData.data, formData),
        }),
        method: 'POST',
        headers: {
          Accept: 'application/json',
          'Content-Type': 'application/json',
          Authorization: `Bearer ${accessToken}`,
        },
      }
    );

    if (!res.ok) {
      const validationErrorState = await getBackendValidationErrorState(
        res,
        'Failed to create form due to validation errors.'
      );

      if (validationErrorState) {
        return validationErrorState;
      }

      throw new Error(`Network response failure while creating form`);
    }
  } catch (error) {
    throw new Error(`Fetch Error: Failed to create form`);
  }

  updateTag(formsCacheTag(selectedTeam.id));
  redirect('/forms');
}

async function getBackendValidationErrorState(
  res,
  fallbackMessage,
  options: {
    existingForm?: boolean;
    integrationId?: string;
    integrationIndex?: number;
    reverifyRequestId?: string;
  } = {}
) {
  // A teammate may have deleted the form while the editor was open.
  if (options.existingForm && (res.status === 403 || res.status === 404)) {
    const message = await formActionError(
      res,
      'This form is no longer available in this workspace.'
    );
    return {
      message,
      reverifyRequestId: options.reverifyRequestId,
      errors: { _errors: [message] },
    };
  }

  if (![400, 422, 503].includes(res.status)) {
    return null;
  }

  const body = await getJsonResponseBody(res);
  const messages =
    res.status === 503 && body?.error?.type !== 'PLAN_GRACE_LIMIT_EXCEEDED'
      ? ['The service is temporarily unavailable. Please try again.']
      : getBackendValidationMessages(body);
  const errorMessages = messages.length > 0 ? messages : [fallbackMessage];
  const statusUpdate =
    options.integrationId !== undefined
      ? getReverifyFailureStatusUpdate(body, options.integrationId)
      : null;

  if (
    options.integrationIndex !== undefined &&
    options.integrationId !== undefined
  ) {
    const emailIntegrations = [];
    emailIntegrations[options.integrationIndex] = {
      _email_integration_id: options.integrationId,
      _errors: errorMessages,
    };

    return {
      message: errorMessages[0],
      reverifyIntegrationId: options.integrationId,
      reverifyRequestId: options.reverifyRequestId,
      errors: {
        email_integrations: emailIntegrations,
      },
      ...(statusUpdate
        ? { emailIntegrationStatusUpdates: [statusUpdate] }
        : {}),
    };
  }

  return {
    message: errorMessages[0],
    errors: {
      _errors: errorMessages,
    },
  };
}

async function getJsonResponseBody(res) {
  try {
    return await res.json();
  } catch (_error) {
    return null;
  }
}

function refreshAfterDeletion(teamId: string, formId: string, userId: string) {
  updateTag(formsCacheTag(teamId));
  updateTag(formCacheTag(teamId, formId));
  updateTag(profileCacheTag(userId));
  // The shared layout reads the inbox badges and billing usage on each render.
  revalidatePath('/', 'layout');
}

async function formActionError(
  res: Response,
  fallback: string
): Promise<string> {
  const error = (await getJsonResponseBody(res))?.error;
  switch (error?.type) {
    case 'FORM_LIMIT_EXCEEDED':
      return 'Restoring this form would exceed your team’s form limit. Delete another form or upgrade your plan first.';
    case 'FORM_DELETION_EXPIRED':
      return 'The 7-day restore period has ended. This form can no longer be restored.';
    case 'STALE_FORM_DELETION':
    case 'PAGE_NOT_FOUND':
      return 'This form has changed. Refresh the Forms page to see its current status.';
    case 'FORBIDDEN':
      return 'You don’t have permission to do that in this workspace.';
    default:
      return fallback;
  }
}

export async function deleteForm(formId: string) {
  const { accessToken, selectedTeam, userId } = await getProfileContext();
  const failure = 'Failed to delete form. Please try again.';
  if (!z.uuid().safeParse(formId).success) return failure;

  let res: Response;
  try {
    res = await fetch(
      `${serverApiHost}/v1/teams/${selectedTeam.id}/forms/${formId}`,
      {
        method: 'DELETE',
        headers: {
          Accept: 'application/json',
          Authorization: `Bearer ${accessToken}`,
        },
      }
    );
  } catch {
    return failure;
  }

  if (!res.ok) return formActionError(res, failure);

  refreshAfterDeletion(selectedTeam.id, formId, userId);
  const generation = res.headers.get('X-Deletion-Generation');
  // Only the generation returned by this DELETE can produce an Undo notice.
  if (!generation) redirect('/forms');
  const query = new URLSearchParams({
    team: selectedTeam.id,
    deleted: formId,
    generation,
  });
  redirect(`/forms?${query}`, RedirectType.replace);
}

export async function manageDeletedForm(
  formId: string,
  generation: number,
  _currentState: string | null,
  data: FormData
) {
  const { accessToken, selectedTeam, selectedMembership, userId } =
    await getProfileContext();
  const intent = data.get('intent');
  if (
    (intent !== 'restore' && intent !== 'purge') ||
    !z.uuid().safeParse(formId).success ||
    !Number.isSafeInteger(generation) ||
    generation < 1
  ) {
    return 'Refresh the Forms page and try again.';
  }
  if (intent === 'purge' && !selectedMembership.is_billing_account) {
    return 'Only a team admin can permanently delete a form.';
  }

  const failure =
    intent === 'purge'
      ? 'Failed to permanently delete form. Please try again.'
      : 'Failed to restore form. Please try again.';
  let res: Response;
  try {
    res = await fetch(
      `${serverApiHost}/v1/teams/${selectedTeam.id}/forms/${formId}/${intent}`,
      {
        method: 'POST',
        headers: {
          Accept: 'application/json',
          'Content-Type': 'application/json',
          Authorization: `Bearer ${accessToken}`,
        },
        body: JSON.stringify({ deletion_generation: generation }),
      }
    );
  } catch {
    return failure;
  }
  if (!res.ok) return formActionError(res, failure);

  refreshAfterDeletion(selectedTeam.id, formId, userId);
  redirect('/forms', RedirectType.replace);
}
