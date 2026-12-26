import { useCallback, useEffect, useRef, useState } from 'react';
import { App as CapacitorApp } from '@capacitor/app';
import { Capacitor, SystemBars, SystemBarsStyle } from '@capacitor/core';
import { RefreshCw } from 'lucide-react';
import { LiquidBottomNav, NAV_ITEMS } from './components/LiquidBottomNav';
import { SplashScreen } from './components/SplashScreen';
import { LoginScreen } from './components/LoginScreen';
import { AppLockOverlay } from './components/AppLockOverlay';
import { HomeView } from './components/HomeView';
import { AttendanceView } from './components/AttendanceView';
import { TimetableView } from './components/TimetableView';
import { AcademicsView } from './components/AcademicsView';
import { MoreView } from './components/MoreView';
import { BrandLogo } from './components/BrandLogo';
import { ErrorBoundary } from './components/ErrorBoundary';
import {
  PaymentBlockedModal,
  PeriodTimingsModal,
  SurveyQuickFillDisclaimerModal,
  UnofficialNoticeModal,
} from './components/Modals';
import {
  resolveClassicSurveyUrl,
  resolveSurveyPortalUrl,
} from './config/security';
import { AppSecurity, SecureVault, SurveyBridge } from './native/plugins';
import {
  PaymentBlockedError,
  SessionExpiredError,
  UnsupportedModuleError,
  etlabApi,
} from './services/etlabApi';
import { AppPrefs, DataCache } from './services/storage';
import { useAppVersion } from './utils/appVersion';
import type {
  AcademicsSection,
  ActivityPointsData,
  AttendanceDayRecord,
  CircularItem,
  DayTimetable,
  DutyLeaveData,
  EvaluationsData,
  FeesData,
  HallTicketItem,
  Institute,
  InternalMarkItem,
  MoreSection,
  NoticeItem,
  PeriodTimingsConfig,
  RequestRecord,
  SessionMeta,
  StudentProfile,
  StudyMaterialItem,
  SubjectAttendance,
  SurveyItem,
  TabId,
  TeacherItem,
  ThemeMode,
  UniversityResultsData,
} from './types/etlab';

type AppGate = 'splash' | 'notice' | 'login' | 'locked' | 'ready';

