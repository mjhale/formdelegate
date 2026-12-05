'use client';

import { useActionState, useState, useTransition } from 'react';
import {
  Button,
  Dialog,
  DialogTrigger,
  Heading,
  Modal,
  ModalOverlay,
} from 'react-aria-components';

import { updatePasswordAction, updateUserAction } from './actions';

import AccountNav from '../_components/accountNav';
import { Button as ActionButton, buttonClasses } from '../_components/button';
import {
  Card,
  CardDescription,
  CardHeader,
  CardTitle,
} from '../_components/card';
import { Input } from '../_components/input';
import PageHeader, { Tag } from '../_components/pageHeader';
import SettingRow from '../_components/settingRow';

const initialUserState = { message: null, errors: {} };
const initialPasswordState = { message: null, errors: {} };

export default function AccountProfile({ user }) {
  const [isEditingProfile, setIsEditingProfile] = useState(false);
  const [userState, userFormAction] = useActionState(
    updateUserAction,
    initialUserState
  );
  const [passwordState, passwordFormAction] = useActionState(
    updatePasswordAction,
    initialPasswordState
  );
  const [isPending, startTransition] = useTransition();

  const editActions = isEditingProfile ? (
    <>
      <ActionButton
        onClick={() => setIsEditingProfile(false)}
        type="reset"
        form="account"
      >
        Cancel
      </ActionButton>
      <ActionButton
        aria-disabled={isPending}
        variant="primary"
        form="account"
        type="submit"
      >
        Save changes
      </ActionButton>
    </>
  ) : (
    <ActionButton onClick={() => setIsEditingProfile(true)} type="button">
      Edit profile
    </ActionButton>
  );

  return (
    <>
      <PageHeader
        eyebrow="Account"
        title="Profile"
        description="Manage your profile and sign-in details."
      />

      <AccountNav />

      {userState?.message ? (
        <p
          aria-live="polite"
          className={`mt-5 rounded-[10px] border px-3.5 py-3 text-sm ${
            userState.errors && Object.keys(userState.errors).length > 0
              ? 'border-[#f1c4bf] bg-[#fdecea] text-[#8d302b]'
              : 'border-[#cfe3d2] bg-[#eef5ee] text-[#2c6b3d]'
          }`}
        >
          {userState.message}
        </p>
      ) : null}

      <form
        action={async (formData: FormData) => {
          startTransition(() => userFormAction(formData));
        }}
        id="account"
        className="mt-5"
      >
        <input name="id" type="hidden" defaultValue={user.id} />

        <Card>
          <CardHeader>
            <div>
              <CardTitle>Profile</CardTitle>
              <CardDescription>
                Basic information associated with your account.
              </CardDescription>
            </div>
            <div className="flex flex-wrap gap-2.5">{editActions}</div>
          </CardHeader>

          <SettingRow
            label={
              isEditingProfile ? <label htmlFor="name">Name</label> : 'Name'
            }
            hint="Shown to other members of your teams."
          >
            {isEditingProfile ? (
              <div className="w-full max-w-[420px]">
                <Input
                  aria-describedby="name-error"
                  defaultValue={user.name}
                  id="name"
                  name="name"
                  type="text"
                />
                <FieldErrors
                  errors={userState?.errors?.name?._errors}
                  id="name-error"
                />
              </div>
            ) : (
              <span className="text-base">{user.name || 'Not set'}</span>
            )}
          </SettingRow>

          <SettingRow
            label={
              isEditingProfile ? (
                <label htmlFor="email">Email address</label>
              ) : (
                'Email address'
              )
            }
            hint="Used for sign-in and account notifications."
          >
            {isEditingProfile ? (
              <div className="w-full max-w-[420px]">
                <Input
                  aria-describedby="email-error"
                  defaultValue={user.email}
                  id="email"
                  name="email"
                  type="email"
                />
                <FieldErrors
                  errors={userState?.errors?.email?._errors}
                  id="email-error"
                />
              </div>
            ) : (
              <>
                <span className="text-base [overflow-wrap:anywhere]">
                  {user.email}
                </span>
                {user.confirmed_at ? (
                  <Tag tone="success">verified</Tag>
                ) : (
                  <Tag tone="warning">not verified</Tag>
                )}
              </>
            )}
          </SettingRow>
        </Card>
      </form>

      <Card className="mt-4">
        <CardHeader>
          <div>
            <CardTitle>Security</CardTitle>
            <CardDescription>
              Review authentication and account access.
            </CardDescription>
          </div>
        </CardHeader>

        <SettingRow
          label="Password"
          hint="Update the password used to sign in to Form Delegate."
        >
          <PasswordDialog
            isPending={isPending}
            passwordFormAction={passwordFormAction}
            passwordState={passwordState}
            startTransition={startTransition}
            userId={user.id}
          />
        </SettingRow>
      </Card>
    </>
  );
}

