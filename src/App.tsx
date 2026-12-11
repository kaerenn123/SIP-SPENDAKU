import React, { useState, useEffect, useCallback, useRef } from 'react';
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
  LeaveType,
  PasswordResetRequest
} from './types';
import { AppStorage } from './lib/storage';
import { SupabaseService, toDeterministicUUID } from './lib/supabaseService';
import { getSupabaseConfig } from './lib/supabase';
import { uploadToSupabaseStorage } from './lib/imageCompression';
import { normalizeProfilePhoto } from './lib/defaultAvatar';
import { parseAndValidateImportCsv, normalizeNipKey, generateProfileUUID } from './lib/csvImport';
import { getTodayDateString } from './lib/mockData';
import { getCheckoutTimeForDate, isBeforeScheduledCheckout } from './lib/scheduleUtils';
import { fetchIndonesianHolidays, mergeHolidays } from './lib/holidaySync';
import { ATTACHED_STAFF_CSV, buildAttachedStaffProfiles } from './lib/attachedStaffSeed';
import {
  buildProfileLookup,
  dedupeProfiles,
  findProfileByIdentity,
  findProfileInList,
  isRecordOwnedByUser,
  isSameProfile,
  isRemovedStaffProfile,
  isRemovedStaffRecord,
  normalizeNip
} from './lib/userMatch';
import { Navbar } from './components/Navbar';
import { BottomNav, TabType } from './components/BottomNav';
import { LoginScreen } from './components/LoginScreen';
import { DashboardGuruTU } from './components/DashboardGuruTU';
import { DashboardAdmin } from './components/DashboardAdmin';
import { ExecutiveMonitoringKepsek } from './components/ExecutiveMonitoringKepsek';
import { AttendanceView } from './components/AttendanceView';
import { AttendanceHistoryView } from './components/AttendanceHistoryView';
import { LeaveRequestView } from './components/LeaveRequestView';
import { ActivityReportView } from './components/ActivityReportView';
import { PerformanceReportView } from './components/PerformanceReportView';
import { RecapExportView } from './components/RecapExportView';
import { UserManagementView } from './components/UserManagementView';
import { WorkSettingsView } from './components/WorkSettingsView';
import { AnnualPurgeExecutionResult } from './components/AnnualBackupCleanupCard';
import {
  AnnualBackupPayload,
  collectAvailableYears,
  filterDatasetByTargetYear,
  getTargetYearLabel
} from './lib/backupUtils';
import { ProfileView } from './components/ProfileView';
import { NotificationsModal } from './components/NotificationsModal';
import { OfflineIndicator } from './components/OfflineIndicator';
import { ShieldCheck, Home, Users, CalendarCheck, FileText, Settings, ClipboardCheck, History, Award, FileCheck } from 'lucide-react';

