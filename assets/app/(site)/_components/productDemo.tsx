'use client';

import { useRef, useState } from 'react';
import {
  Switch,
  Tab,
  TabList,
  TabPanel,
  Tabs,
  type Key,
} from 'react-aria-components';

import {
  draftReply,
  initialForms,
  integrations,
  spam,
  workflows,
  type DemoForm,
  type IntegrationId,
} from './demoData';

// On phones (below the `sm` breakpoint) the demo shows one pane at a time:
// the tabs sit in one scrollable row, the side lists become a row of chips,
// and opening a submission or a workflow result replaces the list, with a
// button that leads back.
const tabClass =
  'shrink-0 cursor-pointer whitespace-nowrap border-r border-fd-line px-5 py-3.5 text-sm text-fd-slate outline-none max-sm:px-3.5 transition-colors hover:text-fd-navy data-[focus-visible]:ring-2 data-[focus-visible]:ring-inset data-[focus-visible]:ring-brand data-[selected]:bg-white data-[selected]:font-semibold data-[selected]:text-fd-navy data-[selected]:shadow-[inset_0_2px_0_#bf453d]';

const panelClass =
  'flex min-h-[420px] flex-col overflow-hidden rounded-b-xl border border-fd-line bg-white text-[13px] shadow-[0_40px_80px_-30px_rgba(19,32,58,0.5)] outline-none sm:min-h-[460px] sm:flex-row sm:flex-wrap data-[focus-visible]:ring-2 data-[focus-visible]:ring-brand';

const label =
  'text-xs uppercase tracking-[0.08em] text-fd-slate sm:text-[11px]';

const focusRing =
  'outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-brand';

const sideList =
  'flex min-w-0 items-center gap-2 overflow-x-auto border-b border-[#eef1f5] bg-[#fafbfc] px-4 py-3 [scrollbar-width:none] sm:flex-[0_1_200px] sm:flex-col sm:items-stretch sm:gap-0.5 sm:overflow-visible sm:border-b-0 sm:border-r sm:px-3 sm:py-4';

const sideItem = `flex w-full cursor-pointer justify-between rounded-md p-2 text-left transition-colors hover:bg-[#eef1f5] max-sm:min-h-11 max-sm:w-auto max-sm:shrink-0 max-sm:items-center max-sm:gap-2 max-sm:rounded-full max-sm:border max-sm:border-fd-line max-sm:px-3.5 max-sm:aria-[current=true]:border-fd-navy ${focusRing}`;

const backButton = `-ml-2 mb-1 inline-flex min-h-11 cursor-pointer items-center rounded px-2 font-medium text-fd-navy sm:hidden ${focusRing}`;

const goodChip =
  'rounded bg-[#eef5ee] px-2 py-1 font-geist-mono text-xs text-[#2c6b3d] sm:text-[11px]';

const mutedChip =
  'rounded bg-[#eef1f5] px-2 py-1 font-geist-mono text-xs text-fd-slate sm:text-[11px]';

type Enabled = Record<IntegrationId, boolean>;

function Toggle({
  isSelected,
  onChange,
  name,
}: {
  isSelected: boolean;
  onChange: (value: boolean) => void;
  name: string;
}) {
  return (
    <Switch
      aria-label={`${name} ${isSelected ? 'on' : 'off'}`}
      isSelected={isSelected}
      onChange={onChange}
      className="group -m-3 flex cursor-pointer items-center p-3"
    >
      <span className="flex h-5 w-9 items-center rounded-full bg-[#cfd6e0] p-0.5 transition-colors group-data-[focus-visible]:ring-2 group-data-[focus-visible]:ring-brand group-data-[focus-visible]:ring-offset-2 group-data-[selected]:bg-[#2f9e6b]">
        <span className="size-4 rounded-full bg-white shadow-sm transition-transform group-data-[selected]:translate-x-4" />
      </span>
    </Switch>
  );
}

