import { getSupabaseClient } from './supabase';
import {
  Profile,
  AttendanceRecord,
  LeaveRequest,
  ActivityReport,
  ActivityCategoryItem,
  PerformanceReport,
  WorkSettings,
  NotificationItem,
  AuditLog,
  PasswordResetRequest
} from '../types';
import {
  INITIAL_PROFILES,
  INITIAL_ACTIVITY_CATEGORIES,
  INITIAL_INDICATORS,
  INITIAL_WORK_SETTINGS
} from './mockData';
import { normalizeProfilePhoto } from './defaultAvatar';
import {
  BulkImportExecutionResult,
  CsvImportPreviewRow,
  generateProfileUUID,
  normalizeNipKey
} from './csvImport';
import { buildAttachedStaffProfiles } from './attachedStaffSeed';
import { DEFAULT_ACTIVE_WORK_DAYS, normalizeCheckoutSchedule } from './scheduleUtils';

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function toDeterministicUUID(rawId: string): string {
  if (!rawId) return generateProfileUUID();
  if (UUID_REGEX.test(rawId)) return rawId.toLowerCase();
  let h1 = 0x811c9dc5;
  let h2 = 0x9e3779b9;
  let h3 = 0x85ebca6b;
  let h4 = 0xc2b2ae35;
  for (let i = 0; i < rawId.length; i++) {
    const c = rawId.charCodeAt(i);
    h1 = Math.imul(h1 ^ c, 0x01000193) >>> 0;
    h2 = Math.imul(h2 ^ (c + i), 0x85ebca6b) >>> 0;
    h3 = Math.imul(h3 ^ (c * 31), 0xc2b2ae35) >>> 0;
    h4 = Math.imul(h4 ^ (c ^ 0xa5), 0x27d4eb2f) >>> 0;
  }
  const hex =
    h1.toString(16).padStart(8, '0') +
    h2.toString(16).padStart(8, '0') +
    h3.toString(16).padStart(8, '0') +
    h4.toString(16).padStart(8, '0');
  const p1 = hex.slice(0, 8);
  const p2 = hex.slice(8, 12);
  const p3 = '4' + hex.slice(13, 16);
  const variantNibble = (8 + (parseInt(hex[16], 16) % 4)).toString(16);
  const p4 = variantNibble + hex.slice(17, 20);
  const p5 = hex.slice(20, 32);
  return `${p1}-${p2}-${p3}-${p4}-${p5}`;
}

export class SupabaseService {
  // --- PROFILES ---
  static async getProfiles(): Promise<Profile[] | null> {
    const client = getSupabaseClient();
    if (!client) return null;

    try {
      const { data, error } = await client.from('profiles').select('*').order('nama', { ascending: true });
      if (error) {
        console.warn('Supabase getProfiles error:', error.message);
        return null;
      }
      return (data || []).map((row: any) => ({
        ...row,
        id: String(row.id),
        user_id: row.user_id ? String(row.user_id) : String(row.id),
        nip: row.nip ? String(row.nip) : '',
        nama: String(row.nama || ''),
        email: row.email ? String(row.email) : '',
        email_pribadi: row.email_pribadi ? String(row.email_pribadi) : '',
        password: row.password ? String(row.password) : '123456',
        nomor_telepon: row.nomor_telepon ? String(row.nomor_telepon) : '',
        foto: normalizeProfilePhoto(row.foto),
        status_aktif: row.status_aktif !== false
      })) as Profile[];
    } catch (e) {
      console.warn('Supabase getProfiles exception:', e);
      return null;
    }
  }

  static async upsertProfile(profile: Profile): Promise<boolean> {
    const client = getSupabaseClient();
    if (!client) return false;

    const fullPayload: Record<string, any> = {
      id: toDeterministicUUID(profile.id || profile.user_id),
      nip: profile.nip ? String(profile.nip) : null,
      nama: profile.nama,
      email: profile.email ? String(profile.email) : null,
      email_pribadi: profile.email_pribadi ? String(profile.email_pribadi) : null,
      password: profile.password || '123456',
      jabatan: profile.jabatan,
      role: profile.role,
      nomor_telepon: profile.nomor_telepon ? String(profile.nomor_telepon) : null,
      foto: normalizeProfilePhoto(profile.foto),
      status_aktif: profile.status_aktif !== false,
      updated_at: new Date().toISOString()
    };

    try {
      const { error } = await client.from('profiles').upsert(fullPayload, { onConflict: 'id' });
      if (error) {
        // Fallback if remote table does not have email_pribadi or password column yet
        if (error.message?.includes('email_pribadi') || error.message?.includes('password')) {
          const { email_pribadi: _ep, password: _pw, ...legacyPayload } = fullPayload;
          const { error: retryErr } = await client.from('profiles').upsert(legacyPayload, { onConflict: 'id' });
          if (retryErr) console.warn('Supabase upsertProfile retry error:', retryErr.message);
          return !retryErr;
        }
        console.warn('Supabase upsertProfile error:', error.message);
      }
      return !error;
    } catch (e) {
      console.warn('Supabase upsertProfile exception:', e);
      return false;
    }
  }

  static async deleteProfile(profileId: string): Promise<boolean> {
    const client = getSupabaseClient();
    if (!client) return false;
    try {
      const uuid = toDeterministicUUID(profileId);
      const { error } = await client.from('profiles').delete().eq('id', uuid);
      if (error) console.warn('Supabase deleteProfile error:', error.message);
      return !error;
    } catch (e) {
      console.warn('Supabase deleteProfile exception:', e);
      return false;
    }
  }

