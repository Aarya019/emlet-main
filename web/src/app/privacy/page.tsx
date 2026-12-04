import Link from 'next/link';
import type { Metadata } from 'next';
import { DEFAULT_OG_IMAGE } from '@/lib/seo';
import MarketingLayout from '@/components/MarketingLayout';
import { Badge } from '@/components/ui/badge';

export const metadata: Metadata = {
  title: 'Privacy Policy | Emlet',
  description: 'Privacy Policy for Emlet, the AI email design generator.',
  // Its own openGraph, so og:url is this page and not the homepage (the site-wide one in app/layout.tsx points at the homepage).
  openGraph: {
    title: 'Privacy Policy | Emlet',
    description: 'Privacy Policy for Emlet, the AI email design generator.',
    url: 'https://www.emlet.app/privacy',
    siteName: 'Emlet',
    type: 'website',
    images: [DEFAULT_OG_IMAGE],
  },
};

const LAST_UPDATED = 'November 1, 2026';
const CONTACT_EMAIL = 'support@emlet.app';

export default function PrivacyPage() {
  return (
    <MarketingLayout contentClassName="max-w-3xl">
      <div className="mb-12">
        <Badge variant="outline" className="mb-4 border-primary-bright/30 bg-primary-bright/[0.06] text-primary">Legal</Badge>
        <h1 className="text-4xl sm:text-5xl font-black tracking-tight mb-4">
          Privacy Policy
        </h1>
        <Badge variant="secondary" className="font-normal text-muted-foreground">Last updated: {LAST_UPDATED}</Badge>
      </div>

      <div className="space-y-10 text-white/70 leading-relaxed">

        <section>
          <p>
            Emlet ("we", "us", or "our") operates the website at{' '}
            <span className="text-white">emlet.app</span> and the associated email generation service
            (the "Service"). This Privacy Policy explains what information we collect, how we use it,
            and your rights with respect to it. By using the Service, you agree to the practices
            described here.
          </p>
        </section>

        <Section title="1. Information We Collect">
          <p className="font-medium text-white/80 mb-2">Information you provide directly:</p>
          <ul className="space-y-2 list-none mb-4">
            {[
              'Account information — email address and name when you sign up or sign in via Google',
              'Brand profile data — brand name, colors, logo URL, industry, and description you enter',
              'Email prompts — the text prompts you submit to generate emails',
              'Payment information — handled entirely by Paddle; we never store your card details',
            ].map((item) => (
              <li key={item} className="flex items-start gap-2">
                <span className="mt-1.5 w-1.5 h-1.5 rounded-full bg-primary-bright/50 flex-shrink-0" />
                {item}
              </li>
            ))}
          </ul>
          <p className="font-medium text-white/80 mb-2">Information collected automatically:</p>
          <ul className="space-y-2 list-none">
            {[
              'Usage data — pages visited, features used, and actions taken within the Service',
              'Device and browser information — IP address, browser type, and operating system',
              'Cookies and similar technologies — used to maintain your session and remember preferences',
            ].map((item) => (
              <li key={item} className="flex items-start gap-2">
                <span className="mt-1.5 w-1.5 h-1.5 rounded-full bg-primary-bright/50 flex-shrink-0" />
                {item}
              </li>
            ))}
          </ul>
        </Section>

        <Section title="2. How We Use Your Information">
          <p>We use the information we collect to:</p>
          <ul className="mt-3 space-y-2 list-none">
            {[
              'Create and manage your account and authenticate your identity',
              'Generate AI-powered email content based on your prompts and brand profiles',
              'Process payments and manage your subscription through Paddle',
              'Send transactional emails such as account confirmation and billing receipts',
              'Monitor and improve the performance, reliability, and features of the Service',
              'Prevent fraud, abuse, and violations of our Terms of Service',
              'Comply with applicable legal obligations',
            ].map((item) => (
              <li key={item} className="flex items-start gap-2">
                <span className="mt-1.5 w-1.5 h-1.5 rounded-full bg-primary-bright/50 flex-shrink-0" />
                {item}
              </li>
            ))}
          </ul>
          <p className="mt-4">
            We do not sell your personal data to third parties, and we do not use your email prompts
            or generated content to train AI models, ours or our providers'.
          </p>
        </Section>

        <Section title="3. How We Share Your Information">
          <p>We share data only with the following categories of third parties, and only as necessary
            to provide the Service:</p>
          <ul className="mt-3 space-y-2 list-none">
            {[
              'Supabase — our database and authentication provider, stores your account and content data',
              'Google (via OAuth) — authenticates your identity; we receive only your name and email',
              'Paddle — our merchant of record and payment processor; handles billing and subscription management',
              'Anthropic (Claude) — receives your prompts to generate email content',
              'Pexels and Pixabay — used to fetch stock images for generated emails',
              'Resend — sends transactional emails on our behalf, including test sends you request',
              'Cloudflare Turnstile — verifies you are not a bot during sign-in and sign-up',
              'Vercel — hosts the Service and provides aggregate analytics on site usage',
              'Google Analytics — provides aggregate analytics on how visitors use our website',
            ].map((item) => (
              <li key={item} className="flex items-start gap-2">
                <span className="mt-1.5 w-1.5 h-1.5 rounded-full bg-primary-bright/50 flex-shrink-0" />
                {item}
              </li>
            ))}
          </ul>
          <p className="mt-4">
            We may also disclose your information if required by law, court order, or to protect the
            rights, property, or safety of Emlet, our users, or others, or in connection with a merger,
            acquisition, or sale of assets.
          </p>
        </Section>

        <Section title="4. International Data Transfers">
          <p>
            Emlet is operated from India, and several of the providers listed above process data in
            the United States or other countries outside your own. Where we transfer personal data
            internationally, we rely on the transfer mechanisms and safeguards those providers offer
            (such as standard contractual clauses) to protect your data consistent with this policy.
          </p>
        </Section>

        <Section title="5. Data Retention">
          <p>
            We retain your account data and generated emails for as long as your account is active.
            If you delete your account, we will delete your personal data within 30 days, except
            where retention is required by law (e.g. billing records).
          </p>
        </Section>

        <Section title="6. Cookies">
          <p>
            We use essential cookies to keep you signed in and maintain your session. We may also use
            analytics tools (Google Analytics and Vercel Analytics) to understand how the Service is
            used. You can disable cookies in your browser settings, but some features of the Service
            may not work correctly without them.
          </p>
          <p className="mt-3">
            Google Analytics, and a small first-party cookie that records which link or website brought
            you to us (for example a campaign tag), are optional. If you are in the European Union, the
            European Economic Area, the United Kingdom or Switzerland, we only set them after you accept
            in the cookie banner. You can change your choice at any time with the &quot;Cookie
            settings&quot; link in the footer. Vercel Analytics does not use cookies.
          </p>
        </Section>

        <Section title="7. Your Rights">
          <p>Depending on your location, you may have the right to:</p>
          <ul className="mt-3 space-y-2 list-none">
            {[
              'Access — request a copy of the personal data we hold about you',
              'Correction — ask us to correct inaccurate or incomplete data',
              'Deletion — request deletion of your personal data ("right to be forgotten")',
              'Portability — receive your data in a structured, machine-readable format',
              'Objection — object to certain uses of your data, including direct marketing',
            ].map((item) => (
              <li key={item} className="flex items-start gap-2">
                <span className="mt-1.5 w-1.5 h-1.5 rounded-full bg-primary-bright/50 flex-shrink-0" />
                {item}
              </li>
            ))}
          </ul>
          <p className="mt-4">
            If you are a California resident, the CCPA gives you the right to know what personal
            information we collect and to request its deletion, as described above; we do not sell
            personal information as defined by the CCPA. If you are in the EU, UK, or a jurisdiction
            with similar law, you also have the right to lodge a complaint with your local data
            protection authority.
          </p>
          <p className="mt-4">
            To exercise any of these rights, contact us at{' '}
            <a href={`mailto:${CONTACT_EMAIL}`} className="text-primary hover:underline">
              {CONTACT_EMAIL}
            </a>. We will respond within 30 days.
          </p>
        </Section>

        <Section title="8. Security">
          <p>
            We implement industry-standard security measures including encrypted connections (HTTPS),
            secure storage via Supabase, and access controls. However, no system is completely secure.
            We encourage you to use a strong password and to notify us immediately if you suspect
            unauthorized access to your account.
          </p>
        </Section>

        <Section title="9. Children's Privacy">
          <p>
            The Service is not directed to children under the age of 13, and we do not knowingly
            collect personal data from children. If you believe we have inadvertently collected data
            from a child, please contact us and we will delete it promptly.
          </p>
        </Section>

        <Section title="10. Changes to This Policy">
          <p>
            We may update this Privacy Policy from time to time. We will notify you of material
            changes by updating the "Last updated" date at the top of this page. Continued use of the
            Service after changes constitutes your acceptance of the revised policy.
          </p>
        </Section>

        <Section title="11. Contact">
          <p>
            Emlet is operated from Hyderabad, Telangana, India. If you have any questions or concerns
            about this Privacy Policy, please contact us at{' '}
            <a href={`mailto:${CONTACT_EMAIL}`} className="text-primary hover:underline">
              {CONTACT_EMAIL}
            </a>. This also serves as the contact for privacy inquiries under GDPR, CCPA, or similar law,
            since Emlet does not currently have a separate designated Data Protection Officer.
          </p>
        </Section>

      </div>
    </MarketingLayout>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section>
      <h2 className="text-lg font-bold text-white mb-3">{title}</h2>
      {children}
    </section>
  );
}
