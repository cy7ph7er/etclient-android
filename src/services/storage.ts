import type {
  CacheEnvelope,
  Institute,
  PeriodTimingsConfig,
  SessionMeta,
  ThemeMode,
} from '../types/etlab';
import { DEFAULT_PERIOD_TIMINGS, normalizePeriodTimings } from '../utils/timetable';

const KEYS = {
  NOTICE_ACCEPTED: 'etclient_unofficial_notice_v1',
  THEME: 'etclient_theme_v1',
  APP_LOCK: 'etclient_app_lock_v1',
  HIDE_RECENTS: 'etclient_hide_recents_v1',
  PERIOD_TIMINGS: 'etclient_period_timings_v1',
  SELECTED_INSTITUTE: 'etclient_selected_institute_v1',
  INSTITUTES_CACHE: 'etclient_institutes_cache_v1',
  SESSION_META: 'etclient_session_meta_v1',
  CACHE_PREFIX: 'etclient_cache_v1:',
} as const;

function safeGet(key: string): string | null {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

function safeSet(key: string, value: string): void {
  try {
    window.localStorage.setItem(key, value);
  } catch {
    // Storage full or unavailable
  }
}

function safeRemove(key: string): void {
  try {
    window.localStorage.removeItem(key);
  } catch {
    // Ignore
  }
}

export const AppPrefs = {
  isNoticeAccepted(): boolean {
    return safeGet(KEYS.NOTICE_ACCEPTED) === 'true';
  },
  setNoticeAccepted(accepted: boolean): void {
    safeSet(KEYS.NOTICE_ACCEPTED, accepted ? 'true' : 'false');
  },
  getTheme(): ThemeMode {
    const val = safeGet(KEYS.THEME);
    return val === 'light' ? 'light' : 'dark';
  },
  setTheme(mode: ThemeMode): void {
    safeSet(KEYS.THEME, mode);
  },
  isAppLockEnabled(): boolean {
    return safeGet(KEYS.APP_LOCK) === 'true';
  },
  setAppLockEnabled(enabled: boolean): void {
    safeSet(KEYS.APP_LOCK, enabled ? 'true' : 'false');
  },
  isHideInRecentsEnabled(): boolean {
    return safeGet(KEYS.HIDE_RECENTS) === 'true';
  },
  setHideInRecentsEnabled(enabled: boolean): void {
    safeSet(KEYS.HIDE_RECENTS, enabled ? 'true' : 'false');
  },
  getPeriodTimings(): PeriodTimingsConfig {
    const raw = safeGet(KEYS.PERIOD_TIMINGS);
    if (!raw) return normalizePeriodTimings(DEFAULT_PERIOD_TIMINGS);
    try {
      return normalizePeriodTimings(JSON.parse(raw));
    } catch {
      return normalizePeriodTimings(DEFAULT_PERIOD_TIMINGS);
    }
  },
  setPeriodTimings(config: PeriodTimingsConfig): void {
    safeSet(KEYS.PERIOD_TIMINGS, JSON.stringify(normalizePeriodTimings(config)));
  },
  resetPeriodTimings(): PeriodTimingsConfig {
    safeRemove(KEYS.PERIOD_TIMINGS);
    return normalizePeriodTimings(DEFAULT_PERIOD_TIMINGS);
  },
  getSelectedInstitute(): Institute | null {
    const raw = safeGet(KEYS.SELECTED_INSTITUTE);
    if (!raw) return null;
    try {
      const parsed = JSON.parse(raw) as Institute;
      return parsed?.id && parsed?.name ? parsed : null;
    } catch {
      return null;
    }
  },
  setSelectedInstitute(institute: Institute | null): void {
    if (!institute) {
      safeRemove(KEYS.SELECTED_INSTITUTE);
      return;
    }
    safeSet(KEYS.SELECTED_INSTITUTE, JSON.stringify(institute));
  },
  getInstitutesCache(): CacheEnvelope<Institute[]> | null {
    const raw = safeGet(KEYS.INSTITUTES_CACHE);
    if (!raw) return null;
    try {
      const parsed = JSON.parse(raw) as CacheEnvelope<Institute[]>;
      if (!Array.isArray(parsed?.data)) return null;
      return parsed;
    } catch {
      return null;
    }
  },
  setInstitutesCache(institutes: Institute[]): void {
    const payload: CacheEnvelope<Institute[]> = {
      data: institutes,
      updatedAt: Date.now(),
    };
    safeSet(KEYS.INSTITUTES_CACHE, JSON.stringify(payload));
  },
  getSessionMeta(): SessionMeta | null {
    const raw = safeGet(KEYS.SESSION_META);
    if (!raw) return null;
    try {
      const parsed = JSON.parse(raw) as SessionMeta;
      return parsed?.instituteId && parsed?.username ? parsed : null;
    } catch {
      return null;
    }
  },
  setSessionMeta(meta: SessionMeta | null): void {
    if (!meta) {
      safeRemove(KEYS.SESSION_META);
      return;
    }
    safeSet(KEYS.SESSION_META, JSON.stringify(meta));
  },
};

export const DataCache = {
  get<T>(scope: string, key: string, maxAgeMs?: number): CacheEnvelope<T> | null {
    const raw = safeGet(`${KEYS.CACHE_PREFIX}${scope}:${key}`);
    if (!raw) return null;
    try {
      const parsed = JSON.parse(raw) as CacheEnvelope<T>;
      if (!parsed || typeof parsed.updatedAt !== 'number') return null;
      if (maxAgeMs !== undefined && Date.now() - parsed.updatedAt > maxAgeMs) {
        return null;
      }
      return parsed;
    } catch {
      return null;
    }
  },
  set<T>(scope: string, key: string, data: T): number {
    const updatedAt = Date.now();
    const env: CacheEnvelope<T> = { data, updatedAt };
    safeSet(`${KEYS.CACHE_PREFIX}${scope}:${key}`, JSON.stringify(env));
    return updatedAt;
  },
  clearAcademicCache(): void {
    try {
      const toRemove: string[] = [];
      for (let i = 0; i < window.localStorage.length; i++) {
        const k = window.localStorage.key(i);
        if (k && k.startsWith(KEYS.CACHE_PREFIX)) {
          toRemove.push(k);
        }
      }
      for (const k of toRemove) window.localStorage.removeItem(k);
    } catch {
      // Ignore
    }
  },
  clearForSignOut(): void {
    DataCache.clearAcademicCache();
    safeRemove(KEYS.SESSION_META);
  },
};
