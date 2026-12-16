import React, { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion, MotionConfig } from 'motion/react';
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
  Gamepad2,
  BellOff,
  Type,
  Languages,
  Sun,
  Palette,
  Radio,
  BadgeCheck,
  Zap,
} from 'lucide-react';
import {
  ALL_CURATED_PACKAGES,
  COMMON_BACKGROUND_TARGETS,
  DeviceModel,
  doesPackageMatchModel,
  DPI_PRESETS,
  GAMING_OPTIMIZATION_PROFILES,
  GamingOptimizationProfile,
  ONE_CLICK_SCENARIOS,
  PERFORMANCE_TWEAKS,
  PERMISSION_RULES,
  PerformanceTweak,
  POPULAR_POCO_GAMES,
  UNIVERSAL_REFRESH_RATES,
} from '../data/pocoPackages';
import {
  downloadTextFile,
  generatePermissionScript,
} from '../utils/scriptGenerator';
import {
  AdbDeviceInfo,
  AppOpEntry,
  ArtDexoptEntry,
  AudioBluetoothState,
  BackgroundWakelockEntry,
  BatteryDiagnosticsData,
  ChargingTelemetrySample,
  CustomRomReadinessInfo,
  DebloatSessionTelemetryPoint,
  DefaultRoleInfo,
  DeviceSensorEntry,
  DeviceUserProfile,
  FocusReadabilityState,
  ForegroundActivityInfo,
  GameOverlayStateEntry,
  HardwareDeepInfo,
  IdleDozeAuditData,
  LargeSdcardFile,
  LogcatEntry,
  MonetThemeState,
  NavAndLockScreenState,
  NetworkSignalUsageInfo,
  PackageInstallSourceInfo,
  QuickDisplayDemoState,
  ShizukuStatusInfo,
  SpecialAccessEntry,
  SpywareRiskEntry,
  SurfaceFlingerFloatingSample,
  SystemSettingsSnapshot,
  ThermalFpsSnapshot,
  WarrantyImeiInfo,
  buildRestoreCommandsFromSnapshot,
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
import { CustomRomAndThemePanel } from './CustomRomAndThemePanel';
import { UtilitiesAndConnectivityPanel } from './UtilitiesAndConnectivityPanel';
import { WarrantyImeiPanel } from './WarrantyImeiPanel';
import { SocThermalHistoryPanel } from './SocThermalHistoryPanel';
import { DebloatRamThermalChartPanel } from './DebloatRamThermalChartPanel';
import { SystemSnapshotPanel } from './SystemSnapshotPanel';
import { ArtCompilerPanel } from './ArtCompilerPanel';
import { BackgroundWakelockAuditPanel } from './BackgroundWakelockAuditPanel';
import { GameOverlayStudioPanel } from './GameOverlayStudioPanel';
import { SpywareAuditPanel } from './SpywareAuditPanel';
import { CustomFpsTarget } from './FloatingFpsOverlay';
import { useProcessNotification } from './ProcessNotificationContext';
import { BatteryHealthChargingSummaryCard } from './BatteryHealthChargingSummaryCard';
import { BatteryCalibrationToolCard } from './BatteryCalibrationToolCard';
import { SelectionCounterBadge } from './TelemetryMotionPrimitives';
import { ParsedApkBundleItem } from '../utils/splitApkParser';

export type OptimSubTab =
  | 'tweaks'
  | 'art_compiler'
  | 'background'
  | 'permissions'
  | 'spyware'
  | 'monitor'
  | 'logcat'
  | 'cleaner'
  | 'remote'
  | 'diagnostics'
  | 'rom_theme'
  | 'utilities'
  | 'warranty';

const SUBTAB_ORDER: OptimSubTab[] = [
  'tweaks',
  'art_compiler',
  'background',
  'spyware',
  'permissions',
  'monitor',
  'logcat',
  'cleaner',
  'warranty',
  'remote',
  'diagnostics',
  'rom_theme',
  'utilities',
];

export interface OptimSubTabItem {
  id: OptimSubTab;
  label: string;
  Icon: React.ComponentType<{ className?: string }>;
}

export interface OptimSubTabGroup {
  id: string;
  title: string;
  items: ReadonlyArray<OptimSubTabItem>;
}

export const OPTIM_SUBTAB_GROUPS: ReadonlyArray<OptimSubTabGroup> = [
  {
    id: 'perf',
    title: 'Performa & Daya',
    items: [
      { id: 'tweaks', label: 'Performa & 60–144Hz', Icon: Gauge },
      { id: 'art_compiler', label: 'Akselerasi ART', Icon: Zap },
      { id: 'background', label: 'Background & Wakelock', Icon: Moon },
    ],
  },
  {
    id: 'security_monitor',
    title: 'Keamanan & Monitor',
    items: [
      { id: 'spyware', label: 'Audit Spyware & Izin', Icon: ShieldAlert },
      { id: 'permissions', label: 'Pembersih Izin Massal', Icon: ShieldCheck },
      { id: 'monitor', label: 'Monitor HP & Baterai', Icon: Activity },
    ],
  },
  {
    id: 'diag_maint',
    title: 'Log & Pemeliharaan',
    items: [
      { id: 'logcat', label: 'Live Logcat & Crash', Icon: FileWarning },
      { id: 'cleaner', label: 'Log & Sideloader', Icon: Trash2 },
      { id: 'warranty', label: 'Garansi & Uji Hardware', Icon: BadgeCheck },
    ],
  },
  {
    id: 'system_util',
    title: 'Sistem & Utilitas',
    items: [
      { id: 'remote', label: 'Kontrol & Terminal', Icon: Terminal },
      { id: 'diagnostics', label: 'Menu Rahasia & Wi-Fi', Icon: Compass },
      { id: 'rom_theme', label: 'Custom ROM & Tema', Icon: Palette },
      { id: 'utilities', label: 'Jaringan, Audio & Utilitas', Icon: Radio },
    ],
  },
];

const SUBTAB_VARIANTS = {
  enter: (dir: number) => ({
    opacity: 0,
    x: dir === 0 ? 0 : dir > 0 ? 16 : -16,
    y: 2,
  }),
  center: {
    opacity: 1,
    x: 0,
    y: 0,
    transition: {
      duration: 0.2,
      ease: [0.16, 1, 0.3, 1] as const,
    },
  },
  exit: (dir: number) => ({
    opacity: 0,
    x: dir === 0 ? 0 : dir > 0 ? -12 : 12,
    y: -2,
    transition: {
      duration: 0.13,
      ease: [0.4, 0, 1, 1] as const,
    },
  }),
};

interface PerformanceTweaksProps {
  model: DeviceModel;
  deviceInfo?: AdbDeviceInfo | null;
  isUsbConnected: boolean;
  isExecuting: boolean;
  userPackages: Set<string> | null;
  displayDensity: { physical: number | null; override: number | null } | null;
  displaySize: { physical: string | null; override: string | null } | null;
  healthMetrics: DeviceHealthMetrics | null;
  batteryDiagnostics: BatteryDiagnosticsData | null;
  ramProcesses: RamProcessItem[] | null;
  thermalFps: ThermalFpsSnapshot | null;
  thermalHistory: ThermalFpsSnapshot[];
  foregroundActivity: ForegroundActivityInfo | null;
  logcatEntries: LogcatEntry[] | null;
  selectedIds: string[];
  screenshotUrl: string | null;
  recordedVideoUrl: string | null;
  junkItems: JunkFolderItem[] | null;
  largeFiles: LargeSdcardFile[] | null;
  specialAccessEntries: SpecialAccessEntry[] | null;
  installSources: PackageInstallSourceInfo[] | null;
  deviceUsers: DeviceUserProfile[] | null;
  defaultRoles: DefaultRoleInfo[] | null;
  quickDisplayState: QuickDisplayDemoState | null;
  idleDozeData: IdleDozeAuditData | null;
  hardwareInfo: HardwareDeepInfo | null;
  emptyFolders: string[] | null;
  lastCacheTrimResult: string | null;
  focusReadabilityState: FocusReadabilityState | null;
  romReadiness: CustomRomReadinessInfo | null;
  monetState: MonetThemeState | null;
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
  onRunCommandsWithResult?: (
    title: string,
    commands: string[]
  ) => Promise<boolean>;
  onRefreshMetrics: (silent?: boolean) => Promise<void> | void;
  onScanBatteryDiagnostics: () => void;
  onScanRamProcesses: () => void;
  onSampleThermalFps: (silent?: boolean) => Promise<void> | void;
  onResetThermalHistory: () => void;
  onTriggerPhoneVibration?: (durationMs?: number) => Promise<void> | void;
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
  onScanInstallSources: () => Promise<void> | void;
  onScanDeviceUsers: () => Promise<void> | void;
  onRemoveDualAppUserOrPackage: (
    userId: number,
    packageId?: string
  ) => Promise<void> | void;
  onScanDefaultRoles: () => Promise<void> | void;
  onSetDefaultRole: (role: string, packageId: string) => Promise<void> | void;
  onRefreshQuickDisplayState: () => Promise<void> | void;
  onToggleDemoMode: (enable: boolean) => Promise<void> | void;
  onLaunchAppOrIntent: (payload: {
    type: 'package' | 'url' | 'tel';
    value: string;
  }) => Promise<void> | void;
  onScanIdleDoze: () => Promise<void> | void;
  onRemoveDozeWhitelist: (pkgId: string) => Promise<void> | void;
  onTriggerDeepDoze: (restore?: boolean) => Promise<void> | void;
  onScanHardwareInfo: () => Promise<void> | void;
  onTestVibration: () => Promise<void> | void;
  onTrimAllCaches: () => void;
  onScanEmptyFolders: () => void;
  onDeleteEmptyFolders: (paths: string[]) => void;
  onRefreshFocusReadabilityState: () => Promise<void> | void;
  onSetPerAppLocale: (pkgId: string, localeTag: string) => Promise<void> | void;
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
  onBatchInstallApkBundles?: (bundles: ParsedApkBundleItem[]) => Promise<
    Array<{ filename: string; ok: boolean; message: string }>
  >;
  onRunTerminalCommand: (cmd: string) => Promise<string | null>;
  onScanCustomRomReadiness: () => Promise<void> | void;
  onRefreshMonetState: () => Promise<void> | void;
  onApplyMonetTheme: (seedHex: string, themeStyle: string) => Promise<void> | void;
  onResetMonetTheme: () => Promise<void> | void;
  onSetSystemNightMode: (mode: 'yes' | 'no' | 'auto') => Promise<void> | void;
  onPushWallpaper: (pngBytes: Uint8Array, fileName: string) => Promise<void> | void;
  onPushMtzTheme: (mtzBytes: Uint8Array, fileName: string) => Promise<void> | void;
  networkSignalInfo: NetworkSignalUsageInfo | null;
  audioBluetoothState: AudioBluetoothState | null;
  navLockState: NavAndLockScreenState | null;
  shizukuStatus: ShizukuStatusInfo | null;
  onScanNetworkSignal: () => Promise<void> | void;
  onResetWifi: () => Promise<void> | void;
  onRefreshAudioBluetooth: () => Promise<void> | void;
  onSetStreamVolume: (streamId: number, level: number) => Promise<void> | void;
  onToggleSoundFeedback: (
    key:
      | 'sound_effects_enabled'
      | 'lockscreen_sounds_enabled'
      | 'haptic_feedback_enabled'
      | 'charging_sounds_enabled'
      | 'dtmf_tone',
    enabled: boolean
  ) => Promise<void> | void;
  onRefreshNavLockState: () => Promise<void> | void;
  onSetNavigationMode: (mode: 'gesture' | 'buttons') => Promise<void> | void;
  onSetLockOwnerInfo: (text: string) => Promise<void> | void;
  onScanShizukuStatus: () => Promise<void> | void;
  onStartShizuku: () => Promise<void> | void;
  warrantyInfo: WarrantyImeiInfo | null;
  onScanWarrantyImei: () => Promise<void> | void;
  onOpenDialerImei: () => Promise<void> | void;
  isFloatingFpsOpen: boolean;
  isFloatingFpsPolling: boolean;
  targetFpsLimit: CustomFpsTarget;
  floatingFpsSample: SurfaceFlingerFloatingSample | null;
  floatingFpsHistory: SurfaceFlingerFloatingSample[];
  onToggleFloatingFps: () => void;
  onChangeTargetFpsLimit: (target: CustomFpsTarget) => void;
  onStartLiveSurfaceFps: () => void;
  onSampleSurfaceFpsOnce: () => void;
  onResetFpsHistory: () => void;
  onTogglePhoneRefreshOverlay: (enabled: boolean) => Promise<void> | void;
  chargingSample?: ChargingTelemetrySample | null;
  chargingHistory?: ChargingTelemetrySample[];
  onSampleCharging?: (silent?: boolean) => Promise<void> | void;
  onResetChargingHistory?: () => void;
  onCaptureSystemSnapshot?: (
    customLabel?: string
  ) => Promise<SystemSettingsSnapshot | null>;
  debloatTelemetryHistory?: DebloatSessionTelemetryPoint[];
  onSampleDebloatTelemetry?: (silent?: boolean) => Promise<void> | void;
  onResetDebloatTelemetry?: () => void;
  artEntries?: ArtDexoptEntry[] | null;
  onScanArtDexopt?: () => Promise<void> | void;
  backgroundAuditEntries?: BackgroundWakelockEntry[] | null;
  onScanBackgroundAudit?: () => Promise<void> | void;
  gameOverlayStates?: GameOverlayStateEntry[] | null;
  onScanGameOverlays?: () => Promise<void> | void;
  deviceSensors?: DeviceSensorEntry[] | null;
  onScanDeviceSensors?: () => Promise<void> | void;
  spywareAuditEntries?: SpywareRiskEntry[] | null;
  onScanSpywareAudit?: () => Promise<void> | void;
  requestedSubTab?: { tab: OptimSubTab; nonce: number } | null;
}

export const PerformanceTweaks: React.FC<PerformanceTweaksProps> = ({
  model,
  deviceInfo = null,
  isUsbConnected,
  isExecuting,
  userPackages,
  displayDensity,
  displaySize,
  healthMetrics,
  batteryDiagnostics,
  ramProcesses,
  thermalFps,
  thermalHistory,
  foregroundActivity,
  logcatEntries,
  selectedIds,
  screenshotUrl,
  recordedVideoUrl,
  junkItems,
  largeFiles,
  specialAccessEntries,
  installSources,
  deviceUsers,
  defaultRoles,
  quickDisplayState,
  idleDozeData,
  hardwareInfo,
  emptyFolders,
  lastCacheTrimResult,
  focusReadabilityState,
  romReadiness,
  monetState,
  wirelessAdbInfo,
  pingOutput,
  onConnectUsb,
  onRefreshDensity,
  onRefreshDisplaySize,
  onRunCommands,
  onRunCommandsWithResult,
  onRefreshMetrics,
  onScanBatteryDiagnostics,
  onScanRamProcesses,
  onSampleThermalFps,
  onResetThermalHistory,
  onTriggerPhoneVibration,
  onDetectForeground,
  onFetchLogcat,
  onClearLogcat,
  onInspectAppOps,
  onToggleAppOp,
  onScanSpecialAccess,
  onRevokeSpecialAccess,
  onScanInstallSources,
  onScanDeviceUsers,
  onRemoveDualAppUserOrPackage,
  onScanDefaultRoles,
  onSetDefaultRole,
  onRefreshQuickDisplayState,
  onToggleDemoMode,
  onLaunchAppOrIntent,
  onScanIdleDoze,
  onRemoveDozeWhitelist,
  onTriggerDeepDoze,
  onScanHardwareInfo,
  onTestVibration,
  onTrimAllCaches,
  onScanEmptyFolders,
  onDeleteEmptyFolders,
  onRefreshFocusReadabilityState,
  onSetPerAppLocale,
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
  onBatchInstallApkBundles,
  onRunTerminalCommand,
  onScanCustomRomReadiness,
  onRefreshMonetState,
  onApplyMonetTheme,
  onResetMonetTheme,
  onSetSystemNightMode,
  onPushWallpaper,
  onPushMtzTheme,
  networkSignalInfo,
  audioBluetoothState,
  navLockState,
  shizukuStatus,
  onScanNetworkSignal,
  onResetWifi,
  onRefreshAudioBluetooth,
  onSetStreamVolume,
  onToggleSoundFeedback,
  onRefreshNavLockState,
  onSetNavigationMode,
  onSetLockOwnerInfo,
  onScanShizukuStatus,
  onStartShizuku,
  warrantyInfo,
  onScanWarrantyImei,
  onOpenDialerImei,
  isFloatingFpsOpen,
  isFloatingFpsPolling,
  targetFpsLimit,
  floatingFpsSample,
  floatingFpsHistory,
  onToggleFloatingFps,
  onChangeTargetFpsLimit,
  onStartLiveSurfaceFps,
  onSampleSurfaceFpsOnce,
  onResetFpsHistory,
  onTogglePhoneRefreshOverlay,
  chargingSample = null,
  chargingHistory = [],
  onSampleCharging,
  onResetChargingHistory,
  onCaptureSystemSnapshot,
  debloatTelemetryHistory = [],
  onSampleDebloatTelemetry,
  onResetDebloatTelemetry,
  artEntries = null,
  onScanArtDexopt,
  backgroundAuditEntries = null,
  onScanBackgroundAudit,
  gameOverlayStates = null,
  onScanGameOverlays,
  deviceSensors = null,
  onScanDeviceSensors,
  spywareAuditEntries = null,
  onScanSpywareAudit,
  requestedSubTab = null,
}) => {
  const { notifyQuickProcess, confirmAction } = useProcessNotification();
  const isCrossOemNonXiaomi =
    model === 'universal' && Boolean(deviceInfo && !deviceInfo.isXiaomiFamily);
  const deviceHeadline =
    model === 'universal'
      ? deviceInfo?.modelName || 'Semua HP Android (Universal)'
      : `POCO M4 Pro (${model.toUpperCase()})`;
  const [selectedUniversalHz, setSelectedUniversalHz] = useState<
    'auto' | 60 | 90 | 120 | 144
  >(90);
  const [subTab, setSubTabState] = useState<OptimSubTab>('tweaks');
  const [subTabDirection, setSubTabDirection] = useState<number>(1);
  const setSubTab = (next: OptimSubTab) => {
    setSubTabState((prev) => {
      if (prev === next) return prev;
      const prevIdx = SUBTAB_ORDER.indexOf(prev);
      const nextIdx = SUBTAB_ORDER.indexOf(next);
      setSubTabDirection(nextIdx >= prevIdx ? 1 : -1);
      return next;
    });
  };

  useEffect(() => {
    if (requestedSubTab) {
      setSubTab(requestedSubTab.tab);
    }
  }, [requestedSubTab]);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [sourceFilter, setSourceFilter] = useState<
    'all' | 'sideload' | 'getapps' | 'play_store'
  >('all');

  // DPI state
  const [targetDpi, setTargetDpi] = useState<number>(392);

  // Background Limiter state
  const [bgSelected, setBgSelected] = useState<string[]>([
    'com.zhiliaoapp.musically',
    'com.instagram.android',
    'com.facebook.katana',
    'com.shopee.id',
  ]);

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
  const [localePkgInput, setLocalePkgInput] = useState('com.whatsapp');
  const [localeTagInput, setLocaleTagInput] = useState('id-ID');

  // Dedicated Gaming Optimization Preset Studio state
  const [activeGamingProfileId, setActiveGamingProfileId] =
    useState<GamingOptimizationProfile['id']>('esport-90hz-ping');
  const [gamingFlags, setGamingFlags] = useState<GamingOptimizationProfile['defaults']>(
    () => GAMING_OPTIMIZATION_PROFILES[0].defaults
  );
  const [targetGamePkg, setTargetGamePkg] = useState<string>('com.mobile.legends');
  const [showGamingCmdPreview, setShowGamingCmdPreview] = useState(false);

  // Pre-Gaming 1-Click Automated Pipeline state
  const [pipelineCaptureSnapshot, setPipelineCaptureSnapshot] = useState(true);
  const [pipelineDisableBg, setPipelineDisableBg] = useState(true);
  const [pipelineApplyPreset, setPipelineApplyPreset] = useState(true);
  const [pipelineStartFpsHud, setPipelineStartFpsHud] = useState(true);
  const [pipelineRunningStep, setPipelineRunningStep] = useState<string | null>(
    null
  );

  const safeGamingBgIds = useMemo(
    () =>
      ALL_CURATED_PACKAGES.filter(
        (pkg) =>
          doesPackageMatchModel(pkg, model) &&
          pkg.safety === 'safe' &&
          pkg.presets.includes('gaming-background')
      ).map((pkg) => pkg.id),
    [model]
  );

  const selectedGamingProfile = useMemo(
    () =>
      GAMING_OPTIMIZATION_PROFILES.find((p) => p.id === activeGamingProfileId) ??
      GAMING_OPTIMIZATION_PROFILES[0],
    [activeGamingProfileId]
  );

  const handleSelectGamingProfile = (profile: GamingOptimizationProfile) => {
    setActiveGamingProfileId(profile.id);
    setGamingFlags(profile.defaults);
  };

  const gamingPresetCommands = useMemo(() => {
    const cleanGamePkg = targetGamePkg.trim();
    const hasValidGamePkg = isValidPackageId(cleanGamePkg);

    if (activeGamingProfileId === 'gaming-reset-daily') {
      const cmds = [
        'wm size reset',
        'settings delete system min_refresh_rate',
        'settings delete system peak_refresh_rate',
        ...(isCrossOemNonXiaomi
          ? []
          : ['settings put system user_refresh_rate 90']),
        'settings put global window_animation_scale 1.0',
        'settings put global transition_animation_scale 1.0',
        'settings put global animator_duration_scale 1.0',
        'settings delete global background_process_limit',
        'cmd power set-fixed-performance-mode-enabled false',
        ...(isCrossOemNonXiaomi ? [] : ['settings put system speed_mode 0']),
        'cmd thermalservice reset',
        'for g in /sys/devices/system/cpu/cpufreq/policy*/scaling_governor; do echo schedutil > "$g" 2>/dev/null || true; done',
        'for p in /sys/devices/system/cpu/cpufreq/policy*; do min=$(cat "$p/cpuinfo_min_freq" 2>/dev/null); [ -n "$min" ] && echo "$min" > "$p/scaling_min_freq" 2>/dev/null || true; done; true',
        'settings put global heads_up_notifications_enabled 1',
        'cmd notification set_dnd off',
        'settings put system screen_brightness_mode 1',
        'settings put global wifi_scan_always_enabled 1',
        'settings put global ble_scan_always_enabled 1',
      ];
      if (hasValidGamePkg) {
        cmds.push(`cmd game mode standard ${cleanGamePkg} 2>/dev/null || true`);
      }
      return cmds;
    }

    const cmds: string[] = [];
    const pushUnique = (...items: string[]) => {
      items.forEach((item) => {
        if (!cmds.includes(item)) cmds.push(item);
      });
    };

    if (gamingFlags.extremeBgAndGovernorLock) {
      pushUnique(
        'am kill-all',
        'for p in com.zhiliaoapp.musically com.ss.android.ugc.trill com.instagram.android com.facebook.katana com.facebook.orca com.shopee.id com.tokopedia.tkpd com.lazada.android com.miui.analytics com.miui.daemon com.miui.msa.global com.xiaomi.mipicks com.xiaomi.joyose com.miui.gallery com.miui.player com.miui.videoplayer com.miui.weather2; do am force-stop "$p" 2>/dev/null; cmd appops set "$p" RUN_IN_BACKGROUND ignore 2>/dev/null; cmd appops set "$p" RUN_ANY_IN_BACKGROUND ignore 2>/dev/null; cmd appops set "$p" WAKE_LOCK ignore 2>/dev/null; am set-standby-bucket "$p" restricted 2>/dev/null; done; true',
        'settings put global background_process_limit 2',
        'settings put global cached_apps_freezer enabled'
      );
    } else if (gamingFlags.ramAndUfsBoost) {
      pushUnique(
        'am kill-all',
        'for p in com.zhiliaoapp.musically com.ss.android.ugc.trill com.instagram.android com.facebook.katana com.shopee.id com.tokopedia.tkpd com.miui.analytics com.miui.daemon com.xiaomi.joyose; do am force-stop "$p" 2>/dev/null; cmd appops set "$p" RUN_ANY_IN_BACKGROUND ignore 2>/dev/null; am set-standby-bucket "$p" restricted 2>/dev/null; done; true',
        'settings put global cached_apps_freezer enabled'
      );
    }

    if (gamingFlags.lock90Hz) {
      const animScale = gamingFlags.extremeBgAndGovernorLock ? '0.25' : '0.5';
      pushUnique(
        ...(isCrossOemNonXiaomi
          ? []
          : ['settings put system user_refresh_rate 90']),
        'settings put system min_refresh_rate 90',
        'settings put system peak_refresh_rate 90',
        `settings put global window_animation_scale ${animScale}`,
        `settings put global transition_animation_scale ${animScale}`,
        `settings put global animator_duration_scale ${animScale}`,
        'settings put global wifi_scan_always_enabled 0',
        'settings put global ble_scan_always_enabled 0'
      );
    }

    if (gamingFlags.perfCpuMode || gamingFlags.extremeBgAndGovernorLock) {
      pushUnique(
        'cmd power set-fixed-performance-mode-enabled true',
        ...(isCrossOemNonXiaomi
          ? []
          : [
              'settings put system speed_mode 1',
              'settings put global persist.sys.miui.extm.enable 0',
            ]),
        'for g in /sys/devices/system/cpu/cpufreq/policy*/scaling_governor; do echo performance > "$g" 2>/dev/null || true; done'
      );
      if (gamingFlags.extremeBgAndGovernorLock) {
        pushUnique(
          'for p in /sys/devices/system/cpu/cpufreq/policy*; do max=$(cat "$p/cpuinfo_max_freq" 2>/dev/null); [ -n "$max" ] && echo "$max" > "$p/scaling_min_freq" 2>/dev/null || true; done; true'
        );
      }
    }

    if (gamingFlags.focusAntiLag) {
      pushUnique(
        'settings put global heads_up_notifications_enabled 0',
        'cmd notification set_dnd priority',
        'settings put system screen_brightness_mode 0',
        'settings put secure upload_log_pref 0',
        'settings put global send_action_app_error 0'
      );
    }
    if (gamingFlags.use720pGpuBoost) {
      pushUnique('wm size 720x1600');
    } else if (activeGamingProfileId === 'stream-record-fhd') {
      pushUnique('wm size reset');
    }
    if (gamingFlags.gameModeApi && hasValidGamePkg) {
      pushUnique(`cmd game mode performance ${cleanGamePkg} 2>/dev/null || true`);
    }
    if (gamingFlags.ramAndUfsBoost || gamingFlags.extremeBgAndGovernorLock) {
      pushUnique('pm trim-caches 999G', 'sm fstrim');
    }
    return cmds;
  }, [activeGamingProfileId, gamingFlags, targetGamePkg, isCrossOemNonXiaomi]);

  const combinedPreGamingCommands = useMemo(() => {
    const cmds: string[] = [];
    if (pipelineDisableBg) {
      safeGamingBgIds.forEach((id) => {
        cmds.push(`pm disable-user --user 0 ${id}`);
      });
    }
    if (pipelineApplyPreset) {
      cmds.push(...gamingPresetCommands);
    }
    return cmds;
  }, [
    pipelineDisableBg,
    pipelineApplyPreset,
    safeGamingBgIds,
    gamingPresetCommands,
  ]);

  const handleRunPreGamingPipeline = async () => {
    const stepsSelected = [
      pipelineCaptureSnapshot && onCaptureSystemSnapshot,
      pipelineDisableBg || pipelineApplyPreset,
      pipelineStartFpsHud,
    ].filter(Boolean);
    if (stepsSelected.length === 0) return;

    const confirmed = await confirmAction({
      title: 'Jalankan Alur Otomatis Pra-Gaming 1-Klik?',
      message: [
        pipelineCaptureSnapshot && onCaptureSystemSnapshot
          ? '• Mengambil snapshot pengaturan sistem saat ini (untuk rollback aman)'
          : null,
        pipelineDisableBg
          ? `• Menonaktifkan sementara ${safeGamingBgIds.length} layanan background MIUI aman`
          : null,
        pipelineApplyPreset
          ? `• Menerapkan preset "${selectedGamingProfile.title}" (${gamingPresetCommands.length} perintah ADB)`
          : null,
        pipelineStartFpsHud
          ? '• Membuka Floating FPS Gaming HUD & memulai pembacaan SurfaceFlinger + suhu'
          : null,
      ]
        .filter(Boolean)
        .join('\n'),
      confirmLabel: 'Mulai Persiapan Gaming',
    });
    if (!confirmed) return;

    try {
      if (pipelineCaptureSnapshot && onCaptureSystemSnapshot) {
        setPipelineRunningStep('Menyimpan snapshot sistem sebelum gaming...');
        await onCaptureSystemSnapshot(
          `Pra-Gaming (${selectedGamingProfile.title})`
        );
      }

      if (combinedPreGamingCommands.length > 0) {
        setPipelineRunningStep(
          `Menjalankan ${combinedPreGamingCommands.length} perintah pra-gaming...`
        );
        await onRunCommands(
          `Pipeline Pra-Gaming: ${selectedGamingProfile.title}`,
          combinedPreGamingCommands
        );
        onRefreshDensity();
        onRefreshDisplaySize();
        onRefreshFocusReadabilityState();
      }

      if (pipelineStartFpsHud) {
        setPipelineRunningStep('Membuka Floating FPS HUD & sensor suhu...');
        onStartLiveSurfaceFps();
        await onSampleThermalFps(true);
      }
    } finally {
      setPipelineRunningStep(null);
    }
  };

  const handleRestoreGamingBgPackages = async () => {
    const confirmed = await confirmAction({
      title: `Pulihkan ${safeGamingBgIds.length} Layanan Background MIUI?`,
      message:
        'Seluruh paket background MIUI aman yang dinonaktifkan sebelum gaming akan diaktifkan kembali (pm enable).',
      confirmLabel: 'Aktifkan Kembali',
    });
    if (!confirmed) return;
    await onRunCommands(
      `Pulihkan Background MIUI (${safeGamingBgIds.length} Paket)`,
      safeGamingBgIds.map((id) => `pm enable ${id}`)
    );
  };

  const availableTargetApps = useMemo(() => {
    const map = new Map<string, string>();
    COMMON_BACKGROUND_TARGETS.forEach((t) => map.set(t.id, t.name));
    if (userPackages) {
      userPackages.forEach((id) => {
        if (!map.has(id)) {
          const matched = ALL_CURATED_PACKAGES.find((p) => p.id === id);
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
    <MotionConfig reducedMotion="user">
      <div className="space-y-5">
      <div className="bg-[#12161F] border border-slate-800/90 rounded-xl p-5 sm:p-6">
        <div className="flex flex-col gap-4 pb-5 border-b border-slate-800/80">
          <div className="flex flex-col lg:flex-row lg:items-end lg:justify-between gap-2">
            <div>
              <h1 className="text-xl sm:text-2xl font-display font-bold text-slate-50">
                Optimasi Performa, Layar &amp; Pemeliharaan HP
              </h1>
              <p className="text-sm text-slate-300 mt-1 max-w-3xl">
                Sesuaikan refresh rate 60–144Hz, skala DPI layar, pembatas aplikasi latar belakang, audit izin spyware, monitor suhu &amp; RAM, pembersih log, hingga sideload APK massal tanpa akses root untuk semua HP Android.
              </p>
            </div>
            {(() => {
              const activeGroup = OPTIM_SUBTAB_GROUPS.find((g) =>
                g.items.some((i) => i.id === subTab)
              );
              const activeItem = activeGroup?.items.find((i) => i.id === subTab);
              if (!activeGroup || !activeItem) return null;
              return (
                <div className="text-xs text-slate-400 whitespace-nowrap shrink-0">
                  <span>{activeGroup.title}</span>
                  <span aria-hidden="true" className="mx-1.5 text-slate-600">
                    ·
                  </span>
                  <span className="font-medium text-amber-300">
                    {activeItem.label}
                  </span>
                </div>
              );
            })()}
          </div>

          <nav
            aria-label="Menu Optimasi & Pemeliharaan HP"
            className="w-full p-2.5 bg-[#0B0E15] border border-slate-800 rounded-xl"
          >
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 lg:gap-0">
              {OPTIM_SUBTAB_GROUPS.map((group, groupIdx) => (
                <div
                  key={group.id}
                  className={`min-w-0 flex flex-col gap-1 ${
                    groupIdx > 0
                      ? 'lg:border-l lg:border-slate-800/80 lg:pl-3'
                      : ''
                  } ${
                    groupIdx < OPTIM_SUBTAB_GROUPS.length - 1
                      ? 'lg:pr-3'
                      : ''
                  }`}
                >
                  <div className="flex items-center justify-between px-2 pb-1.5 mb-0.5 border-b border-slate-800/70 text-[11px] font-medium text-slate-400">
                    <span className="truncate">{group.title}</span>
                    <span className="font-mono tabular-nums text-slate-500">
                      {group.items.length}
                    </span>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-1 gap-1">
                    {group.items.map(({ id, label, Icon }) => {
                      const isActive = subTab === id;
                      return (
                        <button
                          key={id}
                          type="button"
                          title={label}
                          onClick={() => setSubTab(id)}
                          className={`relative w-full min-w-0 flex items-center justify-start gap-2 px-2.5 py-2 text-xs font-semibold rounded-lg transition-colors duration-150 cursor-pointer whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400/70 ${
                            isActive
                              ? 'text-slate-950'
                              : 'text-slate-300 hover:text-slate-100 hover:bg-slate-800/55'
                          }`}
                        >
                          {isActive && (
                            <motion.span
                              layoutId="optim-subtab-pill"
                              transition={{
                                type: 'spring',
                                stiffness: 520,
                                damping: 38,
                                mass: 0.7,
                              }}
                              className="absolute inset-0 rounded-lg bg-amber-400"
                            />
                          )}
                          <Icon className="relative z-10 w-3.5 h-3.5 shrink-0" />
                          <span className="relative z-10 truncate">{label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          </nav>
        </div>

        <div className="relative overflow-x-clip">
          <AnimatePresence mode="popLayout" initial={false} custom={subTabDirection}>
            <motion.div
              key={subTab}
              custom={subTabDirection}
              variants={SUBTAB_VARIANTS}
              initial="enter"
              animate="center"
              exit="exit"
              className="w-full will-change-transform"
            >
        {/* === SUB-TAB 1: TWEAKS, 90HZ, SCENARIOS & DPI === */}
        {subTab === 'tweaks' && (
          <div className="pt-5 space-y-6">
            {/* Dedicated Battery Health & Charging Metrics Summary Card */}
            <BatteryHealthChargingSummaryCard
              isUsbConnected={isUsbConnected}
              isExecuting={isExecuting}
              isCrossOemNonXiaomi={isCrossOemNonXiaomi}
              healthMetrics={healthMetrics}
              batteryDiagnostics={batteryDiagnostics}
              chargingSample={chargingSample}
              chargingHistory={chargingHistory}
              onConnectUsb={onConnectUsb}
              onRefreshMetrics={onRefreshMetrics}
              onScanBatteryDiagnostics={onScanBatteryDiagnostics}
              onSampleCharging={onSampleCharging}
              onOpenMonitorTab={() => setSubTab('monitor')}
              onRunCommands={onRunCommandsWithResult ?? onRunCommands}
            />

            {/* Dedicated Battery Stats Reset & Calibration Tool */}
            <BatteryCalibrationToolCard
              isUsbConnected={isUsbConnected}
              isExecuting={isExecuting}
              isCrossOemNonXiaomi={isCrossOemNonXiaomi}
              healthMetrics={healthMetrics}
              batteryDiagnostics={batteryDiagnostics}
              chargingSample={chargingSample}
              onConnectUsb={onConnectUsb}
              onRefreshMetrics={onRefreshMetrics}
              onScanBatteryDiagnostics={onScanBatteryDiagnostics}
              onReboot={onReboot}
              onRunCommands={onRunCommandsWithResult ?? onRunCommands}
            />

            {/* Cross-OEM Universal Refresh Rate (60–144Hz) & AOSP Optimizer */}
            <div className="border border-sky-500/35 bg-[#0D1018] rounded-xl p-5 space-y-4">
              <div className="flex flex-col lg:flex-row lg:items-start lg:justify-between gap-3 pb-3 border-b border-slate-800/80">
                <div>
                  <div className="flex flex-wrap items-center gap-x-2 text-xs text-slate-400">
                    <span className="font-medium text-sky-400">
                      Optimasi Universal Lintas Merek (AOSP Standar)
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono text-slate-300">
                      {deviceHeadline}
                    </span>
                    {deviceInfo && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="text-emerald-400">
                          {deviceInfo.socDisplayName} ({deviceInfo.miuiVersion})
                        </span>
                      </>
                    )}
                  </div>
                  <h2 className="text-base sm:text-lg font-semibold text-slate-100 mt-1">
                    Pengatur Refresh Rate Universal (60 / 90 / 120 / 144 Hz) &amp; AOSP Cepat
                  </h2>
                  <p className="text-xs text-slate-400 mt-1 max-w-3xl leading-relaxed">
                    Kompatibel dengan semua HP Android (Samsung One UI, OPPO/Realme, vivo/iQOO, Infinix/Tecno, Pixel, hingga Xiaomi/POCO) menggunakan perintah standar Android tanpa modul khusus MIUI.
                    {isCrossOemNonXiaomi
                      ? ' Perangkat non-Xiaomi terdeteksi—opsi khusus MIUI otomatis dilewati.'
                      : ''}
                  </p>
                </div>

                {(() => {
                  const chosenRate =
                    UNIVERSAL_REFRESH_RATES.find((r) => r.hz === selectedUniversalHz) ??
                    UNIVERSAL_REFRESH_RATES[2];
                  const rateCmds = isCrossOemNonXiaomi
                    ? chosenRate.commands.filter((c) => !c.includes('user_refresh_rate'))
                    : chosenRate.commands;
                  return (
                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      {isUsbConnected && (
                        <button
                          type="button"
                          disabled={isExecuting}
                          onClick={() =>
                            void onRunCommands(
                              `Terapkan Refresh Rate ${chosenRate.label}`,
                              rateCmds
                            )
                          }
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg bg-sky-400 text-slate-950 hover:bg-sky-300 transition-colors disabled:opacity-45 cursor-pointer whitespace-nowrap"
                        >
                          <Play className="w-3.5 h-3.5" />
                          <span>Terapkan {chosenRate.label}</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() =>
                          handleCopyText(
                            'universal-hz-cmd',
                            rateCmds.map((c) => `adb shell ${c}`).join('\n')
                          )
                        }
                        className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg bg-slate-100 text-slate-950 hover:bg-white transition-colors cursor-pointer whitespace-nowrap"
                      >
                        {copiedId === 'universal-hz-cmd' ? (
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
                    </div>
                  );
                })()}
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
                {UNIVERSAL_REFRESH_RATES.map((rate) => {
                  const active = selectedUniversalHz === rate.hz;
                  return (
                    <button
                      key={String(rate.hz)}
                      type="button"
                      onClick={() => setSelectedUniversalHz(rate.hz)}
                      className={`text-left p-3 rounded-lg border transition-colors cursor-pointer ${
                        active
                          ? 'border-sky-400 bg-sky-400/10'
                          : 'border-slate-800 bg-[#0B0E15] hover:border-slate-600'
                      }`}
                    >
                      <div className="text-xs font-semibold text-slate-100 tabular-nums">
                        {rate.label}
                      </div>
                      <div className="text-[11px] text-slate-400 mt-0.5 leading-snug">
                        {rate.note}
                      </div>
                    </button>
                  );
                })}
              </div>

              <div className="flex flex-wrap items-center gap-2 pt-1 border-t border-slate-800/70">
                <span className="text-[11px] text-slate-400 mr-1">
                  Aksi Cepat Universal (Semua Merek):
                </span>
                {[
                  {
                    id: 'aosp-anim-05',
                    label: 'Animasi 0.5x Gesit',
                    cmds: [
                      'settings put global window_animation_scale 0.5',
                      'settings put global transition_animation_scale 0.5',
                      'settings put global animator_duration_scale 0.5',
                    ],
                  },
                  {
                    id: 'aosp-adguard-dns',
                    label: 'Blokir Iklan DNS AdGuard',
                    cmds: [
                      'settings put global private_dns_mode hostname',
                      'settings put global private_dns_specifier dns.adguard-dns.com',
                    ],
                  },
                  {
                    id: 'aosp-bg-scan-off',
                    label: 'Matikan Scan Wi-Fi/BLE',
                    cmds: [
                      'settings put global wifi_scan_always_enabled 0',
                      'settings put global ble_scan_always_enabled 0',
                    ],
                  },
                  {
                    id: 'aosp-trim-art',
                    label: 'Bersih Cache & fstrim',
                    cmds: ['pm trim-caches 999G', 'sm fstrim'],
                  },
                ].map((act) => (
                  <button
                    key={act.id}
                    type="button"
                    disabled={isExecuting}
                    onClick={() => {
                      if (isUsbConnected) {
                        void onRunCommands(act.label, act.cmds);
                      } else {
                        handleCopyText(
                          act.id,
                          act.cmds.map((c) => `adb shell ${c}`).join('\n')
                        );
                      }
                    }}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-md border border-slate-700 bg-[#0B0E15] text-slate-200 hover:border-sky-400/70 transition-colors cursor-pointer disabled:opacity-45 whitespace-nowrap"
                  >
                    <Play className="w-3 h-3 text-sky-400" />
                    <span>{act.label}</span>
                  </button>
                ))}
              </div>
            </div>

            {/* Dedicated Gaming Optimization Preset Studio */}
            <div className="border border-amber-400/35 bg-[#0D1018] rounded-xl p-5 space-y-4">
              <div className="flex flex-col lg:flex-row lg:items-start lg:justify-between gap-3 pb-3 border-b border-slate-800/80">
                <div>
                  <div className="flex flex-wrap items-center gap-x-2 text-xs text-slate-400">
                    <span className="inline-flex items-center gap-1.5 font-medium text-amber-300">
                      <Gamepad2 className="w-3.5 h-3.5" />
                      <span>Preset Optimasi Khusus Gaming</span>
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono text-slate-300">
                      {deviceInfo?.socDisplayName ||
                        (model === '4g'
                          ? 'MediaTek Helio G96 · Mali-G57 MC2'
                          : model === '5g'
                          ? 'MediaTek Dimensity 810 · Mali-G57 MC2'
                          : 'Multi-Chipset Android (Snapdragon / MediaTek / Exynos)')}
                    </span>
                  </div>
                  <h2 className="text-base sm:text-lg font-semibold text-slate-100 mt-1">
                    {deviceHeadline} Gaming Booster Presets (Tanpa Root · 1-Klik ADB)
                  </h2>
                  <p className="text-xs text-slate-400 mt-1 max-w-3xl leading-relaxed">
                    Pilih preset sesuai jenis game yang dimainkan untuk memaksimalkan performa CPU/GPU, mengunci refresh rate tinggi, menghilangkan spike ping Wi-Fi, membebaskan RAM/UFS, dan mengaktifkan Android Game Mode API secara terarah.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  {isUsbConnected && (
                    <button
                      type="button"
                      disabled={isExecuting || gamingPresetCommands.length === 0}
                      onClick={async () => {
                        await onRunCommands(
                          `Preset Gaming: ${selectedGamingProfile.title}`,
                          gamingPresetCommands
                        );
                        onRefreshDensity();
                        onRefreshDisplaySize();
                        onRefreshFocusReadabilityState();
                      }}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg bg-amber-400 text-slate-950 hover:bg-amber-300 transition-colors disabled:opacity-45 cursor-pointer whitespace-nowrap"
                    >
                      <Play className="w-3.5 h-3.5" />
                      <span>Terapkan Preset Gaming ({gamingPresetCommands.length})</span>
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={gamingPresetCommands.length === 0}
                    onClick={() =>
                      handleCopyText(
                        'gaming-studio-preset',
                        gamingPresetCommands.map((c) => `adb shell ${c}`).join('\n')
                      )
                    }
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg bg-slate-100 text-slate-950 hover:bg-white transition-colors disabled:opacity-45 cursor-pointer whitespace-nowrap"
                  >
                    {copiedId === 'gaming-studio-preset' ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-emerald-700" />
                        <span>Tersalin</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" />
                        <span>Salin Skrip ADB</span>
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    disabled={gamingPresetCommands.length === 0}
                    onClick={() => {
                      const prefix =
                        model === 'universal'
                          ? 'android-universal'
                          : `poco-m4-pro-${model}`;
                      handleDownloadTweakScript(
                        `Skrip Gaming (${selectedGamingProfile.title})`,
                        `${prefix}-${activeGamingProfileId}.bat`,
                        `@echo off\necho === ${deviceHeadline} ${selectedGamingProfile.title} ===\n${gamingPresetCommands
                          .map((c) => `adb shell ${c}`)
                          .join('\n')}\necho Selesai!\npause\n`,
                        gamingPresetCommands.length
                      );
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-slate-700 bg-[#0B0E15] text-slate-200 hover:border-slate-500 transition-colors disabled:opacity-45 cursor-pointer whitespace-nowrap"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>.BAT</span>
                  </button>
                  <button
                    type="button"
                    disabled={gamingPresetCommands.length === 0}
                    onClick={() => {
                      const prefix =
                        model === 'universal'
                          ? 'android-universal'
                          : `poco-m4-pro-${model}`;
                      handleDownloadTweakScript(
                        `Skrip Gaming (${selectedGamingProfile.title})`,
                        `${prefix}-${activeGamingProfileId}.sh`,
                        `#!/usr/bin/env bash\nset -e\necho "=== ${deviceHeadline} ${selectedGamingProfile.title} ==="\n${gamingPresetCommands
                          .map((c) => `adb shell ${c}`)
                          .join('\n')}\necho "Selesai!"\n`,
                        gamingPresetCommands.length
                      );
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-slate-700 bg-[#0B0E15] text-slate-200 hover:border-slate-500 transition-colors disabled:opacity-45 cursor-pointer whitespace-nowrap"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>.SH</span>
                  </button>
                </div>
              </div>

              {/* Curated Gaming Presets */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {GAMING_OPTIMIZATION_PROFILES.map((profile) => {
                  const isActive = activeGamingProfileId === profile.id;
                  const activeRing =
                    profile.tone === 'danger'
                      ? 'border-red-500/70 bg-red-500/[0.08]'
                      : profile.tone === 'sky'
                      ? 'border-sky-400/70 bg-sky-400/[0.08]'
                      : profile.tone === 'emerald'
                      ? 'border-emerald-400/70 bg-emerald-400/[0.08]'
                      : 'border-amber-400 bg-amber-400/[0.08]';

                  return (
                    <button
                      key={profile.id}
                      type="button"
                      onClick={() => handleSelectGamingProfile(profile)}
                      className={`text-left rounded-xl border p-3.5 transition-colors cursor-pointer space-y-2 ${
                        profile.id === 'gaming-reset-daily' ? 'md:col-span-2' : ''
                      } ${
                        isActive
                          ? activeRing
                          : 'border-slate-800 bg-[#0B0E15] hover:border-slate-600'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2 text-[11px]">
                        <span className="font-semibold text-amber-300">
                          {profile.badge}
                        </span>
                        {isActive && (
                          <span className="px-1.5 py-0.5 rounded bg-amber-400 text-slate-950 text-[10px] font-bold">
                            Terpilih
                          </span>
                        )}
                      </div>
                      <div className="text-sm font-semibold text-slate-100">
                        {profile.title}
                      </div>
                      <div className="text-[11px] text-slate-400 leading-relaxed">
                        {profile.summary}
                      </div>
                      <div className="text-[10px] font-mono text-slate-300 pt-0.5">
                        Cocok untuk: {profile.recommendedFor}
                      </div>
                    </button>
                  );
                })}
              </div>

              {/* Target Game Package (Game Mode API) & Granular Toggles */}
              <div className="grid grid-cols-1 lg:grid-cols-[1fr_1.4fr] gap-4 pt-1">
                <div className="rounded-xl border border-slate-800 bg-[#0B0E15] p-3.5 space-y-2.5">
                  <div className="text-xs font-semibold text-slate-200">
                    Target Game Prioritas (Android Game Mode API)
                  </div>
                  <select
                    value={
                      POPULAR_POCO_GAMES.some((g) => g.id === targetGamePkg)
                        ? targetGamePkg
                        : 'custom'
                    }
                    onChange={(e) => {
                      if (e.target.value !== 'custom') {
                        setTargetGamePkg(e.target.value);
                      }
                    }}
                    aria-label="Pilih game target prioritas"
                    className="w-full px-3 py-2 text-xs bg-[#07090D] border border-slate-800 rounded-lg text-slate-100 focus:outline-none focus:ring-2 focus:ring-amber-400"
                  >
                    {POPULAR_POCO_GAMES.map((g) => (
                      <option key={g.id} value={g.id}>
                        {g.name} ({g.genre})
                      </option>
                    ))}
                    <option value="custom">Paket Game Kustom Lainnya...</option>
                  </select>
                  <input
                    type="text"
                    value={targetGamePkg}
                    onChange={(e) => setTargetGamePkg(e.target.value)}
                    placeholder="Contoh: com.mobile.legends"
                    aria-label="ID paket game kustom"
                    className="w-full px-3 py-1.5 text-xs font-mono bg-[#07090D] border border-slate-800 rounded-lg text-amber-200 focus:outline-none focus:ring-2 focus:ring-amber-400"
                  />
                  {targetGamePkg.trim() && !isValidPackageId(targetGamePkg.trim()) && (
                    <p className="text-[10px] text-red-400">
                      Format ID paket tidak valid (gunakan format seperti com.mobile.legends).
                    </p>
                  )}
                </div>

                <div className="rounded-xl border border-slate-800 bg-[#0B0E15] p-3.5 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-slate-200">
                      Modul Optimasi Aktif ({selectedGamingProfile.title})
                    </span>
                    <button
                      type="button"
                      onClick={() => setShowGamingCmdPreview((v) => !v)}
                      className="text-[11px] font-mono text-sky-400 hover:underline cursor-pointer"
                    >
                      {showGamingCmdPreview ? 'Tutup Skrip' : 'Lihat Skrip ADB'}
                    </button>
                  </div>

                  {activeGamingProfileId === 'gaming-reset-daily' ? (
                    <p className="text-xs text-slate-400 leading-relaxed pt-1">
                      Mode reset harian akan mengembalikan seluruh pengaturan layar (FHD+), refresh rate, governor <code className="font-mono text-slate-200">schedutil</code>, DND, notifikasi Heads-Up, pemindaian Wi-Fi/BLE, serta Game Mode game target ke kondisi normal.
                    </p>
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs pt-1">
                      {(
                        [
                          {
                            key: 'lock90Hz',
                            label: 'Kunci 90Hz + Animasi 0.5x + Anti-Ping Wi-Fi',
                          },
                          {
                            key: 'perfCpuMode',
                            label: 'Fixed Performance + Speed Mode + Matikan Swap RAM',
                          },
                          {
                            key: 'focusAntiLag',
                            label: 'DND Prioritas + Heads-Up Off + Kecerahan Manual',
                          },
                          {
                            key: 'ramAndUfsBoost',
                            label: 'Kill Background Hogs + App Freezer + UFS fstrim',
                          },
                          {
                            key: 'use720pGpuBoost',
                            label: 'Resolusi 720×1600 (GPU Mali Ringan Ekstra)',
                          },
                          {
                            key: 'gameModeApi',
                            label: 'Aktifkan Android Game Mode Performance',
                          },
                          {
                            key: 'extremeBgAndGovernorLock',
                            label: 'Matikan Background Berlebih (Limit=2) + Kunci CPU Governor Performance',
                          },
                        ] as const
                      ).map((opt) => (
                        <label
                          key={opt.key}
                          className="inline-flex items-start gap-2 text-[11px] text-slate-300 cursor-pointer"
                        >
                          <input
                            type="checkbox"
                            checked={gamingFlags[opt.key]}
                            onChange={(e) =>
                              setGamingFlags((prev) => ({
                                ...prev,
                                [opt.key]: e.target.checked,
                              }))
                            }
                            className="w-3.5 h-3.5 mt-0.5 rounded border-slate-600 bg-[#07090D] accent-amber-400 shrink-0"
                          />
                          <span>{opt.label}</span>
                        </label>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              {/* 1-Click Automated Pre-Gaming Pipeline */}
              <div className="rounded-xl border border-amber-400/35 bg-[#090B10] p-4 space-y-3">
                <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
                  <div>
                    <div className="text-xs font-semibold text-amber-300">
                      Alur Cepat Otomatis Pra-Gaming (1-Klik Pipeline)
                    </div>
                    <p className="text-[11px] text-slate-400 mt-0.5 leading-relaxed">
                      Gabungkan snapshot sistem, penonaktifan sementara background MIUI aman, penerapan preset gaming, dan peluncuran Floating FPS HUD dalam satu alur berurutan.
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {isUsbConnected && (
                      <>
                        <button
                          type="button"
                          disabled={
                            isExecuting ||
                            pipelineRunningStep !== null ||
                            (!pipelineCaptureSnapshot &&
                              !pipelineDisableBg &&
                              !pipelineApplyPreset &&
                              !pipelineStartFpsHud)
                          }
                          onClick={() => void handleRunPreGamingPipeline()}
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg bg-amber-400 text-slate-950 hover:bg-amber-300 transition-colors disabled:opacity-45 cursor-pointer whitespace-nowrap"
                        >
                          <Play className="w-3.5 h-3.5" />
                          <span>
                            {pipelineRunningStep ??
                              'Jalankan Alur Pra-Gaming 1-Klik'}
                          </span>
                        </button>
                        <button
                          type="button"
                          disabled={isExecuting || pipelineRunningStep !== null}
                          onClick={() => void handleRestoreGamingBgPackages()}
                          className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-slate-700 bg-[#0D1018] text-slate-200 hover:border-emerald-400/60 transition-colors disabled:opacity-45 cursor-pointer whitespace-nowrap"
                        >
                          <RotateCcw className="w-3.5 h-3.5 text-emerald-400" />
                          <span>Pulihkan Background ({safeGamingBgIds.length})</span>
                        </button>
                      </>
                    )}
                    <button
                      type="button"
                      disabled={combinedPreGamingCommands.length === 0}
                      onClick={() =>
                        handleCopyText(
                          'pre-gaming-pipeline',
                          combinedPreGamingCommands
                            .map((c) => `adb shell ${c}`)
                            .join('\n')
                        )
                      }
                      className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-slate-700 bg-[#0D1018] text-slate-200 hover:border-slate-500 transition-colors disabled:opacity-45 cursor-pointer whitespace-nowrap"
                    >
                      {copiedId === 'pre-gaming-pipeline' ? (
                        <>
                          <Check className="w-3.5 h-3.5 text-emerald-400" />
                          <span>Tersalin</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5" />
                          <span>Salin Skrip Pipeline ({combinedPreGamingCommands.length})</span>
                        </>
                      )}
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2 text-[11px]">
                  <label className="inline-flex items-start gap-2 rounded-lg border border-slate-800 bg-[#0D1018] px-3 py-2 text-slate-200 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={pipelineCaptureSnapshot}
                      onChange={(e) =>
                        setPipelineCaptureSnapshot(e.target.checked)
                      }
                      className="w-3.5 h-3.5 mt-0.5 rounded border-slate-600 bg-[#07090D] accent-amber-400 shrink-0"
                    />
                    <span>1. Snapshot Sistem (Rollback Aman)</span>
                  </label>

                  <label className="inline-flex items-start gap-2 rounded-lg border border-slate-800 bg-[#0D1018] px-3 py-2 text-slate-200 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={pipelineDisableBg}
                      onChange={(e) => setPipelineDisableBg(e.target.checked)}
                      className="w-3.5 h-3.5 mt-0.5 rounded border-slate-600 bg-[#07090D] accent-amber-400 shrink-0"
                    />
                    <span>
                      2. Nonaktifkan {safeGamingBgIds.length} Background MIUI Aman
                    </span>
                  </label>

                  <label className="inline-flex items-start gap-2 rounded-lg border border-slate-800 bg-[#0D1018] px-3 py-2 text-slate-200 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={pipelineApplyPreset}
                      onChange={(e) => setPipelineApplyPreset(e.target.checked)}
                      className="w-3.5 h-3.5 mt-0.5 rounded border-slate-600 bg-[#07090D] accent-amber-400 shrink-0"
                    />
                    <span>
                      3. Terapkan Preset ({selectedGamingProfile.title})
                    </span>
                  </label>

                  <label className="inline-flex items-start gap-2 rounded-lg border border-slate-800 bg-[#0D1018] px-3 py-2 text-slate-200 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={pipelineStartFpsHud}
                      onChange={(e) => setPipelineStartFpsHud(e.target.checked)}
                      className="w-3.5 h-3.5 mt-0.5 rounded border-slate-600 bg-[#07090D] accent-amber-400 shrink-0"
                    />
                    <span>4. Aktifkan Floating FPS Gaming HUD</span>
                  </label>
                </div>
              </div>

              {showGamingCmdPreview && (
                <pre className="p-3 rounded-lg bg-[#07090D] border border-slate-800 text-[11px] font-mono text-amber-200 overflow-x-auto max-h-44">
                  {gamingPresetCommands.map((c) => `adb shell ${c}`).join('\n')}
                </pre>
              )}
            </div>

            {/* Per-App Refresh Rate, Resolution & Display Density Override Manager */}
            <GameOverlayStudioPanel
              model={model}
              isUsbConnected={isUsbConnected}
              isExecuting={isExecuting}
              isCrossOemNonXiaomi={isCrossOemNonXiaomi}
              userPackages={userPackages}
              overlayStates={gameOverlayStates}
              displayDensity={displayDensity}
              displaySize={displaySize}
              onConnectUsb={onConnectUsb}
              onScanGameOverlays={() => onScanGameOverlays?.()}
              onRefreshDensity={onRefreshDensity}
              onRefreshDisplaySize={onRefreshDisplaySize}
              onRunCommands={onRunCommands}
            />

            {/* System Settings Snapshot & Restore Panel */}
            {onCaptureSystemSnapshot && (
              <SystemSnapshotPanel
                isUsbConnected={isUsbConnected}
                isExecuting={isExecuting}
                onConnectUsb={onConnectUsb}
                onCaptureSnapshot={onCaptureSystemSnapshot}
                onRestoreSnapshot={async (snap) => {
                  const cmds = buildRestoreCommandsFromSnapshot(snap);
                  await onRunCommands(`Pulihkan Snapshot: ${snap.label}`, cmds);
                  onRefreshDensity();
                  onRefreshDisplaySize();
                  onRefreshFocusReadabilityState();
                }}
              />
            )}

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
                  Gabungkan penghentian layanan latar belakang berat, kunci refresh rate tinggi, optimasi governor CPU, pelindung suhu, resolusi, Doze baterai, dan DNS AdGuard sekaligus dalam satu klik, atau kembalikan seluruh tweak ke setelan pabrik {deviceHeadline} kapan saja.
                </p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                {ONE_CLICK_SCENARIOS.map((sc) => {
                  const scenarioCommands = isCrossOemNonXiaomi
                    ? sc.commands.filter(
                        (cmd) =>
                          !cmd.includes('speed_mode') &&
                          !cmd.includes('user_refresh_rate') &&
                          !cmd.includes('persist.sys.miui.') &&
                          !cmd.includes('upload_log_pref')
                      )
                    : sc.commands;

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
                      className={`rounded-xl border p-4 flex flex-col justify-between gap-3.5 ${
                        sc.id === 'factory-rollback' ? 'md:col-span-2' : ''
                      } ${borderTone}`}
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
                              await onRunCommands(sc.title, scenarioCommands);
                              onRefreshDensity();
                              onRefreshDisplaySize();
                              onRefreshFocusReadabilityState();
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
                              scenarioCommands
                                .map((c) => `adb shell ${c}`)
                                .join('\n')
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

            {/* Debloat Session RAM Usage & SoC Temperature Recharts Visualization */}
            <DebloatRamThermalChartPanel
              isUsbConnected={isUsbConnected}
              isExecuting={isExecuting}
              telemetryHistory={debloatTelemetryHistory}
              onConnectUsb={onConnectUsb}
              onSampleTelemetry={
                onSampleDebloatTelemetry ?? (() => undefined)
              }
              onResetTelemetryHistory={
                onResetDebloatTelemetry ?? (() => undefined)
              }
            />

            {/* Real-time MediaTek SoC Temperature History Recharts Panel */}
            <SocThermalHistoryPanel
              model={model}
              isUsbConnected={isUsbConnected}
              isExecuting={isExecuting}
              thermalFps={thermalFps}
              thermalHistory={thermalHistory}
              floatingFpsHistory={floatingFpsHistory}
              isFloatingFpsPolling={isFloatingFpsPolling}
              onConnectUsb={onConnectUsb}
              onSampleThermal={onSampleThermalFps}
              onResetThermalHistory={onResetThermalHistory}
              onTriggerPhoneVibration={onTriggerPhoneVibration}
            />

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
                    Atur Kerapatan Layar {deviceHeadline} ({targetDpi} DPI)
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
                    Mengurangi beban GPU {deviceInfo?.socDisplayName || 'perangkat Anda'} saat bermain game berat (Genshin, PUBG, Mobile Legends) dengan menurunkan resolusi sementara ke 720×1600. Kembalikan ke resolusi bawaan kapan saja dengan satu klik.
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

            {/* Game Focus & Anti-Interruption Mode */}
            <div className="border border-slate-800 bg-[#0D1018] rounded-xl p-5 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3 pb-3 border-b border-slate-800/80">
                <div>
                  <div className="flex flex-wrap items-center gap-x-2 text-xs text-slate-400">
                    <span className="font-medium text-slate-300">
                      Gaming &amp; Konsentrasi
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="text-emerald-400 font-medium">
                      Bebas pop-up chat &amp; layar redup mendadak
                    </span>
                  </div>
                  <h2 className="text-base font-semibold text-slate-100 flex items-center gap-2 mt-1">
                    <Gamepad2 className="w-4 h-4 text-amber-400" />
                    <span>
                      Mode Fokus Game &amp; Anti-Gangguan (DND, Heads-Up Off &amp; Brightness Lock)
                    </span>
                  </h2>
                  <p className="text-xs text-slate-400 mt-1 max-w-2xl leading-relaxed">
                    Matikan notifikasi mengambang (heads-up banner) yang menghalangi tombol layar, aktifkan Mode Jangan Ganggu (Prioritas), dan kunci kecerahan manual agar sensor cahaya tidak menurunkan layar tiba-tiba saat push rank.
                  </p>
                </div>

                <button
                  type="button"
                  disabled={!isUsbConnected || isExecuting}
                  onClick={() => onRefreshFocusReadabilityState()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg border border-slate-700 bg-[#0B0E15] text-slate-200 hover:border-amber-400/70 transition-colors disabled:opacity-45 cursor-pointer whitespace-nowrap self-start"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>Cek Status Aktif</span>
                </button>
              </div>

              {focusReadabilityState && (
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
                  <div className="p-3 rounded-lg border border-slate-800 bg-[#0B0E15]">
                    <div className="text-[11px] text-slate-400">
                      Notifikasi Mengambang (Heads-Up)
                    </div>
                    <div
                      className={`font-semibold mt-0.5 ${
                        focusReadabilityState.headsUpEnabled
                          ? 'text-slate-200'
                          : 'text-emerald-400'
                      }`}
                    >
                      {focusReadabilityState.headsUpEnabled
                        ? 'Aktif (Normal)'
                        : 'Dimatikan (Bebas Gangguan)'}
                    </div>
                  </div>
                  <div className="p-3 rounded-lg border border-slate-800 bg-[#0B0E15]">
                    <div className="text-[11px] text-slate-400">
                      Mode Jangan Ganggu (DND)
                    </div>
                    <div
                      className={`font-semibold mt-0.5 ${
                        focusReadabilityState.dndActive
                          ? 'text-amber-300'
                          : 'text-slate-200'
                      }`}
                    >
                      {focusReadabilityState.dndActive
                        ? 'Aktif (Prioritas/Senyap)'
                        : 'Nonaktif'}
                    </div>
                  </div>
                  <div className="p-3 rounded-lg border border-slate-800 bg-[#0B0E15]">
                    <div className="text-[11px] text-slate-400">
                      Kecerahan Otomatis
                    </div>
                    <div className="font-semibold text-slate-200 mt-0.5">
                      {focusReadabilityState.autoBrightness
                        ? 'Otomatis (Sensor Cahaya)'
                        : 'Terkunci Manual'}
                    </div>
                  </div>
                </div>
              )}

              <div className="flex flex-wrap items-center gap-2">
                {isUsbConnected && (
                  <>
                    <button
                      type="button"
                      disabled={isExecuting}
                      onClick={async () => {
                        await onRunCommands('Aktifkan Mode Fokus Game', [
                          'settings put global heads_up_notifications_enabled 0',
                          'cmd notification set_dnd priority',
                          'settings put system screen_brightness_mode 0',
                        ]);
                        onRefreshFocusReadabilityState();
                      }}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg bg-amber-400 text-slate-950 hover:bg-amber-300 transition-colors disabled:opacity-45 cursor-pointer whitespace-nowrap"
                    >
                      <BellOff className="w-3.5 h-3.5" />
                      <span>Aktifkan Mode Fokus Game</span>
                    </button>
                    <button
                      type="button"
                      disabled={isExecuting}
                      onClick={async () => {
                        await onRunCommands('Kembalikan Mode Notifikasi Normal', [
                          'settings put global heads_up_notifications_enabled 1',
                          'cmd notification set_dnd off',
                          'settings put system screen_brightness_mode 1',
                        ]);
                        onRefreshFocusReadabilityState();
                      }}
                      className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-slate-700 bg-[#0B0E15] text-slate-200 hover:border-slate-500 transition-colors disabled:opacity-45 cursor-pointer whitespace-nowrap"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>Kembalikan Normal</span>
                    </button>
                    <button
                      type="button"
                      disabled={isExecuting}
                      onClick={async () => {
                        await onRunCommands('Matikan Banner Heads-Up Saja', [
                          'settings put global heads_up_notifications_enabled 0',
                        ]);
                        onRefreshFocusReadabilityState();
                      }}
                      className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-slate-800 bg-[#0B0E15] text-slate-300 hover:border-amber-400/60 transition-colors disabled:opacity-45 cursor-pointer whitespace-nowrap"
                    >
                      <span>Heads-Up Off</span>
                    </button>
                    <button
                      type="button"
                      disabled={isExecuting}
                      onClick={async () => {
                        await onRunCommands('Aktifkan Banner Heads-Up Kembali', [
                          'settings put global heads_up_notifications_enabled 1',
                        ]);
                        onRefreshFocusReadabilityState();
                      }}
                      className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-slate-800 bg-[#0B0E15] text-slate-300 hover:border-slate-600 transition-colors disabled:opacity-45 cursor-pointer whitespace-nowrap"
                    >
                      <span>Heads-Up On</span>
                    </button>
                  </>
                )}

                <button
                  type="button"
                  onClick={() =>
                    handleCopyText(
                      'focus-game-mode',
                      [
                        'adb shell settings put global heads_up_notifications_enabled 0',
                        'adb shell cmd notification set_dnd priority',
                        'adb shell settings put system screen_brightness_mode 0',
                      ].join('\n')
                    )
                  }
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg bg-slate-100 text-slate-950 hover:bg-white transition-colors cursor-pointer whitespace-nowrap"
                >
                  {copiedId === 'focus-game-mode' ? (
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

            {/* Font Scale, Dark Mode & Per-App Locale */}
            <div className="border border-slate-800 bg-[#0D1018] rounded-xl p-5 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3 pb-3 border-b border-slate-800/80">
                <div>
                  <div className="flex flex-wrap items-center gap-x-2 text-xs text-slate-400">
                    <span className="font-medium text-slate-300">
                      Keterbacaan &amp; Bahasa
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="text-emerald-400 font-medium">
                      Atur skala huruf, tema gelap &amp; bahasa per-aplikasi
                    </span>
                  </div>
                  <h2 className="text-base font-semibold text-slate-100 flex items-center gap-2 mt-1">
                    <Type className="w-4 h-4 text-amber-400" />
                    <span>
                      Penyetel Ukuran Font, Mode Gelap &amp; Bahasa Per-Aplikasi
                    </span>
                  </h2>
                  <p className="text-xs text-slate-400 mt-1 max-w-2xl leading-relaxed">
                    Sesuaikan skala font sistem secara presisi, paksa Mode Gelap AMOLED di seluruh menu untuk hemat daya layar {deviceHeadline}, serta atur bahasa khusus per-aplikasi (Android 13+).
                  </p>
                </div>

                {focusReadabilityState && (
                  <div className="text-xs text-slate-300 tabular-nums shrink-0">
                    Font:{' '}
                    <span className="font-semibold text-amber-300">
                      {focusReadabilityState.fontScale.toFixed(2)}x
                    </span>{' '}
                    · Tema:{' '}
                    <span className="font-semibold text-slate-100">
                      {focusReadabilityState.darkMode === 'yes'
                        ? 'Gelap'
                        : focusReadabilityState.darkMode === 'no'
                        ? 'Terang'
                        : 'Otomatis'}
                    </span>
                  </div>
                )}
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                {/* Font Scale Presets */}
                <div className="p-3.5 rounded-lg border border-slate-800 bg-[#0B0E15] space-y-2.5">
                  <div className="text-xs font-semibold text-slate-200 flex items-center gap-1.5">
                    <Type className="w-3.5 h-3.5 text-amber-400" />
                    <span>Ukuran Font Sistem (font_scale)</span>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {[
                      { scale: '0.85', label: '0.85x Kecil' },
                      { scale: '1.0', label: '1.00x Standar' },
                      { scale: '1.15', label: '1.15x Besar' },
                      { scale: '1.30', label: '1.30x Ekstra' },
                    ].map((preset) => {
                      const active =
                        focusReadabilityState !== null &&
                        Math.abs(
                          focusReadabilityState.fontScale - Number(preset.scale)
                        ) < 0.03;
                      return (
                        <button
                          key={preset.scale}
                          type="button"
                          disabled={!isUsbConnected || isExecuting}
                          onClick={async () => {
                            await onRunCommands(
                              `Atur Ukuran Font ${preset.label}`,
                              [`settings put system font_scale ${preset.scale}`]
                            );
                            onRefreshFocusReadabilityState();
                          }}
                          className={`px-3 py-1.5 text-xs font-semibold rounded-lg border transition-colors cursor-pointer disabled:opacity-45 tabular-nums ${
                            active
                              ? 'border-amber-400 bg-amber-400 text-slate-950'
                              : 'border-slate-700 bg-[#12161F] text-slate-200 hover:border-amber-400/70'
                          }`}
                        >
                          {preset.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* System Dark Mode Controls */}
                <div className="p-3.5 rounded-lg border border-slate-800 bg-[#0B0E15] space-y-2.5">
                  <div className="text-xs font-semibold text-slate-200 flex items-center gap-1.5">
                    <Moon className="w-3.5 h-3.5 text-amber-400" />
                    <span>Tema Gelap AMOLED Sistem (uimode night)</span>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      disabled={!isUsbConnected || isExecuting}
                      onClick={async () => {
                        await onRunCommands('Aktifkan Mode Gelap Sistem', [
                          'cmd uimode night yes',
                        ]);
                        onRefreshFocusReadabilityState();
                      }}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg border transition-colors cursor-pointer disabled:opacity-45 ${
                        focusReadabilityState?.darkMode === 'yes'
                          ? 'border-amber-400 bg-amber-400 text-slate-950'
                          : 'border-slate-700 bg-[#12161F] text-slate-200 hover:border-amber-400/70'
                      }`}
                    >
                      <Moon className="w-3.5 h-3.5" />
                      <span>Mode Gelap</span>
                    </button>
                    <button
                      type="button"
                      disabled={!isUsbConnected || isExecuting}
                      onClick={async () => {
                        await onRunCommands('Aktifkan Mode Terang Sistem', [
                          'cmd uimode night no',
                        ]);
                        onRefreshFocusReadabilityState();
                      }}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg border transition-colors cursor-pointer disabled:opacity-45 ${
                        focusReadabilityState?.darkMode === 'no'
                          ? 'border-amber-400 bg-amber-400 text-slate-950'
                          : 'border-slate-700 bg-[#12161F] text-slate-200 hover:border-amber-400/70'
                      }`}
                    >
                      <Sun className="w-3.5 h-3.5" />
                      <span>Mode Terang</span>
                    </button>
                    <button
                      type="button"
                      disabled={!isUsbConnected || isExecuting}
                      onClick={async () => {
                        await onRunCommands('Atur Mode Gelap Otomatis', [
                          'cmd uimode night auto',
                        ]);
                        onRefreshFocusReadabilityState();
                      }}
                      className={`px-3 py-1.5 text-xs font-semibold rounded-lg border transition-colors cursor-pointer disabled:opacity-45 ${
                        focusReadabilityState?.darkMode === 'auto'
                          ? 'border-amber-400 bg-amber-400 text-slate-950'
                          : 'border-slate-700 bg-[#12161F] text-slate-200 hover:border-amber-400/70'
                      }`}
                    >
                      <span>Otomatis</span>
                    </button>
                  </div>
                </div>
              </div>

              {/* Per-App Language Override */}
              <div className="p-3.5 rounded-lg border border-slate-800 bg-[#0B0E15] space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                  <div className="text-xs font-semibold text-slate-200 flex items-center gap-1.5">
                    <Languages className="w-3.5 h-3.5 text-amber-400" />
                    <span>Bahasa Khusus Per-Aplikasi (Android 13 / HyperOS)</span>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {[
                      { label: 'WhatsApp', pkg: 'com.whatsapp' },
                      { label: 'Instagram', pkg: 'com.instagram.android' },
                      { label: 'YouTube', pkg: 'com.google.android.youtube' },
                      { label: 'TikTok', pkg: 'com.zhiliaoapp.musically' },
                      { label: 'Shopee', pkg: 'com.shopee.id' },
                    ].map((quick) => (
                      <button
                        key={quick.pkg}
                        type="button"
                        onClick={() => setLocalePkgInput(quick.pkg)}
                        className="px-2 py-0.5 text-[11px] font-medium rounded border border-slate-700 bg-[#12161F] text-slate-300 hover:border-amber-400/70 cursor-pointer"
                      >
                        {quick.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    type="text"
                    value={localePkgInput}
                    onChange={(e) => setLocalePkgInput(e.target.value)}
                    placeholder="Package ID aplikasi (misal: com.whatsapp)"
                    className="flex-1 px-3 py-2 text-xs font-mono bg-[#0D1018] border border-slate-800 rounded-lg text-slate-100 placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-amber-400"
                  />
                  <select
                    value={localeTagInput}
                    onChange={(e) => setLocaleTagInput(e.target.value)}
                    aria-label="Pilih Bahasa Aplikasi"
                    className="px-3 py-2 text-xs font-medium bg-[#0D1018] border border-slate-800 rounded-lg text-slate-100 focus:outline-none focus:ring-2 focus:ring-amber-400"
                  >
                    <option value="id-ID">Bahasa Indonesia (id-ID)</option>
                    <option value="en-US">English US (en-US)</option>
                    <option value="ja-JP">Nihongo (ja-JP)</option>
                    <option value="zh-CN">Mandarin (zh-CN)</option>
                    <option value="default">Ikuti Bahasa Sistem (Default)</option>
                  </select>
                  <button
                    type="button"
                    disabled={
                      !isUsbConnected ||
                      isExecuting ||
                      !isValidPackageId(localePkgInput)
                    }
                    onClick={() =>
                      onSetPerAppLocale(localePkgInput.trim(), localeTagInput)
                    }
                    className="inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg bg-amber-400 text-slate-950 hover:bg-amber-300 transition-colors disabled:opacity-45 cursor-pointer whitespace-nowrap"
                  >
                    <Languages className="w-3.5 h-3.5" />
                    <span>Terapkan Bahasa</span>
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

        {/* === SUB-TAB 2: BACKGROUND, WAKELOCK & STANDBY GUARD === */}
        {subTab === 'background' && (
          <BackgroundWakelockAuditPanel
            isUsbConnected={isUsbConnected}
            isExecuting={isExecuting}
            isCrossOemNonXiaomi={isCrossOemNonXiaomi}
            currentLevelPct={
              chargingSample?.level ??
              batteryDiagnostics?.level ??
              healthMetrics?.batteryLevel ??
              null
            }
            userPackages={userPackages}
            auditEntries={backgroundAuditEntries}
            bgSelected={bgSelected}
            onChangeBgSelected={setBgSelected}
            onConnectUsb={onConnectUsb}
            onScanAudit={() => onScanBackgroundAudit?.()}
            onRefreshMetrics={onRefreshMetrics}
            onRunCommands={onRunCommands}
            onRunCommandsWithResult={onRunCommandsWithResult}
          />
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
              <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-slate-200">
                <span>2. Pilih Aplikasi Target</span>
                <SelectionCounterBadge
                  count={permSelectedApps.length}
                  suffix="dipilih"
                  variant="pill"
                />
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
                  Klik &ldquo;Pindai Izin Spesial&rdquo; untuk membaca layanan sensitif aktif di sistem {deviceHeadline}.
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

            {/* Package Install Source & Sideload Guard */}
            <div className="border border-slate-800 bg-[#0D1018] rounded-xl p-5 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-3 border-b border-slate-800/80">
                <div>
                  <h3 className="text-sm font-semibold text-slate-100 flex items-center gap-2">
                    <ShieldCheck className="w-4 h-4 text-emerald-400" />
                    <span>
                      Audit Sumber Instalasi &amp; Sideload Asing (Package Installer Guard)
                    </span>
                  </h3>
                  <p className="text-xs text-slate-400 mt-0.5 max-w-2xl">
                    Mendeteksi apakah setiap aplikasi pengguna dipasang resmi dari Google Play Store, Xiaomi GetApps, atau melalui sideload file .APK manual dari luar toko resmi.
                  </p>
                </div>
                <button
                  type="button"
                  disabled={!isUsbConnected || isExecuting}
                  onClick={() => onScanInstallSources()}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg bg-amber-400 text-slate-950 hover:bg-amber-300 transition-colors disabled:opacity-45 cursor-pointer whitespace-nowrap self-start sm:self-auto"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>Pindai Sumber APK</span>
                </button>
              </div>

              {!isUsbConnected ? (
                <p className="text-xs text-slate-400">
                  Hubungkan USB untuk memeriksa asal sumber penginstal setiap aplikasi di HP.
                </p>
              ) : installSources === null ? (
                <p className="text-xs text-slate-400">
                  Klik &ldquo;Pindai Sumber APK&rdquo; untuk mengaudit seluruh aplikasi pihak ketiga dan menemukan aplikasi sideload manual.
                </p>
              ) : (
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center gap-2">
                    {[
                      {
                        id: 'all' as const,
                        label: `Semua (${installSources.length})`,
                      },
                      {
                        id: 'sideload' as const,
                        label: `Sideload / Manual (${installSources.filter((i) => i.sourceCategory === 'sideload').length})`,
                      },
                      {
                        id: 'getapps' as const,
                        label: `GetApps (${installSources.filter((i) => i.sourceCategory === 'getapps').length})`,
                      },
                      {
                        id: 'play_store' as const,
                        label: `Play Store (${installSources.filter((i) => i.sourceCategory === 'play_store').length})`,
                      },
                    ].map((tab) => (
                      <button
                        key={tab.id}
                        type="button"
                        onClick={() => setSourceFilter(tab.id)}
                        className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors cursor-pointer tabular-nums ${
                          sourceFilter === tab.id
                            ? 'bg-amber-400 text-slate-950'
                            : 'bg-[#0B0E15] border border-slate-800 text-slate-300 hover:border-slate-600'
                        }`}
                      >
                        {tab.label}
                      </button>
                    ))}
                  </div>

                  {(() => {
                    const filteredSources = installSources.filter((entry) =>
                      sourceFilter === 'all'
                        ? true
                        : entry.sourceCategory === sourceFilter
                    );
                    if (filteredSources.length === 0) {
                      return (
                        <p className="text-xs text-slate-400 py-2">
                          Tidak ada aplikasi pada kategori sumber instalasi ini.
                        </p>
                      );
                    }
                    return (
                      <div className="divide-y divide-slate-800/70 rounded-lg border border-slate-800 bg-[#0B0E15] px-3.5 max-h-80 overflow-y-auto">
                        {filteredSources.map((entry) => {
                          const catTone =
                            entry.sourceCategory === 'sideload'
                              ? 'text-red-400'
                              : entry.sourceCategory === 'getapps'
                              ? 'text-amber-300'
                              : entry.sourceCategory === 'play_store'
                              ? 'text-emerald-400'
                              : 'text-sky-400';
                          const queued = selectedIds.includes(entry.packageId);

                          return (
                            <div
                              key={entry.packageId}
                              className="py-2.5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2"
                            >
                              <div className="min-w-0">
                                <div className="flex flex-wrap items-center gap-x-2 text-xs">
                                  <span className={`font-semibold ${catTone}`}>
                                    {entry.installerLabel}
                                  </span>
                                  <span aria-hidden="true" className="text-slate-600">·</span>
                                  <span className="font-mono text-slate-100 truncate">
                                    {entry.packageId}
                                  </span>
                                </div>
                                <div className="text-[11px] font-mono text-slate-500 truncate mt-0.5">
                                  installer: {entry.installerPackage}
                                </div>
                              </div>
                              <div className="flex items-center gap-1.5 shrink-0">
                                <button
                                  type="button"
                                  disabled={isExecuting}
                                  onClick={() => {
                                    setInspectPkgInput(entry.packageId);
                                    onInspectAppOps(entry.packageId).then((ops) => {
                                      setInspectedPkgActive(entry.packageId);
                                      setInspectedOps(ops);
                                    });
                                  }}
                                  className="px-2.5 py-1 text-[11px] font-medium rounded border border-slate-700 bg-[#12161F] text-slate-200 hover:border-amber-400/70 cursor-pointer"
                                >
                                  Audit Izin
                                </button>
                                <button
                                  type="button"
                                  disabled={queued}
                                  onClick={() => onAddToQueue(entry.packageId)}
                                  className="px-2.5 py-1 text-[11px] font-semibold rounded border border-amber-400/40 bg-amber-400/10 text-amber-300 hover:bg-amber-400/20 disabled:opacity-45 cursor-pointer"
                                >
                                  {queued ? 'Di Antrean' : '+ Debloat'}
                                </button>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    );
                  })()}
                </div>
              )}
            </div>
          </div>
        )}

        {/* === SUB-TAB 4: DEVICE MONITOR, BATTERY DIAGNOSTICS, POWER & SCREENSHOT === */}
        {subTab === 'monitor' && (
          <DeviceMonitorPanel
            model={model}
            isUsbConnected={isUsbConnected}
            isExecuting={isExecuting}
            metrics={healthMetrics}
            batteryDiagnostics={batteryDiagnostics}
            ramProcesses={ramProcesses}
            thermalFps={thermalFps}
            thermalHistory={thermalHistory}
            foregroundActivity={foregroundActivity}
            idleDozeData={idleDozeData}
            hardwareInfo={hardwareInfo}
            selectedIds={selectedIds}
            screenshotUrl={screenshotUrl}
            onConnectUsb={onConnectUsb}
            onRefreshMetrics={onRefreshMetrics}
            onScanBatteryDiagnostics={onScanBatteryDiagnostics}
            onScanRamProcesses={onScanRamProcesses}
            onSampleThermalFps={onSampleThermalFps}
            onResetThermalHistory={onResetThermalHistory}
            onTriggerPhoneVibration={onTriggerPhoneVibration}
            onDetectForeground={onDetectForeground}
            onScanIdleDoze={onScanIdleDoze}
            onRemoveDozeWhitelist={onRemoveDozeWhitelist}
            onTriggerDeepDoze={onTriggerDeepDoze}
            onScanHardwareInfo={onScanHardwareInfo}
            onTestVibration={onTestVibration}
            onRunCommands={onRunCommands}
            onRunCommandsWithResult={onRunCommandsWithResult}
            isCrossOemNonXiaomi={isCrossOemNonXiaomi}
            onAddToQueue={onAddToQueue}
            onCaptureScreenshot={onCaptureScreenshot}
            onReboot={onReboot}
            isFloatingFpsOpen={isFloatingFpsOpen}
            isFloatingFpsPolling={isFloatingFpsPolling}
            targetFpsLimit={targetFpsLimit}
            floatingFpsSample={floatingFpsSample}
            floatingFpsHistory={floatingFpsHistory}
            onToggleFloatingFps={onToggleFloatingFps}
            onChangeTargetFpsLimit={onChangeTargetFpsLimit}
            onStartLiveSurfaceFps={onStartLiveSurfaceFps}
            onSampleSurfaceFpsOnce={onSampleSurfaceFpsOnce}
            onResetFpsHistory={onResetFpsHistory}
            onTogglePhoneRefreshOverlay={onTogglePhoneRefreshOverlay}
            chargingSample={chargingSample}
            chargingHistory={chargingHistory}
            onSampleCharging={onSampleCharging}
            onResetChargingHistory={onResetChargingHistory}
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
            emptyFolders={emptyFolders}
            lastCacheTrimResult={lastCacheTrimResult}
            onScanJunk={onScanJunk}
            onCleanJunkPaths={onCleanJunkPaths}
            onScanLargeFiles={onScanLargeFiles}
            onDownloadLargeFile={onDownloadLargeFile}
            onDeleteLargeFile={onDeleteLargeFile}
            onTrimAllCaches={onTrimAllCaches}
            onScanEmptyFolders={onScanEmptyFolders}
            onDeleteEmptyFolders={onDeleteEmptyFolders}
            onBatchInstallApks={onBatchInstallApks}
            onBatchInstallApkBundles={onBatchInstallApkBundles}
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
            quickDisplayState={quickDisplayState}
            onConnectUsb={onConnectUsb}
            onRunCommands={onRunCommands}
            onRunTerminalCommand={onRunTerminalCommand}
            onCaptureMirrorFrame={onCaptureMirrorFrame}
            onSendTouchTap={onSendTouchTap}
            onSendTouchSwipe={onSendTouchSwipe}
            onRecordScreenMp4={onRecordScreenMp4}
            onRefreshQuickDisplayState={onRefreshQuickDisplayState}
            onToggleDemoMode={onToggleDemoMode}
            onLaunchAppOrIntent={onLaunchAppOrIntent}
            isFloatingFpsOpen={isFloatingFpsOpen}
            onToggleFloatingFps={onToggleFloatingFps}
          />
        )}

        {/* === SUB-TAB 8: HIDDEN MIUI MENUS, WIRELESS ADB & SYSTEM FIXER === */}
        {subTab === 'diagnostics' && (
          <SystemFixerAndHiddenPanel
            isUsbConnected={isUsbConnected}
            isExecuting={isExecuting}
            wirelessAdbInfo={wirelessAdbInfo}
            pingOutput={pingOutput}
            deviceUsers={deviceUsers}
            defaultRoles={defaultRoles}
            userPackages={userPackages}
            onConnectUsb={onConnectUsb}
            onRunCommands={onRunCommands}
            onEnableWirelessAdb={onEnableWirelessAdb}
            onRunPingTest={onRunPingTest}
            onScanDeviceUsers={onScanDeviceUsers}
            onRemoveDualAppUserOrPackage={onRemoveDualAppUserOrPackage}
            onScanDefaultRoles={onScanDefaultRoles}
            onSetDefaultRole={onSetDefaultRole}
          />
        )}

        {/* === SUB-TAB 9: CUSTOM ROM ASSISTANT & TEMA GENERATOR STUDIO === */}
        {subTab === 'rom_theme' && (
          <CustomRomAndThemePanel
            isUsbConnected={isUsbConnected}
            isExecuting={isExecuting}
            romReadiness={romReadiness}
            monetState={monetState}
            onConnectUsb={onConnectUsb}
            onScanCustomRomReadiness={onScanCustomRomReadiness}
            onReboot={onReboot}
            onRefreshMonetState={onRefreshMonetState}
            onApplyMonetTheme={onApplyMonetTheme}
            onResetMonetTheme={onResetMonetTheme}
            onSetSystemNightMode={onSetSystemNightMode}
            onPushWallpaper={onPushWallpaper}
            onPushMtzTheme={onPushMtzTheme}
            onRunCommands={onRunCommands}
          />
        )}

        {/* === SUB-TAB 10: NETWORK, AUDIO, NAV & SHIZUKU === */}
        {subTab === 'utilities' && (
          <UtilitiesAndConnectivityPanel
            model={model}
            selectedIds={selectedIds}
            isUsbConnected={isUsbConnected}
            isExecuting={isExecuting}
            userPackages={userPackages}
            networkSignalInfo={networkSignalInfo}
            audioBluetoothState={audioBluetoothState}
            navLockState={navLockState}
            shizukuStatus={shizukuStatus}
            onConnectUsb={onConnectUsb}
            onScanNetworkSignal={onScanNetworkSignal}
            onResetWifi={onResetWifi}
            onRefreshAudioBluetooth={onRefreshAudioBluetooth}
            onSetStreamVolume={onSetStreamVolume}
            onToggleSoundFeedback={onToggleSoundFeedback}
            onRefreshNavLockState={onRefreshNavLockState}
            onSetNavigationMode={onSetNavigationMode}
            onSetLockOwnerInfo={onSetLockOwnerInfo}
            onRunCommands={onRunCommands}
            onScanShizukuStatus={onScanShizukuStatus}
            onStartShizuku={onStartShizuku}
          />
        )}

        {/* === SUB-TAB 11: CEK GARANSI RESMI, IMEI & DIAGNOSTIC HARDWARE === */}
        {subTab === 'warranty' && (
          <WarrantyImeiPanel
            deviceInfo={deviceInfo}
            isUsbConnected={isUsbConnected}
            isExecuting={isExecuting}
            warrantyInfo={warrantyInfo}
            sensors={deviceSensors}
            onConnectUsb={onConnectUsb}
            onScanWarrantyImei={onScanWarrantyImei}
            onOpenDialerImei={onOpenDialerImei}
            onScanSensors={() => onScanDeviceSensors?.()}
            onTestVibration={onTestVibration}
            onRunCommands={onRunCommands}
          />
        )}

        {/* === SUB-TAB: AUDIT SPYWARE & IZIN TERSEMBUNYI === */}
        {subTab === 'spyware' && (
          <SpywareAuditPanel
            isUsbConnected={isUsbConnected}
            isExecuting={isExecuting}
            entries={spywareAuditEntries}
            selectedIds={selectedIds}
            onConnectUsb={onConnectUsb}
            onScanSpywareAudit={() => onScanSpywareAudit?.()}
            onRunCommands={onRunCommands}
            onAddToQueue={onAddToQueue}
          />
        )}

        {/* === SUB-TAB: AKSELERASI ART & DEXOPT COMPILER STUDIO === */}
        {subTab === 'art_compiler' && (
          <ArtCompilerPanel
            model={model}
            isUsbConnected={isUsbConnected}
            isExecuting={isExecuting}
            userPackages={userPackages}
            artEntries={artEntries}
            onConnectUsb={onConnectUsb}
            onScanArtDexopt={() => onScanArtDexopt?.()}
            onRunCommands={onRunCommands}
          />
        )}
            </motion.div>
          </AnimatePresence>
        </div>
      </div>
    </div>
    </MotionConfig>
  );
};
