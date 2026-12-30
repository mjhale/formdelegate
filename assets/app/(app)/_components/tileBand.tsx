import { Tile, palette } from '../../(site)/_components/tiles';

// Two rows of the same tile vocabulary as the public site.
export function PostboxTiles() {
  const { flame, brick, navy, cream, peach, coral } = palette;
  return (
    <svg
      viewBox="0 0 200 100"
      className="block w-full shrink-0 [@media(max-height:570px)]:hidden"
      aria-hidden="true"
    >
      <Tile size={50} tile={{ shape: 'br', bg: navy, fill: flame }} />
      <Tile
        size={35}
        tile={{
          shape: 'br',
          bg: flame,
          fill: cream,
          col: 15 / 35,
          row: 15 / 35,
        }}
      />
      <Tile size={20} tile={{ shape: 'br', fill: navy, col: 1.5, row: 1.5 }} />
      <Tile size={50} tile={{ shape: 'dot', bg: brick, fill: peach, col: 1 }} />
      <path fill={cream} d="M100 0h50v50h-50z" />
      <path fill={coral} d="M100 0h50l-50 50Z" />
      <Tile size={50} tile={{ shape: 'tl', bg: flame, fill: navy, col: 3 }} />
      <path fill={coral} d="M0 50l50 50H0Z" />
      <Tile
        size={50}
        tile={{ shape: 'br', bg: cream, fill: flame, row: 1, col: 1 }}
      />
      <Tile
        size={50}
        tile={{ shape: 'tl', bg: brick, fill: peach, row: 1, col: 2 }}
      />
      <Tile
        size={50}
        tile={{ shape: 'dot', bg: coral, fill: navy, row: 1, col: 3 }}
      />
    </svg>
  );
}
