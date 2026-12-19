import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { protectionNotes } from './protection';

describe('form protection notes', () => {
  it('reports the enforced settings without warnings when both are on', () => {
    assert.deepEqual(
      protectionNotes({
        spam_filter_mode: 'balanced',
        submission_source_policy: 'restricted',
        hosts: ['example.com', '*.example.com'],
      }),
      [
        { label: 'Spam filter on', warning: false },
        { label: 'Accepts 2 websites', warning: false },
      ]
    );
  });

  it('warns when the filter is off or any website can post', () => {
    assert.deepEqual(
      protectionNotes({
        spam_filter_mode: 'off',
        submission_source_policy: 'unrestricted',
        hosts: ['saved.example.com'],
      }),
      [
        { label: 'Spam filter off', warning: true },
        { label: 'Any website can post', warning: true },
      ]
    );
  });

  it('warns when access is restricted to no websites', () => {
    assert.deepEqual(
      protectionNotes({
        spam_filter_mode: 'review_all',
        submission_source_policy: 'restricted',
        hosts: null,
      }),
      [
        { label: 'Every submission held for review', warning: false },
        { label: 'No allowed websites', warning: true },
      ]
    );
  });
});
