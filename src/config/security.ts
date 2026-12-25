import type { Institute } from '../types/etlab';

export const OFFICIAL_API_ORIGIN = 'https://api2.students.etlab.app';
export const OFFICIAL_API_BASE = `${OFFICIAL_API_ORIGIN}/api/v1`;
export const OFFICIAL_PORTAL_ORIGIN = 'https://students.etlab.app';
export const OFFICIAL_INSTITUTES_META_URL = `${OFFICIAL_PORTAL_ORIGIN}/institutes.json`;

/** Retired hosts that EtLab's own client rejects; never connect to them. */
export const RETIRED_ETLAB_HOSTS = [
  'api.students.etlab.app',
  'studentsappgo.onrender.com',
];

/** Exact official EtLab hosts always allowed over HTTPS. */
export const CORE_ALLOWED_HOSTS = [
  'api2.students.etlab.app',
  'students.etlab.app',
];

/** Suffixes for official EtLab multi-tenant college portals (HTTPS only). */
export const ALLOWED_DOMAIN_SUFFIXES = ['.etlab.app', '.etlab.in'];

/** Verified college domains returned by students.etlab.app/institutes.json */
export const KNOWN_COLLEGE_DOMAINS = [
  'tkmce.ac.in',
  'gcek.ac.in',
  'vjcet.org',
  'jecc.ac.in',
  'gecwyd.ac.in',
  'mace.ac.in',
  'sbce.ac.in',
  'baselius.etlab.in',
  'demo.etlab.in',
];

export const PAYMENT_BLOCKED_MESSAGE =
  "Payments are disabled in this unofficial app for your security. Please install the official EtLab app or use your college's web portal to complete payments.";

export const SURVEY_QUICKFILL_DISCLAIMER =
  'Pre-selects your chosen rating as a starting point. Review and adjust any answer before submitting.';

/** Payment gateway hosts blocked unconditionally in both native views and WebViews. */
const BLOCKED_PAYMENT_HOSTS = [
  'razorpay.com',
  'api.razorpay.com',
  'checkout.razorpay.com',
  'payu.in',
  'secure.payu.in',
  'test.payu.in',
  'billdesk.com',
  'pgi.billdesk.com',
  'ccavenue.com',
  'secure.ccavenue.com',
  'easebuzz.in',
  'pay.easebuzz.in',
  'cashfree.com',
  'payments.cashfree.com',
  'paytm.in',
  'paytm.com',
  'securegw.paytm.in',
  'phonepe.com',
  'sabpaisa.in',
  'worldline-solutions.com',
  'atomtech.in',
  'zaakpay.com',
  'instamojo.com',
  'juspay.in',
  'eazypay.icicibank.com',
  'onlinesbi.sbi',
  'onlinesbi.com',
  'hdfcbank.com',
  'qfixinfo.com',
  'grayquest.com',
  'flywire.com',
  'payphi.com',
  'stripe.com',
  'paypal.com',
  'airpay.co.in',
  'tpsl-india.in',
  'paynimo.com',
  'bajajfinserv.in',
  'federalbank.co.in',
  'southindianbank.com',
  'canarabank.in',
  'axisbank.com',
  'kotak.com',
];

/** Path/query/label regex catching EtLab payment, wallet recharge, and checkout flows. */
const BLOCKED_PAYMENT_PATH_PATTERN =
  /(\/fees\/payment|\/transport\/payment|\/hostel\/payment|\/subjectregistration\/payment|\/wallet\/(pay|recharge|top-?up|add)|\/fee\/paydue|\/fee\/pay|academicfeepay|feepay|paydue|\/paynow|\/pay-now|\/recharge|\/top-?up|\/checkout|\/payment-?gateway|\/pgredirect|\/initiate-?payment|\/make-?payment|\/online-?payment|\/process-?payment|\/payment\/confirm|\/payment\/start|\/razorpay|\/billdesk|\/ccavenue|\/easebuzz|\/paytm|\/cashfree|\/payu|\/eazypay|\/sabpaisa|\/qfix|\/upi:\/\/|intent:\/\/pay|upi:\/\/pay)/i;

const BLOCKED_PAYMENT_LABEL_PATTERN =
  /\b(pay\s*now|proceed\s*to\s*pay|make\s*payment|pay\s*online|pay\s*fee|pay\s*fees|pay\s*due|pay\s*dues|pay\s*fine|recharge|top[\s-]*up|add\s*money|checkout|initiate\s*payment|complete\s*payment)\b/i;

export function isPaymentBlocked(urlOrPath: string): boolean {
  const raw = String(urlOrPath || '').trim();
  if (!raw) return false;
  if (/^(upi|paytmmp|tez|phonepe|gpay):/i.test(raw)) return true;

  try {
    const parsed = new URL(raw, OFFICIAL_API_ORIGIN);
    const host = parsed.hostname.toLowerCase();
    if (
      BLOCKED_PAYMENT_HOSTS.some(
        (blocked) => host === blocked || host.endsWith(`.${blocked}`)
      )
    ) {
      return true;
    }
    const pathAndQuery = `${parsed.pathname}${parsed.search}${parsed.hash}`;
    if (BLOCKED_PAYMENT_PATH_PATTERN.test(pathAndQuery)) {
      return true;
    }
  } catch {
    if (BLOCKED_PAYMENT_PATH_PATTERN.test(raw)) return true;
  }

  return false;
}

export function isPaymentActionText(text: string): boolean {
  return BLOCKED_PAYMENT_LABEL_PATTERN.test(String(text || '').trim());
}