export default function App() {
  const [currentUser, setCurrentUser] = useState<Profile | null>(() => AppStorage.getCurrentUser());
  const [activeTab, setActiveTab] = useState<TabType>('dashboard');
  const [navTick, setNavTick] = useState<number>(0);

  const [profiles, setProfiles] = useState<Profile[]>(() => AppStorage.getProfiles());
  const [attendance, setAttendance] = useState<AttendanceRecord[]>(() => AppStorage.getAttendance());
  const [leaveRequests, setLeaveRequests] = useState<LeaveRequest[]>(() => AppStorage.getLeaveRequests());
  const [activityReports, setActivityReports] = useState<ActivityReport[]>(() => AppStorage.getActivityReports());
  const [activityCategories, setActivityCategories] = useState<ActivityCategoryItem[]>(() => AppStorage.getActivityCategories());
  const [performanceReports, setPerformanceReports] = useState<PerformanceReport[]>(() => AppStorage.getPerformanceReports());
  const [indicators, setIndicators] = useState<PerformanceIndicator[]>(() => AppStorage.getIndicators());
  const [workSettings, setWorkSettings] = useState<WorkSettings>(() => AppStorage.getWorkSettings());
  const [notifications, setNotifications] = useState<NotificationItem[]>(() => AppStorage.getNotifications());
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>(() => AppStorage.getAuditLogs());
  const [passwordResets, setPasswordResets] = useState<PasswordResetRequest[]>(() => AppStorage.getPasswordResets());

  const [isNotifOpen, setIsNotifOpen] = useState<boolean>(false);
  const [usersInitialSubTab, setUsersInitialSubTab] = useState<'pegawai' | 'reset_requests'>('pegawai');
  const [openSettingsAdvanced, setOpenSettingsAdvanced] = useState<boolean>(false);
  const [isMobileViewport, setIsMobileViewport] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerWidth < 768 : false
  );

  useEffect(() => {
    const handleResize = () => {
      setIsMobileViewport(window.innerWidth < 768);
    };
    window.addEventListener('resize', handleResize);
    return () => {
      window.removeEventListener('resize', handleResize);
    };
  }, []);

  const lastSyncAtRef = useRef<number>(0);
  const autoHolidaySyncedRef = useRef<boolean>(false);

  const maybeAutoSyncNationalCalendar = useCallback(async (baseSettings: WorkSettings) => {
    if (autoHolidaySyncedRef.current) return;
    if (baseSettings.auto_sync_kalender_libur === false) return;

    const currentYear = new Date().getFullYear();
    const yearPrefix = `${currentYear}-`;
    const existingList = Array.isArray(baseSettings.hari_libur) ? baseSettings.hari_libur : [];
    const hasCurrentYearAutoHolidays = existingList.some(
      h => h.tanggal?.startsWith(yearPrefix) && h.sumber === 'auto'
    );
    const lastSyncMs = baseSettings.last_holiday_sync ? Date.parse(baseSettings.last_holiday_sync) : 0;
    const isStale = !lastSyncMs || Number.isNaN(lastSyncMs) || Date.now() - lastSyncMs > 7 * 24 * 60 * 60 * 1000;

    if (hasCurrentYearAutoHolidays && !isStale) {
      autoHolidaySyncedRef.current = true;
      return;
    }

    autoHolidaySyncedRef.current = true;
    try {
      const res = await fetchIndonesianHolidays([currentYear, currentYear + 1]);
      if (res.holidays.length === 0) return;

      const { merged, addedCount } = mergeHolidays(existingList, res.holidays);
      const syncTime = new Date().toISOString();
      const updatedSettings: WorkSettings = {
        ...baseSettings,
        hari_libur: merged,
        last_holiday_sync: syncTime
      };
      setWorkSettings(updatedSettings);
      if (addedCount > 0 && getSupabaseConfig().configured) {
        SupabaseService.saveWorkSettings(updatedSettings);
      }
    } catch (calErr) {
      console.warn('Auto holiday calendar sync warning:', calErr);
    }
  }, []);

  const syncAllFromSupabase = useCallback(async (isInitial = false) => {
    const config = getSupabaseConfig();
    if (!config.configured) {
      if (isInitial) {
        await maybeAutoSyncNationalCalendar(AppStorage.getWorkSettings());
      }
      return;
    }

    lastSyncAtRef.current = Date.now();
    try {
      let resolvedProfiles: Profile[] = [];
      const remoteData = await SupabaseService.loadAllRemoteData();
      const currentLocalProfiles = AppStorage.getProfiles();

      if (remoteData.profiles && remoteData.profiles.length > 0) {
        const localProfilesMap = new Map<string, Profile>();
        currentLocalProfiles.forEach(lp => {
          if (isRemovedStaffProfile(lp)) return;
          if (lp.id) localProfilesMap.set(lp.id, lp);
          if (lp.user_id) localProfilesMap.set(lp.user_id, lp);
          const nipKey = normalizeNipKey(lp.nip);
          if (nipKey) localProfilesMap.set(`nip:${nipKey}`, lp);
        });

        const removedRemoteProfiles = remoteData.profiles.filter(p => isRemovedStaffProfile(p));
        if (removedRemoteProfiles.length > 0) {
          removedRemoteProfiles.forEach(rp => {
            if (rp.id) SupabaseService.deleteProfile(rp.id);
          });
        } else if (isInitial) {
          SupabaseService.deleteProfile('usr-admin-01');
        }

        let mergedProfiles: Profile[] = remoteData.profiles
          .filter(p => !isRemovedStaffProfile(p))
          .map(p => {
            const nipKey = normalizeNipKey(p.nip);
            const localMatch =
              localProfilesMap.get(p.id) ||
              localProfilesMap.get(p.user_id) ||
              (nipKey ? localProfilesMap.get(`nip:${nipKey}`) : undefined);
            return {
              ...p,
              password: p.password || localMatch?.password || '123456',
              foto: normalizeProfilePhoto(p.foto)
            };
          });

        if (isInitial) {
          try {
            const parsedCsv = parseAndValidateImportCsv(ATTACHED_STAFF_CSV, mergedProfiles);
            if (parsedCsv.readyCount > 0 && localStorage.getItem('sipabsen_supabase_csv_synced_v1') !== '1') {
              const syncRes = await SupabaseService.bulkImportProfiles(parsedCsv.rows, mergedProfiles);
              if (syncRes.importedProfiles.length > 0) {
                mergedProfiles = [...mergedProfiles, ...syncRes.importedProfiles];
              }
              if (syncRes.supabaseSynced || syncRes.importedCount > 0) {
                localStorage.setItem('sipabsen_supabase_csv_synced_v1', '1');
              }
            }
          } catch (syncErr) {
            console.warn('Supabase CSV auto-sync notice:', syncErr);
          }
        }

        const missingLocalCsv = buildAttachedStaffProfiles(mergedProfiles);
        if (missingLocalCsv.length > 0) {
          const existingNips = new Set(mergedProfiles.map(p => normalizeNipKey(p.nip)).filter(Boolean));
          const extra = missingLocalCsv.filter(p => {
            const k = normalizeNipKey(p.nip);
            return !k || !existingNips.has(k);
          });
          mergedProfiles = [...mergedProfiles, ...extra];
        }

        mergedProfiles = dedupeProfiles(mergedProfiles);
        resolvedProfiles = mergedProfiles;
        setProfiles(mergedProfiles);
        setCurrentUser(prevUser => {
          if (!prevUser || isRemovedStaffProfile(prevUser)) return null;
          const synced = mergedProfiles.find(p => isSameProfile(p, prevUser));
          return synced || prevUser;
        });
      }

      const profileLookup = buildProfileLookup(
        resolvedProfiles.length > 0 ? resolvedProfiles : currentLocalProfiles
      );

      if (Array.isArray(remoteData.attendance)) {
        const seen = new Set<string>();
        const deduped: AttendanceRecord[] = [];
        remoteData.attendance.forEach((r, idx) => {
          if (!r || isRemovedStaffRecord(r)) return;
          const id = r.id || `att-remote-${idx}`;
          if (!seen.has(id)) {
            seen.add(id);
            const prof = findProfileByIdentity(profileLookup, r.user_id, r.user_nip);
            if (prof && isRemovedStaffProfile(prof)) return;
            deduped.push({
              ...r,
              id,
              user_name: r.user_name || prof?.nama || 'Pegawai',
              user_nip: r.user_nip || prof?.nip || '',
              user_role: r.user_role || prof?.role || 'guru',
              user_jabatan: r.user_jabatan || prof?.jabatan || '',
              user_foto: r.user_foto ? normalizeProfilePhoto(r.user_foto) : (prof ? normalizeProfilePhoto(prof.foto) : undefined)
            });
          }
        });
        setAttendance(deduped);
      }

      if (Array.isArray(remoteData.leaveRequests)) {
        const enrichedLeaves = remoteData.leaveRequests
          .filter(l => l && !isRemovedStaffRecord(l))
          .map(l => {
            const prof = findProfileByIdentity(profileLookup, l.user_id, l.user_nip);
            const approver = l.approved_by ? findProfileByIdentity(profileLookup, l.approved_by) : undefined;
            return {
              ...l,
              user_name: l.user_name || prof?.nama || 'Pegawai',
              user_nip: l.user_nip || prof?.nip || '',
              user_role: l.user_role || prof?.role || 'guru',
              user_jabatan: l.user_jabatan || prof?.jabatan || '',
              approved_by: approver?.nama || l.approved_by
            };
          });
        setLeaveRequests(enrichedLeaves);
      }

      if (remoteData.activityCategories && remoteData.activityCategories.length > 0) {
        setActivityCategories(remoteData.activityCategories);
      }

      if (Array.isArray(remoteData.activityReports)) {
        const enrichedActs = remoteData.activityReports
          .filter(act => act && !isRemovedStaffRecord(act))
          .map(act => {
            const prof = findProfileByIdentity(profileLookup, act.user_id);
            return {
              ...act,
              user_name: act.user_name || prof?.nama || 'Pegawai',
              user_role: act.user_role || prof?.role || 'guru'
            };
          });
        setActivityReports(enrichedActs);
      }

      if (Array.isArray(remoteData.performanceReports)) {
        const enrichedPerf = remoteData.performanceReports
          .filter(perf => perf && !isRemovedStaffRecord(perf))
          .map(perf => {
            const prof = findProfileByIdentity(profileLookup, perf.user_id);
            return {
              ...perf,
              user_name: perf.user_name || prof?.nama || 'Pegawai',
              user_role: perf.user_role || prof?.role || 'guru'
            };
          });
        setPerformanceReports(enrichedPerf);
      }

      if (Array.isArray(remoteData.notifications)) {
        setNotifications(remoteData.notifications.filter(n => n && !isRemovedStaffRecord(n)));
      }

      if (Array.isArray(remoteData.auditLogs)) {
        setAuditLogs(remoteData.auditLogs.filter(l => l && !isRemovedStaffRecord(l)));
      }

      if (Array.isArray(remoteData.passwordResets)) {
        setPasswordResets(remoteData.passwordResets.filter(r => r && !isRemovedStaffRecord(r)));
      }

      const activeSettings = remoteData.workSettings || AppStorage.getWorkSettings();
      if (remoteData.workSettings) {
        setWorkSettings(remoteData.workSettings);
      }
      if (isInitial) {
        await maybeAutoSyncNationalCalendar(activeSettings);
      }
    } catch (err) {
      console.warn('Gagal memuat data dari Supabase:', err);
      if (isInitial) {
        await maybeAutoSyncNationalCalendar(AppStorage.getWorkSettings());
      }
    }
  }, [maybeAutoSyncNationalCalendar]);

  // Initial load + automatic multi-device sync on tab focus and 30s interval
  useEffect(() => {
    syncAllFromSupabase(true);

    const handleVisibilityOrFocus = () => {
      if (document.visibilityState === 'hidden') return;
      if (Date.now() - lastSyncAtRef.current < 15000) return;
      syncAllFromSupabase(false);
    };

    const handleConfigUpdated = () => {
      syncAllFromSupabase(true);
    };

    window.addEventListener('focus', handleVisibilityOrFocus);
    document.addEventListener('visibilitychange', handleVisibilityOrFocus);
    window.addEventListener('sipabsen:supabase-config-updated', handleConfigUpdated);

    const intervalId = window.setInterval(() => {
      if (document.visibilityState === 'visible' && getSupabaseConfig().configured) {
        syncAllFromSupabase(false);
      }
    }, 30000);

    return () => {
      window.removeEventListener('focus', handleVisibilityOrFocus);
      document.removeEventListener('visibilitychange', handleVisibilityOrFocus);
      window.removeEventListener('sipabsen:supabase-config-updated', handleConfigUpdated);
      window.clearInterval(intervalId);
    };
  }, [syncAllFromSupabase]);

  // Sync state to storage
  useEffect(() => {
    AppStorage.setCurrentUser(currentUser);
  }, [currentUser]);

  useEffect(() => {
    AppStorage.setAttendance(attendance);
  }, [attendance]);

  useEffect(() => {
    AppStorage.setLeaveRequests(leaveRequests);
  }, [leaveRequests]);

  useEffect(() => {
    AppStorage.setActivityReports(activityReports);
  }, [activityReports]);

  useEffect(() => {
    AppStorage.setActivityCategories(activityCategories);
  }, [activityCategories]);

  useEffect(() => {
    AppStorage.setPerformanceReports(performanceReports);
  }, [performanceReports]);

  useEffect(() => {
    AppStorage.setProfiles(profiles);
  }, [profiles]);

  useEffect(() => {
    AppStorage.setWorkSettings(workSettings);
  }, [workSettings]);

  useEffect(() => {
    AppStorage.setNotifications(notifications);
  }, [notifications]);

  useEffect(() => {
    AppStorage.setPasswordResets(passwordResets);
  }, [passwordResets]);

  useEffect(() => {
    AppStorage.setAuditLogs(auditLogs);
  }, [auditLogs]);

  // Today's attendance record for current user
  const todayStr = getTodayDateString();
  const todayAttendance = currentUser
    ? attendance.find(a => a.tanggal === todayStr && isRecordOwnedByUser(a, currentUser))
    : undefined;

  const isNotificationForUser = useCallback((n: NotificationItem, user: Profile | null): boolean => {
    if (!user) return false;
    if (!n.user_id) return true;
    const candidates = new Set(
      [user.id, user.user_id, toDeterministicUUID(user.id), toDeterministicUUID(user.user_id)].filter(Boolean)
    );
    return candidates.has(n.user_id) || candidates.has(toDeterministicUUID(n.user_id));
  }, []);

  const userNotifications = currentUser
    ? notifications.filter(n => isNotificationForUser(n, currentUser))
    : [];

  const unreadNotifCount = userNotifications.filter(n => !n.sudah_dibaca).length;

  const handleLoginSuccess = (user: Profile) => {
    setCurrentUser(user);
    setUsersInitialSubTab('pegawai');
    setActiveTab('dashboard');
  };

  const handleLogout = () => {
    setCurrentUser(null);
  };

  // Submit attendance (masuk / pulang)
  const handleSubmitAttendance = (
    type: 'masuk' | 'pulang',
    foto: string | null,
    lat: number | null,
    lon: number | null,
    distance: number | null,
    keteranganStr: string
  ) => {
    if (!currentUser) return;

    const nowDate = new Date();
    const hh = String(nowDate.getHours()).padStart(2, '0');
    const mm = String(nowDate.getMinutes()).padStart(2, '0');
    const ss = String(nowDate.getSeconds()).padStart(2, '0');
    const timeNow = `${hh}:${mm}:${ss}`;

    // Check late status
    let status: AttendanceRecord['status'] = 'Hadir';
    if (type === 'masuk') {
      const [rawSchedH, rawSchedM] = (workSettings.jam_masuk || '07:00').split(':').map(Number);
      const scheduleHour = Number.isFinite(rawSchedH) ? rawSchedH : 7;
      const scheduleMinute = Number.isFinite(rawSchedM) ? rawSchedM : 0;
      const toleransi = Number.isFinite(workSettings.toleransi_menit) ? workSettings.toleransi_menit : 15;

      const scheduleTotalMinutes = scheduleHour * 60 + scheduleMinute + toleransi;
      const currentTotalMinutes = nowDate.getHours() * 60 + nowDate.getMinutes();

      if (currentTotalMinutes > scheduleTotalMinutes) {
        status = 'Terlambat';
      }
    }

    const isCloudConfigured = getSupabaseConfig().configured;

    if (type === 'masuk') {
      const newRecord: AttendanceRecord = {
        id: `att-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        user_id: currentUser.user_id,
        user_name: currentUser.nama,
        user_nip: currentUser.nip,
        user_role: currentUser.role,
        user_jabatan: currentUser.jabatan,
        user_foto: normalizeProfilePhoto(currentUser.foto),
        tanggal: todayStr,
        jam_masuk: timeNow,
        jam_pulang: null,
        status,
        keterangan: keteranganStr,
        latitude: lat,
        longitude: lon,
        jarak_meter: distance,
        foto_masuk: foto,
        foto_pulang: null,
        created_at: new Date().toISOString()
      };

      setAttendance(prev => {
        const withoutTodayUser = prev.filter(
          r => !(r.tanggal === todayStr && isRecordOwnedByUser(r, currentUser))
        );
        return [newRecord, ...withoutTodayUser];
      });

      // Avoid writing inline base64 into PostgreSQL when Storage upload is available
      if (isCloudConfigured && foto && foto.startsWith('data:')) {
        SupabaseService.insertAttendance({ ...newRecord, foto_masuk: null }, currentUser.id);
        const fileName = `att_${currentUser.nip || currentUser.user_id}_masuk_${Date.now()}.webp`;
        uploadToSupabaseStorage(foto, 'attendance-photos', fileName).then(uploadRes => {
          if (uploadRes.success && uploadRes.storagePath) {
            const updatedWithPhotoUrl: AttendanceRecord = {
              ...newRecord,
              foto_masuk: uploadRes.fileUrl || foto,
              foto_masuk_storage_path: uploadRes.storagePath,
              foto_masuk_size_kb: Math.max(1, Math.round(uploadRes.fileSize / 1024))
            };
            setAttendance(prev =>
              prev.map(r => (r.id === newRecord.id ? updatedWithPhotoUrl : r))
            );
            SupabaseService.insertAttendance(updatedWithPhotoUrl, currentUser.id);
          } else {
            // Fallback: save compressed WebP (~16 KB) if bucket upload failed
            SupabaseService.insertAttendance(newRecord, currentUser.id);
          }
        });
      } else {
        SupabaseService.insertAttendance(newRecord, currentUser.id);
      }

      // Add Notification
      const newNotif: NotificationItem = {
        id: `notif-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        user_id: currentUser.user_id,
        judul: 'Presensi Masuk Berhasil',
        pesan: `Presensi masuk Anda telah dicatat pukul ${timeNow} WIB (${status}).`,
        tipe: 'absensi',
        sudah_dibaca: false,
        created_at: new Date().toISOString()
      };
      setNotifications(prev => [newNotif, ...prev]);
      SupabaseService.upsertNotification(newNotif, currentUser.id);

    } else {
      // Pulang (evaluates per-day scheduled dismissal time: Senin 12:20, Sel-Kam 14:20, Jumat 11:00)
      const existingToday = attendance.find(
        rec => rec.tanggal === todayStr && isRecordOwnedByUser(rec, currentUser)
      );
      const earlyCheck = isBeforeScheduledCheckout(`${hh}:${mm}`, todayStr, workSettings);
      let updatedPulangRecord: AttendanceRecord | null = null;
      let finalCheckoutStatus: AttendanceRecord['status'] = existingToday?.status || 'Hadir';

      if (existingToday) {
        finalCheckoutStatus =
          earlyCheck.isEarly && existingToday.status === 'Hadir'
            ? 'Pulang Cepat'
            : existingToday.status;
        const earlyNote = earlyCheck.isEarly
          ? ` (Pulang Cepat — jadwal ${earlyCheck.dayLabel} ${earlyCheck.scheduledTime} WIB)`
          : '';
        updatedPulangRecord = {
          ...existingToday,
          status: finalCheckoutStatus,
          jam_pulang: timeNow,
          foto_pulang: foto,
          keterangan: `${existingToday.keterangan ? `${existingToday.keterangan} | ` : ''}Pulang: ${timeNow}${earlyNote}`
        };
        setAttendance(prev =>
          prev.map(rec => (rec.id === existingToday.id ? updatedPulangRecord! : rec))
        );

        if (isCloudConfigured && foto && foto.startsWith('data:')) {
          SupabaseService.insertAttendance(
            { ...updatedPulangRecord, foto_pulang: existingToday.foto_pulang || null },
            currentUser.id
          );
          const fileName = `att_${currentUser.nip || currentUser.user_id}_pulang_${Date.now()}.webp`;
          uploadToSupabaseStorage(foto, 'attendance-photos', fileName).then(uploadRes => {
            if (uploadRes.success && uploadRes.storagePath) {
              const resolvedUrl = uploadRes.fileUrl || foto;
              const sizeKb = Math.max(1, Math.round(uploadRes.fileSize / 1024));
              setAttendance(prev =>
                prev.map(rec => {
                  if (rec.tanggal === todayStr && isRecordOwnedByUser(rec, currentUser)) {
                    return {
                      ...rec,
                      foto_pulang: resolvedUrl,
                      foto_pulang_storage_path: uploadRes.storagePath,
                      foto_pulang_size_kb: sizeKb
                    };
                  }
                  return rec;
                })
              );
              SupabaseService.insertAttendance(
                {
                  ...updatedPulangRecord!,
                  foto_pulang: resolvedUrl,
                  foto_pulang_storage_path: uploadRes.storagePath,
                  foto_pulang_size_kb: sizeKb
                },
                currentUser.id
              );
            } else {
              SupabaseService.insertAttendance(updatedPulangRecord!, currentUser.id);
            }
          });
        } else {
          SupabaseService.insertAttendance(updatedPulangRecord, currentUser.id);
        }

        const newNotif: NotificationItem = {
          id: `notif-${Date.now()}`,
          user_id: currentUser.user_id,
          judul: earlyCheck.isEarly ? 'Presensi Pulang Dicatat (Pulang Cepat)' : 'Presensi Pulang Berhasil',
          pesan: earlyCheck.isEarly
            ? `Presensi pulang Anda dicatat pukul ${timeNow} WIB (${finalCheckoutStatus === 'Pulang Cepat' ? 'Pulang Cepat' : finalCheckoutStatus} — jadwal ${earlyCheck.dayLabel} pukul ${earlyCheck.scheduledTime} WIB).`
            : `Presensi pulang Anda telah dicatat pukul ${timeNow} WIB (sesuai jadwal ${earlyCheck.dayLabel} ${earlyCheck.scheduledTime} WIB). Terima kasih atas kinerjanya!`,
          tipe: 'absensi',
          sudah_dibaca: false,
          created_at: new Date().toISOString()
        };
        setNotifications(prev => [newNotif, ...prev]);
        SupabaseService.upsertNotification(newNotif, currentUser.id);
      }
    }
  };

  // Correct Attendance (Admin Only)
  const handleCorrectAttendance = (
    recordId: string,
    newStatus: AttendanceRecord['status'],
    newJamMasuk: string,
    newJamPulang: string,
    alasan: string
  ) => {
    if (!currentUser || currentUser.role !== 'admin') return;
    const existing = attendance.find(rec => rec.id === recordId);
    if (!existing) return;
    const updatedRec: AttendanceRecord = {
      ...existing,
      status: newStatus,
      jam_masuk: newJamMasuk,
      jam_pulang: newJamPulang,
      keterangan: `Koreksi Admin: ${alasan}`
    };
    setAttendance(prev =>
      prev.map(rec => (rec.id === recordId ? updatedRec : rec))
    );
    const ownerProfile = findProfileInList(profiles, existing.user_id, existing.user_nip);
    SupabaseService.insertAttendance(updatedRec, ownerProfile?.id || existing.user_id);
  };

  // Leave Submit & Approve
  const handleSubmitLeave = (
    jenis: LeaveType,
    tanggalMulai: string,
    tanggalSelesai: string,
    alasan: string,
    dokumen: string | null
  ) => {
    if (!currentUser) return;
    const newReq: LeaveRequest = {
      id: `lev-${Date.now()}`,
      user_id: currentUser.user_id,
      user_name: currentUser.nama,
      user_nip: currentUser.nip,
      user_role: currentUser.role,
      user_jabatan: currentUser.jabatan,
      jenis,
      tanggal_mulai: tanggalMulai,
      tanggal_selesai: tanggalSelesai,
      alasan,
      dokumen,
      status: 'Menunggu',
      approved_by: null,
      approved_at: null,
      created_at: new Date().toISOString()
    };
    setLeaveRequests(prev => [newReq, ...prev]);
    SupabaseService.upsertLeaveRequest(newReq, currentUser.id, null);
  };

  const handleApproveLeave = (
    requestId: string,
    status: 'Disetujui' | 'Ditolak',
    catatanAdmin: string
  ) => {
    if (!currentUser || (currentUser.role !== 'admin' && currentUser.role !== 'kepala_sekolah')) return;
    const existing = leaveRequests.find(l => l.id === requestId);
    if (!existing) return;
    const rolePrefix = currentUser.role === 'kepala_sekolah' ? 'Disposisi Kepala Sekolah: ' : '';
    const formattedNote = catatanAdmin?.trim()
      ? (rolePrefix && !catatanAdmin.startsWith(rolePrefix) ? `${rolePrefix}${catatanAdmin.trim()}` : catatanAdmin.trim())
      : (currentUser.role === 'kepala_sekolah'
          ? `Diputuskan oleh Kepala Sekolah (${currentUser.nama})`
          : '');
    const updatedReq: LeaveRequest = {
      ...existing,
      status,
      approved_by: currentUser?.nama || 'Admin',
      approved_at: new Date().toISOString(),
      catatan_admin: formattedNote
    };
    setLeaveRequests(prev =>
      prev.map(l => (l.id === requestId ? updatedReq : l))
    );
    const ownerProfile = findProfileInList(profiles, existing.user_id, existing.user_nip);
    SupabaseService.upsertLeaveRequest(updatedReq, ownerProfile?.id || existing.user_id, currentUser.id);

    const decisionNotif: NotificationItem = {
      id: `notif-lev-${Date.now()}`,
      user_id: existing.user_id,
      judul: `Permohonan ${existing.jenis} ${status}`,
      pesan: `Pengajuan ${existing.jenis} (${existing.tanggal_mulai} s.d ${existing.tanggal_selesai}) telah ${status.toLowerCase()} oleh ${currentUser.nama}.${formattedNote ? ` Catatan: ${formattedNote}` : ''}`,
      tipe: 'izin',
      sudah_dibaca: false,
      created_at: new Date().toISOString()
    };
    setNotifications(prev => [decisionNotif, ...prev]);
    SupabaseService.upsertNotification(decisionNotif, ownerProfile?.id || existing.user_id);
  };

  // Activity submit, update & delete
  const handleSubmitActivity = (report: Omit<ActivityReport, 'id' | 'created_at'>) => {
    const newActId = `act-${Date.now()}`;
    const newAct: ActivityReport = {
      ...report,
      id: newActId,
      created_at: new Date().toISOString()
    };
    setActivityReports(prev => [newAct, ...prev]);
    const ownerProfile = findProfileInList(profiles, newAct.user_id);
    const targetOwnerUuid = ownerProfile?.id || currentUser?.id || newAct.user_id;
    const isCloudConfigured = getSupabaseConfig().configured;

    if (isCloudConfigured && report.attachment && report.attachment.startsWith('data:')) {
      SupabaseService.upsertActivityReport({ ...newAct, attachment: null }, targetOwnerUuid);
      const fileName = `act_${currentUser?.nip || report.user_id}_${Date.now()}.webp`;
      uploadToSupabaseStorage(report.attachment, 'activity-photos', fileName).then(uploadRes => {
        if (uploadRes.success && uploadRes.storagePath) {
          const withStorageUrl: ActivityReport = {
            ...newAct,
            attachment: uploadRes.fileUrl || report.attachment,
            attachment_storage_path: uploadRes.storagePath,
            attachment_size_kb: Math.max(1, Math.round(uploadRes.fileSize / 1024))
          };
          setActivityReports(prev =>
            prev.map(r => (r.id === newActId ? withStorageUrl : r))
          );
          SupabaseService.upsertActivityReport(withStorageUrl, targetOwnerUuid);
        } else {
          SupabaseService.upsertActivityReport(newAct, targetOwnerUuid);
        }
      });
    } else {
      SupabaseService.upsertActivityReport(newAct, targetOwnerUuid);
    }
  };

  const handleUpdateActivity = (updated: ActivityReport) => {
    if (!currentUser) return;

    // Verify report ownership
    const target = activityReports.find(r => r.id === updated.id);
    if (target) {
      const isAuthor = isRecordOwnedByUser(target, currentUser, { allowNameFallback: true });

      if (!isAuthor) {
        console.warn('Unauthorized activity edit prevented: only the author can modify their activity report.');
        return;
      }
    }

    const updatedWithTimestamp: ActivityReport = {
      ...updated,
      updated_at: new Date().toISOString()
    };
    setActivityReports(prev =>
      prev.map(r => (r.id === updated.id ? updatedWithTimestamp : r))
    );

    const isCloudConfigured = getSupabaseConfig().configured;
    if (isCloudConfigured && updated.attachment && updated.attachment.startsWith('data:')) {
      SupabaseService.upsertActivityReport(
        { ...updatedWithTimestamp, attachment: target?.attachment || null },
        currentUser.id
      );
      const fileName = `act_${currentUser?.nip || updated.user_id}_${Date.now()}.webp`;
      uploadToSupabaseStorage(updated.attachment, 'activity-photos', fileName).then(uploadRes => {
        if (uploadRes.success && uploadRes.storagePath) {
          const withStorageUrl: ActivityReport = {
            ...updatedWithTimestamp,
            attachment: uploadRes.fileUrl || updated.attachment,
            attachment_storage_path: uploadRes.storagePath,
            attachment_size_kb: Math.max(1, Math.round(uploadRes.fileSize / 1024))
          };
          setActivityReports(prev =>
            prev.map(r => (r.id === updated.id ? withStorageUrl : r))
          );
          SupabaseService.upsertActivityReport(withStorageUrl, currentUser.id);
        } else {
          SupabaseService.upsertActivityReport(updatedWithTimestamp, currentUser.id);
        }
      });
    } else {
      SupabaseService.upsertActivityReport(updatedWithTimestamp, currentUser.id);
    }
  };

  const handleDeleteActivity = (reportId: string) => {
    setActivityReports(prev => prev.filter(r => r.id !== reportId));
    SupabaseService.deleteActivityReport(reportId);
  };

  const handleUpdateCategories = (nextCategories: ActivityCategoryItem[]) => {
    setActivityCategories(nextCategories);
    SupabaseService.syncActivityCategories(nextCategories);
  };

  // Performance Report submit, update & delete
  const handleSubmitPerformance = (report: Omit<PerformanceReport, 'id' | 'created_at'>) => {
    const newPerf: PerformanceReport = {
      ...report,
      id: `perf-${Date.now()}`,
      created_at: new Date().toISOString()
    };
    setPerformanceReports(prev => [newPerf, ...prev]);
    const ownerProfile = findProfileInList(profiles, newPerf.user_id);
    SupabaseService.upsertPerformanceReport(newPerf, ownerProfile?.id || newPerf.user_id);
  };

  const handleUpdatePerformance = (updated: PerformanceReport) => {
    const updatedPerf: PerformanceReport = {
      ...updated,
      updated_at: new Date().toISOString()
    };
    setPerformanceReports(prev =>
      prev.map(r => (r.id === updated.id ? updatedPerf : r))
    );
    const ownerProfile = findProfileInList(profiles, updatedPerf.user_id);
    SupabaseService.upsertPerformanceReport(updatedPerf, ownerProfile?.id || updatedPerf.user_id);
  };

  const handleDeletePerformance = (reportId: string) => {
    setPerformanceReports(prev => prev.filter(r => r.id !== reportId));
    SupabaseService.deletePerformanceReport(reportId);
  };

  // Profile add, update & delete
  const handleAddProfile = (prof: Omit<Profile, 'id' | 'created_at'>) => {
    const newId = generateProfileUUID();
    const newP: Profile = {
      ...prof,
      id: newId,
      user_id: prof.user_id || newId,
      created_at: new Date().toISOString(),
      foto: normalizeProfilePhoto(prof.foto)
    };
    setProfiles(prev => [...prev, newP]);
    SupabaseService.upsertProfile(newP);
  };

  const handleBulkImportProfiles = (importedProfiles: Profile[]) => {
    if (!importedProfiles || importedProfiles.length === 0) return;
    setProfiles(prev => {
      const existingIds = new Set(prev.map(p => p.id));
      const newOnes = importedProfiles.filter(p => !existingIds.has(p.id));
      return [...prev, ...newOnes];
    });
  };

  const handleUpdateProfile = (updated: Profile) => {
    const previousProfile = profiles.find(p => isSameProfile(p, updated));
    const normalizedUpdated: Profile = {
      ...updated,
      foto: normalizeProfilePhoto(updated.foto),
      updated_at: new Date().toISOString()
    };
    setProfiles(prev => prev.map(p => (isSameProfile(p, normalizedUpdated) ? normalizedUpdated : p)));
    SupabaseService.upsertProfile(normalizedUpdated);
    if (isSameProfile(currentUser, normalizedUpdated)) {
      setCurrentUser(normalizedUpdated);
    }
    // Synchronize updated profile photo to existing attendance records immediately
    setAttendance(prev =>
      prev.map(rec =>
        isRecordOwnedByUser(rec, normalizedUpdated)
          ? { ...rec, user_foto: normalizedUpdated.foto }
          : rec
      )
    );

    const isPasswordChanged = Boolean(
      previousProfile &&
      normalizedUpdated.password &&
      normalizedUpdated.password !== previousProfile.password
    );

    // Only resolve pending reset requests when the password actually changed
    if (isPasswordChanged) {
      const cleanNip = (updated.nip || '').replace(/\s+/g, '');
      const updatedResets: PasswordResetRequest[] = [];
      setPasswordResets(prev =>
        prev.map(r => {
          if (
            r.status === 'Menunggu Konfirmasi TU' &&
            (r.user_id === updated.user_id || (cleanNip && (r.user_nip || '').replace(/\s+/g, '') === cleanNip))
          ) {
            const resolved: PasswordResetRequest = {
              ...r,
              status: 'Disetujui',
              resolved_at: new Date().toISOString(),
              resolved_by: currentUser?.nama || 'Admin Sekolah'
            };
            updatedResets.push(resolved);
            return resolved;
          }
          return r;
        })
      );
      updatedResets.forEach(r => SupabaseService.upsertPasswordReset(r, r.user_id));

      // Automatically mark related reset notifications as read
      const updatedNotifs: NotificationItem[] = [];
      setNotifications(prev =>
        prev.map(n => {
          if (
            n.judul.includes('Reset Sandi') &&
            (n.pesan.includes(updated.nama) || (updated.nip && n.pesan.includes(updated.nip)))
          ) {
            const readNotif = { ...n, sudah_dibaca: true };
            updatedNotifs.push(readNotif);
            return readNotif;
          }
          return n;
        })
      );
      updatedNotifs.forEach(n => SupabaseService.upsertNotification(n));
    }
  };

  const handleDeleteProfile = (profileId: string) => {
    setProfiles(prev => prev.filter(p => p.id !== profileId));
    SupabaseService.deleteProfile(profileId);
  };

  const handleManualAttendance = (
    userId: string,
    tanggal: string,
    status: AttendanceRecord['status'],
    jamMasuk: string,
    jamPulang: string,
    keterangan: string
  ) => {
    if (!currentUser || currentUser.role !== 'admin') return;
    const targetUser = findProfileInList(profiles, userId);
    const newRecord: AttendanceRecord = {
      id: `att-man-${Date.now()}`,
      user_id: targetUser?.user_id || userId,
      user_name: targetUser?.nama || 'Pegawai',
      user_nip: targetUser?.nip || '',
      user_role: targetUser?.role || 'guru',
      user_jabatan: targetUser?.jabatan || '',
      tanggal,
      status,
      jam_masuk: jamMasuk || `${workSettings.jam_masuk || '07:00'}:00`,
      jam_pulang: jamPulang || `${getCheckoutTimeForDate(tanggal, workSettings).time}:00`,
      latitude: -6.9782,
      longitude: 108.4839,
      jarak_meter: 0,
      foto_masuk: null,
      foto_pulang: null,
      keterangan: keterangan ? `Manual: ${keterangan}` : 'Input manual oleh Admin',
      created_at: new Date().toISOString()
    };
    setAttendance(prev => {
      const filtered = prev.filter(a => !(a.tanggal === tanggal && (targetUser ? isRecordOwnedByUser(a, targetUser) : a.user_id === newRecord.user_id)));
      return [newRecord, ...filtered];
    });
    SupabaseService.insertAttendance(newRecord, targetUser?.id || userId);
  };

  const handleVerifyActivity = (reportId: string, catatanVerifikasi: string) => {
    if (!currentUser || (currentUser.role !== 'admin' && currentUser.role !== 'kepala_sekolah')) return;
    const targetReport = activityReports.find(r => r.id === reportId);
    if (!targetReport) return;

    const notePrefix = currentUser.role === 'kepala_sekolah' ? 'Catatan Kepala Sekolah' : 'Verif';
    const noteText = `${notePrefix} (${currentUser.nama}): ${catatanVerifikasi}`;
    const verifiedReport: ActivityReport = {
      ...targetReport,
      status: 'Diverifikasi',
      kendala: targetReport.kendala
        ? `${targetReport.kendala} | ${noteText}`
        : noteText,
      updated_at: new Date().toISOString()
    };
    setActivityReports(prev => prev.map(r => (r.id === reportId ? verifiedReport : r)));
    const ownerProfile = findProfileInList(profiles, verifiedReport.user_id);
    SupabaseService.upsertActivityReport(verifiedReport, ownerProfile?.id || verifiedReport.user_id);
  };

  const handleRequestTUReset = (req: Omit<PasswordResetRequest, 'id' | 'created_at'>) => {
    const ownerProfile = findProfileInList(profiles, req.user_id, req.user_nip);
    const cleanNip = normalizeNip(req.user_nip);
    const existingPending = passwordResets.find(
      r =>
        r.status === 'Menunggu Konfirmasi TU' &&
        (r.user_id === req.user_id ||
          (ownerProfile && (r.user_id === ownerProfile.id || r.user_id === ownerProfile.user_id)) ||
          (cleanNip && (r.user_nip || '').replace(/\s+/g, '').toLowerCase() === cleanNip))
    );
    if (existingPending) return;

    const newReq: PasswordResetRequest = {
      ...req,
      metode: 'konfirmasi_tu',
      id: `rst-${Date.now()}`,
      created_at: new Date().toISOString()
    };
    setPasswordResets(prev => [newReq, ...prev]);
    SupabaseService.upsertPasswordReset(newReq, ownerProfile?.id || req.user_id);

    // Send notification strictly to active Admin / Operator accounts
    const recipients = profiles.filter(
      p => p.role === 'admin' && p.status_aktif !== false
    );
    const targetRecipients = recipients.length > 0
      ? recipients
      : [{ id: 'usr-creator-01', user_id: 'usr-creator-01' } as Profile];

    const nowIso = new Date().toISOString();
    const newNotifs: NotificationItem[] = targetRecipients.map((recipient, idx) => ({
      id: `notif-rst-${Date.now()}-${idx}`,
      user_id: recipient.user_id || recipient.id,
      judul: 'Permintaan Reset Sandi Pegawai',
      pesan: `${req.user_nama} (${req.user_nip || 'Tanpa NIP'}) mengajukan reset kata sandi akun. Silakan tinjau di menu Data Pegawai.`,
      tipe: 'sistem',
      sudah_dibaca: false,
      created_at: nowIso
    }));

    setNotifications(prev => [...newNotifs, ...prev]);
    newNotifs.forEach((notif, idx) => {
      SupabaseService.upsertNotification(notif, targetRecipients[idx]?.id || notif.user_id);
    });

    const reqLog: AuditLog = {
      id: `log-rst-req-${Date.now()}`,
      user_id: ownerProfile?.user_id || req.user_id || 'system',
      user_name: req.user_nama,
      aksi: 'PERMINTAAN_RESET_SANDI',
      modul: 'Keamanan & Sandi',
      keterangan: `${req.user_nama} (${req.user_nip || 'Tanpa NIP'}) mengajukan permintaan reset kata sandi ke Admin / Operator Sekolah.`,
      created_at: nowIso
    };
    setAuditLogs(prev => [reqLog, ...prev]);
    SupabaseService.insertAuditLog(reqLog, ownerProfile?.id);
  };

  const handleApprovePasswordReset = (requestId: string, newPassword = '123456') => {
    if (!currentUser || currentUser.role !== 'admin') return;
    const targetReq = passwordResets.find(r => r.id === requestId);
    if (!targetReq) return;

    const targetNip = targetReq.user_nip;
    const targetName = targetReq.user_nama;

    const resolvedReq: PasswordResetRequest = {
      ...targetReq,
      metode: 'konfirmasi_tu',
      status: 'Disetujui',
      resolved_at: new Date().toISOString(),
      resolved_by: currentUser.nama || 'Admin Sekolah'
    };
    setPasswordResets(prev => prev.map(r => (r.id === requestId ? resolvedReq : r)));
    SupabaseService.upsertPasswordReset(resolvedReq, targetReq.user_id);

    const updatedProfiles: Profile[] = [];
    setProfiles(profList =>
      profList.map(p => {
        const matched = isRecordOwnedByUser(
          { user_id: targetReq.user_id, user_nip: targetNip },
          p
        );
        if (matched) {
          const nextProf = { ...p, password: newPassword, updated_at: new Date().toISOString() };
          updatedProfiles.push(nextProf);
          return nextProf;
        }
        return p;
      })
    );
    updatedProfiles.forEach(p => SupabaseService.upsertProfile(p));

    // Automatically mark related Admin/TU reset notifications for this user as read
    const readNotifs: NotificationItem[] = [];
    setNotifications(prev =>
      prev.map(n => {
        if (
          n.judul.includes('Reset Sandi') &&
          ((targetName && n.pesan.includes(targetName)) || (targetNip && n.pesan.includes(targetNip)))
        ) {
          const nextN = { ...n, sudah_dibaca: true };
          readNotifs.push(nextN);
          return nextN;
        }
        return n;
      })
    );
    readNotifs.forEach(n => SupabaseService.upsertNotification(n));

    const targetOwner = updatedProfiles[0];
    if (targetOwner) {
      const userNotif: NotificationItem = {
        id: `notif-rst-ok-${Date.now()}`,
        user_id: targetOwner.user_id || targetOwner.id,
        judul: 'Reset Kata Sandi Disetujui',
        pesan: `Permohonan reset kata sandi Anda telah disetujui oleh ${currentUser.nama}. Silakan segera ganti kata sandi di menu Profil setelah masuk.`,
        tipe: 'sistem',
        sudah_dibaca: false,
        created_at: new Date().toISOString()
      };
      setNotifications(prev => [userNotif, ...prev]);
      SupabaseService.upsertNotification(userNotif, targetOwner.id);
    }

    const approveLog: AuditLog = {
      id: `log-rst-ok-${Date.now()}`,
      user_id: currentUser.user_id,
      user_name: currentUser.nama,
      aksi: 'SETUJUI_RESET_SANDI',
      modul: 'Manajemen Pegawai & Sandi',
      keterangan: `${currentUser.nama} menyetujui reset kata sandi akun ${targetName} (${targetNip || '-'}).`,
      created_at: new Date().toISOString()
    };
    setAuditLogs(prev => [approveLog, ...prev]);
    SupabaseService.insertAuditLog(approveLog, currentUser.id);
  };

  const handleRejectPasswordReset = (requestId: string) => {
    if (!currentUser || currentUser.role !== 'admin') return;
    const targetReq = passwordResets.find(r => r.id === requestId);
    if (!targetReq) return;

    const rejectedReq: PasswordResetRequest = {
      ...targetReq,
      metode: 'konfirmasi_tu',
      status: 'Ditolak',
      resolved_at: new Date().toISOString(),
      resolved_by: currentUser.nama || 'Admin Sekolah'
    };
    setPasswordResets(prev => prev.map(r => (r.id === requestId ? rejectedReq : r)));
    SupabaseService.upsertPasswordReset(rejectedReq, targetReq.user_id);

    const targetNip = targetReq.user_nip;
    const targetName = targetReq.user_nama;
    const updatedNotifs: NotificationItem[] = [];
    setNotifications(prev =>
      prev.map(n => {
        if (
          n.judul.includes('Reset Sandi') &&
          ((targetName && n.pesan.includes(targetName)) || (targetNip && n.pesan.includes(targetNip)))
        ) {
          const nextN = { ...n, sudah_dibaca: true };
          updatedNotifs.push(nextN);
          return nextN;
        }
        return n;
      })
    );
    updatedNotifs.forEach(n => SupabaseService.upsertNotification(n));

    const rejectLog: AuditLog = {
      id: `log-rst-no-${Date.now()}`,
      user_id: currentUser.user_id,
      user_name: currentUser.nama,
      aksi: 'TOLAK_RESET_SANDI',
      modul: 'Manajemen Pegawai & Sandi',
      keterangan: `${currentUser.nama} menolak permohonan reset kata sandi untuk ${targetName} (${targetNip || '-'}).`,
      created_at: new Date().toISOString()
    };
    setAuditLogs(prev => [rejectLog, ...prev]);
    SupabaseService.insertAuditLog(rejectLog, currentUser.id);
  };

  const handleDeletePasswordReset = (requestId: string) => {
    if (!currentUser || currentUser.role !== 'admin') return;
    setPasswordResets(prev => prev.filter(r => r.id !== requestId));
    SupabaseService.deletePasswordReset(requestId);
  };

  const handleDeleteNotification = (id: string) => {
    setNotifications(prev => prev.filter(n => n.id !== id));
    SupabaseService.deleteNotification(id);
  };

  const handleClearAllNotifications = () => {
    if (!currentUser) return;
    setNotifications(prev => prev.filter(n => !isNotificationForUser(n, currentUser)));
    SupabaseService.clearAllNotifications([currentUser.id, currentUser.user_id]);
  };

  const handleMarkNotificationAsRead = (id: string) => {
    const targetNotif = notifications.find(n => n.id === id);
    setNotifications(prev => prev.map(n => (n.id === id ? { ...n, sudah_dibaca: true } : n)));
    if (targetNotif) {
      SupabaseService.upsertNotification({ ...targetNotif, sudah_dibaca: true });
    }
  };

  const handlePurgeAnnualHistory = async (targetYear: string): Promise<AnnualPurgeExecutionResult> => {
    const datasets = {
      attendance,
      leaveRequests,
      activityReports,
      performanceReports,
      notifications,
      auditLogs
    };

    const { matched, remaining, counts, storagePaths } = filterDatasetByTargetYear(datasets, targetYear);

    // Record purged year(s) so mock data for those years never re-seeds on reload
    AppStorage.addPurgedYear(targetYear);

    const supabaseResult = await SupabaseService.purgeAnnualHistory(
      targetYear,
      storagePaths,
      matched.performanceReports.map((p) => p.id)
    );

    const cleanupLog: AuditLog = {
      id: `log-purge-${Date.now()}`,
      user_id: currentUser?.user_id || currentUser?.id || 'usr-creator-01',
      user_name: currentUser?.nama || 'Admin',
      aksi: 'BACKUP_CLEANUP_TAHUNAN',
      modul: 'Backup & Arsip Tahunan',
      keterangan: `Membersihkan ${counts.totalRecords} data historis (${getTargetYearLabel(targetYear)}). ${supabaseResult.message}`,
      created_at: new Date().toISOString()
    };

    setAttendance(remaining.attendance);
    setLeaveRequests(remaining.leaveRequests);
    setActivityReports(remaining.activityReports);
    setPerformanceReports(remaining.performanceReports);
    setNotifications(remaining.notifications);
    setAuditLogs([cleanupLog, ...remaining.auditLogs]);
    SupabaseService.insertAuditLog(cleanupLog, currentUser?.id);

    return {
      localDeleted: counts.totalRecords,
      supabaseResult
    };
  };

  const handleRestoreBackup = (payload: AnnualBackupPayload): { restoredCount: number } => {
    const restoredYears = collectAvailableYears(payload.data);
    if (payload.targetYear) {
      restoredYears.push(payload.targetYear);
    }
    AppStorage.removePurgedYears(restoredYears);

    const computeMerged = <T extends { id: string }>(existing: T[], incoming: T[]): { merged: T[]; added: number } => {
      const existingIds = new Set(existing.map((item) => item.id));
      const newOnes = incoming.filter((item) => item && item.id && !existingIds.has(item.id));
      return {
        merged: newOnes.length > 0 ? [...existing, ...newOnes] : existing,
        added: newOnes.length
      };
    };

    const attRes = computeMerged(attendance, payload.data.attendance || []);
    const levRes = computeMerged(leaveRequests, payload.data.leaveRequests || []);
    const actRes = computeMerged(activityReports, payload.data.activityReports || []);
    const perfRes = computeMerged(performanceReports, payload.data.performanceReports || []);
    const notifRes = computeMerged(notifications, payload.data.notifications || []);
    const logRes = computeMerged(auditLogs, payload.data.auditLogs || []);

    const restoredCount =
      attRes.added +
      levRes.added +
      actRes.added +
      perfRes.added +
      notifRes.added +
      logRes.added;

    if (attRes.added > 0) setAttendance(attRes.merged);
    if (levRes.added > 0) setLeaveRequests(levRes.merged);
    if (actRes.added > 0) setActivityReports(actRes.merged);
    if (perfRes.added > 0) setPerformanceReports(perfRes.merged);
    if (notifRes.added > 0) setNotifications(notifRes.merged);
    if (logRes.added > 0) setAuditLogs(logRes.merged);

    return { restoredCount };
  };

  if (!currentUser) {
    return (
      <>
        <LoginScreen
          profiles={profiles}
          onLoginSuccess={handleLoginSuccess}
          onRequestTUReset={handleRequestTUReset}
          pendingResetRequests={passwordResets}
        />
        <OfflineIndicator />
      </>
    );
  }

  const handleGoHome = () => {
    setActiveTab('dashboard');
    setNavTick(t => t + 1);
  };

  // Render main tab view
  const renderTabContent = () => {
    // Dedicated Executive Route for Kepala Sekolah
    if (currentUser.role === 'kepala_sekolah') {
      if (activeTab === 'profil') {
        return (
          <ProfileView
            currentUser={currentUser}
            workSettings={workSettings}
            onUpdateProfile={handleUpdateProfile}
          />
        );
      }
      return (
        <ExecutiveMonitoringKepsek
          currentUser={currentUser}
          profiles={profiles}
          attendance={attendance}
          leaveRequests={leaveRequests}
          activityReports={activityReports}
          performanceReports={performanceReports}
          indicators={indicators}
          workSettings={workSettings}
          notifications={notifications}
          todayAttendance={todayAttendance}
          activeTab={activeTab}
          navSignal={navTick}
          onNavigateTab={(tab) => setActiveTab(tab as TabType)}
          onApproveLeave={handleApproveLeave}
          onVerifyActivity={handleVerifyActivity}
          onSubmitPerformance={handleSubmitPerformance}
          onUpdatePerformance={handleUpdatePerformance}
          onDeletePerformance={handleDeletePerformance}
          onSubmitAttendance={handleSubmitAttendance}
        />
      );
    }

    switch (activeTab) {
      case 'dashboard':
        return currentUser.role === 'admin' ? (
          <DashboardAdmin
            currentUser={currentUser}
            profiles={profiles}
            attendance={attendance}
            leaveRequests={leaveRequests}
            activityReports={activityReports}
            performanceReports={performanceReports}
            notifications={notifications}
            auditLogs={auditLogs}
            passwordResetRequests={passwordResets}
            workSettings={workSettings}
            onNavigate={(tab) => setActiveTab(tab)}
            onOpenBackupCleanup={() => {
              setOpenSettingsAdvanced(true);
              setActiveTab('pengaturan');
            }}
            onCorrectAttendance={handleCorrectAttendance}
            onApproveLeave={handleApproveLeave}
            onManualAttendance={handleManualAttendance}
            onVerifyActivity={handleVerifyActivity}
            onApprovePasswordReset={handleApprovePasswordReset}
            onRejectPasswordReset={handleRejectPasswordReset}
            onDeletePasswordReset={handleDeletePasswordReset}
            onToggleGpsAttendance={(enabled) => {
              const updatedSettings: WorkSettings = {
                ...workSettings,
                wajib_gps_masuk: enabled
              };
              setWorkSettings(updatedSettings);
              SupabaseService.saveWorkSettings(updatedSettings);
              const newLog: AuditLog = {
                id: `log-${Date.now()}`,
                user_id: currentUser.user_id,
                user_name: currentUser.nama,
                aksi: enabled ? 'AKTIFKAN_ABSEN_GPS' : 'NONAKTIFKAN_ABSEN_GPS',
                modul: 'Pengaturan GPS',
                keterangan: enabled
                  ? 'Operator mengaktifkan wajib validasi radius GPS untuk absen masuk'
                  : 'Operator menonaktifkan wajib validasi radius GPS untuk absen masuk',
                created_at: new Date().toISOString()
              };
              setAuditLogs(prev => [newLog, ...prev]);
              SupabaseService.insertAuditLog(newLog, currentUser.id);
            }}
          />
        ) : (
          <DashboardGuruTU
            currentUser={currentUser}
            todayAttendance={todayAttendance}
            attendance={attendance}
            leaveRequests={leaveRequests}
            activityReports={activityReports}
            performanceReports={performanceReports}
            workSettings={workSettings}
            onNavigate={(tab) => setActiveTab(tab)}
          />
        );

      case 'absensi':
        return (
          <AttendanceView
            currentUser={currentUser}
            todayAttendance={todayAttendance}
            workSettings={workSettings}
            onSubmitAttendance={handleSubmitAttendance}
          />
        );

      case 'riwayat':
        return (
          <AttendanceHistoryView
            currentUser={currentUser}
            attendance={attendance}
          />
        );

      case 'izin':
        return (
          <LeaveRequestView
            currentUser={currentUser}
            leaveRequests={leaveRequests}
            onSubmitLeave={handleSubmitLeave}
            onApproveLeave={handleApproveLeave}
          />
        );

      case 'kegiatan':
        return (
          <ActivityReportView
            currentUser={currentUser}
            activityReports={activityReports}
            activityCategories={activityCategories}
            onUpdateCategories={handleUpdateCategories}
            onSubmitActivity={handleSubmitActivity}
            onUpdateActivity={handleUpdateActivity}
            onDeleteActivity={handleDeleteActivity}
            onVerifyActivity={handleVerifyActivity}
          />
        );

      case 'kinerja':
        return (
          <PerformanceReportView
            currentUser={currentUser}
            profiles={profiles}
            indicators={indicators}
            performanceReports={performanceReports}
            attendance={attendance}
            activityReports={activityReports}
            leaveRequests={leaveRequests}
            workSettings={workSettings}
            onSubmitPerformance={handleSubmitPerformance}
            onUpdatePerformance={handleUpdatePerformance}
            onDeletePerformance={handleDeletePerformance}
          />
        );

      case 'rekap':
        return currentUser.role === 'admin' ? (
          <RecapExportView
            currentUser={currentUser}
            profiles={profiles}
            attendance={attendance}
            activityReports={activityReports}
            workSettings={workSettings}
          />
        ) : (
          <div className="flex flex-col items-center justify-center p-8 sm:p-12 bg-white border border-slate-200 rounded-3xl shadow-sm max-w-lg mx-auto text-center my-8">
            <div className="w-16 h-16 rounded-3xl bg-rose-50 border border-rose-200 text-rose-600 flex items-center justify-center mb-4 shadow-sm">
              <ShieldCheck className="w-8 h-8" />
            </div>
            <span className="text-[11px] font-bold uppercase tracking-wider text-rose-600 bg-rose-50 px-3 py-1 rounded-full border border-rose-200 mb-2">
              Akses Dibatasi
            </span>
            <h3 className="text-lg font-bold text-slate-900">Akses Khusus Admin</h3>
            <p className="text-xs text-slate-500 mt-2 leading-relaxed max-w-xs">
              Menu Rekapitulasi Presensi & Ekspor Laporan hanya dapat diakses oleh Admin Sekolah.
            </p>
            <button
              type="button"
              onClick={() => setActiveTab('dashboard')}
              className="mt-5 px-5 py-2.5 bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs rounded-2xl transition shadow-sm cursor-pointer"
            >
              Kembali ke Beranda
            </button>
          </div>
        );

      case 'users':
        return currentUser.role === 'admin' ? (
          <UserManagementView
            currentUser={currentUser}
            profiles={profiles}
            passwordResetRequests={passwordResets}
            initialSubTab={usersInitialSubTab}
            onAddProfile={handleAddProfile}
            onBulkImportProfiles={handleBulkImportProfiles}
            onUpdateProfile={handleUpdateProfile}
            onDeleteProfile={handleDeleteProfile}
            onApprovePasswordReset={handleApprovePasswordReset}
            onRejectPasswordReset={handleRejectPasswordReset}
            onDeletePasswordReset={handleDeletePasswordReset}
          />
        ) : (
          <div className="flex flex-col items-center justify-center p-8 sm:p-12 bg-white border border-slate-200 rounded-3xl shadow-sm max-w-lg mx-auto text-center my-8">
            <div className="w-16 h-16 rounded-3xl bg-rose-50 border border-rose-200 text-rose-600 flex items-center justify-center mb-4 shadow-sm">
              <ShieldCheck className="w-8 h-8" />
            </div>
            <span className="text-[11px] font-bold uppercase tracking-wider text-rose-600 bg-rose-50 px-3 py-1 rounded-full border border-rose-200 mb-2">
              Akses Dibatasi
            </span>
            <h3 className="text-lg font-bold text-slate-900">Akses Khusus Admin</h3>
            <p className="text-xs text-slate-500 mt-2 leading-relaxed max-w-xs">
              Menu Manajemen Pegawai &amp; Konfirmasi Reset Sandi hanya dapat diakses oleh Admin / Operator Sekolah.
            </p>
            <button
              type="button"
              onClick={() => setActiveTab('dashboard')}
              className="mt-5 px-5 py-2.5 bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs rounded-2xl transition shadow-sm cursor-pointer"
            >
              Kembali ke Beranda
            </button>
          </div>
        );

      case 'pengaturan':
        return currentUser.role === 'admin' ? (
          <WorkSettingsView
            currentUser={currentUser}
            profiles={profiles}
            workSettings={workSettings}
            onSaveSettings={(nextSettings) => {
              const prevGps = workSettings.wajib_gps_masuk !== false;
              const nextGps = nextSettings.wajib_gps_masuk !== false;
              setWorkSettings(nextSettings);
              SupabaseService.saveWorkSettings(nextSettings);
              if (prevGps !== nextGps) {
                const newLog: AuditLog = {
                  id: `log-${Date.now()}`,
                  user_id: currentUser.user_id,
                  user_name: currentUser.nama,
                  aksi: nextGps ? 'AKTIFKAN_ABSEN_GPS' : 'NONAKTIFKAN_ABSEN_GPS',
                  modul: 'Pengaturan GPS',
                  keterangan: nextGps
                    ? 'Operator mengaktifkan wajib validasi radius GPS untuk absen masuk'
                    : 'Operator menonaktifkan wajib validasi radius GPS untuk absen masuk',
                  created_at: new Date().toISOString()
                };
                setAuditLogs(prev => [newLog, ...prev]);
                SupabaseService.insertAuditLog(newLog, currentUser.id);
              }
            }}
            activityCategories={activityCategories}
            onUpdateCategories={handleUpdateCategories}
            attendance={attendance}
            leaveRequests={leaveRequests}
            activityReports={activityReports}
            performanceReports={performanceReports}
            notifications={notifications}
            auditLogs={auditLogs}
            onPurgeAnnualHistory={handlePurgeAnnualHistory}
            onRestoreBackup={handleRestoreBackup}
            defaultOpenAdvanced={openSettingsAdvanced}
            onConsumeDefaultOpenAdvanced={() => setOpenSettingsAdvanced(false)}
          />
        ) : (
          <div className="flex flex-col items-center justify-center p-8 sm:p-12 bg-white border border-slate-200 rounded-3xl shadow-sm max-w-lg mx-auto text-center my-8">
            <div className="w-16 h-16 rounded-3xl bg-rose-50 border border-rose-200 text-rose-600 flex items-center justify-center mb-4 shadow-sm">
              <ShieldCheck className="w-8 h-8" />
            </div>
            <span className="text-[11px] font-bold uppercase tracking-wider text-rose-600 bg-rose-50 px-3 py-1 rounded-full border border-rose-200 mb-2">
              Akses Dibatasi
            </span>
            <h3 className="text-lg font-bold text-slate-900">Akses Khusus Admin</h3>
            <p className="text-xs text-slate-500 mt-2 leading-relaxed max-w-xs">
              Menu Pengaturan Sekolah, Backup &amp; Database hanya dapat diakses oleh Admin / Operator Sekolah.
            </p>
            <button
              type="button"
              onClick={() => setActiveTab('dashboard')}
              className="mt-5 px-5 py-2.5 bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs rounded-2xl transition shadow-sm cursor-pointer"
            >
              Kembali ke Beranda
            </button>
          </div>
        );

      case 'profil':
        return (
          <ProfileView
            currentUser={currentUser}
            workSettings={workSettings}
            onUpdateProfile={handleUpdateProfile}
          />
        );

      default:
        return null;
    }
  };

  return (
    <div className="min-h-screen bg-slate-100 text-slate-900 font-sans flex flex-col selection:bg-blue-600 selection:text-white">
      <Navbar
        currentUser={currentUser}
        onLogout={handleLogout}
        unreadCount={unreadNotifCount}
        onOpenNotifications={() => setIsNotifOpen(true)}
        onOpenProfile={() => setActiveTab('profil')}
        onGoHome={handleGoHome}
      />

      <main className="flex-1 py-3 sm:py-4 px-3 sm:px-6 lg:px-8">
        <div className={`${isMobileViewport ? 'w-full max-w-2xl' : 'max-w-7xl'} mx-auto pb-24`}>
          {currentUser.role === 'admin' && activeTab !== 'profil' && (
            <nav
              aria-label="Navigasi Operator"
              className="hidden md:flex items-center gap-1 p-1.5 bg-white border border-slate-200/90 rounded-2xl shadow-xs mb-5 overflow-x-auto"
            >
              {(
                [
                  { id: 'dashboard', label: 'Beranda', icon: Home },
                  {
                    id: 'kegiatan',
                    label: 'Verifikasi Jurnal',
                    icon: ClipboardCheck,
                    badge: activityReports.filter(a => a.status === 'Terkirim').length
                  },
                  {
                    id: 'users',
                    label: 'Data Pegawai',
                    icon: Users,
                    badge: passwordResets.filter(r => r.status === 'Menunggu Konfirmasi TU').length
                  },
                  { id: 'absensi', label: 'Absen Saya', icon: CalendarCheck },
                  { id: 'rekap', label: 'Rekap & Ekspor', icon: FileText },
                  { id: 'pengaturan', label: 'Pengaturan', icon: Settings }
                ] as const
              ).map(item => {
                const Icon = item.icon;
                const isActive = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      if (item.id === 'users') setUsersInitialSubTab('pegawai');
                      setActiveTab(item.id);
                    }}
                    className={`px-3.5 py-2 text-xs font-medium rounded-xl whitespace-nowrap shrink-0 transition-colors flex items-center gap-1.5 cursor-pointer ${
                      isActive
                        ? 'bg-slate-900 text-white shadow-xs font-semibold'
                        : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'
                    }`}
                  >
                    <Icon className={`w-3.5 h-3.5 ${isActive ? 'text-amber-300' : 'text-slate-500'}`} />
                    <span>{item.label}</span>
                    {'badge' in item && item.badge > 0 && (
                      <span
                        className={`ml-0.5 text-[10px] font-mono font-bold tabular-nums ${
                          isActive ? 'text-amber-300' : 'text-amber-600'
                        }`}
                      >
                        ({item.badge})
                      </span>
                    )}
                  </button>
                );
              })}
            </nav>
          )}
          {(currentUser.role === 'guru' || currentUser.role === 'tu') && activeTab !== 'profil' && (
            <nav
              aria-label="Navigasi Pegawai"
              className="hidden md:flex items-center gap-1 p-1.5 bg-white border border-slate-200/90 rounded-2xl shadow-xs mb-5 overflow-x-auto"
            >
              {(
                [
                  { id: 'dashboard', label: 'Beranda', icon: Home },
                  { id: 'absensi', label: 'Absen', icon: CalendarCheck },
                  { id: 'riwayat', label: 'Riwayat', icon: History },
                  { id: 'izin', label: 'Izin & Cuti', icon: FileCheck },
                  { id: 'kegiatan', label: 'Jurnal Kegiatan', icon: FileText },
                  { id: 'kinerja', label: 'Kinerja SKP', icon: Award }
                ] as const
              ).map(item => {
                const Icon = item.icon;
                const isActive = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setActiveTab(item.id)}
                    className={`px-3.5 py-2 text-xs font-medium rounded-xl whitespace-nowrap shrink-0 transition-colors flex items-center gap-1.5 cursor-pointer ${
                      isActive
                        ? 'bg-slate-900 text-white shadow-xs font-semibold'
                        : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'
                    }`}
                  >
                    <Icon className={`w-3.5 h-3.5 ${isActive ? 'text-amber-300' : 'text-slate-500'}`} />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </nav>
          )}
          {renderTabContent()}
        </div>
      </main>

      <BottomNav
        activeTab={activeTab}
        onSelectTab={(tab) => {
          if (tab === 'users') {
            setUsersInitialSubTab('pegawai');
          }
          setActiveTab(tab);
          setNavTick(t => t + 1);
        }}
        userRole={currentUser.role}
      />

      <NotificationsModal
        isOpen={isNotifOpen}
        onClose={() => setIsNotifOpen(false)}
        notifications={userNotifications}
        onMarkAllAsRead={() => {
          setNotifications(prev =>
            prev.map(n => (isNotificationForUser(n, currentUser) ? { ...n, sudah_dibaca: true } : n))
          );
          SupabaseService.markAllNotificationsRead([currentUser.id, currentUser.user_id]);
        }}
        onDeleteNotification={handleDeleteNotification}
        onClearAllNotifications={handleClearAllNotifications}
        onMarkAsRead={handleMarkNotificationAsRead}
        canManageResets={currentUser.role === 'admin'}
        onOpenResetQueue={() => {
          setUsersInitialSubTab('reset_requests');
          setActiveTab('users');
        }}
      />
      <OfflineIndicator />
    </div>
  );
}
