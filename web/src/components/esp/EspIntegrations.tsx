'use client';

import { useEffect, useState } from 'react';
import { ESP_META, ESP_SLUGS } from '@/lib/esp/meta';
import type { EspSlug } from '@/lib/esp/types';
import type { EspConnection } from './useEspConnections';

const ESP_ERROR_MESSAGES: Record<string, string> = {
  access_denied: 'Mailchimp connection was cancelled.',
  invalid_state: 'That Mailchimp sign-in link expired. Please try connecting again.',
  auth_mismatch: 'You were signed in as a different Emlet user when Mailchimp sent you back. Please try again.',
};

function readOauthResult(): { type: 'success' | 'error'; text: string } | null {
  if (typeof window === 'undefined') return null;
  const params = new URLSearchParams(window.location.search);
  const connected = params.get('esp_connected');
  const error = params.get('esp_error');
  if (connected && connected in ESP_META) {
    return { type: 'success', text: `${ESP_META[connected as EspSlug].name} is connected.` };
  }
  if (error) {
    return { type: 'error', text: ESP_ERROR_MESSAGES[error] ?? 'Could not connect Mailchimp. Please try again.' };
  }
  return null;
}

interface Props {
  connections: EspConnection[];
  mailchimpEnabled: boolean;
  onChange: () => void | Promise<void>;
  /** Editor path to come back to after Mailchimp's OAuth screen (otherwise it returns to Settings). */
  oauthReturnTo?: string;
}

/**
 * Connect / disconnect cards for the supported email tools. Used in Settings → Integrations and inside the
 * editor's Publish modal. API-key tools connect inline; Mailchimp goes through its OAuth screen.
 */
