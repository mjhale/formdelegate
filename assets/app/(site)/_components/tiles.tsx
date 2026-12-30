// Modular-grid tiles: a square with a quarter-circle, half-circle or dot.

export const palette = {
  navy: '#13203a',
  brick: '#bf453d',
  flame: '#e0634f',
  coral: '#f3a07f',
  peach: '#f9cfae',
  cream: '#fdf3e7',
};

// tl/tr/br/bl: quarter-circle whose corner sits at that corner of the tile.
// hT/hB/hL/hR: half-circle hanging from that edge.
// big: one circle filling a 2x2 block. bigT: a half-circle hanging from the
// top of a 2x1 block. These are drawn as a single shape, because separate
// quarter tiles show hairline seams where they meet when the grid is scaled.
export type Shape =
  | 'tl'
  | 'tr'
  | 'br'
  | 'bl'
  | 'hT'
  | 'hB'
  | 'hL'
  | 'hR'
  | 'dot'
  | 'big'
  | 'bigT';

export type TileSpec = {
  col: number;
  row: number;
  shape: Shape;
  fill: string;
  bg?: string;
};

function shapePath(shape: Exclude<Shape, 'dot' | 'big' | 'bigT'>, s: number) {
  const h = s / 2;

  switch (shape) {
    case 'tl':
      return `M0 0H${s}A${s} ${s} 0 0 1 0 ${s}Z`;
    case 'tr':
      return `M${s} 0V${s}A${s} ${s} 0 0 1 0 0Z`;
    case 'br':
      return `M${s} ${s}H0A${s} ${s} 0 0 1 ${s} 0Z`;
    case 'bl':
      return `M0 ${s}V0A${s} ${s} 0 0 1 ${s} ${s}Z`;
    case 'hT':
      return `M0 0A${h} ${h} 0 0 0 ${s} 0Z`;
    case 'hB':
      return `M0 ${s}A${h} ${h} 0 0 1 ${s} ${s}Z`;
    case 'hL':
      return `M0 0A${h} ${h} 0 0 1 0 ${s}Z`;
    case 'hR':
      return `M${s} 0A${h} ${h} 0 0 0 ${s} ${s}Z`;
  }
}

export function Tile({
  tile,
  size,
}: {
  tile: Omit<TileSpec, 'col' | 'row'> & Partial<Pick<TileSpec, 'col' | 'row'>>;
  size: number;
}) {
  const { col = 0, row = 0, shape, fill, bg } = tile;
  const width = shape === 'big' || shape === 'bigT' ? size * 2 : size;
  const height = shape === 'big' ? size * 2 : size;

  return (
    <g transform={`translate(${col * size} ${row * size})`}>
      {bg ? (
        // crispEdges snaps the square to whole pixels, so neighbouring
        // backgrounds meet without an antialiased gap.
        <rect
          width={width}
          height={height}
          fill={bg}
          shapeRendering="crispEdges"
        />
      ) : null}
      {shape === 'dot' ? (
        <circle cx={size / 2} cy={size / 2} r={size * 0.35} fill={fill} />
      ) : shape === 'big' ? (
        <circle cx={size} cy={size} r={size} fill={fill} />
      ) : shape === 'bigT' ? (
        <path d={`M0 0A${size} ${size} 0 0 0 ${size * 2} 0Z`} fill={fill} />
      ) : (
        <path d={shapePath(shape, size)} fill={fill} />
      )}
    </g>
  );
}

// The repeating band of tiles along the footer and the app sidebar.
export const bandTiles: Omit<TileSpec, 'row'>[] = [
  { col: 0, bg: palette.navy, shape: 'tl', fill: palette.flame },
  { col: 1, bg: palette.peach, shape: 'br', fill: palette.brick },
  { col: 2, bg: palette.brick, shape: 'dot', fill: palette.peach },
  { col: 3, bg: palette.cream, shape: 'tr', fill: palette.navy },
  { col: 4, bg: palette.navy, shape: 'bl', fill: palette.coral },
  { col: 5, bg: palette.coral, shape: 'tl', fill: palette.navy },
  { col: 6, bg: palette.brick, shape: 'hT', fill: palette.peach },
  { col: 7, bg: palette.peach, shape: 'br', fill: palette.flame },
  { col: 8, bg: palette.navy, shape: 'dot', fill: palette.coral },
  { col: 9, bg: palette.flame, shape: 'tr', fill: palette.cream },
  { col: 10, bg: palette.cream, shape: 'bl', fill: palette.brick },
  { col: 11, bg: palette.brick, shape: 'tl', fill: palette.peach },
  { col: 12, bg: palette.navy, shape: 'br', fill: palette.coral },
  { col: 13, bg: palette.coral, shape: 'dot', fill: palette.navy },
  { col: 14, bg: palette.flame, shape: 'tr', fill: palette.navy },
];
