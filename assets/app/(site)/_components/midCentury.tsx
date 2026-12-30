import { palette as c } from './tiles';

// Background art for the inner pages, drawn in the home page's palette after
// four mid-century references: Alexander Girard's stripes, Paul Rand's
// cut-paper collage, Saul Bass's jagged bars and Maija Isola's big waves.

// Small seeded generator, so each piece is identical on every render.
function seeded(seed: number) {
  let a = seed;

  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;

    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const fill = 'absolute inset-0 h-full w-full';

function buildStripes(width: number) {
  const random = seeded(11);
  const widths = [10, 16, 24, 36, 56];
  const colors = [c.navy, c.brick, c.flame, c.coral, c.peach, c.cream];
  const stripes: { x: number; width: number; color: string }[] = [];
  let previous = '';

  for (let x = 0; x < width;) {
    const stripeWidth = widths[Math.floor(random() * widths.length)];
    const options = colors.filter((color) => color !== previous);
    const color = options[Math.floor(random() * options.length)];

    stripes.push({ x, width: stripeWidth, color });
    previous = color;
    x += stripeWidth;
  }

  return stripes;
}

const stripes = buildStripes(1600);

// 1 · Stripes, after Alexander Girard.
export function Stripes() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 1600 320"
      preserveAspectRatio="xMinYMid slice"
      className={fill}
    >
      {stripes.map((stripe) => (
        <rect
          key={stripe.x}
          x={stripe.x}
          width={stripe.width}
          height="320"
          fill={stripe.color}
          shapeRendering="crispEdges"
        />
      ))}
    </svg>
  );
}

// 3 · Cut-paper collage, after Paul Rand.
export function Collage() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 600 320"
      preserveAspectRatio="xMidYMid slice"
      className={fill}
    >
      <rect width="600" height="320" fill={c.cream} />
      <circle cx="120" cy="150" r="92" fill={c.flame} />
      <rect
        x="160"
        y="70"
        width="130"
        height="180"
        fill={c.navy}
        transform="rotate(-8 225 160)"
      />
      <circle cx="268" cy="218" r="52" fill={c.peach} />
      <polygon points="340,44 452,78 420,240 318,214" fill={c.coral} />
      <circle cx="492" cy="132" r="74" fill={c.brick} />
      <rect
        x="520"
        y="160"
        width="76"
        height="104"
        fill={c.peach}
        transform="rotate(12 558 212)"
      />
      <circle cx="408" cy="140" r="18" fill={c.navy} />
      <circle cx="60" cy="272" r="20" fill={c.navy} />
      <rect
        x="24"
        y="36"
        width="68"
        height="16"
        fill={c.brick}
        transform="rotate(-14 58 44)"
      />
      <circle cx="566" cy="44" r="16" fill={c.flame} />
    </svg>
  );
}

function buildBars(width: number, height: number) {
  const random = seeded(4);
  const between = (min: number, max: number) =>
    Math.round(min + random() * (max - min));
  const bars: { points: string; color: string }[] = [];

  for (let x = 6; x < width;) {
    const barWidth = between(14, 28);
    const barHeight = between(height * 0.3, height * 0.92);
    const slant = between(-12, 12);
    const top = height - barHeight;

    bars.push({
      points: `${x},${height} ${x + between(-3, 3)},${top} ${x + barWidth},${top + slant} ${x + barWidth + between(-3, 3)},${height}`,
      color: random() < 0.82 ? c.navy : c.cream,
    });
    x += barWidth + between(6, 16);
  }

  return bars;
}

const bars = buildBars(2000, 240);

// 4 · Jagged bars, after Saul Bass.
export function JaggedBars() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 2000 240"
      preserveAspectRatio="xMidYMax slice"
      className={fill}
    >
      <rect width="2000" height="240" fill={c.flame} />
      {bars.map((bar) => (
        <polygon key={bar.points} points={bar.points} fill={bar.color} />
      ))}
    </svg>
  );
}

const waveColors = [c.peach, c.coral, c.flame, c.brick, c.navy];

function wavePath(index: number, width: number, height: number) {
  const y = 60 + index * 64;
  let x = -300 + (index % 2) * 100;
  let d = `M${x} ${y}`;

  while (x < width + 200) {
    d += `Q${x + 50} ${y - 44} ${x + 100} ${y}T${x + 200} ${y}`;
    x += 200;
  }

  return `${d}V${height}H-300Z`;
}

// 12 · Big waves, after Maija Isola.
export function Waves() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 800 420"
      preserveAspectRatio="xMidYMax slice"
      className={fill}
    >
      {waveColors.map((color, index) => (
        <path key={color} d={wavePath(index, 800, 420)} fill={color} />
      ))}
    </svg>
  );
}
