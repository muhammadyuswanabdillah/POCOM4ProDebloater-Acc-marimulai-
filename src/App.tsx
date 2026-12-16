import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, MotionConfig, motion } from 'motion/react';
import { Header, ActiveTab } from './components/Header';
import { PackageManager } from './components/PackageManager';
import { ExecutionSidebar, LogEntry } from './components/ExecutionSidebar';
import { BackupRestoreView } from './components/BackupRestoreView';
import { AdRemovalGuide, NetworkDnsStatus } from './components/AdRemovalGuide';
import { OptimSubTab, PerformanceTweaks } from './components/PerformanceTweaks';
import { CommandPaletteModal } from './components/CommandPaletteModal';
import { DeviceAuditReportModal } from './components/DeviceAuditReportModal';
import { AdbSetupGuide } from './components/AdbSetupGuide';
import { UpdateLogView } from './components/UpdateLogView';
import { SecurityPanel } from './components/SecurityPanel';
import { AppLockScreen } from './components/AppLockScreen';
import { OfflineIndicator } from './components/PWAInstallButton';
import {
  CustomFpsTarget,
  FloatingFpsOverlay,
} from './components/FloatingFpsOverlay';
import { APP_SNAPSHOTS_STORAGE_KEY } from './components/AppDiffTracker';
import { GAMING_SESSION_REPORTS_STORAGE_KEY } from './components/GamingSessionReportPanel';
import {
  SYSTEM_SNAPSHOTS_STORAGE_KEY,
  saveSystemSnapshotEntry,
} from './components/SystemSnapshotPanel';
import {
  UsbConnectionModalState,
  UsbConnectionStepsModal,
} from './components/UsbConnectionStepsModal';
import {
  DeviceHealthMetrics,
  RamProcessItem,
} from './components/DeviceMonitorPanel';
import { JunkFolderItem } from './components/JunkAndSideloaderPanel';
import {
  DeviceFileEntry,
  QUICK_MEDIA_FOLDERS,
} from './components/FileTransferPanel';
import {
  ProcessNotificationProvider,
  useProcessNotification,
  waitBriefUiBeat,
} from './components/ProcessNotificationContext';
import {
  AD_SETTINGS_CHECKLIST,
  ALL_CURATED_PACKAGES,
  COMMON_BACKGROUND_TARGETS,
  DeviceModel,
  doesPackageMatchModel,
  PocoPackage,
  PresetId,
  SAFETY_LABELS,
} from './data/pocoPackages';
import {
  SecurityLockConfig,
  clearSecurityLockConfig,
  escapeCsvCell,
  isValidPackageId,
  loadSecurityLockConfig,
  sanitizeLocalFilename,
  sanitizePackageIdList,
  validateTerminalShellCommand,
} from './utils/security';
import {
  ActionMode,
  buildShellCommand,
  downloadBinaryFile,
  downloadTextFile,
} from './utils/scriptGenerator';
import {
  AdbDeviceInfo,
  AppOpEntry,
  ArtDexoptEntry,
  AudioBluetoothState,
  BackgroundWakelockEntry,
  BatteryDiagnosticsData,
  ChargingTelemetrySample,
  ContactBackupResult,
  CustomRomReadinessInfo,
  DebloatSessionTelemetryPoint,
  DebloatTelemetryEventKind,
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
  WebAdbClient,
  isWebUsbSupported,
} from './utils/webAdb';
import {
  ThermalPulseSettings,
  clampThermalThresholdC,
  loadThermalPulseSettings,
  saveThermalPulseSettings,
} from './utils/thermalAlertSettings';
import {
  ApkBackupFile,
  ApkBackupRecord,
  AppDataBackupRecord,
  clearAllApkBackups,
  clearAllAppDataBackups,
  deleteApkBackup,
  deleteAppDataBackup,
  formatBytes,
  listApkBackups,
  listAppDataBackups,
  saveApkBackup,
  saveAppDataBackup,
} from './utils/apkBackupDb';
import { loadShizukuAutoBridge } from './components/UtilitiesAndConnectivityPanel';
import { ParsedApkBundleItem } from './utils/splitApkParser';
import {
  CloudProfileRecord,
  savePerAppDisplayRules,
} from './utils/cloudProfileSync';
import { CHARGE_LIMIT_80_STORAGE_KEY } from './components/ChargeLimit80Control';

const STORAGE_KEYS = {
  model: 'poco_debloat_model_v1',
  selected: 'poco_debloat_selected_v1',
  customPackages: 'poco_debloat_custom_v1',
  adChecklist: 'poco_debloat_ad_steps_v1',
  autoBackup: 'poco_debloat_autobackup_v1',
  thermalHistory30m: 'poco_thermal_history_30m_v1',
  chargingHistory30m: 'poco_charging_history_30m_v1',
  debloatRamSoc30m: 'poco_debloat_ram_soc_history_v1',
  savedThemes: 'poco_saved_custom_themes_v1',
};

const THERMAL_RETENTION_MS = 30 * 60 * 1000;
const MAX_THERMAL_HISTORY_SAMPLES = 960;

function pruneThermalHistory30m(
  items: ThermalFpsSnapshot[],
  nowMs = Date.now()
): ThermalFpsSnapshot[] {
  const cutoffMs = nowMs - THERMAL_RETENTION_MS;
  return items
    .filter(
      (item) =>
        typeof item.capturedAtMs !== 'number' || item.capturedAtMs >= cutoffMs
    )
    .slice(-MAX_THERMAL_HISTORY_SAMPLES);
}

function loadSavedThermalHistory30m(): ThermalFpsSnapshot[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.thermalHistory30m);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const valid = parsed.filter(
      (item): item is ThermalFpsSnapshot =>
        Boolean(item) &&
        typeof item === 'object' &&
        typeof item.timestamp === 'string'
    );
    return pruneThermalHistory30m(valid);
  } catch {
    return [];
  }
}

function pruneChargingHistory30m(
  items: ChargingTelemetrySample[],
  nowMs = Date.now()
): ChargingTelemetrySample[] {
  const cutoffMs = nowMs - THERMAL_RETENTION_MS;
  return items
    .filter(
      (item) =>
        typeof item.capturedAtMs !== 'number' || item.capturedAtMs >= cutoffMs
    )
    .slice(-MAX_THERMAL_HISTORY_SAMPLES);
}

function loadSavedChargingHistory30m(): ChargingTelemetrySample[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.chargingHistory30m);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const valid = parsed.filter(
      (item): item is ChargingTelemetrySample =>
        Boolean(item) &&
        typeof item === 'object' &&
        typeof item.timestamp === 'string'
    );
    return pruneChargingHistory30m(valid);
  } catch {
    return [];
  }
}

function pruneDebloatTelemetry30m(
  items: DebloatSessionTelemetryPoint[],
  nowMs = Date.now()
): DebloatSessionTelemetryPoint[] {
  const cutoffMs = nowMs - THERMAL_RETENTION_MS;
  return items
    .filter(
      (item) =>
        typeof item.capturedAtMs !== 'number' || item.capturedAtMs >= cutoffMs
    )
    .slice(-MAX_THERMAL_HISTORY_SAMPLES);
}

function loadSavedDebloatTelemetry30m(): DebloatSessionTelemetryPoint[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.debloatRamSoc30m);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const valid = parsed.filter(
      (item): item is DebloatSessionTelemetryPoint =>
        Boolean(item) &&
        typeof item === 'object' &&
        typeof item.id === 'string' &&
        typeof item.timestamp === 'string' &&
        typeof item.capturedAtMs === 'number'
    );
    return pruneDebloatTelemetry30m(valid);
  } catch {
    return [];
  }
}

function getPresetIds(preset: PresetId, model: DeviceModel): string[] {
  return ALL_CURATED_PACKAGES.filter(
    (pkg) =>
      doesPackageMatchModel(pkg, model) &&
      pkg.safety !== 'critical' &&
      (preset !== 'gaming-background' || pkg.safety === 'safe') &&
      pkg.presets.includes(preset)
  ).map((pkg) => pkg.id);
}

