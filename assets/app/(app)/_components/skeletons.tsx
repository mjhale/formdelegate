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
    <div role="status" aria-label={label} className="min-w-0 space-y-5">
      <span className="sr-only">{label}…</span>
      <div aria-hidden="true" className="space-y-5">
        {children}
      </div>
    </div>
  );
}
function Panel({ children }: { children: ReactNode }) {
  return (
    <div className="min-w-0 overflow-hidden rounded-[18px] border border-fd-sand bg-white">
      <div className="bg-fd-blush px-5 py-4">
        <Block className="h-4 w-40" />
      </div>
      <div className="space-y-4 p-5">{children}</div>
    </div>
  );
}
function Fields({ rows = 3 }: { rows?: number }) {
  return (
    <>
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="grid gap-3 sm:grid-cols-[140px_minmax(0,1fr)]">
          <Block className="h-4 w-24 self-center" />
          <Block className="h-10 w-full" />
        </div>
      ))}
    </>
  );
}
export function PageHeaderSkeleton() {
  return (
    <div aria-hidden="true" className="mb-6 space-y-3">
      <Block className="h-3 w-32" />
      <Block className="h-8 w-56" />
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
export function DashboardSkeleton() {
  return (
    <Loading label="Loading dashboard">
      <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">
        {Array.from({ length: 4 }, (_, i) => (
          <div
            key={i}
            className="space-y-4 rounded-[18px] border border-fd-sand bg-white p-5"
          >
            <Block className="h-3 w-24" />
            <Block className="h-8 w-16" />
            <Block className="h-3 w-28" />
          </div>
        ))}
      </div>
      <div className="grid gap-5 lg:grid-cols-[1.5fr_1fr]">
        <Panel>
          <Block className="h-48 w-full" />
        </Panel>
        <Panel>
          <Block className="h-48 w-full" />
        </Panel>
      </div>
    </Loading>
  );
}
export function SubmissionsSkeleton() {
  return (
    <div
      role="status"
      aria-label="Loading inbox"
      className="grid h-dvh overflow-hidden md:grid-cols-[clamp(280px,30vw,420px)_1fr] app-bar:h-[calc(100dvh-3.5rem)]"
    >
      <div
        aria-hidden="true"
        className="divide-y divide-fd-line md:border-r md:border-fd-line"
      >
        <div className="p-5">
          <Block className="h-6 w-20" />
        </div>
        {Array.from({ length: 10 }, (_, i) => (
          <div className="grid gap-2 p-4" key={i}>
            <Block className="h-4 w-36" />
            <Block className="h-4 w-full" />
            <Block className="h-4 w-20" />
          </div>
        ))}
      </div>
      <div aria-hidden="true" className="hidden space-y-6 p-7 md:block">
        <Block className="h-4 w-24" />
        <Block className="h-8 w-52" />
        <Block className="h-32 w-full" />
      </div>
    </div>
  );
}
export function FormsSkeleton() {
  return (
    <Loading label="Loading forms">
      <Panel>
        {Array.from({ length: 3 }, (_, i) => (
          <div
            key={i}
            className="grid gap-4 border-b border-fd-line pb-4 last:border-0 sm:grid-cols-[1fr_1.4fr]"
          >
            <div className="space-y-3">
              <Block className="h-4 w-32" />
              <Block className="h-3 w-24" />
            </div>
            <Block className="h-9 w-full" />
          </div>
        ))}
      </Panel>
      <Panel>
        <Fields rows={2} />
      </Panel>
    </Loading>
  );
}
export function FormDetailsSkeleton() {
  return (
    <Loading label="Loading form details">
      <PageHeaderSkeleton />
      <Panel>
        <Block className="h-12 w-full" />
        <div className="grid grid-cols-3 gap-4">
          <Block className="h-12 w-full" />
          <Block className="h-12 w-full" />
          <Block className="h-12 w-full" />
        </div>
      </Panel>
      <div className="grid gap-5 lg:grid-cols-2">
        <Panel>
          <Block className="h-24 w-full" />
        </Panel>
        <Panel>
          <Block className="h-24 w-full" />
        </Panel>
      </div>
    </Loading>
  );
}
export function FormEditorSkeleton() {
  return (
    <Loading label="Loading form settings">
      <Block className="h-20 w-full" />
      {Array.from({ length: 5 }, (_, i) => (
        <div
          key={i}
          className="flex items-center gap-12 border-b border-fd-line py-3"
        >
          <Block className="h-4 w-32" />
          <Block className="h-4 w-56" />
        </div>
      ))}
    </Loading>
  );
}
export function AccountProfileSkeleton() {
  return (
    <Loading label="Loading profile">
      <Panel>
        <Fields />
      </Panel>
      <Panel>
        <Fields rows={2} />
      </Panel>
    </Loading>
  );
}
export function BillingSkeleton() {
  return (
    <Loading label="Loading billing">
      <Panel>
        <Fields rows={2} />
      </Panel>
      <div className="grid gap-5 md:grid-cols-3">
        {Array.from({ length: 3 }, (_, i) => (
          <Panel key={i}>
            <Block className="h-8 w-24" />
            <Block className="h-24 w-full" />
            <Block className="h-10 w-full" />
          </Panel>
        ))}
      </div>
    </Loading>
  );
}
export function TeamManagementSkeleton() {
  return (
    <Loading label="Loading team">
      <Panel>
        <Fields rows={1} />
      </Panel>
      <Panel>
        <Fields />
      </Panel>
      <Panel>
        <Fields rows={2} />
      </Panel>
    </Loading>
  );
}
