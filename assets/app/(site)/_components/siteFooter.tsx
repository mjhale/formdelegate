import Link from 'next/link';

import { LogoMark } from './logo';
import { Tile, palette as c, type TileSpec } from './tiles';

const bandTiles: Omit<TileSpec, 'row'>[] = [
  { col: 0, bg: c.navy, shape: 'tl', fill: c.flame },
  { col: 1, bg: c.peach, shape: 'br', fill: c.brick },
  { col: 2, bg: c.brick, shape: 'dot', fill: c.peach },
  { col: 3, bg: c.cream, shape: 'tr', fill: c.navy },
  { col: 4, bg: c.navy, shape: 'bl', fill: c.coral },
  { col: 5, bg: c.coral, shape: 'tl', fill: c.navy },
  { col: 6, bg: c.brick, shape: 'hT', fill: c.peach },
  { col: 7, bg: c.peach, shape: 'br', fill: c.flame },
  { col: 8, bg: c.navy, shape: 'dot', fill: c.coral },
  { col: 9, bg: c.flame, shape: 'tr', fill: c.cream },
  { col: 10, bg: c.cream, shape: 'bl', fill: c.brick },
  { col: 11, bg: c.brick, shape: 'tl', fill: c.peach },
  { col: 12, bg: c.navy, shape: 'br', fill: c.coral },
  { col: 13, bg: c.coral, shape: 'dot', fill: c.navy },
  { col: 14, bg: c.flame, shape: 'tr', fill: c.navy },
];

const columns = [
  {
    title: 'Product',
    links: [
      { name: 'Pricing', href: '/pricing' },
      { name: 'FAQ', href: '/faq' },
    ],
  },
  {
    title: 'Company',
    links: [
      { name: 'Contact', href: '/contact' },
      { name: 'GitHub', href: 'https://github.com/mjhale/formdelegate' },
    ],
  },
  {
    title: 'Legal',
    links: [
      { name: 'Privacy Policy', href: '/privacy' },
      { name: 'Terms of Service', href: '/tos' },
    ],
  },
];

const linkClass = 'text-[#e6ecf5] transition-colors hover:text-fd-coral';

export default function SiteFooter() {
  return (
    <footer className="bg-fd-night text-fd-cream">
      <div className="mx-auto flex max-w-[1200px] flex-wrap justify-between gap-x-16 gap-y-12 px-6 pb-10 pt-16">
        <div className="min-w-0 flex-[1_1_260px]">
          <Link
            href="/"
            className={`inline-flex items-center gap-2.5 text-xl font-semibold tracking-[-0.03em] ${linkClass}`}
          >
            <LogoMark size={30} reversed />
            Form Delegate
          </Link>
          <p className="mt-3.5 text-[15px] text-fd-mist">
            HTML forms, no backend.
          </p>
        </div>
        <nav
          aria-label="Footer"
          className="flex flex-wrap gap-x-[72px] gap-y-8 text-[15px]"
        >
          {columns.map((column) => (
            <div key={column.title} className="flex flex-col gap-3">
              <span className="text-[13px] font-semibold uppercase tracking-[0.06em] text-fd-mist">
                {column.title}
              </span>
              {column.links.map((link) =>
                link.href.startsWith('http') ? (
                  <a
                    key={link.name}
                    href={link.href}
                    target="_blank"
                    rel="noopener"
                    className={linkClass}
                  >
                    {link.name}
                  </a>
                ) : (
                  <Link
                    key={link.name}
                    href={link.href}
                    prefetch={false}
                    className={linkClass}
                  >
                    {link.name}
                  </Link>
                )
              )}
            </div>
          ))}
        </nav>
      </div>
      <p className="mx-auto max-w-[1200px] px-6 pb-8 text-[13px] text-fd-mist">
        © Form Delegate
      </p>
      <div className="relative h-24 overflow-hidden" aria-hidden="true">
        <svg
          viewBox="0 0 1440 96"
          preserveAspectRatio="xMidYMid slice"
          className="absolute inset-0 h-full w-full"
        >
          {bandTiles.map((tile) => (
            <Tile key={tile.col} tile={tile} size={96} />
          ))}
        </svg>
      </div>
    </footer>
  );
}
