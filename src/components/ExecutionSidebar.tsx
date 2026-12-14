import React, { useState } from 'react';
import {
  Download,
  Copy,
  Check,
  Terminal,
  Play,
  RotateCcw,
  Trash2,
  Ban,
  AlertCircle,
  RefreshCw,
  Archive,
  Gamepad2,
  BatteryCharging,
  FileText,
} from 'lucide-react';
import { DEVICE_SPECS, DeviceModel } from '../data/pocoPackages';
import { AdbDeviceInfo } from '../utils/webAdb';
import {
  ActionMode,
  downloadTextFile,
  generateLadbOneLiner,
  generateUnixShellScript,
  generateWindowsBatScript,
} from '../utils/scriptGenerator';
import { useProcessNotification } from './ProcessNotificationContext';
import { NumberTicker, SelectionCounterBadge } from './TelemetryMotionPrimitives';

export interface LogEntry {
  id: string;
  time: string;
  command: string;
  output: string;
  status: 'ok' | 'error' | 'info';
}

interface ExecutionSidebarProps {
  model: DeviceModel;
  selectedIds: string[];
  estimatedRamMb: number;
  mode: ActionMode;
  onChangeMode: (mode: ActionMode) => void;
  onClearSelection: () => void;
  isUsbConnected: boolean;
  deviceInfo: AdbDeviceInfo | null;
  usbError: string | null;
  isExecuting: boolean;
  onExecuteUsb: () => void;
  onScanInstalled: () => void;
  autoBackupBeforeUninstall: boolean;
  onToggleAutoBackup: (val: boolean) => void;
  backedUpCount: number;
  onBackupSelectedViaUsb: () => void;
  onOpenBackupTab: () => void;
  logs: LogEntry[];
  onClearLogs: () => void;
  activeQuickMode?: 'gaming' | 'daily_eco' | null;
  onApplyQuickMode?: (mode: 'gaming' | 'daily_eco') => void;
  onOpenAuditReport?: () => void;
}

