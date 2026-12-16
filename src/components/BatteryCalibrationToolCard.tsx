import React, { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import {
  BatteryCharging,
  Check,
  CheckCircle2,
  ChevronDown,
  Circle,
  Copy,
  Eraser,
  Power,
  RefreshCw,
  RotateCcw,
  ShieldAlert,
  Usb,
} from 'lucide-react';
import type {
  BatteryDiagnosticsData,
  ChargingTelemetrySample,
} from '../utils/webAdb';
import type { DeviceHealthMetrics } from './DeviceMonitorPanel';
import {
  buildChargeLimit80Commands,
  useChargeLimit80,
} from './ChargeLimit80Control';
import { useProcessNotification } from './ProcessNotificationContext';

const BATTERY_CALIBRATION_STORAGE_KEY = 'poco_battery_calibration_state_v1';

interface CalibrationStoredState {
  lastResetAtMs: number | null;
  lastResetMode: 'adb_standard' | 'root_deep' | null;
  completedStepIds: string[];
}

const CALIBRATION_STEPS = [
  {
    id: 'drain_low',
    title: '01. Turunkan Daya ke 5–10% & Hubungkan Charger',
    detail:
      'Gunakan perangkat hingga tersisa sekitar 5–10% agar titik tegangan rendah terbaca jelas oleh fuel-gauge kernel, lalu sambungkan adaptor daya asli.',
  },
  {
    id: 'reset_and_100',
    title: '02. Reset batterystats.bin & Isi Penuh ke 100%',
    detail:
      'Jalankan reset statistik baterai melalui ADB, pastikan batas cas 80% dimatikan sementara, lalu biarkan terisi hingga 100% ditambah 20 menit.',
  },
  {
    id: 'reboot_verify',
    title: '03. Restart Perangkat & Verifikasi Kapasitas',
    detail:
      'Cabut kabel pengisi daya, restart HP satu kali agar sistem menulis ulang baseline kapasitas, lalu pindai ulang diagnostik baterai.',
  },
] as const;

function loadCalibrationState(): CalibrationStoredState {
  if (typeof window === 'undefined') {
    return { lastResetAtMs: null, lastResetMode: null, completedStepIds: [] };
  }
  try {
    const raw = window.localStorage.getItem(BATTERY_CALIBRATION_STORAGE_KEY);
    if (!raw) {
      return { lastResetAtMs: null, lastResetMode: null, completedStepIds: [] };
    }
    const parsed = JSON.parse(raw) as Partial<CalibrationStoredState>;
    return {
      lastResetAtMs:
        typeof parsed.lastResetAtMs === 'number' &&
        Number.isFinite(parsed.lastResetAtMs)
          ? parsed.lastResetAtMs
          : null,
      lastResetMode:
        parsed.lastResetMode === 'root_deep'
          ? 'root_deep'
          : parsed.lastResetMode === 'adb_standard'
          ? 'adb_standard'
          : null,
      completedStepIds: Array.isArray(parsed.completedStepIds)
        ? parsed.completedStepIds.filter((s): s is string => typeof s === 'string')
        : [],
    };
  } catch {
    return { lastResetAtMs: null, lastResetMode: null, completedStepIds: [] };
  }
}

function saveCalibrationState(state: CalibrationStoredState): void {
  try {
    window.localStorage.setItem(
      BATTERY_CALIBRATION_STORAGE_KEY,
      JSON.stringify(state)
    );
  } catch {
    // Ignore storage quota errors
  }
}

interface BatteryCalibrationToolCardProps {
  isUsbConnected: boolean;
  isExecuting: boolean;
  isCrossOemNonXiaomi?: boolean;
  healthMetrics: DeviceHealthMetrics | null;
  batteryDiagnostics: BatteryDiagnosticsData | null;
  chargingSample: ChargingTelemetrySample | null;
  onConnectUsb: () => void;
  onRefreshMetrics: (silent?: boolean) => Promise<void> | void;
  onScanBatteryDiagnostics: () => void;
  onReboot: (target: 'system' | 'recovery' | 'bootloader') => void;
  onRunCommands: (
    title: string,
    commands: string[]
  ) => Promise<boolean | void> | void;
}

export const BatteryCalibrationToolCard: React.FC<
  BatteryCalibrationToolCardProps
> = ({
  isUsbConnected,
  isExecuting,
  isCrossOemNonXiaomi = false,
  healthMetrics,
  batteryDiagnostics,
  chargingSample,
  onConnectUsb,
  onRefreshMetrics,
  onScanBatteryDiagnostics,
  onReboot,
  onRunCommands,
}) => {
  const shouldReduceMotion = Boolean(useReducedMotion());
  const { confirmAction, notifyQuickProcess } = useProcessNotification();
  const [chargeLimit80Enabled, setChargeLimit80Enabled] = useChargeLimit80();

  const [resetMode, setResetMode] = useState<'adb_standard' | 'root_deep'>(
    'adb_standard'
  );
  const [showScriptPreview, setShowScriptPreview] = useState(false);
  const [copiedCmd, setCopiedCmd] = useState(false);
  const [calibrationState, setCalibrationState] =
    useState<CalibrationStoredState>(() => loadCalibrationState());

  useEffect(() => {
    saveCalibrationState(calibrationState);
  }, [calibrationState]);

  const currentLevelPct =
    chargingSample?.level ??
    batteryDiagnostics?.level ??
    healthMetrics?.batteryLevel ??
    null;

  const currentTempC =
    chargingSample?.batteryTempC ??
    batteryDiagnostics?.temperatureC ??
    healthMetrics?.batteryTempC ??
    null;

  const activeCommands = useMemo(() => {
    if (resetMode === 'root_deep') {
      return [
        'dumpsys batterystats --reset',
        'su -c "rm -f /data/system/batterystats.bin /data/system/batterystats-checkin.bin /data/system/batterystats-daily.xml"',
        'dumpsys batterystats --write',
      ];
    }
    return ['dumpsys batterystats --reset', 'dumpsys batterystats --write'];
  }, [resetMode]);

  const handleResetBatteryStats = async () => {
    if (!isUsbConnected) {
      onConnectUsb();
      return;
    }

    const modeTitle =
      resetMode === 'root_deep'
        ? 'Reset & Hapus batterystats.bin (Mode Root)'
        : 'Reset Statistik Baterai (dumpsys batterystats --reset)';

    const confirmed = await confirmAction({
      title: 'Reset batterystats.bin & Log Pengurasan?',
      message:
        resetMode === 'root_deep'
          ? 'Statistik baterai sistem akan di-reset dan berkas /data/system/batterystats*.bin akan dihapus menggunakan hak akses Root (su). Ini tidak menghapus data aplikasi atau foto Anda.'
          : 'Riwayat penggunaan daya dan cache batterystats.bin di layanan Android akan di-reset bersih melalui ADB tanpa membutuhkan akses Root.',
      details: activeCommands.map((c) => `adb shell ${c}`).join(' ; '),
      confirmLabel: 'Reset Statistik Baterai',
    });
    if (!confirmed) return;

    const result = await onRunCommands(modeTitle, activeCommands);
    if (result === false) return;

    setCalibrationState((prev) => ({
      lastResetAtMs: Date.now(),
      lastResetMode: resetMode,
      completedStepIds: prev.completedStepIds.includes('reset_and_100')
        ? prev.completedStepIds
        : [...prev.completedStepIds, 'reset_and_100'],
    }));

    void onRefreshMetrics(true);
    onScanBatteryDiagnostics();
  };

  const handleDisableChargeLimitForCalibration = async () => {
    const cmds = buildChargeLimit80Commands(false, isCrossOemNonXiaomi);
    if (isUsbConnected) {
      const result = await onRunCommands(
        'Izinkan Pengisian 100% Sementara untuk Kalibrasi',
        cmds
      );
      if (result === false) return;
    }
    setChargeLimit80Enabled(false);
    notifyQuickProcess(
      'Limit 80% Dinonaktifkan Sementara',
      'Membuka batas pengisian penuh ke 100%...',
      'Menyimpan preferensi kalibrasi...',
      'Perangkat kini dapat diisi penuh hingga 100% untuk kalibrasi baterai.'
    );
  };

  const handleCopyCommands = async () => {
    const text = activeCommands.map((c) => `adb shell ${c}`).join('\n');
    try {
      await navigator.clipboard.writeText(text);
      setCopiedCmd(true);
      window.setTimeout(() => setCopiedCmd(false), 1800);
      notifyQuickProcess(
        'Salin Perintah Reset BatteryStats',
        'Menyiapkan skrip ADB kalibrasi baterai...',
        'Menyalin ke clipboard...',
        `${activeCommands.length} perintah ADB berhasil disalin.`
      );
    } catch {
      // Ignore clipboard failure
    }
  };

  const toggleStep = (stepId: string) => {
    setCalibrationState((prev) => ({
      ...prev,
      completedStepIds: prev.completedStepIds.includes(stepId)
        ? prev.completedStepIds.filter((id) => id !== stepId)
        : [...prev.completedStepIds, stepId],
    }));
  };

  const handleResetChecklist = () => {
    setCalibrationState((prev) => ({
      ...prev,
      completedStepIds: [],
    }));
  };

  const doneCount = calibrationState.completedStepIds.length;

  return (
    <motion.section
      initial={shouldReduceMotion ? false : { opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ type: 'spring', stiffness: 360, damping: 28 }}
      className="border border-slate-800 bg-[#0D1018] rounded-xl p-5 space-y-4"
    >
      {/* Header & Action Buttons */}
      <div className="flex flex-col lg:flex-row lg:items-start lg:justify-between gap-3.5 pb-4 border-b border-slate-800/80">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-400">
            <span className="inline-flex items-center gap-1.5 font-medium text-amber-300">
              <BatteryCharging className="w-3.5 h-3.5" />
              <span>Kalibrasi Fuel-Gauge &amp; Reset Statistik Baterai</span>
            </span>
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums text-slate-300">
              Level:{' '}
              {currentLevelPct !== null ? `${currentLevelPct}%` : 'Belum terbaca'}
            </span>
            {currentTempC !== null && (
              <>
                <span aria-hidden="true">·</span>
                <span className="font-mono tabular-nums text-slate-300">
                  {currentTempC.toFixed(1)} °C
                </span>
              </>
            )}
            {calibrationState.lastResetAtMs && (
              <>
                <span aria-hidden="true">·</span>
                <span className="font-mono tabular-nums text-emerald-300">
                  Terakhir di-reset:{' '}
                  {new Date(calibrationState.lastResetAtMs).toLocaleString(
                    'id-ID'
                  )}
                </span>
              </>
            )}
          </div>

          <h2 className="text-base sm:text-lg font-semibold text-slate-100">
            Reset <code className="font-mono text-amber-300">batterystats.bin</code> &amp; Kalibrasi Baterai via ADB
          </h2>
          <p className="text-xs text-slate-400 max-w-3xl leading-relaxed">
            Bersihkan riwayat statistik pengurasan daya yang meleset akibat ganti ROM, update OS, atau persentase baterai loncat. Mendukung reset standar Android tanpa root (<code className="font-mono text-slate-200">dumpsys batterystats --reset</code>) maupun pembersihan berkas penuh untuk perangkat Root.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {!isUsbConnected ? (
            <button
              type="button"
              onClick={onConnectUsb}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg bg-amber-400 text-slate-950 hover:bg-amber-300 transition-colors cursor-pointer whitespace-nowrap"
            >
              <Usb className="w-3.5 h-3.5" />
              <span>Hubungkan USB untuk Reset</span>
            </button>
          ) : (
            <button
              type="button"
              disabled={isExecuting}
              onClick={() => void handleResetBatteryStats()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg bg-amber-400 text-slate-950 hover:bg-amber-300 transition-colors disabled:opacity-45 cursor-pointer whitespace-nowrap"
            >
              <Eraser className="w-3.5 h-3.5" />
              <span>Reset batterystats.bin via ADB</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => void handleCopyCommands()}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg bg-slate-100 text-slate-950 hover:bg-white transition-colors cursor-pointer whitespace-nowrap"
          >
            {copiedCmd ? (
              <>
                <Check className="w-3.5 h-3.5 text-emerald-700" />
                <span>Tersalin</span>
              </>
            ) : (
              <>
                <Copy className="w-3.5 h-3.5" />
                <span>Salin ADB</span>
              </>
            )}
          </button>

          <button
            type="button"
            aria-expanded={showScriptPreview}
            onClick={() => setShowScriptPreview((v) => !v)}
            className="inline-flex items-center gap-1 px-2.5 py-2 text-xs font-medium rounded-lg border border-slate-700 bg-[#0B0E15] text-slate-300 hover:border-slate-500 transition-colors cursor-pointer whitespace-nowrap"
          >
            <span>Skrip</span>
            <ChevronDown
              className={`w-3.5 h-3.5 transition-transform ${
                showScriptPreview ? 'rotate-180 text-amber-300' : ''
              }`}
            />
          </button>
        </div>
      </div>

      {/* Mode Selector + Learned Capacity Readout */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1 p-1 bg-[#0B0E15] border border-slate-800 rounded-lg self-start">
          <button
            type="button"
            onClick={() => setResetMode('adb_standard')}
            className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap ${
              resetMode === 'adb_standard'
                ? 'bg-amber-400 text-slate-950'
                : 'text-slate-400 hover:text-slate-100'
            }`}
          >
            Standard ADB (Tanpa Root · Aman)
          </button>
          <button
            type="button"
            onClick={() => setResetMode('root_deep')}
            className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap ${
              resetMode === 'root_deep'
                ? 'bg-amber-400 text-slate-950'
                : 'text-slate-400 hover:text-slate-100'
            }`}
          >
            Hapus File Sistem (Khusus Root)
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-mono tabular-nums text-slate-400">
          <span>
            Kapasitas Terbaca:{' '}
            <strong className="text-slate-100">
              {batteryDiagnostics?.estimatedFullMah != null
                ? `${batteryDiagnostics.estimatedFullMah.toLocaleString('id-ID')} mAh`
                : 'Belum diukur'}
            </strong>
          </span>
          {batteryDiagnostics?.designCapacityMah && (
            <>
              <span aria-hidden="true">·</span>
              <span>
                Desain:{' '}
                {batteryDiagnostics.designCapacityMah.toLocaleString('id-ID')} mAh
              </span>
            </>
          )}
          {isUsbConnected && (
            <button
              type="button"
              disabled={isExecuting}
              onClick={onScanBatteryDiagnostics}
              className="inline-flex items-center gap-1 text-sky-400 hover:text-sky-300 underline underline-offset-2 cursor-pointer disabled:opacity-45 font-sans font-medium"
            >
              <RefreshCw className="w-3 h-3" />
              <span>Audit Ulang</span>
            </button>
          )}
        </div>
      </div>

      {/* Warning if 80% Charge Limit is Active */}
      {chargeLimit80Enabled && (
        <div className="p-3.5 rounded-lg border border-amber-500/40 bg-amber-500/[0.06] flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div className="flex items-start gap-2.5 text-xs text-amber-200 leading-relaxed">
            <ShieldAlert className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
            <span>
              <strong>Batas Pengisian 80% sedang aktif.</strong> Untuk kalibrasi penuh ke 100%, matikan sementara batas 80% lalu aktifkan lagi setelah selesai.
            </span>
          </div>
          <button
            type="button"
            disabled={isExecuting}
            onClick={() => void handleDisableChargeLimitForCalibration()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg border border-amber-400/50 bg-[#0B0E15] text-amber-200 hover:bg-amber-400/15 transition-colors cursor-pointer disabled:opacity-45 whitespace-nowrap self-start sm:self-auto"
          >
            <span>Izinkan 100% Sementara</span>
          </button>
        </div>
      )}

      {/* Script Preview */}
      <AnimatePresence initial={false}>
        {showScriptPreview && (
          <motion.pre
            initial={shouldReduceMotion ? false : { opacity: 0, y: -4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={shouldReduceMotion ? undefined : { opacity: 0, y: -4 }}
            transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
            className="p-3 rounded-lg bg-[#07090D] border border-slate-800 text-[11px] font-mono text-amber-300 overflow-x-auto"
          >
            {activeCommands.map((c) => `adb shell ${c}`).join('\n')}
          </motion.pre>
        )}
      </AnimatePresence>

      {/* 3-Step Guided Calibration Checklist */}
      <div className="space-y-2.5 pt-1">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="text-xs font-semibold text-slate-200">
            Panduan Siklus Kalibrasi Akurat ({doneCount}/{CALIBRATION_STEPS.length})
          </div>
          <div className="flex items-center gap-3">
            {isUsbConnected && (
              <button
                type="button"
                disabled={isExecuting}
                onClick={() => onReboot('system')}
                className="inline-flex items-center gap-1 text-xs font-medium text-sky-400 hover:text-sky-300 cursor-pointer disabled:opacity-45"
              >
                <Power className="w-3.5 h-3.5" />
                <span>Reboot Sistem (Langkah 3)</span>
              </button>
            )}
            {doneCount > 0 && (
              <button
                type="button"
                onClick={handleResetChecklist}
                className="inline-flex items-center gap-1 text-xs text-slate-400 hover:text-slate-200 cursor-pointer"
              >
                <RotateCcw className="w-3 h-3" />
                <span>Ulangi Checklist</span>
              </button>
            )}
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          {CALIBRATION_STEPS.map((step) => {
            const done = calibrationState.completedStepIds.includes(step.id);
            return (
              <button
                key={step.id}
                type="button"
                onClick={() => toggleStep(step.id)}
                className={`text-left p-3.5 rounded-xl border transition-colors cursor-pointer space-y-1.5 ${
                  done
                    ? 'border-emerald-500/45 bg-emerald-500/[0.06]'
                    : 'border-slate-800 bg-[#0B0E15] hover:border-slate-700'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <span
                    className={`text-xs font-semibold ${
                      done ? 'text-emerald-300' : 'text-slate-100'
                    }`}
                  >
                    {step.title}
                  </span>
                  {done ? (
                    <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                  ) : (
                    <Circle className="w-4 h-4 text-slate-600 shrink-0" />
                  )}
                </div>
                <p className="text-[11px] text-slate-400 leading-relaxed">
                  {step.detail}
                </p>
              </button>
            );
          })}
        </div>
      </div>
    </motion.section>
  );
};
