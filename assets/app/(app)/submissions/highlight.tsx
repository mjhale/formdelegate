// Where a search matched, so a row can show it.

export function splitMatches(
  text: string,
  query?: string
): { text: string; match: boolean }[] {
  const needle = query?.trim().toLowerCase();
  if (!needle) return [{ text, match: false }];
  const parts: { text: string; match: boolean }[] = [];
  const haystack = text.toLowerCase();
  let from = 0;
  for (
    let at = haystack.indexOf(needle);
    at !== -1;
    at = haystack.indexOf(needle, from)
  ) {
    if (at > from) parts.push({ text: text.slice(from, at), match: false });
    parts.push({ text: text.slice(at, at + needle.length), match: true });
    from = at + needle.length;
  }
  if (from < text.length) parts.push({ text: text.slice(from), match: false });
  return parts;
}

// A row shows one truncated line, so start it near the match. When the match
// is in a field the preview leaves out, show that field instead.
export function searchPreview(
  preview: string,
  fields: [string, string][],
  query?: string
): string {
  const needle = query?.trim().toLowerCase();
  if (!needle) return preview;
  const around = (text: string) => {
    const at = text.toLowerCase().indexOf(needle);
    return at > 30 ? `…${text.slice(at - 20)}` : text;
  };
  if (preview.toLowerCase().includes(needle)) return around(preview);
  const field = fields.find(([, value]) =>
    value.toLowerCase().includes(needle)
  );
  return field ? `${field[0]}: ${around(field[1])}` : preview;
}

export default function Highlight({
  text,
  query,
}: {
  text: string;
  query?: string;
}) {
  return splitMatches(text, query).map((part, i) =>
    part.match ? (
      <mark key={i} className="rounded-sm bg-[#ffe3a3] text-inherit">
        {part.text}
      </mark>
    ) : (
      part.text
    )
  );
}
