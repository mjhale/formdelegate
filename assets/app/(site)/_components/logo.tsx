// Letter D built from the modular grid: a bar and two quarter-circles.
export function LogoMark({
  size = 26,
  reversed = false,
}: {
  size?: number;
  reversed?: boolean;
}) {
  return (
    <svg
      width={size * 0.9}
      height={size}
      viewBox="0 0 36 40"
      aria-hidden="true"
      className="shrink-0"
    >
      <rect width="13" height="40" fill={reversed ? '#fdf3e7' : '#13203a'} />
      <path
        d="M17 0A19 19 0 0 1 36 19H17Z"
        fill={reversed ? '#e0634f' : '#bf453d'}
      />
      <path d="M17 21H36A19 19 0 0 1 17 40Z" fill="#f3a07f" />
    </svg>
  );
}
