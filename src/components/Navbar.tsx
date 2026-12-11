import React, { useState, useEffect } from 'react';
import { LogOut, Bell } from 'lucide-react';
import { Profile } from '../types';
import { getProfileAvatar } from '../lib/defaultAvatar';
import { PWAInstallButton } from './PWAInstallButton';

interface NavbarProps {
  currentUser: Profile | null;
  onLogout: () => void;
  unreadCount: number;
  onOpenNotifications: () => void;
  onOpenProfile: () => void;
  onGoHome?: () => void;
}

export const Navbar: React.FC<NavbarProps> = ({
  currentUser,
  onLogout,
  unreadCount,
  onOpenNotifications,
  onOpenProfile,
  onGoHome
}) => {
  const [currentTime, setCurrentTime] = useState<string>('');

  useEffect(() => {
    const updateClock = () => {
      const now = new Date();
      setCurrentTime(
        now.toLocaleTimeString('id-ID', {
          hour: '2-digit',
          minute: '2-digit',
          second: '2-digit'
        }) + ' WIB'
      );
    };
    updateClock();
    const interval = setInterval(updateClock, 1000);
    return () => clearInterval(interval);
  }, []);

  return (
    <header className="sticky top-0 z-40 bg-[#0B1324] border-b border-slate-800/90 text-white shadow-sm pt-[env(safe-area-inset-top)]">
      <div className="max-w-7xl mx-auto px-3.5 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between h-16 gap-4">
          {/* School Brand */}
          <button
            type="button"
            onClick={() => onGoHome?.()}
            disabled={!currentUser || !onGoHome}
            title={currentUser && onGoHome ? 'Kembali ke Beranda' : undefined}
            className={`flex items-center gap-3 min-w-0 flex-1 text-left ${
              currentUser && onGoHome ? 'cursor-pointer hover:opacity-90 transition-opacity' : 'cursor-default'
            }`}
          >
            <div className="w-9 h-9 rounded-xl bg-white p-0.5 flex items-center justify-center border border-white/15 overflow-hidden shrink-0">
              <img
                src="/assets/aistudio/WhatsApp_Image_2026-11-20_at_09.59.44_4ce769d9.jpeg"
                alt="Logo SMPN 2 Kuningan"
                className="w-full h-full object-contain rounded-lg"
              />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 text-sm font-bold tracking-tight text-white leading-tight truncate">
                <span className="truncate whitespace-nowrap">SIP-SPENDAKU</span>
                <span aria-hidden="true" className="hidden sm:inline text-slate-500">·</span>
                <span className="hidden sm:inline text-xs font-semibold text-amber-300/95 truncate whitespace-nowrap">
                  SMP Negeri 2 Kuningan
                </span>
              </div>
              <p className="text-[11px] text-slate-300/85 truncate">
                Sistem Informasi Presensi SMPN 2 Kuningan
              </p>
            </div>
          </button>

          {/* Clock & User Controls */}
          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            {/* Realtime Clock */}
            <div className="hidden lg:flex items-center bg-white/[0.06] border border-white/10 px-3 py-1.5 rounded-xl text-xs font-mono font-semibold text-slate-200 tabular-nums whitespace-nowrap shrink-0">
              {currentTime}
            </div>

            <PWAInstallButton variant="navbar" />

            {/* Notifications Button */}
            {currentUser && (
              <button
                type="button"
                onClick={onOpenNotifications}
                className="relative p-2.5 rounded-xl bg-white/[0.07] hover:bg-white/[0.14] border border-white/10 text-slate-200 transition-colors cursor-pointer"
                title="Notifikasi"
                aria-label="Buka Notifikasi"
              >
                <Bell className="w-4 h-4" />
                {unreadCount > 0 && (
                  <span className="absolute -top-1 -right-1 bg-amber-500 text-slate-950 font-mono font-bold text-[10px] min-w-[18px] h-[18px] px-1 rounded-full flex items-center justify-center tabular-nums shadow-xs">
                    {unreadCount}
                  </span>
                )}
              </button>
            )}

            {/* User Profile / Logout */}
            {currentUser ? (
              <div className="flex items-center gap-2 border-l border-white/10 pl-2.5 sm:pl-3">
                <button
                  type="button"
                  onClick={onOpenProfile}
                  className="flex items-center gap-2.5 hover:opacity-90 transition text-left cursor-pointer"
                  title="Buka Profil Saya"
                >
                  <img
                    src={getProfileAvatar(currentUser.foto)}
                    alt={currentUser.nama}
                    referrerPolicy="no-referrer"
                    className={`w-8 h-8 rounded-xl object-cover border shrink-0 bg-slate-800 ${
                      currentUser.role === 'kepala_sekolah'
                        ? 'border-amber-400/80'
                        : 'border-white/25'
                    }`}
                  />
                  <div className="hidden lg:block max-w-[180px]">
                    <p className="text-xs font-semibold text-white truncate leading-tight">{currentUser.nama}</p>
                    <p
                      className={`text-[11px] font-medium truncate ${
                        currentUser.role === 'kepala_sekolah' ? 'text-amber-300' : 'text-slate-300'
                      }`}
                    >
                      {currentUser.role === 'kepala_sekolah'
                        ? 'Kepala Sekolah'
                        : currentUser.role === 'admin'
                        ? 'Admin / Operator'
                        : currentUser.role === 'tu'
                        ? 'Staf Tata Usaha'
                        : 'Dewan Guru'}
                    </p>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={onLogout}
                  className="p-2 text-slate-300 hover:text-rose-300 hover:bg-rose-500/15 rounded-xl transition-colors cursor-pointer"
                  title="Keluar / Logout"
                  aria-label="Keluar"
                >
                  <LogOut className="w-4 h-4" />
                </button>
              </div>
            ) : null}
          </div>
        </div>
      </div>
    </header>
  );
};
