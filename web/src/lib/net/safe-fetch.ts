import { lookup } from 'node:dns/promises';
import { isIP } from 'node:net';

// ── SSRF guard ──────────────────────────────────────────────────────────────
// websiteUrl (and every stylesheet URL discovered inside its own HTML) is
// attacker-controlled: a malicious site could point a <link rel=stylesheet>
// at http://169.254.169.254/... (cloud metadata) or an internal 10.x host and
// have our server dutifully fetch it. Resolve and validate the host before
// every fetch, and re-validate on each redirect hop instead of letting
// fetch() follow redirects blindly.

function isPrivateIPv4(ip: string): boolean {
  const parts = ip.split('.').map(Number);
  if (parts.length !== 4 || parts.some(n => Number.isNaN(n))) return true; // fail closed
  const [a, b] = parts;
  if (a === 10 || a === 127 || a === 0) return true;
  if (a === 169 && b === 254) return true; // link-local, incl. cloud metadata
  if (a === 172 && b >= 16 && b <= 31) return true;
  if (a === 192 && b === 168) return true;
  if (a === 100 && b >= 64 && b <= 127) return true; // CGNAT
  return false;
}

function isPrivateIPv6(ip: string): boolean {
  const lower = ip.toLowerCase();
  if (lower === '::1' || lower === '::') return true;
  if (lower.startsWith('fe80:') || lower.startsWith('fc') || lower.startsWith('fd')) return true;
  if (lower.startsWith('::ffff:')) {
    const v4 = lower.split(':').pop() ?? '';
    if (v4.includes('.')) return isPrivateIPv4(v4);
  }
  return false;
}

export async function assertPublicHttpUrl(rawUrl: string): Promise<URL> {
  let url: URL;
  try {
    url = new URL(rawUrl);
  } catch {
    throw new Error('Invalid URL');
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    throw new Error('Only http/https URLs are allowed');
  }

  const hostname = url.hostname.toLowerCase();
  if (hostname === 'localhost' || hostname.endsWith('.localhost') || hostname === '0.0.0.0') {
    throw new Error('URL host is not allowed');
  }

  const literalIpVersion = isIP(hostname);
  const addresses: string[] = [];
  if (literalIpVersion) {
    addresses.push(hostname);
  } else {
    try {
      const results = await lookup(hostname, { all: true });
      addresses.push(...results.map(r => r.address));
    } catch {
      throw new Error('Could not resolve host');
    }
  }

  for (const addr of addresses) {
    const blocked = isIP(addr) === 4 ? isPrivateIPv4(addr) : isPrivateIPv6(addr);
    if (blocked) throw new Error('URL resolves to a disallowed private address');
  }

  return url;
}

/** fetch() with SSRF validation on the initial URL and on every redirect hop, plus a timeout. */
export async function safeFetch(rawUrl: string, init: RequestInit = {}, timeoutMs = 8000, maxRedirects = 3): Promise<Response> {
  let currentUrl = rawUrl;
  for (let hop = 0; hop <= maxRedirects; hop++) {
    const url = await assertPublicHttpUrl(currentUrl);
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    let res: Response;
    try {
      res = await fetch(url.toString(), { ...init, signal: controller.signal, redirect: 'manual' });
    } finally {
      clearTimeout(timer);
    }
    if (res.status >= 300 && res.status < 400) {
      const location = res.headers.get('location');
      if (!location) return res;
      currentUrl = new URL(location, url).toString();
      continue;
    }
    return res;
  }
  throw new Error('Too many redirects');
}

