import React from 'react';
import { Home, CalendarCheck, History, FileText, Award, User, Settings, Users } from 'lucide-react';
import { UserRole } from '../types';

export type TabType =
  | 'dashboard'
  | 'absensi'
  | 'riwayat'
  | 'izin'
  | 'kegiatan'
  | 'kinerja'
  | 'rekap'
  | 'users'
  | 'pengaturan'
  | 'profil';

interface BottomNavProps {
  activeTab: TabType;
  onSelectTab: (tab: TabType) => void;
  userRole: UserRole;
}

export const BottomNav: React.FC<BottomNavProps> = ({
  activeTab,
  onSelectTab,
  userRole
}) => {
  const baseBtn =
    'flex-1 min-w-0 flex flex-col items-center justify-center gap-1 text-[11px] sm:text-xs leading-tight transition px-1 sm:px-2 py-2 rounded-xl cursor-pointer min-h-[48px]';
  const iconSize = 'w-5 h-5 shrink-0';

  if (userRole === 'admin') {
    const isSecondaryAdminTab =
      activeTab === 'kegiatan' ||
      activeTab === 'kinerja' ||
      activeTab === 'izin' ||
      activeTab === 'riwayat' ||
      activeTab === 'profil';

    return (
      <nav className="md:hidden fixed bottom-0 left-0 right-0 z-30 bg-[#0B1324]/95 backdrop-blur-md border-t border-slate-800 text-slate-300 pt-1.5 pb-[max(0.6rem,env(safe-area-inset-bottom))] px-1.5 sm:px-3 shadow-2xl">
        <div className="w-full max-w-2xl mx-auto gap-1 flex items-center justify-between">
          <button
            type="button"
            onClick={() => onSelectTab('dashboard')}
            className={`${baseBtn} ${
              activeTab === 'dashboard' || isSecondaryAdminTab
                ? 'text-amber-300 font-bold bg-white/10 border border-white/15'
                : 'hover:text-white'
            }`}
          >
            <Home className={iconSize} />
            <span className="truncate max-w-full">Beranda</span>
          </button>

          <button
            type="button"
            onClick={() => onSelectTab('users')}
            className={`${baseBtn} ${
              activeTab === 'users'
                ? 'text-amber-300 font-bold bg-white/10 border border-white/15'
                : 'hover:text-white'
            }`}
          >
            <Users className={iconSize} />
            <span className="truncate max-w-full">Pegawai</span>
          </button>

          <button
            type="button"
            onClick={() => onSelectTab('absensi')}
            className={`${baseBtn} ${
              activeTab === 'absensi'
                ? 'text-amber-300 font-bold bg-white/10 border border-white/15'
                : 'hover:text-white'
            }`}
            title="Presensi Mandiri Admin"
          >
            <CalendarCheck className={iconSize} />
            <span className="truncate max-w-full">Absen</span>
          </button>

          <button
            type="button"
            onClick={() => onSelectTab('rekap')}
            className={`${baseBtn} ${
              activeTab === 'rekap'
                ? 'text-amber-300 font-bold bg-white/10 border border-white/15'
                : 'hover:text-white'
            }`}
          >
            <FileText className={iconSize} />
            <span className="truncate max-w-full">Laporan</span>
          </button>

          <button
            type="button"
            onClick={() => onSelectTab('pengaturan')}
            className={`${baseBtn} ${
              activeTab === 'pengaturan'
                ? 'text-amber-300 font-bold bg-white/10 border border-white/15'
                : 'hover:text-white'
            }`}
          >
            <Settings className={iconSize} />
            <span className="truncate max-w-full">Sistem</span>
          </button>
        </div>
      </nav>
    );
  }

  if (userRole === 'kepala_sekolah') {
    const isAttendanceTab = activeTab === 'absensi' || activeTab === 'rekap';
    const isActivityTab = activeTab === 'kegiatan' || activeTab === 'kinerja';
    return (
      <nav className="md:hidden fixed bottom-0 left-0 right-0 z-30 bg-[#0B1324]/95 backdrop-blur-md border-t border-slate-800 text-slate-300 pt-1.5 pb-[max(0.6rem,env(safe-area-inset-bottom))] px-1.5 sm:px-3 shadow-2xl">
        <div className="w-full max-w-2xl mx-auto gap-1 flex items-center justify-between">
          <button
            type="button"
            onClick={() => onSelectTab('dashboard')}
            className={`${baseBtn} ${
              activeTab === 'dashboard'
                ? 'text-amber-300 font-bold bg-white/10 border border-white/15'
                : 'hover:text-white'
            }`}
          >
            <Home className={`${iconSize} ${activeTab === 'dashboard' ? 'text-amber-300' : ''}`} />
            <span className="truncate max-w-full">Beranda</span>
          </button>

          <button
            type="button"
            onClick={() => onSelectTab('absensi')}
            className={`${baseBtn} ${
              isAttendanceTab ? 'text-amber-300 font-bold bg-white/10 border border-white/15' : 'hover:text-white'
            }`}
            title="Kehadiran & Rekap Pegawai"
          >
            <CalendarCheck className={`${iconSize} ${isAttendanceTab ? 'text-amber-300' : ''}`} />
            <span className="truncate max-w-full">Kehadiran</span>
          </button>

          <button
            type="button"
            onClick={() => onSelectTab('izin')}
            className={`${baseBtn} ${
              activeTab === 'izin' ? 'text-amber-300 font-bold bg-white/10 border border-white/15' : 'hover:text-white'
            }`}
            title="Persetujuan Izin & Dinas"
          >
            <Award className={`${iconSize} ${activeTab === 'izin' ? 'text-amber-300' : ''}`} />
            <span className="truncate max-w-full">Izin</span>
          </button>

          <button
            type="button"
            onClick={() => onSelectTab('kegiatan')}
            className={`${baseBtn} ${
              isActivityTab ? 'text-amber-300 font-bold bg-white/10 border border-white/15' : 'hover:text-white'
            }`}
            title="Kegiatan & Kinerja SKP"
          >
            <FileText className={`${iconSize} ${isActivityTab ? 'text-amber-300' : ''}`} />
            <span className="truncate max-w-full">Kegiatan</span>
          </button>

          <button
            type="button"
            onClick={() => onSelectTab('profil')}
            className={`${baseBtn} ${
              activeTab === 'profil' ? 'text-amber-300 font-bold bg-white/10 border border-white/15' : 'hover:text-white'
            }`}
          >
            <User className={`${iconSize} ${activeTab === 'profil' ? 'text-amber-300' : ''}`} />
            <span className="truncate max-w-full">Profil</span>
          </button>
        </div>
      </nav>
    );
  }

  return (
    <nav className="md:hidden fixed bottom-0 left-0 right-0 z-30 bg-[#0B1324]/95 backdrop-blur-md border-t border-slate-800 text-slate-300 pt-1.5 pb-[max(0.6rem,env(safe-area-inset-bottom))] px-1.5 sm:px-3 shadow-2xl">
      <div className="w-full max-w-2xl mx-auto gap-1 flex items-center justify-between">
        <button
          type="button"
          onClick={() => onSelectTab('dashboard')}
          className={`${baseBtn} ${
            activeTab === 'dashboard' ? 'text-amber-300 font-bold bg-white/10 border border-white/15' : 'hover:text-white'
          }`}
        >
          <Home className={iconSize} />
          <span className="truncate max-w-full">Beranda</span>
        </button>

        <>
          <button
            type="button"
            onClick={() => onSelectTab('absensi')}
            className={`${baseBtn} ${
              activeTab === 'absensi' ? 'text-amber-300 font-bold bg-white/10 border border-white/15' : 'hover:text-white'
            }`}
          >
            <CalendarCheck className={iconSize} />
            <span className="truncate max-w-full">Absen</span>
          </button>

          <button
            type="button"
            onClick={() => onSelectTab('riwayat')}
            className={`${baseBtn} ${
              activeTab === 'riwayat' ? 'text-amber-300 font-bold bg-white/10 border border-white/15' : 'hover:text-white'
            }`}
          >
            <History className={iconSize} />
            <span className="truncate max-w-full">Riwayat</span>
          </button>

          <button
            type="button"
            onClick={() => onSelectTab('kegiatan')}
            className={`${baseBtn} ${
              activeTab === 'kegiatan' ? 'text-amber-300 font-bold bg-white/10 border border-white/15' : 'hover:text-white'
            }`}
          >
            <FileText className={iconSize} />
            <span className="truncate max-w-full">Kegiatan</span>
          </button>
        </>

        <button
          type="button"
          onClick={() => onSelectTab('profil')}
          className={`${baseBtn} ${
            activeTab === 'profil' ? 'text-amber-300 font-bold bg-white/10 border border-white/15' : 'hover:text-white'
          }`}
        >
          <User className={iconSize} />
          <span className="truncate max-w-full">Profil</span>
        </button>
      </div>
    </nav>
  );
};
