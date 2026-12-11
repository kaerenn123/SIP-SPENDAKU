import {
  Profile,
  AttendanceRecord,
  LeaveRequest,
  ActivityReport,
  ActivityCategoryItem,
  PerformanceReport,
  PerformanceIndicator,
  WorkSettings,
  NotificationItem,
  AuditLog,
  PasswordResetRequest
} from '../types';
import {
  INITIAL_PROFILES,
  INITIAL_ATTENDANCE,
  INITIAL_LEAVE_REQUESTS,
  INITIAL_ACTIVITY_REPORTS,
  INITIAL_ACTIVITY_CATEGORIES,
  INITIAL_PERFORMANCE_REPORTS,
  INITIAL_INDICATORS,
  INITIAL_WORK_SETTINGS,
  INITIAL_NOTIFICATIONS,
  INITIAL_AUDIT_LOGS,
  INITIAL_PASSWORD_RESETS
} from './mockData';
import { normalizeProfilePhoto } from './defaultAvatar';
import { buildAttachedStaffProfiles } from './attachedStaffSeed';
import { DEFAULT_ACTIVE_WORK_DAYS, normalizeCheckoutSchedule } from './scheduleUtils';
import { dedupeProfiles, isRemovedStaffProfile, isRemovedStaffRecord } from './userMatch';

const KEYS = {
  CURRENT_USER: 'sipabsen_current_user',
  PROFILES: 'sipabsen_profiles',
  ATTENDANCE: 'sipabsen_attendance',
  LEAVE_REQUESTS: 'sipabsen_leave_requests',
  ACTIVITY_REPORTS: 'sipabsen_activity_reports',
  ACTIVITY_CATEGORIES: 'sipabsen_activity_categories',
  PERFORMANCE_REPORTS: 'sipabsen_performance_reports',
  INDICATORS: 'sipabsen_indicators',
  WORK_SETTINGS: 'sipabsen_work_settings',
  NOTIFICATIONS: 'sipabsen_notifications',
  AUDIT_LOGS: 'sipabsen_audit_logs',
  PASSWORD_RESETS: 'sipabsen_password_resets',
  CSV_STAFF_SEEDED: 'sipabsen_csv_staff_seeded_v1',
  LEGACY_ACTIVITY_CLEANED: 'sipabsen_legacy_journals_cleared_v1',
  PURGED_YEARS: 'sipabsen_purged_years_v1',
  DEFAULT_PASSWORDS_MIGRATED: 'sipabsen_default_passwords_123456_v1',
  CREATOR_SEEDED: 'sipabsen_creator_252631_seeded_v1',
  OFFICIAL_CLEAN_V1: 'sipabsen_official_clean_v1'
};

const DUMMY_PROFILE_IDS = new Set([
  'usr-kepsek-01',
  'usr-guru-01',
  'usr-guru-02',
  'usr-guru-03',
  'usr-tu-01',
  'usr-tu-02'
]);

const DUMMY_ATTENDANCE_IDS = new Set([
  'att-today-01',
  'att-today-02',
  'att-today-03',
  'att-today-04',
  'att-today-05',
  'att-hist-01',
  'att-hist-02',
  'att-hist-03'
]);

const DUMMY_LEAVE_IDS = new Set(['lev-001', 'lev-002']);
const DUMMY_PERF_IDS = new Set(['perf-001', 'perf-002']);
const DUMMY_NOTIF_IDS = new Set(['notif-001', 'notif-002']);
const DUMMY_RESET_IDS = new Set(['rst-101']);
const DUMMY_AUDIT_IDS = new Set(['log-001', 'log-002']);

// Helper function to read from localStorage or set initial default
function getStored<T>(key: string, defaultValue: T): T {
  try {
    const item = localStorage.getItem(key);
    return item ? JSON.parse(item) : defaultValue;
  } catch (e) {
    console.warn(`Error reading ${key} from localStorage:`, e);
    return defaultValue;
  }
}

function setStored<T>(key: string, value: T): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch (e) {
    console.warn(`Error writing ${key} to localStorage:`, e);
  }
}

