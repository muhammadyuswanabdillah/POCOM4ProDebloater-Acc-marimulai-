import React, { useEffect } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  AlertTriangle,
  Archive,
  CheckCircle2,
  Circle,
  Gauge,
  Loader2,
  Package,
  ShieldOff,
  Smartphone,
  Usb,
  X,
} from 'lucide-react';
import { AdbDeviceInfo } from '../utils/webAdb';
import { ActiveTab } from './Header';

export type UsbStepId = 'pick' | 'auth' | 'scan' | 'ready';

export interface UsbConnectionModalState {
  open: boolean;
  phase: 'prompt' | 'connecting' | 'connected' | 'error';
  activeStep: UsbStepId;
  statusDetail: string;
  errorMessage: string | null;
}

interface UsbConnectionStepsModalProps {
  state: UsbConnectionModalState;
  deviceInfo: AdbDeviceInfo | null;
  installedCount: number | null;
  onClose: () => void;
  onStartConnect: () => void;
  onNavigateTab: (tab: ActiveTab) => void;
}

interface StepDef {
  id: UsbStepId;
  number: number;
  title: string;
  description: string;
}

const USB_STEPS: StepDef[] = [
  {
    id: 'pick',
    number: 1,
    title: 'Colok Kabel USB & Pilih Perangkat',
    description:
      'Aktifkan USB Debugging di Opsi Pengembang HP Android Anda, ubah mode USB ke Transfer File (MTP), lalu pilih perangkat pada jendela browser.',
  },
  {
    id: 'auth',
    number: 2,
    title: 'Setujui Pop-up "Izinkan USB Debugging" di Layar HP',
    description:
      'Buka kunci layar HP Anda. Saat muncul dialog kunci RSA di layar HP, centang "Selalu izinkan dari komputer ini" lalu ketuk OK.',
  },
  {
    id: 'scan',
    number: 3,
    title: 'Deteksi Merek, Sistem, Daftar Paket & Sensor HP',
    description:
      'Membaca merek OEM (Samsung/OPPO/vivo/Infinix/Xiaomi), chipset SoC, versi Android/OS, daftar aplikasi, resolusi layar, dan kondisi baterai.',
  },
  {
    id: 'ready',
    number: 4,
    title: 'Perangkat Terhubung & Siap Dikelola',
    description:
      'Koneksi WebUSB ADB aktif! Anda dapat langsung melakukan backup, menghapus bloatware, audit izin spyware, atau mengoptimalkan performa.',
  },
];

const STEP_ORDER: Record<UsbStepId, number> = {
  pick: 0,
  auth: 1,
  scan: 2,
  ready: 3,
};

