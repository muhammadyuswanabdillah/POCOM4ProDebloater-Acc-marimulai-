import React, { useMemo, useState } from 'react';
import { motion } from 'motion/react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  Check,
  Copy,
  Cpu,
  Download,
  Gamepad2,
  Layers,
  Play,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  Sparkles,
  Usb,
  Zap,
} from 'lucide-react';
import {
  ALL_CURATED_PACKAGES,
  DeviceModel,
  POPULAR_POCO_GAMES,
} from '../data/pocoPackages';
import { isValidPackageId } from '../utils/security';
import { downloadTextFile } from '../utils/scriptGenerator';
import { ArtDexoptEntry } from '../utils/webAdb';
import { useProcessNotification } from './ProcessNotificationContext';
import { SelectionCounterBadge } from './TelemetryMotionPrimitives';

export type ArtCompileMode = 'speed-profile' | 'speed' | 'everything' | 'reset';

interface ArtBarTooltipProps {
  active?: boolean;
  payload?: Array<{
    payload?: { name: string; count: number; fill: string };
  }>;
  totalPackages: number;
}

const ArtDistributionTooltip: React.FC<ArtBarTooltipProps> = ({
  active,
  payload,
  totalPackages,
}) => {
  if (!active || !payload || payload.length === 0) return null;
  const item = payload[0]?.payload;
  if (!item) return null;

  const pct = totalPackages > 0 ? (item.count / totalPackages) * 100 : 0;

  return (
    <motion.div
      key={item.name}
      initial={{ opacity: 0, y: 5, scale: 0.97 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
      className="rounded-xl border border-slate-700/90 border-t-amber-400/50 bg-[#080A0F]/95 backdrop-blur-md p-3 text-xs shadow-2xl space-y-2 min-w-[210px]"
    >
      <div className="flex items-center justify-between gap-3 border-b border-slate-800/90 pb-1.5">
        <span className="inline-flex items-center gap-2 font-semibold text-slate-100">
          <span
            className="w-2.5 h-2.5 rounded-[2px] inline-block shrink-0"
            style={{ backgroundColor: item.fill }}
          />
          <span>{item.name}</span>
        </span>
        <span className="font-mono font-bold text-amber-300 tabular-nums">
          {item.count} paket
        </span>
      </div>
      <div className="space-y-1">
        <div className="flex items-center justify-between text-[11px] font-mono tabular-nums text-slate-400">
          <span>Porsi Aplikasi</span>
          <span className="text-slate-200 font-semibold">{pct.toFixed(1)}%</span>
        </div>
        <div className="h-1.5 w-full rounded-full bg-slate-800 overflow-hidden">
          <div
            className="h-full rounded-full transition-[width] duration-200 ease-out"
            style={{
              width: `${Math.max(4, Math.min(100, pct))}%`,
              backgroundColor: item.fill,
            }}
          />
        </div>
      </div>
    </motion.div>
  );
};

interface ArtCompilerPanelProps {
  model: DeviceModel;
  isUsbConnected: boolean;
  isExecuting: boolean;
  userPackages: Set<string> | null;
  artEntries: ArtDexoptEntry[] | null;
  onConnectUsb: () => void;
  onScanArtDexopt: () => Promise<void> | void;
  onRunCommands: (title: string, commands: string[]) => Promise<void> | void;
}

interface CoreUiTarget {
  packageId: string;
  label: string;
  role: string;
}

const CORE_UI_TARGETS: CoreUiTarget[] = [
  {
    packageId: 'com.miui.home',
    label: 'MIUI / POCO Launcher',
    role: 'Animasi Home & App Drawer 90Hz',
  },
  {
    packageId: 'com.android.systemui',
    label: 'System UI & Control Center',
    role: 'Notifikasi, Lockscreen & Quick Settings',
  },
  {
    packageId: 'com.android.settings',
    label: 'Setelan Sistem',
    role: 'Transisi menu Pengaturan MIUI',
  },
  {
    packageId: 'com.miui.securitycenter',
    label: 'Keamanan & Game Turbo',
    role: 'Panel Game Turbo & Pembersih',
  },
  {
    packageId: 'com.android.vending',
    label: 'Google Play Store',
    role: 'Scrolling toko aplikasi & instalasi',
  },
  {
    packageId: 'com.miui.gallery',
    label: 'Galeri MIUI',
    role: 'Muat thumbnail foto & video cepat',
  },
  {
    packageId: 'com.android.camera',
    label: 'Kamera POCO',
    role: 'Cold-boot kamera 64MP/50MP lebih sigap',
  },
  {
    packageId: 'com.google.android.gms',
    label: 'Google Play Services',
    role: 'Responsivitas layanan inti latar belakang',
  },
];

const ART_MODE_OPTIONS: Array<{
  id: ArtCompileMode;
  label: string;
  badge: string;
  description: string;
}> = [
  {
    id: 'speed-profile',
    label: 'Speed-Profile (Seimbang)',
    badge: 'Rekomendasi',
    description:
      'Mengompilasi bagian aplikasi yang paling sering dipakai ke kode native CPU sambil menjaga kapasitas penyimpanan UFS tetap hemat.',
  },
  {
    id: 'speed',
    label: 'Speed AOT Penuh (Ngebut)',
    badge: 'Gaming / UI',
    description:
      'Mengompilasi seluruh kode aplikasi ke instruksi native Helio G96 / Dimensity 810. Membuka aplikasi & game jadi instan, sedikit lebih besar di storage.',
  },
  {
    id: 'everything',
    label: 'Everything (Maksimum)',
    badge: 'Ekstrem',
    description:
      'Kompilasi total seluruh kelas dan metode aplikasi. Cocok khusus untuk launcher atau 1–2 game utama saja.',
  },
  {
    id: 'reset',
    label: 'Reset Cache ART (--reset)',
    badge: 'Perbaikan',
    description:
      'Menghapus profil kompilasi lama yang rusak atau bengkak agar sistem menyusun ulang bytecode ART dari nol.',
  },
];

function isOptimalArtStatus(status: string): boolean {
  const s = status.toLowerCase();
  return s === 'speed' || s === 'speed-profile' || s === 'everything';
}

function getStatusDisplay(status: string): {
  label: string;
  toneClass: string;
  bucket: 'speed' | 'speed-profile' | 'verify' | 'quicken' | 'other';
} {
  const s = status.toLowerCase();
  if (s === 'speed' || s === 'everything') {
    return {
      label: s === 'everything' ? 'Everything (AOT Max)' : 'Speed (AOT Penuh)',
      toneClass: 'text-emerald-400',
      bucket: 'speed',
    };
  }
  if (s === 'speed-profile') {
    return {
      label: 'Speed-Profile (Optimal)',
      toneClass: 'text-sky-400',
      bucket: 'speed-profile',
    };
  }
  if (s === 'verify') {
    return {
      label: 'Verify (Belum Terkompilasi)',
      toneClass: 'text-amber-400',
      bucket: 'verify',
    };
  }
  if (s === 'quicken' || s === 'extract') {
    return {
      label: `${status} (Lambat / JIT)`,
      toneClass: 'text-rose-400',
      bucket: 'quicken',
    };
  }
  return {
    label: status || 'unknown',
    toneClass: 'text-slate-400',
    bucket: 'other',
  };
}

function buildCompileCommand(pkg: string, mode: ArtCompileMode): string {
  if (mode === 'reset') {
    return `cmd package compile --reset ${pkg}`;
  }
  return `cmd package compile -m ${mode} -f ${pkg}`;
}

export const ArtCompilerPanel: React.FC<ArtCompilerPanelProps> = ({
  model,
  isUsbConnected,
  isExecuting,
  userPackages,
  artEntries,
  onConnectUsb,
  onScanArtDexopt,
  onRunCommands,
}) => {
  const { confirmAction, notifyQuickProcess } = useProcessNotification();

  const [compileMode, setCompileMode] = useState<ArtCompileMode>('speed-profile');
  const [selectedPackages, setSelectedPackages] = useState<string[]>([
    'com.miui.home',
    'com.android.systemui',
    'com.android.settings',
    'com.miui.securitycenter',
  ]);
  const [searchQuery, setSearchQuery] = useState('');
  const [filterScope, setFilterScope] = useState<
    'all' | 'needs_compile' | 'optimal' | 'ui_games'
  >('all');
  const [customPkgInput, setCustomPkgInput] = useState('');
  const [customInputError, setCustomInputError] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const curatedNameMap = useMemo(() => {
    const map = new Map<string, string>();
    CORE_UI_TARGETS.forEach((item) => map.set(item.packageId, item.label));
    POPULAR_POCO_GAMES.forEach((g) => map.set(g.id, g.name));
    ALL_CURATED_PACKAGES.forEach((p) => {
      if (!map.has(p.id)) map.set(p.id, p.name);
    });
    return map;
  }, []);

  const gamePackageSet = useMemo(
    () => new Set(POPULAR_POCO_GAMES.map((g) => g.id)),
    []
  );

  // Merge scanned device dexopt data with fallback curated targets when not yet scanned
  const displayEntries = useMemo<ArtDexoptEntry[]>(() => {
    if (artEntries && artEntries.length > 0) {
      return artEntries;
    }

    const fallbackList: ArtDexoptEntry[] = [];
    const seen = new Set<string>();

    CORE_UI_TARGETS.forEach((t) => {
      seen.add(t.packageId);
      fallbackList.push({
        packageId: t.packageId,
        abi: 'arm64',
        status: 'belum-dipindai',
        reason: 'Target UI',
        isPriorityUi: true,
      });
    });

    POPULAR_POCO_GAMES.forEach((g) => {
      if (seen.has(g.id)) return;
      seen.add(g.id);
      fallbackList.push({
        packageId: g.id,
        abi: 'arm64',
        status: 'belum-dipindai',
        reason: g.genre,
        isPriorityUi: false,
      });
    });

    if (userPackages) {
      Array.from(userPackages)
        .slice(0, 60)
        .forEach((pkg) => {
          if (seen.has(pkg)) return;
          seen.add(pkg);
          fallbackList.push({
            packageId: pkg,
            abi: 'arm64',
            status: 'belum-dipindai',
            reason: 'Aplikasi User',
            isPriorityUi: false,
          });
        });
    }

    return fallbackList;
  }, [artEntries, userPackages]);

  const scannedStats = useMemo(() => {
    const list = artEntries ?? [];
    const total = list.length;
    const optimal = list.filter((e) => isOptimalArtStatus(e.status)).length;
    const needsCompile = list.filter((e) => !isOptimalArtStatus(e.status)).length;
    const priorityNeeds = list.filter(
      (e) =>
        (e.isPriorityUi || gamePackageSet.has(e.packageId)) &&
        !isOptimalArtStatus(e.status)
    ).length;

    const bucketCounts = {
      speed: 0,
      'speed-profile': 0,
      verify: 0,
      quicken: 0,
      other: 0,
    };
    list.forEach((e) => {
      const info = getStatusDisplay(e.status);
      bucketCounts[info.bucket] += 1;
    });

    const chartData = [
      {
        name: 'Speed',
        count: bucketCounts.speed,
        fill: '#10B981',
      },
      {
        name: 'Speed-Profile',
        count: bucketCounts['speed-profile'],
        fill: '#38BDF8',
      },
      {
        name: 'Verify',
        count: bucketCounts.verify,
        fill: '#F59E0B',
      },
      {
        name: 'Quicken / Extract',
        count: bucketCounts.quicken,
        fill: '#FB7185',
      },
      {
        name: 'Lainnya',
        count: bucketCounts.other,
        fill: '#64748B',
      },
    ];

    return { total, optimal, needsCompile, priorityNeeds, chartData };
  }, [artEntries, gamePackageSet]);

  const filteredEntries = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return displayEntries.filter((entry) => {
      const isUiOrGame =
        entry.isPriorityUi || gamePackageSet.has(entry.packageId);
      const isUserInstalled = userPackages
        ? userPackages.has(entry.packageId)
        : false;

      if (filterScope === 'needs_compile') {
        if (artEntries && artEntries.length > 0) {
          if (isOptimalArtStatus(entry.status)) return false;
        }
      } else if (filterScope === 'optimal') {
        if (!isOptimalArtStatus(entry.status)) return false;
      } else if (filterScope === 'ui_games') {
        if (!isUiOrGame) return false;
      } else if (artEntries && artEntries.length > 0) {
        // On 'all' after real scan, prioritize UI, games, user apps, and uncompiled packages
        if (
          !isUiOrGame &&
          !isUserInstalled &&
          isOptimalArtStatus(entry.status) &&
          !q
        ) {
          // still include, but search makes everything accessible; cap below for snappy DOM
        }
      }

      if (q) {
        const label = (curatedNameMap.get(entry.packageId) ?? '').toLowerCase();
        return (
          entry.packageId.toLowerCase().includes(q) ||
          label.includes(q) ||
          entry.status.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [
    displayEntries,
    filterScope,
    searchQuery,
    artEntries,
    gamePackageSet,
    userPackages,
    curatedNameMap,
  ]);

  const visibleEntries = useMemo(
    () => filteredEntries.slice(0, 120),
    [filteredEntries]
  );

  const selectedCommands = useMemo(
    () => selectedPackages.map((pkg) => buildCompileCommand(pkg, compileMode)),
    [selectedPackages, compileMode]
  );

  const togglePackage = (pkgId: string) => {
    setSelectedPackages((prev) =>
      prev.includes(pkgId)
        ? prev.filter((item) => item !== pkgId)
        : [...prev, pkgId]
    );
  };

  const applyPresetTarget = (
    targetType: 'ui_core' | 'games' | 'slow_scanned'
  ) => {
    if (targetType === 'ui_core') {
      const uiIds = CORE_UI_TARGETS.map((t) => t.packageId);
      setSelectedPackages(uiIds);
      setCompileMode('speed-profile');
      notifyQuickProcess(
        'Preset UI & Launcher Dipilih',
        `Memilih ${uiIds.length} modul antarmuka MIUI/SystemUI...`,
        'Mengatur profil Speed-Profile...',
        `${uiIds.length} paket antarmuka inti siap dikompilasi.`
      );
      return;
    }

    if (targetType === 'games') {
      const scannedSet = new Set(displayEntries.map((e) => e.packageId));
      const installedGames = POPULAR_POCO_GAMES.filter(
        (g) =>
          (userPackages && userPackages.has(g.id)) || scannedSet.has(g.id)
      ).map((g) => g.id);

      const finalGames =
        installedGames.length > 0
          ? ['com.miui.home', ...installedGames]
          : ['com.miui.home', ...POPULAR_POCO_GAMES.slice(0, 4).map((g) => g.id)];

      const uniqueGames = Array.from(new Set(finalGames));
      setSelectedPackages(uniqueGames);
      setCompileMode('speed');
      notifyQuickProcess(
        'Preset Game & Launcher Dipilih',
        `Mendeteksi game populer di daftar aplikasi...`,
        'Mengatur mode kompilasi Speed (AOT Penuh)...',
        `${uniqueGames.length} paket game & launcher dipilih untuk mode Speed.`
      );
      return;
    }

    if (targetType === 'slow_scanned') {
      const slowIds = (artEntries ?? [])
        .filter(
          (e) =>
            !isOptimalArtStatus(e.status) &&
            (e.isPriorityUi ||
              gamePackageSet.has(e.packageId) ||
              !userPackages ||
              userPackages.has(e.packageId))
        )
        .slice(0, 45)
        .map((e) => e.packageId);

      if (slowIds.length === 0) {
        notifyQuickProcess(
          'Pemindaian ART Diperlukan',
          'Mengecek daftar status ART...',
          'Belum ada aplikasi berstatus verify/quicken yang dipindai.',
          'Klik "Pindai Status ART" terlebih dahulu saat USB terhubung.'
        );
        return;
      }

      setSelectedPackages(slowIds);
      setCompileMode('speed-profile');
      notifyQuickProcess(
        'Target Aplikasi Lambat Dipilih',
        `Menyaring paket berstatus verify / quicken...`,
        `Menandai ${slowIds.length} aplikasi...`,
        `${slowIds.length} aplikasi yang belum optimal siap dikompilasi.`
      );
    }
  };

  const handleAddCustomPkg = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = customPkgInput.trim();
    if (!cleaned) return;
    if (!isValidPackageId(cleaned)) {
      setCustomInputError(
        'Format package ID tidak valid (contoh: com.mobile.legends).'
      );
      return;
    }
    setCustomInputError(null);
    if (!selectedPackages.includes(cleaned)) {
      setSelectedPackages((prev) => [cleaned, ...prev]);
    }
    setCustomPkgInput('');
  };

  const handleCopyText = async (key: string, text: string, label: string) => {
    const confirmed = await confirmAction({
      title: `Salin ${label}?`,
      message: 'Baris perintah ADB akan disalin ke clipboard komputer Anda.',
      details: text,
      confirmLabel: 'Salin Perintah',
    });
    if (!confirmed) return;
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(null), 1800);
      notifyQuickProcess(
        `Salin ${label}`,
        'Menyiapkan perintah ADB...',
        'Menyalin ke clipboard...',
        `${label} berhasil disalin.`
      );
    } catch {
      // Ignore clipboard restriction
    }
  };

  const handleRunSelectedViaUsb = async () => {
    if (!isUsbConnected || selectedCommands.length === 0) return;
    const modeLabel =
      ART_MODE_OPTIONS.find((m) => m.id === compileMode)?.label ?? compileMode;

    const confirmed = await confirmAction({
      title: `Kompilasi ART ${selectedPackages.length} Aplikasi (${modeLabel})?`,
      message:
        'Proses ini mengeksekusi cmd package compile langsung di HP melalui WebUSB ADB. Aman tanpa root dan tidak menghapus data aplikasi.',
      details: selectedCommands.slice(0, 6).join('\n'),
      confirmLabel: 'Mulai Kompilasi',
    });
    if (!confirmed) return;

    await onRunCommands(
      `Kompilasi ART (${compileMode} · ${selectedPackages.length} Paket)`,
      selectedCommands
    );
    await onScanArtDexopt();
  };

  const handleRunBgDexoptJob = async () => {
    if (!isUsbConnected) return;
    const confirmed = await confirmAction({
      title: 'Jalankan Optimasi ART Sistem (bg-dexopt-job)?',
      message:
        'Android akan memicu kompilasi latar belakang resmi untuk seluruh paket di perangkat Android. Proses bisa memakan waktu 30–90 detik di perangkat.',
      details: 'cmd package bg-dexopt-job',
      confirmLabel: 'Jalankan Sekarang',
    });
    if (!confirmed) return;

    await onRunCommands('Optimasi ART Sistem (bg-dexopt-job)', [
      'cmd package bg-dexopt-job',
    ]);
    await onScanArtDexopt();
  };

  const handleDownloadScript = async (os: 'bat' | 'sh') => {
    if (selectedCommands.length === 0) return;
    const prefix =
      model === 'universal' ? 'android-universal' : `poco-m4-pro-${model}`;
    const bannerLabel =
      model === 'universal'
        ? 'Android Universal (Multi-OEM)'
        : `POCO M4 Pro (${model.toUpperCase()})`;
    const filename =
      os === 'bat'
        ? `${prefix}-art-${compileMode}.bat`
        : `${prefix}-art-${compileMode}.sh`;

    const confirmed = await confirmAction({
      title: `Unduh Skrip Akselerasi ART (${os.toUpperCase()})?`,
      message: `Skrip ADB untuk ${selectedCommands.length} paket (${compileMode}) akan diunduh ke komputer Anda.`,
      details: `File: ${filename}`,
      confirmLabel: 'Unduh Skrip',
    });
    if (!confirmed) return;

    const header =
      os === 'bat'
        ? `@echo off\necho === ${bannerLabel} ART Compiler [${compileMode}] ===\n`
        : `#!/usr/bin/env bash\nset -e\necho "=== ${bannerLabel} ART Compiler [${compileMode}] ==="\n`;
    const body = selectedCommands.map((cmd) => `adb shell ${cmd}`).join('\n');
    const footer =
      os === 'bat'
        ? '\necho Selesai!\npause\n'
        : '\necho "Selesai!"\n';

    downloadTextFile(filename, `${header}${body}${footer}`);
  };

  return (
    <div className="pt-5 space-y-5">
      {/* Header & Action Bar */}
      <div className="border border-slate-800 bg-[#0D1018] rounded-xl p-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-start lg:justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-x-2 text-xs text-slate-400">
              <span className="font-medium text-amber-400">
                Android Runtime (ART) &amp; Dexopt
              </span>
              <span aria-hidden="true">·</span>
              <span>Non-Root</span>
              <span aria-hidden="true">·</span>
              <span>
                {model === '4g'
                  ? 'Chipset Helio G96'
                  : model === '5g'
                  ? 'Chipset Dimensity 810'
                  : 'Semua Chipset Android'}
              </span>
            </div>
            <h2 className="text-base sm:text-lg font-semibold text-slate-100 flex items-center gap-2">
              <Zap className="w-4 h-4 text-amber-400 shrink-0" />
              <span>Studio Akselerasi ART &amp; Kompilasi Aplikasi</span>
            </h2>
            <p className="text-xs text-slate-400 max-w-3xl leading-relaxed">
              Setelah update MIUI/HyperOS atau install ulang aplikasi, banyak
              paket tertahan di mode{' '}
              <code className="font-mono text-amber-300">verify</code> atau{' '}
              <code className="font-mono text-rose-300">quicken</code> sehingga
              terasa patah-patah. Pindai status ART asli perangkat Anda lalu
              kompilasi launcher, System UI, dan game ke kode mesin native{' '}
              <code className="font-mono text-emerald-300">speed-profile</code>{' '}
              atau <code className="font-mono text-emerald-300">speed</code>.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {isUsbConnected ? (
              <>
                <button
                  type="button"
                  disabled={isExecuting}
                  onClick={() => void onScanArtDexopt()}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg bg-amber-400 text-slate-950 hover:bg-amber-300 transition-colors disabled:opacity-45 cursor-pointer whitespace-nowrap"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>
                    {artEntries ? 'Pindai Ulang Status ART' : 'Pindai Status ART'}
                  </span>
                </button>
                <button
                  type="button"
                  disabled={isExecuting}
                  onClick={() => void handleRunBgDexoptJob()}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-slate-700 bg-[#0B0E15] text-slate-200 hover:border-emerald-400/70 transition-colors disabled:opacity-45 cursor-pointer whitespace-nowrap"
                >
                  <Cpu className="w-3.5 h-3.5 text-emerald-400" />
                  <span>bg-dexopt-job</span>
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={onConnectUsb}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg bg-amber-400 text-slate-950 hover:bg-amber-300 transition-colors cursor-pointer whitespace-nowrap"
              >
                <Usb className="w-3.5 h-3.5" />
                <span>Hubungkan USB untuk Scan</span>
              </button>
            )}
          </div>
        </div>

        {/* Scanned Telemetry Metrics + Recharts Distribution */}
        {artEntries && artEntries.length > 0 && (
          <div className="pt-4 border-t border-slate-800/80 grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
            <div className="lg:col-span-5 grid grid-cols-2 gap-2.5">
              <div className="rounded-lg border border-slate-800 bg-[#090B10] p-3">
                <div className="text-[11px] text-slate-400">
                  Total Paket Terpindai
                </div>
                <div className="mt-1 text-xl font-mono tabular-nums font-bold text-slate-100">
                  {scannedStats.total}
                </div>
                <div className="text-[11px] text-slate-500 mt-0.5">
                  Dari dumpsys package dexopt
                </div>
              </div>

              <div className="rounded-lg border border-slate-800 bg-[#090B10] p-3">
                <div className="text-[11px] text-slate-400">
                  Sudah Optimal (Speed)
                </div>
                <div className="mt-1 text-xl font-mono tabular-nums font-bold text-emerald-400">
                  {scannedStats.optimal}
                </div>
                <div className="text-[11px] text-slate-500 mt-0.5 font-mono tabular-nums">
                  {scannedStats.total > 0
                    ? `${Math.round(
                        (scannedStats.optimal / scannedStats.total) * 100
                      )}% terkompilasi`
                    : '0%'}
                </div>
              </div>

              <div className="rounded-lg border border-slate-800 bg-[#090B10] p-3">
                <div className="text-[11px] text-slate-400">
                  Perlu Kompilasi (Verify/JIT)
                </div>
                <div className="mt-1 text-xl font-mono tabular-nums font-bold text-amber-400">
                  {scannedStats.needsCompile}
                </div>
                <div className="text-[11px] text-slate-500 mt-0.5">
                  Masih memakai filter ringan
                </div>
              </div>

              <div className="rounded-lg border border-slate-800 bg-[#090B10] p-3">
                <div className="text-[11px] text-slate-400">
                  UI &amp; Game Belum Optimal
                </div>
                <div className="mt-1 text-xl font-mono tabular-nums font-bold text-rose-400">
                  {scannedStats.priorityNeeds}
                </div>
                <div className="text-[11px] text-slate-500 mt-0.5">
                  Prioritas utama akselerasi
                </div>
              </div>
            </div>

            <div className="lg:col-span-7 rounded-lg border border-slate-800 bg-[#090B10] p-3.5 flex flex-col">
              <div className="flex items-center justify-between gap-2 mb-2">
                <div className="text-xs font-semibold text-slate-200">
                  Distribusi Filter Kompilasi ART Perangkat
                </div>
                <div className="text-[11px] font-mono tabular-nums text-slate-400">
                  {scannedStats.total} paket
                </div>
              </div>
              <div className="h-[155px] w-full cursor-crosshair">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={scannedStats.chartData}
                    margin={{ top: 6, right: 12, left: -18, bottom: 0 }}
                  >
                    <CartesianGrid
                      strokeDasharray="3 3"
                      stroke="#1E293B"
                      vertical={false}
                    />
                    <XAxis
                      dataKey="name"
                      tick={{ fill: '#94A3B8', fontSize: 11 }}
                      axisLine={{ stroke: '#334155' }}
                      tickLine={false}
                    />
                    <YAxis
                      tick={{ fill: '#94A3B8', fontSize: 11 }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <Tooltip
                      cursor={{ fill: 'rgba(245, 158, 11, 0.08)' }}
                      isAnimationActive={true}
                      animationDuration={180}
                      animationEasing="ease-out"
                      wrapperStyle={{
                        outline: 'none',
                        pointerEvents: 'none',
                        transition:
                          'transform 140ms cubic-bezier(0.16, 1, 0.3, 1), opacity 140ms ease',
                      }}
                      content={
                        <ArtDistributionTooltip
                          totalPackages={scannedStats.total}
                        />
                      }
                    />
                    <Bar
                      dataKey="count"
                      radius={[5, 5, 0, 0]}
                      isAnimationActive={true}
                      animationDuration={500}
                      animationEasing="ease-out"
                    >
                      {scannedStats.chartData.map((entry) => (
                        <Cell key={entry.name} fill={entry.fill} />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Quick Presets + Compiler Mode Selection */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        {/* Left: Target Presets & Compiler Mode */}
        <div className="xl:col-span-5 border border-slate-800 bg-[#0D1018] rounded-xl p-5 space-y-4">
          <div className="space-y-1">
            <h3 className="text-sm font-semibold text-slate-100">
              1. Pilih Profil Target &amp; Mode Kompilasi
            </h3>
            <p className="text-xs text-slate-400">
              Pilih kelompok aplikasi prioritas dengan 1 klik, lalu tentukan
              tingkat kompilasi bytecode ART.
            </p>
          </div>

          <div className="space-y-2">
            <div className="text-[11px] font-medium text-slate-300">
              Paket Target Cepat
            </div>
            <div className="grid grid-cols-1 gap-2">
              <button
                type="button"
                onClick={() => applyPresetTarget('ui_core')}
                className="text-left p-3 rounded-lg border border-slate-800 bg-[#090B10] hover:border-amber-400/60 transition-colors cursor-pointer"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-slate-100 inline-flex items-center gap-1.5">
                    <Layers className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                    <span>Antarmuka MIUI &amp; Sistem Inti</span>
                  </span>
                  <span className="text-[11px] font-mono text-sky-400">
                    speed-profile · 8 paket
                  </span>
                </div>
                <p className="text-[11px] text-slate-400 mt-1">
                  Memperhalus POCO Launcher, SystemUI, Control Center, Setelan,
                  Kamera, dan Galeri.
                </p>
              </button>

              <button
                type="button"
                onClick={() => applyPresetTarget('games')}
                className="text-left p-3 rounded-lg border border-slate-800 bg-[#090B10] hover:border-emerald-400/60 transition-colors cursor-pointer"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-slate-100 inline-flex items-center gap-1.5">
                    <Gamepad2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                    <span>Game Populer &amp; Launcher (AOT Penuh)</span>
                  </span>
                  <span className="text-[11px] font-mono text-emerald-400">
                    speed
                  </span>
                </div>
                <p className="text-[11px] text-slate-400 mt-1">
                  Memilih game terpasang (MLBB, PUBG, Free Fire, CODM, Genshin)
                  ditambah Launcher untuk minimal frame-drop.
                </p>
              </button>

              <button
                type="button"
                onClick={() => applyPresetTarget('slow_scanned')}
                className="text-left p-3 rounded-lg border border-slate-800 bg-[#090B10] hover:border-sky-400/60 transition-colors cursor-pointer"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-slate-100 inline-flex items-center gap-1.5">
                    <Sparkles className="w-3.5 h-3.5 text-sky-400 shrink-0" />
                    <span>Pilih Aplikasi Belum Optimal (Verify / JIT)</span>
                  </span>
                  <span className="text-[11px] font-mono text-amber-400">
                    {artEntries
                      ? `${scannedStats.needsCompile} tersedia`
                      : 'Butuh Scan'}
                  </span>
                </div>
                <p className="text-[11px] text-slate-400 mt-1">
                  Otomatis menandai paket hasil pemindaian USB yang masih
                  berstatus verify, quicken, atau extract.
                </p>
              </button>
            </div>
          </div>

          <div className="space-y-2 pt-2 border-t border-slate-800/80">
            <div className="text-[11px] font-medium text-slate-300">
              Mode Kompilasi ART
            </div>
            <div className="space-y-1.5">
              {ART_MODE_OPTIONS.map((opt) => {
                const active = compileMode === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setCompileMode(opt.id)}
                    className={`w-full text-left p-2.5 rounded-lg border transition-colors cursor-pointer ${
                      active
                        ? 'border-amber-400 bg-amber-400/10'
                        : 'border-slate-800 bg-[#090B10] hover:border-slate-700'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={`text-xs font-semibold ${
                          active ? 'text-amber-300' : 'text-slate-200'
                        }`}
                      >
                        {opt.label}
                      </span>
                      <span className="text-[11px] font-mono text-slate-400">
                        {opt.badge}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-400 mt-1 leading-relaxed">
                      {opt.description}
                    </p>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Right: Package Selector & Execution Queue */}
        <div className="xl:col-span-7 border border-slate-800 bg-[#0D1018] rounded-xl p-5 flex flex-col justify-between space-y-4">
          <div className="space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="text-sm font-semibold text-slate-100">
                    2. Daftar Paket Target
                  </h3>
                  <SelectionCounterBadge
                    count={selectedPackages.length}
                    suffix="dipilih"
                    variant="pill"
                  />
                </div>
                <p className="text-xs text-slate-400">
                  Centang aplikasi yang ingin dipercepat atau tambah Package ID
                  manual.
                </p>
              </div>
              {selectedPackages.length > 0 && (
                <button
                  type="button"
                  onClick={() => setSelectedPackages([])}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-lg border border-slate-700 bg-[#090B10] text-slate-300 hover:border-slate-500 transition-colors cursor-pointer self-start whitespace-nowrap"
                >
                  <RotateCcw className="w-3 h-3" />
                  <span>Kosongkan</span>
                  <SelectionCounterBadge
                    count={selectedPackages.length}
                    variant="inline"
                  />
                </button>
              )}
            </div>

            {/* Search & Scope Filter */}
            <div className="flex flex-col sm:flex-row gap-2">
              <div className="relative flex-1">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Cari nama aplikasi, package ID, atau status (verify/speed)..."
                  className="w-full pl-8 pr-3 py-2 text-xs rounded-lg border border-slate-800 bg-[#090B10] text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-amber-400"
                />
              </div>

              <div className="flex items-center gap-1 p-1 rounded-lg border border-slate-800 bg-[#090B10] overflow-x-auto">
                {(
                  [
                    { id: 'all', label: 'Semua' },
                    { id: 'ui_games', label: 'UI & Game' },
                    { id: 'needs_compile', label: 'Perlu Optimasi' },
                    { id: 'optimal', label: 'Sudah Optimal' },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setFilterScope(tab.id)}
                    className={`px-2.5 py-1 text-[11px] font-medium rounded-md whitespace-nowrap transition-colors cursor-pointer ${
                      filterScope === tab.id
                        ? 'bg-amber-400 text-slate-950 font-semibold'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Add Custom Package Form */}
            <form onSubmit={handleAddCustomPkg} className="space-y-1">
              <div className="flex gap-2">
                <input
                  type="text"
                  value={customPkgInput}
                  onChange={(e) => setCustomPkgInput(e.target.value)}
                  placeholder="Tambah Package ID manual (misal: com.ss.android.ugc.trill)"
                  className="flex-1 px-3 py-1.5 text-xs font-mono rounded-lg border border-slate-800 bg-[#090B10] text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-amber-400"
                />
                <button
                  type="submit"
                  className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold rounded-lg border border-slate-700 bg-[#0B0E15] text-slate-200 hover:border-amber-400/70 transition-colors cursor-pointer whitespace-nowrap"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Tambah</span>
                </button>
              </div>
              {customInputError && (
                <p className="text-[11px] text-rose-400">{customInputError}</p>
              )}
            </form>

            {/* Package Rows */}
            <div className="max-h-[370px] overflow-y-auto divide-y divide-slate-800/80 rounded-lg border border-slate-800 bg-[#090B10]">
              {visibleEntries.length === 0 ? (
                <div className="p-6 text-center text-xs text-slate-400">
                  Tidak ada paket yang cocok dengan filter saat ini.
                </div>
              ) : (
                visibleEntries.map((entry) => {
                  const checked = selectedPackages.includes(entry.packageId);
                  const friendlyName =
                    curatedNameMap.get(entry.packageId) ?? entry.packageId;
                  const statusInfo = getStatusDisplay(entry.status);
                  const singleCmd = buildCompileCommand(
                    entry.packageId,
                    compileMode
                  );

                  return (
                    <div
                      key={entry.packageId}
                      className={`px-3 py-2.5 flex items-center justify-between gap-3 transition-colors ${
                        checked ? 'bg-amber-400/5' : 'hover:bg-slate-800/30'
                      }`}
                    >
                      <label className="flex items-start gap-2.5 min-w-0 flex-1 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => togglePackage(entry.packageId)}
                          className="w-3.5 h-3.5 mt-0.5 rounded border-slate-600 bg-[#07090D] accent-amber-400 shrink-0"
                        />
                        <div className="min-w-0">
                          <div className="text-xs font-medium text-slate-100 truncate">
                            {friendlyName}
                          </div>
                          <div className="flex flex-wrap items-center gap-x-1.5 text-[11px] font-mono text-slate-400">
                            <span className="truncate">{entry.packageId}</span>
                            <span aria-hidden="true">·</span>
                            <span>{entry.abi}</span>
                            <span aria-hidden="true">·</span>
                            <span
                              className={
                                entry.status === 'belum-dipindai'
                                  ? 'text-slate-500'
                                  : statusInfo.toneClass
                              }
                            >
                              {entry.status === 'belum-dipindai'
                                ? entry.reason
                                : `${statusInfo.label} (${entry.reason})`}
                            </span>
                          </div>
                        </div>
                      </label>

                      <div className="flex items-center gap-1.5 shrink-0">
                        {isUsbConnected && (
                          <button
                            type="button"
                            disabled={isExecuting}
                            onClick={() =>
                              void onRunCommands(
                                `Kompilasi ART ${friendlyName}`,
                                [singleCmd]
                              )
                            }
                            title={`Jalankan ${singleCmd}`}
                            className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold rounded-md bg-amber-400/15 text-amber-300 border border-amber-400/30 hover:bg-amber-400 hover:text-slate-950 transition-colors disabled:opacity-45 cursor-pointer whitespace-nowrap"
                          >
                            <Play className="w-3 h-3" />
                            <span>Kompilasi</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() =>
                            void handleCopyText(
                              `art-${entry.packageId}`,
                              `adb shell ${singleCmd}`,
                              `Perintah ART (${entry.packageId})`
                            )
                          }
                          title="Salin perintah ADB"
                          className="p-1.5 rounded-md border border-slate-800 bg-[#0D1018] text-slate-400 hover:text-slate-100 hover:border-slate-600 transition-colors cursor-pointer"
                        >
                          {copiedKey === `art-${entry.packageId}` ? (
                            <Check className="w-3.5 h-3.5 text-emerald-400" />
                          ) : (
                            <Copy className="w-3.5 h-3.5" />
                          )}
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
            {filteredEntries.length > 120 && (
              <p className="text-[11px] text-slate-500 font-mono tabular-nums">
                Menampilkan 120 dari {filteredEntries.length} paket. Gunakan
                kolom pencarian untuk menyaring paket tertentu.
              </p>
            )}
          </div>

          {/* Batch Action Footer */}
          <div className="pt-3 border-t border-slate-800/80 flex flex-wrap items-center justify-between gap-2">
            <div className="text-[11px] font-mono text-slate-400 truncate max-w-full">
              {selectedCommands.length > 0
                ? `Pratinjau: adb shell ${selectedCommands[0]}`
                : 'Pilih minimal 1 paket untuk memulai.'}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {isUsbConnected && (
                <button
                  type="button"
                  disabled={isExecuting || selectedCommands.length === 0}
                  onClick={() => void handleRunSelectedViaUsb()}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg bg-amber-400 text-slate-950 hover:bg-amber-300 transition-colors disabled:opacity-45 cursor-pointer whitespace-nowrap"
                >
                  <Zap className="w-3.5 h-3.5" />
                  <span>
                    Kompilasi {selectedPackages.length} Paket via USB
                  </span>
                </button>
              )}

              <button
                type="button"
                disabled={selectedCommands.length === 0}
                onClick={() =>
                  void handleCopyText(
                    'art-batch',
                    selectedCommands.map((c) => `adb shell ${c}`).join('\n'),
                    `Skrip ART (${selectedCommands.length} Paket)`
                  )
                }
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-slate-700 bg-[#0B0E15] text-slate-200 hover:border-slate-500 transition-colors disabled:opacity-45 cursor-pointer whitespace-nowrap"
              >
                {copiedKey === 'art-batch' ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-emerald-400" />
                    <span>Tersalin</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" />
                    <span>Salin ADB ({selectedCommands.length})</span>
                  </>
                )}
              </button>

              <button
                type="button"
                disabled={selectedCommands.length === 0}
                onClick={() => void handleDownloadScript('bat')}
                className="inline-flex items-center gap-1.5 px-2.5 py-2 text-xs font-medium rounded-lg border border-slate-700 bg-[#0B0E15] text-slate-200 hover:border-slate-500 transition-colors disabled:opacity-45 cursor-pointer whitespace-nowrap"
              >
                <Download className="w-3.5 h-3.5" />
                <span>.BAT</span>
              </button>

              <button
                type="button"
                disabled={selectedCommands.length === 0}
                onClick={() => void handleDownloadScript('sh')}
                className="inline-flex items-center gap-1.5 px-2.5 py-2 text-xs font-medium rounded-lg border border-slate-700 bg-[#0B0E15] text-slate-200 hover:border-slate-500 transition-colors disabled:opacity-45 cursor-pointer whitespace-nowrap"
              >
                <Download className="w-3.5 h-3.5" />
                <span>.SH</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
