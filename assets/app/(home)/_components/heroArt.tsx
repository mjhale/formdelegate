import { Tile, joinedCircle, palette as c, type TileSpec } from './tiles';

// 160px tiles in a staircase that leaves the top-left clear for the headline.
// The first tile of each step is a bare quarter-circle, giving a scalloped edge.
const tiles: TileSpec[] = [
  { col: 7, row: 0, shape: 'br', fill: c.flame },
  { col: 6, row: 1, shape: 'br', fill: c.brick },
  { col: 5, row: 2, shape: 'br', fill: c.coral },
  { col: 3, row: 3, shape: 'br', fill: c.navy },
  { col: 1, row: 4, shape: 'br', fill: c.coral },

  { col: 8, row: 0, bg: c.navy, shape: 'dot', fill: c.coral },
  ...joinedCircle(7, 1, c.peach, c.navy),
  { col: 6, row: 2, bg: c.brick, shape: 'tl', fill: c.peach },
  { col: 4, row: 3, bg: c.coral, shape: 'hB', fill: c.navy },
  { col: 5, row: 3, bg: c.navy, shape: 'dot', fill: c.flame },
  { col: 6, row: 3, bg: c.peach, shape: 'br', fill: c.brick },
  ...joinedCircle(7, 3, c.flame, c.cream),
  { col: 2, row: 4, bg: c.cream, shape: 'tl', fill: c.brick },
  { col: 3, row: 4, bg: c.brick, shape: 'hL', fill: c.coral },
  ...joinedCircle(4, 4, c.cream, c.brick),
  { col: 6, row: 4, bg: c.coral, shape: 'dot', fill: c.navy },

  { col: 0, row: 5, bg: c.peach, shape: 'br', fill: c.navy },
  { col: 1, row: 5, bg: c.navy, shape: 'hT', fill: c.coral },
  { col: 2, row: 5, bg: c.flame, shape: 'tr', fill: c.cream },
  { col: 3, row: 5, bg: c.cream, shape: 'dot', fill: c.brick },
  { col: 6, row: 5, bg: c.navy, shape: 'tl', fill: c.flame },
  { col: 7, row: 5, bg: c.peach, shape: 'hB', fill: c.brick },
  { col: 8, row: 5, bg: c.brick, shape: 'bl', fill: c.peach },

  { col: 0, row: 6, bg: c.brick, shape: 'dot', fill: c.peach },
  { col: 1, row: 6, bg: c.cream, shape: 'tr', fill: c.navy },
  { col: 2, row: 6, bg: c.cream, shape: 'tl', fill: c.navy },
  { col: 3, row: 6, bg: c.peach, shape: 'bl', fill: c.flame },
  { col: 4, row: 6, bg: c.navy, shape: 'dot', fill: c.coral },
  { col: 5, row: 6, bg: c.coral, shape: 'hT', fill: c.navy },
  { col: 6, row: 6, bg: c.brick, shape: 'tr', fill: c.cream },
  { col: 7, row: 6, bg: c.brick, shape: 'tl', fill: c.cream },
  { col: 8, row: 6, bg: c.navy, shape: 'dot', fill: c.flame },
];

export default function HeroArt() {
  return (
    <div
      aria-hidden="true"
      className="absolute inset-x-0 bottom-0 top-auto h-[56%] overflow-hidden xl:top-0 xl:h-auto"
    >
      <svg
        viewBox="0 0 1440 1120"
        className="absolute bottom-0 right-0 block h-auto w-[max(1440px,100%)] xl:bottom-auto xl:top-0"
      >
        {tiles.map((tile) => (
          <Tile key={`${tile.col}-${tile.row}`} tile={tile} size={160} />
        ))}
      </svg>
      {/* White haze, strongest behind the headline. */}
      <div className="absolute inset-0 bg-[linear-gradient(120deg,rgba(255,255,255,0.72)_0%,rgba(255,255,255,0.3)_45%,rgba(255,255,255,0.08)_100%)]" />
    </div>
  );
}