function InboxPanel({
  forms,
  enabled,
  view,
  onView,
}: {
  forms: DemoForm[];
  enabled: Enabled;
  view: string;
  onView: (view: string) => void;
}) {
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [newestFirst, setNewestFirst] = useState(true);
  // Phones only: whether the submission detail has replaced the list.
  const [detailOpen, setDetailOpen] = useState(false);
  const backRef = useRef<HTMLButtonElement>(null);
  const listRef = useRef<HTMLDivElement>(null);

  const isSpam = view === 'spam';
  const form = forms.find((candidate) => candidate.id === view);
  const all = isSpam ? spam : (form?.submissions ?? []);
  const needle = query.trim().toLowerCase();
  const matching = all.filter((submission) =>
    `${submission.name} ${submission.email} ${submission.text}`
      .toLowerCase()
      .includes(needle)
  );
  const visible = newestFirst ? matching : [...matching].reverse();
  const selected =
    visible.find((submission) => submission.id === selectedId) ?? visible[0];

  const changeView = (next: string) => {
    onView(next);
    setSelectedId(null);
    setQuery('');
    setDetailOpen(false);
  };

  // The back button only exists on phones, so these focus moves do nothing
  // on wider screens.
  const openSubmission = (id: string) => {
    setSelectedId(id);
    setDetailOpen(true);
    requestAnimationFrame(() => backRef.current?.focus());
  };

  const closeDetail = () => {
    setDetailOpen(false);
    requestAnimationFrame(() =>
      listRef.current
        ?.querySelector<HTMLElement>('[aria-current="true"]')
        ?.focus()
    );
  };

  return (
    <>
      <div className={sideList}>
        <p className={`mx-2 mb-2 max-sm:hidden ${label}`}>Forms</p>
        {forms.map((candidate) => (
          <button
            key={candidate.id}
            type="button"
            aria-current={candidate.id === view ? 'true' : undefined}
            onClick={() => changeView(candidate.id)}
            className={`${sideItem} ${candidate.id === view ? 'bg-[#eef1f5] font-semibold' : ''}`}
          >
            <span>{candidate.name}</span>
            <span
              className={candidate.id === view ? 'text-brand' : 'text-fd-slate'}
            >
              {candidate.submissions.length}
            </span>
          </button>
        ))}
        <p className={`mx-2 mb-2 mt-[18px] max-sm:hidden ${label}`}>Filtered</p>
        <button
          type="button"
          aria-current={isSpam ? 'true' : undefined}
          onClick={() => changeView('spam')}
          className={`${sideItem} ${isSpam ? 'bg-[#eef1f5] font-semibold' : 'text-fd-slate'}`}
        >
          <span>Spam</span>
          <span>{spam.length}</span>
        </button>
      </div>

      <div
        ref={listRef}
        className={`flex min-w-0 flex-col border-r border-[#eef1f5] sm:flex-[1_1_300px] ${detailOpen ? 'max-sm:hidden' : ''}`}
      >
        <div className="flex items-center justify-between gap-3 border-b border-[#eef1f5] px-4 py-3 font-semibold max-sm:py-0">
          <span>{isSpam ? 'Spam' : form?.name}</span>
          <button
            type="button"
            onClick={() => setNewestFirst(!newestFirst)}
            className={`inline-flex cursor-pointer items-center rounded font-normal text-fd-slate hover:text-fd-navy max-sm:min-h-11 ${focusRing}`}
          >
            {newestFirst ? 'Newest first ↓' : 'Oldest first ↑'}
          </button>
        </div>
        <div className="flex gap-2 border-b border-[#eef1f5] px-4 py-2.5">
          <input
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search"
            aria-label={`Search ${isSpam ? 'spam' : form?.name}`}
            className="min-w-0 flex-1 rounded-md border border-fd-line bg-white px-2.5 py-1.5 outline-none placeholder:text-[#8a94a3] focus:border-brand max-sm:min-h-11 max-sm:text-base"
          />
        </div>
        {visible.length === 0 ? (
          <p className="px-4 py-6 text-fd-slate">
            No submissions match “{query}”.
          </p>
        ) : (
          visible.map((submission) => (
            <button
              key={submission.id}
              type="button"
              aria-current={submission.id === selected?.id ? 'true' : undefined}
              onClick={() => openSubmission(submission.id)}
              className={`block w-full cursor-pointer border-b border-[#eef1f5] px-4 py-3 text-left transition-colors ${focusRing} ${submission.id === selected?.id ? 'sm:bg-[#fff6f2] sm:shadow-[inset_2px_0_0_#bf453d]' : 'hover:bg-[#fafbfc]'}`}
            >
              <span className="flex justify-between gap-3">
                <strong className="truncate font-semibold">
                  {submission.name}
                </strong>
                <span className="shrink-0 text-fd-slate">
                  {submission.time}
                </span>
              </span>
              <span className="mt-[3px] block truncate text-fd-slate">
                {submission.text}
              </span>
            </button>
          ))
        )}
      </div>

      <div
        className={`min-w-0 px-4 pb-6 pt-2 sm:flex-[2_1_420px] sm:px-6 sm:pt-5 ${detailOpen ? '' : 'max-sm:hidden'}`}
        aria-live="polite"
      >
        <button
          ref={backRef}
          type="button"
          onClick={closeDetail}
          aria-label={`Back to ${isSpam ? 'Spam' : form?.name}`}
          className={backButton}
        >
          ← {isSpam ? 'Spam' : form?.name}
        </button>
        {selected ? (
          <>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <strong className="text-[15px] font-semibold">
                {selected.name} · {selected.email}
              </strong>
              <span
                className={
                  isSpam
                    ? 'rounded bg-[#fdecea] px-2 py-1 font-geist-mono text-xs text-[#9a3a33] sm:text-[11px]'
                    : goodChip
                }
              >
                {isSpam ? 'spam' : 'not spam'}
              </span>
            </div>
            <p className="mt-3.5 text-sm leading-relaxed">{selected.text}</p>

            {isSpam ? (
              <p className="mt-[18px] rounded-[10px] border border-fd-line bg-[#fafbfc] px-4 py-3.5 text-[#3b4658]">
                Held in the spam folder. Nothing was emailed or sent to your
                integrations.
              </p>
            ) : (
              <>
                {view === 'contact' && enabled.ai && selected.tag ? (
                  <div className="mt-[18px] rounded-[10px] border border-[#f6d6ca] bg-[#fff6f2] px-4 py-3.5">
                    <p className="font-semibold text-brand-deep">
                      AI workflow · Triage and draft
                    </p>
                    <p className="mt-2 leading-normal text-[#3b4658]">
                      Tagged{' '}
                      <strong className="font-semibold">{selected.tag}</strong>.
                      Drafted a reply and sent it to your review queue.
                    </p>
                  </div>
                ) : null}
                <p className={`mb-2 mt-5 ${label}`}>Delivery</p>
                <ul className="flex flex-col gap-2 font-geist-mono text-xs text-[#3b4658]">
                  {integrations
                    .filter((integration) => integration.forms.includes(view))
                    .map((integration) => (
                      <li
                        key={integration.id}
                        className="flex justify-between gap-3"
                      >
                        <span
                          className={`min-w-0 break-words ${enabled[integration.id] ? '' : 'text-[#8a94a3] line-through'}`}
                        >
                          {integration.line}
                        </span>
                        <span
                          className={
                            enabled[integration.id]
                              ? 'text-[#2c6b3d]'
                              : 'text-[#8a94a3]'
                          }
                        >
                          {enabled[integration.id] ? integration.ok : 'off'}
                        </span>
                      </li>
                    ))}
                </ul>
              </>
            )}
          </>
        ) : (
          <p className="text-fd-slate">Select a submission to read it.</p>
        )}
      </div>
    </>
  );
}

