'use client';

import { useActionState } from 'react';

import {
  errorClass,
  fieldClass,
  inputClass,
  labelClass,
  primaryButtonClass,
} from '../../(site)/_components/formStyles';
import { resetPasswordAction } from '../actions';

const initialState = {
  message: '',
  errors: {},
};

export default function ResetPasswordForm({ token }) {
  const [state, formAction] = useActionState(resetPasswordAction, initialState);

  return (
    <>
      <form className="flex flex-col gap-y-4" action={formAction}>
        {!!state?.message && (
          <p className="rounded-[10px] bg-fd-blush p-3.5 text-sm text-fd-navy">
            {state.message}
          </p>
        )}

        <input
          id="reset_password_token"
          name="reset_password_token"
          type="hidden"
          value={token}
        />

        <div className={fieldClass}>
          <label className={labelClass} htmlFor="password">
            New Password
          </label>
          <input
            name="password"
            id="password"
            type="password"
            className={inputClass}
            aria-describedby="password.error"
            required
          />
        </div>
        <div id="password.error" aria-live="polite" aria-atomic="true">
          {state?.errors?.password &&
            state.errors.password._errors.map((error: string) => (
              <p className={errorClass} key={error}>
                {error}
              </p>
            ))}
        </div>

        <div className={fieldClass}>
          <label className={labelClass} htmlFor="password_confirmation">
            Password Confirmation
          </label>
          <input
            name="password_confirmation"
            id="password_confirmation"
            type="password"
            className={inputClass}
            aria-describedby="password_confirmation.error"
            required
          />
        </div>
        <div
          id="password_confirmation.error"
          aria-live="polite"
          aria-atomic="true"
        >
          {state?.errors?.password_confirmation &&
            state.errors.password_confirmation._errors.map((error: string) => (
              <p className={errorClass} key={error}>
                {error}
              </p>
            ))}
        </div>

        <div>
          <button type="submit" className={primaryButtonClass}>
            Reset Password
          </button>
        </div>
      </form>
    </>
  );
}
