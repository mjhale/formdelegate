import type { Metadata } from 'next';

import { Check } from 'lucide-react';
import Link from 'next/link';

import { JaggedBars, Stripes } from '../_components/midCentury';
import PageHeader from '../_components/pageHeader';

const plans = [
  {
    name: 'Basic',
    price: 'Free',
    period: '',
    audience: 'For personal websites',
    limits: ['100 submissions a month', '1 GB of file storage'],
    featured: false,
  },
  {
    name: 'Professional',
    price: '$25',
    period: '/month',
    audience: 'For businesses',
    limits: ['5,000 submissions a month', '20 GB of file storage'],
    featured: true,
  },
  {
    name: 'Enterprise',
    price: '$300',
    period: '/month',
    audience: 'For large organizations',
    limits: ['100,000 submissions a month', '1 TB of file storage'],
    featured: false,
  },
];

const included = [
  {
    title: 'Unlimited forms',
    body: 'Create an endpoint for every form on every site you run.',
  },
  {
    title: 'Spam filtering',
    body: 'Suspicious submissions are held for review instead of emailed to you.',
  },
  {
    title: 'Email notifications',
    body: 'Send each submission to as many people as you need, through your own email provider.',
  },
  {
    title: 'Webhooks',
    body: 'Post every submission to a URL you choose, so your other tools can act on it.',
  },
  {
    title: 'File uploads',
    body: 'Accept attachments on your forms and open them from your inbox.',
  },
  {
    title: 'Allowed websites',
    body: 'Limit each form to the sites that are allowed to send it submissions.',
  },
];

export default function PricingPage() {
  return (
    <>
      <PageHeader
        eyebrow="Pricing"
        title={
          <>
            Start free.{' '}
            <span className="text-brand">
              Upgrade when your forms get busy.
            </span>
          </>
        }
        lead="Every account starts on the free plan, with no credit card. Move to a paid plan from your account when you need more room."
        art={<Stripes />}
      />

      <section
        aria-label="Plans"
        className="mx-auto grid max-w-[1200px] gap-4 px-6 py-12 lg:grid-cols-3 lg:gap-5 lg:py-20"
      >
        {plans.map((plan) => (
          <article
            key={plan.name}
            className={`flex flex-col rounded-[18px] border p-6 lg:p-7 ${
              plan.featured
                ? 'border-fd-navy bg-fd-navy text-white shadow-[0_30px_60px_-20px_rgba(19,32,58,0.5)]'
                : 'border-fd-sand bg-white'
            }`}
          >
            {/* Below the desktop breakpoint the price sits beside the plan
                name, so the three stacked plans are shorter to compare. */}
            <div className="flex flex-wrap items-end justify-between gap-x-4 gap-y-3 lg:block">
              <div>
                <h2 className="text-lg font-semibold tracking-[-0.01em]">
                  {plan.name}
                </h2>
                <p
                  className={`mt-1 text-[15px] ${plan.featured ? 'text-[#b9c5d8]' : 'text-fd-slate'}`}
                >
                  {plan.audience}
                </p>
              </div>
              <p className="flex items-baseline gap-1.5 lg:mt-7">
                <span className="text-[40px] font-semibold leading-none tracking-[-0.04em] lg:text-[52px]">
                  {plan.price}
                </span>
                {plan.period ? (
                  <span
                    className={
                      plan.featured ? 'text-[#b9c5d8]' : 'text-fd-slate'
                    }
                  >
                    {plan.period}
                  </span>
                ) : null}
              </p>
            </div>
            <ul
              className={`mt-5 flex flex-1 flex-col gap-3 border-t pt-5 text-[15px] lg:mt-7 lg:pt-6 ${plan.featured ? 'border-white/15' : 'border-fd-line'}`}
            >
              {[
                ...plan.limits,
                'Unlimited forms',
                'Teams and organizations',
              ].map((limit) => (
                <li key={limit} className="flex items-start gap-2.5">
                  <Check
                    aria-hidden="true"
                    size={18}
                    strokeWidth={2.4}
                    className={`mt-0.5 shrink-0 ${plan.featured ? 'text-fd-coral' : 'text-brand'}`}
                  />
                  {limit}
                </li>
              ))}
            </ul>
            <Link
              href="/signup"
              className={`mt-6 inline-flex min-h-12 items-center justify-center rounded-full px-[22px] lg:mt-8 text-base font-medium transition-colors ${
                plan.featured
                  ? 'bg-white text-fd-navy hover:bg-fd-cream'
                  : 'border border-[#d5dbe3] bg-white text-fd-navy hover:border-fd-navy'
              }`}
            >
              Start for free
            </Link>
          </article>
        ))}
      </section>

      <section className="bg-fd-cream">
        <div className="mx-auto max-w-[1200px] px-6 py-20">
          <h2 className="text-[clamp(28px,3.2vw,40px)] font-medium leading-[1.08] tracking-[-0.03em]">
            Included in every plan
          </h2>
          <ul className="mt-10 grid gap-x-10 gap-y-9 sm:grid-cols-2 lg:grid-cols-3">
            {included.map((feature) => (
              <li
                key={feature.title}
                className="border-t-2 border-fd-navy pt-4"
              >
                <h3 className="text-[17px] font-semibold tracking-[-0.01em]">
                  {feature.title}
                </h3>
                <p className="mt-1.5 text-[15px] leading-[1.5] text-fd-slate">
                  {feature.body}
                </p>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section>
        <div className="mx-auto flex max-w-[1200px] flex-wrap items-center justify-between gap-x-10 gap-y-6 px-6 py-20">
          <div>
            <h2 className="text-[clamp(28px,3.2vw,40px)] font-medium leading-[1.08] tracking-[-0.03em]">
              Try it on your next form.
            </h2>
            <p className="mt-3 text-lg text-fd-slate">
              Questions first? Read the{' '}
              <Link
                href="/faq"
                className="font-medium text-fd-navy underline decoration-fd-coral decoration-2 underline-offset-4 hover:text-brand"
              >
                FAQ
              </Link>{' '}
              or{' '}
              <Link
                href="/contact"
                className="font-medium text-fd-navy underline decoration-fd-coral decoration-2 underline-offset-4 hover:text-brand"
              >
                contact us
              </Link>
              .
            </p>
          </div>
          <Link
            href="/signup"
            className="inline-flex min-h-12 items-center rounded-full bg-fd-navy px-[22px] text-base font-medium text-white transition-colors hover:bg-fd-night"
          >
            Start for free →
          </Link>
        </div>
        <div className="relative h-40">
          <JaggedBars />
        </div>
      </section>
    </>
  );
}

export const metadata: Metadata = {
  title: 'Pricing and Free Plan - Form Delegate',
  description:
    'Form Delegate is free for up to 100 submissions a month, with paid plans for busier forms. Every plan includes unlimited forms, spam filtering, email notifications and webhooks.',
};
