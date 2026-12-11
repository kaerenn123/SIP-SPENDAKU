export const SUPABASE_SQL_SCHEMA = `-- ====================================================================
-- SQL MIGRATION SCHEMA FOR SIP-SPENDAKU (SISTEM INFORMASI PRESENSI SMPN 2 KUNINGAN)
-- Versi Resmi Sekolah (Sinkronisasi Penuh Multi-Perangkat)
-- Database: PostgreSQL
-- ====================================================================

-- 1. EXTENSIONS
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- 2. CREATE / UPDATE WORK_SETTINGS TABLE
CREATE TABLE IF NOT EXISTS public.work_settings (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  jam_masuk VARCHAR(10) NOT NULL DEFAULT '07:00',
  jam_pulang VARCHAR(10) NOT NULL DEFAULT '14:20',
  jam_pulang_per_hari JSONB NOT NULL DEFAULT '{"1":"12:20","2":"14:20","3":"14:20","4":"14:20","5":"11:00","6":"12:00","0":"12:00"}'::jsonb,
  toleransi_menit INT NOT NULL DEFAULT 15,
  latitude_sekolah NUMERIC(10, 7) NOT NULL DEFAULT -6.985400,
  longitude_sekolah NUMERIC(10, 7) NOT NULL DEFAULT 108.478100,
  radius_meter INT NOT NULL DEFAULT 250,
  nama_sekolah VARCHAR(255) NOT NULL DEFAULT 'SMP Negeri 2 Kuningan',
  alamat_sekolah TEXT NOT NULL DEFAULT 'Jl. Otto Iskandardinata No. 136, Kuningan, Jawa Barat 45511',
  nama_kepala_sekolah VARCHAR(255) NOT NULL DEFAULT 'Dr. Ariyanto, S.Pd., M.Pd.',
  nip_kepala_sekolah VARCHAR(50) NOT NULL DEFAULT '19690827 199702 1 002',
  wajib_gps_masuk BOOLEAN NOT NULL DEFAULT true,
  hari_kerja_aktif JSONB NOT NULL DEFAULT '[1,2,3,4,5]'::jsonb,
  hari_libur JSONB NOT NULL DEFAULT '[]'::jsonb,
  auto_sync_kalender_libur BOOLEAN NOT NULL DEFAULT true,
  last_holiday_sync TIMESTAMPTZ,
  kepsek_wajib_absen BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

ALTER TABLE public.work_settings ADD COLUMN IF NOT EXISTS jam_pulang_per_hari JSONB NOT NULL DEFAULT '{"1":"12:20","2":"14:20","3":"14:20","4":"14:20","5":"11:00","6":"12:00","0":"12:00"}'::jsonb;
ALTER TABLE public.work_settings ADD COLUMN IF NOT EXISTS wajib_gps_masuk BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE public.work_settings ADD COLUMN IF NOT EXISTS hari_kerja_aktif JSONB NOT NULL DEFAULT '[1,2,3,4,5]'::jsonb;
ALTER TABLE public.work_settings ADD COLUMN IF NOT EXISTS hari_libur JSONB NOT NULL DEFAULT '[]'::jsonb;
ALTER TABLE public.work_settings ADD COLUMN IF NOT EXISTS auto_sync_kalender_libur BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE public.work_settings ADD COLUMN IF NOT EXISTS last_holiday_sync TIMESTAMPTZ;
ALTER TABLE public.work_settings ADD COLUMN IF NOT EXISTS kepsek_wajib_absen BOOLEAN NOT NULL DEFAULT false;

-- 3. CREATE PROFILES TABLE
CREATE TABLE IF NOT EXISTS public.profiles (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE,
  nip VARCHAR(50) UNIQUE,
  nama VARCHAR(255) NOT NULL,
  email VARCHAR(255) UNIQUE,
  email_pribadi VARCHAR(255),
  password VARCHAR(255) DEFAULT '123456',
  jabatan VARCHAR(100) NOT NULL,
  role VARCHAR(30) NOT NULL CHECK (role IN ('admin', 'guru', 'tu', 'kepala_sekolah')),
  nomor_telepon VARCHAR(30),
  foto TEXT,
  status_aktif BOOLEAN DEFAULT true,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS email_pribadi VARCHAR(255);
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS password VARCHAR(255) DEFAULT '123456';

-- 4. CREATE ATTENDANCE TABLE
CREATE TABLE IF NOT EXISTS public.attendance (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  tanggal DATE NOT NULL,
  jam_masuk TIME,
  jam_pulang TIME,
  status VARCHAR(20) NOT NULL CHECK (status IN ('Hadir', 'Terlambat', 'Izin', 'Sakit', 'Dinas', 'Alpa', 'Pulang Cepat')),
  keterangan TEXT,
  latitude NUMERIC(10, 7),
  longitude NUMERIC(10, 7),
  jarak_meter INT,
  foto_masuk TEXT,
  foto_pulang TEXT,
  foto_masuk_storage_path TEXT,
  foto_pulang_storage_path TEXT,
  foto_masuk_size_kb INT,
  foto_pulang_size_kb INT,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW(),
  CONSTRAINT unique_user_tanggal UNIQUE (user_id, tanggal)
);

ALTER TABLE public.attendance ADD COLUMN IF NOT EXISTS foto_masuk_storage_path TEXT;
ALTER TABLE public.attendance ADD COLUMN IF NOT EXISTS foto_pulang_storage_path TEXT;
ALTER TABLE public.attendance ADD COLUMN IF NOT EXISTS foto_masuk_size_kb INT;
ALTER TABLE public.attendance ADD COLUMN IF NOT EXISTS foto_pulang_size_kb INT;

-- 5. CREATE LEAVE_REQUESTS TABLE
CREATE TABLE IF NOT EXISTS public.leave_requests (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  jenis VARCHAR(20) NOT NULL CHECK (jenis IN ('Izin', 'Sakit', 'Dinas', 'Cuti')),
  tanggal_mulai DATE NOT NULL,
  tanggal_selesai DATE NOT NULL,
  alasan TEXT NOT NULL,
  dokumen TEXT,
  status VARCHAR(20) NOT NULL DEFAULT 'Menunggu' CHECK (status IN ('Menunggu', 'Disetujui', 'Ditolak')),
  approved_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  approved_at TIMESTAMPTZ,
  catatan_admin TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 6. CREATE ACTIVITY_CATEGORIES TABLE
CREATE TABLE IF NOT EXISTS public.activity_categories (
  id VARCHAR(100) PRIMARY KEY,
  nama VARCHAR(255) NOT NULL,
  role_scope VARCHAR(20) NOT NULL CHECK (role_scope IN ('guru', 'tu', 'semua')),
  is_mandatory_photo BOOLEAN NOT NULL DEFAULT false,
  deskripsi TEXT,
  aktif BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

ALTER TABLE public.activity_categories ADD COLUMN IF NOT EXISTS role_scope VARCHAR(20) NOT NULL DEFAULT 'semua';
ALTER TABLE public.activity_categories ADD COLUMN IF NOT EXISTS is_mandatory_photo BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE public.activity_categories ADD COLUMN IF NOT EXISTS aktif BOOLEAN NOT NULL DEFAULT true;

-- 7. CREATE ACTIVITY_REPORTS TABLE
CREATE TABLE IF NOT EXISTS public.activity_reports (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  user_name VARCHAR(255),
  user_role VARCHAR(30),
  tanggal DATE NOT NULL,
  jenis_kegiatan VARCHAR(100) NOT NULL,
  judul VARCHAR(255) NOT NULL,
  deskripsi TEXT NOT NULL,
  waktu_mulai TIME NOT NULL,
  waktu_selesai TIME NOT NULL,
  tempat VARCHAR(255) NOT NULL,
  hasil TEXT,
  kendala TEXT,
  tindak_lanjut TEXT,
  attachment TEXT,
  attachment_storage_path TEXT,
  attachment_size_kb INT,
  status VARCHAR(20) DEFAULT 'Terkirim' CHECK (status IN ('Draft', 'Terkirim', 'Diverifikasi')),
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

ALTER TABLE public.activity_reports ADD COLUMN IF NOT EXISTS user_name VARCHAR(255);
ALTER TABLE public.activity_reports ADD COLUMN IF NOT EXISTS user_role VARCHAR(30);
ALTER TABLE public.activity_reports ADD COLUMN IF NOT EXISTS attachment_storage_path TEXT;
ALTER TABLE public.activity_reports ADD COLUMN IF NOT EXISTS attachment_size_kb INT;

-- 8. CREATE PERFORMANCE_INDICATORS TABLE
CREATE TABLE IF NOT EXISTS public.performance_indicators (
  id VARCHAR(100) PRIMARY KEY,
  nama_indikator VARCHAR(255) NOT NULL,
  role VARCHAR(20) NOT NULL CHECK (role IN ('guru', 'tu', 'semua')),
  bobot INT NOT NULL DEFAULT 20,
  deskripsi TEXT,
  aktif BOOLEAN DEFAULT true,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 9. CREATE PERFORMANCE_REPORTS TABLE
CREATE TABLE IF NOT EXISTS public.performance_reports (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  user_name VARCHAR(255),
  user_role VARCHAR(30),
  periode VARCHAR(100) NOT NULL,
  total_nilai NUMERIC(5, 2) NOT NULL,
  persentase NUMERIC(5, 2) NOT NULL,
  kategori VARCHAR(30) NOT NULL CHECK (kategori IN ('Sangat Baik', 'Baik', 'Cukup', 'Perlu Pembinaan')),
  catatan TEXT,
  scores JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

ALTER TABLE public.performance_reports ADD COLUMN IF NOT EXISTS user_name VARCHAR(255);
ALTER TABLE public.performance_reports ADD COLUMN IF NOT EXISTS user_role VARCHAR(30);
ALTER TABLE public.performance_reports ADD COLUMN IF NOT EXISTS scores JSONB NOT NULL DEFAULT '[]'::jsonb;

-- 10. CREATE NOTIFICATIONS TABLE
CREATE TABLE IF NOT EXISTS public.notifications (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id UUID REFERENCES public.profiles(id) ON DELETE CASCADE,
  judul VARCHAR(255) NOT NULL,
  pesan TEXT NOT NULL,
  tipe VARCHAR(30) NOT NULL DEFAULT 'info',
  sudah_dibaca BOOLEAN DEFAULT false,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 11. CREATE AUDIT_LOGS TABLE
CREATE TABLE IF NOT EXISTS public.audit_logs (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  user_name VARCHAR(255),
  aksi VARCHAR(100) NOT NULL,
  modul VARCHAR(100) NOT NULL,
  keterangan TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 12. CREATE PASSWORD_RESET_REQUESTS TABLE
CREATE TABLE IF NOT EXISTS public.password_reset_requests (
  id VARCHAR(100) PRIMARY KEY,
  user_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  user_nip VARCHAR(50),
  user_nama VARCHAR(255) NOT NULL,
  user_email VARCHAR(255),
  user_role VARCHAR(30),
  user_jabatan VARCHAR(100),
  user_phone VARCHAR(30),
  metode VARCHAR(30) DEFAULT 'konfirmasi_tu',
  status VARCHAR(50) NOT NULL DEFAULT 'Menunggu Konfirmasi TU',
  alasan TEXT,
  resolved_at TIMESTAMPTZ,
  resolved_by VARCHAR(255),
  created_at TIMESTAMPTZ DEFAULT NOW()
);

ALTER TABLE public.password_reset_requests ADD COLUMN IF NOT EXISTS user_role VARCHAR(30);

-- INDEXES FOR MAXIMUM QUERY PERFORMANCE
CREATE INDEX IF NOT EXISTS idx_attendance_user_date ON public.attendance(user_id, tanggal);
CREATE INDEX IF NOT EXISTS idx_leave_user ON public.leave_requests(user_id);
CREATE INDEX IF NOT EXISTS idx_activity_user_date ON public.activity_reports(user_id, tanggal);
CREATE INDEX IF NOT EXISTS idx_performance_user ON public.performance_reports(user_id);
CREATE INDEX IF NOT EXISTS idx_notifications_created ON public.notifications(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_audit_logs_created ON public.audit_logs(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_password_resets_status ON public.password_reset_requests(status);

-- ROW LEVEL SECURITY (RLS) POLICIES FOR SCHOOL SYNC
ALTER TABLE public.work_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.attendance ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.leave_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.activity_categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.activity_reports ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.performance_indicators ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.performance_reports ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.password_reset_requests ENABLE ROW LEVEL SECURITY;

DO $$
DECLARE
  tbl TEXT;
BEGIN
  FOREACH tbl IN ARRAY ARRAY[
    'work_settings',
    'profiles',
    'attendance',
    'leave_requests',
    'activity_categories',
    'activity_reports',
    'performance_indicators',
    'performance_reports',
    'notifications',
    'audit_logs',
    'password_reset_requests'
  ] LOOP
    EXECUTE format('DROP POLICY IF EXISTS "School app full sync access" ON public.%I', tbl);
    EXECUTE format('CREATE POLICY "School app full sync access" ON public.%I FOR ALL TO anon, authenticated USING (true) WITH CHECK (true)', tbl);
  END LOOP;
END $$;

-- SEED INITIAL WORK SETTINGS
INSERT INTO public.work_settings (
  id, jam_masuk, jam_pulang, jam_pulang_per_hari, toleransi_menit, latitude_sekolah, longitude_sekolah,
  radius_meter, nama_sekolah, nama_kepala_sekolah, nip_kepala_sekolah, wajib_gps_masuk,
  hari_kerja_aktif, hari_libur, kepsek_wajib_absen
)
VALUES (
  '00000000-0000-0000-0000-000000000001',
  '07:00',
  '14:20',
  '{"1":"12:20","2":"14:20","3":"14:20","4":"14:20","5":"11:00","6":"12:00","0":"12:00"}'::jsonb,
  15,
  -6.985400,
  108.478100,
  250,
  'SMP Negeri 2 Kuningan',
  'Dr. Ariyanto, S.Pd., M.Pd.',
  '19690827 199702 1 002',
  true,
  '[1,2,3,4,5]'::jsonb,
  '[]'::jsonb,
  false
)
ON CONFLICT (id) DO NOTHING;

-- ====================================================================
-- 13. SUPABASE STORAGE SETUP (PRIVATE BUCKETS & RLS POLICIES)
-- ====================================================================

-- Create private bucket for attendance photos
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'attendance-photos', 
  'attendance-photos', 
  false, 
  1048576,
  ARRAY['image/jpeg', 'image/png', 'image/webp']
)
ON CONFLICT (id) DO UPDATE SET 
  public = false,
  file_size_limit = 1048576,
  allowed_mime_types = ARRAY['image/jpeg', 'image/png', 'image/webp'];

-- Create private bucket for activity report documentations
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'activity-photos', 
  'activity-photos', 
  false, 
  2097152,
  ARRAY['image/jpeg', 'image/png', 'image/webp']
)
ON CONFLICT (id) DO UPDATE SET 
  public = false,
  file_size_limit = 2097152,
  allowed_mime_types = ARRAY['image/jpeg', 'image/png', 'image/webp'];

DROP POLICY IF EXISTS "Allow authenticated users to upload attendance photos" ON storage.objects;
CREATE POLICY "Allow authenticated users to upload attendance photos"
ON storage.objects FOR INSERT
TO authenticated, anon
WITH CHECK (bucket_id = 'attendance-photos');

DROP POLICY IF EXISTS "Allow users and admins to view attendance photos" ON storage.objects;
CREATE POLICY "Allow users and admins to view attendance photos"
ON storage.objects FOR SELECT
TO authenticated, anon
USING (bucket_id = 'attendance-photos');

DROP POLICY IF EXISTS "Allow users and admins to delete attendance photos" ON storage.objects;
CREATE POLICY "Allow users and admins to delete attendance photos"
ON storage.objects FOR DELETE
TO authenticated, anon
USING (bucket_id = 'attendance-photos');

DROP POLICY IF EXISTS "Allow authenticated users to upload activity photos" ON storage.objects;
CREATE POLICY "Allow authenticated users to upload activity photos"
ON storage.objects FOR INSERT
TO authenticated, anon
WITH CHECK (bucket_id = 'activity-photos');

DROP POLICY IF EXISTS "Allow users and admins to view activity photos" ON storage.objects;
CREATE POLICY "Allow users and admins to view activity photos"
ON storage.objects FOR SELECT
TO authenticated, anon
USING (bucket_id = 'activity-photos');

DROP POLICY IF EXISTS "Allow users and admins to delete activity photos" ON storage.objects;
CREATE POLICY "Allow users and admins to delete activity photos"
ON storage.objects FOR DELETE
TO authenticated, anon
USING (bucket_id = 'activity-photos');
`;