  static async bulkImportProfiles(
    previewRows: CsvImportPreviewRow[],
    existingLocalProfiles: Profile[]
  ): Promise<BulkImportExecutionResult> {
    const client = getSupabaseClient();
    const skippedRows: BulkImportExecutionResult['skippedRows'] = [];
    const failedRows: BulkImportExecutionResult['failedRows'] = [];

    previewRows.forEach((r) => {
      if (r.status === 'skipped') {
        skippedRows.push({
          rowNumber: r.rowNumber,
          nama: r.nama,
          nip: r.nip,
          reason: r.reason || 'Data duplikat dilewati.'
        });
      } else if (r.status === 'failed') {
        failedRows.push({
          rowNumber: r.rowNumber,
          nama: r.nama,
          nip: r.nip,
          reason: r.reason || 'Data tidak valid.'
        });
      }
    });

    const readyRows = previewRows.filter((r) => r.status === 'ready');
    if (readyRows.length === 0) {
      return {
        importedCount: 0,
        skippedCount: skippedRows.length,
        failedCount: failedRows.length,
        importedProfiles: [],
        skippedRows,
        failedRows,
        supabaseSynced: Boolean(client),
        supabaseMessage: client
          ? 'Tidak ada baris baru yang siap diimpor ke Supabase.'
          : 'Mode penyimpanan lokal: tidak ada baris baru untuk diimpor.'
      };
    }

    const remoteNipSet = new Set<string>();
    const remoteNameWithoutNipSet = new Set<string>();
    existingLocalProfiles.forEach((p) => {
      const k = normalizeNipKey(p.nip);
      if (k) remoteNipSet.add(k);
      else if (p.nama) remoteNameWithoutNipSet.add(p.nama.trim().toLowerCase());
    });

    if (client) {
      try {
        const { data: dbExisting, error: fetchErr } = await client.from('profiles').select('nip, nama');
        if (!fetchErr && Array.isArray(dbExisting)) {
          dbExisting.forEach((row: any) => {
            const k = normalizeNipKey(row.nip || '');
            if (k) remoteNipSet.add(k);
            else if (row.nama) remoteNameWithoutNipSet.add(String(row.nama).trim().toLowerCase());
          });
        }
      } catch (err) {
        console.warn('Supabase duplicate pre-check warning:', err);
      }
    }

    const candidates: { row: CsvImportPreviewRow; profile: Profile; dbPayload: Record<string, any> }[] = [];
    const nowIso = new Date().toISOString();

    for (const row of readyRows) {
      const nipKey = normalizeNipKey(row.nip);
      if (nipKey && remoteNipSet.has(nipKey)) {
        skippedRows.push({
          rowNumber: row.rowNumber,
          nama: row.nama,
          nip: row.nip,
          reason: `NIP ${row.nip} sudah terdaftar di database Supabase.`
        });
        continue;
      }
      if (!nipKey && remoteNameWithoutNipSet.has(row.nama.trim().toLowerCase())) {
        skippedRows.push({
          rowNumber: row.rowNumber,
          nama: row.nama,
          nip: '',
          reason: `Pegawai "${row.nama}" sudah terdaftar di database Supabase.`
        });
        continue;
      }

      const generatedId = generateProfileUUID();
      const profile: Profile = {
        id: generatedId,
        user_id: generatedId,
        nip: row.nip ? String(row.nip) : '',
        nama: row.nama,
        email: '',
        password: '123456',
        jabatan: row.jabatan,
        role: row.role,
        nomor_telepon: '',
        foto: '',
        status_aktif: true,
        created_at: nowIso
      };

      const dbPayload: Record<string, any> = {
        id: generatedId,
        user_id: null,
        nip: row.nip ? String(row.nip) : null,
        nama: row.nama,
        email: null,
        jabatan: row.jabatan,
        role: row.role,
        nomor_telepon: null,
        foto: '',
        status_aktif: true,
        created_at: nowIso
      };

      candidates.push({ row, profile, dbPayload });
      if (nipKey) remoteNipSet.add(nipKey);
      else remoteNameWithoutNipSet.add(row.nama.trim().toLowerCase());
    }

    if (candidates.length === 0) {
      return {
        importedCount: 0,
        skippedCount: skippedRows.length,
        failedCount: failedRows.length,
        importedProfiles: [],
        skippedRows,
        failedRows,
        supabaseSynced: Boolean(client),
        supabaseMessage: 'Semua baris pada file sudah terdaftar di sistem.'
      };
    }

    if (!client) {
      const importedProfiles = candidates.map((c) => c.profile);
      return {
        importedCount: importedProfiles.length,
        skippedCount: skippedRows.length,
        failedCount: failedRows.length,
        importedProfiles,
        skippedRows,
        failedRows,
        supabaseSynced: false,
        supabaseMessage:
          'Data disimpan di penyimpanan aplikasi lokal. Hubungkan URL & Anon Key Supabase pada menu Pengaturan jika ingin sinkronisasi cloud otomatis.'
      };
    }

    const importedProfiles: Profile[] = [];
    const { error: batchError } = await client.from('profiles').insert(candidates.map((c) => c.dbPayload));

    if (!batchError) {
      candidates.forEach((c) => importedProfiles.push(c.profile));
      return {
        importedCount: importedProfiles.length,
        skippedCount: skippedRows.length,
        failedCount: failedRows.length,
        importedProfiles,
        skippedRows,
        failedRows,
        supabaseSynced: true,
        supabaseMessage: `Berhasil menyimpan ${importedProfiles.length} data pegawai langsung ke tabel profiles Supabase.`
      };
    }

    console.warn('Supabase batch insert notice, retrying row-by-row:', batchError.message);
    for (const item of candidates) {
      const { error: rowErr } = await client.from('profiles').insert(item.dbPayload);
      if (!rowErr) {
        importedProfiles.push(item.profile);
      } else if (rowErr.code === '23505') {
        skippedRows.push({
          rowNumber: item.row.rowNumber,
          nama: item.row.nama,
          nip: item.row.nip,
          reason: `Data duplikat di Supabase (${rowErr.message}).`
        });
      } else {
        failedRows.push({
          rowNumber: item.row.rowNumber,
          nama: item.row.nama,
          nip: item.row.nip,
          reason: `Gagal simpan ke Supabase: ${rowErr.message}`
        });
      }
    }

    return {
      importedCount: importedProfiles.length,
      skippedCount: skippedRows.length,
      failedCount: failedRows.length,
      importedProfiles,
      skippedRows,
      failedRows,
      supabaseSynced: importedProfiles.length > 0,
      supabaseMessage:
        importedProfiles.length > 0
          ? `Berhasil mengimpor ${importedProfiles.length} data ke Supabase (${failedRows.length} gagal, ${skippedRows.length} dilewati).`
          : `Gagal menyimpan ke database Supabase: ${batchError.message}`
    };
  }

