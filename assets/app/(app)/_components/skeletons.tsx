import type { ReactNode } from 'react';

function Block({ className = '' }: { className?: string }) {
  return (
    <div
      aria-hidden="true"
      className={`max-w-full animate-pulse rounded-md bg-[#f1ebe4] motion-reduce:animate-none ${className}`}
    />
  );
}
function Loading({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div role="status" aria-label={label} className="min-w-0">
      <span className="sr-only">{label}…</span>
      <div aria-hidden="true">{children}</div>
    </div>
  );
}

// A pill the size of a default button.
function Pill({ className = 'w-32' }: { className?: string }) {
  return <Block className={`h-11 rounded-full ${className}`} />;
}

// A settings card: a plain header with a hairline under it, then its rows.
function Panel({
  action = false,
  children,
  className = '',
  description = false,
}: {
  action?: boolean;
  children: ReactNode;
  className?: string;
  description?: boolean;
}) {
  return (
    <div
      className={`min-w-0 overflow-hidden rounded-[18px] border border-fd-sand bg-white ${className}`}
    >
      <div className="flex items-center justify-between gap-4 border-b border-fd-line px-5 py-3.5">
        <div className="space-y-1.5 py-1">
          <Block className="h-4 w-36" />
          {description && <Block className="h-3 w-56" />}
        </div>
        {action && <Pill className="w-28" />}
      </div>
      {children}
    </div>
  );
}

// A setting row: label and hint on the left, value or action on the right.
function Rows({
  count,
  value = 'w-40 h-4',
}: {
  count: number;
  value?: string;
}) {
  return (
    <>
      {Array.from({ length: count }, (_, i) => (
        <div
          key={i}
          className="flex min-h-[72px] flex-wrap items-center justify-between gap-x-6 gap-y-2.5 px-5 py-4 [&+&]:border-t [&+&]:border-fd-line"
        >
          <div className="space-y-2">
            <Block className="h-4 w-28" />
            <Block className="h-3 w-52" />
          </div>
          <Block className={value} />
        </div>
      ))}
    </>
  );
}

// The title, description, optional action and section tabs that open every
// account page.
function AccountHeader({ action = false }: { action?: boolean }) {
  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-x-7 gap-y-3">
        <div>
          <Block className="h-10 w-36" />
          <Block className="mt-1.5 h-5 w-72" />
        </div>
        {action && <Pill className="w-40" />}
      </div>
      <Block className="mt-6 h-[52px] w-60 rounded-full lg:h-11" />
    </>
  );
}

export function PageHeaderSkeleton() {
  return (
    <div aria-hidden="true" className="mb-6 space-y-3">
      <Block className="h-9 w-56" />
      <Block className="h-4 w-80" />
    </div>
  );
}
export function NavBarSkeleton() {
  return (
    <div
      role="status"
      aria-label="Loading navigation"
      className="fixed inset-x-0 top-0 z-10 h-[62px] bg-brand lg:bottom-0 lg:right-auto lg:h-auto lg:w-64"
    >
      <span className="sr-only">Loading navigation…</span>
    </div>
  );
}
// An open submission: its time, sender, message and actions.
function ReaderLines() {
  return (
    <div className="pb-10 pt-7 max-md:pt-5">
      <Block className="h-3 w-56" />
      <Block className="mt-4 h-7 w-80" />
      <Block className="mt-2 h-4 w-48" />
      <Block className="mt-8 h-5 w-[min(100%,520px)]" />
      <Block className="mt-2.5 h-5 w-[min(66%,360px)]" />
      <div className="mt-10 flex gap-2">
        <Pill className="w-24" />
        <Pill className="w-28" />
      </div>
    </div>
  );
}

// The inbox: the page heading over one panel holding the list and the open
// submission. Phones show the list alone.
export function SubmissionsSkeleton() {
  return (
    <div
      role="status"
      aria-label="Loading inbox"
      className="mx-auto h-dvh w-full min-w-0 max-w-[1360px] overflow-hidden app-bar:h-[calc(100dvh-3.5rem)] md:h-[calc(100dvh-3.75rem)] md:px-[clamp(16px,3vw,40px)] md:pb-2 min-[56rem]:pt-7 app-bar:md:h-[calc(100dvh-7.25rem)]"
    >
      <span className="sr-only">Loading inbox…</span>
      <div
        aria-hidden="true"
        className="mx-auto flex h-full max-w-[1080px] flex-col"
      >
        <div className="flex min-h-11 shrink-0 items-center justify-between app-bar:md:mb-4 min-[56rem]:mb-6 app-bar:min-h-12 app-bar:border-b app-bar:border-fd-line app-bar:px-3">
          <Block className="h-9 w-28 app-bar:h-4 app-bar:w-48" />
          <Block className="size-6 rounded-full" />
        </div>
        <div className="grid min-h-0 flex-1 overflow-hidden md:grid-cols-[minmax(280px,36%)_minmax(0,1fr)] md:rounded-[18px] md:border md:border-fd-sand">
          <div className="min-w-0 md:border-r md:border-fd-line">
            {Array.from({ length: 8 }, (_, i) => (
              <div
                className="grid gap-2.5 border-b border-fd-line px-5 py-4"
                key={i}
              >
                <div className="flex items-center justify-between gap-3">
                  <Block className="h-4 w-40" />
                  <Block className="h-3 w-10" />
                </div>
                <Block className="h-4 w-full" />
              </div>
            ))}
          </div>
          <div className="hidden min-w-0 px-[clamp(18px,3vw,40px)] md:block">
            <div className="flex min-h-16 items-center justify-between border-b border-fd-line">
              <Block className="h-4 w-32" />
              <Block className="h-4 w-20" />
            </div>
            <ReaderLines />
          </div>
        </div>
      </div>
    </div>
  );
}

