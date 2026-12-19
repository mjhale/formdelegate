import type Submission from 'types/submission';

// The sender, message and remaining fields of a submission, for a row or
// the reader.
export function messageParts(
  s: Partial<Pick<Submission, 'sender' | 'body' | 'data'>>
) {
  const entries = Object.entries(s.data ?? {});
  const fields = entries.filter(
    (e): e is [string, string] => typeof e[1] === 'string'
  );
  const files = entries.flatMap(([, value]) =>
    !value || typeof value === 'string'
      ? []
      : Array.isArray(value)
        ? value
        : [value]
  );
  const email =
    typeof s.data?.email === 'string'
      ? s.data.email
      : s.sender?.includes('@')
        ? s.sender
        : undefined;
  const sender = s.sender || email || 'Anonymous';
  const body = s.body?.trim()
    ? s.body
    : typeof s.data?.message === 'string'
      ? s.data.message
      : '';
  const extra = fields.filter(([key, value]) => {
    const field = key.toLowerCase();
    return !(
      (field === 'email' && value === email) ||
      (['name', 'sender'].includes(field) && value === sender) ||
      (['message', 'body'].includes(field) && value === body)
    );
  });
  return { sender, email, body, extra, fields, files };
}
