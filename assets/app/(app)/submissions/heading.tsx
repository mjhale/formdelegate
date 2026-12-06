import { capsTypeClass } from '../_components/appStyles';

// The page's eyebrow and title. On phones the top bar names the page, so
// the title stays for screen readers only.
export default function SubmissionsHeading({
  teamName,
}: {
  teamName?: string;
}) {
  return (
    <div className="min-w-0 app-bar:sr-only">
      <p className={`${capsTypeClass} min-h-[18px] text-xs text-brand`}>
        {teamName}
      </p>
      <h1 className="mt-1.5 text-3xl font-semibold leading-none ">
        Submissions
      </h1>
    </div>
  );
}
