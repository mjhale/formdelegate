'use client';

import { useActionState } from 'react';

import {
  errorClass,
  fieldClass,
  inputClass,
  labelClass,
  primaryButtonClass,
} from '../../(site)/_components/formStyles';
import { requestPasswordResetAction } from '../actions';

const initialState = {
  message: '',
  errors: {},
};

export default function ResetRequestForm() {
  const [state, formAction] = useActionState(
    requestPasswordResetAction,
    initialState
  );

  return (
    <>
      <form className="flex flex-col gap-y-4" action={formAction}>
        {!!state?.message && (
          <p className="rounded-[10px] bg-fd-blush p-3.5 text-sm text-fd-navy">
            {state.message}
          </p>
        )}

        <div className={fieldClass}>
          <label className={labelClass} htmlFor="email">
            Email
          </label>
          <input
            name="email"
            id="email"
            type="text"
            className={inputClass}
            aria-describedby="email.error"
          />
        </div>
        <div id="email.error" aria-live="polite" aria-atomic="true">
          {state?.errors?.email &&
            state.errors.email._errors.map((error: string) => (
              <p className={errorClass} key={error}>
                {error}
              </p>
            ))}
        </div>

        <div>
          <button type="submit" className={primaryButtonClass}>
            Submit Request
          </button>
        </div>
      </form>
    </>
  );
}
