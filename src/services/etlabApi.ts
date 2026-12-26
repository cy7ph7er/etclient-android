import { Capacitor, CapacitorHttp } from '@capacitor/core';
import {
  OFFICIAL_API_BASE,
  OFFICIAL_INSTITUTES_META_URL,
  PAYMENT_BLOCKED_MESSAGE,
  isPaymentBlocked,
  resolveInstituteApiOrigin,
  validateEtlabHttpsUrl,
} from '../config/security';
import { AppPrefs, DataCache } from './storage';
import { SecureVault } from '../native/plugins';
import type {
  ActivityPointsData,
  AssignmentItem,
  AttendanceDayRecord,
  CircularItem,
  DayTimetable,
  DutyLeaveData,
  DutyLeaveItem,
  EvaluationsData,
  FeeLineItem,
  FeeReceiptItem,
  FeesData,
  HallTicketItem,
  Institute,
  InternalMarkItem,
  NoticeItem,
  RequestRecord,
  SemesterOption,
  SeriesExamItem,
  SplitCourseComponent,
  StudentProfile,
  StudyMaterialItem,
  SubjectAttendance,
  SurveyItem,
  TeacherItem,
  TimetablePeriod,
  UniversityResultsData,
} from '../types/etlab';
import { calculateAttendancePercent } from '../utils/attendance';
import { cleanTimeLabel, formatYearMonth } from '../utils/timetable';

export class PaymentBlockedError extends Error {
  constructor() {
    super(PAYMENT_BLOCKED_MESSAGE);
    this.name = 'PaymentBlockedError';
  }
}

export class SessionExpiredError extends Error {
  constructor() {
    super('Your session expired. Please sign in again.');
    this.name = 'SessionExpiredError';
  }
}

export class UnsupportedModuleError extends Error {
  constructor(message = 'This module is not enabled for your college.') {
    super(message);
    this.name = 'UnsupportedModuleError';
  }
}

interface HttpResult {
  status: number;
  data: unknown;
  headers: Record<string, string>;
}

const isNative = () => Capacitor.getPlatform() === 'android';

function normalizeHeaders(raw: Record<string, unknown> | Headers | undefined): Record<string, string> {
  const out: Record<string, string> = {};
  if (!raw) return out;
  if (typeof Headers !== 'undefined' && raw instanceof Headers) {
    raw.forEach((v, k) => {
      out[k.toLowerCase()] = v;
    });
    return out;
  }
  for (const [k, v] of Object.entries(raw)) {
    out[k.toLowerCase()] = String(v ?? '');
  }
  return out;
}

function decodeJwtClaims(token: string): { id: number; iat: number; exp: number } | null {
  try {
    const part = (token.split('.')[1] || '').replace(/-/g, '+').replace(/_/g, '/');
    if (!part) return null;
    const padded = part.padEnd(Math.ceil(part.length / 4) * 4, '=');
    const json = JSON.parse(atob(padded)) as Record<string, unknown>;
    const id = Number(json.id);
    const iat = Number(json.iat);
    const exp = Number(json.exp);
    if (![id, iat, exp].every(Number.isFinite)) return null;
    return { id, iat, exp };
  } catch {
    return null;
  }
}

function shouldRotateToken(candidate: string, current: string): boolean {
  if (!candidate || !current || candidate === current) return false;
  const next = decodeJwtClaims(candidate);
  if (!next || next.exp * 1000 <= Date.now()) return false;
  const prev = decodeJwtClaims(current);
  return !prev || (next.id === prev.id && next.iat > prev.iat);
}

function toNum(v: unknown, fallback = 0): number {
  const n = Number(v);
  return Number.isFinite(n) ? n : fallback;
}

