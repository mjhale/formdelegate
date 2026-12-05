import { monoLabelClass } from '../_components/appStyles';

// The page's eyebrow and title. On phones the top bar names the page, so
// the title stays for screen readers only.
export default function SubmissionsHeading({
  teamName,
}: {
  teamName?: string;
}) {
  return (
    <div className="min-w-0 app-bar:sr-only">
      <p
        className={`${monoLabelClass} min-h-[18px] text-xs tracking-[0.1em] text-brand`}
      >
        {teamName}
      </p>
      <h1 className="mt-1.5 text-[34px] font-semibold leading-none tracking-[-0.04em] app-rail:text-[28px]">
        Submissions
      </h1>
    </div>
  );
}
