'use client';

import type { EmailIntegrationStatusUpdate } from './reverifyPolicy';
import type { ReactNode } from 'react';
import type {
  EmailIntegration,
  EmailIntegrationInput,
  WebhookIntegrationInput,
  SubmissionSourcePolicy,
  SpamFilterMode,
} from 'types/form';

import {
  Fragment,
  useActionState,
  useEffect,
  useRef,
  useState,
  useTransition,
} from 'react';
import { useFieldArray, useForm, useWatch } from 'react-hook-form';

import { sanitizeWebhookDefaults } from './webhookPayload';
import WebhookIntegrations from './webhookIntegrations';
import EditorSection, {
  editorSections,
  editorHintClass,
  editorErrorClass,
  editorLabelClass,
} from './editorSection';
import { ChevronDown, Inbox, Plus } from 'lucide-react';
import { useRouter } from 'next/navigation';
import type { FormFilterMetadata } from '../submissions/formFilterSummary';
import { publicFormEndpoint } from 'utils/publicFormEndpoint';
import CopyToClipboardButton from './copyToClipboardButton';

import { Button, ButtonLink, buttonClasses } from '../_components/button';
import type { TagTone } from '../_components/appStyles';
import { inputBaseClass } from '../_components/input';
import { Tag } from '../_components/pageHeader';

import {
  canReverifyEmailIntegration,
  getEmailIntegrationIndexById,
  isReverifyStatusUpdateForIntegration,
} from './reverifyPolicy';

interface IFormInput {
  id: string;
  name: string;
  callback_success_url: string;
  callback_success_includes_data: boolean;
  email_integrations: Array<EmailIntegrationInput>;
  webhook_integrations: Array<WebhookIntegrationInput>;
  host_rules: Array<{ value: string }>;
  submission_source_policy: SubmissionSourcePolicy;
  spam_filter_mode: SpamFilterMode;
}

interface IFormActionPayload {
  id: string;
  name: string;
  callback_success_url: string;
  callback_success_includes_data: boolean;
  email_integrations: Array<EmailIntegrationInput>;
  webhook_integrations: Array<WebhookIntegrationInput>;
  hosts: Array<string>;
  submission_source_policy: SubmissionSourcePolicy;
  spam_filter_mode: SpamFilterMode;
}

interface IReverifyInput {
  formId: string;
  integrationId: string;
  integrationIndex: number;
  reverifyRequestId: string;
}

interface FormActionState {
  message: ReactNode | null;
  errors: {
    _errors?: Array<string>;
    callback_success_url?: { _errors: Array<string> };
    name?: {
      _errors: Array<string>;
    };
    hosts?: {
      _errors?: Array<string>;
      [index: number]: { _errors?: Array<string> };
    };
    submission_source_policy?: {
      _errors: Array<string>;
    };
    spam_filter_mode?: { _errors: Array<string> };
    email_integrations?: any;
    webhook_integrations?: any;
  };
  emailIntegrationStatusUpdates?: Array<EmailIntegrationStatusUpdate>;
  reverifyIntegrationId?: string;
  reverifyRequestId?: string;
}

const initialState: FormActionState = {
  message: null,
  errors: {},
};

async function unavailableReverifyAction(
  _currentState: FormActionState,
  _payload: IReverifyInput
): Promise<FormActionState> {
  return {
    message: 'Email provider reverify is unavailable.',
    errors: {
      _errors: ['Persisted email integration is required to reverify.'],
    },
  };
}

const integrationErrorFields = [
  ['email_provider', 'Email provider'],
  ['email_provider_config', 'Provider settings'],
  ['email_provider_secrets', 'Provider secrets'],
  ['email_provider_status', 'Verification status'],
  ['email_integration_recipients', 'Recipients'],
  ['verify_provider', 'Verification request'],
] as const;

const providerErrorFields = [
  ['email_provider_config', 'from_address', 'From Address'],
  ['email_provider_config', 'host', 'SMTP Host'],
  ['email_provider_config', 'port', 'SMTP Port'],
  ['email_provider_config', 'username', 'SMTP Username'],
  ['email_provider_config', 'message_stream', 'Message Stream'],
  ['email_provider_secrets', 'password', 'SMTP Password'],
  ['email_provider_secrets', 'server_token', 'Server Token'],
  ['email_provider_secrets', 'api_key', 'API Key'],
] as const;

const providerLabels = {
  smtp: 'SMTP',
  postmark: 'Postmark',
  sendgrid: 'SendGrid',
  resend: 'Resend',
} as const;

const statusLabels = {
  unconfigured: 'Unconfigured',
  pending_verification: 'Pending verification',
  verified: 'Verified',
  invalid: 'Invalid',
} as const;

function FormSwitcher({
  forms,
  current,
  isDirty,
}: {
  forms: FormFilterMetadata[];
  current: string;
  isDirty: boolean;
}) {
  const router = useRouter();
  return (
    <label className="absolute inset-0 hidden items-center justify-end app-bar:flex">
      <ChevronDown aria-hidden="true" size={18} />
      <select
        className="absolute inset-0 w-full cursor-pointer opacity-0"
        aria-label="Choose form to edit"
        value={current}
        onChange={(event) => {
          if (
            isDirty &&
            !window.confirm('Discard unsaved changes and switch forms?')
          )
            return;
          router.push(`/forms/${event.currentTarget.value}/edit`);
        }}
      >
        {forms.map((item) => (
          <option key={item.id} value={item.id}>
            {item.name}
          </option>
        ))}
      </select>
    </label>
  );
}

