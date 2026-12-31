import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import type Submission from 'types/submission';
import ModerationDetails, {
  isHeld,
  moderationLabel,
  statusLine,
} from './moderationDetails';

const make = (attrs: Partial<Submission>) =>
  ({ flagged_at: null, ...attrs }) as Submission;

describe('submission moderation', () => {
  it('distinguishes review, spam, approval and legacy submissions', () => {
    for (const [status, label, held] of [
      ['review', 'Needs review', true],
      ['spam', 'Spam', true],
      ['pending', 'Awaiting classification', true],
      ['approved', 'Approved', false],
      ['accepted', 'Accepted', false],
      ['unclassified', 'Not assessed', false],
    ] as const) {
      const s = make({ moderation_status: status });
      assert.equal(moderationLabel(s), label);
      assert.equal(isHeld(s), held);
    }
    assert.equal(moderationLabel(make({ flagged_at: '2026-10-28' })), 'Spam');
  });
  it('describes automatic decisions and attributes manual verdicts', () => {
    const approved = make({ moderation_status: 'approved', reviewed_by_id: 7 });
    assert.equal(statusLine(approved, 7), 'Approved by you');
    assert.equal(statusLine(approved, 8), 'Approved by a teammate');
    assert.equal(
      statusLine(make({ moderation_status: 'approved' })),
      'Approved'
    );
    const flagged = make({
      moderation_status: 'spam',
      flagged_at: '2026-11-01',
      reviewed_by_id: 7,
      spam_assessment: {
        engine: 'builtin-v2',
        mode: 'balanced',
        decision: 'spam',
        score: 6,
        reasons: ['similar_spam_campaign', 'unrealistic_earnings'],
      },
    });
    assert.equal(statusLine(flagged, 7), 'Caught by the spam filter');
    assert.equal(
      statusLine({ ...flagged, reviewed_at: '2026-11-01' }, 7),
      'Marked as spam by you'
    );
    assert.equal(
      statusLine(make({ moderation_status: 'review' })),
      'Held for review'
    );
    assert.equal(
      statusLine(make({ moderation_status: 'pending' })),
      'Waiting for the spam check'
    );
    assert.equal(
      statusLine(make({ moderation_status: 'accepted' })),
      'Passed the spam filter'
    );
    assert.equal(statusLine(make({ moderation_status: 'unclassified' })), null);
    assert.equal(
      statusLine(
        make({ flagged_at: '2026-09-01', moderation_status: 'unclassified' })
      ),
      'Marked as spam'
    );
  });
  it('distinguishes disabled filtering from passing a spam check', () => {
    const unfiltered = make({
      moderation_status: 'accepted',
      spam_assessment: {
        engine: 'builtin-v1',
        decision: 'accepted',
        mode: 'off',
        score: 0,
        reasons: ['filter_disabled'],
      },
    });
    assert.equal(statusLine(unfiltered), 'Spam filtering was off');
    assert.equal(
      statusLine({ ...unfiltered, moderation_status: 'approved' }),
      'Approved'
    );
  });

  it('explains recovery, original reasons, and rule scores accessibly', () => {
    const markup = renderToStaticMarkup(
      createElement(ModerationDetails, {
        submission: make({
          moderation_status: 'review',
          spam_assessment: {
            engine: 'builtin-v1',
            decision: 'review',
            mode: 'balanced',
            score: 3,
            reasons: ['commercial_solicitation', 'repeated_content'],
          },
        }),
      })
    );
    assert.match(markup, /aria-label="Spam review"/);
    assert.match(markup, /Delivery is on hold/);
    assert.match(markup, /choose Approve/);
    assert.match(markup, /Promotional or prize solicitation language/);
    assert.match(markup, /not a probability/);
    assert.match(markup, /Repeated content/);
  });
  for (const [code, explanation] of [
    [
      'manual_spam_match',
      'A reviewer marked a matching submission as spam on this form',
    ],
    [
      'similar_spam_campaign',
      'A reviewer marked a similarly worded message as spam on this form',
    ],
    ['unrealistic_earnings', 'Offers unusually high pay for a simple task'],
    [
      'unsolicited_outreach',
      'Sales pitch with reply or trial instructions, or an offer to send bulk ads',
    ],
    [
      'suspicious_download',
      'Pairs a download link with password or login instructions',
    ],
  ]) {
    it(`explains ${code} without repeating sender details or content`, () => {
      const markup = renderToStaticMarkup(
        createElement(ModerationDetails, {
          submission: make({
            moderation_status: 'review',
            sender: 'sender@example.test',
            sender_ip: '192.0.2.12',
            body: 'See https://private.example/offer',
            spam_assessment: {
              engine: 'builtin-v2',
              decision: 'review',
              mode: 'balanced',
              score: 3,
              reasons: [code],
            },
          }),
        })
      );
      assert.ok(markup.includes(`<li>${explanation}</li>`));
      assert.doesNotMatch(
        markup,
        /sender@example|192\.0\.2\.12|private\.example/
      );
    });
  }

  it('identifies the original check before its reasons after approval', () => {
    const markup = renderToStaticMarkup(
      createElement(ModerationDetails, {
        submission: make({
          moderation_status: 'approved',
          reviewed_at: '2026-11-02T08:00:00Z',
          spam_assessment: {
            engine: 'builtin-v2',
            decision: 'spam',
            mode: 'balanced',
            score: 6,
            reasons: ['similar_spam_campaign', 'unrealistic_earnings'],
          },
        }),
      })
    );
    assert.match(markup, /Approved for delivery/);
    assert.match(markup, /Original spam check.*<li>.*similarly worded/);
    assert.match(markup, /Original assessment: spam/);
    assert.match(markup, /will not resend completed deliveries/);
    assert.doesNotMatch(markup, /on hold/);
  });

  it('does not display unknown reasons that may include private text', () => {
    const markup = renderToStaticMarkup(
      createElement(ModerationDetails, {
        submission: make({
          moderation_status: 'review',
          spam_assessment: {
            engine: 'builtin-v1',
            decision: 'review',
            mode: 'balanced',
            score: 3,
            reasons: ['<script>alert(1)</script>_private@example.test'],
          },
        }),
      })
    );
    assert.match(markup, /Unrecognized spam signal/);
    assert.doesNotMatch(markup, /script|private@example/);
  });

  it('does not deny prior deliveries when a member marks an item as spam', () => {
    const markup = renderToStaticMarkup(
      createElement(ModerationDetails, {
        submission: make({
          moderation_status: 'spam',
          delivery_state: 'delivered',
          reviewed_at: '2026-11-02T08:00:00Z',
          spam_assessment: {
            engine: 'builtin-v1',
            decision: 'accepted',
            mode: 'balanced',
            score: 0,
            reasons: [],
          },
        }),
      })
    );
    assert.match(markup, /Further delivery is on hold/);
    assert.match(markup, /Original spam check.*No configured spam signals/);
    assert.doesNotMatch(markup, /Nothing was emailed/);
  });
});