function FormsPanel({
  forms,
  onOpen,
}: {
  forms: DemoForm[];
  onOpen: (formId: string) => void;
}) {
  return (
    <div className="min-w-0 flex-1">
      <div className="flex justify-between gap-3 border-b border-[#eef1f5] px-4 py-3.5 font-semibold sm:px-6">
        <span>Forms</span>
        <span className="font-normal text-fd-slate">Open a form's inbox</span>
      </div>
      {forms.map((form) => (
        <button
          key={form.id}
          type="button"
          onClick={() => onOpen(form.id)}
          className={`grid w-full cursor-pointer grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-2 border-b border-[#eef1f5] px-4 py-4 text-left transition-colors hover:bg-[#fafbfc] sm:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)_96px] sm:px-6 ${focusRing}`}
        >
          <span>
            <strong className="block text-sm font-semibold">{form.name}</strong>
            <span className="text-fd-slate">Spam filter on</span>
          </span>
          <code className="truncate font-geist-mono text-xs text-[#3b4658] max-sm:order-last max-sm:col-span-2">
            formdelegate.com{form.endpoint}
          </code>
          <span className="text-right">
            <strong className="block text-sm font-semibold">
              {form.submissions.length}
            </strong>
            <span className="text-fd-slate">submissions →</span>
          </span>
        </button>
      ))}
    </div>
  );
}

