import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  ChevronDown,
  Eye,
  EyeOff,
  Loader2,
  RefreshCw,
  Search,
  X,
} from 'lucide-react';
import { BrandLogo } from './BrandLogo';
import { etlabApi } from '../services/etlabApi';
import { AppPrefs } from '../services/storage';
import { resolveInstituteApiOrigin, validateEtlabHttpsUrl } from '../config/security';
import type { Institute } from '../types/etlab';

interface LoginScreenProps {
  pickerOpen: boolean;
  onPickerOpenChange: (open: boolean) => void;
  onAuthenticated: (payload: {
    token: string;
    institute: Institute;
    username: string;
    studentName?: string;
    studentPhoto?: string;
    apiOrigin: string;
  }) => Promise<void>;
}

export function LoginScreen({
  pickerOpen,
  onPickerOpenChange,
  onAuthenticated,
}: LoginScreenProps) {
  const [institutes, setInstitutes] = useState<Institute[]>(
    () => AppPrefs.getInstitutesCache()?.data || []
  );
  const [dirLoading, setDirLoading] = useState(false);
  const [dirError, setDirError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');

  const [selectedCollege, setSelectedCollege] = useState<Institute | null>(
    () => AppPrefs.getSelectedInstitute()
  );
  const [userId, setUserId] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const isSubmittingRef = useRef(false);
  const userInputRef = useRef<HTMLInputElement | null>(null);
  const passInputRef = useRef<HTMLInputElement | null>(null);

  const loadDirectory = async (force = false) => {
    setDirLoading(true);
    setDirError(null);
    try {
      const res = await etlabApi.fetchInstitutes(force);
      setInstitutes(res.institutes);
    } catch (err) {
      setDirError(
        err instanceof Error ? err.message : 'Unable to load the EtLab college directory.'
      );
    } finally {
      setDirLoading(false);
    }
  };

  useEffect(() => {
    void loadDirectory(false);
  }, []);

  const filteredInstitutes = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return institutes;
    return institutes.filter((item) => {
      const haystack = [
        item.name,
        item.id,
        item.shortName || '',
        ...item.keywords,
        ...item.domains,
      ]
        .join(' ')
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [institutes, searchQuery]);

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    e.stopPropagation();
    if (isSubmittingRef.current) return;

    setFormError(null);
    // Read DOM input values as fallback if Android autofill populated fields without firing onChange
    const effectiveUserId = (userId || userInputRef.current?.value || '').trim();
    const effectivePassword = password || passInputRef.current?.value || '';

    if (!selectedCollege) {
      setFormError('Please select your college first.');
      return;
    }
    if (!effectiveUserId) {
      setFormError('Please enter your User ID.');
      return;
    }
    if (!effectivePassword) {
      setFormError('Please enter your Password.');
      return;
    }

    const origin = resolveInstituteApiOrigin(selectedCollege);
    const check = validateEtlabHttpsUrl(`${origin}/api/v1/login`, selectedCollege.domains);
    if (!check.ok) {
      setFormError('Selected college domain failed strict HTTPS EtLab verification.');
      return;
    }

    isSubmittingRef.current = true;
    setSubmitting(true);
    try {
      const res = await etlabApi.login(selectedCollege, effectiveUserId, effectivePassword);
      AppPrefs.setSelectedInstitute(selectedCollege);
      // Do NOT clear userId or password until Keystore save & transition to Home succeed.
      await onAuthenticated({
        token: res.token,
        institute: selectedCollege,
        username: effectiveUserId,
        studentName: res.studentName,
        studentPhoto: res.studentPhoto,
        apiOrigin: res.apiOrigin,
      });
    } catch (err) {
      setFormError(
        err instanceof Error ? err.message : 'Sign in failed. Please check your credentials.'
      );
    } finally {
      isSubmittingRef.current = false;
      setSubmitting(false);
    }
  };

  return (
    <div className="auth-screen">
      <div className="glass-card auth-card login-glass-card">
        <div className="auth-brand">
          <BrandLogo size={68} />
          <h1 className="title-xl">Unofficial EtLab</h1>
          <span className="pill pill--unofficial">UNOFFICIAL CLIENT</span>
        </div>

        <form className="stack-md" onSubmit={handleSubmit} noValidate>
          {/* Field 1: Select College */}
          <div className="field">
            <label className="field__label" htmlFor="college-picker-btn">
              Select College
            </label>
            <button
              id="college-picker-btn"
              type="button"
              className="select-trigger"
              onClick={() => onPickerOpenChange(true)}
            >
              <span
                className="select-trigger__text"
                style={{ color: selectedCollege ? 'var(--text-primary)' : 'var(--text-muted)' }}
              >
                {selectedCollege
                  ? selectedCollege.name
                  : dirLoading && institutes.length === 0
                  ? 'Loading colleges...'
                  : 'Choose your college'}
              </span>
              <ChevronDown size={18} color="var(--text-muted)" style={{ flexShrink: 0 }} />
            </button>
          </div>

          {/* Field 2: User ID */}
          <div className="field">
            <label className="field__label" htmlFor="login-userid">
              User ID
            </label>
            <input
              ref={userInputRef}
              id="login-userid"
              name="username"
              className="input"
              type="text"
              autoComplete="username"
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              placeholder="Enter your User ID"
              value={userId}
              onChange={(e) => setUserId(e.target.value)}
            />
          </div>

          {/* Field 3: Password */}
          <div className="field">
            <label className="field__label" htmlFor="login-password">
              Password
            </label>
            <div className="field__control">
              <input
                ref={passInputRef}
                id="login-password"
                name="password"
                className="input input--with-icon"
                type={showPassword ? 'text' : 'password'}
                autoComplete="current-password"
                placeholder="Enter your Password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
              <button
                type="button"
                className="input-eye-btn"
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                onClick={() => setShowPassword((v) => !v)}
              >
                {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
              </button>
            </div>
          </div>

          {formError && (
            <div className="banner-warn" role="alert">
              <span>{formError}</span>
            </div>
          )}

          <button type="submit" className="btn btn--primary" disabled={submitting}>
            {submitting && <Loader2 size={17} className="spin" />}
            {submitting ? 'Signing In...' : 'Sign In'}
          </button>

          <p className="auth-footnote">
            Independent unofficial app — not affiliated with Etuwa Concepts, Etlab Infotech, or
            your college. Local-only • No payments.
          </p>
        </form>
      </div>

      {/* Searchable College Bottom Sheet */}
      {pickerOpen && (
        <div
          className="modal-backdrop modal-backdrop--sheet"
          role="dialog"
          aria-modal="true"
          aria-label="Select College"
          onClick={(e) => {
            if (e.target === e.currentTarget) onPickerOpenChange(false);
          }}
        >
          <div className="modal-card modal-card--sheet">
            <div className="row-between">
              <div>
                <h2 className="title-lg">Select College</h2>
                <p className="text-xs muted">
                  {institutes.length > 0
                    ? `${institutes.length} EtLab colleges available`
                    : 'Fetching EtLab directory...'}
                </p>
              </div>
              <div className="row" style={{ gap: 6 }}>
                <button
                  type="button"
                  className="icon-btn"
                  aria-label="Refresh colleges"
                  disabled={dirLoading}
                  onClick={() => void loadDirectory(true)}
                >
                  <RefreshCw size={17} className={dirLoading ? 'spin' : ''} />
                </button>
                <button
                  type="button"
                  className="icon-btn"
                  aria-label="Close picker"
                  onClick={() => onPickerOpenChange(false)}
                >
                  <X size={18} />
                </button>
              </div>
            </div>

            <div className="field__control">
              <Search
                size={16}
                color="var(--text-muted)"
                style={{ position: 'absolute', left: 14, pointerEvents: 'none' }}
              />
              <input
                type="search"
                className="input"
                placeholder="Search college name or code..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                style={{ paddingLeft: 40 }}
                autoFocus
              />
            </div>

            {dirError && institutes.length === 0 && (
              <div className="banner-warn">
                <span>{dirError}</span>
              </div>
            )}

            <div className="college-list">
              {filteredInstitutes.map((item) => {
                const selected = selectedCollege?.id === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    className={`college-option${selected ? ' is-selected' : ''}`}
                    onClick={() => {
                      setSelectedCollege(item);
                      onPickerOpenChange(false);
                      setSearchQuery('');
                      setFormError(null);
                    }}
                  >
                    <div className="row-between" style={{ width: '100%' }}>
                      <span className="college-option__name">{item.name}</span>
                      {selected && <Check size={16} color="var(--accent)" style={{ flexShrink: 0 }} />}
                    </div>
                    <span className="college-option__meta">
                      {item.shortName ? `${item.shortName} • ` : ''}
                      {item.id}
                    </span>
                  </button>
                );
              })}

              {!dirLoading && filteredInstitutes.length === 0 && (
                <div className="empty-state">
                  <p className="text-sm">No matching colleges found.</p>
                </div>
              )}

              {dirLoading && institutes.length === 0 && (
                <div className="stack-sm">
                  <div className="skeleton-bar" style={{ height: 48 }} />
                  <div className="skeleton-bar" style={{ height: 48 }} />
                  <div className="skeleton-bar" style={{ height: 48 }} />
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
