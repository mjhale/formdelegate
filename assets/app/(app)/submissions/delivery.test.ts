import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { restoredRetryNotice } from './delivery';

describe('retry feedback after a failed-inbox redirect', () => {
  const scope = { teamId: 'team-a', currentUserId: 7 };
  const notice = {
    submissionId: 'submission-a',
    message: 'Queued',
    error: false,
  };
  const carried = { scope, notice, at: 1000 };

  it('restores the same member’s notice only within five seconds', () => {
    assert.equal(restoredRetryNotice(carried, { ...scope }, 5999), notice);
    assert.equal(restoredRetryNotice(carried, scope, 6000), undefined);
  });

  it('does not carry feedback across teams, users or other readers', () => {
    for (const other of [
      { ...scope, teamId: 'team-b' },
      { ...scope, currentUserId: 8 },
      undefined,
    ]) {
      assert.equal(restoredRetryNotice(carried, other, 1001), undefined);
    }
  });
});