export const ExecutionSidebar: React.FC<ExecutionSidebarProps> = ({
  model,
  selectedIds,
  estimatedRamMb,
  mode,
  onChangeMode,
  onClearSelection,
  isUsbConnected,
  deviceInfo,
  usbError,
  isExecuting,
  onExecuteUsb,
  onScanInstalled,
  autoBackupBeforeUninstall,
  onToggleAutoBackup,
  backedUpCount,
  onBackupSelectedViaUsb,
  onOpenBackupTab,
  logs,
  onClearLogs,
  activeQuickMode = null,
  onApplyQuickMode,
  onOpenAuditReport,
}) => {
  const { notifyQuickProcess, confirmAction } = useProcessNotification();
  const [copiedType, setCopiedType] = useState<'adb' | 'ladb' | null>(null);

  const spec = DEVICE_SPECS[model];
  const hasSelection = selectedIds.length > 0;

  const previewCommands = selectedIds.slice(0, 6).map((id) => {
    if (mode === 'uninstall') return `adb shell pm uninstall -k --user 0 ${id}`;
    if (mode === 'disable') return `adb shell pm disable-user --user 0 ${id}`;
    return `adb shell cmd package install-existing ${id}`;
  });

  const handleCopy = async (type: 'adb' | 'ladb') => {
    if (!hasSelection) return;
    const confirmed = await confirmAction({
      title: type === 'adb' ? 'Salin Perintah ADB?' : 'Salin Perintah LADB?',
      message: `Sebanyak ${selectedIds.length} perintah (${mode}) akan disalin ke clipboard komputer Anda.`,
      confirmLabel: 'Salin ke Clipboard',
    });
    if (!confirmed) return;

    const text =
      type === 'adb'
        ? selectedIds
            .map((id) => {
              if (mode === 'uninstall')
                return `adb shell pm uninstall -k --user 0 ${id}`;
              if (mode === 'disable')
                return `adb shell pm disable-user --user 0 ${id}`;
              return `adb shell cmd package install-existing ${id}`;
            })
            .join('\n')
        : generateLadbOneLiner(selectedIds, mode);

    try {
      await navigator.clipboard.writeText(text);
      setCopiedType(type);
      setTimeout(() => setCopiedType(null), 2000);
      notifyQuickProcess(
        type === 'adb' ? 'Salin Perintah ADB' : 'Salin Perintah LADB',
        `Menyiapkan ${selectedIds.length} perintah ${mode}...`,
        'Menyalin ke clipboard komputer...',
        `${selectedIds.length} perintah berhasil disalin ke clipboard.`
      );
    } catch {
      // Clipboard blocked fallback
    }
  };

  const getScriptPrefix = () =>
    model === 'universal' ? 'android-universal' : `poco-m4-pro-${model}`;

  const handleDownloadBat = async () => {
    if (!hasSelection) return;
    const filename = `${getScriptPrefix()}-${mode}.bat`;
    const confirmed = await confirmAction({
      title: 'Unduh Skrip Windows (.BAT)?',
      message: `Skrip ADB otomatis untuk ${selectedIds.length} paket (mode ${mode}) akan diunduh ke komputer.`,
      details: `File: ${filename}`,
      confirmLabel: 'Unduh Skrip .BAT',
    });
    if (!confirmed) return;

    const content = generateWindowsBatScript(selectedIds, mode, model);
    downloadTextFile(filename, content);
    notifyQuickProcess(
      'Buat Skrip Windows (.BAT)',
      `Menyiapkan skrip untuk ${selectedIds.length} paket...`,
      `Mengunduh ${filename}...`,
      `Skrip ${filename} selesai diunduh.`
    );
  };

  const handleDownloadSh = async () => {
    if (!hasSelection) return;
    const filename = `${getScriptPrefix()}-${mode}.sh`;
    const confirmed = await confirmAction({
      title: 'Unduh Skrip Mac/Linux (.SH)?',
      message: `Skrip shell ADB untuk ${selectedIds.length} paket (mode ${mode}) akan diunduh ke komputer.`,
      details: `File: ${filename}`,
      confirmLabel: 'Unduh Skrip .SH',
    });
    if (!confirmed) return;

    const content = generateUnixShellScript(selectedIds, mode, model);
    downloadTextFile(filename, content);
    notifyQuickProcess(
      'Buat Skrip Mac/Linux (.SH)',
      `Menyiapkan skrip untuk ${selectedIds.length} paket...`,
      `Mengunduh ${filename}...`,
      `Skrip ${filename} selesai diunduh.`
    );
  };

  const handleResetSelection = async () => {
    const confirmed = await confirmAction({
      title: 'Reset Semua Paket Pilihan?',
      message: `Seluruh ${selectedIds.length} paket yang sedang dipilih di antrean akan dikosongkan.`,
      confirmLabel: 'Ya, Reset Pilihan',
      tone: 'danger',
    });
    if (!confirmed) return;
    onClearSelection();
  };

  const handleModeSwitch = async (nextMode: ActionMode) => {
    if (nextMode === mode) return;
    const modeLabel =
      nextMode === 'uninstall'
        ? 'Uninstall (Hapus User 0)'
        : nextMode === 'disable'
        ? 'Disable (Nonaktifkan)'
        : 'Restore (Pulihkan Paket)';
    const confirmed = await confirmAction({
      title: `Ubah Tindakan ADB ke ${nextMode.toUpperCase()}?`,
      message:
        nextMode === 'restore'
          ? `Mode akan diubah ke ${modeLabel}. Anda juga dapat memilih paket Zona Kritis untuk pemulihan.`
          : `Mode tindakan akan diubah ke ${modeLabel} untuk ${selectedIds.length} paket terpilih.`,
      confirmLabel: 'Ubah Mode',
    });
    if (!confirmed) return;
    onChangeMode(nextMode);
  };

  const handleClearLogsClick = async () => {
    const confirmed = await confirmAction({
      title: 'Bersihkan Riwayat Eksekusi USB?',
      message: `Seluruh ${logs.length} baris log eksekusi pada sesi ini akan dihapus dari tampilan.`,
      confirmLabel: 'Bersihkan Log',
      tone: 'danger',
    });
    if (!confirmed) return;
    onClearLogs();
  };

  return (
    <aside className="space-y-4">
      <div className="bg-[#12161F] border border-slate-800/90 rounded-xl p-5">
        <div className="flex items-start justify-between gap-3 pb-4 border-b border-slate-800/80">
          <div>
            <h2 className="text-base font-display font-semibold text-slate-50">
              Panel Eksekusi
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              {deviceInfo
                ? `${deviceInfo.modelName} · ${deviceInfo.socDisplayName}`
                : `${spec.name} · ${spec.codename}`}
            </p>
          </div>
          {hasSelection && (
            <button
              type="button"
              onClick={handleResetSelection}
              className="text-xs font-medium text-slate-400 hover:text-amber-400 underline underline-offset-2 cursor-pointer whitespace-nowrap shrink-0"
            >
              Reset pilihan
            </button>
          )}
        </div>

        {/* Real summary counters */}
        <div className="grid grid-cols-2 gap-4 py-4 border-b border-slate-800/80">
          <div>
            <div className="text-xs text-slate-400">Paket Dipilih</div>
            <div className="mt-1.5">
              <SelectionCounterBadge
                count={selectedIds.length}
                variant="prominent"
                showDot={selectedIds.length > 0}
              />
            </div>
          </div>
          <div>
            <div className="text-xs text-slate-400">Estimasi RAM Lega</div>
            <div className="text-2xl font-display font-bold text-amber-400 tabular-nums mt-2">
              {mode === 'restore' ? (
                '0 MB'
              ) : (
                <NumberTicker value={estimatedRamMb} prefix="~" suffix=" MB" />
              )}
            </div>
          </div>
        </div>

        {/* Mode selection */}
        <div className="py-4 border-b border-slate-800/80">
          <div className="text-xs font-medium text-slate-300 mb-2">
            Tindakan ADB
          </div>
          <div className="grid grid-cols-3 gap-1 p-1 bg-[#0B0E15] border border-slate-800 rounded-lg">
            <button
              type="button"
              onClick={() => handleModeSwitch('uninstall')}
              className={`flex items-center justify-center gap-1.5 px-2.5 py-2 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                mode === 'uninstall'
                  ? 'bg-amber-400 text-slate-950 font-semibold'
                  : 'text-slate-400 hover:text-slate-100'
              }`}
            >
              <Trash2 className="w-3.5 h-3.5 shrink-0" />
              <span>Uninstall</span>
            </button>
            <button
              type="button"
              onClick={() => handleModeSwitch('disable')}
              className={`flex items-center justify-center gap-1.5 px-2.5 py-2 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                mode === 'disable'
                  ? 'bg-amber-400 text-slate-950 font-semibold'
                  : 'text-slate-400 hover:text-slate-100'
              }`}
            >
              <Ban className="w-3.5 h-3.5 shrink-0" />
              <span>Disable</span>
            </button>
            <button
              type="button"
              onClick={() => handleModeSwitch('restore')}
              className={`flex items-center justify-center gap-1.5 px-2.5 py-2 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                mode === 'restore'
                  ? 'bg-amber-400 text-slate-950 font-semibold'
                  : 'text-slate-400 hover:text-slate-100'
              }`}
            >
              <RotateCcw className="w-3.5 h-3.5 shrink-0" />
              <span>Restore</span>
            </button>
          </div>
          <p className="text-xs text-slate-400 mt-2.5 leading-relaxed">
            {mode === 'uninstall' &&
              'Menghapus paket untuk user utama (--user 0). Aman tanpa root dan bisa dikembalikan dengan mode Restore.'}
            {mode === 'disable' &&
              'Menonaktifkan aplikasi tanpa menghapus datanya. Sebagian aplikasi sistem OEM menolak mode disable dan lebih efektif memakai Uninstall.'}
            {mode === 'restore' &&
              'Mengembalikan aplikasi bawaan yang sebelumnya dihapus melalui ADB tanpa perlu reset pabrik.'}
          </p>
        </div>

        {/* Connected USB Device Status (only shown when real USB state exists or error occurred) */}
        {(isUsbConnected && deviceInfo) || usbError ? (
          <div className="py-4 border-b border-slate-800/80 space-y-2.5">
            {isUsbConnected && deviceInfo && (
              <div className="bg-emerald-950/40 border border-emerald-800/60 rounded-lg p-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-emerald-300">
                    Terhubung: {deviceInfo.modelName}
                  </span>
                  <button
                    type="button"
                    onClick={onScanInstalled}
                    disabled={isExecuting}
                    className="inline-flex items-center gap-1 text-xs font-medium text-emerald-300 hover:text-emerald-200 underline underline-offset-2 cursor-pointer whitespace-nowrap"
                  >
                    <RefreshCw className="w-3 h-3" />
                    <span>Pindai Paket</span>
                  </button>
                </div>
                <div className="text-xs text-emerald-200/80 mt-1 font-mono">
                  {deviceInfo.deviceCodename} · Android {deviceInfo.androidVersion} · {deviceInfo.miuiVersion}
                </div>
              </div>
            )}

            {usbError && (
              <div className="bg-red-950/50 border border-red-800/70 rounded-lg p-3 flex items-start gap-2.5">
                <AlertCircle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
                <p className="text-xs text-red-200 leading-relaxed">
                  {usbError}
                </p>
              </div>
            )}
          </div>
        ) : null}

        {/* Auto-backup APK option when uninstalling */}
        {mode === 'uninstall' && (
          <div className="py-3.5 border-b border-slate-800/80 space-y-2">
            <label className="flex items-start gap-2.5 cursor-pointer">
              <input
                type="checkbox"
                checked={autoBackupBeforeUninstall}
                onChange={(e) => onToggleAutoBackup(e.target.checked)}
                className="mt-0.5 w-4 h-4 rounded border-slate-600 bg-[#0B0E15] accent-amber-400 cursor-pointer"
              />
              <span className="text-xs text-slate-300 leading-relaxed">
                <span className="font-semibold text-slate-100">
                  Cadangkan APK otomatis ke memori lokal
                </span>{' '}
                sebelum menghapus aplikasi (saat terhubung via USB).
              </span>
            </label>
            <div className="flex items-center justify-between text-[11px] text-slate-400 pl-6">
              <span className="tabular-nums">
                {backedUpCount} APK tersimpan di memori lokal
              </span>
              <button
                type="button"
                onClick={onOpenBackupTab}
                className="font-medium text-amber-400 hover:text-amber-300 underline underline-offset-2 cursor-pointer"
              >
                Kelola Cadangan
              </button>
            </div>
          </div>
        )}

        {/* Action buttons */}
        <div className="pt-4 space-y-2.5">
          {isUsbConnected && (
            <div className="space-y-2">
              <button
                type="button"
                onClick={onExecuteUsb}
                disabled={!hasSelection || isExecuting}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold rounded-lg bg-amber-400 text-slate-950 hover:bg-amber-300 transition-colors disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
              >
                <Play className="w-4 h-4 shrink-0" />
                <span className="inline-flex items-center gap-1.5">
                  {isExecuting ? (
                    'Memproses di Perangkat...'
                  ) : (
                    <>
                      <span>Jalankan Langsung</span>
                      <SelectionCounterBadge
                        count={selectedIds.length}
                        suffix="Paket"
                        variant="inline"
                        className="!bg-slate-950/15 !border-slate-950/25 !text-slate-950"
                      />
                    </>
                  )}
                </span>
              </button>

              <button
                type="button"
                onClick={onBackupSelectedViaUsb}
                disabled={!hasSelection || isExecuting}
                className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg border border-slate-700 bg-[#0B0E15] text-slate-200 hover:border-amber-400/70 transition-colors disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
              >
                <Archive className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                <span className="inline-flex items-center gap-1.5">
                  <span>Cadangkan APK Terpilih Saja</span>
                  <SelectionCounterBadge
                    count={selectedIds.length}
                    variant="inline"
                  />
                </span>
              </button>
            </div>
          )}

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={handleDownloadBat}
              disabled={!hasSelection}
              className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg bg-slate-100 text-slate-950 hover:bg-white transition-colors disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5 shrink-0" />
              <span>Skrip Windows (.bat)</span>
            </button>
            <button
              type="button"
              onClick={handleDownloadSh}
              disabled={!hasSelection}
              className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg border border-slate-700 bg-[#0B0E15] text-slate-200 hover:border-slate-500 transition-colors disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5 shrink-0" />
              <span>Skrip Mac/Linux (.sh)</span>
            </button>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => handleCopy('adb')}
              disabled={!hasSelection}
              className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-slate-800 bg-[#0D1018] text-slate-300 hover:text-slate-100 hover:border-slate-700 transition-colors disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer whitespace-nowrap"
            >
              {copiedType === 'adb' ? (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                  <span>Tersalin!</span>
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5 shrink-0" />
                  <span>Salin Perintah ADB</span>
                </>
              )}
            </button>
            <button
              type="button"
              onClick={() => handleCopy('ladb')}
              disabled={!hasSelection}
              className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-slate-800 bg-[#0D1018] text-slate-300 hover:text-slate-100 hover:border-slate-700 transition-colors disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer whitespace-nowrap"
            >
              {copiedType === 'ladb' ? (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                  <span>Tersalin!</span>
                </>
              ) : (
                <>
                  <Terminal className="w-3.5 h-3.5 shrink-0" />
                  <span>Salin LADB (Tanpa PC)</span>
                </>
              )}
            </button>
          </div>
        </div>
      </div>

      {/* Quick Mode Center (1-Click Gaming vs Daily Eco) + Audit Report */}
      {(onApplyQuickMode || onOpenAuditReport) && (
        <div className="bg-[#12161F] border border-slate-800/90 rounded-xl p-4 space-y-3">
          {onApplyQuickMode && (
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-slate-100">
                  Mode Cepat 1-Klik
                </span>
                <span className="text-[10px] font-mono text-slate-400">
                  {activeQuickMode === 'gaming'
                    ? 'Aktif: Gaming'
                    : activeQuickMode === 'daily_eco'
                    ? 'Aktif: Hemat Daya'
                    : isUsbConnected
                    ? 'Siap ADB USB'
                    : 'Mode Offline / Salin'}
                </span>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  disabled={isExecuting}
                  onClick={() => onApplyQuickMode('gaming')}
                  className={`flex flex-col items-start gap-1 p-2.5 rounded-lg border text-left transition-colors cursor-pointer disabled:opacity-50 ${
                    activeQuickMode === 'gaming'
                      ? 'bg-amber-400/15 border-amber-400/70 text-amber-200'
                      : 'bg-[#0B0E15] border-slate-800 text-slate-200 hover:border-amber-400/60'
                  }`}
                >
                  <div className="flex items-center gap-1.5 text-xs font-semibold">
                    <Gamepad2 className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                    <span>Gaming Penuh</span>
                  </div>
                  <span className="text-[10px] text-slate-400 leading-snug">
                    Refresh tinggi, animasi 0.5x &amp; alert 43°C
                  </span>
                </button>

                <button
                  type="button"
                  disabled={isExecuting}
                  onClick={() => onApplyQuickMode('daily_eco')}
                  className={`flex flex-col items-start gap-1 p-2.5 rounded-lg border text-left transition-colors cursor-pointer disabled:opacity-50 ${
                    activeQuickMode === 'daily_eco'
                      ? 'bg-emerald-500/15 border-emerald-500/70 text-emerald-200'
                      : 'bg-[#0B0E15] border-slate-800 text-slate-200 hover:border-emerald-500/60'
                  }`}
                >
                  <div className="flex items-center gap-1.5 text-xs font-semibold">
                    <BatteryCharging className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                    <span>Hemat Baterai</span>
                  </div>
                  <span className="text-[10px] text-slate-400 leading-snug">
                    60Hz, animasi 1.0x &amp; mode Doze harian
                  </span>
                </button>
              </div>
            </div>
          )}

          {onOpenAuditReport && (
            <button
              type="button"
              onClick={onOpenAuditReport}
              className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 text-xs font-semibold rounded-lg border border-slate-700 bg-[#0B0E15] text-slate-200 hover:border-amber-400/70 hover:text-amber-300 transition-colors cursor-pointer"
            >
              <FileText className="w-3.5 h-3.5 text-amber-400 shrink-0" />
              <span>Buat Laporan Audit HP (.HTML / PDF)</span>
            </button>
          )}
        </div>
      )}

      {/* Live Command Preview */}
      <div className="bg-[#07090D] text-slate-100 border border-slate-800 rounded-xl p-4">
        <div className="flex items-center justify-between gap-2 mb-2.5">
          <span className="text-xs font-medium text-slate-400">
            Pratinjau Perintah
          </span>
          <SelectionCounterBadge
            count={selectedIds.length}
            suffix="baris"
            variant="pill"
            showDot={false}
          />
        </div>

        {hasSelection ? (
          <pre className="text-[11px] leading-relaxed font-mono text-amber-300 overflow-x-auto whitespace-pre-wrap break-all">
            {previewCommands.join('\n')}
            {selectedIds.length > 6
              ? `\n... +${selectedIds.length - 6} perintah lainnya`
              : ''}
          </pre>
        ) : (
          <p className="text-xs text-slate-400 py-2">
            Pilih preset di atas atau centang paket dari daftar untuk membuat perintah ADB.
          </p>
        )}
      </div>

      {/* Live Execution Log (only shown when commands have been run via USB) */}
      {logs.length > 0 && (
        <div className="bg-[#12161F] border border-slate-800/90 rounded-xl p-4">
          <div className="flex items-center justify-between gap-2 mb-3">
            <span className="text-xs font-semibold text-slate-100">
              Riwayat Eksekusi USB
            </span>
            <button
              type="button"
              onClick={handleClearLogsClick}
              className="text-xs text-slate-400 hover:text-slate-100 cursor-pointer"
            >
              Bersihkan
            </button>
          </div>
          <div className="max-h-60 overflow-y-auto space-y-2 pr-1">
            {logs.map((entry) => (
              <div
                key={entry.id}
                className="text-xs font-mono border border-slate-800 bg-[#0B0E15] rounded-lg p-2.5"
              >
                <div className="flex items-center justify-between text-[11px] text-slate-400 mb-1">
                  <span>{entry.time}</span>
                  <span
                    className={
                      entry.status === 'error'
                        ? 'text-red-400 font-semibold'
                        : entry.status === 'ok'
                        ? 'text-emerald-400 font-semibold'
                        : 'text-slate-300'
                    }
                  >
                    {entry.status === 'error'
                      ? 'Gagal'
                      : entry.status === 'ok'
                      ? 'Berhasil'
                      : 'Info'}
                  </span>
                </div>
                <div className="text-slate-100 break-all">{entry.command}</div>
                {entry.output && (
                  <div className="text-slate-400 mt-1 break-all">
                    {entry.output}
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}
    </aside>
  );
};
