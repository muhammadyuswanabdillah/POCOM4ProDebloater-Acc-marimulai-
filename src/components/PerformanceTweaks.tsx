import React, { useMemo, useState } from 'react';
import {
  Play,
  Copy,
  Check,
  RotateCcw,
  Gauge,
  Moon,
  ShieldCheck,
  Download,
  Plus,
  Activity,
  Trash2,
  Monitor,
  Terminal,
  FileWarning,
  Sparkles,
  Search,
  RefreshCw,
  Compass,
  ShieldAlert,
} from 'lucide-react';
import {
  COMMON_BACKGROUND_TARGETS,
  DPI_PRESETS,
  ONE_CLICK_SCENARIOS,
  PERFORMANCE_TWEAKS,
  PERMISSION_RULES,
  PerformanceTweak,
  POCO_PACKAGES,
} from '../data/pocoPackages';
import {
  downloadTextFile,
  generateBackgroundLimitScript,
  generatePermissionScript,
} from '../utils/scriptGenerator';
import {
  AppOpEntry,
  BatteryDiagnosticsData,
  ForegroundActivityInfo,
  LargeSdcardFile,
  LogcatEntry,
  SpecialAccessEntry,
  ThermalFpsSnapshot,
} from '../utils/webAdb';
import { isValidPackageId } from '../utils/security';
import {
  DeviceMonitorPanel,
  DeviceHealthMetrics,
  RamProcessItem,
} from './DeviceMonitorPanel';
import {
  JunkAndSideloaderPanel,
  JunkFolderItem,
} from './JunkAndSideloaderPanel';
import { RemoteControlAndTerminalPanel } from './RemoteControlAndTerminalPanel';
import { LogcatViewerPanel } from './LogcatViewerPanel';
import { SystemFixerAndHiddenPanel } from './SystemFixerAndHiddenPanel';
import { useProcessNotification } from './ProcessNotificationContext';

type OptimSubTab =
  | 'tweaks'
  | 'background'
  | 'permissions'
  | 'monitor'
  | 'logcat'
  | 'cleaner'
  | 'remote'
  | 'diagnostics';

interface PerformanceTweaksProps {
  isUsbConnected: boolean;
  isExecuting: boolean;
  userPackages: Set<string> | null;
  displayDensity: { physical: number | null; override: number | null } | null;
  displaySize: { physical: string | null; override: string | null } | null;
  healthMetrics: DeviceHealthMetrics | null;
  batteryDiagnostics: BatteryDiagnosticsData | null;
  ramProcesses: RamProcessItem[] | null;
  thermalFps: ThermalFpsSnapshot | null;
  foregroundActivity: ForegroundActivityInfo | null;
  logcatEntries: LogcatEntry[] | null;
  selectedIds: string[];
  screenshotUrl: string | null;
  recordedVideoUrl: string | null;
  junkItems: JunkFolderItem[] | null;
  largeFiles: LargeSdcardFile[] | null;
  specialAccessEntries: SpecialAccessEntry[] | null;
  wirelessAdbInfo: {
    port: number;
    wifiIp: string | null;
    message: string;
  } | null;
  pingOutput: string | null;
  onConnectUsb: () => void;
  onRefreshDensity: () => void;
  onRefreshDisplaySize: () => void;
  onRunCommands: (title: string, commands: string[]) => Promise<void> | void;
  onRefreshMetrics: () => void;
  onScanBatteryDiagnostics: () => void;
  onScanRamProcesses: () => void;
  onSampleThermalFps: (silent?: boolean) => Promise<void> | void;
  onDetectForeground: (silent?: boolean) => Promise<void> | void;
  onFetchLogcat: (silent?: boolean) => Promise<void> | void;
  onClearLogcat: () => Promise<void> | void;
  onInspectAppOps: (pkgId: string) => Promise<AppOpEntry[]>;
  onToggleAppOp: (
    pkgId: string,
    op: string,
    mode: 'allow' | 'ignore'
  ) => Promise<boolean>;
  onScanSpecialAccess: () => Promise<void> | void;
  onRevokeSpecialAccess: (entry: SpecialAccessEntry) => Promise<void> | void;
  onAddToQueue: (pkgId: string) => void;
  onCaptureScreenshot: () => void;
  onCaptureMirrorFrame: (silent?: boolean) => Promise<void> | void;
  onSendTouchTap: (x: number, y: number) => Promise<void> | void;
  onSendTouchSwipe: (
    x1: number,
    y1: number,
    x2: number,
    y2: number
  ) => Promise<void> | void;
  onRecordScreenMp4: (options: {
    durationSec: number;
    bitrateMbps: number;
    resolution: 'native' | '720p';
  }) => Promise<void> | void;
  onEnableWirelessAdb: (port: number) => Promise<void> | void;
  onRunPingTest: (host: string) => Promise<void> | void;
  onReboot: (target: 'system' | 'recovery' | 'bootloader') => void;
  onScanJunk: () => void;
  onCleanJunkPaths: (paths: string[]) => void;
  onScanLargeFiles: (minSizeMb: number) => void;
  onDownloadLargeFile: (file: LargeSdcardFile) => void;
  onDeleteLargeFile: (file: LargeSdcardFile) => void;
  onBatchInstallApks: (files: FileList) => Promise<
    Array<{ filename: string; ok: boolean; message: string }>
  >;
  onRunTerminalCommand: (cmd: string) => Promise<string | null>;
}