function ensureOfficialCleanState(): void {
  try {
    if (localStorage.getItem(KEYS.OFFICIAL_CLEAN_V1) === '1') return;

    const currentUser = getStored<Profile | null>(KEYS.CURRENT_USER, null);
    if (currentUser && DUMMY_PROFILE_IDS.has(currentUser.id)) {
      localStorage.removeItem(KEYS.CURRENT_USER);
    }

    const storedProfiles = getStored<Profile[] | null>(KEYS.PROFILES, null);
    if (Array.isArray(storedProfiles)) {
      const cleanedProfiles = storedProfiles.filter((p) => p && !DUMMY_PROFILE_IDS.has(p.id));
      setStored(KEYS.PROFILES, cleanedProfiles);
    }

    const storedAtt = getStored<AttendanceRecord[] | null>(KEYS.ATTENDANCE, null);
    if (Array.isArray(storedAtt)) {
      setStored(
        KEYS.ATTENDANCE,
        storedAtt.filter((r) => r && !DUMMY_ATTENDANCE_IDS.has(r.id))
      );
    }

    const storedLeaves = getStored<LeaveRequest[] | null>(KEYS.LEAVE_REQUESTS, null);
    if (Array.isArray(storedLeaves)) {
      setStored(
        KEYS.LEAVE_REQUESTS,
        storedLeaves.filter((l) => l && !DUMMY_LEAVE_IDS.has(l.id))
      );
    }

    const storedPerf = getStored<PerformanceReport[] | null>(KEYS.PERFORMANCE_REPORTS, null);
    if (Array.isArray(storedPerf)) {
      setStored(
        KEYS.PERFORMANCE_REPORTS,
        storedPerf.filter((p) => p && !DUMMY_PERF_IDS.has(p.id))
      );
    }

    const storedNotifs = getStored<NotificationItem[] | null>(KEYS.NOTIFICATIONS, null);
    if (Array.isArray(storedNotifs)) {
      setStored(
        KEYS.NOTIFICATIONS,
        storedNotifs.filter((n) => n && !DUMMY_NOTIF_IDS.has(n.id))
      );
    }

    const storedResets = getStored<PasswordResetRequest[] | null>(KEYS.PASSWORD_RESETS, null);
    if (Array.isArray(storedResets)) {
      setStored(
        KEYS.PASSWORD_RESETS,
        storedResets.filter((r) => r && !DUMMY_RESET_IDS.has(r.id))
      );
    }

    const storedLogs = getStored<AuditLog[] | null>(KEYS.AUDIT_LOGS, null);
    if (Array.isArray(storedLogs)) {
      setStored(
        KEYS.AUDIT_LOGS,
        storedLogs.filter((l) => l && !DUMMY_AUDIT_IDS.has(l.id))
      );
    }

    // Remove legacy phone frame preference if stored
    localStorage.removeItem('sipabsen_view_mode');
    localStorage.setItem(KEYS.OFFICIAL_CLEAN_V1, '1');
  } catch (e) {
    console.warn('Official clean state migration warning:', e);
  }
}

export class AppStorage {
  static getCurrentUser(): Profile | null {
    ensureOfficialCleanState();
    const user = getStored<Profile | null>(KEYS.CURRENT_USER, null);
    if (!user) return null;
    if (isRemovedStaffProfile(user)) {
      localStorage.removeItem(KEYS.CURRENT_USER);
      return null;
    }
    const normalizedFoto = normalizeProfilePhoto(user.foto);
    if (normalizedFoto !== user.foto) {
      const updated = { ...user, foto: normalizedFoto };
      setStored(KEYS.CURRENT_USER, updated);
      return updated;
    }
    return user;
  }

  static setCurrentUser(user: Profile | null): void {
    if (user && isRemovedStaffProfile(user)) {
      localStorage.removeItem(KEYS.CURRENT_USER);
      return;
    }
    setStored(KEYS.CURRENT_USER, user);
  }

