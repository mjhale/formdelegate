import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { searchPreview, splitMatches } from './highlight';

describe('search highlighting', () => {
  it('splits text around every match, whatever the case', () => {
    assert.deepEqual(
      splitMatches('Workshop for the workshop team', 'WORKSHOP'),
      [
        { text: 'Workshop', match: true },
        { text: ' for the ', match: false },
        { text: 'workshop', match: true },
        { text: ' team', match: false },
      ]
    );
  });

  it('leaves text whole without a query or a match', () => {
    assert.deepEqual(splitMatches('Hello', ' '), [
      { text: 'Hello', match: false },
    ]);
    assert.deepEqual(splitMatches('Hello', 'x'), [
      { text: 'Hello', match: false },
    ]);
  });

  it('starts a long preview near the match', () => {
    const preview = `${'a'.repeat(50)} needle in the text`;
    assert.equal(
      searchPreview(preview, [], 'needle'),
      `…${'a'.repeat(19)} needle in the text`
    );
    assert.equal(searchPreview('needle first', [], 'needle'), 'needle first');
  });

  it('shows the matching field when the preview does not match', () => {
    assert.equal(
      searchPreview('A message', [['phone', '555-0199']], '0199'),
      'phone: 555-0199'
    );
    assert.equal(searchPreview('A message', [], 'zzz'), 'A message');
  });
});
