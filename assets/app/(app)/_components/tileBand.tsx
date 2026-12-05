import { Tile, bandTiles, palette } from '../../(site)/_components/tiles';

// The marketing footer's band of tiles, cropped by the sidebar's width.
export function TileBand({
  size,
  className = '',
}: {
  size: number;
  className?: string;
}) {
  const width = bandTiles.length * size;

  return (
    <svg
      aria-hidden="true"
      className={`block shrink-0 ${className}`}
      height={size}
      viewBox={`0 0 ${width} ${size}`}
      width={width}
    >
      {bandTiles.map((tile) => (
        <Tile key={tile.col} tile={tile} size={size} />
      ))}
    </svg>
  );
}

// One tile closing off the bottom of the icon rail.
export function RailTile({ className = '' }: { className?: string }) {
  return (
    <svg
      aria-hidden="true"
      className={`block shrink-0 ${className}`}
      height={72}
      viewBox="0 0 72 72"
      width={72}
    >
      <Tile
        tile={{ bg: palette.navy, shape: 'bl', fill: palette.coral }}
        size={72}
      />
    </svg>
  );
}