export default function Form({
  form,
  forms = [],
  overview = null,
  after = null,
  saveFormAction,
  reverifyEmailIntegrationAction = unavailableReverifyAction,
}) {
  const [state, formAction] = useActionState<
    FormActionState,
    IFormActionPayload
  >(saveFormAction, initialState);
  const [reverifyState, reverifyFormAction] = useActionState<
    FormActionState,
    IReverifyInput
  >(reverifyEmailIntegrationAction, initialState);
  const [activeReverifyRequestId, setActiveReverifyRequestId] = useState<
    string | null
  >(null);
  const [isPending, startSaveTransition] = useTransition();
  const [isReverifyPending, startReverifyTransition] = useTransition();
  const {
    register,
    control,
    handleSubmit,
    getValues,
    setValue,
    unregister,
    watch,
    formState: { isDirty },
  } = useForm<IFormInput>({
    defaultValues: {
      id: form?.id ?? '',
      name: form?.name ?? '',
      callback_success_url: form?.callback_success_url ?? '',
      callback_success_includes_data:
        form?.callback_success_includes_data ?? false,
      spam_filter_mode: form?.spam_filter_mode ?? 'balanced',
      host_rules:
        (form?.hosts?.length ?? 0) > 0
          ? form.hosts.map((host) => ({ value: host }))
          : [{ value: '' }],
      submission_source_policy:
        form?.submission_source_policy ?? 'unrestricted',
      webhook_integrations: sanitizeWebhookDefaults(form?.webhook_integrations),
      email_integrations: sanitizeEmailIntegrationDefaults(
        form?.email_integrations
      ),
    },
  });
  const {
    fields: hostRuleFields,
    append: appendHostRule,
    remove: removeHostRule,
  } = useFieldArray({ control, name: 'host_rules' });

  const successUrl = useWatch({ control, name: 'callback_success_url' });
  const submissionSourcePolicy = useWatch({
    control,
    name: 'submission_source_policy',
  });

  const mode = useWatch({ control, name: 'spam_filter_mode' });
  const errors = state?.errors;
  const editor = useRef<HTMLFormElement>(null);
  useEffect(() => {
    editor.current
      ?.querySelector<HTMLElement>('section[data-invalid]')
      ?.scrollIntoView({ block: 'start' });
  }, [state, reverifyState]);

  const onSubmit = handleSubmit((data) => {
    startSaveTransition(() => {
      formAction({
        id: data.id,
        name: data.name,
        callback_success_url: data.callback_success_url,
        callback_success_includes_data: Boolean(
          data.callback_success_url && data.callback_success_includes_data
        ),
        spam_filter_mode: data.spam_filter_mode,
        email_integrations: data.email_integrations,
        webhook_integrations: data.webhook_integrations,
        hosts: data.host_rules.map((hostRule) => hostRule.value),
        submission_source_policy: data.submission_source_policy,
      });
    });
  });

  const requestReverify = (
    payload: Omit<IReverifyInput, 'reverifyRequestId'>
  ) => {
    const reverifyRequestId = `${payload.integrationId}:${Date.now()}`;

    setActiveReverifyRequestId(reverifyRequestId);
    startReverifyTransition(() => {
      reverifyFormAction({ ...payload, reverifyRequestId });
    });
  };
  const clearReverifyState = () => setActiveReverifyRequestId(null);

  const activeReverifyState =
    reverifyState.reverifyRequestId === activeReverifyRequestId
      ? reverifyState
      : initialState;
  const formErrors = [
    ...(errors?._errors ?? []),
    ...(activeReverifyState.errors?._errors ?? []),
  ];
  const reverifyStatusUpdates =
    activeReverifyState.emailIntegrationStatusUpdates;

  useEffect(() => {
    if (!reverifyStatusUpdates) {
      return;
    }

    reverifyStatusUpdates.forEach((statusUpdate) => {
      const integrationIndex = getEmailIntegrationIndexById(
        getValues('email_integrations'),
        statusUpdate.integrationId
      );

      if (integrationIndex === -1) {
        return;
      }

      setValue(
        `email_integrations.${integrationIndex}._email_provider_status`,
        statusUpdate.emailProviderStatus,
        { shouldDirty: false }
      );
      setValue(
        `email_integrations.${integrationIndex}._email_provider_last_verified_at`,
        statusUpdate.emailProviderLastVerifiedAt,
        { shouldDirty: false }
      );

      if (statusUpdate.emailProviderStatus !== 'verified') {
        setValue(
          `email_integrations.${integrationIndex}.email_provider_status`,
          'pending_verification',
          {
            shouldDirty: false,
          }
        );
        setValue(
          `email_integrations.${integrationIndex}.verify_provider`,
          true,
          {
            shouldDirty: false,
          }
        );
      }
    });
  }, [getValues, reverifyStatusUpdates, setValue]);

  return (
    <>
      <header className="mb-8 flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
        <div className="relative flex min-h-11 min-w-0 items-center focus-within:outline-2 focus-within:outline-brand app-bar:has-[select]:min-w-11 app-bar:has-[select]:pr-7">
          <h1 className="font-display text-3xl font-medium tracking-tight [overflow-wrap:anywhere] sm:text-4xl">
            {form?.name || 'Create form'}
          </h1>
          {form?.id && forms?.length > 1 && (
            <FormSwitcher forms={forms} current={form.id} isDirty={isDirty} />
          )}
        </div>
        {form?.id && (
          <ButtonLink href={`/submissions?form[]=${form.id}`}>
            <Inbox aria-hidden="true" />
            Open inbox
          </ButtonLink>
        )}
      </header>
      <div className="grid gap-x-12 lg:grid-cols-[176px_minmax(0,1fr)]">
        <nav
          aria-label="Form settings"
          className="sticky top-8 hidden self-start lg:grid"
        >
          {editorSections
            .filter(({ title }) => form?.id || title !== 'Delete form')
            .map(({ id, title }) => (
              <a
                key={id}
                href={`#${id}`}
                className="flex min-h-10 items-center rounded-lg px-3 text-[#3b4658] hover:bg-fd-blush hover:text-fd-navy focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
              >
                {title}
              </a>
            ))}
        </nav>
        <div className="min-w-0">
          <form
            id="form-editor"
            ref={editor}
            aria-busy={isReverifyPending || isPending}
            onInvalidCapture={(event) => {
              const section = (event.target as HTMLElement).closest('details');
              if (section) section.open = true;
            }}
            onSubmit={onSubmit}
          >
            {form?.id && (
              <div className="mb-5 flex flex-wrap items-center justify-between gap-4 rounded-[18px] bg-fd-navy p-5 text-fd-cream sm:px-7 sm:py-6">
                <div className="min-w-0 flex-[1_1_340px]">
                  <p className="mb-1.5 text-meta text-[#bdc9da]">
                    Point your form’s action at this URL
                  </p>
                  <code className="font-mono text-meta [overflow-wrap:anywhere]">
                    {publicFormEndpoint(form.id)}
                  </code>
                </div>
                <div className="flex min-w-0 flex-wrap gap-3">
                  <CopyToClipboardButton
                    appearance="cream"
                    form={{ id: form.id, name: form.name }}
                  />
                  <CopyToClipboardButton
                    appearance="cream"
                    form={{ id: form.id, name: form.name }}
                    kind="ai"
                  />
                </div>
              </div>
            )}
            {overview}
            <fieldset
              className="m-0 flex min-w-0 flex-col gap-6 border-0 p-0"
              disabled={isReverifyPending || isPending}
            >
              {formErrors.length > 0 && (
                <section
                  role="alert"
                  data-invalid
                  className={`scroll-mt-20 rounded-xl border border-[#f1c4bf] bg-[#fdecea] p-4 ${editorErrorClass}`}
                >
                  {formErrors.map((error, index) => (
                    <p key={index}>{error}</p>
                  ))}
                </section>
              )}
              <EditorSection
                id="general-settings-heading"
                title="Basics"
                invalid={!!(errors?.name || errors?.callback_success_url)}
                description={
                  <p>
                    What the form is called and where people go after they
                    submit.
                  </p>
                }
              >
                <div className="flex min-w-0 flex-col gap-1.5">
                  {/* Form id */}
                  <input
                    {...register(`id`)}
                    type="hidden"
                    defaultValue={form?.id ?? ''}
                  />

                  {/* Form name */}
                  <label className={editorLabelClass} htmlFor="name">
                    Form name
                  </label>
                  <input
                    {...register(`name`)}
                    id="name"
                    type="text"
                    autoComplete="off"
                    className={`${textControl} flex-1 appearance-none`}
                    aria-describedby="name.error"
                    defaultValue={form?.name ?? ''}
                  />
                </div>
                {state?.errors?.name &&
                  state?.errors.name._errors.map((error: string) => (
                    <p className="mt-2 text-sm text-[#b3261e]" key={error}>
                      {error}
                    </p>
                  ))}

                <div className="flex min-w-0 flex-col gap-1.5">
                  <label className={editorLabelClass} htmlFor="success-url">
                    Success page URL
                  </label>

                  <div>
                    <input
                      {...register('callback_success_url')}
                      id="success-url"
                      type="url"
                      maxLength={255}
                      placeholder="https://example.com/thanks"
                      className={textControl}
                      aria-describedby="success-url-hint success-url-error"
                      aria-invalid={Boolean(
                        state?.errors?.callback_success_url
                      )}
                    />

                    <p
                      id="success-url-hint"
                      className={`mt-1.5 ${editorHintClass}`}
                    >
                      Where people land after submitting. Leave blank to use the
                      default thank-you page.
                    </p>

                    <p
                      id="success-url-error"
                      role="alert"
                      className="text-sm text-[#b3261e]"
                    >
                      {state?.errors?.callback_success_url?._errors.join(' ')}
                    </p>

                    {successUrl && (
                      <label className="mt-3 flex items-start gap-2 text-sm">
                        <input
                          type="checkbox"
                          className={choiceControl}
                          {...register('callback_success_includes_data')}
                        />
                        Include submitted fields and attachment links in the
                        destination URL
                      </label>
                    )}
                  </div>
                </div>
              </EditorSection>
              <EditorSection
                id="allowed-websites-heading"
                title="Websites"
                invalid={!!(errors?.hosts || errors?.submission_source_policy)}
                description={
                  <p>Which websites are allowed to post to this form.</p>
                }
              >
                <SubmissionSourcesFields
                  appendHostRule={appendHostRule}
                  hostRuleFields={hostRuleFields}
                  policy={submissionSourcePolicy}
                  register={register}
                  removeHostRule={removeHostRule}
                  state={state}
                />
              </EditorSection>
              <EditorSection
                id="spam-filter-heading"
                title="Spam filtering"
                invalid={!!errors?.spam_filter_mode}
                description={
                  <p id="spam-filter-help">
                    The filter checks for suspicious messages using review
                    history on this form. For submissions in Needs review or
                    Spam, email and webhooks wait for your approval.
                  </p>
                }
              >
                <div className="flex flex-col gap-1.5">
                  <label
                    htmlFor="spam-filter-mode"
                    className={editorLabelClass}
                  >
                    Moderation mode
                  </label>
                  <select
                    id="spam-filter-mode"
                    defaultValue={form?.spam_filter_mode ?? 'balanced'}
                    {...register('spam_filter_mode')}
                    className={textControl}
                    aria-describedby="spam-filter-help spam-filter-note spam-filter-errors"
                    aria-invalid={Boolean(state?.errors?.spam_filter_mode)}
                  >
                    <option value="balanced">Balanced</option>
                    <option value="review_all">Review all</option>
                    <option value="off">Off</option>
                  </select>
                  <p id="spam-filter-note" className={editorHintClass}>
                    {mode === 'balanced'
                      ? 'Hold suspicious submissions for review.'
                      : mode === 'review_all'
                        ? 'Hold every submission until you approve it.'
                        : 'Deliver submissions without spam checks.'}{' '}
                    Changing this setting affects new submissions only.
                  </p>
                  <div id="spam-filter-errors" role="alert">
                    {state?.errors?.spam_filter_mode?._errors.map((error) => (
                      <p key={error} className="mt-2 text-sm text-[#b3261e]">
                        {error}
                      </p>
                    ))}
                  </div>
                </div>
              </EditorSection>
              <EditorSection
                id="email-integrations-heading"
                title="Email"
                invalid={
                  !!(
                    errors?.email_integrations ||
                    activeReverifyState.errors?.email_integrations
                  )
                }
                description={
                  <p>Who gets an email when a submission arrives.</p>
                }
              >
                <EmailIntegrationsFieldArray
                  {...{
                    state,
                    reverifyState: activeReverifyState,
                    control,
                    register,
                    getValues,
                    setValue,
                    unregister,
                    watch,
                    formId: form?.id ?? '',
                    clearReverifyState,
                    isFormDirty: isDirty,
                    isReverifyPending,
                    requestReverify,
                    reverifyStatusUpdates: reverifyStatusUpdates ?? [],
                  }}
                />
              </EditorSection>
              <WebhookIntegrations
                control={control}
                register={register}
                getValues={getValues}
                setValue={setValue}
                errors={state?.errors?.webhook_integrations}
                textControl={textControl}
                choiceControl={choiceControl}
                editorButton={editorButton}
              />
              <div className="sticky bottom-0 z-10 flex flex-wrap items-center justify-between gap-2 border-t border-fd-line bg-white py-4">
                <p
                  aria-live="polite"
                  className={
                    state?.message && Object.keys(errors ?? {}).length
                      ? editorErrorClass
                      : editorHintClass
                  }
                >
                  {state?.message ||
                    (isDirty
                      ? 'Unsaved changes'
                      : 'Changes apply to new submissions.')}
                </p>
                <div className="ml-auto flex items-center gap-2.5">
                  <ButtonLink href="/forms">Cancel</ButtonLink>
                  <SubmitButton
                    isPending={isPending}
                    creating={!form}
                    disabled={!!form && !isDirty}
                  />
                </div>
              </div>
            </fieldset>
          </form>
          {after && <div className="mt-6">{after}</div>}
        </div>
      </div>
    </>
  );
}

