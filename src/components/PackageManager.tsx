import React, { useEffect, useId, useRef, useState } from 'react';
import {
  Search,
  Check,
  Copy,
  ShieldAlert,
  Plus,
  ChevronDown,
  Smartphone,
  Archive,
  RotateCcw,
  Gauge,
  Bell,
  CheckCircle2,
  X,
} from 'lucide-react';
import {
  animate,
  AnimatePresence,
  LayoutGroup,
  MotionConfig,
  motion,
  useMotionValue,
  useReducedMotion,
} from 'motion/react';
import {
  ANDROID_BRAND_FILTERS,
  AndroidBrandId,
  CATEGORY_LABELS,
  DEVICE_SPECS,
  DeviceModel,
  doesPackageMatchModel,
  getPackageBrandId,
  PackageCategory,
  PocoPackage,
  PresetId,
  SAFETY_LABELS,
} from '../data/pocoPackages';
import type { AdbDeviceInfo } from '../utils/webAdb';
import { ActionMode, buildAdbCommand } from '../utils/scriptGenerator';
import { isValidPackageId } from '../utils/security';
import { PocoDeviceVisual } from './PocoDeviceVisual';
import { LiveAppInspector } from './LiveAppInspector';
import { AppDiffTracker } from './AppDiffTracker';
import { useProcessNotification } from './ProcessNotificationContext';
import { SelectionCounterBadge } from './TelemetryMotionPrimitives';

interface PackageManagerProps {
  model: DeviceModel;
  deviceInfo?: AdbDeviceInfo | null;
  onChangeModel: (model: DeviceModel) => void;
  packages: PocoPackage[];
  selectedIds: string[];
  estimatedRamMb: number;
  onTogglePackage: (id: string) => void;
  onApplyPreset: (preset: PresetId) => void;
  onSelectVisibleSafe: (ids: string[]) => void;
  onAddCustomPackage: (packageId: string) => void;
  installedPackages: Set<string> | null;
  userPackages: Set<string> | null;
  systemPackages: Set<string> | null;
  backedUpIds: Set<string>;
  isUsbConnected: boolean;
  isExecuting: boolean;
  onConnectUsb: () => void;
  onRescanInstalled: () => void;
  onExportInstalledInventory: (format: 'csv' | 'txt') => void;
  onRunCommands: (title: string, commands: string[]) => void;
  onBackupSinglePackage: (pkg: PocoPackage) => void;
  onRestoreSinglePackage: (packageId: string) => void;
  mode: ActionMode;
  requestedSearch?: { query: string; nonce: number } | null;
}

type FilterCategory = 'all' | PackageCategory;

const CATEGORY_TABS: Array<{ id: FilterCategory; label: string }> = [
  { id: 'all', label: 'Semua' },
  { id: 'miui', label: 'MIUI' },
  { id: 'google', label: 'Google' },
  { id: 'vendor', label: 'Vendor' },
  { id: 'ads', label: 'Ads' },
  { id: 'critical', label: 'Kritis' },
];

const PACKAGE_LIST_LAYOUT_SPRING = {
  type: 'spring' as const,
  stiffness: 420,
  damping: 32,
  mass: 0.78,
};

const PACKAGE_CARD_SPRING = {
  type: 'spring' as const,
  stiffness: 380,
  damping: 26,
  mass: 0.72,
};

const PACKAGE_HOVER_SPRING = {
  type: 'spring' as const,
  stiffness: 460,
  damping: 24,
  mass: 0.7,
};

const PACKAGE_CHECK_SPRING = {
  type: 'spring' as const,
  stiffness: 560,
  damping: 22,
  mass: 0.58,
};

const TAB_INTERACTION_SPRING = {
  type: 'spring' as const,
  stiffness: 520,
  damping: 24,
  mass: 0.65,
};

interface PackageListCardProps {
  pkg: PocoPackage;
  index: number;
  isSelected: boolean;
  isCriticalBlocked: boolean;
  isExpanded: boolean;
  isInstalledOnDevice: boolean | null;
  hasLocalBackup: boolean;
  isUsbConnected: boolean;
  isExecuting: boolean;
  copied: boolean;
  mode: ActionMode;
  shouldReduceMotion: boolean;
  onToggle: (id: string) => void;
  onCopyRow: (id: string) => void;
  onToggleExpand: (id: string) => void;
  onBackupSingle: (pkg: PocoPackage) => void;
  onRestoreSingle: (id: string) => void;
}