export function App() {
  const appVersion = useAppVersion();
  const [theme, setTheme] = useState<ThemeMode>(() => AppPrefs.getTheme());
  const [gate, setGate] = useState<AppGate>('splash');
  const [session, setSession] = useState<SessionMeta | null>(null);
  const [appLockEnabled, setAppLockEnabled] = useState<boolean>(() => AppPrefs.isAppLockEnabled());
  const [hideInRecents, setHideInRecents] = useState<boolean>(() => AppPrefs.isHideInRecentsEnabled());
  const [periodTimings, setPeriodTimings] = useState<PeriodTimingsConfig>(() =>
    AppPrefs.getPeriodTimings()
  );
  const [lockError, setLockError] = useState<string | null>(null);

  const [tab, setTab] = useState<TabId>('home');
  const [slideDir, setSlideDir] = useState<'left' | 'right'>('right');
  const [swipeDx, setSwipeDx] = useState(0);
  const [swipeProgress, setSwipeProgress] = useState<number | null>(null);
  const [isSwipingContent, setIsSwipingContent] = useState(false);
  const [attendanceSub, setAttendanceSub] = useState<'subjects' | 'calendar' | 'duty'>('subjects');
  const [academicsSub, setAcademicsSub] = useState<AcademicsSection>('results');
  const [moreSub, setMoreSub] = useState<MoreSection>('menu');
  const moreHistoryRef = useRef<MoreSection[]>([]);
  const [collegePickerOpen, setCollegePickerOpen] = useState(false);

  // Tab history stack & double-back exit tracking
  const tabHistoryRef = useRef<TabId[]>([]);
  const openedAcademicsFromHomeRef = useRef(false);
  const lastExitPressRef = useRef(0);
  const backHandlerRef = useRef<() => void>(() => {});
  const loadedCalendarMonthsRef = useRef<Set<string>>(new Set());

  // Modals & transient messages
  const [paymentModalOpen, setPaymentModalOpen] = useState(false);
  const [timingsModalOpen, setTimingsModalOpen] = useState(false);
  const [surveyDisclaimerDismissed, setSurveyDisclaimerDismissed] = useState(false);
  const [pendingSurveyLaunch, setPendingSurveyLaunch] = useState<{
    mode: 'spa' | 'classic';
    survey?: SurveyItem;
  } | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  // Live clock for NOW/NEXT class updates
  const [now, setNow] = useState(() => new Date());

  // Synced EtLab data (never hardcoded mock data)
  const [loading, setLoading] = useState(false);
  const [updatedAt, setUpdatedAt] = useState<number | null>(null);
  const [profile, setProfile] = useState<StudentProfile | null>(null);
  const [attendance, setAttendance] = useState<SubjectAttendance[]>([]);
  const [attUnsupported, setAttUnsupported] = useState(false);
  const [dutyLeaves, setDutyLeaves] = useState<DutyLeaveData | null>(null);
  const [dayRecords, setDayRecords] = useState<Record<string, AttendanceDayRecord[]>>({});
  const [calendarYear, setCalendarYear] = useState(() => new Date().getFullYear());
  const [calendarMonth, setCalendarMonth] = useState(() => new Date().getMonth() + 1);
  const [timetable, setTimetable] = useState<DayTimetable[]>([]);
  const [ttUnsupported, setTtUnsupported] = useState(false);
  const [results, setResults] = useState<UniversityResultsData | null>(null);
  const [resultsUnsupported, setResultsUnsupported] = useState(false);
  const [internalMarks, setInternalMarks] = useState<InternalMarkItem[]>([]);
  const [evaluations, setEvaluations] = useState<EvaluationsData | null>(null);
  const [evalsUnsupported, setEvalsUnsupported] = useState(false);
  const [materials, setMaterials] = useState<StudyMaterialItem[]>([]);
  const [materialsUnsupported, setMaterialsUnsupported] = useState(false);
  const [surveys, setSurveys] = useState<SurveyItem[]>([]);
  const [surveysUnsupported, setSurveysUnsupported] = useState(false);
  const [hallTickets, setHallTickets] = useState<HallTicketItem[]>([]);
  const [hallTicketsUnsupported, setHallTicketsUnsupported] = useState(false);
  const [fees, setFees] = useState<FeesData | null>(null);
  const [feesUnsupported, setFeesUnsupported] = useState(false);
  const [notices, setNotices] = useState<NoticeItem[]>([]);
  const [circulars, setCirculars] = useState<CircularItem[]>([]);
  const [activity, setActivity] = useState<ActivityPointsData | null>(null);
  const [activityUnsupported, setActivityUnsupported] = useState(false);
  const [requests, setRequests] = useState<{
    leaves: RequestRecord[];
    certificates: RequestRecord[];
    grievances: RequestRecord[];
    supported: { leaves: boolean; certificates: boolean; grievances: boolean };
  } | null>(null);
  const [teachers, setTeachers] = useState<TeacherItem[]>([]);

  // Pull-to-refresh & horizontal tab swipe tracking
  const touchStartY = useRef<number | null>(null);
  const swipeViewportRef = useRef<HTMLDivElement | null>(null);
  const swipeRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    startTime: number;
    locked: 'none' | 'horizontal' | 'vertical';
    width: number;
  } | null>(null);
  const toastTimer = useRef<number | null>(null);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    if (toastTimer.current) window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(null), 3200);
  }, []);

  // Theme & Capacitor SystemBars sync
  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    const bgHex = theme === 'dark' ? '#000000' : '#f2f2f4';
    document.documentElement.style.backgroundColor = bgHex;
    document.body.style.backgroundColor = bgHex;
    document.documentElement.style.backgroundImage = 'none';
    document.body.style.backgroundImage = 'none';
    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) metaTheme.setAttribute('content', bgHex);
    AppPrefs.setTheme(theme);

    if (Capacitor.getPlatform() === 'android') {
      void SystemBars.setStyle({
        style: theme === 'dark' ? SystemBarsStyle.Dark : SystemBarsStyle.Light,
      }).catch(() => {});
      void AppSecurity.setWindowBackground(bgHex);
    }
  }, [theme]);

  // Apply FLAG_SECURE privacy setting
  useEffect(() => {
    void AppSecurity.setSecureScreen(hideInRecents);
  }, [hideInRecents]);

  // Live clock tick every 30s
  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 30000);
    return () => window.clearInterval(id);
  }, []);

  // Detect soft keyboard (IME) opening to hide floating bottom nav bar cleanly.
  // Orientation-aware so rotating into landscape never triggers a false positive.
  useEffect(() => {
    const vv = window.visualViewport;
    if (!vv) return;
    let baselineHeight = Math.max(window.innerHeight, vv.height);
    let lastOrientation = window.innerWidth >= window.innerHeight ? 'landscape' : 'portrait';
    const update = () => {
      const nextOrientation = window.innerWidth >= window.innerHeight ? 'landscape' : 'portrait';
      if (nextOrientation !== lastOrientation || vv.height > baselineHeight) {
        lastOrientation = nextOrientation;
        baselineHeight = vv.height;
      }
      const keyboardOpen = baselineHeight - vv.height > 150;
      document.body.classList.toggle('keyboard-open', keyboardOpen);
    };
    vv.addEventListener('resize', update);
    window.addEventListener('orientationchange', update);
    return () => {
      vv.removeEventListener('resize', update);
      window.removeEventListener('orientationchange', update);
      document.body.classList.remove('keyboard-open');
    };
  }, []);

  const resetAcademicState = useCallback(() => {
    setProfile(null);
    setAttendance([]);
    setAttUnsupported(false);
    setDutyLeaves(null);
    setDayRecords({});
    loadedCalendarMonthsRef.current.clear();
    setTimetable([]);
    setTtUnsupported(false);
    setResults(null);
    setResultsUnsupported(false);
    setInternalMarks([]);
    setEvaluations(null);
    setEvalsUnsupported(false);
    setMaterials([]);
    setMaterialsUnsupported(false);
    setSurveys([]);
    setSurveysUnsupported(false);
    setHallTickets([]);
    setHallTicketsUnsupported(false);
    setFees(null);
    setFeesUnsupported(false);
    setNotices([]);
    setCirculars([]);
    setActivity(null);
    setActivityUnsupported(false);
    setRequests(null);
    setTeachers([]);
    setUpdatedAt(null);
    setSurveyDisclaimerDismissed(false);
  }, []);

  const handleSignOut = useCallback(async () => {
    await etlabApi.logout();
    etlabApi.clearSession();
    await SecureVault.clearAllAppData();
    await SurveyBridge.clearWebViewData();
    DataCache.clearForSignOut();
    setSession(null);
    resetAcademicState();
    tabHistoryRef.current = [];
    setTab('home');
    setAttendanceSub('subjects');
    setAcademicsSub('results');
    setMoreSub('menu');
    moreHistoryRef.current = [];
    setCollegePickerOpen(false);
    setGate(AppPrefs.isNoticeAccepted() ? 'login' : 'notice');
    showToast('Signed out and cleared local session.');
  }, [resetAcademicState, showToast]);

  const handleSessionExpired = useCallback(() => {
    void handleSignOut();
    showToast('Session expired — please sign in again.');
  }, [handleSignOut, showToast]);

  const loadAllData = useCallback(async (forceRefresh = false) => {
    setLoading(true);
    if (forceRefresh) {
      loadedCalendarMonthsRef.current.clear();
    }
    try {
      const profileRes = await etlabApi.getProfile(forceRefresh).catch((err) => {
        if (err instanceof SessionExpiredError || err instanceof PaymentBlockedError) throw err;
        return null;
      });
      if (profileRes) {
        setProfile(profileRes.data);
        setUpdatedAt(profileRes.updatedAt);
      }
      const semId = profileRes?.data.semId;

      const tasks = await Promise.allSettled([
        etlabApi.getAttendanceBySubject(semId, forceRefresh),
        etlabApi.getDutyLeaves(forceRefresh),
        etlabApi.getTimetable(undefined, forceRefresh),
        etlabApi.getUniversityResults(undefined, forceRefresh),
        etlabApi.getInternalResults(semId, forceRefresh),
        etlabApi.getEvaluations(semId, forceRefresh),
        etlabApi.getStudyMaterials(semId, forceRefresh),
        etlabApi.getSurveys(semId, forceRefresh),
        etlabApi.getHallTickets(forceRefresh),
        etlabApi.getFees(forceRefresh),
        etlabApi.getNoticesAndCirculars(forceRefresh),
        etlabApi.getActivityPoints(forceRefresh),
        etlabApi.getRequestsOverview(forceRefresh),
        etlabApi.getTeachers(semId, forceRefresh),
      ]);

      const [
        attR,
        dlR,
        ttR,
        univR,
        intR,
        evalR,
        matR,
        survR,
        htR,
        feeR,
        ncR,
        actR,
        reqR,
        tchR,
      ] = tasks;

      if (attR.status === 'fulfilled') {
        setAttendance(attR.value.data);
        setAttUnsupported(false);
        setUpdatedAt(attR.value.updatedAt);
      } else if (attR.reason instanceof UnsupportedModuleError) {
        setAttUnsupported(true);
      }

      if (dlR.status === 'fulfilled') setDutyLeaves(dlR.value.data);
      else setDutyLeaves(null);

      if (ttR.status === 'fulfilled') {
        setTimetable(ttR.value.data);
        setTtUnsupported(false);
      } else if (ttR.reason instanceof UnsupportedModuleError) {
        setTtUnsupported(true);
      }

      if (univR.status === 'fulfilled') {
        setResults(univR.value.data);
        setResultsUnsupported(false);
      } else if (univR.reason instanceof UnsupportedModuleError) {
        setResultsUnsupported(true);
      }

      if (intR.status === 'fulfilled') setInternalMarks(intR.value.data);

      if (evalR.status === 'fulfilled') {
        setEvaluations(evalR.value.data);
        setEvalsUnsupported(false);
      } else if (evalR.reason instanceof UnsupportedModuleError) {
        setEvalsUnsupported(true);
      }

      if (matR.status === 'fulfilled') {
        setMaterials(matR.value.data);
        setMaterialsUnsupported(false);
      } else if (matR.reason instanceof UnsupportedModuleError) {
        setMaterialsUnsupported(true);
      }

      if (survR.status === 'fulfilled') {
        setSurveys(survR.value.data);
        setSurveysUnsupported(false);
      } else if (survR.reason instanceof UnsupportedModuleError) {
        setSurveysUnsupported(true);
      }

      if (htR.status === 'fulfilled') {
        setHallTickets(htR.value.data);
        setHallTicketsUnsupported(false);
      } else if (htR.reason instanceof UnsupportedModuleError) {
        setHallTicketsUnsupported(true);
      }

      if (feeR.status === 'fulfilled') {
        setFees(feeR.value.data);
        setFeesUnsupported(false);
      } else if (feeR.reason instanceof UnsupportedModuleError) {
        setFeesUnsupported(true);
      }

      if (ncR.status === 'fulfilled') {
        setNotices(ncR.value.data.notices);
        setCirculars(ncR.value.data.circulars);
      }

      if (actR.status === 'fulfilled') {
        setActivity(actR.value.data);
        setActivityUnsupported(false);
      } else if (actR.reason instanceof UnsupportedModuleError) {
        setActivityUnsupported(true);
      }

      if (reqR.status === 'fulfilled') {
        setRequests(reqR.value.data);
      }

      if (tchR.status === 'fulfilled') {
        setTeachers(tchR.value.data);
      }
    } catch (err) {
      if (err instanceof PaymentBlockedError) setPaymentModalOpen(true);
      else if (err instanceof SessionExpiredError) handleSessionExpired();
      else showToast(err instanceof Error ? err.message : 'Refresh failed.');
    } finally {
      setLoading(false);
    }
  }, [handleSessionExpired, showToast]);

  const loadCalendarMonth = useCallback(
    async (year: number, month: number, force = false) => {
      const monthKey = `${year}-${month}-${profile?.semId || 'cur'}`;
      if (!force && loadedCalendarMonthsRef.current.has(monthKey)) return;
      loadedCalendarMonthsRef.current.add(monthKey);
      setCalendarYear(year);
      setCalendarMonth(month);
      try {
        const res = await etlabApi.getAttendanceByDay(year, month, profile?.semId, force);
        setDayRecords(res.data || {});
      } catch {
        // Keep monthKey marked as attempted so empty/unsupported responses never cause an infinite retry loop
        setDayRecords({});
      }
    },
    [profile?.semId]
  );

  // Load current month calendar dots ONCE per (year, month, semId) when entering Attendance tab
  useEffect(() => {
    if (gate === 'ready' && tab === 'attendance') {
      void loadCalendarMonth(calendarYear, calendarMonth, false);
    }
  }, [gate, tab, calendarYear, calendarMonth, loadCalendarMonth]);

  const triggerBiometricUnlock = useCallback(async () => {
    setLockError(null);
    const res = await AppSecurity.authenticateBiometric();
    if (res.authenticated) {
      setGate('ready');
      void loadAllData(false);
    } else if (res.cancelled) {
      setLockError('Unlock cancelled. Tap Unlock Now to try again.');
    } else {
      setLockError(res.error || 'Biometric verification failed.');
    }
  }, [loadAllData]);

  // Lock again on background resume when App Lock is enabled
  useEffect(() => {
    const onVisibility = () => {
      if (document.visibilityState === 'hidden' && gate === 'ready' && appLockEnabled && session) {
        setGate('locked');
      }
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => document.removeEventListener('visibilitychange', onVisibility);
  }, [gate, appLockEnabled, session]);

  // Boot sequence after splash finishes
  const handleSplashDone = useCallback(async () => {
    if (!AppPrefs.isNoticeAccepted()) {
      setGate('notice');
      return;
    }
    const meta = AppPrefs.getSessionMeta();
    const token = await SecureVault.getToken();
    if (meta && token) {
      etlabApi.configure({
        token,
        instituteId: meta.instituteId,
        apiOrigin: meta.apiOrigin,
        extraDomains: meta.instituteDomains,
        onSessionExpired: handleSessionExpired,
        onPaymentBlocked: () => setPaymentModalOpen(true),
      });
      setSession(meta);
      if (AppPrefs.isAppLockEnabled()) {
        setGate('locked');
        void triggerBiometricUnlock();
      } else {
        setGate('ready');
        void loadAllData(false);
      }
      return;
    }
    setGate('login');
  }, [handleSessionExpired, loadAllData, triggerBiometricUnlock]);

  const handleNoticeAccept = () => {
    AppPrefs.setNoticeAccepted(true);
    setGate('login');
  };

  const handleAuthenticated = async (payload: {
    token: string;
    institute: Institute;
    username: string;
    studentName?: string;
    studentPhoto?: string;
    apiOrigin: string;
  }): Promise<void> => {
    if (!payload.token || !payload.token.trim()) {
      throw new Error('EtLab did not return a valid session token.');
    }

    // Persist AND verify encrypted token inside Android Keystore before leaving Login.
    // If Keystore throws or returns null, throw so LoginScreen keeps fields & displays the error.
    try {
      await SecureVault.setToken(payload.token);
      const verified = await SecureVault.getToken();
      if (!verified) {
        throw new Error('Encrypted session storage returned empty after saving token.');
      }
    } catch (err) {
      const detail = err instanceof Error ? err.message : String(err);
      throw new Error(`Could not save session securely: ${detail}`);
    }

    const portalOrigin =
      payload.institute.domains.find((d) => d.endsWith('.etlab.in') || d.endsWith('.etlab.app'))
        ? `https://${payload.institute.domains.find((d) => d.endsWith('.etlab.in') || d.endsWith('.etlab.app'))}`
        : 'https://students.etlab.app';

    const meta: SessionMeta = {
      instituteId: payload.institute.id,
      instituteName: payload.institute.name,
      username: payload.username,
      studentName: payload.studentName,
      studentPhoto: payload.studentPhoto,
      apiOrigin: payload.apiOrigin,
      portalOrigin,
      instituteDomains: payload.institute.domains || [],
      signedInAt: Date.now(),
    };
    AppPrefs.setSessionMeta(meta);
    etlabApi.configure({
      token: payload.token,
      instituteId: meta.instituteId,
      apiOrigin: meta.apiOrigin,
      extraDomains: meta.instituteDomains,
      onSessionExpired: handleSessionExpired,
      onPaymentBlocked: () => setPaymentModalOpen(true),
    });
    tabHistoryRef.current = [];
    setSession(meta);
    setTab('home');
    setAttendanceSub('subjects');
    setAcademicsSub('results');
    setMoreSub('menu');
    moreHistoryRef.current = [];
    setGate('ready');
    void loadAllData(true);
  };

  const handleToggleAppLock = async (next: boolean) => {
    if (next) {
      const cap = await AppSecurity.canUseBiometric();
      if (!cap.available && Capacitor.getPlatform() === 'android') {
        showToast(cap.reason || 'Set up a device lock screen (PIN/biometric) first.');
        return;
      }
    }
    setAppLockEnabled(next);
    AppPrefs.setAppLockEnabled(next);
    showToast(next ? 'App Lock enabled.' : 'App Lock disabled.');
  };

  const handleToggleHideRecents = (next: boolean) => {
    setHideInRecents(next);
    AppPrefs.setHideInRecentsEnabled(next);
    showToast(next ? 'Screen privacy enabled (FLAG_SECURE).' : 'Screen privacy disabled.');
  };

  const handleClearCache = () => {
    DataCache.clearAcademicCache();
    showToast('Local academic cache cleared.');
  };

  const handleOpenSafeLink = async (url: string) => {
    const res = await AppSecurity.openSafeExternalUrl(url, session?.instituteDomains || []);
    if (res.blockedPayment) {
      setPaymentModalOpen(true);
    } else if (!res.opened && res.error) {
      showToast(res.error);
    }
  };

  const launchNativeSurvey = async (
    mode: 'spa' | 'classic',
    dismissed: boolean,
    survey?: SurveyItem
  ) => {
    if (!session) return;
    const classicUrl = resolveClassicSurveyUrl({
      id: session.instituteId,
      domains: session.instituteDomains,
    });
    const resolved =
      mode === 'classic' && classicUrl
        ? resolveSurveyPortalUrl(
            { id: session.instituteId, domains: session.instituteDomains },
            survey?.portalUrl || classicUrl
          )
        : resolveSurveyPortalUrl(
            { id: session.instituteId, domains: session.instituteDomains },
            survey?.portalUrl
          );

    const queue = surveys
      .filter((s) => s.isOpen)
      .map((s) => ({
        id: String(s.id),
        name: s.teacherNames || s.name,
        subject: s.subject,
        url: s.portalUrl,
      }));

    try {
      const result = await SurveyBridge.openSurvey({
        url: resolved.url,
        fallbackUrl: mode === 'spa' ? classicUrl || undefined : 'https://students.etlab.app/surveys',
        title: survey?.name || 'Survey Helper',
        allowedHosts: resolved.allowedHosts,
        theme,
        sessionDisclaimerDismissed: dismissed,
        teacherQueue: queue,
      });
      if (result.disclaimerDismissedForSession) {
        setSurveyDisclaimerDismissed(true);
      }
      if (result.blockedPaymentAttempt) {
        setPaymentModalOpen(true);
      }
      if (result.completedCount > 0) {
        showToast(`Submitted ${result.completedCount} survey response(s).`);
        void loadAllData(true);
      }
    } catch (err) {
      if (err instanceof Error && err.message === 'NATIVE_WEBVIEW_REQUIRED') {
        showToast('The embedded Survey WebView Helper runs on Android APK builds.');
      } else {
        showToast(err instanceof Error ? err.message : 'Could not open Survey Helper.');
      }
    }
  };

  const handleRequestSurvey = (mode: 'spa' | 'classic', survey?: SurveyItem) => {
    if (!surveyDisclaimerDismissed) {
      setPendingSurveyLaunch({ mode, survey });
      return;
    }
    void launchNativeSurvey(mode, true, survey);
  };

  const handleSelectResultSem = async (semPos: number) => {
    try {
      const res = await etlabApi.getUniversityResults(semPos, false);
      setResults(res.data);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not load semester results.');
    }
  };

  const switchTab = useCallback(
    (targetTab: TabId, recordHistory = true) => {
      if (targetTab === tab) return;
      if (recordHistory) {
        const stack = tabHistoryRef.current;
        if (stack[stack.length - 1] !== tab) {
          tabHistoryRef.current = [...stack.slice(-15), tab];
        }
      }
      const prevIdx = NAV_ITEMS.findIndex((i) => i.id === tab);
      const nextIdx = NAV_ITEMS.findIndex((i) => i.id === targetTab);
      setSlideDir(nextIdx >= prevIdx ? 'right' : 'left');
      setTab(targetTab);
      if (targetTab === 'more') {
        setMoreSub('menu');
        moreHistoryRef.current = [];
      }
      if (targetTab !== 'academics') {
        openedAcademicsFromHomeRef.current = false;
      }
    },
    [tab]
  );

  const navigateMoreSection = useCallback(
    (next: MoreSection) => {
      if (next === moreSub) return;
      if (next === 'menu') {
        moreHistoryRef.current = [];
        setMoreSub('menu');
        return;
      }
      moreHistoryRef.current = [...moreHistoryRef.current.slice(-10), moreSub];
      setMoreSub(next);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    },
    [moreSub]
  );

  const goBackMoreSection = useCallback(() => {
    const stack = moreHistoryRef.current;
    if (stack.length === 0) {
      setMoreSub('menu');
    } else {
      const previous = stack[stack.length - 1];
      moreHistoryRef.current = stack.slice(0, -1);
      setMoreSub(previous);
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const handleNavigate = (targetTab: TabId, sub?: string) => {
    const fromHome = tab === 'home';
    switchTab(targetTab, true);
    if (targetTab === 'academics' && sub) {
      setAcademicsSub(sub as AcademicsSection);
      openedAcademicsFromHomeRef.current = fromHome;
    } else {
      openedAcademicsFromHomeRef.current = false;
    }
    if (targetTab === 'more') {
      const targetSub = (sub as MoreSection) || 'menu';
      setMoreSub(targetSub);
      moreHistoryRef.current = targetSub === 'menu' ? [] : ['menu'];
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  // Keep latest Back-button handler in a ref so only ONE native listener is registered.
  backHandlerRef.current = () => {
    // 1. Open modals / overlays / college picker bottom sheet
    if (timingsModalOpen) {
      setTimingsModalOpen(false);
      return;
    }
    if (paymentModalOpen) {
      setPaymentModalOpen(false);
      return;
    }
    if (pendingSurveyLaunch) {
      setPendingSurveyLaunch(null);
      return;
    }
    if (collegePickerOpen) {
      setCollegePickerOpen(false);
      return;
    }

    if (gate === 'ready') {
      // 2. Sub-sections inside active tab
      if (tab === 'more' && moreSub !== 'menu') {
        goBackMoreSection();
        return;
      }
      if (tab === 'academics' && academicsSub !== 'results' && !openedAcademicsFromHomeRef.current) {
        setAcademicsSub('results');
        return;
      }
      if (tab === 'attendance' && attendanceSub !== 'subjects') {
        setAttendanceSub('subjects');
        return;
      }

      // 3. Tab history stack pop (updates water droplet smoothly)
      const stack = tabHistoryRef.current;
      if (stack.length > 0) {
        const previousTab = stack[stack.length - 1];
        tabHistoryRef.current = stack.slice(0, -1);
        openedAcademicsFromHomeRef.current = false;
        switchTab(previousTab, false);
        window.scrollTo({ top: 0, behavior: 'smooth' });
        return;
      }

      // 4. Fallback: non-Home tab with empty history -> Home
      if (tab !== 'home') {
        switchTab('home', false);
        window.scrollTo({ top: 0, behavior: 'smooth' });
        return;
      }
    }

    // 5. On Home (or root auth gate) with empty history -> double-press within 2s to exit
    const nowMs = Date.now();
    if (nowMs - lastExitPressRef.current < 2000) {
      void CapacitorApp.exitApp();
      return;
    }
    lastExitPressRef.current = nowMs;
    showToast('Press back again to exit');
  };

  useEffect(() => {
    if (Capacitor.getPlatform() !== 'android') return;
    let disposed = false;
    let removeFn: (() => Promise<void>) | null = null;

    void CapacitorApp.addListener('backButton', () => {
      backHandlerRef.current();
    }).then((handle) => {
      if (disposed) {
        void handle.remove();
      } else {
        removeFn = () => handle.remove();
      }
    });

    return () => {
      disposed = true;
      if (removeFn) void removeFn();
    };
  }, []);

  const onTouchStart = (e: React.TouchEvent) => {
    if (window.scrollY <= 4) {
      touchStartY.current = e.touches[0]?.clientY ?? null;
    }
  };
  const onTouchEnd = (e: React.TouchEvent) => {
    if (touchStartY.current === null || loading) return;
    const endY = e.changedTouches[0]?.clientY ?? 0;
    if (endY - touchStartY.current > 84 && window.scrollY <= 4) {
      void loadAllData(true);
    }
    touchStartY.current = null;
  };

  const resetSwipeState = useCallback(() => {
    const s = swipeRef.current;
    const vp = swipeViewportRef.current;
    if (s && vp) {
      try {
        if (vp.hasPointerCapture(s.pointerId)) vp.releasePointerCapture(s.pointerId);
      } catch {
        // Ignore NotFoundError on interrupted touch
      }
    }
    swipeRef.current = null;
    setIsSwipingContent(false);
    setSwipeDx(0);
    setSwipeProgress(null);
  }, []);

  // Safety cleanup: never leave swipe gesture locked on window blur / backgrounding
  useEffect(() => {
    const onVisibility = () => {
      if (document.visibilityState !== 'visible') resetSwipeState();
    };
    window.addEventListener('blur', resetSwipeState);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.removeEventListener('blur', resetSwipeState);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [resetSwipeState]);

  // --- Gate Screens ---
  if (gate === 'splash') {
    return <SplashScreen onDone={() => void handleSplashDone()} />;
  }

  if (gate === 'notice') {
    return (
      <>
        <div className="auth-screen" />
        <UnofficialNoticeModal onAccept={handleNoticeAccept} />
      </>
    );
  }

  if (gate === 'login' || !session) {
    return (
      <LoginScreen
        pickerOpen={collegePickerOpen}
        onPickerOpenChange={setCollegePickerOpen}
        onAuthenticated={handleAuthenticated}
      />
    );
  }

  if (gate === 'locked') {
    return (
      <AppLockOverlay
        error={lockError}
        onUnlock={() => void triggerBiometricUnlock()}
        onSignOut={() => void handleSignOut()}
      />
    );
  }

  // --- Authenticated 5-Tab Frosted Shell ---
  const tabTitle: Record<TabId, string> = {
    home: 'Unofficial EtLab',
    attendance: 'Attendance',
    timetable: 'Timetable',
    academics: 'Academics',
    more: 'More',
  };

  const shouldIgnoreSwipeTarget = (target: EventTarget | null): boolean => {
    if (!(target instanceof Element)) return false;
    return Boolean(
      target.closest(
        'input, textarea, select, button, a, [role="tablist"], .segment-scroll, .period-strip, .live-day-pills, .college-list, table, .etclient-table-scroll, [data-no-swipe]'
      )
    );
  };

  const onSwipePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    if (shouldIgnoreSwipeTarget(e.target)) return;
    const width = swipeViewportRef.current?.getBoundingClientRect().width || window.innerWidth || 360;
    swipeRef.current = {
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      startTime: performance.now(),
      locked: 'none',
      width,
    };
  };

  const onSwipePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const s = swipeRef.current;
    if (!s || s.pointerId !== e.pointerId) return;
    const dx = e.clientX - s.startX;
    const dy = e.clientY - s.startY;
    if (s.locked === 'none') {
      if (Math.abs(dx) > Math.abs(dy) * 1.4 && Math.abs(dx) > 12) {
        s.locked = 'horizontal';
        setIsSwipingContent(true);
        try {
          e.currentTarget.setPointerCapture(e.pointerId);
        } catch {
          // Ignore WebView capture quirks
        }
      } else if (Math.abs(dy) > 12 && Math.abs(dy) > Math.abs(dx)) {
        s.locked = 'vertical';
        return;
      } else {
        return;
      }
    }
    if (s.locked !== 'horizontal') return;

    const currentIdx = Math.max(0, NAV_ITEMS.findIndex((i) => i.id === tab));
    const atStart = currentIdx === 0 && dx > 0;
    const atEnd = currentIdx === NAV_ITEMS.length - 1 && dx < 0;
    const dampedDx = atStart || atEnd ? dx * 0.28 : dx;
    const frac = -dampedDx / Math.max(1, s.width);
    setSwipeDx(dampedDx);
    setSwipeProgress(Math.max(0, Math.min(NAV_ITEMS.length - 1, currentIdx + frac)));
  };

  const finishSwipe = (e: React.PointerEvent<HTMLDivElement>, cancelled: boolean) => {
    const s = swipeRef.current;
    if (!s || s.pointerId !== e.pointerId) return;
    try {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    } catch {
      // Ignore
    }
    swipeRef.current = null;
    if (s.locked !== 'horizontal') {
      setIsSwipingContent(false);
      setSwipeProgress(null);
      return;
    }

    const dx = e.clientX - s.startX;
    const dt = Math.max(1, performance.now() - s.startTime);
    const velocity = dx / dt;
    const currentIdx = Math.max(0, NAV_ITEMS.findIndex((i) => i.id === tab));
    const passedThreshold = Math.abs(dx) > s.width * 0.22;
    const isFlick = Math.abs(dx) > 48 && Math.abs(velocity) > 0.35;

    setIsSwipingContent(false);
    setSwipeDx(0);
    setSwipeProgress(null);

    if (!cancelled && (passedThreshold || isFlick)) {
      const nextIdx = dx < 0 ? currentIdx + 1 : currentIdx - 1;
      const clampedIdx = Math.max(0, Math.min(NAV_ITEMS.length - 1, nextIdx));
      if (clampedIdx !== currentIdx) {
        switchTab(NAV_ITEMS[clampedIdx].id);
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }
    }
  };

  const swipeOpacity = isSwipingContent
    ? Math.max(0.72, 1 - Math.abs(swipeDx) / (window.innerWidth * 2.2))
    : 1;

  return (
    <div className="app-shell" onTouchStart={onTouchStart} onTouchEnd={onTouchEnd}>
      <header className="app-header">
        <div className="app-header__left">
          <BrandLogo size={34} />
          <div style={{ minWidth: 0 }}>
            <h1 className="app-header__title">{tabTitle[tab]}</h1>
            <div className="app-header__subtitle">{session.instituteName}</div>
          </div>
        </div>
        <div className="app-header__actions">
          <button
            type="button"
            className="icon-btn"
            aria-label="Refresh college data"
            disabled={loading}
            onClick={() => void loadAllData(true)}
          >
            <RefreshCw size={18} className={loading ? 'spin' : ''} />
          </button>
        </div>
      </header>

      <div
        ref={swipeViewportRef}
        className="swipe-viewport"
        onPointerDown={onSwipePointerDown}
        onPointerMove={onSwipePointerMove}
        onPointerUp={(e) => finishSwipe(e, false)}
        onPointerCancel={(e) => finishSwipe(e, true)}
      >
      <main
        key={tab}
        className={`app-main${isSwipingContent ? '' : ` tab-slide-${slideDir}`}`}
        style={
          isSwipingContent
            ? {
                transform: `translate3d(${swipeDx.toFixed(1)}px, 0, 0)`,
                opacity: swipeOpacity,
                transition: 'none',
              }
            : undefined
        }
      >
        <ErrorBoundary resetKey={tab} onGoHome={() => switchTab('home')}>
        {tab === 'home' && (
          <HomeView
            profile={profile}
            attendance={attendance}
            timetable={timetable}
            periodTimings={periodTimings}
            notices={notices}
            assignments={evaluations?.assignments || []}
            surveys={surveys}
            loading={loading}
            updatedAt={updatedAt}
            onNavigate={handleNavigate}
            onOpenPeriodTimings={() => setTimingsModalOpen(true)}
            now={now}
          />
        )}

        {tab === 'attendance' && (
          <AttendanceView
            subView={attendanceSub}
            onChangeSubView={setAttendanceSub}
            subjects={attendance}
            dutyLeaves={dutyLeaves}
            dayRecords={dayRecords}
            calendarYear={calendarYear}
            calendarMonth={calendarMonth}
            onChangeCalendarMonth={(y, m) => void loadCalendarMonth(y, m, true)}
            loading={loading}
            unsupported={attUnsupported}
          />
        )}

        {tab === 'timetable' && (
          <TimetableView
            schedules={timetable}
            periodTimings={periodTimings}
            loading={loading}
            unsupported={ttUnsupported}
            now={now}
          />
        )}

        {tab === 'academics' && (
          <AcademicsView
            section={academicsSub}
            onChangeSection={(next) => {
              openedAcademicsFromHomeRef.current = false;
              setAcademicsSub(next);
            }}
            results={results}
            resultsUnsupported={resultsUnsupported}
            onSelectResultSem={(pos) => void handleSelectResultSem(pos)}
            internalMarks={internalMarks}
            evaluations={evaluations}
            evalsUnsupported={evalsUnsupported}
            materials={materials}
            materialsUnsupported={materialsUnsupported}
            subjects={attendance}
            teachers={teachers}
            surveys={surveys}
            surveysUnsupported={surveysUnsupported}
            hallTickets={hallTickets}
            hallTicketsUnsupported={hallTicketsUnsupported}
            onOpenSurvey={handleRequestSurvey}
            onOpenSafeLink={(url) => void handleOpenSafeLink(url)}
            onPaymentBlocked={() => setPaymentModalOpen(true)}
            onRefresh={() => void loadAllData(true)}
            loading={loading}
          />
        )}

        {tab === 'more' && (
          <MoreView
            section={moreSub}
            onChangeSection={navigateMoreSection}
            onBackSection={goBackMoreSection}
            profile={profile}
            teachers={teachers}
            session={session}
            fees={fees}
            feesUnsupported={feesUnsupported}
            notices={notices}
            circulars={circulars}
            activity={activity}
            activityUnsupported={activityUnsupported}
            requests={requests}
            theme={theme}
            appVersion={appVersion}
            appLockEnabled={appLockEnabled}
            hideInRecents={hideInRecents}
            onToggleTheme={() => setTheme((t) => (t === 'light' ? 'dark' : 'light'))}
            onToggleAppLock={(n) => void handleToggleAppLock(n)}
            onToggleHideRecents={handleToggleHideRecents}
            onOpenPeriodTimings={() => setTimingsModalOpen(true)}
            onClearCache={handleClearCache}
            onSignOut={() => void handleSignOut()}
            onOpenSafeLink={(url) => void handleOpenSafeLink(url)}
            onPaymentBlocked={() => setPaymentModalOpen(true)}
          />
        )}
        </ErrorBoundary>
      </main>
      </div>

      {/* Floating Liquid Frosted 5-Tab Bottom Bar (Tap + Slide Water Droplet) */}
      <LiquidBottomNav
        activeTab={tab}
        onSelectTab={(next) => {
          switchTab(next);
          window.scrollTo({ top: 0, behavior: 'smooth' });
        }}
        externalProgress={swipeProgress}
      />

      {/* Contextual Modals */}
      {paymentModalOpen && <PaymentBlockedModal onClose={() => setPaymentModalOpen(false)} />}

      {timingsModalOpen && (
        <PeriodTimingsModal
          timings={periodTimings}
          portalHasPeriod7={timetable.some((d) => d.periods.some((p) => Number(p.hour) >= 7))}
          onClose={() => setTimingsModalOpen(false)}
          onReset={() => {
            const fresh = AppPrefs.resetPeriodTimings();
            setPeriodTimings(fresh);
            showToast('Period timings reset to defaults.');
          }}
          onSave={(next) => {
            AppPrefs.setPeriodTimings(next);
            setPeriodTimings(next);
            setTimingsModalOpen(false);
            showToast('Period timings saved locally.');
          }}
        />
      )}

      {pendingSurveyLaunch && (
        <SurveyQuickFillDisclaimerModal
          onCancel={() => setPendingSurveyLaunch(null)}
          onContinue={(dismissForSession) => {
            const next = pendingSurveyLaunch;
            setPendingSurveyLaunch(null);
            if (dismissForSession) setSurveyDisclaimerDismissed(true);
            void launchNativeSurvey(next.mode, dismissForSession, next.survey);
          }}
        />
      )}

      {toast && (
        <div
          role="status"
          aria-live="polite"
          style={{
            position: 'fixed',
            left: '50%',
            bottom: 'calc(var(--content-bottom-space) - 10px)',
            transform: 'translateX(-50%)',
            zIndex: 90,
            maxWidth: 'calc(100vw - 32px)',
            padding: '10px 16px',
            borderRadius: '999px',
            background: 'var(--glass-modal-bg)',
            border: '1px solid var(--glass-border)',
            boxShadow: 'var(--glass-shadow-lg)',
            backdropFilter: 'blur(20px)',
            WebkitBackdropFilter: 'blur(20px)',
            fontSize: 'var(--text-xs)',
            fontWeight: 600,
            textAlign: 'center',
          }}
        >
          {toast}
        </div>
      )}
    </div>
  );
}