  // --- ATTENDANCE ---
  static async getAttendance(): Promise<AttendanceRecord[] | null> {
    const client = getSupabaseClient();
    if (!client) return null;

    try {
      const { data, error } = await client.from('attendance').select('*').order('tanggal', { ascending: false });
      if (error) {
        console.warn('Supabase getAttendance error:', error.message);
        return null;
      }
      return (data || []).map((row: any) => ({
        ...row,
        id: row.id ? String(row.id) : `att-${Math.random().toString(36).slice(2, 8)}`,
        user_id: row.user_id ? String(row.user_id) : '',
        tanggal: row.tanggal ? String(row.tanggal) : '',
        status: row.status || 'Hadir',
        keterangan: row.keterangan ?? ''
      })) as AttendanceRecord[];
    } catch (e) {
      console.warn('Supabase getAttendance exception:', e);
      return null;
    }
  }

  static async insertAttendance(record: AttendanceRecord, profileId?: string): Promise<boolean> {
    const client = getSupabaseClient();
    if (!client) return false;

    const payload: Record<string, any> = {
      id: toDeterministicUUID(record.id),
      user_id: toDeterministicUUID(profileId || record.user_id),
      tanggal: record.tanggal,
      jam_masuk: record.jam_masuk || null,
      jam_pulang: record.jam_pulang || null,
      status: record.status,
      keterangan: record.keterangan || null,
      latitude: record.latitude ?? null,
      longitude: record.longitude ?? null,
      jarak_meter: record.jarak_meter ?? null,
      foto_masuk: record.foto_masuk || null,
      foto_pulang: record.foto_pulang || null,
      foto_masuk_storage_path: record.foto_masuk_storage_path || null,
      foto_pulang_storage_path: record.foto_pulang_storage_path || null,
      foto_masuk_size_kb: record.foto_masuk_size_kb ?? null,
      foto_pulang_size_kb: record.foto_pulang_size_kb ?? null,
      created_at: record.created_at || new Date().toISOString(),
      updated_at: new Date().toISOString()
    };

    try {
      const { error } = await client.from('attendance').upsert(payload, { onConflict: 'user_id,tanggal' });
      if (error) {
        if (error.message?.includes('storage_path') || error.message?.includes('size_kb')) {
          const {
            foto_masuk_storage_path: _a,
            foto_pulang_storage_path: _b,
            foto_masuk_size_kb: _c,
            foto_pulang_size_kb: _d,
            ...legacyPayload
          } = payload;
          const { error: retryErr } = await client
            .from('attendance')
            .upsert(legacyPayload, { onConflict: 'user_id,tanggal' });
          if (retryErr) console.warn('Supabase insertAttendance retry error:', retryErr.message);
          return !retryErr;
        }
        console.warn('Supabase insertAttendance error:', error.message);
      }
      return !error;
    } catch (e) {
      console.warn('Supabase insertAttendance exception:', e);
      return false;
    }
  }

  // --- LEAVE REQUESTS ---
  static async getLeaveRequests(): Promise<LeaveRequest[] | null> {
    const client = getSupabaseClient();
    if (!client) return null;

    try {
      const { data, error } = await client.from('leave_requests').select('*').order('created_at', { ascending: false });
      if (error) {
        console.warn('Supabase getLeaveRequests error:', error.message);
        return null;
      }
      return (data || []).map((row: any) => ({
        ...row,
        id: row.id ? String(row.id) : `lev-${Math.random().toString(36).slice(2, 8)}`,
        user_id: row.user_id ? String(row.user_id) : '',
        status: row.status || 'Menunggu',
        alasan: row.alasan ?? ''
      })) as LeaveRequest[];
    } catch (e) {
      console.warn('Supabase getLeaveRequests exception:', e);
      return null;
    }
  }

  static async upsertLeaveRequest(
    request: LeaveRequest,
    profileId?: string,
    approvedByProfileId?: string | null
  ): Promise<boolean> {
    const client = getSupabaseClient();
    if (!client) return false;

    const resolvedApprovedBy = approvedByProfileId
      ? toDeterministicUUID(approvedByProfileId)
      : request.approved_by && UUID_REGEX.test(request.approved_by)
      ? request.approved_by
      : null;

    const payload: Record<string, any> = {
      id: toDeterministicUUID(request.id),
      user_id: toDeterministicUUID(profileId || request.user_id),
      jenis: request.jenis,
      tanggal_mulai: request.tanggal_mulai,
      tanggal_selesai: request.tanggal_selesai,
      alasan: request.alasan,
      dokumen: request.dokumen || null,
      status: request.status,
      approved_by: resolvedApprovedBy,
      approved_at: request.approved_at || null,
      catatan_admin: request.catatan_admin || null,
      created_at: request.created_at || new Date().toISOString()
    };

    try {
      const { error } = await client.from('leave_requests').upsert(payload, { onConflict: 'id' });
      if (error) console.warn('Supabase upsertLeaveRequest error:', error.message);
      return !error;
    } catch (e) {
      console.warn('Supabase upsertLeaveRequest exception:', e);
      return false;
    }
  }

