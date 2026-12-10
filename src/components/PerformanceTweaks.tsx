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
} from 'lucide-react';
import {
  COMMON_BACKGROUND_TARGETS,
  DPI_PRESETS,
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
import { DeviceMonitorPanel, DeviceHealthMetrics } from './DeviceMonitorPanel';
import {
  JunkAndSideloaderPanel,
  JunkFolderItem,
} from './JunkAndSideloaderPanel';

type OptimSubTab =
  | 'tweaks'
  | 'background'
  | 'permissions'
  | 'monitor'
  | 'cleaner';

interface PerformanceTweaksProps {
  isUsbConnected: boolean;
  isExecuting: boolean;
  userPackages: Set<string> | null;
  displayDensity: { physical: number | null; override: number | null } | null;
  healthMetrics: DeviceHealthMetrics | null;
  screenshotUrl: string | null;
  junkItems: JunkFolderItem[] | null;
  onConnectUsb: () => void;
  onRefreshDensity: () => void;
  onRunCommands: (title: string, commands: string[]) => void;
  onRefreshMetrics: () => void;
  onCaptureScreenshot: () => void;
  onReboot: (target: 'system' | 'recovery' | 'bootloader') => void;
  onScanJunk: () => void;
  onCleanJunkPaths: (paths: string[]) => void;
  onBatchInstallApks: (files: FileList) => Promise<
    Array<{ filename: string; ok: boolean; message: string }>
  >;
}

export const PerformanceTweaks: React.FC<PerformanceTweaksProps> = ({
  isUsbConnected,
  isExecuting,
  userPackages,
  displayDensity,
  healthMetrics,
  screenshotUrl,
  junkItems,
  onConnectUsb,
  onRefreshDensity,
  onRunCommands,
  onRefreshMetrics,
  onCaptureScreenshot,
  onReboot,
  onScanJunk,
  onCleanJunkPaths,
  onBatchInstallApks,
}) => {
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
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(key);
      setTimeout(() => setCopiedId(null), 1800);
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

  const handleAddCustomApp = (
    val: string,
    setVal: (s: string) => void,
    list: string[],
    setList: (v: string[]) => void
  ) => {
    const clean = val.trim();
    if (!clean || !/^[a-zA-Z0-9_]+(\.[a-zA-Z0-9_]+)+$/.test(clean)) return;
    if (!list.includes(clean)) setList([...list, clean]);
    setVal('');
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
              <span>Monitor HP &amp; Daya</span>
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
          </div>
        </div>

        {/* === SUB-TAB 1: TWEAKS, 90HZ & DPI === */}
        {subTab === 'tweaks' && (
          <div className="pt-5 space-y-6">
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
                        onClick={() => {
                          onRunCommands(`Ubah DPI ke ${targetDpi}`, [
                            `wm density ${targetDpi}`,
                          ]);
                          setTimeout(onRefreshDensity, 400);
                        }}
                        disabled={isExecuting}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg bg-amber-400 text-slate-950 hover:bg-amber-300 transition-colors cursor-pointer disabled:opacity-50 whitespace-nowrap"
                      >
                        <Play className="w-3.5 h-3.5 shrink-0" />
                        <span>Terapkan {targetDpi} DPI</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          onRunCommands('Reset DPI Bawaan', ['wm density reset']);
                          setTimeout(onRefreshDensity, 400);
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
                    downloadTextFile(
                      'poco-m4-pro-batasi-background.bat',
                      generateBackgroundLimitScript(bgSelected, 'limit', 'bat')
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
                    downloadTextFile(
                      'poco-m4-pro-batasi-background.sh',
                      generateBackgroundLimitScript(bgSelected, 'limit', 'sh')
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
                  downloadTextFile(
                    'poco-m4-pro-cabut-izin.bat',
                    generatePermissionScript(
                      permSelectedApps,
                      (pkg) => buildPermCommands(pkg, 'revoke'),
                      'bat'
                    )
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
                  downloadTextFile(
                    'poco-m4-pro-cabut-izin.sh',
                    generatePermissionScript(
                      permSelectedApps,
                      (pkg) => buildPermCommands(pkg, 'revoke'),
                      'sh'
                    )
                  )
                }
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg border border-slate-700 bg-[#0B0E15] text-slate-200 hover:border-slate-500 transition-colors disabled:opacity-45 cursor-pointer whitespace-nowrap"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Skrip (.sh)</span>
              </button>
            </div>
          </div>
        )}

        {/* === SUB-TAB 4: DEVICE MONITOR, POWER & SCREENSHOT === */}
        {subTab === 'monitor' && (
          <DeviceMonitorPanel
            isUsbConnected={isUsbConnected}
            isExecuting={isExecuting}
            metrics={healthMetrics}
            screenshotUrl={screenshotUrl}
            onConnectUsb={onConnectUsb}
            onRefreshMetrics={onRefreshMetrics}
            onCaptureScreenshot={onCaptureScreenshot}
            onReboot={onReboot}
          />
        )}

        {/* === SUB-TAB 5: JUNK CLEANER, REPLACEMENTS & BATCH SIDELOADER === */}
        {subTab === 'cleaner' && (
          <JunkAndSideloaderPanel
            isUsbConnected={isUsbConnected}
            isExecuting={isExecuting}
            junkItems={junkItems}
            onScanJunk={onScanJunk}
            onCleanJunkPaths={onCleanJunkPaths}
            onBatchInstallApks={onBatchInstallApks}
          />
        )}
      </div>
    </div>
  );
};