function SubmissionSourcesFields({
  appendHostRule,
  hostRuleFields,
  policy,
  register,
  removeHostRule,
  state,
}) {
  const hostErrors = submissionSourceHostErrors(state);
  const policyErrors = state?.errors?.submission_source_policy?._errors ?? [];
  const descriptionIds = [
    policyErrors.length > 0 ? 'submission-source-policy-errors' : null,
    hostErrors.length > 0 ? 'host-rules-errors' : null,
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <fieldset
      aria-describedby={descriptionIds || undefined}
      aria-invalid={policyErrors.length > 0 || hostErrors.length > 0}
      className="m-0 flex min-w-0 flex-col gap-y-4 border-0 p-0"
    >
      <legend className="sr-only">Submission sources</legend>

      <label className="flex cursor-pointer items-start gap-x-3 rounded-xl border border-[#d5dbe3] bg-white px-4 py-3.5 has-[:checked]:border-fd-navy has-[:checked]:bg-fd-cream">
        <input
          {...register('submission_source_policy')}
          type="radio"
          value="unrestricted"
          className={`${choiceControl} mt-1`}
        />
        <span>
          <span className="block font-medium">
            Allow submissions from any website
          </span>
          <span className="mt-0.5 block text-meta text-fd-slate">
            Saved rules stay inactive until you restrict access.
          </span>
        </span>
      </label>

      <label className="flex cursor-pointer items-start gap-x-3 rounded-xl border border-[#d5dbe3] bg-white px-4 py-3.5 has-[:checked]:border-fd-navy has-[:checked]:bg-fd-cream">
        <input
          {...register('submission_source_policy')}
          type="radio"
          value="restricted"
          className={`${choiceControl} mt-1`}
        />
        <span>
          <span className="block font-medium">
            Only allow submissions from these websites
          </span>
          <span className="mt-0.5 block text-meta text-fd-slate">
            Requests without usable browser source information will be denied.
          </span>
        </span>
      </label>

      {policyErrors.length > 0 && (
        <div id="submission-source-policy-errors" role="alert">
          {policyErrors.map((error: string) => (
            <p className="text-sm text-[#b3261e]" key={error}>
              {error}
            </p>
          ))}
        </div>
      )}

      <div
        className={
          policy === 'restricted' || hostErrors.length
            ? 'flex flex-col gap-y-2'
            : 'hidden'
        }
      >
        <p id="host-rules-hint" className={editorHintClass}>
          <code>example.com</code> matches only that host.{' '}
          <code>*.example.com</code> matches subdomains, but not the apex
          domain.
        </p>

        {hostRuleFields.map((field, index) => (
          <div key={field.id} className="flex flex-col gap-y-1">
            <div className="flex items-center gap-x-2">
              <label className="sr-only" htmlFor={`host-rule-${index}`}>
                Allowed host {index + 1}
              </label>
              <input
                {...register(`host_rules.${index}.value`)}
                id={`host-rule-${index}`}
                type="text"
                autoComplete="off"
                maxLength={253}
                aria-describedby="host-rules-hint"
                placeholder="example.com"
                className={`${textControl} flex-1 appearance-none font-mono text-meta`}
              />
              <button
                type="button"
                onClick={() => removeHostRule(index)}
                aria-label={`Remove allowed host ${index + 1}`}
                className={editorButton}
              >
                Remove
              </button>
            </div>
          </div>
        ))}

        {hostErrors.length > 0 && (
          <div id="host-rules-errors" role="alert">
            {hostErrors.map((error: string) => (
              <p className="text-sm text-[#b3261e]" key={error}>
                {error}
              </p>
            ))}
          </div>
        )}

        <div>
          <button
            type="button"
            disabled={hostRuleFields.length >= 50}
            onClick={() => appendHostRule({ value: '' })}
            className={editorButton}
          >
            <Plus aria-hidden="true" />
            Add website
          </button>
        </div>
      </div>
    </fieldset>
  );
}

