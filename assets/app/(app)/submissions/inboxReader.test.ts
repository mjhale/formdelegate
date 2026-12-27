import type Submission from 'types/submission';
import type { Delivery } from 'types/submission';

import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

import InboxReader from './inboxReader';

const submission: Submission = {
  body: 'A real submission message',
  data: {
    email: 'sender@example.com',
    attachment: {
      field_name: 'attachment',
      file_name: 'request.pdf',
      file_size: 1200,
      url: 'https://example.com/request.pdf',
    },
  },
  flagged_at: null,
  flagged_type: null,
  deliveries: [],
  delivery_state: null,
  form: {
    id: 'form-1',
    name: 'Contact form',
  },
  id: 'submission-1',
  inserted_at: '2026-09-01T12:00:00Z',
  sender: 'A real sender',
  sender_ip: '192.0.2.1',
  sender_referrer: 'https://example.com/contact',
  sender_user_agent: 'Test browser',
  updated_at: '2026-09-01T12:00:00Z',
};

const failed: Delivery = {
  id: 42,
  integration_type: 'webhook',
  destination_label: 'hooks.example.test',
  state: 'failed',
  attempts: 21,
  max_attempts: 20,
  last_attempt_at: '2026-12-01T12:15:00.000000Z',
  error_code: 'retries_exhausted',
  response_status: 503,
  can_retry: true,
};

function renderInbox(submissions: Submission[], repliesEnabled?: boolean) {
  return renderToStaticMarkup(
    createElement(InboxReader, {
      allSelected: false,
      selecting: true,
      repliesEnabled,
      retry: { run: () => {} },
      onSelection: () => {},
      selected: new Set<string>(),
      submissions,
      toggleAll: () => {},
    })
  );
}

