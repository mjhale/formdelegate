import { randomUUID } from 'node:crypto';
import { createServer } from 'node:http';

const host = '127.0.0.1';
const port = 3101;
const frontendOrigin = 'http://127.0.0.1:3100';
const preservedMessage = '  Symbols &=+ stay\non two lines  ';
const notificationTeamId = '30303030-3030-4030-8030-303030303030';
const notificationSubmissionId = '40404040-4040-4040-8040-404040404040';

const corsHeaders = {
  'Access-Control-Allow-Headers': 'Accept, Content-Type',
  'Access-Control-Allow-Methods': 'GET, POST, PUT, OPTIONS',
  'Access-Control-Allow-Origin': frontendOrigin,
};

function sendJson(response, status, body) {
  response.writeHead(status, {
    ...corsHeaders,
    'Content-Type': 'application/json',
  });
  response.end(JSON.stringify(body));
}

async function readBody(request) {
  const chunks = [];

  for await (const chunk of request) {
    chunks.push(chunk);
  }

  return Buffer.concat(chunks).toString('utf8');
}

async function readJson(request) {
  return JSON.parse(await readBody(request));
}

async function readForm(request) {
  return new URLSearchParams(await readBody(request));
}

const deliveryTargets = [
  'hooks.example.test',
  'Resend',
  'new.example.test',
  'crm.example.test',
  'disabled.example.test',
].map((destination_label, index) => ({
  form_integration_id: `60606060-6060-4060-8060-60606060606${index}`,
  integration_type: destination_label === 'Resend' ? 'email' : 'webhook',
  destination_label,
}));

function receipt(id, target, fields = {}) {
  return {
    id,
    integration_type: target.integration_type,
    destination_label: target.destination_label,
    state: 'pending',
    attempts: 0,
    max_attempts: 20,
    last_attempt_at: null,
    error_code: null,
    response_status: null,
    can_retry: false,
    ...fields,
  };
}

function addDeliveryFixtures(submissions) {
  const [hooks, email, pending, crm, disabled] = deliveryTargets;
  const last_attempt_at = '2026-12-01T12:15:00.000000Z';
  const failed = {
    state: 'failed',
    attempts: 20,
    last_attempt_at,
    error_code: 'retries_exhausted',
    response_status: 503,
  };
  const delivered = {
    state: 'delivered',
    attempts: 1,
    last_attempt_at: '2026-12-01T10:00:05.000000Z',
  };
  submissions[0].deliveries = [
    receipt(42, hooks, { ...failed, can_retry: true }),
    receipt(43, email, delivered),
    receipt(44, pending),
    receipt(45, crm, {
      state: 'retrying',
      attempts: 2,
      last_attempt_at,
      error_code: 'timeout',
    }),
  ];
  if (!submissions[1]) return;
  submissions[1].deliveries = [receipt(null, hooks, { state: 'held' })];
  // The paged mailbox has fifteen more matching submissions.
  for (const [index, item] of submissions.slice(2).entries()) {
    item.read = true;
    item.deliveries = [
      receipt(60 + index, hooks, {
        ...failed,
        can_retry: true,
        retry_destination_label: 'updated.example.test',
      }),
    ];
  }
  submissions.push(
    {
      ...submissions[0],
      id: '80808080-8080-4080-8080-808080808080',
      sender: 'Mina Patel',
      read: true,
      deliveries: [receipt(48, email, delivered)],
    },
    {
      ...submissions[0],
      id: '70707070-7070-4070-8070-707070707070',
      sender: 'Former customer',
      data: { message: 'Previous destinations' },
      read: true,
      deliveries: [
        receipt(46, disabled, failed),
        receipt(
          47,
          { ...hooks, destination_label: 'removed.example.test' },
          failed
        ),
      ],
    }
  );
  submissions[0].form.submission_count = submissions.length;
}