function submissionSourceHostErrors(state: FormActionState): Array<string> {
  const hosts = state?.errors?.hosts;

  if (!hosts) {
    return [];
  }

  const errors = [
    ...(hosts._errors ?? []),
    ...Object.entries(hosts).flatMap(([key, value]) => {
      if (key === '_errors' || !value || Array.isArray(value)) {
        return [];
      }

      return value._errors ?? [];
    }),
  ];

  return Array.from(new Set(errors));
}

function SubmitButton({
  disabled = false,
  creating = false,
  isPending,
}: {
  creating?: boolean;
  disabled?: boolean;
  isPending: boolean;
}) {
  return (
    <Button
      aria-disabled={isPending || disabled}
      disabled={isPending || disabled}
      type="submit"
      variant="primary"
    >
      {isPending ? 'Saving…' : creating ? 'Create form' : 'Save changes'}
    </Button>
  );
}

function EmailRecipientsFieldArray({
  nestIndex: i,
  state,
  control,
  getValues,
  register,
}) {
  const {
    fields: emailRecipientFields,
    remove,
    append,
  } = useFieldArray({
    control,
    name: `email_integrations.${i}.email_integration_recipients`,
  });

  return (
    <>
      {emailRecipientFields.map((recipient, j) => {
        return (
          <Fragment key={recipient.id}>
            <div className="flex min-w-0 flex-col gap-y-3 rounded-xl border border-fd-line bg-white p-4">
              {/* Recipient id */}
              <input
                {...register(
                  `email_integrations.${i}.email_integration_recipients.${j}.id`
                )}
                type="hidden"
                defaultValue={getValues(
                  `email_integrations.${i}.email_integration_recipients.${j}.id`
                )}
              />

              {/* Recipient name */}
              <div className="flex min-w-0 flex-col gap-1.5">
                <label
                  className={editorLabelClass}
                  htmlFor={`email_integrations.${i}.email_integration_recipients.${j}.name`}
                >
                  Recipient Name
                </label>
                <input
                  {...register(
                    `email_integrations.${i}.email_integration_recipients.${j}.name`
                  )}
                  id={`email_integrations.${i}.email_integration_recipients.${j}.name`}
                  aria-describedby={`email_integrations.${i}.email_integration_recipients.${j}.name.error`}
                  type="text"
                  className={`${textControl} flex-1 appearance-none`}
                  defaultValue={getValues(
                    `email_integrations.${i}.email_integration_recipients.${j}.name`
                  )}
                />
              </div>
              <div
                id={`email_integrations.${i}.email_integration_recipients.${j}.email.name`}
                aria-live="polite"
                aria-atomic="true"
              >
                {state?.errors?.email_integrations?.[i]
                  ?.email_integration_recipients?.[j]?.name &&
                  state?.errors.email_integrations[
                    i
                  ].email_integration_recipients[j].name._errors.map(
                    (error: string) => (
                      <p className="mt-2 text-sm text-[#b3261e]" key={error}>
                        {error}
                      </p>
                    )
                  )}
              </div>

              {/* Recipient email */}
              <div className="flex min-w-0 flex-col gap-1.5">
                <label
                  className={editorLabelClass}
                  htmlFor={`email_integrations.${i}.email_integration_recipients.${j}.email`}
                >
                  Recipient Email
                </label>
                <input
                  {...register(
                    `email_integrations.${i}.email_integration_recipients.${j}.email`
                  )}
                  id={`email_integrations.${i}.email_integration_recipients.${j}.email`}
                  aria-describedby={`email_integrations.${i}.email_integration_recipients.${j}.email.error`}
                  type="text"
                  className={`${textControl} flex-1 appearance-none`}
                  defaultValue={getValues(
                    `email_integrations.${i}.email_integration_recipients.${j}.email`
                  )}
                />
              </div>
              <div
                id={`email_integrations.${i}.email_integration_recipients.${j}.email.error`}
                aria-live="polite"
                aria-atomic="true"
              >
                {state?.errors?.email_integrations?.[i]
                  ?.email_integration_recipients?.[j]?.email &&
                  state?.errors.email_integrations[
                    i
                  ].email_integration_recipients[j].email._errors.map(
                    (error: string) => (
                      <p className="mt-2 text-sm text-[#b3261e]" key={error}>
                        {error}
                      </p>
                    )
                  )}
              </div>

              {/* Recipient type */}
              <div className="flex min-w-0 flex-col gap-1.5">
                <label
                  className={editorLabelClass}
                  htmlFor={`email_integrations.${i}.email_integration_recipients.${j}.type`}
                >
                  Recipient Type
                </label>
                <div className="flex-1">
                  <div className="relative inline-block w-full">
                    <select
                      {...register(
                        `email_integrations.${i}.email_integration_recipients.${j}.type`
                      )}
                      id={`email_integrations.${i}.email_integration_recipients.${j}.type`}
                      aria-describedby={`email_integrations.${i}.email_integration_recipients.${j}.type.error`}
                      className={`${textControl} appearance-none`}
                      defaultValue={getValues(
                        `email_integrations.${i}.email_integration_recipients.${j}.type`
                      )}
                    >
                      <option value="to">To</option>
                      <option value="cc">CC</option>
                      <option value="bcc">BCC</option>
                    </select>
                    <div className="pointer-events-none absolute inset-y-0 right-0 flex items-center px-2 text-fd-navy">
                      <svg
                        className="h-4 w-4 fill-current"
                        xmlns="http://www.w3.org/2000/svg"
                        viewBox="0 0 20 20"
                      >
                        <path d="M9.293 12.95l.707.707L15.657 8l-1.414-1.414L10 10.828 5.757 6.586 4.343 8z" />
                      </svg>
                    </div>
                  </div>
                </div>
              </div>
              <div
                id={`email_integrations.${i}.email_integration_recipients.${j}.type.error`}
                aria-live="polite"
                aria-atomic="true"
              >
                {state?.errors?.email_integrations?.[i]
                  ?.email_integration_recipients?.[j]?.type &&
                  state?.errors.email_integrations[
                    i
                  ].email_integration_recipients[j].type._errors.map(
                    (error: string) => (
                      <p className="mt-2 text-sm text-[#b3261e]" key={error}>
                        {error}
                      </p>
                    )
                  )}
              </div>
              <div className="flex max-w-xl justify-end">
                <button
                  className={editorDangerButton}
                  type="button"
                  onClick={() => remove(j)}
                >
                  Remove Recipient
                </button>
              </div>
            </div>
          </Fragment>
        );
      })}

      <div className="flex max-w-xl pt-2">
        <button
          type="button"
          className={editorButton}
          onClick={() =>
            append({
              id: null,
              name: '',
              email: '',
              type: 'to',
            })
          }
        >
          Add Recipient
        </button>
      </div>
    </>
  );
}

