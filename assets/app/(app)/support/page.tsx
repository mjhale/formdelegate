import type { Metadata } from 'next';

import { ArrowUpRight } from 'lucide-react';

import MessageForm from '_components/messageForm';
import { ButtonAnchor, ButtonLink } from '../_components/button';
import {
  Card,
  CardDescription,
  CardHeader,
  CardTitle,
} from '../_components/card';
import PageHeader from '../_components/pageHeader';
import SupportOption from './supportOption';

export default async function SupportPage() {
  const supportTicketEndpoint = process.env.NEXT_PUBLIC_SUPPORT_TICKET_ENDPOINT;

  return (
    <>
      <PageHeader
        eyebrow="Help and resources"
        title="Support"
        description="Find implementation guidance, report a problem, or review the policies."
      />

      <section aria-labelledby="help-heading" className="mt-8">
        <h2 id="help-heading" className="mb-3 text-lg font-semibold">
          How can we help?
        </h2>
        <div className="flex flex-wrap gap-3.5">
          <SupportOption
            band="documentation"
            title="Documentation"
            description="Review common setup questions, pricing, and implementation guidance."
          >
            <ButtonLink href="/faq">
              Open FAQ
              <ArrowUpRight aria-hidden="true" />
            </ButtonLink>
          </SupportOption>

          <SupportOption
            band="contact"
            title="Contact support"
            description="Send us a message and we’ll reply by email."
          >
            <ButtonAnchor href="#contact-support">Send message</ButtonAnchor>
          </SupportOption>

          <SupportOption
            band="github"
            title="GitHub"
            description="Read the source, follow changes and report issues."
          >
            <ButtonAnchor
              href="https://github.com/mjhale/formdelegate"
              rel="noopener noreferrer"
              target="_blank"
            >
              View repository
              <ArrowUpRight aria-hidden="true" />
            </ButtonAnchor>
          </SupportOption>

          <SupportOption
            band="privacy"
            title="Privacy and terms"
            description="How submissions and account data are handled."
          >
            <ButtonLink href="/privacy">
              View privacy policy
              <ArrowUpRight aria-hidden="true" />
            </ButtonLink>
          </SupportOption>
        </div>
      </section>

      <Card className="mt-5 scroll-mt-20" id="contact-support">
        <CardHeader>
          <div>
            <CardTitle>Contact support</CardTitle>
            <CardDescription>
              Include enough detail to reproduce the issue when possible.
            </CardDescription>
          </div>
        </CardHeader>
        <div className="p-5">
          <MessageForm
            endpoint={supportTicketEndpoint}
            formLabel="Support form"
            layout="stacked"
          />
        </div>
      </Card>
    </>
  );
}

export const metadata: Metadata = {
  title: 'Support - Form Delegate',
  description:
    'Need help? We are available through our contact form to help with any issues.',
};
