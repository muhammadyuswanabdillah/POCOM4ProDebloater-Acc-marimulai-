import React, { useId, useMemo, useState } from 'react';
import {
  Search,
  Square,
  Eraser,
  Moon,
  Archive,
  Plus,
  Check,
  Copy,
  Usb,
  RefreshCw,
  Download,
} from 'lucide-react';
import {
  LayoutGroup,
  MotionConfig,
  motion,
  useReducedMotion,
} from 'motion/react';
import {
  ALL_CURATED_PACKAGES,
  COMMON_BACKGROUND_TARGETS,
  PackageCategory,
} from '../data/pocoPackages';
import { useProcessNotification } from './ProcessNotificationContext';

interface LiveAppInspectorProps {
  isUsbConnected: boolean;
  isExecuting: boolean;
  installedPackages: Set<string> | null;
  userPackages: Set<string> | null;
  systemPackages: Set<string> | null;
  selectedIds: string[];
  backedUpIds: Set<string>;
  onConnectUsb: () => void;
  onRescan: () => void;
  onExportInstalledInventory: (format: 'csv' | 'txt') => void;
  onAddToQueue: (pkgId: string) => void;
  onBackupApk: (pkgId: string) => void;
  onRunCommands: (title: string, commands: string[]) => void;
}

type AppScopeFilter = 'all' | 'user' | 'system';
type LiveBloatCategory = 'all' | 'miui' | 'google' | 'vendor' | 'ads';

const LIVE_CATEGORY_TABS: Array<{ id: LiveBloatCategory; label: string }> = [
  { id: 'all', label: 'Semua Kategori' },
  { id: 'miui', label: 'MIUI' },
  { id: 'google', label: 'Google' },
  { id: 'vendor', label: 'Vendor' },
  { id: 'ads', label: 'Ads' },
];

const CURATED_CATEGORY_MAP = new Map<string, PackageCategory>(
  ALL_CURATED_PACKAGES.map((p) => [p.id, p.category])
);

function inferLivePackageCategory(
  pkgId: string
): Exclude<LiveBloatCategory, 'all'> | 'other' {
  const curated = CURATED_CATEGORY_MAP.get(pkgId);
  if (
    curated === 'miui' ||
    curated === 'google' ||
    curated === 'vendor' ||
    curated === 'ads'
  ) {
    return curated;
  }
  const lower = pkgId.toLowerCase();
  if (
    /(^|\.)(ads|adservice|analytics|telemetry|msa|daemon|tracker)(\.|$)|facebook\.(appmanager|services|system)/.test(
      lower
    )
  ) {
    return 'ads';
  }
  if (/^(com\.miui\.|com\.xiaomi\.|com\.mi\.|com\.poco\.)/.test(lower)) {
    return 'miui';
  }
  if (
    /^(com\.google\.|com\.android\.vending|com\.android\.chrome)/.test(lower)
  ) {
    return 'google';
  }
  if (
    /^(com\.mediatek\.|com\.qualcomm\.|com\.qti\.|com\.samsung\.|com\.sec\.|com\.coloros\.|com\.oplus\.|com\.oppo\.|com\.realme\.|com\.vivo\.|com\.iqoo\.|com\.transsion\.|com\.infinix\.|com\.tecno\.|com\.android\.)/.test(
      lower
    )
  ) {
    return 'vendor';
  }
  return 'other';
}

const CRITICAL_IDS = new Set(
  ALL_CURATED_PACKAGES.filter((p) => p.safety === 'critical').map((p) => p.id)
);