function EmailIntegrationsFieldArray({
  state,
  reverifyState,
  control,
  register,
  getValues,
  setValue,
  unregister,
  watch,
  formId,
  clearReverifyState,
  isFormDirty,
  isReverifyPending,
  requestReverify,
  reverifyStatusUpdates,
}) {
  const {
    fields: emailIntegrationFields,
    append,
    remove,
  } = useFieldArray({
    control, // control props comes from useForm (optional: if you are using FormContext)
    name: 'email_integrations', // unique name for your Field Array
  });

  const appendEmailIntegration = () => {
    clearReverifyState();
    append({
      _email_provider_last_verified_at: null,
      _email_provider_status: 'unconfigured',
      id: null,
      enabled: false,
      email_provider: null,
      email_provider_status: 'pending_verification',
      email_integration_recipients: [],
      verify_provider: true,
    });
  };

  const removeEmailIntegration = (index: number) => {
    clearReverifyState();
    remove(index);
  };

  return (
    <>
      {emailIntegrationFields.map((emailIntegration, i) => (
        <Fragment key={emailIntegration.id}>
          <div className="mb-4 flex min-w-0 flex-col gap-3 rounded-xl border border-fd-line bg-white p-4">
            <input
              {...register(`email_integrations.${i}.id`)}
              type="hidden"
              name={`email_integrations.${i}.id`}
              defaultValue={getValues(`email_integrations.${i}.id`)}
            />
            <input
              {...register(`email_integrations.${i}._email_provider_status`)}
              type="hidden"
              defaultValue={getValues(
                `email_integrations.${i}._email_provider_status`
              )}
            />
            <input
              {...register(
                `email_integrations.${i}._email_provider_last_verified_at`
              )}
              type="hidden"
              defaultValue={
                getValues(
                  `email_integrations.${i}._email_provider_last_verified_at`
                ) ?? ''
              }
            />
            {getValues(`email_integrations.${i}.email_provider_status`) && (
              <input
                {...register(`email_integrations.${i}.email_provider_status`)}
                type="hidden"
                defaultValue={getValues(
                  `email_integrations.${i}.email_provider_status`
                )}
              />
            )}
            {getValues(`email_integrations.${i}.verify_provider`) === true && (
              <input
                {...register(`email_integrations.${i}.verify_provider`)}
                type="hidden"
                defaultValue="true"
              />
            )}
            <label
              className="flex min-h-11 w-fit items-center gap-2.5 font-medium text-fd-navy"
              htmlFor={`email_integrations.${i}.enabled`}
            >
              <input
                {...register(`email_integrations.${i}.enabled`)}
                id={`email_integrations.${i}.enabled`}
                className={choiceControl}
                type="checkbox"
                defaultChecked={getValues(`email_integrations.${i}.enabled`)}
              />
              Enabled
            </label>
            <EmailProviderSetupFields
              index={i}
              register={register}
              getValues={getValues}
              setValue={setValue}
              unregister={unregister}
              provider={watch(`email_integrations.${i}.email_provider`)}
              formId={formId}
              isFormDirty={isFormDirty}
              isReverifyPending={isReverifyPending}
              requestReverify={requestReverify}
              reverifyStatusUpdate={reverifyStatusUpdates.find((statusUpdate) =>
                isReverifyStatusUpdateForIntegration(
                  statusUpdate,
                  getValues(`email_integrations.${i}.id`)
                )
              )}
            />
            <IntegrationErrors
              errors={[state?.errors, reverifyState?.errors]}
              index={i}
              integrationId={getValues(`email_integrations.${i}.id`)}
            />
            <div className="flex max-w-xl py-2">
              <button
                className={editorDangerButton}
                type="button"
                onClick={() => removeEmailIntegration(i)}
              >
                Remove Integration
              </button>
            </div>
            <h3 className="border-t border-fd-line pt-4 font-semibold">
              Recipients
            </h3>
            <EmailRecipientsFieldArray
              nestIndex={i}
              {...{ state, control, getValues, register }}
            />
          </div>
        </Fragment>
      ))}

      <div className="flex max-w-xl pt-2">
        <button
          type="button"
          className={editorButton}
          onClick={appendEmailIntegration}
        >
          Add Email Integration
        </button>
      </div>
    </>
  );
}