function IntegrationsPanel({
  enabled,
  onToggle,
}: {
  enabled: Enabled;
  onToggle: (id: IntegrationId, value: boolean) => void;
}) {
  return (
    <div className="grid min-w-0 flex-1 content-start gap-3 p-4 sm:grid-cols-2 sm:p-6 lg:grid-cols-3">
      {integrations.map((integration) => (
        <div
          key={integration.id}
          className={`flex flex-col gap-2 rounded-[10px] border border-fd-line p-4 transition-opacity ${enabled[integration.id] ? '' : 'opacity-60'}`}
        >
          <span className="flex items-center justify-between gap-3">
            <strong className="text-sm font-semibold">
              {integration.name}
            </strong>
            <Toggle
              name={integration.name}
              isSelected={enabled[integration.id]}
              onChange={(value) => onToggle(integration.id, value)}
            />
          </span>
          <span className="break-words font-geist-mono text-xs text-[#3b4658]">
            {integration.detail}
          </span>
          <span className="text-fd-slate">{integration.formsLabel}</span>
        </div>
      ))}
    </div>
  );
}

function WorkflowsPanel({
  forms,
  enabled,
}: {
  forms: DemoForm[];
  enabled: boolean;
}) {
  const [workflowId, setWorkflowId] = useState(workflows[0].id);
  // Phones only: whether the example result has replaced the steps.
  const [resultOpen, setResultOpen] = useState(false);
  const backRef = useRef<HTMLButtonElement>(null);
  const resultRef = useRef<HTMLButtonElement>(null);

  const workflow = workflows.find((candidate) => candidate.id === workflowId);
  const source =
    forms.find((form) => form.id === workflow.formId)?.submissions ?? [];
  const sample = source[0];

  return (
    <>
      <div className={sideList}>
        <p className={`mx-2 mb-2 max-sm:hidden ${label}`}>Workflows</p>
        {workflows.map((candidate) => (
          <button
            key={candidate.id}
            type="button"
            aria-current={candidate.id === workflowId ? 'true' : undefined}
            onClick={() => {
              setWorkflowId(candidate.id);
              setResultOpen(false);
            }}
            className={`${sideItem} ${candidate.id === workflowId ? 'bg-[#eef1f5] font-semibold' : ''}`}
          >
            {candidate.name}
          </button>
        ))}
      </div>

      <div
        className={`min-w-0 border-r border-[#eef1f5] px-4 pb-6 pt-5 sm:flex-[1_1_320px] sm:px-6 ${resultOpen ? 'max-sm:hidden' : ''}`}
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <strong className="text-[15px] font-semibold">{workflow.name}</strong>
          <span className={enabled ? goodChip : mutedChip}>
            {enabled ? 'on' : 'off'}
          </span>
        </div>
        <p className="mt-1 text-fd-slate">{workflow.schedule}</p>
        <ol className="mt-5 flex flex-col">
          {workflow.steps.map((step, index) => (
            <li key={step.title} className="relative flex gap-3 pb-4 last:pb-0">
              {index < workflow.steps.length - 1 ? (
                <span
                  aria-hidden="true"
                  className="absolute bottom-0 left-[11px] top-6 w-0.5 bg-fd-coral"
                />
              ) : null}
              <span
                aria-hidden="true"
                className="relative flex size-6 shrink-0 items-center justify-center rounded-full bg-fd-navy font-geist-mono text-[11px] text-white"
              >
                {index + 1}
              </span>
              <span className="min-w-0 flex-1 rounded-[10px] border border-fd-line px-3.5 py-2.5">
                <span className={`block ${label}`}>{step.kind}</span>
                <strong className="mt-0.5 block text-sm font-semibold">
                  {step.title}
                </strong>
                {'detail' in step ? (
                  <span className="mt-1 block text-[#3b4658]">
                    {step.detail}
                  </span>
                ) : null}
              </span>
            </li>
          ))}
        </ol>
        <button
          ref={resultRef}
          type="button"
          onClick={() => {
            setResultOpen(true);
            requestAnimationFrame(() => backRef.current?.focus());
          }}
          className={`mt-5 flex min-h-11 w-full cursor-pointer items-center justify-center rounded-full border border-[#d5dbe3] bg-white text-sm font-medium text-fd-navy sm:hidden ${focusRing}`}
        >
          See an example →
        </button>
      </div>

      <div
        className={`min-w-0 flex-1 bg-[#fafbfc] px-4 pb-6 pt-2 sm:flex-[1_1_320px] sm:px-6 sm:pt-5 ${resultOpen ? '' : 'max-sm:hidden'}`}
        aria-live="polite"
      >
        <button
          ref={backRef}
          type="button"
          onClick={() => {
            setResultOpen(false);
            requestAnimationFrame(() => resultRef.current?.focus());
          }}
          aria-label={`Back to ${workflow.name}`}
          className={backButton}
        >
          ← {workflow.name}
        </button>
        {workflow.id === 'triage' && sample ? (
          <>
            <p className={`mb-1.5 ${label}`}>Submission</p>
            <div className="rounded-[10px] border border-fd-line bg-white px-3.5 py-3">
              <strong className="font-semibold">{sample.name}</strong>
              <p className="mt-1 leading-normal text-[#3b4658]">
                {sample.text}
              </p>
            </div>
            <p className={`mb-1.5 mt-4 ${label}`}>Result</p>
            <div className="rounded-[10px] border border-[#f6d6ca] bg-[#fff6f2] px-3.5 py-3">
              <p>
                Tag{' '}
                <span className="ml-1 rounded bg-white px-2 py-0.5 font-geist-mono text-[11px] text-brand-deep">
                  {sample.tag ?? 'Other'}
                </span>
              </p>
              <p className={`mb-1 mt-3 ${label}`}>Draft reply</p>
              <p className="leading-normal text-[#3b4658]">
                {draftReply(sample)}
              </p>
            </div>
            <p className="mt-3 text-fd-slate">
              Waiting in your review queue. Nothing is sent until you approve
              it.
            </p>
          </>
        ) : null}

        {workflow.id === 'digest' ? (
          <>
            <p className={`mb-1.5 ${label}`}>Email to your team</p>
            <div className="rounded-[10px] border border-fd-line bg-white px-3.5 py-3">
              <strong className="font-semibold">
                Feedback this week: {source.length} submissions
              </strong>
              <ul className="mt-2 flex list-disc flex-col gap-1.5 pl-4 leading-normal text-[#3b4658]">
                {source.slice(0, 3).map((submission) => (
                  <li key={submission.id}>
                    {submission.name.split(' ')[0]}: “{submission.text}”
                  </li>
                ))}
              </ul>
            </div>
          </>
        ) : null}
      </div>
    </>
  );
}