function renderSubmission(submission) {
  const { id, name } = submission.form;
  const deliveries = (submission.deliveries ?? []).map((d) =>
    viewOf(submission) !== 'inbox' && d.state !== 'delivered'
      ? {
          ...d,
          state: 'held',
          can_retry: false,
          retry_destination_label: undefined,
        }
      : d
  );
  const delivery_state =
    ['failed', 'held', 'retrying', 'pending', 'delivered'].find((state) =>
      deliveries.some((d) => d.state === state)
    ) ?? null;
  return { ...submission, form: { id, name }, deliveries, delivery_state };
}

function deliverySummary(targets, submissions) {
  const receipts = submissions.flatMap((s) => s.deliveries ?? []);
  return targets.map((target) => {
    const matches = receipts.filter(
      (d) => d.destination_label === target.destination_label
    );
    return {
      ...target,
      last_success_at:
        matches.find((d) => d.state === 'delivered')?.last_attempt_at ?? null,
      // These fixtures retain the terminal attempt when a retry is queued.
      last_failure_at:
        matches.find((d) => d.error_code === 'retries_exhausted')
          ?.last_attempt_at ?? null,
    };
  });
}

// Keep state across revalidations without sharing mutations between parallel tests.
const mailboxes = new Map();
function mailbox(token, teamId) {
  const key = `${token}/${teamId}`;
  if (!mailboxes.has(key)) {
    const notification = teamId === notificationTeamId;
    const form = {
      id: '10101010-1010-4010-8010-101010101010',
      name: notification ? 'Notifications contact form' : 'Workshop',
      team_id: teamId,
      submission_count: notification ? 1 : 2,
      inserted_at: '2026-11-01T10:00:00Z',
      updated_at: '2026-11-01T10:00:00Z',
      submission_source_policy: 'unrestricted',
      email_integrations: [],
      webhook_integrations: [],
    };
    const submissions = notification
      ? [
          {
            id: notificationSubmissionId,
            form,
            data: { message: 'Message for the notifications team' },
            inserted_at: '2026-12-01T10:00:00Z',
            moderation_status: 'accepted',
            read: false,
          },
        ]
      : [
          {
            id: '20202020-2020-4020-8020-202020202020',
            form,
            sender: 'Mina Castillo',
            body: 'Are there two places left?',
            data: {
              email: 'mina@example.test',
              message: 'Are there two places left?',
            },
            inserted_at: '2026-12-01T10:00:00Z',
            moderation_status: 'accepted',
            read: false,
          },
          {
            id: '30303030-3030-4030-8030-303030303030',
            form,
            sender: 'Growth Partners',
            body: 'Exclusive prize draw for your members.',
            data: { message: 'Exclusive prize draw for your members.' },
            inserted_at: '2026-12-01T09:00:00Z',
            moderation_status: 'review',
            spam_assessment: {
              engine: 'builtin-v2',
              mode: 'balanced',
              decision: 'review',
              reasons: ['manual_spam_match'],
              score: 3,
            },
            read: false,
          },
        ];
    if (!notification && token.startsWith('Bearer e2e-token-member-paged-')) {
      for (let i = 1; i <= 15; i++) {
        submissions.push({
          ...submissions[0],
          id: `90909090-9090-4090-8090-${String(i).padStart(12, '0')}`,
          sender: `Guest ${i}`,
        });
      }
      form.submission_count = submissions.length;
    }
    const forms = [form];
    if (!notification) {
      forms.push({
        ...form,
        name: 'Contact',
        id: '50505050-5050-4050-8050-505050505050',
        submission_count: 0,
      });
    }
    const withDeliveries = notification || token.includes('-delivery-');
    if (withDeliveries) addDeliveryFixtures(submissions);
    mailboxes.set(key, {
      forms,
      destinations: new Map([[form.id, withDeliveries ? deliveryTargets : []]]),
      deletedForms: new Map(),
      generations: new Map(),
      submissions,
      consumed: submissions.length,
      name: 'E2E Team',
    });
  }
  return mailboxes.get(key);
}