  // --- ACTIVITY CATEGORIES ---
  static async getActivityCategories(): Promise<ActivityCategoryItem[] | null> {
    const client = getSupabaseClient();
    if (!client) return null;

    try {
      const { data, error } = await client.from('activity_categories').select('*').order('id', { ascending: true });
      if (error) {
        console.warn('Supabase getActivityCategories error:', error.message);
        return null;
      }
      return (data || []).map((row: any) => ({
        ...row,
        id: String(row.id),
        nama: String(row.nama || ''),
        role_scope: (row.role_scope === 'guru' || row.role_scope === 'tu' ? row.role_scope : 'semua') as ActivityCategoryItem['role_scope'],
        is_mandatory_photo: Boolean(row.is_mandatory_photo),
        deskripsi: row.deskripsi ? String(row.deskripsi) : '',
        aktif: row.aktif !== false
      })) as ActivityCategoryItem[];
    } catch (e) {
      console.warn('Supabase getActivityCategories exception:', e);
      return null;
    }
  }

  static async syncActivityCategories(categories: ActivityCategoryItem[]): Promise<boolean> {
    const client = getSupabaseClient();
    if (!client) return false;

    try {
      const payload = categories.map((c) => ({
        id: c.id,
        nama: c.nama,
        role_scope: c.role_scope,
        is_mandatory_photo: Boolean(c.is_mandatory_photo),
        deskripsi: c.deskripsi || null,
        aktif: c.aktif !== false
      }));
      const { error: upsertErr } = await client.from('activity_categories').upsert(payload, { onConflict: 'id' });
      if (upsertErr) {
        // Fallback if remote Supabase table has not migrated is_mandatory_photo column yet
        if (upsertErr.message?.includes('is_mandatory_photo')) {
          const legacyPayload = payload.map(({ is_mandatory_photo: _imp, ...rest }) => rest);
          const { error: retryErr } = await client.from('activity_categories').upsert(legacyPayload, { onConflict: 'id' });
          if (retryErr) {
            console.warn('Supabase syncActivityCategories retry error:', retryErr.message);
            return false;
          }
        } else {
          console.warn('Supabase syncActivityCategories upsert error:', upsertErr.message);
          return false;
        }
      }

      // Remove deleted categories on server
      const { data: existingRows } = await client.from('activity_categories').select('id');
      if (Array.isArray(existingRows)) {
        const keepIds = new Set(categories.map((c) => c.id));
        const toDelete = existingRows.map((r: any) => String(r.id)).filter((id) => !keepIds.has(id));
        if (toDelete.length > 0) {
          await client.from('activity_categories').delete().in('id', toDelete);
        }
      }
      return true;
    } catch (e) {
      console.warn('Supabase syncActivityCategories exception:', e);
      return false;
    }
  }

  // --- ACTIVITY REPORTS ---
  static async getActivityReports(): Promise<ActivityReport[] | null> {
    const client = getSupabaseClient();
    if (!client) return null;

    try {
      const { data, error } = await client
        .from('activity_reports')
        .select('*')
        .order('tanggal', { ascending: false });
      if (error) {
        console.warn('Supabase getActivityReports error:', error.message);
        return null;
      }
      return (data || []).map((row: any) => ({
        ...row,
        id: row.id ? String(row.id) : `act-${Math.random().toString(36).slice(2, 8)}`,
        user_id: row.user_id ? String(row.user_id) : '',
        tanggal: row.tanggal ? String(row.tanggal) : '',
        waktu_mulai: row.waktu_mulai || '07:00',
        waktu_selesai: row.waktu_selesai || '15:00',
        status: row.status || 'Terkirim'
      })) as ActivityReport[];
    } catch (e) {
      console.warn('Supabase getActivityReports exception:', e);
      return null;
    }
  }

  static async upsertActivityReport(report: ActivityReport, profileId?: string): Promise<boolean> {
    const client = getSupabaseClient();
    if (!client) return false;

    const fullPayload: Record<string, any> = {
      id: toDeterministicUUID(report.id),
      user_id: toDeterministicUUID(profileId || report.user_id),
      user_name: report.user_name || null,
      user_role: report.user_role || null,
      tanggal: report.tanggal,
      jenis_kegiatan: report.jenis_kegiatan,
      judul: report.judul,
      deskripsi: report.deskripsi,
      waktu_mulai: report.waktu_mulai || '07:00',
      waktu_selesai: report.waktu_selesai || '15:00',
      tempat: report.tempat || '-',
      hasil: report.hasil || null,
      kendala: report.kendala || null,
      tindak_lanjut: report.tindak_lanjut || null,
      attachment: report.attachment || null,
      attachment_storage_path: report.attachment_storage_path || null,
      attachment_size_kb: report.attachment_size_kb ?? null,
      status: report.status || 'Terkirim',
      created_at: report.created_at || new Date().toISOString(),
      updated_at: report.updated_at || new Date().toISOString()
    };

    try {
      const { error } = await client.from('activity_reports').upsert(fullPayload, { onConflict: 'id' });
      if (error) {
        if (error.message?.includes('user_name') || error.message?.includes('attachment_storage_path')) {
          const {
            user_name: _un,
            user_role: _ur,
            attachment_storage_path: _asp,
            attachment_size_kb: _ask,
            ...legacyPayload
          } = fullPayload;
          const { error: retryErr } = await client.from('activity_reports').upsert(legacyPayload, { onConflict: 'id' });
          if (retryErr) console.warn('Supabase upsertActivityReport retry error:', retryErr.message);
          return !retryErr;
        }
        console.warn('Supabase upsertActivityReport error:', error.message);
      }
      return !error;
    } catch (e) {
      console.warn('Supabase upsertActivityReport exception:', e);
      return false;
    }
  }

  static async deleteActivityReport(reportId: string): Promise<boolean> {
    const client = getSupabaseClient();
    if (!client) return false;
    try {
      const uuid = toDeterministicUUID(reportId);
      const { error } = await client.from('activity_reports').delete().eq('id', uuid);
      if (error) console.warn('Supabase deleteActivityReport error:', error.message);
      return !error;
    } catch (e) {
      console.warn('Supabase deleteActivityReport exception:', e);
      return false;
    }
  }

