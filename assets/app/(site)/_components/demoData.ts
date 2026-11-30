// Sample data for the home page product demo. None of it is real.

export type Submission = {
  id: string;
  name: string;
  email: string;
  time: string;
  text: string;
  tag?: string;
};

export type DemoForm = {
  id: string;
  name: string;
  endpoint: string;
  submissions: Submission[];
};

export const initialForms: DemoForm[] = [
  {
    id: 'contact',
    name: 'Contact',
    endpoint: '/f/7c1e…',
    submissions: [
      {
        id: 'c1',
        name: 'Ada Lovelace',
        email: 'ada@example.com',
        time: '2m',
        tag: 'Booking',
        text: 'Could we book the studio for a small workshop in March? About 15 people, ideally a weekday afternoon.',
      },
      {
        id: 'c2',
        name: 'Sam Ortiz',
        email: 'sam@example.org',
        time: '40m',
        tag: 'Pricing',
        text: 'Is there a student discount for the spring course?',
      },
      {
        id: 'c3',
        name: 'Lee Park',
        email: 'lee@example.net',
        time: '1h',
        tag: 'Support',
        text: 'The upload field rejected my PDF, can you help?',
      },
      {
        id: 'c4',
        name: 'Noor Haddad',
        email: 'noor@example.com',
        time: 'Yesterday',
        tag: 'Thanks',
        text: 'Thanks for the quick reply last week!',
      },
    ],
  },
  {
    id: 'workshop',
    name: 'Workshop sign-up',
    endpoint: '/f/a93b…',
    submissions: [
      {
        id: 'w1',
        name: 'Mina Castillo',
        email: 'mina@example.com',
        time: '15m',
        text: 'Two seats for the Saturday letterpress session, please.',
      },
      {
        id: 'w2',
        name: 'Jonas Weber',
        email: 'jonas@example.org',
        time: '2h',
        text: 'One seat. Is the venue wheelchair accessible?',
      },
      {
        id: 'w3',
        name: 'Priya Nair',
        email: 'priya@example.net',
        time: '5h',
        text: 'Signing up three people from our team for the March date.',
      },
      {
        id: 'w4',
        name: 'Tom Becker',
        email: 'tom@example.com',
        time: 'Yesterday',
        text: 'Please add me to the waiting list if Saturday is full.',
      },
    ],
  },
  {
    id: 'feedback',
    name: 'Feedback',
    endpoint: '/f/2d70…',
    submissions: [
      {
        id: 'f1',
        name: 'Elena Rossi',
        email: 'elena@example.com',
        time: '1h',
        text: 'The sign-up form was easy, but the confirmation email took ten minutes to arrive.',
      },
      {
        id: 'f2',
        name: 'Kofi Mensah',
        email: 'kofi@example.org',
        time: '3h',
        text: 'Loved the workshop. More evening sessions would be great.',
      },
      {
        id: 'f3',
        name: 'Hana Sato',
        email: 'hana@example.net',
        time: '2d',
        text: 'The map on the contact page points to the old address.',
      },
    ],
  },
  {
    id: 'newsletter',
    name: 'Newsletter',
    endpoint: '/f/e518…',
    submissions: [
      {
        id: 'n1',
        name: 'Iris Chen',
        email: 'iris@example.com',
        time: '25m',
        text: 'Subscribed to the monthly newsletter.',
      },
      {
        id: 'n2',
        name: 'Omar Farouk',
        email: 'omar@example.org',
        time: '4h',
        text: 'Subscribed to the monthly newsletter.',
      },
      {
        id: 'n3',
        name: 'Greta Lind',
        email: 'greta@example.net',
        time: 'Yesterday',
        text: 'Subscribed to the monthly newsletter.',
      },
    ],
  },
];

export const spam: Submission[] = [
  {
    id: 's1',
    name: 'Best SEO Deals',
    email: 'promo@example.biz',
    time: '3h',
    text: 'CHEAP followers!!! Rank first on every search engine today.',
  },
  {
    id: 's2',
    name: 'Prize Desk',
    email: 'claim@example.info',
    time: '5h',
    text: 'You have been selected. Send your account details to claim your prize.',
  },
  {
    id: 's3',
    name: 'Traffic Booster',
    email: 'grow@example.click',
    time: 'Yesterday',
    text: 'Ten thousand visitors for five dollars. Reply now, limited offer.',
  },
];

export type IntegrationId = 'email' | 'webhook' | 'ai';

export const integrations: {
  id: IntegrationId;
  name: string;
  detail: string;
  forms: string[];
  formsLabel: string;
  line: string;
  ok: string;
}[] = [
  {
    id: 'email',
    name: 'Email notifications',
    detail: 'hello@studio.com, bookings@studio.com',
    forms: ['contact', 'workshop', 'feedback', 'newsletter'],
    formsLabel: 'All forms',
    line: 'Email → hello@studio.com, bookings@studio.com',
    ok: 'sent',
  },
  {
    id: 'webhook',
    name: 'Webhook',
    detail: 'POST https://studio.com/hooks/forms',
    forms: ['contact', 'workshop'],
    formsLabel: 'Contact, Workshop sign-up',
    line: 'Webhook → POST https://studio.com/hooks/forms',
    ok: '200',
  },
  {
    id: 'ai',
    name: 'AI workflow · Triage and draft',
    detail: 'Tags each submission and drafts a reply for review',
    forms: ['contact'],
    formsLabel: 'Contact',
    line: 'AI workflow → Triage and draft',
    ok: 'done',
  },
];

export const workflows = [
  {
    id: 'triage',
    name: 'Triage and draft',
    formId: 'contact',
    schedule: 'Runs on every Contact submission',
    steps: [
      { kind: 'Trigger', title: 'New submission on Contact' },
      {
        kind: 'Classify',
        title: 'Tag the submission',
        detail: 'Booking, Pricing, Support or Thanks',
      },
      {
        kind: 'Write',
        title: 'Draft a reply',
        detail:
          '“Friendly and brief. For bookings, offer two weekday afternoons.”',
      },
      { kind: 'Action', title: 'Send the draft to your review queue' },
    ],
  },
  {
    id: 'digest',
    name: 'Weekly digest',
    formId: 'feedback',
    schedule: 'Runs every Monday at 9:00',
    steps: [
      { kind: 'Trigger', title: 'Every Monday at 9:00' },
      { kind: 'Collect', title: 'Gather last week’s Feedback submissions' },
      {
        kind: 'Write',
        title: 'Summarise the main points',
        detail: '“Three bullet points at most. Quote people directly.”',
      },
      { kind: 'Action', title: 'Email the summary to your team' },
    ],
  },
];

export function draftReply(submission: Submission) {
  const first = submission.name.split(' ')[0];

  switch (submission.tag) {
    case 'Booking':
      return `Hi ${first}, thanks for getting in touch. We have two weekday afternoons free that month. Which would suit you best?`;
    case 'Pricing':
      return `Hi ${first}, good question. I've set out our rates below, including the student discount.`;
    case 'Support':
      return `Hi ${first}, sorry about the trouble. Could you send a few more details so we can look into it today?`;
    default:
      return `Hi ${first}, thank you, that's very kind of you to say.`;
  }
}