  static getProfiles(): Profile[] {
    ensureOfficialCleanState();
    const rawList = getStored<Profile[]>(KEYS.PROFILES, INITIAL_PROFILES);
    let changed = false;
    const filteredRaw = (rawList || []).filter(p => !isRemovedStaffProfile(p));
    if (filteredRaw.length !== (rawList || []).length) {
      changed = true;
    }
    let list = filteredRaw.map(p => {
      const normalizedFoto = normalizeProfilePhoto(p.foto);
      if (normalizedFoto !== p.foto) {
        changed = true;
        return { ...p, foto: normalizedFoto };
      }
      return p;
    });

    // Ensure built-in Creator/Operator account exists
    for (const baseAcc of INITIAL_PROFILES) {
      if (isRemovedStaffProfile(baseAcc)) continue;
      const cleanBaseNip = (baseAcc.nip || '').replace(/\s+/g, '');
      const exists = list.some(
        p => p.id === baseAcc.id || (cleanBaseNip && (p.nip || '').replace(/\s+/g, '') === cleanBaseNip)
      );
      if (!exists) {
        list = [baseAcc, ...list];
        changed = true;
      }
    }

    // One-time seed: ensure Creator (Operator Sekolah / Admin, NIP 252631) is marked seeded
    try {
      if (localStorage.getItem(KEYS.CREATOR_SEEDED) !== '1') {
        localStorage.setItem(KEYS.CREATOR_SEEDED, '1');
      }
    } catch (e) {
      console.warn('Creator account seed warning:', e);
    }

    // Automatically seed real staff from Data_Siap_Input.csv once (including Kepala Sekolah Dr. Ariyanto, S.Pd., M.Pd.)
    try {
      if (localStorage.getItem(KEYS.CSV_STAFF_SEEDED) !== '1' || !list.some(p => p.role === 'kepala_sekolah')) {
        const csvProfiles = buildAttachedStaffProfiles(list);
        if (csvProfiles.length > 0) {
          list = [...list, ...csvProfiles];
          changed = true;
        }
        localStorage.setItem(KEYS.CSV_STAFF_SEEDED, '1');
      }
    } catch (e) {
      console.warn('CSV staff auto-seed warning:', e);
    }

    // One-time migration: set all account passwords to default '123456'
    try {
      if (localStorage.getItem(KEYS.DEFAULT_PASSWORDS_MIGRATED) !== '1') {
        list = list.map(p => ({ ...p, password: '123456' }));
        changed = true;

        const currentUser = getStored<Profile | null>(KEYS.CURRENT_USER, null);
        if (currentUser && !isRemovedStaffProfile(currentUser)) {
          setStored(KEYS.CURRENT_USER, { ...currentUser, password: '123456' });
        }
        localStorage.setItem(KEYS.DEFAULT_PASSWORDS_MIGRATED, '1');
      } else {
        list = list.map(p => {
          if (!p.password) {
            changed = true;
            return { ...p, password: '123456' };
          }
          return p;
        });
      }
    } catch (e) {
      console.warn('Default password migration warning:', e);
    }

    const dedupedList = dedupeProfiles(list);
    if (dedupedList.length !== list.length) {
      list = dedupedList;
      changed = true;
    }

    if (changed) {
      setStored(KEYS.PROFILES, list);
    }
    return list;
  }

  static setProfiles(profiles: Profile[]): void {
    setStored(KEYS.PROFILES, (profiles || []).filter(p => !isRemovedStaffProfile(p)));
  }

  static getPurgedYears(): string[] {
    const stored = getStored<string[]>(KEYS.PURGED_YEARS, []);
    return Array.isArray(stored) ? stored : [];
  }

  static addPurgedYear(targetYear: string): void {
    const current = AppStorage.getPurgedYears();
    if (!current.includes(targetYear)) {
      setStored(KEYS.PURGED_YEARS, [...current, targetYear]);
    }
  }

  static removePurgedYears(yearsToRestore: string[]): void {
    const current = AppStorage.getPurgedYears();
    const restoreSet = new Set(yearsToRestore);
    const updated = current.filter(y => y !== 'ALL' && !restoreSet.has(y));
    setStored(KEYS.PURGED_YEARS, updated);
  }

  static isDatePurged(dateOrYearStr?: string | null): boolean {
    const purgedYears = AppStorage.getPurgedYears();
    if (purgedYears.length === 0) return false;
    if (purgedYears.includes('ALL')) return true;
    if (!dateOrYearStr) return false;
    const match = dateOrYearStr.match(/\b(20\d{2}|19\d{2})\b/);
    if (!match) return false;
    const yearStr = match[1];
    if (purgedYears.includes(yearStr)) return true;
    if (purgedYears.includes('ALL_PAST')) {
      const yrNum = parseInt(yearStr, 10);
      if (!Number.isNaN(yrNum) && yrNum < new Date().getFullYear()) return true;
    }
    return false;
  }

  static getAttendance(): AttendanceRecord[] {
    ensureOfficialCleanState();
    const raw = getStored<AttendanceRecord[]>(KEYS.ATTENDANCE, INITIAL_ATTENDANCE);
    const recordMap = new Map<string, AttendanceRecord>();

    (raw || []).forEach((rec, idx) => {
      if (!rec || isRemovedStaffRecord(rec)) return;
      const id = rec.id || `att-stored-${idx}`;
      recordMap.set(id, {
        ...rec,
        id,
        user_foto: rec.user_foto ? normalizeProfilePhoto(rec.user_foto) : rec.user_foto
      });
    });

    const uniqueList = Array.from(recordMap.values());
    if (uniqueList.length !== (raw || []).length) {
      setStored(KEYS.ATTENDANCE, uniqueList);
    }
    return uniqueList;
  }