function EmailProviderSetupFields({
  index: i,
  register,
  getValues,
  setValue,
  unregister,
  provider,
  formId,
  isFormDirty,
  isReverifyPending,
  requestReverify,
  reverifyStatusUpdate,
}) {
  const currentStatus =
    reverifyStatusUpdate?.emailProviderStatus ??
    getValues(`email_integrations.${i}._email_provider_status`) ??
    'unconfigured';
  const lastVerifiedAt = reverifyStatusUpdate
    ? reverifyStatusUpdate.emailProviderLastVerifiedAt
    : getValues(`email_integrations.${i}._email_provider_last_verified_at`);
  const integrationId = getValues(`email_integrations.${i}.id`);
  const isVerified = currentStatus === 'verified';
  const canReverify = canReverifyEmailIntegration({
    currentStatus,
    formId,
    integrationId,
    isDirty: isFormDirty,
    provider,
  });

  const resetProviderFields = (nextProvider) => {
    if (isVerified) {
      return;
    }

    unregister(`email_integrations.${i}.email_provider_config`);
    unregister(`email_integrations.${i}.email_provider_secrets`);
    setValue(`email_integrations.${i}.email_provider_config`, {});
    setValue(`email_integrations.${i}.email_provider_secrets`, {});

    if (nextProvider) {
      setValue(
        `email_integrations.${i}.email_provider_status`,
        'pending_verification'
      );
      setValue(`email_integrations.${i}.verify_provider`, true);
    } else {
      unregister(`email_integrations.${i}.email_provider_status`);
      unregister(`email_integrations.${i}.verify_provider`);
    }
  };

  return (
    <>
      <div className="flex min-w-0 flex-col gap-1.5">
        {isVerified ? (
          <>
            <input
              {...register(`email_integrations.${i}.email_provider`)}
              type="hidden"
              defaultValue={getValues(`email_integrations.${i}.email_provider`)}
            />
            <div className={editorLabelClass}>Provider</div>
            <div className="min-h-11 flex-1 rounded-[10px] border border-fd-line bg-[#fafbfc] px-3.5 py-2.5 text-fd-navy">
              {formatProviderLabel(provider)}
            </div>
          </>
        ) : (
          <>
            <label
              className={editorLabelClass}
              htmlFor={`email_integrations.${i}.email_provider`}
            >
              Provider
            </label>
            <div className="flex-1">
              <select
                {...register(`email_integrations.${i}.email_provider`, {
                  onChange: (event) => resetProviderFields(event.target.value),
                })}
                id={`email_integrations.${i}.email_provider`}
                className={`${textControl} appearance-none`}
                defaultValue={
                  getValues(`email_integrations.${i}.email_provider`) ?? ''
                }
              >
                <option value="">Select provider</option>
                <option value="smtp">{providerLabels.smtp}</option>
                <option value="postmark">{providerLabels.postmark}</option>
                <option value="resend">{providerLabels.resend}</option>
                <option value="sendgrid">{providerLabels.sendgrid}</option>
              </select>
            </div>
          </>
        )}
      </div>
      <p className="flex flex-wrap items-center gap-x-2.5 gap-y-1.5">
        <span className="sr-only">Status:</span>
        <Tag tone={providerStatusTone(currentStatus)}>
          {formatProviderStatus(currentStatus)}
        </Tag>
        <span className="tabular-nums text-xs text-fd-slate">
          Last verified: {formatLastVerifiedAt(lastVerifiedAt)}
        </span>
      </p>
      {canReverify && (
        <div className="flex max-w-xl">
          <div className={editorLabelClass} />
          <button
            type="button"
            disabled={isReverifyPending}
            onClick={() =>
              requestReverify({
                formId,
                integrationId,
                integrationIndex: i,
              })
            }
            className={editorButton}
          >
            Reverify Provider
          </button>
        </div>
      )}
      <ProviderConfigFields
        key={provider ?? 'none'}
        index={i}
        register={register}
        getValues={getValues}
        provider={provider}
        readOnly={isVerified}
      />
    </>
  );
}