// A submission opened on its own page, from a form's latest submissions.
export function SubmissionSkeleton() {
  return (
    <Loading label="Loading submission">
      <div className="mx-auto max-w-3xl">
        <Block className="mb-4 h-4 w-16" />
        <Block className="h-10 w-56" />
        <ReaderLines />
      </div>
    </Loading>
  );
}

// The Forms page: its heading and a grid of form cards.
export function FormsSkeleton() {
  return (
    <Loading label="Loading forms">
      <div className="mx-auto max-w-[1080px]">
        <div className="mb-8 flex items-center justify-between gap-3">
          <Block className="h-10 w-32" />
          <Pill className="w-36" />
        </div>
        <div className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,340px),1fr))] gap-6">
          {Array.from({ length: 3 }, (_, i) => (
            <div
              key={i}
              className="rounded-[18px] border border-fd-sand bg-white p-6 sm:p-7"
            >
              <div className="flex min-h-11 items-center">
                <Block className="h-6 w-40" />
              </div>
              <Block className="mt-4 h-9 w-12" />
              <Block className="mt-1.5 h-4 w-24" />
              <Block className="mt-6 h-[52px] w-full rounded-xl" />
              <Block className="mt-4 h-[22px] w-56" />
              <div className="flex gap-2.5 pt-7">
                <Pill className="w-28" />
                <Pill className="w-24" />
              </div>
            </div>
          ))}
        </div>
      </div>
    </Loading>
  );
}

// The form editor: its heading, the jump list, and the open section cards.
// A saved form also has its inbox button, endpoint panel and activity line.
export function FormEditorSkeleton({
  existing = false,
}: {
  existing?: boolean;
}) {
  return (
    <Loading label="Loading form settings">
      <div className="mb-8 flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
        <Block className="h-9 w-64 sm:h-10" />
        {existing && <Pill className="w-36" />}
      </div>
      <div className="grid gap-x-12 lg:grid-cols-[176px_minmax(0,1fr)]">
        <div className="hidden self-start lg:grid">
          {Array.from({ length: existing ? 6 : 5 }, (_, i) => (
            <div key={i} className="flex min-h-10 items-center px-3">
              <Block className="h-4 w-24" />
            </div>
          ))}
        </div>
        <div className="min-w-0">
          {existing && (
            <>
              <Block className="mb-5 h-24 w-full rounded-[18px]" />
              <Block className="mb-8 h-4 w-80" />
            </>
          )}
          <div className="flex flex-col gap-6">
            {Array.from({ length: 3 }, (_, i) => (
              <div
                key={i}
                className="rounded-[18px] border border-fd-sand bg-white p-5 sm:p-8"
              >
                <Block className="h-6 w-32" />
                <Block className="mt-2 h-4 w-72" />
                <div className="mt-6 space-y-5">
                  {Array.from({ length: 2 }, (_, j) => (
                    <div key={j} className="space-y-2">
                      <Block className="h-4 w-28" />
                      <Block className="h-11 w-full rounded-[10px]" />
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </Loading>
  );
}

export function AccountProfileSkeleton() {
  return (
    <Loading label="Loading profile">
      <AccountHeader />
      <Panel action className="mt-5">
        <Rows count={2} />
      </Panel>
      <Panel className="mt-4">
        <Rows count={1} value="h-11 w-24 rounded-full" />
      </Panel>
    </Loading>
  );
}

export function BillingSkeleton() {
  return (
    <Loading label="Loading billing">
      <AccountHeader action />
      <Panel description className="mt-5">
        <Rows count={3} value="h-2 w-[min(100%,560px)] rounded-full" />
      </Panel>
      <Panel className="mt-4">
        <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,240px),1fr))] gap-3.5 p-5">
          {Array.from({ length: 3 }, (_, i) => (
            <div key={i} className="rounded-[14px] border border-fd-sand p-5">
              <Block className="h-6 w-28" />
              <div className="mt-5 space-y-2.5">
                <Block className="h-4 w-24" />
                <Block className="h-4 w-44" />
                <Block className="h-4 w-28" />
              </div>
            </div>
          ))}
        </div>
      </Panel>
    </Loading>
  );
}

export function TeamManagementSkeleton() {
  return (
    <Loading label="Loading team">
      <AccountHeader action />
      <Panel className="mt-5">
        <Rows count={2} />
      </Panel>
      <Panel description className="mt-4">
        <div className="px-5 py-3">
          <Block className="h-3 w-16" />
        </div>
        {Array.from({ length: 2 }, (_, i) => (
          <div
            key={i}
            className="flex items-center gap-3 border-t border-fd-line px-5 py-3"
          >
            <Block className="size-9 rounded-full" />
            <div className="space-y-2">
              <Block className="h-4 w-36" />
              <Block className="h-3 w-44" />
            </div>
          </div>
        ))}
      </Panel>
      <Panel className="mt-4">
        <div className="space-y-2 px-5 py-[18px]">
          <Block className="h-4 w-28" />
          <div className="flex gap-2.5">
            <Block className="h-11 w-[min(100%,360px)] rounded-[10px]" />
            <Pill className="w-28" />
          </div>
        </div>
      </Panel>
    </Loading>
  );
}