  static setAttendance(records: AttendanceRecord[]): void {
    const recordMap = new Map<string, AttendanceRecord>();
    (records || []).forEach((rec, idx) => {
      if (!rec || isRemovedStaffRecord(rec)) return;
      const id = rec.id || `att-record-${idx}`;
      recordMap.set(id, { ...rec, id });
    });
    const uniqueRecords = Array.from(recordMap.values());
    setStored(KEYS.ATTENDANCE, uniqueRecords);
  }

  static getLeaveRequests(): LeaveRequest[] {
    ensureOfficialCleanState();
    const raw = getStored<LeaveRequest[]>(KEYS.LEAVE_REQUESTS, INITIAL_LEAVE_REQUESTS);
    const cleaned = (raw || []).filter(r => r && !isRemovedStaffRecord(r));
    if (cleaned.length !== (raw || []).length) setStored(KEYS.LEAVE_REQUESTS, cleaned);
    return cleaned;
  }

  static setLeaveRequests(requests: LeaveRequest[]): void {
    setStored(KEYS.LEAVE_REQUESTS, (requests || []).filter(r => r && !isRemovedStaffRecord(r)));
  }

  static getActivityReports(): ActivityReport[] {
    let stored = getStored<ActivityReport[]>(KEYS.ACTIVITY_REPORTS, INITIAL_ACTIVITY_REPORTS);
    if (!Array.isArray(stored)) {
      stored = [];
    }

    const withoutRemoved = stored.filter(r => r && !isRemovedStaffRecord(r));
    if (withoutRemoved.length !== stored.length) {
      stored = withoutRemoved;
      setStored(KEYS.ACTIVITY_REPORTS, stored);
    }

    try {
      if (localStorage.getItem(KEYS.LEGACY_ACTIVITY_CLEANED) !== '1') {
        const legacyMockIds = new Set([
          'act-001',
          'act-002',
          'act-003',
          'act-004',
          'act-005',
          'act-006',
          'act-007',
          'act-008'
        ]);
        const cleaned = stored.filter(r => r && !legacyMockIds.has(r.id));
        if (cleaned.length !== stored.length) {
          stored = cleaned;
          setStored(KEYS.ACTIVITY_REPORTS, cleaned);
        }
        localStorage.setItem(KEYS.LEGACY_ACTIVITY_CLEANED, '1');
      }
    } catch (e) {
      console.warn('Legacy activity cleanup warning:', e);
    }

    return stored;
  }

  static setActivityReports(reports: ActivityReport[]): void {
    setStored(KEYS.ACTIVITY_REPORTS, (reports || []).filter(r => r && !isRemovedStaffRecord(r)));
  }

  static getActivityCategories(): ActivityCategoryItem[] {
    const stored = getStored<ActivityCategoryItem[]>(KEYS.ACTIVITY_CATEGORIES, INITIAL_ACTIVITY_CATEGORIES);
    if (!stored || stored.length === 0) {
      setStored(KEYS.ACTIVITY_CATEGORIES, INITIAL_ACTIVITY_CATEGORIES);
      return INITIAL_ACTIVITY_CATEGORIES;
    }
    return stored;
  }

  static setActivityCategories(categories: ActivityCategoryItem[]): void {
    setStored(KEYS.ACTIVITY_CATEGORIES, categories);
  }

  static getPerformanceReports(): PerformanceReport[] {
    ensureOfficialCleanState();
    const raw = getStored<PerformanceReport[]>(KEYS.PERFORMANCE_REPORTS, INITIAL_PERFORMANCE_REPORTS);
    const cleaned = (raw || []).filter(r => r && !isRemovedStaffRecord(r));
    if (cleaned.length !== (raw || []).length) setStored(KEYS.PERFORMANCE_REPORTS, cleaned);
    return cleaned;
  }

  static setPerformanceReports(reports: PerformanceReport[]): void {
    setStored(KEYS.PERFORMANCE_REPORTS, (reports || []).filter(r => r && !isRemovedStaffRecord(r)));
  }

  static getIndicators(): PerformanceIndicator[] {
    return getStored<PerformanceIndicator[]>(KEYS.INDICATORS, INITIAL_INDICATORS);
  }

  static setIndicators(indicators: PerformanceIndicator[]): void {
    setStored(KEYS.INDICATORS, indicators);
  }

