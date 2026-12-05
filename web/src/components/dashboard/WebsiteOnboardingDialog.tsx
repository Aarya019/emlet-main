'use client';

import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { SparklesIcon } from '@/components/ui/icons';
import type { BrandProfile } from '@/lib/db/types';
import { DEFAULT_PRIMARY_COLOR } from '@/lib/colors/defaults';

/** Set once the popup has been skipped or finished, so it never comes back on this browser. */
export const WEBSITE_ONBOARDING_SEEN_KEY = 'emletWebsiteOnboardingSeen';

export function hasSeenWebsiteOnboarding(): boolean {
  try {
    return window.localStorage.getItem(WEBSITE_ONBOARDING_SEEN_KEY) === '1';
  } catch {
    return false;
  }
}

function markWebsiteOnboardingSeen() {
  try {
    window.localStorage.setItem(WEBSITE_ONBOARDING_SEEN_KEY, '1');
  } catch {
    // storage blocked: the popup may show again on the next visit, which is harmless
  }
}

/** "acme.com" -> "https://acme.com". Returns null for anything that isn't a public-looking web address. */
function normalizeWebsite(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const withScheme = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  try {
    const url = new URL(withScheme);
    if (!url.hostname.includes('.')) return null;
    return url.origin + (url.pathname === '/' ? '' : url.pathname);
  } catch {
    return null;
  }
}

const HEX = /^#[0-9a-f]{6}$/i;
const hexOr = (value: unknown, fallback: string) =>
  typeof value === 'string' && HEX.test(value.trim()) ? value.trim().toLowerCase() : fallback;

/** The first email we suggest once the brand is in: a welcome email is useful to almost every business. */
export function starterPromptFor(brandName: string): string {
  return `A welcome email for new subscribers to ${brandName}: say who we are and what we offer, share what makes us different, and end with a button to visit our website.`;
}

type Step = 'ask' | 'working' | 'review';

interface WebsiteOnboardingDialogProps {
  open: boolean;
  /** Skipped or closed without finishing. */
  onDismiss: () => void;
  /** The brand was saved and the person said it looks right. */
  onDone: (profile: BrandProfile) => void;
  /** The brand was saved and the person wants to change something in it. */
  onEdit: (profile: BrandProfile) => void;
  /** Reading the site failed and the person would rather fill the brand in by hand. */
  onManual: () => void;
}

/**
 * First visit to the dashboard with no brand yet: ask for the website, read the brand from it, save it,
 * and hand the new brand back so the first email can be made on-brand.
 */
