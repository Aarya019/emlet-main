'use client';

import { useEffect } from 'react';
import { usePathname } from 'next/navigation';
import { THEME_SWITCHING_ENABLED, applyTheme, pinnedThemeFor, readTheme } from '@/lib/theme';

/** Keeps each page's fixed theme on client-side navigation (e.g. light homepage -> dark dashboard). */
export default function RouteTheme() {
  const pathname = usePathname();
  useEffect(() => {
    if (THEME_SWITCHING_ENABLED || !pathname) return;
    const theme = pinnedThemeFor(pathname);
    if (readTheme() !== theme) applyTheme(theme, { persist: false });
  }, [pathname]);
  return null;
}