describe('real submissions inbox', () => {
  it('marks failed rows and separates lifetime attempts from the limit per run', () => {
    const markup = renderInbox([
      { ...submission, deliveries: [failed], delivery_state: 'failed' },
      { ...submission, id: 'other', delivery_state: 'delivered' },
    ]);
    assert.equal(markup.match(/Delivery failed/g)?.length, 1);
    assert.match(markup, /aria-label="Delivery"/);
    assert.match(markup, /Webhook · hooks.example.test/);
    assert.match(markup, /21 lifetime attempts · Up to 20 per run/);
    assert.match(markup, /2026-12-01 12:15 UTC/);
    assert.match(markup, /HTTP 503/);
    assert.match(markup, /Retries exhausted/);
    assert.match(
      markup,
      /aria-label="Retry delivery using current settings for hooks.example.test"/
    );
  });

  it('shows the last attempted host separately when the retry destination changed', () => {
    const markup = renderInbox([
      {
        ...submission,
        deliveries: [
          { ...failed, retry_destination_label: 'updated.example.test' },
        ],
        delivery_state: 'failed',
      },
    ]);
    assert.match(markup, /Last attempt to hooks.example.test/);
    assert.match(
      markup,
      /Retry uses the current settings for <strong>updated.example.test<\/strong>/
    );
    assert.match(
      markup,
      /aria-label="Retry delivery using current settings for updated.example.test"/
    );
    assert.doesNotMatch(
      markup,
      /aria-label="Retry delivery [^"]*hooks.example.test"/
    );
  });

  it('never offers retry for a nonfailure, a disallowed receipt or a held submission', () => {
    for (const state of ['pending', 'retrying', 'delivered', 'held'] as const) {
      const markup = renderInbox([
        {
          ...submission,
          delivery_state: state,
          // A stale permission flag alone must not enable Retry.
          deliveries: [{ ...failed, state, error_code: null }],
        },
      ]);
      assert.match(markup, new RegExp(`>${state}<`, 'i'));
      assert.doesNotMatch(markup, /Retry delivery|Delivery failed/);
    }
    for (const item of [
      { ...submission, deliveries: [{ ...failed, can_retry: false }] },
      {
        ...submission,
        deliveries: [failed],
        moderation_status: 'review' as const,
      },
      { ...submission, deliveries: [failed], flagged_at: '2026-12-01' },
    ]) {
      const markup = renderInbox([item]);
      assert.match(markup, /hooks.example.test/);
      assert.doesNotMatch(markup, /Retry delivery/);
    }
  });

  it('shows a provider and safe error label without any HTTP details for email', () => {
    const markup = renderInbox([
      {
        ...submission,
        deliveries: [
          {
            ...failed,
            integration_type: 'email',
            destination_label: 'Resend',
            error_code: 'auth',
            response_status: 401,
          },
        ],
      },
    ]);
    assert.match(markup, /Email · Resend/);
    assert.match(markup, /Authentication failed/);
    assert.doesNotMatch(markup, /HTTP 401/);
    assert.match(renderInbox([submission]), /No deliveries recorded/);
  });

  it('renders supplied submissions, selection controls, and attachments only', () => {
    const markup = renderInbox([submission]);
    assert.ok(markup.includes('A real submission message'));
    assert.ok(markup.includes('Select all submissions on this page'));
    assert.ok(markup.includes('Select submission from A real sender'));
    assert.ok(markup.includes('https://example.com/request.pdf'));
    assert.ok(!/sample inbox|preview reply|sample-elena/i.test(markup));
    assert.ok(!markup.includes('inline-reply'));
    assert.ok(!markup.includes('Send reply'));
    assert.ok(!markup.includes('draft a reply'));
    assert.ok(!markup.includes('Drafts stay here'));
    assert.ok(!markup.includes('Email sending not connected'));
  });

  it('keeps the original fields in a disclosure and hides bulk controls at rest', () => {
    const markup = renderToStaticMarkup(
      createElement(InboxReader, {
        submissions: [
          {
            ...submission,
            data: {
              name: 'A real sender',
              phone: '555-0199',
              message: submission.body,
            },
          },
        ],
        onSelection: () => {},
        selected: new Set<string>(),
        allSelected: false,
        toggleAll: () => {},
      })
    );
    assert.ok(!markup.includes('Select submission from'));
    assert.ok(markup.includes('Select submissions'));
    const article = markup.split('<article')[1];
    const [visible, details] = article.split('<details');
    assert.match(visible, /555-0199/);
    assert.equal(visible.match(/A real submission message/g)?.length, 1);
    assert.match(details, /All submitted fields/);
    assert.match(details, /A real submission message/);
  });

  it('marks unread rows only where read state is tracked', () => {
    const rows = [
      { ...submission, id: 'open', read: false },
      { ...submission, id: 'new', sender: 'New sender', read: false },
      { ...submission, id: 'old', sender: 'Old sender', read: true },
    ];
    const render = (onRead?: () => Promise<void>) =>
      renderToStaticMarkup(
        createElement(InboxReader, {
          submissions: rows,
          onRead,
          onSelection: () => {},
          selected: new Set<string>(),
          allSelected: false,
          toggleAll: () => {},
        })
      );
    const tracked = render(async () => {});
    // Before hydration the viewport is unknown. Preserve both mobile dots.
    assert.equal(tracked.match(/>Unread</g)?.length, 2);
    assert.match(tracked, /Unread<\/span><\/span><span[^>]*>New sender/);
    assert.ok(tracked.includes('Mark unread'));
    const untracked = render();
    assert.ok(!untracked.includes('>Unread<'));
    assert.ok(!untracked.includes('Mark unread'));
  });

  it('offers only the bulk actions that fit the view', () => {
    const action = async () => {};
    const render = (view: 'inbox' | 'review' | 'spam') =>
      renderToStaticMarkup(
        createElement(InboxReader, {
          submissions: [{ ...submission, read: false }],
          view,
          selecting: true,
          selected: new Set([submission.id]),
          onApprove: action,
          onSpam: action,
          onDelete: action,
          onRead: view === 'inbox' ? action : undefined,
          onSelection: () => {},
          allSelected: true,
          toggleAll: () => {},
        })
      );
    const bar = (markup: string) =>
      [...markup.split('<form')[0].matchAll(/<button[^>]*>([^<]+)</g)].map(
        (match) => match[1]
      );
    const actions = {
      inbox: ['Mark read', 'Mark as spam'],
      review: ['Approve', 'Mark as spam'],
      spam: ['Not spam'],
    };
    for (const view of ['inbox', 'review', 'spam'] as const) {
      const markup = render(view);
      assert.deepEqual(bar(markup), actions[view]);
      assert.match(
        markup,
        /aria-label="Select submissions" aria-pressed="true"/
      );
      assert.match(markup, /aria-label="Delete submission"/);
      const bulkDelete = markup
        .match(/<button\b[^>]*>[\s\S]*?<\/button>/g)
        ?.find((button) => button.includes('Delete 1'));
      assert.ok(bulkDelete);
      assert.match(bulkDelete, /form="submissions_management"/);
      assert.match(bulkDelete, /selected submission/);
    }
  });

  it('keeps the reader delete separate from empty or partial selections', () => {
    const rows = [
      submission,
      { ...submission, id: 'second' },
      { ...submission, id: 'third' },
    ];
    const render = (ids: string[]) =>
      renderToStaticMarkup(
        createElement(InboxReader, {
          submissions: rows,
          onDelete: async () => {},
          onSelection: () => {},
          selected: new Set(ids),
          selecting: true,
          allSelected: false,
          toggleAll: () => {},
        })
      );
    const empty = render([]);
    assert.match(empty, /aria-label="Delete submission"/);
    assert.doesNotMatch(empty, /Delete \d/);
    const partial = render(['second', 'third']);
    assert.match(partial, /Delete 2/);
    assert.match(partial, /selected submissions/);
    assert.match(
      partial,
      /type="hidden" name="submissionSelect" value="submission-1"/
    );
  });

  it('links each attachment from a multi-file field', () => {
    const file = {
      field_name: 'docs',
      file_size: 100,
      file_name: 'one.txt',
      url: 'https://example.test/one',
    };
    const markup = renderInbox([
      {
        ...submission,
        data: {
          docs: [
            file,
            { ...file, file_name: 'two.txt', url: 'https://example.test/two' },
          ],
        },
      },
    ]);
    assert.match(markup, /href="https:\/\/example\.test\/one"/);
    assert.match(markup, /href="https:\/\/example\.test\/two"/);
  });

  it('shows the non-sending composer only when explicitly enabled', () => {
    const markup = renderInbox([submission], true);
    assert.ok(markup.includes('inline-reply'));
    assert.ok(markup.includes('draft a reply'));
    assert.ok(markup.includes('Drafts stay here'));
    assert.ok(markup.includes('Email sending not connected'));
    assert.ok(!markup.includes('Send reply'));
  });

  it('shows fields and attachments without expanding anything', () => {
    const markup = renderInbox([submission]);
    assert.ok(markup.includes('sender@example.com'));
    assert.ok(markup.includes('request.pdf'));
    assert.match(markup, /<summary[^>]*>Sender details and spam check/);
    assert.doesNotMatch(markup, /<details[^>]*open=""/);
  });

  it('hides the reply composer when explicitly disabled', () => {
    const markup = renderInbox([submission], false);
    assert.ok(!markup.includes('inline-reply'));
    assert.ok(!markup.includes('Send reply'));
  });

  it('shows the empty state rather than fictional messages', () => {
    const markup = renderInbox([]);
    assert.ok(markup.includes('No submissions to show'));
    assert.ok(!markup.includes('Select all submissions on this page'));
    assert.ok(!markup.includes('name="submissionSelect"'));
    assert.ok(!/sample inbox|preview reply|sample-elena/i.test(markup));
  });
});