export default function ProductDemo() {
  const [tab, setTab] = useState<Key>('inbox');
  const forms = initialForms;
  const [view, setView] = useState('contact');
  const [enabled, setEnabled] = useState<Enabled>({
    email: true,
    webhook: true,
    ai: true,
  });
  return (
    <Tabs selectedKey={tab} onSelectionChange={setTab}>
      <TabList
        aria-label="Product areas"
        className="flex overflow-x-auto rounded-t-xl border border-b-0 border-fd-line bg-[#f4f6f9] [scrollbar-width:none] sm:flex-wrap sm:overflow-hidden"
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
        <Tab id="workflows" className={tabClass}>
          AI Workflows
        </Tab>
      </TabList>
      <TabPanel id="inbox" className={panelClass}>
        <InboxPanel
          forms={forms}
          enabled={enabled}
          view={view}
          onView={setView}
        />
      </TabPanel>
      <TabPanel id="forms" className={panelClass}>
        <FormsPanel
          forms={forms}
          onOpen={(formId) => {
            setView(formId);
            setTab('inbox');
          }}
        />
      </TabPanel>
      <TabPanel id="integrations" className={panelClass}>
        <IntegrationsPanel
          enabled={enabled}
          onToggle={(id, value) =>
            setEnabled((current) => ({ ...current, [id]: value }))
          }
        />
      </TabPanel>
      <TabPanel id="workflows" className={panelClass}>
        <WorkflowsPanel forms={forms} enabled={enabled.ai} />
      </TabPanel>
    </Tabs>
  );
}
