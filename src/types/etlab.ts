export type ThemeMode = 'light' | 'dark';

export type TabId = 'home' | 'attendance' | 'timetable' | 'academics' | 'more';

export type AcademicsSection =
  | 'results'
  | 'internals'
  | 'assignments'
  | 'materials'
  | 'courses'
  | 'surveys'
  | 'exams';

export type MoreSection =
  | 'menu'
  | 'fees'
  | 'notices'
  | 'activity'
  | 'requests'
  | 'profile'
  | 'settings'
  | 'about'
  | 'network';

export interface Institute {
  id: string;
  name: string;
  shortName?: string;
  apiBaseUrl?: string;
  domains: string[];
  keywords: string[];
}

export interface SessionMeta {
  instituteId: string;
  instituteName: string;
  username: string;
  studentName?: string;
  studentPhoto?: string;
  apiOrigin: string;
  portalOrigin: string;
  instituteDomains: string[];
  signedInAt: number;
}

export interface StudentProfile {
  name: string;
  studentId?: string | number;
  rollNo?: string;
  admissionNo?: string;
  registerNo?: string;
  currentSem?: string | number;
  semId?: number;
  batchId?: number;
  course?: string;
  department?: string;
  email?: string;
  phone?: string;
  photo?: string;
  staffAdvisor?: {
    name: string;
    email?: string;
    phone?: string;
    designation?: string;
  };
  attendance?: {
    totalClasses: number;
    classesAttended: number;
    percentage: number;
  };
}

export interface SplitCourseComponent {
  key?: string;
  code: string;
  subject: string;
  subjectType?: string;
  teacherName?: string;
  attended: number;
  total: number;
  percentage: number;
}

export interface SubjectAttendance {
  key: string;
  subject: string;
  code: string;
  subjectType?: string;
  teacherName?: string;
  attended: number;
  total: number;
  absent: number;
  percentage: number;
  target: number;
  dutyLeaveHours: number;
  regularAttended?: number;
  regularTotal?: number;
  isSplitAggregate?: boolean;
  splitComponents?: SplitCourseComponent[];
}

export interface AttendanceDayRecord {
  date: string; // yyyy-MM-dd
  hour?: number;
  subject?: string;
  subjectCode?: string;
  status: 'present' | 'absent' | 'duty_leave' | 'other';
  rawStatus?: string;
}

export interface DutyLeaveItem {
  id: string | number;
  reason: string;
  startDate: string;
  endDate: string;
  status: string;
  type?: string;
  mode?: string;
  hours?: number;
}

export interface DutyLeaveData {
  summary: {
    totalRequests: number;
    pendingRequests: number;
    approvedRequests: number;
    rejectedRequests: number;
    attendanceAdded: number;
  } | null;
  requests: DutyLeaveItem[];
  credited: Array<{
    code: string;
    subject: string;
    dutyLeaveHours: number;
    onDutyHours: number;
  }>;
}

export interface TimetablePeriod {
  hour: number;
  startTime?: string; // HH:mm if provided by API
  endTime?: string; // HH:mm if provided by API
  subject: string;
  subjectCode?: string;
  subjectType?: string;
  teacherName?: string;
  attendanceStatus?: string;
  change?: string; // 'substitution' | 'special' etc.
  inPlaceOf?: string;
  regularSubject?: string;
  suspended?: boolean;
  suspensionReason?: string;
  coveredTopics?: string[];
}

export interface DayTimetable {
  date: string; // yyyy-MM-dd
  day: string;
  periods: TimetablePeriod[];
  allHoursSuspended?: boolean;
  holidayName?: string;
}

export interface PeriodTimeRange {
  start: string; // HH:mm (24h)
  end: string;   // HH:mm (24h)
}

export interface PeriodTimingsConfig {
  periods: Record<number, PeriodTimeRange>;
  lunch: PeriodTimeRange;
  showPeriod7?: boolean;
}

export interface SemesterOption {
  id: number;
  name: string;
  position?: number;
}

export interface KtuSubjectResult {
  code: string;
  name: string;
  credits: number | null;
  earnedCredits: number | null;
  grade: string | null;
  status: string | null;
}

