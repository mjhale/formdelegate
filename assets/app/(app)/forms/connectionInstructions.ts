import { publicFormEndpoint } from '../../utils/publicFormEndpoint';

export function formOpeningTag(id: string) {
  return `<form action="${publicFormEndpoint(id)}" method="POST">`;
}

export function aiInstructions({ id, name }: { id: string; name: string }) {
  return `Connect my existing ${JSON.stringify(name)} form to Form Delegate.
Use POST to ${publicFormEndpoint(id)}

Keep the design and validation. Give every field a name and preserve file uploads. If JavaScript handles submission, request JSON and show success only after acceptance.

If the form is unclear, ask me first. Show me the changes without submitting or publishing.`;
}