  static getWorkSettings(): WorkSettings {
    ensureOfficialCleanState();
    const raw = getStored<WorkSettings>(KEYS.WORK_SETTINGS, INITIAL_WORK_SETTINGS);
    const hasCustomDailySchedule =
      Boolean(raw?.jam_pulang_per_hari && typeof raw.jam_pulang_per_hari === 'object' && Object.keys(raw.jam_pulang_per_hari).length > 0);
    const normalizedDaily = normalizeCheckoutSchedule(raw);
    const settings: WorkSettings = {
      ...INITIAL_WORK_SETTINGS,
      ...raw,
      jam_pulang: raw?.jam_pulang && raw.jam_pulang !== '15:00' ? raw.jam_pulang : '14:20',
      jam_pulang_per_hari: normalizedDaily,
      wajib_gps_masuk: raw?.wajib_gps_masuk !== false,
      hari_kerja_aktif:
        Array.isArray(raw?.hari_kerja_aktif) && raw.hari_kerja_aktif.length > 0
          ? raw.hari_kerja_aktif
          : DEFAULT_ACTIVE_WORK_DAYS,
      hari_libur: Array.isArray(raw?.hari_libur) ? raw.hari_libur : [],
      auto_sync_kalender_libur: raw?.auto_sync_kalender_libur !== false,
      kepsek_wajib_absen: raw?.kepsek_wajib_absen === true
    };

    let changed = !hasCustomDailySchedule || raw?.jam_pulang === '15:00';
    if (
      settings.latitude_sekolah === -6.976512 ||
      !settings.alamat_sekolah.includes('Otto Iskandardinata') ||
      settings.radius_meter < 200
    ) {
      settings.latitude_sekolah = -6.985400;
      settings.longitude_sekolah = 108.478100;
      settings.radius_meter = Math.max(settings.radius_meter || 250, 250);
      settings.nama_sekolah = 'SMP Negeri 2 Kuningan';
      settings.alamat_sekolah = 'Jl. Otto Iskandardinata No. 136, Kuningan, Jawa Barat 45511';
      changed = true;
    }

    if (settings.nama_kepala_sekolah === 'Drs. H. Sade, M.Pd.') {
      settings.nama_kepala_sekolah = 'Dr. Ariyanto, S.Pd., M.Pd.';
      settings.nip_kepala_sekolah = '19690827 199702 1 002';
      changed = true;
    }

    if (changed) {
      setStored(KEYS.WORK_SETTINGS, settings);
    }

    return settings;
  }

  static setWorkSettings(settings: WorkSettings): void {
    setStored(KEYS.WORK_SETTINGS, settings);
  }

  static getNotifications(): NotificationItem[] {
    ensureOfficialCleanState();
    const raw = getStored<NotificationItem[]>(KEYS.NOTIFICATIONS, INITIAL_NOTIFICATIONS);
    const cleaned = (raw || []).filter(n => n && !isRemovedStaffRecord(n));
    if (cleaned.length !== (raw || []).length) setStored(KEYS.NOTIFICATIONS, cleaned);
    return cleaned;
  }

  static setNotifications(notifs: NotificationItem[]): void {
    setStored(KEYS.NOTIFICATIONS, (notifs || []).filter(n => n && !isRemovedStaffRecord(n)));
  }

  static getPasswordResets(): PasswordResetRequest[] {
    ensureOfficialCleanState();
    const raw = getStored<PasswordResetRequest[]>(KEYS.PASSWORD_RESETS, INITIAL_PASSWORD_RESETS);
    const cleaned = (raw || []).filter(r => r && !isRemovedStaffRecord(r));
    if (cleaned.length !== (raw || []).length) setStored(KEYS.PASSWORD_RESETS, cleaned);
    return cleaned;
  }

  static setPasswordResets(resets: PasswordResetRequest[]): void {
    setStored(KEYS.PASSWORD_RESETS, (resets || []).filter(r => r && !isRemovedStaffRecord(r)));
  }

  static getAuditLogs(): AuditLog[] {
    ensureOfficialCleanState();
    const raw = getStored<AuditLog[]>(KEYS.AUDIT_LOGS, INITIAL_AUDIT_LOGS);
    const cleaned = (raw || []).filter(l => l && !isRemovedStaffRecord(l));
    if (cleaned.length !== (raw || []).length) setStored(KEYS.AUDIT_LOGS, cleaned);
    return cleaned;
  }

  static setAuditLogs(logs: AuditLog[]): void {
    setStored(KEYS.AUDIT_LOGS, (logs || []).filter(l => l && !isRemovedStaffRecord(l)));
  }

  static resetAllData(): void {
    localStorage.clear();
  }
}
