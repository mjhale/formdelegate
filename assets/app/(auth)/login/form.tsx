'use client';

import type { LoginField, LoginState } from './loginContract';

import { useActionState, useState } from 'react';

import {
  alertClass,
  errorClass,
  fieldClass,
  inputClass,
  labelClass,
  primaryButtonClass,
} from '../../(site)/_components/formStyles';
import { loginUser } from '../actions';

const initialState: LoginState = { status: 'idle' };

type Credentials = Record<LoginField, string>;

export default function LoginForm({
  destination = '',
  submitLabel = 'Login',
}: {
  destination?: string;
  submitLabel?: string;
}) {
  const [state, formAction, pending] = useActionState(loginUser, initialState);
  const [credentials, setCredentials] = useState<Credentials>({
    email: '',
    password: '',
  });
  const [submittedCredentials, setSubmittedCredentials] =
    useState<Credentials | null>(null);
  const [changedSinceSubmit, setChangedSinceSubmit] = useState<
    Record<LoginField, boolean>
  >({ email: false, password: false });

  function updateCredential(field: LoginField, value: string) {
    setCredentials((current) => ({ ...current, [field]: value }));

    if (
      submittedCredentials !== null &&
      value !== submittedCredentials[field]
    ) {
      setChangedSinceSubmit((current) => ({ ...current, [field]: true }));
    }
  }

  function credentialChanged(field: LoginField) {
    return changedSinceSubmit[field];
  }

  function recordSubmission() {
    setSubmittedCredentials(credentials);
    setChangedSinceSubmit({ email: false, password: false });
  }

  const emailErrors =
    state.status === 'field_error' && !credentialChanged('email')
      ? state.fieldErrors.email || []
      : [];
  const passwordErrors =
    state.status === 'field_error' && !credentialChanged('password')
      ? state.fieldErrors.password || []
      : [];
  const credentialsChanged =
    credentialChanged('email') || credentialChanged('password');
  const formMessage =
    !pending &&
    !credentialsChanged &&
    (state.status === 'invalid_credentials' || state.status === 'service_error')
      ? state.message
      : null;

  return (
    <form
      action={formAction}
      aria-busy={pending}
      className="flex flex-col gap-y-5"
      noValidate
      onSubmit={recordSubmission}
    >
      <input
        type="hidden"
        name="destination"
        id="destination"
        value={destination}
      />

      <div className={fieldClass}>
        <label className={labelClass} htmlFor="email">
          Email
        </label>
        <input
          name="email"
          id="email"
          type="email"
          autoComplete="email"
          value={credentials.email}
          onChange={(event) => updateCredential('email', event.target.value)}
          className={inputClass}
          aria-describedby={
            emailErrors.length > 0 ? 'login-email-error' : undefined
          }
          aria-invalid={emailErrors.length > 0}
          required
        />
        {emailErrors.length > 0 && (
          <p id="login-email-error" aria-live="polite" className={errorClass}>
            {emailErrors[0]}
          </p>
        )}
      </div>

      <div className={fieldClass}>
        <label className={labelClass} htmlFor="password">
          Password
        </label>
        <input
          name="password"
          id="password"
          type="password"
          autoComplete="current-password"
          value={credentials.password}
          onChange={(event) => updateCredential('password', event.target.value)}
          className={inputClass}
          aria-describedby={
            passwordErrors.length > 0 ? 'login-password-error' : undefined
          }
          aria-invalid={passwordErrors.length > 0}
          required
        />
        {passwordErrors.length > 0 && (
          <p
            id="login-password-error"
            aria-live="polite"
            className={errorClass}
          >
            {passwordErrors[0]}
          </p>
        )}
      </div>

      {formMessage && (
        <p aria-atomic="true" className={alertClass} role="alert">
          {formMessage}
        </p>
      )}

      <div>
        <SubmitButton pending={pending} submitLabel={submitLabel} />
      </div>
    </form>
  );
}

function SubmitButton({
  pending,
  submitLabel,
}: {
  pending: boolean;
  submitLabel: string;
}) {
  return (
    <button
      type="submit"
      aria-disabled={pending}
      disabled={pending}
      className={primaryButtonClass}
    >
      {pending ? 'Signing in…' : submitLabel}
    </button>
  );
}
