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
  BatteryCharging,
  Check,
  Copy,
  Download,
  Flame,
  Lock,
  Moon,
  Play,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  ShieldAlert,
  ShieldCheck,
  Usb,
  ZapOff,
} from 'lucide-react';
import {
  ALL_CURATED_PACKAGES,
  COMMON_BACKGROUND_TARGETS,
  ONE_CLICK_SCENARIOS,
} from '../data/pocoPackages';
import { isValidPackageId } from '../utils/security';
import {
  downloadTextFile,
  generateBackgroundLimitScript,
} from '../utils/scriptGenerator';
import { BackgroundWakelockEntry } from '../utils/webAdb';
import { useProcessNotification } from './ProcessNotificationContext';
import { SelectionCounterBadge } from './TelemetryMotionPrimitives';
import { ChargeLimit80Control } from './ChargeLimit80Control';

interface StandbyTooltipProps {
  active?: boolean;
  payload?: Array<{
    payload?: { name: string; count: number; fill: string };
  }>;
  totalPackages: number;
}

const StandbyBucketTooltip: React.FC<StandbyTooltipProps> = ({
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
          <span>Porsi Bucket</span>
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

interface BackgroundWakelockAuditPanelProps {
  isUsbConnected: boolean;
  isExecuting: boolean;
  isCrossOemNonXiaomi?: boolean;
  currentLevelPct?: number | null;
  userPackages: Set<string> | null;
  auditEntries: BackgroundWakelockEntry[] | null;
  bgSelected: string[];
  onChangeBgSelected: (ids: string[]) => void;
  onConnectUsb: () => void;
  onScanAudit: () => Promise<void> | void;
  onRefreshMetrics?: (silent?: boolean) => Promise<void> | void;
  onRunCommands: (title: string, commands: string[]) => Promise<void> | void;
  onRunCommandsWithResult?: (
    title: string,
    commands: string[]
  ) => Promise<boolean>;
}

const SOCIAL_ECOMMERCE_DRAINERS = [
  'com.zhiliaoapp.musically',
  'com.ss.android.ugc.trill',
  'com.instagram.android',
  'com.facebook.katana',
  'com.facebook.orca',
  'com.shopee.id',
  'com.tokopedia.tkpd',
  'com.lazada.android',
  'com.bukalapak.android',
  'com.twitter.android',
];

const MIUI_TELEMETRY_DRAINERS = [
  'com.miui.analytics',
  'com.miui.daemon',
  'com.miui.msa.global',
  'com.xiaomi.mipicks',
  'com.miui.player',
  'com.miui.videoplayer',
  'com.miui.weather2',
  'com.miui.yellowpage',
];

function getBucketLabel(
  bucket: BackgroundWakelockEntry['standbyBucket']
): { label: string; toneClass: string } {
  switch (bucket) {
    case 'exempted':
      return { label: 'Bebas Penuh (Exempt)', toneClass: 'text-rose-400' };
    case 'active':
      return { label: 'Aktif Terus (10)', toneClass: 'text-amber-400' };
    case 'working_set':
      return { label: 'Working Set (20)', toneClass: 'text-amber-300' };
    case 'frequent':
      return { label: 'Frequent (30)', toneClass: 'text-sky-400' };
    case 'rare':
      return { label: 'Rare (40)', toneClass: 'text-emerald-300' };
    case 'restricted':
      return { label: 'Restricted (45 · Hemat)', toneClass: 'text-emerald-400' };
    default:
      return { label: 'Belum Dipindai', toneClass: 'text-slate-500' };
  }
}

export const BackgroundWakelockAuditPanel: React.FC<
  BackgroundWakelockAuditPanelProps
> = ({
  isUsbConnected,
  isExecuting,
  isCrossOemNonXiaomi = false,
  currentLevelPct = null,
  userPackages,
  auditEntries,
  bgSelected,
  onChangeBgSelected,
  onConnectUsb,
  onScanAudit,
  onRefreshMetrics,
  onRunCommands,
  onRunCommandsWithResult,
}) => {
  const { confirmAction, notifyQuickProcess } = useProcessNotification();

  const [blockWakeLock, setBlockWakeLock] = useState(true);
  const [blockStartFg, setBlockStartFg] = useState(false);
  const [forceStopAfter, setForceStopAfter] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [filterMode, setFilterMode] = useState<
    'all' | 'unrestricted' | 'restricted' | 'drainers'
  >('all');
  const [customPkg, setCustomPkg] = useState('');
  const [customError, setCustomError] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const friendlyNameMap = useMemo(() => {
    const map = new Map<string, string>();
    COMMON_BACKGROUND_TARGETS.forEach((t) => map.set(t.id, t.name));
    ALL_CURATED_PACKAGES.forEach((p) => {
      if (!map.has(p.id)) map.set(p.id, p.name);
    });
    map.set('com.facebook.orca', 'Facebook Messenger');
    map.set('com.lazada.android', 'Lazada');
    map.set('com.bukalapak.android', 'Bukalapak');
    map.set('com.twitter.android', 'X (Twitter)');
    return map;
  }, []);

  const rows = useMemo<BackgroundWakelockEntry[]>(() => {
    if (auditEntries && auditEntries.length > 0) {
      return auditEntries;
    }

    const fallback: BackgroundWakelockEntry[] = [];
    const seen = new Set<string>();
    const pushPkg = (pkg: string) => {
      if (seen.has(pkg)) return;
      seen.add(pkg);
      fallback.push({
        packageId: pkg,
        standbyBucket: 'unknown',
        standbyBucketCode: null,
        wakeLockMode: 'default',
        runAnyBgMode: 'default',
        startFgMode: 'default',
      });
    };

    COMMON_BACKGROUND_TARGETS.forEach((t) => pushPkg(t.id));
    SOCIAL_ECOMMERCE_DRAINERS.forEach(pushPkg);
    MIUI_TELEMETRY_DRAINERS.forEach(pushPkg);
    if (userPackages) {
      Array.from(userPackages).slice(0, 40).forEach(pushPkg);
    }
    return fallback;
  }, [auditEntries, userPackages]);

  const auditStats = useMemo(() => {
    const list = auditEntries ?? [];
    const total = list.length;
    const wakeLockBlocked = list.filter(
      (e) => e.wakeLockMode === 'ignore' || e.wakeLockMode === 'deny'
    ).length;
    const bgRestricted = list.filter(
      (e) =>
        e.standbyBucket === 'restricted' ||
        e.runAnyBgMode === 'ignore' ||
        e.runAnyBgMode === 'deny'
    ).length;
    const wakeLockActive = total - wakeLockBlocked;
    const activeDrainRisk = list.filter(
      (e) =>
        (e.standbyBucket === 'active' ||
          e.standbyBucket === 'exempted' ||
          e.standbyBucket === 'working_set') &&
        e.wakeLockMode !== 'ignore'
    ).length;

    const chartData = [
      {
        name: 'Active / Exempt',
        count: list.filter(
          (e) => e.standbyBucket === 'active' || e.standbyBucket === 'exempted'
        ).length,
        fill: '#FB7185',
      },
      {
        name: 'Working Set',
        count: list.filter((e) => e.standbyBucket === 'working_set').length,
        fill: '#F59E0B',
      },
      {
        name: 'Frequent / Rare',
        count: list.filter(
          (e) => e.standbyBucket === 'frequent' || e.standbyBucket === 'rare'
        ).length,
        fill: '#38BDF8',
      },
      {
        name: 'Restricted',
        count: list.filter((e) => e.standbyBucket === 'restricted').length,
        fill: '#10B981',
      },
      {
        name: 'WakeLock Ignored',
        count: wakeLockBlocked,
        fill: '#A78BFA',
      },
    ];

    return {
      total,
      wakeLockActive,
      bgRestricted,
      activeDrainRisk,
      chartData,
    };
  }, [auditEntries]);

  const filteredRows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const drainerSet = new Set([
      ...SOCIAL_ECOMMERCE_DRAINERS,
      ...MIUI_TELEMETRY_DRAINERS,
    ]);

    return rows.filter((row) => {
      const isRestricted =
        row.standbyBucket === 'restricted' ||
        row.runAnyBgMode === 'ignore' ||
        row.wakeLockMode === 'ignore';

      if (filterMode === 'unrestricted' && isRestricted) return false;
      if (filterMode === 'restricted' && !isRestricted) return false;
      if (filterMode === 'drainers' && !drainerSet.has(row.packageId))
        return false;

      if (q) {
        const label = (friendlyNameMap.get(row.packageId) ?? '').toLowerCase();
        return (
          row.packageId.toLowerCase().includes(q) ||
          label.includes(q) ||
          row.standbyBucket.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [rows, filterMode, searchQuery, friendlyNameMap]);

  const buildRestrictCommands = (
    pkgIds: string[],
    action: 'limit' | 'restore'
  ): string[] => {
    const cmds: string[] = [];
    pkgIds.forEach((pkg) => {
      if (action === 'limit') {
        cmds.push(`cmd appops set ${pkg} RUN_IN_BACKGROUND ignore`);
        cmds.push(`cmd appops set ${pkg} RUN_ANY_IN_BACKGROUND ignore`);
        if (blockWakeLock) {
          cmds.push(`cmd appops set ${pkg} WAKE_LOCK ignore`);
        }
        if (blockStartFg) {
          cmds.push(`cmd appops set ${pkg} START_FOREGROUND ignore`);
        }
        cmds.push(`am set-standby-bucket ${pkg} restricted`);
        if (forceStopAfter) {
          cmds.push(`am force-stop ${pkg}`);
        }
      } else {
        cmds.push(`cmd appops set ${pkg} RUN_IN_BACKGROUND allow`);
        cmds.push(`cmd appops set ${pkg} RUN_ANY_IN_BACKGROUND allow`);
        cmds.push(`cmd appops set ${pkg} WAKE_LOCK allow`);
        cmds.push(`cmd appops set ${pkg} START_FOREGROUND allow`);
        cmds.push(`am set-standby-bucket ${pkg} active`);
      }
    });
    return cmds;
  };

  const activeBatchCommands = useMemo(
    () => buildRestrictCommands(bgSelected, 'limit'),
    [bgSelected, blockWakeLock, blockStartFg, forceStopAfter]
  );

  const togglePkg = (pkgId: string) => {
    onChangeBgSelected(
      bgSelected.includes(pkgId)
        ? bgSelected.filter((id) => id !== pkgId)
        : [...bgSelected, pkgId]
    );
  };

  const applyQuickPreset = (
    preset: 'social_shop' | 'miui_bloat' | 'all_unrestricted'
  ) => {
    if (preset === 'social_shop') {
      const available = new Set(rows.map((r) => r.packageId));
      const matched = SOCIAL_ECOMMERCE_DRAINERS.filter(
        (id) => available.has(id) || (userPackages && userPackages.has(id))
      );
      const next =
        matched.length > 0 ? matched : SOCIAL_ECOMMERCE_DRAINERS.slice(0, 6);
      onChangeBgSelected(next);
      notifyQuickProcess(
        'Profil Medsos & Belanja Dipilih',
        'Memilih aplikasi belanja & media sosial boros baterai...',
        'Menandai paket untuk pembatasan background & wake-lock...',
        `${next.length} aplikasi dipilih (WhatsApp & perbankan tetap aman).`
      );
      return;
    }

    if (preset === 'miui_bloat') {
      onChangeBgSelected(MIUI_TELEMETRY_DRAINERS);
      notifyQuickProcess(
        'Profil Layanan MIUI Boros Dipilih',
        'Memilih paket analitik, iklan & layanan bawaan MIUI...',
        'Menandai untuk mode restricted + anti wake-lock...',
        `${MIUI_TELEMETRY_DRAINERS.length} layanan MIUI dipilih.`
      );
      return;
    }

    if (!auditEntries || auditEntries.length === 0) {
      notifyQuickProcess(
        'Pemindaian USB Diperlukan',
        'Mengecek status Standby Bucket & Wake-Lock...',
        'Belum ada hasil pindai perangkat.',
        'Klik "Pindai Wake-Lock & Standby" saat USB terhubung.'
      );
      return;
    }

    const risky = auditEntries
      .filter(
        (e) =>
          (e.standbyBucket === 'active' ||
            e.standbyBucket === 'working_set' ||
            e.standbyBucket === 'exempted') &&
          e.wakeLockMode !== 'ignore' &&
          !e.packageId.includes('whatsapp')
      )
      .slice(0, 30)
      .map((e) => e.packageId);

    onChangeBgSelected(risky);
    notifyQuickProcess(
      'Target Bebas Wake-Lock Dipilih',
      'Menyaring aplikasi yang belum masuk mode restricted...',
      `Menandai ${risky.length} aplikasi...`,
      `${risky.length} aplikasi siap dibatasi tanpa menyentuh WhatsApp.`
    );
  };

  const handleAddCustom = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = customPkg.trim();
    if (!cleaned) return;
    if (!isValidPackageId(cleaned)) {
      setCustomError(
        'Format package ID tidak valid (contoh: com.shopee.id).'
      );
      return;
    }
    setCustomError(null);
    if (!bgSelected.includes(cleaned)) {
      onChangeBgSelected([cleaned, ...bgSelected]);
    }
    setCustomPkg('');
  };

  const handleRunBatch = async (action: 'limit' | 'restore') => {
    if (!isUsbConnected || bgSelected.length === 0) return;
    const cmds = buildRestrictCommands(bgSelected, action);
    const confirmed = await confirmAction({
      title:
        action === 'limit'
          ? `Batasi Background & Wake-Lock (${bgSelected.length} Aplikasi)?`
          : `Pulihkan Izin Background Normal (${bgSelected.length} Aplikasi)?`,
      message:
        action === 'limit'
          ? 'Aplikasi terpilih akan dipindahkan ke Standby Bucket Restricted dan diblokir dari mencegah HP masuk Deep Sleep.'
          : 'Seluruh izin RUN_IN_BACKGROUND, WAKE_LOCK, dan Standby Bucket akan dikembalikan ke aktif normal.',
      details: cmds.slice(0, 6).join('\n'),
      confirmLabel:
        action === 'limit' ? 'Terapkan Pembatasan' : 'Pulihkan Normal',
    });
    if (!confirmed) return;

    await onRunCommands(
      action === 'limit'
        ? `Batasi Background & Wake-Lock (${bgSelected.length} Paket)`
        : `Pulihkan Background Normal (${bgSelected.length} Paket)`,
      cmds
    );
    await onScanAudit();
  };

  const handleCopyBatch = async () => {
    if (activeBatchCommands.length === 0) return;
    const text = activeBatchCommands.map((c) => `adb shell ${c}`).join('\n');
    const confirmed = await confirmAction({
      title: `Salin ${activeBatchCommands.length} Perintah Pembatas Background?`,
      message:
        'Perintah ADB AppOps & Standby Bucket akan disalin ke clipboard komputer Anda.',
      details: text.split('\n').slice(0, 8).join('\n'),
      confirmLabel: 'Salin Perintah',
    });
    if (!confirmed) return;
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey('batch');
      setTimeout(() => setCopiedKey(null), 1800);
      notifyQuickProcess(
        'Salin Perintah Background',
        'Menyiapkan perintah ADB...',
        'Menyalin ke clipboard...',
        `${activeBatchCommands.length} perintah berhasil disalin.`
      );
    } catch {
      // Ignore clipboard failure
    }
  };

  const handleDownloadScript = async (os: 'bat' | 'sh') => {
    if (bgSelected.length === 0) return;
    const filename =
      os === 'bat'
        ? 'poco-m4-pro-batasi-background-wakelock.bat'
        : 'poco-m4-pro-batasi-background-wakelock.sh';
    const confirmed = await confirmAction({
      title: `Unduh Skrip Pembatas Background (${os.toUpperCase()})?`,
      message: `Skrip ADB untuk ${bgSelected.length} aplikasi terpilih akan diunduh ke komputer Anda.`,
      details: `File: ${filename}`,
      confirmLabel: 'Unduh Skrip',
    });
    if (!confirmed) return;
    const baseScript = generateBackgroundLimitScript(bgSelected, 'limit', os);
    const extraWakeLock = blockWakeLock
      ? `\n${bgSelected
          .map((pkg) => `adb shell cmd appops set ${pkg} WAKE_LOCK ignore`)
          .join('\n')}\n`
      : '';
    downloadTextFile(filename, `${baseScript}${extraWakeLock}`);
  };

  return (
    <div className="pt-5 space-y-5">
      {/* Header & Live Audit Panel */}
      <div className="p-5 rounded-xl bg-[#0D1018] border border-slate-800 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-start lg:justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-x-2 text-xs text-slate-400">
              <span className="font-medium text-amber-400">
                AppOps &amp; Standby Bucket Guard
              </span>
              <span aria-hidden="true">·</span>
              <span>Non-Root</span>
              <span aria-hidden="true">·</span>
              <span>Hemat Baterai Standby &amp; RAM</span>
            </div>
            <h2 className="text-base sm:text-lg font-semibold text-slate-100 flex items-center gap-2">
              <Moon className="w-4 h-4 text-amber-400 shrink-0" />
              <span>
                Audit Wake-Lock &amp; Pembatas Background (Deep Sleep Guard)
              </span>
            </h2>
            <p className="text-xs text-slate-400 leading-relaxed max-w-3xl">
              Pindai aplikasi yang masih menahan HP dari tidur nyenyak (
              <code className="font-mono text-amber-300">WAKE_LOCK</code>) atau
              bebas berjalan di bucket{' '}
              <code className="font-mono text-rose-300">Active</code>, lalu
              kunci ke{' '}
              <code className="font-mono text-emerald-300">
                standby-bucket restricted
              </code>{' '}
              tanpa menghapus aplikasinya.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {isUsbConnected ? (
              <button
                type="button"
                disabled={isExecuting}
                onClick={() => void onScanAudit()}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg bg-amber-400 text-slate-950 hover:bg-amber-300 transition-colors disabled:opacity-45 cursor-pointer whitespace-nowrap"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>
                  {auditEntries
                    ? 'Pindai Ulang Wake-Lock'
                    : 'Pindai Wake-Lock & Standby'}
                </span>
              </button>
            ) : (
              <button
                type="button"
                onClick={onConnectUsb}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg bg-amber-400 text-slate-950 hover:bg-amber-300 transition-colors cursor-pointer whitespace-nowrap"
              >
                <Usb className="w-3.5 h-3.5" />
                <span>Hubungkan USB untuk Audit</span>
              </button>
            )}
          </div>
        </div>

        {/* Scanned Telemetry Metrics & Recharts Chart */}
        {auditEntries && auditEntries.length > 0 && (
          <div className="pt-4 border-t border-slate-800/80 grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
            <div className="lg:col-span-5 grid grid-cols-2 gap-2.5">
              <div className="rounded-lg border border-slate-800 bg-[#090B10] p-3">
                <div className="text-[11px] text-slate-400">
                  Paket Terpindai
                </div>
                <div className="mt-1 text-xl font-mono tabular-nums font-bold text-slate-100">
                  {auditStats.total}
                </div>
                <div className="text-[11px] text-slate-500 mt-0.5">
                  User &amp; layanan MIUI
                </div>
              </div>

              <div className="rounded-lg border border-slate-800 bg-[#090B10] p-3">
                <div className="text-[11px] text-slate-400">
                  Wake-Lock Masih Aktif
                </div>
                <div className="mt-1 text-xl font-mono tabular-nums font-bold text-amber-400">
                  {auditStats.wakeLockActive}
                </div>
                <div className="text-[11px] text-slate-500 mt-0.5">
                  Dapat menahan CPU bangun
                </div>
              </div>

              <div className="rounded-lg border border-slate-800 bg-[#090B10] p-3">
                <div className="text-[11px] text-slate-400">
                  Berisiko Boros (Active)
                </div>
                <div className="mt-1 text-xl font-mono tabular-nums font-bold text-rose-400">
                  {auditStats.activeDrainRisk}
                </div>
                <div className="text-[11px] text-slate-500 mt-0.5">
                  Aktif tanpa pembatasan
                </div>
              </div>

              <div className="rounded-lg border border-slate-800 bg-[#090B10] p-3">
                <div className="text-[11px] text-slate-400">
                  Sudah Dibatasi (Hemat)
                </div>
                <div className="mt-1 text-xl font-mono tabular-nums font-bold text-emerald-400">
                  {auditStats.bgRestricted}
                </div>
                <div className="text-[11px] text-slate-500 mt-0.5">
                  Restricted / Ignored
                </div>
              </div>
            </div>

            <div className="lg:col-span-7 rounded-lg border border-slate-800 bg-[#090B10] p-3.5 flex flex-col">
              <div className="flex items-center justify-between gap-2 mb-2">
                <div className="text-xs font-semibold text-slate-200">
                  Distribusi Standby Bucket &amp; Blokir Wake-Lock
                </div>
                <div className="text-[11px] font-mono tabular-nums text-slate-400">
                  {auditStats.total} paket
                </div>
              </div>
              <div className="h-[155px] w-full cursor-crosshair">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={auditStats.chartData}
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
                        <StandbyBucketTooltip
                          totalPackages={auditStats.total}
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
                      {auditStats.chartData.map((entry) => (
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

      {/* One-Tap Aggressive Battery Saving Preset Strip */}
      {(() => {
        const aggressivePreset = ONE_CLICK_SCENARIOS.find(
          (s) => s.id === 'aggressive-battery-location-sync'
        );
        const rollbackPreset = ONE_CLICK_SCENARIOS.find(
          (s) => s.id === 'factory-rollback'
        );
        if (!aggressivePreset) return null;

        const handleCopyAggressivePreset = async () => {
          const text = aggressivePreset.commands
            .map((c) => `adb shell ${c}`)
            .join('\n');
          try {
            await navigator.clipboard.writeText(text);
            setCopiedKey('aggressive-battery');
            setTimeout(() => setCopiedKey(null), 1800);
            notifyQuickProcess(
              aggressivePreset.title,
              'Menyusun skrip hemat baterai agresif...',
              'Menyalin perintah ADB ke clipboard...',
              `${aggressivePreset.commands.length} perintah siap dijalankan.`
            );
          } catch {
            // Ignore clipboard failure
          }
        };

        return (
          <div className="p-4 rounded-xl border border-emerald-500/35 bg-emerald-500/[0.04] flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3.5">
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2 text-[11px]">
                <span className="font-semibold text-emerald-300">
                  Preset 1-Klik · {aggressivePreset.badge}
                </span>
                <span aria-hidden="true" className="text-slate-600">
                  ·
                </span>
                <span className="text-slate-400">{aggressivePreset.impact}</span>
              </div>
              <h3 className="text-sm font-semibold text-slate-100">
                {aggressivePreset.title}
              </h3>
              <p className="text-xs text-slate-400 leading-relaxed max-w-3xl">
                {aggressivePreset.summary}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {isUsbConnected && (
                <>
                  <button
                    type="button"
                    disabled={isExecuting}
                    onClick={async () => {
                      await onRunCommands(
                        aggressivePreset.title,
                        aggressivePreset.commands
                      );
                      await onScanAudit();
                    }}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg bg-emerald-400 text-slate-950 hover:bg-emerald-300 transition-colors disabled:opacity-45 cursor-pointer whitespace-nowrap"
                  >
                    <Play className="w-3.5 h-3.5" />
                    <span>Terapkan 1-Klik</span>
                  </button>
                  {rollbackPreset && (
                    <button
                      type="button"
                      disabled={isExecuting}
                      onClick={async () => {
                        await onRunCommands(
                          'Pulihkan Lokasi & Sync Normal',
                          rollbackPreset.commands
                        );
                        await onScanAudit();
                      }}
                      className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-slate-700 bg-[#0B0E15] text-slate-200 hover:border-slate-500 transition-colors disabled:opacity-45 cursor-pointer whitespace-nowrap"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>Pulihkan Normal</span>
                    </button>
                  )}
                </>
              )}
              <button
                type="button"
                onClick={() => void handleCopyAggressivePreset()}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg bg-slate-100 text-slate-950 hover:bg-white transition-colors cursor-pointer whitespace-nowrap"
              >
                {copiedKey === 'aggressive-battery' ? (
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
      })()}

      {/* Dedicated 80% Maximum Charging Capacity Limit Switch */}
      <ChargeLimit80Control
        isUsbConnected={isUsbConnected}
        isExecuting={isExecuting}
        isCrossOemNonXiaomi={isCrossOemNonXiaomi}
        currentLevelPct={currentLevelPct}
        variant="panel"
        onRunCommands={onRunCommandsWithResult ?? onRunCommands}
        onApplied={() => void onRefreshMetrics?.(true)}
      />

      {/* Main Split: Presets + Options (Left) and Interactive List + Actions (Right) */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        <div className="xl:col-span-4 border border-slate-800 bg-[#0D1018] rounded-xl p-5 space-y-4">
          <div className="space-y-1">
            <h3 className="text-sm font-semibold text-slate-100">
              Profil Target Cepat &amp; Opsi Blokir
            </h3>
            <p className="text-xs text-slate-400">
              Pilih kelompok aplikasi yang sering menguras baterai di layar
              mati, lalu atur tingkat pembatasan.
            </p>
          </div>

          <div className="space-y-2">
            <button
              type="button"
              onClick={() => applyQuickPreset('social_shop')}
              className="w-full text-left p-3 rounded-lg border border-slate-800 bg-[#090B10] hover:border-amber-400/60 transition-colors cursor-pointer"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-slate-100 inline-flex items-center gap-1.5">
                  <BatteryCharging className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                  <span>Medsos &amp; E-Commerce Boros</span>
                </span>
                <span className="text-[11px] font-mono text-emerald-400">
                  Aman
                </span>
              </div>
              <p className="text-[11px] text-slate-400 mt-1">
                TikTok, Instagram, Facebook, Shopee, Tokopedia, Lazada (WhatsApp
                tetap aman).
              </p>
            </button>

            <button
              type="button"
              onClick={() => applyQuickPreset('miui_bloat')}
              className="w-full text-left p-3 rounded-lg border border-slate-800 bg-[#090B10] hover:border-sky-400/60 transition-colors cursor-pointer"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-slate-100 inline-flex items-center gap-1.5">
                  <ShieldAlert className="w-3.5 h-3.5 text-sky-400 shrink-0" />
                  <span>Telemetri &amp; Layanan MIUI</span>
                </span>
                <span className="text-[11px] font-mono text-sky-400">
                  8 paket
                </span>
              </div>
              <p className="text-[11px] text-slate-400 mt-1">
                Batasi MIUI Analytics, Daemon, MSA, GetApps, Mi Video, dan Cuaca
                tanpa uninstall.
              </p>
            </button>

            <button
              type="button"
              onClick={() => applyQuickPreset('all_unrestricted')}
              className="w-full text-left p-3 rounded-lg border border-slate-800 bg-[#090B10] hover:border-rose-400/60 transition-colors cursor-pointer"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-slate-100 inline-flex items-center gap-1.5">
                  <Flame className="w-3.5 h-3.5 text-rose-400 shrink-0" />
                  <span>Semua Aplikasi Active (Hasil Scan)</span>
                </span>
                <span className="text-[11px] font-mono text-amber-400">
                  {auditEntries
                    ? `${auditStats.activeDrainRisk} target`
                    : 'Butuh Scan'}
                </span>
              </div>
              <p className="text-[11px] text-slate-400 mt-1">
                Menandai aplikasi yang terdeteksi masih aktif &amp; memegang
                Wake-Lock.
              </p>
            </button>
          </div>

          <div className="pt-3 border-t border-slate-800/80 space-y-2.5">
            <div className="text-[11px] font-medium text-slate-300">
              Aturan Eksekusi Saat Dibatasi
            </div>

            <label className="flex items-start gap-2.5 p-2.5 rounded-lg border border-slate-800 bg-[#090B10] cursor-pointer">
              <input
                type="checkbox"
                checked={blockWakeLock}
                onChange={(e) => setBlockWakeLock(e.target.checked)}
                className="w-3.5 h-3.5 mt-0.5 rounded border-slate-600 bg-[#07090D] accent-amber-400 shrink-0"
              />
              <div>
                <div className="text-xs font-medium text-slate-200">
                  Blokir Wake-Lock (WAKE_LOCK ignore)
                </div>
                <div className="text-[11px] text-slate-400">
                  Mencegah aplikasi membangunkan CPU saat layar mati.
                </div>
              </div>
            </label>

            <label className="flex items-start gap-2.5 p-2.5 rounded-lg border border-slate-800 bg-[#090B10] cursor-pointer">
              <input
                type="checkbox"
                checked={blockStartFg}
                onChange={(e) => setBlockStartFg(e.target.checked)}
                className="w-3.5 h-3.5 mt-0.5 rounded border-slate-600 bg-[#07090D] accent-amber-400 shrink-0"
              />
              <div>
                <div className="text-xs font-medium text-slate-200">
                  Blokir Layanan Latar Depan (START_FOREGROUND)
                </div>
                <div className="text-[11px] text-slate-400">
                  Ketat — hindari mengaktifkan opsi ini untuk pemutar musik atau
                  aplikasi ojol aktif.
                </div>
              </div>
            </label>

            <label className="flex items-start gap-2.5 p-2.5 rounded-lg border border-slate-800 bg-[#090B10] cursor-pointer">
              <input
                type="checkbox"
                checked={forceStopAfter}
                onChange={(e) => setForceStopAfter(e.target.checked)}
                className="w-3.5 h-3.5 mt-0.5 rounded border-slate-600 bg-[#07090D] accent-amber-400 shrink-0"
              />
              <div>
                <div className="text-xs font-medium text-slate-200">
                  Paksa Berhenti Seketika (am force-stop)
                </div>
                <div className="text-[11px] text-slate-400">
                  Langsung membebaskan RAM yang sedang dipakai aplikasi.
                </div>
              </div>
            </label>
          </div>
        </div>

        <div className="xl:col-span-8 border border-slate-800 bg-[#0D1018] rounded-xl p-5 flex flex-col justify-between space-y-4">
          <div className="space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="text-sm font-semibold text-slate-100">
                    Daftar Aplikasi
                  </h3>
                  <SelectionCounterBadge
                    count={bgSelected.length}
                    suffix="dipilih"
                    variant="pill"
                  />
                </div>
                <p className="text-xs text-slate-400">
                  Pantau status Standby Bucket &amp; Wake-Lock tiap aplikasi atau
                  batasi secara massal.
                </p>
              </div>
              {bgSelected.length > 0 && (
                <button
                  type="button"
                  onClick={() => onChangeBgSelected([])}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-lg border border-slate-700 bg-[#090B10] text-slate-300 hover:border-slate-500 transition-colors cursor-pointer self-start whitespace-nowrap"
                >
                  <RotateCcw className="w-3 h-3" />
                  <span>Kosongkan</span>
                  <SelectionCounterBadge
                    count={bgSelected.length}
                    variant="inline"
                  />
                </button>
              )}
            </div>

            <div className="flex flex-col sm:flex-row gap-2">
              <div className="relative flex-1">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Cari nama aplikasi atau package ID..."
                  className="w-full pl-8 pr-3 py-2 text-xs rounded-lg border border-slate-800 bg-[#090B10] text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-amber-400"
                />
              </div>

              <div className="flex items-center gap-1 p-1 rounded-lg border border-slate-800 bg-[#090B10] overflow-x-auto">
                {(
                  [
                    { id: 'all', label: 'Semua' },
                    { id: 'drainers', label: 'Medsos & MIUI' },
                    { id: 'unrestricted', label: 'Belum Dibatasi' },
                    { id: 'restricted', label: 'Sudah Hemat' },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setFilterMode(tab.id)}
                    className={`px-2.5 py-1 text-[11px] font-medium rounded-md whitespace-nowrap transition-colors cursor-pointer ${
                      filterMode === tab.id
                        ? 'bg-amber-400 text-slate-950 font-semibold'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            </div>

            <form onSubmit={handleAddCustom} className="space-y-1">
              <div className="flex gap-2">
                <input
                  type="text"
                  value={customPkg}
                  onChange={(e) => setCustomPkg(e.target.value)}
                  placeholder="Tambah Package ID kustom (contoh: com.grabtaxi.passenger)"
                  className="flex-1 px-3 py-1.5 text-xs font-mono bg-[#090B10] border border-slate-800 rounded-lg text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-amber-400"
                />
                <button
                  type="submit"
                  className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold rounded-lg border border-slate-700 bg-[#0B0E15] text-slate-200 hover:border-amber-400/70 transition-colors cursor-pointer whitespace-nowrap"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Tambah</span>
                </button>
              </div>
              {customError && (
                <p className="text-[11px] text-rose-400">{customError}</p>
              )}
            </form>

            <div className="max-h-[380px] overflow-y-auto divide-y divide-slate-800/80 rounded-lg border border-slate-800 bg-[#090B10]">
              {filteredRows.length === 0 ? (
                <div className="p-6 text-center text-xs text-slate-400">
                  Tidak ada paket yang cocok dengan filter saat ini.
                </div>
              ) : (
                filteredRows.slice(0, 100).map((row) => {
                  const checked = bgSelected.includes(row.packageId);
                  const name =
                    friendlyNameMap.get(row.packageId) ?? row.packageId;
                  const bucketInfo = getBucketLabel(row.standbyBucket);
                  const isWakeBlocked =
                    row.wakeLockMode === 'ignore' ||
                    row.wakeLockMode === 'deny';
                  const isBgBlocked =
                    row.runAnyBgMode === 'ignore' ||
                    row.runAnyBgMode === 'deny';

                  return (
                    <div
                      key={row.packageId}
                      className={`px-3 py-2.5 flex items-center justify-between gap-3 transition-colors ${
                        checked ? 'bg-amber-400/5' : 'hover:bg-slate-800/30'
                      }`}
                    >
                      <label className="flex items-start gap-2.5 min-w-0 flex-1 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => togglePkg(row.packageId)}
                          className="w-3.5 h-3.5 mt-0.5 rounded border-slate-600 bg-[#07090D] accent-amber-400 shrink-0"
                        />
                        <div className="min-w-0">
                          <div className="text-xs font-medium text-slate-100 truncate">
                            {name}
                          </div>
                          <div className="flex flex-wrap items-center gap-x-1.5 text-[11px] font-mono text-slate-400">
                            <span className="truncate">{row.packageId}</span>
                            <span aria-hidden="true">·</span>
                            <span className={bucketInfo.toneClass}>
                              {bucketInfo.label}
                            </span>
                            {auditEntries && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span
                                  className={
                                    isWakeBlocked
                                      ? 'text-emerald-400'
                                      : 'text-amber-300'
                                  }
                                >
                                  WakeLock:{' '}
                                  {isWakeBlocked ? 'Diblokir' : 'Bebas'}
                                </span>
                                <span aria-hidden="true">·</span>
                                <span
                                  className={
                                    isBgBlocked
                                      ? 'text-emerald-400'
                                      : 'text-slate-400'
                                  }
                                >
                                  Bg: {isBgBlocked ? 'Terbatas' : 'Normal'}
                                </span>
                              </>
                            )}
                          </div>
                        </div>
                      </label>

                      {isUsbConnected && (
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            disabled={isExecuting}
                            onClick={async () => {
                              await onRunCommands(
                                `Batasi ${name}`,
                                buildRestrictCommands([row.packageId], 'limit')
                              );
                              await onScanAudit();
                            }}
                            title="Kunci ke Restricted & Blokir Wake-Lock"
                            className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold rounded-md bg-amber-400/15 text-amber-300 border border-amber-400/30 hover:bg-amber-400 hover:text-slate-950 transition-colors disabled:opacity-45 cursor-pointer whitespace-nowrap"
                          >
                            <Lock className="w-3 h-3" />
                            <span>Batasi</span>
                          </button>
                          {(isWakeBlocked ||
                            isBgBlocked ||
                            row.standbyBucket === 'restricted') && (
                            <button
                              type="button"
                              disabled={isExecuting}
                              onClick={async () => {
                                await onRunCommands(
                                  `Pulihkan ${name}`,
                                  buildRestrictCommands(
                                    [row.packageId],
                                    'restore'
                                  )
                                );
                                await onScanAudit();
                              }}
                              title="Pulihkan izin background normal"
                              className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium rounded-md border border-slate-700 bg-[#0B0E15] text-slate-300 hover:border-emerald-400/60 transition-colors disabled:opacity-45 cursor-pointer whitespace-nowrap"
                            >
                              <ShieldCheck className="w-3 h-3 text-emerald-400" />
                              <span>Normal</span>
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          </div>

          {/* Batch Action Footer */}
          <div className="pt-3 border-t border-slate-800/80 flex flex-wrap items-center justify-between gap-2">
            <div className="text-[11px] font-mono text-slate-400 truncate max-w-full">
              {bgSelected.length > 0
                ? `${activeBatchCommands.length} perintah siap untuk ${bgSelected.length} aplikasi`
                : 'Pilih minimal 1 aplikasi untuk membatasi aktivitas background.'}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {isUsbConnected && (
                <>
                  <button
                    type="button"
                    disabled={bgSelected.length === 0 || isExecuting}
                    onClick={() => void handleRunBatch('limit')}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg bg-amber-400 text-slate-950 hover:bg-amber-300 transition-colors disabled:opacity-45 cursor-pointer whitespace-nowrap"
                  >
                    <ZapOff className="w-3.5 h-3.5" />
                    <span>Batasi Terpilih ({bgSelected.length})</span>
                  </button>
                  <button
                    type="button"
                    disabled={bgSelected.length === 0 || isExecuting}
                    onClick={() => void handleRunBatch('restore')}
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
                onClick={() => void handleCopyBatch()}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-slate-700 bg-[#0B0E15] text-slate-200 hover:border-slate-500 transition-colors disabled:opacity-45 cursor-pointer whitespace-nowrap"
              >
                {copiedKey === 'batch' ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-emerald-400" />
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
                disabled={bgSelected.length === 0}
                onClick={() => void handleDownloadScript('bat')}
                className="inline-flex items-center gap-1.5 px-2.5 py-2 text-xs font-medium rounded-lg border border-slate-700 bg-[#0B0E15] text-slate-200 hover:border-slate-500 transition-colors disabled:opacity-45 cursor-pointer whitespace-nowrap"
              >
                <Download className="w-3.5 h-3.5" />
                <span>.BAT</span>
              </button>

              <button
                type="button"
                disabled={bgSelected.length === 0}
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
