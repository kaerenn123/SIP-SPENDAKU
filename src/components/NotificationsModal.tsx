import React from 'react';
import { Bell, CheckCircle2, Clock, Info, X, Trash2, Check, ShieldAlert } from 'lucide-react';
import { NotificationItem } from '../types';

interface NotificationsModalProps {
  isOpen: boolean;
  onClose: () => void;
  notifications: NotificationItem[];
  onMarkAllAsRead: () => void;
  onDeleteNotification?: (id: string) => void;
  onClearAllNotifications?: () => void;
  onMarkAsRead?: (id: string) => void;
  canManageResets?: boolean;
  onOpenResetQueue?: () => void;
}

export const NotificationsModal: React.FC<NotificationsModalProps> = ({
  isOpen,
  onClose,
  notifications,
  onMarkAllAsRead,
  onDeleteNotification,
  onClearAllNotifications,
  onMarkAsRead,
  canManageResets = false,
  onOpenResetQueue
}) => {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4 animate-in fade-in text-slate-800 overflow-y-auto">
      <div className="w-full max-w-md bg-white border border-slate-200/90 rounded-3xl p-6 text-slate-800 flex flex-col gap-4 shadow-2xl max-h-[92vh] overflow-y-auto my-auto">
        <div className="flex items-center justify-between border-b border-slate-100 pb-3">
          <div className="flex items-center gap-2.5">
            <div className="p-2 bg-blue-50 text-blue-600 rounded-xl">
              <Bell className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-bold text-base text-slate-900">Notifikasi & Pemberitahuan</h3>
              <p className="text-[11px] text-slate-400">Pusat informasi dan aktivitas sistem</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 text-slate-400 hover:text-slate-700 transition cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {notifications.length > 0 && (
          <div className="flex items-center justify-between gap-2 text-xs border-b border-slate-100 pb-2">
            <button
              type="button"
              onClick={onMarkAllAsRead}
              className="text-blue-600 hover:text-blue-800 font-bold transition flex items-center gap-1 cursor-pointer"
            >
              <Check className="w-3.5 h-3.5" />
              Tandai semua dibaca
            </button>

            {onClearAllNotifications && (
              <button
                type="button"
                onClick={onClearAllNotifications}
                className="text-rose-600 hover:text-rose-800 font-medium transition flex items-center gap-1 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Hapus semua
              </button>
            )}
          </div>
        )}

        <div className="flex flex-col gap-2.5 max-h-80 overflow-y-auto pr-1">
          {notifications.length === 0 ? (
            <div className="text-center py-10 flex flex-col items-center gap-2 text-slate-400 text-xs">
              <div className="p-3 bg-slate-50 text-slate-300 rounded-2xl">
                <Bell className="w-6 h-6" />
              </div>
              <span className="font-medium text-slate-500">Tidak ada notifikasi aktif.</span>
              <span className="text-[11px] text-slate-400">Semua permohonan dan aktivitas telah terselesaikan.</span>
            </div>
          ) : (
            notifications.map((n, idx) => {
              const isResetRequestNotif =
                n.judul.toLowerCase().includes('reset sandi') &&
                n.judul.toLowerCase().includes('permintaan');
              return (
                <div
                  key={`${n.id}-${idx}`}
                  className={`p-3.5 rounded-2xl border flex flex-col gap-1.5 transition relative group ${
                    n.sudah_dibaca
                      ? 'bg-slate-50 border-slate-200 text-slate-500'
                      : 'bg-blue-50/60 border-blue-200 text-slate-900 font-medium shadow-xs'
                  }`}
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="flex items-center gap-1.5 min-w-0 flex-1">
                      {!n.sudah_dibaca && (
                        <span className="w-2 h-2 rounded-full bg-blue-600 animate-pulse shrink-0"></span>
                      )}
                      <span className="font-bold text-xs text-slate-900">{n.judul}</span>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className="text-[9px] text-slate-400 font-mono">
                        {new Date(n.created_at).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })}
                      </span>
                      {onDeleteNotification && (
                        <button
                          type="button"
                          onClick={() => onDeleteNotification(n.id)}
                          className="opacity-70 hover:opacity-100 p-1 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition cursor-pointer"
                          title="Hapus notifikasi ini"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>

                  <p className="text-xs text-slate-600 leading-relaxed pr-2">{n.pesan}</p>

                  <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
                    {canManageResets && isResetRequestNotif && onOpenResetQueue && (
                      <button
                        type="button"
                        onClick={() => {
                          onClose();
                          onOpenResetQueue();
                        }}
                        className="text-[11px] font-bold text-purple-700 bg-purple-50 hover:bg-purple-100 border border-purple-200 px-2.5 py-1 rounded-lg transition cursor-pointer"
                      >
                        Proses di Menu Pegawai (Users)
                      </button>
                    )}

                    {!n.sudah_dibaca && onMarkAsRead && (
                      <button
                        type="button"
                        onClick={() => onMarkAsRead(n.id)}
                        className="text-[11px] font-bold text-blue-600 hover:text-blue-800 transition flex items-center gap-1 cursor-pointer"
                      >
                        <Check className="w-3 h-3" /> Tandai Selesai
                      </button>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>

        <button
          type="button"
          onClick={onClose}
          className="w-full py-3 bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold rounded-2xl mt-1 transition cursor-pointer"
        >
          Tutup
        </button>
      </div>
    </div>
  );
};
