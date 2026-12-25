import { Capacitor, registerPlugin } from '@capacitor/core';
import {
  NATIVE_BLOCKED_PAYMENT_HOSTS,
  PAYMENT_BLOCKED_MESSAGE,
  SURVEY_QUICKFILL_DISCLAIMER,
  isPaymentBlocked,
  validateEtlabHttpsUrl,
} from '../config/security';

export interface SecureVaultPlugin {
  setToken(options: { token: string }): Promise<void>;
  getToken(): Promise<{ token: string | null }>;
  clearToken(): Promise<void>;
  clearAllAppData(): Promise<void>;
}

export interface AppSecurityPlugin {
  canUseBiometric(): Promise<{ available: boolean; reason?: string }>;
  authenticateBiometric(options?: {
    title?: string;
    subtitle?: string;
    description?: string;
  }): Promise<{ authenticated: boolean; cancelled?: boolean; error?: string }>;
  setSecureScreen(options: { enabled: boolean }): Promise<{ enabled: boolean }>;
  setWindowBackground(options: { color: string }): Promise<void>;
  getWebViewInfo(): Promise<{ userAgent: string; chromeMajor: number }>;
  openExternalPortal(options: { url: string }): Promise<{ opened: boolean; blocked?: boolean }>;
}

export interface SurveyBridgeOptions {
  url: string;
  fallbackUrl?: string;
  title?: string;
  allowedHosts: string[];
  blockedPaymentHosts?: string[];
  theme: 'light' | 'dark';
  sessionDisclaimerDismissed: boolean;
  quickFillDisclaimer: string;
  paymentBlockedMessage: string;
  teacherQueue?: Array<{ id: string; name: string; subject?: string; url?: string }>;
}

export interface SurveyBridgeResult {
  closed: boolean;
  completedCount: number;
  blockedPaymentAttempt: boolean;
  disclaimerDismissedForSession: boolean;
}

export interface SurveyBridgePlugin {
  openSurvey(options: SurveyBridgeOptions): Promise<SurveyBridgeResult>;
  clearWebViewData(): Promise<void>;
}

const NativeSecureVault = registerPlugin<SecureVaultPlugin>('SecureVault');
const NativeAppSecurity = registerPlugin<AppSecurityPlugin>('AppSecurity');
const NativeSurveyBridge = registerPlugin<SurveyBridgePlugin>('SurveyBridge');

const isNativeAndroid = () => Capacitor.getPlatform() === 'android';

// Web-preview fallback uses sessionStorage only (never stores raw password anywhere; wiped on tab close).
const WEB_TOKEN_KEY = 'etclient_web_session_ephemeral';

export const SecureVault = {
  async setToken(token: string): Promise<void> {
    if (isNativeAndroid()) {
      await NativeSecureVault.setToken({ token });
      return;
    }
    try {
      sessionStorage.setItem(WEB_TOKEN_KEY, token);
    } catch {
      // Ignore storage errors in restricted web previews
    }
  },
  async getToken(): Promise<string | null> {
    if (isNativeAndroid()) {
      const res = await NativeSecureVault.getToken();
      return res?.token || null;
    }
    try {
      return sessionStorage.getItem(WEB_TOKEN_KEY);
    } catch {
      return null;
    }
  },
  async clearToken(): Promise<void> {
    if (isNativeAndroid()) {
      await NativeSecureVault.clearToken();
      return;
    }
    try {
      sessionStorage.removeItem(WEB_TOKEN_KEY);
    } catch {
      // Ignore
    }
  },
  async clearAllAppData(): Promise<void> {
    if (isNativeAndroid()) {
      await NativeSecureVault.clearAllAppData();
      return;
    }
    try {
      sessionStorage.removeItem(WEB_TOKEN_KEY);
    } catch {
      // Ignore
    }
  },
};

export const AppSecurity = {
  async canUseBiometric(): Promise<{ available: boolean; reason?: string }> {
    if (!isNativeAndroid()) {
      return { available: false, reason: 'Biometric prompt is available on Android devices.' };
    }
    try {
      return await NativeAppSecurity.canUseBiometric();
    } catch (err) {
      return { available: false, reason: String(err) };
    }
  },
  async authenticateBiometric(
    title = 'Unlock Unofficial EtLab',
    subtitle = 'Verify your identity to access your local session'
  ): Promise<{ authenticated: boolean; cancelled?: boolean; error?: string }> {
    if (!isNativeAndroid()) {
      return { authenticated: true };
    }
    try {
      return await NativeAppSecurity.authenticateBiometric({
        title,
        subtitle,
        description: 'Protected with Android BiometricPrompt & device credential fallback.',
      });
    } catch (err) {
      return { authenticated: false, error: err instanceof Error ? err.message : String(err) };
    }
  },
  async setSecureScreen(enabled: boolean): Promise<boolean> {
    if (!isNativeAndroid()) return enabled;
    try {
      const res = await NativeAppSecurity.setSecureScreen({ enabled });
      return Boolean(res?.enabled);
    } catch {
      return false;
    }
  },
  async setWindowBackground(color: string): Promise<void> {
    if (!isNativeAndroid()) return;
    try {
      await NativeAppSecurity.setWindowBackground({ color });
    } catch {
      // Ignore
    }
  },
  async openSafeExternalUrl(
    url: string,
    extraDomains: string[] = []
  ): Promise<{ opened: boolean; blockedPayment?: boolean; error?: string }> {
    if (isPaymentBlocked(url)) {
      return { opened: false, blockedPayment: true };
    }
    const validation = validateEtlabHttpsUrl(url, extraDomains);
    if (!validation.ok || !validation.normalized) {
      if (validation.reason === 'payment_blocked') {
        return { opened: false, blockedPayment: true };
      }
      return { opened: false, error: 'Blocked non-HTTPS or unauthorized external link.' };
    }
    if (isNativeAndroid()) {
      try {
        const res = await NativeAppSecurity.openExternalPortal({ url: validation.normalized });
        if (res.blocked) return { opened: false, blockedPayment: true };
        return { opened: Boolean(res.opened) };
      } catch (err) {
        return { opened: false, error: String(err) };
      }
    }
    window.open(validation.normalized, '_blank', 'noopener,noreferrer');
    return { opened: true };
  },
};

export const SurveyBridge = {
  async openSurvey(options: {
    url: string;
    fallbackUrl?: string;
    title?: string;
    allowedHosts: string[];
    theme: 'light' | 'dark';
    sessionDisclaimerDismissed: boolean;
    teacherQueue?: Array<{ id: string; name: string; subject?: string; url?: string }>;
  }): Promise<SurveyBridgeResult> {
    if (isPaymentBlocked(options.url)) {
      return {
        closed: true,
        completedCount: 0,
        blockedPaymentAttempt: true,
        disclaimerDismissedForSession: options.sessionDisclaimerDismissed,
      };
    }
    if (!isNativeAndroid()) {
      throw new Error('NATIVE_WEBVIEW_REQUIRED');
    }
    return NativeSurveyBridge.openSurvey({
      ...options,
      blockedPaymentHosts: NATIVE_BLOCKED_PAYMENT_HOSTS,
      quickFillDisclaimer: SURVEY_QUICKFILL_DISCLAIMER,
      paymentBlockedMessage: PAYMENT_BLOCKED_MESSAGE,
    });
  },
  async clearWebViewData(): Promise<void> {
    if (!isNativeAndroid()) return;
    try {
      await NativeSurveyBridge.clearWebViewData();
    } catch {
      // Ignore
    }
  },
};
