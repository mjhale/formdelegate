import { authTitleClass } from '../_components/authCard';
import ResetPasswordForm from './resetPasswordForm';

export default function ResetPassword({ token }) {
  return (
    <>
      <h1 className={authTitleClass}>Reset Password</h1>

      <ResetPasswordForm token={token} />
    </>
  );
}
