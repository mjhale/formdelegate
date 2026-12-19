import type Form from 'types/form';

export type ProtectionNote = { label: string; warning: boolean };

// What stands between a form's endpoint and spam, from the settings that
// are actually enforced: the spam filter and the allowed websites.
export function protectionNotes(
  form: Pick<Form, 'spam_filter_mode' | 'submission_source_policy' | 'hosts'>
): ProtectionNote[] {
  const hosts = form.hosts?.length ?? 0;
  const filter =
    form.spam_filter_mode === 'off'
      ? { label: 'Spam filter off', warning: true }
      : form.spam_filter_mode === 'review_all'
        ? { label: 'Every submission held for review', warning: false }
        : { label: 'Spam filter on', warning: false };
  const source =
    form.submission_source_policy !== 'restricted'
      ? { label: 'Any website can post', warning: true }
      : hosts === 0
        ? { label: 'No allowed websites', warning: true }
        : {
            label: `Accepts ${hosts} ${hosts === 1 ? 'website' : 'websites'}`,
            warning: false,
          };
  return [filter, source];
}
