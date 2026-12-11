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

export const INITIAL_ACTIVITY_CATEGORIES: ActivityCategoryItem[] = [
  { id: 'cat-01', nama: 'Mengajar', role_scope: 'guru', is_mandatory_photo: false, deskripsi: 'KBM Tatap Muka di kelas atau laboratorium', aktif: true },
  { id: 'cat-02', nama: 'Pembinaan Siswa', role_scope: 'guru', is_mandatory_photo: false, deskripsi: 'Bimbingan siswa, wali kelas, atau konseling', aktif: true },
  { id: 'cat-03', nama: 'Ekstrakulikuler', role_scope: 'guru', is_mandatory_photo: false, deskripsi: 'Pendampingan kegiatan ekstrakurikuler & minat siswa', aktif: true },
  { id: 'cat-04', nama: 'Administrasi Sekolah', role_scope: 'tu', is_mandatory_photo: false, deskripsi: 'Pengelolaan data persuratan, arsip & administrasi', aktif: true },
  { id: 'cat-05', nama: 'Pengelolaan Dapodik', role_scope: 'tu', is_mandatory_photo: false, deskripsi: 'Sinkronisasi dan validasi data Dapodik sekolah', aktif: true },
  { id: 'cat-06', nama: 'Sarana & Prasarana', role_scope: 'tu', is_mandatory_photo: false, deskripsi: 'Inventarisasi dan pemeliharaan fasilitas sekolah', aktif: true },
  { id: 'cat-07', nama: 'Upacara Bendera', role_scope: 'semua', is_mandatory_photo: true, deskripsi: 'Upacara bendera hari Senin atau peringatan nasional (Wajib Foto)', aktif: true },
  { id: 'cat-08', nama: 'Piket Sekolah', role_scope: 'semua', is_mandatory_photo: false, deskripsi: 'Piket harian gerbang, ketertiban siswa, dan pelayanan', aktif: true },
  { id: 'cat-09', nama: 'Rapat', role_scope: 'semua', is_mandatory_photo: false, deskripsi: 'Rapat dinas sekolah, MGMP, atau koordinasi staf', aktif: true },
  { id: 'cat-10', nama: 'Pelatihan', role_scope: 'semua', is_mandatory_photo: false, deskripsi: 'Workshop, pelatihan aksi nyata PMM, atau seminar kedinasan', aktif: true },
  { id: 'cat-11', nama: 'Kegiatan Lainnya', role_scope: 'semua', is_mandatory_photo: false, deskripsi: 'Tugas tambahan atau aktivitas kedinasan lainnya', aktif: true }
];

export const INITIAL_WORK_SETTINGS: WorkSettings = {
  id: 'set-001',
  jam_masuk: '07:00',
  jam_pulang: '14:20',
  jam_pulang_per_hari: {
    '1': '12:20',
    '2': '14:20',
    '3': '14:20',
    '4': '14:20',
    '5': '11:00',
    '6': '12:00',
    '0': '12:00'
  },
  toleransi_menit: 15,
  latitude_sekolah: -6.985400,
  longitude_sekolah: 108.478100,
  radius_meter: 250,
  nama_sekolah: 'SMP Negeri 2 Kuningan',
  alamat_sekolah: 'Jl. Otto Iskandardinata No. 136, Kuningan, Jawa Barat 45511',
  nama_kepala_sekolah: 'Dr. Ariyanto, S.Pd., M.Pd.',
  nip_kepala_sekolah: '19690827 199702 1 002',
  wajib_gps_masuk: true,
  hari_kerja_aktif: [1, 2, 3, 4, 5],
  hari_libur: [],
  auto_sync_kalender_libur: true,
  kepsek_wajib_absen: false
};

export const INITIAL_PROFILES: Profile[] = [
  {
    id: 'usr-creator-01',
    user_id: 'usr-creator-01',
    nip: '252631',
    nama: 'Creator',
    email: 'creator@smpn2kuningan.sch.id',
    email_pribadi: 'creator@smpn2kuningan.sch.id',
    password: '123456',
    jabatan: 'Operator Sekolah',
    role: 'admin',
    nomor_telepon: '081200000001',
    foto: '',
    status_aktif: true,
    created_at: '2026-01-01T08:00:00Z'
  }
];

export const INITIAL_INDICATORS: PerformanceIndicator[] = [
  // Indicators for Guru
  { id: 'ind-g1', nama_indikator: 'Kehadiran & Ketepatan Waktu', role: 'guru', bobot: 20, deskripsi: 'Tingkat kedisiplinan absensi harian dan masuk kelas', aktif: true },
  { id: 'ind-g2', nama_indikator: 'Pelaksanaan Pembelajaran (KBM)', role: 'guru', bobot: 30, deskripsi: 'Kesesuaian modul ajar/RPP dengan pengerjaan kelas', aktif: true },
  { id: 'ind-g3', nama_indikator: 'Kelengkapan Administrasi Pembelajaran', role: 'guru', bobot: 20, deskripsi: 'Jurnal mengajar, nilai harian, dan absensi siswa', aktif: true },
  { id: 'ind-g4', nama_indikator: 'Partisipasi Kegiatan Sekolah', role: 'guru', bobot: 15, deskripsi: 'Keaktifan rapat, pembinaan siswa, dan upacara', aktif: true },
  { id: 'ind-g5', nama_indikator: 'Pelaporan Kegiatan Harian', role: 'guru', bobot: 15, deskripsi: 'Ketepatan pengisian laporan aktivitas di SIP-SPENDAKU', aktif: true },
  
  // Indicators for TU
  { id: 'ind-t1', nama_indikator: 'Kehadiran & Kedisiplinan Jam Kerja', role: 'tu', bobot: 20, deskripsi: 'Tingkat keaktifan dan ketepatan jam kerja', aktif: true },
  { id: 'ind-t2', nama_indikator: 'Penyelesaian Tugas & Administrasi', role: 'tu', bobot: 30, deskripsi: 'Kecepatan dan akurasi pengelolaan data dan surat', aktif: true },
  { id: 'ind-t3', nama_indikator: 'Kualitas Pelayanan Kepegawaian & Orang Tua', role: 'tu', bobot: 25, deskripsi: 'Ramah, responsif, dan membantu stakeholder sekolah', aktif: true },
  { id: 'ind-t4', nama_indikator: 'Tanggung Jawab Pengelolaan Aset/Berkas', role: 'tu', bobot: 15, deskripsi: 'Kerapihan arsip fisik dan digital', aktif: true },
  { id: 'ind-t5', nama_indikator: 'Pelaporan Kinerja & Aktivitas', role: 'tu', bobot: 10, deskripsi: 'Kedisiplinan pengisian jurnal kerja harian', aktif: true }
];

export const getTodayDateString = (): string => {
  const d = new Date();
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

export const INITIAL_ATTENDANCE: AttendanceRecord[] = [];

export const INITIAL_LEAVE_REQUESTS: LeaveRequest[] = [];

export const getDateDaysAgo = (days: number): string => {
  const d = new Date();
  d.setDate(d.getDate() - days);
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

export const INITIAL_ACTIVITY_REPORTS: ActivityReport[] = [];

export const INITIAL_PERFORMANCE_REPORTS: PerformanceReport[] = [];

export const INITIAL_NOTIFICATIONS: NotificationItem[] = [];

export const INITIAL_PASSWORD_RESETS: PasswordResetRequest[] = [];

export const INITIAL_AUDIT_LOGS: AuditLog[] = [];

