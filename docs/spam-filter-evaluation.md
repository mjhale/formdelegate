# Built-in spam filter evaluation

## Balanced mode

The [17 synthetic cases](../test/fixtures/spam_regression.json) specify six
suggested holds and eleven messages that should reach Inbox. We replayed them
through the public submission endpoint on `fdb65998` and again with the new
classifier. Each case used an isolated form, the original fields and the
specified timing of any prior submissions and manual decisions.

| Measure | builtin-v1 | builtin-v2 |
| --- | ---: | ---: |
| Suggested holds detected | 0/6 (0%) | 6/6 (100%) |
| False holds among controls | 0/11 (0%) | 0/11 (0%) |
| Needs review | 0/17 (0%) | 5/17 (29.4%) |
| Spam | 0/17 (0%) | 1/17 (5.9%) |
| Total held | 0/17 (0%) | 6/17 (35.3%) |
| Inbox | 17/17 (100%) | 11/17 (64.7%) |

A hold means either **Needs review** or **Spam**. The five reviews were an
exact repeat, an initial high-pay pitch, two outreach pitches and a download
with login instructions. The changed earnings pitch had two independent
signals, a similar manually flagged campaign and an implausible payout for
a simple task. It went to Spam. These are regression results on chosen
examples. They do not estimate production accuracy or queue volume.

### Additional content checks

We also ran the 69 synthetic messages from the
[solicitation tests](../test/form_delegate/submissions/solicitation_test.exs)
through both classifiers without history. The targets came from the test
assertions. These messages helped tune the rules, so keep this comparison
separate from the endpoint replay.

| Measure | builtin-v1 | builtin-v2 |
| --- | ---: | ---: |
| Pitches held | 4/30 | 30/30 |
| False holds among controls | 10/39 | 0/39 |
| Needs review | 13/69 | 30/69 |
| Spam | 1/69 | 0/69 |

## How a decision is made

- **Manual feedback** uses submissions on the same form with a recorded
  reviewer, review time and current Spam or Approved verdict. Automatic holds
  and deleted submissions supply no feedback. The latest matching manual
  decision wins. A match on the full normalized fingerprint takes precedence
  over a wording match and has no age cutoff. A manual approval removes that
  learned signal. It does not disable other checks or whitelist a sender.
- **Campaigns** compare message bodies against up to 40 recently reviewed
  bodies of 40 to 4,096 bytes on that form. Comparisons ignore case, link
  destinations, email addresses and changing numbers. A message normally
  needs 13 distinct adjacent word pairs. Short linked offers need seven.
  Matching requires at least 80% of the larger pair set, or for two offers,
  two thirds of the pairs and three quarters of the distinct words. Ordinary
  short questions and common price requests have extra safeguards.
- **Content checks** look for combinations within one field, such as a large
  payout for trivial work, a sales offer with trial or reply instructions,
  or a download with login details. Related evidence repeated across fields
  counts once. A pitch and a credential request can count separately.
- **Routing** assigns three points to each distinct weighted signal. One is
  enough for Needs review. Six points sends a complete submission to Spam.
  Empty content, a burst or repeated copies can prompt review without adding
  points. Incomplete inspection always requires review. The score is a rule
  total. Original reasons remain visible after a manual correction.

The filter runs locally. It never opens links or sends messages to a scoring
service. The assessment records the engine, mode, decision, score and reason
codes. It contains no matching submission ID, reviewer details or quoted
history. Campaign comparisons use in-memory word sets. The reversible
`20261231000000` migration adds a partial index on existing reviews. No
historical reclassification or delivery replay is required.

The fuzzy comparison uses the submission body extracted from `submission`,
`content`, `body` or `message`. Custom fields still contribute to the
fingerprint and content checks. Substantial rewrites, older campaigns outside
the window and text without word boundaries can escape a wording match.
Most solicitation phrases are English. A language or script alone never
causes a hold.

## Reproduce locally

Use the test environment and an isolated local PostgreSQL database. The test
alias creates and migrates the named database. Set
`FORM_DELEGATE_TEST_DATABASE_PORT` if PostgreSQL uses a non-default port.

```sh
MIX_ENV=test FORM_DELEGATE_TEST_DATABASE=form_delegate_spam_review_test \
  SPAM_REPLAY_REPORT=1 mix test --seed 0 \
  test/form_delegate_web/controllers/spam_regression_test.exs \
  test/form_delegate_web/controllers/moderation_flow_test.exs \
  test/form_delegate/submissions/{moderation_feedback,spam_campaign,solicitation,spam_classifier}_test.exs

pnpm --dir ./assets test
pnpm --dir ./assets test:e2e e2e/inbox.spec.ts e2e/submission-notification.spec.ts
```

For the baseline, copy only the JSON fixture and the endpoint regression
test into a separate checkout of `fdb65998`. Run the first command with only
`spam_regression_test.exs` and a separate test database. The six new hold
assertions fail on that revision. Each `REPLAY` line contains the synthetic
case ID and its original automated assessment. The public HTTP 202 response
alone cannot distinguish the decisions.

The delivery tests enable both integrations and use local email, DNS and
webhook test doubles. They check for no job, delivery receipt or outbound
attempt while held. After approval they run the job and verify exactly one
successful delivery to each destination, including after a second approval.
The browser tests use the mock API to check the displayed explanation before
and after approval.
