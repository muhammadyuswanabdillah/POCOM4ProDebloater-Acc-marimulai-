import React, { useEffect, useState } from 'react';
import {
  CalendarClock,
  Check,
  Copy,
  Download,
  Play,
  Plus,
  Trash2,
  Usb,
  X,
} from 'lucide-react';
import { DeviceModel } from '../data/pocoPackages';
import { isValidPackageId } from '../utils/security';
import {
  BackupScheduleFrequency,
  BackupScheduleSettings,
  BackupScheduleTargetMode,
  FREQUENCY_OPTIONS,
  buildUnixCrontabLine,
  buildWindowsSchtasksCommand,
  clampCustomHours,
  computeNextRunTimestamp,
  formatCountdownDuration,
  generateUnixScheduledBackupSh,
  generateWindowsScheduledBackupBat,
  getScheduleIntervalHours,
} from '../utils/backupScheduler';
import { downloadTextFile } from '../utils/scriptGenerator';
import { useProcessNotification } from './ProcessNotificationContext';

interface BackupSchedulePanelProps {
  model: DeviceModel;
  settings: BackupScheduleSettings;
  onUpdateSettings: (next: BackupScheduleSettings) => void;
  selectedIds: string[];
  userPackagesCount: number | null;
  isUsbConnected: boolean;
  isExecuting: boolean;
  onConnectUsb: () => void;
  onRunScheduledNow: () => void;
}

