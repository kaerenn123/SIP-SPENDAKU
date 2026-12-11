import React, { useState, useMemo } from 'react';
import {
  FileText,
  Plus,
  Search,
  Edit2,
  Trash2,
  CheckCircle2,
  Calendar,
  Clock,
  MapPin,
  Eye,
  X,
  Check,
  Filter,
  User,
  ShieldCheck,
  Lock,
  Printer,
  Download,
  BookOpen,
  Briefcase,
  Users,
  GraduationCap,
  Trophy,
  Lightbulb,
  Layers,
  ArrowUpDown,
  RotateCcw,
  Sparkles,
  ChevronRight,
  Info,
  Flag,
  Camera,
  AlertTriangle,
  Settings,
  PlusCircle,
  Tag,
  Sliders,
  Zap
} from 'lucide-react';
import { Profile, ActivityReport, WorkSettings, ActivityCategoryItem } from '../types';
import { AppStorage } from '../lib/storage';
import { INITIAL_ACTIVITY_CATEGORIES, getTodayDateString } from '../lib/mockData';
import { exportToCSV, printOfficialReport, escapeHtml } from '../lib/exportUtils';
import { CompressionResult } from '../lib/imageCompression';
import { isRecordOwnedByUser } from '../lib/userMatch';
import { CameraModal } from './CameraModal';

interface ActivityReportViewProps {
  currentUser: Profile;
  activityReports: ActivityReport[];
  activityCategories?: ActivityCategoryItem[];
  onUpdateCategories?: (categories: ActivityCategoryItem[]) => void;
  onSubmitActivity: (report: Omit<ActivityReport, 'id' | 'created_at'>) => void;
  onUpdateActivity?: (report: ActivityReport) => void;
  onDeleteActivity: (reportId: string) => void;
  onVerifyActivity?: (reportId: string, catatanVerifikasi: string) => void;
}

export const MONTH_NAMES_ID = [
  'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
  'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'
];

export const calculateDurationHours = (start?: string, end?: string): number => {
  if (!start || !end) return 0;
  const [h1, m1] = start.split(':').map(Number);
  const [h2, m2] = end.split(':').map(Number);
  if (isNaN(h1) || isNaN(m1) || isNaN(h2) || isNaN(m2)) return 0;
  const diffMinutes = (h2 * 60 + m2) - (h1 * 60 + m1);
  return diffMinutes > 0 ? diffMinutes / 60 : 0;
};

export const formatDurationDisplay = (hours: number): string => {
  if (hours <= 0) return '0 Jam';
  const h = Math.floor(hours);
  const m = Math.round((hours - h) * 60);
  if (m === 0) return `${h} Jam`;
  if (h === 0) return `${m} Menit`;
  return `${h} Jam ${m} Mnt`;
};

export const formatIndonesianDate = (dateStr: string): string => {
  if (!dateStr) return '-';
  try {
    const [y, m, d] = dateStr.split('-');
    const date = new Date(Number(y), Number(m) - 1, Number(d));
    return date.toLocaleDateString('id-ID', {
      weekday: 'long',
      year: 'numeric',
      month: 'long',
      day: 'numeric'
    });
  } catch {
    return dateStr;
  }
};

export const getCategoryBadgeStyle = (category: string) => {
  const cat = (category || '').toLowerCase();
  if (cat.includes('ajar') || cat.includes('kbm') || cat.includes('kelas') || cat.includes('modul')) {
    return {
      bg: 'bg-indigo-50 text-indigo-700 border-indigo-200',
      icon: BookOpen,
      border: 'border-l-indigo-500'
    };
  }
  if (cat.includes('administrasi') || cat.includes('dapodik') || cat.includes('persuratan') || cat.includes('arsip')) {
    return {
      bg: 'bg-sky-50 text-sky-700 border-sky-200',
      icon: Briefcase,
      border: 'border-l-sky-500'
    };
  }
  if (cat.includes('upacara') || cat.includes('bendera')) {
    return {
      bg: 'bg-amber-50 text-amber-900 border-amber-300 font-bold',
      icon: Flag,
      border: 'border-l-amber-500'
    };
  }
  if (cat.includes('bina') || cat.includes('siswa') || cat.includes('wali') || cat.includes('konseling') || cat.includes('bk')) {
    return {
      bg: 'bg-emerald-50 text-emerald-700 border-emerald-200',
      icon: GraduationCap,
      border: 'border-l-emerald-500'
    };
  }
  if (cat.includes('ekstra') || cat.includes('lomba') || cat.includes('bakat') || cat.includes('olahraga')) {
    return {
      bg: 'bg-amber-50 text-amber-800 border-amber-200',
      icon: Trophy,
      border: 'border-l-amber-500'
    };
  }
  if (cat.includes('rapat') || cat.includes('koordinasi') || cat.includes('musyawarah')) {
    return {
      bg: 'bg-purple-50 text-purple-700 border-purple-200',
      icon: Users,
      border: 'border-l-purple-500'
    };
  }
  if (cat.includes('latih') || cat.includes('workshop') || cat.includes('pmm') || cat.includes('seminar') || cat.includes('pkb')) {
    return {
      bg: 'bg-rose-50 text-rose-700 border-rose-200',
      icon: Lightbulb,
      border: 'border-l-rose-500'
    };
  }
  if (cat.includes('piket') || cat.includes('sarpras') || cat.includes('gerbang') || cat.includes('fasilitas')) {
    return {
      bg: 'bg-teal-50 text-teal-800 border-teal-200',
      icon: ShieldCheck,
      border: 'border-l-teal-500'
    };
  }
  return {
    bg: 'bg-slate-100 text-slate-700 border-slate-200',
    icon: Layers,
    border: 'border-l-slate-400'
  };
};

