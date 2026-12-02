'use client';

import { useCallback, useEffect, useState } from 'react';
import type { EspSlug } from '@/lib/esp/types';

export interface EspConnection {
  esp_slug: EspSlug;
  account_name: string | null;
  extra_metadata: Record<string, string> | null;
}

interface State {
  loading: boolean;
  /** False when this deployment has no ESP_ENCRYPTION_KEY or no esp_connections table: hide the feature. */
  available: boolean;
  mailchimpEnabled: boolean;
  connections: EspConnection[];
}

async function loadConnections(): Promise<State> {
  try {
    const res = await fetch('/api/esp/connections', { cache: 'no-store' });
    if (!res.ok) throw new Error(String(res.status));
    const data = await res.json();
    return {
      loading: false,
      available: !!data.available,
      mailchimpEnabled: !!data.mailchimpEnabled,
      connections: (data.connections ?? []) as EspConnection[],
    };
  } catch {
    return { loading: false, available: false, mailchimpEnabled: false, connections: [] };
  }
}

/** The signed-in user's connected email tools, from GET /api/esp/connections. */
export function useEspConnections() {
  const [state, setState] = useState<State>({ loading: true, available: false, mailchimpEnabled: false, connections: [] });

  const refresh = useCallback(async () => {
    setState(await loadConnections());
  }, []);

  useEffect(() => {
    let cancelled = false;
    loadConnections().then(next => {
      if (!cancelled) setState(next);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  return { ...state, refresh };
}