export default function EspIntegrations({ connections, mailchimpEnabled, onChange, oauthReturnTo }: Props) {
  const [openForm, setOpenForm] = useState<EspSlug | null>(null);
  const [apiKey, setApiKey] = useState('');
  const [extra, setExtra] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState<EspSlug | null>(null);
  // Mailchimp's OAuth callback lands back here with ?esp_connected=… or ?esp_error=…
  const [message, setMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(readOauthResult);

  // …and once shown, drop those params so a refresh doesn't repeat the banner.
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (!params.has('esp_connected') && !params.has('esp_error')) return;
    params.delete('esp_connected');
    params.delete('esp_error');
    const rest = params.toString();
    window.history.replaceState({}, '', `${window.location.pathname}${rest ? `?${rest}` : ''}`);
  }, []);

  const slugs = ESP_SLUGS.filter(slug => slug !== 'mailchimp' || mailchimpEnabled);

  const openConnectForm = (slug: EspSlug) => {
    setMessage(null);
    setApiKey('');
    setExtra({});
    setOpenForm(prev => (prev === slug ? null : slug));
  };

  const connect = async (slug: EspSlug) => {
    const meta = ESP_META[slug];
    setBusy(slug);
    setMessage(null);
    try {
      const res = await fetch('/api/esp/connections', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ espSlug: slug, apiKey: apiKey.trim(), extraMetadata: extra }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setMessage({ type: 'error', text: data.error || `Could not connect ${meta.name}.` });
        return;
      }
      setOpenForm(null);
      setApiKey('');
      setExtra({});
      setMessage({ type: 'success', text: `${meta.name} is connected.` });
      await onChange();
    } catch {
      setMessage({ type: 'error', text: 'Network error. Please try again.' });
    } finally {
      setBusy(null);
    }
  };

  const disconnect = async (slug: EspSlug) => {
    setBusy(slug);
    setMessage(null);
    try {
      const res = await fetch(`/api/esp/connections/${slug}`, { method: 'DELETE' });
      if (!res.ok) {
        setMessage({ type: 'error', text: `Could not disconnect ${ESP_META[slug].name}.` });
        return;
      }
      await onChange();
    } catch {
      setMessage({ type: 'error', text: 'Network error. Please try again.' });
    } finally {
      setBusy(null);
    }
  };

  const inputClass =
    'w-full px-3 py-2 rounded-lg bg-white/5 border border-white/10 text-white placeholder-white/30 focus:outline-none focus:ring-2 focus:ring-primary text-sm';

  return (
    <div className="space-y-3">
      {message && (
        <div
          className={`px-4 py-3 rounded-lg text-sm font-medium ${
            message.type === 'success'
              ? 'bg-brand-mint-bright/10 border border-brand-mint-bright/30 text-brand-mint'
              : 'bg-red-500/10 border border-red-500/30 text-red-400'
          }`}
        >
          {message.text}
        </div>
      )}

      {slugs.map(slug => {
        const meta = ESP_META[slug];
        const connection = connections.find(c => c.esp_slug === slug);
        const formOpen = openForm === slug && !connection;
        const extraFields = meta.extraFields ?? [];
        const canSave = apiKey.trim().length >= 8 && extraFields.every(f => (extra[f.key] ?? '').trim());

        return (
          <div key={slug} className="rounded-xl border border-white/10 bg-white/[0.03] p-4">
            <div className="flex items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="text-sm font-semibold text-white">{meta.name}</p>
                <p className={`text-xs mt-0.5 truncate ${connection ? 'text-brand-mint' : 'text-white/40'}`}>
                  {connection
                    ? `Connected${connection.account_name ? ` · ${connection.account_name}` : ''}`
                    : meta.authType === 'oauth'
                      ? 'Sign in with Mailchimp, no API key needed'
                      : 'Connect with an API key'}
                </p>
              </div>
              {connection ? (
                <button
                  onClick={() => disconnect(slug)}
                  disabled={busy === slug}
                  className="px-3 py-1.5 rounded-lg border border-white/15 text-white/60 text-xs font-medium hover:text-white hover:border-white/30 transition-all disabled:opacity-50 flex-shrink-0"
                >
                  {busy === slug ? 'Disconnecting…' : 'Disconnect'}
                </button>
              ) : meta.authType === 'oauth' ? (
                // Full page load: this is an API route that redirects to the ESP's sign-in screen.
                <a
                  href={`/api/esp/oauth/${slug}${oauthReturnTo ? `?next=${encodeURIComponent(oauthReturnTo)}` : ''}`}
                  className="px-3 py-1.5 rounded-lg bg-white/10 text-white text-xs font-semibold hover:bg-white/15 transition-all flex-shrink-0"
                >
                  Connect
                </a>
              ) : (
                <button
                  onClick={() => openConnectForm(slug)}
                  disabled={busy === slug}
                  className="px-3 py-1.5 rounded-lg bg-white/10 text-white text-xs font-semibold hover:bg-white/15 transition-all disabled:opacity-50 flex-shrink-0"
                >
                  {formOpen ? 'Close' : 'Connect'}
                </button>
              )}
            </div>

            {formOpen && (
              <div className="mt-4 space-y-3">
                <div>
                  <label className="block text-xs font-medium text-white/50 mb-1.5">API key</label>
                  <input
                    type="password"
                    autoComplete="off"
                    value={apiKey}
                    onChange={e => setApiKey(e.target.value)}
                    placeholder="Paste your API key"
                    className={inputClass}
                    disabled={busy === slug}
                  />
                  {meta.apiKeyHint && <p className="text-[11px] text-white/35 mt-1">{meta.apiKeyHint}</p>}
                </div>
                {extraFields.map(field => (
                  <div key={field.key}>
                    <label className="block text-xs font-medium text-white/50 mb-1.5">{field.label}</label>
                    <input
                      type="email"
                      value={extra[field.key] ?? ''}
                      onChange={e => setExtra(prev => ({ ...prev, [field.key]: e.target.value }))}
                      placeholder={field.placeholder}
                      className={inputClass}
                      disabled={busy === slug}
                    />
                  </div>
                ))}
                <button
                  onClick={() => connect(slug)}
                  disabled={!canSave || busy === slug}
                  className="w-full px-4 py-2 rounded-lg bg-gradient-to-r from-primary to-brand-mint text-on-primary font-semibold text-sm transition-all disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {busy === slug ? 'Checking key…' : `Save and connect ${meta.name}`}
                </button>
              </div>
            )}
          </div>
        );
      })}

      <p className="text-xs text-white/35">
        Keys are encrypted before they&apos;re stored. Need help finding yours?{' '}
        <a href="/blog/connect-esp-guide" target="_blank" rel="noopener" className="underline hover:text-white/70">
          Step-by-step guide
        </a>
      </p>
    </div>
  );
}
