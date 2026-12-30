import Link from 'next/link';

import { isExternal, siteNav } from './siteNav';

import { LogoMark } from './logo';
import { Tile, bandTiles } from './tiles';

const BAND_WIDTH = bandTiles.length * 96;
const BAND_REPEATS = 4;

const linkClass = 'text-[#e6ecf5] transition-colors hover:text-fd-coral';

// Below the desktop breakpoint each link is a 44px-tall tap target.
const columnLinkClass = `max-lg:inline-flex max-lg:min-h-11 max-lg:items-center ${linkClass}`;

export default function SiteFooter() {
  return (
    <footer className="bg-fd-night text-fd-cream">
      <div className="mx-auto flex max-w-[1200px] flex-wrap justify-between gap-x-16 gap-y-12 px-6 pb-10 pt-16">
        <div className="min-w-0 flex-[1_1_260px]">
          <Link
            href="/"
            className={`inline-flex min-h-11 items-center gap-2.5 text-xl font-semibold ${linkClass}`}
          >
            <LogoMark size={30} reversed />
            Form Delegate
          </Link>
          <p className="mt-3.5 text-base text-fd-mist">
            HTML forms, no backend.
          </p>
        </div>
        <nav
          aria-label="Footer"
          className="flex flex-wrap gap-x-[72px] gap-y-8 text-base max-[501px]:w-full max-[501px]:justify-between max-[501px]:gap-x-3 max-[350px]:text-sm"
        >
          {siteNav.map((column) => (
            <div
              key={column.title}
              className="flex flex-col gap-3 max-lg:gap-0"
            >
              <span className="text-meta font-semibold uppercase tracking-[0.06em] text-fd-mist max-lg:mb-1 max-[350px]:text-xs">
                {column.title}
              </span>
              {column.links.map((link) =>
                isExternal(link.href) ? (
                  <a
                    key={link.name}
                    href={link.href}
                    target="_blank"
                    rel="noopener"
                    className={columnLinkClass}
                  >
                    {link.name}
                  </a>
                ) : (
                  <Link
                    key={link.name}
                    href={link.href}
                    prefetch={false}
                    className={columnLinkClass}
                  >
                    {link.name}
                  </Link>
                )
              )}
            </div>
          ))}
        </nav>
      </div>
      <p className="mx-auto max-w-[1200px] px-6 pb-8 text-meta text-fd-mist">
        © Form Delegate
      </p>
      <div className="relative h-24 overflow-hidden" aria-hidden="true">
        {/* Drawn at exactly 96px a tile from the left edge, never scaled or
            centred: either one puts tile edges on fractions of a pixel,
            which shows as hairlines between the shapes. The row repeats to
            cover wide screens. */}
        <svg
          width={BAND_WIDTH * BAND_REPEATS}
          height={96}
          viewBox={`0 0 ${BAND_WIDTH * BAND_REPEATS} 96`}
          className="absolute left-0 top-0 max-w-none"
        >
          {Array.from({ length: BAND_REPEATS }, (_, repeat) => (
            <g key={repeat} transform={`translate(${repeat * BAND_WIDTH} 0)`}>
              {bandTiles.map((tile) => (
                <Tile key={tile.col} tile={tile} size={96} />
              ))}
            </g>
          ))}
        </svg>
      </div>
    </footer>
  );
}
