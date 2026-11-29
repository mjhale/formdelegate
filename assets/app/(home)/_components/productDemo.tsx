'use client';

import { Tab, TabList, TabPanel, Tabs } from 'react-aria-components';

const tabClass =
  'cursor-pointer border-r border-fd-line px-5 py-3.5 text-sm text-fd-slate outline-none transition-colors hover:text-fd-navy data-[focus-visible]:ring-2 data-[focus-visible]:ring-inset data-[focus-visible]:ring-brand data-[selected]:bg-white data-[selected]:font-semibold data-[selected]:text-fd-navy data-[selected]:shadow-[inset_0_2px_0_#bf453d]';

const panelClass =
  'flex min-h-[440px] flex-wrap overflow-hidden rounded-b-xl border border-fd-line bg-white text-[13px] shadow-[0_40px_80px_-30px_rgba(19,32,58,0.5)] outline-none data-[focus-visible]:ring-2 data-[focus-visible]:ring-brand';

const label = 'text-[11px] uppercase tracking-[0.08em] text-fd-slate';

const forms = [
  { name: 'Contact', count: 3, endpoint: '/f/7c1e…', active: true },
  { name: 'Workshop sign-up', count: 12, endpoint: '/f/a93b…', active: false },
  { name: 'Feedback', count: 4, endpoint: '/f/2d70…', active: false },
  { name: 'Newsletter', count: 27, endpoint: '/f/e518…', active: false },
];

const messages = [
  {
    name: 'Ada Lovelace',
    time: '2m',
    text: 'Could we book the studio for a workshop in March?',
  },
  {
    name: 'Sam Ortiz',
    time: '40m',
    text: 'Is there a student discount for the spring course?',
  },
  {
    name: 'Lee Park',
    time: '1h',
    text: 'The upload field rejected my PDF, can you help?',
  },
  {
    name: 'Noor Haddad',
    time: 'Yesterday',
    text: 'Thanks for the quick reply last week!',
  },
];

const deliveries = [
  ['Email → hello@studio.com, bookings@studio.com', 'sent'],
  ['Webhook → POST https://studio.com/hooks/forms', '200'],
  ['AI workflow → Triage and draft', 'done'],
];

const integrations = [
  {
    name: 'Email notifications',
    detail: 'hello@studio.com, bookings@studio.com',
    forms: 'All forms',
  },
  {
    name: 'Webhook',
    detail: 'POST https://studio.com/hooks/forms',
    forms: 'Contact, Workshop sign-up',
  },
  {
    name: 'AI workflow · Triage and draft',
    detail: 'Tags each submission and drafts a reply for review',
    forms: 'Contact',
  },
];

function Sidebar() {
  return (
    <div className="flex min-w-0 flex-[0_1_200px] flex-col gap-0.5 border-r border-[#eef1f5] bg-[#fafbfc] px-3 py-4">
      <p className={`mx-2 mb-2 ${label}`}>Forms</p>
      {forms.map((form) => (
        <span
          key={form.name}
          className={`flex justify-between rounded-md p-2 ${form.active ? 'bg-[#eef1f5] font-semibold' : ''}`}
        >
          <span>{form.name}</span>
          <span className={form.active ? 'text-brand' : 'text-fd-slate'}>
            {form.count}
          </span>
        </span>
      ))}
      <p className={`mx-2 mb-2 mt-[18px] ${label}`}>Filtered</p>
      <span className="flex justify-between rounded-md p-2 text-fd-slate">
        <span>Spam</span>
        <span>41</span>
      </span>
    </div>
  );
}

