export type UserRole = 'admin' | 'guru' | 'tu' | 'kepala_sekolah';

export type UserPosition = 
  | 'Kepala Sekolah'
  | 'Guru Mata Pelajaran'
  | 'Guru BK'
  | 'Wali Kelas'
  | 'Kepala TU'
  | 'Staf Administrasi'
  | 'Staf Keuangan'
  | 'Staf Perpustakaan'
  | 'Admin'
  | 'Operator Sekolah'
  | (string & {});

export type AttendanceStatus = 'Hadir' | 'Terlambat' | 'Izin' | 'Sakit' | 'Dinas' | 'Alpa' | 'Pulang Cepat';

export type LeaveType = 'Izin' | 'Sakit' | 'Dinas' | 'Cuti';

export type LeaveStatus = 'Menunggu' | 'Disetujui' | 'Ditolak';

export type PerformanceCategory = 'Sangat Baik' | 'Baik' | 'Cukup' | 'Perlu Pembinaan';

export interface Profile {
  id: string;
  user_id: string;
  nip: string;
  nama: string;
  email: string;
  email_pribadi?: string;
  password?: string;
  jabatan: UserPosition;
  role: UserRole;
  nomor_telepon: string;
  foto: string;
  status_aktif: boolean;
  created_at: string;
  updated_at?: string;
}

export interface AttendanceRecord {
  id: string;
  user_id: string;
  user_name?: string;
  user_nip?: string;
  user_role?: UserRole;
  user_jabatan?: string;
  user_foto?: string;
  tanggal: string; // YYYY-MM-DD
  jam_masuk: string | null; // HH:mm:ss
  jam_pulang: string | null; // HH:mm:ss
  status: AttendanceStatus;
  keterangan: string;
  latitude: number | null;
  longitude: number | null;
  jarak_meter: number | null;
  foto_masuk: string | null;
  foto_masuk_storage_path?: string | null;
  foto_masuk_size_kb?: number;
  foto_pulang: string | null;
  foto_pulang_storage_path?: string | null;
  foto_pulang_size_kb?: number;
  created_at: string;
  updated_at?: string;
}

export interface LeaveRequest {
  id: string;
  user_id: string;
  user_name?: string;
  user_nip?: string;
  user_role?: UserRole;
  user_jabatan?: string;
  jenis: LeaveType;
  tanggal_mulai: string;
  tanggal_selesai: string;
  alasan: string;
  dokumen: string | null;
  status: LeaveStatus;
  approved_by: string | null;
  approved_at: string | null;
  catatan_admin?: string;
  created_at: string;
}

export interface ActivityCategoryItem {
  id: string;
  nama: string;
  role_scope: 'guru' | 'tu' | 'semua';
  is_mandatory_photo: boolean;
  deskripsi?: string;
  aktif: boolean;
}

export interface ActivityReport {
  id: string;
  user_id: string;
  user_name?: string;
  user_role?: UserRole;
  tanggal: string;
  jenis_kegiatan: string;
  judul: string;
  deskripsi: string;
  waktu_mulai: string;
  waktu_selesai: string;
  tempat: string;
  hasil?: string;
  kendala?: string;
  tindak_lanjut?: string;
  attachment: string | null;
  attachment_storage_path?: string | null;
  attachment_size_kb?: number;
  status: 'Draft' | 'Terkirim' | 'Diverifikasi';
  created_at: string;
  updated_at?: string;
}

export interface PerformanceIndicator {
  id: string;
  nama_indikator: string;
  role: 'guru' | 'tu' | 'semua';
  bobot: number; // percentage or weight score
  deskripsi?: string;
  aktif: boolean;
}

export interface PerformanceScore {
  id?: string;
  report_id?: string;
  indicator_id: string;
  nama_indikator: string;
  nilai: number; // 0 - 100
  catatan: string;
}

export interface PerformanceReport {
  id: string;
  user_id: string;
  user_name?: string;
  user_role?: UserRole;
  periode: string; // e.g. "Agustus 2026" or "Semester Ganjil 2026/2027"
  total_nilai: number;
  persentase: number;
  kategori: PerformanceCategory;
  catatan: string;
  scores: PerformanceScore[];
  created_at: string;
  updated_at?: string;
}

export interface SchoolHoliday {
  id?: string;
  tanggal: string; // YYYY-MM-DD
  keterangan: string;
  sumber?: 'manual' | 'auto' | 'ics';
}

export interface WorkSettings {
  id: string;
  jam_masuk: string; // "07:00"
  jam_pulang: string; // "14:20" (fallback default)
  jam_pulang_per_hari?: Record<string, string>; // Keyed by JS getDay() '0'-'6' (e.g. Senin '1':'12:20', Sel-Kam '14:20', Jumat '11:00')
  toleransi_menit: number; // 15
  latitude_sekolah: number; // -6.976512
  longitude_sekolah: number; // 108.484210
  radius_meter: number; // 150
  nama_sekolah: string; // "SMP Negeri 2 Kuningan"
  alamat_sekolah: string; // "Jl. Muwardi No. 2, Kuningan, Jawa Barat"
  nama_kepala_sekolah: string; // "Dr. Ariyanto, S.Pd., M.Pd."
  nip_kepala_sekolah: string; // "19690827 199702 1 002"
  wajib_gps_masuk?: boolean; // true = wajib GPS sekolah, false = bebas lokasi (dinonaktifkan operator)
  hari_kerja_aktif?: number[]; // JS getDay() values, default [1, 2, 3, 4, 5] (Senin-Jumat)
  hari_libur?: SchoolHoliday[]; // Daftar tanggal merah / libur sekolah
  auto_sync_kalender_libur?: boolean; // Sinkronisasi otomatis kalender hari libur nasional Indonesia
  last_holiday_sync?: string; // ISO timestamp sinkronisasi kalender terakhir
  kepsek_wajib_absen?: boolean; // false = khusus pemantauan pimpinan, true = Kepala Sekolah wajib/bisa absen mandiri
}

export interface NotificationItem {
  id: string;
  user_id: string;
  judul: string;
  pesan: string;
  tipe: 'info' | 'absensi' | 'izin' | 'kegiatan' | 'sistem';
  sudah_dibaca: boolean;
  created_at: string;
}

export interface AuditLog {
  id: string;
  user_id: string;
  user_name: string;
  aksi: string;
  modul: string;
  keterangan: string;
  created_at: string;
}

export interface PasswordResetRequest {
  id: string;
  user_id: string;
  user_nip: string;
  user_nama: string;
  user_email: string;
  user_role: UserRole;
  user_jabatan: string;
  user_phone?: string;
  metode: 'konfirmasi_tu';
  status: 'Menunggu Konfirmasi TU' | 'Disetujui' | 'Selesai' | 'Ditolak';
  alasan?: string;
  created_at: string;
  resolved_at?: string;
  resolved_by?: string;
}