export const PerformanceTweaks: React.FC<PerformanceTweaksProps> = ({
  isUsbConnected,
  isExecuting,
  userPackages,
  displayDensity,
  displaySize,
  healthMetrics,
  batteryDiagnostics,
  ramProcesses,
  thermalFps,
  foregroundActivity,
  logcatEntries,
  selectedIds,
  screenshotUrl,
  recordedVideoUrl,
  junkItems,
  largeFiles,
  specialAccessEntries,
  wirelessAdbInfo,
  pingOutput,
  onConnectUsb,
  onRefreshDensity,
  onRefreshDisplaySize,
  onRunCommands,
  onRefreshMetrics,
  onScanBatteryDiagnostics,
  onScanRamProcesses,
  onSampleThermalFps,
  onDetectForeground,
  onFetchLogcat,
  onClearLogcat,
  onInspectAppOps,
  onToggleAppOp,
  onScanSpecialAccess,
  onRevokeSpecialAccess,
  onAddToQueue,
  onCaptureScreenshot,
  onCaptureMirrorFrame,
  onSendTouchTap,
  onSendTouchSwipe,
  onRecordScreenMp4,
  onEnableWirelessAdb,
  onRunPingTest,
  onReboot,
  onScanJunk,
  onCleanJunkPaths,
  onScanLargeFiles,
  onDownloadLargeFile,
  onDeleteLargeFile,
  onBatchInstallApks,
  onRunTerminalCommand,
}) => {
  const { notifyQuickProcess, confirmAction } = useProcessNotification();
  const [subTab, setSubTab] = useState<OptimSubTab>('tweaks');
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // DPI state
  const [targetDpi, setTargetDpi] = useState<number>(392);

  // Background Limiter state
  const [bgSelected, setBgSelected] = useState<string[]>([
    'com.zhiliaoapp.musically',
    'com.instagram.android',
    'com.facebook.katana',
    'com.shopee.id',
  ]);
  const [customBgPkg, setCustomBgPkg] = useState('');

  // Mass Permission Revoker state
  const [permSelectedApps, setPermSelectedApps] = useState<string[]>([
    'com.miui.gallery',
    'com.android.fileexplorer',
    'com.android.thememanager',
    'com.miui.securitycenter',
  ]);
  const [selectedRuleIds, setSelectedRuleIds] = useState<string[]>([
    'notifications',
    'location',
  ]);
  const [customPermPkg, setCustomPermPkg] = useState('');
  const [inspectPkgInput, setInspectPkgInput] = useState('com.zhiliaoapp.musically');
  const [inspectedOps, setInspectedOps] = useState<AppOpEntry[] | null>(null);
  const [inspectedPkgActive, setInspectedPkgActive] = useState<string>('');

  const availableTargetApps = useMemo(() => {
    const map = new Map<string, string>();
    COMMON_BACKGROUND_TARGETS.forEach((t) => map.set(t.id, t.name));
    if (userPackages) {
      userPackages.forEach((id) => {
        if (!map.has(id)) {
          const matched = POCO_PACKAGES.find((p) => p.id === id);
          map.set(id, matched ? matched.name : id);
        }
      });
    }
    return Array.from(map.entries()).map(([id, name]) => ({ id, name }));
  }, [userPackages]);

  const handleCopyText = async (key: string, text: string) => {
    const confirmed = await confirmAction({
      title: 'Salin Perintah Optimasi ADB?',
      message: 'Baris perintah ADB di bawah akan disalin ke clipboard komputer Anda.',
      details: text,
      confirmLabel: 'Salin Perintah',
    });
    if (!confirmed) return;
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(key);
      setTimeout(() => setCopiedId(null), 1800);
      notifyQuickProcess(
        'Salin Perintah Optimasi',
        'Menyiapkan baris perintah ADB...',
        'Menyalin ke clipboard...',
        'Perintah optimasi berhasil disalin.'
      );
    } catch {
      // Ignore clipboard failure
    }
  };

  const handleCopyTweak = (tweak: PerformanceTweak) => {
    const text = tweak.commands.map((c) => `adb shell ${c}`).join('\n');
    handleCopyText(tweak.id, text);
  };

  const toggleItem = (list: string[], setList: (v: string[]) => void, id: string) => {
    setList(list.includes(id) ? list.filter((x) => x !== id) : [...list, id]);
  };

  const handleAddCustomApp = async (
    val: string,
    setVal: (s: string) => void,
    list: string[],
    setList: (v: string[]) => void
  ) => {
    const clean = val.trim();
    if (!clean || !/^[a-zA-Z0-9_]+(\.[a-zA-Z0-9_]+)+$/.test(clean)) return;
    const confirmed = await confirmAction({
      title: 'Tambahkan Aplikasi ke Daftar Target?',
      message: `Package ID ${clean} akan ditambahkan ke daftar aplikasi target dan langsung dicentang.`,
      confirmLabel: 'Tambahkan',
    });
    if (!confirmed) return;
    if (!list.includes(clean)) setList([...list, clean]);
    setVal('');
  };

  const handleDownloadTweakScript = async (
    processTitle: string,
    filename: string,
    content: string,
    count: number
  ) => {
    const confirmed = await confirmAction({
      title: `Unduh ${processTitle}?`,
      message: `Skrip optimasi untuk ${count} aplikasi terpilih akan diunduh ke komputer Anda.`,
      details: `File: ${filename}`,
      confirmLabel: 'Unduh Skrip',
    });
    if (!confirmed) return;
    downloadTextFile(filename, content);
    notifyQuickProcess(
      processTitle,
      `Menyiapkan skrip untuk ${count} aplikasi...`,
      `Mengunduh ${filename}...`,
      `${filename} selesai diunduh.`
    );
  };

  const handleApplyBackgroundLimit = async (action: 'limit' | 'restore') => {
    if (bgSelected.length === 0) return;
    const cmds: string[] = [];
    bgSelected.forEach((pkg) => {
      if (action === 'limit') {
        cmds.push(`cmd appops set ${pkg} RUN_IN_BACKGROUND ignore`);
        cmds.push(`cmd appops set ${pkg} RUN_ANY_IN_BACKGROUND ignore`);
        cmds.push(`am set-standby-bucket ${pkg} restricted`);
        cmds.push(`am force-stop ${pkg}`);
      } else {
        cmds.push(`cmd appops set ${pkg} RUN_IN_BACKGROUND allow`);
        cmds.push(`cmd appops set ${pkg} RUN_ANY_IN_BACKGROUND allow`);
        cmds.push(`am set-standby-bucket ${pkg} active`);
      }
    });
    await onRunCommands(
      action === 'limit'
        ? `Batasi Background (${bgSelected.length} Aplikasi)`
        : `Pulihkan Background (${bgSelected.length} Aplikasi)`,
      cmds
    );
  };

  const buildPermCommands = (
    pkg: string,
    action: 'revoke' | 'restore'
  ): string[] => {
    const cmds: string[] = [];
    PERMISSION_RULES.forEach((rule) => {
      if (selectedRuleIds.includes(rule.id)) {
        cmds.push(
          ...(action === 'revoke' ? rule.revokeCmds(pkg) : rule.restoreCmds(pkg))
        );
      }
    });
    return cmds;
  };

  const handleApplyPermissions = async (action: 'revoke' | 'restore') => {
    if (permSelectedApps.length === 0 || selectedRuleIds.length === 0) return;
    const cmds: string[] = [];
    permSelectedApps.forEach((pkg) => {
      cmds.push(...buildPermCommands(pkg, action));
    });
    await onRunCommands(
      action === 'revoke'
        ? `Cabut Izin Massal (${permSelectedApps.length} Aplikasi)`
        : `Pulihkan Izin (${permSelectedApps.length} Aplikasi)`,
      cmds
    );
  };

  return (
    <div className="space-y-5">
      <div className="bg-[#12161F] border border-slate-800/90 rounded-xl p-5 sm:p-6">
        <div className="flex flex-col gap-4 pb-5 border-b border-slate-800/80">
          <div>
            <h1 className="text-xl sm:text-2xl font-display font-bold text-slate-50">
              Optimasi Performa, Layar &amp; Pemeliharaan HP
            </h1>
            <p className="text-sm text-slate-300 mt-1 max-w-3xl">
              Sesuaikan refresh rate 90Hz, skala DPI layar, pembatas aplikasi latar belakang, izin sensitif, monitor suhu &amp; RAM, pembersih log MIUI, hingga sideload APK massal tanpa akses root.
            </p>
          </div>

          <div className="flex flex-wrap gap-1 p-1 bg-[#0B0E15] border border-slate-800 rounded-lg self-start">
            <button
              type="button"
              onClick={() => setSubTab('tweaks')}
              className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                subTab === 'tweaks'
                  ? 'bg-amber-400 text-slate-950'
                  : 'text-slate-400 hover:text-slate-100'
              }`}
            >
              <Gauge className="w-3.5 h-3.5 shrink-0" />
              <span>Performa, 90Hz &amp; DPI</span>
            </button>
            <button
              type="button"
              onClick={() => setSubTab('background')}
              className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                subTab === 'background'
                  ? 'bg-amber-400 text-slate-950'
                  : 'text-slate-400 hover:text-slate-100'
              }`}
            >
              <Moon className="w-3.5 h-3.5 shrink-0" />
              <span>Pembatas Background</span>
            </button>
            <button
              type="button"
              onClick={() => setSubTab('permissions')}
              className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                subTab === 'permissions'
                  ? 'bg-amber-400 text-slate-950'
                  : 'text-slate-400 hover:text-slate-100'
              }`}
            >
              <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
              <span>Pembersih Izin Massal</span>
            </button>
            <button
              type="button"
              onClick={() => setSubTab('monitor')}
              className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                subTab === 'monitor'
                  ? 'bg-amber-400 text-slate-950'
                  : 'text-slate-400 hover:text-slate-100'
              }`}
            >
              <Activity className="w-3.5 h-3.5 shrink-0" />
              <span>Monitor HP &amp; Baterai</span>
            </button>
            <button
              type="button"
              onClick={() => setSubTab('logcat')}
              className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                subTab === 'logcat'
                  ? 'bg-amber-400 text-slate-950'
                  : 'text-slate-400 hover:text-slate-100'
              }`}
            >
              <FileWarning className="w-3.5 h-3.5 shrink-0" />
              <span>Live Logcat &amp; Crash</span>
            </button>
            <button
              type="button"
              onClick={() => setSubTab('cleaner')}
              className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                subTab === 'cleaner'
                  ? 'bg-amber-400 text-slate-950'
                  : 'text-slate-400 hover:text-slate-100'
              }`}
            >
              <Trash2 className="w-3.5 h-3.5 shrink-0" />
              <span>Log &amp; Sideloader</span>
            </button>
            <button
              type="button"
              onClick={() => setSubTab('remote')}
              className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                subTab === 'remote'
                  ? 'bg-amber-400 text-slate-950'
                  : 'text-slate-400 hover:text-slate-100'
              }`}
            >
              <Terminal className="w-3.5 h-3.5 shrink-0" />
              <span>Kontrol &amp; Terminal</span>
            </button>
            <button
              type="button"
              onClick={() => setSubTab('diagnostics')}
              className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                subTab === 'diagnostics'
                  ? 'bg-amber-400 text-slate-950'
                  : 'text-slate-400 hover:text-slate-100'
              }`}
            >
              <Compass className="w-3.5 h-3.5 shrink-0" />
              <span>Menu Rahasia &amp; Wi-Fi ADB</span>
            </button>
          </div>
        </div>

        {/* === SUB-TAB 1: TWEAKS, 90HZ, SCENARIOS & DPI === */}
        {subTab === 'tweaks' && (
          <div className="pt-5 space-y-6">
            {/* 1-Click Scenario Profiles & Rollback */}
            <div className="border border-slate-800 bg-[#0D1018] rounded-xl p-5 space-y-4">
              <div>
                <div className="flex items-center gap-2 text-xs font-medium text-amber-300">
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>Skenario Otomatis &amp; Pemulihan Total</span>
                </div>
                <h2 className="text-base font-semibold text-slate-100 mt-1">
                  Profil 1-Klik &amp; Rollback ke Pengaturan Pabrik
                </h2>
                <p className="text-xs text-slate-400 mt-1 max-w-2xl leading-relaxed">
                  Gabungkan pengaturan resolusi, 90Hz, animasi, Doze baterai, dan DNS AdGuard sekaligus dalam satu klik, atau kembalikan seluruh tweak ke setelan pabrik POCO M4 Pro kapan saja.
                </p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                {ONE_CLICK_SCENARIOS.map((sc) => {
                  const borderTone =
                    sc.tone === 'danger'
                      ? 'border-red-500/40 bg-red-500/[0.04]'
                      : sc.tone === 'emerald'
                      ? 'border-emerald-500/40 bg-emerald-500/[0.04]'
                      : sc.tone === 'sky'
                      ? 'border-sky-500/40 bg-sky-500/[0.04]'
                      : 'border-amber-400/40 bg-amber-400/[0.04]';

                  const btnTone =
                    sc.tone === 'danger'
                      ? 'bg-red-500 text-white hover:bg-red-400'
                      : sc.tone === 'emerald'
                      ? 'bg-emerald-400 text-slate-950 hover:bg-emerald-300'
                      : sc.tone === 'sky'
                      ? 'bg-sky-400 text-slate-950 hover:bg-sky-300'
                      : 'bg-amber-400 text-slate-950 hover:bg-amber-300';

                  return (
                    <div
                      key={sc.id}
                      className={`rounded-xl border p-4 flex flex-col justify-between gap-3.5 ${borderTone}`}
                    >
                      <div className="space-y-2">
                        <div className="flex items-center justify-between gap-2 text-[11px]">
                          <span className="font-semibold text-slate-300">
                            {sc.badge}
                          </span>
                          <span className="text-slate-400">{sc.impact}</span>
                        </div>
                        <h3 className="text-sm font-semibold text-slate-100">
                          {sc.title}
                        </h3>
                        <p className="text-xs text-slate-400 leading-relaxed">
                          {sc.summary}
                        </p>
                        <ul className="space-y-1 pt-1">
                          {sc.highlights.map((hl) => (
                            <li
                              key={hl}
                              className="text-[11px] text-slate-300 flex items-start gap-1.5"
                            >
                              <span className="text-amber-400 font-bold">·</span>
                              <span>{hl}</span>
                            </li>
                          ))}
                        </ul>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-800/70">
                        {isUsbConnected && (
                          <button
                            type="button"
                            disabled={isExecuting}
                            onClick={async () => {
                              await onRunCommands(sc.title, sc.commands);
                              onRefreshDensity();
                              onRefreshDisplaySize();
                            }}
                            className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors cursor-pointer disabled:opacity-50 whitespace-nowrap ${btnTone}`}
                          >
                            {sc.id === 'factory-rollback' ? (
                              <RotateCcw className="w-3.5 h-3.5" />
                            ) : (
                              <Play className="w-3.5 h-3.5" />
                            )}
                            <span>Terapkan 1-Klik</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() =>
                            handleCopyText(
                              `scenario-${sc.id}`,
                              sc.commands.map((c) => `adb shell ${c}`).join('\n')
                            )
                          }
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg bg-slate-100 text-slate-950 hover:bg-white transition-colors cursor-pointer whitespace-nowrap"
                        >
                          {copiedId === `scenario-${sc.id}` ? (
                            <>
                              <Check className="w-3.5 h-3.5 text-emerald-700" />
                              <span>Tersalin</span>
                            </>
                          ) : (
                            <>
                              <Copy className="w-3.5 h-3.5" />
                              <span>Salin Perintah</span>
                            </>
                          )}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Interactive Display DPI Tuner */}
            <div className="border border-slate-800 bg-[#0D1018] rounded-xl p-5 space-y-4">
              <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
                <div>
                  <div className="flex flex-wrap items-center gap-x-2 text-xs text-slate-400">
                    <span className="font-medium text-slate-200">
                      Penyesuaian Layar (DPI)
                    </span>
                    {displayDensity && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono text-amber-300">
                          Fisik: {displayDensity.physical ?? '-'} DPI
                          {displayDensity.override
                            ? ` (Aktif: ${displayDensity.override} DPI)`
                            : ' (Bawaan)'}
                        </span>
                      </>
                    )}
                  </div>
                  <h2 className="text-base font-semibold text-slate-100 mt-1">
                    Atur Kerapatan Layar POCO M4 Pro ({targetDpi} DPI)
                  </h2>
                  <p className="text-xs text-slate-400 mt-1 max-w-2xl leading-relaxed">
                    Angka DPI lebih rendah membuat tampilan antarmuka lebih ringkas sehingga muat lebih banyak konten di layar. Angka lebih tinggi memperbesar teks dan ikon.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  {isUsbConnected && (
                    <>
                      <button
                        type="button"
                        onClick={async () => {
                          await onRunCommands(`Ubah DPI ke ${targetDpi}`, [
                            `wm density ${targetDpi}`,
                          ]);
                          onRefreshDensity();
                        }}
                        disabled={isExecuting}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg bg-amber-400 text-slate-950 hover:bg-amber-300 transition-colors cursor-pointer disabled:opacity-50 whitespace-nowrap"
                      >
                        <Play className="w-3.5 h-3.5 shrink-0" />
                        <span>Terapkan {targetDpi} DPI</span>
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          await onRunCommands('Reset DPI Bawaan', [
                            'wm density reset',
                          ]);
                          onRefreshDensity();
                        }}
                        disabled={isExecuting}
                        className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-slate-700 bg-[#0B0E15] text-slate-200 hover:border-slate-500 transition-colors cursor-pointer disabled:opacity-50 whitespace-nowrap"
                      >
                        <RotateCcw className="w-3.5 h-3.5 shrink-0" />
                        <span>Reset Bawaan</span>
                      </button>
                    </>
                  )}
                  <button
                    type="button"
                    onClick={() =>
                      handleCopyText('dpi-cmd', `adb shell wm density ${targetDpi}`)
                    }
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg bg-slate-100 text-slate-950 hover:bg-white transition-colors cursor-pointer whitespace-nowrap"
                  >
                    {copiedId === 'dpi-cmd' ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-emerald-700" />
                        <span>Tersalin</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" />
                        <span>Salin Perintah</span>
                      </>
                    )}
                  </button>
                </div>
              </div>

              <div className="space-y-3">
                <div className="flex items-center gap-4">
                  <input
                    type="range"
                    min={320}
                    max={520}
                    step={2}
                    value={targetDpi}
                    onChange={(e) => setTargetDpi(Number(e.target.value))}
                    aria-label="Slider DPI layar"
                    className="flex-1 accent-amber-400 cursor-pointer"
                  />
                  <span className="text-sm font-mono font-semibold text-amber-400 tabular-nums w-20 text-right">
                    {targetDpi} DPI
                  </span>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {DPI_PRESETS.map((preset) => (
                    <button
                      key={preset.dpi}
                      type="button"
                      onClick={() => setTargetDpi(preset.dpi)}
                      className={`text-left p-2.5 rounded-lg border transition-colors cursor-pointer ${
                        targetDpi === preset.dpi
                          ? 'border-amber-400 bg-amber-400/10'
                          : 'border-slate-800 bg-[#0B0E15] hover:border-slate-700'
                      }`}
                    >
                      <div className="text-xs font-semibold text-slate-100 tabular-nums">
                        {preset.label}
                      </div>
                      <div className="text-[11px] text-slate-400 mt-0.5">
                        {preset.note}
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Gaming Display Resolution Switcher (720p HD+ vs FHD+ Native) */}
            <div className="border border-slate-800 bg-[#0D1018] rounded-xl p-5 space-y-3">
              <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
                <div>
                  <div className="flex flex-wrap items-center gap-x-2 text-xs text-slate-400">
                    <span className="inline-flex items-center gap-1.5 font-medium text-slate-200">
                      <Monitor className="w-3.5 h-3.5 text-amber-400" />
                      <span>Resolusi Layar Gaming (HD+ 720p)</span>
                    </span>
                    {displaySize && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono text-amber-300 tabular-nums">
                          Fisik: {displaySize.physical ?? '1080x2400'}
                          {displaySize.override
                            ? ` (Aktif: ${displaySize.override})`
                            : ' (Bawaan FHD+)'}
                        </span>
                      </>
                    )}
                  </div>
                  <h2 className="text-base font-semibold text-slate-100 mt-1">
                    Turunkan Resolusi ke 720×1600 untuk FPS Lebih Stabil &amp; Hemat Baterai
                  </h2>
                  <p className="text-xs text-slate-400 mt-1 max-w-2xl leading-relaxed">
                    Mengurangi beban GPU Helio G96 / Dimensity 810 saat bermain game berat (Genshin, PUBG, Mobile Legends) dengan menurunkan resolusi sementara dari FHD+ ke HD+. Kembalikan ke FHD+ kapan saja dengan satu klik.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  {isUsbConnected && (
                    <>
                      <button
                        type="button"
                        disabled={isExecuting}
                        onClick={async () => {
                          await onRunCommands('Aktifkan Mode Resolusi Gaming (720×1600)', [
                            'wm size 720x1600',
                          ]);
                          onRefreshDisplaySize();
                        }}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg bg-amber-400 text-slate-950 hover:bg-amber-300 transition-colors cursor-pointer disabled:opacity-50 whitespace-nowrap"
                      >
                        <Play className="w-3.5 h-3.5 shrink-0" />
                        <span>Mode Gaming (720p)</span>
                      </button>
                      <button
                        type="button"
                        disabled={isExecuting}
                        onClick={async () => {
                          await onRunCommands('Reset Resolusi FHD+ Bawaan', [
                            'wm size reset',
                          ]);
                          onRefreshDisplaySize();
                        }}
                        className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-slate-700 bg-[#0B0E15] text-slate-200 hover:border-slate-500 transition-colors cursor-pointer disabled:opacity-50 whitespace-nowrap"
                      >
                        <RotateCcw className="w-3.5 h-3.5 shrink-0" />
                        <span>Reset FHD+</span>
                      </button>
                    </>
                  )}
                  <button
                    type="button"
                    onClick={() =>
                      handleCopyText(
                        'res-gaming',
                        'adb shell wm size 720x1600\n# Untuk kembali ke FHD+:\nadb shell wm size reset'
                      )
                    }
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg bg-slate-100 text-slate-950 hover:bg-white transition-colors cursor-pointer whitespace-nowrap"
                  >
                    {copiedId === 'res-gaming' ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-emerald-700" />
                        <span>Tersalin</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" />
                        <span>Salin Perintah</span>
                      </>
                    )}
                  </button>
                </div>
              </div>
            </div>

            {/* Standard Performance Tweaks + 90Hz */}
            <div className="divide-y divide-slate-800/80">
              {PERFORMANCE_TWEAKS.map((tweak) => (
                <div key={tweak.id} className="py-5 space-y-3">
                  <div className="flex flex-col lg:flex-row lg:items-start lg:justify-between gap-3">
                    <div>
                      <div className="flex flex-wrap items-center gap-x-2 text-xs text-slate-400">
                        <span className="font-medium text-slate-300">
                          {tweak.category}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="text-emerald-400 font-medium">
                          {tweak.impact}
                        </span>
                      </div>
                      <h2 className="text-base font-semibold text-slate-100 mt-1">
                        {tweak.title}
                      </h2>
                      <p className="text-xs text-slate-300 mt-1 max-w-2xl leading-relaxed">
                        {tweak.description}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      {isUsbConnected && (
                        <button
                          type="button"
                          onClick={() => onRunCommands(tweak.title, tweak.commands)}
                          disabled={isExecuting}
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg bg-amber-400 text-slate-950 hover:bg-amber-300 transition-colors cursor-pointer disabled:opacity-50 whitespace-nowrap"
                        >
                          <Play className="w-3.5 h-3.5 shrink-0" />
                          <span>Terapkan via USB</span>
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => handleCopyTweak(tweak)}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg bg-slate-100 text-slate-950 hover:bg-white transition-colors cursor-pointer whitespace-nowrap"
                      >
                        {copiedId === tweak.id ? (
                          <>
                            <Check className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
                            <span>Tersalin</span>
                          </>
                        ) : (
                          <>
                            <Copy className="w-3.5 h-3.5 shrink-0" />
                            <span>Salin Perintah</span>
                          </>
                        )}
                      </button>

                      {isUsbConnected && tweak.revertCommands.length > 0 && (
                        <button
                          type="button"
                          onClick={() =>
                            onRunCommands(
                              `Kembalikan: ${tweak.title}`,
                              tweak.revertCommands
                            )
                          }
                          disabled={isExecuting}
                          className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-slate-700 bg-[#0B0E15] text-slate-200 hover:border-slate-500 transition-colors cursor-pointer disabled:opacity-50 whitespace-nowrap"
                        >
                          <RotateCcw className="w-3.5 h-3.5 shrink-0" />
                          <span>Default</span>
                        </button>
                      )}
                    </div>
                  </div>

                  <pre className="p-3 bg-[#07090D] border border-slate-800 text-amber-300 rounded-lg text-xs font-mono overflow-x-auto">
                    {tweak.commands.map((c) => `adb shell ${c}`).join('\n')}
                  </pre>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* === SUB-TAB 2: BACKGROUND & BATTERY LIMITER === */}
        {subTab === 'background' && (
          <div className="pt-5 space-y-5">
            <div className="p-4 rounded-xl bg-[#0D1018] border border-slate-800 space-y-2">
              <h2 className="text-sm font-semibold text-slate-100">
                Pembatas Aplikasi Latar Belakang (Battery &amp; RAM Saver)
              </h2>
              <p className="text-xs text-slate-400 leading-relaxed max-w-3xl">
                Cocok untuk aplikasi belanja atau media sosial yang tetap ingin Anda simpan tetapi boros RAM dan baterai di latar belakang. Perintah ini mengatur <code className="font-mono text-amber-300">RUN_IN_BACKGROUND ignore</code>, memindahkan ke <code className="font-mono text-amber-300">standby-bucket restricted</code>, dan menghentikan proses yang aktif.
              </p>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3">
              <span className="text-xs font-medium text-slate-300 tabular-nums">
                {bgSelected.length} aplikasi dipilih untuk dibatasi
              </span>
              <div className="flex flex-wrap items-center gap-2">
                {isUsbConnected && (
                  <>
                    <button
                      type="button"
                      disabled={bgSelected.length === 0 || isExecuting}
                      onClick={() => handleApplyBackgroundLimit('limit')}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg bg-amber-400 text-slate-950 hover:bg-amber-300 transition-colors disabled:opacity-45 cursor-pointer whitespace-nowrap"
                    >
                      <Play className="w-3.5 h-3.5" />
                      <span>Batasi Terpilih via USB</span>
                    </button>
                    <button
                      type="button"
                      disabled={bgSelected.length === 0 || isExecuting}
                      onClick={() => handleApplyBackgroundLimit('restore')}
                      className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-slate-700 bg-[#0B0E15] text-slate-200 hover:border-slate-500 transition-colors disabled:opacity-45 cursor-pointer whitespace-nowrap"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>Pulihkan Normal</span>
                    </button>
                  </>
                )}
                <button
                  type="button"
                  disabled={bgSelected.length === 0}
                  onClick={() =>
                    handleDownloadTweakScript(
                      'Skrip Pembatas Background (.BAT)',
                      'poco-m4-pro-batasi-background.bat',
                      generateBackgroundLimitScript(bgSelected, 'limit', 'bat'),
                      bgSelected.length
                    )
                  }
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg bg-slate-100 text-slate-950 hover:bg-white transition-colors disabled:opacity-45 cursor-pointer whitespace-nowrap"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Skrip (.bat)</span>
                </button>
                <button
                  type="button"
                  disabled={bgSelected.length === 0}
                  onClick={() =>
                    handleDownloadTweakScript(
                      'Skrip Pembatas Background (.SH)',
                      'poco-m4-pro-batasi-background.sh',
                      generateBackgroundLimitScript(bgSelected, 'limit', 'sh'),
                      bgSelected.length
                    )
                  }
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg border border-slate-700 bg-[#0B0E15] text-slate-200 hover:border-slate-500 transition-colors disabled:opacity-45 cursor-pointer whitespace-nowrap"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Skrip (.sh)</span>
                </button>
              </div>
            </div>

            {/* App selector grid */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 max-h-80 overflow-y-auto pr-1">
              {availableTargetApps.map((app) => {
                const checked = bgSelected.includes(app.id);
                return (
                  <label
                    key={app.id}
                    className={`flex items-start gap-3 p-3 rounded-lg border cursor-pointer transition-colors ${
                      checked
                        ? 'border-amber-400/70 bg-amber-400/[0.08]'
                        : 'border-slate-800 bg-[#0D1018] hover:border-slate-700'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() =>
                        toggleItem(bgSelected, setBgSelected, app.id)
                      }
                      className="mt-0.5 w-4 h-4 rounded border-slate-600 bg-[#0B0E15] accent-amber-400 cursor-pointer"
                    />
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-slate-100 truncate">
                        {app.name}
                      </div>
                      <div className="text-[11px] font-mono text-slate-400 truncate">
                        {app.id}
                      </div>
                    </div>
                  </label>
                );
              })}
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                handleAddCustomApp(
                  customBgPkg,
                  setCustomBgPkg,
                  bgSelected,
                  setBgSelected
                );
              }}
              className="flex flex-col sm:flex-row gap-2"
            >
              <input
                type="text"
                value={customBgPkg}
                onChange={(e) => setCustomBgPkg(e.target.value)}
                placeholder="Tambah package ID lain (contoh: com.whatsapp)..."
                className="flex-1 px-3 py-2 text-xs font-mono bg-[#0B0E15] border border-slate-800 rounded-lg text-slate-100 placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-amber-400"
              />
              <button
                type="submit"
                className="inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg bg-slate-100 text-slate-950 hover:bg-white cursor-pointer whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Tambah</span>
              </button>
            </form>
          </div>
        )}

        {/* === SUB-TAB 3: MASS PERMISSION REVOKER === */}
        {subTab === 'permissions' && (
          <div className="pt-5 space-y-5">
            <div className="p-4 rounded-xl bg-[#0D1018] border border-slate-800 space-y-2">
              <h2 className="text-sm font-semibold text-slate-100">
                Pembersih &amp; Reset Izin Aplikasi Massal (AppOps Guard)
              </h2>
              <p className="text-xs text-slate-400 leading-relaxed max-w-3xl">
                Untuk aplikasi bawaan atau pihak ketiga yang tetap Anda pakai (seperti Galeri, File Manager, Themes, atau e-commerce), Anda dapat mencabut izin notifikasi promo, pelacakan lokasi latar belakang, kamera/mikrofon, maupun akses kontak secara massal.
              </p>
            </div>

            {/* Step 1: Select permissions to strip */}
            <div className="space-y-2.5">
              <div className="text-xs font-semibold text-slate-200">
                1. Pilih Izin yang Ingin Dibatasi
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {PERMISSION_RULES.map((rule) => {
                  const active = selectedRuleIds.includes(rule.id);
                  return (
                    <label
                      key={rule.id}
                      className={`flex items-start gap-3 p-3.5 rounded-lg border cursor-pointer transition-colors ${
                        active
                          ? 'border-amber-400/70 bg-amber-400/[0.08]'
                          : 'border-slate-800 bg-[#0D1018] hover:border-slate-700'
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={active}
                        onChange={() =>
                          toggleItem(
                            selectedRuleIds,
                            setSelectedRuleIds,
                            rule.id
                          )
                        }
                        className="mt-0.5 w-4 h-4 rounded border-slate-600 bg-[#0B0E15] accent-amber-400 cursor-pointer"
                      />
                      <div>
                        <div className="text-xs font-semibold text-slate-100">
                          {rule.label}
                        </div>
                        <div className="text-[11px] text-slate-400 mt-0.5 leading-relaxed">
                          {rule.description}
                        </div>
                      </div>
                    </label>
                  );
                })}
              </div>
            </div>

            {/* Step 2: Select Target Apps */}
            <div className="space-y-2.5">
              <div className="text-xs font-semibold text-slate-200">
                2. Pilih Aplikasi Target ({permSelectedApps.length} dipilih)
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 max-h-64 overflow-y-auto pr-1">
                {availableTargetApps.map((app) => {
                  const checked = permSelectedApps.includes(app.id);
                  return (
                    <label
                      key={app.id}
                      className={`flex items-start gap-3 p-3 rounded-lg border cursor-pointer transition-colors ${
                        checked
                          ? 'border-amber-400/70 bg-amber-400/[0.08]'
                          : 'border-slate-800 bg-[#0D1018] hover:border-slate-700'
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() =>
                          toggleItem(
                            permSelectedApps,
                            setPermSelectedApps,
                            app.id
                          )
                        }
                        className="mt-0.5 w-4 h-4 rounded border-slate-600 bg-[#0B0E15] accent-amber-400 cursor-pointer"
                      />
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-slate-100 truncate">
                          {app.name}
                        </div>
                        <div className="text-[11px] font-mono text-slate-400 truncate">
                          {app.id}
                        </div>
                      </div>
                    </label>
                  );
                })}
              </div>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  handleAddCustomApp(
                    customPermPkg,
                    setCustomPermPkg,
                    permSelectedApps,
                    setPermSelectedApps
                  );
                }}
                className="flex flex-col sm:flex-row gap-2"
              >
                <input
                  type="text"
                  value={customPermPkg}
                  onChange={(e) => setCustomPermPkg(e.target.value)}
                  placeholder="Tambah package ID lain (contoh: com.tokopedia.tkpd)..."
                  className="flex-1 px-3 py-2 text-xs font-mono bg-[#0B0E15] border border-slate-800 rounded-lg text-slate-100 placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-amber-400"
                />
                <button
                  type="submit"
                  className="inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg bg-slate-100 text-slate-950 hover:bg-white cursor-pointer whitespace-nowrap"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Tambah</span>
                </button>
              </form>
            </div>

            {/* Action Bar */}
            <div className="pt-2 flex flex-wrap items-center gap-2 border-t border-slate-800">
              {isUsbConnected && (
                <>
                  <button
                    type="button"
                    disabled={
                      permSelectedApps.length === 0 ||
                      selectedRuleIds.length === 0 ||
                      isExecuting
                    }
                    onClick={() => handleApplyPermissions('revoke')}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg bg-amber-400 text-slate-950 hover:bg-amber-300 transition-colors disabled:opacity-45 cursor-pointer whitespace-nowrap"
                  >
                    <Play className="w-3.5 h-3.5" />
                    <span>Cabut Izin Terpilih via USB</span>
                  </button>
                  <button
                    type="button"
                    disabled={
                      permSelectedApps.length === 0 ||
                      selectedRuleIds.length === 0 ||
                      isExecuting
                    }
                    onClick={() => handleApplyPermissions('restore')}
                    className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-slate-700 bg-[#0B0E15] text-slate-200 hover:border-slate-500 transition-colors disabled:opacity-45 cursor-pointer whitespace-nowrap"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>Pulihkan Izin</span>
                  </button>
                </>
              )}

              <button
                type="button"
                disabled={
                  permSelectedApps.length === 0 || selectedRuleIds.length === 0
                }
                onClick={() =>
                  handleDownloadTweakScript(
                    'Skrip Pembersih Izin (.BAT)',
                    'poco-m4-pro-cabut-izin.bat',
                    generatePermissionScript(
                      permSelectedApps,
                      (pkg) => buildPermCommands(pkg, 'revoke'),
                      'bat'
                    ),
                    permSelectedApps.length
                  )
                }
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg bg-slate-100 text-slate-950 hover:bg-white transition-colors disabled:opacity-45 cursor-pointer whitespace-nowrap"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Skrip (.bat)</span>
              </button>

              <button
                type="button"
                disabled={
                  permSelectedApps.length === 0 || selectedRuleIds.length === 0
                }
                onClick={() =>
                  handleDownloadTweakScript(
                    'Skrip Pembersih Izin (.SH)',
                    'poco-m4-pro-cabut-izin.sh',
                    generatePermissionScript(
                      permSelectedApps,
                      (pkg) => buildPermCommands(pkg, 'revoke'),
                      'sh'
                    ),
                    permSelectedApps.length
                  )
                }
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg border border-slate-700 bg-[#0B0E15] text-slate-200 hover:border-slate-500 transition-colors disabled:opacity-45 cursor-pointer whitespace-nowrap"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Skrip (.sh)</span>
              </button>
            </div>

            {/* Live Per-App AppOps Inspector */}
            <div className="border border-slate-800 bg-[#0D1018] rounded-xl p-5 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 pb-3 border-b border-slate-800/80">
                <div>
                  <h3 className="text-sm font-semibold text-slate-100">
                    Audit Status AppOps Per Aplikasi (Real-Time via USB)
                  </h3>
                  <p className="text-xs text-slate-400 mt-0.5">
                    Periksa izin sensitif yang sedang aktif pada satu aplikasi tertentu dan ubah langsung statusnya (Izinkan / Blokir).
                  </p>
                </div>
              </div>

              <div className="flex flex-col sm:flex-row gap-2">
                <div className="relative flex-1">
                  <Search className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={inspectPkgInput}
                    onChange={(e) => setInspectPkgInput(e.target.value)}
                    placeholder="Masukkan package ID (misal: com.zhiliaoapp.musically)"
                    className="w-full pl-8 pr-3 py-2 text-xs font-mono bg-[#0B0E15] border border-slate-800 rounded-lg text-slate-100 placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-amber-400"
                  />
                </div>
                <button
                  type="button"
                  disabled={!isUsbConnected || isExecuting || !isValidPackageId(inspectPkgInput)}
                  onClick={async () => {
                    const clean = inspectPkgInput.trim();
                    const res = await onInspectAppOps(clean);
                    setInspectedPkgActive(clean);
                    setInspectedOps(res);
                  }}
                  className="inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg bg-amber-400 text-slate-950 hover:bg-amber-300 transition-colors disabled:opacity-45 cursor-pointer whitespace-nowrap"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>Periksa Status AppOps</span>
                </button>
              </div>

              {!isUsbConnected && (
                <p className="text-xs text-slate-400">
                  Hubungkan perangkat melalui USB untuk membaca dan mengubah status izin AppOps secara langsung.
                </p>
              )}

              {inspectedOps && inspectedPkgActive && (
                <div className="space-y-2">
                  <div className="text-xs text-slate-300">
                    Menampilkan 13 izin sensitif untuk{' '}
                    <code className="font-mono text-amber-300">{inspectedPkgActive}</code>
                  </div>
                  <div className="divide-y divide-slate-800/70 rounded-lg border border-slate-800 bg-[#0B0E15] px-3 max-h-80 overflow-y-auto">
                    {inspectedOps.map((entry) => {
                      const isBlocked =
                        entry.mode === 'ignore' || entry.mode === 'deny';
                      return (
                        <div
                          key={entry.op}
                          className="py-2.5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2"
                        >
                          <div className="min-w-0">
                            <div className="text-xs font-semibold text-slate-100">
                              {entry.label}
                            </div>
                            <div className="text-[11px] font-mono text-slate-400">
                              {entry.op} · Status:{' '}
                              <span
                                className={
                                  isBlocked
                                    ? 'text-emerald-400 font-semibold'
                                    : 'text-amber-300 font-semibold'
                                }
                              >
                                {entry.mode}
                              </span>
                            </div>
                          </div>
                          <div className="flex items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              disabled={isExecuting || isBlocked}
                              onClick={async () => {
                                const ok = await onToggleAppOp(
                                  inspectedPkgActive,
                                  entry.op,
                                  'ignore'
                                );
                                if (ok) {
                                  const refreshed = await onInspectAppOps(
                                    inspectedPkgActive
                                  );
                                  setInspectedOps(refreshed);
                                }
                              }}
                              className="px-2.5 py-1 text-[11px] font-semibold rounded border border-red-500/40 bg-red-500/10 text-red-300 hover:bg-red-500/20 disabled:opacity-40 cursor-pointer"
                            >
                              Blokir
                            </button>
                            <button
                              type="button"
                              disabled={isExecuting || entry.mode === 'allow'}
                              onClick={async () => {
                                const ok = await onToggleAppOp(
                                  inspectedPkgActive,
                                  entry.op,
                                  'allow'
                                );
                                if (ok) {
                                  const refreshed = await onInspectAppOps(
                                    inspectedPkgActive
                                  );
                                  setInspectedOps(refreshed);
                                }
                              }}
                              className="px-2.5 py-1 text-[11px] font-semibold rounded border border-emerald-500/40 bg-emerald-500/10 text-emerald-300 hover:bg-emerald-500/20 disabled:opacity-40 cursor-pointer"
                            >
                              Izinkan
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>

            {/* Special Access Auditor: Accessibility, Notification Listener & Device Admin */}
            <div className="border border-slate-800 bg-[#0D1018] rounded-xl p-5 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-3 border-b border-slate-800/80">
                <div>
                  <h3 className="text-sm font-semibold text-slate-100 flex items-center gap-2">
                    <ShieldAlert className="w-4 h-4 text-amber-400" />
                    <span>
                      Audit Izin Spesial (Accessibility, Notification Listener &amp; Device Admin)
                    </span>
                  </h3>
                  <p className="text-xs text-slate-400 mt-0.5 max-w-2xl">
                    Periksa layanan dengan hak akses tingkat tinggi yang kerap membuat aplikasi terus berjalan di latar belakang atau sulit ditutup, lalu cabut secara instan via ADB.
                  </p>
                </div>
                <button
                  type="button"
                  disabled={!isUsbConnected || isExecuting}
                  onClick={() => onScanSpecialAccess()}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg bg-amber-400 text-slate-950 hover:bg-amber-300 transition-colors disabled:opacity-45 cursor-pointer whitespace-nowrap self-start sm:self-auto"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>Pindai Izin Spesial</span>
                </button>
              </div>

              {!isUsbConnected ? (
                <p className="text-xs text-slate-400">
                  Hubungkan USB untuk memeriksa daftar layanan Accessibility, pembaca notifikasi, dan Device Admin aktif di HP.
                </p>
              ) : specialAccessEntries === null ? (
                <p className="text-xs text-slate-400">
                  Klik &ldquo;Pindai Izin Spesial&rdquo; untuk membaca layanan sensitif aktif di sistem POCO M4 Pro.
                </p>
              ) : specialAccessEntries.length === 0 ? (
                <p className="text-xs text-emerald-400 font-medium">
                  Bersih! Tidak ada layanan Accessibility, Notification Listener, maupun Device Admin eksternal yang aktif.
                </p>
              ) : (
                <div className="divide-y divide-slate-800/70 rounded-lg border border-slate-800 bg-[#0B0E15] px-3.5 max-h-72 overflow-y-auto">
                  {specialAccessEntries.map((item) => {
                    const kindLabel =
                      item.kind === 'accessibility'
                        ? 'Accessibility Service'
                        : item.kind === 'notification'
                        ? 'Pembaca Notifikasi'
                        : 'Device Admin';
                    const kindTone =
                      item.kind === 'device_admin'
                        ? 'text-red-400'
                        : item.kind === 'accessibility'
                        ? 'text-amber-300'
                        : 'text-sky-400';

                    return (
                      <div
                        key={`${item.kind}-${item.component}`}
                        className="py-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5"
                      >
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-x-2 text-xs">
                            <span className={`font-semibold ${kindTone}`}>
                              {kindLabel}
                            </span>
                            <span aria-hidden="true" className="text-slate-600">·</span>
                            <span className="font-semibold text-slate-100">
                              {item.packageId}
                            </span>
                          </div>
                          <div className="text-[11px] font-mono text-slate-400 truncate mt-0.5">
                            {item.component}
                          </div>
                        </div>
                        <button
                          type="button"
                          disabled={isExecuting}
                          onClick={() => onRevokeSpecialAccess(item)}
                          className="inline-flex items-center gap-1 px-3 py-1.5 text-[11px] font-semibold rounded-md border border-red-500/40 bg-red-500/10 text-red-300 hover:bg-red-500/20 disabled:opacity-45 cursor-pointer whitespace-nowrap self-start sm:self-auto"
                        >
                          <span>Cabut Akses</span>
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        )}

        {/* === SUB-TAB 4: DEVICE MONITOR, BATTERY DIAGNOSTICS, POWER & SCREENSHOT === */}
        {subTab === 'monitor' && (
          <DeviceMonitorPanel
            isUsbConnected={isUsbConnected}
            isExecuting={isExecuting}
            metrics={healthMetrics}
            batteryDiagnostics={batteryDiagnostics}
            ramProcesses={ramProcesses}
            thermalFps={thermalFps}
            foregroundActivity={foregroundActivity}
            selectedIds={selectedIds}
            screenshotUrl={screenshotUrl}
            onConnectUsb={onConnectUsb}
            onRefreshMetrics={onRefreshMetrics}
            onScanBatteryDiagnostics={onScanBatteryDiagnostics}
            onScanRamProcesses={onScanRamProcesses}
            onSampleThermalFps={onSampleThermalFps}
            onDetectForeground={onDetectForeground}
            onRunCommands={onRunCommands}
            onAddToQueue={onAddToQueue}
            onCaptureScreenshot={onCaptureScreenshot}
            onReboot={onReboot}
          />
        )}

        {/* === SUB-TAB 5: LIVE LOGCAT & CRASH INSPECTOR === */}
        {subTab === 'logcat' && (
          <LogcatViewerPanel
            isUsbConnected={isUsbConnected}
            isExecuting={isExecuting}
            entries={logcatEntries}
            onConnectUsb={onConnectUsb}
            onFetchLogcat={onFetchLogcat}
            onClearLogcat={onClearLogcat}
          />
        )}

        {/* === SUB-TAB 6: JUNK CLEANER, REPLACEMENTS & BATCH SIDELOADER === */}
        {subTab === 'cleaner' && (
          <JunkAndSideloaderPanel
            isUsbConnected={isUsbConnected}
            isExecuting={isExecuting}
            junkItems={junkItems}
            largeFiles={largeFiles}
            onScanJunk={onScanJunk}
            onCleanJunkPaths={onCleanJunkPaths}
            onScanLargeFiles={onScanLargeFiles}
            onDownloadLargeFile={onDownloadLargeFile}
            onDeleteLargeFile={onDeleteLargeFile}
            onBatchInstallApks={onBatchInstallApks}
          />
        )}

        {/* === SUB-TAB 7: REMOTE INPUT & INTERACTIVE ADB SHELL === */}
        {subTab === 'remote' && (
          <RemoteControlAndTerminalPanel
            isUsbConnected={isUsbConnected}
            isExecuting={isExecuting}
            screenshotUrl={screenshotUrl}
            recordedVideoUrl={recordedVideoUrl}
            displaySize={displaySize}
            onConnectUsb={onConnectUsb}
            onRunCommands={onRunCommands}
            onRunTerminalCommand={onRunTerminalCommand}
            onCaptureMirrorFrame={onCaptureMirrorFrame}
            onSendTouchTap={onSendTouchTap}
            onSendTouchSwipe={onSendTouchSwipe}
            onRecordScreenMp4={onRecordScreenMp4}
          />
        )}

        {/* === SUB-TAB 8: HIDDEN MIUI MENUS, WIRELESS ADB & SYSTEM FIXER === */}
        {subTab === 'diagnostics' && (
          <SystemFixerAndHiddenPanel
            isUsbConnected={isUsbConnected}
            isExecuting={isExecuting}
            wirelessAdbInfo={wirelessAdbInfo}
            pingOutput={pingOutput}
            onConnectUsb={onConnectUsb}
            onRunCommands={onRunCommands}
            onEnableWirelessAdb={onEnableWirelessAdb}
            onRunPingTest={onRunPingTest}
          />
        )}
      </div>
    </div>
  );
};