export function isAuthorizedEtlabHost(
  hostname: string,
  extraInstituteDomains: string[] = []
): boolean {
  const host = hostname.trim().toLowerCase().replace(/\.$/, '');
  if (!host) return false;
  if (RETIRED_ETLAB_HOSTS.includes(host)) return false;
  if (CORE_ALLOWED_HOSTS.includes(host)) return true;
  if (ALLOWED_DOMAIN_SUFFIXES.some((suffix) => host.endsWith(suffix))) {
    const prefix = host.slice(0, host.lastIndexOf('.etlab.'));
    // Ensure valid subdomain label (no spaces, slashes, wildcards)
    if (prefix.length > 0 && /^[a-z0-9.-]+$/.test(prefix)) return true;
  }
  const allowedExtras = [...KNOWN_COLLEGE_DOMAINS, ...extraInstituteDomains]
    .map((d) => d.trim().toLowerCase().replace(/^\.+/, ''))
    .filter(Boolean);
  return allowedExtras.some((domain) => host === domain || host.endsWith(`.${domain}`));
}

export function validateEtlabHttpsUrl(
  rawUrl: string,
  extraInstituteDomains: string[] = []
): { ok: boolean; normalized?: string; reason?: 'not_https' | 'unauthorized_host' | 'payment_blocked' | 'invalid' } {
  const trimmed = String(rawUrl || '').trim();
  if (!trimmed) return { ok: false, reason: 'invalid' };
  if (isPaymentBlocked(trimmed)) {
    return { ok: false, reason: 'payment_blocked' };
  }
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return { ok: false, reason: 'invalid' };
  }
  if (parsed.protocol !== 'https:') {
    return { ok: false, reason: 'not_https' };
  }
  if (!isAuthorizedEtlabHost(parsed.hostname, extraInstituteDomains)) {
    return { ok: false, reason: 'unauthorized_host' };
  }
  return { ok: true, normalized: parsed.toString() };
}

export function resolveInstituteApiOrigin(institute?: Institute | null): string {
  const raw = String(institute?.apiBaseUrl || '').trim();
  if (!raw) return OFFICIAL_API_ORIGIN;
  const check = validateEtlabHttpsUrl(raw, institute?.domains || []);
  if (!check.ok || !check.normalized) return OFFICIAL_API_ORIGIN;
  try {
    const u = new URL(check.normalized);
    if (RETIRED_ETLAB_HOSTS.includes(u.hostname.toLowerCase())) {
      return OFFICIAL_API_ORIGIN;
    }
    if (u.hostname.toLowerCase() === 'etlab.app' || u.hostname.toLowerCase().endsWith('.etlab.app')) {
      return u.origin;
    }
  } catch {
    // Fallback to official origin
  }
  return OFFICIAL_API_ORIGIN;
}

export function resolveInstitutePortalOrigin(institute?: Institute | null): string {
  const domains = (institute?.domains || []).map((d) => d.trim().toLowerCase()).filter(Boolean);
  for (const domain of domains) {
    if (domain.endsWith('.etlab.in') || domain.endsWith('.etlab.app')) {
      return `https://${domain}`;
    }
  }
  return OFFICIAL_PORTAL_ORIGIN;
}

export function resolveSurveyPortalUrl(
  institute: { id?: string; domains?: string[] } | null,
  explicitUrl?: string
): { url: string; mode: 'spa' | 'classic'; allowedHosts: string[] } {
  const allowedHosts = buildAllowedHostsList(institute?.domains || []);
  if (explicitUrl) {
    const check = validateEtlabHttpsUrl(explicitUrl, institute?.domains || []);
    if (check.ok && check.normalized) {
      const host = new URL(check.normalized).hostname.toLowerCase();
      return {
        url: check.normalized,
        mode: host === 'students.etlab.app' ? 'spa' : 'classic',
        allowedHosts,
      };
    }
  }
  // Prefer official unified SPA surveys portal when available; user can also switch to classic subdomain
  return {
    url: `${OFFICIAL_PORTAL_ORIGIN}/surveys`,
    mode: 'spa',
    allowedHosts,
  };
}

export function resolveClassicSurveyUrl(institute: { id?: string; domains?: string[] } | null): string | null {
  const domains = (institute?.domains || []).map((d) => d.trim().toLowerCase()).filter(Boolean);
  for (const d of domains) {
    if (d.endsWith('.etlab.in') || d.endsWith('.etlab.app')) {
      return `https://${d}/survey/`;
    }
    if (d.endsWith('.ac.in') || d === 'vjcet.org') {
      return `https://${d}/survey/`;
    }
  }
  const safeId = (institute?.id || '').trim().toLowerCase();
  if (safeId && /^[a-z0-9-]+$/.test(safeId) && safeId !== 'current') {
    return `https://${safeId}.etlab.in/survey/`;
  }
  return null;
}

export function buildAllowedHostsList(extraDomains: string[] = []): string[] {
  const set = new Set<string>([
    ...CORE_ALLOWED_HOSTS,
    '*.etlab.in',
    '*.etlab.app',
  ]);
  for (const d of extraDomains) {
    const clean = d.trim().toLowerCase().replace(/^\.+/, '');
    if (clean) set.add(clean);
  }
  return Array.from(set);
}

/** Payment-blocked keywords/hosts exported for Android native WebView sync consistency. */
export const NATIVE_BLOCKED_PAYMENT_HOSTS = BLOCKED_PAYMENT_HOSTS;
