import React, { useEffect, useMemo, useState } from 'react';
import {
  BookmarkPlus,
  Check,
  Copy,
  Download,
  Gamepad2,
  Gauge,
  Layers,
  Monitor,
  Play,
  RefreshCw,
  Rocket,
  RotateCcw,
  Save,
  Smartphone,
  Trash2,
  Usb,
} from 'lucide-react';
import { DeviceModel, POPULAR_POCO_GAMES } from '../data/pocoPackages';
import {
  loadPerAppDisplayRules,
  PER_APP_RULES_SYNC_EVENT,
  PerAppDisplayRule,
  savePerAppDisplayRules,
} from '../utils/cloudProfileSync';
import { isValidPackageId } from '../utils/security';
import { downloadTextFile } from '../utils/scriptGenerator';
import { GameOverlayStateEntry } from '../utils/webAdb';
import { useProcessNotification } from './ProcessNotificationContext';

interface GameOverlayStudioPanelProps {
  model: DeviceModel;
  isUsbConnected: boolean;
  isExecuting: boolean;
  isCrossOemNonXiaomi?: boolean;
  userPackages: Set<string> | null;
  overlayStates: GameOverlayStateEntry[] | null;
  displayDensity?: { physical: number | null; override: number | null } | null;
  displaySize?: { physical: string | null; override: string | null } | null;
  onConnectUsb: () => void;
  onScanGameOverlays: () => Promise<void> | void;
  onRefreshDensity?: () => void;
  onRefreshDisplaySize?: () => void;
  onRunCommands: (title: string, commands: string[]) => Promise<void> | void;
}

const POPULAR_DAILY_APPS = [
  { id: 'com.google.android.youtube', name: 'YouTube (Video 60Hz Hemat Daya)' },
  { id: 'com.zhiliaoapp.musically', name: 'TikTok (Sosmed)' },
  { id: 'com.instagram.android', name: 'Instagram (Sosmed)' },
  { id: 'com.android.chrome', name: 'Google Chrome (Browser 90–120Hz)' },
  { id: 'com.google.android.apps.maps', name: 'Google Maps (Navigasi 60Hz Adem)' },
  { id: 'com.whatsapp', name: 'WhatsApp' },
];

const DOWNSCALE_OPTIONS: Array<{
  value: PerAppDisplayRule['resolutionScale'];
  label: string;
}> = [
  { value: '1.0', label: '1.00x (Resolusi Native Tajam)' },
  { value: '0.9', label: '0.90x (Tajam Ringan)' },
  { value: '0.85', label: '0.85x (Seimbang Tajam)' },
  { value: '0.75', label: '0.75x (Rekomendasi Performa)' },
  { value: '0.65', label: '0.65x (FPS Ekstra Dingin)' },
  { value: '0.55', label: '0.55x (Ultra Hemat GPU)' },
];

const REFRESH_FPS_OPTIONS: Array<{
  value: PerAppDisplayRule['targetHz'];
  label: string;
  shortLabel: string;
}> = [
  { value: 'default', label: 'Bawaan Sistem (Auto)', shortLabel: 'Auto' },
  { value: '60', label: '60 Hz / FPS (Stabil & Hemat)', shortLabel: '60 Hz' },
  { value: '90', label: '90 Hz / FPS (Smooth POCO)', shortLabel: '90 Hz' },
  { value: '120', label: '120 Hz / FPS (Super Halus)', shortLabel: '120 Hz' },
  { value: '144', label: '144 Hz / FPS (Layar Ultra)', shortLabel: '144 Hz' },
  { value: '45', label: '45 FPS (RPG Panjang)', shortLabel: '45 FPS' },
  { value: '30', label: '30 FPS (Hemat Baterai Maks)', shortLabel: '30 FPS' },
];

const WINDOW_RESOLUTION_OPTIONS: Array<{
  value: NonNullable<PerAppDisplayRule['displayResolution']>;
  label: string;
  note: string;
}> = [
  { value: 'native', label: 'Bawaan (Tidak Ubah wm size)', note: 'FHD+ Native' },
  { value: '900x2000', label: '900 × 2000 (HD+ Tajam)', note: 'Ringan & Tajam' },
  { value: '720x1600', label: '720 × 1600 (Gaming Ringan)', note: 'GPU Paling Adem' },
];

const DENSITY_QUICK_PRESETS: Array<{
  dpi: number | null;
  label: string;
  note: string;
}> = [
  { dpi: null, label: 'Bawaan HP', note: 'Tidak mengubah DPI' },
  { dpi: 340, label: '340 DPI', note: 'HUD Kecil · FOV Luas' },
  { dpi: 392, label: '392 DPI', note: 'Seimbang Tajam' },
  { dpi: 440, label: '440 DPI', note: 'Standar POCO FHD+' },
  { dpi: 490, label: '490 DPI', note: 'Tombol & Teks Besar' },
];