function InboxPanel() {
  return (
    <>
      <Sidebar />
      <div className="min-w-0 flex-[1_1_300px] border-r border-[#eef1f5]">
        <div className="flex justify-between border-b border-[#eef1f5] px-4 py-3.5 font-semibold">
          <span>Contact</span>
          <span className="font-normal text-fd-slate">Newest first</span>
        </div>
        {messages.map((message, index) => (
          <div
            key={message.name}
            className={`border-b border-[#eef1f5] px-4 py-3 last:border-b-0 ${index === 0 ? 'bg-[#fff6f2] shadow-[inset_2px_0_0_#bf453d]' : ''}`}
          >
            <span className="flex justify-between">
              <strong className="font-semibold">{message.name}</strong>
              <span className="text-fd-slate">{message.time}</span>
            </span>
            <span className="mt-[3px] block truncate text-fd-slate">
              {message.text}
            </span>
          </div>
        ))}
      </div>
      <div className="min-w-0 flex-[2_1_420px] px-6 pb-6 pt-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <strong className="text-[15px] font-semibold">
            Ada Lovelace · ada@example.com
          </strong>
          <span className="rounded bg-[#eef5ee] px-2 py-1 font-geist-mono text-[11px] text-[#2c6b3d]">
            not spam
          </span>
        </div>
        <p className="mt-3.5 text-sm leading-relaxed">
          Could we book the studio for a small workshop in March? About 15
          people, ideally a weekday afternoon.
        </p>
        <div className="mt-[18px] rounded-[10px] border border-[#f6d6ca] bg-[#fff6f2] px-4 py-3.5">
          <p className="flex items-center gap-2 font-semibold text-brand-deep">
            AI workflow · Triage and draft
          </p>
          <p className="mt-2 leading-normal text-[#3b4658]">
            Tagged <strong className="font-semibold">Booking</strong>. Drafted a
            reply offering two weekday afternoons in March and sent it to your
            review queue.
          </p>
        </div>
        <p className={`mb-2 mt-5 ${label}`}>Delivery</p>
        <ul className="flex flex-col gap-2 font-geist-mono text-xs text-[#3b4658]">
          {deliveries.map(([target, status]) => (
            <li key={target} className="flex justify-between gap-3">
              <span className="min-w-0 break-words">{target}</span>
              <span className="text-[#2c6b3d]">{status}</span>
            </li>
          ))}
        </ul>
      </div>
    </>
  );
}

function FormsPanel() {
  return (
    <div className="min-w-0 flex-1">
      <div className="flex justify-between border-b border-[#eef1f5] px-6 py-3.5 font-semibold">
        <span>Forms</span>
        <span className="font-normal text-fd-slate">This month</span>
      </div>
      {forms.map((form) => (
        <div
          key={form.name}
          className="grid grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)_80px] items-center gap-4 border-b border-[#eef1f5] px-6 py-4"
        >
          <span>
            <strong className="block text-sm font-semibold">{form.name}</strong>
            <span className="text-fd-slate">Spam filter on</span>
          </span>
          <code className="truncate font-geist-mono text-xs text-[#3b4658]">
            formdelegate.com{form.endpoint}
          </code>
          <span className="text-right">
            <strong className="block text-sm font-semibold">
              {form.count}
            </strong>
            <span className="text-fd-slate">submissions</span>
          </span>
        </div>
      ))}
    </div>
  );
}

function IntegrationsPanel() {
  return (
    <div className="grid min-w-0 flex-1 content-start gap-3 p-6 sm:grid-cols-2 lg:grid-cols-3">
      {integrations.map((integration) => (
        <div
          key={integration.name}
          className="flex flex-col gap-2 rounded-[10px] border border-fd-line p-4"
        >
          <span className="flex items-center justify-between gap-3">
            <strong className="text-sm font-semibold">
              {integration.name}
            </strong>
            <span className="rounded bg-[#eef5ee] px-2 py-1 font-geist-mono text-[11px] text-[#2c6b3d]">
              on
            </span>
          </span>
          <span className="break-words font-geist-mono text-xs text-[#3b4658]">
            {integration.detail}
          </span>
          <span className="text-fd-slate">{integration.forms}</span>
        </div>
      ))}
    </div>
  );
}

export default function ProductDemo() {
  return (
    <Tabs>
      <TabList
        aria-label="Product areas"
        className="flex flex-wrap overflow-hidden rounded-t-xl border border-b-0 border-fd-line bg-[#f4f6f9]"
      >
        <Tab id="inbox" className={tabClass}>
          Inbox
        </Tab>
        <Tab id="forms" className={tabClass}>
          Forms
        </Tab>
        <Tab id="integrations" className={tabClass}>
          Integrations
        </Tab>
      </TabList>
      <TabPanel id="inbox" className={panelClass}>
        <InboxPanel />
      </TabPanel>
      <TabPanel id="forms" className={panelClass}>
        <FormsPanel />
      </TabPanel>
      <TabPanel id="integrations" className={panelClass}>
        <IntegrationsPanel />
      </TabPanel>
    </Tabs>
  );
}
