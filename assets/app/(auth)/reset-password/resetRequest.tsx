import { authTitleClass } from '../_components/authCard';
import ResetRequestForm from './resetRequestForm';

export default async function ResetRequest({
  isInvitationReset = false,
}: {
  isInvitationReset?: boolean;
}) {
  return (
    <>
      <h1 className={authTitleClass}>Reset Password</h1>
      <div className="mb-5">
        <p className="text-[15px] leading-[1.5] text-fd-slate">
          {isInvitationReset
            ? 'Enter the email address that received this invitation. After resetting your password, return to this invitation link.'
            : "Enter your account's email address and we'll send you a link to reset your password."}
        </p>
      </div>

      <ResetRequestForm />
    </>
  );
}