function nowTimeLabel(): string {
  const d = new Date();
  return d.toLocaleTimeString('id-ID', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}

const MAIN_TAB_ORDER: ActiveTab[] = [
  'packages',
  'backup',
  'ads',
  'performance',
  'security',
  'guide',
  'changelog',
];

const MAIN_TAB_VARIANTS = {
  enter: (dir: number) => ({
    opacity: 0,
    x: dir === 0 ? 0 : dir > 0 ? 18 : -18,
    y: 3,
    scale: 0.994,
  }),
  center: {
    opacity: 1,
    x: 0,
    y: 0,
    scale: 1,
    transition: {
      duration: 0.22,
      ease: [0.16, 1, 0.3, 1] as const,
    },
  },
  exit: (dir: number) => ({
    opacity: 0,
    x: dir === 0 ? 0 : dir > 0 ? -14 : 14,
    y: -2,
    scale: 0.996,
    transition: {
      duration: 0.14,
      ease: [0.4, 0, 1, 1] as const,
    },
  }),
};

function AppContent() {
  const {
    startProcess,
    progressProcess,
    finishProcess,
    notifyQuickProcess,
    confirmAction,
  } = useProcessNotification();
  const [activeTab, setActiveTabState] = useState<ActiveTab>('packages');
  const [tabDirection, setTabDirection] = useState<number>(1);

  const setActiveTab = useCallback(
    (nextTab: ActiveTab) => {
      setActiveTabState((prev) => {
        if (prev === nextTab) return prev;
        const prevIdx = MAIN_TAB_ORDER.indexOf(prev);
        const nextIdx = MAIN_TAB_ORDER.indexOf(nextTab);
        setTabDirection(nextIdx >= prevIdx ? 1 : -1);
        return nextTab;
      });
    },
    []
  );
  const [isCommandPaletteOpen, setIsCommandPaletteOpen] = useState(false);
  const [isAuditReportOpen, setIsAuditReportOpen] = useState(false);
  const [activeQuickMode, setActiveQuickMode] = useState<
    'gaming' | 'daily_eco' | null
  >(null);
  const [requestedOptimSubTab, setRequestedOptimSubTab] = useState<{
    tab: OptimSubTab;
    nonce: number;
  } | null>(null);
  const [requestedPackageSearch, setRequestedPackageSearch] = useState<{
    query: string;
    nonce: number;
  } | null>(null);

  const [model, setModel] = useState<DeviceModel>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEYS.model);
      if (saved === '4g' || saved === '5g' || saved === 'universal') {
        return saved;
      }
    } catch {
      // Ignore storage errors
    }
    return 'universal';
  });

  const [customPackages, setCustomPackages] = useState<PocoPackage[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEYS.customPackages);
      if (saved) return JSON.parse(saved) as PocoPackage[];
    } catch {
      // Ignore storage errors
    }
    return [];
  });

  const [selectedIds, setSelectedIds] = useState<string[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEYS.selected);
      if (saved) return JSON.parse(saved) as string[];
    } catch {
      // Ignore storage errors
    }
    try {
      const savedModel = localStorage.getItem(STORAGE_KEYS.model);
      if (savedModel === '4g' || savedModel === '5g' || savedModel === 'universal') {
        return getPresetIds('recommended', savedModel);
      }
    } catch {
      // Ignore storage errors
    }
    return getPresetIds('recommended', 'universal');
  });

  const [completedAdSteps, setCompletedAdSteps] = useState<string[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEYS.adChecklist);
      if (saved) return JSON.parse(saved) as string[];
    } catch {
      // Ignore storage errors
    }
    return [];
  });

  const [autoBackupBeforeUninstall, setAutoBackupBeforeUninstall] = useState<boolean>(
    () => {
      try {
        const saved = localStorage.getItem(STORAGE_KEYS.autoBackup);
        if (saved !== null) return saved === 'true';
      } catch {
        // Ignore
      }
      return true;
    }
  );

  const [mode, setMode] = useState<ActionMode>('uninstall');

  // Local IndexedDB APK & App Data backups
  const [apkBackups, setApkBackups] = useState<ApkBackupRecord[]>([]);
  const [dataBackups, setDataBackups] = useState<AppDataBackupRecord[]>([]);
  const [isLoadingBackups, setIsLoadingBackups] = useState(true);
  const [backupProgressText, setBackupProgressText] = useState<string | null>(
    null
  );

  // WebUSB ADB states
  const adbRef = useRef<WebAdbClient | null>(null);
  const [isUsbConnected, setIsUsbConnected] = useState(false);
  const [isConnecting, setIsConnecting] = useState(false);
  const [isExecuting, setIsExecuting] = useState(false);
  const [deviceInfo, setDeviceInfo] = useState<AdbDeviceInfo | null>(null);
  const [usbError, setUsbError] = useState<string | null>(null);
  const [installedPackages, setInstalledPackages] = useState<Set<string> | null>(
    null
  );
  const [userPackages, setUserPackages] = useState<Set<string> | null>(null);
  const [systemPackages, setSystemPackages] = useState<Set<string> | null>(null);
  const [displayDensity, setDisplayDensity] = useState<{
    physical: number | null;
    override: number | null;
  } | null>(null);
  const [displaySize, setDisplaySize] = useState<{
    physical: string | null;
    override: string | null;
  } | null>(null);
  const [healthMetrics, setHealthMetrics] =
    useState<DeviceHealthMetrics | null>(null);
  const [batteryDiagnostics, setBatteryDiagnostics] =
    useState<BatteryDiagnosticsData | null>(null);
  const [ramProcesses, setRamProcesses] = useState<RamProcessItem[] | null>(
    null
  );
  const [logcatEntries, setLogcatEntries] = useState<LogcatEntry[] | null>(
    null
  );
  const [networkDnsStatus, setNetworkDnsStatus] =
    useState<NetworkDnsStatus | null>(null);
  const [screenshotUrl, setScreenshotUrl] = useState<string | null>(null);
  const [junkItems, setJunkItems] = useState<JunkFolderItem[] | null>(null);
  const [currentSdcardPath, setCurrentSdcardPath] = useState<string>('/sdcard');
  const [sdCardEntries, setSdCardEntries] = useState<DeviceFileEntry[] | null>(
    null
  );
  const [quickFolderSizes, setQuickFolderSizes] = useState<Record<
    string,
    number
  > | null>(null);
  const [wirelessAdbInfo, setWirelessAdbInfo] = useState<{
    port: number;
    wifiIp: string | null;
    message: string;
  } | null>(null);
  const [pingOutput, setPingOutput] = useState<string | null>(null);
  const [thermalFps, setThermalFps] = useState<ThermalFpsSnapshot | null>(null);
  const [thermalHistory, setThermalHistory] = useState<ThermalFpsSnapshot[]>(
    () => loadSavedThermalHistory30m()
  );

  useEffect(() => {
    try {
      if (thermalHistory.length === 0) {
        localStorage.removeItem(STORAGE_KEYS.thermalHistory30m);
      } else {
        const compact = pruneThermalHistory30m(thermalHistory).map((item) => ({
          ...item,
          thermalZones: (item.thermalZones || []).slice(0, 4),
        }));
        localStorage.setItem(
          STORAGE_KEYS.thermalHistory30m,
          JSON.stringify(compact)
        );
      }
    } catch {
      // Ignore storage quota errors
    }
  }, [thermalHistory]);

  const [chargingSample, setChargingSample] =
    useState<ChargingTelemetrySample | null>(null);
  const [chargingHistory, setChargingHistory] = useState<
    ChargingTelemetrySample[]
  >(() => loadSavedChargingHistory30m());

  useEffect(() => {
    try {
      if (chargingHistory.length === 0) {
        localStorage.removeItem(STORAGE_KEYS.chargingHistory30m);
      } else {
        localStorage.setItem(
          STORAGE_KEYS.chargingHistory30m,
          JSON.stringify(pruneChargingHistory30m(chargingHistory))
        );
      }
    } catch {
      // Ignore storage quota errors
    }
  }, [chargingHistory]);

  const [debloatTelemetryHistory, setDebloatTelemetryHistory] = useState<
    DebloatSessionTelemetryPoint[]
  >(() => loadSavedDebloatTelemetry30m());

  useEffect(() => {
    try {
      if (debloatTelemetryHistory.length === 0) {
        localStorage.removeItem(STORAGE_KEYS.debloatRamSoc30m);
      } else {
        localStorage.setItem(
          STORAGE_KEYS.debloatRamSoc30m,
          JSON.stringify(pruneDebloatTelemetry30m(debloatTelemetryHistory))
        );
      }
    } catch {
      // Ignore storage quota errors
    }
  }, [debloatTelemetryHistory]);

  const recordDebloatTelemetryPoint = useCallback(
    async (
      client: WebAdbClient,
      meta?: {
        eventKind?: DebloatTelemetryEventKind;
        eventLabel?: string;
        packagesAffected?: number;
      }
    ): Promise<DebloatSessionTelemetryPoint | null> => {
      try {
        const snap = await client.getThermalAndFpsTelemetry();
        const nowMs = snap.capturedAtMs ?? Date.now();
        const point: DebloatSessionTelemetryPoint = {
          id: `${nowMs}-${Math.random().toString(36).slice(2, 7)}`,
          timestamp: snap.timestamp,
          capturedAtMs: nowMs,
          memTotalMb: snap.memTotalMb ?? null,
          memAvailableMb: snap.memAvailableMb ?? null,
          memUsedMb: snap.memUsedMb ?? null,
          memUsedPct: snap.memUsedPct ?? null,
          socTempC: snap.socTempC ?? null,
          batteryTempC: snap.batteryTempC ?? null,
          cpuBigMhz: snap.cpuBigMhz ?? null,
          eventKind: meta?.eventKind ?? 'sample',
          eventLabel: meta?.eventLabel,
          packagesAffected: meta?.packagesAffected,
        };
        setDebloatTelemetryHistory((prev) =>
          pruneDebloatTelemetry30m([...prev, point], nowMs)
        );
        return point;
      } catch {
        return null;
      }
    },
    []
  );
  const [foregroundActivity, setForegroundActivity] =
    useState<ForegroundActivityInfo | null>(null);
  const [largeFiles, setLargeFiles] = useState<LargeSdcardFile[] | null>(null);
  const [specialAccessEntries, setSpecialAccessEntries] = useState<
    SpecialAccessEntry[] | null
  >(null);
  const [installSources, setInstallSources] = useState<
    PackageInstallSourceInfo[] | null
  >(null);
  const [deviceUsers, setDeviceUsers] = useState<DeviceUserProfile[] | null>(
    null
  );
  const [defaultRoles, setDefaultRoles] = useState<DefaultRoleInfo[] | null>(
    null
  );
  const [quickDisplayState, setQuickDisplayState] =
    useState<QuickDisplayDemoState | null>(null);
  const [idleDozeData, setIdleDozeData] = useState<IdleDozeAuditData | null>(
    null
  );
  const [hardwareInfo, setHardwareInfo] = useState<HardwareDeepInfo | null>(
    null
  );
  const [emptyFolders, setEmptyFolders] = useState<string[] | null>(null);
  const [lastCacheTrimResult, setLastCacheTrimResult] = useState<string | null>(
    null
  );
  const [focusReadabilityState, setFocusReadabilityState] =
    useState<FocusReadabilityState | null>(null);
  const [romReadiness, setRomReadiness] =
    useState<CustomRomReadinessInfo | null>(null);
  const [monetState, setMonetState] = useState<MonetThemeState | null>(null);
  const [networkSignalInfo, setNetworkSignalInfo] =
    useState<NetworkSignalUsageInfo | null>(null);
  const [contactBackup, setContactBackup] =
    useState<ContactBackupResult | null>(null);
  const [audioBluetoothState, setAudioBluetoothState] =
    useState<AudioBluetoothState | null>(null);
  const [navLockState, setNavLockState] =
    useState<NavAndLockScreenState | null>(null);
  const [shizukuStatus, setShizukuStatus] =
    useState<ShizukuStatusInfo | null>(null);
  const [warrantyInfo, setWarrantyInfo] = useState<WarrantyImeiInfo | null>(
    null
  );
  const [artEntries, setArtEntries] = useState<ArtDexoptEntry[] | null>(null);
  const [backgroundAuditEntries, setBackgroundAuditEntries] = useState<
    BackgroundWakelockEntry[] | null
  >(null);
  const [gameOverlayStates, setGameOverlayStates] = useState<
    GameOverlayStateEntry[] | null
  >(null);
  const [deviceSensors, setDeviceSensors] = useState<
    DeviceSensorEntry[] | null
  >(null);
  const [spywareAuditEntries, setSpywareAuditEntries] = useState<
    SpywareRiskEntry[] | null
  >(null);
  const [isFloatingFpsOpen, setIsFloatingFpsOpen] = useState(false);
  const [isFloatingFpsPolling, setIsFloatingFpsPolling] = useState(false);
  const [floatingFpsIntervalMs, setFloatingFpsIntervalMs] = useState(1500);
  const [targetFpsLimit, setTargetFpsLimit] = useState<CustomFpsTarget>('auto');
  const [floatingFpsSample, setFloatingFpsSample] =
    useState<SurfaceFlingerFloatingSample | null>(null);
  const [floatingFpsHistory, setFloatingFpsHistory] = useState<
    SurfaceFlingerFloatingSample[]
  >([]);
  const fpsPollingInFlightRef = useRef(false);
  const [recordedVideoUrl, setRecordedVideoUrl] = useState<string | null>(null);
  const [logs, setLogs] = useState<LogEntry[]>([]);
  const [securityConfig, setSecurityConfig] = useState<SecurityLockConfig>(() =>
    loadSecurityLockConfig()
  );
  const [isAppLocked, setIsAppLocked] = useState<boolean>(
    () => loadSecurityLockConfig().enabled
  );
  const [usbModalState, setUsbModalState] = useState<UsbConnectionModalState>({
    open: false,
    phase: 'prompt',
    activeStep: 'pick',
    statusDetail: 'Siap menghubungkan semua HP Android lewat WebUSB ADB.',
    errorMessage: null,
  });

  const reloadBackups = useCallback(async () => {
    try {
      const [apks, dataList] = await Promise.all([
        listApkBackups(),
        listAppDataBackups(),
      ]);
      setApkBackups(apks);
      setDataBackups(dataList);
    } catch {
      // IndexedDB unavailable
    } finally {
      setIsLoadingBackups(false);
    }
  }, []);

  useEffect(() => {
    reloadBackups();
  }, [reloadBackups]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.model, model);
    } catch {
      // Ignore
    }
  }, [model]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.selected, JSON.stringify(selectedIds));
    } catch {
      // Ignore
    }
  }, [selectedIds]);

  useEffect(() => {
    try {
      localStorage.setItem(
        STORAGE_KEYS.customPackages,
        JSON.stringify(customPackages)
      );
    } catch {
      // Ignore
    }
  }, [customPackages]);

  useEffect(() => {
    try {
      localStorage.setItem(
        STORAGE_KEYS.adChecklist,
        JSON.stringify(completedAdSteps)
      );
    } catch {
      // Ignore
    }
  }, [completedAdSteps]);

  useEffect(() => {
    try {
      localStorage.setItem(
        STORAGE_KEYS.autoBackup,
        String(autoBackupBeforeUninstall)
      );
    } catch {
      // Ignore
    }
  }, [autoBackupBeforeUninstall]);

  // Idle auto-lock monitor when PIN Lock is enabled
  useEffect(() => {
    if (
      !securityConfig.enabled ||
      isAppLocked ||
      securityConfig.autoLockMinutes <= 0
    ) {
      return;
    }
    const timeoutMs = securityConfig.autoLockMinutes * 60 * 1000;
    let timerId = window.setTimeout(() => setIsAppLocked(true), timeoutMs);

    const resetTimer = () => {
      window.clearTimeout(timerId);
      timerId = window.setTimeout(() => setIsAppLocked(true), timeoutMs);
    };

    const events: Array<keyof WindowEventMap> = [
      'pointerdown',
      'keydown',
      'mousemove',
      'scroll',
    ];
    events.forEach((ev) =>
      window.addEventListener(ev, resetTimer, { passive: true })
    );
    return () => {
      window.clearTimeout(timerId);
      events.forEach((ev) => window.removeEventListener(ev, resetTimer));
    };
  }, [
    securityConfig.enabled,
    securityConfig.autoLockMinutes,
    isAppLocked,
  ]);

  // Global Ctrl+K / Cmd+K quick search palette shortcut (disabled while app lock is active)
  useEffect(() => {
    const handleGlobalKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        if (securityConfig.enabled && isAppLocked) return;
        setIsCommandPaletteOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', handleGlobalKeyDown);
    return () => window.removeEventListener('keydown', handleGlobalKeyDown);
  }, [securityConfig.enabled, isAppLocked]);

  // Listen to WebUSB hardware plug-in / plug-out events for paired devices
  useEffect(() => {
    const navUsb = (
      navigator as unknown as {
        usb?: {
          addEventListener?: (type: string, cb: () => void) => void;
          removeEventListener?: (type: string, cb: () => void) => void;
        };
      }
    ).usb;
    if (!navUsb?.addEventListener || !navUsb?.removeEventListener) return;

    const handleHardwareConnect = () => {
      if (isAppLocked || isConnecting || isUsbConnected) return;
      setUsbModalState({
        open: true,
        phase: 'prompt',
        activeStep: 'pick',
        statusDetail:
          'Kabel USB perangkat Android terdeteksi. Ikuti langkah berikut untuk menghubungkan WebUSB ADB.',
        errorMessage: null,
      });
    };

    const handleHardwareDisconnect = () => {
      if (adbRef.current) {
        adbRef.current.disconnect().catch(() => undefined);
        adbRef.current = null;
      }
      if (isUsbConnected) {
        resetDeviceSessionStates();
        setUsbModalState({
          open: false,
          phase: 'prompt',
          activeStep: 'pick',
          statusDetail: 'Kabel USB terlepas dari perangkat.',
          errorMessage: null,
        });
      }
    };

    navUsb.addEventListener('connect', handleHardwareConnect);
    navUsb.addEventListener('disconnect', handleHardwareDisconnect);
    return () => {
      navUsb.removeEventListener?.('connect', handleHardwareConnect);
      navUsb.removeEventListener?.('disconnect', handleHardwareDisconnect);
    };
  }, [isAppLocked, isConnecting, isUsbConnected]);

  const allPackages = useMemo(
    () => [...ALL_CURATED_PACKAGES, ...customPackages],
    [customPackages]
  );

  const backedUpIds = useMemo(
    () => new Set(apkBackups.map((b) => b.packageId)),
    [apkBackups]
  );

  const estimatedRamMb = useMemo(() => {
    const selectedSet = new Set(selectedIds);
    return allPackages.reduce((sum, pkg) => {
      if (selectedSet.has(pkg.id)) return sum + pkg.ramImpactMb;
      return sum;
    }, 0);
  }, [allPackages, selectedIds]);

  const appendLog = (
    command: string,
    output: string,
    status: LogEntry['status']
  ) => {
    setLogs((prev) => [
      {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        time: nowTimeLabel(),
        command,
        output,
        status,
      },
      ...prev,
    ]);
  };

  const scanInstalledPackages = async (client: WebAdbClient) => {
    const detailed = await client.listInstalledPackagesDetailed();
    setInstalledPackages(detailed.all);
    setUserPackages(detailed.user);
    setSystemPackages(detailed.system);
    appendLog(
      'pm list packages',
      `Terdeteksi ${detailed.all.size} paket (${detailed.user.size} aplikasi pengguna, ${detailed.system.size} sistem).`,
      'info'
    );
  };

  const refreshDisplayDensity = async (client: WebAdbClient) => {
    try {
      const density = await client.getDisplayDensity();
      setDisplayDensity(density);
    } catch {
      // Ignore density read failure
    }
  };

  const refreshDisplaySize = async (client: WebAdbClient) => {
    try {
      const sz = await client.getDisplaySize();
      setDisplaySize(sz);
    } catch {
      // Ignore display size read failure
    }
  };

  const refreshHealthMetrics = async (client: WebAdbClient) => {
    try {
      const metrics = await client.getDeviceHealthMetrics();
      setHealthMetrics(metrics);
    } catch {
      // Ignore health read failure
    }
  };

  const resetDeviceSessionStates = () => {
    setIsUsbConnected(false);
    setDeviceInfo(null);
    setInstalledPackages(null);
    setUserPackages(null);
    setSystemPackages(null);
    setDisplayDensity(null);
    setDisplaySize(null);
    setHealthMetrics(null);
    setBatteryDiagnostics(null);
    setRamProcesses(null);
    setLogcatEntries(null);
    setNetworkDnsStatus(null);
    setJunkItems(null);
    setCurrentSdcardPath('/sdcard');
    setSdCardEntries(null);
    setQuickFolderSizes(null);
    setWirelessAdbInfo(null);
    setPingOutput(null);
    setThermalFps(null);
    setThermalHistory([]);
    setChargingSample(null);
    setChargingHistory([]);
    setForegroundActivity(null);
    setLargeFiles(null);
    setSpecialAccessEntries(null);
    setInstallSources(null);
    setDeviceUsers(null);
    setDefaultRoles(null);
    setQuickDisplayState(null);
    setIdleDozeData(null);
    setHardwareInfo(null);
    setEmptyFolders(null);
    setLastCacheTrimResult(null);
    setFocusReadabilityState(null);
    setRomReadiness(null);
    setMonetState(null);
    setNetworkSignalInfo(null);
    setContactBackup(null);
    setAudioBluetoothState(null);
    setNavLockState(null);
    setShizukuStatus(null);
    setWarrantyInfo(null);
    setArtEntries(null);
    setBackgroundAuditEntries(null);
    setGameOverlayStates(null);
    setDeviceSensors(null);
    setSpywareAuditEntries(null);
    setIsFloatingFpsPolling(false);
    setIsFloatingFpsOpen(false);
    setFloatingFpsSample(null);
    setFloatingFpsHistory([]);
    fpsPollingInFlightRef.current = false;
    setScreenshotUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return null;
    });
    setRecordedVideoUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return null;
    });
  };

  const handleManualRescanPackages = async () => {
    const client = adbRef.current;
    if (!client || !client.isConnected()) return;
    const confirmed = await confirmAction({
      title: 'Pindai Ulang Paket HP?',
      message:
        'Aplikasi akan membaca ulang daftar seluruh paket aplikasi pengguna dan sistem dari perangkat Android Anda melalui ADB.',
      confirmLabel: 'Ya, Pindai Ulang',
    });
    if (!confirmed) return;
    const nId = startProcess(
      'Pemindaian Paket Aplikasi',
      'Menyiapkan pembacaan daftar paket di perangkat...'
    );
    setIsExecuting(true);
    try {
      await waitBriefUiBeat();
      progressProcess(nId, 'Membaca aplikasi pengguna & sistem via ADB...', 45);
      const detailed = await client.listInstalledPackagesDetailed();
      setInstalledPackages(detailed.all);
      setUserPackages(detailed.user);
      setSystemPackages(detailed.system);
      const msg = `Terdeteksi ${detailed.all.size} paket (${detailed.user.size} pengguna, ${detailed.system.size} sistem).`;
      appendLog('pm list packages', msg, 'info');
      finishProcess(nId, 'success', msg);
    } catch (err) {
      finishProcess(
        nId,
        'error',
        err instanceof Error ? err.message : 'Gagal memindai paket perangkat.'
      );
    } finally {
      setIsExecuting(false);
    }
  };

  const handleToggleUsb = async () => {
    if (isUsbConnected && adbRef.current) {
      const confirmed = await confirmAction({
        title: 'Putuskan Koneksi USB?',
        message:
          'Sesi WebUSB ADB dengan perangkat Android Anda akan ditutup. Anda perlu menghubungkan ulang untuk menjalankan aksi langsung.',
        confirmLabel: 'Putuskan Koneksi',
      });
      if (!confirmed) return;
      const nId = startProcess(
        'Memutus Koneksi USB',
        'Menutup sesi WebUSB ADB dengan perangkat...'
      );
      await waitBriefUiBeat(110);
      progressProcess(nId, 'Melepaskan antarmuka USB...', 60);
      await adbRef.current.disconnect();
      adbRef.current = null;
      resetDeviceSessionStates();
      setUsbError(null);
      finishProcess(nId, 'success', 'Koneksi USB berhasil diputuskan.');
      return;
    }

    if (!isWebUsbSupported()) {
      const msg =
        'Browser ini tidak mendukung WebUSB. Buka aplikasi di Google Chrome / Microsoft Edge pada tab langsung, atau unduh Skrip Windows (.bat) / Mac-Linux (.sh) di Panel Eksekusi.';
      setUsbError(msg);
      const nId = startProcess('Koneksi WebUSB', 'Memeriksa dukungan browser...');
      finishProcess(nId, 'error', msg);
      return;
    }

    setUsbError(null);
    setIsConnecting(true);
    setUsbModalState({
      open: true,
      phase: 'connecting',
      activeStep: 'pick',
      statusDetail: 'Menunggu Anda memilih perangkat Android di jendela browser...',
      errorMessage: null,
    });
    const nId = startProcess(
      'Menghubungkan Perangkat Android (WebUSB)',
      'Menunggu Anda memilih perangkat di jendela browser...'
    );
    const client = new WebAdbClient();

    try {
      const info = await client.connect((statusMsg) => {
        appendLog('WebUSB ADB', statusMsg, 'info');
        progressProcess(nId, statusMsg, 40);
        const lower = statusMsg.toLowerCase();
        if (lower.includes('handshake') || lower.includes('persetujuan')) {
          setUsbModalState({
            open: true,
            phase: 'connecting',
            activeStep: 'auth',
            statusDetail: statusMsg,
            errorMessage: null,
          });
        } else if (lower.includes('informasi')) {
          setUsbModalState({
            open: true,
            phase: 'connecting',
            activeStep: 'scan',
            statusDetail: statusMsg,
            errorMessage: null,
          });
        } else {
          setUsbModalState((prev) => ({
            ...prev,
            open: true,
            phase: 'connecting',
            statusDetail: statusMsg,
          }));
        }
      });
      adbRef.current = client;
      setDeviceInfo(info);
      setIsUsbConnected(true);

      const codename = info.deviceCodename.toLowerCase();
      if (codename.includes('evergreen')) {
        setModel('5g');
      } else if (codename.includes('fleur') || codename.includes('miel')) {
        setModel('4g');
      } else {
        setModel('universal');
      }

      setUsbModalState({
        open: true,
        phase: 'connecting',
        activeStep: 'scan',
        statusDetail: 'Memindai daftar aplikasi, resolusi layar, dan sensor baterai HP...',
        errorMessage: null,
      });
      progressProcess(nId, 'Memindai daftar aplikasi & sensor HP...', 75);
      await scanInstalledPackages(client);
      await refreshDisplayDensity(client);
      await refreshDisplaySize(client);
      await refreshHealthMetrics(client);
      try {
        const rootEntries = await client.listSdcardDirectory('/sdcard');
        setCurrentSdcardPath('/sdcard');
        setSdCardEntries(rootEntries);
      } catch {
        // Ignore initial sdcard listing failure
      }

      // Shizuku Auto-Bridge when USB connects
      try {
        const shizukuSt = await client.getShizukuStatus();
        setShizukuStatus(shizukuSt);
        if (loadShizukuAutoBridge() && shizukuSt.installed && !shizukuSt.running) {
          progressProcess(nId, 'Shizuku Auto-Bridge: mengaktifkan daemon...', 92);
          const out = await client.startShizukuService();
          const refreshedShizuku = await client.getShizukuStatus();
          setShizukuStatus(refreshedShizuku);
          appendLog('shizuku auto-bridge', out, 'ok');
          notifyQuickProcess(
            'Shizuku Auto-Bridge Aktif',
            'Mendeteksi layanan Shizuku di HP...',
            'Menjalankan daemon start.sh otomatis...',
            'Daemon Shizuku berhasil diaktifkan otomatis via WebUSB.'
          );
        }
      } catch {
        // Ignore optional Shizuku auto-bridge check failure
      }

      const successDetail = `Terhubung ke ${info.modelName} (${info.deviceCodename} · Android ${info.androidVersion}).`;
      setUsbModalState({
        open: true,
        phase: 'connected',
        activeStep: 'ready',
        statusDetail: successDetail,
        errorMessage: null,
      });
      finishProcess(nId, 'success', successDetail);
    } catch (err) {
      await client.disconnect();
      const message =
        err instanceof Error
          ? err.message
          : 'Gagal menghubungkan ke perangkat USB.';

      if (
        message.toLowerCase().includes('permissions policy') ||
        message.toLowerCase().includes('disallowed') ||
        message.toLowerCase().includes('access denied')
      ) {
        const policyMsg =
          'Akses WebUSB diblokir oleh kebijakan jendela iframe/preview. Buka aplikasi di tab browser penuh (Chrome/Edge) untuk koneksi USB langsung, atau gunakan tombol Skrip Windows (.bat) / Mac-Linux (.sh).';
        setUsbError(policyMsg);
        setUsbModalState({
          open: true,
          phase: 'error',
          activeStep: 'pick',
          statusDetail: 'Akses WebUSB dibatasi oleh jendela browser.',
          errorMessage: policyMsg,
        });
        finishProcess(nId, 'error', policyMsg);
      } else if (message.toLowerCase().includes('no device selected')) {
        setUsbError(null);
        setUsbModalState({
          open: true,
          phase: 'error',
          activeStep: 'pick',
          statusDetail: 'Pemilihan perangkat dibatalkan.',
          errorMessage:
            'Tidak ada perangkat yang dipilih. Pastikan USB Debugging aktif, kabel terpasang dengan baik, lalu klik Coba Hubungkan Ulang.',
        });
        finishProcess(
          nId,
          'error',
          'Pemilihan perangkat USB dibatalkan sebelum koneksi dimulai.'
        );
      } else {
        setUsbError(message);
        setUsbModalState((prev) => ({
          open: true,
          phase: 'error',
          activeStep: prev.activeStep === 'ready' ? 'auth' : prev.activeStep,
          statusDetail: 'Gagal menyelesaikan koneksi WebUSB ADB.',
          errorMessage: message,
        }));
        finishProcess(nId, 'error', message);
      }
    } finally {
      setIsConnecting(false);
    }
  };

  const pullAndStoreApk = async (
    client: WebAdbClient,
    pkgId: string,
    appName: string
  ): Promise<boolean> => {
    const paths = await client.getPackageApkPaths(pkgId);
    if (paths.length === 0) {
      appendLog(
        `pm path ${pkgId}`,
        'Paket tidak ditemukan atau sudah dihapus sebelumnya.',
        'info'
      );
      return false;
    }

    const files: ApkBackupFile[] = [];
    let totalBytes = 0;

    for (let i = 0; i < paths.length; i++) {
      const remotePath = paths[i];
      const filename = remotePath.split('/').pop() || `part_${i}.apk`;
      setBackupProgressText(
        `Menarik APK ${appName} (${i + 1}/${paths.length}): ${filename}...`
      );
      const data = await client.pullFile(remotePath, (bytes) => {
        setBackupProgressText(
          `Menarik ${appName} (${filename}): ${formatBytes(bytes)}...`
        );
      });
      files.push({ filename, remotePath, data });
      totalBytes += data.length;
    }

    const record: ApkBackupRecord = {
      packageId: pkgId,
      appName,
      createdAt: Date.now(),
      totalBytes,
      deviceModel:
        deviceInfo?.modelName ||
        (model === 'universal'
          ? 'Perangkat Android (Universal)'
          : `POCO M4 Pro (${model.toUpperCase()})`),
      files,
    };

    await saveApkBackup(record);
    appendLog(
      `backup ${pkgId}`,
      `Berhasil mencadangkan ${files.length} file APK (${formatBytes(totalBytes)}) ke memori lokal.`,
      'ok'
    );
    return true;
  };

  const handleBackupPackageIds = async (pkgIds: string[]) => {
    const client = adbRef.current;
    if (!client || !client.isConnected() || pkgIds.length === 0) return;

    const confirmed = await confirmAction({
      title: 'Cadangkan APK ke Memori Lokal?',
      message:
        'File APK dari paket yang dipilih akan ditarik dari HP dan disimpan ke penyimpanan lokal browser.',
      details: `${pkgIds.length} paket dipilih:\n${pkgIds.slice(0, 6).join('\n')}${pkgIds.length > 6 ? `\n...dan ${pkgIds.length - 6} paket lainnya` : ''}`,
      confirmLabel: 'Mulai Backup APK',
    });
    if (!confirmed) return;

    const nId = startProcess(
      `Backup APK (${pkgIds.length} Paket)`,
      'Menyiapkan penarikan file APK dari perangkat Android...'
    );
    setIsExecuting(true);
    setUsbError(null);
    let okCount = 0;
    try {
      await waitBriefUiBeat();
      for (let idx = 0; idx < pkgIds.length; idx++) {
        const id = pkgIds[idx];
        const pkg = allPackages.find((p) => p.id === id);
        const appName = pkg?.name ?? id;
        const pct = Math.round(((idx + 0.3) / pkgIds.length) * 100);
        progressProcess(
          nId,
          `(${idx + 1}/${pkgIds.length}) Mencadangkan ${appName}...`,
          pct
        );
        try {
          const saved = await pullAndStoreApk(client, id, appName);
          if (saved) okCount++;
        } catch (err) {
          appendLog(
            `backup ${id}`,
            err instanceof Error ? err.message : 'Gagal menarik APK.',
            'error'
          );
        }
      }
      await reloadBackups();
      finishProcess(
        nId,
        okCount > 0 ? 'success' : 'error',
        okCount > 0
          ? `Berhasil mencadangkan ${okCount} dari ${pkgIds.length} paket APK ke memori lokal.`
          : 'Tidak ada file APK yang berhasil dicadangkan.'
      );
    } catch (err) {
      finishProcess(
        nId,
        'error',
        err instanceof Error ? err.message : 'Gagal mencadangkan APK.'
      );
    } finally {
      setBackupProgressText(null);
      setIsExecuting(false);
    }
  };

  const handleRestoreRecord = async (record: ApkBackupRecord) => {
    const client = adbRef.current;
    if (!client || !client.isConnected()) return;

    const confirmed = await confirmAction({
      title: 'Pulihkan Aplikasi ke HP?',
      message: `Aplikasi ${record.appName} akan diinstal ulang ke perangkat Android Anda melalui koneksi ADB.`,
      details: `Paket: ${record.packageId}\nJumlah file: ${record.files.length} APK (${formatBytes(record.totalBytes)})`,
      confirmLabel: 'Pulihkan ke HP',
    });
    if (!confirmed) return;

    const nId = startProcess(
      `Pulihkan APK: ${record.appName}`,
      `Menyiapkan instalasi ${record.files.length} file APK ke HP...`
    );
    setIsExecuting(true);
    setUsbError(null);
    try {
      await waitBriefUiBeat();
      setBackupProgressText(`Memulihkan ${record.appName} ke perangkat...`);
      progressProcess(
        nId,
        `Mengirim & menginstal ${record.appName} ke perangkat...`,
        40
      );
      const out = await client.installApkFiles(
        record.files.map((f) => ({ filename: f.filename, data: f.data })),
        record.packageId,
        (msg) => {
          setBackupProgressText(msg);
          progressProcess(nId, msg, 75);
        }
      );
      appendLog(`restore ${record.packageId}`, out, 'ok');
      await scanInstalledPackages(client);
      finishProcess(
        nId,
        'success',
        `${record.appName} berhasil dipulihkan ke perangkat Android.`
      );
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Gagal memulihkan APK.';
      appendLog(`restore ${record.packageId}`, msg, 'error');
      finishProcess(nId, 'error', msg);
    } finally {
      setBackupProgressText(null);
      setIsExecuting(false);
    }
  };

  const handleRestoreSingleById = async (packageId: string) => {
    const record = apkBackups.find((b) => b.packageId === packageId);
    if (record) {
      await handleRestoreRecord(record);
    }
  };

  const handleDeleteBackup = async (packageId: string) => {
    const confirmed = await confirmAction({
      title: 'Hapus Cadangan APK?',
      message: `Arsip cadangan APK untuk ${packageId} akan dihapus permanen dari penyimpanan lokal browser.`,
      confirmLabel: 'Hapus Permanen',
      tone: 'danger',
    });
    if (!confirmed) return;

    const nId = startProcess(
      'Hapus Cadangan APK',
      `Menghapus arsip ${packageId} dari penyimpanan lokal...`
    );
    await waitBriefUiBeat(100);
    progressProcess(nId, 'Memperbarui indeks database lokal...', 60);
    await deleteApkBackup(packageId);
    await reloadBackups();
    finishProcess(nId, 'success', `Cadangan ${packageId} dihapus.`);
  };

  const handleClearAllBackups = async () => {
    const confirmed = await confirmAction({
      title: 'Hapus Semua Cadangan APK?',
      message: `Seluruh ${apkBackups.length} cadangan APK di penyimpanan lokal browser akan dihapus permanen.`,
      confirmLabel: 'Hapus Semua',
      tone: 'danger',
    });
    if (!confirmed) return;

    const nId = startProcess(
      'Kosongkan Gudang APK',
      'Menghapus seluruh cadangan APK lokal...'
    );
    await waitBriefUiBeat(100);
    progressProcess(nId, 'Membersihkan penyimpanan IndexedDB...', 60);
    await clearAllApkBackups();
    await reloadBackups();
    finishProcess(nId, 'success', 'Seluruh cadangan APK berhasil dihapus.');
  };

  const handleImportLocalApks = async (
    fileList: FileList,
    customPkgId?: string
  ): Promise<boolean> => {
    const filesArr = Array.from(fileList);
    if (filesArr.length === 0) return false;

    const confirmed = await confirmAction({
      title: 'Simpan File .APK Lokal?',
      message:
        'File APK dari komputer akan dimuat dan disimpan ke gudang cadangan lokal browser agar siap dipulihkan ke HP.',
      details: filesArr
        .map((f) => `${f.name} (${formatBytes(f.size)})`)
        .join('\n'),
      confirmLabel: 'Simpan ke Gudang',
    });
    if (!confirmed) return false;

    const nId = startProcess(
      'Muat File .APK Lokal',
      `Membaca ${filesArr.length} file APK dari komputer...`
    );
    try {
      await waitBriefUiBeat(120);
      const firstFile = filesArr[0];
      const rawCandidate = (
        customPkgId ||
        firstFile.name
          .replace(/\.apk$/i, '')
          .replace(/_(base|split_.*)$/i, '')
      ).trim();

      if (!rawCandidate || !isValidPackageId(rawCandidate)) {
        throw new Error(
          'Package ID atau nama file tidak valid (gunakan format seperti com.contoh.app).'
        );
      }
      const inferredPkgId = rawCandidate;

      const loadedFiles: ApkBackupFile[] = [];
      let totalBytes = 0;

      for (let i = 0; i < filesArr.length; i++) {
        const file = filesArr[i];
        const safeName = sanitizeLocalFilename(file.name);
        progressProcess(
          nId,
          `Memuat ${safeName} (${i + 1}/${filesArr.length})...`,
          Math.round(((i + 0.5) / filesArr.length) * 90)
        );
        const buf = new Uint8Array(await file.arrayBuffer());
        loadedFiles.push({
          filename: safeName,
          remotePath: 'local-import',
          data: buf,
        });
        totalBytes += buf.length;
      }

      const matchedPkg = allPackages.find((p) => p.id === inferredPkgId);
      const record: ApkBackupRecord = {
        packageId: inferredPkgId,
        appName: matchedPkg?.name ?? inferredPkgId,
        createdAt: Date.now(),
        totalBytes,
        deviceModel: 'File Lokal (.apk)',
        files: loadedFiles,
      };

      await saveApkBackup(record);
      await reloadBackups();
      finishProcess(
        nId,
        'success',
        `${record.appName} (${formatBytes(totalBytes)}) tersimpan ke gudang APK lokal.`
      );
      return true;
    } catch (err) {
      finishProcess(
        nId,
        'error',
        err instanceof Error ? err.message : 'Gagal memuat file APK.'
      );
      throw err;
    }
  };

  const handleBackupDataPackageIds = async (pkgIds: string[]) => {
    const client = adbRef.current;
    if (!client || !client.isConnected() || pkgIds.length === 0) return;

    const confirmed = await confirmAction({
      title: 'Cadangkan Data Aplikasi (.TAR)?',
      message:
        'Folder Android/data, media, dan obb untuk paket yang dipilih akan diarsipkan ke penyimpanan lokal browser.',
      details: `${pkgIds.length} paket dipilih:\n${pkgIds.slice(0, 6).join('\n')}${pkgIds.length > 6 ? `\n...dan ${pkgIds.length - 6} paket lainnya` : ''}`,
      confirmLabel: 'Mulai Backup Data',
    });
    if (!confirmed) return;

    const nId = startProcess(
      `Backup Data Aplikasi (${pkgIds.length} Paket)`,
      'Menyiapkan pengarsipan folder Android/data, media & obb...'
    );
    setIsExecuting(true);
    setUsbError(null);
    let okCount = 0;
    try {
      await waitBriefUiBeat();
      for (let idx = 0; idx < pkgIds.length; idx++) {
        const id = pkgIds[idx];
        const pkg = allPackages.find((p) => p.id === id);
        const appName = pkg?.name ?? id;
        progressProcess(
          nId,
          `(${idx + 1}/${pkgIds.length}) Memeriksa data ${appName}...`,
          Math.round(((idx + 0.2) / pkgIds.length) * 100)
        );
        try {
          const { archiveData, includedPaths } =
            await client.pullPackageDataTar(id, (msg) => {
              setBackupProgressText(msg);
              progressProcess(
                nId,
                msg,
                Math.round(((idx + 0.7) / pkgIds.length) * 100)
              );
            });
          const record: AppDataBackupRecord = {
            packageId: id,
            appName,
            createdAt: Date.now(),
            totalBytes: archiveData.length,
            deviceModel:
              deviceInfo?.modelName ||
              (model === 'universal'
                ? 'Perangkat Android (Universal)'
                : `POCO M4 Pro (${model.toUpperCase()})`),
            includedPaths,
            archiveFilename: `${id}_data.tar`,
            archiveData,
          };
          await saveAppDataBackup(record);
          okCount++;
          appendLog(
            `backup-data ${id}`,
            `Berhasil mencadangkan data (${includedPaths.join(', ')}) sebesar ${formatBytes(archiveData.length)}.`,
            'ok'
          );
        } catch (err) {
          appendLog(
            `backup-data ${id}`,
            err instanceof Error ? err.message : 'Gagal mencadangkan data.',
            'info'
          );
        }
      }
      await reloadBackups();
      finishProcess(
        nId,
        okCount > 0 ? 'success' : 'error',
        okCount > 0
          ? `Berhasil mencadangkan data untuk ${okCount} aplikasi.`
          : 'Tidak ditemukan folder Android/data|media|obb pada paket terpilih.'
      );
    } catch (err) {
      finishProcess(
        nId,
        'error',
        err instanceof Error ? err.message : 'Gagal mencadangkan data aplikasi.'
      );
    } finally {
      setBackupProgressText(null);
      setIsExecuting(false);
    }
  };

  const handleRestoreDataRecord = async (record: AppDataBackupRecord) => {
    const client = adbRef.current;
    if (!client || !client.isConnected()) return;

    const confirmed = await confirmAction({
      title: 'Pulihkan Data Aplikasi ke HP?',
      message: `Arsip data untuk ${record.appName} akan diekstrak ke penyimpanan internal HP melalui ADB.`,
      details: `Paket: ${record.packageId}\nArsip: ${record.archiveFilename} (${formatBytes(record.totalBytes)})`,
      confirmLabel: 'Pulihkan Data',
    });
    if (!confirmed) return;

    const nId = startProcess(
      `Pulihkan Data: ${record.appName}`,
      `Menyiapkan ekstraksi ${record.archiveFilename} ke perangkat...`
    );
    setIsExecuting(true);
    setUsbError(null);
    try {
      await waitBriefUiBeat();
      progressProcess(
        nId,
        `Mengirim arsip data ${record.appName} ke perangkat...`,
        45
      );
      const out = await client.restorePackageDataTar(
        record.packageId,
        record.archiveData,
        (msg) => {
          setBackupProgressText(msg);
          progressProcess(nId, msg, 75);
        }
      );
      appendLog(`restore-data ${record.packageId}`, out, 'ok');
      finishProcess(nId, 'success', out);
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Gagal memulihkan data aplikasi.';
      appendLog(`restore-data ${record.packageId}`, msg, 'error');
      finishProcess(nId, 'error', msg);
    } finally {
      setBackupProgressText(null);
      setIsExecuting(false);
    }
  };

  const handleDeleteDataBackup = async (packageId: string) => {
    const confirmed = await confirmAction({
      title: 'Hapus Arsip Data?',
      message: `Cadangan data aplikasi untuk ${packageId} akan dihapus permanen dari penyimpanan lokal browser.`,
      confirmLabel: 'Hapus Permanen',
      tone: 'danger',
    });
    if (!confirmed) return;

    const nId = startProcess(
      'Hapus Arsip Data',
      `Menghapus arsip data ${packageId}...`
    );
    await waitBriefUiBeat(100);
    progressProcess(nId, 'Memperbarui database lokal...', 60);
    await deleteAppDataBackup(packageId);
    await reloadBackups();
    finishProcess(nId, 'success', `Arsip data ${packageId} dihapus.`);
  };

  const handleClearAllDataBackups = async () => {
    const confirmed = await confirmAction({
      title: 'Kosongkan Semua Arsip Data?',
      message: `Seluruh ${dataBackups.length} arsip data aplikasi (.tar) akan dihapus permanen dari penyimpanan lokal browser.`,
      confirmLabel: 'Kosongkan Semua',
      tone: 'danger',
    });
    if (!confirmed) return;

    const nId = startProcess(
      'Kosongkan Arsip Data',
      'Menghapus seluruh cadangan data .tar lokal...'
    );
    await waitBriefUiBeat(100);
    progressProcess(nId, 'Membersihkan penyimpanan IndexedDB...', 60);
    await clearAllAppDataBackups();
    await reloadBackups();
    finishProcess(nId, 'success', 'Semua arsip data aplikasi dihapus.');
  };

  const handleImportLocalDataTar = async (
    file: File,
    customPkgId?: string
  ): Promise<boolean> => {
    const confirmed = await confirmAction({
      title: 'Muat Arsip .TAR ke Gudang Lokal?',
      message:
        'File arsip data .tar dari komputer akan disimpan ke gudang lokal browser untuk dipulihkan ke perangkat.',
      details: `${file.name} (${formatBytes(file.size)})`,
      confirmLabel: 'Muat Arsip',
    });
    if (!confirmed) return false;

    const nId = startProcess(
      'Muat Arsip Data (.TAR)',
      `Membaca ${file.name}...`
    );
    try {
      await waitBriefUiBeat(120);
      const inferredPkgId =
        customPkgId ||
        file.name.replace(/_data\.tar$/i, '').replace(/\.tar$/i, '');

      if (!inferredPkgId) {
        throw new Error('Nama file arsip .tar atau package ID tidak valid.');
      }

      progressProcess(
        nId,
        `Menyimpan ${file.name} (${formatBytes(file.size)}) ke gudang lokal...`,
        65
      );
      const archiveData = new Uint8Array(await file.arrayBuffer());
      const matchedPkg = allPackages.find((p) => p.id === inferredPkgId);
      const record: AppDataBackupRecord = {
        packageId: inferredPkgId,
        appName: matchedPkg?.name ?? inferredPkgId,
        createdAt: Date.now(),
        totalBytes: archiveData.length,
        deviceModel: 'Arsip Lokal (.tar)',
        includedPaths: [`Android/data/${inferredPkgId}`],
        archiveFilename: file.name,
        archiveData,
      };

      await saveAppDataBackup(record);
      await reloadBackups();
      finishProcess(
        nId,
        'success',
        `Arsip ${file.name} berhasil dimuat ke gudang lokal.`
      );
      return true;
    } catch (err) {
      finishProcess(
        nId,
        'error',
        err instanceof Error ? err.message : 'Gagal memuat arsip data.'
      );
      throw err;
    }
  };

  const handleExportProfileJson = async () => {
    const readJsonArray = (key: string): unknown[] => {
      try {
        const raw = localStorage.getItem(key);
        if (!raw) return [];
        const parsed = JSON.parse(raw);
        return Array.isArray(parsed) ? parsed : [];
      } catch {
        return [];
      }
    };

    const savedThemes = readJsonArray(STORAGE_KEYS.savedThemes);
    const systemSnapshots = readJsonArray(SYSTEM_SNAPSHOTS_STORAGE_KEY);
    const appDiffSnapshots = readJsonArray(APP_SNAPSHOTS_STORAGE_KEY);
    const gamingSessionReports = readJsonArray(GAMING_SESSION_REPORTS_STORAGE_KEY);
    const thermalPulseSettings = loadThermalPulseSettings();

    const confirmed = await confirmAction({
      title: 'Ekspor Bundel Konfigurasi Total (.JSON v2)?',
      message:
        'Daftar paket pilihan, paket kustom, progres iklan, tema/interface kustom, snapshot sistem, laporan sesi gaming, dan pengaturan ambang suhu akan digabung ke satu file JSON.',
      details: `Mode Profil: ${
        deviceInfo?.modelName ||
        (model === 'universal'
          ? 'Android Universal (Multi-OEM)'
          : `POCO M4 Pro (${model.toUpperCase()})`)
      }\nPaket terpilih: ${selectedIds.length} paket\nTema kustom: ${savedThemes.length} · Snapshot sistem: ${systemSnapshots.length} · Laporan gaming: ${gamingSessionReports.length}`,
      confirmLabel: 'Unduh Bundel JSON',
    });
    if (!confirmed) return;

    const payload = {
      schema: 'poco-m4-pro-debloater-profile-v2',
      exportedAt: new Date().toISOString(),
      model,
      selectedIds,
      customPackages,
      completedAdSteps,
      autoBackupBeforeUninstall,
      savedThemes,
      systemSnapshots,
      appDiffSnapshots,
      gamingSessionReports,
      thermalPulseSettings,
    };
    const filename = `android-debloater-${model}-bundel-konfigurasi-v2.json`;
    downloadTextFile(filename, JSON.stringify(payload, null, 2));
    notifyQuickProcess(
      'Ekspor Bundel Konfigurasi (.JSON v2)',
      `Mengemas ${selectedIds.length} paket & ${savedThemes.length} tema kustom...`,
      `Menulis ${filename}...`,
      `Bundel ${filename} berhasil diunduh ke komputer.`
    );
  };

  const handleImportProfileJson = async (file: File): Promise<boolean> => {
    const confirmed = await confirmAction({
      title: 'Pulihkan Bundel Konfigurasi dari File .JSON?',
      message:
        'Konfigurasi model, daftar paket pilihan, tema kustom, snapshot sistem, dan pengaturan aplikasi saat ini akan dipulihkan dari isi file bundel.',
      details: `${file.name} (${formatBytes(file.size)})`,
      confirmLabel: 'Terapkan Bundel',
    });
    if (!confirmed) return false;

    const nId = startProcess(
      'Impor Bundel (.JSON)',
      `Membaca konfigurasi dari ${file.name}...`
    );
    try {
      await waitBriefUiBeat(120);
      progressProcess(nId, 'Memvalidasi daftar paket, tema & snapshot...', 60);
      const text = await file.text();
      const parsed = JSON.parse(text) as {
        schema?: string;
        model?: DeviceModel;
        selectedIds?: string[];
        customPackages?: PocoPackage[];
        completedAdSteps?: string[];
        autoBackupBeforeUninstall?: boolean;
        savedThemes?: unknown[];
        systemSnapshots?: unknown[];
        appDiffSnapshots?: unknown[];
        gamingSessionReports?: unknown[];
        thermalPulseSettings?: Partial<ThermalPulseSettings>;
      };

      const isValidSchema =
        parsed.schema === 'poco-m4-pro-debloater-profile-v1' ||
        parsed.schema === 'poco-m4-pro-debloater-profile-v2';

      if (!isValidSchema || !Array.isArray(parsed.selectedIds)) {
        throw new Error('Format file bundel profil JSON tidak valid.');
      }

      if (
        parsed.model === '4g' ||
        parsed.model === '5g' ||
        parsed.model === 'universal'
      ) {
        setModel(parsed.model);
      }

      const safeSelected = sanitizePackageIdList(parsed.selectedIds);
      const allowedCategories = new Set(['ads', 'miui', 'google', 'vendor', 'critical']);
      const allowedSafety = new Set(['safe', 'caution', 'critical']);
      const safeCustomPkgs: PocoPackage[] = Array.isArray(parsed.customPackages)
        ? parsed.customPackages
            .filter(
              (item): item is PocoPackage =>
                Boolean(item) &&
                typeof item === 'object' &&
                typeof item.id === 'string' &&
                isValidPackageId(item.id)
            )
            .slice(0, 150)
            .map((item) => ({
              id: item.id.trim(),
              name:
                typeof item.name === 'string' && item.name.trim()
                  ? item.name.trim().slice(0, 100)
                  : item.id.trim(),
              category: allowedCategories.has(item.category)
                ? item.category
                : 'vendor',
              safety: allowedSafety.has(item.safety) ? item.safety : 'caution',
              models:
                item.models === '4g' ||
                item.models === '5g' ||
                item.models === 'universal'
                  ? item.models
                  : 'both',
              ramImpactMb:
                typeof item.ramImpactMb === 'number' &&
                Number.isFinite(item.ramImpactMb) &&
                item.ramImpactMb >= 0 &&
                item.ramImpactMb <= 2048
                  ? Math.round(item.ramImpactMb)
                  : 20,
              description:
                typeof item.description === 'string'
                  ? item.description.slice(0, 300)
                  : 'Paket kustom.',
              presets: [],
            }))
        : [];

      const validChecklistIds = new Set(AD_SETTINGS_CHECKLIST.map((s) => s.id));
      const safeAdSteps = Array.isArray(parsed.completedAdSteps)
        ? parsed.completedAdSteps.filter(
            (id): id is string =>
              typeof id === 'string' && validChecklistIds.has(id)
          )
        : null;

      let restoredExtraCount = 0;
      const writeValidatedArray = (key: string, value: unknown, maxItems = 50) => {
        if (!Array.isArray(value)) return;
        const clean = value
          .filter((entry) => entry && typeof entry === 'object')
          .slice(0, maxItems);
        try {
          localStorage.setItem(key, JSON.stringify(clean));
          restoredExtraCount += clean.length;
        } catch {
          // Ignore storage quota errors
        }
      };

      if (parsed.schema === 'poco-m4-pro-debloater-profile-v2') {
        writeValidatedArray(STORAGE_KEYS.savedThemes, parsed.savedThemes, 40);
        writeValidatedArray(SYSTEM_SNAPSHOTS_STORAGE_KEY, parsed.systemSnapshots, 40);
        writeValidatedArray(APP_SNAPSHOTS_STORAGE_KEY, parsed.appDiffSnapshots, 40);
        writeValidatedArray(
          GAMING_SESSION_REPORTS_STORAGE_KEY,
          parsed.gamingSessionReports,
          60
        );

        if (
          parsed.thermalPulseSettings &&
          typeof parsed.thermalPulseSettings === 'object'
        ) {
          const rawThermal = parsed.thermalPulseSettings as Record<
            string,
            unknown
          >;
          saveThermalPulseSettings({
            thresholdC:
              typeof rawThermal.thresholdC === 'number'
                ? clampThermalThresholdC(rawThermal.thresholdC)
                : 43.0,
            pulseEnabled:
              typeof rawThermal.pulseEnabled === 'boolean'
                ? rawThermal.pulseEnabled
                : true,
            pulseSpeed:
              rawThermal.pulseSpeed === 'calm' ||
              rawThermal.pulseSpeed === 'normal' ||
              rawThermal.pulseSpeed === 'intense'
                ? rawThermal.pulseSpeed
                : 'normal',
            sensorTarget:
              rawThermal.sensorTarget === 'soc' ||
              rawThermal.sensorTarget === 'soc_or_battery'
                ? rawThermal.sensorTarget
                : 'soc_or_battery',
            alertChannel:
              rawThermal.alertChannel === 'both' ||
              rawThermal.alertChannel === 'sound' ||
              rawThermal.alertChannel === 'vibrate' ||
              rawThermal.alertChannel === 'off'
                ? rawThermal.alertChannel
                : 'both',
            soundPreset:
              rawThermal.soundPreset === 'chime' ||
              rawThermal.soundPreset === 'radar' ||
              rawThermal.soundPreset === 'pulse_alarm' ||
              rawThermal.soundPreset === 'siren'
                ? rawThermal.soundPreset
                : 'radar',
            soundVolume:
              typeof rawThermal.soundVolume === 'number'
                ? rawThermal.soundVolume
                : 0.75,
            vibrationPattern:
              rawThermal.vibrationPattern === 'short' ||
              rawThermal.vibrationPattern === 'double' ||
              rawThermal.vibrationPattern === 'triple' ||
              rawThermal.vibrationPattern === 'intense'
                ? rawThermal.vibrationPattern
                : 'double',
            cooldownSec:
              typeof rawThermal.cooldownSec === 'number'
                ? rawThermal.cooldownSec
                : 12,
          });
        }
      }

      setCustomPackages(safeCustomPkgs);
      setSelectedIds(safeSelected);
      if (safeAdSteps) {
        setCompletedAdSteps(safeAdSteps);
      }
      if (typeof parsed.autoBackupBeforeUninstall === 'boolean') {
        setAutoBackupBeforeUninstall(parsed.autoBackupBeforeUninstall);
      }
      finishProcess(
        nId,
        'success',
        `Berhasil memulihkan ${safeSelected.length} paket pilihan${
          restoredExtraCount > 0 ? ` serta ${restoredExtraCount} item tema/snapshot/laporan` : ''
        } dari ${file.name}.`
      );
      return true;
    } catch (err) {
      finishProcess(
        nId,
        'error',
        err instanceof Error ? err.message : 'Gagal membaca file profil JSON.'
      );
      throw err;
    }
  };

  const handleApplyCloudProfile = (
    profile: CloudProfileRecord,
    scope: {
      debloat?: boolean;
      themes?: boolean;
      perApp?: boolean;
      snapshotsAndBattery?: boolean;
    } = {}
  ) => {
    const applyDebloat = scope.debloat !== false;
    const applyThemes = scope.themes !== false;
    const applyPerApp = scope.perApp !== false;
    const applySnapshotsAndBattery = scope.snapshotsAndBattery !== false;

    if (applyDebloat) {
      setModel(profile.deviceModel);
      setCustomPackages(profile.customPackages);
      setSelectedIds(sanitizePackageIdList(profile.selectedIds));
      setCompletedAdSteps(profile.completedAdSteps);
      setAutoBackupBeforeUninstall(profile.autoBackupBeforeUninstall);
    }

    try {
      if (applyThemes) {
        localStorage.setItem(
          STORAGE_KEYS.savedThemes,
          JSON.stringify(profile.savedThemes)
        );
        window.dispatchEvent(new CustomEvent('poco:themes-updated'));
      }
      if (applySnapshotsAndBattery) {
        localStorage.setItem(
          SYSTEM_SNAPSHOTS_STORAGE_KEY,
          JSON.stringify(profile.systemSnapshots)
        );
        window.dispatchEvent(new CustomEvent('poco-system-snapshot-updated'));
        localStorage.setItem(
          CHARGE_LIMIT_80_STORAGE_KEY,
          String(Boolean(profile.chargeLimit80))
        );
        window.dispatchEvent(
          new CustomEvent('poco:charge-limit-80-change', {
            detail: Boolean(profile.chargeLimit80),
          })
        );
      }
    } catch {
      // Ignore storage quota errors
    }

    if (applyPerApp) {
      savePerAppDisplayRules(profile.perAppRules);
    }

    const restoredParts: string[] = [];
    if (applyDebloat) restoredParts.push(`${profile.selectedIds.length} paket`);
    if (applyPerApp) restoredParts.push(`${profile.perAppRules.length} aturan per-app`);
    if (applyThemes) restoredParts.push(`${profile.savedThemes.length} tema`);
    if (applySnapshotsAndBattery) {
      restoredParts.push(`${profile.systemSnapshots.length} snapshot`);
    }

    notifyQuickProcess(
      `Profil Cloud "${profile.name}" Diterapkan`,
      'Memulihkan konfigurasi terpilih dari Cloud...',
      'Menyinkronkan ke perangkat/browser ini...',
      `${restoredParts.join(', ') || 'Profil'} berhasil dimuat.`
    );
  };

  const handleChangeModel = (nextModel: DeviceModel) => {
    setModel(nextModel);
    setSelectedIds((prev) =>
      prev.filter((id) => {
        const pkg = allPackages.find((p) => p.id === id);
        return !pkg || doesPackageMatchModel(pkg, nextModel);
      })
    );
  };

  const handleChangeMode = (nextMode: ActionMode) => {
    setMode(nextMode);
    if (nextMode !== 'restore') {
      setSelectedIds((prev) =>
        prev.filter((id) => {
          const pkg = allPackages.find((p) => p.id === id);
          return !pkg || pkg.safety !== 'critical';
        })
      );
    }
  };

  const handleTogglePackage = (id: string) => {
    const pkg = allPackages.find((p) => p.id === id);
    if (pkg?.safety === 'critical' && mode !== 'restore') return;

    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const handleApplyPreset = (preset: PresetId) => {
    setMode(
      preset === 'gaming-background' || preset === 'gaming-fps-disable'
        ? 'disable'
        : 'uninstall'
    );
    setSelectedIds(getPresetIds(preset, model));
  };

  const handleSelectVisibleSafe = (ids: string[]) => {
    setSelectedIds((prev) => {
      const merged = new Set(prev);
      ids.forEach((id) => merged.add(id));
      return Array.from(merged);
    });
  };

  const handleAddCustomPackage = (packageId: string) => {
    if (!allPackages.some((p) => p.id === packageId)) {
      const customPkg: PocoPackage = {
        id: packageId,
        name: packageId,
        category: 'vendor',
        safety: 'caution',
        models: 'both',
        ramImpactMb: 20,
        description: 'Paket kustom yang ditambahkan secara manual oleh pengguna.',
        presets: [],
      };
      setCustomPackages((prev) => [...prev, customPkg]);
    }
    setSelectedIds((prev) =>
      prev.includes(packageId) ? prev : [...prev, packageId]
    );
  };

  const handleExecuteUsb = async () => {
    const client = adbRef.current;
    if (!client || !client.isConnected() || selectedIds.length === 0) return;

    const modeTitle =
      mode === 'uninstall'
        ? 'Hapus Paket (Debloat)'
        : mode === 'disable'
        ? 'Nonaktifkan Paket'
        : 'Pulihkan Paket';

    const confirmed = await confirmAction({
      title: 'Konfirmasi Eksekusi ADB?',
      message:
        mode === 'uninstall'
          ? `Sebanyak ${selectedIds.length} paket terpilih akan dihapus untuk user 0 (${autoBackupBeforeUninstall ? 'dengan backup APK otomatis sebelum hapus' : 'tanpa backup APK otomatis'}).`
          : mode === 'disable'
          ? `Sebanyak ${selectedIds.length} paket terpilih akan dinonaktifkan di perangkat.`
          : `Sebanyak ${selectedIds.length} paket terpilih akan dipulihkan dan diaktifkan kembali di perangkat.`,
      details: `Mode: ${modeTitle}\nTotal: ${selectedIds.length} paket\nAuto-backup APK: ${mode === 'uninstall' ? (autoBackupBeforeUninstall ? 'Aktif' : 'Nonaktif') : 'Tidak berlaku'}`,
      confirmLabel:
        mode === 'uninstall' ? 'Hapus Paket Sekarang' : 'Jalankan Eksekusi',
      tone: mode === 'uninstall' ? 'danger' : 'default',
    });
    if (!confirmed) return;

    const nId = startProcess(
      `${modeTitle} (${selectedIds.length} Paket)`,
      'Menyiapkan eksekusi ADB langsung ke perangkat Android...'
    );
    setIsExecuting(true);
    setUsbError(null);
    let successCount = 0;
    let failCount = 0;

    try {
      await waitBriefUiBeat();
      const shortModeLabel =
        mode === 'uninstall'
          ? 'Debloat'
          : mode === 'disable'
          ? 'Disable'
          : 'Restore';
      await recordDebloatTelemetryPoint(client, {
        eventKind: 'baseline',
        eventLabel: `Pra-${shortModeLabel}`,
      });
      for (let i = 0; i < selectedIds.length; i++) {
        const pkgId = selectedIds[i];
        const pkg = allPackages.find((p) => p.id === pkgId);
        const appName = pkg?.name ?? pkgId;
        const pct = Math.round(((i + 0.3) / selectedIds.length) * 100);

        if (mode === 'uninstall' && autoBackupBeforeUninstall) {
          progressProcess(
            nId,
            `(${i + 1}/${selectedIds.length}) Mencadangkan APK ${appName}...`,
            pct
          );
          try {
            await pullAndStoreApk(client, pkgId, appName);
          } catch (backupErr) {
            appendLog(
              `backup ${pkgId}`,
              backupErr instanceof Error
                ? backupErr.message
                : 'Backup dilewati karena paket tidak ditemukan.',
              'info'
            );
          }
        }

        progressProcess(
          nId,
          `(${i + 1}/${selectedIds.length}) Memproses ${appName}...`,
          pct
        );
        const cmd = buildShellCommand(pkgId, mode);
        try {
          const out = await client.shell(cmd);
          const normalized = out || 'Selesai';
          const isSuccess =
            normalized.toLowerCase().includes('success') ||
            normalized.toLowerCase().includes('installed') ||
            normalized.toLowerCase().includes('new state') ||
            normalized === 'Selesai';

          if (isSuccess) successCount++;
          else failCount++;

          appendLog(cmd, normalized, isSuccess ? 'ok' : 'error');

          if (mode === 'restore') {
            await client.shell(`pm enable ${pkgId}`);
          }
        } catch (cmdErr) {
          failCount++;
          appendLog(
            cmd,
            cmdErr instanceof Error ? cmdErr.message : 'Gagal menjalankan perintah.',
            'error'
          );
        }
      }
      progressProcess(nId, 'Menyinkronkan daftar paket terbaru...', 95);
      await reloadBackups();
      await scanInstalledPackages(client);
      await recordDebloatTelemetryPoint(client, {
        eventKind:
          mode === 'uninstall'
            ? 'debloat'
            : mode === 'disable'
            ? 'disable'
            : 'restore',
        eventLabel: `Pasca-${shortModeLabel}`,
        packagesAffected: successCount,
      });
      finishProcess(
        nId,
        failCount > 0 && successCount === 0 ? 'error' : 'success',
        `Selesai memproses ${selectedIds.length} paket (${successCount} berhasil${failCount > 0 ? `, ${failCount} dilewati/gagal` : ''}).`
      );
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Koneksi USB terputus saat menjalankan perintah.';
      setUsbError(msg);
      finishProcess(nId, 'error', msg);
    } finally {
      setBackupProgressText(null);
      setIsExecuting(false);
    }
  };

  const executeRawCommandsWithResult = async (
    title: string,
    commands: string[]
  ): Promise<boolean> => {
    const client = adbRef.current;
    if (!client || !client.isConnected()) return false;

    const confirmed = await confirmAction({
      title: 'Terapkan Perintah Sistem ADB?',
      message: `Konfigurasi "${title}" akan dijalankan langsung ke perangkat Android Anda via WebUSB ADB.`,
      details: commands.join('\n'),
      confirmLabel: 'Terapkan ke HP',
    });
    if (!confirmed) return false;

    const nId = startProcess(
      title,
      `Menyiapkan ${commands.length} perintah sistem ADB...`
    );
    setIsExecuting(true);
    try {
      await waitBriefUiBeat();
      for (let i = 0; i < commands.length; i++) {
        const cmd = commands[i];
        progressProcess(
          nId,
          `Menjalankan (${i + 1}/${commands.length}): ${cmd}`,
          Math.round(((i + 0.5) / commands.length) * 100)
        );
        const out = await client.shell(cmd);
        appendLog(cmd, out || `${title}: diterapkan`, 'ok');
      }
      await recordDebloatTelemetryPoint(client, {
        eventKind: 'tweak',
        eventLabel: title.slice(0, 28),
      });
      finishProcess(
        nId,
        'success',
        `${title} selesai diterapkan (${commands.length} perintah).`
      );
      return true;
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Gagal menerapkan optimasi.';
      appendLog(title, msg, 'error');
      finishProcess(nId, 'error', msg);
      return false;
    } finally {
      setIsExecuting(false);
    }
  };

  const handleRunRawCommands = async (
    title: string,
    commands: string[]
  ): Promise<void> => {
    await executeRawCommandsWithResult(title, commands);
  };

  const handleNavigateOptimSubTab = useCallback(
    (subTab: OptimSubTab) => {
      setActiveTab('performance');
      setRequestedOptimSubTab({ tab: subTab, nonce: Date.now() });
    },
    [setActiveTab]
  );

  const handleJumpToPackageFromPalette = useCallback(
    (pkgId: string) => {
      setActiveTab('packages');
      if (!allPackages.some((p) => p.id === pkgId)) {
        handleAddCustomPackage(pkgId);
      }
      setRequestedPackageSearch({ query: pkgId, nonce: Date.now() });
      notifyQuickProcess(
        'Lompat ke Paket',
        `Membuka daftar paket untuk ${pkgId}...`,
        'Menampilkan detail paket...',
        `${pkgId} siap dipilih di Daftar Paket.`
      );
    },
    [allPackages, setActiveTab, notifyQuickProcess]
  );

  const handleApplyQuickMode = async (targetMode: 'gaming' | 'daily_eco') => {
    const isXiaomi =
      deviceInfo?.isXiaomiFamily ?? (model === '4g' || model === '5g');

    const safeBgTargets = COMMON_BACKGROUND_TARGETS.slice(0, 4).map((t) => t.id);

    const commands =
      targetMode === 'gaming'
        ? [
            'settings put global window_animation_scale 0.5',
            'settings put global transition_animation_scale 0.5',
            'settings put global animator_duration_scale 0.5',
            'settings put system peak_refresh_rate 120.0',
            'settings put system min_refresh_rate 90.0',
            ...(isXiaomi ? ['settings put system user_refresh_rate 90'] : []),
            'cmd power set-fixed-performance-mode-enabled true 2>/dev/null || true',
            ...safeBgTargets.map(
              (pkg) =>
                `cmd appops set ${pkg} RUN_ANY_IN_BACKGROUND ignore 2>/dev/null || true`
            ),
            ...safeBgTargets.map(
              (pkg) => `am force-stop ${pkg} 2>/dev/null || true`
            ),
          ]
        : [
            'settings put global window_animation_scale 1.0',
            'settings put global transition_animation_scale 1.0',
            'settings put global animator_duration_scale 1.0',
            'settings put system peak_refresh_rate 60.0',
            'settings put system min_refresh_rate 60.0',
            ...(isXiaomi ? ['settings put system user_refresh_rate 60'] : []),
            'cmd power set-fixed-performance-mode-enabled false 2>/dev/null || true',
            ...safeBgTargets.map(
              (pkg) =>
                `cmd appops set ${pkg} RUN_ANY_IN_BACKGROUND allow 2>/dev/null || true`
            ),
            'dumpsys deviceidle step 2>/dev/null || true',
            'pm trim-caches 999999999 2>/dev/null || true',
          ];

    const title =
      targetMode === 'gaming'
        ? 'Mode Cepat: Gaming Penuh'
        : 'Mode Cepat: Hemat Baterai Harian';

    if (targetMode === 'gaming') {
      const currentThermal = loadThermalPulseSettings();
      saveThermalPulseSettings({
        ...currentThermal,
        thresholdC: 43.0,
        pulseEnabled: true,
        sensorTarget: 'soc_or_battery',
        alertChannel: 'both',
      });
    }

    if (isUsbConnected) {
      const ok = await executeRawCommandsWithResult(title, commands);
      if (ok) {
        setActiveQuickMode(targetMode);
      }
      return;
    }

    const adbBlock = commands.map((cmd) => `adb shell ${cmd}`).join('\n');
    const confirmed = await confirmAction({
      title: `${title} (Mode Offline)`,
      message:
        'HP belum terhubung via USB ADB. Salin daftar perintah mode cepat ini ke clipboard untuk dijalankan lewat terminal PC atau LADB?',
      details: adbBlock,
      confirmLabel: 'Salin Perintah Mode',
    });
    if (!confirmed) return;

    try {
      await navigator.clipboard.writeText(adbBlock);
      setActiveQuickMode(targetMode);
      notifyQuickProcess(
        title,
        'Menyusun perintah lintas merek Android...',
        'Menyalin ke clipboard...',
        `${commands.length} perintah ${title} disalin ke clipboard.`
      );
    } catch {
      // Clipboard blocked
    }
  };

  const handleRefreshMetrics = async (silent = false) => {
    const client = adbRef.current;
    if (!client || !client.isConnected()) return;
    if (!silent) {
      const confirmed = await confirmAction({
        title: 'Pindai Statistik Perangkat?',
        message:
          'Aplikasi akan membaca data baterai, suhu, penggunaan RAM, dan kapasitas penyimpanan terbaru dari perangkat.',
        confirmLabel: 'Pindai Sekarang',
      });
      if (!confirmed) return;
    }
    const nId = silent
      ? null
      : startProcess(
          'Pemindaian Statistik HP',
          'Menyiapkan pembacaan sensor baterai, RAM & penyimpanan...'
        );
    if (!silent) setIsExecuting(true);
    try {
      if (!silent) {
        await waitBriefUiBeat();
        if (nId) {
          progressProcess(
            nId,
            'Membaca dumpsys battery, /proc/meminfo & df /data...',
            55
          );
        }
      }
      const metrics = await client.getDeviceHealthMetrics();
      setHealthMetrics(metrics);
      if (nId) {
        const summary = `Baterai ${metrics.batteryLevel ?? '-'}% (${metrics.batteryTempC !== null ? `${metrics.batteryTempC.toFixed(1)}°C` : '-'}), RAM bebas ${metrics.memAvailableMb} MB.`;
        appendLog('dumpsys battery / meminfo / df', summary, 'info');
        finishProcess(nId, 'success', summary);
      }
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Gagal membaca statistik HP.';
      if (nId) {
        appendLog('Monitor Perangkat', msg, 'error');
        finishProcess(nId, 'error', msg);
      }
    } finally {
      if (!silent) setIsExecuting(false);
    }
  };

  const handleCaptureScreenshot = async () => {
    const client = adbRef.current;
    if (!client || !client.isConnected()) return;
    const confirmed = await confirmAction({
      title: 'Ambil Screenshot Layar HP?',
      message:
        'Tangkapan layar perangkat Android Anda saat ini akan diambil melalui ADB dan ditampilkan untuk diunduh sebagai file PNG.',
      confirmLabel: 'Ambil Screenshot',
    });
    if (!confirmed) return;
    const nId = startProcess(
      'Screenshot Layar USB',
      'Menyiapkan tangkapan layar perangkat...'
    );
    setIsExecuting(true);
    try {
      await waitBriefUiBeat();
      progressProcess(nId, 'Mengambil gambar layar & menarik file PNG...', 55);
      const pngBytes = await client.captureScreenshot();
      const blob = new Blob([pngBytes.slice().buffer], { type: 'image/png' });
      const nextUrl = URL.createObjectURL(blob);
      setScreenshotUrl((prev) => {
        if (prev) URL.revokeObjectURL(prev);
        return nextUrl;
      });
      const summary = `Screenshot layar berhasil ditangkap (${formatBytes(pngBytes.length)}).`;
      appendLog('screencap -p', summary, 'ok');
      finishProcess(nId, 'success', summary);
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Gagal mengambil screenshot.';
      appendLog('screencap -p', msg, 'error');
      finishProcess(nId, 'error', msg);
    } finally {
      setIsExecuting(false);
    }
  };

  const handleReboot = async (target: 'system' | 'recovery' | 'bootloader') => {
    const client = adbRef.current;
    if (!client || !client.isConnected()) return;
    const label =
      target === 'system'
        ? 'Restart HP Normal'
        : target === 'recovery'
        ? 'Reboot ke Recovery'
        : 'Reboot ke Fastboot';
    const confirmed = await confirmAction({
      title: 'Konfirmasi Reboot Perangkat?',
      message: `Perangkat Android Anda akan menjalankan perintah "${label}". Koneksi WebUSB akan terputus sementara HP menyala ulang.`,
      details: `adb reboot${target === 'system' ? '' : ` ${target}`}`,
      confirmLabel: 'Ya, Reboot Sekarang',
      tone: 'danger',
    });
    if (!confirmed) return;
    const nId = startProcess(label, 'Menyiapkan perintah reboot ke perangkat...');
    setIsExecuting(true);
    try {
      await waitBriefUiBeat();
      progressProcess(nId, 'Mengirim sinyal reboot melalui WebUSB...', 60);
      await client.rebootDevice(target);
      adbRef.current = null;
      resetDeviceSessionStates();
      const msg =
        'Perintah reboot dikirim ke perangkat Android. Hubungkan ulang USB setelah HP menyala.';
      appendLog(`adb reboot ${target === 'system' ? '' : target}`.trim(), msg, 'ok');
      finishProcess(nId, 'success', msg);
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Gagal mengirim perintah reboot.';
      appendLog(`adb reboot ${target}`, msg, 'error');
      finishProcess(nId, 'error', msg);
    } finally {
      setIsExecuting(false);
    }
  };

  const handleScanJunk = async () => {
    const client = adbRef.current;
    if (!client || !client.isConnected()) return;
    const confirmed = await confirmAction({
      title: 'Pindai Folder Sampah & Log?',
      message:
        'Aplikasi akan memeriksa folder log MIUI/MediaTek serta folder sisa aplikasi yang sudah dihapus di memori internal.',
      confirmLabel: 'Mulai Pemindaian',
    });
    if (!confirmed) return;
    const nId = startProcess(
      'Pindai Folder Sampah & Log',
      'Menyiapkan pemeriksaan log debug MIUI & folder yatim...'
    );
    setIsExecuting(true);
    try {
      await waitBriefUiBeat();
      progressProcess(
        nId,
        'Memeriksa MIUI/debug_log, mtklog & /sdcard/Android/data...',
        55
      );
      const found = await client.scanJunkFolders(installedPackages);
      setJunkItems(found);
      const totalKb = found.reduce((s, item) => s + item.sizeKb, 0);
      const summary = `Ditemukan ${found.length} folder sisa/log (${formatBytes(totalKb * 1024)}).`;
      appendLog('scan junk & orphan folders', summary, 'info');
      finishProcess(nId, 'success', summary);
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Gagal memindai folder sampah.';
      appendLog('scan junk', msg, 'error');
      finishProcess(nId, 'error', msg);
    } finally {
      setIsExecuting(false);
    }
  };

  const handleCleanJunkPaths = async (paths: string[]) => {
    const client = adbRef.current;
    if (!client || !client.isConnected() || paths.length === 0) return;

    const safePaths = paths.filter(
      (p) =>
        p.startsWith('/sdcard/') &&
        p !== '/sdcard/' &&
        p !== '/sdcard/Android/data' &&
        p !== '/sdcard/Android/data/' &&
        !p.includes('"') &&
        !p.includes('..')
    );
    if (safePaths.length === 0) return;

    const confirmed = await confirmAction({
      title: 'Hapus Permanen Folder Sampah?',
      message: `Sebanyak ${safePaths.length} folder sampah/log akan dihapus permanen dari memori HP dan tidak dapat dikembalikan.`,
      details: safePaths.join('\n'),
      confirmLabel: 'Hapus Permanen',
      tone: 'danger',
    });
    if (!confirmed) return;

    const nId = startProcess(
      `Bersihkan ${safePaths.length} Folder Sampah`,
      'Menyiapkan penghapusan folder log & sisa aplikasi...'
    );
    setIsExecuting(true);
    try {
      await waitBriefUiBeat();
      for (let i = 0; i < safePaths.length; i++) {
        const p = safePaths[i];
        progressProcess(
          nId,
          `Menghapus (${i + 1}/${safePaths.length}): ${p}`,
          Math.round(((i + 0.5) / safePaths.length) * 90)
        );
        await client.shell(`rm -rf "${p}"`);
        appendLog(`rm -rf "${p}"`, 'Folder sampah berhasil dihapus.', 'ok');
      }
      const updated = await client.scanJunkFolders(installedPackages);
      setJunkItems(updated);
      await refreshHealthMetrics(client);
      finishProcess(
        nId,
        'success',
        `${safePaths.length} folder sampah berhasil dibersihkan dari memori HP.`
      );
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Gagal membersihkan folder.';
      appendLog('clean junk', msg, 'error');
      finishProcess(nId, 'error', msg);
    } finally {
      setIsExecuting(false);
    }
  };

  const handleBatchInstallApks = async (
    fileList: FileList
  ): Promise<Array<{ filename: string; ok: boolean; message: string }>> => {
    const client = adbRef.current;
    if (!client || !client.isConnected()) return [];

    const files = Array.from(fileList);
    if (files.length === 0) return [];
    const confirmed = await confirmAction({
      title: 'Instal Massal File .APK?',
      message: `Sebanyak ${files.length} file APK dari komputer akan dikirim dan dipasang langsung ke perangkat Android Anda via ADB.`,
      details: files
        .map((f) => `${f.name} (${formatBytes(f.size)})`)
        .join('\n'),
      confirmLabel: 'Mulai Sideload',
    });
    if (!confirmed) return [];
    const results: Array<{ filename: string; ok: boolean; message: string }> = [];
    const nId = startProcess(
      `Sideload Massal (${files.length} APK)`,
      'Menyiapkan pengiriman file APK ke perangkat Android...'
    );
    setIsExecuting(true);

    try {
      await waitBriefUiBeat();
      let okCount = 0;
      for (let i = 0; i < files.length; i++) {
        const file = files[i];
        const pct = Math.round(((i + 0.3) / files.length) * 100);
        try {
          const msgProgress = `Memasang APK (${i + 1}/${files.length}): ${file.name}...`;
          setBackupProgressText(msgProgress);
          progressProcess(nId, msgProgress, pct);
          const data = new Uint8Array(await file.arrayBuffer());
          const out = await client.installApkFiles(
            [{ filename: file.name, data }],
            undefined,
            (msg) => {
              setBackupProgressText(msg);
              progressProcess(nId, msg, pct);
            }
          );
          appendLog(`pm install ${file.name}`, out, 'ok');
          results.push({ filename: file.name, ok: true, message: out });
          okCount++;
        } catch (err) {
          const msg =
            err instanceof Error ? err.message : 'Gagal menginstal APK.';
          appendLog(`pm install ${file.name}`, msg, 'error');
          results.push({ filename: file.name, ok: false, message: msg });
        }
      }
      await scanInstalledPackages(client);
      finishProcess(
        nId,
        okCount > 0 ? 'success' : 'error',
        `Sideload selesai: ${okCount} dari ${files.length} APK berhasil terpasang.`
      );
      return results;
    } finally {
      setBackupProgressText(null);
      setIsExecuting(false);
    }
  };

  const handleBatchInstallApkBundles = async (
    bundles: ParsedApkBundleItem[]
  ): Promise<Array<{ filename: string; ok: boolean; message: string }>> => {
    const client = adbRef.current;
    if (!client || !client.isConnected() || bundles.length === 0) return [];

    const totalSplits = bundles.reduce((sum, b) => sum + b.splits.length, 0);
    const totalBytes = bundles.reduce((sum, b) => sum + b.totalBytes, 0);

    const confirmed = await confirmAction({
      title: `Instal ${bundles.length} Bundel / File APK (${totalSplits} split)?`,
      message:
        'Seluruh APK dan bundel Split-APK (.apkm/.xapk/.apks) dalam antrean akan dikirim dan dipasang ke perangkat Android Anda lewat sesi pm install WebUSB.',
      details: `${bundles
        .map(
          (b) =>
            `${b.bundleName} (${b.kind === 'split-bundle' ? `${b.splits.length} splits` : 'APK'}, ${formatBytes(b.totalBytes)})`
        )
        .join('\n')}\n\nTotal ukuran: ${formatBytes(totalBytes)}`,
      confirmLabel: 'Instal Semua Antrean',
    });
    if (!confirmed) return [];

    const results: Array<{ filename: string; ok: boolean; message: string }> = [];
    const nId = startProcess(
      `Batch Split-APK Installer (${bundles.length} item)`,
      'Menyiapkan instalasi bundel & APK ke perangkat Android...'
    );
    setIsExecuting(true);

    try {
      await waitBriefUiBeat();
      let okCount = 0;
      for (let i = 0; i < bundles.length; i++) {
        const bundle = bundles[i];
        const pct = Math.round(((i + 0.3) / bundles.length) * 100);
        try {
          const msgProgress = `Memasang (${i + 1}/${bundles.length}): ${bundle.bundleName}...`;
          setBackupProgressText(msgProgress);
          progressProcess(nId, msgProgress, pct);
          const out = await client.installApkFiles(
            bundle.splits,
            bundle.packageId,
            (msg) => {
              setBackupProgressText(msg);
              progressProcess(nId, msg, pct);
            }
          );
          appendLog(`pm install ${bundle.bundleName}`, out, 'ok');
          results.push({ filename: bundle.bundleName, ok: true, message: out });
          okCount++;
        } catch (err) {
          const msg =
            err instanceof Error ? err.message : 'Gagal memasang bundel APK.';
          appendLog(`pm install ${bundle.bundleName}`, msg, 'error');
          results.push({ filename: bundle.bundleName, ok: false, message: msg });
        }
      }
      await scanInstalledPackages(client);
      finishProcess(
        nId,
        okCount > 0 ? 'success' : 'error',
        `Sideload Split-APK selesai: ${okCount} dari ${bundles.length} bundel berhasil terpasang.`
      );
      return results;
    } finally {
      setBackupProgressText(null);
      setIsExecuting(false);
    }
  };

  const handleBrowseSdcard = async (path: string) => {
    const client = adbRef.current;
    if (!client || !client.isConnected()) return;
    const nId = startProcess(
      'Buka Folder Memori HP',
      `Menyiapkan pembacaan isi ${path}...`
    );
    setIsExecuting(true);
    try {
      await waitBriefUiBeat(110);
      progressProcess(nId, `Memuat daftar file di ${path}...`, 55);
      const items = await client.listSdcardDirectory(path);
      setCurrentSdcardPath(path);
      setSdCardEntries(items);
      finishProcess(
        nId,
        'success',
        `Menampilkan ${items.length} item di ${path}.`
      );
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Gagal membaca folder memori HP.';
      appendLog(`ls ${path}`, msg, 'error');
      finishProcess(nId, 'error', msg);
    } finally {
      setIsExecuting(false);
    }
  };

  const handleScanQuickFolders = async () => {
    const client = adbRef.current;
    if (!client || !client.isConnected()) return;
    const confirmed = await confirmAction({
      title: 'Hitung Ukuran Folder Memori HP?',
      message:
        'Aplikasi akan menghitung kapasitas folder utama (DCIM, Pictures, Download, WhatsApp, Movies, Documents) di /sdcard.',
      confirmLabel: 'Hitung Ukuran',
    });
    if (!confirmed) return;
    const nId = startProcess(
      'Hitung Ukuran Folder HP',
      'Menyiapkan pemindaian ukuran folder media & dokumen...'
    );
    setIsExecuting(true);
    try {
      await waitBriefUiBeat();
      progressProcess(
        nId,
        'Menghitung kapasitas DCIM, Pictures, Download, WhatsApp...',
        55
      );
      const sizes = await client.getQuickFolderSizes(
        QUICK_MEDIA_FOLDERS.map((f) => f.path)
      );
      setQuickFolderSizes(sizes);
      const summary = `Selesai memindai ukuran ${Object.keys(sizes).length} folder utama.`;
      appendLog('du -sk /sdcard/*', summary, 'info');
      finishProcess(nId, 'success', summary);
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Gagal menghitung ukuran folder.';
      appendLog('du -sk', msg, 'error');
      finishProcess(nId, 'error', msg);
    } finally {
      setIsExecuting(false);
    }
  };

  const handleDownloadSdcardFiles = async (entriesToPull: DeviceFileEntry[]) => {
    const client = adbRef.current;
    if (!client || !client.isConnected() || entriesToPull.length === 0) return;
    const totalSelectedBytes = entriesToPull.reduce(
      (sum, item) => sum + (item.sizeBytes || 0),
      0
    );
    const confirmed = await confirmAction({
      title: 'Unduh File dari Memori HP ke PC?',
      message: `Sebanyak ${entriesToPull.length} file dari perangkat Android Anda akan disalin ke komputer Anda.`,
      details:
        entriesToPull
          .slice(0, 6)
          .map((e) => e.path)
          .join('\n') +
        (entriesToPull.length > 6
          ? `\n...dan ${entriesToPull.length - 6} file lainnya`
          : '') +
        (totalSelectedBytes > 0
          ? `\nPerkiraan total: ${formatBytes(totalSelectedBytes)}`
          : ''),
      confirmLabel: 'Unduh ke PC',
    });
    if (!confirmed) return;
    const nId = startProcess(
      `Unduh File ke PC (${entriesToPull.length} File)`,
      'Menyiapkan penarikan file dari memori internal HP...'
    );
    setIsExecuting(true);
    try {
      await waitBriefUiBeat();
      let totalBytes = 0;
      for (let i = 0; i < entriesToPull.length; i++) {
        const item = entriesToPull[i];
        const statusMsg = `Mengunduh (${i + 1}/${entriesToPull.length}): ${item.name}...`;
        setBackupProgressText(statusMsg);
        progressProcess(
          nId,
          statusMsg,
          Math.round(((i + 0.2) / entriesToPull.length) * 100)
        );
        const bytes = await client.pullFile(item.path, (received) => {
          const progMsg = `Mengunduh ${item.name}: ${formatBytes(received)}...`;
          setBackupProgressText(progMsg);
          progressProcess(
            nId,
            progMsg,
            Math.round(((i + 0.6) / entriesToPull.length) * 100)
          );
        });
        totalBytes += bytes.length;
        downloadBinaryFile(item.name, bytes, 'application/octet-stream');
        appendLog(
          `adb pull ${item.path}`,
          `Berhasil menyalin ${item.name} (${formatBytes(bytes.length)}) ke PC.`,
          'ok'
        );
      }
      finishProcess(
        nId,
        'success',
        `${entriesToPull.length} file (${formatBytes(totalBytes)}) berhasil diunduh ke PC.`
      );
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Gagal mengunduh file dari HP.';
      appendLog('adb pull', msg, 'error');
      finishProcess(nId, 'error', msg);
    } finally {
      setBackupProgressText(null);
      setIsExecuting(false);
    }
  };

  const handleBackupSdcardItemsAsTar = async (
    baseDir: string,
    relativeItems: string[],
    archiveLabel: string
  ) => {
    const client = adbRef.current;
    if (!client || !client.isConnected() || relativeItems.length === 0) return;

    const cleanBase = baseDir.replace(/\/+$/, '') || '/sdcard';
    const prefix =
      cleanBase === '/sdcard' ? '' : `${cleanBase.replace(/^\/sdcard\//, '')}/`;
    const sdcardRelativeItems = relativeItems.map((name) => `${prefix}${name}`);
    const safeLabelPreview = archiveLabel.replace(/[^a-zA-Z0-9_-]/g, '_');

    const confirmed = await confirmAction({
      title: 'Arsipkan & Unduh Folder (.TAR)?',
      message: `Folder/item terpilih (${relativeItems.length} item) akan digabung menjadi satu arsip .tar di perangkat lalu diunduh ke PC.`,
      details: `Arsip: poco-files-${safeLabelPreview}.tar\nSumber: ${baseDir}`,
      confirmLabel: 'Buat Arsip & Unduh',
    });
    if (!confirmed) return;

    const nId = startProcess(
      `Backup Arsip File: ${archiveLabel}`,
      `Menyiapkan arsip .tar untuk ${relativeItems.length} item...`
    );
    setIsExecuting(true);
    try {
      await waitBriefUiBeat();
      progressProcess(nId, 'Mengarsipkan folder di perangkat...', 35);
      const archiveBytes = await client.pullFilesArchiveTar(
        '/sdcard',
        sdcardRelativeItems,
        (msg) => {
          setBackupProgressText(msg);
          progressProcess(nId, msg, 70);
        }
      );
      const safeLabel = archiveLabel.replace(/[^a-zA-Z0-9_-]/g, '_');
      const outName = `poco-files-${safeLabel}.tar`;
      downloadBinaryFile(outName, archiveBytes, 'application/x-tar');
      const summary = `Arsip ${outName} (${formatBytes(archiveBytes.length)}) berhasil diunduh ke PC.`;
      appendLog(`backup-files ${safeLabel}`, summary, 'ok');
      finishProcess(nId, 'success', summary);
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Gagal membuat arsip file.';
      appendLog(`backup-files ${archiveLabel}`, msg, 'error');
      finishProcess(nId, 'error', msg);
    } finally {
      setBackupProgressText(null);
      setIsExecuting(false);
    }
  };

  const handleUploadFilesToPhone = async (
    targetDir: string,
    fileList: FileList
  ) => {
    const client = adbRef.current;
    if (!client || !client.isConnected()) return;
    const files = Array.from(fileList);
    if (files.length === 0) return;

    const cleanDir = targetDir.replace(/\/+$/, '') || '/sdcard';
    const totalBytesToSend = files.reduce((s, f) => s + f.size, 0);
    const confirmed = await confirmAction({
      title: 'Kirim File dari PC ke HP?',
      message: `Sebanyak ${files.length} file (${formatBytes(totalBytesToSend)}) akan dikirim ke folder ${cleanDir} di memori internal HP.`,
      details:
        files
          .slice(0, 6)
          .map((f) => `${f.name} (${formatBytes(f.size)})`)
          .join('\n') +
        (files.length > 6 ? `\n...dan ${files.length - 6} file lainnya` : ''),
      confirmLabel: 'Kirim ke HP',
    });
    if (!confirmed) return;
    const nId = startProcess(
      `Kirim ${files.length} File ke HP`,
      `Menyiapkan pengiriman file ke ${cleanDir}...`
    );
    setIsExecuting(true);
    try {
      await waitBriefUiBeat();
      let totalBytes = 0;
      for (let i = 0; i < files.length; i++) {
        const file = files[i];
        const safeName = file.name.replace(/[/\\"`$]/g, '_');
        const destPath = `${cleanDir}/${safeName}`;
        const statusMsg = `Mengirim (${i + 1}/${files.length}): ${safeName}...`;
        setBackupProgressText(statusMsg);
        progressProcess(
          nId,
          statusMsg,
          Math.round(((i + 0.2) / files.length) * 100)
        );
        const bytes = new Uint8Array(await file.arrayBuffer());
        await client.pushFile(destPath, bytes, (written) => {
          const progMsg = `Mengirim ${safeName}: ${formatBytes(written)}...`;
          setBackupProgressText(progMsg);
          progressProcess(
            nId,
            progMsg,
            Math.round(((i + 0.7) / files.length) * 100)
          );
        });
        totalBytes += bytes.length;
        appendLog(
          `adb push ${destPath}`,
          `Berhasil mengirim ${safeName} (${formatBytes(bytes.length)}) ke perangkat.`,
          'ok'
        );
      }
      const updated = await client.listSdcardDirectory(cleanDir);
      setSdCardEntries(updated);
      finishProcess(
        nId,
        'success',
        `${files.length} file (${formatBytes(totalBytes)}) berhasil dikirim ke ${cleanDir}.`
      );
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Gagal mengirim file ke HP.';
      appendLog('adb push', msg, 'error');
      finishProcess(nId, 'error', msg);
    } finally {
      setBackupProgressText(null);
      setIsExecuting(false);
    }
  };

  const handleRestoreFilesTarToPhone = async (file: File) => {
    const client = adbRef.current;
    if (!client || !client.isConnected()) return;
    const confirmed = await confirmAction({
      title: 'Ekstrak Arsip .TAR ke Memori HP?',
      message:
        'Seluruh isi arsip .tar akan dikirim dan diekstrak ke /sdcard/ di perangkat Android yang sedang terhubung.',
      details: `${file.name} (${formatBytes(file.size)})`,
      confirmLabel: 'Ekstrak ke HP',
    });
    if (!confirmed) return;
    const nId = startProcess(
      `Pulihkan Arsip ke HP: ${file.name}`,
      `Menyiapkan pengiriman ${formatBytes(file.size)} ke /sdcard/...`
    );
    setIsExecuting(true);
    try {
      await waitBriefUiBeat();
      progressProcess(nId, 'Membaca arsip & mengirim ke perangkat...', 35);
      const bytes = new Uint8Array(await file.arrayBuffer());
      const out = await client.restoreFilesArchiveTar(bytes, '/sdcard', (msg) => {
        setBackupProgressText(msg);
        progressProcess(nId, msg, 75);
      });
      appendLog(`restore-files ${file.name}`, out, 'ok');
      const updated = await client.listSdcardDirectory(currentSdcardPath);
      setSdCardEntries(updated);
      finishProcess(nId, 'success', out);
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Gagal mengekstrak arsip ke HP.';
      appendLog(`restore-files ${file.name}`, msg, 'error');
      finishProcess(nId, 'error', msg);
    } finally {
      setBackupProgressText(null);
      setIsExecuting(false);
    }
  };

  const handleScanRamProcesses = async () => {
    const client = adbRef.current;
    if (!client || !client.isConnected()) return;
    const confirmed = await confirmAction({
      title: 'Pindai Proses Rakus RAM & Baterai?',
      message:
        'Aplikasi akan membaca 25 proses teratas yang paling banyak memakan RAM di perangkat Android Anda melalui dumpsys meminfo.',
      confirmLabel: 'Pindai Proses RAM',
    });
    if (!confirmed) return;

    const nId = startProcess(
      'Audit Proses RAM Aktif',
      'Membaca dumpsys meminfo dari perangkat Android...'
    );
    setIsExecuting(true);
    try {
      await waitBriefUiBeat();
      progressProcess(nId, 'Mengurutkan proses berdasarkan pemakaian RAM...', 60);
      const procs = await client.getTopRamProcesses();
      setRamProcesses(procs);
      const topDesc = procs[0]
        ? `Teratas: ${procs[0].packageId} (${procs[0].ramMb.toFixed(1)} MB).`
        : 'Pemindaian selesai.';
      const msg = `Terdeteksi ${procs.length} proses aktif. ${topDesc}`;
      appendLog('dumpsys meminfo (top RAM)', msg, 'info');
      finishProcess(nId, 'success', msg);
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Gagal memindai proses RAM.';
      appendLog('dumpsys meminfo', msg, 'error');
      finishProcess(nId, 'error', msg);
    } finally {
      setIsExecuting(false);
    }
  };

  const handleScanBatteryDiagnostics = async () => {
    const client = adbRef.current;
    if (!client || !client.isConnected()) return;
    const confirmed = await confirmAction({
      title: 'Audit Kesehatan Baterai Detail?',
      message:
        'Aplikasi akan membaca sensor kernel baterai, siklus pengisian, estimasi kapasitas mAh tersisa, serta daftar aplikasi paling boros daya.',
      confirmLabel: 'Mulai Audit Baterai',
    });
    if (!confirmed) return;

    const nId = startProcess(
      'Audit Kesehatan Baterai',
      'Membaca dumpsys battery, sensor kernel & batterystats...'
    );
    setIsExecuting(true);
    try {
      await waitBriefUiBeat();
      progressProcess(nId, 'Menghitung kapasitas & pemakaian daya per aplikasi...', 60);
      const data = await client.getBatteryDiagnostics();
      setBatteryDiagnostics(data);
      const summary = `Kesehatan: ${data.healthPercent !== null ? `${data.healthPercent}%` : data.healthText}, Siklus: ${data.cycleCount ?? '-'}.`;
      appendLog('audit baterai detail', summary, 'info');
      finishProcess(nId, 'success', summary);
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Gagal membaca diagnostik baterai.';
      appendLog('audit baterai', msg, 'error');
      finishProcess(nId, 'error', msg);
    } finally {
      setIsExecuting(false);
    }
  };

  const handleFetchLogcat = async (silent = false) => {
    const client = adbRef.current;
    if (!client || !client.isConnected()) return;

    if (!silent) {
      const confirmed = await confirmAction({
        title: 'Ambil Live Logcat Sistem?',
        message:
          'Aplikasi akan membaca 300 baris log sistem Android terbaru untuk mendeteksi error dan crash aplikasi.',
        confirmLabel: 'Ambil Logcat',
      });
      if (!confirmed) return;
    }

    const nId = silent
      ? null
      : startProcess('Ambil Live Logcat', 'Membaca buffer logcat perangkat...');
    if (!silent) setIsExecuting(true);
    try {
      if (!silent) await waitBriefUiBeat(90);
      if (nId) progressProcess(nId, 'Memfilter error & indikasi crash/ANR...', 60);
      const rows = await client.readLogcatSnapshot({ limit: 300 });
      setLogcatEntries(rows);
      const crashCount = rows.filter((r) => r.isCrash).length;
      if (nId) {
        const msg = `Terbaca ${rows.length} baris log (${crashCount} indikasi crash/ANR).`;
        appendLog('logcat -d -t 300', msg, 'info');
        finishProcess(nId, 'success', msg);
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Gagal membaca logcat.';
      if (nId) {
        appendLog('logcat', msg, 'error');
        finishProcess(nId, 'error', msg);
      }
    } finally {
      if (!silent) setIsExecuting(false);
    }
  };

  const handleClearLogcat = async () => {
    const client = adbRef.current;
    if (!client || !client.isConnected()) return;
    const confirmed = await confirmAction({
      title: 'Bersihkan Buffer Logcat HP?',
      message:
        'Seluruh isi buffer logcat sementara di memori sistem perangkat Android Anda akan dikosongkan agar memudahkan pelacakan crash baru.',
      confirmLabel: 'Bersihkan Buffer',
      tone: 'danger',
    });
    if (!confirmed) return;

    const nId = startProcess('Bersihkan Buffer Logcat', 'Menjalankan logcat -c...');
    setIsExecuting(true);
    try {
      await waitBriefUiBeat(90);
      progressProcess(nId, 'Mengosongkan ring buffer Android...', 60);
      await client.clearLogcatBuffer();
      setLogcatEntries([]);
      appendLog('logcat -c', 'Buffer logcat berhasil dikosongkan.', 'ok');
      finishProcess(nId, 'success', 'Buffer logcat berhasil dikosongkan.');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Gagal membersihkan logcat.';
      appendLog('logcat -c', msg, 'error');
      finishProcess(nId, 'error', msg);
    } finally {
      setIsExecuting(false);
    }
  };

  const handleInspectAppOps = async (pkgId: string): Promise<AppOpEntry[]> => {
    const client = adbRef.current;
    if (!client || !client.isConnected()) return [];
    const nId = startProcess(
      `Audit AppOps: ${pkgId}`,
      `Membaca izin aktif untuk ${pkgId}...`
    );
    setIsExecuting(true);
    try {
      await waitBriefUiBeat(90);
      progressProcess(nId, `Menjalankan cmd appops get ${pkgId}...`, 60);
      const ops = await client.inspectPackageAppOps(pkgId);
      appendLog(`cmd appops get ${pkgId}`, `Terbaca ${ops.length} izin sensitif.`, 'info');
      finishProcess(nId, 'success', `Status AppOps untuk ${pkgId} berhasil dibaca.`);
      return ops;
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Gagal membaca AppOps.';
      appendLog(`cmd appops get ${pkgId}`, msg, 'error');
      finishProcess(nId, 'error', msg);
      return [];
    } finally {
      setIsExecuting(false);
    }
  };

  const handleToggleAppOp = async (
    pkgId: string,
    op: string,
    mode: 'allow' | 'ignore'
  ): Promise<boolean> => {
    const client = adbRef.current;
    if (!client || !client.isConnected()) return false;
    const confirmed = await confirmAction({
      title: mode === 'ignore' ? 'Blokir Izin Aplikasi?' : 'Izinkan Izin Aplikasi?',
      message: `Izin ${op} untuk ${pkgId} akan diubah menjadi ${mode.toUpperCase()} melalui ADB AppOps.`,
      confirmLabel: mode === 'ignore' ? 'Blokir Izin' : 'Izinkan',
      tone: mode === 'ignore' ? 'danger' : 'default',
    });
    if (!confirmed) return false;

    const nId = startProcess(
      `Ubah AppOps (${pkgId})`,
      `Mengatur ${op} -> ${mode}...`
    );
    setIsExecuting(true);
    try {
      await waitBriefUiBeat(80);
      progressProcess(nId, `cmd appops set ${pkgId} ${op} ${mode}`, 60);
      await client.setPackageAppOp(pkgId, op, mode);
      appendLog(`cmd appops set ${pkgId} ${op} ${mode}`, 'Berhasil diperbarui.', 'ok');
      finishProcess(nId, 'success', `${op} untuk ${pkgId} diubah ke ${mode}.`);
      return true;
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Gagal mengubah status AppOps.';
      appendLog(`appops set ${pkgId}`, msg, 'error');
      finishProcess(nId, 'error', msg);
      return false;
    } finally {
      setIsExecuting(false);
    }
  };

  const handleCheckNetworkStatus = async () => {
    const client = adbRef.current;
    if (!client || !client.isConnected()) return;
    const confirmed = await confirmAction({
      title: 'Periksa Status DNS & IP HP?',
      message:
        'Aplikasi akan membaca pengaturan Private DNS aktif, IP Wi-Fi, dan status scan latar belakang di perangkat Android Anda.',
      confirmLabel: 'Periksa Sekarang',
    });
    if (!confirmed) return;

    const nId = startProcess(
      'Cek Status DNS & Jaringan',
      'Membaca konfigurasi Private DNS dan ip addr wlan0...'
    );
    setIsExecuting(true);
    try {
      await waitBriefUiBeat();
      progressProcess(nId, 'Mengambil parameter jaringan perangkat...', 60);
      const st = await client.getNetworkAndDnsStatus();
      setNetworkDnsStatus(st);
      const summary = `DNS: ${st.dnsMode}${st.dnsSpecifier && st.dnsSpecifier !== '-' ? ` (${st.dnsSpecifier})` : ''}, Wi-Fi IP: ${st.wifiIp ?? 'Tidak terhubung'}.`;
      appendLog('status dns & jaringan', summary, 'info');
      finishProcess(nId, 'success', summary);
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Gagal membaca status jaringan HP.';
      appendLog('status dns & jaringan', msg, 'error');
      finishProcess(nId, 'error', msg);
    } finally {
      setIsExecuting(false);
    }
  };

  const handleApplyPrivateDns = async (
    hostname: string | null,
    label: string
  ) => {
    const commands = hostname
      ? [
          'settings put global private_dns_mode hostname',
          `settings put global private_dns_specifier ${hostname}`,
        ]
      : ['settings put global private_dns_mode off'];
    await handleRunRawCommands(label, commands);
    const client = adbRef.current;
    if (client && client.isConnected()) {
      try {
        const st = await client.getNetworkAndDnsStatus();
        setNetworkDnsStatus(st);
      } catch {
        // Ignore follow-up read error
      }
    }
  };

  const handleRunTerminalCommand = async (
    rawCmd: string
  ): Promise<string | null> => {
    const client = adbRef.current;
    if (!client || !client.isConnected()) return null;

    const validation = validateTerminalShellCommand(
      rawCmd,
      securityConfig.strictTerminalGuard
    );
    if (!validation.ok) {
      const nId = startProcess('Pemeriksaan Keamanan Shell', 'Memvalidasi perintah...');
      appendLog(rawCmd.trim() || 'shell', validation.reason || 'Perintah diblokir.', 'error');
      finishProcess(
        nId,
        'error',
        validation.reason || 'Perintah diblokir oleh kebijakan keamanan.'
      );
      return `DIBLOKIR KEAMANAN: ${validation.reason}`;
    }

    const cleanCmd = validation.cleanCmd;
    const isDangerous = /\b(rm\s|uninstall|format|reboot|wipe)\b/i.test(
      cleanCmd
    );
    const confirmed = await confirmAction({
      title: 'Jalankan Perintah ADB Shell?',
      message:
        'Perintah di bawah akan dijalankan langsung di shell perangkat Android Anda.',
      details: cleanCmd,
      confirmLabel: 'Jalankan Perintah',
      tone: isDangerous ? 'danger' : 'default',
    });
    if (!confirmed) return null;

    const nId = startProcess(
      'Terminal ADB Shell',
      `Menyiapkan perintah: ${cleanCmd}`
    );
    setIsExecuting(true);
    try {
      await waitBriefUiBeat(90);
      progressProcess(nId, `Menjalankan ${cleanCmd}...`, 55);
      const out = await client.shell(cleanCmd);
      appendLog(cleanCmd, out || '(Selesai tanpa output teks)', 'ok');
      finishProcess(nId, 'success', `Perintah "${cleanCmd}" selesai dijalankan.`);
      return out || '(Selesai tanpa output teks)';
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Gagal menjalankan perintah shell.';
      appendLog(cleanCmd, msg, 'error');
      finishProcess(nId, 'error', msg);
      return `ERROR: ${msg}`;
    } finally {
      setIsExecuting(false);
    }
  };

  const handlePanicWipeLocalData = async () => {
    const confirmed = await confirmAction({
      title: 'Hapus Permanen Seluruh Data Lokal & Kunci?',
      message:
        'Seluruh cadangan APK & data (.tar), daftar paket kustom, log terminal, kunci RSA WebUSB, dan pengaturan PIN akan dihapus bersih dari browser ini.',
      confirmLabel: 'Hapus Bersih Sekarang',
      tone: 'danger',
    });
    if (!confirmed) return;

    const nId = startProcess(
      'Pembersihan Data Lokal Darurat',
      'Memutuskan sesi USB & menghapus penyimpanan lokal...'
    );
    try {
      await waitBriefUiBeat(110);
      progressProcess(nId, 'Menghapus database IndexedDB & kunci RSA...', 45);
      if (adbRef.current) {
        await adbRef.current.disconnect();
        adbRef.current = null;
      }
      resetDeviceSessionStates();
      await Promise.all([clearAllApkBackups(), clearAllAppDataBackups()]);
      await reloadBackups();

      progressProcess(nId, 'Mengosongkan preferensi lokal & log...', 80);
      Object.values(STORAGE_KEYS).forEach((k) => {
        try {
          localStorage.removeItem(k);
        } catch {
          // Ignore
        }
      });
      try {
        localStorage.removeItem('poco_debloater_adb_rsa_v1');
        localStorage.removeItem(APP_SNAPSHOTS_STORAGE_KEY);
        localStorage.removeItem(GAMING_SESSION_REPORTS_STORAGE_KEY);
        localStorage.removeItem(SYSTEM_SNAPSHOTS_STORAGE_KEY);
      } catch {
        // Ignore
      }
      clearSecurityLockConfig();
      const freshSec = loadSecurityLockConfig();
      setSecurityConfig(freshSec);
      setIsAppLocked(false);
      setCustomPackages([]);
      setSelectedIds(getPresetIds('recommended', model));
      setCompletedAdSteps([]);
      setDebloatTelemetryHistory([]);
      setLogs([]);

      finishProcess(
        nId,
        'success',
        'Seluruh data lokal, cadangan APK/data, dan kunci RSA WebUSB berhasil dihapus bersih.'
      );
    } catch (err) {
      finishProcess(
        nId,
        'error',
        err instanceof Error ? err.message : 'Gagal membersihkan data lokal.'
      );
    }
  };

  const handleExportInstalledInventory = async (format: 'csv' | 'txt') => {
    if (!installedPackages) return;
    const confirmed = await confirmAction({
      title: `Ekspor Daftar Aplikasi Terpasang (.${format.toUpperCase()})?`,
      message: `Daftar seluruh ${installedPackages.size} aplikasi pengguna dan sistem dari HP beserta lokasi APK akan diekspor ke komputer Anda.`,
      details: `Format: .${format.toUpperCase()}\nNama file: android-debloater-${model}-aplikasi-terpasang.${format}`,
      confirmLabel: `Ekspor .${format.toUpperCase()}`,
    });
    if (!confirmed) return;

    const nId = startProcess(
      `Ekspor Daftar Aplikasi (.${format.toUpperCase()})`,
      'Mengumpulkan metadata nama, tipe, status, dan path APK...'
    );
    setIsExecuting(true);
    try {
      await waitBriefUiBeat();
      const apkPathMap = new Map<string, string>();
      const client = adbRef.current;
      if (client && client.isConnected()) {
        progressProcess(
          nId,
          'Membaca lokasi file APK (pm list packages -f)...',
          45
        );
        try {
          const withPaths = await client.getInstalledPackagesWithPaths();
          withPaths.forEach((item) =>
            apkPathMap.set(item.packageId, item.apkPath)
          );
        } catch {
          // Fallback without paths if shell fails
        }
      }

      progressProcess(nId, `Menyusun dokumen .${format.toUpperCase()}...`, 80);
      const pkgMap = new Map(allPackages.map((p) => [p.id, p]));
      const bgMap = new Map(
        COMMON_BACKGROUND_TARGETS.map((p) => [p.id, p.name])
      );

      const records = Array.from(installedPackages)
        .map((id) => {
          const curated = pkgMap.get(id);
          const name = curated?.name ?? bgMap.get(id) ?? id;
          const isUser = userPackages ? userPackages.has(id) : false;
          const tipe = isUser ? 'Pengguna' : 'Sistem';
          const safety = curated ? SAFETY_LABELS[curated.safety] : 'Non-kurasi';
          const apkPath = apkPathMap.get(id) ?? '-';
          return { id, name, tipe, safety, apkPath };
        })
        .sort((a, b) => a.name.localeCompare(b.name, 'id-ID'));

      const filename = `android-debloater-${model}-aplikasi-terpasang.${format}`;
      if (format === 'csv') {
        const header = 'Nama Aplikasi,Package ID,Tipe,Status Kurasi,Path APK';
        const lines = records.map((r) =>
          [
            escapeCsvCell(r.name),
            escapeCsvCell(r.id),
            escapeCsvCell(r.tipe),
            escapeCsvCell(r.safety),
            escapeCsvCell(r.apkPath),
          ].join(',')
        );
        downloadTextFile(filename, [header, ...lines].join('\n'));
      } else {
        const lines = [
          `DAFTAR APLIKASI TERPASANG - ANDROID DEBLOATER PRO (${model.toUpperCase()})`,
          `Diekspor pada: ${new Date().toLocaleString('id-ID')}`,
          `Total Paket: ${records.length} (${userPackages?.size ?? 0} Pengguna, ${systemPackages?.size ?? 0} Sistem)`,
          '='.repeat(72),
          '',
          ...records.map(
            (r, i) =>
              `${String(i + 1).padStart(3, '0')}. ${r.name}\n     Package : ${r.id}\n     Tipe    : ${r.tipe} | Status: ${r.safety}\n     APK     : ${r.apkPath}`
          ),
        ];
        downloadTextFile(filename, lines.join('\n'));
      }

      appendLog(
        `ekspor aplikasi (${format})`,
        `Berhasil mengekspor ${records.length} aplikasi terpasang ke ${filename}.`,
        'ok'
      );
      finishProcess(
        nId,
        'success',
        `Berhasil mengekspor ${records.length} aplikasi terpasang ke ${filename}.`
      );
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Gagal mengekspor daftar aplikasi.';
      finishProcess(nId, 'error', msg);
    } finally {
      setIsExecuting(false);
    }
  };

  const handleCaptureMirrorFrame = useCallback(async (silent = false) => {
    const client = adbRef.current;
    if (!client || !client.isConnected()) return;

    const nId = silent
      ? null
      : startProcess(
          'Tangkap Frame Mirror Layar',
          'Mengambil pratinjau layar perangkat Android...'
        );
    if (!silent) setIsExecuting(true);
    try {
      if (!silent) await waitBriefUiBeat(70);
      const pngBytes = await client.captureScreenshot();
      const blob = new Blob([pngBytes.slice().buffer], { type: 'image/png' });
      const nextUrl = URL.createObjectURL(blob);
      setScreenshotUrl((prev) => {
        if (prev) URL.revokeObjectURL(prev);
        return nextUrl;
      });
      if (nId) {
        finishProcess(
          nId,
          'success',
          `Frame layar diperbarui (${formatBytes(pngBytes.length)}).`
        );
      }
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Gagal menangkap frame layar.';
      if (nId) {
        appendLog('mirror screencap', msg, 'error');
        finishProcess(nId, 'error', msg);
      }
    } finally {
      if (!silent) setIsExecuting(false);
    }
  }, [finishProcess, startProcess]);

  const handleSendTouchTap = async (x: number, y: number) => {
    const client = adbRef.current;
    if (!client || !client.isConnected()) return;
    try {
      await client.sendTap(x, y);
      appendLog(`input tap ${x} ${y}`, 'Ketukan sentuh dikirim ke layar HP.', 'ok');
    } catch (err) {
      appendLog(
        `input tap ${x} ${y}`,
        err instanceof Error ? err.message : 'Gagal mengirim sentuhan.',
        'error'
      );
    }
  };

  const handleSendTouchSwipe = async (
    x1: number,
    y1: number,
    x2: number,
    y2: number
  ) => {
    const client = adbRef.current;
    if (!client || !client.isConnected()) return;
    try {
      await client.sendSwipe(x1, y1, x2, y2, 240);
      appendLog(
        `input swipe ${x1} ${y1} ${x2} ${y2}`,
        'Gerakan geser dikirim ke layar HP.',
        'ok'
      );
    } catch (err) {
      appendLog(
        `input swipe ${x1} ${y1} ${x2} ${y2}`,
        err instanceof Error ? err.message : 'Gagal mengirim swipe.',
        'error'
      );
    }
  };

  const handleEnableWirelessAdb = async (port: number) => {
    const client = adbRef.current;
    if (!client || !client.isConnected()) return;
    const confirmed = await confirmAction({
      title: `Aktifkan Wireless ADB pada Port ${port}?`,
      message:
        'Daemon ADB di perangkat Android Anda akan dialihkan ke mode TCP/IP agar Anda dapat mencabut kabel USB dan terhubung lewat Wi-Fi dari komputer.',
      details: `adb tcpip ${port}`,
      confirmLabel: 'Aktifkan Wireless ADB',
    });
    if (!confirmed) return;

    const nId = startProcess(
      'Aktifkan Wireless ADB (Wi-Fi)',
      `Membaca IP Wi-Fi & mengaktifkan adb tcpip ${port}...`
    );
    setIsExecuting(true);
    try {
      await waitBriefUiBeat();
      progressProcess(nId, `Mengirim paket tcpip:${port} ke perangkat...`, 60);
      const res = await client.enableTcpipMode(port);
      setWirelessAdbInfo(res);
      const summary = `${res.message}${res.wifiIp ? ` (IP: ${res.wifiIp}:${res.port})` : ''}`;
      appendLog(`adb tcpip ${res.port}`, summary, 'ok');
      finishProcess(nId, 'success', summary);
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Gagal mengaktifkan Wireless ADB.';
      appendLog(`adb tcpip ${port}`, msg, 'error');
      finishProcess(nId, 'error', msg);
    } finally {
      setIsExecuting(false);
    }
  };

  const handleRunPingTest = async (host: string) => {
    const client = adbRef.current;
    if (!client || !client.isConnected()) return;
    const confirmed = await confirmAction({
      title: `Tes Latensi Ping ke "${host}"?`,
      message:
        'Perangkat Android Anda akan mengirim 3 paket ping ICMP melalui koneksi Wi-Fi/seluler aktif untuk mengecek kestabilan DNS & jaringan.',
      details: `ping -c 3 -W 2 ${host}`,
      confirmLabel: 'Jalankan Tes Ping',
    });
    if (!confirmed) return;

    const nId = startProcess(
      `Tes Ping Jaringan (${host})`,
      `Mengirim ping dari HP ke ${host}...`
    );
    setIsExecuting(true);
    try {
      await waitBriefUiBeat();
      progressProcess(nId, `Menunggu balasan ICMP dari ${host}...`, 60);
      const out = await client.testDeviceNetworkPing(host);
      setPingOutput(out || '(Tidak ada output ping)');
      appendLog(`ping -c 3 ${host}`, out || 'Selesai', 'info');
      finishProcess(nId, 'success', `Tes ping ke ${host} selesai.`);
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Gagal menjalankan tes ping.';
      setPingOutput(`ERROR: ${msg}`);
      appendLog(`ping ${host}`, msg, 'error');
      finishProcess(nId, 'error', msg);
    } finally {
      setIsExecuting(false);
    }
  };

  const handleSampleThermalFps = useCallback(
    async (silent = false) => {
      const client = adbRef.current;
      if (!client || !client.isConnected()) return;

      const nId = silent
        ? null
        : startProcess(
            'Ukur FPS & Suhu Thermal',
            'Membaca SurfaceFlinger, sensor thermal & clock CPU...'
          );
      if (!silent) setIsExecuting(true);
      try {
        if (!silent) await waitBriefUiBeat(70);
        const snap = await client.getThermalAndFpsTelemetry();
        const nowMs = snap.capturedAtMs ?? Date.now();
        const stampedSnap: ThermalFpsSnapshot = {
          ...snap,
          capturedAtMs: nowMs,
        };
        setThermalFps(stampedSnap);
        setThermalHistory((prev) => {
          const next =
            prev.length > 0 &&
            prev[prev.length - 1].timestamp === stampedSnap.timestamp
              ? [...prev.slice(0, -1), stampedSnap]
              : [...prev, stampedSnap];
          return pruneThermalHistory30m(next, nowMs);
        });
        if (nId) {
          const msg = `FPS: ${snap.estimatedFps ?? '-'} · Suhu SoC: ${snap.socTempC ?? '-'}°C · Baterai: ${snap.batteryTempC ?? '-'}°C`;
          appendLog('SurfaceFlinger & thermal_zone', msg, 'info');
          finishProcess(nId, 'success', msg);
        }
      } catch (err) {
        const msg =
          err instanceof Error
            ? err.message
            : 'Gagal membaca telemetri FPS & suhu.';
        if (nId) {
          appendLog('thermal/fps telemetry', msg, 'error');
          finishProcess(nId, 'error', msg);
        }
      } finally {
        if (!silent) setIsExecuting(false);
      }
    },
    [finishProcess, startProcess]
  );

  const handleSampleDebloatTelemetry = useCallback(
    async (silent = false) => {
      const client = adbRef.current;
      if (!client || !client.isConnected()) return;

      const nId = silent
        ? null
        : startProcess(
            'Ukur RAM & Suhu SoC Debloat',
            'Membaca /proc/meminfo dan sensor suhu SoC via WebUSB ADB...'
          );
      if (!silent) setIsExecuting(true);
      try {
        if (!silent) await waitBriefUiBeat(70);
        const point = await recordDebloatTelemetryPoint(client, {
          eventKind: 'sample',
        });
        if (!point) {
          throw new Error('Sensor RAM / SoC tidak merespons.');
        }
        if (nId) {
          const msg = `RAM: ${point.memUsedMb ?? '-'} / ${point.memTotalMb ?? '-'} MB (${point.memUsedPct ?? '-'}%) · SoC: ${point.socTempC ?? '-'}°C`;
          appendLog('/proc/meminfo & thermal_zone', msg, 'info');
          finishProcess(nId, 'success', msg);
        }
      } catch (err) {
        const msg =
          err instanceof Error
            ? err.message
            : 'Gagal membaca telemetri RAM & SoC.';
        if (nId) {
          appendLog('debloat ram/soc telemetry', msg, 'error');
          finishProcess(nId, 'error', msg);
        }
      } finally {
        if (!silent) setIsExecuting(false);
      }
    },
    [finishProcess, recordDebloatTelemetryPoint, startProcess]
  );

  const handleResetDebloatTelemetry = useCallback(() => {
    setDebloatTelemetryHistory([]);
  }, []);

  const handleSampleCharging = useCallback(
    async (silent = false) => {
      const client = adbRef.current;
      if (!client || !client.isConnected()) return;

      const nId = silent
        ? null
        : startProcess(
            'Ukur Daya Pengisian 33W',
            'Membaca sensor arus, tegangan, watt & suhu baterai...'
          );
      if (!silent) setIsExecuting(true);
      try {
        if (!silent) await waitBriefUiBeat(70);
        const snap = await client.getChargingTelemetrySample();
        setChargingSample(snap);
        setChargingHistory((prev) => {
          const next =
            prev.length > 0 &&
            prev[prev.length - 1].timestamp === snap.timestamp
              ? [...prev.slice(0, -1), snap]
              : [...prev, snap];
          return pruneChargingHistory30m(next, snap.capturedAtMs);
        });
        if (nId) {
          const msg = `${snap.wattageW !== null ? `${snap.wattageW.toFixed(1)}W` : '-'} · ${snap.currentMa ?? '-'} mA · ${snap.level ?? '-'}% (${snap.chargeProtocol})`;
          appendLog('charging 33W sample', msg, 'info');
          finishProcess(nId, 'success', msg);
        }
      } catch (err) {
        const msg =
          err instanceof Error
            ? err.message
            : 'Gagal membaca telemetri pengisian daya.';
        if (nId) {
          appendLog('charging telemetry', msg, 'error');
          finishProcess(nId, 'error', msg);
        }
      } finally {
        if (!silent) setIsExecuting(false);
      }
    },
    [finishProcess, startProcess]
  );

  const handleResetChargingHistory = useCallback(() => {
    setChargingHistory([]);
    setChargingSample(null);
    try {
      localStorage.removeItem(STORAGE_KEYS.chargingHistory30m);
    } catch {
      // Ignore storage errors
    }
  }, []);

  const handleCaptureSystemSnapshot = useCallback(
    async (customLabel?: string): Promise<SystemSettingsSnapshot | null> => {
      const client = adbRef.current;
      if (!client || !client.isConnected()) return null;

      const nId = startProcess(
        'Ambil Snapshot Pengaturan Sistem',
        'Membaca DPI, resolusi, refresh rate, animasi, dan DNS...'
      );
      setIsExecuting(true);
      try {
        await waitBriefUiBeat(80);
        const rawSnap = await client.captureSystemSettingsSnapshot();
        const snap: SystemSettingsSnapshot = customLabel?.trim()
          ? { ...rawSnap, label: customLabel.trim() }
          : rawSnap;
        saveSystemSnapshotEntry(snap);
        const msg = `Snapshot "${snap.label}" tersimpan (DPI ${snap.overrideDensity ?? snap.physicalDensity ?? 'Bawaan'}, ${snap.peakRefreshRate ?? snap.userRefreshRate ?? 'Auto'}Hz).`;
        appendLog('capture system snapshot', msg, 'info');
        finishProcess(nId, 'success', msg);
        return snap;
      } catch (err) {
        const msg =
          err instanceof Error
            ? err.message
            : 'Gagal mengambil snapshot pengaturan sistem.';
        appendLog('capture system snapshot', msg, 'error');
        finishProcess(nId, 'error', msg);
        return null;
      } finally {
        setIsExecuting(false);
      }
    },
    [finishProcess, startProcess]
  );

  const handleSilentThermalVibrateAlert = useCallback(
    async (durationMs = 280) => {
      const client = adbRef.current;
      if (!client || !client.isConnected()) return;
      const safeDuration = Math.max(100, Math.min(800, Math.round(durationMs)));
      try {
        await client.testDeviceVibration(safeDuration);
      } catch {
        // Ignore silent haptic pulse errors during live polling
      }
    },
    []
  );

  const handleSampleFloatingFps = useCallback(
    async (silent = false) => {
      const client = adbRef.current;
      if (!client || !client.isConnected() || fpsPollingInFlightRef.current) {
        return;
      }
      fpsPollingInFlightRef.current = true;
      const nId = silent
        ? null
        : startProcess(
            'Ukur SurfaceFlinger Gaming FPS',
            'Membaca layer SurfaceView & latency frame perangkat Android...'
          );
      try {
        const sample = await client.getSurfaceFlingerGamingFps();
        setFloatingFpsSample(sample);
        setFloatingFpsHistory((prev) => {
          const cutoff = Date.now() - THERMAL_RETENTION_MS;
          return [...prev, sample]
            .filter((item) => item.capturedAtMs >= cutoff)
            .slice(-MAX_THERMAL_HISTORY_SAMPLES);
        });
        if (nId) {
          const msg = `FPS: ${sample.fps ?? '-'} (1% Low: ${sample.onePercentLowFps ?? '-'}) · ${sample.layerKind}`;
          appendLog('dumpsys SurfaceFlinger --latency', msg, 'info');
          finishProcess(nId, 'success', msg);
        }
      } catch (err) {
        const msg =
          err instanceof Error
            ? err.message
            : 'Gagal membaca frame SurfaceFlinger.';
        if (nId) {
          appendLog('SurfaceFlinger FPS', msg, 'error');
          finishProcess(nId, 'error', msg);
        }
      } finally {
        fpsPollingInFlightRef.current = false;
      }
    },
    [finishProcess, startProcess]
  );

  useEffect(() => {
    if (!isUsbConnected || !isFloatingFpsOpen || !isFloatingFpsPolling) return;
    handleSampleFloatingFps(true);
    const timer = window.setInterval(() => {
      if (!isExecuting && !fpsPollingInFlightRef.current) {
        handleSampleFloatingFps(true);
      }
    }, floatingFpsIntervalMs);
    return () => window.clearInterval(timer);
  }, [
    isUsbConnected,
    isFloatingFpsOpen,
    isFloatingFpsPolling,
    floatingFpsIntervalMs,
    isExecuting,
    handleSampleFloatingFps,
  ]);

  const handleToggleFloatingFps = useCallback(() => {
    setIsFloatingFpsOpen((prev) => {
      const next = !prev;
      if (next && isUsbConnected) {
        setIsFloatingFpsPolling(true);
      } else if (!next) {
        setIsFloatingFpsPolling(false);
      }
      return next;
    });
  }, [isUsbConnected]);

  const handleTogglePhoneRefreshOverlay = async (enabled: boolean) => {
    const client = adbRef.current;
    if (!client || !client.isConnected()) return;
    const confirmed = await confirmAction({
      title: enabled
        ? 'Aktifkan Overlay Refresh Rate di Layar HP?'
        : 'Matikan Overlay Refresh Rate di Layar HP?',
      message: enabled
        ? 'Android akan menampilkan indikator Hz/SurfaceFlinger langsung di pojok layar perangkat Anda melalui ADB (show_refresh_rate & SurfaceFlinger 1034).'
        : 'Indikator refresh rate sistem pada layar perangkat Anda akan disembunyikan kembali.',
      confirmLabel: enabled ? 'Aktifkan di HP' : 'Matikan di HP',
    });
    if (!confirmed) return;

    const nId = startProcess(
      'Atur Overlay SurfaceFlinger HP',
      enabled
        ? 'Mengaktifkan overlay Hz di layar perangkat...'
        : 'Mematikan overlay Hz di layar perangkat...'
    );
    setIsExecuting(true);
    try {
      await waitBriefUiBeat(60);
      const out = await client.setPhoneRefreshRateOverlay(enabled);
      setFloatingFpsSample((prev) =>
        prev ? { ...prev, refreshOverlayOnPhone: enabled } : prev
      );
      appendLog(`SurfaceFlinger overlay=${enabled ? 1 : 0}`, out, 'ok');
      finishProcess(nId, 'success', out);
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Gagal mengatur overlay layar HP.';
      appendLog('SurfaceFlinger overlay', msg, 'error');
      finishProcess(nId, 'error', msg);
    } finally {
      setIsExecuting(false);
    }
  };

  const handleDetectForeground = useCallback(
    async (silent = false) => {
      const client = adbRef.current;
      if (!client || !client.isConnected()) return;

      const nId = silent
        ? null
        : startProcess(
            'Detektif Aplikasi Aktif & Pop-up',
            'Memeriksa jendela aktif & izin overlay layar...'
          );
      if (!silent) setIsExecuting(true);
      try {
        if (!silent) await waitBriefUiBeat(70);
        const info = await client.detectForegroundActivity();
        setForegroundActivity(info);
        if (nId) {
          const msg = info.packageId
            ? `Jendela aktif: ${info.packageId} (Overlay: ${info.overlayMode ?? '-'})`
            : 'Tidak ditemukan paket aplikasi foreground saat ini.';
          appendLog('dumpsys window mCurrentFocus', msg, 'info');
          finishProcess(nId, 'success', msg);
        }
      } catch (err) {
        const msg =
          err instanceof Error
            ? err.message
            : 'Gagal mendeteksi aplikasi foreground.';
        if (nId) {
          appendLog('detect foreground', msg, 'error');
          finishProcess(nId, 'error', msg);
        }
      } finally {
        if (!silent) setIsExecuting(false);
      }
    },
    [finishProcess, startProcess]
  );

  const handleScanLargeFiles = async (minSizeMb: number) => {
    const client = adbRef.current;
    if (!client || !client.isConnected()) return;
    const confirmed = await confirmAction({
      title: `Pindai File Jumbo (>${minSizeMb} MB)?`,
      message: `Aplikasi akan memindai seluruh memori internal (/sdcard) untuk menemukan file berukuran lebih dari ${minSizeMb} MB.`,
      confirmLabel: 'Mulai Pindai',
    });
    if (!confirmed) return;

    const nId = startProcess(
      `Pemburu File Jumbo (>${minSizeMb} MB)`,
      'Mencari file berukuran besar di /sdcard...'
    );
    setIsExecuting(true);
    try {
      await waitBriefUiBeat();
      progressProcess(nId, `Menjalankan find /sdcard -size +${minSizeMb}M...`, 55);
      const found = await client.scanLargeFiles(minSizeMb);
      setLargeFiles(found);
      const totalBytes = found.reduce((sum, f) => sum + f.sizeBytes, 0);
      const summary = `Ditemukan ${found.length} file jumbo (${formatBytes(totalBytes)}).`;
      appendLog(`find /sdcard -size +${minSizeMb}M`, summary, 'info');
      finishProcess(nId, 'success', summary);
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Gagal memindai file jumbo.';
      appendLog('scan large files', msg, 'error');
      finishProcess(nId, 'error', msg);
    } finally {
      setIsExecuting(false);
    }
  };

  const handleDownloadLargeFile = async (file: LargeSdcardFile) => {
    const client = adbRef.current;
    if (!client || !client.isConnected()) return;
    const confirmed = await confirmAction({
      title: 'Unduh File Jumbo ke Komputer?',
      message: `File "${file.name}" (${formatBytes(file.sizeBytes)}) akan disalin dari HP ke komputer melalui USB ADB.`,
      details: file.path,
      confirmLabel: 'Unduh ke PC',
    });
    if (!confirmed) return;

    const nId = startProcess(
      `Unduh ${file.name}`,
      `Menyiapkan transfer ${formatBytes(file.sizeBytes)} dari HP...`
    );
    setIsExecuting(true);
    try {
      await waitBriefUiBeat();
      const bytes = await client.pullFile(file.path, (received) => {
        const pct =
          file.sizeBytes > 0
            ? Math.min(95, Math.round((received / file.sizeBytes) * 95))
            : 50;
        progressProcess(
          nId,
          `Mengunduh ${file.name}: ${formatBytes(received)}...`,
          pct
        );
      });
      const safeName = sanitizeLocalFilename(file.name);
      downloadBinaryFile(safeName, bytes, 'application/octet-stream');
      const summary = `File ${safeName} (${formatBytes(bytes.length)}) berhasil diunduh ke PC.`;
      appendLog(`adb pull "${file.path}"`, summary, 'ok');
      finishProcess(nId, 'success', summary);
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Gagal mengunduh file jumbo.';
      appendLog(`adb pull "${file.path}"`, msg, 'error');
      finishProcess(nId, 'error', msg);
    } finally {
      setIsExecuting(false);
    }
  };

  const handleDeleteLargeFile = async (file: LargeSdcardFile) => {
    const client = adbRef.current;
    if (!client || !client.isConnected()) return;
    if (
      !file.path.startsWith('/sdcard/') ||
      file.path.includes('..') ||
      /["`$\r\n]/.test(file.path)
    ) {
      return;
    }

    const confirmed = await confirmAction({
      title: 'Hapus Permanen File Jumbo?',
      message: `File "${file.name}" (${formatBytes(file.sizeBytes)}) akan dihapus permanen dari memori HP dan tidak masuk ke keranjang sampah.`,
      details: file.path,
      confirmLabel: 'Hapus Permanen',
      tone: 'danger',
    });
    if (!confirmed) return;

    const nId = startProcess(
      `Hapus File: ${file.name}`,
      'Menghapus file dari penyimpanan internal perangkat Android...'
    );
    setIsExecuting(true);
    try {
      await waitBriefUiBeat();
      progressProcess(nId, `Menjalankan rm -f "${file.path}"...`, 60);
      await client.shell(`rm -f "${file.path}"`);
      setLargeFiles((prev) =>
        prev ? prev.filter((item) => item.path !== file.path) : prev
      );
      await refreshHealthMetrics(client);
      const summary = `File ${file.name} (${formatBytes(file.sizeBytes)}) berhasil dihapus.`;
      appendLog(`rm -f "${file.path}"`, summary, 'ok');
      finishProcess(nId, 'success', summary);
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Gagal menghapus file jumbo.';
      appendLog(`rm -f "${file.path}"`, msg, 'error');
      finishProcess(nId, 'error', msg);
    } finally {
      setIsExecuting(false);
    }
  };

  const handleScanSpecialAccess = async () => {
    const client = adbRef.current;
    if (!client || !client.isConnected()) return;
    const confirmed = await confirmAction({
      title: 'Audit Izin Spesial Perangkat?',
      message:
        'Aplikasi akan memeriksa layanan Aksesibilitas, Pembaca Notifikasi, dan Device Admin yang aktif di perangkat Android Anda.',
      confirmLabel: 'Audit Sekarang',
    });
    if (!confirmed) return;

    const nId = startProcess(
      'Audit Izin Spesial Android',
      'Membaca Accessibility Services, Notification Listeners & Device Admin...'
    );
    setIsExecuting(true);
    try {
      await waitBriefUiBeat();
      progressProcess(nId, 'Memeriksa pengaturan secure & device_policy...', 60);
      const entries = await client.getSpecialAccessAudits();
      setSpecialAccessEntries(entries);
      const summary = `Terdeteksi ${entries.length} entri izin spesial aktif.`;
      appendLog('audit accessibility/notification/admin', summary, 'info');
      finishProcess(nId, 'success', summary);
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Gagal mengaudit izin spesial.';
      appendLog('audit special access', msg, 'error');
      finishProcess(nId, 'error', msg);
    } finally {
      setIsExecuting(false);
    }
  };

  const handleRevokeSpecialAccess = async (entry: SpecialAccessEntry) => {
    const client = adbRef.current;
    if (!client || !client.isConnected()) return;
    const kindLabel =
      entry.kind === 'accessibility'
        ? 'Layanan Aksesibilitas'
        : entry.kind === 'notification'
        ? 'Pembaca Notifikasi'
        : 'Device Admin';
    const confirmed = await confirmAction({
      title: `Cabut ${kindLabel}?`,
      message: `Akses "${kindLabel}" untuk komponen ${entry.component} akan dinonaktifkan melalui ADB.`,
      details: `Paket: ${entry.packageId}\nKomponen: ${entry.component}`,
      confirmLabel: 'Cabut Izin',
      tone: 'danger',
    });
    if (!confirmed) return;

    const nId = startProcess(
      `Cabut ${kindLabel}`,
      `Mencabut izin ${entry.packageId}...`
    );
    setIsExecuting(true);
    try {
      await waitBriefUiBeat();
      progressProcess(nId, `Memperbarui kebijakan ${kindLabel}...`, 55);
      const out = await client.revokeSpecialAccess(entry);
      const updated = await client.getSpecialAccessAudits();
      setSpecialAccessEntries(updated);
      appendLog(`revoke ${entry.kind} ${entry.component}`, out, 'ok');
      finishProcess(nId, 'success', out);
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Gagal mencabut izin spesial.';
      appendLog(`revoke ${entry.component}`, msg, 'error');
      finishProcess(nId, 'error', msg);
    } finally {
      setIsExecuting(false);
    }
  };

  const handleRecordScreenMp4 = async (options: {
    durationSec: number;
    bitrateMbps: number;
    resolution: 'native' | '720p';
  }) => {
    const client = adbRef.current;
    if (!client || !client.isConnected()) return;
    const resLabel = options.resolution === '720p' ? '720p (720×1600)' : 'Resolusi Asli';
    const confirmed = await confirmAction({
      title: `Rekam Layar HP (${options.durationSec} Detik)?`,
      message:
        'Pastikan layar perangkat Android dalam keadaan menyala & tidak terkunci selama proses perekaman berlangsung. File video .MP4 akan otomatis diunduh ke komputer setelah selesai.',
      details: `Durasi: ${options.durationSec} detik\nBitrate: ${options.bitrateMbps} Mbps\nResolusi: ${resLabel}`,
      confirmLabel: 'Mulai Rekam Layar',
    });
    if (!confirmed) return;

    const nId = startProcess(
      `Rekam Layar USB (${options.durationSec}d)`,
      `Menyiapkan screenrecord ${options.bitrateMbps} Mbps (${resLabel})...`
    );
    setIsExecuting(true);
    try {
      await waitBriefUiBeat();
      const mp4Bytes = await client.recordDeviceScreenMp4(options, (msg) => {
        setBackupProgressText(msg);
        progressProcess(nId, msg, msg.includes('Mengunduh') ? 75 : 35);
      });
      const blob = new Blob([mp4Bytes.slice().buffer], { type: 'video/mp4' });
      const nextUrl = URL.createObjectURL(blob);
      setRecordedVideoUrl((prev) => {
        if (prev) URL.revokeObjectURL(prev);
        return nextUrl;
      });
      const filename = `android-screenrecord-${Date.now()}.mp4`;
      downloadBinaryFile(filename, mp4Bytes, 'video/mp4');
      const summary = `Rekaman layar ${filename} (${formatBytes(mp4Bytes.length)}) selesai dan diunduh ke PC.`;
      appendLog(
        `screenrecord --time-limit ${options.durationSec} --bit-rate ${options.bitrateMbps}M`,
        summary,
        'ok'
      );
      finishProcess(nId, 'success', summary);
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Gagal merekam layar perangkat.';
      appendLog('screenrecord', msg, 'error');
      finishProcess(nId, 'error', msg);
    } finally {
      setBackupProgressText(null);
      setIsExecuting(false);
    }
  };

  const handleScanInstallSources = async () => {
    const client = adbRef.current;
    if (!client || !client.isConnected()) return;
    const confirmed = await confirmAction({
      title: 'Pindai Sumber Instalasi APK?',
      message:
        'Aplikasi akan memeriksa asal penginstal seluruh aplikasi pihak ketiga (Google Play Store, Xiaomi GetApps, atau sideload .APK manual).',
      confirmLabel: 'Mulai Pemindaian',
    });
    if (!confirmed) return;

    const nId = startProcess(
      'Audit Sumber Instalasi APK',
      'Membaca pm list packages -i -3 dari perangkat Android...'
    );
    setIsExecuting(true);
    try {
      await waitBriefUiBeat();
      progressProcess(nId, 'Mengklasifikasikan penginstal aplikasi...', 60);
      const list = await client.scanPackageInstallSources();
      setInstallSources(list);
      const sideloadCount = list.filter(
        (i) => i.sourceCategory === 'sideload'
      ).length;
      const summary = `Terdeteksi ${list.length} aplikasi pengguna (${sideloadCount} sideload manual/non-toko).`;
      appendLog('pm list packages -i -3', summary, 'info');
      finishProcess(nId, 'success', summary);
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Gagal memindai sumber APK.';
      appendLog('scan install sources', msg, 'error');
      finishProcess(nId, 'error', msg);
    } finally {
      setIsExecuting(false);
    }
  };

  const handleScanDeviceUsers = async () => {
    const client = adbRef.current;
    if (!client || !client.isConnected()) return;
    const confirmed = await confirmAction({
      title: 'Pindai Profil User & Dual Apps?',
      message:
        'Aplikasi akan memeriksa seluruh user profile di perangkat (termasuk profil user 999 Dual Apps MIUI) dan sisa aplikasi di dalamnya.',
      confirmLabel: 'Pindai Profil User',
    });
    if (!confirmed) return;

    const nId = startProcess(
      'Pindai Multi-User & Dual Apps',
      'Membaca pm list users & daftar paket per user...'
    );
    setIsExecuting(true);
    try {
      await waitBriefUiBeat();
      progressProcess(nId, 'Memeriksa profil user 999 & user sekunder...', 60);
      const users = await client.scanDeviceUsers();
      setDeviceUsers(users);
      const secondaryCount = users.filter((u) => u.userId !== 0).length;
      const summary = `Terdeteksi ${users.length} profil user (${secondaryCount} profil sekunder / Dual Apps).`;
      appendLog('pm list users', summary, 'info');
      finishProcess(nId, 'success', summary);
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Gagal memindai profil user.';
      appendLog('pm list users', msg, 'error');
      finishProcess(nId, 'error', msg);
    } finally {
      setIsExecuting(false);
    }
  };

  const handleRemoveDualAppUserOrPackage = async (
    userId: number,
    packageId?: string
  ) => {
    const client = adbRef.current;
    if (!client || !client.isConnected()) return;
    const confirmed = await confirmAction({
      title: packageId
        ? `Hapus ${packageId} dari User ${userId}?`
        : `Hapus Seluruh Profil User ${userId}?`,
      message: packageId
        ? `Aplikasi ${packageId} pada profil User ${userId} (Dual Apps) akan dihapus tanpa mengganggu aplikasi di profil utama Anda.`
        : `Profil sekunder User ${userId} beserta seluruh sisa paket & datanya akan dihapus dari sistem.`,
      details: packageId
        ? `pm uninstall --user ${userId} ${packageId}`
        : `pm remove-user ${userId}`,
      confirmLabel: 'Hapus Sekarang',
      tone: 'danger',
    });
    if (!confirmed) return;

    const nId = startProcess(
      packageId ? `Hapus ${packageId} (User ${userId})` : `Hapus Profil User ${userId}`,
      'Menjalankan perintah ADB pada profil sekunder...'
    );
    setIsExecuting(true);
    try {
      await waitBriefUiBeat();
      progressProcess(nId, 'Menghapus target dari profil sekunder...', 55);
      const out = await client.removeDualAppUserOrPackage(userId, packageId);
      const updated = await client.scanDeviceUsers();
      setDeviceUsers(updated);
      appendLog(
        packageId
          ? `pm uninstall --user ${userId} ${packageId}`
          : `pm remove-user ${userId}`,
        out,
        'ok'
      );
      finishProcess(nId, 'success', out);
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Gagal menghapus profil/paket Dual Apps.';
      appendLog(`remove dual app user ${userId}`, msg, 'error');
      finishProcess(nId, 'error', msg);
    } finally {
      setIsExecuting(false);
    }
  };

  const handleScanDefaultRoles = async () => {
    const client = adbRef.current;
    if (!client || !client.isConnected()) return;
    const confirmed = await confirmAction({
      title: 'Periksa Aplikasi Default HP?',
      message:
        'Aplikasi akan membaca pemegang role default saat ini untuk Browser, Launcher, Telepon, SMS, dan Asisten.',
      confirmLabel: 'Periksa Sekarang',
    });
    if (!confirmed) return;

    const nId = startProcess(
      'Periksa Aplikasi Default',
      'Membaca cmd role get-role-holders dari perangkat...'
    );
    setIsExecuting(true);
    try {
      await waitBriefUiBeat();
      progressProcess(nId, 'Mengambil daftar aplikasi default aktif...', 60);
      const roles = await client.getDefaultRoleHolders();
      setDefaultRoles(roles);
      const summary = `Berhasil membaca ${roles.length} kategori aplikasi default.`;
      appendLog('cmd role get-role-holders', summary, 'info');
      finishProcess(nId, 'success', summary);
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Gagal membaca aplikasi default.';
      appendLog('cmd role get-role-holders', msg, 'error');
      finishProcess(nId, 'error', msg);
    } finally {
      setIsExecuting(false);
    }
  };

  const handleSetDefaultRole = async (role: string, packageId: string) => {
    const client = adbRef.current;
    if (!client || !client.isConnected()) return;
    const roleShort = role.split('.').pop() || role;
    const confirmed = await confirmAction({
      title: `Ubah Default ${roleShort}?`,
      message: `Aplikasi default untuk kategori ${roleShort} akan dialihkan ke paket ${packageId}.`,
      details: `cmd role add-role-holder ${role} ${packageId}`,
      confirmLabel: 'Terapkan Default Baru',
    });
    if (!confirmed) return;

    const nId = startProcess(
      `Atur Default ${roleShort}`,
      `Mengatur ${packageId} sebagai default...`
    );
    setIsExecuting(true);
    try {
      await waitBriefUiBeat();
      progressProcess(nId, `Menjalankan cmd role add-role-holder...`, 55);
      const out = await client.setDefaultRoleHolder(role, packageId);
      const updated = await client.getDefaultRoleHolders();
      setDefaultRoles(updated);
      appendLog(`cmd role add-role-holder ${role} ${packageId}`, out, 'ok');
      finishProcess(nId, 'success', out);
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Gagal mengatur aplikasi default.';
      appendLog(`set default ${role}`, msg, 'error');
      finishProcess(nId, 'error', msg);
    } finally {
      setIsExecuting(false);
    }
  };

  const handleRefreshQuickDisplayState = async () => {
    const client = adbRef.current;
    if (!client || !client.isConnected()) return;
    const nId = startProcess(
      'Baca Status Layar & Demo Mode',
      'Membaca screen_off_timeout, kecerahan & rotasi...'
    );
    setIsExecuting(true);
    try {
      await waitBriefUiBeat(70);
      const st = await client.getQuickDisplayAndDemoState();
      setQuickDisplayState(st);
      const summary = `Timeout: ${st.screenOffTimeoutMs ? `${Math.round(st.screenOffTimeoutMs / 1000)}d` : '-'} · Kecerahan: ${st.brightness ?? '-'} · Rotasi: ${st.autoRotate ? 'Aktif' : 'Terkunci'}`;
      appendLog('settings get system display state', summary, 'info');
      finishProcess(nId, 'success', summary);
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Gagal membaca status layar.';
      finishProcess(nId, 'error', msg);
    } finally {
      setIsExecuting(false);
    }
  };

  const handleToggleDemoMode = async (enable: boolean) => {
    const client = adbRef.current;
    if (!client || !client.isConnected()) return;
    const confirmed = await confirmAction({
      title: enable
        ? 'Aktifkan Mode Demo Status Bar?'
        : 'Matikan Mode Demo Status Bar?',
      message: enable
        ? 'Ikon status bar di atas layar HP akan dibuat bersih sementara (Jam 12:00, Baterai 100%, Wi-Fi & 5G penuh, tanpa notifikasi) agar rapi saat screenshot atau rekam layar.'
        : 'Status bar perangkat Android Anda akan dikembalikan menampilkan jam, baterai, dan notifikasi asli.',
      confirmLabel: enable ? 'Aktifkan Status Bar Bersih' : 'Kembalikan Normal',
    });
    if (!confirmed) return;

    const nId = startProcess(
      enable ? 'Aktifkan Status Bar Bersih' : 'Matikan Mode Demo Status Bar',
      'Mengirim broadcast ke SystemUI perangkat...'
    );
    setIsExecuting(true);
    try {
      await waitBriefUiBeat(80);
      const msg = await client.applyDemoStatusBarMode(enable);
      const st = await client.getQuickDisplayAndDemoState();
      setQuickDisplayState(st);
      appendLog(`sysui demo mode (${enable ? 'enter' : 'exit'})`, msg, 'ok');
      finishProcess(nId, 'success', msg);
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Gagal mengubah mode demo status bar.';
      appendLog('sysui demo mode', msg, 'error');
      finishProcess(nId, 'error', msg);
    } finally {
      setIsExecuting(false);
    }
  };

  const handleLaunchAppOrIntent = async (payload: {
    type: 'package' | 'url' | 'tel';
    value: string;
  }) => {
    const client = adbRef.current;
    if (!client || !client.isConnected()) return;
    const confirmed = await confirmAction({
      title: 'Luncurkan Target di Layar HP?',
      message:
        payload.type === 'package'
          ? `Aplikasi ${payload.value} akan dibuka langsung di layar perangkat Android Anda.`
          : payload.type === 'url'
          ? `Tautan ${payload.value} akan dibuka di browser perangkat.`
          : `Layar panggilan akan dibuka dengan nomor ${payload.value}.`,
      confirmLabel: 'Luncurkan Sekarang',
    });
    if (!confirmed) return;

    const nId = startProcess(
      'Luncurkan Target ke HP',
      `Mengirim perintah peluncuran untuk ${payload.value}...`
    );
    setIsExecuting(true);
    try {
      await waitBriefUiBeat(80);
      const msg = await client.launchAppOrIntentOnDevice(payload);
      appendLog(`launch ${payload.type}: ${payload.value}`, msg, 'ok');
      finishProcess(nId, 'success', msg);
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Gagal meluncurkan target di HP.';
      appendLog(`launch ${payload.value}`, msg, 'error');
      finishProcess(nId, 'error', msg);
    } finally {
      setIsExecuting(false);
    }
  };

  const handleScanIdleDoze = async () => {
    const client = adbRef.current;
    if (!client || !client.isConnected()) return;
    const confirmed = await confirmAction({
      title: 'Audit Doze Whitelist & Penyedot Standby?',
      message:
        'Aplikasi akan memeriksa status Deep Doze, aplikasi yang dikecualikan dari penghematan tidur, dan daftar pemicu wakeup alarm terbanyak.',
      confirmLabel: 'Mulai Audit Doze',
    });
    if (!confirmed) return;

    const nId = startProcess(
      'Audit Doze & Wakeup Standby',
      'Membaca deviceidle whitelist & alarm wakeup stats...'
    );
    setIsExecuting(true);
    try {
      await waitBriefUiBeat();
      progressProcess(nId, 'Menganalisis pengecualian Doze & alarm wakeup...', 60);
      const data = await client.scanIdleAndDozeWhitelist();
      setIdleDozeData(data);
      const summary = `Status Deep Doze: ${data.deepDozeState} · ${data.whitelist.filter((w) => w.removable).length} aplikasi user di whitelist · ${data.topWakeups.length} pemicu alarm.`;
      appendLog('dumpsys deviceidle & alarm', summary, 'info');
      finishProcess(nId, 'success', summary);
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Gagal mengaudit Doze whitelist.';
      appendLog('dumpsys deviceidle', msg, 'error');
      finishProcess(nId, 'error', msg);
    } finally {
      setIsExecuting(false);
    }
  };

  const handleRemoveDozeWhitelist = async (pkgId: string) => {
    const client = adbRef.current;
    if (!client || !client.isConnected()) return;
    const confirmed = await confirmAction({
      title: 'Hapus dari Pengecualian Doze?',
      message: `Aplikasi ${pkgId} tidak lagi bebas bangun di latar belakang dan akan mengikuti penghematan Deep Doze saat layar mati.`,
      details: `dumpsys deviceidle whitelist -${pkgId}`,
      confirmLabel: 'Batasi di Mode Doze',
      tone: 'danger',
    });
    if (!confirmed) return;

    const nId = startProcess(
      'Hapus Whitelist Doze',
      `Menghapus ${pkgId} dari daftar bebas Doze...`
    );
    setIsExecuting(true);
    try {
      await waitBriefUiBeat();
      const out = await client.removeFromDozeWhitelist(pkgId);
      const updated = await client.scanIdleAndDozeWhitelist();
      setIdleDozeData(updated);
      appendLog(`dumpsys deviceidle whitelist -${pkgId}`, out, 'ok');
      finishProcess(nId, 'success', out);
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Gagal menghapus dari whitelist Doze.';
      appendLog(`deviceidle -${pkgId}`, msg, 'error');
      finishProcess(nId, 'error', msg);
    } finally {
      setIsExecuting(false);
    }
  };

  const handleTriggerDeepDoze = async (restore = false) => {
    const client = adbRef.current;
    if (!client || !client.isConnected()) return;
    const confirmed = await confirmAction({
      title: restore
        ? 'Kembalikan Status Deep Doze ke Normal?'
        : 'Paksa Masuk Mode Tidur Deep Doze?',
      message: restore
        ? 'Perintah ini akan melepaskan paksaan Deep Doze (unforce) agar HP kembali beroperasi normal.'
        : 'Sistem Android akan langsung didorong ke mode hemat daya Deep Doze sekarang untuk menekan konsumsi baterai idle.',
      confirmLabel: restore ? 'Kembalikan Normal' : 'Aktifkan Deep Doze',
    });
    if (!confirmed) return;

    const nId = startProcess(
      restore ? 'Pulihkan Mode Doze' : 'Paksa Mode Deep Doze',
      'Mengirim perintah deviceidle via ADB...'
    );
    setIsExecuting(true);
    try {
      await waitBriefUiBeat();
      const out = await client.triggerDeepDozeNow(restore);
      const updated = await client.scanIdleAndDozeWhitelist();
      setIdleDozeData(updated);
      appendLog(
        restore ? 'dumpsys deviceidle unforce' : 'dumpsys deviceidle force-idle deep',
        out,
        'ok'
      );
      finishProcess(nId, 'success', out);
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Gagal mengatur mode Deep Doze.';
      appendLog('dumpsys deviceidle', msg, 'error');
      finishProcess(nId, 'error', msg);
    } finally {
      setIsExecuting(false);
    }
  };

  const handleScanHardwareInfo = async () => {
    const client = adbRef.current;
    if (!client || !client.isConnected()) return;
    const nId = startProcess(
      'Inspeksi Hardware & Bootloader',
      'Membaca properti sistem, zRAM, verified boot & uptime...'
    );
    setIsExecuting(true);
    try {
      await waitBriefUiBeat(70);
      const info = await client.getHardwareDeepDiagnostics();
      setHardwareInfo(info);
      const summary = `${info.miuiVersion} · Bootloader: ${info.bootloaderStatus} · zRAM: ${info.zramUsedMb}/${info.zramTotalMb} MB`;
      appendLog('getprop & /proc/swaps', summary, 'info');
      finishProcess(nId, 'success', summary);
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Gagal membaca info hardware mendalam.';
      appendLog('hardware inspector', msg, 'error');
      finishProcess(nId, 'error', msg);
    } finally {
      setIsExecuting(false);
    }
  };

  const handleTestVibration = async () => {
    const client = adbRef.current;
    if (!client || !client.isConnected()) return;
    const nId = startProcess(
      'Tes Motor Getar Perangkat',
      'Mengirim sinyal getar haptic 350 ms ke HP...'
    );
    setIsExecuting(true);
    try {
      await waitBriefUiBeat(60);
      const msg = await client.testDeviceVibration(350);
      appendLog('cmd vibrator_manager oneshot 350', msg, 'ok');
      finishProcess(nId, 'success', msg);
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Gagal memicu motor getar perangkat.';
      appendLog('vibrator test', msg, 'error');
      finishProcess(nId, 'error', msg);
    } finally {
      setIsExecuting(false);
    }
  };

  const handleTrimAllCaches = async () => {
    const client = adbRef.current;
    if (!client || !client.isConnected()) return;
    const confirmed = await confirmAction({
      title: 'Pangkas Cache Global Seluruh Aplikasi?',
      message:
        'Android akan menjalankan pm trim-caches untuk membersihkan berkas cache sementara di seluruh aplikasi tanpa menghapus akun atau data login Anda.',
      details: 'pm trim-caches 999999999999999',
      confirmLabel: 'Bersihkan Cache Sekarang',
    });
    if (!confirmed) return;

    const nId = startProcess(
      'Pembersihan Cache Global',
      'Mengukur ruang kosong /data sebelum pemangkasan...'
    );
    setIsExecuting(true);
    try {
      await waitBriefUiBeat();
      progressProcess(nId, 'Menjalankan pm trim-caches di perangkat Android...', 55);
      const res = await client.trimAllAppCaches();
      let summary = res.output;
      if (res.beforeFreeKb !== null && res.afterFreeKb !== null) {
        const freedKb = Math.max(0, res.afterFreeKb - res.beforeFreeKb);
        const freedText =
          freedKb >= 1024
            ? `${(freedKb / 1024).toFixed(1)} MB`
            : `${freedKb} KB`;
        const freeNowGb = (res.afterFreeKb / (1024 * 1024)).toFixed(2);
        summary = `Cache global dibersihkan · Ruang lega bertambah sekitar ${freedText} (Sisa /data: ${freeNowGb} GB).`;
      }
      setLastCacheTrimResult(summary);
      await refreshHealthMetrics(client);
      appendLog('pm trim-caches 999999999999999', summary, 'ok');
      finishProcess(nId, 'success', summary);
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Gagal memangkas cache global.';
      appendLog('pm trim-caches', msg, 'error');
      finishProcess(nId, 'error', msg);
    } finally {
      setIsExecuting(false);
    }
  };

  const handleScanEmptyFolders = async () => {
    const client = adbRef.current;
    if (!client || !client.isConnected()) return;
    const confirmed = await confirmAction({
      title: 'Pindai Folder Kosong di /sdcard?',
      message:
        'Aplikasi akan mencari folder yatim piatu yang kosong tanpa file di penyimpanan internal untuk dirapikan.',
      confirmLabel: 'Pindai Folder Kosong',
    });
    if (!confirmed) return;

    const nId = startProcess(
      'Pemindaian Folder Kosong',
      'Mencari direktori kosong di /sdcard...'
    );
    setIsExecuting(true);
    try {
      await waitBriefUiBeat();
      progressProcess(nId, 'Memeriksa struktur direktori penyimpanan internal...', 60);
      const dirs = await client.scanEmptyFoldersSdcard();
      setEmptyFolders(dirs);
      const summary =
        dirs.length === 0
          ? 'Tidak ditemukan folder kosong yang menumpuk di /sdcard.'
          : `Ditemukan ${dirs.length} folder kosong di /sdcard.`;
      appendLog('find /sdcard -type d -empty', summary, 'info');
      finishProcess(nId, 'success', summary);
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Gagal memindai folder kosong.';
      appendLog('scan empty folders', msg, 'error');
      finishProcess(nId, 'error', msg);
    } finally {
      setIsExecuting(false);
    }
  };

  const handleDeleteEmptyFolders = async (paths: string[]) => {
    const client = adbRef.current;
    if (!client || !client.isConnected() || paths.length === 0) return;
    const confirmed = await confirmAction({
      title: `Hapus ${paths.length} Folder Kosong?`,
      message:
        'Hanya direktori kosong yang dihapus menggunakan perintah aman rmdir (file dan folder berisi data tidak tersentuh).',
      details: paths.slice(0, 8).join('\n'),
      confirmLabel: 'Hapus Folder Kosong',
      tone: 'danger',
    });
    if (!confirmed) return;

    const nId = startProcess(
      'Hapus Folder Kosong',
      `Menghapus ${paths.length} direktori kosong...`
    );
    setIsExecuting(true);
    try {
      await waitBriefUiBeat();
      const count = await client.deleteEmptyFoldersSdcard(paths);
      const remaining = await client.scanEmptyFoldersSdcard();
      setEmptyFolders(remaining);
      await refreshHealthMetrics(client);
      const summary = `${count} folder kosong berhasil dihapus dari /sdcard.`;
      appendLog(`rmdir (${count} folder kosong)`, summary, 'ok');
      finishProcess(nId, 'success', summary);
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Gagal menghapus folder kosong.';
      appendLog('rmdir empty folders', msg, 'error');
      finishProcess(nId, 'error', msg);
    } finally {
      setIsExecuting(false);
    }
  };

  const handleRefreshFocusReadabilityState = async () => {
    const client = adbRef.current;
    if (!client || !client.isConnected()) return;
    const nId = startProcess(
      'Baca Status Fokus & Keterbacaan',
      'Membaca status Heads-Up, DND, Font Scale & Mode Gelap...'
    );
    setIsExecuting(true);
    try {
      await waitBriefUiBeat(60);
      const st = await client.getFocusAndReadabilityState();
      setFocusReadabilityState(st);
      const summary = `Heads-Up: ${st.headsUpEnabled ? 'Aktif' : 'Mati'} · DND: ${st.dndActive ? 'Aktif' : 'Mati'} · Font: ${st.fontScale.toFixed(2)}x · Tema: ${st.darkMode}`;
      appendLog('read focus & readability state', summary, 'info');
      finishProcess(nId, 'success', summary);
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Gagal membaca status fokus & font.';
      finishProcess(nId, 'error', msg);
    } finally {
      setIsExecuting(false);
    }
  };

  const handleSetPerAppLocale = async (pkgId: string, localeTag: string) => {
    const client = adbRef.current;
    if (!client || !client.isConnected()) return;
    const confirmed = await confirmAction({
      title: 'Ubah Bahasa Aplikasi Spesifik?',
      message:
        localeTag === 'default'
          ? `Bahasa aplikasi ${pkgId} akan dikembalikan mengikuti bahasa sistem.`
          : `Bahasa tampilan untuk ${pkgId} akan diatur ke "${localeTag}" (khusus Android 13 / HyperOS).`,
      confirmLabel: 'Terapkan Bahasa',
    });
    if (!confirmed) return;

    const nId = startProcess(
      'Atur Bahasa Per-Aplikasi',
      `Mengirim pengaturan bahasa untuk ${pkgId}...`
    );
    setIsExecuting(true);
    try {
      await waitBriefUiBeat();
      const out = await client.setPerAppLocale(pkgId, localeTag);
      appendLog(`cmd locale set-app-locales ${pkgId} --locales ${localeTag}`, out, 'ok');
      finishProcess(nId, 'success', out);
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Gagal mengatur bahasa aplikasi.';
      appendLog(`cmd locale ${pkgId}`, msg, 'error');
      finishProcess(nId, 'error', msg);
    } finally {
      setIsExecuting(false);
    }
  };

  const handleScanCustomRomReadiness = async () => {
    const client = adbRef.current;
    if (!client || !client.isConnected()) return;
    const nId = startProcess(
      'Cek Kesiapan Custom ROM',
      'Membaca codename, status bootloader, slot A/B, dynamic partitions & ARB...'
    );
    setIsExecuting(true);
    try {
      await waitBriefUiBeat(70);
      progressProcess(nId, 'Menganalisis partisi & bootloader perangkat...', 55);
      const info = await client.getCustomRomReadiness();
      setRomReadiness(info);
      const summary = `${info.marketName} (${info.codename || 'unknown'}) · Bootloader: ${info.bootloaderLabel} · ${info.abUpdateSupport ? `A/B (${info.activeSlot || '_a'})` : 'A-Only'} · Treble/VNDK: ${info.vndkVersion || '-'}`;
      appendLog('getprop custom-rom readiness', summary, 'info');
      finishProcess(nId, 'success', summary);
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Gagal membaca kesiapan Custom ROM perangkat.';
      appendLog('custom-rom readiness', msg, 'error');
      finishProcess(nId, 'error', msg);
    } finally {
      setIsExecuting(false);
    }
  };

  const handleRefreshMonetState = async () => {
    const client = adbRef.current;
    if (!client || !client.isConnected()) return;
    const nId = startProcess(
      'Baca Tema Material You',
      'Membaca pengaturan Monet overlay & mode malam aktif...'
    );
    setIsExecuting(true);
    try {
      await waitBriefUiBeat(60);
      const st = await client.getCurrentMonetSettings();
      setMonetState(st);
      const summary = `Aksen Seed: ${st.seedHex || 'Default Sistem'} · Gaya: ${st.themeStyle || 'TONAL_SPOT'} · Mode Gelap: ${st.darkMode}`;
      appendLog('settings get secure theme_customization_overlay_packages', summary, 'info');
      finishProcess(nId, 'success', summary);
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Gagal membaca pengaturan tema Monet aktif.';
      finishProcess(nId, 'error', msg);
    } finally {
      setIsExecuting(false);
    }
  };

  const handleApplyMonetTheme = async (seedHex: string, themeStyle: string) => {
    const client = adbRef.current;
    if (!client || !client.isConnected()) return;
    const confirmed = await confirmAction({
      title: 'Terapkan Warna Aksen Material You?',
      message: `Palet warna sistem Android/HyperOS akan diperbarui memakai warna utama ${seedHex.toUpperCase()} dengan gaya ${themeStyle}.`,
      details: 'settings put secure theme_customization_overlay_packages',
      confirmLabel: 'Terapkan Tema Monet',
    });
    if (!confirmed) return;

    const nId = startProcess(
      'Terapkan Tema Material You',
      `Mengatur aksen ${seedHex.toUpperCase()} (${themeStyle})...`
    );
    setIsExecuting(true);
    try {
      await waitBriefUiBeat();
      const out = await client.applyMaterialYouTheme(seedHex, themeStyle);
      const updated = await client.getCurrentMonetSettings();
      setMonetState(updated);
      appendLog(`applyMaterialYouTheme ${seedHex} ${themeStyle}`, out, 'ok');
      finishProcess(nId, 'success', out);
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Gagal menerapkan tema Material You.';
      appendLog('applyMaterialYouTheme', msg, 'error');
      finishProcess(nId, 'error', msg);
    } finally {
      setIsExecuting(false);
    }
  };

  const handleResetMonetTheme = async () => {
    const client = adbRef.current;
    if (!client || !client.isConnected()) return;
    const confirmed = await confirmAction({
      title: 'Kembalikan Warna Aksen Material You ke Default?',
      message:
        'Pengaturan warna kustom Material You (Monet) akan dihapus agar sistem kembali memakai warna bawaan wallpaper.',
      details: 'settings delete secure theme_customization_overlay_packages',
      confirmLabel: 'Reset ke Default',
    });
    if (!confirmed) return;

    const nId = startProcess(
      'Reset Tema Material You',
      'Mengembalikan aksen warna sistem ke bawaan...'
    );
    setIsExecuting(true);
    try {
      await waitBriefUiBeat();
      const out = await client.resetMaterialYouTheme();
      const updated = await client.getCurrentMonetSettings();
      setMonetState(updated);
      appendLog('resetMaterialYouTheme', out, 'ok');
      finishProcess(nId, 'success', out);
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Gagal mereset tema Material You.';
      appendLog('resetMaterialYouTheme', msg, 'error');
      finishProcess(nId, 'error', msg);
    } finally {
      setIsExecuting(false);
    }
  };

  const handleSetSystemNightMode = async (mode: 'yes' | 'no' | 'auto') => {
    const client = adbRef.current;
    if (!client || !client.isConnected()) return;
    const label =
      mode === 'yes'
        ? 'Mode Gelap (Dark AMOLED)'
        : mode === 'no'
        ? 'Mode Terang (Light)'
        : 'Otomatis Sistem';
    const confirmed = await confirmAction({
      title: `Ubah ke ${label}?`,
      message: `Tampilan sistem Android/MIUI akan langsung dialihkan ke ${label} melalui ADB.`,
      details: `cmd uimode night ${mode}`,
      confirmLabel: 'Terapkan Mode',
    });
    if (!confirmed) return;

    const nId = startProcess('Atur Mode Gelap/Terang', `Mengaktifkan ${label}...`);
    setIsExecuting(true);
    try {
      await waitBriefUiBeat();
      const out = await client.setSystemNightMode(mode);
      const updated = await client.getCurrentMonetSettings();
      setMonetState(updated);
      appendLog(`cmd uimode night ${mode}`, out, 'ok');
      finishProcess(nId, 'success', out);
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Gagal mengubah mode tampilan sistem.';
      appendLog(`cmd uimode night ${mode}`, msg, 'error');
      finishProcess(nId, 'error', msg);
    } finally {
      setIsExecuting(false);
    }
  };

  const handlePushWallpaper = async (pngBytes: Uint8Array, fileName: string) => {
    const client = adbRef.current;
    if (!client || !client.isConnected()) return;
    const safeName = sanitizeLocalFilename(fileName) || 'Android_Wallpaper_AMOLED.png';
    const confirmed = await confirmAction({
      title: 'Kirim Wallpaper AMOLED & Buka Pemilih Wallpaper?',
      message: `Wallpaper FHD+ (${safeName}) akan dikirim ke /sdcard/Pictures/POCO_Themes/ di perangkat Android Anda dan layar HP akan membuka dialog pasang wallpaper.`,
      confirmLabel: 'Kirim ke HP Sekarang',
    });
    if (!confirmed) return;

    const nId = startProcess(
      'Kirim Wallpaper AMOLED ke HP',
      `Mengunggah ${safeName} (${formatBytes(pngBytes.length)}) via WebUSB...`
    );
    setIsExecuting(true);
    try {
      await waitBriefUiBeat();
      progressProcess(nId, 'Menyalin gambar FHD+ & memicu pemilih wallpaper...', 65);
      const out = await client.pushAndApplyWallpaper(pngBytes, safeName);
      appendLog(`push wallpaper ${safeName}`, out, 'ok');
      finishProcess(nId, 'success', out);
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Gagal mengirim wallpaper ke HP.';
      appendLog(`push wallpaper ${safeName}`, msg, 'error');
      finishProcess(nId, 'error', msg);
    } finally {
      setIsExecuting(false);
    }
  };

  const handlePushMtzTheme = async (mtzBytes: Uint8Array, fileName: string) => {
    const client = adbRef.current;
    if (!client || !client.isConnected()) return;
    const safeName = sanitizeLocalFilename(fileName) || 'Android_Custom_Theme.mtz';
    const confirmed = await confirmAction({
      title: 'Kirim Paket Tema .MTZ ke Perangkat?',
      message: `Paket tema ${safeName} (${formatBytes(mtzBytes.length)}) akan disalin ke /sdcard/MIUI/theme/ untuk diimpor lewat aplikasi Tema MIUI/HyperOS.`,
      confirmLabel: 'Kirim Paket .MTZ',
    });
    if (!confirmed) return;

    const nId = startProcess(
      'Kirim Paket Tema .MTZ',
      `Mengunggah ${safeName} ke /sdcard/MIUI/theme/...`
    );
    setIsExecuting(true);
    try {
      await waitBriefUiBeat();
      progressProcess(nId, 'Mengunggah arsip .MTZ ke penyimpanan tema MIUI...', 65);
      const out = await client.pushMtzThemeFile(mtzBytes, safeName);
      appendLog(`push mtz ${safeName}`, out, 'ok');
      finishProcess(nId, 'success', out);
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Gagal mengirim paket tema .MTZ ke HP.';
      appendLog(`push mtz ${safeName}`, msg, 'error');
      finishProcess(nId, 'error', msg);
    } finally {
      setIsExecuting(false);
    }
  };

  const handleScanNetworkSignal = async () => {
    const client = adbRef.current;
    if (!client || !client.isConnected()) return;
    const nId = startProcess(
      'Pindai Sinyal & Kuota Aplikasi',
      'Membaca kekuatan sinyal seluler, pita Wi-Fi & statistik trafik...'
    );
    setIsExecuting(true);
    try {
      await waitBriefUiBeat(70);
      progressProcess(nId, 'Mengumpulkan statistik sinyal & penggunaan data...', 55);
      const info = await client.getNetworkSignalAndUsage();
      setNetworkSignalInfo(info);
      const summary = `${info.operatorName} (${info.networkType}) · Wi-Fi: ${info.wifiSsid} (${info.wifiBandLabel})`;
      appendLog('dumpsys telephony, wifi & netstats', summary, 'info');
      finishProcess(nId, 'success', summary);
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Gagal memindai sinyal & kuota jaringan.';
      appendLog('network signal scan', msg, 'error');
      finishProcess(nId, 'error', msg);
    } finally {
      setIsExecuting(false);
    }
  };

  const handleResetWifi = async () => {
    const client = adbRef.current;
    if (!client || !client.isConnected()) return;
    const confirmed = await confirmAction({
      title: 'Segarkan Koneksi Wi-Fi HP?',
      message:
        'Wi-Fi akan dimatikan sebentar lalu dinyalakan ulang via ADB untuk mengatasi koneksi macet tanpa menghapus sandi Wi-Fi.',
      details: 'svc wifi disable && sleep 1 && svc wifi enable',
      confirmLabel: 'Segarkan Wi-Fi',
    });
    if (!confirmed) return;

    const nId = startProcess('Segarkan Antarmuka Wi-Fi', 'Memuat ulang layanan Wi-Fi...');
    setIsExecuting(true);
    try {
      await waitBriefUiBeat();
      const out = await client.resetWifiConnection();
      appendLog('svc wifi disable && svc wifi enable', out, 'ok');
      finishProcess(nId, 'success', out);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Gagal menyegarkan Wi-Fi.';
      finishProcess(nId, 'error', msg);
    } finally {
      setIsExecuting(false);
    }
  };

  const handleScanContactsVcf = async () => {
    const client = adbRef.current;
    if (!client || !client.isConnected()) return;
    const nId = startProcess(
      'Baca Kontak untuk Cadangan .VCF',
      'Mengambil daftar nomor & email dari ContactsProvider...'
    );
    setIsExecuting(true);
    try {
      await waitBriefUiBeat(70);
      progressProcess(nId, 'Menyusun format vCard 3.0 offline...', 60);
      const result = await client.exportContactsToVcf();
      setContactBackup(result);
      appendLog('content query contacts -> .vcf', result.message, result.permissionBlocked ? 'error' : 'ok');
      finishProcess(nId, result.permissionBlocked ? 'error' : 'success', result.message);
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Gagal membaca kontak perangkat.';
      appendLog('export contacts vcf', msg, 'error');
      finishProcess(nId, 'error', msg);
    } finally {
      setIsExecuting(false);
    }
  };

  const handleRefreshAudioBluetooth = async () => {
    const client = adbRef.current;
    if (!client || !client.isConnected()) return;
    const nId = startProcess(
      'Baca Status Audio & Bluetooth',
      'Membaca level stream volume, codec A2DP & suara sentuh...'
    );
    setIsExecuting(true);
    try {
      await waitBriefUiBeat(60);
      const st = await client.getAudioAndBluetoothState();
      setAudioBluetoothState(st);
      const summary = `Bluetooth: ${st.bluetoothEnabled ? 'Aktif' : 'Mati'} · Codec: ${st.activeCodec || 'Standar'} · ${st.streams.length} stream terbaca.`;
      appendLog('dumpsys audio & bluetooth_manager', summary, 'info');
      finishProcess(nId, 'success', summary);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Gagal membaca status audio.';
      finishProcess(nId, 'error', msg);
    } finally {
      setIsExecuting(false);
    }
  };

  const handleSetStreamVolume = async (streamId: number, level: number) => {
    const client = adbRef.current;
    if (!client || !client.isConnected()) return;
    const nId = startProcess(
      'Atur Level Volume',
      `Mengubah volume stream #${streamId} ke ${level}...`
    );
    setIsExecuting(true);
    try {
      await waitBriefUiBeat(50);
      const out = await client.setAudioStreamVolume(streamId, level);
      const updated = await client.getAudioAndBluetoothState();
      setAudioBluetoothState(updated);
      appendLog(`volume --stream ${streamId} --set ${level}`, out, 'ok');
      finishProcess(nId, 'success', out);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Gagal mengatur level volume.';
      finishProcess(nId, 'error', msg);
    } finally {
      setIsExecuting(false);
    }
  };

  const handleToggleSoundFeedback = async (
    key:
      | 'sound_effects_enabled'
      | 'lockscreen_sounds_enabled'
      | 'haptic_feedback_enabled'
      | 'charging_sounds_enabled'
      | 'dtmf_tone',
    enabled: boolean
  ) => {
    const client = adbRef.current;
    if (!client || !client.isConnected()) return;
    const nId = startProcess(
      'Ubah Suara Sistem',
      `Mengatur ${key} menjadi ${enabled ? 'Aktif' : 'Nonaktif'}...`
    );
    setIsExecuting(true);
    try {
      await waitBriefUiBeat(50);
      const out = await client.setSoundFeedbackSetting(key, enabled);
      const updated = await client.getAudioAndBluetoothState();
      setAudioBluetoothState(updated);
      appendLog(`settings put ${key} ${enabled ? 1 : 0}`, out, 'ok');
      finishProcess(nId, 'success', out);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Gagal mengubah pengaturan suara.';
      finishProcess(nId, 'error', msg);
    } finally {
      setIsExecuting(false);
    }
  };

  const handleRefreshNavLockState = async () => {
    const client = adbRef.current;
    if (!client || !client.isConnected()) return;
    const nId = startProcess(
      'Cek Navigasi & Layar Kunci',
      'Membaca mode gestur, pesan pemilik & double tap...'
    );
    setIsExecuting(true);
    try {
      await waitBriefUiBeat(60);
      const st = await client.getNavAndLockScreenState();
      setNavLockState(st);
      const summary = `Navigasi: ${st.navMode} · Double Tap: ${st.doubleTapToWake ? 'Aktif' : 'Mati'}`;
      appendLog('read nav & lock screen state', summary, 'info');
      finishProcess(nId, 'success', summary);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Gagal membaca status layar.';
      finishProcess(nId, 'error', msg);
    } finally {
      setIsExecuting(false);
    }
  };

  const handleSetNavigationMode = async (mode: 'gesture' | 'buttons') => {
    const client = adbRef.current;
    if (!client || !client.isConnected()) return;
    const confirmed = await confirmAction({
      title:
        mode === 'gesture'
          ? 'Aktifkan Navigasi Gestur Layar Penuh?'
          : 'Aktifkan Navigasi 3-Tombol Klasik?',
      message:
        'Mode bilah navigasi sistem di perangkat Android Anda akan langsung beralih.',
      confirmLabel: 'Ubah Navigasi',
    });
    if (!confirmed) return;

    const nId = startProcess(
      'Ubah Mode Navigasi',
      `Mengatur navigasi ke mode ${mode}...`
    );
    setIsExecuting(true);
    try {
      await waitBriefUiBeat();
      const out = await client.setNavigationMode(mode);
      const updated = await client.getNavAndLockScreenState();
      setNavLockState(updated);
      appendLog(`setNavigationMode ${mode}`, out, 'ok');
      finishProcess(nId, 'success', out);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Gagal mengubah navigasi.';
      finishProcess(nId, 'error', msg);
    } finally {
      setIsExecuting(false);
    }
  };

  const handleSetLockOwnerInfo = async (text: string) => {
    const client = adbRef.current;
    if (!client || !client.isConnected()) return;
    const confirmed = await confirmAction({
      title: text.trim()
        ? 'Pasang Teks Info Pemilik di Layar Kunci?'
        : 'Hapus Teks Info Pemilik dari Layar Kunci?',
      message: text.trim()
        ? `Teks "${text.trim().slice(0, 80)}" akan ditampilkan pada Layar Kunci perangkat Android Anda.`
        : 'Pesan pemilik pada Layar Kunci akan dikosongkan.',
      confirmLabel: 'Simpan Perubahan',
    });
    if (!confirmed) return;

    const nId = startProcess(
      'Atur Info Pemilik Layar Kunci',
      'Menulis pengaturan lock_screen_owner_info...'
    );
    setIsExecuting(true);
    try {
      await waitBriefUiBeat();
      const out = await client.setLockScreenOwnerInfo(text);
      const updated = await client.getNavAndLockScreenState();
      setNavLockState(updated);
      appendLog('settings put secure lock_screen_owner_info', out, 'ok');
      finishProcess(nId, 'success', out);
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Gagal menyimpan teks Layar Kunci.';
      finishProcess(nId, 'error', msg);
    } finally {
      setIsExecuting(false);
    }
  };

  const handleScanShizukuStatus = async () => {
    const client = adbRef.current;
    if (!client || !client.isConnected()) return;
    const nId = startProcess(
      'Periksa Status Shizuku',
      'Memeriksa instalasi & proses shizuku_server...'
    );
    setIsExecuting(true);
    try {
      await waitBriefUiBeat(60);
      const st = await client.getShizukuStatus();
      setShizukuStatus(st);
      const summary = st.installed
        ? `Shizuku ${st.versionName || ''} · Status: ${st.running ? 'Berjalan' : 'Belum Aktif'}`
        : 'Aplikasi Shizuku belum terpasang di perangkat.';
      appendLog('check shizuku status', summary, 'info');
      finishProcess(nId, 'success', summary);
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Gagal memeriksa status Shizuku.';
      finishProcess(nId, 'error', msg);
    } finally {
      setIsExecuting(false);
    }
  };

  const handleStartShizuku = async () => {
    const client = adbRef.current;
    if (!client || !client.isConnected()) return;
    const confirmed = await confirmAction({
      title: 'Aktifkan Layanan Shizuku via WebUSB?',
      message:
        'Skrip aktivasi resmi Shizuku (/sdcard/Android/data/moe.shizuku.privileged.api/start.sh) akan dijalankan melalui shell ADB.',
      confirmLabel: 'Aktifkan Shizuku',
    });
    if (!confirmed) return;

    const nId = startProcess(
      'Aktifkan Layanan Shizuku',
      'Menjalankan start.sh Shizuku via ADB...'
    );
    setIsExecuting(true);
    try {
      await waitBriefUiBeat();
      const out = await client.startShizukuService();
      const updated = await client.getShizukuStatus();
      setShizukuStatus(updated);
      appendLog('start shizuku server', out, 'ok');
      finishProcess(nId, 'success', out);
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Gagal mengaktifkan layanan Shizuku.';
      appendLog('start shizuku', msg, 'error');
      finishProcess(nId, 'error', msg);
    } finally {
      setIsExecuting(false);
    }
  };

  const handleScanWarrantyImei = async () => {
    const client = adbRef.current;
    if (!client || !client.isConnected()) return;
    const nId = startProcess(
      'Baca Identitas IMEI & Garansi',
      'Membaca IMEI slot 1/2, Serial Number, SKU Indonesia & status bootloader...'
    );
    setIsExecuting(true);
    try {
      await waitBriefUiBeat(60);
      const info = await client.getWarrantyImeiInfo();
      setWarrantyInfo(info);
      const summary = `S/N: ${info.serialNumber} · SKU: ${
        info.isOfficialIndonesiaSku ? 'Resmi Indonesia (ID)' : info.modDevice
      } · IMEI1: ${info.imei1 || 'Gunakan *#06#'}`;
      appendLog('audit warranty & imei', summary, 'info');
      finishProcess(nId, 'success', summary);
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Gagal membaca informasi IMEI dan garansi.';
      appendLog('audit warranty & imei', msg, 'error');
      finishProcess(nId, 'error', msg);
    } finally {
      setIsExecuting(false);
    }
  };

  const handleOpenDialerImei = async () => {
    await handleLaunchAppOrIntent({ type: 'tel', value: '*#06#' });
  };

  const handleScanArtDexopt = async () => {
    const client = adbRef.current;
    if (!client || !client.isConnected()) return;
    const nId = startProcess(
      'Pindai Status Kompilasi ART',
      'Membaca filter dexopt (speed / speed-profile / verify) dari perangkat...'
    );
    setIsExecuting(true);
    try {
      await waitBriefUiBeat(60);
      const entries = await client.scanArtDexoptStatus();
      setArtEntries(entries);
      const optimalCount = entries.filter((e) => {
        const s = e.status.toLowerCase();
        return s === 'speed' || s === 'speed-profile' || s === 'everything';
      }).length;
      const summary = `${entries.length} paket terpindai (${optimalCount} sudah optimal, ${
        entries.length - optimalCount
      } perlu kompilasi).`;
      appendLog('dumpsys package dexopt', summary, 'info');
      finishProcess(nId, 'success', summary);
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Gagal memindai status ART dexopt.';
      appendLog('dumpsys package dexopt', msg, 'error');
      finishProcess(nId, 'error', msg);
    } finally {
      setIsExecuting(false);
    }
  };

  const handleScanBackgroundAudit = async () => {
    const client = adbRef.current;
    if (!client || !client.isConnected()) return;
    const nId = startProcess(
      'Pindai Wake-Lock & Standby Bucket',
      'Membaca izin WAKE_LOCK, RUN_ANY_IN_BACKGROUND, dan Standby Bucket aplikasi...'
    );
    setIsExecuting(true);
    try {
      await waitBriefUiBeat(60);
      const entries = await client.scanBackgroundWakelockAudit();
      setBackgroundAuditEntries(entries);
      const restrictedCount = entries.filter(
        (e) => e.standbyBucket === 'restricted' || e.wakeLockMode === 'ignore'
      ).length;
      const summary = `${entries.length} paket diaudit (${restrictedCount} dibatasi, ${
        entries.length - restrictedCount
      } masih bebas).`;
      appendLog('audit wakelock & standby bucket', summary, 'info');
      finishProcess(nId, 'success', summary);
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Gagal memindai Wake-Lock dan Standby Bucket.';
      appendLog('audit wakelock & standby bucket', msg, 'error');
      finishProcess(nId, 'error', msg);
    } finally {
      setIsExecuting(false);
    }
  };

  const handleScanGameOverlays = async () => {
    const client = adbRef.current;
    if (!client || !client.isConnected()) return;
    const nId = startProcess(
      'Pindai Game Overlay Studio',
      'Membaca konfigurasi resolusi downscale & batas FPS via device_config list game_overlay...'
    );
    setIsExecuting(true);
    try {
      await waitBriefUiBeat(60);
      const entries = await client.scanGameOverlayStates();
      setGameOverlayStates(entries);
      const summary = `${entries.length} entri game_overlay aktif terdeteksi di perangkat.`;
      appendLog('device_config list game_overlay', summary, 'info');
      finishProcess(nId, 'success', summary);
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Gagal membaca status Game Overlay Studio.';
      appendLog('device_config list game_overlay', msg, 'error');
      finishProcess(nId, 'error', msg);
    } finally {
      setIsExecuting(false);
    }
  };

  const handleScanDeviceSensors = async () => {
    const client = adbRef.current;
    if (!client || !client.isConnected()) return;
    const nId = startProcess(
      'Pindai Sensor Perangkat',
      'Membaca daftar sensor aktif (Gyro, Accelerometer, Proximity, Magnetometer, Light) via dumpsys sensorservice...'
    );
    setIsExecuting(true);
    try {
      await waitBriefUiBeat(60);
      const entries = await client.scanDeviceSensors();
      setDeviceSensors(entries);
      const summary = `${entries.length} modul sensor perangkat terdeteksi dari sensorservice.`;
      appendLog('dumpsys sensorservice', summary, 'info');
      finishProcess(nId, 'success', summary);
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Gagal membaca daftar sensor perangkat.';
      appendLog('dumpsys sensorservice', msg, 'error');
      finishProcess(nId, 'error', msg);
    } finally {
      setIsExecuting(false);
    }
  };

  const handleScanSpywareAudit = async () => {
    const client = adbRef.current;
    if (!client || !client.isConnected()) return;
    const nId = startProcess(
      'Audit APK Berbahaya & Izin Tersembunyi',
      'Memeriksa sumber installer aplikasi pihak ketiga, layanan Accessibility aktif, serta izin AppOps berisiko (Kamera, Mikrofon, GPS, Overlay, SMS)...'
    );
    setIsExecuting(true);
    try {
      await waitBriefUiBeat(60);
      const entries = await client.scanInstalledAppPermissionsAudit();
      setSpywareAuditEntries(entries);
      const highCount = entries.filter((e) => e.riskLevel === 'high').length;
      const summary = `${entries.length} aplikasi pihak ketiga diaudit (${highCount} berisiko tinggi, ${
        entries.filter((e) => e.installerCategory === 'sideloaded').length
      } APK sideload).`;
      appendLog('audit spyware & appops', summary, 'info');
      finishProcess(nId, 'success', summary);
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Gagal menjalankan audit spyware dan izin tersembunyi.';
      appendLog('audit spyware & appops', msg, 'error');
      finishProcess(nId, 'error', msg);
    } finally {
      setIsExecuting(false);
    }
  };

  const handleToggleAdStep = (stepId: string) => {
    setCompletedAdSteps((prev) =>
      prev.includes(stepId)
        ? prev.filter((id) => id !== stepId)
        : [...prev, stepId]
    );
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#090B10] text-slate-100">
      {securityConfig.enabled && isAppLocked && (
        <AppLockScreen
          securityConfig={securityConfig}
          isUsbConnected={isUsbConnected}
          onUnlockSuccess={(updated) => {
            setSecurityConfig(updated);
            setIsAppLocked(false);
          }}
          onConfigUpdate={setSecurityConfig}
          onEmergencyDisconnectUsb={async () => {
            if (adbRef.current) {
              await adbRef.current.disconnect();
              adbRef.current = null;
            }
            resetDeviceSessionStates();
          }}
        />
      )}

      <UsbConnectionStepsModal
        state={usbModalState}
        deviceInfo={deviceInfo}
        installedCount={installedPackages ? installedPackages.size : null}
        onClose={() =>
          setUsbModalState((prev) => ({
            ...prev,
            open: false,
          }))
        }
        onStartConnect={() => {
          if (!isConnecting && !isUsbConnected) {
            handleToggleUsb();
          }
        }}
        onNavigateTab={setActiveTab}
      />

      <Header
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        isUsbConnected={isUsbConnected}
        isConnecting={isConnecting}
        onToggleUsb={handleToggleUsb}
        isPinEnabled={securityConfig.enabled}
        onLockApp={() => setIsAppLocked(true)}
        onOpenCommandPalette={() => setIsCommandPaletteOpen(true)}
      />

      <main className="flex-1 max-w-[1440px] w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8">
        <div className="grid grid-cols-1 xl:grid-cols-[1fr_380px] gap-6 items-start">
          <div className="min-w-0 relative overflow-x-clip">
            <AnimatePresence mode="popLayout" initial={false} custom={tabDirection}>
              <motion.div
                key={activeTab}
                custom={tabDirection}
                variants={MAIN_TAB_VARIANTS}
                initial="enter"
                animate="center"
                exit="exit"
                className="w-full will-change-transform"
              >
                {activeTab === 'packages' && (
                  <PackageManager
                    model={model}
                    deviceInfo={deviceInfo}
                    onChangeModel={handleChangeModel}
                    packages={allPackages}
                    selectedIds={selectedIds}
                    estimatedRamMb={estimatedRamMb}
                    onTogglePackage={handleTogglePackage}
                    onApplyPreset={handleApplyPreset}
                    onSelectVisibleSafe={handleSelectVisibleSafe}
                    onAddCustomPackage={handleAddCustomPackage}
                    installedPackages={installedPackages}
                    userPackages={userPackages}
                    systemPackages={systemPackages}
                    backedUpIds={backedUpIds}
                    isUsbConnected={isUsbConnected}
                    isExecuting={isExecuting}
                    onConnectUsb={handleToggleUsb}
                    onRescanInstalled={handleManualRescanPackages}
                    onExportInstalledInventory={handleExportInstalledInventory}
                    onRunCommands={handleRunRawCommands}
                    onBackupSinglePackage={(pkg) =>
                      handleBackupPackageIds([pkg.id])
                    }
                    onRestoreSinglePackage={handleRestoreSingleById}
                    mode={mode}
                    requestedSearch={requestedPackageSearch}
                  />
                )}

                {activeTab === 'backup' && (
                  <BackupRestoreView
                    model={model}
                    selectedIds={selectedIds}
                    backups={apkBackups}
                    dataBackups={dataBackups}
                    isLoadingBackups={isLoadingBackups}
                    isUsbConnected={isUsbConnected}
                    isExecuting={isExecuting}
                    backupProgressText={backupProgressText}
                    onBackupSelectedViaUsb={() =>
                      handleBackupPackageIds(selectedIds)
                    }
                    onRestoreBackupViaUsb={handleRestoreRecord}
                    onDeleteBackup={handleDeleteBackup}
                    onClearAllBackups={handleClearAllBackups}
                    onImportLocalApks={handleImportLocalApks}
                    onBackupDataSelectedViaUsb={() =>
                      handleBackupDataPackageIds(selectedIds)
                    }
                    onRestoreDataBackupViaUsb={handleRestoreDataRecord}
                    onDeleteDataBackup={handleDeleteDataBackup}
                    onClearAllDataBackups={handleClearAllDataBackups}
                    onImportLocalDataTar={handleImportLocalDataTar}
                    onExportProfileJson={handleExportProfileJson}
                    onImportProfileJson={handleImportProfileJson}
                    customPackagesCount={customPackages.length}
                    completedAdStepsCount={completedAdSteps.length}
                    customPackages={customPackages}
                    completedAdSteps={completedAdSteps}
                    autoBackupBeforeUninstall={autoBackupBeforeUninstall}
                    onApplyCloudProfile={handleApplyCloudProfile}
                    currentSdcardPath={currentSdcardPath}
                    sdCardEntries={sdCardEntries}
                    quickFolderSizes={quickFolderSizes}
                    onConnectUsb={handleToggleUsb}
                    onBrowseSdcard={handleBrowseSdcard}
                    onScanQuickFolders={handleScanQuickFolders}
                    onDownloadSdcardFile={(entry) =>
                      handleDownloadSdcardFiles([entry])
                    }
                    onDownloadSelectedSdcardFiles={handleDownloadSdcardFiles}
                    onBackupSdcardItemsAsTar={handleBackupSdcardItemsAsTar}
                    onUploadFilesToPhone={handleUploadFilesToPhone}
                    onRestoreFilesTarToPhone={handleRestoreFilesTarToPhone}
                    contactBackup={contactBackup}
                    onScanContactsVcf={handleScanContactsVcf}
                    onRunCommands={handleRunRawCommands}
                  />
                )}

                {activeTab === 'ads' && (
                  <AdRemovalGuide
                    completedSteps={completedAdSteps}
                    onToggleStep={handleToggleAdStep}
                    isUsbConnected={isUsbConnected}
                    isApplyingDns={isExecuting}
                    onApplyDns={handleApplyPrivateDns}
                    networkStatus={networkDnsStatus}
                    onCheckNetworkStatus={handleCheckNetworkStatus}
                  />
                )}

                {activeTab === 'performance' && (
                  <PerformanceTweaks
                    model={model}
                    deviceInfo={deviceInfo}
                    isUsbConnected={isUsbConnected}
                    isExecuting={isExecuting}
                    userPackages={userPackages}
                    displayDensity={displayDensity}
                    displaySize={displaySize}
                    healthMetrics={healthMetrics}
                    batteryDiagnostics={batteryDiagnostics}
                    ramProcesses={ramProcesses}
                    thermalFps={thermalFps}
                    thermalHistory={thermalHistory}
                    foregroundActivity={foregroundActivity}
                    logcatEntries={logcatEntries}
                    selectedIds={selectedIds}
                    screenshotUrl={screenshotUrl}
                    recordedVideoUrl={recordedVideoUrl}
                    junkItems={junkItems}
                    largeFiles={largeFiles}
                    specialAccessEntries={specialAccessEntries}
                    installSources={installSources}
                    deviceUsers={deviceUsers}
                    defaultRoles={defaultRoles}
                    quickDisplayState={quickDisplayState}
                    idleDozeData={idleDozeData}
                    hardwareInfo={hardwareInfo}
                    emptyFolders={emptyFolders}
                    lastCacheTrimResult={lastCacheTrimResult}
                    focusReadabilityState={focusReadabilityState}
                    romReadiness={romReadiness}
                    monetState={monetState}
                    wirelessAdbInfo={wirelessAdbInfo}
                    pingOutput={pingOutput}
                    onConnectUsb={handleToggleUsb}
                    onRefreshDensity={() => {
                      if (adbRef.current && adbRef.current.isConnected()) {
                        refreshDisplayDensity(adbRef.current);
                      }
                    }}
                    onRefreshDisplaySize={() => {
                      if (adbRef.current && adbRef.current.isConnected()) {
                        refreshDisplaySize(adbRef.current);
                      }
                    }}
                    onRunCommands={handleRunRawCommands}
                    onRunCommandsWithResult={executeRawCommandsWithResult}
                    onRefreshMetrics={handleRefreshMetrics}
                    onScanBatteryDiagnostics={handleScanBatteryDiagnostics}
                    onScanRamProcesses={handleScanRamProcesses}
                    onSampleThermalFps={handleSampleThermalFps}
                    onResetThermalHistory={() => {
                      setThermalHistory([]);
                      try {
                        localStorage.removeItem(STORAGE_KEYS.thermalHistory30m);
                      } catch {
                        // Ignore storage errors
                      }
                    }}
                    onTriggerPhoneVibration={handleSilentThermalVibrateAlert}
                    onDetectForeground={handleDetectForeground}
                    onFetchLogcat={handleFetchLogcat}
                    onClearLogcat={handleClearLogcat}
                    onInspectAppOps={handleInspectAppOps}
                    onToggleAppOp={handleToggleAppOp}
                    onScanSpecialAccess={handleScanSpecialAccess}
                    onRevokeSpecialAccess={handleRevokeSpecialAccess}
                    onScanInstallSources={handleScanInstallSources}
                    onScanDeviceUsers={handleScanDeviceUsers}
                    onRemoveDualAppUserOrPackage={handleRemoveDualAppUserOrPackage}
                    onScanDefaultRoles={handleScanDefaultRoles}
                    onSetDefaultRole={handleSetDefaultRole}
                    onRefreshQuickDisplayState={handleRefreshQuickDisplayState}
                    onToggleDemoMode={handleToggleDemoMode}
                    onLaunchAppOrIntent={handleLaunchAppOrIntent}
                    onScanIdleDoze={handleScanIdleDoze}
                    onRemoveDozeWhitelist={handleRemoveDozeWhitelist}
                    onTriggerDeepDoze={handleTriggerDeepDoze}
                    onScanHardwareInfo={handleScanHardwareInfo}
                    onTestVibration={handleTestVibration}
                    onTrimAllCaches={handleTrimAllCaches}
                    onScanEmptyFolders={handleScanEmptyFolders}
                    onDeleteEmptyFolders={handleDeleteEmptyFolders}
                    onRefreshFocusReadabilityState={handleRefreshFocusReadabilityState}
                    onSetPerAppLocale={handleSetPerAppLocale}
                    onAddToQueue={handleAddCustomPackage}
                    onCaptureScreenshot={handleCaptureScreenshot}
                    onCaptureMirrorFrame={handleCaptureMirrorFrame}
                    onSendTouchTap={handleSendTouchTap}
                    onSendTouchSwipe={handleSendTouchSwipe}
                    onRecordScreenMp4={handleRecordScreenMp4}
                    onEnableWirelessAdb={handleEnableWirelessAdb}
                    onRunPingTest={handleRunPingTest}
                    onReboot={handleReboot}
                    onScanJunk={handleScanJunk}
                    onCleanJunkPaths={handleCleanJunkPaths}
                    onScanLargeFiles={handleScanLargeFiles}
                    onDownloadLargeFile={handleDownloadLargeFile}
                    onDeleteLargeFile={handleDeleteLargeFile}
                    onBatchInstallApks={handleBatchInstallApks}
                    onBatchInstallApkBundles={handleBatchInstallApkBundles}
                    onRunTerminalCommand={handleRunTerminalCommand}
                    onScanCustomRomReadiness={handleScanCustomRomReadiness}
                    onRefreshMonetState={handleRefreshMonetState}
                    onApplyMonetTheme={handleApplyMonetTheme}
                    onResetMonetTheme={handleResetMonetTheme}
                    onSetSystemNightMode={handleSetSystemNightMode}
                    onPushWallpaper={handlePushWallpaper}
                    onPushMtzTheme={handlePushMtzTheme}
                    networkSignalInfo={networkSignalInfo}
                    audioBluetoothState={audioBluetoothState}
                    navLockState={navLockState}
                    shizukuStatus={shizukuStatus}
                    onScanNetworkSignal={handleScanNetworkSignal}
                    onResetWifi={handleResetWifi}
                    onRefreshAudioBluetooth={handleRefreshAudioBluetooth}
                    onSetStreamVolume={handleSetStreamVolume}
                    onToggleSoundFeedback={handleToggleSoundFeedback}
                    onRefreshNavLockState={handleRefreshNavLockState}
                    onSetNavigationMode={handleSetNavigationMode}
                    onSetLockOwnerInfo={handleSetLockOwnerInfo}
                    onScanShizukuStatus={handleScanShizukuStatus}
                    onStartShizuku={handleStartShizuku}
                    warrantyInfo={warrantyInfo}
                    onScanWarrantyImei={handleScanWarrantyImei}
                    onOpenDialerImei={handleOpenDialerImei}
                    artEntries={artEntries}
                    onScanArtDexopt={handleScanArtDexopt}
                    backgroundAuditEntries={backgroundAuditEntries}
                    onScanBackgroundAudit={handleScanBackgroundAudit}
                    gameOverlayStates={gameOverlayStates}
                    onScanGameOverlays={handleScanGameOverlays}
                    deviceSensors={deviceSensors}
                    onScanDeviceSensors={handleScanDeviceSensors}
                    spywareAuditEntries={spywareAuditEntries}
                    onScanSpywareAudit={handleScanSpywareAudit}
                    isFloatingFpsOpen={isFloatingFpsOpen}
                    isFloatingFpsPolling={isFloatingFpsPolling}
                    targetFpsLimit={targetFpsLimit}
                    floatingFpsSample={floatingFpsSample}
                    floatingFpsHistory={floatingFpsHistory}
                    onToggleFloatingFps={handleToggleFloatingFps}
                    onChangeTargetFpsLimit={setTargetFpsLimit}
                    onStartLiveSurfaceFps={() => {
                      setIsFloatingFpsOpen(true);
                      if (isUsbConnected) {
                        setIsFloatingFpsPolling(true);
                      }
                    }}
                    onSampleSurfaceFpsOnce={() => handleSampleFloatingFps(false)}
                    onResetFpsHistory={() => {
                      setFloatingFpsHistory([]);
                      setFloatingFpsSample(null);
                    }}
                    onTogglePhoneRefreshOverlay={handleTogglePhoneRefreshOverlay}
                    chargingSample={chargingSample}
                    chargingHistory={chargingHistory}
                    onSampleCharging={handleSampleCharging}
                    onResetChargingHistory={handleResetChargingHistory}
                    onCaptureSystemSnapshot={handleCaptureSystemSnapshot}
                    debloatTelemetryHistory={debloatTelemetryHistory}
                    onSampleDebloatTelemetry={handleSampleDebloatTelemetry}
                    onResetDebloatTelemetry={handleResetDebloatTelemetry}
                    requestedSubTab={requestedOptimSubTab}
                  />
                )}

                {activeTab === 'security' && (
                  <SecurityPanel
                    securityConfig={securityConfig}
                    isUsbConnected={isUsbConnected}
                    onUpdateSecurityConfig={setSecurityConfig}
                    onLockNow={() => setIsAppLocked(true)}
                    onPanicWipeLocalData={handlePanicWipeLocalData}
                  />
                )}

                {activeTab === 'guide' && <AdbSetupGuide />}

                {activeTab === 'changelog' && <UpdateLogView />}
              </motion.div>
            </AnimatePresence>
          </div>

          <div className="xl:sticky xl:top-24">
            <ExecutionSidebar
              model={model}
              selectedIds={selectedIds}
              estimatedRamMb={estimatedRamMb}
              mode={mode}
              onChangeMode={handleChangeMode}
              onClearSelection={() => setSelectedIds([])}
              isUsbConnected={isUsbConnected}
              deviceInfo={deviceInfo}
              usbError={usbError}
              isExecuting={isExecuting}
              onExecuteUsb={handleExecuteUsb}
              onScanInstalled={handleManualRescanPackages}
              autoBackupBeforeUninstall={autoBackupBeforeUninstall}
              onToggleAutoBackup={setAutoBackupBeforeUninstall}
              backedUpCount={apkBackups.length}
              onBackupSelectedViaUsb={() => handleBackupPackageIds(selectedIds)}
              onOpenBackupTab={() => setActiveTab('backup')}
              logs={logs}
              onClearLogs={() => setLogs([])}
              activeQuickMode={activeQuickMode}
              onApplyQuickMode={handleApplyQuickMode}
              onOpenAuditReport={() => setIsAuditReportOpen(true)}
            />
          </div>
        </div>
      </main>

      <CommandPaletteModal
        isOpen={isCommandPaletteOpen}
        onClose={() => setIsCommandPaletteOpen(false)}
        model={model}
        isUsbConnected={isUsbConnected}
        onSelectTab={setActiveTab}
        onNavigateOptimSubTab={handleNavigateOptimSubTab}
        onToggleUsb={handleToggleUsb}
        onApplyQuickMode={handleApplyQuickMode}
        onOpenAuditReport={() => setIsAuditReportOpen(true)}
        onJumpToPackage={handleJumpToPackageFromPalette}
      />

      <DeviceAuditReportModal
        isOpen={isAuditReportOpen}
        onClose={() => setIsAuditReportOpen(false)}
        payload={{
          model,
          deviceInfo,
          isUsbConnected,
          healthMetrics,
          batteryDiagnostics,
          chargingSample,
          thermalFps,
          thermalHistory,
          floatingFpsHistory,
          spywareAuditEntries,
          selectedIds,
          installedCount: installedPackages ? installedPackages.size : null,
          actionMode: mode,
          activeQuickMode,
          thermalThresholdC: loadThermalPulseSettings().thresholdC,
        }}
      />

      <FloatingFpsOverlay
        isOpen={isFloatingFpsOpen}
        isUsbConnected={isUsbConnected}
        isExecuting={isExecuting}
        isPolling={isFloatingFpsPolling}
        intervalMs={floatingFpsIntervalMs}
        targetFpsLimit={targetFpsLimit}
        sample={floatingFpsSample}
        history={floatingFpsHistory}
        onClose={() => {
          setIsFloatingFpsOpen(false);
          setIsFloatingFpsPolling(false);
        }}
        onTogglePolling={() => setIsFloatingFpsPolling((prev) => !prev)}
        onChangeIntervalMs={setFloatingFpsIntervalMs}
        onChangeTargetFpsLimit={setTargetFpsLimit}
        onSampleOnce={() => handleSampleFloatingFps(false)}
        onResetSession={() => {
          setFloatingFpsHistory([]);
          setFloatingFpsSample(null);
        }}
        onTogglePhoneOverlay={handleTogglePhoneRefreshOverlay}
      />

      <OfflineIndicator />

      <footer className="border-t border-slate-800/90 bg-[#0B0E15] mt-12">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 text-xs text-slate-400">
          <span>
            Android Debloater Pro · Universal Optimizer &amp; WebUSB ADB tanpa root untuk Samsung One UI, OPPO/Realme, vivo/iQOO, Infinix/Tecno, Xiaomi/POCO &amp; Pixel
          </span>
          <span>
            Cadangan APK &amp; data disimpan secara lokal di perangkat Anda dan dapat dipulihkan kapan saja.
          </span>
        </div>
      </footer>
    </div>
  );
}

export default function App() {
  return (
    <MotionConfig reducedMotion="user">
      <ProcessNotificationProvider>
        <AppContent />
      </ProcessNotificationProvider>
    </MotionConfig>
  );
}