function ProviderConfigFields({
  index,
  register,
  getValues,
  provider,
  readOnly,
}) {
  const [advancedSettingsOpen, setAdvancedSettingsOpen] = useState(
    () =>
      provider === 'postmark' &&
      Boolean(
        getStringFieldValue(
          getValues(
            `email_integrations.${index}.email_provider_config.message_stream`
          )
        )
      )
  );

  switch (provider) {
    case 'smtp':
      return (
        <>
          <ProviderTextInput
            index={index}
            register={register}
            getValues={getValues}
            path="email_provider_config.from_address"
            label="From Address"
            type="email"
            readOnly={readOnly}
          />
          <ProviderTextInput
            index={index}
            register={register}
            getValues={getValues}
            path="email_provider_config.host"
            label="SMTP Host"
            readOnly={readOnly}
          />
          <ProviderTextInput
            index={index}
            register={register}
            getValues={getValues}
            path="email_provider_config.port"
            label="SMTP Port"
            type="number"
            readOnly={readOnly}
          />
          <ProviderTextInput
            index={index}
            register={register}
            getValues={getValues}
            path="email_provider_config.username"
            label="SMTP Username"
            readOnly={readOnly}
          />
          <ProviderCheckboxInput
            index={index}
            register={register}
            getValues={getValues}
            path="email_provider_config.use_ssl"
            label="Use SSL"
            readOnly={readOnly}
          />
          <ProviderTextInput
            index={index}
            register={register}
            getValues={getValues}
            path="email_provider_secrets.password"
            label="SMTP Password"
            type="password"
            readOnly={readOnly}
          />
        </>
      );

    case 'postmark':
      return (
        <>
          <ProviderTextInput
            index={index}
            register={register}
            getValues={getValues}
            path="email_provider_config.from_address"
            label="From Address"
            type="email"
            readOnly={readOnly}
          />
          <ProviderTextInput
            index={index}
            register={register}
            getValues={getValues}
            path="email_provider_secrets.server_token"
            label="Server Token"
            type="password"
            readOnly={readOnly}
          />
          <details
            className="max-w-xl"
            open={advancedSettingsOpen}
            onToggle={(event) =>
              setAdvancedSettingsOpen(event.currentTarget.open)
            }
          >
            <summary className="py-3 text-sm font-medium text-fd-slate hover:cursor-pointer">
              Advanced settings
            </summary>
            <ProviderTextInput
              index={index}
              register={register}
              getValues={getValues}
              path="email_provider_config.message_stream"
              label="Message Stream"
              readOnly={readOnly}
            />
            <p className="ml-0 mt-1 text-xs text-fd-slate">
              Optional. Defaults to Postmark&apos;s outbound transactional
              stream.
            </p>
          </details>
        </>
      );

    case 'resend':
      return (
        <>
          <p className="max-w-xl text-xs text-fd-slate">
            Use your own sending-only Resend key restricted to your verified
            domain. Save or reverify sends one test to delivered@resend.dev and
            counts against your Resend quota. This checks provider acceptance;
            confirm inbox delivery with a real submission.
          </p>
          <ProviderTextInput
            index={index}
            register={register}
            getValues={getValues}
            path="email_provider_config.from_address"
            label="From Address"
            type="email"
            readOnly={readOnly}
          />
          <p className="max-w-xl text-xs text-fd-slate">
            Form Delegate sends its standard notification with the submission
            details and inbox link through your Resend account.
          </p>
          <ProviderTextInput
            index={index}
            register={register}
            getValues={getValues}
            path="email_provider_secrets.api_key"
            label="API Key"
            type="password"
            readOnly={readOnly}
          />
        </>
      );

    case 'sendgrid':
      return (
        <>
          <ProviderTextInput
            index={index}
            register={register}
            getValues={getValues}
            path="email_provider_config.from_address"
            label="From Address"
            type="email"
            readOnly={readOnly}
          />
          <ProviderTextInput
            index={index}
            register={register}
            getValues={getValues}
            path="email_provider_secrets.api_key"
            label="API Key"
            type="password"
            readOnly={readOnly}
          />
        </>
      );

    default:
      return null;
  }
}

