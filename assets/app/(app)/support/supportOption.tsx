import type { ReactNode } from 'react';

import { palette } from '../../(site)/_components/tiles';

// The shape in the blush band at the top of each help card.
const bands = {
  documentation: (
    <>
      <rect width="64" height="64" fill={palette.navy} />
      <path d="M0 0H64A64 64 0 0 1 0 64Z" fill={palette.flame} />
    </>
  ),
  contact: (
    <>
      <rect width="64" height="64" fill={palette.brick} />
      <circle cx="32" cy="32" r="22" fill={palette.peach} />
    </>
  ),
  github: (
    <>
      <rect width="64" height="64" fill={palette.peach} />
      <path d="M64 64H0A64 64 0 0 1 64 0Z" fill={palette.navy} />
    </>
  ),
  privacy: (
    <>
      <rect width="128" height="64" fill={palette.flame} />
      <path d="M0 64A64 64 0 0 1 128 64Z" fill={palette.cream} />
    </>
  ),
};

export default function SupportOption({
  band,
  children,
  description,
  title,
}: {
  band: keyof typeof bands;
  children: ReactNode;
  description: string;
  title: string;
}) {
  return (
    <article className="flex min-w-0 flex-[1_1_260px] flex-col overflow-hidden rounded-[18px] border border-fd-sand bg-white">
      <svg
        aria-hidden="true"
        viewBox="0 0 320 64"
        preserveAspectRatio="xMinYMid slice"
        className="block h-16 w-full"
      >
        <rect width="320" height="64" fill="#fbeee3" />
        {bands[band]}
      </svg>
      <div className="flex flex-1 flex-col px-5 pb-[18px] pt-4">
        <h3 className="text-[17px] font-semibold">{title}</h3>
        <p className="mb-3 mt-1 text-fd-slate">{description}</p>
        <div className="mt-auto">{children}</div>
      </div>
    </article>
  );
}