  // --- PERFORMANCE REPORTS ---
  static async getPerformanceReports(): Promise<PerformanceReport[] | null> {
    const client = getSupabaseClient();
    if (!client) return null;

    try {
      const { data, error } = await client
        .from('performance_reports')
        .select('*')
        .order('created_at', { ascending: false });
      if (error) {
        console.warn('Supabase getPerformanceReports error:', error.message);
        return null;
      }
      return (data || []).map((row: any) => ({
        ...row,
        total_nilai: Number(row.total_nilai || 0),
        persentase: Number(row.persentase || 0),
        scores: Array.isArray(row.scores) ? row.scores : []
      })) as PerformanceReport[];
    } catch (e) {
      console.warn('Supabase getPerformanceReports exception:', e);
      return null;
    }
  }

  static async upsertPerformanceReport(report: PerformanceReport, profileId?: string): Promise<boolean> {
    const client = getSupabaseClient();
    if (!client) return false;

    const fullPayload: Record<string, any> = {
      id: toDeterministicUUID(report.id),
      user_id: toDeterministicUUID(profileId || report.user_id),
      user_name: report.user_name || null,
      user_role: report.user_role || null,
      periode: report.periode,
      total_nilai: report.total_nilai,
      persentase: report.persentase,
      kategori: report.kategori,
      catatan: report.catatan || null,
      scores: report.scores || [],
      created_at: report.created_at || new Date().toISOString(),
      updated_at: report.updated_at || new Date().toISOString()
    };

    try {
      const { error } = await client.from('performance_reports').upsert(fullPayload, { onConflict: 'id' });
      if (error) {
        if (error.message?.includes('scores') || error.message?.includes('user_name')) {
          const { user_name: _un, user_role: _ur, scores: _sc, ...legacyPayload } = fullPayload;
          const { error: retryErr } = await client
            .from('performance_reports')
            .upsert(legacyPayload, { onConflict: 'id' });
          if (retryErr) console.warn('Supabase upsertPerformanceReport retry error:', retryErr.message);
          return !retryErr;
        }
        console.warn('Supabase upsertPerformanceReport error:', error.message);
      }
      return !error;
    } catch (e) {
      console.warn('Supabase upsertPerformanceReport exception:', e);
      return false;
    }
  }

  static async deletePerformanceReport(reportId: string): Promise<boolean> {
    const client = getSupabaseClient();
    if (!client) return false;
    try {
      const uuid = toDeterministicUUID(reportId);
      const { error } = await client.from('performance_reports').delete().eq('id', uuid);
      if (error) console.warn('Supabase deletePerformanceReport error:', error.message);
      return !error;
    } catch (e) {
      console.warn('Supabase deletePerformanceReport exception:', e);
      return false;
    }
  }

  // --- NOTIFICATIONS ---
  static async getNotifications(): Promise<NotificationItem[] | null> {
    const client = getSupabaseClient();
    if (!client) return null;

    try {
      const { data, error } = await client
        .from('notifications')
        .select('*')
        .order('created_at', { ascending: false });
      if (error) {
        console.warn('Supabase getNotifications error:', error.message);
        return null;
      }
      return (data || []) as NotificationItem[];
    } catch (e) {
      console.warn('Supabase getNotifications exception:', e);
      return null;
    }
  }

  static async upsertNotification(notif: NotificationItem, profileId?: string): Promise<boolean> {
    const client = getSupabaseClient();
    if (!client) return false;

    const payload = {
      id: toDeterministicUUID(notif.id),
      user_id: notif.user_id ? toDeterministicUUID(profileId || notif.user_id) : null,
      judul: notif.judul,
      pesan: notif.pesan,
      tipe: notif.tipe || 'info',
      sudah_dibaca: Boolean(notif.sudah_dibaca),
      created_at: notif.created_at || new Date().toISOString()
    };

    try {
      const { error } = await client.from('notifications').upsert(payload, { onConflict: 'id' });
      if (error) console.warn('Supabase upsertNotification error:', error.message);
      return !error;
    } catch (e) {
      console.warn('Supabase upsertNotification exception:', e);
      return false;
    }
  }

  static async markAllNotificationsRead(userIds?: string[]): Promise<boolean> {
    const client = getSupabaseClient();
    if (!client) return false;
    try {
      const normalizedIds = Array.from(
        new Set((userIds || []).filter(Boolean).map(id => toDeterministicUUID(id)))
      );
      let query = client.from('notifications').update({ sudah_dibaca: true }).eq('sudah_dibaca', false);
      if (normalizedIds.length > 0) {
        query = query.in('user_id', normalizedIds);
      }
      const { error } = await query;
      if (error) console.warn('Supabase markAllNotificationsRead error:', error.message);
      return !error;
    } catch (e) {
      console.warn('Supabase markAllNotificationsRead exception:', e);
      return false;
    }
  }

  static async deleteNotification(id: string): Promise<boolean> {
    const client = getSupabaseClient();
    if (!client) return false;
    try {
      const { error } = await client.from('notifications').delete().eq('id', toDeterministicUUID(id));
      if (error) console.warn('Supabase deleteNotification error:', error.message);
      return !error;
    } catch (e) {
      console.warn('Supabase deleteNotification exception:', e);
      return false;
    }
  }

  static async clearAllNotifications(userIds?: string[]): Promise<boolean> {
    const client = getSupabaseClient();
    if (!client) return false;
    try {
      const normalizedIds = Array.from(
        new Set((userIds || []).filter(Boolean).map(id => toDeterministicUUID(id)))
      );
      let query = client.from('notifications').delete();
      if (normalizedIds.length > 0) {
        query = query.in('user_id', normalizedIds);
      } else {
        query = query.neq('id', '00000000-0000-0000-0000-000000000000');
      }
      const { error } = await query;
      if (error) console.warn('Supabase clearAllNotifications error:', error.message);
      return !error;
    } catch (e) {
      console.warn('Supabase clearAllNotifications exception:', e);
      return false;
    }
  }