function ProviderTextInput({
  index,
  register,
  getValues,
  path,
  label,
  type = 'text',
  readOnly = false,
}) {
  const name = `email_integrations.${index}.${path}`;
  const isSecretField = path.startsWith('email_provider_secrets.');

  if (readOnly && isSecretField) {
    return (
      <div className="flex min-w-0 flex-col gap-1.5">
        <label className={editorLabelClass} htmlFor={name}>
          {label}
        </label>
        <input
          id={name}
          type={type}
          autoComplete="new-password"
          className={`${textControl} flex-1 appearance-none`}
          defaultValue=""
          disabled
        />
      </div>
    );
  }

  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      <label className={editorLabelClass} htmlFor={name}>
        {label}
      </label>
      <input
        {...register(name)}
        id={name}
        type={type}
        autoComplete={type === 'password' ? 'new-password' : 'off'}
        className={`${textControl} flex-1 appearance-none`}
        readOnly={readOnly}
        defaultValue={
          type === 'password' ? '' : getStringFieldValue(getValues(name))
        }
      />
    </div>
  );
}

function ProviderCheckboxInput({
  index,
  register,
  getValues,
  path,
  label,
  readOnly = false,
}) {
  const name = `email_integrations.${index}.${path}`;
  const checked = getBooleanFieldValue(getValues(name));

  if (readOnly) {
    return (
      <div className="flex min-w-0 flex-col gap-1.5">
        {checked && (
          <input
            {...register(name)}
            type="hidden"
            defaultValue={checked ? 'true' : ''}
          />
        )}
        <div className={editorLabelClass}>{label}</div>
        <div className="flex-1">
          <input
            id={name}
            className={choiceControl}
            type="checkbox"
            checked={checked}
            disabled
            readOnly
          />
        </div>
      </div>
    );
  }

  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      <label className={editorLabelClass} htmlFor={name}>
        {label}
      </label>
      <div className="flex-1">
        <input
          {...register(name)}
          id={name}
          className={choiceControl}
          type="checkbox"
          defaultChecked={checked}
        />
      </div>
    </div>
  );
}

function IntegrationErrors({ errors, index, integrationId }) {
  const messages = getIntegrationErrorMessages(errors, index, integrationId);

  if (messages.length === 0) {
    return null;
  }

  return (
    <div aria-live="polite" aria-atomic="true">
      {messages.map((message) => (
        <p className="mt-2 text-sm text-[#b3261e]" key={message}>
          {message}
        </p>
      ))}
    </div>
  );
}

function sanitizeEmailIntegrationDefaults(
  emailIntegrations?: Array<EmailIntegration>
): Array<EmailIntegrationInput> {
  return (emailIntegrations ?? []).map((emailIntegration) => {
    const needsVerification =
      emailIntegration.email_provider_status !== 'verified';

    return {
      _email_provider_status: emailIntegration.email_provider_status,
      _email_provider_last_verified_at:
        emailIntegration.email_provider_last_verified_at,
      id: emailIntegration.id,
      enabled: emailIntegration.enabled,
      email_provider: emailIntegration.email_provider,
      // The optional stream input mounts even when Postmark omits it.
      // Give it the same empty value as the control so opening the editor
      // does not mark a verified provider as changed and disable reverification.
      email_provider_config:
        emailIntegration.email_provider === 'postmark'
          ? { message_stream: '', ...emailIntegration.email_provider_config }
          : emailIntegration.email_provider_config,
      ...(needsVerification
        ? {
            email_provider_status: 'pending_verification' as const,
            verify_provider: true,
          }
        : { verify_provider: false }),
      email_integration_recipients:
        emailIntegration.email_integration_recipients.map((recipient) => ({
          id: recipient.id,
          name: recipient.name,
          email: recipient.email,
          type: recipient.type,
        })),
    };
  });
}

export function getIntegrationErrorMessages(
  errors,
  index: number,
  integrationId?: unknown
): Array<string> {
  const errorsList = Array.isArray(errors) ? errors : [errors];
  const messages = errorsList.flatMap((errorState) => {
    const integrationErrors = errorState?.email_integrations?.[index];

    if (!integrationErrors) {
      return [];
    }

    if (
      integrationErrors._email_integration_id !== undefined &&
      integrationErrors._email_integration_id !== integrationId
    ) {
      return [];
    }

    const integrationMessages = [...(integrationErrors._errors ?? [])];

    integrationErrorFields.forEach(([field, label]) => {
      integrationErrors[field]?._errors?.forEach((error: string) => {
        integrationMessages.push(`${label}: ${error}`);
      });
    });

    providerErrorFields.forEach(([group, field, label]) => {
      integrationErrors[group]?.[field]?._errors?.forEach((error: string) => {
        integrationMessages.push(`${label}: ${error}`);
      });
    });

    return integrationMessages;
  });

  return messages;
}

function getStringFieldValue(value: unknown): string {
  if (value === undefined || value === null) {
    return '';
  }

  return String(value);
}

function getBooleanFieldValue(value: unknown): boolean {
  return value === true || value === 'true' || value === 1 || value === '1';
}

function providerStatusTone(status: unknown): TagTone {
  if (status === 'verified') return 'success';
  if (status === 'invalid') return 'danger';
  if (status === 'pending_verification') return 'warning';
  return 'neutral';
}

function formatProviderStatus(status: unknown): string {
  if (typeof status === 'string' && status in statusLabels) {
    return statusLabels[status];
  }

  return statusLabels.unconfigured;
}

function formatProviderLabel(provider: unknown): string {
  if (typeof provider === 'string' && provider in providerLabels) {
    return providerLabels[provider];
  }

  return 'None';
}

function formatLastVerifiedAt(value: unknown): string {
  if (typeof value !== 'string' || value === '') {
    return 'Never';
  }

  const date = new Date(value);

  if (Number.isNaN(date.valueOf())) {
    return 'Never';
  }

  return new Intl.DateTimeFormat(undefined, {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(date);
}

// Shared Tailwind recipes for the editor controls.
const textControl = `${inputBaseClass} min-h-11 px-3.5 py-2.5`;
const choiceControl =
  'size-[18px] shrink-0 accent-brand focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand disabled:cursor-not-allowed';
const editorButton = buttonClasses();
const editorDangerButton = buttonClasses({ variant: 'danger' });