function buildCommandsForRule(
  rule: {
    packageId: string;
    mode: PerAppDisplayRule['mode'];
    targetHz: PerAppDisplayRule['targetHz'];
    resolutionScale: PerAppDisplayRule['resolutionScale'];
    customDpi?: number | null;
    displayResolution?: PerAppDisplayRule['displayResolution'];
    lockDisplayHz?: boolean;
    useAngle: boolean;
  },
  options?: { isCrossOemNonXiaomi?: boolean; launchAfterApply?: boolean }
): string[] {
  const pkg = rule.packageId.trim();
  if (!isValidPackageId(pkg)) return [];

  if (rule.mode === 'standard') {
    const resetCmds = [
      `cmd device_config delete game_overlay ${pkg}`,
      `cmd game mode standard ${pkg} 2>/dev/null || true`,
      'wm size reset',
      'wm density reset',
      'settings delete system min_refresh_rate',
    ];
    return resetCmds;
  }

  const cmds: string[] = [];
  const modeNum = rule.mode === 'performance' ? 2 : 3;
  const parts: string[] = [
    `mode=${modeNum}`,
    `downscaleFactor=${rule.resolutionScale}`,
  ];
  if (rule.targetHz !== 'default') {
    parts.push(`fps=${rule.targetHz}`);
  }
  if (rule.useAngle) {
    parts.push('useAngle=true');
  }
  const spec = parts.join(',');
  const fpsFlag = rule.targetHz !== 'default' ? ` --fps ${rule.targetHz}` : '';

  cmds.push(
    `cmd device_config put game_overlay ${pkg} "${spec}"`,
    `cmd game mode ${rule.mode} ${pkg} 2>/dev/null || true`,
    `cmd game set --mode ${rule.mode}${fpsFlag} --downscale ${rule.resolutionScale} ${pkg} 2>/dev/null || true`
  );

  // Optional display Hz lock (helps force 90/120/144Hz or 60Hz on Xiaomi/Android display compositor)
  if (
    rule.lockDisplayHz &&
    (rule.targetHz === '60' ||
      rule.targetHz === '90' ||
      rule.targetHz === '120' ||
      rule.targetHz === '144')
  ) {
    const hz = Number(rule.targetHz);
    if (!options?.isCrossOemNonXiaomi) {
      cmds.push(`settings put system user_refresh_rate ${hz}`);
    }
    cmds.push(
      `settings put system peak_refresh_rate ${hz}.0`,
      `settings put system min_refresh_rate ${hz}.0`
    );
  }

  // Optional window resolution override (wm size)
  if (rule.displayResolution === '900x2000' || rule.displayResolution === '720x1600') {
    cmds.push(`wm size ${rule.displayResolution}`);
  }

  // Optional display density override (wm density)
  if (
    typeof rule.customDpi === 'number' &&
    Number.isFinite(rule.customDpi) &&
    rule.customDpi >= 280 &&
    rule.customDpi <= 600
  ) {
    cmds.push(`wm density ${Math.round(rule.customDpi)}`);
  }

  if (options?.launchAfterApply) {
    cmds.push(`monkey -p ${pkg} -c android.intent.category.LAUNCHER 1`);
  }

  return cmds;
}