  // --- AUDIT LOGS ---
  static async getAuditLogs(): Promise<AuditLog[] | null> {
    const client = getSupabaseClient();
    if (!client) return null;

    try {
      const { data, error } = await client
        .from('audit_logs')
        .select('*')
        .order('created_at', { ascending: false })
        .limit(300);
      if (error) {
        console.warn('Supabase getAuditLogs error:', error.message);
        return null;
      }
      return (data || []) as AuditLog[];
    } catch (e) {
      console.warn('Supabase getAuditLogs exception:', e);
      return null;
    }
  }

  static async insertAuditLog(log: AuditLog, profileId?: string): Promise<boolean> {
    const client = getSupabaseClient();
    if (!client) return false;

    const payload = {
      id: toDeterministicUUID(log.id),
      user_id: log.user_id ? toDeterministicUUID(profileId || log.user_id) : null,
      user_name: log.user_name || null,
      aksi: log.aksi,
      modul: log.modul,
      keterangan: log.keterangan || null,
      created_at: log.created_at || new Date().toISOString()
    };

    try {
      const { error } = await client.from('audit_logs').upsert(payload, { onConflict: 'id' });
      if (error) console.warn('Supabase insertAuditLog error:', error.message);
      return !error;
    } catch (e) {
      console.warn('Supabase insertAuditLog exception:', e);
      return false;
    }
  }

  // --- PASSWORD RESET REQUESTS ---
  static async getPasswordResets(): Promise<PasswordResetRequest[] | null> {
    const client = getSupabaseClient();
    if (!client) return null;

    try {
      const { data, error } = await client
        .from('password_reset_requests')
        .select('*')
        .order('created_at', { ascending: false });
      if (error) {
        console.warn('Supabase getPasswordResets error:', error.message);
        return null;
      }
      return (data || []).map((row: any) => ({
        ...row,
        metode: 'konfirmasi_tu'
      })) as PasswordResetRequest[];
    } catch (e) {
      console.warn('Supabase getPasswordResets exception:', e);
      return null;
    }
  }

  static async upsertPasswordReset(req: PasswordResetRequest, profileId?: string): Promise<boolean> {
    const client = getSupabaseClient();
    if (!client) return false;

    const payload = {
      id: req.id,
      user_id: req.user_id ? toDeterministicUUID(profileId || req.user_id) : null,
      user_nip: req.user_nip || null,
      user_nama: req.user_nama,
      user_email: req.user_email || null,
      user_role: req.user_role || null,
      user_jabatan: req.user_jabatan || null,
      user_phone: req.user_phone || null,
      metode: 'konfirmasi_tu',
      status: req.status,
      alasan: req.alasan || null,
      resolved_at: req.resolved_at || null,
      resolved_by: req.resolved_by || null,
      created_at: req.created_at || new Date().toISOString()
    };

    try {
      const { error } = await client.from('password_reset_requests').upsert(payload, { onConflict: 'id' });
      if (error) {
        if (error.message?.includes('user_role')) {
          const { user_role: _ur, ...legacyPayload } = payload;
          const { error: retryErr } = await client.from('password_reset_requests').upsert(legacyPayload, { onConflict: 'id' });
          if (retryErr) console.warn('Supabase upsertPasswordReset retry error:', retryErr.message);
          return !retryErr;
        }
        console.warn('Supabase upsertPasswordReset error:', error.message);
      }
      return !error;
    } catch (e) {
      console.warn('Supabase upsertPasswordReset exception:', e);
      return false;
    }
  }

  static async deletePasswordReset(id: string): Promise<boolean> {
    const client = getSupabaseClient();
    if (!client) return false;
    try {
      const { error } = await client.from('password_reset_requests').delete().eq('id', id);
      if (error) console.warn('Supabase deletePasswordReset error:', error.message);
      return !error;
    } catch (e) {
      console.warn('Supabase deletePasswordReset exception:', e);
      return false;
    }
  }

  // --- WORK SETTINGS ---
  static async getWorkSettings(): Promise<WorkSettings | null> {
    const client = getSupabaseClient();
    if (!client) return null;

    try {
      const { data, error } = await client.from('work_settings').select('*').limit(1).single();
      if (error) {
        console.warn('Supabase getWorkSettings error:', error.message);
        return null;
      }
      const row = data as WorkSettings;
      const normalizedDaily = normalizeCheckoutSchedule(row);
      return {
        ...INITIAL_WORK_SETTINGS,
        ...row,
        jam_pulang: row?.jam_pulang && row.jam_pulang !== '15:00' ? row.jam_pulang : '14:20',
        jam_pulang_per_hari: normalizedDaily,
        wajib_gps_masuk: row?.wajib_gps_masuk !== false,
        hari_kerja_aktif:
          Array.isArray(row?.hari_kerja_aktif) && row.hari_kerja_aktif.length > 0
            ? row.hari_kerja_aktif
            : DEFAULT_ACTIVE_WORK_DAYS,
        hari_libur: Array.isArray(row?.hari_libur) ? row.hari_libur : [],
        auto_sync_kalender_libur: row?.auto_sync_kalender_libur !== false,
        last_holiday_sync: row?.last_holiday_sync || undefined,
        kepsek_wajib_absen: row?.kepsek_wajib_absen === true
      };
    } catch (e) {
      console.warn('Supabase getWorkSettings exception:', e);
      return null;
    }
  }

