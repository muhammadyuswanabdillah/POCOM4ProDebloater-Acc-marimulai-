import React, { useState } from 'react';
import { Download, WifiOff, X } from 'lucide-react';
import { useOnlineStatus, usePWAInstall } from '../utils/usePWAInstall';
import { useProcessNotification } from './ProcessNotificationContext';

export const PWAInstallButton: React.FC = () => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const { confirmAction, notifyQuickProcess } = useProcessNotification();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  const handleTriggerInstall = async () => {
    const confirmed = await confirmAction({
      title: 'Pasang Aplikasi Offline (PWA)?',
      message:
        'POCO M4 Pro Debloater akan dipasang sebagai aplikasi desktop/perangkat terpisah agar tetap dapat dibuka tanpa koneksi internet.',
      confirmLabel: 'Pasang Sekarang',
    });
    if (!confirmed) return;
    const accepted = await install();
    if (accepted) {
      notifyQuickProcess(
        'Pemasangan Aplikasi Offline',
        'Menyimpan aset aplikasi ke cache lokal...',
        'Mendaftarkan peluncur standalone...',
        'Aplikasi berhasil dipasang dan siap digunakan secara offline.'
      );
    }
  };

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={handleTriggerInstall}
        title="Pasang aplikasi agar bisa berjalan offline"
        className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg border border-amber-400/50 bg-amber-400/10 text-amber-300 hover:bg-amber-400/20 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
      >
        <Download className="w-3.5 h-3.5 shrink-0" />
        <span className="hidden sm:inline">Pasang App</span>
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-slate-700 bg-[#12161F] text-slate-200 hover:border-amber-400/70 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Download className="w-3.5 h-3.5 text-amber-400 shrink-0" />
          <span className="hidden sm:inline">Pasang App</span>
        </button>

        {showIOSGuide && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
            <div className="w-full max-w-sm rounded-xl border border-slate-800 bg-[#12161F] p-5 shadow-2xl space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-base font-display font-bold text-slate-50">
                  Pasang di iPhone / iPad
                </h3>
                <button
                  type="button"
                  onClick={() => setShowIOSGuide(false)}
                  className="p-1 text-slate-400 hover:text-slate-100 cursor-pointer"
                  aria-label="Tutup panduan instalasi"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <p className="text-xs text-slate-300 leading-relaxed">
                1. Ketuk tombol <strong className="text-slate-100">Bagikan (Share)</strong> di bilah Safari.<br />
                2. Gulir ke bawah lalu ketuk <strong className="text-slate-100">Tambahkan ke Layar Utama</strong>.
              </p>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="w-full py-2 text-xs font-semibold rounded-lg bg-amber-400 text-slate-950 hover:bg-amber-300 cursor-pointer"
              >
                Mengerti
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
};

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();

  if (isOnline) return null;

  return (
    <div className="fixed bottom-4 left-4 z-40 flex items-center gap-2 rounded-lg border border-amber-400/50 bg-[#12161F]/95 backdrop-blur-md px-3.5 py-2 text-xs font-medium text-amber-300 shadow-lg">
      <WifiOff className="w-3.5 h-3.5 text-amber-400 shrink-0" />
      <span>Mode Offline — Menggunakan cache lokal &amp; koneksi USB langsung</span>
    </div>
  );
};