export interface UniversityResultsData {
  semPosition: number;
  semester: string;
  semesters: Array<{ position: number; name: string }>;
  regNo?: string;
  sgpa: number | null;
  cgpa: number | null;
  earnedCredits: number | null;
  totalCredits: number | null;
  subjects: KtuSubjectResult[];
}

export interface InternalMarkItem {
  code: string;
  name: string;
  type?: string;
  mark: number | null;
  maxMark: number | null;
  grade?: string;
}

export interface SeriesExamItem {
  id: string | number;
  subject: string;
  subjectCode?: string;
  title: string;
  date?: string;
  period?: number;
  maxMark: number | null;
  mark: number | string | null;
  status?: string;
  examType?: string;
}

export interface AssignmentItem {
  id: string | number;
  subject: string;
  subjectCode?: string;
  title: string;
  details?: string;
  issueDate?: string;
  lastDate?: string;
  status?: string;
  maxMark?: number | string | null;
  mark?: number | string | null;
  url?: string;
}

export interface EvaluationsData {
  seriesExams: SeriesExamItem[];
  assignments: AssignmentItem[];
  moduleTests: SeriesExamItem[];
  internalMarks: InternalMarkItem[];
}

export interface StudyMaterialItem {
  id: string | number;
  title: string;
  details?: string;
  subject: string;
  teacher?: string;
  module?: string | number;
  link?: string;
  files?: string[];
  addedOn?: string;
}

export interface SurveyItem {
  id: string | number;
  name: string;
  subject?: string;
  teacherNames?: string;
  session?: string;
  status?: string;
  startDate?: string;
  deadline?: string;
  isOpen: boolean;
  isPending: boolean;
  portalUrl?: string;
}

export interface HallTicketItem {
  id: string | number;
  examName: string;
  semester?: string;
  status?: string;
  date?: string;
  venue?: string;
  downloadUrl?: string;
  raw?: Record<string, unknown>;
}

export interface FeeLineItem {
  id: string | number;
  title: string;
  group?: string;
  amount: number;
  paid: number;
  balance: number;
  dueDate?: string;
  status?: string;
}

export interface FeeReceiptItem {
  id: string | number;
  receiptNo?: string;
  title?: string;
  amount: number;
  date?: string;
  mode?: string;
  url?: string;
}

export interface FeesData {
  totalFee: number;
  totalPaid: number;
  totalBalance: number;
  hasDue: boolean;
  items: FeeLineItem[];
  receipts: FeeReceiptItem[];
  rawNotice?: string;
}

export interface NoticeItem {
  id: string | number;
  title: string;
  content?: string;
  date?: string;
  postedBy?: string;
  source?: string;
  url?: string;
}

export interface CircularItem {
  id: string | number;
  title: string;
  description?: string;
  date?: string;
  url?: string;
}

export interface ActivityPointsData {
  totalPointsAwarded: number | string;
  awarded: Array<{
    id: string | number;
    name: string;
    category?: string;
    points: number | string;
    semester?: string;
    status?: string;
    date?: string;
  }>;
}

export interface RequestRecord {
  id: string | number;
  title: string;
  category: 'leave' | 'certificate' | 'grievance';
  status?: string;
  date?: string;
  details?: string;
}

export interface TeacherItem {
  id: string | number;
  name: string;
  email?: string;
  phone?: string;
  subject?: string;
  designation?: string;
  isHod?: boolean;
  isStaffAdvisor?: boolean;
  isMentor?: boolean;
  roleLabel?: string;
}

export interface ModuleAvailability {
  attendance: boolean;
  dutyLeave: boolean;
  timetable: boolean;
  results: boolean;
  internals: boolean;
  assignments: boolean;
  materials: boolean;
  surveys: boolean;
  exams: boolean;
  fees: boolean;
  notices: boolean;
  activity: boolean;
  leaves: boolean;
  certificates: boolean;
  grievances: boolean;
}

export interface ApiCallState<T> {
  data: T | null;
  loading: boolean;
  error: string | null;
  unsupported: boolean;
  updatedAt: number | null;
}

export interface CacheEnvelope<T> {
  data: T;
  updatedAt: number;
}
