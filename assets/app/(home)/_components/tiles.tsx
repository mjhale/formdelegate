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
export type Shape =
  'tl' | 'tr' | 'br' | 'bl' | 'hT' | 'hB' | 'hL' | 'hR' | 'dot';

export type TileSpec = {
  col: number;
  row: number;
  shape: Shape;
  fill: string;
  bg?: string;
};

function shapePath(shape: Exclude<Shape, 'dot'>, s: number) {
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

  return (
    <g transform={`translate(${col * size} ${row * size})`}>
      {bg ? <rect width={size} height={size} fill={bg} /> : null}
      {shape === 'dot' ? (
        <circle cx={size / 2} cy={size / 2} r={size * 0.35} fill={fill} />
      ) : (
        <path d={shapePath(shape, size)} fill={fill} />
      )}
    </g>
  );
}

// Four quarter-circles in a 2x2 block that join into one large circle.
export function joinedCircle(
  col: number,
  row: number,
  bg: string,
  fill: string
): TileSpec[] {
  return [
    { col, row, bg, shape: 'br', fill },
    { col: col + 1, row, bg, shape: 'bl', fill },
    { col, row: row + 1, bg, shape: 'tr', fill },
    { col: col + 1, row: row + 1, bg, shape: 'tl', fill },
  ];
}
