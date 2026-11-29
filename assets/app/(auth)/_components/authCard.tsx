// White card that holds each sign-in, reset and confirmation step.
export const authCardClass =
  'rounded-[18px] border border-fd-sand bg-white p-7 shadow-[0_30px_60px_-30px_rgba(19,32,58,0.35)]';

export const authTitleClass =
  'mb-6 text-center text-[28px] font-semibold leading-tight tracking-[-0.03em]';

export const authNoteClass = 'mt-6 text-center text-[15px] text-fd-slate';

export default function AuthCard({
  children,
  className = '',
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return <div className={`${authCardClass} ${className}`}>{children}</div>;
}