export const UsbConnectionStepsModal: React.FC<UsbConnectionStepsModalProps> = ({
  state,
  deviceInfo,
  installedCount,
  onClose,
  onStartConnect,
  onNavigateTab,
}) => {
  useEffect(() => {
    if (!state.open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [state.open, onClose]);

  const currentIdx = STEP_ORDER[state.activeStep];

  const handleJump = (tab: ActiveTab) => {
    onNavigateTab(tab);
    onClose();
  };

  return (
    <AnimatePresence>
      {state.open && (
        <motion.div
          key="usb-steps-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.15 }}
          onClick={onClose}
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <motion.div
            key="usb-steps-dialog"
            role="dialog"
            aria-modal="true"
            aria-labelledby="usb-steps-title"
            initial={{ opacity: 0, scale: 0.96, y: 10 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 10 }}
            transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
            onClick={(e) => e.stopPropagation()}
            className={`w-full max-w-xl bg-[#12161F] border rounded-2xl p-5 sm:p-6 shadow-2xl space-y-5 max-h-[90vh] overflow-y-auto ${
              state.phase === 'connected'
                ? 'border-emerald-500/60'
                : state.phase === 'error'
                ? 'border-red-500/60'
                : 'border-amber-400/50'
            }`}
          >
            {/* Header */}
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-start gap-3">
                <div
                  className={`p-2.5 rounded-xl border shrink-0 ${
                    state.phase === 'connected'
                      ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-400'
                      : state.phase === 'error'
                      ? 'bg-red-500/15 border-red-500/40 text-red-400'
                      : 'bg-amber-400/15 border-amber-400/40 text-amber-400'
                  }`}
                >
                  {state.phase === 'connected' ? (
                    <Smartphone className="w-5 h-5" />
                  ) : state.phase === 'error' ? (
                    <AlertTriangle className="w-5 h-5" />
                  ) : (
                    <Usb className="w-5 h-5" />
                  )}
                </div>
                <div>
                  <h2
                    id="usb-steps-title"
                    className="text-base sm:text-lg font-display font-bold text-slate-50"
                  >
                    {state.phase === 'connected'
                      ? `${deviceInfo?.modelName || 'Perangkat Android'} Terhubung via USB`
                      : state.phase === 'error'
                      ? 'Koneksi USB Terhenti'
                      : state.phase === 'prompt'
                      ? 'Perangkat USB Terdeteksi — Langkah Koneksi'
                      : 'Menghubungkan Perangkat Android (Step-by-Step)'}
                  </h2>
                  <p className="text-xs text-slate-300 mt-0.5 leading-relaxed">
                    {state.statusDetail}
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={onClose}
                aria-label="Tutup jendela langkah USB"
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-100 hover:bg-slate-800/70 transition-colors cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Device Info Banner when connected */}
            {state.phase === 'connected' && deviceInfo && (
              <div className="p-3.5 rounded-xl bg-emerald-500/10 border border-emerald-500/30 flex flex-wrap items-center justify-between gap-2 text-xs">
                <div>
                  <div className="font-semibold text-emerald-300">
                    {deviceInfo.modelName} ({deviceInfo.deviceCodename})
                  </div>
                  <div className="text-slate-300 mt-0.5 font-mono text-[11px]">
                    Android {deviceInfo.androidVersion} · {deviceInfo.miuiVersion} · Serial {deviceInfo.serial}
                  </div>
                </div>
                {installedCount !== null && (
                  <span className="font-mono font-semibold text-emerald-300 tabular-nums">
                    {installedCount} paket terbaca
                  </span>
                )}
              </div>
            )}

            {/* Error Alert */}
            {state.phase === 'error' && state.errorMessage && (
              <div className="p-3.5 rounded-xl bg-red-500/10 border border-red-500/40 text-xs text-red-200 leading-relaxed space-y-1.5">
                <div className="font-semibold text-red-300">
                  Penyebab Kendala:
                </div>
                <p>{state.errorMessage}</p>
              </div>
            )}

            {/* Vertical Step-by-Step Progress List */}
            <div className="space-y-2.5">
              {USB_STEPS.map((step, idx) => {
                const isDone =
                  state.phase === 'connected' || idx < currentIdx;
                const isCurrent =
                  state.phase !== 'connected' && idx === currentIdx;
                const isErrorHere = state.phase === 'error' && isCurrent;

                return (
                  <div
                    key={step.id}
                    className={`p-3.5 rounded-xl border transition-colors flex items-start gap-3 ${
                      isErrorHere
                        ? 'border-red-500/50 bg-red-500/[0.06]'
                        : isCurrent
                        ? 'border-amber-400/70 bg-amber-400/[0.08]'
                        : isDone
                        ? 'border-emerald-500/40 bg-emerald-500/[0.05]'
                        : 'border-slate-800 bg-[#0B0E15]'
                    }`}
                  >
                    <div className="mt-0.5 shrink-0">
                      {isErrorHere ? (
                        <AlertTriangle className="w-4 h-4 text-red-400" />
                      ) : isDone ? (
                        <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                      ) : isCurrent && state.phase === 'connecting' ? (
                        <Loader2 className="w-4 h-4 text-amber-400 animate-spin" />
                      ) : isCurrent ? (
                        <Usb className="w-4 h-4 text-amber-400" />
                      ) : (
                        <Circle className="w-4 h-4 text-slate-600" />
                      )}
                    </div>

                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <span
                          className={`text-xs font-semibold ${
                            isDone
                              ? 'text-emerald-300'
                              : isErrorHere
                              ? 'text-red-300'
                              : isCurrent
                              ? 'text-amber-300'
                              : 'text-slate-400'
                          }`}
                        >
                          Langkah {step.number}: {step.title}
                        </span>
                        <span className="text-[10px] font-mono uppercase tracking-wider text-slate-500">
                          {isDone
                            ? 'Selesai'
                            : isErrorHere
                            ? 'Gagal'
                            : isCurrent
                            ? state.phase === 'connecting'
                              ? 'Berjalan'
                              : 'Siap'
                            : 'Menunggu'}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-300/90 mt-1 leading-relaxed">
                        {step.description}
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Post-Connection Quick Action Steps */}
            {state.phase === 'connected' && (
              <div className="space-y-2.5 pt-2 border-t border-slate-800/80">
                <div className="text-xs font-semibold text-slate-200">
                  Langkah yang Disarankan Sekarang:
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => handleJump('backup')}
                    className="flex items-center gap-2.5 p-2.5 rounded-lg border border-slate-800 bg-[#0B0E15] hover:border-amber-400/70 text-left transition-colors cursor-pointer"
                  >
                    <Archive className="w-4 h-4 text-amber-400 shrink-0" />
                    <div>
                      <div className="text-xs font-semibold text-slate-100">
                        1. Backup APK / File HP
                      </div>
                      <div className="text-[11px] text-slate-400">
                        Cadangkan sebelum debloat
                      </div>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => handleJump('packages')}
                    className="flex items-center gap-2.5 p-2.5 rounded-lg border border-slate-800 bg-[#0B0E15] hover:border-amber-400/70 text-left transition-colors cursor-pointer"
                  >
                    <Package className="w-4 h-4 text-emerald-400 shrink-0" />
                    <div>
                      <div className="text-xs font-semibold text-slate-100">
                        2. Pilih &amp; Hapus Bloatware
                      </div>
                      <div className="text-[11px] text-slate-400">
                        Jalankan preset aman non-root
                      </div>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => handleJump('ads')}
                    className="flex items-center gap-2.5 p-2.5 rounded-lg border border-slate-800 bg-[#0B0E15] hover:border-amber-400/70 text-left transition-colors cursor-pointer"
                  >
                    <ShieldOff className="w-4 h-4 text-sky-400 shrink-0" />
                    <div>
                      <div className="text-xs font-semibold text-slate-100">
                        3. Blokir Iklan &amp; DNS
                      </div>
                      <div className="text-[11px] text-slate-400">
                        Aktifkan AdGuard DNS instan
                      </div>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => handleJump('performance')}
                    className="flex items-center gap-2.5 p-2.5 rounded-lg border border-slate-800 bg-[#0B0E15] hover:border-amber-400/70 text-left transition-colors cursor-pointer"
                  >
                    <Gauge className="w-4 h-4 text-amber-300 shrink-0" />
                    <div>
                      <div className="text-xs font-semibold text-slate-100">
                        4. Optimasi, Baterai &amp; Logcat
                      </div>
                      <div className="text-[11px] text-slate-400">
                        Skenario 1-klik, 90Hz &amp; diagnostik
                      </div>
                    </div>
                  </button>
                </div>
              </div>
            )}

            {/* Footer Controls */}
            <div className="flex flex-wrap items-center justify-end gap-2.5 pt-2 border-t border-slate-800/80">
              {(state.phase === 'prompt' || state.phase === 'error') && (
                <button
                  type="button"
                  onClick={onStartConnect}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg bg-amber-400 text-slate-950 hover:bg-amber-300 transition-colors cursor-pointer"
                >
                  <Usb className="w-3.5 h-3.5" />
                  <span>
                    {state.phase === 'error'
                      ? 'Coba Hubungkan Ulang'
                      : 'Hubungkan USB Sekarang'}
                  </span>
                </button>
              )}

              <button
                type="button"
                onClick={onClose}
                className={`px-4 py-2 text-xs font-semibold rounded-lg transition-colors cursor-pointer ${
                  state.phase === 'connected'
                    ? 'bg-emerald-400 text-slate-950 hover:bg-emerald-300'
                    : 'border border-slate-700 bg-[#0B0E15] text-slate-200 hover:border-slate-500'
                }`}
              >
                {state.phase === 'connected'
                  ? 'Selesai & Mulai Kelola'
                  : 'Tutup'}
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