export default function WebsiteOnboardingDialog({ open, onDismiss, onDone, onEdit, onManual }: WebsiteOnboardingDialogProps) {
  const [website, setWebsite] = useState('');
  const [step, setStep] = useState<Step>('ask');
  const [error, setError] = useState<string | null>(null);
  const [readFailed, setReadFailed] = useState(false);
  const [profile, setProfile] = useState<BrandProfile | null>(null);

  const finish = (fn: () => void) => {
    markWebsiteOnboardingSeen();
    fn();
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const websiteUrl = normalizeWebsite(website);
    if (!websiteUrl) {
      setError('That doesn’t look like a web address. Try something like yourshop.com.');
      return;
    }

    setError(null);
    setReadFailed(false);
    setStep('working');

    try {
      const analyzeRes = await fetch('/api/analyze-brand', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ websiteUrl }),
      });
      if (!analyzeRes.ok) {
        setReadFailed(true);
        setError('We couldn’t read that site. Check the address, or set up your brand by hand.');
        setStep('ask');
        return;
      }
      const { data } = await analyzeRes.json();

      const industry = typeof data?.industry === 'string' && data.industry !== 'Not specified' ? data.industry : '';
      const description =
        typeof data?.brandDescription === 'string' && data.brandDescription !== 'Brand description not available'
          ? data.brandDescription
          : '';
      const primary = hexOr(data?.primaryColor, DEFAULT_PRIMARY_COLOR);

      const saveRes = await fetch('/api/brand-profiles', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          brand_name: data?.brandName || new URL(websiteUrl).hostname.replace(/^www\./, ''),
          industry,
          brand_voice: data?.brandVoice || 'professional',
          primary_color: primary,
          secondary_color: hexOr(data?.secondaryColor, '#111827'),
          background_color: hexOr(data?.backgroundColor, '#ffffff'),
          brand_description: description,
          logo_url: data?.logoUrl || '',
          website_url: websiteUrl,
          is_default: true,
        }),
      });
      const saved = await saveRes.json().catch(() => ({}));
      if (!saveRes.ok || !saved.profile) {
        setError(saved.error || 'We read your site but couldn’t save your brand. Please try again.');
        setStep('ask');
        return;
      }

      setProfile(saved.profile as BrandProfile);
      setStep('review');
    } catch {
      setReadFailed(true);
      setError('Something went wrong reading your site. Please try again, or set up your brand by hand.');
      setStep('ask');
    }
  };

  const handleOpenChange = (next: boolean) => {
    if (next || step === 'working') return; // don't lose a brand that's halfway made
    if (step === 'review' && profile) finish(() => onDone(profile));
    else finish(onDismiss);
  };

  const colors = profile
    ? [profile.primary_color, profile.secondary_color, profile.background_color].filter((c): c is string => !!c)
    : [];

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent showCloseButton={step !== 'working'} className="sm:max-w-md">
        {step !== 'review' && (
          <>
            <DialogHeader>
              <div className="mb-1 flex size-10 items-center justify-center rounded-full bg-primary-bright/15 text-primary">
                <SparklesIcon className="size-5" />
              </div>
              <DialogTitle>Make your emails look like your brand</DialogTitle>
              <DialogDescription>
                Paste your website and we&apos;ll fill in your logo, colours and tone of voice for you, so your first email is on-brand.
              </DialogDescription>
            </DialogHeader>

            <form onSubmit={handleSubmit} className="space-y-3">
              <Input
                type="text"
                inputMode="url"
                autoComplete="url"
                autoFocus
                placeholder="yourshop.com"
                value={website}
                onChange={(e) => {
                  setWebsite(e.target.value);
                  if (error) setError(null);
                }}
                disabled={step === 'working'}
                aria-label="Your website"
                aria-invalid={!!error}
              />
              {error && <p className="text-sm text-destructive">{error}</p>}
              {step === 'working' && (
                <p className="text-sm text-muted-foreground" aria-live="polite">
                  Reading your site and setting up your brand. This takes about 10 seconds.
                </p>
              )}

              <DialogFooter className="pt-2">
                {readFailed ? (
                  <Button type="button" variant="outline" onClick={() => finish(onManual)}>
                    Set up by hand
                  </Button>
                ) : (
                  <Button type="button" variant="ghost" onClick={() => finish(onDismiss)} disabled={step === 'working'}>
                    Skip for now
                  </Button>
                )}
                <Button type="submit" disabled={step === 'working' || !website.trim()}>
                  {step === 'working' ? 'Setting up your brand...' : 'Make my brand'}
                </Button>
              </DialogFooter>
            </form>
          </>
        )}

        {step === 'review' && profile && (
          <>
            <DialogHeader>
              <DialogTitle>Your brand is ready</DialogTitle>
              <DialogDescription>Here&apos;s what we found. Your emails will use it from now on.</DialogDescription>
            </DialogHeader>

            <div className="flex items-center gap-4 rounded-lg border border-border p-4">
              {profile.logo_url ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={profile.logo_url} alt="" className="size-12 rounded-md bg-white object-contain p-1" />
              ) : (
                <div className="flex size-12 items-center justify-center rounded-md text-lg font-semibold text-white" style={{ backgroundColor: profile.primary_color }}>
                  {profile.brand_name.charAt(0).toUpperCase()}
                </div>
              )}
              <div className="min-w-0 flex-1">
                <p className="truncate font-semibold">{profile.brand_name}</p>
                {profile.industry && <p className="truncate text-sm text-muted-foreground">{profile.industry}</p>}
                <div className="mt-2 flex gap-1.5">
                  {colors.map((c) => (
                    <span key={c} title={c} className="size-5 rounded-full border border-border" style={{ backgroundColor: c }} />
                  ))}
                </div>
              </div>
            </div>

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => finish(() => onEdit(profile))}>
                Edit details
              </Button>
              <Button type="button" onClick={() => finish(() => onDone(profile))}>
                Looks right
              </Button>
            </DialogFooter>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