function viewOf(submission) {
  if (submission.flagged_at || submission.moderation_status === 'spam')
    return 'spam';
  return ['review', 'pending'].includes(submission.moderation_status)
    ? 'review'
    : 'inbox';
}

function listSubmissions(response, params, submissions, exporting = false) {
  if (params.get('summary') === 'counts') {
    const counts = { review: 0, spam: 0, unread: 0, unread_by_form: {} };
    for (const submission of submissions) {
      const view = viewOf(submission);
      if (view !== 'inbox') counts[view]++;
      else if (!submission.read) {
        counts.unread++;
        const id = submission.form.id;
        counts.unread_by_form[id] = (counts.unread_by_form[id] ?? 0) + 1;
      }
    }
    return sendJson(response, 200, counts);
  }
  const formIds = [...params.getAll('form[]'), ...params.getAll('form')];
  if (
    (params.has('form[]') && params.has('form')) ||
    formIds.some(
      (id) => !/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(id)
    )
  ) {
    return sendJson(response, 400, { error: { type: 'INVALID_FORM_FILTER' } });
  }
  const view = params.get('view');
  const query = (params.get('query') ?? '').trim().toLowerCase();
  const matches = submissions
    .map(renderSubmission)
    .filter(
      (s) =>
        (!view || viewOf(s) === view) &&
        (params.get('delivery') !== 'failed' ||
          s.delivery_state === 'failed') &&
        (!formIds.length || formIds.includes(s.form.id)) &&
        [s.sender, JSON.stringify(s.data)].some((value) =>
          value?.toLowerCase().includes(query)
        )
    );
  if (exporting) {
    if (params.get('format') !== 'csv' || params.has('page'))
      return sendJson(response, 400, { error: { type: 'INVALID_EXPORT' } });
    response.writeHead(200, {
      'Content-Type': 'text/csv',
      'Content-Disposition': 'attachment; filename="submissions.csv"',
    });
    response.write('Submission ID,Sender\r\n');
    for (const s of matches) response.write(`${s.id},${s.sender ?? ''}\r\n`);
    return response.end();
  }
  const limit = Math.max(1, Number(params.get('page_size')) || 15);
  const start = (Math.max(1, Number(params.get('page')) || 1) - 1) * limit;
  response.setHeader('per-page', String(limit));
  response.setHeader('total', String(matches.length));
  sendJson(response, 200, { data: matches.slice(start, start + limit) });
}