export const GameOverlayStudioPanel: React.FC<GameOverlayStudioPanelProps> = ({
  model,
  isUsbConnected,
  isExecuting,
  isCrossOemNonXiaomi = false,
  userPackages,
  overlayStates,
  displayDensity = null,
  displaySize = null,
  onConnectUsb,
  onScanGameOverlays,
  onRefreshDensity,
  onRefreshDisplaySize,
  onRunCommands,
}) => {
  const { confirmAction, notifyQuickProcess } = useProcessNotification();

  const [selectedPkg, setSelectedPkg] = useState('com.mobile.legends');
  const [appMode, setAppMode] = useState<PerAppDisplayRule['mode']>('performance');
  const [downscaleFactor, setDownscaleFactor] =
    useState<PerAppDisplayRule['resolutionScale']>('0.75');
  const [targetHz, setTargetHz] = useState<PerAppDisplayRule['targetHz']>('90');
  const [customDpi, setCustomDpi] = useState<number | null>(null);
  const [displayResolution, setDisplayResolution] =
    useState<NonNullable<PerAppDisplayRule['displayResolution']>>('native');
  const [lockDisplayHz, setLockDisplayHz] = useState<boolean>(true);
  const [loadingBoost, setLoadingBoost] = useState(true);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [savedRules, setSavedRules] = useState<PerAppDisplayRule[]>(() =>
    loadPerAppDisplayRules()
  );

  useEffect(() => {
    const sync = () => setSavedRules(loadPerAppDisplayRules());
    window.addEventListener(PER_APP_RULES_SYNC_EVENT, sync);
    window.addEventListener('storage', sync);
    return () => {
      window.removeEventListener(PER_APP_RULES_SYNC_EVENT, sync);
      window.removeEventListener('storage', sync);
    };
  }, []);

  const cleanPkg = selectedPkg.trim();
  const isPkgValid = isValidPackageId(cleanPkg);

  const appOptions = useMemo(() => {
    const seen = new Set<string>();
    const list: Array<{
      id: string;
      name: string;
      group: 'game' | 'daily' | 'installed';
      installed: boolean;
    }> = [];

    for (const g of POPULAR_POCO_GAMES) {
      seen.add(g.id);
      list.push({
        id: g.id,
        name: `${g.name} (${g.genre})`,
        group: 'game',
        installed: userPackages ? userPackages.has(g.id) : false,
      });
    }

    for (const app of POPULAR_DAILY_APPS) {
      if (seen.has(app.id)) continue;
      seen.add(app.id);
      list.push({
        id: app.id,
        name: app.name,
        group: 'daily',
        installed: userPackages ? userPackages.has(app.id) : false,
      });
    }

    if (userPackages) {
      const sortedUser = Array.from(userPackages).sort();
      for (const id of sortedUser) {
        if (seen.has(id)) continue;
        seen.add(id);
        list.push({
          id,
          name: id,
          group: 'installed',
          installed: true,
        });
      }
    }

    return list;
  }, [userPackages]);

  const currentRuleDraft = useMemo(
    () => ({
      packageId: cleanPkg,
      mode: appMode,
      targetHz,
      resolutionScale: downscaleFactor,
      customDpi,
      displayResolution,
      lockDisplayHz,
      useAngle: loadingBoost,
    }),
    [
      cleanPkg,
      appMode,
      targetHz,
      downscaleFactor,
      customDpi,
      displayResolution,
      lockDisplayHz,
      loadingBoost,
    ]
  );

  const commands = useMemo(
    () => buildCommandsForRule(currentRuleDraft, { isCrossOemNonXiaomi }),
    [currentRuleDraft, isCrossOemNonXiaomi]
  );

  const loadRuleIntoEditor = (rule: PerAppDisplayRule) => {
    setSelectedPkg(rule.packageId);
    setAppMode(rule.mode);
    setDownscaleFactor(rule.resolutionScale);
    setTargetHz(rule.targetHz);
    setCustomDpi(typeof rule.customDpi === 'number' ? rule.customDpi : null);
    setDisplayResolution(rule.displayResolution ?? 'native');
    setLockDisplayHz(Boolean(rule.lockDisplayHz));
    setLoadingBoost(rule.useAngle);
  };

  const handleSaveRuleToProfile = () => {
    if (!isPkgValid) return;
    const matchOpt = appOptions.find((o) => o.id === cleanPkg);
    const nextRule: PerAppDisplayRule = {
      packageId: cleanPkg,
      appLabel: matchOpt ? matchOpt.name : cleanPkg,
      targetHz,
      resolutionScale: downscaleFactor,
      customDpi,
      displayResolution,
      lockDisplayHz,
      mode: appMode,
      useAngle: loadingBoost,
      updatedAtMs: Date.now(),
    };
    const nextList = [
      nextRule,
      ...savedRules.filter((r) => r.packageId !== cleanPkg),
    ].slice(0, 60);
    setSavedRules(nextList);
    savePerAppDisplayRules(nextList);
    notifyQuickProcess(
      'Simpan Override Per-Aplikasi',
      `Menyimpan profil ${cleanPkg}...`,
      'Menyinkronkan Hz, resolusi & DPI...',
      `Override ${cleanPkg} (${targetHz === 'default' ? 'Auto' : `${targetHz}Hz`} · ${
        customDpi ? `${customDpi} DPI` : 'DPI Default'
      }) tersimpan.`
    );
  };

  const handleDeleteSavedRule = (pkg: string) => {
    const nextList = savedRules.filter((r) => r.packageId !== pkg);
    setSavedRules(nextList);
    savePerAppDisplayRules(nextList);
  };

  const refreshAllDisplayMetrics = async () => {
    await onScanGameOverlays();
    onRefreshDensity?.();
    onRefreshDisplaySize?.();
  };

  const handleApplyRule = async (
    ruleToApply: typeof currentRuleDraft,
    launchGame = false
  ) => {
    if (!isUsbConnected) return;
    const execCmds = buildCommandsForRule(ruleToApply, {
      isCrossOemNonXiaomi,
      launchAfterApply: launchGame,
    });
    if (execCmds.length === 0) return;

    const hzLabel =
      ruleToApply.targetHz === 'default' ? 'Auto Hz' : `${ruleToApply.targetHz} Hz`;
    const dpiLabel = ruleToApply.customDpi
      ? `${ruleToApply.customDpi} DPI`
      : 'DPI Bawaan';
    const resLabel =
      ruleToApply.displayResolution && ruleToApply.displayResolution !== 'native'
        ? `${ruleToApply.displayResolution} (${ruleToApply.resolutionScale}x GPU)`
        : `${ruleToApply.resolutionScale}x GPU Scale`;

    const confirmed = await confirmAction({
      title:
        ruleToApply.mode === 'standard'
          ? `Reset Override Tampilan & Game untuk ${ruleToApply.packageId}?`
          : launchGame
          ? `Terapkan Override & Buka ${ruleToApply.packageId}?`
          : `Terapkan Override ${hzLabel} · ${dpiLabel} untuk ${ruleToApply.packageId}?`,
      message:
        ruleToApply.mode === 'standard'
          ? 'Resolusi (wm size), kerapatan DPI (wm density), refresh rate minimum, dan profil game_overlay akan dikembalikan ke setelan standar HP.'
          : `Konfigurasi (${resLabel}, ${hzLabel}, ${dpiLabel}) akan diterapkan langsung ke HP melalui ADB.`,
      details: execCmds.join('\n'),
      confirmLabel:
        ruleToApply.mode === 'standard'
          ? 'Reset ke Bawaan'
          : launchGame
          ? 'Terapkan & Buka Game'
          : 'Terapkan Override',
    });
    if (!confirmed) return;

    await onRunCommands(
      ruleToApply.mode === 'standard'
        ? `Reset Override (${ruleToApply.packageId})`
        : `${launchGame ? 'Launch ' : ''}${hzLabel} · ${dpiLabel} (${ruleToApply.packageId})`,
      execCmds
    );
    await refreshAllDisplayMetrics();
  };

  const handleResetDisplayToStock = async () => {
    if (!isUsbConnected) return;
    const stockCmds = [
      'wm size reset',
      'wm density reset',
      'settings delete system min_refresh_rate',
      ...(isValidPackageId(cleanPkg)
        ? [
            `cmd device_config delete game_overlay ${cleanPkg}`,
            `cmd game mode standard ${cleanPkg} 2>/dev/null || true`,
          ]
        : []),
    ];
    const confirmed = await confirmAction({
      title: 'Reset Resolusi, DPI & Refresh Rate Layar ke Bawaan Pabrik?',
      message:
        'Mengembalikan wm size, wm density, min_refresh_rate, serta game_overlay paket aktif ke konfigurasi bawaan.',
      details: stockCmds.join('\n'),
      confirmLabel: 'Reset ke Bawaan',
    });
    if (!confirmed) return;

    await onRunCommands('Reset Tampilan & Density ke Standar', stockCmds);
    await refreshAllDisplayMetrics();
  };

  const handleApplyAllSavedRules = async () => {
    if (!isUsbConnected || savedRules.length === 0) return;
    const allCmds = savedRules.flatMap((r) =>
      buildCommandsForRule(
        {
          packageId: r.packageId,
          mode: r.mode,
          targetHz: r.targetHz,
          resolutionScale: r.resolutionScale,
          customDpi: null,
          displayResolution: 'native',
          lockDisplayHz: false,
          useAngle: r.useAngle,
        },
        { isCrossOemNonXiaomi }
      )
    );
    const confirmed = await confirmAction({
      title: `Sinkronkan Semua ${savedRules.length} Game Overlay Tersimpan ke HP?`,
      message:
        'Seluruh profil game_overlay (skala GPU & target FPS) dari daftar tersimpan akan ditulis ke perangkat. Override wm density/size global per-sesi dapat dijalankan per game saat ingin bermain.',
      details: savedRules
        .map(
          (r) =>
            `${r.packageId}: ${r.resolutionScale}x · ${r.targetHz === 'default' ? 'Auto' : `${r.targetHz}Hz`}${
              r.customDpi ? ` · ${r.customDpi} DPI` : ''
            }`
        )
        .join('\n'),
      confirmLabel: 'Sinkronkan Semua Profil',
    });
    if (!confirmed) return;

    await onRunCommands(
      `Sinkronkan ${savedRules.length} Override Per-Aplikasi`,
      allCmds
    );
    await refreshAllDisplayMetrics();
  };

  const handleCopyCommands = async () => {
    if (commands.length === 0) return;
    const text = commands.map((c) => `adb shell ${c}`).join('\n');
    const confirmed = await confirmAction({
      title: 'Salin Perintah Per-App Refresh Rate & Resolution Override?',
      message: 'Baris perintah ADB akan disalin ke clipboard komputer Anda.',
      details: text,
      confirmLabel: 'Salin Perintah',
    });
    if (!confirmed) return;
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey('game-overlay');
      setTimeout(() => setCopiedKey(null), 1800);
      notifyQuickProcess(
        'Salin Perintah Override',
        'Menyiapkan perintah ADB...',
        'Menyalin ke clipboard...',
        'Perintah Per-App Refresh Rate & Resolution berhasil disalin.'
      );
    } catch {
      // Ignore clipboard failure
    }
  };

  const handleDownloadScript = async (os: 'bat' | 'sh') => {
    if (commands.length === 0) return;
    const filename = `poco-m4-pro-${model}-per-app-override.${os}`;
    const confirmed = await confirmAction({
      title: `Unduh Skrip Per-App Override (.${os.toUpperCase()})?`,
      message: `Skrip ADB (Hz, Resolusi & DPI) untuk ${cleanPkg} akan diunduh ke komputer Anda.`,
      details: `File: ${filename}`,
      confirmLabel: 'Unduh Skrip',
    });
    if (!confirmed) return;

    const body = commands.map((c) => `adb shell ${c}`).join('\n');
    const content =
      os === 'bat'
        ? `@echo off\necho === Per-App Refresh Rate, Resolution & DPI Override (${cleanPkg}) ===\n${body}\npause\n`
        : `#!/usr/bin/env bash\nset -e\necho "=== Per-App Refresh Rate, Resolution & DPI Override (${cleanPkg}) ==="\n${body}\n`;
    downloadTextFile(filename, content);
  };

  const activePhysicalDpi = displayDensity?.physical ?? 440;
  const activeCurrentDpi = displayDensity?.override ?? activePhysicalDpi;
  const activeCurrentSize =
    displaySize?.override ?? displaySize?.physical ?? '1080x2400';

  return (
    <div className="border border-slate-800 bg-[#0D1018] rounded-xl p-5 space-y-5">
      <div className="flex flex-col lg:flex-row lg:items-start lg:justify-between gap-3 pb-4 border-b border-slate-800/80">
        <div>
          <div className="flex flex-wrap items-center gap-x-2 text-xs text-slate-400">
            <span className="font-medium text-amber-400">
              Per-App Refresh Rate &amp; Resolution Override Manager
            </span>
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums text-slate-300">
              Layar Aktif: {activeCurrentSize} · {activeCurrentDpi} DPI
            </span>
            <span aria-hidden="true">·</span>
            <span>{savedRules.length} profil tersimpan</span>
          </div>
          <h2 className="text-base sm:text-lg font-semibold text-slate-100 flex items-center gap-2 mt-1">
            <Layers className="w-4 h-4 text-amber-400 shrink-0" />
            <span>
              Manajer Override Refresh Rate (Hz), Resolusi &amp; Display Density Per-Aplikasi
            </span>
          </h2>
          <p className="text-xs text-slate-400 mt-1 max-w-3xl leading-relaxed">
            Kustomisasi target Refresh Rate (<code className="font-mono text-slate-300">Hz / FPS</code>), skala render GPU (<code className="font-mono text-amber-300">game_overlay</code>), resolusi (<code className="font-mono text-slate-300">wm size</code>), dan kerapatan layar (<code className="font-mono text-slate-300">wm density</code>) khusus untuk paket game favorit—lengkap dengan peluncuran 1-klik dan reset instan ke bawaan.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {isUsbConnected ? (
            <>
              <button
                type="button"
                disabled={isExecuting}
                onClick={() => void refreshAllDisplayMetrics()}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-slate-700 bg-[#0B0E15] text-slate-200 hover:border-amber-400/70 transition-colors disabled:opacity-45 cursor-pointer whitespace-nowrap"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Pindai Status HP</span>
              </button>
              <button
                type="button"
                disabled={isExecuting}
                onClick={() => void handleResetDisplayToStock()}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-slate-700 bg-[#0B0E15] text-slate-200 hover:border-rose-400/60 transition-colors disabled:opacity-45 cursor-pointer whitespace-nowrap"
              >
                <RotateCcw className="w-3.5 h-3.5 text-rose-400" />
                <span>Reset Layar Bawaan</span>
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={onConnectUsb}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg bg-amber-400 text-slate-950 hover:bg-amber-300 transition-colors cursor-pointer whitespace-nowrap"
            >
              <Usb className="w-3.5 h-3.5" />
              <span>Hubungkan USB</span>
            </button>
          )}
        </div>
      </div>

      {/* Quick Gaming Package Selector Bar */}
      <div className="space-y-2">
        <div className="flex items-center justify-between gap-2 text-xs text-slate-400">
          <span className="inline-flex items-center gap-1.5 font-medium text-slate-300">
            <Gamepad2 className="w-3.5 h-3.5 text-amber-400" />
            <span>Pilih Cepat Paket Game Populer</span>
          </span>
          <span className="text-[11px] font-mono tabular-nums text-slate-500">
            {POPULAR_POCO_GAMES.filter((g) => userPackages?.has(g.id)).length} terpasang
          </span>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {POPULAR_POCO_GAMES.map((game) => {
            const isSelected = cleanPkg === game.id;
            const hasSaved = savedRules.some((r) => r.packageId === game.id);
            const isInstalled = userPackages?.has(game.id);
            return (
              <button
                key={game.id}
                type="button"
                onClick={() => {
                  const savedMatch = savedRules.find((r) => r.packageId === game.id);
                  if (savedMatch) {
                    loadRuleIntoEditor(savedMatch);
                  } else {
                    setSelectedPkg(game.id);
                  }
                }}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                  isSelected
                    ? 'border-amber-400 bg-amber-400/15 text-amber-300 font-semibold'
                    : 'border-slate-800 bg-[#090B10] text-slate-300 hover:border-slate-600'
                }`}
              >
                <span>{game.name}</span>
                {isInstalled && (
                  <span className="text-[10px] text-emerald-400 font-mono">●</span>
                )}
                {hasSaved && (
                  <span className="text-[10px] text-sky-400 font-mono">★</span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Left Column: Package + Hz + Resolution + Density Controls */}
        <div className="lg:col-span-7 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-slate-300 block">
                Daftar Semua Aplikasi / Game (
                {appOptions.filter((a) => a.installed).length || appOptions.length})
              </label>
              <select
                value={
                  appOptions.some((g) => g.id === selectedPkg)
                    ? selectedPkg
                    : 'custom'
                }
                onChange={(e) => {
                  if (e.target.value !== 'custom') {
                    const savedMatch = savedRules.find(
                      (r) => r.packageId === e.target.value
                    );
                    if (savedMatch) {
                      loadRuleIntoEditor(savedMatch);
                    } else {
                      setSelectedPkg(e.target.value);
                    }
                  }
                }}
                className="w-full px-3 py-2 text-xs rounded-lg border border-slate-800 bg-[#090B10] text-slate-100 focus:outline-none focus:border-amber-400"
              >
                <optgroup label="Game Populer">
                  {appOptions
                    .filter((a) => a.group === 'game')
                    .map((g) => (
                      <option key={g.id} value={g.id}>
                        {g.name} {g.installed ? '· Terpasang' : ''}
                      </option>
                    ))}
                </optgroup>
                <optgroup label="Aplikasi Harian Populer">
                  {appOptions
                    .filter((a) => a.group === 'daily')
                    .map((g) => (
                      <option key={g.id} value={g.id}>
                        {g.name} {g.installed ? '· Terpasang' : ''}
                      </option>
                    ))}
                </optgroup>
                {appOptions.some((a) => a.group === 'installed') && (
                  <optgroup label="Aplikasi Terpasang Lainnya di HP">
                    {appOptions
                      .filter((a) => a.group === 'installed')
                      .map((g) => (
                        <option key={g.id} value={g.id}>
                          {g.name}
                        </option>
                      ))}
                  </optgroup>
                )}
                <option value="custom">Package ID Kustom...</option>
              </select>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-medium text-slate-300 block">
                Package ID Target
              </label>
              <input
                type="text"
                value={selectedPkg}
                onChange={(e) => setSelectedPkg(e.target.value)}
                placeholder="com.mobile.legends"
                className="w-full px-3 py-2 text-xs font-mono rounded-lg border border-slate-800 bg-[#090B10] text-amber-200 focus:outline-none focus:border-amber-400"
              />
            </div>
          </div>

          {/* Refresh Rate (Hz) & Mode */}
          <div className="space-y-2 pt-1 border-t border-slate-800/70">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-medium text-slate-200">
                Target Refresh Rate &amp; FPS Cap (Hz)
              </span>
              <select
                value={appMode}
                onChange={(e) =>
                  setAppMode(e.target.value as PerAppDisplayRule['mode'])
                }
                aria-label="Mode Game API"
                className="px-2.5 py-1 text-xs rounded-lg border border-slate-800 bg-[#090B10] text-slate-200 focus:outline-none focus:border-amber-400"
              >
                <option value="performance">Mode Performance (FPS Maks)</option>
                <option value="battery">Mode Battery (Hemat Suhu)</option>
                <option value="standard">Mode Standard (Reset)</option>
              </select>
            </div>

            <div className="grid grid-cols-4 sm:grid-cols-7 gap-1.5">
              {REFRESH_FPS_OPTIONS.map((opt) => {
                const active = targetHz === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    disabled={appMode === 'standard'}
                    onClick={() => setTargetHz(opt.value)}
                    title={opt.label}
                    className={`px-2 py-2 text-xs font-mono tabular-nums font-semibold rounded-lg border transition-colors cursor-pointer disabled:opacity-40 ${
                      active
                        ? 'border-sky-400 bg-sky-400/15 text-sky-300'
                        : 'border-slate-800 bg-[#090B10] text-slate-300 hover:border-slate-600'
                    }`}
                  >
                    {opt.shortLabel}
                  </button>
                );
              })}
            </div>

            <label className="inline-flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={lockDisplayHz}
                disabled={appMode === 'standard' || targetHz === 'default' || targetHz === '30' || targetHz === '45'}
                onChange={(e) => setLockDisplayHz(e.target.checked)}
                className="w-3.5 h-3.5 rounded border-slate-600 bg-[#07090D] accent-sky-400"
              />
              <span>
                Kunci Refresh Rate Layar Sistem ({targetHz === 'default' || targetHz === '30' || targetHz === '45' ? '60/90/120/144 Hz' : `${targetHz} Hz`}) via <code className="font-mono text-sky-300">peak/min_refresh_rate</code>
              </span>
            </label>
          </div>

          {/* Resolution (GPU Scale + wm size) */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-slate-800/70">
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-slate-300 block">
                Skala Render GPU Per-App (game_overlay)
              </label>
              <select
                value={downscaleFactor}
                disabled={appMode === 'standard'}
                onChange={(e) =>
                  setDownscaleFactor(
                    e.target.value as PerAppDisplayRule['resolutionScale']
                  )
                }
                className="w-full px-3 py-2 text-xs rounded-lg border border-slate-800 bg-[#090B10] text-slate-100 focus:outline-none focus:border-amber-400 disabled:opacity-45"
              >
                {DOWNSCALE_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-medium text-slate-300 block">
                Override Resolusi Layar (wm size)
              </label>
              <select
                value={displayResolution}
                disabled={appMode === 'standard'}
                onChange={(e) =>
                  setDisplayResolution(
                    e.target.value as NonNullable<PerAppDisplayRule['displayResolution']>
                  )
                }
                className="w-full px-3 py-2 text-xs rounded-lg border border-slate-800 bg-[#090B10] text-slate-100 focus:outline-none focus:border-amber-400 disabled:opacity-45"
              >
                {WINDOW_RESOLUTION_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Per-App Display Density (DPI) Override */}
          <div className="space-y-2.5 pt-2 border-t border-slate-800/70">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-medium text-slate-200 flex items-center gap-1.5">
                <Monitor className="w-3.5 h-3.5 text-amber-400" />
                <span>Kustomisasi Display Density (DPI) untuk Game Ini</span>
              </span>
              <span className="text-xs font-mono tabular-nums text-amber-300">
                {customDpi ? `${customDpi} DPI (Override)` : `Bawaan (${activeCurrentDpi} DPI)`}
              </span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-5 gap-1.5">
              {DENSITY_QUICK_PRESETS.map((preset) => {
                const isSelected = customDpi === preset.dpi;
                return (
                  <button
                    key={String(preset.dpi)}
                    type="button"
                    disabled={appMode === 'standard'}
                    onClick={() => setCustomDpi(preset.dpi)}
                    className={`text-left px-2.5 py-2 rounded-lg border transition-colors cursor-pointer disabled:opacity-40 ${
                      isSelected
                        ? 'border-amber-400 bg-amber-400/10'
                        : 'border-slate-800 bg-[#090B10] hover:border-slate-600'
                    }`}
                  >
                    <div className="text-xs font-semibold font-mono tabular-nums text-slate-100">
                      {preset.label}
                    </div>
                    <div className="text-[10px] text-slate-400 truncate mt-0.5">
                      {preset.note}
                    </div>
                  </button>
                );
              })}
            </div>

            <div className="flex items-center gap-3">
              <input
                type="range"
                min={300}
                max={560}
                step={4}
                disabled={appMode === 'standard'}
                value={customDpi ?? activeCurrentDpi}
                onChange={(e) => setCustomDpi(Number(e.target.value))}
                aria-label="Slider Display Density DPI per aplikasi"
                className="flex-1 accent-amber-400 cursor-pointer disabled:opacity-40"
              />
              <button
                type="button"
                disabled={customDpi === null}
                onClick={() => setCustomDpi(null)}
                className="px-2.5 py-1 text-[11px] font-medium rounded border border-slate-700 bg-[#090B10] text-slate-300 hover:border-slate-500 disabled:opacity-40 cursor-pointer whitespace-nowrap"
              >
                Pakai Bawaan
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <label className="inline-flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={loadingBoost}
                disabled={appMode === 'standard'}
                onChange={(e) => setLoadingBoost(e.target.checked)}
                className="w-3.5 h-3.5 rounded border-slate-600 bg-[#07090D] accent-amber-400"
              />
              <span>
                Aktifkan akselerasi shader ANGLE (<code className="font-mono text-amber-300">useAngle=true</code>)
              </span>
            </label>

            <button
              type="button"
              disabled={!isPkgValid}
              onClick={handleSaveRuleToProfile}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg border border-amber-400/50 bg-amber-400/10 text-amber-300 hover:bg-amber-400/20 disabled:opacity-40 cursor-pointer whitespace-nowrap"
            >
              <BookmarkPlus className="w-3.5 h-3.5" />
              <span>Simpan Override Game Ini</span>
            </button>
          </div>

          {!isPkgValid && selectedPkg.trim().length > 0 && (
            <p className="text-[11px] text-rose-400">
              Format Package ID tidak valid (contoh: com.miHoYo.GenshinImpact).
            </p>
          )}
        </div>

        {/* Right Column: Presets + Saved Overrides List + Active Device Overrides */}
        <div className="lg:col-span-5 rounded-xl border border-slate-800 bg-[#090B10] p-4 space-y-4">
          <div className="space-y-2">
            <div className="text-xs font-semibold text-slate-200 flex items-center gap-1.5">
              <Gauge className="w-3.5 h-3.5 text-amber-400" />
              <span>Preset Cepat Per-Game (Hz + Resolusi + DPI)</span>
            </div>
            <div className="grid grid-cols-1 gap-2">
              {[
                {
                  label: 'MOBA Kompetitif (90 Hz · 0.85x · 376 DPI FOV Luas)',
                  mode: 'performance' as const,
                  scale: '0.85' as const,
                  hz: '90' as const,
                  res: 'native' as const,
                  dpi: 376,
                  lockHz: true,
                },
                {
                  label: 'Battle Royale 90 FPS Adem (90 Hz · 720p · 360 DPI)',
                  mode: 'performance' as const,
                  scale: '0.75' as const,
                  hz: '90' as const,
                  res: '720x1600' as const,
                  dpi: 360,
                  lockHz: true,
                },
                {
                  label: 'RPG Berat / Genshin Stabil (60 FPS · 0.75x · 440 DPI)',
                  mode: 'performance' as const,
                  scale: '0.75' as const,
                  hz: '60' as const,
                  res: 'native' as const,
                  dpi: 440,
                  lockHz: true,
                },
                {
                  label: 'Sosmed & Video Hemat Daya (60 Hz · 1.0x · DPI Bawaan)',
                  mode: 'battery' as const,
                  scale: '1.0' as const,
                  hz: '60' as const,
                  res: 'native' as const,
                  dpi: null,
                  lockHz: false,
                },
              ].map((p) => (
                <button
                  key={p.label}
                  type="button"
                  onClick={() => {
                    setAppMode(p.mode);
                    setDownscaleFactor(p.scale);
                    setTargetHz(p.hz);
                    setDisplayResolution(p.res);
                    setCustomDpi(p.dpi);
                    setLockDisplayHz(p.lockHz);
                  }}
                  className="text-left px-3 py-2 rounded-lg border border-slate-800 bg-[#0D1018] hover:border-amber-400/60 text-xs text-slate-200 transition-colors cursor-pointer"
                >
                  {p.label}
                </button>
              ))}
            </div>
          </div>

          {savedRules.length > 0 && (
            <div className="pt-3 border-t border-slate-800/80 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-medium text-sky-300 flex items-center gap-1.5">
                  <Smartphone className="w-3.5 h-3.5" />
                  <span>Daftar Override Tersimpan ({savedRules.length})</span>
                </span>
                {isUsbConnected && (
                  <button
                    type="button"
                    disabled={isExecuting}
                    onClick={() => void handleApplyAllSavedRules()}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-semibold bg-sky-400 text-slate-950 hover:bg-sky-300 disabled:opacity-45 cursor-pointer"
                  >
                    <Save className="w-3 h-3" />
                    <span>Sinkronkan Semua</span>
                  </button>
                )}
              </div>

              <div className="max-h-56 overflow-y-auto divide-y divide-slate-800/70 rounded-lg border border-slate-800 bg-[#0D1018] px-2.5">
                {savedRules.map((rule) => (
                  <div
                    key={rule.packageId}
                    className="py-2 flex items-center justify-between gap-2 text-[11px]"
                  >
                    <button
                      type="button"
                      onClick={() => loadRuleIntoEditor(rule)}
                      className="min-w-0 text-left cursor-pointer group"
                    >
                      <div className="font-mono text-slate-200 group-hover:text-amber-300 truncate">
                        {rule.packageId}
                      </div>
                      <div className="font-mono tabular-nums text-slate-400 mt-0.5">
                        {rule.targetHz === 'default' ? 'Auto' : `${rule.targetHz}Hz`}
                        {' · '}
                        {rule.resolutionScale}x
                        {rule.displayResolution && rule.displayResolution !== 'native'
                          ? ` (${rule.displayResolution})`
                          : ''}
                        {' · '}
                        {rule.customDpi ? `${rule.customDpi} DPI` : 'DPI Default'}
                      </div>
                    </button>

                    <div className="flex items-center gap-1.5 shrink-0">
                      {isUsbConnected && (
                        <button
                          type="button"
                          disabled={isExecuting}
                          onClick={() =>
                            void handleApplyRule(
                              {
                                packageId: rule.packageId,
                                mode: rule.mode,
                                targetHz: rule.targetHz,
                                resolutionScale: rule.resolutionScale,
                                customDpi: rule.customDpi ?? null,
                                displayResolution: rule.displayResolution ?? 'native',
                                lockDisplayHz: rule.lockDisplayHz ?? false,
                                useAngle: rule.useAngle,
                              },
                              true
                            )
                          }
                          title="Terapkan override & langsung buka game"
                          className="p-1.5 rounded border border-emerald-500/40 bg-emerald-500/10 text-emerald-300 hover:bg-emerald-500/20 disabled:opacity-40 cursor-pointer"
                        >
                          <Rocket className="w-3 h-3" />
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => handleDeleteSavedRule(rule.packageId)}
                        title="Hapus override tersimpan"
                        className="p-1.5 rounded border border-slate-800 text-slate-400 hover:text-rose-400 cursor-pointer"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {overlayStates && overlayStates.length > 0 && (
            <div className="pt-3 border-t border-slate-800/80 space-y-1.5">
              <div className="text-[11px] font-medium text-emerald-400">
                Game Overlay Aktif Terdeteksi di HP ({overlayStates.length}):
              </div>
              <div className="max-h-28 overflow-y-auto space-y-1">
                {overlayStates.map((st) => (
                  <div
                    key={st.packageId}
                    className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded bg-[#0D1018] border border-slate-800 text-[11px] font-mono"
                  >
                    <span className="text-slate-200 truncate">{st.packageId}</span>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className="text-amber-300 tabular-nums">
                        {st.downscaleFactor ?? '-'}x · {st.fpsCap ?? '-'}Hz
                      </span>
                      {isUsbConnected && (
                        <button
                          type="button"
                          disabled={isExecuting}
                          onClick={async () => {
                            await onRunCommands(`Hapus Overlay ${st.packageId}`, [
                              `cmd device_config delete game_overlay ${st.packageId}`,
                              `cmd game mode standard ${st.packageId} 2>/dev/null || true`,
                            ]);
                            await onScanGameOverlays();
                          }}
                          title="Reset overlay aplikasi ini"
                          className="text-slate-400 hover:text-rose-400 cursor-pointer"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Preview & Actions */}
      <pre className="p-3 rounded-lg bg-[#07090D] border border-slate-800 text-[11px] font-mono text-amber-200 overflow-x-auto">
        {commands.length > 0
          ? commands.map((c) => `adb shell ${c}`).join('\n')
          : '# Masukkan Package ID aplikasi/game yang valid.'}
      </pre>

      <div className="flex flex-wrap items-center justify-end gap-2">
        {isUsbConnected && (
          <>
            <button
              type="button"
              disabled={!isPkgValid || isExecuting || appMode === 'standard'}
              onClick={() => void handleApplyRule(currentRuleDraft, true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg bg-emerald-400 text-slate-950 hover:bg-emerald-300 transition-colors disabled:opacity-45 cursor-pointer whitespace-nowrap"
            >
              <Rocket className="w-3.5 h-3.5" />
              <span>Terapkan &amp; Luncurkan Game</span>
            </button>

            <button
              type="button"
              disabled={!isPkgValid || isExecuting}
              onClick={() => void handleApplyRule(currentRuleDraft, false)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg bg-amber-400 text-slate-950 hover:bg-amber-300 transition-colors disabled:opacity-45 cursor-pointer whitespace-nowrap"
            >
              {appMode === 'standard' ? (
                <RotateCcw className="w-3.5 h-3.5" />
              ) : (
                <Play className="w-3.5 h-3.5" />
              )}
              <span>
                {appMode === 'standard'
                  ? 'Reset Aplikasi ke Standar'
                  : 'Terapkan Override Saja'}
              </span>
            </button>
          </>
        )}

        <button
          type="button"
          disabled={!isPkgValid}
          onClick={() => void handleCopyCommands()}
          className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-slate-700 bg-[#0B0E15] text-slate-200 hover:border-slate-500 transition-colors disabled:opacity-45 cursor-pointer whitespace-nowrap"
        >
          {copiedKey === 'game-overlay' ? (
            <>
              <Check className="w-3.5 h-3.5 text-emerald-400" />
              <span>Tersalin</span>
            </>
          ) : (
            <>
              <Copy className="w-3.5 h-3.5" />
              <span>Salin Perintah</span>
            </>
          )}
        </button>

        <button
          type="button"
          disabled={!isPkgValid}
          onClick={() => void handleDownloadScript('bat')}
          className="inline-flex items-center gap-1.5 px-2.5 py-2 text-xs font-medium rounded-lg border border-slate-700 bg-[#0B0E15] text-slate-200 hover:border-slate-500 transition-colors disabled:opacity-45 cursor-pointer whitespace-nowrap"
        >
          <Download className="w-3.5 h-3.5" />
          <span>.BAT</span>
        </button>

        <button
          type="button"
          disabled={!isPkgValid}
          onClick={() => void handleDownloadScript('sh')}
          className="inline-flex items-center gap-1.5 px-2.5 py-2 text-xs font-medium rounded-lg border border-slate-700 bg-[#0B0E15] text-slate-200 hover:border-slate-500 transition-colors disabled:opacity-45 cursor-pointer whitespace-nowrap"
        >
          <Download className="w-3.5 h-3.5" />
          <span>.SH</span>
        </button>
      </div>
    </div>
  );
};
