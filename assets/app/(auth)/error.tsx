'use client';

export default function Error({
  retry,
}: {
  error: Error & { digest?: string };
  retry: () => void;
}) {
  return (
    <div className="rounded-[18px] border border-fd-sand bg-white p-7 text-center">
      <h2 className="text-xl font-semibold">Something went wrong</h2>
      <p className="mt-2 text-[15px] text-fd-slate">
        We could not load this page. Please try again.
      </p>
      <button
        type="button"
        className="mt-5 inline-flex min-h-11 cursor-pointer items-center rounded-full bg-fd-navy px-5 text-[15px] font-medium text-white transition-colors hover:bg-fd-night"
        onClick={() => retry()}
      >
        Try again
      </button>
    </div>
  );
}