const PackageListCard: React.FC<PackageListCardProps> = ({
  pkg,
  index,
  isSelected,
  isCriticalBlocked,
  isExpanded,
  isInstalledOnDevice,
  hasLocalBackup,
  isUsbConnected,
  isExecuting,
  copied,
  mode,
  shouldReduceMotion,
  onToggle,
  onCopyRow,
  onToggleExpand,
  onBackupSingle,
  onRestoreSingle,
}) => {
  const prevSelectedRef = useRef(isSelected);
  const selectScaleMV = useMotionValue(1);
  const activeCtrlRef = useRef<ReturnType<typeof animate> | null>(null);
  const [selectPulseNonce, setSelectPulseNonce] = useState(0);
  const [lastSelectAction, setLastSelectAction] = useState<
    'select' | 'deselect'
  >('select');

  useEffect(() => {
    return () => {
      activeCtrlRef.current?.stop();
    };
  }, []);

  useEffect(() => {
    if (prevSelectedRef.current === isSelected) return;
    prevSelectedRef.current = isSelected;

    activeCtrlRef.current?.stop();
    activeCtrlRef.current = null;

    if (shouldReduceMotion) {
      selectScaleMV.set(1);
      return;
    }

    setLastSelectAction(isSelected ? 'select' : 'deselect');
    setSelectPulseNonce((n) => n + 1);

    let cancelled = false;
    const kick = animate(selectScaleMV, isSelected ? 1.016 : 0.986, {
      duration: 0.075,
      ease: [0.2, 0, 0.2, 1],
    });
    activeCtrlRef.current = kick;

    void kick.then(() => {
      if (cancelled) return;
      activeCtrlRef.current = animate(selectScaleMV, 1, {
        type: 'spring',
        stiffness: 460,
        damping: 16,
        mass: 0.65,
      });
    });

    return () => {
      cancelled = true;
    };
  }, [isSelected, shouldReduceMotion, selectScaleMV]);

  const staggerDelay = shouldReduceMotion ? 0 : Math.min(index, 14) * 0.028;

  const safetyTextClass =
    pkg.safety === 'safe'
      ? 'text-emerald-400'
      : pkg.safety === 'caution'
      ? 'text-amber-300'
      : 'text-red-400 font-semibold';

  return (
    <motion.div
      layout
      initial={
        shouldReduceMotion ? false : { opacity: 0, y: 14, scale: 0.985 }
      }
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{
        layout: PACKAGE_LIST_LAYOUT_SPRING,
        opacity: {
          duration: shouldReduceMotion ? 0 : 0.22,
          delay: staggerDelay,
        },
        y: {
          ...PACKAGE_CARD_SPRING,
          delay: staggerDelay,
        },
        scale: {
          ...PACKAGE_CARD_SPRING,
          delay: staggerDelay,
        },
      }}
      whileHover={
        shouldReduceMotion
          ? undefined
          : {
              y: -2.5,
              scale: 1.006,
              transition: PACKAGE_HOVER_SPRING,
            }
      }
      whileTap={
        shouldReduceMotion || isCriticalBlocked
          ? undefined
          : {
              scale: 0.995,
              transition: { type: 'spring', stiffness: 560, damping: 28 },
            }
      }
      className="group will-change-transform"
    >
      <motion.div
        style={{ scale: selectScaleMV, transformOrigin: 'center' }}
        className={`relative overflow-hidden px-4 sm:px-5 py-3.5 rounded-xl border transition-[border-color,background-color,box-shadow] duration-200 ${
          isSelected
            ? 'border-amber-400/55 bg-amber-400/[0.075] shadow-[0_8px_24px_-12px_rgba(251,191,36,0.32)]'
            : 'border-slate-800/85 bg-[#0D1018] hover:border-slate-600/90 hover:bg-slate-800/35 hover:shadow-[0_10px_24px_-14px_rgba(15,23,42,0.85)]'
        }`}
      >
        <div
          aria-hidden="true"
          className={`pointer-events-none absolute inset-x-0 top-0 h-[1px] bg-gradient-to-r from-transparent via-amber-400/75 to-transparent transition-opacity duration-200 ${
            isSelected ? 'opacity-100' : 'opacity-0 group-hover:opacity-70'
          }`}
        />

        <motion.span
          aria-hidden="true"
          initial={false}
          animate={{
            scaleY: isSelected ? 1 : 0,
            opacity: isSelected ? 1 : 0,
          }}
          transition={
            shouldReduceMotion ? { duration: 0 } : PACKAGE_CHECK_SPRING
          }
          className="pointer-events-none absolute left-0 top-2.5 bottom-2.5 w-[3px] rounded-r-full bg-amber-400 origin-center"
        />

        {!shouldReduceMotion && selectPulseNonce > 0 && (
          <motion.span
            key={`sel-ring-${selectPulseNonce}`}
            aria-hidden="true"
            initial={{ opacity: 0.72, scale: 0.99 }}
            animate={{ opacity: 0, scale: 1.012 }}
            transition={{ duration: 0.36, ease: [0.16, 1, 0.3, 1] }}
            className={`pointer-events-none absolute inset-0 rounded-[inherit] border ${
              lastSelectAction === 'select'
                ? 'border-amber-400/80'
                : 'border-slate-400/50'
            }`}
          />
        )}

        <div className="relative z-10 flex items-start gap-3.5">
          <div className="pt-0.5 shrink-0">
            <label
              className={`relative inline-flex items-center justify-center ${
                isCriticalBlocked ? 'cursor-not-allowed' : 'cursor-pointer'
              }`}
            >
              <input
                type="checkbox"
                checked={isSelected}
                disabled={isCriticalBlocked}
                onChange={() => onToggle(pkg.id)}
                aria-label={`Pilih ${pkg.name}`}
                className="peer sr-only"
              />
              <motion.span
                whileHover={
                  shouldReduceMotion || isCriticalBlocked
                    ? undefined
                    : { scale: 1.12 }
                }
                whileTap={
                  shouldReduceMotion || isCriticalBlocked
                    ? undefined
                    : { scale: 0.86 }
                }
                transition={PACKAGE_CHECK_SPRING}
                className={`inline-flex items-center justify-center w-4 h-4 rounded border transition-colors peer-focus-visible:ring-2 peer-focus-visible:ring-amber-400 peer-focus-visible:ring-offset-1 peer-focus-visible:ring-offset-[#0D1018] ${
                  isCriticalBlocked
                    ? 'border-slate-700 bg-[#0B0E15] opacity-35'
                    : isSelected
                    ? 'border-amber-400 bg-amber-400 text-slate-950 shadow-[0_0_10px_-2px_rgba(251,191,36,0.65)]'
                    : 'border-slate-600 bg-[#0B0E15] group-hover:border-amber-400/60'
                }`}
              >
                <AnimatePresence initial={false}>
                  {isSelected && (
                    <motion.span
                      key="check-icon"
                      initial={
                        shouldReduceMotion
                          ? false
                          : { scale: 0.35, opacity: 0 }
                      }
                      animate={{ scale: 1, opacity: 1 }}
                      exit={
                        shouldReduceMotion
                          ? undefined
                          : { scale: 0.35, opacity: 0 }
                      }
                      transition={PACKAGE_CHECK_SPRING}
                      className="inline-flex items-center justify-center"
                    >
                      <Check className="w-3 h-3 stroke-[3]" />
                    </motion.span>
                  )}
                </AnimatePresence>
              </motion.span>
            </label>
          </div>

          <div className="min-w-0 flex-1">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1.5">
              <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5 min-w-0">
                <button
                  type="button"
                  onClick={() => {
                    if (!isCriticalBlocked) {
                      onToggle(pkg.id);
                    }
                  }}
                  className={`text-sm font-semibold text-left transition-colors ${
                    isCriticalBlocked
                      ? 'text-slate-100 cursor-default'
                      : isSelected
                      ? 'text-amber-200 cursor-pointer hover:text-amber-100'
                      : 'text-slate-100 cursor-pointer hover:text-amber-300'
                  }`}
                >
                  {pkg.name}
                </button>
                <code className="text-xs font-mono text-slate-400 break-all">
                  {pkg.id}
                </code>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                {isUsbConnected && pkg.safety !== 'critical' && (
                  <motion.button
                    type="button"
                    whileHover={
                      shouldReduceMotion ? undefined : { y: -1, scale: 1.03 }
                    }
                    whileTap={
                      shouldReduceMotion ? undefined : { scale: 0.96 }
                    }
                    transition={TAB_INTERACTION_SPRING}
                    onClick={() =>
                      hasLocalBackup && isInstalledOnDevice === false
                        ? onRestoreSingle(pkg.id)
                        : onBackupSingle(pkg)
                    }
                    disabled={isExecuting}
                    title={
                      hasLocalBackup && isInstalledOnDevice === false
                        ? 'Pulihkan APK dari cadangan lokal ke HP'
                        : 'Cadangkan file APK ke memori lokal'
                    }
                    className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-slate-200 hover:text-slate-50 border border-slate-700 rounded-md bg-[#0B0E15] hover:border-amber-400/70 transition-colors cursor-pointer disabled:opacity-50 whitespace-nowrap"
                  >
                    {hasLocalBackup && isInstalledOnDevice === false ? (
                      <>
                        <RotateCcw className="w-3 h-3 text-emerald-400" />
                        <span>Pulihkan APK</span>
                      </>
                    ) : (
                      <>
                        <Archive className="w-3 h-3 text-amber-400" />
                        <span>Backup APK</span>
                      </>
                    )}
                  </motion.button>
                )}
                <motion.button
                  type="button"
                  whileHover={
                    shouldReduceMotion ? undefined : { y: -1, scale: 1.03 }
                  }
                  whileTap={shouldReduceMotion ? undefined : { scale: 0.96 }}
                  transition={TAB_INTERACTION_SPRING}
                  onClick={() => onCopyRow(pkg.id)}
                  title="Salin perintah ADB untuk paket ini"
                  className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-slate-300 hover:text-slate-50 border border-slate-700 rounded-md bg-[#0B0E15] hover:border-slate-500 transition-colors cursor-pointer whitespace-nowrap"
                >
                  {copied ? (
                    <>
                      <Check className="w-3 h-3 text-emerald-400" />
                      <span>Tersalin</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3 h-3" />
                      <span>Salin</span>
                    </>
                  )}
                </motion.button>
                <motion.button
                  type="button"
                  whileHover={shouldReduceMotion ? undefined : { scale: 1.1 }}
                  whileTap={shouldReduceMotion ? undefined : { scale: 0.9 }}
                  transition={TAB_INTERACTION_SPRING}
                  onClick={() => onToggleExpand(pkg.id)}
                  aria-expanded={isExpanded}
                  aria-label={`Detail ${pkg.name}`}
                  className="p-1 text-slate-400 hover:text-slate-100 rounded-md cursor-pointer"
                >
                  <motion.span
                    animate={{ rotate: isExpanded ? 180 : 0 }}
                    transition={
                      shouldReduceMotion ? { duration: 0 } : PACKAGE_CHECK_SPRING
                    }
                    className="inline-flex items-center justify-center"
                  >
                    <ChevronDown className="w-4 h-4" />
                  </motion.span>
                </motion.button>
              </div>
            </div>

            {/* Unboxed Metadata Line (Zero-Pill Discipline) */}
            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-400 mt-1">
              <span>{CATEGORY_LABELS[pkg.category]}</span>
              <span aria-hidden="true">·</span>
              <span className={safetyTextClass}>
                {SAFETY_LABELS[pkg.safety]}
              </span>
              {pkg.ramImpactMb > 0 && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="tabular-nums text-slate-300">
                    ~{pkg.ramImpactMb} MB RAM
                  </span>
                </>
              )}
              {isInstalledOnDevice !== null && (
                <>
                  <span aria-hidden="true">·</span>
                  <span
                    className={
                      isInstalledOnDevice
                        ? 'text-slate-200 font-medium'
                        : 'text-slate-500'
                    }
                  >
                    {isInstalledOnDevice
                      ? 'Terpasang di HP'
                      : 'Tidak terpasang'}
                  </span>
                </>
              )}
              {hasLocalBackup && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="text-amber-300 font-medium">
                    APK Dicadangkan
                  </span>
                </>
              )}
            </div>

            <p className="text-xs text-slate-300 mt-1.5 leading-relaxed">
              {pkg.description}
            </p>

            <AnimatePresence initial={false}>
              {(isExpanded || pkg.safety === 'critical') && pkg.sideEffect && (
                <motion.div
                  key="side-effect"
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: 'auto' }}
                  exit={{ opacity: 0, height: 0 }}
                  transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
                  className="overflow-hidden"
                >
                  <div
                    className={`mt-2.5 text-xs leading-relaxed p-2.5 rounded-lg border ${
                      pkg.safety === 'critical'
                        ? 'bg-red-950/40 border-red-900/70 text-red-200'
                        : 'bg-amber-950/30 border-amber-800/60 text-amber-200'
                    }`}
                  >
                    <span className="font-semibold">Catatan: </span>
                    {pkg.sideEffect}
                  </div>
                </motion.div>
              )}

              {isExpanded && (
                <motion.div
                  key="adb-cmd"
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: 'auto' }}
                  exit={{ opacity: 0, height: 0 }}
                  transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
                  className="overflow-hidden"
                >
                  <div className="mt-2.5 p-2.5 bg-[#07090D] border border-slate-800 text-amber-300 rounded-lg text-[11px] font-mono overflow-x-auto">
                    {buildAdbCommand(pkg.id, mode)}
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </div>
      </motion.div>
    </motion.div>
  );
};