export const ActivityReportView: React.FC<ActivityReportViewProps> = ({
  currentUser,
  activityReports,
  activityCategories: propCategories,
  onUpdateCategories,
  onSubmitActivity,
  onUpdateActivity,
  onDeleteActivity,
  onVerifyActivity
}) => {
  const isAdmin = currentUser.role === 'admin';
  const workSettings: WorkSettings = useMemo(() => AppStorage.getWorkSettings(), []);

  // Today's date reference
  const now = new Date();
  const currentYearNum = now.getFullYear();
  const currentMonthNum = now.getMonth() + 1;
  const currentMonthStr = String(currentMonthNum).padStart(2, '0');

  // Filter & Search states - defaults specifically to CURRENT MONTH & THIS YEAR
  const [selectedYear, setSelectedYear] = useState<string>(String(currentYearNum));
  const [selectedMonth, setSelectedMonth] = useState<string>(currentMonthStr);
  const [specificDate, setSpecificDate] = useState<string>(''); // YYYY-MM-DD for searching exact date
  const [quickPreset, setQuickPreset] = useState<'this_month' | 'last_month' | 'this_year' | 'all'>('this_month');
  const [activeScope, setActiveScope] = useState<'my' | 'all'>(isAdmin ? 'all' : 'my');
  const effectiveScope: 'my' | 'all' = isAdmin ? activeScope : 'my';
  const [statusFilter, setStatusFilter] = useState<'Semua' | 'Terkirim' | 'Diverifikasi'>('Semua');
  const [selectedCategory, setSelectedCategory] = useState<string>('Semua');
  const [searchTerm, setSearchTerm] = useState<string>('');
  const [sortBy, setSortBy] = useState<'newest' | 'oldest' | 'duration'>('newest');
  const [viewGroupBy, setViewGroupBy] = useState<'date' | 'flat'>('date');

  // Modal & Form states
  const [showForm, setShowForm] = useState<boolean>(false);
  const [selectedReport, setSelectedReport] = useState<ActivityReport | null>(null);
  const [editingReport, setEditingReport] = useState<ActivityReport | null>(null);
  const [showPrintModal, setShowPrintModal] = useState<boolean>(false);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  // Verification state
  const [verifyNotes, setVerifyNotes] = useState<string>('Laporan kegiatan telah diverifikasi dan disetujui.');

  // Role Scope Filter (Guru vs TU vs Upacara)
  const [roleScopeFilter, setRoleScopeFilter] = useState<'semua' | 'guru' | 'tu' | 'upacara'>('semua');
  const [formError, setFormError] = useState<string | null>(null);
  const [previewImage, setPreviewImage] = useState<{ url: string; title: string; meta?: string } | null>(null);

  // Dynamic Activity Categories (Managed by Operator/Admin)
  const [categories, setCategories] = useState<ActivityCategoryItem[]>(() => {
    if (propCategories && propCategories.length > 0) return propCategories;
    return AppStorage.getActivityCategories();
  });

  // Sync if prop changes
  React.useEffect(() => {
    if (propCategories && propCategories.length > 0) {
      setCategories(propCategories);
    }
  }, [propCategories]);

  const handleSaveCategories = (updated: ActivityCategoryItem[]) => {
    setCategories(updated);
    AppStorage.setActivityCategories(updated);
    if (onUpdateCategories) {
      onUpdateCategories(updated);
    }
  };

  // Category Management Modal States
  const [showCategoryModal, setShowCategoryModal] = useState<boolean>(false);
  const [catRoleTab, setCatRoleTab] = useState<'semua' | 'guru' | 'tu'>('semua');
  const [newCatName, setNewCatName] = useState<string>('');
  const [newCatRole, setNewCatRole] = useState<'guru' | 'tu' | 'semua'>('semua');
  const [newCatMandatory, setNewCatMandatory] = useState<boolean>(false);
  const [newCatDesc, setNewCatDesc] = useState<string>('');

  // Inline Category Editing
  const [editingCatId, setEditingCatId] = useState<string | null>(null);
  const [editCatName, setEditCatName] = useState<string>('');
  const [editCatRole, setEditCatRole] = useState<'guru' | 'tu' | 'semua'>('semua');
  const [editCatMandatory, setEditCatMandatory] = useState<boolean>(false);
  const [editCatDesc, setEditCatDesc] = useState<string>('');
  const [catDeleteConfirmId, setCatDeleteConfirmId] = useState<string | null>(null);
  const [showCatResetConfirm, setShowCatResetConfirm] = useState<boolean>(false);

  // Edit Activity Report Deletion state
  const [reportDeleteConfirm, setReportDeleteConfirm] = useState<boolean>(false);

  // Active Category lists
  const availableCategoryOptions = useMemo(() => {
    if (currentUser.role === 'guru') {
      return categories.filter(c => c.aktif && (c.role_scope === 'guru' || c.role_scope === 'semua')).map(c => c.nama);
    }
    if (currentUser.role === 'tu') {
      return categories.filter(c => c.aktif && (c.role_scope === 'tu' || c.role_scope === 'semua')).map(c => c.nama);
    }
    return categories.filter(c => c.aktif).map(c => c.nama);
  }, [currentUser.role, categories]);

  const allCategoryNames = useMemo(() => {
    return categories.filter(c => c.aktif).map(c => c.nama);
  }, [categories]);

  const isCategoryPhotoMandatory = (categoryName: string): boolean => {
    const normalized = categoryName.trim().toLowerCase();
    const matched = categories.find(c => c.nama.trim().toLowerCase() === normalized);
    return matched ? Boolean(matched.is_mandatory_photo) : false;
  };

  // Handler: Add new category (Operator)
  const handleAddCategory = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCatName.trim()) return;

    // Check duplicate
    if (categories.some(c => c.nama.toLowerCase() === newCatName.trim().toLowerCase())) {
      setFormError(`Kategori "${newCatName.trim()}" sudah ada dalam daftar.`);
      return;
    }

    const newId = `cat-${Date.now()}`;
    const newItem: ActivityCategoryItem = {
      id: newId,
      nama: newCatName.trim(),
      role_scope: newCatRole,
      is_mandatory_photo: newCatMandatory,
      deskripsi: newCatDesc.trim() || undefined,
      aktif: true
    };

    const updated = [...categories, newItem];
    handleSaveCategories(updated);
    setNewCatName('');
    setNewCatDesc('');
    setNewCatMandatory(false);
    setFormError(null);
    setSuccessMsg(`Kategori baru "${newItem.nama}" berhasil ditambahkan.`);
    setTimeout(() => setSuccessMsg(null), 3500);
  };

  // Handler: Start editing a category
  const handleStartEditCat = (cat: ActivityCategoryItem) => {
    setEditingCatId(cat.id);
    setEditCatName(cat.nama);
    setEditCatRole(cat.role_scope);
    setEditCatMandatory(cat.is_mandatory_photo);
    setEditCatDesc(cat.deskripsi || '');
    setCatDeleteConfirmId(null);
  };

  // Handler: Save edited category
  const handleSaveEditCategory = (catId: string) => {
    if (!editCatName.trim()) return;
    const updated = categories.map(c => {
      if (c.id === catId) {
        return {
          ...c,
          nama: editCatName.trim(),
          role_scope: editCatRole,
          is_mandatory_photo: editCatMandatory,
          deskripsi: editCatDesc.trim() || undefined
        };
      }
      return c;
    });
    handleSaveCategories(updated);
    setEditingCatId(null);
    setCatDeleteConfirmId(null);
    setSuccessMsg(`Perubahan kategori "${editCatName}" berhasil disimpan.`);
    setTimeout(() => setSuccessMsg(null), 3500);
  };

  // Handler: Delete category
  const handleDeleteCategory = (catId: string, catName?: string) => {
    const target = categories.find(c => c.id === catId);
    const targetName = catName || target?.nama || 'Kegiatan';
    const updated = categories.filter(c => c.id !== catId);
    handleSaveCategories(updated);
    if (editingCatId === catId) {
      setEditingCatId(null);
    }
    setCatDeleteConfirmId(null);
    setSuccessMsg(`Kategori "${targetName}" berhasil dihapus.`);
    setTimeout(() => setSuccessMsg(null), 3500);
  };

  // Handler: Toggle mandatory photo directly
  const handleToggleCategoryMandatory = (catId: string) => {
    const updated = categories.map(c => {
      if (c.id === catId) {
        return { ...c, is_mandatory_photo: !c.is_mandatory_photo };
      }
      return c;
    });
    handleSaveCategories(updated);
  };

  // Handler: Reset categories to default
  const handleResetToDefaultCategories = () => {
    handleSaveCategories(INITIAL_ACTIVITY_CATEGORIES);
    setShowCatResetConfirm(false);
    setEditingCatId(null);
    setCatDeleteConfirmId(null);
    setSuccessMsg('Kategori kegiatan berhasil dikembalikan ke standar awal.');
    setTimeout(() => setSuccessMsg(null), 3500);
  };

  // Compression & Live Camera States
  const [attachmentCompressionInfo, setAttachmentCompressionInfo] = useState<CompressionResult | null>(null);
  const [editAttachmentCompressionInfo, setEditAttachmentCompressionInfo] = useState<CompressionResult | null>(null);
  const [cameraTarget, setCameraTarget] = useState<'create' | 'edit' | null>(null);

  // Create Form State
  const [tanggal, setTanggal] = useState<string>(getTodayDateString());
  const [jenisKegiatan, setJenisKegiatan] = useState<string>(() => {
    if (currentUser.role === 'tu') return 'Administrasi Sekolah';
    return 'Mengajar';
  });
  const [judul, setJudul] = useState<string>('');
  const [deskripsi, setDeskripsi] = useState<string>('');
  const [waktuMulai, setWaktuMulai] = useState<string>('07:30');
  const [waktuSelesai, setWaktuSelesai] = useState<string>('09:30');
  const [tempat, setTempat] = useState<string>(currentUser.role === 'tu' ? 'Ruang Tata Usaha' : 'Ruang Kelas');
  const [attachment, setAttachment] = useState<string | null>(null);

  // Quick Activity Presets for fast 1-tap form population
  const activityPresets = useMemo(() => {
    if (currentUser.role === 'guru') {
      return [
        {
          label: 'KBM Kelas VIII',
          icon: '📚',
          category: 'Mengajar',
          judul: 'KBM Tatap Muka Kelas VIII-A',
          tempat: 'Ruang Kelas VIII-A',
          mulai: '07:30',
          selesai: '09:30',
          deskripsi: 'Melaksanakan kegiatan pembelajaran tatap muka matematika materi persamaan garis lurus sesuai modul ajar dan kurikulum merdeka.'
        },
        {
          label: 'Bimbingan Siswa / Wali Kelas',
          icon: '👨‍🎓',
          category: 'Pembinaan Siswa',
          judul: 'Pembinaan Karakter & Kedisiplinan Siswa',
          tempat: 'Ruang Kelas VIII-A',
          mulai: '09:45',
          selesai: '11:15',
          deskripsi: 'Evaluasi absensi harian, pembinaan kedisiplinan dan motivasi belajar peserta didik kelas perwalian.'
        },
        {
          label: 'Upacara Bendera',
          icon: '🚩',
          category: 'Upacara Bendera',
          judul: 'Upacara Bendera Hari Senin',
          tempat: 'Lapangan Upacara SMPN 2 Kuningan',
          mulai: '07:00',
          selesai: '08:00',
          deskripsi: 'Mengikuti upacara bendera hari Senin bersama seluruh dewan guru, staf TU, dan peserta didik dengan tertib dan khidmat.'
        },
        {
          label: 'Tugas Guru Piket',
          icon: '🛡️',
          category: 'Piket Sekolah',
          judul: 'Pelaksanaan Tugas Guru Piket Harian',
          tempat: 'Lobi & Gerbang Utama',
          mulai: '06:45',
          selesai: '14:30',
          deskripsi: 'Menyambut kedatangan siswa, memantau ketertiban lingkungan sekolah, dan melayani perizinan peserta didik.'
        },
        {
          label: 'Rapat Dewan Guru',
          icon: '👥',
          category: 'Rapat',
          judul: 'Rapat Koordinasi Evaluasi Pembelajaran',
          tempat: 'Ruang Guru / Rapat',
          mulai: '13:15',
          selesai: '15:00',
          deskripsi: 'Mengikuti rapat dinas dewan guru untuk evaluasi program akademik dan penjaminan mutu sekolah.'
        },
        {
          label: 'Pemeriksaan Tugas & Asesmen',
          icon: '📝',
          category: 'Mengajar',
          judul: 'Pemeriksaan Asesmen & Input Nilai',
          tempat: 'Ruang Guru',
          mulai: '10:00',
          selesai: '12:00',
          deskripsi: 'Koreksi hasil asesmen formatif siswa dan menginput nilai ke dalam buku rekapitulasi penilaian harian.'
        }
      ];
    }
    // TU / Operator Presets
    return [
      {
        label: 'Administrasi Persuratan',
        icon: '📑',
        category: 'Administrasi Sekolah',
        judul: 'Pengelolaan Arsip Surat Masuk & Keluar',
        tempat: 'Ruang Tata Usaha',
        mulai: '08:00',
        selesai: '11:00',
        deskripsi: 'Pencatatan buku agenda surat masuk, pengarsipan berkas dinas, dan pengesahan surat keluar.'
      },
      {
        label: 'Sinkronisasi Dapodik',
        icon: '💻',
        category: 'Administrasi Sekolah',
        judul: 'Sinkronisasi & Pemutakhiran Data Dapodik',
        tempat: 'Ruang Tata Usaha',
        mulai: '08:30',
        selesai: '11:30',
        deskripsi: 'Verifikasi kelengkapan data peserta didik dan data kepegawaian GTK pada aplikasi Dapodik Kemendikbud.'
      },
      {
        label: 'Layanan Tamu & Orang Tua',
        icon: '👥',
        category: 'Kegiatan Lainnya',
        judul: 'Pelayanan Tamu Kedinasan & Orang Tua Siswa',
        tempat: 'Lobi Tata Usaha',
        mulai: '09:00',
        selesai: '11:30',
        deskripsi: 'Melayani permohonan berkas administrasi orang tua siswa dan pencatatan buku tamu kedinasan.'
      },
      {
        label: 'Pengelolaan Sarpras',
        icon: '🏫',
        category: 'Sarana & Prasarana',
        judul: 'Pemeriksaan & Inventarisasi Sarpras Sekolah',
        tempat: 'Ruang Sarpras & Kelas',
        mulai: '13:00',
        selesai: '15:00',
        deskripsi: 'Pengecekan kondisi fisik fasilitas ruang kelas, perlengkapan multimedia, dan pendataan barang inventaris.'
      },
      {
        label: 'Upacara Bendera',
        icon: '🚩',
        category: 'Upacara Bendera',
        judul: 'Upacara Bendera Hari Senin',
        tempat: 'Lapangan Upacara SMPN 2 Kuningan',
        mulai: '07:00',
        selesai: '08:00',
        deskripsi: 'Mengikuti upacara bendera hari Senin bersama seluruh civitas akademika SMP Negeri 2 Kuningan.'
      }
    ];
  }, [currentUser.role]);

  const handleApplyPresetToForm = (preset: typeof activityPresets[0], isEdit = false) => {
    if (isEdit) {
      setEditJenisKegiatan(preset.category);
      setEditJudul(preset.judul);
      setEditTempat(preset.tempat);
      setEditWaktuMulai(preset.mulai);
      setEditWaktuSelesai(preset.selesai);
      setEditDeskripsi(preset.deskripsi);
    } else {
      setJenisKegiatan(preset.category);
      setJudul(preset.judul);
      setTempat(preset.tempat);
      setWaktuMulai(preset.mulai);
      setWaktuSelesai(preset.selesai);
      setDeskripsi(preset.deskripsi);
    }
    setFormError(null);
  };

  // Live camera capture is handled exclusively through CameraModal (no gallery input refs)

  // Fast schedule helpers
  const handleApplySchedulePreset = (start: string, end: string, isEdit = false) => {
    if (isEdit) {
      setEditWaktuMulai(start);
      setEditWaktuSelesai(end);
    } else {
      setWaktuMulai(start);
      setWaktuSelesai(end);
    }
  };

  const handleApplyCurrentTimePlusTwoHours = (isEdit = false) => {
    const d = new Date();
    const h = String(d.getHours()).padStart(2, '0');
    const m = String(d.getMinutes()).padStart(2, '0');
    const startTime = `${h}:${m}`;
    const endH = String((d.getHours() + 2) % 24).padStart(2, '0');
    const endTime = `${endH}:${m}`;
    handleApplySchedulePreset(startTime, endTime, isEdit);
  };

  // Edit Form State
  const [editTanggal, setEditTanggal] = useState<string>('');
  const [editJenisKegiatan, setEditJenisKegiatan] = useState<string>('Mengajar');
  const [editJudul, setEditJudul] = useState<string>('');
  const [editDeskripsi, setEditDeskripsi] = useState<string>('');
  const [editWaktuMulai, setEditWaktuMulai] = useState<string>('07:30');
  const [editWaktuSelesai, setEditWaktuSelesai] = useState<string>('09:30');
  const [editTempat, setEditTempat] = useState<string>('');
  const [editStatus, setEditStatus] = useState<ActivityReport['status']>('Terkirim');
  const [editAttachment, setEditAttachment] = useState<string | null>(null);

  const isCreatePhotoMandatory = isCategoryPhotoMandatory(jenisKegiatan);
  const isEditPhotoMandatory = isCategoryPhotoMandatory(editJenisKegiatan);

  // Author validator (supports local IDs, deterministic Supabase UUIDs, NIP, and exact name fallback)
  const isAuthor = (rep: ActivityReport | null | undefined): boolean => {
    return isRecordOwnedByUser(rep, currentUser, { allowNameFallback: true });
  };

  React.useEffect(() => {
    if (!isAdmin) {
      setActiveScope('my');
      setRoleScopeFilter(prev => (prev === 'guru' || prev === 'tu' ? 'semua' : prev));
    }
    setSelectedReport(null);
    setEditingReport(null);
  }, [currentUser.id, currentUser.user_id, isAdmin]);

  const scopedBaseReports = useMemo(() => {
    return effectiveScope === 'my' ? activityReports.filter(isAuthor) : activityReports;
  }, [activityReports, effectiveScope, currentUser]);

  // Available Years extracted from visible scoped data + currentYear
  const availableYears = useMemo(() => {
    const yearsSet = new Set<string>();
    yearsSet.add(String(currentYearNum));
    yearsSet.add(String(currentYearNum - 1));
    scopedBaseReports.forEach(r => {
      if (r.tanggal) {
        const y = r.tanggal.split('-')[0];
        if (y && y.length === 4) yearsSet.add(y);
      }
    });
    return Array.from(yearsSet).sort((a, b) => b.localeCompare(a));
  }, [scopedBaseReports, currentYearNum]);

  // Quick Preset Handlers
  const handleApplyPreset = (preset: 'this_month' | 'last_month' | 'this_year' | 'all') => {
    setQuickPreset(preset);
    if (preset === 'this_month') {
      setSelectedYear(String(currentYearNum));
      setSelectedMonth(currentMonthStr);
    } else if (preset === 'last_month') {
      let lm = currentMonthNum - 1;
      let ly = currentYearNum;
      if (lm < 1) {
        lm = 12;
        ly -= 1;
      }
      setSelectedYear(String(ly));
      setSelectedMonth(String(lm).padStart(2, '0'));
    } else if (preset === 'this_year') {
      setSelectedYear(String(currentYearNum));
      setSelectedMonth('ALL');
    } else if (preset === 'all') {
      setSelectedYear('ALL');
      setSelectedMonth('ALL');
    }
  };

  const handleResetFilters = () => {
    setSelectedYear(String(currentYearNum));
    setSelectedMonth(currentMonthStr);
    setSpecificDate('');
    setQuickPreset('this_month');
    setStatusFilter('Semua');
    setSelectedCategory('Semua');
    setSearchTerm('');
    setSortBy('newest');
  };

  // Main Filtered Data
  const filteredReports = useMemo(() => {
    return scopedBaseReports
      .filter(r => {
        // Scope filter: my report vs all reports
        if (effectiveScope === 'my' && !isAuthor(r)) {
          return false;
        }

        // Specific exact date filter (if chosen by user)
        if (specificDate) {
          if (r.tanggal !== specificDate) return false;
        } else {
          // Year filter
          if (selectedYear !== 'ALL') {
            const reportYear = r.tanggal?.split('-')[0];
            if (reportYear !== selectedYear) return false;
          }

          // Month filter
          if (selectedMonth !== 'ALL') {
            const reportMonth = r.tanggal?.split('-')[1];
            if (reportMonth !== selectedMonth) return false;
          }
        }

        // Status filter
        if (statusFilter !== 'Semua') {
          if (r.status !== statusFilter) return false;
        }

        // Filter Guru vs TU vs Upacara Bendera
        if (isAdmin && roleScopeFilter === 'guru') {
          if (r.user_role !== 'guru') return false;
        } else if (isAdmin && roleScopeFilter === 'tu') {
          if (r.user_role !== 'tu' && r.user_role !== 'admin') return false;
        } else if (roleScopeFilter === 'upacara') {
          if (r.jenis_kegiatan !== 'Upacara Bendera') return false;
        }

        // Category filter
        if (selectedCategory !== 'Semua') {
          if (r.jenis_kegiatan !== selectedCategory) return false;
        }

        // Fast Search term
        if (searchTerm.trim()) {
          const term = searchTerm.toLowerCase().trim();
          const matchJudul = r.judul?.toLowerCase().includes(term);
          const matchDeskripsi = r.deskripsi?.toLowerCase().includes(term);
          const matchUser = isAdmin && r.user_name?.toLowerCase().includes(term);
          const matchKategori = r.jenis_kegiatan?.toLowerCase().includes(term);
          const matchTempat = r.tempat?.toLowerCase().includes(term);
          const matchHasil = r.hasil?.toLowerCase().includes(term);
          const matchKendala = r.kendala?.toLowerCase().includes(term);
          const matchTindakLanjut = r.tindak_lanjut?.toLowerCase().includes(term);
          const matchTanggal = r.tanggal?.includes(term);

          if (
            !matchJudul &&
            !matchDeskripsi &&
            !matchUser &&
            !matchKategori &&
            !matchTempat &&
            !matchHasil &&
            !matchKendala &&
            !matchTindakLanjut &&
            !matchTanggal
          ) {
            return false;
          }
        }

        return true;
      })
      .sort((a, b) => {
        if (sortBy === 'newest') {
          const dateComp = (b.tanggal || '').localeCompare(a.tanggal || '');
          if (dateComp !== 0) return dateComp;
          return (b.waktu_mulai || '').localeCompare(a.waktu_mulai || '');
        }
        if (sortBy === 'oldest') {
          const dateComp = (a.tanggal || '').localeCompare(b.tanggal || '');
          if (dateComp !== 0) return dateComp;
          return (a.waktu_mulai || '').localeCompare(b.waktu_mulai || '');
        }
        if (sortBy === 'duration') {
          const durA = calculateDurationHours(a.waktu_mulai, a.waktu_selesai);
          const durB = calculateDurationHours(b.waktu_mulai, b.waktu_selesai);
          return durB - durA;
        }
        return 0;
      });
  }, [
    scopedBaseReports,
    effectiveScope,
    isAdmin,
    selectedYear,
    selectedMonth,
    specificDate,
    roleScopeFilter,
    statusFilter,
    selectedCategory,
    searchTerm,
    sortBy,
    currentUser
  ]);

  // Statistics for the filtered view
  const stats = useMemo(() => {
    const total = filteredReports.length;
    const verified = filteredReports.filter(r => r.status === 'Diverifikasi').length;
    const pending = filteredReports.filter(r => r.status === 'Terkirim').length;
    const totalHours = filteredReports.reduce((acc, r) => {
      return acc + calculateDurationHours(r.waktu_mulai, r.waktu_selesai);
    }, 0);
    const verifiedPercent = total > 0 ? Math.round((verified / total) * 100) : 0;
    return { total, verified, pending, totalHours, verifiedPercent };
  }, [filteredReports]);

  // Grouped reports by date for pristine timeline view
  const groupedReportsByDate = useMemo(() => {
    const groups: { [date: string]: ActivityReport[] } = {};
    filteredReports.forEach(report => {
      const d = report.tanggal || 'Tanpa Tanggal';
      if (!groups[d]) {
        groups[d] = [];
      }
      groups[d].push(report);
    });
    return Object.entries(groups).map(([date, reports]) => ({
      date,
      reports,
      totalHours: reports.reduce((acc, r) => acc + calculateDurationHours(r.waktu_mulai, r.waktu_selesai), 0)
    }));
  }, [filteredReports]);

  // Label for current selected period
  const selectedPeriodLabel = useMemo(() => {
    if (specificDate) {
      return `Tanggal Khusus: ${formatIndonesianDate(specificDate)}`;
    }
    if (selectedMonth === 'ALL' && selectedYear === 'ALL') return 'Sepanjang Waktu (Semua Periode)';
    if (selectedMonth === 'ALL') return `Sepanjang Tahun ${selectedYear}`;
    const mIndex = Number(selectedMonth) - 1;
    const mName = MONTH_NAMES_ID[mIndex] || selectedMonth;
    return `${mName} ${selectedYear}`;
  }, [specificDate, selectedMonth, selectedYear]);

  // Export to CSV
  const handleExportCSV = () => {
    const headers = [
      'No',
      'Tanggal',
      'Waktu Mulai',
      'Waktu Selesai',
      'Durasi (Jam)',
      'Pegawai / Pelapor',
      'Role',
      'Kategori Kegiatan',
      'Judul Kegiatan',
      'Tempat / Ruang',
      'Uraian / Deskripsi',
      'Status Verifikasi'
    ];
    const rows = filteredReports.map((r, idx) => [
      idx + 1,
      r.tanggal,
      r.waktu_mulai,
      r.waktu_selesai,
      calculateDurationHours(r.waktu_mulai, r.waktu_selesai).toFixed(1),
      r.user_name || '-',
      r.user_role?.toUpperCase() || '-',
      r.jenis_kegiatan,
      r.judul,
      r.tempat,
      r.deskripsi,
      r.status
    ]);
    const fileMonth = selectedMonth !== 'ALL' ? MONTH_NAMES_ID[Number(selectedMonth) - 1] : 'SemuaBulan';
    const fileYear = selectedYear !== 'ALL' ? selectedYear : 'SemuaTahun';
    exportToCSV(`Jurnal_Kegiatan_${fileMonth}_${fileYear}_SMPN2Kuningan`, headers, rows);
  };

  // Submit new activity
  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    if (!judul.trim() || !deskripsi.trim()) {
      setFormError('Judul dan deskripsi kegiatan wajib diisi.');
      return;
    }

    if (isCreatePhotoMandatory && !attachment) {
      setFormError(`Kategori "${jenisKegiatan}" mewajibkan lampiran foto dokumentasi dari kamera langsung.`);
      return;
    }

    onSubmitActivity({
      user_id: currentUser.user_id || currentUser.id,
      user_name: currentUser.nama,
      user_role: currentUser.role,
      tanggal,
      jenis_kegiatan: jenisKegiatan,
      judul: judul.trim(),
      deskripsi: deskripsi.trim(),
      waktu_mulai: waktuMulai,
      waktu_selesai: waktuSelesai,
      tempat: tempat.trim(),
      attachment,
      status: 'Terkirim'
    });

    setSuccessMsg('Laporan jurnal kegiatan harian berhasil disimpan!');
    setShowForm(false);
    resetForm();

    setTimeout(() => setSuccessMsg(null), 4000);
  };

  const resetForm = () => {
    setJudul('');
    setDeskripsi('');
    setAttachment(null);
    setAttachmentCompressionInfo(null);
  };

  const handleStartEdit = (rep: ActivityReport) => {
    if (!isAuthor(rep)) {
      setSuccessMsg(`⚠️ Akses ditolak: Laporan ini hanya dapat diedit oleh ${rep.user_name} (pembuat laporan).`);
      setTimeout(() => setSuccessMsg(null), 5000);
      return;
    }

    setEditingReport(rep);
    setReportDeleteConfirm(false);
    setEditTanggal(rep.tanggal || getTodayDateString());
    setEditJenisKegiatan(rep.jenis_kegiatan);
    setEditJudul(rep.judul || '');
    setEditDeskripsi(rep.deskripsi || '');
    setEditWaktuMulai(rep.waktu_mulai || '07:30');
    setEditWaktuSelesai(rep.waktu_selesai || '09:30');
    setEditTempat(rep.tempat || '');
    setEditStatus(rep.status || 'Terkirim');
    setEditAttachment(rep.attachment || null);
    setEditAttachmentCompressionInfo(null);
    setSelectedReport(null);
  };

  const handleSaveEdit = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    if (!editingReport || !editJudul.trim() || !editDeskripsi.trim()) {
      setFormError('Judul dan deskripsi kegiatan wajib diisi.');
      return;
    }

    if (isEditPhotoMandatory && !editAttachment) {
      setFormError(`Kategori "${editJenisKegiatan}" mewajibkan lampiran foto dokumentasi dari kamera langsung.`);
      return;
    }

    if (!isAuthor(editingReport)) {
      setSuccessMsg('⚠️ Gagal: Anda tidak memiliki hak akses untuk mengedit laporan kegiatan milik orang lain.');
      setEditingReport(null);
      setTimeout(() => setSuccessMsg(null), 5000);
      return;
    }

    const updated: ActivityReport = {
      ...editingReport,
      tanggal: editTanggal,
      jenis_kegiatan: editJenisKegiatan,
      judul: editJudul.trim(),
      deskripsi: editDeskripsi.trim(),
      waktu_mulai: editWaktuMulai,
      waktu_selesai: editWaktuSelesai,
      tempat: editTempat.trim(),
      attachment: editAttachment,
      status: editStatus,
      updated_at: new Date().toISOString()
    };

    if (onUpdateActivity) {
      onUpdateActivity(updated);
    }

    setSuccessMsg(`Laporan kegiatan "${editJudul}" berhasil diperbarui!`);
    setEditingReport(null);
    setTimeout(() => setSuccessMsg(null), 4000);
  };

  const handleVerify = (reportId: string) => {
    if (!onVerifyActivity) return;
    onVerifyActivity(reportId, verifyNotes);
    setSelectedReport(null);
    setSuccessMsg('Laporan kegiatan berhasil diverifikasi!');
    setTimeout(() => setSuccessMsg(null), 4000);
  };

  return (
    <div className="flex flex-col gap-5 max-w-5xl mx-auto pb-24 sm:pb-12 animate-in fade-in text-slate-800">
      {/* Title Header Bento Card */}
      <div className="bg-[#0F172A] border border-slate-800 rounded-3xl p-6 text-white shadow-md flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-[10px] text-blue-400 font-bold uppercase tracking-widest bg-blue-500/20 px-2.5 py-0.5 rounded-full border border-blue-500/30">
              JURNAL KINERJA & AKTIVITAS HARIAN
            </span>
            {isAdmin && (
              <span className="text-[10px] text-emerald-400 font-bold bg-emerald-500/20 px-2.5 py-0.5 rounded-full border border-emerald-500/30">
                Mode Admin
              </span>
            )}
          </div>
          <h2 className="text-xl sm:text-2xl font-black text-white mt-2">
            Jurnal Kegiatan Guru & Tenaga Kependidikan
          </h2>
          <p className="text-xs text-slate-300 mt-1 flex items-center gap-1.5">
            <MapPin className="w-3.5 h-3.5 text-blue-400 shrink-0" />
            {workSettings.nama_sekolah} • {workSettings.alamat_sekolah}
          </p>
        </div>

        <div className="flex items-center gap-2.5 w-full md:w-auto flex-wrap">
          {isAdmin && (
            <button
              type="button"
              onClick={() => setShowCategoryModal(true)}
              className="flex-1 md:flex-none py-2.5 px-3.5 bg-amber-500/20 hover:bg-amber-500/30 border border-amber-400/40 text-amber-300 font-bold text-xs rounded-2xl flex items-center justify-center gap-2 whitespace-nowrap transition shadow-xs"
              title="Kelola & Sesuaikan Kategori Kegiatan Pegawai (Admin)"
            >
              <Settings className="w-4 h-4 text-amber-400 shrink-0" />
              <span>Kelola Kategori</span>
            </button>
          )}

          <button
            onClick={() => setShowPrintModal(true)}
            className="flex-1 md:flex-none py-2.5 px-3.5 bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 font-bold text-xs rounded-2xl flex items-center justify-center gap-2 whitespace-nowrap transition"
            title="Cetak Rekap Bulanan Resmi"
          >
            <Printer className="w-4 h-4 text-blue-400 shrink-0" />
            <span>Cetak Rekap</span>
          </button>

          <button
            onClick={handleExportCSV}
            className="flex-1 md:flex-none py-2.5 px-3.5 bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 font-bold text-xs rounded-2xl flex items-center justify-center gap-2 whitespace-nowrap transition"
            title="Unduh Berkas CSV / Excel"
          >
            <Download className="w-4 h-4 text-emerald-400 shrink-0" />
            <span>Ekspor CSV</span>
          </button>

          <button
            onClick={() => setShowForm(!showForm)}
            className="flex-1 md:flex-none py-2.5 px-4 bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs rounded-2xl flex items-center justify-center gap-2 whitespace-nowrap shadow-md shadow-blue-900/30 transition"
          >
            <Plus className="w-4 h-4 shrink-0" />
            <span>{isAdmin ? '+ Tulis Jurnal' : '+ Catat Kegiatan'}</span>
          </button>
        </div>
      </div>

      {/* Scope Selector for Admin */}
      {isAdmin && (
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 bg-white p-2.5 rounded-2xl border border-slate-200 shadow-xs">
          <div className="flex gap-1.5 w-full sm:w-auto">
            <button
              onClick={() => setActiveScope('all')}
              className={`flex-1 sm:flex-none py-2 px-3.5 rounded-xl text-xs font-bold transition flex items-center justify-center gap-2 ${
                activeScope === 'all'
                  ? 'bg-blue-600 text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900 bg-slate-50'
              }`}
            >
              <ShieldCheck className="w-4 h-4" />
              Semua Laporan Pegawai ({activityReports.length})
            </button>
            <button
              onClick={() => setActiveScope('my')}
              className={`flex-1 sm:flex-none py-2 px-3.5 rounded-xl text-xs font-bold transition flex items-center justify-center gap-2 ${
                activeScope === 'my'
                  ? 'bg-blue-600 text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900 bg-slate-50'
              }`}
            >
              <User className="w-4 h-4" />
              Jurnal Saya ({currentUser.nama})
            </button>
          </div>

          <span className="text-[11px] text-slate-500 font-medium px-2">
            Admin dapat melihat, merekap, dan memverifikasi jurnal seluruh guru & staf.
          </span>
        </div>
      )}

      {/* Notification Banner */}
      {successMsg && (
        <div className="p-4 bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs rounded-2xl flex items-center justify-between gap-2.5 shadow-xs animate-in fade-in">
          <div className="flex items-center gap-2.5">
            <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
            <span className="font-semibold">{successMsg}</span>
          </div>
          <button onClick={() => setSuccessMsg(null)} className="text-emerald-700 hover:text-emerald-900">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Bento 1: FILTER KHUSUS BULAN & TAHUN INI (Rapi & Terstruktur) */}
      <div className="bg-white border border-slate-200/90 rounded-3xl p-5 shadow-sm flex flex-col gap-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-3">
          <div className="flex items-center gap-2">
            <div className="p-2 rounded-xl bg-blue-50 text-blue-600">
              <Calendar className="w-4 h-4" />
            </div>
            <div>
              <h3 className="font-bold text-sm text-slate-900">Pilih Periode Jurnal Kegiatan</h3>
              <p className="text-[11px] text-slate-500">
                Menampilkan arsip kegiatan: <strong className="text-blue-700 font-bold">{selectedPeriodLabel}</strong>
              </p>
            </div>
          </div>

          {/* Quick Preset Buttons */}
          <div className="flex items-center gap-1.5 flex-wrap">
            <button
              type="button"
              onClick={() => handleApplyPreset('this_month')}
              className={`text-xs font-bold px-3 py-1.5 rounded-xl border transition flex items-center gap-1.5 ${
                quickPreset === 'this_month' && selectedMonth === currentMonthStr && selectedYear === String(currentYearNum)
                  ? 'bg-blue-600 text-white border-blue-600 shadow-xs'
                  : 'bg-slate-50 hover:bg-slate-100 text-slate-700 border-slate-200'
              }`}
            >
              <Sparkles className="w-3.5 h-3.5 text-amber-300" />
              Bulan Ini ({MONTH_NAMES_ID[currentMonthNum - 1]} {currentYearNum})
            </button>

            <button
              type="button"
              onClick={() => handleApplyPreset('last_month')}
              className={`text-xs font-semibold px-2.5 py-1.5 rounded-xl border transition ${
                quickPreset === 'last_month'
                  ? 'bg-blue-600 text-white border-blue-600'
                  : 'bg-slate-50 hover:bg-slate-100 text-slate-600 border-slate-200'
              }`}
            >
              Bulan Lalu
            </button>

            <button
              type="button"
              onClick={() => handleApplyPreset('this_year')}
              className={`text-xs font-semibold px-2.5 py-1.5 rounded-xl border transition ${
                quickPreset === 'this_year' && selectedMonth === 'ALL' && selectedYear === String(currentYearNum)
                  ? 'bg-blue-600 text-white border-blue-600'
                  : 'bg-slate-50 hover:bg-slate-100 text-slate-600 border-slate-200'
              }`}
            >
              Tahun Ini ({currentYearNum})
            </button>

            <button
              type="button"
              onClick={() => handleApplyPreset('all')}
              className={`text-xs font-semibold px-2.5 py-1.5 rounded-xl border transition ${
                selectedMonth === 'ALL' && selectedYear === 'ALL'
                  ? 'bg-blue-600 text-white border-blue-600'
                  : 'bg-slate-50 hover:bg-slate-100 text-slate-600 border-slate-200'
              }`}
            >
              Semua Waktu
            </button>
          </div>
        </div>

        {/* Dropdowns Tahun & Bulan Khusus & Cari Tanggal Persis */}
        <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
          {/* Tahun */}
          <div className="sm:col-span-3">
            <label className="text-[11px] font-bold text-slate-600 block mb-1">Pilih Tahun:</label>
            <div className="relative">
              <select
                value={selectedYear}
                onChange={(e) => {
                  setSelectedYear(e.target.value);
                  setSpecificDate('');
                  setQuickPreset('this_year');
                }}
                className="w-full bg-slate-50 border border-slate-200 focus:bg-white focus:border-blue-500 rounded-xl px-3 py-2 text-xs font-bold text-slate-800 outline-none transition"
              >
                <option value="ALL">Semua Tahun</option>
                {availableYears.map(yr => (
                  <option key={yr} value={yr}>
                    Tahun {yr} {yr === String(currentYearNum) ? '(Tahun Ini)' : ''}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Bulan Khusus */}
          <div className="sm:col-span-4">
            <label className="text-[11px] font-bold text-slate-600 block mb-1">Pilih Bulan Khusus:</label>
            <div className="relative">
              <select
                value={selectedMonth}
                onChange={(e) => {
                  setSelectedMonth(e.target.value);
                  setSpecificDate('');
                  setQuickPreset(e.target.value === currentMonthStr && selectedYear === String(currentYearNum) ? 'this_month' : 'this_year');
                }}
                className="w-full bg-slate-50 border border-slate-200 focus:bg-white focus:border-blue-500 rounded-xl px-3 py-2 text-xs font-bold text-slate-800 outline-none transition"
              >
                <option value="ALL">Semua Bulan (Januari - Desember)</option>
                {MONTH_NAMES_ID.map((name, index) => {
                  const mStr = String(index + 1).padStart(2, '0');
                  const countInMonth = scopedBaseReports.filter(r => {
                    const rY = r.tanggal?.split('-')[0];
                    const rM = r.tanggal?.split('-')[1];
                    if (selectedYear !== 'ALL' && rY !== selectedYear) return false;
                    return rM === mStr;
                  }).length;

                  return (
                    <option key={mStr} value={mStr}>
                      {name} {countInMonth > 0 ? `(${countInMonth} kegiatan)` : ''} {mStr === currentMonthStr && selectedYear === String(currentYearNum) ? '★ Bulan Ini' : ''}
                    </option>
                  );
                })}
              </select>
            </div>
          </div>

          {/* Cari Tanggal Persis (YYYY-MM-DD) */}
          <div className="sm:col-span-3">
            <div className="flex items-center justify-between mb-1">
              <label className="text-[11px] font-bold text-slate-600">Cari Tanggal Persis:</label>
              {specificDate && (
                <button
                  type="button"
                  onClick={() => setSpecificDate('')}
                  className="text-[10px] text-rose-600 hover:underline font-semibold"
                >
                  Hapus
                </button>
              )}
            </div>
            <div className="relative">
              <input
                type="date"
                value={specificDate}
                onChange={(e) => {
                  setSpecificDate(e.target.value);
                  if (e.target.value) {
                    const [y, m] = e.target.value.split('-');
                    setSelectedYear(y);
                    setSelectedMonth(m);
                  }
                }}
                className={`w-full border rounded-xl px-3 py-2 text-xs font-semibold outline-none transition ${
                  specificDate
                    ? 'bg-blue-50 border-blue-500 text-blue-900 font-bold'
                    : 'bg-slate-50 border-slate-200 focus:bg-white focus:border-blue-500 text-slate-800'
                }`}
                title="Pilih tanggal spesifik yang ingin dicari"
              />
            </div>
          </div>

          {/* Status Verifikasi */}
          <div className="sm:col-span-2">
            <label className="text-[11px] font-bold text-slate-600 block mb-1">Status:</label>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as any)}
              className="w-full bg-slate-50 border border-slate-200 focus:bg-white focus:border-blue-500 rounded-xl px-2.5 py-2 text-xs font-semibold text-slate-800 outline-none transition"
            >
              <option value="Semua">Semua</option>
              <option value="Diverifikasi">✓ Diverifikasi</option>
              <option value="Terkirim">⏳ Menunggu</option>
            </select>
          </div>
        </div>

        {/* Stats Bento Summary Cards for Selected Period */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2">
          <div className="p-3.5 bg-slate-50 border border-slate-200/80 rounded-2xl flex flex-col">
            <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">Total Kegiatan</span>
            <span className="text-xl font-black text-slate-900 mt-1">{stats.total}</span>
            <span className="text-[10px] text-slate-400 mt-0.5">di periode {selectedPeriodLabel}</span>
          </div>

          <div className="p-3.5 bg-blue-50/70 border border-blue-100 rounded-2xl flex flex-col">
            <span className="text-[10px] font-bold text-blue-700 uppercase tracking-wider">Akumulasi Waktu</span>
            <span className="text-xl font-black text-blue-900 mt-1">{formatDurationDisplay(stats.totalHours)}</span>
            <span className="text-[10px] text-blue-600/80 mt-0.5">total durasi pelaksanaan</span>
          </div>

          <div className="p-3.5 bg-emerald-50/70 border border-emerald-100 rounded-2xl flex flex-col">
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-bold text-emerald-700 uppercase tracking-wider">Diverifikasi</span>
              <span className="text-[10px] font-bold text-emerald-800 bg-emerald-100 px-1.5 py-0.5 rounded-md">
                {stats.verifiedPercent}%
              </span>
            </div>
            <span className="text-xl font-black text-emerald-900 mt-1">{stats.verified}</span>
            <span className="text-[10px] text-emerald-600/80 mt-0.5">kegiatan disetujui</span>
          </div>

          <div className="p-3.5 bg-amber-50/70 border border-amber-100 rounded-2xl flex flex-col">
            <span className="text-[10px] font-bold text-amber-700 uppercase tracking-wider">Menunggu Verifikasi</span>
            <span className="text-xl font-black text-amber-900 mt-1">{stats.pending}</span>
            <span className="text-[10px] text-amber-600/80 mt-0.5">perlu ditinjau pimpinan</span>
          </div>
        </div>
      </div>

      {/* Bento 2: CARI DENGAN CARA CEPAT (Fast Search & Instant Filter Bar) */}
      <div className="bg-white border border-slate-200/90 rounded-3xl p-5 shadow-sm flex flex-col gap-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <div className="p-1.5 rounded-lg bg-blue-50 text-blue-600">
              <Search className="w-4 h-4" />
            </div>
            <h3 className="font-bold text-sm text-slate-900">Pencarian Cepat & Filter Kategori</h3>
          </div>

          {(searchTerm || selectedCategory !== 'Semua' || statusFilter !== 'Semua') && (
            <button
              onClick={handleResetFilters}
              className="text-xs font-semibold text-rose-600 hover:text-rose-700 flex items-center gap-1 transition hover:underline"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Reset Pencarian
            </button>
          )}
        </div>

        {/* Pembeda Laporan: Admin lihat Guru/TU/Upacara; Guru/TU hanya lihat kegiatan pribadi */}
        <div className="flex items-center gap-2 overflow-x-auto pb-1 text-xs border-b border-slate-100 pb-2.5">
          <span className="text-[11px] font-bold text-slate-500 whitespace-nowrap">Kelompok Kegiatan:</span>
          <button
            type="button"
            onClick={() => setRoleScopeFilter('semua')}
            className={`py-1.5 px-3 rounded-xl font-bold transition whitespace-nowrap flex items-center gap-1.5 ${
              roleScopeFilter === 'semua'
                ? 'bg-slate-900 text-white shadow-xs'
                : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
            }`}
          >
            {isAdmin ? 'Semua Laporan' : 'Semua Kegiatan Saya'}
          </button>

          {isAdmin && (
            <button
              type="button"
              onClick={() => setRoleScopeFilter('guru')}
              className={`py-1.5 px-3 rounded-xl font-bold transition whitespace-nowrap flex items-center gap-1.5 ${
                roleScopeFilter === 'guru'
                  ? 'bg-emerald-600 text-white shadow-xs'
                  : 'bg-emerald-50 text-emerald-800 border border-emerald-200 hover:bg-emerald-100'
              }`}
            >
              <GraduationCap className="w-3.5 h-3.5" />
              Laporan Guru (Pendidik)
            </button>
          )}

          {isAdmin && (
            <button
              type="button"
              onClick={() => setRoleScopeFilter('tu')}
              className={`py-1.5 px-3 rounded-xl font-bold transition whitespace-nowrap flex items-center gap-1.5 ${
                roleScopeFilter === 'tu'
                  ? 'bg-sky-600 text-white shadow-xs'
                  : 'bg-sky-50 text-sky-800 border border-sky-200 hover:bg-sky-100'
              }`}
            >
              <Briefcase className="w-3.5 h-3.5" />
              Laporan Tenaga Administrasi (TU)
            </button>
          )}

          <button
            type="button"
            onClick={() => setRoleScopeFilter('upacara')}
            className={`py-1.5 px-3 rounded-xl font-bold transition whitespace-nowrap flex items-center gap-1.5 ${
              roleScopeFilter === 'upacara'
                ? 'bg-amber-600 text-white shadow-xs'
                : 'bg-amber-50 text-amber-900 border border-amber-300 hover:bg-amber-100'
            }`}
          >
            <Flag className="w-3.5 h-3.5 text-amber-600" />
            Upacara Bendera (Wajib Dokumentasi)
          </button>
        </div>

        {/* Input Pencarian Cepat */}
        <div className="relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-4 top-3.5 pointer-events-none" />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder={
              isAdmin
                ? 'Cari cepat: judul kegiatan, tanggal (contoh: 2026, 2026-05), nama guru/pegawai, tempat...'
                : 'Cari cepat: judul kegiatan saya, tanggal (contoh: 2026, 2026-05), tempat...'
            }
            className="w-full bg-slate-50 border border-slate-200/90 focus:bg-white focus:border-blue-500 rounded-2xl pl-11 pr-10 py-3 text-xs text-slate-800 outline-none transition shadow-xs"
          />
          {searchTerm && (
            <button
              type="button"
              onClick={() => setSearchTerm('')}
              className="absolute right-3.5 top-3 p-1 text-slate-400 hover:text-slate-600 rounded-full hover:bg-slate-200/60 transition"
              title="Bersihkan kata kunci"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        {/* Active Specific Date Search Banner (if applied) */}
        {specificDate && (
          <div className="flex items-center justify-between bg-blue-50 border border-blue-200 rounded-2xl px-3.5 py-2 text-xs text-blue-900">
            <div className="flex items-center gap-2">
              <Calendar className="w-4 h-4 text-blue-600 shrink-0" />
              <span>
                Sedang menampilkan kegiatan tanggal: <strong className="font-bold">{formatIndonesianDate(specificDate)}</strong>
              </span>
            </div>
            <button
              type="button"
              onClick={() => setSpecificDate('')}
              className="text-xs font-bold text-blue-700 hover:text-blue-900 hover:underline shrink-0"
            >
              Hapus Filter Tanggal
            </button>
          </div>
        )}

        {/* Category Filter Chips */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 text-xs no-scrollbar">
          <button
            type="button"
            onClick={() => setSelectedCategory('Semua')}
            className={`px-3 py-1.5 rounded-xl font-bold whitespace-nowrap transition text-xs ${
              selectedCategory === 'Semua'
                ? 'bg-slate-900 text-white shadow-xs'
                : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
            }`}
          >
            Semua Kategori
          </button>
          {allCategoryNames.map(cat => {
            const isSelected = selectedCategory === cat;
            const style = getCategoryBadgeStyle(cat);
            const CatIcon = style.icon;

            return (
              <button
                key={cat}
                type="button"
                onClick={() => setSelectedCategory(cat)}
                className={`px-3 py-1.5 rounded-xl font-semibold whitespace-nowrap transition text-xs flex items-center gap-1.5 border ${
                  isSelected
                    ? `${style.bg} font-bold ring-2 ring-blue-400/50 shadow-xs`
                    : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                }`}
              >
                <CatIcon className="w-3.5 h-3.5" />
                <span>{cat}</span>
              </button>
            );
          })}

          {isAdmin && (
            <button
              type="button"
              onClick={() => setShowCategoryModal(true)}
              className="px-2.5 py-1.5 rounded-xl text-amber-700 bg-amber-50 hover:bg-amber-100 border border-amber-200 font-bold whitespace-nowrap transition text-xs flex items-center gap-1"
              title="Atur Daftar Kategori Kegiatan"
            >
              <Settings className="w-3 h-3 text-amber-600" />
              <span>+ Atur Kategori</span>
            </button>
          )}
        </div>

        {/* Quick Result Indicator & Sorting */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pt-2 border-t border-slate-100 text-xs">
          <div className="flex items-center gap-2">
            <span className="font-bold text-slate-700">
              Ditemukan: <strong className="text-blue-600">{filteredReports.length}</strong> kegiatan
            </span>
            {searchTerm && (
              <span className="text-[11px] text-slate-500 bg-slate-100 px-2 py-0.5 rounded-md">
                Kata kunci: "{searchTerm}"
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-1.5">
              <ArrowUpDown className="w-3.5 h-3.5 text-slate-400" />
              <span className="text-slate-500 text-[11px]">Urutkan:</span>
              <select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as any)}
                className="bg-slate-50 border border-slate-200 rounded-lg px-2 py-1 text-xs font-semibold text-slate-700 outline-none"
              >
                <option value="newest">Tanggal Terbaru ↓</option>
                <option value="oldest">Tanggal Terlama ↑</option>
                <option value="duration">Durasi Terlama</option>
              </select>
            </div>

            <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-xl">
              <button
                onClick={() => setViewGroupBy('date')}
                className={`px-2 py-0.5 rounded-lg text-[11px] font-bold transition ${
                  viewGroupBy === 'date' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-500'
                }`}
                title="Kelompokkan per Tanggal"
              >
                Per Tanggal
              </button>
              <button
                onClick={() => setViewGroupBy('flat')}
                className={`px-2 py-0.5 rounded-lg text-[11px] font-bold transition ${
                  viewGroupBy === 'flat' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-500'
                }`}
                title="Daftar Kartu Sederhana"
              >
                Daftar
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Modal Dialog Form Tambah Kegiatan Harian Baru (Pop-up langsung tanpa perlu scroll) */}
      {showForm && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4 overflow-y-auto animate-in fade-in"
          onClick={(e) => {
            if (e.target === e.currentTarget) setShowForm(false);
          }}
        >
          <div className="w-full max-w-xl bg-white border border-slate-200 rounded-3xl p-6 text-slate-800 flex flex-col gap-4 shadow-2xl animate-in zoom-in-95 max-h-[92vh] overflow-y-auto my-auto">
            <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2 min-w-0 flex-1">
                <div className="p-2 bg-blue-100 text-blue-700 rounded-xl shrink-0">
                  <Plus className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <h3 className="font-bold text-base text-slate-900">Catat Jurnal Kegiatan Harian</h3>
                  <p className="text-xs text-slate-500">
                    Pelapor: <strong className="text-slate-800">{currentUser.nama}</strong> ({currentUser.jabatan} • {currentUser.role?.toUpperCase()})
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowForm(false)}
                className="p-1.5 text-slate-400 hover:text-slate-600 rounded-full hover:bg-slate-100 shrink-0"
                title="Tutup Form"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

          <form onSubmit={handleSubmit} className="flex flex-col gap-4 text-xs">
            {formError && (
              <div className="p-3 bg-rose-50 border border-rose-200 text-rose-800 rounded-2xl flex items-center gap-2 text-xs animate-in fade-in">
                <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
                <span className="font-semibold">{formError}</span>
              </div>
            )}

            {/* Quick 1-Tap Template Presets Bar */}
            <div className="bg-gradient-to-r from-blue-50/90 via-indigo-50/70 to-blue-50/90 border border-blue-200/80 rounded-2xl p-3.5 flex flex-col gap-2 shadow-2xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 text-xs font-bold text-slate-800">
                  <Sparkles className="w-4 h-4 text-amber-500 shrink-0" />
                  <span>Pilihan Cepat Kegiatan (1-Klik Isi Form Otomatis):</span>
                </div>
                <span className="text-[10px] text-blue-600 font-semibold hidden sm:inline">
                  Klik untuk otomatis mengisi judul, jadwal, dan uraian
                </span>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {activityPresets.map((preset, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => handleApplyPresetToForm(preset, false)}
                    className="px-2.5 py-1.5 rounded-xl bg-white hover:bg-blue-600 hover:text-white border border-blue-200/70 text-slate-700 text-[11px] font-semibold flex items-center gap-1.5 transition active:scale-95 shadow-2xs"
                    title={preset.deskripsi}
                  >
                    <span>{preset.icon}</span>
                    <span>{preset.label}</span>
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="text-slate-700 font-bold block mb-1">Tanggal Pelaksanaan:</label>
                <input
                  type="date"
                  required
                  value={tanggal}
                  onChange={(e) => setTanggal(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-200 focus:bg-white focus:border-blue-500 rounded-2xl p-3 text-slate-800 outline-none font-mono font-bold"
                />
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-slate-700 font-bold">Kategori Kegiatan:</label>
                  <span className={`text-[10px] font-bold px-2 py-0.5 rounded-md ${
                    currentUser.role === 'guru'
                      ? 'bg-emerald-100 text-emerald-800'
                      : currentUser.role === 'tu'
                      ? 'bg-sky-100 text-sky-800'
                      : 'bg-slate-100 text-slate-700'
                  }`}>
                    {currentUser.role === 'guru' ? 'Dewan Guru' : currentUser.role === 'tu' ? 'Tenaga TU' : 'Umum'}
                  </span>
                </div>
                <select
                  value={jenisKegiatan}
                  onChange={(e) => {
                    setJenisKegiatan(e.target.value);
                    setFormError(null);
                  }}
                  className="w-full bg-slate-50 border border-slate-200 focus:bg-white focus:border-blue-500 rounded-2xl p-3 text-slate-800 font-bold outline-none"
                >
                  {availableCategoryOptions.map(opt => (
                    <option key={opt} value={opt}>{opt}</option>
                  ))}
                  {!availableCategoryOptions.includes(jenisKegiatan) && (
                    <option value={jenisKegiatan}>{jenisKegiatan}</option>
                  )}
                </select>
              </div>
            </div>

            {/* Dynamic Camera Rule Notice based on Category Setting */}
            {isCreatePhotoMandatory ? (
              <div className="p-3 bg-amber-50 border border-amber-300 rounded-2xl text-amber-900 flex items-center gap-2 text-xs animate-in fade-in">
                <Camera className="w-4 h-4 text-amber-600 shrink-0" />
                <div>
                  <strong className="block text-[11px] uppercase tracking-wide">Wajib Dokumentasi Kamera Langsung:</strong>
                  <span className="text-[11px]">
                    Kategori <strong>{jenisKegiatan}</strong> mewajibkan foto dari kamera langsung (otomatis dikompres ~16 KB agar penyimpanan aman 1 tahun).
                  </span>
                </div>
              </div>
            ) : (
              <div className="p-3 bg-slate-50 border border-slate-200 rounded-2xl text-slate-700 flex items-center gap-2 text-xs animate-in fade-in">
                <Camera className="w-4 h-4 text-emerald-600 shrink-0" />
                <div>
                  <strong className="block text-[11px] uppercase tracking-wide text-slate-800">Foto Dokumentasi Opsional (Fleksibel):</strong>
                  <span className="text-[11px]">
                    Untuk kategori <strong>{jenisKegiatan}</strong>, lampiran foto bersifat opsional sesuai aturan Operator. Anda tetap bisa melampirkan foto kamera jika diperlukan.
                  </span>
                </div>
              </div>
            )}

            <div>
              <label className="text-slate-700 font-bold block mb-1">Judul / Pokok Kegiatan:</label>
              <input
                type="text"
                required
                placeholder="Contoh: KBM Matematika Persamaan Garis / Pengelolaan Berkas Arsip TU..."
                value={judul}
                onChange={(e) => setJudul(e.target.value)}
                className="w-full bg-slate-50 border border-slate-200 focus:bg-white focus:border-blue-500 rounded-2xl p-3 text-slate-800 font-semibold outline-none"
              />
            </div>

            {/* Jadwal, Waktu & Lokasi Kegiatan with Quick Presets */}
            <div className="bg-slate-50/70 border border-slate-200 rounded-2xl p-3.5 flex flex-col gap-2.5">
              <div className="flex items-center justify-between flex-wrap gap-2">
                <label className="text-slate-800 font-bold text-xs flex items-center gap-1.5">
                  <Clock className="w-4 h-4 text-blue-600" />
                  Jadwal Waktu & Tempat Kegiatan:
                </label>
                <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-blue-100 text-blue-800 border border-blue-200 flex items-center gap-1">
                  Durasi: {formatDurationDisplay(calculateDurationHours(waktuMulai, waktuSelesai))}
                </span>
              </div>

              {/* Quick Schedule Buttons */}
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[10px] text-slate-500 font-bold uppercase tracking-wider">Jadwal Cepat:</span>
                <button
                  type="button"
                  onClick={() => handleApplySchedulePreset('07:30', '09:30', false)}
                  className="px-2.5 py-1 rounded-xl bg-white hover:bg-blue-50 hover:text-blue-700 hover:border-blue-300 border border-slate-200 text-slate-700 text-[11px] font-semibold transition active:scale-95 shadow-2xs"
                >
                  🌅 Pagi 1 (07:30 - 09:30)
                </button>
                <button
                  type="button"
                  onClick={() => handleApplySchedulePreset('09:45', '11:45', false)}
                  className="px-2.5 py-1 rounded-xl bg-white hover:bg-blue-50 hover:text-blue-700 hover:border-blue-300 border border-slate-200 text-slate-700 text-[11px] font-semibold transition active:scale-95 shadow-2xs"
                >
                  ☀️ Pagi 2 (09:45 - 11:45)
                </button>
                <button
                  type="button"
                  onClick={() => handleApplySchedulePreset('13:00', '15:00', false)}
                  className="px-2.5 py-1 rounded-xl bg-white hover:bg-blue-50 hover:text-blue-700 hover:border-blue-300 border border-slate-200 text-slate-700 text-[11px] font-semibold transition active:scale-95 shadow-2xs"
                >
                  🌤️ Siang (13:00 - 15:00)
                </button>
                <button
                  type="button"
                  onClick={() => handleApplyCurrentTimePlusTwoHours(false)}
                  className="px-2.5 py-1 rounded-xl bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-300 text-[11px] font-bold transition active:scale-95 shadow-2xs"
                >
                  ⚡ Jam Sekarang (+2 Jam)
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="text-[11px] text-slate-600 font-bold block mb-1">Waktu Mulai:</label>
                  <input
                    type="time"
                    required
                    value={waktuMulai}
                    onChange={(e) => setWaktuMulai(e.target.value)}
                    className="w-full bg-white border border-slate-200 focus:border-blue-500 rounded-xl p-2.5 font-mono text-slate-800 outline-none text-xs"
                  />
                </div>

                <div>
                  <label className="text-[11px] text-slate-600 font-bold block mb-1">Waktu Selesai:</label>
                  <input
                    type="time"
                    required
                    value={waktuSelesai}
                    onChange={(e) => setWaktuSelesai(e.target.value)}
                    className="w-full bg-white border border-slate-200 focus:border-blue-500 rounded-xl p-2.5 font-mono text-slate-800 outline-none text-xs"
                  />
                </div>

                <div>
                  <label className="text-[11px] text-slate-600 font-bold block mb-1">Tempat / Ruang Kegiatan:</label>
                  <input
                    type="text"
                    required
                    placeholder="Ruang Kelas VIII-A / Ruang TU / Lapangan..."
                    value={tempat}
                    onChange={(e) => setTempat(e.target.value)}
                    className="w-full bg-white border border-slate-200 focus:border-blue-500 rounded-xl p-2.5 text-slate-800 outline-none text-xs"
                  />
                </div>
              </div>
            </div>

            <div>
              <label className="text-slate-700 font-bold block mb-1">Deskripsi / Uraian Kegiatan:</label>
              <textarea
                required
                rows={3}
                placeholder="Jelaskan secara rinci proses dan tahapan kegiatan yang dilaksanakan..."
                value={deskripsi}
                onChange={(e) => setDeskripsi(e.target.value)}
                className="w-full bg-slate-50 border border-slate-200 focus:bg-white focus:border-blue-500 rounded-2xl p-3 text-slate-800 outline-none leading-relaxed"
              ></textarea>
            </div>

            {/* Live Camera Documentation (Mandatory or Optional per Category Setting) */}
            <div className={`p-4 rounded-2xl border transition ${
              attachment
                ? 'bg-emerald-50/50 border-emerald-300 ring-1 ring-emerald-300/40'
                : isCreatePhotoMandatory
                ? 'bg-amber-50/70 border-amber-300 ring-1 ring-amber-400/40'
                : 'bg-slate-50/80 border-slate-200'
            }`}>
              <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                <label className="text-slate-800 font-bold flex items-center gap-1.5 flex-wrap">
                  <Camera className="w-4 h-4 text-blue-600" />
                  Foto Dokumentasi Kegiatan:
                  {isCreatePhotoMandatory ? (
                    <span className="text-rose-700 font-black text-[10px] bg-rose-50 px-2 py-0.5 rounded-md border border-rose-200">
                      *Wajib Kamera Langsung
                    </span>
                  ) : (
                    <span className="text-emerald-700 font-bold text-[10px] bg-emerald-50 px-2 py-0.5 rounded-md border border-emerald-200">
                      Opsional (Fleksibel)
                    </span>
                  )}
                </label>
                {attachment && (
                  <button
                    type="button"
                    onClick={() => {
                      setAttachment(null);
                      setAttachmentCompressionInfo(null);
                    }}
                    className="text-[11px] text-rose-600 hover:text-rose-800 font-bold hover:underline"
                  >
                    Hapus Foto
                  </button>
                )}
              </div>

              {attachment ? (
                <div className="flex flex-col gap-3">
                  <div className="flex items-center gap-3 bg-white p-3 rounded-2xl border border-slate-200">
                    <img
                      src={attachment}
                      alt="Foto Dokumentasi"
                      className="w-20 h-20 object-cover rounded-xl border border-slate-300 shadow-xs cursor-pointer hover:opacity-90 shrink-0"
                      onClick={() => setPreviewImage({ url: attachment, title: judul || 'Foto Dokumentasi Kegiatan' })}
                    />
                    <div className="text-xs text-slate-600 flex flex-col gap-1.5 flex-1 min-w-0">
                      <span className="font-bold text-emerald-600 flex items-center gap-1">
                        <CheckCircle2 className="w-4 h-4" /> Foto kamera langsung terlampir & terkompresi
                      </span>
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setPreviewImage({ url: attachment, title: judul || 'Foto Dokumentasi' })}
                          className="text-blue-600 font-bold hover:underline text-[11px]"
                        >
                          Buka Pratinjau Penuh
                        </button>
                        <span className="text-slate-300">|</span>
                        <button
                          type="button"
                          onClick={() => setCameraTarget('create')}
                          className="text-slate-700 hover:text-blue-600 font-semibold text-[11px]"
                        >
                          📸 Foto Ulang Kamera Langsung
                        </button>
                      </div>
                    </div>
                  </div>

                  {attachmentCompressionInfo && (
                    <div className="bg-slate-50 border border-slate-200/90 rounded-2xl p-3 flex flex-col gap-2 text-xs">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5 font-bold text-slate-800">
                          <Zap className="w-4 h-4 text-amber-500 shrink-0" />
                          <span>Kompresi Hemat Kuota:</span>
                        </div>
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-emerald-100 text-emerald-800 border border-emerald-200">
                          ✓ Target ~16 KB Tercapai
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center justify-between text-[11px] text-slate-600 bg-white p-2 rounded-xl border border-slate-200 gap-2">
                        <span>
                          Ukuran Awal: <strong className="text-slate-800">{attachmentCompressionInfo.originalSizeFormatted}</strong> ➔ Kompresi:{' '}
                          <strong className="text-emerald-700 font-mono font-bold">{attachmentCompressionInfo.compressedSizeFormatted}</strong>
                        </span>
                        <span className="font-bold text-blue-600 bg-blue-50 px-1.5 py-0.5 rounded border border-blue-200">
                          Hemat {attachmentCompressionInfo.savedPercent}% ({attachmentCompressionInfo.width}×{attachmentCompressionInfo.height}px)
                        </span>
                      </div>

                      {attachmentCompressionInfo.qualityCheck.warning ? (
                        <div className="p-2 bg-amber-50 border border-amber-200 rounded-xl text-[11px] text-amber-900 flex items-start gap-1.5">
                          <AlertTriangle className="w-3.5 h-3.5 text-amber-600 shrink-0 mt-0.5" />
                          <div>
                            <span className="font-bold">{attachmentCompressionInfo.qualityCheck.warning}</span>
                            <p className="text-[10px] text-amber-800 mt-0.5 leading-tight">{attachmentCompressionInfo.qualityCheck.recommendation}</p>
                          </div>
                        </div>
                      ) : (
                        <div className="text-[11px] text-emerald-700 font-medium flex items-center gap-1.5 bg-emerald-50/60 p-1.5 rounded-lg border border-emerald-100">
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                          <span>Kualitas foto optimal & hemat kuota untuk penyimpanan 1 tahun.</span>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setCameraTarget('create')}
                  className="w-full flex items-center justify-center gap-3 p-4 bg-blue-600 hover:bg-blue-700 active:scale-[0.99] text-white rounded-xl font-bold shadow-xs transition group"
                >
                  <Camera className="w-5 h-5 shrink-0 group-hover:scale-110 transition-transform" />
                  <div className="text-left">
                    <div className="text-xs font-bold leading-tight">
                      {isCreatePhotoMandatory
                        ? 'Ambil Foto Kamera Langsung (Wajib)'
                        : 'Ambil Foto Kamera Langsung (Opsional)'}
                    </div>
                    <div className="text-[10px] text-blue-100 font-normal">
                      Unggah galeri dinonaktifkan · Otomatis dikompres ~16 KB WebP
                    </div>
                  </div>
                </button>
              )}
            </div>

            <div className="flex flex-wrap justify-end gap-2.5 pt-3 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setShowForm(false)}
                className="py-2.5 px-4 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-2xl font-bold transition"
              >
                Batal
              </button>
              <button
                type="submit"
                className="py-2.5 px-5 bg-blue-600 hover:bg-blue-700 text-white rounded-2xl font-bold shadow-md shadow-blue-200 flex items-center gap-1.5 transition"
              >
                <Check className="w-4 h-4" />
                Simpan Laporan Jurnal
              </button>
            </div>
          </form>
        </div>
      </div>
      )}

      {/* Main Journal Cards List (Clean, Grouped, Structured) */}
      <div className="flex flex-col gap-4">
        {filteredReports.length === 0 ? (
          <div className="bg-white border border-slate-200/90 rounded-3xl p-10 text-center flex flex-col items-center justify-center gap-3 shadow-xs">
            <div className="p-4 rounded-full bg-blue-50 text-blue-500">
              <CalendarRangeIcon className="w-8 h-8" />
            </div>
            <h4 className="font-bold text-base text-slate-800">
              Tidak Ada Laporan Kegiatan
            </h4>
            <p className="text-xs text-slate-500 max-w-md">
              Belum ada jurnal kegiatan yang tercatat untuk periode <strong className="text-slate-700">{selectedPeriodLabel}</strong>
              {searchTerm && ` dengan kata kunci "${searchTerm}"`}.
            </p>
            <div className="flex flex-wrap items-center justify-center gap-2 mt-2">
              <button
                onClick={handleResetFilters}
                className="py-2 px-3.5 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs rounded-xl transition"
              >
                Reset Semua Filter
              </button>
              <button
                onClick={() => setShowForm(true)}
                className="py-2 px-3.5 bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs rounded-xl transition flex items-center gap-1.5"
              >
                <Plus className="w-3.5 h-3.5" />
                Catat Kegiatan Sekarang
              </button>
            </div>
          </div>
        ) : viewGroupBy === 'date' ? (
          /* Grouped by Date Timeline */
          <div className="flex flex-col gap-6">
            {groupedReportsByDate.map((group, gIdx) => (
              <div key={`${group.date}-${gIdx}`} className="flex flex-col gap-3">
                {/* Date Group Header */}
                <div className="flex flex-wrap items-center justify-between gap-2 bg-slate-100/90 px-4 py-2.5 rounded-2xl border border-slate-200/80">
                  <div className="flex items-center gap-2">
                    <Calendar className="w-4 h-4 text-blue-600" />
                    <span className="font-bold text-xs text-slate-800">
                      {formatIndonesianDate(group.date)}
                    </span>
                  </div>
                  <div className="flex items-center gap-2 text-[11px] text-slate-500 font-semibold">
                    <span>{group.reports.length} Kegiatan</span>
                    <span>•</span>
                    <span className="text-blue-700 font-mono">{formatDurationDisplay(group.totalHours)}</span>
                  </div>
                </div>

                {/* Cards in this date */}
                <div className="flex flex-col gap-3 pl-1 sm:pl-2">
                  {group.reports.map((rep, rIdx) => (
                    <ActivityCard
                      key={`${rep.id}-${rIdx}`}
                      report={rep}
                      isAdmin={isAdmin}
                      isOwner={isAuthor(rep)}
                      onSelectDetail={() => {
                        setSelectedReport(rep);
                        setVerifyNotes('Laporan kegiatan telah diverifikasi dan disetujui oleh admin.');
                      }}
                      onEdit={() => handleStartEdit(rep)}
                      onDelete={() => onDeleteActivity(rep.id)}
                      onQuickVerify={() => onVerifyActivity && onVerifyActivity(rep.id, 'Diverifikasi langsung oleh admin.')}
                      onPreviewImage={(url, title) => setPreviewImage({ url, title })}
                    />
                  ))}
                </div>
              </div>
            ))}
          </div>
        ) : (
          /* Flat Card List */
          <div className="flex flex-col gap-3">
            {filteredReports.map((rep, idx) => (
              <ActivityCard
                key={`${rep.id}-${idx}`}
                report={rep}
                isAdmin={isAdmin}
                isOwner={isAuthor(rep)}
                onSelectDetail={() => {
                  setSelectedReport(rep);
                  setVerifyNotes('Laporan kegiatan telah diverifikasi dan disetujui oleh admin.');
                }}
                onEdit={() => handleStartEdit(rep)}
                onDelete={() => onDeleteActivity(rep.id)}
                onQuickVerify={() => onVerifyActivity && onVerifyActivity(rep.id, 'Diverifikasi langsung oleh admin.')}
                onPreviewImage={(url, title) => setPreviewImage({ url, title })}
              />
            ))}
          </div>
        )}
      </div>

      {/* Detail Modal */}
      {selectedReport && (isAdmin || isAuthor(selectedReport)) && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4 overflow-y-auto">
          <div className="w-full max-w-lg bg-white border border-slate-200 rounded-3xl p-6 text-slate-800 flex flex-col gap-4 shadow-2xl animate-in fade-in max-h-[90vh] overflow-y-auto my-auto">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <span className="text-[10px] font-bold uppercase tracking-wider text-blue-600 bg-blue-50 px-2 py-0.5 rounded-full border border-blue-200">
                  Detail Jurnal Kegiatan
                </span>
                <h3 className="font-bold text-base text-slate-900 mt-1">
                  {selectedReport.judul}
                </h3>
              </div>
              <button
                onClick={() => setSelectedReport(null)}
                className="p-1.5 text-slate-400 hover:text-slate-700 rounded-full hover:bg-slate-100"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex flex-col gap-3 text-xs">
              <div className="flex items-center justify-between flex-wrap gap-2">
                <span className={`text-xs font-bold px-2.5 py-1 rounded-xl border ${getCategoryBadgeStyle(selectedReport.jenis_kegiatan).bg}`}>
                  {selectedReport.jenis_kegiatan}
                </span>
                <span className="font-mono text-slate-500 text-[11px]">
                  📅 {formatIndonesianDate(selectedReport.tanggal)} ({selectedReport.waktu_mulai} - {selectedReport.waktu_selesai})
                </span>
              </div>

              <div className="p-3 bg-slate-50 border border-slate-200 rounded-2xl flex flex-col gap-1">
                <span className="text-[10px] font-bold text-slate-500 uppercase">Pelapor / Pegawai</span>
                <span className="font-bold text-slate-900 text-sm">{selectedReport.user_name}</span>
                <span className="text-[11px] text-slate-500">Peran: {selectedReport.user_role?.toUpperCase()} • SMP Negeri 2 Kuningan</span>
              </div>

              <div>
                <span className="text-[11px] font-bold text-slate-700 block mb-1">Uraian / Deskripsi Kegiatan:</span>
                <p className="text-slate-700 leading-relaxed bg-slate-50 p-3.5 rounded-2xl border border-slate-200">
                  {selectedReport.deskripsi}
                </p>
              </div>

              <div className="bg-slate-50 p-3.5 rounded-2xl border border-slate-200 flex flex-col gap-2 text-slate-700">
                <div className="flex items-start gap-1.5">
                  <strong className="min-w-24 text-slate-600">Tempat:</strong>
                  <span className="font-semibold text-slate-900">{selectedReport.tempat}</span>
                </div>
                <div className="flex items-start gap-1.5">
                  <strong className="min-w-24 text-slate-600">Durasi Waktu:</strong>
                  <span className="font-semibold text-slate-900">
                    {formatDurationDisplay(calculateDurationHours(selectedReport.waktu_mulai, selectedReport.waktu_selesai))} ({selectedReport.waktu_mulai} s.d {selectedReport.waktu_selesai})
                  </span>
                </div>
              </div>

              {selectedReport.attachment && (
                <div className="p-3.5 bg-slate-50 rounded-2xl border border-slate-200 flex flex-col gap-2">
                  <span className="font-bold text-slate-800 text-xs flex items-center gap-1.5">
                    <Camera className="w-4 h-4 text-blue-600" />
                    Dokumentasi / Bukti Foto Kegiatan:
                  </span>
                  {selectedReport.attachment.startsWith('data:image') || selectedReport.attachment.startsWith('http') || selectedReport.attachment.includes('.jpg') || selectedReport.attachment.includes('.png') || selectedReport.attachment.includes('.webp') || selectedReport.attachment.includes('images.unsplash.com') ? (
                    <div className="flex items-center gap-3 bg-white p-2.5 rounded-xl border border-slate-200">
                      <img
                        src={selectedReport.attachment}
                        alt="Dokumentasi Kegiatan"
                        className="w-20 h-20 object-cover rounded-xl border border-slate-300 shadow-xs cursor-pointer hover:opacity-90 shrink-0"
                        onClick={() => setPreviewImage({ url: selectedReport.attachment!, title: selectedReport.judul })}
                      />
                      <div className="flex flex-col gap-1.5 text-xs">
                        <span className="font-bold text-slate-800">Foto Dokumentasi Tersimpan</span>
                        <span className="text-[11px] text-slate-500">Klik untuk membuka gambar beresolusi penuh.</span>
                        <button
                          type="button"
                          onClick={() => setPreviewImage({ url: selectedReport.attachment!, title: selectedReport.judul })}
                          className="py-1 px-3 bg-blue-600 text-white rounded-xl text-[11px] font-bold hover:bg-blue-700 w-fit transition shadow-xs flex items-center gap-1"
                        >
                          <Eye className="w-3.5 h-3.5" /> Lihat Foto Penuh
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="text-[11px] text-blue-600 underline font-mono flex items-center gap-1">
                      <span>📎 {selectedReport.attachment}</span>
                    </div>
                  )}
                </div>
              )}

              {/* Status Section */}
              {selectedReport.status === 'Diverifikasi' ? (
                <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-2xl text-emerald-800 flex items-center gap-2">
                  <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
                  <div>
                    <span className="font-bold block">Status: Telah Diverifikasi Admin / Pimpinan</span>
                    <span className="text-[11px] opacity-80">Laporan sah untuk bahan penilaian SKP bulanan.</span>
                  </div>
                </div>
              ) : isAdmin && onVerifyActivity ? (
                <div className="flex flex-col gap-2 pt-2 border-t border-slate-100">
                  <label className="font-bold text-slate-800">Catatan Verifikasi Admin:</label>
                  <textarea
                    rows={2}
                    value={verifyNotes}
                    onChange={(e) => setVerifyNotes(e.target.value)}
                    className="w-full bg-slate-50 border border-slate-200 rounded-2xl p-2.5 text-slate-800 outline-none focus:bg-white focus:border-blue-500"
                  ></textarea>
                  <button
                    onClick={() => handleVerify(selectedReport.id)}
                    className="w-full py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-2xl shadow-sm transition flex items-center justify-center gap-1.5"
                  >
                    <Check className="w-4 h-4" />
                    Verifikasi Laporan Sekarang
                  </button>
                </div>
              ) : (
                <div className="p-3 bg-amber-50 border border-amber-200 rounded-2xl text-amber-800 flex items-center gap-2">
                  <Clock className="w-5 h-5 text-amber-600 shrink-0" />
                  <div>
                    <span className="font-bold block">Status: Menunggu Verifikasi Admin</span>
                    <span className="text-[11px] opacity-80">Laporan telah terkirim dan menanti peninjauan pimpinan.</span>
                  </div>
                </div>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-100">
              {isAuthor(selectedReport) ? (
                <button
                  onClick={() => handleStartEdit(selectedReport)}
                  className="flex-1 py-2.5 bg-amber-500 hover:bg-amber-600 text-white font-bold rounded-2xl text-xs transition flex items-center justify-center gap-1.5 shadow-xs"
                >
                  <Edit2 className="w-4 h-4" />
                  Edit Laporan Saya
                </button>
              ) : (
                <div className="flex-1 py-2.5 px-3 bg-slate-50 border border-slate-200 rounded-2xl text-[11px] text-slate-500 flex items-center justify-center gap-1.5 select-none">
                  <Lock className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                  <span>Hanya dapat diedit oleh {selectedReport.user_name}</span>
                </div>
              )}
              <button
                onClick={() => setSelectedReport(null)}
                className="flex-1 sm:flex-none px-6 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-800 font-bold rounded-2xl text-xs transition"
              >
                Tutup
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Edit Modal */}
      {editingReport && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4 overflow-y-auto">
          <div className="w-full max-w-xl bg-white border border-slate-200 rounded-3xl p-6 text-slate-800 flex flex-col gap-4 shadow-2xl animate-in zoom-in-95 max-h-[92vh] overflow-y-auto my-auto">
            <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-3">
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-[10px] font-bold uppercase tracking-wider bg-amber-100 text-amber-800 px-2 py-0.5 rounded-full border border-amber-200">
                    Mode Edit Kegiatan
                  </span>
                  <span className="text-[10px] text-slate-400 font-mono">ID: {editingReport.id}</span>
                </div>
                <h3 className="font-bold text-base text-slate-900 mt-1">Edit Jurnal Kegiatan Harian</h3>
                <p className="text-xs text-slate-500">Pelapor: {editingReport.user_name || currentUser.nama}</p>
              </div>
              <button
                onClick={() => setEditingReport(null)}
                className="text-slate-400 hover:text-slate-700 font-bold shrink-0"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveEdit} className="flex flex-col gap-3.5 text-xs">
              {formError && (
                <div className="p-3 bg-rose-50 border border-rose-200 text-rose-800 rounded-2xl flex items-center gap-2 text-xs animate-in fade-in">
                  <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
                  <span className="font-semibold">{formError}</span>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="text-slate-700 font-bold block mb-1">Tanggal Kegiatan:</label>
                  <input
                    type="date"
                    required
                    value={editTanggal}
                    onChange={(e) => setEditTanggal(e.target.value)}
                    className="w-full bg-slate-50 border border-slate-200 focus:bg-white focus:border-blue-500 rounded-2xl p-3 text-slate-800 outline-none font-mono"
                  />
                </div>

                <div>
                  <label className="text-slate-700 font-bold block mb-1">Jenis / Kategori Kegiatan:</label>
                  <select
                    value={editJenisKegiatan}
                    onChange={(e) => {
                      setEditJenisKegiatan(e.target.value);
                      setFormError(null);
                    }}
                    className="w-full bg-slate-50 border border-slate-200 focus:bg-white focus:border-blue-500 rounded-2xl p-3 text-slate-800 outline-none font-bold"
                  >
                    {allCategoryNames.map(opt => (
                      <option key={opt} value={opt}>{opt}</option>
                    ))}
                    {!allCategoryNames.includes(editJenisKegiatan) && (
                      <option value={editJenisKegiatan}>{editJenisKegiatan}</option>
                    )}
                  </select>
                </div>
              </div>

              {/* Dynamic Camera Rule Notice in Edit */}
              {isEditPhotoMandatory ? (
                <div className="p-3 bg-amber-50 border border-amber-300 rounded-2xl text-amber-900 flex items-center gap-2 text-xs animate-in fade-in">
                  <Camera className="w-4 h-4 text-amber-600 shrink-0" />
                  <div>
                    <strong className="block text-[11px] uppercase tracking-wide">Wajib Dokumentasi Kamera Langsung:</strong>
                    <span className="text-[11px]">
                      Kategori <strong>{editJenisKegiatan}</strong> wajib menyertakan foto dokumentasi dari kamera langsung (kompresi hemat ~16 KB).
                    </span>
                  </div>
                </div>
              ) : (
                <div className="p-3 bg-slate-50 border border-slate-200 rounded-2xl text-slate-700 flex items-center gap-2 text-xs animate-in fade-in">
                  <Camera className="w-4 h-4 text-emerald-600 shrink-0" />
                  <div>
                    <strong className="block text-[11px] uppercase tracking-wide text-slate-800">Foto Dokumentasi Opsional (Fleksibel):</strong>
                    <span className="text-[11px]">
                      Kategori <strong>{editJenisKegiatan}</strong> tidak mewajibkan lampiran foto sesuai aturan Operator.
                    </span>
                  </div>
                </div>
              )}

              <div>
                <label className="text-slate-700 font-bold block mb-1">Judul Kegiatan:</label>
                <input
                  type="text"
                  required
                  value={editJudul}
                  onChange={(e) => setEditJudul(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-200 focus:bg-white focus:border-blue-500 rounded-2xl p-3 text-slate-800 outline-none font-semibold"
                />
              </div>

              {/* Quick Schedule & Time for Edit */}
              <div className="bg-slate-50/70 border border-slate-200 rounded-2xl p-3.5 flex flex-col gap-2.5">
                <div className="flex items-center justify-between flex-wrap gap-2">
                  <label className="text-slate-800 font-bold text-xs flex items-center gap-1.5">
                    <Clock className="w-4 h-4 text-blue-600" />
                    Waktu & Tempat Kegiatan:
                  </label>
                  <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-blue-100 text-blue-800 border border-blue-200 flex items-center gap-1">
                    Durasi: {formatDurationDisplay(calculateDurationHours(editWaktuMulai, editWaktuSelesai))}
                  </span>
                </div>

                {/* Quick Schedule Buttons */}
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-[10px] text-slate-500 font-bold uppercase tracking-wider">Jadwal Cepat:</span>
                  <button
                    type="button"
                    onClick={() => handleApplySchedulePreset('07:30', '09:30', true)}
                    className="px-2.5 py-1 rounded-xl bg-white hover:bg-blue-50 hover:text-blue-700 hover:border-blue-300 border border-slate-200 text-slate-700 text-[11px] font-semibold transition active:scale-95 shadow-2xs"
                  >
                    🌅 Pagi 1 (07:30 - 09:30)
                  </button>
                  <button
                    type="button"
                    onClick={() => handleApplySchedulePreset('09:45', '11:45', true)}
                    className="px-2.5 py-1 rounded-xl bg-white hover:bg-blue-50 hover:text-blue-700 hover:border-blue-300 border border-slate-200 text-slate-700 text-[11px] font-semibold transition active:scale-95 shadow-2xs"
                  >
                    ☀️ Pagi 2 (09:45 - 11:45)
                  </button>
                  <button
                    type="button"
                    onClick={() => handleApplySchedulePreset('13:00', '15:00', true)}
                    className="px-2.5 py-1 rounded-xl bg-white hover:bg-blue-50 hover:text-blue-700 hover:border-blue-300 border border-slate-200 text-slate-700 text-[11px] font-semibold transition active:scale-95 shadow-2xs"
                  >
                    🌤️ Siang (13:00 - 15:00)
                  </button>
                  <button
                    type="button"
                    onClick={() => handleApplyCurrentTimePlusTwoHours(true)}
                    className="px-2.5 py-1 rounded-xl bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-300 text-[11px] font-bold transition active:scale-95 shadow-2xs"
                  >
                    ⚡ Jam Sekarang (+2 Jam)
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="text-[11px] text-slate-600 font-bold block mb-1">Waktu Mulai:</label>
                    <input
                      type="time"
                      value={editWaktuMulai}
                      onChange={(e) => setEditWaktuMulai(e.target.value)}
                      className="w-full bg-white border border-slate-200 focus:border-blue-500 rounded-xl p-2.5 font-mono text-slate-800 outline-none text-xs"
                    />
                  </div>
                  <div>
                    <label className="text-[11px] text-slate-600 font-bold block mb-1">Waktu Selesai:</label>
                    <input
                      type="time"
                      value={editWaktuSelesai}
                      onChange={(e) => setEditWaktuSelesai(e.target.value)}
                      className="w-full bg-white border border-slate-200 focus:border-blue-500 rounded-xl p-2.5 font-mono text-slate-800 outline-none text-xs"
                    />
                  </div>
                  <div>
                    <label className="text-[11px] text-slate-600 font-bold block mb-1">Tempat / Lokasi:</label>
                    <input
                      type="text"
                      value={editTempat}
                      onChange={(e) => setEditTempat(e.target.value)}
                      className="w-full bg-white border border-slate-200 focus:border-blue-500 rounded-xl p-2.5 text-slate-800 outline-none text-xs"
                    />
                  </div>
                </div>
              </div>

              <div>
                <label className="text-slate-700 font-bold block mb-1">Deskripsi & Uraian Kegiatan:</label>
                <textarea
                  required
                  rows={3}
                  value={editDeskripsi}
                  onChange={(e) => setEditDeskripsi(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-200 focus:bg-white focus:border-blue-500 rounded-2xl p-3.5 text-slate-800 outline-none"
                ></textarea>
              </div>

              {/* Live Camera Documentation in Edit Modal */}
              <div className={`p-4 rounded-2xl border transition ${
                editAttachment
                  ? 'bg-emerald-50/50 border-emerald-300 ring-1 ring-emerald-300/40'
                  : isEditPhotoMandatory
                  ? 'bg-amber-50/70 border-amber-300 ring-1 ring-amber-400/40'
                  : 'bg-slate-50/80 border-slate-200'
              }`}>
                <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                  <label className="text-slate-800 font-bold flex items-center gap-1.5 flex-wrap">
                    <Camera className="w-4 h-4 text-blue-600" />
                    Foto Dokumentasi Kegiatan:
                    {isEditPhotoMandatory ? (
                      <span className="text-rose-700 font-black text-[10px] bg-rose-50 px-2 py-0.5 rounded-md border border-rose-200">
                        *Wajib Kamera Langsung
                      </span>
                    ) : (
                      <span className="text-emerald-700 font-bold text-[10px] bg-emerald-50 px-2 py-0.5 rounded-md border border-emerald-200">
                        Opsional (Fleksibel)
                      </span>
                    )}
                  </label>
                  {editAttachment && (
                    <button
                      type="button"
                      onClick={() => {
                        setEditAttachment(null);
                        setEditAttachmentCompressionInfo(null);
                      }}
                      className="text-[11px] text-rose-600 hover:text-rose-800 font-bold hover:underline"
                    >
                      Hapus Foto
                    </button>
                  )}
                </div>

                {editAttachment ? (
                  <div className="flex flex-col gap-3">
                    <div className="flex items-center gap-3 bg-white p-3 rounded-2xl border border-slate-200">
                      <img
                        src={editAttachment}
                        alt="Foto Dokumentasi"
                        className="w-20 h-20 object-cover rounded-xl border border-slate-300 shadow-xs cursor-pointer hover:opacity-90 shrink-0"
                        onClick={() => setPreviewImage({ url: editAttachment, title: editJudul || 'Foto Dokumentasi Kegiatan' })}
                      />
                      <div className="text-xs text-slate-600 flex flex-col gap-1.5 flex-1 min-w-0">
                        <span className="font-bold text-emerald-600 flex items-center gap-1">
                          <CheckCircle2 className="w-4 h-4" /> Foto kamera langsung terlampir & terkompresi
                        </span>
                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            onClick={() => setPreviewImage({ url: editAttachment, title: editJudul || 'Foto Dokumentasi' })}
                            className="text-blue-600 font-bold hover:underline text-[11px]"
                          >
                            Buka Pratinjau Penuh
                          </button>
                          <span className="text-slate-300">|</span>
                          <button
                            type="button"
                            onClick={() => setCameraTarget('edit')}
                            className="text-slate-700 hover:text-blue-600 font-semibold text-[11px]"
                          >
                            📸 Foto Ulang Kamera Langsung
                          </button>
                        </div>
                      </div>
                    </div>

                    {editAttachmentCompressionInfo && (
                      <div className="bg-slate-50 border border-slate-200/90 rounded-2xl p-3 flex flex-col gap-2 text-xs">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-1.5 font-bold text-slate-800">
                            <Zap className="w-4 h-4 text-amber-500 shrink-0" />
                            <span>Kompresi Hemat Kuota:</span>
                          </div>
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-emerald-100 text-emerald-800 border border-emerald-200">
                            ✓ Target ~16 KB Tercapai
                          </span>
                        </div>

                        <div className="flex flex-wrap items-center justify-between text-[11px] text-slate-600 bg-white p-2 rounded-xl border border-slate-200 gap-2">
                          <span>
                            Ukuran Awal: <strong className="text-slate-800">{editAttachmentCompressionInfo.originalSizeFormatted}</strong> ➔ Kompresi:{' '}
                            <strong className="text-emerald-700 font-mono font-bold">{editAttachmentCompressionInfo.compressedSizeFormatted}</strong>
                          </span>
                          <span className="font-bold text-blue-600 bg-blue-50 px-1.5 py-0.5 rounded border border-blue-200">
                            Hemat {editAttachmentCompressionInfo.savedPercent}% ({editAttachmentCompressionInfo.width}×{editAttachmentCompressionInfo.height}px)
                          </span>
                        </div>

                        {editAttachmentCompressionInfo.qualityCheck.warning ? (
                          <div className="p-2 bg-amber-50 border border-amber-200 rounded-xl text-[11px] text-amber-900 flex items-start gap-1.5">
                            <AlertTriangle className="w-3.5 h-3.5 text-amber-600 shrink-0 mt-0.5" />
                            <div>
                              <span className="font-bold">{editAttachmentCompressionInfo.qualityCheck.warning}</span>
                              <p className="text-[10px] text-amber-800 mt-0.5 leading-tight">{editAttachmentCompressionInfo.qualityCheck.recommendation}</p>
                            </div>
                          </div>
                        ) : (
                          <div className="text-[11px] text-emerald-700 font-medium flex items-center gap-1.5 bg-emerald-50/60 p-1.5 rounded-lg border border-emerald-100">
                            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                            <span>Kualitas foto optimal & hemat kuota untuk penyimpanan 1 tahun.</span>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setCameraTarget('edit')}
                    className="w-full flex items-center justify-center gap-3 p-4 bg-blue-600 hover:bg-blue-700 active:scale-[0.99] text-white rounded-xl font-bold shadow-xs transition group"
                  >
                    <Camera className="w-5 h-5 shrink-0 group-hover:scale-110 transition-transform" />
                    <div className="text-left">
                      <div className="text-xs font-bold leading-tight">
                        {isEditPhotoMandatory
                          ? 'Ambil Foto Kamera Langsung (Wajib)'
                          : 'Ambil Foto Kamera Langsung (Opsional)'}
                      </div>
                      <div className="text-[10px] text-blue-100 font-normal">
                        Unggah galeri dinonaktifkan · Otomatis dikompres ~16 KB WebP
                      </div>
                    </div>
                  </button>
                )}
              </div>

              {isAdmin && (
                <div>
                  <label className="text-slate-700 font-bold block mb-1">Status Verifikasi:</label>
                  <select
                    value={editStatus}
                    onChange={(e) => setEditStatus(e.target.value as any)}
                    className="w-full bg-slate-50 border border-slate-200 focus:bg-white focus:border-blue-500 rounded-2xl p-3 text-slate-800 outline-none font-bold"
                  >
                    <option value="Terkirim">Menunggu Verifikasi (Terkirim)</option>
                    <option value="Diverifikasi">Sudah Terverifikasi</option>
                    <option value="Draft">Draft</option>
                  </select>
                </div>
              )}

              <div className="flex items-center justify-between gap-2.5 pt-3 border-t border-slate-100 flex-wrap">
                {/* Tombol Hapus saat pengeditan kegiatan */}
                {reportDeleteConfirm ? (
                  <div className="flex items-center gap-1.5 bg-rose-50 border border-rose-200 px-3 py-1.5 rounded-2xl">
                    <span className="text-xs font-bold text-rose-800">Yakin hapus kegiatan ini?</span>
                    <button
                      type="button"
                      onClick={() => {
                        onDeleteActivity(editingReport.id);
                        setEditingReport(null);
                        setReportDeleteConfirm(false);
                        setSuccessMsg(`Laporan kegiatan "${editingReport.judul}" berhasil dihapus.`);
                        setTimeout(() => setSuccessMsg(null), 3500);
                      }}
                      className="py-1 px-3 bg-rose-600 hover:bg-rose-700 text-white rounded-xl text-xs font-bold transition shadow-2xs"
                    >
                      Ya, Hapus
                    </button>
                    <button
                      type="button"
                      onClick={() => setReportDeleteConfirm(false)}
                      className="py-1 px-2.5 bg-slate-200 hover:bg-slate-300 text-slate-700 rounded-xl text-xs font-bold transition"
                    >
                      Batal
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setReportDeleteConfirm(true)}
                    className="py-2.5 px-3.5 bg-rose-50 hover:bg-rose-100 text-rose-600 border border-rose-200 rounded-2xl font-bold transition flex items-center gap-1.5 text-xs"
                    title="Hapus Laporan Kegiatan Ini"
                  >
                    <Trash2 className="w-4 h-4 text-rose-600" />
                    <span>Hapus Kegiatan</span>
                  </button>
                )}

                <div className="flex items-center gap-2.5 ml-auto">
                  <button
                    type="button"
                    onClick={() => {
                      setEditingReport(null);
                      setReportDeleteConfirm(false);
                    }}
                    className="py-2.5 px-4 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-2xl font-bold transition"
                  >
                    Batal
                  </button>
                  <button
                    type="submit"
                    className="py-2.5 px-5 bg-amber-500 hover:bg-amber-600 text-white rounded-2xl font-bold shadow-md shadow-amber-200 flex items-center gap-1.5 transition"
                  >
                    <Check className="w-4 h-4" />
                    Simpan Perubahan Kegiatan
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Printable Official Monthly Recap Modal */}
      {showPrintModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/70 backdrop-blur-xs p-4 overflow-y-auto">
          <div className="w-full max-w-4xl bg-white rounded-3xl p-6 text-slate-900 shadow-2xl flex flex-col gap-4 max-h-[95vh] overflow-y-auto my-auto">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-3 print:hidden">
              <div className="flex items-center gap-2 min-w-0 flex-1">
                <Printer className="w-5 h-5 text-blue-600 shrink-0" />
                <h3 className="font-bold text-base text-slate-900">
                  Cetak Rekap Jurnal Kegiatan Bulanan
                </h3>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    const tableRows = filteredReports
                      .map((r, i) => {
                        const dur = formatDurationDisplay(calculateDurationHours(r.waktu_mulai, r.waktu_selesai));
                        return `
                          <tr>
                            <td style="text-align:center;">${i + 1}</td>
                            <td style="white-space:nowrap;">${escapeHtml(r.tanggal)}</td>
                            <td style="white-space:nowrap;">${escapeHtml(r.waktu_mulai)} - ${escapeHtml(r.waktu_selesai)}<br /><span style="font-size:8.5pt;color:#555;">(${escapeHtml(dur)})</span></td>
                            <td><strong>${escapeHtml(r.jenis_kegiatan)}</strong></td>
                            <td><strong>${escapeHtml(r.judul)}</strong><br /><span style="color:#444;">${escapeHtml(r.deskripsi)}</span></td>
                            <td>${escapeHtml(r.tempat || '-')}</td>
                            <td>${escapeHtml(r.user_name)}</td>
                            <td style="text-align:center;">${escapeHtml(r.status)}</td>
                          </tr>
                        `;
                      })
                      .join('');
                    const contentHtml = `
                      ${
                        effectiveScope === 'my'
                          ? `<p style="margin:0 0 10px 0;font-size:10pt;">Nama Pegawai: <strong>${escapeHtml(currentUser.nama)}</strong> (${escapeHtml(currentUser.jabatan)} • NIP. ${escapeHtml(currentUser.nip || '-')})</p>`
                          : ''
                      }
                      <table>
                        <thead>
                          <tr>
                            <th style="width:28px;">No</th>
                            <th>Tanggal</th>
                            <th>Waktu</th>
                            <th>Kategori</th>
                            <th>Judul &amp; Uraian Kegiatan</th>
                            <th>Tempat</th>
                            <th>Pelapor</th>
                            <th>Status</th>
                          </tr>
                        </thead>
                        <tbody>
                          ${
                            tableRows ||
                            '<tr><td colspan="8" style="text-align:center;color:#666;">Tidak ada catatan kegiatan pada periode ini.</td></tr>'
                          }
                        </tbody>
                        <tfoot>
                          <tr style="background:#f2f2f2;font-weight:bold;">
                            <td colspan="2" style="text-align:center;">TOTAL</td>
                            <td colspan="6">${filteredReports.length} Kegiatan Tercatat • Akumulasi Waktu: ${escapeHtml(formatDurationDisplay(stats.totalHours))} (${stats.verified} Diverifikasi, ${stats.pending} Menunggu)</td>
                          </tr>
                        </tfoot>
                      </table>
                    `;
                    printOfficialReport(
                      'REKAPITULASI JURNAL KEGIATAN HARIAN PEGAWAI',
                      selectedPeriodLabel,
                      workSettings,
                      contentHtml,
                      currentUser.nama,
                      currentUser.nip || '-',
                      effectiveScope === 'my' ? 'Guru / Pegawai Yang Bersangkutan' : 'Koordinator Administrasi / Admin'
                    );
                  }}
                  className="py-2 px-4 bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs rounded-xl shadow-xs flex items-center gap-1.5 cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5" />
                  Cetak / Simpan PDF
                </button>
                <button
                  type="button"
                  onClick={() => setShowPrintModal(false)}
                  className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            {/* Official Letterhead & Table */}
            <div className="p-4 bg-white border border-slate-200 rounded-2xl text-xs print:border-none print:p-0">
              {/* Kop Sekolah */}
              <div className="text-center border-b-2 border-black pb-3 mb-4">
                <h4 className="font-bold text-sm uppercase tracking-wider text-slate-700">Pemerintah Kabupaten Kuningan • Dinas Pendidikan dan Kebudayaan</h4>
                <h2 className="font-black text-lg uppercase tracking-wide text-black">{workSettings.nama_sekolah}</h2>
                <p className="text-[11px] text-slate-600">{workSettings.alamat_sekolah}</p>
                <p className="text-[10px] text-slate-500 italic mt-0.5">SIP-SPENDAKU • Sistem Informasi Presensi SMPN 2 Kuningan</p>
              </div>

              {/* Title */}
              <div className="text-center mb-4">
                <h3 className="font-bold text-sm uppercase underline">REKAPITULASI JURNAL KEGIATAN HARIAN PEGAWAI</h3>
                <p className="text-xs font-semibold text-slate-700 mt-1">
                  Periode: {selectedPeriodLabel}
                </p>
                {effectiveScope === 'my' && (
                  <p className="text-xs text-slate-600">
                    Nama Pegawai: <strong>{currentUser.nama}</strong> ({currentUser.jabatan} • NIP. {currentUser.nip})
                  </p>
                )}
              </div>

              {/* Table */}
              <div className="overflow-x-auto">
                <table className="w-full border-collapse border border-slate-300 text-[11px]">
                  <thead>
                    <tr className="bg-slate-100 text-slate-800">
                      <th className="border border-slate-300 p-2 text-center w-8">No</th>
                      <th className="border border-slate-300 p-2 text-left w-24">Tanggal</th>
                      <th className="border border-slate-300 p-2 text-left w-24">Waktu</th>
                      <th className="border border-slate-300 p-2 text-left w-28">Kategori</th>
                      <th className="border border-slate-300 p-2 text-left">Judul & Uraian Kegiatan</th>
                      <th className="border border-slate-300 p-2 text-left w-28">Tempat</th>
                      <th className="border border-slate-300 p-2 text-left w-32">Pelapor</th>
                      <th className="border border-slate-300 p-2 text-center w-24">Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredReports.map((r, i) => (
                      <tr key={`${r.id}-${i}`} className="hover:bg-slate-50">
                        <td className="border border-slate-300 p-2 text-center font-mono">{i + 1}</td>
                        <td className="border border-slate-300 p-2 font-mono whitespace-nowrap">{r.tanggal}</td>
                        <td className="border border-slate-300 p-2 font-mono whitespace-nowrap">
                          {r.waktu_mulai} - {r.waktu_selesai}
                          <span className="block text-[10px] text-slate-500">
                            ({formatDurationDisplay(calculateDurationHours(r.waktu_mulai, r.waktu_selesai))})
                          </span>
                        </td>
                        <td className="border border-slate-300 p-2 font-semibold">{r.jenis_kegiatan}</td>
                        <td className="border border-slate-300 p-2">
                          <strong className="block text-slate-900">{r.judul}</strong>
                          <span className="text-slate-600 leading-tight block mt-0.5">{r.deskripsi}</span>
                        </td>
                        <td className="border border-slate-300 p-2">{r.tempat}</td>
                        <td className="border border-slate-300 p-2">{r.user_name}</td>
                        <td className="border border-slate-300 p-2 text-center">
                          <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                            r.status === 'Diverifikasi' ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'
                          }`}>
                            {r.status}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot>
                    <tr className="bg-slate-100 font-bold">
                      <td colSpan={2} className="border border-slate-300 p-2 text-center">TOTAL</td>
                      <td colSpan={6} className="border border-slate-300 p-2">
                        {filteredReports.length} Kegiatan Tercatat • Akumulasi Waktu: {formatDurationDisplay(stats.totalHours)} ({stats.verified} Diverifikasi, {stats.pending} Menunggu)
                      </td>
                    </tr>
                  </tfoot>
                </table>
              </div>

              {/* Signatures */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 sm:gap-8 mt-8 text-center text-xs print:grid-cols-2">
                <div>
                  <p>Mengetahui,</p>
                  <p className="font-semibold text-slate-700">Kepala {workSettings.nama_sekolah}</p>
                  <div className="h-16"></div>
                  <p className="font-bold underline uppercase">{workSettings.nama_kepala_sekolah}</p>
                  <p className="text-slate-600">NIP. {workSettings.nip_kepala_sekolah}</p>
                </div>
                <div>
                  <p>Kuningan, {new Date().toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' })}</p>
                  <p className="font-semibold text-slate-700">
                    {effectiveScope === 'my' ? 'Guru / Pegawai Yang Bersangkutan' : 'Koordinator Administrasi / Admin'}
                  </p>
                  <div className="h-16"></div>
                  <p className="font-bold underline uppercase">{currentUser.nama}</p>
                  <p className="text-slate-600">NIP. {currentUser.nip}</p>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Category Management Modal (Admin Only) */}
      {showCategoryModal && isAdmin && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4 overflow-y-auto animate-in fade-in">
          <div className="w-full max-w-2xl bg-white border border-slate-200 rounded-3xl p-6 text-slate-800 flex flex-col gap-5 shadow-2xl max-h-[92vh] overflow-y-auto my-auto">
            {/* Modal Header */}
            <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2.5 min-w-0 flex-1">
                <div className="p-2.5 bg-amber-100 text-amber-800 rounded-2xl shrink-0">
                  <Settings className="w-5 h-5 text-amber-700" />
                </div>
                <div className="min-w-0">
                  <h3 className="font-bold text-base text-slate-900">
                    Kelola Kategori Kegiatan (Admin)
                  </h3>
                  <p className="text-xs text-slate-500">
                    Tambah, ubah, atau atur kewajiban foto dokumentasi pada setiap jenis kegiatan.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setShowCategoryModal(false);
                  setEditingCatId(null);
                  setFormError(null);
                }}
                className="p-1.5 text-slate-400 hover:text-slate-700 rounded-full hover:bg-slate-100 transition shrink-0"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {formError && (
              <div className="p-3 bg-rose-50 border border-rose-200 text-rose-800 text-xs rounded-2xl flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
                <span className="font-semibold">{formError}</span>
              </div>
            )}

            {/* Form Tambah Kategori Baru */}
            <form onSubmit={handleAddCategory} className="bg-slate-50 border border-slate-200 rounded-2xl p-4 flex flex-col gap-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h4 className="font-bold text-xs text-slate-800 flex items-center gap-1.5">
                  <PlusCircle className="w-4 h-4 text-blue-600" />
                  Tambah Kategori Kegiatan Baru
                </h4>
                <span className="text-[10px] text-slate-500">Admin Sekolah</span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
                <div className="sm:col-span-6">
                  <label className="text-[11px] font-bold text-slate-700 block mb-1">Nama Kategori:</label>
                  <input
                    type="text"
                    required
                    placeholder="Contoh: Bimbingan Olimpiade / KBM Praktikum..."
                    value={newCatName}
                    onChange={(e) => {
                      setNewCatName(e.target.value);
                      if (formError) setFormError(null);
                    }}
                    className="w-full bg-white border border-slate-300 focus:border-blue-500 rounded-xl p-2.5 text-xs text-slate-800 outline-none font-semibold"
                  />
                </div>

                <div className="sm:col-span-6">
                  <label className="text-[11px] font-bold text-slate-700 block mb-1">Sasaran Peran Pegawai:</label>
                  <select
                    value={newCatRole}
                    onChange={(e) => setNewCatRole(e.target.value as any)}
                    className="w-full bg-white border border-slate-300 focus:border-blue-500 rounded-xl p-2.5 text-xs text-slate-800 outline-none font-semibold"
                  >
                    <option value="semua">Semua Pegawai (Guru &amp; TU)</option>
                    <option value="guru">Khusus Guru</option>
                    <option value="tu">Khusus Tenaga Administrasi (TU)</option>
                  </select>
                </div>

                <div className="sm:col-span-12">
                  <label className="text-[11px] font-bold text-slate-700 block mb-1">Keterangan / Deskripsi Singkat (Opsional):</label>
                  <input
                    type="text"
                    placeholder="Penjelasan ringkas mengenai lingkup kegiatan..."
                    value={newCatDesc}
                    onChange={(e) => setNewCatDesc(e.target.value)}
                    className="w-full bg-white border border-slate-300 focus:border-blue-500 rounded-xl p-2 text-xs text-slate-800 outline-none"
                  />
                </div>

                <div className="sm:col-span-12 flex items-center justify-between pt-1 flex-wrap gap-2">
                  <label className="flex items-center gap-2 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={newCatMandatory}
                      onChange={(e) => setNewCatMandatory(e.target.checked)}
                      className="w-4 h-4 rounded text-blue-600 focus:ring-blue-500"
                    />
                    <div className="flex items-center gap-1.5 text-xs font-bold text-slate-800">
                      <Camera className="w-3.5 h-3.5 text-amber-600" />
                      <span>Wajibkan Lampiran Foto Dokumentasi</span>
                      <span className="text-[10px] text-slate-500 font-normal">(Pegawai tidak bisa simpan tanpa foto)</span>
                    </div>
                  </label>

                  <button
                    type="submit"
                    className="py-2 px-4 bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs rounded-xl shadow-xs transition flex items-center gap-1.5"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Simpan Kategori Baru
                  </button>
                </div>
              </div>
            </form>

            {/* Daftar Kategori Yang Tersedia */}
            <div className="flex flex-col gap-3">
              <div className="flex items-center justify-between flex-wrap gap-2">
                <div className="flex items-center gap-1.5">
                  <h4 className="font-bold text-xs text-slate-800">
                    Daftar Kategori Terdaftar ({categories.length})
                  </h4>
                  <span className="text-[10px] text-slate-400">• Klik ikon kamera untuk ubah status wajib foto</span>
                </div>

                {/* Filter tab */}
                <div className="flex items-center gap-1 bg-slate-100 p-0.5 rounded-xl text-[11px]">
                  <button
                    type="button"
                    onClick={() => setCatRoleTab('semua')}
                    className={`px-2.5 py-1 rounded-lg font-bold transition ${
                      catRoleTab === 'semua' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-500'
                    }`}
                  >
                    Semua ({categories.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setCatRoleTab('guru')}
                    className={`px-2.5 py-1 rounded-lg font-bold transition ${
                      catRoleTab === 'guru' ? 'bg-white text-emerald-800 shadow-xs' : 'text-slate-500'
                    }`}
                  >
                    Guru ({categories.filter(c => c.role_scope === 'guru' || c.role_scope === 'semua').length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setCatRoleTab('tu')}
                    className={`px-2.5 py-1 rounded-lg font-bold transition ${
                      catRoleTab === 'tu' ? 'bg-white text-sky-800 shadow-xs' : 'text-slate-500'
                    }`}
                  >
                    TU ({categories.filter(c => c.role_scope === 'tu' || c.role_scope === 'semua').length})
                  </button>
                </div>
              </div>

              {/* Items List */}
              <div className="flex flex-col gap-2 max-h-72 overflow-y-auto pr-1">
                {categories
                  .filter(c => {
                    if (catRoleTab === 'guru') return c.role_scope === 'guru' || c.role_scope === 'semua';
                    if (catRoleTab === 'tu') return c.role_scope === 'tu' || c.role_scope === 'semua';
                    return true;
                  })
                  .map((catItem) => {
                    const badge = getCategoryBadgeStyle(catItem.nama);
                    const CatIcon = badge.icon;
                    const isEditingThis = editingCatId === catItem.id;

                    if (isEditingThis) {
                      return (
                        <div key={catItem.id} className="p-3 bg-amber-50/80 border border-amber-300 rounded-2xl flex flex-col gap-2.5 animate-in fade-in shadow-xs">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="text-[11px] font-bold text-amber-900">Edit Judul / Kategori Kegiatan</span>
                            <span className="text-[10px] text-slate-400 font-mono">ID: {catItem.id}</span>
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                            <input
                              type="text"
                              value={editCatName}
                              onChange={(e) => setEditCatName(e.target.value)}
                              className="w-full bg-white border border-slate-300 rounded-xl p-2 text-xs font-bold outline-none"
                              placeholder="Nama/Judul Kategori..."
                            />
                            <select
                              value={editCatRole}
                              onChange={(e) => setEditCatRole(e.target.value as any)}
                              className="w-full bg-white border border-slate-300 rounded-xl p-2 text-xs font-semibold outline-none"
                            >
                              <option value="semua">Semua Pegawai</option>
                              <option value="guru">Khusus Guru</option>
                              <option value="tu">Khusus TU</option>
                            </select>
                          </div>

                          <input
                            type="text"
                            value={editCatDesc}
                            onChange={(e) => setEditCatDesc(e.target.value)}
                            placeholder="Deskripsi singkat..."
                            className="w-full bg-white border border-slate-300 rounded-xl p-2 text-xs outline-none"
                          />

                          <div className="flex items-center justify-between flex-wrap gap-2 pt-1">
                            <label className="flex items-center gap-1.5 cursor-pointer text-xs font-bold text-slate-800">
                              <input
                                type="checkbox"
                                checked={editCatMandatory}
                                onChange={(e) => setEditCatMandatory(e.target.checked)}
                                className="w-4 h-4 rounded text-blue-600"
                              />
                              <span className="flex items-center gap-1 text-[11px]">
                                <Camera className="w-3.5 h-3.5 text-amber-600" /> Wajibkan Foto Dokumentasi
                              </span>
                            </label>

                            <div className="flex items-center gap-1.5">
                              {/* Tombol Hapus saat pengeditan kategori */}
                              {catDeleteConfirmId === catItem.id ? (
                                <div className="flex items-center gap-1 bg-rose-100 border border-rose-300 px-2 py-0.5 rounded-lg text-xs">
                                  <span className="text-[10px] font-bold text-rose-800">Yakin hapus?</span>
                                  <button
                                    type="button"
                                    onClick={() => handleDeleteCategory(catItem.id, catItem.nama)}
                                    className="py-0.5 px-2 bg-rose-600 hover:bg-rose-700 text-white rounded text-[10px] font-bold"
                                  >
                                    Ya
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setCatDeleteConfirmId(null)}
                                    className="py-0.5 px-1.5 bg-slate-200 text-slate-700 rounded text-[10px] font-bold"
                                  >
                                    Batal
                                  </button>
                                </div>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => setCatDeleteConfirmId(catItem.id)}
                                  className="py-1 px-2.5 bg-rose-50 hover:bg-rose-100 text-rose-600 border border-rose-200 rounded-xl text-xs font-bold flex items-center gap-1 transition"
                                  title="Hapus Kategori Kegiatan Ini"
                                >
                                  <Trash2 className="w-3.5 h-3.5 text-rose-600" />
                                  <span>Hapus</span>
                                </button>
                              )}

                              <button
                                type="button"
                                onClick={() => {
                                  setEditingCatId(null);
                                  setCatDeleteConfirmId(null);
                                }}
                                className="py-1 px-3 bg-slate-200 hover:bg-slate-300 text-slate-700 rounded-xl text-xs font-bold transition"
                              >
                                Batal
                              </button>
                              <button
                                type="button"
                                onClick={() => handleSaveEditCategory(catItem.id)}
                                className="py-1 px-3 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold transition"
                              >
                                Simpan
                              </button>
                            </div>
                          </div>
                        </div>
                      );
                    }

                    if (catDeleteConfirmId === catItem.id) {
                      return (
                        <div
                          key={catItem.id}
                          className="p-3 bg-rose-50 border border-rose-300 rounded-2xl flex items-center justify-between gap-3 animate-in fade-in"
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
                            <span className="text-xs font-bold text-rose-900 truncate">
                              Hapus kategori "{catItem.nama}"?
                            </span>
                          </div>
                          <div className="flex items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              onClick={() => handleDeleteCategory(catItem.id, catItem.nama)}
                              className="py-1 px-2.5 bg-rose-600 hover:bg-rose-700 text-white rounded-xl text-xs font-bold"
                            >
                              Ya, Hapus
                            </button>
                            <button
                              type="button"
                              onClick={() => setCatDeleteConfirmId(null)}
                              className="py-1 px-2 bg-slate-200 text-slate-700 rounded-xl text-xs font-bold"
                            >
                              Batal
                            </button>
                          </div>
                        </div>
                      );
                    }

                    return (
                      <div
                        key={catItem.id}
                        className="p-3 bg-white border border-slate-200 rounded-2xl flex items-center justify-between gap-3 hover:border-slate-300 transition"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <div className={`p-2 rounded-xl border ${badge.bg}`}>
                            <CatIcon className="w-4 h-4" />
                          </div>
                          <div className="flex flex-col min-w-0">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="font-bold text-xs text-slate-900 truncate">
                                {catItem.nama}
                              </span>
                              <span className={`text-[10px] font-bold px-2 py-0.5 rounded-md ${
                                catItem.role_scope === 'guru'
                                  ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                  : catItem.role_scope === 'tu'
                                  ? 'bg-sky-50 text-sky-700 border border-sky-200'
                                  : 'bg-slate-100 text-slate-700 border border-slate-200'
                              }`}>
                                {catItem.role_scope === 'guru' ? 'Guru' : catItem.role_scope === 'tu' ? 'TU' : 'Semua'}
                              </span>

                              {/* Toggle Wajib Foto Badge */}
                              <button
                                type="button"
                                onClick={() => handleToggleCategoryMandatory(catItem.id)}
                                title="Klik untuk mengubah aturan wajib foto"
                                className={`text-[10px] font-bold px-2 py-0.5 rounded-md border flex items-center gap-1 transition ${
                                  catItem.is_mandatory_photo
                                    ? 'bg-amber-100 text-amber-900 border-amber-300 hover:bg-amber-200'
                                    : 'bg-slate-50 text-slate-500 border-slate-200 hover:bg-slate-100'
                                }`}
                              >
                                <Camera className="w-3 h-3 text-blue-600" />
                                {catItem.is_mandatory_photo ? 'Wajib Foto' : 'Foto Fleksibel'}
                              </button>
                            </div>

                            {catItem.deskripsi && (
                              <span className="text-[11px] text-slate-500 truncate mt-0.5">
                                {catItem.deskripsi}
                              </span>
                            )}
                          </div>
                        </div>

                        {/* Action buttons */}
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => handleStartEditCat(catItem)}
                            className="p-1.5 text-slate-600 hover:text-blue-600 hover:bg-blue-50 rounded-xl transition"
                            title="Edit Kategori"
                          >
                            <Edit2 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setCatDeleteConfirmId(catItem.id)}
                            className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-xl transition"
                            title="Hapus Kategori"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
              </div>
            </div>

            {/* Modal Footer */}
            <div className="flex items-center justify-between border-t border-slate-100 pt-3 flex-wrap gap-2">
              {showCatResetConfirm ? (
                <div className="flex items-center gap-1.5 bg-amber-50 border border-amber-200 px-2.5 py-1 rounded-xl text-xs">
                  <span className="text-[11px] font-bold text-amber-900">Reset ke konfigurasi standar awal?</span>
                  <button
                    type="button"
                    onClick={handleResetToDefaultCategories}
                    className="py-0.5 px-2 bg-amber-600 hover:bg-amber-700 text-white font-bold rounded text-[10px]"
                  >
                    Ya, Reset
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowCatResetConfirm(false)}
                    className="py-0.5 px-1.5 bg-slate-200 text-slate-700 font-bold rounded text-[10px]"
                  >
                    Batal
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setShowCatResetConfirm(true)}
                  className="py-2 px-3 text-[11px] text-slate-500 hover:text-slate-800 font-semibold hover:underline"
                >
                  ↺ Kembalikan ke Kategori Standar
                </button>
              )}

              <button
                type="button"
                onClick={() => {
                  setShowCategoryModal(false);
                  setEditingCatId(null);
                  setCatDeleteConfirmId(null);
                  setShowCatResetConfirm(false);
                }}
                className="py-2 px-5 bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs rounded-xl shadow-xs transition"
              >
                Selesai &amp; Tutup
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Image Fullscreen Preview Modal */}
      {previewImage && (
        <div 
          className="fixed inset-0 z-[70] flex items-center justify-center bg-black/80 backdrop-blur-xs p-4 overflow-y-auto animate-in fade-in"
          onClick={() => setPreviewImage(null)}
        >
          <div 
            className="relative max-w-3xl w-full max-h-[92vh] bg-slate-900 border border-slate-700 rounded-3xl p-5 flex flex-col gap-3 shadow-2xl my-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-2 border-b border-slate-700 pb-3">
              <div className="flex items-center gap-2 min-w-0 flex-1">
                <Camera className="w-5 h-5 text-blue-400 shrink-0" />
                <h4 className="text-white font-bold text-sm truncate">
                  {previewImage.title}
                </h4>
              </div>
              <button
                type="button"
                onClick={() => setPreviewImage(null)}
                className="p-1.5 text-slate-400 hover:text-white rounded-full hover:bg-slate-800 transition shrink-0"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="flex-1 flex items-center justify-center overflow-hidden rounded-2xl bg-black/60 p-2 max-h-[68vh]">
              <img
                src={previewImage.url}
                alt={previewImage.title}
                className="max-w-full max-h-[66vh] object-contain rounded-xl shadow-lg"
              />
            </div>
            <div className="flex flex-wrap justify-between items-center gap-2 text-xs text-slate-400 pt-1">
              <span>Dokumentasi Resmi SMP Negeri 2 Kuningan</span>
              <button
                type="button"
                onClick={() => setPreviewImage(null)}
                className="py-1.5 px-4 bg-slate-800 hover:bg-slate-700 text-white font-bold rounded-xl transition"
              >
                Tutup
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Mobile Floating Action Button (FAB) for fast 1-tap create on smartphone */}
      {!showForm && (
        <button
          type="button"
          onClick={() => setShowForm(true)}
          className="phone-only-fab fixed bottom-20 right-4 sm:hidden z-40 bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 text-white font-bold px-4 py-3 rounded-full shadow-2xl flex items-center gap-2 active:scale-95 transition-all border border-blue-300 ring-2 ring-blue-500/20"
          title="Catat Kegiatan Baru"
        >
          <div className="p-1 bg-white/20 rounded-full">
            <Plus className="w-4 h-4" />
          </div>
          <span className="text-xs font-bold tracking-wide">Catat Kegiatan</span>
        </button>
      )}

      {/* Live Camera Modal for Activity Documentation (No Gallery Upload) */}
      <CameraModal
        isOpen={cameraTarget !== null}
        onClose={() => setCameraTarget(null)}
        mode="activity"
        title={
          cameraTarget === 'edit'
            ? 'Foto Ulang Dokumentasi Kegiatan'
            : 'Ambil Foto Dokumentasi Kegiatan'
        }
        onCapture={(imgUrl, info) => {
          if (cameraTarget === 'edit') {
            setEditAttachment(imgUrl);
            setEditAttachmentCompressionInfo(info || null);
          } else if (cameraTarget === 'create') {
            setAttachment(imgUrl);
            setAttachmentCompressionInfo(info || null);
          }
          setFormError(null);
        }}
      />
    </div>
  );
};

interface ActivityCardProps {
  report: ActivityReport;
  isAdmin: boolean;
  isOwner: boolean;
  onSelectDetail: () => void;
  onEdit: () => void;
  onDelete: () => void;
  onQuickVerify: () => void;
  onPreviewImage?: (url: string, title: string) => void;
}

const ActivityCard: React.FC<ActivityCardProps> = ({
  report,
  isAdmin,
  isOwner,
  onSelectDetail,
  onEdit,
  onDelete,
  onQuickVerify,
  onPreviewImage
}) => {
  const [isCardDeletingConfirm, setIsCardDeletingConfirm] = useState(false);
  const badge = getCategoryBadgeStyle(report.jenis_kegiatan);
  const CatIcon = badge.icon;
  const durationHours = calculateDurationHours(report.waktu_mulai, report.waktu_selesai);
  const isImageAttachment = report.attachment && (
    report.attachment.startsWith('data:image') ||
    report.attachment.startsWith('http') ||
    report.attachment.includes('.jpg') ||
    report.attachment.includes('.png') ||
    report.attachment.includes('.webp') ||
    report.attachment.includes('images.unsplash.com')
  );

  return (
    <div className={`bg-white border border-slate-200/90 rounded-2xl p-4 sm:p-5 flex flex-col gap-3 shadow-xs hover:border-blue-300 hover:shadow-md transition group border-l-4 ${badge.border}`}>
      {/* Card Header */}
      <div className="flex items-start sm:items-center justify-between gap-2 flex-wrap">
        <div className="flex items-center gap-2 flex-wrap">
          <span className={`text-[11px] font-bold px-2.5 py-0.5 rounded-xl flex items-center gap-1.5 border ${badge.bg}`}>
            <CatIcon className="w-3.5 h-3.5" />
            {report.jenis_kegiatan}
          </span>

          <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${
            report.status === 'Diverifikasi'
              ? 'bg-emerald-100 text-emerald-800 border-emerald-200'
              : 'bg-amber-100 text-amber-800 border-amber-200'
          }`}>
            {report.status === 'Diverifikasi' ? '✓ Diverifikasi' : '⏳ Menunggu Verifikasi'}
          </span>

          <span className="text-[11px] text-slate-500 font-mono bg-slate-50 px-2 py-0.5 rounded-lg border border-slate-100 flex items-center gap-1">
            <Clock className="w-3 h-3 text-slate-400" />
            {report.waktu_mulai} - {report.waktu_selesai} ({formatDurationDisplay(durationHours)})
          </span>
        </div>

        {/* Quick Action Buttons */}
        <div className="flex items-center gap-1.5 ml-auto">
          {isAdmin && report.status !== 'Diverifikasi' && (
            <button
              onClick={onQuickVerify}
              className="py-1 px-2.5 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 rounded-xl text-[11px] font-bold transition flex items-center gap-1 shadow-2xs"
              title="Verifikasi Cepat Laporan"
            >
              <Check className="w-3 h-3 text-emerald-600" />
              <span>Verifikasi</span>
            </button>
          )}

          <button
            onClick={onSelectDetail}
            className="p-1.5 bg-white border border-slate-200 hover:bg-blue-50 text-slate-700 rounded-xl text-xs transition flex items-center gap-1"
            title="Lihat Detail Laporan"
          >
            <Eye className="w-3.5 h-3.5 text-blue-600" />
            <span className="hidden sm:inline text-[11px] font-semibold text-slate-700">Detail</span>
          </button>

          {isOwner && (
            <button
              onClick={onEdit}
              className="p-1.5 bg-white border border-slate-200 hover:bg-amber-50 text-amber-700 rounded-xl text-xs transition flex items-center gap-1 font-semibold"
              title="Edit Laporan Kegiatan Saya"
            >
              <Edit2 className="w-3.5 h-3.5 text-amber-600" />
              <span className="hidden sm:inline text-[11px]">Edit</span>
            </button>
          )}

          {(isAdmin || isOwner) && (
            isCardDeletingConfirm ? (
              <div className="flex items-center gap-1 bg-rose-50 border border-rose-300 px-2 py-0.5 rounded-xl text-xs animate-in fade-in">
                <span className="text-[10px] font-bold text-rose-800">Hapus?</span>
                <button
                  type="button"
                  onClick={() => {
                    setIsCardDeletingConfirm(false);
                    onDelete();
                  }}
                  className="px-2 py-0.5 bg-rose-600 hover:bg-rose-700 text-white rounded-lg text-[10px] font-bold"
                >
                  Ya
                </button>
                <button
                  type="button"
                  onClick={() => setIsCardDeletingConfirm(false)}
                  className="px-1.5 py-0.5 bg-slate-200 text-slate-700 rounded-lg text-[10px] font-bold"
                >
                  Batal
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setIsCardDeletingConfirm(true)}
                className="p-1.5 bg-white border border-slate-200 hover:bg-rose-50 text-rose-600 rounded-xl text-xs transition"
                title="Hapus Laporan Kegiatan"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            )
          )}
        </div>
      </div>

      {/* Title & Body */}
      <div className="cursor-pointer" onClick={onSelectDetail} title="Klik untuk melihat detail lengkap">
        <h4 className="font-black text-sm sm:text-base text-slate-900 group-hover:text-blue-600 transition">
          {report.judul}
        </h4>
        {report.deskripsi && (
          <p className="text-xs text-slate-600 mt-1 line-clamp-2 leading-relaxed">
            {report.deskripsi}
          </p>
        )}
      </div>

      {/* Photo Preview Thumbnail if attached */}
      {isImageAttachment && (
        <div className="flex items-center gap-3 p-2 bg-slate-50/80 rounded-xl border border-slate-100">
          <img
            src={report.attachment!}
            alt="Dokumentasi"
            className="w-14 h-14 object-cover rounded-lg border border-slate-200 cursor-pointer hover:opacity-90 transition shrink-0"
            onClick={(e) => {
              e.stopPropagation();
              onPreviewImage?.(report.attachment!, report.judul);
            }}
          />
          <div className="flex flex-col gap-0.5 text-xs min-w-0 flex-1">
            <span className="font-bold text-slate-700 flex items-center gap-1">
              <Camera className="w-3.5 h-3.5 text-blue-600 shrink-0" />
              Dokumentasi Foto Tersedia
            </span>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onPreviewImage?.(report.attachment!, report.judul);
              }}
              className="text-blue-600 font-bold hover:underline text-left text-[11px]"
            >
              Klik untuk memperbesar foto
            </button>
          </div>
        </div>
      )}

      {/* Card Footer */}
      <div className="flex items-center justify-between text-[11px] text-slate-500 pt-2 border-t border-slate-100 flex-wrap gap-2">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <span className="flex items-center gap-1">
            <MapPin className="w-3 h-3 text-slate-400" />
            {report.tempat}
          </span>
          <span className="flex items-center gap-1">
            <User className="w-3 h-3 text-slate-400" />
            <strong>{report.user_name}</strong>
            <span className="text-[10px] text-slate-400">({report.user_role?.toUpperCase()})</span>
          </span>
        </div>

        <div className="flex items-center gap-2">
          {report.attachment && (
            <span className="text-[10px] text-blue-600 font-semibold bg-blue-50 px-2 py-0.5 rounded border border-blue-200 flex items-center gap-1">
              <Camera className="w-3 h-3 text-blue-600" /> Ada Foto
            </span>
          )}
          {report.updated_at && (
            <span className="text-[10px] text-amber-600 font-medium">
              ✏️ Diedit
            </span>
          )}
        </div>
      </div>
    </div>
  );
};

const CalendarRangeIcon: React.FC<{ className?: string }> = ({ className }) => (
  <svg className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor">
    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
  </svg>
);