function PasswordDialog({
  isPending,
  passwordFormAction,
  passwordState,
  startTransition,
  userId,
}) {
  return (
    <DialogTrigger>
      <Button className={buttonClasses()}>Update</Button>
      <ModalOverlay className="fixed inset-0 z-[80] grid place-items-center bg-fd-navy/50 p-[18px] [backdrop-filter:blur(4px)]">
        <Modal
          className="max-h-[calc(100vh_-_36px)] w-[min(100%,_520px)] rounded-[18px] border border-fd-sand bg-white font-geist text-fd-navy shadow-[0_24px_70px_rgba(19,32,58,0.2)] [overflow:auto]"
          isDismissable
        >
          <Dialog className="outline-hidden">
            {({ close }) => (
              <form
                action={async (formData: FormData) => {
                  startTransition(() => passwordFormAction(formData));
                }}
              >
                <div className="bg-fd-blush px-5 py-4 [&_h2]:m-0 [&_h2]:text-lg [&_h2]:font-semibold">
                  <Heading slot="title">Change password</Heading>
                </div>
                <div className="px-5 py-[18px]">
                  <input name="id" type="hidden" defaultValue={userId} />
                  <div className="grid gap-3.5">
                    <PasswordField
                      errors={passwordState?.errors?.current_password?._errors}
                      label="Current password"
                      name="current_password"
                      autoComplete="current-password"
                    />
                    <PasswordField
                      errors={passwordState?.errors?.password?._errors}
                      label="New password"
                      name="password"
                      autoComplete="new-password"
                    />
                    <PasswordField
                      errors={
                        passwordState?.errors?.password_confirmation?._errors
                      }
                      label="Confirm password"
                      name="password_confirmation"
                      autoComplete="new-password"
                    />
                  </div>
                  {passwordState?.message ? (
                    <p
                      className="mt-2 text-sm text-[#8d302b]"
                      aria-live="polite"
                    >
                      {passwordState.message}
                    </p>
                  ) : null}
                </div>
                <footer className="flex flex-wrap justify-end gap-2.5 border-t border-fd-line px-5 py-4">
                  <Button
                    className={buttonClasses({})}
                    onPress={close}
                    type="reset"
                  >
                    Cancel
                  </Button>
                  <ActionButton
                    variant={'primary'}
                    disabled={isPending}
                    type="submit"
                  >
                    {isPending ? 'Updating…' : 'Change password'}
                  </ActionButton>
                </footer>
              </form>
            )}
          </Dialog>
        </Modal>
      </ModalOverlay>
    </DialogTrigger>
  );
}

function PasswordField({
  autoComplete,
  errors,
  label,
  name,
}: {
  autoComplete: string;
  errors?: string[];
  label: string;
  name: string;
}) {
  return (
    <div>
      <label
        className="mb-1.5 block text-sm font-medium text-fd-navy"
        htmlFor={name}
      >
        {label}
      </label>
      <Input
        aria-describedby={`${name}-error`}
        autoComplete={autoComplete}
        id={name}
        name={name}
        type="password"
      />
      <FieldErrors errors={errors} id={`${name}-error`} />
    </div>
  );
}

function FieldErrors({ errors, id }: { errors?: string[]; id: string }) {
  if (!errors?.length) return null;

  return (
    <div aria-live="polite" className="mt-1.5 text-sm text-[#b3261e]" id={id}>
      {errors.map((error) => (
        <p key={error}>{error}</p>
      ))}
    </div>
  );
}