export const LiveAppInspector: React.FC<LiveAppInspectorProps> = ({
  isUsbConnected,
  isExecuting,
  installedPackages,
  userPackages,
  systemPackages,
  selectedIds,
  backedUpIds,
  onConnectUsb,
  onRescan,
  onExportInstalledInventory,
  onAddToQueue,
  onBackupApk,
  onRunCommands,
}) => {
  const { confirmAction, notifyQuickProcess } = useProcessNotification();
  const scopeGroupId = useId();
  const shouldReduceMotion = Boolean(useReducedMotion());
  const [search, setSearch] = useState('');
  const [scope, setScope] = useState<AppScopeFilter>('user');
  const [categoryFilter, setCategoryFilter] = useState<LiveBloatCategory>('all');
  const [manualPkg, setManualPkg] = useState('');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const liveFilterKey = `${scope}::${categoryFilter}::${search.trim().toLowerCase()}`;

  const nameLookup = useMemo(() => {
    const map = new Map<string, string>();
    ALL_CURATED_PACKAGES.forEach((p) => map.set(p.id, p.name));
    COMMON_BACKGROUND_TARGETS.forEach((p) => {
      if (!map.has(p.id)) map.set(p.id, p.name);
    });
    return map;
  }, []);

  const selectedSet = useMemo(() => new Set(selectedIds), [selectedIds]);

  const baseRows = useMemo(() => {
    if (!installedPackages) return [];
    const list: Array<{
      id: string;
      name: string;
      isUser: boolean;
      category: Exclude<LiveBloatCategory, 'all'> | 'other';
    }> = [];
    installedPackages.forEach((id) => {
      const isUser = userPackages ? userPackages.has(id) : false;
      const isSystem = systemPackages ? systemPackages.has(id) : !isUser;
      if (scope === 'user' && !isUser) return;
      if (scope === 'system' && !isSystem) return;

      const friendly = nameLookup.get(id) ?? id;
      if (search.trim()) {
        const q = search.trim().toLowerCase();
        if (
          !id.toLowerCase().includes(q) &&
          !friendly.toLowerCase().includes(q)
        ) {
          return;
        }
      }
      list.push({
        id,
        name: friendly,
        isUser,
        category: inferLivePackageCategory(id),
      });
    });

    list.sort((a, b) => a.name.localeCompare(b.name));
    return list;
  }, [installedPackages, userPackages, systemPackages, scope, search, nameLookup]);

  const categoryCounts = useMemo(() => {
    const counts: Record<LiveBloatCategory, number> = {
      all: baseRows.length,
      miui: 0,
      google: 0,
      vendor: 0,
      ads: 0,
    };
    baseRows.forEach((row) => {
      if (row.category !== 'other') {
        counts[row.category] += 1;
      }
    });
    return counts;
  }, [baseRows]);

  const rows = useMemo(
    () =>
      categoryFilter === 'all'
        ? baseRows
        : baseRows.filter((row) => row.category === categoryFilter),
    [baseRows, categoryFilter]
  );

  const handleCopy = async (key: string, cmd: string) => {
    const confirmed = await confirmAction({
      title: 'Salin Perintah Cepat ADB?',
      message: 'Perintah ADB di bawah akan disalin ke clipboard komputer Anda.',
      details: cmd,
      confirmLabel: 'Salin Perintah',
    });
    if (!confirmed) return;
    try {
      await navigator.clipboard.writeText(cmd);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(null), 1600);
      notifyQuickProcess(
        'Salin Perintah ADB',
        'Menyiapkan perintah cepat...',
        'Menyalin ke clipboard...',
        'Perintah ADB berhasil disalin.'
      );
    } catch {
      // Ignore clipboard failure
    }
  };

  const handleAddToQueueClick = async (pkgId: string) => {
    const confirmed = await confirmAction({
      title: 'Tambahkan ke Antrean Debloat?',
      message: `Paket ${pkgId} akan dimasukkan ke daftar pilihan pada Panel Eksekusi.`,
      confirmLabel: 'Tambah ke Antrean',
    });
    if (!confirmed) return;
    onAddToQueue(pkgId);
  };

  if (!isUsbConnected || !installedPackages) {
    const previewPkg = manualPkg.trim() || 'com.shopee.id';
    return (
      <div className="p-6 space-y-5">
        <div className="p-5 rounded-xl border border-dashed border-slate-700 bg-[#0D1018] flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div className="space-y-1">
            <h2 className="text-sm font-semibold text-slate-100">
              Pemindai Aplikasi Langsung (Live App Inspector)
            </h2>
            <p className="text-xs text-slate-400 max-w-xl leading-relaxed">
              Hubungkan perangkat Android lewat USB untuk memindai seluruh aplikasi pengguna dan sistem yang terpasang, lalu lakukan Force Stop, hapus cache aman, batasi background, atau backup APK langsung.
            </p>
          </div>
          <button
            type="button"
            onClick={onConnectUsb}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-lg bg-amber-400 text-slate-950 hover:bg-amber-300 transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <Usb className="w-3.5 h-3.5" />
            <span>Hubungkan USB</span>
          </button>
        </div>

        {/* Offline single-package command helper */}
        <div className="border border-slate-800 bg-[#0B0E15] rounded-xl p-4 space-y-3">
          <div className="text-xs font-semibold text-slate-200">
            Alat Perintah Cepat Offline (Masukkan Package ID)
          </div>
          <input
            type="text"
            value={manualPkg}
            onChange={(e) => setManualPkg(e.target.value)}
            placeholder="Contoh: com.shopee.id atau com.zhiliaoapp.musically"
            className="w-full px-3 py-2 text-xs font-mono bg-[#12161F] border border-slate-800 rounded-lg text-slate-100 placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-amber-400"
          />
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            {[
              {
                key: 'stop',
                label: 'Salin Force Stop',
                cmd: `adb shell am force-stop ${previewPkg}`,
              },
              {
                key: 'cache',
                label: 'Salin Hapus Cache Aman',
                cmd: `adb shell rm -rf /sdcard/Android/data/${previewPkg}/cache`,
              },
              {
                key: 'bg',
                label: 'Salin Batasi Background',
                cmd: `adb shell cmd appops set ${previewPkg} RUN_IN_BACKGROUND ignore && adb shell am set-standby-bucket ${previewPkg} restricted`,
              },
            ].map((item) => (
              <button
                key={item.key}
                type="button"
                onClick={() => handleCopy(item.key, item.cmd)}
                className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-slate-800 bg-[#12161F] text-slate-200 hover:border-amber-400/70 transition-colors cursor-pointer"
              >
                {copiedKey === item.key ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-emerald-400" />
                    <span>Tersalin</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" />
                    <span>{item.label}</span>
                  </>
                )}
              </button>
            ))}
          </div>
        </div>
      </div>
    );
  }

  return (
    <MotionConfig reducedMotion="user">
    <div>
      <div className="p-4 sm:p-5 border-b border-slate-800 space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center gap-3">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari dari semua aplikasi terpasang di perangkat Android..."
              aria-label="Cari aplikasi terpasang"
              className="w-full pl-9 pr-3 py-2 text-sm bg-[#0B0E15] border border-slate-800 rounded-lg text-slate-100 placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-amber-400"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onRescan}
              disabled={isExecuting}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-slate-700 bg-[#0B0E15] text-slate-200 hover:border-amber-400/70 transition-colors cursor-pointer disabled:opacity-50 whitespace-nowrap shrink-0"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Pindai Ulang ({installedPackages.size})</span>
            </button>
            <button
              type="button"
              onClick={() => onExportInstalledInventory('csv')}
              disabled={isExecuting}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg bg-slate-100 text-slate-950 hover:bg-white transition-colors cursor-pointer disabled:opacity-50 whitespace-nowrap shrink-0"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Ekspor .CSV</span>
            </button>
            <button
              type="button"
              onClick={() => onExportInstalledInventory('txt')}
              disabled={isExecuting}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-slate-700 bg-[#0B0E15] text-slate-200 hover:border-amber-400/70 transition-colors cursor-pointer disabled:opacity-50 whitespace-nowrap shrink-0"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Ekspor .TXT</span>
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 overflow-x-auto">
            {[
              {
                id: 'user' as AppScopeFilter,
                label: `Aplikasi Pengguna (${userPackages?.size ?? 0})`,
              },
              {
                id: 'system' as AppScopeFilter,
                label: `Aplikasi Sistem (${systemPackages?.size ?? 0})`,
              },
              {
                id: 'all' as AppScopeFilter,
                label: `Semua (${installedPackages.size})`,
              },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setScope(tab.id)}
                className={`relative px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  scope === tab.id
                    ? 'text-slate-950 font-semibold'
                    : 'bg-[#0B0E15] text-slate-400 hover:text-slate-100 border border-slate-800/80'
                }`}
              >
                {scope === tab.id && (
                  <motion.span
                    layoutId={`live-scope-pill-${scopeGroupId}`}
                    transition={{ type: 'spring', stiffness: 440, damping: 32 }}
                    className="absolute inset-0 rounded-md bg-amber-400"
                  />
                )}
                <span className="relative z-10">{tab.label}</span>
              </button>
            ))}
          </div>

          <div
            role="tablist"
            aria-label="Filter kategori bloatware live"
            className="flex items-center gap-1.5 overflow-x-auto"
          >
            {LIVE_CATEGORY_TABS.map((tab) => {
              const active = categoryFilter === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setCategoryFilter(tab.id)}
                  className={`relative inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                    active
                      ? 'text-slate-950 font-semibold'
                      : 'bg-[#0B0E15] text-slate-300 hover:text-slate-100 border border-slate-800/80'
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId={`live-cat-pill-${scopeGroupId}`}
                      transition={{ type: 'spring', stiffness: 440, damping: 32 }}
                      className="absolute inset-0 rounded-md bg-sky-400"
                    />
                  )}
                  <span className="relative z-10">{tab.label}</span>
                  <span
                    className={`relative z-10 font-mono text-[10px] tabular-nums px-1.5 rounded ${
                      active
                        ? 'bg-slate-950/15 text-slate-950'
                        : 'bg-slate-800/80 text-slate-400'
                    }`}
                  >
                    {categoryCounts[tab.id]}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      <LayoutGroup id={`live-list-group-${scopeGroupId}`}>
        {rows.length === 0 ? (
          <motion.div
            key={`live-empty-${liveFilterKey}`}
            initial={shouldReduceMotion ? false : { opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ type: 'spring', stiffness: 380, damping: 28 }}
            className="p-10 text-center text-xs text-slate-400"
          >
            Tidak ada paket terpasang yang cocok dengan pencarian Anda.
          </motion.div>
        ) : (
          <motion.div
            key={liveFilterKey}
            layout="position"
            className="p-3 sm:p-4 space-y-2 max-h-[680px] overflow-y-auto bg-[#090B10]/45"
          >
            {rows.slice(0, 120).map((row, index) => {
              const isCritical = CRITICAL_IDS.has(row.id);
              const isQueued = selectedSet.has(row.id);
              const isBackedUp = backedUpIds.has(row.id);
              const staggerDelay = shouldReduceMotion
                ? 0
                : Math.min(index, 14) * 0.025;

              return (
                <motion.div
                  key={row.id}
                  layout
                  initial={
                    shouldReduceMotion
                      ? false
                      : { opacity: 0, y: 12, scale: 0.985 }
                  }
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  transition={{
                    layout: { type: 'spring', stiffness: 420, damping: 32 },
                    opacity: {
                      duration: shouldReduceMotion ? 0 : 0.2,
                      delay: staggerDelay,
                    },
                    y: {
                      type: 'spring',
                      stiffness: 380,
                      damping: 26,
                      delay: staggerDelay,
                    },
                    scale: {
                      type: 'spring',
                      stiffness: 380,
                      damping: 26,
                      delay: staggerDelay,
                    },
                  }}
                  className="px-4 sm:px-5 py-3.5 rounded-xl border border-slate-800/85 bg-[#0D1018] flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3 hover:border-slate-700 hover:bg-slate-800/30 transition-colors"
                >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5">
                    <span className="text-sm font-semibold text-slate-100">
                      {row.name}
                    </span>
                    {row.name !== row.id && (
                      <code className="text-xs font-mono text-slate-400 break-all">
                        {row.id}
                      </code>
                    )}
                  </div>
                  <div className="flex flex-wrap items-center gap-x-2 text-xs text-slate-400 mt-0.5">
                    <span className={row.isUser ? 'text-sky-300' : 'text-slate-400'}>
                      {row.isUser ? 'Aplikasi Pengguna' : 'Aplikasi Sistem'}
                    </span>
                    {isCritical && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="text-red-400 font-semibold">
                          Sistem Kritis
                        </span>
                      </>
                    )}
                    {isBackedUp && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="text-amber-300 font-medium">
                          APK Dicadangkan
                        </span>
                      </>
                    )}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    disabled={isExecuting}
                    onClick={() =>
                      onRunCommands(`Force Stop ${row.id}`, [
                        `am force-stop ${row.id}`,
                      ])
                    }
                    title="Hentikan paksa proses latar belakang"
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-md border border-slate-700 bg-[#0B0E15] text-slate-200 hover:border-amber-400/70 transition-colors cursor-pointer disabled:opacity-50 whitespace-nowrap"
                  >
                    <Square className="w-3 h-3 text-red-400" />
                    <span>Force Stop</span>
                  </button>

                  <button
                    type="button"
                    disabled={isExecuting}
                    onClick={() =>
                      onRunCommands(`Hapus Cache ${row.id}`, [
                        `rm -rf "/sdcard/Android/data/${row.id}/cache"`,
                      ])
                    }
                    title="Bersihkan cache eksternal tanpa menghapus data login"
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-md border border-slate-700 bg-[#0B0E15] text-slate-200 hover:border-amber-400/70 transition-colors cursor-pointer disabled:opacity-50 whitespace-nowrap"
                  >
                    <Eraser className="w-3 h-3 text-sky-400" />
                    <span>Hapus Cache</span>
                  </button>

                  {!isCritical && (
                    <button
                      type="button"
                      disabled={isExecuting}
                      onClick={() =>
                        onRunCommands(`Batasi Background ${row.id}`, [
                          `cmd appops set ${row.id} RUN_IN_BACKGROUND ignore`,
                          `cmd appops set ${row.id} RUN_ANY_IN_BACKGROUND ignore`,
                          `am set-standby-bucket ${row.id} restricted`,
                        ])
                      }
                      title="Batasi aktivitas latar belakang"
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-md border border-slate-700 bg-[#0B0E15] text-slate-200 hover:border-amber-400/70 transition-colors cursor-pointer disabled:opacity-50 whitespace-nowrap"
                    >
                      <Moon className="w-3 h-3 text-amber-400" />
                      <span>Batasi</span>
                    </button>
                  )}

                  {!isCritical && (
                    <button
                      type="button"
                      disabled={isExecuting}
                      onClick={() => onBackupApk(row.id)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-md border border-slate-700 bg-[#0B0E15] text-slate-200 hover:border-amber-400/70 transition-colors cursor-pointer disabled:opacity-50 whitespace-nowrap"
                    >
                      <Archive className="w-3 h-3 text-amber-400" />
                      <span>Backup</span>
                    </button>
                  )}

                  {!isCritical && (
                    <button
                      type="button"
                      onClick={() => handleAddToQueueClick(row.id)}
                      disabled={isQueued}
                      className={`inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                        isQueued
                          ? 'bg-amber-400/20 text-amber-300 border border-amber-400/40'
                          : 'bg-slate-100 text-slate-950 hover:bg-white cursor-pointer'
                      }`}
                    >
                      {isQueued ? (
                        <>
                          <Check className="w-3 h-3" />
                          <span>Di Antrean</span>
                        </>
                      ) : (
                        <>
                          <Plus className="w-3 h-3" />
                          <span>Debloat</span>
                        </>
                      )}
                    </button>
                  )}
                </div>
                </motion.div>
              );
            })}
            {rows.length > 120 && (
              <div className="p-3 text-center text-xs text-slate-400 rounded-xl border border-slate-800/80 bg-[#0D1018]">
                Menampilkan 120 dari {rows.length} paket. Gunakan kolom pencarian untuk menyaring lebih spesifik.
              </div>
            )}
          </motion.div>
        )}
      </LayoutGroup>
    </div>
    </MotionConfig>
  );
};
