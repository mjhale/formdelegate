import type { BillingUsage, BillingUsageStatus } from 'types/user';

import assert from 'node:assert/strict';
import test from 'node:test';

import { usageBannerMessage } from './usageBannerMessage';

function usage(
  submissions: BillingUsageStatus,
  storage: BillingUsageStatus
): BillingUsage['usage'] {
  return {
    forms: { grace_limit: null, limit: 0, status: 'unlimited', used: 3 },
    storage: {
      grace_limit_bytes: 2250,
      limit_bytes: 1000,
      status: storage,
      used_bytes: 0,
    },
    submissions: { grace_limit: 225, limit: 100, status: submissions, used: 0 },
  };
}

test('shows nothing while usage is within the plan', () => {
  assert.equal(usageBannerMessage(usage('ok', 'ok')), null);
});

test('reports the most severe resource', () => {
  assert.match(
    usageBannerMessage(usage('warning', 'blocked')) ?? '',
    /file uploads are being rejected/
  );
  assert.match(
    usageBannerMessage(usage('over_limit', 'warning')) ?? '',
    /over the submissions included/
  );
  assert.match(
    usageBannerMessage(usage('warning', 'ok')) ?? '',
    /80% of the submissions/
  );
  assert.match(
    usageBannerMessage(usage('blocked', 'ok')) ?? '',
    /New submissions are being rejected/
  );
});