export const BackupSchedulePanel: React.FC<BackupSchedulePanelProps> = ({
  model,
  settings,
  onUpdateSettings,
  selectedIds,
  userPackagesCount,
  isUsbConnected,
  isExecuting,
  onConnectUsb,
  onRunScheduledNow,
}) => {
  const { notifyQuickProcess, confirmAction } = useProcessNotification();
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [customPkgInput, setCustomPkgInput] = useState('');
  const [customPkgError, setCustomPkgError] = useState<string | null>(null);
  const [copiedCmd, setCopiedCmd] = useState<'win' | 'unix' | null>(null);

  useEffect(() => {
    const timer = window.setInterval(() => setNowMs(Date.now()), 30000);
    return () => window.clearInterval(timer);
  }, []);

  const intervalHours = getScheduleIntervalHours(settings);
  const countdownText = settings.enabled
    ? formatCountdownDuration(settings.nextRunAt, nowMs)
    : 'Jadwal nonaktif';

  const resolvedTargetCount =
    settings.targetMode === 'selected_queue'
      ? selectedIds.length
      : settings.targetMode === 'all_user_apps'
      ? userPackagesCount ?? 0
      : settings.customPackageIds.length;

  const updatePartial = (patch: Partial<BackupScheduleSettings>) => {
    const merged: BackupScheduleSettings = {
      ...settings,
      ...patch,
    };
    const nextRunAt = merged.enabled
      ? computeNextRunTimestamp(merged, Date.now())
      : null;
    onUpdateSettings({
      ...merged,
      nextRunAt,
    });
  };

  const handleToggleEnabled = () => {
    const nextEnabled = !settings.enabled;
    const nextMerged: BackupScheduleSettings = {
      ...settings,
      enabled: nextEnabled,
      lastRunStatus: nextEnabled
        ? isUsbConnected
          ? settings.lastRunStatus
          : 'waiting_usb'
        : 'idle',
    };
    onUpdateSettings({
      ...nextMerged,
      nextRunAt: nextEnabled
        ? computeNextRunTimestamp(nextMerged, Date.now())
        : null,
    });
    notifyQuickProcess(
      nextEnabled ? 'Jadwal Backup Diaktifkan' : 'Jadwal Backup Dimatikan',
      nextEnabled
        ? `Interval diatur setiap ${intervalHours} jam...`
        : 'Menonaktifkan pemicu otomatis...',
      'Menyimpan ke penyimpanan lokal...',
      nextEnabled
        ? `Penjadwalan otomatis aktif (setiap ${intervalHours} jam).`
        : 'Penjadwalan otomatis dimatikan.'
    );
  };

  const handleSelectFrequency = (frequency: BackupScheduleFrequency) => {
    const nextMerged: BackupScheduleSettings = {
      ...settings,
      frequency,
    };
    onUpdateSettings({
      ...nextMerged,
      nextRunAt: nextMerged.enabled
        ? computeNextRunTimestamp(nextMerged, Date.now())
        : null,
    });
  };

  const handleAddCustomPackage = () => {
    const trimmed = customPkgInput.trim();
    if (!trimmed) return;
    if (!isValidPackageId(trimmed)) {
      setCustomPkgError(
        'Format package ID tidak valid (contoh: com.whatsapp atau com.instagram.android).'
      );
      return;
    }
    setCustomPkgError(null);
    if (!settings.customPackageIds.includes(trimmed)) {
      updatePartial({
        customPackageIds: [...settings.customPackageIds, trimmed],
      });
    }
    setCustomPkgInput('');
  };

  const handleImportFromSelected = () => {
    if (selectedIds.length === 0) return;
    const merged = Array.from(
      new Set([...settings.customPackageIds, ...selectedIds])
    );
    updatePartial({
      targetMode: 'custom_list',
      customPackageIds: merged,
    });
    notifyQuickProcess(
      'Impor Paket Prioritas',
      `Menambahkan ${selectedIds.length} paket terpilih...`,
      'Menyimpan daftar target jadwal...',
      `Total ${merged.length} paket masuk daftar jadwal kustom.`
    );
  };

  const handleClearHistory = async () => {
    const confirmed = await confirmAction({
      title: 'Hapus Riwayat Jadwal Backup?',
      message: `Seluruh ${settings.history.length} catatan eksekusi jadwal akan dibersihkan.`,
      confirmLabel: 'Bersihkan Riwayat',
      tone: 'danger',
    });
    if (!confirmed) return;
    onUpdateSettings({
      ...settings,
      history: [],
    });
  };

  const getOsScriptPackages = (): string[] => {
    if (settings.targetMode === 'custom_list') return settings.customPackageIds;
    return selectedIds;
  };

  const handleDownloadOsScript = async (platform: 'win' | 'unix') => {
    const pkgs = getOsScriptPackages();
    const targetAll = settings.targetMode === 'all_user_apps';
    if (!targetAll && pkgs.length === 0) {
      notifyQuickProcess(
        'Daftar Target Kosong',
        'Memeriksa paket target jadwal...',
        'Tidak ada paket dipilih...',
        'Pilih minimal 1 paket atau pilih mode Semua Aplikasi Pengguna.'
      );
      return;
    }

    const filename =
      platform === 'win'
        ? 'android-auto-backup.bat'
        : 'android-auto-backup.sh';

    const confirmed = await confirmAction({
      title:
        platform === 'win'
          ? 'Unduh Skrip Jadwal Windows (.BAT)?'
          : 'Unduh Skrip Jadwal Mac/Linux (.SH)?',
      message:
        'Skrip ini dapat dijalankan otomatis lewat Task Scheduler / Cron bahkan saat browser ditutup.',
      details: `File: ${filename}\nCakupan: ${
        settings.includeApk ? 'APK' : ''
      }${settings.includeApk && settings.includeAppData ? ' + ' : ''}${
        settings.includeAppData ? 'Data Aplikasi' : ''
      }\nInterval saran: Setiap ${intervalHours} jam`,
      confirmLabel: 'Unduh Skrip Jadwal',
    });
    if (!confirmed) return;

    const content =
      platform === 'win'
        ? generateWindowsScheduledBackupBat(pkgs, {
            includeApk: settings.includeApk,
            includeAppData: settings.includeAppData,
            model,
            intervalHours,
            targetAllUserApps: targetAll,
          })
        : generateUnixScheduledBackupSh(pkgs, {
            includeApk: settings.includeApk,
            includeAppData: settings.includeAppData,
            model,
            intervalHours,
            targetAllUserApps: targetAll,
          });

    downloadTextFile(filename, content);
    notifyQuickProcess(
      'Skrip Penjadwalan OS',
      `Menyiapkan ${filename}...`,
      'Mengemas perintah ADB terjadwal...',
      `${filename} berhasil diunduh.`
    );
  };

  const handleCopyOsScheduleCmd = async (platform: 'win' | 'unix') => {
    const cmd =
      platform === 'win'
        ? buildWindowsSchtasksCommand(intervalHours)
        : buildUnixCrontabLine(intervalHours);
    try {
      await navigator.clipboard.writeText(cmd);
      setCopiedCmd(platform);
      window.setTimeout(() => setCopiedCmd(null), 1800);
      notifyQuickProcess(
        platform === 'win' ? 'Salin Perintah schtasks' : 'Salin Baris Crontab',
        'Menyiapkan perintah penjadwal sistem...',
        'Menyalin ke clipboard...',
        'Perintah penjadwalan OS berhasil disalin.'
      );
    } catch {
      // Clipboard blocked
    }
  };

  const formatTimestamp = (ts: number) =>
    new Date(ts).toLocaleString('id-ID', {
      day: '2-digit',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
    });

  const canRunNow =
    isUsbConnected &&
    !isExecuting &&
    (settings.includeApk || settings.includeAppData) &&
    (settings.targetMode === 'all_user_apps' || resolvedTargetCount > 0);

  return (
    <div className="pt-5 space-y-6">
      {/* Top Status & Primary Control Bar */}
      <div className="border border-slate-800 bg-[#0D1018] rounded-xl p-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 pb-4 border-b border-slate-800/80">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-x-2 text-xs text-slate-400">
              <span
                className={`font-semibold ${
                  settings.enabled ? 'text-emerald-400' : 'text-slate-400'
                }`}
              >
                {settings.enabled
                  ? 'Penjadwalan Otomatis Aktif'
                  : 'Penjadwalan Otomatis Nonaktif'}
              </span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums text-slate-300">
                Interval {intervalHours} jam
              </span>
              <span aria-hidden="true">·</span>
              <span className="tabular-nums text-amber-300">
                {countdownText}
              </span>
            </div>
            <h2 className="text-base font-display font-bold text-slate-100 flex items-center gap-2">
              <CalendarClock className="w-4 h-4 text-amber-400 shrink-0" />
              <span>Penjadwalan Backup APK &amp; Data Aplikasi Berkala</span>
            </h2>
            <p className="text-xs text-slate-400 max-w-2xl leading-relaxed">
              Atur pencadangan otomatis file instalasi (<code className="font-mono text-amber-300">.apk</code>) dan arsip data (<code className="font-mono text-amber-300">Android/data|media|obb</code>) ke gudang IndexedDB lokal saat sesi WebUSB ADB aktif atau saat kabel USB dihubungkan.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              role="switch"
              aria-checked={settings.enabled}
              onClick={handleToggleEnabled}
              className={`inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold rounded-lg border transition-colors cursor-pointer whitespace-nowrap ${
                settings.enabled
                  ? 'bg-emerald-500/15 border-emerald-500/60 text-emerald-300 hover:bg-emerald-500/20'
                  : 'bg-[#0B0E15] border-slate-700 text-slate-300 hover:border-slate-500'
              }`}
            >
              <span>{settings.enabled ? 'Matikan Jadwal' : 'Aktifkan Jadwal'}</span>
            </button>

            {!isUsbConnected ? (
              <button
                type="button"
                onClick={onConnectUsb}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg bg-amber-400 text-slate-950 hover:bg-amber-300 transition-colors cursor-pointer whitespace-nowrap"
              >
                <Usb className="w-3.5 h-3.5 shrink-0" />
                <span>Hubungkan USB</span>
              </button>
            ) : (
              <button
                type="button"
                disabled={!canRunNow}
                onClick={onRunScheduledNow}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg bg-amber-400 text-slate-950 hover:bg-amber-300 transition-colors disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer whitespace-nowrap"
              >
                <Play className="w-3.5 h-3.5 shrink-0" />
                <span>Jalankan Jadwal Sekarang ({resolvedTargetCount})</span>
              </button>
            )}
          </div>
        </div>

        {/* Summary KPI Strip */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 text-xs">
          <div>
            <div className="text-slate-400">Backup Terakhir</div>
            <div className="mt-1 font-mono tabular-nums font-semibold text-slate-100">
              {settings.lastRunAt ? formatTimestamp(settings.lastRunAt) : 'Belum pernah'}
            </div>
          </div>
          <div>
            <div className="text-slate-400">Jadwal Berikutnya</div>
            <div className="mt-1 font-mono tabular-nums font-semibold text-amber-300">
              {settings.enabled && settings.nextRunAt
                ? formatTimestamp(settings.nextRunAt)
                : '-'}
            </div>
          </div>
          <div>
            <div className="text-slate-400">Target Aplikasi</div>
            <div className="mt-1 font-mono tabular-nums font-semibold text-slate-100">
              {resolvedTargetCount} paket
            </div>
          </div>
          <div>
            <div className="text-slate-400">Status Terakhir</div>
            <div className="mt-1 font-semibold text-slate-200 truncate">
              {settings.lastRunSummary ?? 'Menunggu eksekusi pertama'}
            </div>
          </div>
        </div>
      </div>

      {/* Configuration Grid (Hairline Separated, Single Elevation) */}
      <div className="border border-slate-800 bg-[#0D1018] rounded-xl divide-y divide-slate-800/80">
        {/* 1. Frequency */}
        <div className="p-5 space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
            <div>
              <h3 className="text-sm font-semibold text-slate-100">
                Frekuensi Pengulangan
              </h3>
              <p className="text-xs text-slate-400 mt-0.5">
                Tentukan seberapa sering sistem mengecek dan membuat cadangan terbaru secara berkala.
              </p>
            </div>
            {settings.frequency === 'custom_hours' && (
              <div className="flex items-center gap-2 shrink-0">
                <label
                  htmlFor="custom-schedule-hours"
                  className="text-xs text-slate-300"
                >
                  Setiap
                </label>
                <input
                  id="custom-schedule-hours"
                  type="number"
                  min={1}
                  max={720}
                  value={settings.customIntervalHours}
                  onChange={(e) =>
                    updatePartial({
                      customIntervalHours: clampCustomHours(
                        Number(e.target.value)
                      ),
                    })
                  }
                  className="w-20 px-2.5 py-1.5 text-xs font-mono tabular-nums rounded-md border border-slate-700 bg-[#07090D] text-amber-300 focus:outline-none focus:ring-2 focus:ring-amber-400"
                />
                <span className="text-xs text-slate-400">jam (1–720)</span>
              </div>
            )}
          </div>

          <div className="flex flex-wrap gap-1.5 p-1 bg-[#07090D] border border-slate-800 rounded-lg self-start">
            {FREQUENCY_OPTIONS.map((opt) => {
              const active = settings.frequency === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => handleSelectFrequency(opt.id)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                    active
                      ? 'bg-amber-400 text-slate-950 font-semibold'
                      : 'text-slate-400 hover:text-slate-100'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* 2. Backup Scope & USB Auto-Triggers */}
        <div className="p-5 grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className="space-y-3">
            <h3 className="text-sm font-semibold text-slate-100">
              Cakupan Berkas yang Dicadangkan
            </h3>
            <label className="flex items-start gap-2.5 cursor-pointer text-xs text-slate-200">
              <input
                type="checkbox"
                checked={settings.includeApk}
                onChange={(e) => updatePartial({ includeApk: e.target.checked })}
                className="mt-0.5 w-4 h-4 rounded border-slate-600 bg-[#07090D] accent-amber-400 cursor-pointer"
              />
              <span>
                <span className="font-semibold text-slate-100">
                  File Instalasi (.APK)
                </span>
                <span className="block text-slate-400 mt-0.5">
                  Menarik <code className="font-mono text-slate-300">base.apk</code> &amp; split APK ke gudang APK lokal.
                </span>
              </span>
            </label>

            <label className="flex items-start gap-2.5 cursor-pointer text-xs text-slate-200">
              <input
                type="checkbox"
                checked={settings.includeAppData}
                onChange={(e) =>
                  updatePartial({ includeAppData: e.target.checked })
                }
                className="mt-0.5 w-4 h-4 rounded border-slate-600 bg-[#07090D] accent-amber-400 cursor-pointer"
              />
              <span>
                <span className="font-semibold text-slate-100">
                  Data Eksternal Aplikasi (.TAR)
                </span>
                <span className="block text-slate-400 mt-0.5">
                  Mengarsipkan <code className="font-mono text-slate-300">/sdcard/Android/data|media|obb</code> secara otomatis.
                </span>
              </span>
            </label>

            {!settings.includeApk && !settings.includeAppData && (
              <p className="text-xs text-red-400">
                Aktifkan minimal satu cakupan (APK atau Data Aplikasi) agar jadwal dapat berjalan.
              </p>
            )}
          </div>

          <div className="space-y-3">
            <h3 className="text-sm font-semibold text-slate-100">
              Pemicu Otomatis WebUSB
            </h3>
            <label className="flex items-start gap-2.5 cursor-pointer text-xs text-slate-200">
              <input
                type="checkbox"
                checked={settings.autoRunOnUsbConnectIfDue}
                onChange={(e) =>
                  updatePartial({ autoRunOnUsbConnectIfDue: e.target.checked })
                }
                className="mt-0.5 w-4 h-4 rounded border-slate-600 bg-[#07090D] accent-amber-400 cursor-pointer"
              />
              <span>
                <span className="font-semibold text-slate-100">
                  Jalankan langsung saat USB terhubung jika sudah jatuh tempo
                </span>
                <span className="block text-slate-400 mt-0.5">
                  Begitu kabel HP dicolokkan setelah waktu jadwal terlewati, backup dimulai otomatis tanpa menunggu klik manual.
                </span>
              </span>
            </label>

            <label className="flex items-start gap-2.5 cursor-pointer text-xs text-slate-200">
              <input
                type="checkbox"
                checked={settings.autoRunWhileUsbConnected}
                onChange={(e) =>
                  updatePartial({ autoRunWhileUsbConnected: e.target.checked })
                }
                className="mt-0.5 w-4 h-4 rounded border-slate-600 bg-[#07090D] accent-amber-400 cursor-pointer"
              />
              <span>
                <span className="font-semibold text-slate-100">
                  Jalankan berkala selama sesi USB terbuka
                </span>
                <span className="block text-slate-400 mt-0.5">
                  Memicu siklus backup otomatis setiap kali hitungan mundur habis selama tab dan kabel terhubung.
                </span>
              </span>
            </label>
          </div>
        </div>

        {/* 3. Target Packages */}
        <div className="p-5 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
            <div>
              <h3 className="text-sm font-semibold text-slate-100">
                Target Aplikasi yang Dicadangkan
              </h3>
              <p className="text-xs text-slate-400 mt-0.5">
                Pilih apakah jadwal memakai antrean pilihan saat ini, seluruh aplikasi pengguna, atau daftar prioritas tetap.
              </p>
            </div>
            <button
              type="button"
              disabled={selectedIds.length === 0}
              onClick={handleImportFromSelected}
              className="text-xs font-medium text-amber-400 hover:text-amber-300 underline underline-offset-2 disabled:opacity-40 cursor-pointer whitespace-nowrap self-start sm:self-auto"
            >
              Salin {selectedIds.length} paket ke Daftar Kustom
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            {(
              [
                {
                  id: 'selected_queue',
                  title: `Antrean Terpilih (${selectedIds.length})`,
                  desc: 'Mengikuti paket yang sedang dicentang di Panel Eksekusi.',
                },
                {
                  id: 'all_user_apps',
                  title: `Semua Aplikasi User (${userPackagesCount ?? '?'})`,
                  desc: 'Seluruh aplikasi pihak ketiga yang terpasang di HP saat USB aktif.',
                },
                {
                  id: 'custom_list',
                  title: `Daftar Prioritas Kustom (${settings.customPackageIds.length})`,
                  desc: 'Daftar tetap khusus jadwal agar tidak terpengaruh filter debloat.',
                },
              ] as Array<{
                id: BackupScheduleTargetMode;
                title: string;
                desc: string;
              }>
            ).map((opt) => {
              const active = settings.targetMode === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => updatePartial({ targetMode: opt.id })}
                  className={`p-3 rounded-lg border text-left transition-colors cursor-pointer ${
                    active
                      ? 'bg-amber-400/12 border-amber-400/70 text-slate-100'
                      : 'bg-[#07090D] border-slate-800 text-slate-300 hover:border-slate-700'
                  }`}
                >
                  <div className="text-xs font-semibold tabular-nums">
                    {opt.title}
                  </div>
                  <div className="text-[11px] text-slate-400 mt-1 leading-snug">
                    {opt.desc}
                  </div>
                </button>
              );
            })}
          </div>

          {settings.targetMode === 'custom_list' && (
            <div className="space-y-3 pt-1">
              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  type="text"
                  value={customPkgInput}
                  onChange={(e) => {
                    setCustomPkgInput(e.target.value);
                    setCustomPkgError(null);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleAddCustomPackage();
                    }
                  }}
                  placeholder="Tambah package ID prioritas (contoh: com.whatsapp)"
                  aria-label="Tambah package ID ke daftar jadwal kustom"
                  className="flex-1 px-3 py-2 text-xs font-mono rounded-lg border border-slate-800 bg-[#07090D] text-slate-100 placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-amber-400"
                />
                <button
                  type="button"
                  onClick={handleAddCustomPackage}
                  className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg bg-slate-100 text-slate-950 hover:bg-white transition-colors cursor-pointer whitespace-nowrap"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Tambah ke Jadwal</span>
                </button>
              </div>
              {customPkgError && (
                <p className="text-xs text-red-400">{customPkgError}</p>
              )}

              {settings.customPackageIds.length === 0 ? (
                <div className="py-5 text-center text-xs text-slate-400 border border-dashed border-slate-800 rounded-lg">
                  Daftar prioritas masih kosong. Tambahkan package ID di atas atau salin dari antrean terpilih.
                </div>
              ) : (
                <div className="border border-slate-800 rounded-lg divide-y divide-slate-800/80 max-h-48 overflow-y-auto bg-[#07090D]">
                  {settings.customPackageIds.map((pkgId) => (
                    <div
                      key={pkgId}
                      className="px-3.5 py-2 flex items-center justify-between gap-2 text-xs"
                    >
                      <code className="font-mono text-slate-200 truncate">
                        {pkgId}
                      </code>
                      <button
                        type="button"
                        aria-label={`Hapus ${pkgId} dari daftar jadwal`}
                        onClick={() =>
                          updatePartial({
                            customPackageIds: settings.customPackageIds.filter(
                              (id) => id !== pkgId
                            ),
                          })
                        }
                        className="p-1 text-slate-400 hover:text-red-400 cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

        {/* 4. OS Background Task Scheduler (When Browser is Closed) */}
        <div className="p-5 space-y-3">
          <div>
            <h3 className="text-sm font-semibold text-slate-100">
              Jadwal Latar Belakang Sistem PC (Saat Browser Ditutup)
            </h3>
            <p className="text-xs text-slate-400 mt-0.5 max-w-3xl leading-relaxed">
              Karena browser tidak dapat mengakses port USB ketika aplikasi ditutup, unduh skrip otomatis di bawah lalu daftarkan ke Windows Task Scheduler atau Linux/macOS Cron agar backup berjalan diam-diam ke folder lokal PC Anda.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div className="p-3.5 rounded-lg border border-slate-800 bg-[#07090D] space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-slate-100">
                  Windows Task Scheduler
                </span>
                <button
                  type="button"
                  onClick={() => handleDownloadOsScript('win')}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-[11px] font-semibold rounded-md bg-slate-100 text-slate-950 hover:bg-white transition-colors cursor-pointer whitespace-nowrap"
                >
                  <Download className="w-3 h-3" />
                  <span>Unduh .BAT</span>
                </button>
              </div>
              <pre className="text-[11px] font-mono text-amber-300 bg-[#0B0E15] border border-slate-800 rounded p-2 overflow-x-auto whitespace-nowrap">
                {buildWindowsSchtasksCommand(intervalHours)}
              </pre>
              <button
                type="button"
                onClick={() => handleCopyOsScheduleCmd('win')}
                className="inline-flex items-center gap-1.5 text-[11px] font-medium text-slate-300 hover:text-amber-300 cursor-pointer"
              >
                {copiedCmd === 'win' ? (
                  <>
                    <Check className="w-3 h-3 text-emerald-400" />
                    <span>Perintah schtasks tersalin!</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3 h-3" />
                    <span>Salin Perintah schtasks (CMD)</span>
                  </>
                )}
              </button>
            </div>

            <div className="p-3.5 rounded-lg border border-slate-800 bg-[#07090D] space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-slate-100">
                  macOS / Linux Cron
                </span>
                <button
                  type="button"
                  onClick={() => handleDownloadOsScript('unix')}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-[11px] font-semibold rounded-md border border-slate-700 bg-[#12161F] text-slate-200 hover:border-slate-500 transition-colors cursor-pointer whitespace-nowrap"
                >
                  <Download className="w-3 h-3" />
                  <span>Unduh .SH</span>
                </button>
              </div>
              <pre className="text-[11px] font-mono text-amber-300 bg-[#0B0E15] border border-slate-800 rounded p-2 overflow-x-auto whitespace-nowrap">
                {buildUnixCrontabLine(intervalHours)}
              </pre>
              <button
                type="button"
                onClick={() => handleCopyOsScheduleCmd('unix')}
                className="inline-flex items-center gap-1.5 text-[11px] font-medium text-slate-300 hover:text-amber-300 cursor-pointer"
              >
                {copiedCmd === 'unix' ? (
                  <>
                    <Check className="w-3 h-3 text-emerald-400" />
                    <span>Baris crontab tersalin!</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3 h-3" />
                    <span>Salin Baris Crontab</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>

        {/* 5. Execution History */}
        <div className="p-5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-semibold text-slate-100">
              Riwayat Eksekusi Jadwal ({settings.history.length})
            </h3>
            {settings.history.length > 0 && (
              <button
                type="button"
                onClick={handleClearHistory}
                className="inline-flex items-center gap-1 text-xs text-slate-400 hover:text-red-400 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Bersihkan</span>
              </button>
            )}
          </div>

          {settings.history.length === 0 ? (
            <div className="py-6 text-center text-xs text-slate-400 border border-dashed border-slate-800 rounded-lg">
              Belum ada riwayat pencadangan terjadwal pada browser ini.
            </div>
          ) : (
            <div className="border border-slate-800 rounded-lg divide-y divide-slate-800/80 overflow-hidden bg-[#07090D]">
              {settings.history.map((item) => (
                <div
                  key={item.id}
                  className="px-4 py-2.5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1.5 text-xs"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                      <span
                        className={`font-semibold ${
                          item.status === 'success'
                            ? 'text-emerald-400'
                            : item.status === 'partial'
                            ? 'text-amber-300'
                            : 'text-red-400'
                        }`}
                      >
                        {item.status === 'success'
                          ? 'Berhasil'
                          : item.status === 'partial'
                          ? 'Sebagian'
                          : 'Gagal'}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="text-slate-300">
                        {item.trigger === 'auto_timer'
                          ? 'Jadwal Berkala'
                          : item.trigger === 'auto_usb_connect'
                          ? 'Otomatis Saat USB Terhubung'
                          : 'Eksekusi Manual'}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono tabular-nums text-slate-400">
                        {formatTimestamp(item.finishedAt)}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-400 mt-0.5 truncate">
                      {item.note}
                    </p>
                  </div>

                  <div className="font-mono tabular-nums text-[11px] text-slate-300 shrink-0">
                    {item.apkSavedCount} APK · {item.dataSavedCount} Data ({item.totalPackages} target)
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
