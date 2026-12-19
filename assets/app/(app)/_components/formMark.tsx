// The API returns forms in creation order. Use that same order in the
// sidebar, inbox, and directory, even when the inbox is filtered.
const shapes = [
  'rounded-r-full bg-fd-flame',
  'rounded-full border-[3px] border-[#ecaa43]',
  'bg-[#6fa69a] [clip-path:polygon(50%_0,100%_100%,0_100%)]',
  'rounded-bl-full bg-[#ee936e]',
  'rounded-t-full bg-[#91a4d4]',
  'rotate-45 scale-75 bg-[#cf787e]',
];

export default function FormMark({
  index,
  small = false,
}: {
  index: number;
  small?: boolean;
}) {
  return (
    <span
      aria-hidden="true"
      className={`inline-block shrink-0 ${small ? 'size-2.5' : 'size-3.5'} ${shapes[Math.max(index, 0) % shapes.length]}`}
    />
  );
}