  static async saveWorkSettings(settings: WorkSettings): Promise<boolean> {
    const client = getSupabaseClient();
    if (!client) return false;

    const payload: Record<string, any> = {
      ...settings,
      id: '00000000-0000-0000-0000-000000000001',
      updated_at: new Date().toISOString()
    };

    try {
      const { error } = await client.from('work_settings').upsert(payload, { onConflict: 'id' });
      if (error) {
        // Fallback if remote Supabase table has not added newer schedule/GPS/calendar columns yet
        if (
          error.message?.includes('jam_pulang_per_hari') ||
          error.message?.includes('wajib_gps_masuk') ||
          error.message?.includes('hari_kerja_aktif') ||
          error.message?.includes('hari_libur') ||
          error.message?.includes('auto_sync_kalender_libur') ||
          error.message?.includes('last_holiday_sync') ||
          error.message?.includes('kepsek_wajib_absen') ||
          error.message?.includes('updated_at')
        ) {
          const {
            jam_pulang_per_hari: _dailyOut,
            wajib_gps_masuk: _gps,
            hari_kerja_aktif: _days,
            hari_libur: _hol,
            auto_sync_kalender_libur: _autoCal,
            last_holiday_sync: _lastSync,
            kepsek_wajib_absen: _kepsekAbsen,
            updated_at: _upd,
            ...legacySettings
          } = payload;
          const { error: retryErr } = await client
            .from('work_settings')
            .upsert(legacySettings, { onConflict: 'id' });
          if (retryErr) {
            console.warn('Supabase saveWorkSettings retry error:', retryErr.message);
            return false;
          }
          return true;
        }
        console.warn('Supabase saveWorkSettings error:', error.message);
        return false;
      }
      return true;
    } catch (e) {
      console.warn('Supabase saveWorkSettings exception:', e);
      return false;
    }
  }

  // --- LOAD ALL REMOTE DATA FROM SUPABASE ---
  static async loadAllRemoteData(): Promise<{
    profiles: Profile[] | null;
    attendance: AttendanceRecord[] | null;
    leaveRequests: LeaveRequest[] | null;
    workSettings: WorkSettings | null;
    activityCategories: ActivityCategoryItem[] | null;
    activityReports: ActivityReport[] | null;
    performanceReports: PerformanceReport[] | null;
    notifications: NotificationItem[] | null;
    auditLogs: AuditLog[] | null;
    passwordResets: PasswordResetRequest[] | null;
  }> {
    const [
      profiles,
      attendance,
      leaveRequests,
      workSettings,
      activityCategories,
      activityReports,
      performanceReports,
      notifications,
      auditLogs,
      passwordResets
    ] = await Promise.all([
      this.getProfiles(),
      this.getAttendance(),
      this.getLeaveRequests(),
      this.getWorkSettings(),
      this.getActivityCategories(),
      this.getActivityReports(),
      this.getPerformanceReports(),
      this.getNotifications(),
      this.getAuditLogs(),
      this.getPasswordResets()
    ]);

    return {
      profiles,
      attendance,
      leaveRequests,
      workSettings,
      activityCategories,
      activityReports,
      performanceReports,
      notifications,
      auditLogs,
      passwordResets
    };
  }

  // --- SYNC OFFICIAL INITIAL DATA TO SUPABASE DATABASE ---
  static async seedDatabase(currentSettings?: WorkSettings): Promise<{ success: boolean; message: string }> {
    const client = getSupabaseClient();
    if (!client) {
      return { success: false, message: 'Supabase belum terkonfigurasi.' };
    }

    try {
      // 1. Sync Official Work Settings
      const settingsToSave = currentSettings || INITIAL_WORK_SETTINGS;
      const settingsOk = await this.saveWorkSettings(settingsToSave);
      if (!settingsOk) {
        return { success: false, message: 'Gagal sinkronisasi work_settings ke Supabase.' };
      }

      // 2. Sync Official Profiles (Admin + Creator + Real SMPN 2 Kuningan CSV Staff)
      const csvStaff = buildAttachedStaffProfiles(INITIAL_PROFILES);
      const allOfficialProfiles = [...INITIAL_PROFILES, ...csvStaff];
      const profilePayloads = allOfficialProfiles.map((p) => ({
        id: toDeterministicUUID(p.id),
        nip: p.nip ? String(p.nip) : null,
        nama: p.nama,
        email: p.email ? String(p.email) : null,
        jabatan: p.jabatan,
        role: p.role,
        nomor_telepon: p.nomor_telepon ? String(p.nomor_telepon) : null,
        foto: normalizeProfilePhoto(p.foto),
        status_aktif: p.status_aktif !== false,
        created_at: p.created_at || new Date().toISOString(),
        updated_at: new Date().toISOString()
      }));

      const { error: profilesErr } = await client.from('profiles').upsert(profilePayloads, { onConflict: 'id' });
      if (profilesErr) {
        return { success: false, message: `Gagal sinkronisasi profiles: ${profilesErr.message}` };
      }

      // 3. Sync Default Activity Categories & Performance Indicators
      await this.syncActivityCategories(INITIAL_ACTIVITY_CATEGORIES);
      await client.from('performance_indicators').upsert(
        INITIAL_INDICATORS.map((ind) => ({
          id: ind.id,
          nama_indikator: ind.nama_indikator,
          role: ind.role,
          bobot: ind.bobot,
          deskripsi: ind.deskripsi,
          aktif: ind.aktif
        })),
        { onConflict: 'id' }
      );

      return {
        success: true,
        message: `Berhasil menyinkronkan pengaturan kerja, kategori kegiatan, dan ${allOfficialProfiles.length} pegawai resmi SMPN 2 Kuningan ke Supabase (tanpa data contoh palsu).`
      };
    } catch (e: any) {
      return { success: false, message: `Gagal sinkronisasi data: ${e?.message || e}` };
    }
  }

