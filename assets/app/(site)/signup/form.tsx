'use client';

import type { SignupField, SignupState } from './signupContract';

import HCaptcha from '@hcaptcha/react-hcaptcha';
import Link from 'next/link';
import { useActionState, useState } from 'react';

import {
  alertClass,
  errorClass,
  fieldClass,
  inputClass,
  labelClass,
  primaryButtonClass,
} from '../_components/formStyles';
import { createUserAction } from './actions';

const initialState: SignupState = { status: 'idle' };

type UserField = Exclude<SignupField, 'captcha'>;

// The API consumes the hCaptcha token, so a new one is needed after it saw it.
function spentCaptcha(state: SignupState) {
  return (
    state.status === 'captcha_error' ||
    state.status === 'service_error' ||
    (state.status === 'field_error' && state.captchaSpent)
  );
}

export default function SignupForm({
  destination = '',
  submitLabel = 'Create account',
}: {
  destination?: string;
  submitLabel?: string;
}) {
  const [state, formAction, pending] = useActionState(
    createUserAction,
    initialState
  );
  const [values, setValues] = useState<Record<UserField, string>>({
    email: '',
    name: '',
    password: '',
    password_confirmation: '',
  });
  const [captchaKey, setCaptchaKey] = useState('');
  const [captchaResets, setCaptchaResets] = useState(0);
  const [handledState, setHandledState] = useState(state);

  // Adjust state while rendering when a new action result arrives.
  if (state !== handledState) {
    setHandledState(state);

    if (spentCaptcha(state)) {
      setCaptchaKey('');
      setCaptchaResets((count) => count + 1);
    }
  }

  const CAPTCHA_SITE_KEY: string = process.env
    .NEXT_PUBLIC_CAPTCHA_SITE_KEY as string;

  const fieldErrors = state.status === 'field_error' ? state.fieldErrors : {};
  const formMessage =
    !pending &&
    (state.status === 'captcha_error' ||
      state.status === 'service_error' ||
      state.status === 'sign_in_error')
      ? state.message
      : null;
  const loginHref = destination
    ? `/login?${new URLSearchParams({ destination }).toString()}`
    : '/login';

  function updateValue(field: UserField, value: string) {
    setValues((current) => ({ ...current, [field]: value }));
  }

  function errorsFor(field: SignupField) {
    return (fieldErrors[field] ?? []).map((error) => (
      <p className={`mt-1.5 ${errorClass}`} key={error}>
        {error}
      </p>
    ));
  }

  return (
    <>
      <form
        className="flex flex-col gap-y-3"
        action={formAction}
        noValidate
        aria-busy={pending}
      >
        <input
          id="destination"
          name="destination"
          type="hidden"
          value={destination}
        />

        <div className={fieldClass}>
          {/* Email */}
          <label className={labelClass} htmlFor="user.email">
            Email
          </label>
          <input
            name="user.email"
            id="user.email"
            autoComplete="email"
            value={values.email}
            onChange={(event) => updateValue('email', event.target.value)}
            type="email"
            inputMode="email"
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            className={inputClass}
            aria-describedby="user.email.error"
          />
        </div>
        <div id={`user.email.error`} aria-live="polite" aria-atomic="true">
          {errorsFor('email')}
        </div>

        <div className={fieldClass}>
          {/* Name */}
          <label className={labelClass} htmlFor="user.name">
            Full name
          </label>
          <input
            name="user.name"
            id="user.name"
            autoComplete="name"
            value={values.name}
            onChange={(event) => updateValue('name', event.target.value)}
            type="text"
            className={inputClass}
            aria-describedby="user.name.error"
          />
        </div>
        <div id={`user.name.error`} aria-live="polite" aria-atomic="true">
          {errorsFor('name')}
        </div>

        <div className={fieldClass}>
          {/* Password */}
          <label className={labelClass} htmlFor="user.password">
            Password
          </label>
          <input
            name="user.password"
            id="user.password"
            autoComplete="new-password"
            value={values.password}
            onChange={(event) => updateValue('password', event.target.value)}
            type="password"
            className={inputClass}
            aria-describedby="user.password.error"
          />
        </div>
        <div id={`user.password.error`} aria-live="polite" aria-atomic="true">
          {errorsFor('password')}
        </div>

        <div className={fieldClass}>
          {/* Password confirmation */}
          <label className={labelClass} htmlFor="user.password_confirmation">
            Confirm password
          </label>
          <input
            name="user.password_confirmation"
            id="user.password_confirmation"
            autoComplete="new-password"
            value={values.password_confirmation}
            onChange={(event) =>
              updateValue('password_confirmation', event.target.value)
            }
            type="password"
            className={inputClass}
            aria-describedby="user.password_confirmation.error"
          />
        </div>
        <div
          id={`user.password_confirmation.error`}
          aria-live="polite"
          aria-atomic="true"
        >
          {errorsFor('password_confirmation')}
        </div>

        {/* Captcha. The widget is 303px wide and 78px tall: the height is
            reserved so it does not push the button down as it loads, and it
            is scaled to fit screens narrower than its width. */}
        <div className="mt-1 flex min-h-[78px] max-[350px]:origin-left max-[350px]:scale-[0.89]">
          <HCaptcha
            key={captchaResets}
            reCaptchaCompat={false}
            sitekey={CAPTCHA_SITE_KEY}
            onVerify={(token) => setCaptchaKey(token)}
            onExpire={() => setCaptchaKey('')}
          />
          <input
            name="captcha"
            id="captcha"
            type="hidden"
            aria-describedby="captcha.error"
            value={captchaKey}
          />
        </div>
        <div id={`captcha.error`} aria-live="polite" aria-atomic="true">
          {errorsFor('captcha')}
        </div>

        {formMessage && (
          <div aria-atomic="true" className={alertClass} role="alert">
            <p>{formMessage}</p>
            {state.status === 'sign_in_error' && (
              <Link className="mt-2 inline-block underline" href={loginHref}>
                Go to login
              </Link>
            )}
          </div>
        )}

        <div>
          <button
            type="submit"
            disabled={pending}
            aria-disabled={pending}
            className={primaryButtonClass}
          >
            {pending ? 'Creating account…' : submitLabel}
          </button>
        </div>
      </form>
    </>
  );
}
