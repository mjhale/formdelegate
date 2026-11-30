import type { Metadata } from 'next';

import { Plus } from 'lucide-react';
import Link from 'next/link';

import { Collage } from '../_components/midCentury';
import PageHeader from '../_components/pageHeader';

const groups: {
  title: string;
  questions: { question: string; answer: React.ReactNode }[];
}[] = [
  {
    title: 'Getting started',
    questions: [
      {
        question: 'How does it work?',
        answer: (
          <>
            Write an HTML form on any page and set its <code>action</code>{' '}
            attribute to the URL Form Delegate gives you. When someone submits
            the form, we store the submission, check it for spam and pass it on
            to the people and tools you choose. You don't write or host any
            server code.
          </>
        ),
      },
      {
        question: 'What happens after someone submits my form?',
        answer:
          'They are taken to a confirmation page. If your page sends the form with JavaScript and asks for JSON, it gets a JSON response instead, so you can show your own message.',
      },
      {
        question: 'Why isn’t my form accepting submissions?',
        answer:
          'Check two things. First, confirm the email address on your account, because forms only accept submissions once it is confirmed. Second, if the form restricts which websites can use it, make sure the site you are submitting from is on its list.',
      },
      {
        question: 'Are forms with file inputs supported?',
        answer:
          'Yes. Uploaded files are stored with the submission and you can open them from your inbox. They count toward your plan’s file storage.',
      },
    ],
  },
  {
    title: 'Spam and security',
    questions: [
      {
        question: 'How is spam handled?',
        answer:
          'Every submission is checked and kept in your inbox. Ones that look like spam or need a second look are held back from email delivery until you approve them. You choose how strict this is for each form: review only suspicious submissions, review everything, or turn filtering off.',
      },
      {
        question: 'Can I control which websites send submissions to my form?',
        answer: (
          <>
            Yes. Each form can accept submissions from any website, or only from
            a list of websites you allow. A rule such as{' '}
            <code>*.example.com</code> covers every subdomain.
          </>
        ),
      },
    ],
  },
  {
    title: 'Delivery and integrations',
    questions: [
      {
        question: 'How do email notifications work?',
        answer:
          'Connect your own email provider to a form and list the people who should hear about each submission. Form Delegate works with SMTP, Postmark, Resend and SendGrid.',
      },
      {
        question: 'How do I send submissions to other tools?',
        answer:
          'Add a webhook to the form. Each submission is posted to the URL you give, which is how you connect a CRM, a chat channel or an automation service that accepts webhooks.',
      },
      {
        question: 'Can my team share an account?',
        answer:
          'Yes. Invite people to your team from your account, and they can see and manage the same forms and submissions.',
      },
    ],
  },
  {
    title: 'Plans',
    questions: [
      {
        question: 'What are the limits of the free plan?',
        answer: (
          <>
            The free plan includes 100 submissions a month and 1 GB of file
            storage. There is no cap on the number of forms you can create. The{' '}
            <Link href="/pricing">pricing page</Link> lists the paid plans.
          </>
        ),
      },
      {
        question: 'Is Form Delegate ready for production use?',
        answer:
          'Not yet. The project is still in early development, so we cannot guarantee data integrity or service uptime at this stage.',
      },
    ],
  },
];

export default function FaqPage() {
  return (
    <>
      <PageHeader
        eyebrow="FAQ"
        title="Frequently asked questions"
        lead="How Form Delegate handles your forms, your submissions and your spam."
        art={<Collage />}
      />

      <div className="mx-auto grid max-w-[1200px] gap-x-16 gap-y-12 px-6 py-20 lg:grid-cols-[minmax(0,1fr)_300px]">
        <div className="flex flex-col gap-14">
          {groups.map((group) => (
            <section key={group.title} aria-labelledby={`faq-${group.title}`}>
              <h2
                id={`faq-${group.title}`}
                className="font-geist-mono text-xs uppercase tracking-[0.1em] text-brand"
              >
                {group.title}
              </h2>
              <div className="mt-4 border-t border-fd-navy">
                {group.questions.map((item) => (
                  <details
                    key={item.question}
                    open={item.question === groups[0].questions[0].question}
                    className="group border-b border-fd-line"
                  >
                    <summary className="flex cursor-pointer list-none items-center justify-between gap-6 py-5 text-[19px] font-medium tracking-[-0.01em] outline-none transition-colors hover:text-brand focus-visible:text-brand [&::-webkit-details-marker]:hidden">
                      {item.question}
                      <Plus
                        aria-hidden="true"
                        size={20}
                        className="shrink-0 text-fd-slate transition-transform group-open:rotate-45"
                      />
                    </summary>
                    <p className="max-w-[640px] pb-6 text-base leading-[1.6] text-fd-slate [&_a]:font-medium [&_a]:text-fd-navy [&_a]:underline [&_a]:decoration-fd-coral [&_a]:decoration-2 [&_a]:underline-offset-4 [&_code]:rounded [&_code]:bg-fd-blush [&_code]:px-1.5 [&_code]:py-0.5 [&_code]:font-geist-mono [&_code]:text-sm [&_code]:text-fd-navy">
                      {item.answer}
                    </p>
                  </details>
                ))}
              </div>
            </section>
          ))}
        </div>

        <aside className="lg:sticky lg:top-8 lg:self-start">
          <div className="rounded-[18px] bg-fd-navy p-7 text-white">
            <h2 className="text-xl font-semibold tracking-[-0.01em]">
              Still have a question?
            </h2>
            <p className="mt-2 text-[15px] leading-[1.5] text-[#b9c5d8]">
              Tell us what you are trying to build and we'll point you in the
              right direction.
            </p>
            <Link
              href="/contact"
              className="mt-6 inline-flex min-h-11 items-center rounded-full bg-white px-5 text-[15px] font-medium text-fd-navy transition-colors hover:bg-fd-cream"
            >
              Contact us
            </Link>
          </div>
          <Link
            href="/signup"
            className="mt-4 flex min-h-12 items-center justify-center rounded-full border border-[#d5dbe3] bg-white px-[22px] text-base font-medium text-fd-navy transition-colors hover:border-fd-navy"
          >
            Start for free →
          </Link>
        </aside>
      </div>
    </>
  );
}

export const metadata: Metadata = {
  title: 'Frequently Asked Questions - Form Delegate',
  description:
    'How Form Delegate processes HTML forms without server code: getting started, spam filtering, email notifications, webhooks and plan limits.',
};