function toNullableNum(v: unknown): number | null {
  if (v === null || v === undefined || v === '') return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

function toStr(v: unknown): string {
  return typeof v === 'string' ? v.trim() : v === null || v === undefined ? '' : String(v).trim();
}

function asArray(val: unknown): Record<string, unknown>[] {
  return Array.isArray(val)
    ? (val.filter((item) => item && typeof item === 'object') as Record<string, unknown>[])
    : [];
}

function asRecord(val: unknown): Record<string, unknown> {
  return val && typeof val === 'object' && !Array.isArray(val) ? (val as Record<string, unknown>) : {};
}

function isUnsupportedStatus(status: number): boolean {
  return status === 404 || status === 405 || status === 501;
}

function isOutage(status: number, headers: Record<string, string>): boolean {
  if (status === 502 || status === 503 || status === 504) return true;
  if (status >= 520 && status <= 530) return true;
  const ct = headers['content-type'] || '';
  return status >= 500 && ct.includes('text/html');
}

function extractApiError(data: unknown, status: number): string {
  const rec = asRecord(data);
  const msg = toStr(rec.error) || toStr(rec.message) || toStr(rec.detail);
  if (msg) return msg;
  return `Server returned HTTP ${status}`;
}

function parseJsonIfString(val: unknown): unknown {
  if (typeof val !== 'string') return val;
  const trimmed = val.trim();
  if (!trimmed || (trimmed[0] !== '{' && trimmed[0] !== '[')) return val;
  try {
    return JSON.parse(trimmed) as unknown;
  } catch {
    return val;
  }
}

export class EtlabApiClient {
  private token: string | null = null;
  private instituteId = '';
  private apiBase = OFFICIAL_API_BASE;
  private extraDomains: string[] = [];
  private onSessionExpired: (() => void) | null = null;
  private onPaymentBlocked: (() => void) | null = null;

  configure(opts: {
    token: string | null;
    instituteId: string;
    apiOrigin?: string;
    extraDomains?: string[];
    onSessionExpired?: () => void;
    onPaymentBlocked?: () => void;
  }): void {
    this.token = opts.token;
    this.instituteId = opts.instituteId.trim();
    this.extraDomains = opts.extraDomains || [];
    const safeOrigin = opts.apiOrigin && validateEtlabHttpsUrl(opts.apiOrigin, this.extraDomains).ok
      ? new URL(opts.apiOrigin).origin
      : 'https://api2.students.etlab.app';
    this.apiBase = `${safeOrigin}/api/v1`;
    this.onSessionExpired = opts.onSessionExpired || null;
    this.onPaymentBlocked = opts.onPaymentBlocked || null;
  }

  clearSession(): void {
    this.token = null;
  }

  getApiBase(): string {
    return this.apiBase;
  }

  private cacheScope(): string {
    return `${this.instituteId || 'anon'}`;
  }

  private async rawRequest(
    url: string,
    method: 'GET' | 'POST',
    options?: {
      headers?: Record<string, string>;
      body?: Record<string, unknown>;
      skipAuth?: boolean;
      timeoutMs?: number;
    }
  ): Promise<HttpResult> {
    if (isPaymentBlocked(url)) {
      this.onPaymentBlocked?.();
      throw new PaymentBlockedError();
    }
    const validation = validateEtlabHttpsUrl(url, this.extraDomains);
    if (!validation.ok || !validation.normalized) {
      if (validation.reason === 'payment_blocked') {
        this.onPaymentBlocked?.();
        throw new PaymentBlockedError();
      }
      throw new Error('Blocked unauthorized or non-HTTPS endpoint.');
    }

    const headers: Record<string, string> = {
      Accept: 'application/json',
      ...(options?.headers || {}),
    };
    if (this.instituteId && !headers['X-Institute-ID']) {
      headers['X-Institute-ID'] = this.instituteId;
    }
    if (!options?.skipAuth && this.token) {
      headers.Authorization = `Bearer ${this.token}`;
    }
    if (isNative()) {
      headers['X-Etlab-App'] = 'android';
    }
    if (method === 'POST' && !headers['Content-Type']) {
      headers['Content-Type'] = 'application/json';
    }

    let result: HttpResult;
    if (isNative()) {
      const response = await CapacitorHttp.request({
        url: validation.normalized,
        method,
        headers,
        data: options?.body,
        connectTimeout: options?.timeoutMs ?? 20000,
        readTimeout: options?.timeoutMs ?? 20000,
        responseType: 'json',
      });
      result = {
        status: response.status,
        data: parseJsonIfString(response.data),
        headers: normalizeHeaders(response.headers),
      };
    } else {
      const controller = new AbortController();
      const timer = window.setTimeout(() => controller.abort(), options?.timeoutMs ?? 20000);
      try {
        // Only in local `vite dev` web preview: route validated official HTTPS URLs
        // through the local dev server forwarder so browser CORS doesn't block requests.
        // Production builds & Android APKs always connect directly over HTTPS.
        let fetchUrl = validation.normalized;
        if (import.meta.env.DEV) {
          if (fetchUrl.startsWith('https://api2.students.etlab.app/')) {
            fetchUrl = fetchUrl.replace('https://api2.students.etlab.app', '/__dev_etlab_api');
          } else if (fetchUrl.startsWith('https://students.etlab.app/')) {
            fetchUrl = fetchUrl.replace('https://students.etlab.app', '/__dev_etlab_portal');
          }
        }
        const res = await fetch(fetchUrl, {
          method,
          headers,
          body: method === 'POST' ? JSON.stringify(options?.body ?? {}) : undefined,
          credentials: 'omit',
          cache: 'no-store',
          signal: controller.signal,
        });
        const ct = res.headers.get('content-type') || '';
        const data = ct.includes('application/json')
          ? await res.json().catch(() => null)
          : await res.text().catch(() => '');
        result = {
          status: res.status,
          data,
          headers: normalizeHeaders(res.headers),
        };
      } finally {
        window.clearTimeout(timer);
      }
    }

    const rotated = result.headers['x-session-token'];
    if (rotated && this.token && shouldRotateToken(rotated, this.token)) {
      this.token = rotated;
      await SecureVault.setToken(rotated).catch(() => {});
    }

    return result;
  }

  private async requestJson(
    path: string,
    method: 'GET' | 'POST' = 'GET',
    params?: Record<string, string | number | undefined>,
    body?: Record<string, unknown>,
    skipAuth = false,
    allowSessionExpire = false
  ): Promise<unknown> {
    if (isPaymentBlocked(path)) {
      this.onPaymentBlocked?.();
      throw new PaymentBlockedError();
    }
    const url = new URL(`${this.apiBase}${path.startsWith('/') ? path : `/${path}`}`);
    if (params) {
      for (const [k, v] of Object.entries(params)) {
        if (v !== undefined && v !== null && v !== '') {
          url.searchParams.set(k, String(v));
        }
      }
    }
    const res = await this.rawRequest(url.toString(), method, { body, skipAuth });
    if (res.status === 401 && !skipAuth) {
      // Only core identity endpoints (/profile) should terminate the whole session on 401.
      // College-restricted secondary modules returning 401/403 should simply hide cleanly.
      if (allowSessionExpire) {
        this.onSessionExpired?.();
        throw new SessionExpiredError();
      }
      throw new UnsupportedModuleError();
    }
    if (isUnsupportedStatus(res.status) || res.status === 403) {
      throw new UnsupportedModuleError();
    }
    if (isOutage(res.status, res.headers)) {
      throw new Error(`EtLab servers are temporarily unavailable (HTTP ${res.status}).`);
    }
    if (res.status < 200 || res.status >= 300) {
      throw new Error(extractApiError(res.data, res.status));
    }
    return res.data;
  }

  /**
   * Fetches the live college directory from EtLab's official endpoint
   * (`https://api2.students.etlab.app/api/v1/institutes`), enriches domain metadata
   * from `https://students.etlab.app/institutes.json`, and caches locally.
   */
  async fetchInstitutes(forceRefresh = false): Promise<{
    institutes: Institute[];
    fromCache: boolean;
    updatedAt: number;
  }> {
    const cached = AppPrefs.getInstitutesCache();
    if (!forceRefresh && cached && cached.data.length > 0 && Date.now() - cached.updatedAt < 24 * 60 * 60 * 1000) {
      return { institutes: cached.data, fromCache: true, updatedAt: cached.updatedAt };
    }

    try {
      const [listRes, metaRes] = await Promise.all([
        this.rawRequest(`${OFFICIAL_API_BASE}/institutes`, 'GET', { skipAuth: true, timeoutMs: 12000 }),
        this.rawRequest(OFFICIAL_INSTITUTES_META_URL, 'GET', { skipAuth: true, timeoutMs: 8000 }).catch(
          () => null
        ),
      ]);

      const metaMap = new Map<string, Partial<Institute>>();
      if (metaRes && metaRes.status >= 200 && metaRes.status < 300 && Array.isArray(metaRes.data)) {
        for (const item of asArray(metaRes.data)) {
          const id = toStr(item.id).toLowerCase();
          if (!id) continue;
          metaMap.set(id, {
            shortName: toStr(item.shortName || item.short_name) || undefined,
            apiBaseUrl: toStr(item.apiBaseUrl || item.api_base_url) || undefined,
            domains: Array.isArray(item.domains)
              ? item.domains.map((d) => toStr(d)).filter(Boolean)
              : [],
            keywords: Array.isArray(item.keywords)
              ? item.keywords.map((k) => toStr(k)).filter(Boolean)
              : [],
          });
        }
      }

      if (listRes.status >= 200 && listRes.status < 300 && Array.isArray(listRes.data)) {
        const list: Institute[] = asArray(listRes.data)
          .reduce<Institute[]>((acc, item) => {
            const id = toStr(item.id || item.slug);
            const name = toStr(item.name);
            if (!id || !name) return acc;
            const meta = metaMap.get(id.toLowerCase());
            const entry: Institute = {
              id,
              name,
              shortName: toStr(item.shortName || item.short_name) || meta?.shortName,
              apiBaseUrl: toStr(item.apiBaseUrl || item.api_base_url) || meta?.apiBaseUrl || '',
              domains: Array.isArray(item.domains)
                ? item.domains.map((d) => toStr(d)).filter(Boolean)
                : meta?.domains || [],
              keywords: Array.isArray(item.keywords)
                ? item.keywords.map((k) => toStr(k)).filter(Boolean)
                : meta?.keywords || [],
            };
            acc.push(entry);
            return acc;
          }, [])
          .sort((a, b) => a.name.localeCompare(b.name));

        if (list.length > 0) {
          AppPrefs.setInstitutesCache(list);
          return { institutes: list, fromCache: false, updatedAt: Date.now() };
        }
      }
      throw new Error('Could not parse the college directory.');
    } catch (err) {
      if (cached && cached.data.length > 0) {
        return { institutes: cached.data, fromCache: true, updatedAt: cached.updatedAt };
      }
      throw err;
    }
  }

  /** Verifies tenant health before sending credentials, strictly over HTTPS. */
  async checkTenantHealth(institute: Institute): Promise<boolean> {
    const origin = resolveInstituteApiOrigin(institute);
    const check = validateEtlabHttpsUrl(`${origin}/api/v1/runtime/tenant/health`, institute.domains);
    if (!check.ok || !check.normalized) return false;
    try {
      const res = await this.rawRequest(check.normalized, 'GET', {
        skipAuth: true,
        timeoutMs: 8000,
        headers: { 'X-Institute-ID': institute.id },
      });
      return res.status >= 200 && res.status < 300;
    } catch {
      return true; // Allow login attempt if health check times out on weak Wi-Fi
    }
  }

  async login(
    institute: Institute,
    username: string,
    password: string
  ): Promise<{
    token: string;
    studentName?: string;
    studentPhoto?: string;
    apiOrigin: string;
  }> {
    const apiOrigin = resolveInstituteApiOrigin(institute);
    const endpoint = `${apiOrigin}/api/v1/login`;
    const validation = validateEtlabHttpsUrl(endpoint, institute.domains);
    if (!validation.ok || !validation.normalized) {
      throw new Error('Selected college backend failed HTTPS EtLab domain verification.');
    }

    this.instituteId = institute.id;
    this.extraDomains = institute.domains || [];
    this.apiBase = `${apiOrigin}/api/v1`;

    const res = await this.rawRequest(validation.normalized, 'POST', {
      skipAuth: true,
      timeoutMs: 25000,
      headers: {
        'X-Institute-ID': institute.id,
        'Content-Type': 'application/json',
      },
      body: {
        username: username.trim(),
        password,
        institute_id: institute.id,
      },
    });

    const data = asRecord(res.data);
    if (res.status < 200 || res.status >= 300) {
      throw new Error(extractApiError(data, res.status));
    }
    const token = toStr(data.token || data.access_token);
    const okFlag = data.login === true || Boolean(token);
    if (!okFlag || !token) {
      throw new Error(toStr(data.error) || toStr(data.message) || 'Invalid User ID or Password.');
    }

    const student = asRecord(data.student);
    const studentName = toStr(data.name || student.name || username);
    const studentPhoto = toStr(data.photo || data.image || data.student_photo || student.photo || student.image) || undefined;
    this.token = token;
    return { token, studentName, studentPhoto, apiOrigin };
  }

  async logout(): Promise<void> {
    if (!this.token) return;
    try {
      await this.requestJson('/logout', 'POST', undefined, {});
    } catch {
      // Clear local session regardless of network errors on logout
    } finally {
      this.token = null;
    }
  }

  private async cachedRead<T>(
    cacheKey: string,
    ttlMs: number,
    forceRefresh: boolean,
    fetcher: () => Promise<T>
  ): Promise<{ data: T; updatedAt: number }> {
    const scope = this.cacheScope();
    if (!forceRefresh) {
      const fresh = DataCache.get<T>(scope, cacheKey, ttlMs);
      if (fresh) return fresh;
    }
    try {
      const data = await fetcher();
      const updatedAt = DataCache.set(scope, cacheKey, data);
      return { data, updatedAt };
    } catch (err) {
      if (err instanceof SessionExpiredError || err instanceof PaymentBlockedError || err instanceof UnsupportedModuleError) {
        throw err;
      }
      const stale = DataCache.get<T>(scope, cacheKey);
      if (stale) return stale;
      throw err;
    }
  }

  async getProfile(forceRefresh = false): Promise<{ data: StudentProfile; updatedAt: number }> {
    return this.cachedRead('profile', 5 * 60 * 1000, forceRefresh, async () => {
      const raw = asRecord(await this.requestJson('/profile', 'GET', undefined, undefined, false, true));
      const src = Object.keys(asRecord(raw.student)).length > 0 ? asRecord(raw.student) : raw;
      const att = asRecord(raw.attendance || src.attendance);
      const advisor = asRecord(raw.staff_advisor || src.staff_advisor || raw.advisor);
      const total = toNum(att.total_classes || att.total, 0);
      const attended = toNum(att.classes_attended || att.attended, 0);
      return {
        name: toStr(raw.name || src.name || 'Student'),
        studentId: (raw.student_id || src.student_id) as string | number | undefined,
        rollNo: toStr(raw.roll_no || src.roll_no) || undefined,
        admissionNo: toStr(raw.admission_no || src.admission_no) || undefined,
        registerNo: toStr(raw.register_no || src.register_no) || undefined,
        currentSem: (raw.curnt_sem || src.curnt_sem || raw.current_sem || src.semester) as string | number | undefined,
        semId: toNullableNum(raw.sem_id || src.sem_id) ?? undefined,
        batchId: toNullableNum(raw.batch_id || src.batch_id) ?? undefined,
        course: toStr(raw.course || src.course || raw.branch || src.branch) || undefined,
        department: toStr(raw.department || src.department) || undefined,
        email: toStr(raw.email || src.email) || undefined,
        phone: toStr(raw.phone || src.phone || raw.mobile) || undefined,
        photo: toStr(raw.photo || raw.image || raw.avatar || src.photo) || undefined,
        staffAdvisor: advisor.name
          ? {
              name: toStr(advisor.name),
              email: toStr(advisor.email) || undefined,
              phone: toStr(advisor.phone) || undefined,
              designation: toStr(advisor.designation) || undefined,
            }
          : undefined,
        attendance:
          total > 0
            ? {
                totalClasses: total,
                classesAttended: attended,
                percentage: toNum(att.percentage, calculateAttendancePercent(attended, total)),
              }
            : undefined,
      };
    });
  }

  async getSemesters(forceRefresh = false): Promise<{ data: SemesterOption[]; updatedAt: number }> {
    return this.cachedRead('semesters', 30 * 60 * 1000, forceRefresh, async () => {
      const raw = await this.requestJson('/semesterlist');
      const list = Array.isArray(raw)
        ? asArray(raw)
        : asArray(asRecord(raw).semesters || asRecord(raw).data || asRecord(raw).list);
      return list
        .map((item) => ({
          id: toNum(item.id ?? item.sem_id ?? item.semester_id, 0),
          name: toStr(item.name || item.semester_name || item.title || `Sem ${toStr(item.id)}`),
          position: toNullableNum(item.position ?? item.sem_position) ?? undefined,
        }))
        .filter((s) => s.id > 0);
    });
  }

  async getAttendanceBySubject(
    semId?: number,
    forceRefresh = false
  ): Promise<{ data: SubjectAttendance[]; updatedAt: number }> {
    return this.cachedRead(`attendance_${semId || 'cur'}`, 3 * 60 * 1000, forceRefresh, async () => {
      const raw = await this.requestJson('/attendancebysubject', 'GET', semId ? { sem_id: semId } : undefined);
      const rec = asRecord(raw);
      const list = Array.isArray(raw)
        ? asArray(raw)
        : asArray(rec.subjects || rec.attendance || rec.data || rec.result);
      return list.map((item, idx) => {
        const attended = toNum(item.class_attended ?? item.attended ?? item.present, 0);
        const total = toNum(item.total_classes ?? item.total, 0);
        const splitRaw = asArray(item.split_components || item.components);
        const splitComponents: SplitCourseComponent[] | undefined =
          splitRaw.length > 0
            ? splitRaw.map((c) => {
                const ca = toNum(c.class_attended ?? c.attended ?? c.present, 0);
                const ct = toNum(c.total_classes ?? c.total, 0);
                return {
                  key: toStr(c.key || c.code) || undefined,
                  code: toStr(c.display_code || c.code || c.subject_code),
                  subject: toStr(c.subject || c.name),
                  subjectType: toStr(c.subject_type || c.type) || undefined,
                  teacherName: toStr(c.teacher_name || c.teacher) || undefined,
                  attended: ca,
                  total: ct,
                  percentage: toNum(c.percentage, calculateAttendancePercent(ca, ct)),
                };
              })
            : undefined;
        const code = toStr(item.display_code || item.code || item.subject_code);
        return {
          key: toStr(item.key || code || `${idx}`),
          subject: toStr(item.subject || item.subject_name || item.name || code || 'Subject'),
          code,
          subjectType: toStr(item.subject_type || item.type) || undefined,
          teacherName: toStr(item.teacher_name || item.teacher) || undefined,
          attended,
          total,
          absent: toNum(item.absent_hours ?? item.absent, Math.max(0, total - attended)),
          percentage: toNum(item.percentage, calculateAttendancePercent(attended, total)),
          target: toNum(item.attendance_target, 75),
          dutyLeaveHours: toNum(item.duty_leave_hours ?? item.duty_leave, 0),
          regularAttended: toNullableNum(item.regular_present_hours) ?? undefined,
          regularTotal: toNullableNum(item.regular_hours) ?? undefined,
          isSplitAggregate: Boolean(item.is_split_aggregate || (splitComponents && splitComponents.length > 0)),
          splitComponents,
        };
      });
    });
  }

  async getAttendanceByDay(
    year: number,
    month: number,
    semId?: number,
    forceRefresh = false
  ): Promise<{ data: Record<string, AttendanceDayRecord[]>; updatedAt: number }> {
    return this.cachedRead(`att_day_${year}_${month}_${semId || 'cur'}`, 5 * 60 * 1000, forceRefresh, async () => {
      const body: Record<string, unknown> = { month, year };
      if (semId) body.semester = semId;
      const raw = asRecord(await this.requestJson('/attendancebyday', 'POST', undefined, body));
      const daysObj = asRecord(raw.days || raw.data || raw.attendance);
      const out: Record<string, AttendanceDayRecord[]> = {};
      for (const [dateKey, val] of Object.entries(daysObj)) {
        const items = asArray(val);
        if (items.length === 0) continue;
        out[dateKey] = items.map((it) => {
          const rawStatus = toStr(it.status || it.attendance_status || it.type).toLowerCase();
          let status: AttendanceDayRecord['status'] = 'other';
          if (rawStatus.includes('duty') || rawStatus === 'dl' || rawStatus === 'od') status = 'duty_leave';
          else if (rawStatus.includes('pres') || rawStatus === 'p') status = 'present';
          else if (rawStatus.includes('abs') || rawStatus === 'a') status = 'absent';
          return {
            date: dateKey,
            hour: toNullableNum(it.hour ?? it.period) ?? undefined,
            subject: toStr(it.subject || it.subject_name) || undefined,
            subjectCode: toStr(it.subject_code || it.code) || undefined,
            status,
            rawStatus,
          };
        });
      }
      return out;
    });
  }

  async getDutyLeaves(forceRefresh = false): Promise<{ data: DutyLeaveData; updatedAt: number }> {
    return this.cachedRead('dutyleaves', 5 * 60 * 1000, forceRefresh, async () => {
      const [overviewRes, listRes] = await Promise.all([
        this.requestJson('/dutyleaves/overview').catch((e) => {
          if (e instanceof SessionExpiredError || e instanceof PaymentBlockedError) throw e;
          return null;
        }),
        this.requestJson('/dutyleaves').catch((e) => {
          if (e instanceof SessionExpiredError || e instanceof PaymentBlockedError) throw e;
          return null;
        }),
      ]);
      if (overviewRes === null && listRes === null) {
        throw new UnsupportedModuleError();
      }
      const ov = asRecord(overviewRes);
      const sum = asRecord(ov.summary);
      const listRaw = Array.isArray(listRes)
        ? asArray(listRes)
        : asArray(asRecord(listRes).requests || asRecord(listRes).data || asRecord(listRes).dutyleaves || ov.requests);
      const requests: DutyLeaveItem[] = listRaw.map((r, i) => ({
        id: (r.id ?? i) as string | number,
        reason: toStr(r.reason || r.title || r.event || 'Duty Leave'),
        startDate: toStr(r.start_date || r.from_date || r.date),
        endDate: toStr(r.end_date || r.to_date || r.date),
        status: toStr(r.status || 'Unknown'),
        type: toStr(r.type) || undefined,
        mode: toStr(r.mode) || undefined,
        hours: toNullableNum(r.hours ?? r.total_hours) ?? undefined,
      }));
      const credited = asArray(ov.credited || ov.subjects).map((c) => ({
        code: toStr(c.display_code || c.code),
        subject: toStr(c.subject || c.name),
        dutyLeaveHours: toNum(c.duty_leave_hours, 0),
        onDutyHours: toNum(c.on_duty_hours, 0),
      }));
      return {
        summary:
          Object.keys(sum).length > 0
            ? {
                totalRequests: toNum(sum.total_requests, requests.length),
                pendingRequests: toNum(sum.pending_requests, 0),
                approvedRequests: toNum(sum.approved_requests, 0),
                rejectedRequests: toNum(sum.rejected_requests, 0),
                attendanceAdded: toNum(sum.attendance_added, 0),
              }
            : null,
        requests,
        credited,
      };
    });
  }

  async getTimetable(
    month: string = formatYearMonth(new Date()),
    forceRefresh = false
  ): Promise<{ data: DayTimetable[]; updatedAt: number }> {
    return this.cachedRead(`timetable_${month}`, 3 * 60 * 1000, forceRefresh, async () => {
      const raw = asRecord(await this.requestJson('/timetablenew', 'GET', { month }));
      const list = asArray(raw.timetable || raw.days || raw.data);
      return list.map((d) => {
        const periodsRaw = asArray(d.sub || d.periods || d.hours || d.slots);
        const periods: TimetablePeriod[] = periodsRaw
          .map((p, idx) => ({
            hour: toNum(p.hour ?? p.period ?? idx + 1, idx + 1),
            startTime: cleanTimeLabel(toStr(p.start_time || p.from_time || p.start || p.startTime || p.time_from)),
            endTime: cleanTimeLabel(toStr(p.end_time || p.to_time || p.end || p.endTime || p.time_to)),
            subject: toStr(p.subject || p.subject_name || p.name),
            subjectCode: toStr(p.subject_code || p.code) || undefined,
            subjectType: toStr(p.subject_type || p.type) || undefined,
            teacherName: toStr(p.teacher_name || p.teacher || p.faculty) || undefined,
            attendanceStatus: toStr(p.attendance_status) || undefined,
            change: toStr(p.change) || undefined,
            inPlaceOf: toStr(p.in_place_of) || undefined,
            regularSubject: toStr(p.regular_subject) || undefined,
            suspended: Boolean(p.suspended),
            suspensionReason: toStr(p.suspension_reason) || undefined,
            coveredTopics: Array.isArray(p.covered_topics)
              ? p.covered_topics.map((t) => toStr(t)).filter(Boolean)
              : undefined,
          }))
          .sort((a, b) => a.hour - b.hour);
        return {
          date: toStr(d.date),
          day: toStr(d.day),
          periods,
          allHoursSuspended: Boolean(d.all_hours_suspended),
          holidayName: toStr(d.holiday_name) || undefined,
        };
      });
    });
  }

  async getEvaluations(
    semId?: number,
    forceRefresh = false
  ): Promise<{ data: EvaluationsData; updatedAt: number }> {
    return this.cachedRead(`evals_${semId || 'cur'}`, 5 * 60 * 1000, forceRefresh, async () => {
      const raw = asRecord(await this.requestJson('/evaluations', 'GET', semId ? { sem_id: semId } : undefined));
      const seriesExams: SeriesExamItem[] = asArray(raw.series_exams || raw.series).map((x, i) => ({
        id: (x.id ?? i) as string | number,
        subject: toStr(x.subject || x.subject_name || x.name),
        subjectCode: toStr(x.subject_code || x.code) || undefined,
        title: toStr(x.title || x.exam_name || 'Series Exam'),
        date: toStr(x.date) || undefined,
        period: toNullableNum(x.period) ?? undefined,
        maxMark: toNullableNum(x.maximum_mark ?? x.max_mark),
        mark: (x.mark ?? x.obtained_mark ?? null) as number | string | null,
        status: toStr(x.status) || undefined,
        examType: toStr(x.exam_type) || undefined,
      }));
      const moduleTests: SeriesExamItem[] = asArray(raw.module_tests || raw.moduletests).map((x, i) => ({
        id: (x.id ?? `mt-${i}`) as string | number,
        subject: toStr(x.subject || x.subject_name || x.name),
        subjectCode: toStr(x.subject_code || x.code) || undefined,
        title: toStr(x.title || 'Module Test'),
        date: toStr(x.date) || undefined,
        maxMark: toNullableNum(x.maximum_mark ?? x.max_mark),
        mark: (x.mark ?? null) as number | string | null,
        status: toStr(x.status) || undefined,
      }));
      const assignments: AssignmentItem[] = asArray(raw.assignments).map((a, i) => ({
        id: (a.id ?? i) as string | number,
        subject: toStr(a.subject || a.subject_name || a.name),
        subjectCode: toStr(a.subject_code || a.code) || undefined,
        title: toStr(a.title || a.name || 'Assignment'),
        details: toStr(a.details || a.description) || undefined,
        issueDate: toStr(a.issue_date) || undefined,
        lastDate: toStr(a.last_date || a.due_date) || undefined,
        status: toStr(a.status) || undefined,
        maxMark: (a.max_mark ?? a.maximum_mark ?? null) as number | string | null,
        mark: (a.mark ?? null) as number | string | null,
        url: toStr(a.url) || undefined,
      }));
      const internalMarks: InternalMarkItem[] = asArray(raw.internal_marks).map((m) => ({
        code: toStr(m.code || m.subject_code),
        name: toStr(m.name || m.subject),
        type: toStr(m.type) || undefined,
        mark: toNullableNum(m.mark ?? m.obtained),
        maxMark: toNullableNum(m.max_mark ?? m.maximum_mark),
        grade: toStr(m.grade) || undefined,
      }));
      return { seriesExams, assignments, moduleTests, internalMarks };
    });
  }

  async getInternalResults(
    semId?: number,
    forceRefresh = false
  ): Promise<{ data: InternalMarkItem[]; updatedAt: number }> {
    return this.cachedRead(`internal_${semId || 'cur'}`, 10 * 60 * 1000, forceRefresh, async () => {
      const raw = await this.requestJson('/resultinternal', 'GET', semId ? { sem_id: semId } : undefined);
      const list = Array.isArray(raw)
        ? asArray(raw)
        : asArray(asRecord(raw).results || asRecord(raw).subjects || asRecord(raw).data);
      return list.map((item) => ({
        code: toStr(item.code || item.subject_code),
        name: toStr(item.name || item.subject),
        type: toStr(item.type || item.subject_type) || undefined,
        mark: toNullableNum(item.mark ?? item.internal_mark ?? item.obtained),
        maxMark: toNullableNum(item.max_mark ?? item.maximum_mark ?? item.out_of),
        grade: toStr(item.grade) || undefined,
      }));
    });
  }

  async getUniversityResults(
    semPosition?: number,
    forceRefresh = false
  ): Promise<{ data: UniversityResultsData; updatedAt: number }> {
    return this.cachedRead(`univ_${semPosition || 'cur'}`, 15 * 60 * 1000, forceRefresh, async () => {
      const raw = asRecord(
        await this.requestJson('/resultsuniversity/ktu', 'GET', semPosition ? { sem_position: semPosition } : undefined)
      );
      const semesters = asArray(raw.semesters).map((s) => ({
        position: toNum(s.position ?? s.sem_position, 0),
        name: toStr(s.name || s.semester || `Sem ${toStr(s.position)}`),
      }));
      const subjects = asArray(raw.subjects || raw.results).map((s) => ({
        code: toStr(s.code || s.subject_code),
        name: toStr(s.name || s.subject),
        credits: toNullableNum(s.credits ?? s.credit),
        earnedCredits: toNullableNum(s.earned_credits),
        grade: toStr(s.grade) || null,
        status: toStr(s.status) || null,
      }));
      return {
        semPosition: toNum(raw.sem_position, semPosition || 0),
        semester: toStr(raw.semester),
        semesters,
        regNo: toStr(raw.reg_no) || undefined,
        sgpa: toNullableNum(raw.sgpa),
        cgpa: toNullableNum(raw.cgpa),
        earnedCredits: toNullableNum(raw.earned_credits),
        totalCredits: toNullableNum(raw.total_credits),
        subjects,
      };
    });
  }

  async getStudyMaterials(
    semId?: number,
    forceRefresh = false
  ): Promise<{ data: StudyMaterialItem[]; updatedAt: number }> {
    return this.cachedRead(`materials_${semId || 'cur'}`, 10 * 60 * 1000, forceRefresh, async () => {
      const raw = await this.requestJson('/studymaterials', 'GET', semId ? { sem_id: semId } : undefined);
      const list = Array.isArray(raw)
        ? asArray(raw)
        : asArray(asRecord(raw).study_materials || asRecord(raw).materials || asRecord(raw).data);
      return list.map((m, i) => ({
        id: (m.id ?? i) as string | number,
        title: toStr(m.title || m.name || 'Material'),
        details: toStr(m.details || m.description) || undefined,
        subject: toStr(m.subject || m.subject_name),
        teacher: toStr(m.teacher || m.teacher_name) || undefined,
        module: (m.module ?? undefined) as string | number | undefined,
        link: toStr(m.link || m.url) || undefined,
        files: Array.isArray(m.files) ? m.files.map((f) => toStr(f)).filter(Boolean) : undefined,
        addedOn: toStr(m.added_on || m.date) || undefined,
      }));
    });
  }

  async getSurveys(
    semId?: number,
    forceRefresh = false
  ): Promise<{ data: SurveyItem[]; updatedAt: number }> {
    return this.cachedRead(`surveys_${semId || 'cur'}`, 2 * 60 * 1000, forceRefresh, async () => {
      const raw = await this.requestJson('/surveys', 'GET', semId ? { sem_id: semId } : undefined);
      const rec = asRecord(raw);
      const list = Array.isArray(raw)
        ? asArray(raw)
        : asArray(rec.surveys || rec.data || rec.items || rec.list);
      return list.map((s, i) => {
        const status = toStr(s.status || '').toLowerCase();
        const isPending =
          s.is_pending === true ||
          status.includes('pend') ||
          status.includes('open') ||
          status.includes('incomplete') ||
          s.completed === false ||
          s.is_open === true;
        return {
          id: (s.id ?? i) as string | number,
          name: toStr(s.name || s.title || 'Survey'),
          subject: toStr(s.subject || s.subject_name) || undefined,
          teacherNames: toStr(s.teacher_names || s.teacher || s.faculty) || undefined,
          session: toStr(s.session || s.semester) || undefined,
          status: toStr(s.status) || undefined,
          startDate: toStr(s.start_date) || undefined,
          deadline: toStr(s.deadline || s.end_date) || undefined,
          isOpen: s.is_open !== false && !status.includes('closed') && !status.includes('complete'),
          isPending,
          portalUrl: toStr(s.url || s.survey_url) || undefined,
        };
      });
    });
  }

  async getHallTickets(forceRefresh = false): Promise<{ data: HallTicketItem[]; updatedAt: number }> {
    return this.cachedRead('halltickets', 10 * 60 * 1000, forceRefresh, async () => {
      const raw = await this.requestJson('/examschedules/halltickets');
      const list = Array.isArray(raw)
        ? asArray(raw)
        : asArray(asRecord(raw).halltickets || asRecord(raw).data || asRecord(raw).exams);
      return list.map((h, i) => ({
        id: (h.id ?? i) as string | number,
        examName: toStr(h.exam_name || h.title || h.name || 'Exam'),
        semester: toStr(h.semester) || undefined,
        status: toStr(h.status) || undefined,
        date: toStr(h.date || h.exam_date) || undefined,
        venue: toStr(h.venue || h.center) || undefined,
        downloadUrl: toStr(h.url || h.download_url || h.file) || undefined,
        raw: h,
      }));
    });
  }

  /**
   * Strictly read-only Fees & Dues fetch. Payment endpoints are NEVER called.
   */
  async getFees(forceRefresh = false): Promise<{ data: FeesData; updatedAt: number }> {
    return this.cachedRead('fees', 10 * 60 * 1000, forceRefresh, async () => {
      const [feesRes, duesRes] = await Promise.all([
        this.requestJson('/fees').catch((e) => {
          if (e instanceof SessionExpiredError || e instanceof PaymentBlockedError) throw e;
          return null;
        }),
        this.requestJson('/dues').catch((e) => {
          if (e instanceof SessionExpiredError || e instanceof PaymentBlockedError) throw e;
          return null;
        }),
      ]);
      if (feesRes === null && duesRes === null) {
        throw new UnsupportedModuleError();
      }
      const f = asRecord(feesRes);
      const d = asRecord(duesRes);
      const rawItems = [
        ...asArray(f.fees || f.items),
        ...asArray(d.dues || d.items || (Array.isArray(duesRes) ? duesRes : [])),
      ];
      const feeTypes = asArray(f.fee_types);
      const expandedFromTypes: FeeLineItem[] = [];
      for (const ft of feeTypes) {
        const group = toStr(ft.fee_type_name || ft.name);
        for (const inst of asArray(ft.installments)) {
          const amount = toNum(inst.amount ?? inst.total ?? inst.fee, 0);
          const paid = toNum(inst.paid ?? inst.amount_paid, 0);
          const balance = toNum(inst.balance ?? inst.due, Math.max(0, amount - paid));
          expandedFromTypes.push({
            id: (inst.id ?? `${group}-${expandedFromTypes.length}`) as string | number,
            title: toStr(inst.title || inst.name || inst.installment || group || 'Fee Installment'),
            group,
            amount,
            paid,
            balance,
            dueDate: toStr(inst.due_date || inst.last_date) || undefined,
            status: toStr(inst.status) || (balance <= 0 ? 'Paid' : 'Pending'),
          });
        }
      }
      const items: FeeLineItem[] = [
        ...expandedFromTypes,
        ...rawItems.map((it, i) => {
          const amount = toNum(it.amount ?? it.total ?? it.total_fee, 0);
          const paid = toNum(it.paid ?? it.amount_paid, 0);
          const balance = toNum(it.balance ?? it.due ?? it.pending, Math.max(0, amount - paid));
          return {
            id: (it.id ?? `fee-${i}`) as string | number,
            title: toStr(it.title || it.name || it.fee_head || it.description || 'Fee Item'),
            group: toStr(it.group || it.category || it.fee_type) || undefined,
            amount,
            paid,
            balance,
            dueDate: toStr(it.due_date || it.last_date) || undefined,
            status: toStr(it.status) || (balance <= 0 ? 'Paid' : 'Pending'),
          };
        }),
      ];
      const receipts: FeeReceiptItem[] = asArray(f.receipts || f.payments || f.history).map((r, i) => ({
        id: (r.id ?? `rcpt-${i}`) as string | number,
        receiptNo: toStr(r.receipt_no || r.receipt_number || r.ref_no) || undefined,
        title: toStr(r.title || r.description || r.fee_head || 'Receipt'),
        amount: toNum(r.amount ?? r.paid, 0),
        date: toStr(r.date || r.payment_date || r.created_at) || undefined,
        mode: toStr(r.mode || r.payment_mode) || undefined,
        url: toStr(r.url || r.receipt_url) || undefined,
      }));
      const totalFee = toNum(f.total_fee, items.reduce((s, x) => s + x.amount, 0));
      const totalPaid = toNum(f.total_paid, items.reduce((s, x) => s + x.paid, 0));
      const totalBalance = toNum(f.total_balance ?? d.total_due, items.reduce((s, x) => s + x.balance, 0));
      return {
        totalFee,
        totalPaid,
        totalBalance,
        hasDue: Boolean(f.has_due || d.has_due || totalBalance > 0),
        items,
        receipts,
      };
    });
  }

  async getNoticesAndCirculars(
    forceRefresh = false
  ): Promise<{ data: { notices: NoticeItem[]; circulars: CircularItem[] }; updatedAt: number }> {
    return this.cachedRead('notices_circulars', 5 * 60 * 1000, forceRefresh, async () => {
      const [noticeRes, circRes] = await Promise.all([
        this.requestJson('/noticeboard', 'GET', { page: 1, per_page: 30 }).catch(() => null),
        this.requestJson('/circulars', 'GET', { page: 1, per_page: 30 }).catch(() => null),
      ]);
      const nList = Array.isArray(noticeRes)
        ? asArray(noticeRes)
        : asArray(asRecord(noticeRes).notices || asRecord(noticeRes).data || asRecord(noticeRes).items);
      const cList = Array.isArray(circRes)
        ? asArray(circRes)
        : asArray(asRecord(circRes).circulars || asRecord(circRes).data || asRecord(circRes).items);
      return {
        notices: nList.map((n, i) => ({
          id: (n.id ?? `n-${i}`) as string | number,
          title: toStr(n.title || n.subject || n.heading || 'Notice'),
          content: toStr(n.content || n.description || n.details || n.body) || undefined,
          date: toStr(n.date || n.created_at) || undefined,
          postedBy: toStr(n.posted_by || n.author || n.source) || undefined,
          url: toStr(n.url || n.link || n.file) || undefined,
        })),
        circulars: cList.map((c, i) => ({
          id: (c.id ?? `c-${i}`) as string | number,
          title: toStr(c.title || c.subject || 'Circular'),
          description: toStr(c.description || c.content) || undefined,
          date: toStr(c.date || c.created_at) || undefined,
          url: toStr(c.url || c.link || c.file) || undefined,
        })),
      };
    });
  }

  async getActivityPoints(forceRefresh = false): Promise<{ data: ActivityPointsData; updatedAt: number }> {
    return this.cachedRead('activitypoints', 10 * 60 * 1000, forceRefresh, async () => {
      let raw: unknown;
      try {
        raw = await this.requestJson('/activitypoints');
      } catch (e) {
        if (e instanceof UnsupportedModuleError) {
          raw = await this.requestJson('/activitypoints/legacy');
        } else {
          throw e;
        }
      }
      const rec = asRecord(raw);
      const awarded = asArray(rec.awarded || rec.activities || rec.data).map((a, i) => ({
        id: (a.id ?? i) as string | number,
        name: toStr(a.activity_name || a.title || a.name || 'Activity'),
        category: toStr(a.category) || undefined,
        points: (a.points ?? a.awarded_points ?? 0) as number | string,
        semester: toStr(a.semester) || undefined,
        status: toStr(a.status) || undefined,
        date: toStr(a.date) || undefined,
      }));
      return {
        totalPointsAwarded: (rec.total_points_awarded ?? rec.total_points ?? 0) as number | string,
        awarded,
      };
    });
  }

  async getRequestsOverview(forceRefresh = false): Promise<{
    data: {
      leaves: RequestRecord[];
      certificates: RequestRecord[];
      grievances: RequestRecord[];
      supported: { leaves: boolean; certificates: boolean; grievances: boolean };
    };
    updatedAt: number;
  }> {
    return this.cachedRead('requests', 10 * 60 * 1000, forceRefresh, async () => {
      const [leavesRes, certRes, grievRes] = await Promise.allSettled([
        this.requestJson('/leaves'),
        this.requestJson('/certificates/overview'),
        this.requestJson('/grievances'),
      ]);
      const parse = (
        res: PromiseSettledResult<unknown>,
        category: RequestRecord['category'],
        listKeys: string[]
      ): { supported: boolean; items: RequestRecord[] } => {
        if (res.status === 'rejected') return { supported: false, items: [] };
        const val = res.value;
        let arr: Record<string, unknown>[] = [];
        if (Array.isArray(val)) arr = asArray(val);
        else {
          const rec = asRecord(val);
          for (const k of listKeys) {
            if (Array.isArray(rec[k])) {
              arr = asArray(rec[k]);
              break;
            }
          }
        }
        return {
          supported: true,
          items: arr.map((item, i) => ({
            id: (item.id ?? `${category}-${i}`) as string | number,
            title: toStr(item.title || item.reason || item.type || item.subject || category),
            category,
            status: toStr(item.status) || undefined,
            date: toStr(item.date || item.applied_date || item.created_at || item.start_date) || undefined,
            details: toStr(item.details || item.description || item.reason) || undefined,
          })),
        };
      };
      const leaves = parse(leavesRes, 'leave', ['leaves', 'requests', 'data']);
      const certificates = parse(certRes, 'certificate', ['certificates', 'requests', 'data']);
      const grievances = parse(grievRes, 'grievance', ['grievances', 'requests', 'data']);
      return {
        leaves: leaves.items,
        certificates: certificates.items,
        grievances: grievances.items,
        supported: {
          leaves: leaves.supported,
          certificates: certificates.supported,
          grievances: grievances.supported,
        },
      };
    });
  }

  async getTeachers(semId?: number, forceRefresh = false): Promise<{ data: TeacherItem[]; updatedAt: number }> {
    return this.cachedRead(`teachers_${semId || 'cur'}`, 20 * 60 * 1000, forceRefresh, async () => {
      const raw = await this.requestJson('/teachers', 'GET', semId ? { sem_id: semId } : undefined);
      const list = Array.isArray(raw)
        ? asArray(raw)
        : asArray(asRecord(raw).teachers || asRecord(raw).data);
      return list.map((t, i) => ({
        id: (t.id ?? i) as string | number,
        name: toStr(t.name || 'Faculty'),
        email: toStr(t.email) || undefined,
        phone: toStr(t.phone) || undefined,
        subject: toStr(t.subject) || undefined,
        designation: toStr(t.designation) || undefined,
        isHod: Boolean(t.is_hod),
        isStaffAdvisor: Boolean(t.is_staff_advisor),
        isMentor: Boolean(t.is_mentor),
        roleLabel: toStr(t.role_label) || undefined,
      }));
    });
  }
}

export const etlabApi = new EtlabApiClient();
