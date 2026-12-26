import { palette as c } from '../tiles';

export function Flower({ className }: { className?: string }) {
  return (
    <svg
      viewBox="-20 -20 40 40"
      aria-hidden="true"
      width="32"
      height="32"
      className={className}
    >
      <FlowerMark />
    </svg>
  );
}

export function FlowerMark() {
  return (
    <>
      {[0, 90, 180, 270].map((r) => (
        <path
          key={r}
          transform={'rotate(' + r + ')'}
          d="M0 0V-9A9 9 0 1 1 9 0Z"
          fill={r % 180 === 0 ? c.flame : c.brick}
        />
      ))}
      <circle r="7" fill={c.navy} />
      <circle r="2.5" fill={c.cream} />
    </>
  );
}

export function RecordMark() {
  return (
    <>
      <circle r="15" fill={c.navy} />
      <circle r="7" fill={c.flame} />
      <circle r="2.2" fill={c.cream} />
    </>
  );
}