const server = createServer(async (request, response) => {
  const url = new URL(request.url, `http://${request.headers.host}`);

  if (request.method === 'GET' && url.pathname === '/submission-fixture') {
    const formId =
      url.searchParams.get('success') === 'true'
        ? 'intake-success'
        : 'intake-transport';
    response.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    response.end(`<!doctype html><html lang="en"><title>Submission fixture</title>
      <form action="${frontendOrigin}/f/${formId}" method="post" enctype="multipart/form-data">
        <label>Name<input name="name" value="Synthetic sender"></label>
        <label>Message<textarea name="message">Symbols &amp;=+ stay</textarea></label>
        <label>Attachment<input type="file" name="attachment"></label>
        <button type="submit">Submit form</button>
        <button type="button" id="ajax">Submit as AJAX</button>
      </form><pre id="result" role="status"></pre>
      <script>
        document.querySelector('#ajax').addEventListener('click', async () => {
          const form = document.querySelector('form');
          const result = document.querySelector('#result');
          try {
            const response = await fetch(form.action, {
              method: 'POST', body: new FormData(form),
              headers: { Accept: 'application/json' }, credentials: 'omit'
            });
            result.textContent = JSON.stringify({
              status: response.status, data: await response.json()
            });
          } catch (error) { result.textContent = error.message; }
        });
      </script></html>`);
    return;
  }

  if (url.pathname.startsWith('/v1/submissions/intake-')) {
    // This stub checks transport only. Phoenix tests cover the source policy.
    const sourceHeaders = {
      ...corsHeaders,
      'Access-Control-Allow-Origin': 'http://localhost:3101',
    };
    if (request.method === 'OPTIONS') {
      response.writeHead(204, sourceHeaders);
      response.end();
      return;
    }

    const body = await readBody(request);
    const observed = {
      origin: request.headers.origin,
      referer: request.headers.referer,
      userAgent: request.headers['user-agent'],
      contentType: request.headers['content-type'],
      body,
    };
    const allowed = request.headers.origin === 'http://localhost:3101';

    if (allowed && url.pathname === '/v1/submissions/intake-success') {
      response.writeHead(302, {
        ...sourceHeaders,
        Location: `${frontendOrigin}/submissions/success`,
      });
      response.end();
      return;
    }

    response.writeHead(allowed ? 202 : 403, {
      ...sourceHeaders,
      'Content-Type': 'application/json',
    });
    response.end(JSON.stringify(observed));
    return;
  }

  if (request.method === 'OPTIONS') {
    response.writeHead(204, corsHeaders);
    response.end();
    return;
  }

  if (request.method === 'GET' && request.url === '/health') {
    sendJson(response, 200, { ok: true });
    return;
  }

  if (
    request.method === 'POST' &&
    ['/forms/contact', '/forms/support'].includes(request.url)
  ) {
    response.writeHead(307, {
      ...corsHeaders,
      Location: `/v1/submissions/${request.url.split('/').at(-1)}`,
    });
    response.end();
    return;
  }

  if (
    request.method === 'POST' &&
    ['/v1/submissions/contact', '/v1/submissions/support'].includes(request.url)
  ) {
    const body = await readForm(request);
    const email = body.get('email');

    if (email === 'message-unavailable@example.test') {
      sendJson(response, 503, {
        error: { code: 503, type: 'SERVICE_UNAVAILABLE' },
      });
      return;
    }

    if (email === 'message-preserve@example.test') {
      await new Promise((resolve) => setTimeout(resolve, 500));

      if (
        body.get('name') !== 'Ada Lovelace' ||
        body.get('message') !== preservedMessage
      ) {
        sendJson(response, 422, {
          error: { code: 422, type: 'INVALID_TEST_PAYLOAD' },
        });
        return;
      }
    }

    sendJson(response, 202, { submission: 'Accepted' });
    return;
  }

  if (request.method === 'POST' && request.url === '/v1/sessions') {
    let body;

    try {
      body = await readJson(request);
    } catch {
      sendJson(response, 400, { error: { code: 400, type: 'BAD_REQUEST' } });
      return;
    }

    const email = body?.session?.email;
    const password = body?.session?.password;

    if (email === 'unavailable@example.test') {
      sendJson(response, 503, {
        error: { code: 503, type: 'SERVICE_UNAVAILABLE' },
      });
      return;
    }

    if (email === 'no-team@example.test' && password === 'correct-password') {
      sendJson(response, 200, {
        data: { id: 101, token: 'e2e-token-no-team' },
      });
      return;
    }

    await new Promise((resolve) => setTimeout(resolve, 500));
    sendJson(response, 401, {
      error: { code: 401, type: 'INVALID_CREDENTIALS' },
    });
    return;
  }

  if (request.method === 'GET' && request.url === '/v1/users/101') {
    if (request.headers.authorization !== 'Bearer e2e-token-no-team') {
      sendJson(response, 401, { error: { code: 401, type: 'UNAUTHORIZED' } });
      return;
    }

    sendJson(response, 200, {
      data: {
        current_membership: null,
        current_team: null,
        memberships: [],
        user: {
          confirmed_at: null,
          email: 'no-team@example.test',
          form_count: 0,
          id: 101,
          is_admin: false,
          name: 'E2E No Team',
        },
      },
    });
    return;
  }

  const token = request.headers.authorization;
  const member = /^Bearer e2e-token-member(?:-[a-z0-9-]+)?$/.test(token);
  if (request.method === 'POST' && url.pathname === '/v1/users') {
    const { user, captcha } = await readJson(request);
    if (captcha !== 'test-challenge') {
      return sendJson(response, 400, {
        error: { code: 400, type: 'INVALID_OR_EXPIRED_CAPTCHA' },
      });
    }
    if (user.email === 'existing@example.test') {
      return sendJson(response, 422, {
        error: {
          code: 422,
          errors: { user: { email: ['has already been taken'] } },
        },
      });
    }
    const id = user.email === 'interrupted@example.test' ? 503 : 202;
    const account = `e2e-token-member-${randomUUID()}`;
    mailboxes.set(`Bearer ${account}/team-e2e`, {
      name: 'Birchfield Studio',
      forms: [],
      submissions: [],
      deletedForms: new Map(),
      generations: new Map(),
    });
    return sendJson(response, 201, { data: { id, token: account } });
  }
  if (request.url === '/v1/users/503') {
    return sendJson(response, 503, {});
  }
  if (url.pathname === '/v1/users/confirm' && request.method === 'GET') {
    if (url.searchParams.get('token') !== 'welcome')
      return sendJson(response, 400, {
        error: { type: 'INVALID_OR_EXPIRED_TOKEN' },
      });
    if (member) mailbox(token, 'team-e2e').verified = true;
    return sendJson(response, 200, { data: {} });
  }

  // Simulate an external delivery while the test's inbox is already open.
  if (
    member &&
    request.method === 'POST' &&
    url.pathname === '/deliver-contact'
  ) {
    const box = mailbox(token, 'team-e2e');
    const form = box.forms.find((entry) => entry.name === 'Contact');
    if (!form || !box.verified) return sendJson(response, 400, {});
    form.submission_count++;
    box.submissions.unshift({
      inserted_at: new Date().toISOString(),
      moderation_status: 'accepted',
      read: false,
      id: randomUUID(),
      form,
      sender: 'Nora Ellis',
      body: 'Could we fit a patio?',
      data: { name: 'Nora Ellis', message: 'Could we fit a patio?' },
    });
    return sendJson(response, 201, {});
  }
  const billingAdmin =
    member && !token.startsWith('Bearer e2e-token-member-regular-');
  if (request.method === 'GET' && request.url === '/v1/users/202') {
    if (!member) {
      sendJson(response, 401, { error: { code: 401, type: 'UNAUTHORIZED' } });
      return;
    }

    const team = {
      id: 'team-e2e',
      name: mailbox(token, 'team-e2e').name,
      stripe_customer_id: null,
      subscriptions: [],
    };
    const membership = {
      id: 'membership-e2e',
      is_billing_account: billingAdmin,
      team,
    };

    sendJson(response, 200, {
      data: {
        current_membership: membership,
        current_team: team,
        memberships: [
          membership,
          {
            ...membership,
            id: 'membership-notifications',
            team: {
              ...team,
              id: notificationTeamId,
              name: 'Notifications team',
            },
          },
        ],
        user: {
          confirmed_at: mailbox(token, 'team-e2e').verified
            ? '2026-12-01T00:00:00Z'
            : null,
          email: 'member@example.test',
          form_count: 0,
          id: 202,
          is_admin: false,
          name: 'E2E Member',
        },
      },
    });
    return;
  }

  // The account navigation prefetches Billing in production.
  const plan = {
    id: 'free',
    name: 'Free',
    limit_forms: 5,
    limit_submissions: 100,
    limit_storage: 1000000000,
  };
  if (member && request.method === 'GET' && url.pathname === '/v1/plans') {
    return sendJson(response, 200, { data: [plan] });
  }

  const [, , , teamId, resource, id, verdict, deliveryId, action] =
    url.pathname.split('/');
  if (
    member &&
    url.pathname.startsWith('/v1/teams/') &&
    ['team-e2e', notificationTeamId].includes(teamId)
  ) {
    const box = mailbox(token, teamId);
    const { deletedForms, generations } = box;
    const forms = box.forms.filter((form) => !deletedForms.has(form.id));
    const submissions = box.submissions.filter(
      (s) => !deletedForms.has(s.form.id)
    );
    if (request.method === 'GET' && resource === 'billing' && id === 'usage') {
      return sendJson(response, 200, {
        data: {
          plan,
          period: { ended_at: '2027-01-01T00:00:00Z' },
          usage: {
            forms: {
              used: forms.length,
              limit: plan.limit_forms,
              status: 'ok',
            },
            submissions: {
              used: box.consumed,
              limit: plan.limit_submissions,
              status: 'ok',
            },
            storage: {
              used_bytes: 0,
              limit_bytes: plan.limit_storage,
              status: 'ok',
            },
          },
        },
      });
    }
    if (request.method === 'PATCH' && !resource) {
      const { team } = await readJson(request);
      await new Promise((resolve) => setTimeout(resolve, 300));
      if (team.name === 'Taken')
        return sendJson(response, 422, {
          error: {
            type: 'UNPROCESSABLE_ENTITY',
            errors: { name: ['Name already taken.'] },
          },
        });
      box.name = team.name;
      return sendJson(response, 200, { data: team });
    }
    const user = {
      id: 202,
      name: 'E2E Member',
      email: 'member-with-an-especially-long-email-address@example.test',
    };
    if (request.method === 'GET' && resource === 'memberships') {
      return sendJson(response, 200, {
        data: [
          { id: 'membership-e2e', is_billing_account: billingAdmin, user },
        ],
      });
    }
    if (request.method === 'GET' && resource === 'invitations') {
      return sendJson(response, 200, {
        data: [
          {
            id: 'invite-e2e',
            email: 'invited@example.test',
            inviter: user,
            expires_at: '2027-01-01T00:00:00Z',
          },
        ],
      });
    }
    if (resource === 'forms') {
      const form = forms.find((form) => form.id === id);
      const recovery =
        request.method === 'POST' && ['restore', 'purge'].includes(verdict);
      if (request.method === 'GET' && id === 'deleted') {
        return sendJson(response, 200, { data: [...deletedForms.values()] });
      }
      if (id && !form && !recovery)
        return sendJson(response, 404, { error: { type: 'PAGE_NOT_FOUND' } });
      if (request.method === 'GET') {
        if (!id) return sendJson(response, 200, { data: forms });
        const delivery_summary = deliverySummary(
          box.destinations.get(form.id) ?? [],
          submissions.filter((s) => s.form === form)
        );
        return sendJson(response, 200, { data: { ...form, delivery_summary } });
      }
      if (request.method === 'DELETE' && form) {
        const generation = (generations.get(id) ?? 0) + 1;
        generations.set(id, generation);
        const now = Date.now();
        deletedForms.set(id, {
          id,
          name: form.name,
          deleted_at: new Date(now).toISOString(),
          restore_deadline: new Date(now + 7 * 86400000).toISOString(),
          deletion_generation: generation,
        });
        response.writeHead(204, {
          'X-Deletion-Generation': String(generation),
        });
        return response.end();
      }
      if (recovery) {
        if (verdict === 'purge' && !billingAdmin)
          return sendJson(response, 403, { error: { type: 'FORBIDDEN' } });
        const { deletion_generation } = await readJson(request);
        const deleted = deletedForms.get(id);
        if (!deleted || deletion_generation !== deleted.deletion_generation)
          return sendJson(response, 409, {
            error: { type: 'STALE_FORM_DELETION' },
          });
        if (
          verdict === 'restore' &&
          token.startsWith('Bearer e2e-token-member-full-')
        )
          return sendJson(response, 409, {
            error: { type: 'FORM_LIMIT_EXCEEDED' },
          });
        deletedForms.delete(id);
        if (verdict === 'purge') {
          box.forms = box.forms.filter((f) => f.id !== id);
          box.submissions = box.submissions.filter((s) => s.form.id !== id);
        }
        response.writeHead(verdict === 'purge' ? 202 : 204);
        return response.end();
      }
      if (request.method === 'POST' && !forms.length) {
        const { form } = await readJson(request);
        const now = new Date().toISOString();
        const created = {
          ...form,
          id: randomUUID(),
          team_id: teamId,
          submission_count: 0,
          inserted_at: now,
          updated_at: now,
          email_integrations: [],
          webhook_integrations: [],
        };
        box.forms.push(created);
        return sendJson(response, 201, { data: created });
      }
      if (['POST', 'PUT'].includes(request.method)) {
        return sendJson(response, 422, {
          error: {
            type: 'UNPROCESSABLE_ENTITY',
            errors: { name: ['Already in use.'], hosts: ['Invalid domain.'] },
          },
        });
      }
    }
    if (resource === 'submissions') {
      if (request.method === 'GET' && (!id || id === 'export'))
        return listSubmissions(
          response,
          url.searchParams,
          submissions,
          id === 'export'
        );
      if (request.method === 'POST' && id === 'bulk-delete') {
        const { ids } = await readJson(request);
        if (!Array.isArray(ids) || ids.length > 100)
          return sendJson(response, 400, {
            error: { type: 'INVALID_BULK_DELETE' },
          });
        const before = box.submissions.length;
        box.submissions = box.submissions.filter((s) => {
          if (deletedForms.has(s.form.id) || !ids.includes(s.id)) return true;
          s.form.submission_count--;
          return false;
        });
        return sendJson(response, 200, {
          deleted: before - box.submissions.length,
        });
      }
      if (request.method === 'PUT' && id === 'read') {
        const { ids, read } = await readJson(request);
        if (!Array.isArray(ids) || typeof read !== 'boolean')
          return sendJson(response, 400, { error: { type: 'INVALID_READ' } });
        const marked = submissions.filter((s) => ids.includes(s.id));
        for (const submission of marked) submission.read = read;
        return sendJson(response, 200, { marked: marked.length });
      }
      const submission = submissions.find((s) => s.id === id);
      if (submission && request.method === 'GET')
        return sendJson(response, 200, { data: renderSubmission(submission) });
      if (
        request.method === 'POST' &&
        verdict === 'deliveries' &&
        action === 'retry'
      ) {
        const failure = (code, type) =>
          sendJson(response, code, {
            error: { code, type, message: 'Retry refused.' },
          });
        const delivery = submission?.deliveries?.find(
          (d) => d.id !== null && String(d.id) === deliveryId
        );
        if (!delivery) return failure(404, 'PAGE_NOT_FOUND');
        if (viewOf(submission) !== 'inbox')
          return failure(409, 'SUBMISSION_HELD');
        if (delivery.state !== 'failed')
          return failure(409, 'DELIVERY_NOT_FAILED');
        if (!delivery.can_retry)
          return failure(
            409,
            delivery.id === 47 ? 'INTEGRATION_REMOVED' : 'INTEGRATION_DISABLED'
          );
        if (token.includes('-delivery-unavailable-'))
          return failure(503, 'DELIVERY_RETRY_UNAVAILABLE');
        delivery.state = 'retrying';
        delivery.can_retry = false;
        delete delivery.retry_destination_label;
        response.writeHead(202);
        return response.end();
      }
      if (
        submission &&
        request.method === 'PUT' &&
        ['ham', 'spam'].includes(verdict)
      ) {
        const spam = verdict === 'spam';
        submission.moderation_status = spam ? 'spam' : 'approved';
        submission.reviewed_at = new Date().toISOString();
        submission.reviewed_by_id = 202;
        submission.flagged_at = spam ? submission.reviewed_at : null;
        if (!spam) {
          submission.read = true;
          for (const delivery of submission.deliveries ?? []) {
            if (delivery.id === null) {
              delivery.id = 49;
              delivery.state = 'pending';
            }
          }
        }
        return sendJson(response, 200, { data: renderSubmission(submission) });
      }
    }
  }

  sendJson(response, 404, { error: { code: 404, type: 'NOT_FOUND' } });
});

function closeServer() {
  server.close(() => process.exit(0));
}

process.once('SIGINT', closeServer);
process.once('SIGTERM', closeServer);

server.listen(port, host);
