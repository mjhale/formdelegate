'use client';

import { useSelectedLayoutSegments } from 'next/navigation';

export default function WorkspaceContent({
  children,
  footer,
  notice,
}: {
  children: React.ReactNode;
  footer: React.ReactNode;
  notice?: React.ReactNode;
}) {
  // Next can keep the previous page mounted and hidden during navigation.
  // Only the active inbox list gets the full viewport.
  const segments = useSelectedLayoutSegments();
  const inbox = segments.length === 1 && segments[0] === 'submissions';

  return (
    <>
      <main
        className={
          inbox
            ? 'min-w-0 flex-1'
            : 'mx-auto w-full min-w-0 max-w-[1360px] flex-1 px-[clamp(16px,3vw,40px)] pb-10 pt-7 app-bar:pt-4'
        }
      >
        {/* The inbox is sized to the viewport, so it shows the notice in its
            own toolbar instead. */}
        {!inbox && notice}
        {children}
      </main>
      {/* The inbox fills the screen and leaves 3.75rem for the footer beside
          the reader. Phones give the whole screen to the list. */}
      {inbox ? <div className="max-md:hidden">{footer}</div> : footer}
    </>
  );
}
