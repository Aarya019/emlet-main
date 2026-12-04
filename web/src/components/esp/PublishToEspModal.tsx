'use client';

import { useEffect, useState } from 'react';
import { ESP_META } from '@/lib/esp/meta';
import type { EspList, EspSlug, PushResult } from '@/lib/esp/types';
import { clipLevel, formatKb } from '@/lib/email/gmail-clip';
import EspIntegrations from './EspIntegrations';
import type { EspConnection } from './useEspConnections';

type PushType = 'template' | 'campaign_draft';

interface Props {
  emailId: string;
  connections: EspConnection[];
  mailchimpEnabled: boolean;
  refreshConnections: () => void | Promise<void>;
  /** Saves unsaved edits first — the push sends the last-saved HTML. Resolves false if the save failed. */
  ensureSaved: () => Promise<boolean>;
  onClose: () => void;
}

/**
 * Editor modal: push the current email into a connected email tool (Mailchimp, Klaviyo, Brevo, MailerLite)
 * as a reusable template or a campaign draft, via POST /api/esp/push. Nothing is sent to anyone: the
 * user reviews and sends from their own ESP.
 */
export default function PublishToEspModal({
  emailId,
  connections,
  mailchimpEnabled,
  refreshConnections,
  ensureSaved,
  onClose,
}: Props) {
  const [selectedSlug, setSelectedSlug] = useState<EspSlug | null>(connections[0]?.esp_slug ?? null);
  const [managing, setManaging] = useState(connections.length === 0);
  const [pushType, setPushType] = useState<PushType>('template');
  const [listsState, setListsState] = useState<{ key: string; lists: EspList[]; error: string | null } | null>(null);
  const [listId, setListId] = useState('');
  const [fromName, setFromName] = useState('');
  /** null = use the sender stored with the connection (Brevo, MailerLite) */
  const [fromEmailInput, setFromEmailInput] = useState<string | null>(null);
  const [pushing, setPushing] = useState(false);
  const [result, setResult] = useState<{ ok: true; push: PushResult; sizeBytes?: number } | { ok: false; message: string } | null>(null);

  // Keep the selection valid as connections change (first connect, disconnect).
  const espSlug = connections.some(c => c.esp_slug === selectedSlug) ? selectedSlug : (connections[0]?.esp_slug ?? null);
  const showManage = managing || connections.length === 0;
  const connection = connections.find(c => c.esp_slug === espSlug) ?? null;
  const espName = espSlug ? ESP_META[espSlug].name : '';
  const fromEmail = fromEmailInput ?? connection?.extra_metadata?.sender_email ?? '';

  const selectEsp = (slug: EspSlug) => {
    setSelectedSlug(slug);
    setFromEmailInput(null);
    setListId('');
    setResult(null);
  };
  const selectPushType = (type: PushType) => {
    setPushType(type);
    setListId('');
    setResult(null);
  };

  // Audience lists, only needed for campaign drafts. Loading = no result yet for this ESP.
  const listsKey = espSlug && pushType === 'campaign_draft' ? espSlug : null;
  const lists = listsState && listsState.key === listsKey ? listsState.lists : null;
  const listsError = listsState && listsState.key === listsKey ? listsState.error : null;
  useEffect(() => {
    if (!listsKey) return;
    let cancelled = false;
    const done = (lists: EspList[], error: string | null) => {
      if (!cancelled) setListsState({ key: listsKey, lists, error });
    };
    fetch(`/api/esp/lists/${listsKey}`, { cache: 'no-store' })
      .then(async res => {
        const data = await res.json().catch(() => ({}));
        if (!res.ok) done([], data.error || 'Could not load your lists.');
        else done((data.lists ?? []) as EspList[], null);
      })
      .catch(() => done([], 'Could not load your lists.'));
    return () => {
      cancelled = true;
    };
  }, [listsKey]);

  // Klaviyo won't create a campaign without an audience, and Mailchimp/Klaviyo need a sender address for one.
  const needsList = pushType === 'campaign_draft' && espSlug === 'klaviyo';
  const needsFromEmail = pushType === 'campaign_draft';
  const canPush =
    !!espSlug &&
    !pushing &&
    (!needsList || !!listId) &&
    (!needsFromEmail || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(fromEmail.trim()));

  const handlePush = async () => {
    if (!espSlug || !canPush) return;
    setPushing(true);
    setResult(null);
    try {
      const saved = await ensureSaved();
      if (!saved) {
        setResult({ ok: false, message: 'Could not save your changes before publishing. Please try again.' });
        return;
      }
      const res = await fetch('/api/esp/push', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          emailGenerationId: emailId,
          espSlug,
          pushType,
          // Leave out blanks so each ESP falls back to its own defaults.
          ...(pushType === 'campaign_draft' && listId ? { listId } : {}),
          ...(fromName.trim() ? { fromName: fromName.trim() } : {}),
          ...(fromEmail.trim() ? { fromEmail: fromEmail.trim() } : {}),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setResult({ ok: false, message: data.error || `Could not push to ${espName}.` });
      } else {
        setResult({ ok: true, push: data.result as PushResult, sizeBytes: typeof data.sizeBytes === 'number' ? data.sizeBytes : undefined });
      }
    } catch {
      setResult({ ok: false, message: 'Network error. Please try again.' });
    } finally {
      setPushing(false);
    }
  };

  const inputClass =
    'w-full px-3 py-2 rounded-lg bg-white/5 border border-white/10 text-white placeholder-white/30 focus:outline-none focus:ring-2 focus:ring-primary text-sm';

  return (
    <>
      <div
        className="absolute inset-0 bg-pure-black/70 backdrop-blur-sm z-10 animate-in fade-in duration-200"
        onClick={() => { if (!pushing) onClose(); }}
      />
      <div className="absolute inset-0 z-20 flex items-center justify-center p-6 animate-in fade-in zoom-in-95 duration-200">
        <div className="w-full max-w-md max-h-[calc(100vh-120px)] overflow-y-auto bg-surface border border-white/10 rounded-2xl p-6 shadow-2xl">
          <div className="flex items-center justify-between mb-5">
            <h3 className="text-lg font-bold text-white flex items-center gap-2">
              <div className="w-8 h-8 rounded-full bg-primary flex items-center justify-center flex-shrink-0">
                <svg className="w-4 h-4 text-black" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-8l-4-4m0 0L8 8m4-4v12" />
                </svg>
              </div>
              Publish to your email tool
            </h3>
            <button onClick={onClose} disabled={pushing} className="text-white/40 hover:text-white transition-colors">
              <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>
          </div>

          {showManage ? (
            <>
              <p className="text-sm text-white/60 mb-4">
                Connect Mailchimp, Klaviyo, Brevo or MailerLite once, then push any email into it as a template or a
                campaign draft. Nothing is sent until you send it from there.
              </p>
              <EspIntegrations
                connections={connections}
                mailchimpEnabled={mailchimpEnabled}
                onChange={refreshConnections}
                oauthReturnTo={`/dashboard/email/${emailId}`}
              />
              {connections.length > 0 && (
                <button
                  onClick={() => setManaging(false)}
                  className="mt-4 w-full px-4 py-2.5 rounded-lg bg-primary text-on-primary font-semibold text-sm transition-all"
                >
                  Continue to publish
                </button>
              )}
            </>
          ) : (
            <div className="space-y-4">
              {result && (
                <div
                  className={`px-4 py-3 rounded-lg text-sm font-medium ${
                    result.ok
                      ? 'bg-brand-mint-bright/10 border border-brand-mint-bright/30 text-brand-mint'
                      : 'bg-red-500/10 border border-red-500/30 text-red-400'
                  }`}
                >
                  {result.ok ? (
                    <>
                      Created &ldquo;{result.push.name}&rdquo; in {espName}.{' '}
                      {result.push.url && (
                        <a href={result.push.url} target="_blank" rel="noopener noreferrer" className="underline font-semibold hover:text-white">
                          Open in {espName} →
                        </a>
                      )}
                    </>
                  ) : (
                    result.message
                  )}
                </div>
              )}
              {result?.ok && result.sizeBytes != null && clipLevel(result.sizeBytes) === 'over' && (
                <div role="alert" className="px-4 py-3 rounded-lg text-sm bg-amber-500/10 border border-amber-500/30 text-amber-300">
                  This email is about {formatKb(result.sizeBytes)}, over Gmail&rsquo;s 102 KB limit, so Gmail will cut off the end
                  (often the footer and unsubscribe link). Remove a block or two and publish again before you send it.
                </div>
              )}

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="block text-xs font-medium text-white/50">Email tool</label>
                  <button onClick={() => setManaging(true)} className="text-xs text-primary hover:text-primary/80">
                    Manage connections
                  </button>
                </div>
                <div className="flex flex-wrap gap-2">
                  {connections.map(c => (
                    <button
                      key={c.esp_slug}
                      onClick={() => selectEsp(c.esp_slug)}
                      disabled={pushing}
                      className={`px-3 py-1.5 rounded-lg text-sm font-medium border transition-all ${
                        espSlug === c.esp_slug
                          ? 'border-primary bg-primary/10 text-white'
                          : 'border-white/10 text-white/60 hover:text-white hover:border-white/30'
                      }`}
                    >
                      {ESP_META[c.esp_slug].name}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-white/50 mb-1.5">Push as</label>
                <div className="grid grid-cols-2 gap-2">
                  {([
                    { value: 'template', label: 'Template', desc: 'Saved to your template library' },
                    { value: 'campaign_draft', label: 'Campaign draft', desc: 'Subject and sender filled in' },
                  ] as const).map(opt => (
                    <button
                      key={opt.value}
                      onClick={() => selectPushType(opt.value)}
                      disabled={pushing}
                      className={`text-left px-3 py-2 rounded-lg border transition-all ${
                        pushType === opt.value ? 'border-primary bg-primary/10' : 'border-white/10 hover:border-white/30'
                      }`}
                    >
                      <p className="text-sm font-semibold text-white">{opt.label}</p>
                      <p className="text-[11px] text-white/40 mt-0.5">{opt.desc}</p>
                    </button>
                  ))}
                </div>
                {espSlug === 'mailerlite' && pushType === 'template' && (
                  <p className="text-[11px] text-white/40 mt-1.5">
                    MailerLite has no separate templates, so this creates a campaign draft you can save as a template there.
                  </p>
                )}
              </div>

              {pushType === 'campaign_draft' && (
                <>
                  <div>
                    <label className="block text-xs font-medium text-white/50 mb-1.5">
                      Audience list{needsList ? '' : ' (optional)'}
                    </label>
                    <select
                      value={listId}
                      onChange={e => setListId(e.target.value)}
                      disabled={pushing || lists === null}
                      className={inputClass}
                    >
                      <option value="">{lists === null ? 'Loading lists…' : needsList ? 'Choose a list' : 'No list yet'}</option>
                      {(lists ?? []).map(l => (
                        <option key={l.id} value={l.id}>
                          {l.name}
                          {typeof l.memberCount === 'number' ? ` (${l.memberCount.toLocaleString()})` : ''}
                        </option>
                      ))}
                    </select>
                    {listsError && <p className="text-[11px] text-red-400 mt-1">{listsError}</p>}
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block text-xs font-medium text-white/50 mb-1.5">From name</label>
                      <input value={fromName} onChange={e => setFromName(e.target.value)} placeholder="Your brand" className={inputClass} disabled={pushing} />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-white/50 mb-1.5">From email</label>
                      <input
                        type="email"
                        value={fromEmail}
                        onChange={e => setFromEmailInput(e.target.value)}
                        placeholder="you@yourdomain.com"
                        className={inputClass}
                        disabled={pushing}
                      />
                    </div>
                  </div>
                  <p className="text-[11px] text-white/40">The from email has to be a verified sender in {espName}.</p>
                </>
              )}

              <div className="flex gap-3 pt-1">
                <button
                  onClick={onClose}
                  disabled={pushing}
                  className="flex-1 px-4 py-2.5 rounded-lg border border-white/10 text-white/60 hover:text-white hover:border-white/30 transition-all text-sm font-medium"
                >
                  {result?.ok ? 'Done' : 'Cancel'}
                </button>
                <button
                  onClick={handlePush}
                  disabled={!canPush}
                  className="flex-1 px-4 py-2.5 rounded-lg bg-primary text-on-primary font-semibold text-sm hover:shadow-lg hover:shadow-primary-bright/30 transition-all disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {pushing ? 'Publishing…' : `Push to ${espName}`}
                </button>
              </div>
              <p className="text-[11px] text-white/35 text-center">Nothing is sent to your subscribers. You review and send it from {espName}.</p>
            </div>
          )}
        </div>
      </div>
    </>
  );
}
