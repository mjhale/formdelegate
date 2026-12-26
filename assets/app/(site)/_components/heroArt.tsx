import type { TileSpec } from './tiles';

import clsx from 'clsx';

import { Tile, palette as c } from './tiles';

// The same tile grid that runs along the site footer. Cut the left edge
// around the headline and let the pattern run to the right edge.
const grid: TileSpec[] = [
  { col: 4, row: 0, shape: 'br', fill: c.flame },
  { col: 5, row: 0, shape: 'hB', fill: c.navy, bg: c.peach },
  { col: 6, row: 0, shape: 'dot', fill: c.coral, bg: c.navy },
  { col: 7, row: 0, shape: 'bl', fill: c.brick, bg: c.cream },
  { col: 8, row: 0, shape: 'hT', fill: c.cream, bg: c.peach },
  { col: 2, row: 1, shape: 'br', fill: c.coral },
  { col: 3, row: 1, shape: 'tl', fill: c.cream, bg: c.flame },
  { col: 4, row: 1, shape: 'big', fill: c.navy, bg: c.coral },
  { col: 6, row: 1, shape: 'br', fill: c.peach, bg: c.brick },
  { col: 7, row: 1, shape: 'dot', fill: c.navy, bg: c.coral },
  { col: 8, row: 1, shape: 'tl', fill: c.peach, bg: c.brick },
  { col: 2, row: 2, shape: 'br', fill: c.brick, bg: c.cream },
  { col: 3, row: 2, shape: 'dot', fill: c.coral, bg: c.navy },
  { col: 6, row: 2, shape: 'big', fill: c.coral, bg: c.navy },
  { col: 8, row: 2, shape: 'hL', fill: c.navy, bg: c.coral },
  { col: 1, row: 3, shape: 'br', fill: c.peach },
  { col: 2, row: 3, shape: 'dot', fill: c.peach, bg: c.brick },
  { col: 3, row: 3, shape: 'tl', fill: c.navy, bg: c.flame },
  { col: 4, row: 3, shape: 'bl', fill: c.peach, bg: c.coral },
  { col: 5, row: 3, shape: 'hB', fill: c.brick, bg: c.cream },
  { col: 8, row: 3, shape: 'br', fill: c.flame, bg: c.peach },
  { col: 0, row: 4, shape: 'br', fill: c.navy },
  { col: 1, row: 4, shape: 'hT', fill: c.peach, bg: c.flame },
  { col: 2, row: 4, shape: 'bigT', fill: c.brick, bg: c.coral },
  { col: 4, row: 4, shape: 'dot', fill: c.flame, bg: c.navy },
  { col: 5, row: 4, shape: 'br', fill: c.flame, bg: c.peach },
  { col: 6, row: 4, shape: 'tl', fill: c.peach, bg: c.brick },
  { col: 7, row: 4, shape: 'hL', fill: c.cream, bg: c.coral },
  { col: 8, row: 4, shape: 'bl', fill: c.coral, bg: c.navy },
];
export default function HeroArt() {
  return (
    <svg
      viewBox="0 0 900 500"
      aria-hidden="true"
      className={clsx(
        'hero-art absolute bottom-0 left-[calc(50%-112px)] -z-1 h-full w-auto max-w-none min-[1700px]:overflow-visible',
        'max-[1101px]:left-[calc(50%-102px)] max-[976px]:left-[calc(50%-84px)] max-[831px]:left-[max(314px,50%_-_72px)]',
        'max-[720px]:static max-[720px]:order-1 max-[720px]:h-auto max-[720px]:self-end'
      )}
    >
      <g className="max-[1700px]:hidden">
        <defs>
          <pattern
            id="extension"
            width="500"
            height="500"
            x="900"
            y="0"
            patternUnits="userSpaceOnUse"
          >
            {Array.from({ length: 25 }, (_, i) => {
              const motif = grid[(i * 11 + 7) % grid.length];
              const alt = i % 4 === 0 ? c.cream : c.navy;
              return (
                <Tile
                  key={i}
                  tile={{
                    ...motif,
                    col: i % 5,
                    row: Math.floor(i / 5),
                    shape: ['big', 'bigT'].includes(motif.shape)
                      ? 'dot'
                      : motif.shape,
                    bg: motif.bg ?? (alt === motif.fill ? c.peach : alt),
                  }}
                  size={100}
                />
              );
            })}
          </pattern>
        </defs>
        <rect x="900" width="1800" height="500" fill="url(#extension)" />
      </g>
      {grid.map((tile) => (
        <Tile key={tile.col + '-' + tile.row} tile={tile} size={100} />
      ))}
    </svg>
  );
}
