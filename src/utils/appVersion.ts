import { useEffect, useState } from 'react';
import { App as CapacitorApp } from '@capacitor/app';
import { Capacitor } from '@capacitor/core';

export const BUILD_APP_VERSION: string =
  typeof __APP_VERSION__ === 'string' && __APP_VERSION__.trim()
    ? __APP_VERSION__.trim()
    : '0.0.0';

export function formatVersionLabel(version: string): string {
  const clean = String(version || BUILD_APP_VERSION).trim().replace(/^v+/i, '');
  return `v${clean || BUILD_APP_VERSION}`;
}

/**
 * Single source of truth for displayed app version:
 * - Defaults to package.json version injected at build time via Vite (`__APP_VERSION__`).
 * - On Android APKs, cross-checks `@capacitor/app` `App.getInfo().version` so the UI
 *   always reflects the installed APK's real version.
 */
export function useAppVersion(): string {
  const [version, setVersion] = useState(BUILD_APP_VERSION);

  useEffect(() => {
    if (Capacitor.getPlatform() !== 'android') return;
    let active = true;
    void CapacitorApp.getInfo()
      .then((info) => {
        const nativeVersion = String(info?.version || '').trim();
        if (active && nativeVersion) {
          setVersion(nativeVersion);
        }
      })
      .catch(() => {
        // Fallback silently to build-time package.json version
      });
    return () => {
      active = false;
    };
  }, []);

  return version;
}
