import type Submission from 'types/submission';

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
  form: {
    callback_success_includes_data: false,
    callback_success_url: null,
    email_integrations: [],
    hosts: null,
    id: 'form-1',
    inserted_at: '2026-09-01T12:00:00Z',
    name: 'Contact form',
    submission_source_policy: 'unrestricted',
    submission_count: 1,
    updated_at: '2026-09-01T12:00:00Z',
    verified: true,
  },
  id: 'submission-1',
  inserted_at: '2026-09-01T12:00:00Z',
  sender: 'A real sender',
  sender_ip: '192.0.2.1',
  sender_referrer: 'https://example.com/contact',
  sender_user_agent: 'Test browser',
  updated_at: '2026-09-01T12:00:00Z',
};

function renderInbox(submissions: Submission[], repliesEnabled?: boolean) {
  return renderToStaticMarkup(
    createElement(InboxReader, {
      allSelected: false,
      selecting: true,
      repliesEnabled,
      onSelection: () => {},
      selected: new Set<string>(),
      submissions,
      toggleAll: () => {},
    })
  );
}

describe('real submissions inbox', () => {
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