export const PackageManager: React.FC<PackageManagerProps> = ({
  model,
  deviceInfo = null,
  onChangeModel,
  packages,
  selectedIds,
  estimatedRamMb,
  onTogglePackage,
  onApplyPreset,
  onSelectVisibleSafe,
  onAddCustomPackage,
  installedPackages,
  userPackages,
  systemPackages,
  backedUpIds,
  isUsbConnected,
  isExecuting,
  onConnectUsb,
  onRescanInstalled,
  onExportInstalledInventory,
  onRunCommands,
  onBackupSinglePackage,
  onRestoreSinglePackage,
  mode,
  requestedSearch = null,
}) => {
  const { confirmAction, notifyQuickProcess } = useProcessNotification();
  const [viewMode, setViewMode] = useState<'curated' | 'live' | 'diff'>('curated');
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState<FilterCategory>('all');
  const [brandFilter, setBrandFilter] = useState<AndroidBrandId>('all');
  const [onlyInstalled, setOnlyInstalled] = useState(false);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [activePreset, setActivePreset] = useState<PresetId | null>('recommended');
  const [customInput, setCustomInput] = useState('');
  const [customError, setCustomError] = useState<string | null>(null);
  const [isCompatNoticeOpen, setIsCompatNoticeOpen] = useState(false);
  const [isCompatNoticeAck, setIsCompatNoticeAck] = useState<boolean>(() => {
    try {
      return (
        localStorage.getItem('android_debloater_multi_brand_badge_ack_v1') ===
        '1'
      );
    } catch {
      return false;
    }
  });
  const filterGroupId = useId();
  const shouldReduceMotion = Boolean(useReducedMotion());
  const packageListSectionRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (!requestedSearch) return;
    setViewMode('curated');
    setBrandFilter('all');
    setCategory('all');
    setOnlyInstalled(false);
    setSearch(requestedSearch.query);
    const timer = window.setTimeout(() => {
      packageListSectionRef.current?.scrollIntoView({
        behavior: 'smooth',
        block: 'start',
      });
    }, 80);
    return () => window.clearTimeout(timer);
  }, [requestedSearch]);

  const selectedSet = new Set(selectedIds);
  const spec = DEVICE_SPECS[model];
  const isUniversal = model === 'universal';

  const brandPackageCounts = React.useMemo(() => {
    const counts: Record<Exclude<AndroidBrandId, 'all'>, number> = {
      samsung: 0,
      oppo: 0,
      vivo: 0,
      transsion: 0,
      xiaomi: 0,
      google: 0,
    };
    packages.forEach((pkg) => {
      if (!doesPackageMatchModel(pkg, 'universal')) return;
      const b = getPackageBrandId(pkg);
      counts[b] = (counts[b] || 0) + 1;
    });
    return counts;
  }, [packages]);

  const acknowledgeCompatNotice = () => {
    setIsCompatNoticeAck(true);
    try {
      localStorage.setItem('android_debloater_multi_brand_badge_ack_v1', '1');
    } catch {
      // Ignore storage error
    }
  };

  const handleToggleCompatNotice = () => {
    setIsCompatNoticeOpen((prev) => {
      const next = !prev;
      if (next) acknowledgeCompatNotice();
      return next;
    });
  };

  const handleQuickJumpBrand = (
    targetBrand: AndroidBrandId,
    brandLabel: string
  ) => {
    acknowledgeCompatNotice();
    if (model !== 'universal') {
      onChangeModel('universal');
    }
    setViewMode('curated');
    setBrandFilter(targetBrand);
    setCategory('all');
    setIsCompatNoticeOpen(false);
    packageListSectionRef.current?.scrollIntoView({
      behavior: 'smooth',
      block: 'start',
    });
    notifyQuickProcess(
      `Filter Merek: ${brandLabel}`,
      'Mengaktifkan mode Universal Multi-Merek...',
      `Menampilkan paket kurasi ${brandLabel}...`,
      `Daftar bloatware ${brandLabel} siap dipilih.`
    );
  };

  const baseFilteredPackages = React.useMemo(() => {
    const q = search.trim().toLowerCase();
    return packages.filter((pkg) => {
      if (!doesPackageMatchModel(pkg, model)) return false;
      if (
        isUniversal &&
        brandFilter !== 'all' &&
        getPackageBrandId(pkg) !== brandFilter
      ) {
        return false;
      }
      if (onlyInstalled && installedPackages && !installedPackages.has(pkg.id)) {
        return false;
      }
      if (q) {
        return (
          pkg.name.toLowerCase().includes(q) ||
          pkg.id.toLowerCase().includes(q) ||
          pkg.description.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [packages, model, isUniversal, brandFilter, onlyInstalled, installedPackages, search]);

  const categoryCounts = React.useMemo(() => {
    const counts: Record<FilterCategory, number> = {
      all: baseFilteredPackages.length,
      miui: 0,
      google: 0,
      vendor: 0,
      ads: 0,
      critical: 0,
    };
    baseFilteredPackages.forEach((pkg) => {
      counts[pkg.category] = (counts[pkg.category] || 0) + 1;
    });
    return counts;
  }, [baseFilteredPackages]);

  const filteredPackages = React.useMemo(
    () =>
      category === 'all'
        ? baseFilteredPackages
        : baseFilteredPackages.filter((pkg) => pkg.category === category),
    [baseFilteredPackages, category]
  );

  const visibleSafeIds = filteredPackages
    .filter((p) => p.safety === 'safe')
    .map((p) => p.id);

  const filterTransitionKey = `${model}::${brandFilter}::${category}::${
    onlyInstalled ? '1' : '0'
  }::${search.trim().toLowerCase()}`;

  const handleCopyRow = async (pkgId: string) => {
    const cmd = buildAdbCommand(pkgId, mode);
    const confirmed = await confirmAction({
      title: 'Salin Perintah ADB Paket?',
      message: `Perintah ADB untuk ${pkgId} akan disalin ke clipboard.`,
      details: cmd,
      confirmLabel: 'Salin Perintah',
    });
    if (!confirmed) return;
    try {
      await navigator.clipboard.writeText(cmd);
      setCopiedId(pkgId);
      setTimeout(() => setCopiedId(null), 1800);
      notifyQuickProcess(
        'Salin Perintah Paket',
        `Menyiapkan perintah ${pkgId}...`,
        'Menyalin ke clipboard...',
        `Perintah ${pkgId} disalin.`
      );
    } catch {
      // Ignore clipboard restriction
    }
  };

  const handleSelectModel = async (next: DeviceModel) => {
    if (next === model) return;
    const label =
      next === 'universal'
        ? 'Universal (Semua HP Android Multi-Merek)'
        : `POCO M4 Pro ${next.toUpperCase()}`;
    const confirmed = await confirmAction({
      title: `Ganti Mode ke ${label}?`,
      message:
        next === 'universal'
          ? 'Daftar kurasi akan menampilkan paket bloatware lintas merek (Samsung, OPPO/Realme, vivo/iQOO, Infinix/Tecno, Xiaomi/POCO, dan Google/Meta).'
          : 'Daftar paket akan disesuaikan dengan chipset varian POCO M4 Pro yang Anda pilih.',
      confirmLabel: 'Ganti Mode',
    });
    if (!confirmed) return;
    onChangeModel(next);
  };

  const gamingFpsDisablePackages = React.useMemo(
    () =>
      packages.filter(
        (pkg) =>
          doesPackageMatchModel(pkg, model) &&
          pkg.safety !== 'critical' &&
          pkg.presets.includes('gaming-fps-disable')
      ),
    [packages, model]
  );

  const installedGamingFpsDisableCount = React.useMemo(() => {
    if (!installedPackages) return null;
    return gamingFpsDisablePackages.filter((pkg) =>
      installedPackages.has(pkg.id)
    ).length;
  }, [gamingFpsDisablePackages, installedPackages]);

  const presetStats = React.useMemo(() => {
    const calc = (id: PresetId) => {
      const matched = packages.filter(
        (pkg) =>
          doesPackageMatchModel(pkg, model) &&
          pkg.safety !== 'critical' &&
          (id !== 'gaming-background' || pkg.safety === 'safe') &&
          pkg.presets.includes(id)
      );
      return {
        count: matched.length,
        ramMb: matched.reduce((acc, p) => acc + p.ramImpactMb, 0),
      };
    };
    return {
      'ads-only': calc('ads-only'),
      recommended: calc('recommended'),
      'gaming-background': calc('gaming-background'),
      'gaming-fps-disable': calc('gaming-fps-disable'),
      gaming: calc('gaming'),
      'gaming-extreme': calc('gaming-extreme'),
      'battery-max': calc('battery-max'),
    };
  }, [packages, model]);

  const handlePresetClick = async (preset: PresetId, label: string) => {
    const isDisablePreset =
      preset === 'gaming-background' || preset === 'gaming-fps-disable';
    const isExtremePreset = preset === 'gaming-extreme';
    const stats = presetStats[preset];
    const targetName = isUniversal ? 'perangkat Android Anda' : 'POCO M4 Pro';
    const confirmed = await confirmAction({
      title: `Terapkan Profil "${label}"?`,
      message:
        preset === 'gaming-fps-disable'
          ? `Sebanyak ${stats.count} aplikasi & layanan background tidak penting (termasuk pembatas FPS seperti Joyose / GOS jika tersedia) akan otomatis dipilih ke mode Nonaktifkan (Disable) tanpa menghapus APK.`
          : isDisablePreset
          ? `Sebanyak ${stats.count} layanan & aplikasi background yang aman akan otomatis dipilih untuk dinonaktifkan (Mode Disable) guna menstabilkan frame rate ${targetName}.`
          : isExtremePreset
          ? `Sebanyak ${stats.count} paket bloatware & layanan opsional akan otomatis dipilih ke mode Uninstall untuk ruang RAM & FPS maksimal.`
          : `Pilihan paket Anda saat ini akan diganti dengan ${stats.count} paket kurasi dari profil ini dan mode diatur ke Uninstall.`,
      confirmLabel: isDisablePreset
        ? 'Pilih & Mode Nonaktifkan'
        : 'Terapkan Profil',
      tone: isExtremePreset ? 'danger' : 'default',
    });
    if (!confirmed) return;
    setActivePreset(preset);
    onApplyPreset(preset);
    notifyQuickProcess(
      `Profil "${label}" Aktif`,
      `Memilih ${stats.count} paket kurasi ${isUniversal ? 'Multi-OEM' : 'POCO M4 Pro'}...`,
      isDisablePreset
        ? 'Mengatur mode Nonaktifkan (Disable)...'
        : 'Menyiapkan antrean debloat...',
      isDisablePreset
        ? `${stats.count} paket background dipilih (Mode Nonaktifkan · hemat ~${stats.ramMb} MB RAM).`
        : `${stats.count} paket kurasi dipilih (~${stats.ramMb} MB RAM).`
    );
  };

  const handleRunGamingFpsDisableUsb = () => {
    const targetIds = gamingFpsDisablePackages
      .map((p) => p.id)
      .filter((id) => isValidPackageId(id))
      .filter((id) => !installedPackages || installedPackages.has(id));

    if (targetIds.length === 0) {
      notifyQuickProcess(
        'Target Background Sudah Bersih',
        'Memeriksa paket background gaming terpasang...',
        'Tidak ada aplikasi target yang aktif.',
        'Semua aplikasi background target pada profil ini sudah bersih atau belum terpasang.'
      );
      return;
    }

    setActivePreset('gaming-fps-disable');
    onApplyPreset('gaming-fps-disable');

    const commands = targetIds.flatMap((id) => [
      `am force-stop ${id}`,
      `pm disable-user --user 0 ${id}`,
    ]);
    onRunCommands(
      `Optimasi FPS Gaming: Nonaktifkan ${targetIds.length} App Background`,
      commands
    );
  };

  const handleRestoreGamingFpsUsb = () => {
    const targetIds = gamingFpsDisablePackages
      .map((p) => p.id)
      .filter((id) => isValidPackageId(id))
      .filter((id) => !installedPackages || installedPackages.has(id));

    if (targetIds.length === 0) return;

    const commands = targetIds.map((id) => `pm enable ${id}`);
    onRunCommands(
      `Pulihkan ${targetIds.length} App Background Profil FPS`,
      commands
    );
  };

  const handleSelectVisibleSafeClick = async () => {
    const confirmed = await confirmAction({
      title: 'Pilih Semua Paket Aman yang Tampil?',
      message: `Sebanyak ${visibleSafeIds.length} paket berstatus Aman yang sedang tampil akan ditambahkan ke antrean pilihan.`,
      confirmLabel: 'Tambahkan Semua',
    });
    if (!confirmed) return;
    setActivePreset(null);
    onSelectVisibleSafe(visibleSafeIds);
  };

  const handleCustomSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = customInput.trim();
    if (!cleaned) return;
    if (!/^[a-zA-Z0-9_]+(\.[a-zA-Z0-9_]+)+$/.test(cleaned)) {
      setCustomError(
        'Format package ID tidak valid (contoh: com.xiaomi.joyose).'
      );
      return;
    }
    const confirmed = await confirmAction({
      title: 'Tambahkan Paket Kustom ke Daftar?',
      message: `Package ID ${cleaned} akan ditambahkan ke daftar kurasi dan dicentang ke antrean eksekusi.`,
      confirmLabel: 'Tambahkan Paket',
    });
    if (!confirmed) return;
    setCustomError(null);
    setActivePreset(null);
    onAddCustomPackage(cleaned);
    setCustomInput('');
  };

  return (
    <MotionConfig reducedMotion="user">
    <div className="space-y-5">
      {/* Hero Hardware Showcase & Presets */}
      <section className="bg-[#12161F] border border-slate-800/90 rounded-xl p-5 sm:p-6">
        {/* Interactive Multi-Brand Compatibility Notification Bar */}
        <div className="pb-4 mb-5 border-b border-slate-800/80 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <button
              type="button"
              aria-expanded={isCompatNoticeOpen}
              onClick={handleToggleCompatNotice}
              className={`group inline-flex items-center gap-2.5 px-3.5 py-2 rounded-lg border text-left transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 ${
                isCompatNoticeOpen
                  ? 'border-emerald-400/70 bg-emerald-500/15 text-slate-50'
                  : 'border-emerald-500/35 bg-emerald-500/[0.08] text-slate-100 hover:border-emerald-400/65 hover:bg-emerald-500/12'
              }`}
            >
              <span className="relative flex h-2.5 w-2.5 shrink-0" aria-hidden="true">
                {!isCompatNoticeAck && (
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
                )}
                <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-emerald-400" />
              </span>
              <Bell className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
              <span className="text-xs font-medium leading-snug">
                <span className="font-semibold text-emerald-300">
                  {!isCompatNoticeAck ? 'Baru · ' : ''}Dukungan Penuh Semua HP Android:
                </span>{' '}
                <span className="text-slate-200">
                  Samsung, OPPO, vivo, Infinix, Xiaomi &amp; Pixel
                </span>
              </span>
              <span className="inline-flex items-center gap-1 pl-2 ml-0.5 border-l border-emerald-500/30 text-[11px] font-semibold text-amber-300 whitespace-nowrap shrink-0">
                <span>{isCompatNoticeOpen ? 'Tutup' : 'Pilih Merek'}</span>
                <ChevronDown
                  className={`w-3.5 h-3.5 transition-transform duration-150 ${
                    isCompatNoticeOpen ? 'rotate-180' : ''
                  }`}
                />
              </span>
            </button>

            <div className="flex items-center gap-2 text-xs text-slate-400">
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
              <span>
                {deviceInfo
                  ? `Terdeteksi: ${deviceInfo.modelName} (${
                      deviceInfo.brand ||
                      deviceInfo.manufacturer ||
                      deviceInfo.detectedBrandId.toUpperCase()
                    })`
                  : 'WebUSB ADB Standar · Non-Root Lintas Merek'}
              </span>
            </div>
          </div>

          <AnimatePresence initial={false}>
            {isCompatNoticeOpen && (
              <motion.div
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: 'auto' }}
                exit={{ opacity: 0, height: 0 }}
                transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
                className="overflow-hidden"
              >
                <div className="rounded-xl border border-slate-800 bg-[#0B0E15] p-4 space-y-3.5">
                  <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3">
                    <div className="space-y-1">
                      <div className="text-xs font-semibold text-slate-100">
                        Kompatibel dengan Perangkat Android Apa Pun (Android 8–16)
                      </div>
                      <p className="text-xs text-slate-400 max-w-3xl leading-relaxed">
                        Saat kabel USB terhubung, sistem otomatis mengenali merek dan SoC perangkat Anda. Klik salah satu ekosistem di bawah untuk langsung menyaring daftar bloatware &amp; layanan background merek tersebut:
                      </p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      {isUniversal && brandFilter !== 'all' && (
                        <button
                          type="button"
                          onClick={() => handleQuickJumpBrand('all', 'Semua Merek')}
                          className="px-2.5 py-1.5 text-[11px] font-semibold rounded-md border border-slate-700 bg-[#12161F] text-slate-200 hover:border-amber-400/70 transition-colors cursor-pointer whitespace-nowrap"
                        >
                          Semua Merek
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          acknowledgeCompatNotice();
                          setIsCompatNoticeOpen(false);
                        }}
                        aria-label="Tutup panel kompatibilitas"
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-medium rounded-md border border-slate-800 bg-[#12161F] text-slate-400 hover:text-slate-100 hover:border-slate-700 transition-colors cursor-pointer whitespace-nowrap"
                      >
                        <X className="w-3 h-3" />
                        <span>Sembunyikan</span>
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2">
                    {[
                      {
                        id: 'samsung' as const,
                        name: 'Samsung',
                        os: 'One UI',
                      },
                      {
                        id: 'oppo' as const,
                        name: 'OPPO · Realme',
                        os: 'ColorOS / OnePlus',
                      },
                      {
                        id: 'vivo' as const,
                        name: 'vivo · iQOO',
                        os: 'Funtouch / OriginOS',
                      },
                      {
                        id: 'transsion' as const,
                        name: 'Infinix · Tecno',
                        os: 'XOS / HiOS / Itel',
                      },
                      {
                        id: 'xiaomi' as const,
                        name: 'Xiaomi · POCO',
                        os: 'MIUI / HyperOS',
                      },
                      {
                        id: 'google' as const,
                        name: 'Pixel · AOSP',
                        os: 'Google Stock / Meta',
                      },
                    ].map((oem) => {
                      const isSelected = isUniversal && brandFilter === oem.id;
                      const isDetected = deviceInfo?.detectedBrandId === oem.id;
                      return (
                        <button
                          key={oem.id}
                          type="button"
                          onClick={() => handleQuickJumpBrand(oem.id, oem.name)}
                          className={`p-2.5 rounded-lg border text-left transition-colors cursor-pointer space-y-0.5 ${
                            isSelected
                              ? 'border-sky-400 bg-sky-400/12'
                              : isDetected
                              ? 'border-emerald-500/60 bg-emerald-500/10 hover:border-emerald-400'
                              : 'border-slate-800 bg-[#12161F] hover:border-amber-400/60'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-1">
                            <span className="text-xs font-semibold text-slate-100 truncate">
                              {oem.name}
                            </span>
                            {isDetected && (
                              <span className="text-[10px] font-mono text-emerald-400 shrink-0">
                                USB
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] text-slate-400 truncate">
                            {oem.os} · {brandPackageCounts[oem.id]} paket
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-[1.2fr_0.95fr] gap-6 items-stretch">
          <div className="flex flex-col justify-between space-y-5">
            <div>
              <h1 className="text-2xl sm:text-3xl font-display font-bold text-slate-50 text-balance leading-tight">
                Bersihkan Bloatware &amp; Iklan{' '}
                <span className="text-amber-400">
                  {isUniversal
                    ? deviceInfo?.modelName || 'Semua HP Android'
                    : 'POCO M4 Pro'}
                </span>
              </h1>
              <p className="text-sm text-slate-300 mt-2 max-w-xl leading-relaxed">
                {isUniversal
                  ? 'Kompatibel dengan Samsung One UI, OPPO/Realme, vivo/iQOO, Infinix/Tecno, Xiaomi/POCO, hingga Pixel tanpa akses root. Deteksi merek otomatis via USB & profil anti-bootloop.'
                  : 'Optimalkan performa MIUI & HyperOS tanpa akses root. Pilih varian perangkat Anda atau aktifkan mode Universal untuk HP Android merek lain.'}
              </p>

              {/* Model Segmented Switch */}
              <div className="mt-4 inline-flex flex-wrap gap-1 p-1 bg-[#0B0E15] border border-slate-800 rounded-lg">
                <button
                  type="button"
                  onClick={() => handleSelectModel('universal')}
                  className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                    model === 'universal'
                      ? 'bg-sky-400 text-slate-950'
                      : 'text-slate-400 hover:text-slate-100'
                  }`}
                >
                  <Smartphone className="w-3.5 h-3.5 shrink-0" />
                  <span>Universal (Semua Android)</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleSelectModel('4g')}
                  className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                    model === '4g'
                      ? 'bg-amber-400 text-slate-950'
                      : 'text-slate-400 hover:text-slate-100'
                  }`}
                >
                  <Smartphone className="w-3.5 h-3.5 shrink-0" />
                  <span>M4 Pro 4G (Helio G96)</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleSelectModel('5g')}
                  className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                    model === '5g'
                      ? 'bg-amber-400 text-slate-950'
                      : 'text-slate-400 hover:text-slate-100'
                  }`}
                >
                  <Smartphone className="w-3.5 h-3.5 shrink-0" />
                  <span>M4 Pro 5G (Dimensity 810)</span>
                </button>
              </div>
            </div>

            {/* Model Spec unboxed line */}
            <div className="pt-3 border-t border-slate-800/80 space-y-1">
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-300">
                <span className="font-semibold text-slate-100">
                  {isUniversal && deviceInfo ? deviceInfo.modelName : spec.name}
                </span>
                <span aria-hidden="true">·</span>
                <span className="font-mono text-amber-400">
                  {isUniversal && deviceInfo ? deviceInfo.deviceCodename : spec.codename}
                </span>
                <span aria-hidden="true">·</span>
                <span>
                  {isUniversal && deviceInfo ? deviceInfo.socDisplayName : spec.soc}
                </span>
                {deviceInfo && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="text-emerald-400 font-mono">
                      Android {deviceInfo.androidVersion} · {deviceInfo.miuiVersion}
                    </span>
                  </>
                )}
              </div>
              <p className="text-xs text-slate-400 leading-relaxed">
                {spec.notes}
              </p>
            </div>
          </div>

          <PocoDeviceVisual
            model={model}
            deviceInfo={deviceInfo}
            selectedCount={selectedIds.length}
            estimatedRamMb={estimatedRamMb}
            isUsbConnected={isUsbConnected}
            backedUpCount={backedUpIds.size}
          />
        </div>

        {/* Quick Presets */}
        <div className="mt-6 pt-5 border-t border-slate-800/80">
          <div className="text-xs font-semibold text-slate-300 mb-3">
            Profil Pembersihan Cepat
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            <button
              type="button"
              onClick={() =>
                handlePresetClick('ads-only', 'Hapus Iklan & Pelacak')
              }
              className={`text-left p-4 rounded-xl border transition-all cursor-pointer flex flex-col justify-between ${
                activePreset === 'ads-only'
                  ? 'border-amber-400 bg-amber-400/10'
                  : 'border-slate-800 bg-[#0D1018] hover:border-slate-600'
              }`}
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-semibold text-slate-100">
                    Hapus Iklan &amp; Pelacak
                  </span>
                  {activePreset === 'ads-only' && (
                    <Check className="w-4 h-4 text-amber-400 shrink-0" />
                  )}
                </div>
                <p className="text-xs text-slate-400 mt-1.5 leading-relaxed">
                  Menghapus MSA, Analytics, Daemon, GetApps, App Vault, dan iklan layar kunci tanpa menyentuh aplikasi harian.
                </p>
              </div>
              <div className="mt-3 pt-2 border-t border-slate-800/70 text-[11px] font-mono text-slate-400 tabular-nums">
                {presetStats['ads-only'].count} paket · ~{presetStats['ads-only'].ramMb} MB · Uninstall
              </div>
            </button>

            <button
              type="button"
              onClick={() =>
                handlePresetClick('recommended', 'Ringan Harian (Rekomendasi)')
              }
              className={`text-left p-4 rounded-xl border transition-all cursor-pointer flex flex-col justify-between ${
                activePreset === 'recommended'
                  ? 'border-amber-400 bg-amber-400/10'
                  : 'border-slate-800 bg-[#0D1018] hover:border-slate-600'
              }`}
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-semibold text-slate-100">
                    Ringan Harian (Rekomendasi)
                  </span>
                  {activePreset === 'recommended' && (
                    <Check className="w-4 h-4 text-amber-400 shrink-0" />
                  )}
                </div>
                <p className="text-xs text-slate-400 mt-1.5 leading-relaxed">
                  Iklan + bloatware Xiaomi/Google tidak terpakai + logger MediaTek. Paling seimbang untuk baterai dan RAM lega.
                </p>
              </div>
              <div className="mt-3 pt-2 border-t border-slate-800/70 text-[11px] font-mono text-slate-400 tabular-nums">
                {presetStats.recommended.count} paket · ~{presetStats.recommended.ramMb} MB · Uninstall
              </div>
            </button>

            <button
              type="button"
              onClick={() =>
                handlePresetClick(
                  'battery-max',
                  'Hemat Baterai Maksimal'
                )
              }
              className={`text-left p-4 rounded-xl border transition-all cursor-pointer flex flex-col justify-between ${
                activePreset === 'battery-max'
                  ? 'border-sky-400 bg-sky-400/10'
                  : 'border-slate-800 bg-[#0D1018] hover:border-sky-500/60'
              }`}
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-semibold text-slate-100">
                    Hemat Baterai Maksimal
                  </span>
                  {activePreset === 'battery-max' && (
                    <Check className="w-4 h-4 text-sky-400 shrink-0" />
                  )}
                </div>
                <p className="text-xs text-slate-400 mt-1.5 leading-relaxed">
                  Membersihkan layanan pemicu wakelock: Digital Wellbeing, Cuaca, Mi Health, scanner printer Wi-Fi, analitik, serta logger GNSS/MTK tanpa menyentuh fitur harian aman.
                </p>
              </div>
              <div className="mt-3 pt-2 border-t border-slate-800/70 text-[11px] font-mono text-sky-300 tabular-nums">
                {presetStats['battery-max'].count} paket aman · ~{presetStats['battery-max'].ramMb} MB · Uninstall
              </div>
            </button>

            <button
              type="button"
              onClick={() =>
                handlePresetClick(
                  'gaming-background',
                  isUniversal
                    ? 'Gaming Background OEM (Aman)'
                    : 'Gaming Background MIUI (Aman)'
                )
              }
              className={`text-left p-4 rounded-xl border transition-all cursor-pointer flex flex-col justify-between ${
                activePreset === 'gaming-background'
                  ? 'border-emerald-400 bg-emerald-400/10'
                  : 'border-slate-800 bg-[#0D1018] hover:border-emerald-500/60'
              }`}
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-semibold text-slate-100">
                    {isUniversal
                      ? 'Gaming Background OEM (Aman)'
                      : 'Gaming Background MIUI (Aman)'}
                  </span>
                  {activePreset === 'gaming-background' && (
                    <Check className="w-4 h-4 text-emerald-400 shrink-0" />
                  )}
                </div>
                <p className="text-xs text-slate-400 mt-1.5 leading-relaxed">
                  Otomatis memilih layanan background OEM, iklan sistem, &amp; logger bawaan yang aman dinonaktifkan (Mode Disable) untuk menjaga stabilitas FPS tanpa menghapus aplikasi harian.
                </p>
              </div>
              <div className="mt-3 pt-2 border-t border-slate-800/70 text-[11px] font-mono text-emerald-300 tabular-nums">
                {presetStats['gaming-background'].count} paket aman · ~{presetStats['gaming-background'].ramMb} MB · Disable
              </div>
            </button>

            <button
              type="button"
              onClick={() =>
                handlePresetClick('gaming', 'Performa & Gaming Maksimal')
              }
              className={`text-left p-4 rounded-xl border transition-all cursor-pointer flex flex-col justify-between ${
                activePreset === 'gaming'
                  ? 'border-amber-400 bg-amber-400/10'
                  : 'border-slate-800 bg-[#0D1018] hover:border-slate-600'
              }`}
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-semibold text-slate-100">
                    Performa &amp; Gaming Maksimal
                  </span>
                  {activePreset === 'gaming' && (
                    <Check className="w-4 h-4 text-amber-400 shrink-0" />
                  )}
                </div>
                <p className="text-xs text-slate-400 mt-1.5 leading-relaxed">
                  Pembersihan agresif termasuk aplikasi sekunder &amp; Joyose untuk memaksimalkan sisa RAM bebas tanpa menyentuh wallpaper atau updater sistem.
                </p>
              </div>
              <div className="mt-3 pt-2 border-t border-slate-800/70 text-[11px] font-mono text-slate-400 tabular-nums">
                {presetStats.gaming.count} paket · ~{presetStats.gaming.ramMb} MB · Uninstall
              </div>
            </button>

            <button
              type="button"
              onClick={() =>
                handlePresetClick('gaming-extreme', 'Gaming Ekstrem')
              }
              className={`text-left p-4 rounded-xl border transition-all cursor-pointer flex flex-col justify-between ${
                activePreset === 'gaming-extreme'
                  ? 'border-rose-400 bg-rose-400/10'
                  : 'border-slate-800 bg-[#0D1018] hover:border-rose-500/60'
              }`}
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-semibold text-slate-100">
                    Gaming Ekstrem
                  </span>
                  {activePreset === 'gaming-extreme' && (
                    <Check className="w-4 h-4 text-rose-400 shrink-0" />
                  )}
                </div>
                <p className="text-xs text-slate-400 mt-1.5 leading-relaxed">
                  Profil paling ekstrem untuk turnamen &amp; game berat: membersihkan seluruh bloatware, Joyose, Scanner, System Apps Updater, SIM Activate, dan MIUI Wallpaper.
                </p>
              </div>
              <div className="mt-3 pt-2 border-t border-slate-800/70 text-[11px] font-mono text-rose-300 tabular-nums">
                {presetStats['gaming-extreme'].count} paket · ~{presetStats['gaming-extreme'].ramMb} MB · Uninstall
              </div>
            </button>
          </div>

          {/* Dedicated FPS Gaming Auto-Disable Background Preset */}
          <div
            className={`mt-3 p-4 rounded-xl border transition-all flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 ${
              activePreset === 'gaming-fps-disable'
                ? 'border-amber-400 bg-amber-400/10'
                : 'border-slate-800 bg-[#0D1018] hover:border-amber-500/50'
            }`}
          >
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2">
                <Gauge className="w-4 h-4 text-amber-400 shrink-0" />
                <span className="text-sm font-semibold text-slate-100">
                  Optimasi FPS Gaming (Auto-Disable Background)
                </span>
                {activePreset === 'gaming-fps-disable' && (
                  <Check className="w-4 h-4 text-amber-400 shrink-0" />
                )}
              </div>
              <p className="text-xs text-slate-400 mt-1.5 leading-relaxed max-w-3xl">
                Otomatis menonaktifkan aplikasi background tidak penting, pelacak iklan, toko OEM, browser/news feed, dan pembatas frame rate (Joyose / Samsung GOS) via <code className="font-mono text-amber-300">pm disable-user</code> tanpa menghapus APK sehingga aman dan mudah diaktifkan ulang.
              </p>
              <div className="mt-2.5 text-[11px] font-mono text-amber-300 tabular-nums">
                {presetStats['gaming-fps-disable'].count} paket background
                {installedGamingFpsDisableCount !== null
                  ? ` (${installedGamingFpsDisableCount} terpasang)`
                  : ''}{' '}
                · ~{presetStats['gaming-fps-disable'].ramMb} MB RAM · Mode Disable (Reversibel)
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() =>
                  handlePresetClick(
                    'gaming-fps-disable',
                    'Optimasi FPS Gaming (Auto-Disable Background)'
                  )
                }
                className={`px-3.5 py-2 text-xs font-semibold rounded-lg border transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  activePreset === 'gaming-fps-disable'
                    ? 'bg-amber-400 text-slate-950 border-amber-400'
                    : 'bg-[#12161F] text-slate-100 border-slate-700 hover:border-amber-400/70'
                }`}
              >
                {activePreset === 'gaming-fps-disable'
                  ? 'Profil Terpilih (Mode Disable)'
                  : 'Pilih ke Antrean Disable'}
              </button>

              {isUsbConnected ? (
                <>
                  <button
                    type="button"
                    disabled={isExecuting}
                    onClick={handleRunGamingFpsDisableUsb}
                    className="px-3.5 py-2 text-xs font-semibold rounded-lg bg-emerald-400 text-slate-950 hover:bg-emerald-300 transition-colors cursor-pointer disabled:opacity-50 whitespace-nowrap shrink-0"
                  >
                    Nonaktifkan Sekarang (USB)
                  </button>
                  <button
                    type="button"
                    disabled={isExecuting}
                    onClick={handleRestoreGamingFpsUsb}
                    className="px-3 py-2 text-xs font-medium rounded-lg border border-slate-700 bg-[#0B0E15] text-slate-300 hover:text-slate-100 hover:border-slate-500 transition-colors cursor-pointer disabled:opacity-50 whitespace-nowrap shrink-0"
                  >
                    Aktifkan Ulang
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  onClick={onConnectUsb}
                  className="px-3 py-2 text-xs font-medium rounded-lg border border-slate-700 bg-[#0B0E15] text-slate-300 hover:text-amber-300 hover:border-amber-400/60 transition-colors cursor-pointer whitespace-nowrap shrink-0"
                >
                  Hubungkan USB untuk Eksekusi Langsung
                </button>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* Search, Category Filter & Package Table / Live App Inspector / App Diff Tracker */}
      <section
        ref={packageListSectionRef}
        className="bg-[#12161F] border border-slate-800/90 rounded-xl overflow-hidden scroll-mt-20"
      >
        <div className="px-4 sm:px-5 pt-4 pb-3 border-b border-slate-800 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3 bg-[#0E121A]">
          <div className="flex flex-wrap p-1 bg-[#090B10] border border-slate-800 rounded-lg self-start gap-1">
            <button
              type="button"
              onClick={() => setViewMode('curated')}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                viewMode === 'curated'
                  ? 'bg-amber-400 text-slate-950'
                  : 'text-slate-400 hover:text-slate-100'
              }`}
            >
              {isUniversal
                ? 'Daftar Kurasi Multi-Merek'
                : 'Daftar Kurasi POCO M4 Pro'}
            </button>
            <button
              type="button"
              onClick={() => setViewMode('live')}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                viewMode === 'live'
                  ? 'bg-amber-400 text-slate-950'
                  : 'text-slate-400 hover:text-slate-100'
              }`}
            >
              Semua Aplikasi HP ({installedPackages ? installedPackages.size : 'Live'})
            </button>
            <button
              type="button"
              onClick={() => setViewMode('diff')}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                viewMode === 'diff'
                  ? 'bg-amber-400 text-slate-950'
                  : 'text-slate-400 hover:text-slate-100'
              }`}
            >
              Lacak Perubahan
            </button>
          </div>
          <div className="flex flex-wrap items-center justify-between lg:justify-end gap-2.5">
            <span className="text-xs text-slate-400">
              {viewMode === 'curated'
                ? isUniversal
                  ? 'Kurasi aman Samsung One UI, OPPO/Realme, vivo, Infinix, Xiaomi & Google'
                  : 'Daftar aman teruji khusus MIUI & HyperOS POCO M4 Pro'
                : viewMode === 'live'
                ? 'Pindai seluruh paket HP untuk Force Stop, Cache, & Batasi Background'
                : 'Bandingkan snapshot aplikasi sebelum & sesudah update sistem'}
            </span>
            <SelectionCounterBadge
              count={selectedIds.length}
              suffix="paket dipilih"
              variant="pill"
            />
          </div>
        </div>

        {viewMode === 'live' ? (
          <LiveAppInspector
            isUsbConnected={isUsbConnected}
            isExecuting={isExecuting}
            installedPackages={installedPackages}
            userPackages={userPackages}
            systemPackages={systemPackages}
            selectedIds={selectedIds}
            backedUpIds={backedUpIds}
            onConnectUsb={onConnectUsb}
            onRescan={onRescanInstalled}
            onExportInstalledInventory={onExportInstalledInventory}
            onAddToQueue={(pkgId) => {
              setActivePreset(null);
              onAddCustomPackage(pkgId);
            }}
            onBackupApk={(pkgId) =>
              onBackupSinglePackage({
                id: pkgId,
                name: pkgId,
                category: 'vendor',
                safety: 'caution',
                models: 'both',
                ramImpactMb: 20,
                description: '',
                presets: [],
              })
            }
            onRunCommands={onRunCommands}
          />
        ) : viewMode === 'diff' ? (
          <AppDiffTracker
            isUsbConnected={isUsbConnected}
            isExecuting={isExecuting}
            installedPackages={installedPackages}
            userPackages={userPackages}
            selectedIds={selectedIds}
            curatedPackages={packages}
            onConnectUsb={onConnectUsb}
            onRescan={onRescanInstalled}
            onAddToQueue={(pkgId) => {
              setActivePreset(null);
              onAddCustomPackage(pkgId);
            }}
            onRunCommands={onRunCommands}
          />
        ) : (
          <>
            <div className="p-4 sm:p-5 border-b border-slate-800 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center gap-3">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Cari aplikasi atau package ID (misal: msa, joyose, browser)..."
                aria-label="Cari aplikasi atau package ID"
                className="w-full pl-9 pr-3 py-2 text-sm bg-[#0B0E15] border border-slate-800 rounded-lg text-slate-100 placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-amber-400"
              />
            </div>

            <div className="flex items-center gap-2 shrink-0">
              {installedPackages && (
                <button
                  type="button"
                  onClick={() => setOnlyInstalled((v) => !v)}
                  className={`px-3 py-2 text-xs font-medium rounded-lg border transition-colors cursor-pointer whitespace-nowrap ${
                    onlyInstalled
                      ? 'bg-emerald-500/15 border-emerald-500/50 text-emerald-300'
                      : 'bg-[#0B0E15] border-slate-800 text-slate-300 hover:border-slate-700'
                  }`}
                >
                  Hanya Terpasang di HP
                </button>
              )}

              {visibleSafeIds.length > 0 && (
                <button
                  type="button"
                  onClick={handleSelectVisibleSafeClick}
                  className="px-3 py-2 text-xs font-medium rounded-lg border border-slate-700 bg-[#0B0E15] text-slate-200 hover:border-amber-400/70 transition-colors cursor-pointer whitespace-nowrap"
                >
                  Pilih Semua Aman ({visibleSafeIds.length})
                </button>
              )}
            </div>
          </div>

          {/* Brand Filter Bar when in Universal Multi-OEM mode */}
          {isUniversal && (
            <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
              {ANDROID_BRAND_FILTERS.map((b) => {
                const active = brandFilter === b.id;
                const isDetected =
                  deviceInfo &&
                  b.id !== 'all' &&
                  deviceInfo.detectedBrandId === b.id;
                return (
                  <motion.button
                    key={b.id}
                    type="button"
                    whileHover={
                      shouldReduceMotion
                        ? undefined
                        : { y: -1.5, scale: 1.03, transition: TAB_INTERACTION_SPRING }
                    }
                    whileTap={
                      shouldReduceMotion
                        ? undefined
                        : { scale: 0.96, y: 0, transition: TAB_INTERACTION_SPRING }
                    }
                    onClick={() => setBrandFilter(b.id)}
                    className={`relative px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                      active
                        ? 'text-slate-950 font-semibold'
                        : 'bg-[#0B0E15] text-slate-300 hover:text-slate-100 border border-slate-800 hover:border-slate-700'
                    }`}
                  >
                    {active && (
                      <motion.span
                        layoutId={`pkg-brand-pill-${filterGroupId}`}
                        transition={PACKAGE_LIST_LAYOUT_SPRING}
                        className="absolute inset-0 rounded-md bg-sky-400"
                      />
                    )}
                    <span className="relative z-10">
                      {b.shortLabel}
                      {isDetected ? ' (HP Anda)' : ''}
                    </span>
                  </motion.button>
                );
              })}
            </div>
          )}

          {/* Category Filter Tabs */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2 text-[11px] text-slate-400">
              <span>Filter Kategori Bloatware</span>
              {(category !== 'all' || search.trim() !== '' || onlyInstalled) && (
                <motion.button
                  type="button"
                  whileHover={shouldReduceMotion ? undefined : { scale: 1.03 }}
                  whileTap={shouldReduceMotion ? undefined : { scale: 0.96 }}
                  transition={TAB_INTERACTION_SPRING}
                  onClick={() => {
                    setCategory('all');
                    setSearch('');
                    setOnlyInstalled(false);
                  }}
                  className="text-amber-300 hover:text-amber-200 underline underline-offset-2 cursor-pointer"
                >
                  Reset filter ({filteredPackages.length} tampil)
                </motion.button>
              )}
            </div>
            <div
              role="tablist"
              aria-label="Filter kategori bloatware"
              className="flex items-center gap-1.5 overflow-x-auto py-1"
            >
              {CATEGORY_TABS.map((tab) => {
                const active = category === tab.id;
                const tabCount = categoryCounts[tab.id];
                const tabLabel =
                  isUniversal && tab.id === 'miui'
                    ? 'MIUI / OEM'
                    : isUniversal && tab.id === 'vendor'
                    ? 'Vendor / Sistem'
                    : tab.label;
                const activePillBg =
                  tab.id === 'critical' ? 'bg-red-500' : 'bg-amber-400';
                const activeTextClass =
                  tab.id === 'critical'
                    ? 'text-white font-semibold'
                    : 'text-slate-950 font-semibold';

                return (
                  <motion.button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    whileHover={
                      shouldReduceMotion
                        ? undefined
                        : { y: -1.5, scale: 1.03, transition: TAB_INTERACTION_SPRING }
                    }
                    whileTap={
                      shouldReduceMotion
                        ? undefined
                        : { scale: 0.95, y: 0, transition: TAB_INTERACTION_SPRING }
                    }
                    onClick={() => setCategory(tab.id)}
                    className={`relative inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 ${
                      active
                        ? activeTextClass
                        : 'bg-[#0B0E15] text-slate-300 hover:text-slate-100 border border-slate-800/80 hover:border-slate-700'
                    }`}
                  >
                    {active && (
                      <motion.span
                        layoutId={`pkg-cat-pill-${filterGroupId}`}
                        transition={PACKAGE_LIST_LAYOUT_SPRING}
                        className={`absolute inset-0 rounded-md ${activePillBg} shadow-[0_4px_14px_-4px_rgba(251,191,36,0.45)]`}
                      />
                    )}
                    {tab.id === 'critical' && !active && (
                      <span
                        aria-hidden="true"
                        className="relative z-10 w-1.5 h-1.5 rounded-full bg-red-400 shrink-0"
                      />
                    )}
                    <span className="relative z-10">{tabLabel}</span>
                    <motion.span
                      animate={
                        shouldReduceMotion
                          ? undefined
                          : { scale: active ? 1.08 : 1 }
                      }
                      transition={PACKAGE_CHECK_SPRING}
                      className={`relative z-10 font-mono text-[10px] tabular-nums px-1.5 py-0.2 rounded ${
                        active
                          ? tab.id === 'critical'
                            ? 'bg-black/20 text-white'
                            : 'bg-slate-950/15 text-slate-950'
                          : 'bg-slate-800/80 text-slate-400'
                      }`}
                    >
                      {tabCount}
                    </motion.span>
                  </motion.button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Warning banner when viewing critical packages */}
        <AnimatePresence initial={false}>
          {category === 'critical' && (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              exit={{ opacity: 0, height: 0 }}
              transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
              className="overflow-hidden"
            >
              <div className="px-5 py-3.5 bg-red-950/50 border-b border-red-900/60 flex items-start gap-2.5">
                <ShieldAlert className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
                <p className="text-xs text-red-200 leading-relaxed">
                  Daftar di bawah adalah komponen vital sistem Android/OEM. Kotak centang dikunci pada mode Uninstall/Disable untuk mencegah bootloop pada perangkat Anda. (Hanya bisa dipilih jika Anda berada di mode Restore.)
                </p>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Package Cards */}
        <LayoutGroup id={`pkg-list-group-${filterGroupId}`}>
          {filteredPackages.length === 0 ? (
            <motion.div
              key={`empty-${filterTransitionKey}`}
              initial={
                shouldReduceMotion
                  ? false
                  : { opacity: 0, y: 10, scale: 0.985 }
              }
              animate={{ opacity: 1, y: 0, scale: 1 }}
              transition={PACKAGE_CARD_SPRING}
              className="p-10 text-center"
            >
              <p className="text-sm font-medium text-slate-100">
                Tidak ada paket yang cocok dengan pencarian Anda.
              </p>
              <p className="text-xs text-slate-400 mt-1">
                Coba hapus kata kunci pencarian atau pilih kategori &ldquo;Semua&rdquo;.
              </p>
            </motion.div>
          ) : (
            <motion.div
              key={filterTransitionKey}
              layout="position"
              className="p-3 sm:p-4 space-y-2.5 bg-[#090B10]/45"
            >
              {filteredPackages.map((pkg, index) => (
                <PackageListCard
                  key={pkg.id}
                  pkg={pkg}
                  index={index}
                  isSelected={selectedSet.has(pkg.id)}
                  isCriticalBlocked={pkg.safety === 'critical' && mode !== 'restore'}
                  isExpanded={expandedId === pkg.id}
                  isInstalledOnDevice={
                    installedPackages ? installedPackages.has(pkg.id) : null
                  }
                  hasLocalBackup={backedUpIds.has(pkg.id)}
                  isUsbConnected={isUsbConnected}
                  isExecuting={isExecuting}
                  copied={copiedId === pkg.id}
                  mode={mode}
                  shouldReduceMotion={shouldReduceMotion}
                  onToggle={(id) => {
                    setActivePreset(null);
                    onTogglePackage(id);
                  }}
                  onCopyRow={handleCopyRow}
                  onToggleExpand={(id) =>
                    setExpandedId((prev) => (prev === id ? null : id))
                  }
                  onBackupSingle={onBackupSinglePackage}
                  onRestoreSingle={onRestoreSinglePackage}
                />
              ))}
            </motion.div>
          )}
        </LayoutGroup>

        {/* Add Custom Package ID */}
        <div className="p-4 sm:p-5 bg-[#0D1018] border-t border-slate-800">
          <form
            onSubmit={handleCustomSubmit}
            className="flex flex-col sm:flex-row sm:items-center gap-2.5"
          >
            <input
              type="text"
              value={customInput}
              onChange={(e) => {
                setCustomInput(e.target.value);
                if (customError) setCustomError(null);
              }}
              placeholder="Tambah package ID lain secara manual (contoh: com.shopee.id)..."
              aria-label="Tambah package ID manual"
              className="flex-1 px-3 py-2 text-xs font-mono bg-[#080A0F] border border-slate-800 rounded-lg text-slate-100 placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-amber-400"
            />
            <button
              type="submit"
              className="inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg bg-slate-100 text-slate-950 hover:bg-white transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Tambah ke Daftar</span>
            </button>
          </form>
          {customError && (
            <p className="text-xs text-red-400 mt-1.5">{customError}</p>
          )}
        </div>
          </>
        )}
      </section>
    </div>
    </MotionConfig>
  );
};