  // --- ANNUAL HISTORY CLEANUP (DATABASE & STORAGE) ---
  static async purgeAnnualHistory(
    targetYear: string,
    storagePaths: { attendancePaths: string[]; activityPaths: string[] },
    performanceIds: string[] = []
  ): Promise<{
    configured: boolean;
    success: boolean;
    rlsBlocked: boolean;
    storageDeletedCount: number;
    dbDeletedCounts: {
      attendance: number;
      leave_requests: number;
      activity_reports: number;
      performance_reports: number;
      notifications: number;
      audit_logs: number;
    };
    warnings: string[];
    message: string;
  }> {
    const client = getSupabaseClient();
    const dbDeletedCounts = {
      attendance: 0,
      leave_requests: 0,
      activity_reports: 0,
      performance_reports: 0,
      notifications: 0,
      audit_logs: 0
    };

    if (!client) {
      return {
        configured: false,
        success: true,
        rlsBlocked: false,
        storageDeletedCount: 0,
        dbDeletedCounts,
        warnings: [],
        message: 'Mode lokal aktif: data historis lokal berhasil dibersihkan. Hubungkan Supabase di Pengaturan jika ingin sinkronisasi cloud.'
      };
    }

    const currentYear = new Date().getFullYear();
    const warnings: string[] = [];
    let rlsBlocked = false;
    let storageDeletedCount = 0;

    const folderMatchesTarget = (folderName: string): boolean => {
      if (targetYear === 'ALL') return true;
      const yearMatch = folderName.match(/^(\d{4})-/);
      if (!yearMatch) return false;
      const folderYear = parseInt(yearMatch[1], 10);
      if (targetYear === 'ALL_PAST') return folderYear < currentYear;
      return yearMatch[1] === targetYear;
    };

    const collectAndDeleteBucket = async (
      bucket: 'attendance-photos' | 'activity-photos',
      explicitPaths: string[]
    ) => {
      try {
        const allPaths = new Set<string>(explicitPaths.filter(Boolean));
        const { data: rootItems, error: listErr } = await client.storage
          .from(bucket)
          .list('', { limit: 1000 });

        if (listErr) {
          warnings.push(`Storage ${bucket}: ${listErr.message}`);
        } else if (Array.isArray(rootItems)) {
          for (const item of rootItems) {
            if (!item?.name) continue;
            if (!item.id && folderMatchesTarget(item.name)) {
              const { data: nested } = await client.storage
                .from(bucket)
                .list(item.name, { limit: 1000 });
              if (Array.isArray(nested)) {
                nested.forEach((f) => {
                  if (f?.name) allPaths.add(`${item.name}/${f.name}`);
                });
              }
            } else if (item.id && targetYear === 'ALL') {
              allPaths.add(item.name);
            }
          }
        }

        const pathList = Array.from(allPaths);
        for (let i = 0; i < pathList.length; i += 100) {
          const chunk = pathList.slice(i, i + 100);
          const { data: removed, error: remErr } = await client.storage.from(bucket).remove(chunk);
          if (remErr) {
            warnings.push(`Hapus file ${bucket}: ${remErr.message}`);
            if (remErr.message.toLowerCase().includes('policy') || remErr.message.toLowerCase().includes('unauthorized')) {
              rlsBlocked = true;
            }
          } else {
            storageDeletedCount += Array.isArray(removed) ? removed.length : chunk.length;
          }
        }
      } catch (err: any) {
        warnings.push(`Storage ${bucket}: ${err?.message || 'Gagal akses bucket'}`);
      }
    };

    await Promise.all([
      collectAndDeleteBucket('attendance-photos', storagePaths.attendancePaths),
      collectAndDeleteBucket('activity-photos', storagePaths.activityPaths)
    ]);

    const applyDateDelete = async (
      table: keyof typeof dbDeletedCounts,
      dateColumn: string,
      isTimestamp: boolean
    ) => {
      try {
        let query = client.from(table).delete();
        if (targetYear === 'ALL') {
          query = query.neq('id', '00000000-0000-0000-0000-000000000000');
        } else if (targetYear === 'ALL_PAST') {
          const cutoff = isTimestamp ? `${currentYear}-01-01T00:00:00.000Z` : `${currentYear}-01-01`;
          query = query.lt(dateColumn, cutoff);
        } else {
          const start = isTimestamp ? `${targetYear}-01-01T00:00:00.000Z` : `${targetYear}-01-01`;
          const end = isTimestamp ? `${targetYear}-12-31T23:59:59.999Z` : `${targetYear}-12-31`;
          query = query.gte(dateColumn, start).lte(dateColumn, end);
        }

        const { data, error } = await query.select('id');
        if (error) {
          const msg = error.message || '';
          if (
            error.code === '42501' ||
            msg.toLowerCase().includes('policy') ||
            msg.toLowerCase().includes('permission') ||
            msg.toLowerCase().includes('unauthorized')
          ) {
            rlsBlocked = true;
          }
          warnings.push(`Tabel ${table}: ${msg}`);
        } else if (Array.isArray(data)) {
          dbDeletedCounts[table] = data.length;
        }
      } catch (err: any) {
        warnings.push(`Tabel ${table}: ${err?.message || 'Gagal menghapus baris'}`);
      }
    };

    await Promise.all([
      applyDateDelete('attendance', 'tanggal', false),
      applyDateDelete('leave_requests', 'tanggal_mulai', false),
      applyDateDelete('activity_reports', 'tanggal', false),
      applyDateDelete('notifications', 'created_at', true),
      applyDateDelete('audit_logs', 'created_at', true),
      (async () => {
        const validIds = performanceIds.filter((id) => UUID_REGEX.test(id));
        if (validIds.length > 0) {
          try {
            const { data, error } = await client
              .from('performance_reports')
              .delete()
              .in('id', validIds)
              .select('id');
            if (!error && Array.isArray(data)) {
              dbDeletedCounts.performance_reports = data.length;
              return;
            }
          } catch {
            // fallback to created_at range below
          }
        }
        await applyDateDelete('performance_reports', 'created_at', true);
      })()
    ]);

    const totalDbDeleted = Object.values(dbDeletedCounts).reduce((sum, n) => sum + n, 0);
    const summaryMsg = rlsBlocked
      ? `Data lokal dibersihkan, namun sebagian penghapusan Supabase terhalang kebijakan RLS (${warnings.length} catatan).`
      : `Pembersihan Supabase selesai: ${totalDbDeleted} baris database & ${storageDeletedCount} file foto storage dihapus.`;

    return {
      configured: true,
      success: !rlsBlocked || totalDbDeleted > 0 || storageDeletedCount > 0,
      rlsBlocked,
      storageDeletedCount,
      dbDeletedCounts,
      warnings,
      message: summaryMsg
    };
  }
}
