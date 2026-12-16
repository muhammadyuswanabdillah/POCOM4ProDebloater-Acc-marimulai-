import React from 'react';
import { motion, MotionConfig, useReducedMotion } from 'motion/react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  Activity,
  BatteryCharging,
  Cpu,
  HardDrive,
  Camera,
  Power,
  RefreshCw,
  Download,
  Usb,
  Square,
  Moon,
  Plus,
  Check,
  Flame,
  Battery,
  Zap,
  Gauge,
  Pause,
  Play,
  ShieldAlert,
  Bell,
  BellOff,
  Crosshair,
  ShieldCheck,
  Vibrate,
  Volume2,
  Clock,
  Monitor,
  SlidersHorizontal,
} from 'lucide-react';
import {
  ALL_CURATED_PACKAGES,
  COMMON_BACKGROUND_TARGETS,
  DeviceModel,
} from '../data/pocoPackages';
import {
  BatteryDiagnosticsData,
  ChargingTelemetrySample,
  ForegroundActivityInfo,
  HardwareDeepInfo,
  IdleDozeAuditData,
  SurfaceFlingerFloatingSample,
  ThermalFpsSnapshot,
} from '../utils/webAdb';
import {
  evaluateThermalAlertTrigger,
  getPhoneVibrationDurationMs,
  getThermalPulseClassName,
  isThermalPulseTriggered,
  playCustomThermalAlertSound,
  THERMAL_SOUND_PRESETS,
  THERMAL_VIBRATION_PATTERNS,
  triggerCustomBrowserVibration,
  tryAcquireGlobalThermalAlertLock,
  useThermalPulseSettings,
} from '../utils/thermalAlertSettings';
import { useProcessNotification } from './ProcessNotificationContext';
import { ChargingMonitorPanel } from './ChargingMonitorPanel';
import { ChargeLimit80Control } from './ChargeLimit80Control';
import { FpsHistoryChartPanel } from './FpsHistoryChartPanel';
import { GamingSessionReportPanel } from './GamingSessionReportPanel';
import { SocThermalHistoryPanel } from './SocThermalHistoryPanel';
import { ThermalPulseSettingsPanel } from './ThermalPulseSettingsPanel';
import { CustomFpsTarget } from './FloatingFpsOverlay';
import {
  CounterTransitionBadge,
  NumberTicker,
  PollingIntervalSelector,
  PulsingIndicatorDot,
  SpringAnimatedNumber,
  SpringProgressBar,
  TelemetryStatBadge,
  formatIntervalShort,
  formatIntervalVerbose,
  loadSavedPollIntervalMs,
  savePollIntervalMs,
} from './TelemetryMotionPrimitives';

const HEALTH_POLL_STORAGE_KEY = 'poco_health_metrics_poll_ms_v1';
const MONITOR_THERMAL_POLL_STORAGE_KEY = 'poco_monitor_thermal_poll_ms_v1';

export interface DeviceHealthMetrics {
  batteryLevel: number | null;
  batteryTempC: number | null;
  batteryVoltageMv: number | null;
  batteryStatus: string;
  batteryHealth: string;
  memTotalMb: number;
  memAvailableMb: number;
  memUsedMb: number;
  swapTotalMb: number;
  storageTotalGb: number;
  storageFreeGb: number;
}

export interface RamProcessItem {
  pid: string;
  processName: string;
  packageId: string;
  ramMb: number;
}

const CRITICAL_IDS = new Set(
  ALL_CURATED_PACKAGES.filter((p) => p.safety === 'critical').map((p) => p.id)
);

interface DeviceMonitorPanelProps {
  model?: DeviceModel;
  isUsbConnected: boolean;
  isExecuting: boolean;
  metrics: DeviceHealthMetrics | null;
  batteryDiagnostics: BatteryDiagnosticsData | null;
  ramProcesses: RamProcessItem[] | null;
  thermalFps: ThermalFpsSnapshot | null;
  thermalHistory?: ThermalFpsSnapshot[];
  foregroundActivity: ForegroundActivityInfo | null;
  idleDozeData: IdleDozeAuditData | null;
  hardwareInfo: HardwareDeepInfo | null;
  selectedIds: string[];
  screenshotUrl: string | null;
  onConnectUsb: () => void;
  onRefreshMetrics: (silent?: boolean) => Promise<void> | void;
  onScanBatteryDiagnostics: () => void;
  onScanRamProcesses: () => void;
  onSampleThermalFps: (silent?: boolean) => Promise<void> | void;
  onResetThermalHistory?: () => void;
  onTriggerPhoneVibration?: (durationMs?: number) => Promise<void> | void;
  onDetectForeground: (silent?: boolean) => Promise<void> | void;
  onScanIdleDoze: () => Promise<void> | void;
  onRemoveDozeWhitelist: (pkgId: string) => Promise<void> | void;
  onTriggerDeepDoze: (restore?: boolean) => Promise<void> | void;
  onScanHardwareInfo: () => Promise<void> | void;
  onTestVibration: () => Promise<void> | void;
  onRunCommands: (title: string, commands: string[]) => Promise<void> | void;
  onRunCommandsWithResult?: (
    title: string,
    commands: string[]
  ) => Promise<boolean>;
  isCrossOemNonXiaomi?: boolean;
  onAddToQueue: (pkgId: string) => void;
  onCaptureScreenshot: () => void;
  onReboot: (target: 'system' | 'recovery' | 'bootloader') => void;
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
}

export const DeviceMonitorPanel: React.FC<DeviceMonitorPanelProps> = ({
  model = 'universal',
  isUsbConnected,
  isExecuting,
  metrics,
  batteryDiagnostics,
  ramProcesses,
  thermalFps,
  thermalHistory: sharedThermalHistory,
  foregroundActivity,
  idleDozeData,
  hardwareInfo,
  selectedIds,
  screenshotUrl,
  onConnectUsb,
  onRefreshMetrics,
  onScanBatteryDiagnostics,
  onScanRamProcesses,
  onSampleThermalFps,
  onResetThermalHistory,
  onTriggerPhoneVibration,
  onDetectForeground,
  onScanIdleDoze,
  onRemoveDozeWhitelist,
  onTriggerDeepDoze,
  onScanHardwareInfo,
  onTestVibration,
  onRunCommands,
  onRunCommandsWithResult,
  isCrossOemNonXiaomi = false,
  onAddToQueue,
  onCaptureScreenshot,
  onReboot,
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
}) => {
  const { confirmAction, notifyQuickProcess } = useProcessNotification();
  const { settings: pulseSettings } = useThermalPulseSettings();
  const shouldReduceMotion = Boolean(useReducedMotion());
  const monitorBatteryChartId = React.useId().replace(/:/g, '');
  const [isLiveHealth, setIsLiveHealth] = React.useState(false);
  const [healthPollIntervalMs, setHealthPollIntervalMs] = React.useState<number>(
    () => loadSavedPollIntervalMs(HEALTH_POLL_STORAGE_KEY, 3000, 500, 30000)
  );
  const [healthSampleTick, setHealthSampleTick] = React.useState(0);
  const [isLiveThermal, setIsLiveThermal] = React.useState(false);
  const [thermalPollIntervalMs, setThermalPollIntervalMs] =
    React.useState<number>(() =>
      loadSavedPollIntervalMs(MONITOR_THERMAL_POLL_STORAGE_KEY, 2200, 500, 30000)
    );
  const [isWatchingPopup, setIsWatchingPopup] = React.useState(false);
  const [showQuickPulseSettings, setShowQuickPulseSettings] =
    React.useState(false);
  const [localThermalHistory, setLocalThermalHistory] = React.useState<
    ThermalFpsSnapshot[]
  >([]);
  const lastMonitorAlertKeyRef = React.useRef<string | null>(null);
  const lastMonitorAlertAtMsRef = React.useRef<number>(0);
  const wasMonitorAboveRef = React.useRef<boolean>(false);
  const healthPollingInFlightRef = React.useRef(false);
  const thermalPollingInFlightRef = React.useRef(false);
  const refreshMetricsRef = React.useRef(onRefreshMetrics);
  refreshMetricsRef.current = onRefreshMetrics;
  const sampleThermalFpsRef = React.useRef(onSampleThermalFps);
  sampleThermalFpsRef.current = onSampleThermalFps;

  const handleChangeHealthPollInterval = (nextMs: number) => {
    setHealthPollIntervalMs(nextMs);
    savePollIntervalMs(HEALTH_POLL_STORAGE_KEY, nextMs);
  };

  const handleChangeThermalPollInterval = (nextMs: number) => {
    setThermalPollIntervalMs(nextMs);
    savePollIntervalMs(MONITOR_THERMAL_POLL_STORAGE_KEY, nextMs);
  };

  React.useEffect(() => {
    if (!thermalFps || sharedThermalHistory !== undefined) return;
    setLocalThermalHistory((prev) => {
      if (
        prev.length > 0 &&
        prev[prev.length - 1].timestamp === thermalFps.timestamp
      ) {
        return prev;
      }
      return [...prev, thermalFps].slice(-960);
    });
  }, [thermalFps, sharedThermalHistory]);

  const thermalHistory = sharedThermalHistory ?? localThermalHistory;

  React.useEffect(() => {
    if (pulseSettings.alertChannel === 'off') return;
    const socTemp = thermalFps?.socTempC ?? null;
    const batTemp = thermalFps?.batteryTempC ?? metrics?.batteryTempC ?? null;
    const evalResult = evaluateThermalAlertTrigger(
      pulseSettings,
      socTemp,
      batTemp
    );
    if (evalResult.maxTempC === null) return;

    const stamp = thermalFps?.timestamp ?? '';
    const sampleKey = `${socTemp ?? 'n'}-${batTemp ?? 'n'}-${stamp}-${pulseSettings.thresholdC}-${pulseSettings.sensorTarget}`;
    if (lastMonitorAlertKeyRef.current === sampleKey) return;
    lastMonitorAlertKeyRef.current = sampleKey;

    if (
      !evalResult.triggered &&
      evalResult.maxTempC < pulseSettings.thresholdC - 0.5
    ) {
      wasMonitorAboveRef.current = false;
      return;
    }

    if (evalResult.triggered) {
      const nowMs = Date.now();
      const cooldownMs = pulseSettings.cooldownSec * 1000;
      const crossedFreshly = !wasMonitorAboveRef.current;
      const cooldownElapsed = nowMs - lastMonitorAlertAtMsRef.current >= cooldownMs;

      if (
        (crossedFreshly || cooldownElapsed) &&
        tryAcquireGlobalThermalAlertLock(cooldownMs)
      ) {
        wasMonitorAboveRef.current = true;
        lastMonitorAlertAtMsRef.current = nowMs;
        if (
          pulseSettings.alertChannel === 'both' ||
          pulseSettings.alertChannel === 'sound'
        ) {
          playCustomThermalAlertSound(
            pulseSettings.soundPreset,
            pulseSettings.soundVolume
          );
        }
        if (
          pulseSettings.alertChannel === 'both' ||
          pulseSettings.alertChannel === 'vibrate'
        ) {
          triggerCustomBrowserVibration(pulseSettings.vibrationPattern);
          if (isUsbConnected && onTriggerPhoneVibration && !isExecuting) {
            void onTriggerPhoneVibration(
              getPhoneVibrationDurationMs(pulseSettings.vibrationPattern)
            );
          }
        }
      }
    }
  }, [
    thermalFps,
    metrics,
    pulseSettings,
    isUsbConnected,
    isExecuting,
    onTriggerPhoneVibration,
  ]);

  React.useEffect(() => {
    if (!isUsbConnected) {
      setIsLiveHealth(false);
      setIsLiveThermal(false);
      setIsWatchingPopup(false);
    }
  }, [isUsbConnected]);

  React.useEffect(() => {
    if (!isUsbConnected || !isLiveHealth) return;
    let active = true;
    const poll = async () => {
      if (!active || isExecuting || healthPollingInFlightRef.current) return;
      healthPollingInFlightRef.current = true;
      try {
        await refreshMetricsRef.current(true);
        if (active) setHealthSampleTick((t) => t + 1);
      } finally {
        healthPollingInFlightRef.current = false;
      }
    };
    const timer = window.setInterval(() => {
      void poll();
    }, healthPollIntervalMs);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, [isUsbConnected, isLiveHealth, isExecuting, healthPollIntervalMs]);

  React.useEffect(() => {
    if (!isUsbConnected || !isLiveThermal) return;
    let active = true;
    const poll = async () => {
      if (!active || isExecuting || thermalPollingInFlightRef.current) return;
      thermalPollingInFlightRef.current = true;
      try {
        await sampleThermalFpsRef.current(true);
      } finally {
        thermalPollingInFlightRef.current = false;
      }
    };
    const timer = window.setInterval(() => {
      void poll();
    }, thermalPollIntervalMs);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, [isUsbConnected, isLiveThermal, isExecuting, thermalPollIntervalMs]);

  React.useEffect(() => {
    if (!isUsbConnected || !isWatchingPopup) return;
    const timer = window.setInterval(() => {
      if (!isExecuting) {
        onDetectForeground(true);
      }
    }, 2000);
    return () => window.clearInterval(timer);
  }, [isUsbConnected, isWatchingPopup, isExecuting, onDetectForeground]);

  const handleToggleLiveHealth = async () => {
    if (isLiveHealth) {
      setIsLiveHealth(false);
      return;
    }
    const confirmed = await confirmAction({
      title: 'Aktifkan Live Statistik HP?',
      message: `Sensor baterai, suhu, penggunaan RAM, dan kapasitas penyimpanan perangkat Android Anda akan diperbarui otomatis tiap ${formatIntervalVerbose(healthPollIntervalMs)}.`,
      confirmLabel: 'Mulai Live Statistik',
    });
    if (!confirmed) return;
    setIsLiveHealth(true);
    void onRefreshMetrics(true);
    setHealthSampleTick((t) => t + 1);
  };

  const handleToggleLiveThermal = async () => {
    if (isLiveThermal) {
      setIsLiveThermal(false);
      return;
    }
    const confirmed = await confirmAction({
      title: 'Aktifkan Live Monitor FPS & Suhu?',
      message: `Sensor FPS SurfaceFlinger, suhu SoC/baterai, dan frekuensi CPU perangkat Android Anda akan dipantau otomatis tiap ${formatIntervalVerbose(thermalPollIntervalMs)}.`,
      confirmLabel: 'Mulai Pantau Live',
    });
    if (!confirmed) return;
    setIsLiveThermal(true);
    onSampleThermalFps(false);
  };

  const handleTogglePopupWatch = async () => {
    if (isWatchingPopup) {
      setIsWatchingPopup(false);
      return;
    }
    const confirmed = await confirmAction({
      title: 'Aktifkan Pelacak Pop-up Layar Otomatis?',
      message:
        'Aplikasi akan memeriksa window aktif di layar HP tiap 2 detik agar saat muncul iklan pop-up, paket biang keroknya langsung tertangkap.',
      confirmLabel: 'Mulai Lacak Pop-up',
    });
    if (!confirmed) return;
    setIsWatchingPopup(true);
    onDetectForeground(false);
  };
  const selectedSet = React.useMemo(() => new Set(selectedIds), [selectedIds]);
  const nameLookup = React.useMemo(() => {
    const map = new Map<string, string>();
    ALL_CURATED_PACKAGES.forEach((p) => map.set(p.id, p.name));
    COMMON_BACKGROUND_TARGETS.forEach((p) => {
      if (!map.has(p.id)) map.set(p.id, p.name);
    });
    return map;
  }, []);

  const handleAddQueueWithConfirm = async (pkgId: string, label: string) => {
    const confirmed = await confirmAction({
      title: 'Tambahkan Proses ke Antrean Debloat?',
      message: `Paket ${label} (${pkgId}) akan dimasukkan ke daftar antrean debloat di Panel Eksekusi.`,
      confirmLabel: 'Tambah ke Antrean',
    });
    if (!confirmed) return;
    onAddToQueue(pkgId);
    notifyQuickProcess(
      'Tambah ke Antrean Debloat',
      `Memeriksa paket ${pkgId}...`,
      'Memasukkan ke daftar pilihan...',
      `${label} berhasil ditambahkan ke antrean.`
    );
  };

  if (!isUsbConnected) {
    return (
      <div className="pt-5">
        <div className="p-6 rounded-xl border border-dashed border-slate-700 bg-[#0D1018] flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div className="space-y-1">
            <h2 className="text-sm font-semibold text-slate-100">
              Monitor Kesehatan HP, Kontrol Daya &amp; Screenshot
            </h2>
            <p className="text-xs text-slate-400 max-w-xl leading-relaxed">
              Hubungkan perangkat Android Anda lewat USB untuk membaca suhu baterai, kapasitas RAM bebas, ruang penyimpanan secara real-time, serta mengambil screenshot atau me-restart perangkat langsung dari browser.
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
      </div>
    );
  }

  const ramPct =
    metrics && metrics.memTotalMb > 0
      ? Math.round((metrics.memUsedMb / metrics.memTotalMb) * 100)
      : 0;
  const storageUsedGb =
    metrics && metrics.storageTotalGb > 0
      ? Math.max(0, metrics.storageTotalGb - metrics.storageFreeGb)
      : 0;
  const storagePct =
    metrics && metrics.storageTotalGb > 0
      ? Math.round((storageUsedGb / metrics.storageTotalGb) * 100)
      : 0;

  return (
    <MotionConfig reducedMotion="user">
      <div className="pt-5 space-y-5">
      {/* Live Health Metrics */}
      <div className="border border-slate-800 bg-[#0D1018] rounded-xl p-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3 pb-3 border-b border-slate-800/80">
          <div className="flex items-center gap-2 text-sm font-semibold text-slate-100">
            <Activity className="w-4 h-4 text-amber-400" />
            <span>Statistik Perangkat Langsung</span>
            {isLiveHealth && (
              <TelemetryStatBadge
                accent="emerald"
                pulse
                pulseSpeed="fast"
                className="font-mono text-[10px] rounded-full"
              >
                <span>LIVE {formatIntervalShort(healthPollIntervalMs)}</span>
              </TelemetryStatBadge>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <PollingIntervalSelector
              intervalMs={healthPollIntervalMs}
              onChangeIntervalMs={handleChangeHealthPollInterval}
              presetsMs={[1500, 3000, 5000, 10000]}
              minMs={500}
              maxMs={30000}
              isLive={isLiveHealth}
              accent="amber"
              compact
              samplePulseKey={healthSampleTick}
            />
            <button
              type="button"
              onClick={handleToggleLiveHealth}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg border transition-colors cursor-pointer whitespace-nowrap ${
                isLiveHealth
                  ? 'border-emerald-500/60 bg-emerald-500/15 text-emerald-300'
                  : 'border-slate-700 bg-[#0B0E15] text-slate-200 hover:border-slate-500'
              }`}
            >
              {isLiveHealth ? (
                <>
                  <Pause className="w-3.5 h-3.5" />
                  <span>Hentikan Live</span>
                </>
              ) : (
                <>
                  <Play className="w-3.5 h-3.5 text-amber-400" />
                  <span>Live ({formatIntervalShort(healthPollIntervalMs)})</span>
                </>
              )}
            </button>
            <button
              type="button"
              onClick={() => void onRefreshMetrics(false)}
              disabled={isExecuting}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg bg-amber-400 text-slate-950 hover:bg-amber-300 transition-colors cursor-pointer disabled:opacity-50 whitespace-nowrap"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Segarkan Data HP</span>
            </button>
          </div>
        </div>

        {!metrics ? (
          <div className="py-6 text-center text-xs text-slate-400">
            Klik &ldquo;Segarkan Data HP&rdquo; atau aktifkan mode &ldquo;Live&rdquo; untuk membaca sensor baterai, RAM, dan penyimpanan dari perangkat Android Anda.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {/* Battery */}
            {(() => {
              const isBatteryMetricHot =
                pulseSettings.pulseEnabled &&
                pulseSettings.sensorTarget === 'soc_or_battery' &&
                metrics.batteryTempC !== null &&
                metrics.batteryTempC >= pulseSettings.thresholdC;
              const batteryMetricPulseClass = isBatteryMetricHot
                ? getThermalPulseClassName(pulseSettings.pulseSpeed)
                : '';
              return (
                <motion.div
                  initial={{ opacity: 0, y: 12, scale: 0.98 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  transition={{
                    type: 'spring',
                    stiffness: 340,
                    damping: 26,
                    mass: 0.85,
                  }}
                  whileHover={{
                    y: -3,
                    scale: 1.012,
                    transition: { type: 'spring', stiffness: 420, damping: 26 },
                  }}
                  whileTap={{ scale: 0.992, transition: { duration: 0.1 } }}
                  className={`group relative overflow-hidden p-4 rounded-lg border space-y-2 transition-[border-color,box-shadow,background-color] duration-250 ease-out ${
                    isBatteryMetricHot
                      ? `bg-red-950/25 border-red-500/80 hover:border-red-400 hover:shadow-[0_12px_28px_-12px_rgba(248,113,113,0.3)] ${batteryMetricPulseClass}`
                      : 'bg-[#0B0E15] border-slate-800 hover:border-emerald-500/45 hover:bg-[#0E131C] hover:shadow-[0_12px_28px_-12px_rgba(16,185,129,0.22)]'
                  }`}
                >
                  <div
                    className={`pointer-events-none absolute inset-x-0 top-0 h-[1px] bg-gradient-to-r from-transparent ${
                      isBatteryMetricHot ? 'via-red-400/80' : 'via-emerald-400/75'
                    } to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-300`}
                  />
                  <div className="flex items-center justify-between text-xs text-slate-400">
                    <span className="inline-flex items-center gap-1.5">
                      <PulsingIndicatorDot
                        accent={isBatteryMetricHot ? 'red' : 'emerald'}
                        pulse={isLiveHealth || isBatteryMetricHot}
                        speed={isBatteryMetricHot ? 'fast' : 'normal'}
                      />
                      <BatteryCharging
                        className={`w-3.5 h-3.5 transition-transform duration-200 ease-out group-hover:scale-110 group-hover:-rotate-3 ${
                          isBatteryMetricHot ? 'text-red-400' : 'text-emerald-400'
                        }`}
                      />
                      <span className={isBatteryMetricHot ? 'text-red-200' : ''}>
                        Baterai &amp; Suhu
                      </span>
                    </span>
                    <CounterTransitionBadge
                      transitionKey={
                        isBatteryMetricHot ? 'bat-hot' : metrics.batteryHealth
                      }
                      dotAccent={isBatteryMetricHot ? 'red' : 'emerald'}
                      pulseDot={isBatteryMetricHot}
                      dotSpeed="fast"
                      entranceDelay={0.05}
                      className={`font-medium px-2 py-0.5 rounded-md border ${
                        isBatteryMetricHot
                          ? 'border-red-500/45 bg-red-500/10 text-red-300'
                          : 'border-emerald-500/30 bg-emerald-500/[0.08] text-emerald-300'
                      }`}
                    >
                      <span>
                        {isBatteryMetricHot
                          ? `≥ ${pulseSettings.thresholdC.toFixed(1)}°C`
                          : metrics.batteryHealth}
                      </span>
                    </CounterTransitionBadge>
                  </div>
                  <div className="flex items-baseline gap-2.5">
                    <span className="text-2xl font-display font-bold text-slate-50 tabular-nums transition-colors duration-200 group-hover:text-white">
                      <NumberTicker
                        value={metrics.batteryLevel}
                        decimals={0}
                        suffix="%"
                        highlightOnChange
                      />
                    </span>
                    <span
                      className={`text-sm font-mono font-semibold tabular-nums ${
                        isBatteryMetricHot ? 'text-red-400' : 'text-amber-300'
                      }`}
                    >
                      <NumberTicker
                        value={metrics.batteryTempC}
                        decimals={1}
                        locale={undefined}
                        suffix=" °C"
                        highlightOnChange
                      />
                    </span>
                  </div>
                  <div className="text-[11px] text-slate-400 tabular-nums flex flex-wrap items-center gap-1">
                    <span>{metrics.batteryStatus}</span>
                    {metrics.batteryVoltageMv ? (
                      <span className="inline-flex items-center gap-0.5 font-mono">
                        <span>·</span>
                        <NumberTicker
                          value={metrics.batteryVoltageMv / 1000}
                          decimals={2}
                          locale={undefined}
                          suffix="V"
                        />
                      </span>
                    ) : null}
                  </div>
                </motion.div>
              );
            })()}

            {/* RAM */}
            {(() => {
              const isRamHigh = ramPct >= 85;
              const isRamPulseActive = isLiveHealth || ramPct >= 80;
              return (
                <motion.div
                  initial={
                    shouldReduceMotion
                      ? false
                      : { opacity: 0, y: 14, scale: 0.97 }
                  }
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  transition={{
                    type: 'spring',
                    stiffness: 340,
                    damping: 25,
                    mass: 0.85,
                    delay: 0.05,
                  }}
                  whileHover={
                    shouldReduceMotion
                      ? undefined
                      : {
                          y: -3,
                          scale: 1.012,
                          transition: {
                            type: 'spring',
                            stiffness: 420,
                            damping: 26,
                          },
                        }
                  }
                  whileTap={
                    shouldReduceMotion
                      ? undefined
                      : { scale: 0.992, transition: { duration: 0.1 } }
                  }
                  className={`group relative overflow-hidden p-4 rounded-lg bg-[#0B0E15] border space-y-2.5 transition-[border-color,box-shadow,background-color] duration-250 ease-out hover:bg-[#0E131C] ${
                    isRamHigh
                      ? 'border-red-500/55 shadow-[0_0_24px_-12px_rgba(248,113,113,0.4)] hover:border-red-400/75 hover:shadow-[0_12px_28px_-12px_rgba(248,113,113,0.3)]'
                      : isLiveHealth
                      ? 'border-amber-400/40 shadow-[0_0_22px_-12px_rgba(245,158,11,0.32)] hover:border-amber-400/60 hover:shadow-[0_12px_28px_-12px_rgba(245,158,11,0.28)]'
                      : 'border-slate-800 hover:border-amber-400/50 hover:shadow-[0_12px_28px_-12px_rgba(245,158,11,0.22)]'
                  }`}
                >
                  {isRamPulseActive && !shouldReduceMotion && (
                    <>
                      <motion.div
                        aria-hidden="true"
                        animate={{ opacity: [0.25, 0.85, 0.25] }}
                        transition={{
                          duration: isRamHigh ? 1.5 : 2.3,
                          repeat: Infinity,
                          ease: 'easeInOut',
                        }}
                        className={`pointer-events-none absolute inset-x-0 top-0 h-[1.5px] bg-gradient-to-r from-transparent ${
                          isRamHigh ? 'via-red-400/80' : 'via-amber-400/80'
                        } to-transparent`}
                      />
                      <motion.div
                        aria-hidden="true"
                        animate={{
                          opacity: [0.06, 0.18, 0.06],
                          scale: [0.96, 1.04, 0.96],
                        }}
                        transition={{
                          duration: isRamHigh ? 1.8 : 2.8,
                          repeat: Infinity,
                          ease: 'easeInOut',
                        }}
                        className={`pointer-events-none absolute -top-10 -right-8 w-28 h-28 rounded-full blur-2xl ${
                          isRamHigh ? 'bg-red-500/20' : 'bg-amber-400/20'
                        }`}
                      />
                    </>
                  )}
                  <div className="pointer-events-none absolute inset-x-0 top-0 h-[1px] bg-gradient-to-r from-transparent via-amber-400/75 to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-300" />
                  <div className="relative flex items-center justify-between text-xs text-slate-400">
                    <span className="inline-flex items-center gap-1.5">
                      <PulsingIndicatorDot
                        accent={isRamHigh ? 'red' : 'amber'}
                        pulse={isRamPulseActive}
                        speed={isRamHigh ? 'fast' : 'normal'}
                      />
                      <Cpu
                        className={`w-3.5 h-3.5 transition-transform duration-200 ease-out group-hover:scale-110 group-hover:-rotate-3 ${
                          isRamHigh ? 'text-red-400' : 'text-amber-400'
                        }`}
                      />
                      <span>RAM Fisik</span>
                    </span>
                    <TelemetryStatBadge
                      accent={isRamHigh ? 'red' : 'amber'}
                      pulse={isRamPulseActive}
                      pulseSpeed={isRamHigh ? 'fast' : 'normal'}
                      entranceDelay={0.07}
                      className="font-mono"
                    >
                      <NumberTicker
                        value={ramPct}
                        decimals={0}
                        suffix="% terpakai"
                      />
                    </TelemetryStatBadge>
                  </div>
                  <div className="relative text-2xl font-display font-bold text-slate-50 tabular-nums transition-colors duration-200 group-hover:text-white flex items-baseline gap-1.5">
                    <NumberTicker
                      value={metrics.memAvailableMb}
                      decimals={0}
                      suffix=" MB"
                      highlightOnChange
                    />
                    <span className="text-xs font-normal text-slate-400">
                      bebas
                    </span>
                  </div>
                  <SpringProgressBar
                    percent={ramPct}
                    delay={0.12}
                    livePulse
                    pulseSpeed={
                      isRamHigh ? 'fast' : isLiveHealth ? 'normal' : 'slow'
                    }
                    pulseAccent={isRamHigh ? 'red' : 'amber'}
                    pulseTriggerKey={healthSampleTick}
                    trackClassName="w-full h-2 rounded-full bg-slate-900/95 border border-slate-800/80 overflow-hidden"
                    barClassName={`h-full rounded-full transition-colors duration-200 ${
                      isRamHigh
                        ? 'bg-gradient-to-r from-red-500 to-rose-400'
                        : 'bg-gradient-to-r from-amber-500 to-amber-300 group-hover:from-amber-400 group-hover:to-amber-200'
                    }`}
                  />
                  <div className="relative text-[11px] font-mono text-slate-400 tabular-nums flex flex-wrap items-center gap-x-1">
                    <span className="font-sans">Total:</span>
                    <NumberTicker
                      value={metrics.memTotalMb}
                      decimals={0}
                      suffix=" MB"
                    />
                    {metrics.swapTotalMb > 0 ? (
                      <span className="inline-flex items-center gap-1">
                        <span>·</span>
                        <span className="font-sans">Swap/Ekstensi:</span>
                        <NumberTicker
                          value={metrics.swapTotalMb}
                          decimals={0}
                          suffix=" MB"
                        />
                      </span>
                    ) : (
                      <span className="font-sans">· Swap Nonaktif</span>
                    )}
                  </div>
                </motion.div>
              );
            })()}

            {/* Storage */}
            {(() => {
              const isStorageHigh = storagePct >= 90;
              const isStoragePulseActive = isLiveHealth || storagePct >= 85;
              return (
                <motion.div
                  initial={
                    shouldReduceMotion
                      ? false
                      : { opacity: 0, y: 14, scale: 0.97 }
                  }
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  transition={{
                    type: 'spring',
                    stiffness: 340,
                    damping: 25,
                    mass: 0.85,
                    delay: 0.1,
                  }}
                  whileHover={
                    shouldReduceMotion
                      ? undefined
                      : {
                          y: -3,
                          scale: 1.012,
                          transition: {
                            type: 'spring',
                            stiffness: 420,
                            damping: 26,
                          },
                        }
                  }
                  whileTap={
                    shouldReduceMotion
                      ? undefined
                      : { scale: 0.992, transition: { duration: 0.1 } }
                  }
                  className={`group relative overflow-hidden p-4 rounded-lg bg-[#0B0E15] border space-y-2.5 transition-[border-color,box-shadow,background-color] duration-250 ease-out hover:bg-[#0E131C] ${
                    isStorageHigh
                      ? 'border-red-500/55 shadow-[0_0_24px_-12px_rgba(248,113,113,0.4)] hover:border-red-400/75 hover:shadow-[0_12px_28px_-12px_rgba(248,113,113,0.3)]'
                      : isLiveHealth
                      ? 'border-sky-400/40 shadow-[0_0_22px_-12px_rgba(56,189,248,0.32)] hover:border-sky-400/60 hover:shadow-[0_12px_28px_-12px_rgba(56,189,248,0.28)]'
                      : 'border-slate-800 hover:border-sky-400/50 hover:shadow-[0_12px_28px_-12px_rgba(56,189,248,0.22)]'
                  }`}
                >
                  {isStoragePulseActive && !shouldReduceMotion && (
                    <>
                      <motion.div
                        aria-hidden="true"
                        animate={{ opacity: [0.22, 0.82, 0.22] }}
                        transition={{
                          duration: isStorageHigh ? 1.5 : 2.6,
                          repeat: Infinity,
                          ease: 'easeInOut',
                        }}
                        className={`pointer-events-none absolute inset-x-0 top-0 h-[1.5px] bg-gradient-to-r from-transparent ${
                          isStorageHigh ? 'via-red-400/80' : 'via-sky-400/80'
                        } to-transparent`}
                      />
                      <motion.div
                        aria-hidden="true"
                        animate={{
                          opacity: [0.06, 0.16, 0.06],
                          scale: [0.96, 1.04, 0.96],
                        }}
                        transition={{
                          duration: isStorageHigh ? 1.8 : 3.0,
                          repeat: Infinity,
                          ease: 'easeInOut',
                        }}
                        className={`pointer-events-none absolute -top-10 -right-8 w-28 h-28 rounded-full blur-2xl ${
                          isStorageHigh ? 'bg-red-500/20' : 'bg-sky-400/20'
                        }`}
                      />
                    </>
                  )}
                  <div className="pointer-events-none absolute inset-x-0 top-0 h-[1px] bg-gradient-to-r from-transparent via-sky-400/75 to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-300" />
                  <div className="relative flex items-center justify-between text-xs text-slate-400">
                    <span className="inline-flex items-center gap-1.5">
                      <PulsingIndicatorDot
                        accent={isStorageHigh ? 'red' : 'sky'}
                        pulse={isStoragePulseActive}
                        speed={isStorageHigh ? 'fast' : 'slow'}
                      />
                      <HardDrive
                        className={`w-3.5 h-3.5 transition-transform duration-200 ease-out group-hover:scale-110 group-hover:-rotate-3 ${
                          isStorageHigh ? 'text-red-400' : 'text-sky-400'
                        }`}
                      />
                      <span>Penyimpanan (/data)</span>
                    </span>
                    <TelemetryStatBadge
                      accent={isStorageHigh ? 'red' : 'sky'}
                      pulse={isStoragePulseActive}
                      pulseSpeed={isStorageHigh ? 'fast' : 'slow'}
                      entranceDelay={0.11}
                      className="font-mono"
                    >
                      <SpringAnimatedNumber
                        value={storagePct}
                        decimals={0}
                        suffix="% terisi"
                      />
                    </TelemetryStatBadge>
                  </div>
                  <div className="relative text-2xl font-display font-bold text-slate-50 tabular-nums transition-colors duration-200 group-hover:text-white flex items-baseline gap-1.5">
                    <NumberTicker
                      value={metrics.storageFreeGb}
                      decimals={1}
                      suffix=" GB"
                      highlightOnChange
                    />
                    <span className="text-xs font-normal text-slate-400">
                      kosong
                    </span>
                  </div>
                  <SpringProgressBar
                    percent={storagePct}
                    delay={0.18}
                    livePulse
                    pulseSpeed={
                      isStorageHigh ? 'fast' : isLiveHealth ? 'normal' : 'slow'
                    }
                    pulseAccent={isStorageHigh ? 'red' : 'sky'}
                    pulseTriggerKey={healthSampleTick}
                    trackClassName="w-full h-2 rounded-full bg-slate-900/95 border border-slate-800/80 overflow-hidden"
                    barClassName={`h-full rounded-full transition-colors duration-200 ${
                      isStorageHigh
                        ? 'bg-gradient-to-r from-red-500 to-rose-400'
                        : 'bg-gradient-to-r from-sky-500 to-cyan-300 group-hover:from-sky-400 group-hover:to-cyan-200'
                    }`}
                  />
                  <div className="relative text-[11px] text-slate-400 tabular-nums">
                    Terpakai {storageUsedGb.toFixed(1)} GB dari{' '}
                    {metrics.storageTotalGb.toFixed(1)} GB
                  </div>
                </motion.div>
              );
            })()}
          </div>
        )}
      </div>

      {/* Audit Kesehatan Baterai & Siklus Pengisian */}
      {(() => {
        const latestCharge =
          chargingSample ??
          (chargingHistory.length > 0
            ? chargingHistory[chargingHistory.length - 1]
            : null);
        const diagCharging = Boolean(
          latestCharge?.isCharging ||
            (batteryDiagnostics?.statusText ?? '')
              .toLowerCase()
              .includes('charging') ||
            (batteryDiagnostics?.statusText ?? '')
              .toLowerCase()
              .includes('mengisi')
        );
        const diagFastCharging = Boolean(
          latestCharge?.isFastCharging || batteryDiagnostics?.isFastCharging
        );
        const diagTemp =
          latestCharge?.batteryTempC ??
          batteryDiagnostics?.temperatureC ??
          metrics?.batteryTempC ??
          null;
        const diagWarm = diagTemp !== null && diagTemp >= 40;
        const diagPulseActive = diagCharging || diagFastCharging || diagWarm;

        const miniWattData = chargingHistory
          .filter(
            (s) => typeof s.wattageW === 'number' && Number.isFinite(s.wattageW)
          )
          .slice(-28)
          .map((s, idx) => ({
            idx: idx + 1,
            time: s.timestamp,
            wattageW: Math.max(0, Math.round((s.wattageW ?? 0) * 10) / 10),
            currentMa: s.currentMa !== null ? Math.abs(s.currentMa) : null,
            voltageV:
              s.voltageMv !== null
                ? Math.round((s.voltageMv / 1000) * 100) / 100
                : null,
          }));
        const miniWattPeak =
          miniWattData.length > 0
            ? Math.max(...miniWattData.map((d) => d.wattageW))
            : null;
        const miniWattAvg =
          miniWattData.length > 0
            ? Math.round(
                (miniWattData.reduce((a, b) => a + b.wattageW, 0) /
                  miniWattData.length) *
                  10
              ) / 10
            : null;
        const miniWattAxisMax =
          miniWattPeak !== null && miniWattPeak > 34
            ? Math.ceil(miniWattPeak + 4)
            : miniWattPeak !== null && miniWattPeak > 20
            ? 36
            : 22;
        const miniGradId = `monitor-diag-watt-${monitorBatteryChartId}`;

        return (
          <div
            className={`relative overflow-hidden border bg-[#0D1018] rounded-xl p-5 space-y-4 transition-colors duration-300 ${
              diagWarm
                ? 'border-red-500/45 shadow-[0_0_26px_-14px_rgba(248,113,113,0.45)]'
                : diagFastCharging
                ? 'border-amber-400/40 shadow-[0_0_26px_-14px_rgba(251,191,36,0.35)]'
                : diagCharging
                ? 'border-emerald-500/40 shadow-[0_0_24px_-14px_rgba(52,211,153,0.32)]'
                : 'border-slate-800'
            }`}
          >
            {diagPulseActive && !shouldReduceMotion && (
              <>
                <motion.div
                  aria-hidden="true"
                  animate={{ opacity: [0.14, 0.38, 0.14], scale: [0.97, 1.04, 0.97] }}
                  transition={{
                    duration: diagFastCharging || diagWarm ? 2.0 : 3.0,
                    repeat: Infinity,
                    ease: 'easeInOut',
                  }}
                  className={`pointer-events-none absolute -top-24 right-10 h-44 w-64 rounded-full blur-3xl ${
                    diagWarm
                      ? 'bg-red-500/15'
                      : diagFastCharging
                      ? 'bg-amber-400/15'
                      : 'bg-emerald-400/15'
                  }`}
                />
                <motion.div
                  aria-hidden="true"
                  animate={{ opacity: [0.35, 0.95, 0.35] }}
                  transition={{
                    duration: diagFastCharging || diagWarm ? 1.8 : 2.8,
                    repeat: Infinity,
                    ease: 'easeInOut',
                  }}
                  className={`pointer-events-none absolute inset-x-0 top-0 h-[1.5px] bg-gradient-to-r from-transparent ${
                    diagWarm
                      ? 'via-red-400/80'
                      : diagFastCharging
                      ? 'via-amber-400/80'
                      : 'via-emerald-400/80'
                  } to-transparent`}
                />
              </>
            )}

            <div className="relative flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-3 border-b border-slate-800/80">
              <div>
                <div className="flex flex-wrap items-center gap-2 text-sm font-semibold text-slate-100">
                  <Battery className="w-4 h-4 text-emerald-400" />
                  <span>Audit Kesehatan Baterai &amp; Siklus Pengisian</span>
                  <TelemetryStatBadge
                    accent={
                      diagWarm
                        ? 'red'
                        : diagFastCharging
                        ? 'amber'
                        : diagCharging
                        ? 'emerald'
                        : batteryDiagnostics
                        ? 'sky'
                        : 'slate'
                    }
                    pulse={diagPulseActive}
                    pulseSpeed={diagWarm || diagFastCharging ? 'fast' : 'normal'}
                  >
                    <span>
                      {diagWarm
                        ? `Suhu Tinggi · ${diagTemp?.toFixed(1)}°C`
                        : diagFastCharging
                        ? 'Fast Charging Aktif'
                        : diagCharging
                        ? 'Mengisi Daya'
                        : batteryDiagnostics
                        ? 'Sensor Terkalibrasi'
                        : 'Siap Audit'}
                    </span>
                  </TelemetryStatBadge>
                </div>
                <p className="text-xs text-slate-400 mt-1">
                  Menghitung estimasi kesehatan kapasitas asli sel baterai perangkat Android Anda terhadap kapasitas desain pabrik, jumlah siklus cas, daya masuk/keluar, serta aplikasi paling rakus baterai.
                </p>
              </div>
              <button
                type="button"
                disabled={isExecuting}
                onClick={onScanBatteryDiagnostics}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg bg-emerald-400 text-slate-950 hover:bg-emerald-300 transition-colors cursor-pointer disabled:opacity-50 whitespace-nowrap self-start sm:self-auto"
              >
                <Zap className="w-3.5 h-3.5" />
                <span>Audit Baterai Detail</span>
              </button>
            </div>

            {!batteryDiagnostics ? (
              <div className="py-5 text-center text-xs text-slate-400">
                Klik &ldquo;Audit Baterai Detail&rdquo; untuk membaca sensor kernel baterai, siklus cas, estimasi mAh tersisa, dan daftar penguras baterai teratas.
              </div>
            ) : (
              <div className="space-y-4">
                <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                  <motion.div
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.26, delay: 0, ease: [0.16, 1, 0.3, 1] }}
                    whileHover={{
                      y: -3,
                      scale: 1.012,
                      transition: { type: 'spring', stiffness: 420, damping: 26 },
                    }}
                    whileTap={{ scale: 0.992, transition: { duration: 0.1 } }}
                    className="group relative overflow-hidden p-3.5 rounded-lg bg-[#0B0E15] border border-slate-800 space-y-1 transition-[border-color,box-shadow,background-color] duration-250 ease-out hover:border-emerald-500/45 hover:bg-[#0E131C] hover:shadow-[0_12px_26px_-12px_rgba(16,185,129,0.22)]"
                  >
                    <div className="pointer-events-none absolute inset-x-0 top-0 h-[1px] bg-gradient-to-r from-transparent via-emerald-400/75 to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-300" />
                    <div className="flex items-center justify-between gap-1.5 text-[11px] text-slate-400">
                      <span className="inline-flex items-center gap-1.5">
                        <PulsingIndicatorDot
                          accent="emerald"
                          pulse={batteryDiagnostics.healthPercent !== null}
                          speed="slow"
                        />
                        <span>Estimasi Kesehatan Kapasitas</span>
                      </span>
                    </div>
                    <div className="text-xl font-display font-bold text-emerald-400 tabular-nums transition-colors duration-200 group-hover:text-emerald-300">
                      {batteryDiagnostics.healthPercent !== null ? (
                        <NumberTicker
                          value={batteryDiagnostics.healthPercent}
                          suffix="%"
                          highlightOnChange
                        />
                      ) : (
                        batteryDiagnostics.healthText
                      )}
                    </div>
                    <div className="text-[11px] text-slate-400 tabular-nums">
                      {batteryDiagnostics.estimatedFullMah !== null
                        ? `~${batteryDiagnostics.estimatedFullMah.toLocaleString('id-ID')} / ${batteryDiagnostics.designCapacityMah.toLocaleString('id-ID')} mAh`
                        : `Desain: ${batteryDiagnostics.designCapacityMah.toLocaleString('id-ID')} mAh`}
                    </div>
                  </motion.div>

                  <motion.div
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.26, delay: 0.04, ease: [0.16, 1, 0.3, 1] }}
                    whileHover={{
                      y: -3,
                      scale: 1.012,
                      transition: { type: 'spring', stiffness: 420, damping: 26 },
                    }}
                    whileTap={{ scale: 0.992, transition: { duration: 0.1 } }}
                    className="group relative overflow-hidden p-3.5 rounded-lg bg-[#0B0E15] border border-slate-800 space-y-1 transition-[border-color,box-shadow,background-color] duration-250 ease-out hover:border-slate-600/80 hover:bg-[#0E131C] hover:shadow-[0_12px_26px_-12px_rgba(148,163,184,0.18)]"
                  >
                    <div className="pointer-events-none absolute inset-x-0 top-0 h-[1px] bg-gradient-to-r from-transparent via-slate-300/60 to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-300" />
                    <div className="flex items-center gap-1.5 text-[11px] text-slate-400">
                      <PulsingIndicatorDot
                        accent="sky"
                        pulse={batteryDiagnostics.cycleCount !== null}
                        speed="slow"
                      />
                      <span>Siklus Pengisian (Cycle)</span>
                    </div>
                    <div className="text-xl font-display font-bold text-slate-50 tabular-nums transition-colors duration-200 group-hover:text-white">
                      {batteryDiagnostics.cycleCount !== null ? (
                        <NumberTicker
                          value={batteryDiagnostics.cycleCount}
                          suffix="x"
                          highlightOnChange
                        />
                      ) : (
                        'Tidak Diekspos'
                      )}
                    </div>
                    <div className="text-[11px] text-slate-400">
                      Teknologi: {batteryDiagnostics.technology}
                    </div>
                  </motion.div>

                  <motion.div
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.26, delay: 0.08, ease: [0.16, 1, 0.3, 1] }}
                    whileHover={{
                      y: -3,
                      scale: 1.012,
                      transition: { type: 'spring', stiffness: 420, damping: 26 },
                    }}
                    whileTap={{ scale: 0.992, transition: { duration: 0.1 } }}
                    className={`group relative overflow-hidden p-3.5 rounded-lg bg-[#0B0E15] border space-y-1 transition-[border-color,box-shadow,background-color] duration-250 ease-out hover:border-amber-400/50 hover:bg-[#0E131C] hover:shadow-[0_12px_26px_-12px_rgba(245,158,11,0.22)] ${
                      diagFastCharging || diagCharging
                        ? 'border-amber-400/45 shadow-[0_0_20px_-12px_rgba(251,191,36,0.48)]'
                        : 'border-slate-800'
                    }`}
                  >
                    {(diagCharging || diagFastCharging) && !shouldReduceMotion && (
                      <motion.div
                        aria-hidden="true"
                        animate={{ opacity: [0.25, 0.9, 0.25] }}
                        transition={{
                          duration: diagFastCharging ? 1.5 : 2.4,
                          repeat: Infinity,
                          ease: 'easeInOut',
                        }}
                        className="pointer-events-none absolute inset-x-0 top-0 h-[1.5px] bg-gradient-to-r from-transparent via-amber-400/85 to-transparent"
                      />
                    )}
                    <div className="flex items-center justify-between gap-1.5 text-[11px] text-slate-400">
                      <span className="inline-flex items-center gap-1.5">
                        <PulsingIndicatorDot
                          accent="amber"
                          pulse={diagCharging || diagFastCharging}
                          speed={diagFastCharging ? 'fast' : 'normal'}
                        />
                        <span>Arus &amp; Daya Saat Ini</span>
                      </span>
                    </div>
                    <div className="text-xl font-display font-bold text-amber-300 tabular-nums transition-colors duration-200 group-hover:text-amber-200">
                      {batteryDiagnostics.currentMa !== null ? (
                        <SpringAnimatedNumber
                          value={batteryDiagnostics.currentMa}
                          decimals={0}
                          locale={undefined}
                          suffix=" mA"
                        />
                      ) : (
                        '-'
                      )}
                    </div>
                    <div className="text-[11px] text-slate-400 tabular-nums">
                      {batteryDiagnostics.wattageW !== null
                        ? `${batteryDiagnostics.wattageW.toFixed(1)} W`
                        : '-'}
                      {batteryDiagnostics.voltageMv
                        ? ` · ${(batteryDiagnostics.voltageMv / 1000).toFixed(2)}V`
                        : ''}
                    </div>
                  </motion.div>

                  <motion.div
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.26, delay: 0.12, ease: [0.16, 1, 0.3, 1] }}
                    whileHover={{
                      y: -3,
                      scale: 1.012,
                      transition: { type: 'spring', stiffness: 420, damping: 26 },
                    }}
                    whileTap={{ scale: 0.992, transition: { duration: 0.1 } }}
                    className={`group relative overflow-hidden p-3.5 rounded-lg border space-y-1 transition-[border-color,box-shadow,background-color] duration-250 ease-out hover:border-sky-400/50 hover:bg-[#0E131C] hover:shadow-[0_12px_26px_-12px_rgba(56,189,248,0.2)] ${
                      diagWarm
                        ? 'border-red-500/55 bg-red-950/15 shadow-[0_0_20px_-12px_rgba(248,113,113,0.45)]'
                        : 'border-slate-800 bg-[#0B0E15]'
                    }`}
                  >
                    {diagWarm && !shouldReduceMotion && (
                      <motion.div
                        aria-hidden="true"
                        animate={{ opacity: [0.3, 0.9, 0.3] }}
                        transition={{
                          duration: 1.4,
                          repeat: Infinity,
                          ease: 'easeInOut',
                        }}
                        className="pointer-events-none absolute inset-x-0 top-0 h-[1.5px] bg-gradient-to-r from-transparent via-red-400/90 to-transparent"
                      />
                    )}
                    <div className="flex items-center gap-1.5 text-[11px] text-slate-400">
                      <PulsingIndicatorDot
                        accent={diagWarm ? 'red' : 'sky'}
                        pulse={diagWarm || diagCharging}
                        speed={diagWarm ? 'fast' : 'slow'}
                      />
                      <span>Muatan Tersimpan &amp; Suhu</span>
                    </div>
                    <div className="text-xl font-display font-bold text-slate-50 tabular-nums transition-colors duration-200 group-hover:text-white">
                      {batteryDiagnostics.chargeCounterMah !== null
                        ? `${batteryDiagnostics.chargeCounterMah.toLocaleString('id-ID')} mAh`
                        : `${batteryDiagnostics.level ?? '-'}%`}
                    </div>
                    <div className="text-[11px] text-slate-400 tabular-nums">
                      {batteryDiagnostics.statusText} ·{' '}
                      {batteryDiagnostics.temperatureC !== null
                        ? `${batteryDiagnostics.temperatureC.toFixed(1)} °C`
                        : '-'}
                    </div>
                  </motion.div>
                </div>

                {/* Live Wattage Mini Graph inside Diagnostics */}
                {miniWattData.length > 0 && (
                  <div className="relative overflow-hidden rounded-lg border border-slate-800/90 bg-[#090B11] p-3.5 space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <span className="inline-flex items-center gap-2 font-semibold text-slate-200">
                        <PulsingIndicatorDot
                          accent={diagCharging ? 'amber' : 'emerald'}
                          pulse={diagCharging}
                          speed={diagFastCharging ? 'fast' : 'normal'}
                        />
                        <span>Tren Daya Pengisian Live (Watt)</span>
                      </span>
                      <div className="flex flex-wrap items-center gap-3 text-[11px] font-mono tabular-nums text-slate-400">
                        {miniWattAvg !== null && (
                          <span>
                            Rata:{' '}
                            <strong className="text-amber-300">
                              {miniWattAvg.toFixed(1)}W
                            </strong>
                          </span>
                        )}
                        {miniWattPeak !== null && (
                          <span>
                            Puncak:{' '}
                            <strong className="text-emerald-300">
                              {miniWattPeak.toFixed(1)}W
                            </strong>
                          </span>
                        )}
                        {onSampleCharging && isUsbConnected && (
                          <button
                            type="button"
                            disabled={isExecuting}
                            onClick={() => void onSampleCharging(false)}
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded border border-amber-400/40 bg-amber-400/10 text-amber-200 hover:bg-amber-400/20 transition-colors cursor-pointer disabled:opacity-45"
                          >
                            <RefreshCw className="w-2.5 h-2.5" />
                            <span>Sampel</span>
                          </button>
                        )}
                      </div>
                    </div>

                    <div className="h-32 w-full cursor-crosshair">
                      <ResponsiveContainer width="100%" height="100%">
                        <AreaChart
                          data={miniWattData}
                          margin={{ top: 6, right: 8, left: -18, bottom: 0 }}
                        >
                          <defs>
                            <linearGradient
                              id={miniGradId}
                              x1="0"
                              y1="0"
                              x2="0"
                              y2="1"
                            >
                              <stop
                                offset="5%"
                                stopColor="#F59E0B"
                                stopOpacity={0.38}
                              />
                              <stop
                                offset="95%"
                                stopColor="#F59E0B"
                                stopOpacity={0.02}
                              />
                            </linearGradient>
                          </defs>
                          <CartesianGrid
                            strokeDasharray="3 3"
                            stroke="#1E293B"
                            vertical={false}
                          />
                          <XAxis
                            dataKey="time"
                            tick={{ fill: '#94A3B8', fontSize: 10 }}
                            stroke="#334155"
                            minTickGap={24}
                          />
                          <YAxis
                            domain={[0, miniWattAxisMax]}
                            tick={{ fill: '#FBBF24', fontSize: 10 }}
                            stroke="#334155"
                            unit="W"
                          />
                          <ReferenceLine
                            y={18}
                            stroke="#38BDF8"
                            strokeDasharray="3 3"
                            strokeOpacity={0.55}
                          />
                          <Tooltip
                            cursor={{
                              stroke: '#F59E0B',
                              strokeWidth: 1,
                              strokeDasharray: '4 4',
                            }}
                            contentStyle={{
                              backgroundColor: '#080A0F',
                              borderColor: '#334155',
                              borderRadius: '0.65rem',
                              fontSize: '11px',
                            }}
                            formatter={(value: unknown) => [
                              `${Number(value).toFixed(1)} W`,
                              'Daya Masuk',
                            ]}
                          />
                          <Area
                            type="monotone"
                            dataKey="wattageW"
                            stroke="#F59E0B"
                            strokeWidth={2}
                            fill={`url(#${miniGradId})`}
                            dot={false}
                            activeDot={{
                              r: 4,
                              fill: '#F59E0B',
                              stroke: '#0B0E15',
                              strokeWidth: 2,
                            }}
                            isAnimationActive={!shouldReduceMotion}
                            animationDuration={320}
                          />
                        </AreaChart>
                      </ResponsiveContainer>
                    </div>
                  </div>
                )}

            {(() => {
              const healthPct = batteryDiagnostics.healthPercent;
              const estMah = batteryDiagnostics.estimatedFullMah;
              const designMah = batteryDiagnostics.designCapacityMah;
              const lossMah =
                batteryDiagnostics.degradationMah ??
                (estMah !== null ? Math.max(0, designMah - estMah) : null);
              const lossPct =
                batteryDiagnostics.degradationPct ??
                (healthPct !== null ? Math.max(0, 100 - healthPct) : null);
              const healthGrade =
                healthPct === null
                  ? 'Menunggu Kalibrasi'
                  : healthPct >= 92
                  ? 'Prima (Seperti Baru)'
                  : healthPct >= 80
                  ? 'Sehat & Layak Pakai'
                  : healthPct >= 68
                  ? 'Mulai Menurun'
                  : 'Perlu Ganti Sel';
              const sourceLabel =
                batteryDiagnostics.capacitySource === 'kernel_sysfs'
                  ? 'Kernel Sysfs'
                  : batteryDiagnostics.capacitySource === 'batterystats_learned'
                  ? 'Learned Batterystats'
                  : batteryDiagnostics.capacitySource === 'charge_counter'
                  ? 'Estimasi Charge Counter'
                  : 'Default Pabrik';
              const barColorClass =
                healthPct === null
                  ? 'bg-slate-600'
                  : healthPct >= 85
                  ? 'bg-emerald-400'
                  : healthPct >= 75
                  ? 'bg-amber-400'
                  : 'bg-red-400';

              return (
                <div className="p-3.5 rounded-lg border border-slate-800 bg-[#0B0E15] space-y-2.5">
                  <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1.5 text-xs">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                      <span className="font-semibold text-slate-100">
                        Kapasitas Aktual vs Desain Pabrik
                      </span>
                      <span aria-hidden="true" className="text-slate-600">
                        ·
                      </span>
                      <span
                        className={`font-medium ${
                          healthPct !== null && healthPct < 75
                            ? 'text-red-300'
                            : healthPct !== null && healthPct < 85
                            ? 'text-amber-300'
                            : 'text-emerald-300'
                        }`}
                      >
                        {healthGrade}
                      </span>
                    </div>
                    <span className="text-[11px] font-mono text-slate-400 tabular-nums">
                      Sumber: {sourceLabel}
                    </span>
                  </div>

                  <SpringProgressBar
                    percent={Math.min(100, Math.max(4, healthPct ?? 100))}
                    trackClassName="w-full h-2 rounded-full bg-slate-800/95 overflow-hidden"
                    barClassName={`h-full rounded-full ${barColorClass}`}
                  />

                  <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 text-[11px] font-mono tabular-nums text-slate-300">
                    <span>
                      Aktual:{' '}
                      <strong className="text-slate-100">
                        {estMah !== null
                          ? `${estMah.toLocaleString('id-ID')} mAh`
                          : 'Belum terbaca'}
                      </strong>{' '}
                      / Pabrik {designMah.toLocaleString('id-ID')} mAh
                    </span>
                    <span>
                      {lossMah !== null && lossPct !== null
                        ? `Degradasi: -${lossMah.toLocaleString('id-ID')} mAh (-${lossPct}%)`
                        : 'Degradasi belum terukur'}
                    </span>
                  </div>

                  {(batteryDiagnostics.chargeProtocol ||
                    batteryDiagnostics.maxNegotiatedWattW !== null) && (
                    <div className="pt-2 border-t border-slate-800/80 flex flex-wrap items-center justify-between gap-2 text-[11px]">
                      <span className="text-slate-400">
                        Protokol Charger:{' '}
                        <span
                          className={
                            batteryDiagnostics.isFastCharging
                              ? 'text-amber-300 font-semibold'
                              : 'text-slate-200 font-medium'
                          }
                        >
                          {batteryDiagnostics.chargeProtocol}
                        </span>
                      </span>
                      {batteryDiagnostics.maxNegotiatedWattW !== null &&
                        batteryDiagnostics.maxNegotiatedWattW !== undefined && (
                          <span className="font-mono tabular-nums text-sky-300">
                            Negosiasi Adapter Maks:{' '}
                            {batteryDiagnostics.maxNegotiatedWattW.toFixed(1)} W
                          </span>
                        )}
                    </div>
                  )}
                </div>
              );
            })()}

            {batteryDiagnostics.topDrainApps.length > 0 && (
              <div className="space-y-2">
                <div className="text-xs font-semibold text-slate-200">
                  Aplikasi Paling Banyak Mengonsumsi Baterai (Sejak Cas Terakhir)
                </div>
                <div className="divide-y divide-slate-800/70 rounded-lg border border-slate-800 bg-[#0B0E15] max-h-64 overflow-y-auto px-3">
                  {batteryDiagnostics.topDrainApps.map((app) => {
                    const friendlyName =
                      nameLookup.get(app.packageId) ?? app.packageId;
                    const isCritical = CRITICAL_IDS.has(app.packageId);
                    return (
                      <div
                        key={`${app.uid}-${app.packageId}`}
                        className="py-2.5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2"
                      >
                        <div className="min-w-0">
                          <div className="text-xs font-semibold text-slate-100 truncate">
                            {friendlyName}
                          </div>
                          <div className="text-[11px] font-mono text-slate-400 truncate">
                            {app.packageId} ·{' '}
                            <span className="text-amber-300 font-semibold">
                              {app.mah.toFixed(1)} mAh
                            </span>
                            {app.pctOfTotal !== null
                              ? ` (${app.pctOfTotal.toFixed(1)}%)`
                              : ''}
                          </div>
                        </div>
                        {!isCritical && (
                          <button
                            type="button"
                            disabled={isExecuting}
                            onClick={() =>
                              onRunCommands(`Batasi Background ${app.packageId}`, [
                                `cmd appops set ${app.packageId} RUN_IN_BACKGROUND ignore`,
                                `cmd appops set ${app.packageId} RUN_ANY_IN_BACKGROUND ignore`,
                                `cmd appops set ${app.packageId} WAKE_LOCK ignore`,
                                `am set-standby-bucket ${app.packageId} restricted`,
                                `am force-stop ${app.packageId}`,
                              ])
                            }
                            className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium rounded-md border border-slate-700 bg-[#12161F] text-slate-200 hover:border-amber-400/70 transition-colors cursor-pointer disabled:opacity-50 shrink-0 self-start sm:self-auto"
                          >
                            <Moon className="w-3 h-3 text-amber-400" />
                            <span>Batasi</span>
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        )}

        <ChargeLimit80Control
          isUsbConnected={isUsbConnected}
          isExecuting={isExecuting}
          isCrossOemNonXiaomi={isCrossOemNonXiaomi}
          currentLevelPct={
            chargingSample?.level ??
            batteryDiagnostics?.level ??
            metrics?.batteryLevel ??
            null
          }
          variant="inline-footer"
          onRunCommands={onRunCommandsWithResult ?? onRunCommands}
          onApplied={() => void onRefreshMetrics(true)}
        />
          </div>
        );
      })()}

      {/* Live 33W Turbo Charge & Battery Health Curve */}
      {onSampleCharging && onResetChargingHistory && (
        <ChargingMonitorPanel
          isUsbConnected={isUsbConnected}
          isExecuting={isExecuting}
          chargingSample={chargingSample}
          chargingHistory={chargingHistory}
          onConnectUsb={onConnectUsb}
          onSampleCharging={onSampleCharging}
          onResetChargingHistory={onResetChargingHistory}
        />
      )}

      {/* Power Control & Live Screenshot */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* Power Control */}
        <div className="border border-slate-800 bg-[#0D1018] rounded-xl p-5 space-y-4">
          <div className="flex items-center gap-2 text-sm font-semibold text-slate-100">
            <Power className="w-4 h-4 text-amber-400" />
            <span>Kontrol Daya Perangkat</span>
          </div>
          <p className="text-xs text-slate-400 leading-relaxed">
            Disarankan me-restart perangkat Android Anda setelah selesai menghapus aplikasi sistem agar seluruh cache proses latar belakang bersih tuntas.
          </p>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={isExecuting}
              onClick={() => onReboot('system')}
              className="px-3.5 py-2 text-xs font-semibold rounded-lg bg-slate-100 text-slate-950 hover:bg-white transition-colors cursor-pointer disabled:opacity-50 whitespace-nowrap"
            >
              Restart HP (Normal)
            </button>
            <button
              type="button"
              disabled={isExecuting}
              onClick={() => onReboot('recovery')}
              className="px-3.5 py-2 text-xs font-medium rounded-lg border border-slate-700 bg-[#0B0E15] text-slate-200 hover:border-amber-400/70 transition-colors cursor-pointer disabled:opacity-50 whitespace-nowrap"
            >
              Masuk Recovery
            </button>
            <button
              type="button"
              disabled={isExecuting}
              onClick={() => onReboot('bootloader')}
              className="px-3.5 py-2 text-xs font-medium rounded-lg border border-slate-700 bg-[#0B0E15] text-slate-200 hover:border-amber-400/70 transition-colors cursor-pointer disabled:opacity-50 whitespace-nowrap"
            >
              Masuk Fastboot
            </button>
          </div>
        </div>

        {/* Screenshot Capture */}
        <div className="border border-slate-800 bg-[#0D1018] rounded-xl p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-sm font-semibold text-slate-100">
              <Camera className="w-4 h-4 text-amber-400" />
              <span>Screenshot Layar via USB</span>
            </div>
            <button
              type="button"
              disabled={isExecuting}
              onClick={onCaptureScreenshot}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg bg-amber-400 text-slate-950 hover:bg-amber-300 transition-colors cursor-pointer disabled:opacity-50 whitespace-nowrap"
            >
              <Camera className="w-3.5 h-3.5" />
              <span>Ambil Screenshot</span>
            </button>
          </div>

          {screenshotUrl ? (
            <div className="space-y-3">
              <div className="rounded-lg overflow-hidden border border-slate-800 bg-[#07090D] max-h-64 flex items-center justify-center">
                <img
                  src={screenshotUrl}
                  alt="Tangkapan layar perangkat Android"
                  referrerPolicy="no-referrer"
                  className="max-h-64 w-auto object-contain"
                />
              </div>
              <a
                href={screenshotUrl}
                download={`android-screenshot-${Date.now()}.png`}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg bg-slate-100 text-slate-950 hover:bg-white transition-colors"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Unduh PNG</span>
              </a>
            </div>
          ) : (
            <p className="text-xs text-slate-400 leading-relaxed">
              Klik &ldquo;Ambil Screenshot&rdquo; untuk menangkap tampilan layar perangkat Android Anda saat ini secara instan dan mengunduhnya sebagai gambar PNG ke komputer Anda.
            </p>
          )}
        </div>
      </div>

      {/* Live FPS & Thermal Game Monitor + Foreground Ad-Popup Detective */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* Live FPS & Thermal Monitor */}
        <div className="border border-slate-800 bg-[#0D1018] rounded-xl p-5 space-y-4">
          <div className="flex flex-col gap-3 pb-3 border-b border-slate-800/80">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              <div>
                <div className="flex items-center gap-2 text-sm font-semibold text-slate-100">
                  <Gauge className="w-4 h-4 text-amber-400" />
                  <span>Monitor FPS &amp; Suhu Thermal Game</span>
                </div>
                <p className="text-xs text-slate-400 mt-1">
                  Pantau estimasi FPS layar, jank frame, suhu SoC/baterai, dan clock CPU saat menguji mode 90Hz atau 720p Gaming.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  disabled={isExecuting}
                  onClick={() => onSampleThermalFps(false)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg bg-amber-400 text-slate-950 hover:bg-amber-300 transition-colors cursor-pointer disabled:opacity-50 whitespace-nowrap"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>Ukur Sekali</span>
                </button>
                <button
                  type="button"
                  onClick={handleToggleLiveThermal}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg border transition-colors cursor-pointer whitespace-nowrap ${
                    isLiveThermal
                      ? 'border-emerald-500/60 bg-emerald-500/15 text-emerald-300'
                      : 'border-slate-700 bg-[#0B0E15] text-slate-200 hover:border-slate-500'
                  }`}
                >
                  {isLiveThermal ? (
                    <>
                      <Pause className="w-3.5 h-3.5" />
                      <span>Hentikan Live</span>
                    </>
                  ) : (
                    <>
                      <Play className="w-3.5 h-3.5 text-amber-400" />
                      <span>
                        Live ({formatIntervalShort(thermalPollIntervalMs)})
                      </span>
                    </>
                  )}
                </button>
              </div>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <PollingIntervalSelector
                intervalMs={thermalPollIntervalMs}
                onChangeIntervalMs={handleChangeThermalPollInterval}
                presetsMs={[1000, 1500, 2200, 3000, 5000]}
                minMs={500}
                maxMs={30000}
                isLive={isLiveThermal}
                accent="emerald"
                compact
                samplePulseKey={
                  thermalFps?.capturedAtMs ??
                  thermalFps?.timestamp ??
                  thermalHistory.length
                }
              />
              {isLiveThermal && (
                <TelemetryStatBadge
                  accent="emerald"
                  pulse
                  pulseSpeed="fast"
                  className="font-mono"
                >
                  <span>Polling tiap {formatIntervalShort(thermalPollIntervalMs)}</span>
                </TelemetryStatBadge>
              )}
            </div>
          </div>

          {/* Floating SurfaceFlinger Gaming FPS Launcher */}
          <div className="p-3 rounded-lg bg-[#0B0E15] border border-slate-800 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5">
            <div className="space-y-0.5 min-w-0">
              <div className="text-xs font-semibold text-slate-100">
                Floating FPS Counter (SurfaceFlinger Gaming HUD)
              </div>
              <div className="text-[11px] text-slate-400 leading-relaxed">
                {floatingFpsSample
                  ? `Layer: ${floatingFpsSample.layerKind} · FPS: ${floatingFpsSample.fps ?? '-'} · 1% Low: ${floatingFpsSample.onePercentLowFps ?? '-'} · ${floatingFpsSample.activePackage || 'Display'}`
                  : 'Tempelkan counter FPS melayang di layar agar tetap terlihat saat berpindah tab atau menguji game.'}
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={onToggleFloatingFps}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg border transition-colors cursor-pointer whitespace-nowrap ${
                  isFloatingFpsOpen
                    ? 'border-amber-400 bg-amber-400 text-slate-950'
                    : 'border-amber-400/50 bg-amber-400/10 text-amber-300 hover:bg-amber-400/20'
                }`}
              >
                <Gauge className="w-3.5 h-3.5" />
                <span>{isFloatingFpsOpen ? 'Tutup Floating HUD' : 'Buka Floating FPS'}</span>
              </button>
              <button
                type="button"
                disabled={isExecuting}
                onClick={() =>
                  onTogglePhoneRefreshOverlay(
                    !(floatingFpsSample?.refreshOverlayOnPhone ?? false)
                  )
                }
                className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-lg border transition-colors cursor-pointer disabled:opacity-45 whitespace-nowrap ${
                  floatingFpsSample?.refreshOverlayOnPhone
                    ? 'border-emerald-500/60 bg-emerald-500/15 text-emerald-300'
                    : 'border-slate-700 bg-[#090B10] text-slate-200 hover:border-slate-500'
                }`}
              >
                <Monitor className="w-3.5 h-3.5" />
                <span>
                  {floatingFpsSample?.refreshOverlayOnPhone
                    ? 'Hz di Layar HP: Aktif'
                    : 'Overlay Hz di HP'}
                </span>
              </button>
            </div>
          </div>

          {!thermalFps ? (
            <div className="py-5 text-center text-xs text-slate-400">
              Klik &ldquo;Ukur Sekali&rdquo; atau &ldquo;Live (
              {formatIntervalShort(thermalPollIntervalMs)})&rdquo; untuk membaca FPS dan sensor thermal perangkat Android Anda.
            </div>
          ) : (
            <div className="space-y-3.5">
              <div className="grid grid-cols-2 gap-2.5">
                <motion.div
                  initial={{ opacity: 0, y: 12, scale: 0.98 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  transition={{
                    type: 'spring',
                    stiffness: 340,
                    damping: 26,
                    mass: 0.85,
                  }}
                  whileHover={{
                    y: -3,
                    scale: 1.012,
                    transition: { type: 'spring', stiffness: 420, damping: 26 },
                  }}
                  whileTap={{ scale: 0.992, transition: { duration: 0.1 } }}
                  className="group relative overflow-hidden p-3 rounded-lg bg-[#0B0E15] border border-slate-800 transition-[border-color,box-shadow,background-color] duration-250 ease-out hover:border-amber-400/50 hover:bg-[#0E131C] hover:shadow-[0_12px_26px_-12px_rgba(245,158,11,0.22)]"
                >
                  <div className="pointer-events-none absolute inset-x-0 top-0 h-[1px] bg-gradient-to-r from-transparent via-amber-400/75 to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-300" />
                  <div className="flex items-center gap-1.5 text-[11px] text-slate-400">
                    <PulsingIndicatorDot
                      accent="amber"
                      pulse={isLiveThermal}
                      speed="normal"
                    />
                    <span>Estimasi FPS &amp; Target</span>
                  </div>
                  <div className="text-lg font-display font-bold text-amber-400 tabular-nums mt-0.5 transition-colors duration-200 group-hover:text-amber-300">
                    {thermalFps.estimatedFps !== null ? (
                      <NumberTicker
                        value={thermalFps.estimatedFps}
                        decimals={0}
                        suffix=" FPS"
                        highlightOnChange
                      />
                    ) : (
                      `${thermalFps.targetRefreshHz ?? '-'} Hz`
                    )}
                  </div>
                  <div className="text-[11px] font-mono text-slate-400 tabular-nums flex flex-wrap items-center gap-x-1">
                    <span className="font-sans">Target:</span>
                    <NumberTicker
                      value={thermalFps.targetRefreshHz}
                      decimals={0}
                      locale={undefined}
                      suffix=" Hz"
                      fallback="-"
                    />
                    <span>·</span>
                    <span className="font-sans">Jank:</span>
                    <NumberTicker
                      value={thermalFps.jankFramesCount}
                      decimals={0}
                    />
                  </div>
                </motion.div>
                {(() => {
                  const isTempCardPulsing = isThermalPulseTriggered(
                    pulseSettings,
                    thermalFps.socTempC,
                    thermalFps.batteryTempC
                  );
                  const cardPulseClass = getThermalPulseClassName(
                    pulseSettings.pulseSpeed
                  );
                  const displayTempC =
                    thermalFps.socTempC ?? thermalFps.batteryTempC;
                  return (
                    <motion.div
                      initial={{ opacity: 0, y: 12, scale: 0.98 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      transition={{
                        type: 'spring',
                        stiffness: 340,
                        damping: 26,
                        mass: 0.85,
                        delay: 0.05,
                      }}
                      whileHover={{
                        y: -3,
                        scale: 1.012,
                        transition: { type: 'spring', stiffness: 420, damping: 26 },
                      }}
                      whileTap={{ scale: 0.992, transition: { duration: 0.1 } }}
                      className={`group relative overflow-hidden p-3 rounded-lg border transition-[border-color,box-shadow,background-color] duration-250 ease-out ${
                        isTempCardPulsing
                          ? `bg-red-950/25 border-red-500/80 hover:border-red-400 hover:shadow-[0_12px_26px_-12px_rgba(248,113,113,0.3)] ${cardPulseClass}`
                          : 'bg-[#0B0E15] border-slate-800 hover:border-emerald-500/45 hover:bg-[#0E131C] hover:shadow-[0_12px_26px_-12px_rgba(16,185,129,0.2)]'
                      }`}
                    >
                      <div
                        className={`pointer-events-none absolute inset-x-0 top-0 h-[1px] bg-gradient-to-r from-transparent ${
                          isTempCardPulsing ? 'via-red-400/80' : 'via-emerald-400/75'
                        } to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-300`}
                      />
                      <div className="flex items-center justify-between gap-2">
                        <span
                          className={`inline-flex items-center gap-1.5 text-[11px] ${
                            isTempCardPulsing ? 'text-red-300' : 'text-slate-400'
                          }`}
                        >
                          <PulsingIndicatorDot
                            accent={isTempCardPulsing ? 'red' : 'emerald'}
                            pulse={isLiveThermal || isTempCardPulsing}
                            speed={isTempCardPulsing ? 'fast' : 'normal'}
                          />
                          <span>Suhu SoC &amp; Baterai</span>
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            setShowQuickPulseSettings((prev) => !prev)
                          }
                          title="Atur batas ambang denyut merah"
                          className="cursor-pointer"
                        >
                          <TelemetryStatBadge
                            accent={isTempCardPulsing ? 'red' : 'amber'}
                            pulse={isLiveThermal || isTempCardPulsing}
                            pulseSpeed={isTempCardPulsing ? 'fast' : 'slow'}
                            entranceDelay={0.08}
                            className="font-mono text-[10px]"
                          >
                            <SlidersHorizontal className="w-3 h-3" />
                            <span>{pulseSettings.thresholdC.toFixed(1)}°C</span>
                          </TelemetryStatBadge>
                        </button>
                      </div>
                      <div
                        className={`text-lg font-display font-bold tabular-nums mt-0.5 ${
                          isTempCardPulsing
                            ? 'text-red-400'
                            : (thermalFps.socTempC ??
                                thermalFps.batteryTempC ??
                                0) >= pulseSettings.thresholdC
                            ? 'text-orange-400'
                            : 'text-emerald-400'
                        }`}
                      >
                        <NumberTicker
                          value={displayTempC}
                          decimals={1}
                          locale={undefined}
                          suffix=" °C"
                          highlightOnChange
                        />
                      </div>
                      <div
                        className={`text-[11px] tabular-nums flex flex-wrap items-center gap-x-1 ${
                          isTempCardPulsing
                            ? 'text-red-200/85'
                            : 'text-slate-400'
                        }`}
                      >
                        <span>Baterai:</span>
                        <NumberTicker
                          value={thermalFps.batteryTempC}
                          decimals={1}
                          locale={undefined}
                          suffix=" °C"
                        />
                        <span>· {thermalFps.timestamp}</span>
                      </div>
                      <div className="mt-1.5 flex items-center justify-between gap-2 text-[10px]">
                        <span
                          className={`inline-flex items-center gap-1 font-mono ${
                            pulseSettings.alertChannel === 'off'
                              ? 'text-slate-500'
                              : isTempCardPulsing
                              ? 'text-red-300 font-semibold'
                              : 'text-amber-300/90'
                          }`}
                        >
                          {pulseSettings.alertChannel === 'off' ? (
                            <BellOff className="w-3 h-3" />
                          ) : pulseSettings.alertChannel === 'vibrate' ? (
                            <Vibrate className="w-3 h-3" />
                          ) : pulseSettings.alertChannel === 'sound' ? (
                            <Volume2 className="w-3 h-3" />
                          ) : (
                            <Bell className="w-3 h-3" />
                          )}
                          <span>
                            {pulseSettings.alertChannel === 'off'
                              ? 'Audio/Getar mati'
                              : `${
                                  pulseSettings.alertChannel === 'both'
                                    ? 'Audio+Getar'
                                    : pulseSettings.alertChannel === 'sound'
                                    ? 'Audio'
                                    : 'Getar'
                                } · ${
                                  THERMAL_SOUND_PRESETS.find(
                                    (p) => p.id === pulseSettings.soundPreset
                                  )?.label ?? 'Radar'
                                } / ${
                                  THERMAL_VIBRATION_PATTERNS.find(
                                    (p) =>
                                      p.id === pulseSettings.vibrationPattern
                                  )?.label ?? '2×'
                                }`}
                          </span>
                        </span>
                      </div>
                    </motion.div>
                  );
                })()}
              </div>

              {showQuickPulseSettings && (
                <ThermalPulseSettingsPanel
                  compact
                  currentSocTempC={thermalFps.socTempC}
                  currentBatteryTempC={thermalFps.batteryTempC}
                  onTriggerPhoneVibration={onTriggerPhoneVibration}
                />
              )}

              {(thermalFps.cpuLittleMhz !== null || thermalFps.cpuBigMhz !== null) && (
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-300 font-mono tabular-nums">
                  <span className="inline-flex items-center gap-1">
                    <span>CPU Little:</span>
                    <NumberTicker
                      value={thermalFps.cpuLittleMhz}
                      decimals={0}
                      locale={undefined}
                      suffix=" MHz"
                      fallback="-"
                    />
                  </span>
                  <span aria-hidden="true">·</span>
                  <span className="inline-flex items-center gap-1">
                    <span>CPU Big:</span>
                    <NumberTicker
                      value={thermalFps.cpuBigMhz}
                      decimals={0}
                      locale={undefined}
                      suffix=" MHz"
                      fallback="-"
                    />
                  </span>
                </div>
              )}

              {thermalHistory.length > 0 && (
                <div className="px-3 py-2 rounded-lg bg-[#07090D] border border-slate-800 text-[11px] text-slate-400 flex items-center justify-between gap-2 tabular-nums">
                  <span className="inline-flex flex-wrap items-center gap-1">
                    <span>
                      Rekaman suhu CPU &amp; baterai (30 menit terakhir) tersimpan:
                    </span>
                    <span className="text-amber-300 font-mono font-semibold inline-flex items-center gap-1">
                      <NumberTicker value={thermalHistory.length} decimals={0} />
                      <span>sampel</span>
                    </span>
                  </span>
                  <span className="text-slate-500">Grafik Recharts aktif di bawah</span>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Foreground & Ad-Popup Detective */}
        <div className="border border-slate-800 bg-[#0D1018] rounded-xl p-5 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-3 border-b border-slate-800/80">
            <div>
              <div className="flex items-center gap-2 text-sm font-semibold text-slate-100">
                <Crosshair className="w-4 h-4 text-sky-400" />
                <span>Detektif Pop-up Iklan &amp; Aplikasi Aktif</span>
              </div>
              <p className="text-xs text-slate-400 mt-1">
                Tangkap package ID aplikasi yang sedang tampil di layar—ampuh melacak pop-up iklan misterius dan langsung menindaknya.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-1.5 shrink-0">
              <button
                type="button"
                disabled={isExecuting}
                onClick={() => onDetectForeground(false)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg bg-sky-400 text-slate-950 hover:bg-sky-300 transition-colors cursor-pointer disabled:opacity-50 whitespace-nowrap"
              >
                <Crosshair className="w-3.5 h-3.5" />
                <span>Deteksi Layar</span>
              </button>
              <button
                type="button"
                onClick={handleTogglePopupWatch}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg border transition-colors cursor-pointer whitespace-nowrap ${
                  isWatchingPopup
                    ? 'border-emerald-500/60 bg-emerald-500/15 text-emerald-300'
                    : 'border-slate-700 bg-[#0B0E15] text-slate-200 hover:border-slate-500'
                }`}
              >
                {isWatchingPopup ? (
                  <>
                    <Pause className="w-3.5 h-3.5" />
                    <span>Hentikan Lacak</span>
                  </>
                ) : (
                  <>
                    <Play className="w-3.5 h-3.5 text-sky-400" />
                    <span>Lacak Pop-up</span>
                  </>
                )}
              </button>
            </div>
          </div>

          {!foregroundActivity ? (
            <div className="py-5 text-center text-xs text-slate-400">
              Buka aplikasi atau tunggu pop-up muncul di layar HP, lalu klik &ldquo;Deteksi Layar&rdquo; atau aktifkan &ldquo;Lacak Pop-up&rdquo;.
            </div>
          ) : (
            <div className="space-y-3">
              <motion.div
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
                whileHover={{
                  y: -2,
                  transition: { type: 'spring', stiffness: 420, damping: 28 },
                }}
                className="group relative overflow-hidden p-3.5 rounded-lg bg-[#0B0E15] border border-slate-800 space-y-1.5 transition-[border-color,box-shadow,background-color] duration-250 ease-out hover:border-sky-400/50 hover:bg-[#0E131C] hover:shadow-[0_10px_24px_-12px_rgba(56,189,248,0.2)]"
              >
                <div className="pointer-events-none absolute inset-x-0 top-0 h-[1px] bg-gradient-to-r from-transparent via-sky-400/75 to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-300" />
                <div className="flex items-center justify-between gap-2 text-[11px] text-slate-400">
                  <span>Terdeteksi pada {foregroundActivity.timestamp}</span>
                  {foregroundActivity.overlayMode && (
                    <span className="font-mono text-amber-300">
                      Overlay: {foregroundActivity.overlayMode}
                    </span>
                  )}
                </div>
                <div className="text-sm font-semibold text-slate-100 break-all">
                  {foregroundActivity.packageId
                    ? nameLookup.get(foregroundActivity.packageId) ??
                      foregroundActivity.packageId
                    : 'Tidak terbaca (layar terkunci/mati)'}
                </div>
                {foregroundActivity.activityName && (
                  <div className="text-[11px] font-mono text-sky-300 break-all">
                    {foregroundActivity.activityName}
                  </div>
                )}
              </motion.div>

              {foregroundActivity.packageId && (
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={isExecuting}
                    onClick={() =>
                      onRunCommands(
                        `Force Stop ${foregroundActivity.packageId}`,
                        [`am force-stop ${foregroundActivity.packageId}`]
                      )
                    }
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-md border border-slate-700 bg-[#0B0E15] text-slate-200 hover:border-amber-400/70 cursor-pointer disabled:opacity-50"
                  >
                    <Square className="w-3 h-3 text-red-400" />
                    <span>Force Stop</span>
                  </button>
                  {!CRITICAL_IDS.has(foregroundActivity.packageId) && (
                    <>
                      <button
                        type="button"
                        disabled={isExecuting}
                        onClick={() =>
                          onRunCommands(
                            `Cabut Izin Overlay ${foregroundActivity.packageId}`,
                            [
                              `cmd appops set ${foregroundActivity.packageId} SYSTEM_ALERT_WINDOW ignore`,
                              `am force-stop ${foregroundActivity.packageId}`,
                            ]
                          )
                        }
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-md border border-slate-700 bg-[#0B0E15] text-slate-200 hover:border-amber-400/70 cursor-pointer disabled:opacity-50"
                      >
                        <ShieldAlert className="w-3 h-3 text-amber-400" />
                        <span>Cabut Overlay</span>
                      </button>
                      <button
                        type="button"
                        disabled={isExecuting}
                        onClick={() =>
                          onRunCommands(
                            `Blokir Notifikasi ${foregroundActivity.packageId}`,
                            [
                              `cmd appops set ${foregroundActivity.packageId} POST_NOTIFICATION ignore`,
                            ]
                          )
                        }
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-md border border-slate-700 bg-[#0B0E15] text-slate-200 hover:border-amber-400/70 cursor-pointer disabled:opacity-50"
                      >
                        <BellOff className="w-3 h-3 text-sky-400" />
                        <span>Blokir Notif</span>
                      </button>
                      <button
                        type="button"
                        disabled={selectedSet.has(foregroundActivity.packageId)}
                        onClick={() =>
                          handleAddQueueWithConfirm(
                            foregroundActivity.packageId!,
                            nameLookup.get(foregroundActivity.packageId!) ??
                              foregroundActivity.packageId!
                          )
                        }
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold rounded-md bg-amber-400 text-slate-950 hover:bg-amber-300 disabled:opacity-45 cursor-pointer"
                      >
                        <Plus className="w-3 h-3" />
                        <span>
                          {selectedSet.has(foregroundActivity.packageId)
                            ? 'Di Antrean'
                            : '+ Debloat'}
                        </span>
                      </button>
                    </>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Interactive Recharts 30-Minute Battery & CPU Temperature Rise History */}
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
        onResetThermalHistory={
          onResetThermalHistory ?? (() => setLocalThermalHistory([]))
        }
        onTriggerPhoneVibration={onTriggerPhoneVibration}
      />

      {/* Interactive Recharts FPS History & Gaming Stability Analyzer */}
      <FpsHistoryChartPanel
        floatingFpsHistory={floatingFpsHistory}
        thermalHistory={thermalHistory}
        isFloatingFpsOpen={isFloatingFpsOpen}
        isFloatingFpsPolling={isFloatingFpsPolling}
        targetFpsLimit={targetFpsLimit}
        onChangeTargetFpsLimit={onChangeTargetFpsLimit}
        onStartLiveSurfaceFps={onStartLiveSurfaceFps}
        onSampleSurfaceFpsOnce={onSampleSurfaceFpsOnce}
        onResetFpsHistory={onResetFpsHistory}
        isExecuting={isExecuting}
      />

      {/* Live Gaming Session Recorder & Thermal Throttling Report */}
      <GamingSessionReportPanel
        isUsbConnected={isUsbConnected}
        isExecuting={isExecuting}
        floatingFpsHistory={floatingFpsHistory}
        thermalHistory={thermalHistory}
        isFloatingFpsPolling={isFloatingFpsPolling}
        targetFpsLimit={targetFpsLimit}
        onStartLiveSurfaceFps={onStartLiveSurfaceFps}
        onSampleThermalFps={onSampleThermalFps}
      />

      {/* Live Process Audit: RAM & Battery Hogs */}
      <div className="border border-slate-800 bg-[#0D1018] rounded-xl p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-3 border-b border-slate-800/80">
          <div>
            <div className="flex items-center gap-2 text-sm font-semibold text-slate-100">
              <Flame className="w-4 h-4 text-amber-400" />
              <span>Audit Proses Aktif &amp; Konsumsi RAM (Live Top Processes)</span>
            </div>
            <p className="text-xs text-slate-400 mt-1">
              Menampilkan proses aplikasi yang paling banyak memakan RAM di latar belakang saat ini beserta aksi cepat Force Stop, Batasi, atau masukkan ke daftar Debloat.
            </p>
          </div>
          <button
            type="button"
            disabled={isExecuting}
            onClick={onScanRamProcesses}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg bg-amber-400 text-slate-950 hover:bg-amber-300 transition-colors cursor-pointer disabled:opacity-50 whitespace-nowrap self-start sm:self-auto"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Pindai Proses RAM</span>
          </button>
        </div>

        {!ramProcesses ? (
          <div className="py-6 text-center text-xs text-slate-400">
            Klik &ldquo;Pindai Proses RAM&rdquo; untuk membaca daftar proses teratas dari <code className="font-mono text-amber-300">dumpsys meminfo</code> perangkat Android Anda.
          </div>
        ) : ramProcesses.length === 0 ? (
          <div className="py-6 text-center text-xs text-slate-400">
            Tidak ada proses pengguna/aplikasi yang terdeteksi dari keluaran dumpsys meminfo.
          </div>
        ) : (
          <div className="divide-y divide-slate-800/80 max-h-96 overflow-y-auto">
            {ramProcesses.map((proc) => {
              const friendlyName =
                nameLookup.get(proc.packageId) ?? proc.packageId;
              const isCritical = CRITICAL_IDS.has(proc.packageId);
              const isQueued = selectedSet.has(proc.packageId);
              const isPackageLike = proc.packageId.includes('.');

              return (
                <div
                  key={`${proc.pid}-${proc.processName}`}
                  className="py-3 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3 hover:bg-slate-800/25 px-2 -mx-2 rounded-lg transition-colors"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5">
                      <span className="text-xs sm:text-sm font-semibold text-slate-100">
                        {friendlyName}
                      </span>
                      <code className="text-[11px] font-mono text-slate-400 break-all">
                        {proc.processName}
                      </code>
                    </div>
                    <div className="flex flex-wrap items-center gap-x-2 text-xs text-slate-400 mt-0.5">
                      <span className="font-mono font-semibold text-amber-300 tabular-nums">
                        {proc.ramMb.toFixed(1)} MB RAM
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono tabular-nums">
                        PID {proc.pid}
                      </span>
                      {isCritical && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="text-red-400 font-semibold">
                            Sistem Kritis
                          </span>
                        </>
                      )}
                    </div>
                  </div>

                  {isPackageLike && (
                    <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        disabled={isExecuting}
                        onClick={() =>
                          onRunCommands(`Force Stop ${proc.packageId}`, [
                            `am force-stop ${proc.packageId}`,
                          ])
                        }
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-md border border-slate-700 bg-[#0B0E15] text-slate-200 hover:border-amber-400/70 transition-colors cursor-pointer disabled:opacity-50 whitespace-nowrap"
                      >
                        <Square className="w-3 h-3 text-red-400" />
                        <span>Force Stop</span>
                      </button>

                      {!isCritical && (
                        <button
                          type="button"
                          disabled={isExecuting}
                          onClick={() =>
                            onRunCommands(`Batasi Background ${proc.packageId}`, [
                              `cmd appops set ${proc.packageId} RUN_IN_BACKGROUND ignore`,
                              `cmd appops set ${proc.packageId} RUN_ANY_IN_BACKGROUND ignore`,
                              `am set-standby-bucket ${proc.packageId} restricted`,
                              `am force-stop ${proc.packageId}`,
                            ])
                          }
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-md border border-slate-700 bg-[#0B0E15] text-slate-200 hover:border-amber-400/70 transition-colors cursor-pointer disabled:opacity-50 whitespace-nowrap"
                        >
                          <Moon className="w-3 h-3 text-amber-400" />
                          <span>Batasi</span>
                        </button>
                      )}

                      {!isCritical && (
                        <button
                          type="button"
                          disabled={isQueued}
                          onClick={() =>
                            handleAddQueueWithConfirm(proc.packageId, friendlyName)
                          }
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
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Hardware Deep Inspector & Vibration Test */}
      <div className="border border-slate-800 bg-[#0D1018] rounded-xl p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-3 border-b border-slate-800/80">
          <div>
            <div className="flex items-center gap-2 text-sm font-semibold text-slate-100">
              <ShieldCheck className="w-4 h-4 text-emerald-400" />
              <span>
                Inspektor Hardware Mendalam, Bootloader, zRAM &amp; Tes Getar
              </span>
            </div>
            <p className="text-xs text-slate-400 mt-1 max-w-2xl">
              Periksa versi OS / UI asli, patch keamanan, status kunci Bootloader, alokasi zRAM, dan uji motor getar haptic langsung via ADB.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              disabled={isExecuting}
              onClick={() => onTestVibration()}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-slate-700 bg-[#0B0E15] text-slate-200 hover:border-amber-400/70 disabled:opacity-45 cursor-pointer whitespace-nowrap"
            >
              <Vibrate className="w-3.5 h-3.5 text-amber-400" />
              <span>Tes Getar HP</span>
            </button>
            <button
              type="button"
              disabled={isExecuting}
              onClick={() => onScanHardwareInfo()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg bg-emerald-400 text-slate-950 hover:bg-emerald-300 transition-colors disabled:opacity-45 cursor-pointer whitespace-nowrap"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Cek Info Hardware</span>
            </button>
          </div>
        </div>

        {!hardwareInfo ? (
          <div className="py-4 text-xs text-slate-400">
            Klik &ldquo;Cek Info Hardware&rdquo; untuk membaca detail sistem, status bootloader, operator, dan zRAM dari kernel perangkat Android Anda.
          </div>
        ) : (
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
            <motion.div
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.26, delay: 0, ease: [0.16, 1, 0.3, 1] }}
              whileHover={{
                y: -3,
                scale: 1.012,
                transition: { type: 'spring', stiffness: 420, damping: 26 },
              }}
              whileTap={{ scale: 0.992, transition: { duration: 0.1 } }}
              className="group relative overflow-hidden p-3 rounded-lg bg-[#0B0E15] border border-slate-800 space-y-0.5 transition-[border-color,box-shadow,background-color] duration-250 ease-out hover:border-emerald-500/45 hover:bg-[#0E131C] hover:shadow-[0_12px_26px_-12px_rgba(16,185,129,0.2)]"
            >
              <div className="pointer-events-none absolute inset-x-0 top-0 h-[1px] bg-gradient-to-r from-transparent via-emerald-400/75 to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-300" />
              <div className="text-[11px] text-slate-400">Versi OS / UI &amp; SDK</div>
              <div className="font-semibold text-slate-100 transition-colors duration-200 group-hover:text-white">
                {hardwareInfo.miuiVersion}
              </div>
              <div className="text-[11px] text-slate-400">
                SDK {hardwareInfo.sdkLevel} · Patch {hardwareInfo.securityPatch}
              </div>
            </motion.div>
            <motion.div
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.26, delay: 0.04, ease: [0.16, 1, 0.3, 1] }}
              whileHover={{
                y: -3,
                scale: 1.012,
                transition: { type: 'spring', stiffness: 420, damping: 26 },
              }}
              whileTap={{ scale: 0.992, transition: { duration: 0.1 } }}
              className="group relative overflow-hidden p-3 rounded-lg bg-[#0B0E15] border border-slate-800 space-y-0.5 transition-[border-color,box-shadow,background-color] duration-250 ease-out hover:border-amber-400/50 hover:bg-[#0E131C] hover:shadow-[0_12px_26px_-12px_rgba(245,158,11,0.2)]"
            >
              <div className="pointer-events-none absolute inset-x-0 top-0 h-[1px] bg-gradient-to-r from-transparent via-amber-400/75 to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-300" />
              <div className="text-[11px] text-slate-400">Bootloader &amp; Verified</div>
              <div className="font-semibold text-amber-300 transition-colors duration-200 group-hover:text-amber-200">
                {hardwareInfo.bootloaderStatus}
              </div>
              <div className="text-[11px] text-slate-400">
                Verified Boot: {hardwareInfo.verifiedBoot}
              </div>
            </motion.div>
            <motion.div
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.26, delay: 0.08, ease: [0.16, 1, 0.3, 1] }}
              whileHover={{
                y: -3,
                scale: 1.012,
                transition: { type: 'spring', stiffness: 420, damping: 26 },
              }}
              whileTap={{ scale: 0.992, transition: { duration: 0.1 } }}
              className="group relative overflow-hidden p-3 rounded-lg bg-[#0B0E15] border border-slate-800 space-y-0.5 transition-[border-color,box-shadow,background-color] duration-250 ease-out hover:border-slate-600/80 hover:bg-[#0E131C] hover:shadow-[0_12px_26px_-12px_rgba(148,163,184,0.18)]"
            >
              <div className="pointer-events-none absolute inset-x-0 top-0 h-[1px] bg-gradient-to-r from-transparent via-slate-300/60 to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-300" />
              <div className="text-[11px] text-slate-400">Chipset &amp; zRAM Swap</div>
              <div className="font-semibold text-slate-100 transition-colors duration-200 group-hover:text-white">
                {hardwareInfo.boardPlatform} ({hardwareInfo.hardwareName})
              </div>
              <div className="text-[11px] text-slate-400 tabular-nums">
                RAM {hardwareInfo.ramTotalGb ?? '-'} GB · zRAM {hardwareInfo.zramUsedMb}/{hardwareInfo.zramTotalMb} MB
              </div>
            </motion.div>
            <motion.div
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.26, delay: 0.12, ease: [0.16, 1, 0.3, 1] }}
              whileHover={{
                y: -3,
                scale: 1.012,
                transition: { type: 'spring', stiffness: 420, damping: 26 },
              }}
              whileTap={{ scale: 0.992, transition: { duration: 0.1 } }}
              className="group relative overflow-hidden p-3 rounded-lg bg-[#0B0E15] border border-slate-800 space-y-0.5 transition-[border-color,box-shadow,background-color] duration-250 ease-out hover:border-sky-400/50 hover:bg-[#0E131C] hover:shadow-[0_12px_26px_-12px_rgba(56,189,248,0.2)]"
            >
              <div className="pointer-events-none absolute inset-x-0 top-0 h-[1px] bg-gradient-to-r from-transparent via-sky-400/75 to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-300" />
              <div className="text-[11px] text-slate-400">Operator &amp; Uptime</div>
              <div className="font-semibold text-sky-300 truncate transition-colors duration-200 group-hover:text-sky-200">
                {hardwareInfo.operatorName}
              </div>
              <div className="text-[11px] text-slate-400 truncate">
                {hardwareInfo.uptimeText}
              </div>
            </motion.div>
          </div>
        )}
      </div>

      {/* Doze Whitelist & Idle Wakelock Inspector */}
      <div className="border border-slate-800 bg-[#0D1018] rounded-xl p-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3 pb-3 border-b border-slate-800/80">
          <div>
            <div className="flex items-center gap-2 text-sm font-semibold text-slate-100">
              <Clock className="w-4 h-4 text-amber-400" />
              <span>
                Audit Doze Whitelist &amp; Pemicu Bangun Standby (Idle Guard)
              </span>
            </div>
            <p className="text-xs text-slate-400 mt-1 max-w-2xl">
              Temukan aplikasi yang lolos dari penghemat baterai saat layar mati (<code className="font-mono text-amber-300">deviceidle whitelist</code>) dan aplikasi paling sering membangunkan CPU, lalu paksa masuk mode tidur dalam (Deep Doze).
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              disabled={isExecuting}
              onClick={() => onScanIdleDoze()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg bg-amber-400 text-slate-950 hover:bg-amber-300 transition-colors disabled:opacity-45 cursor-pointer whitespace-nowrap"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Audit Doze &amp; Wakeup</span>
            </button>
            <button
              type="button"
              disabled={isExecuting}
              onClick={() => onTriggerDeepDoze(false)}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-slate-700 bg-[#0B0E15] text-slate-200 hover:border-amber-400/70 disabled:opacity-45 cursor-pointer whitespace-nowrap"
            >
              <Moon className="w-3.5 h-3.5 text-sky-400" />
              <span>Paksa Deep Doze</span>
            </button>
            <button
              type="button"
              disabled={isExecuting}
              onClick={() => onTriggerDeepDoze(true)}
              className="inline-flex items-center gap-1.5 px-2.5 py-2 text-xs font-medium rounded-lg border border-slate-800 bg-[#0B0E15] text-slate-400 hover:text-slate-200 disabled:opacity-45 cursor-pointer whitespace-nowrap"
            >
              <span>Reset Doze</span>
            </button>
          </div>
        </div>

        {!idleDozeData ? (
          <div className="py-4 text-xs text-slate-400">
            Klik &ldquo;Audit Doze &amp; Wakeup&rdquo; untuk memeriksa daftar pengecualian Doze dan alarm pemicu bangun di perangkat Android Anda.
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {/* Removable / Whitelisted apps */}
            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs text-slate-300">
                <span className="font-semibold">
                  Pengecualian Doze ({idleDozeData.whitelist.filter((w) => w.removable).length} aplikasi pengguna)
                </span>
                <span className="font-mono text-[11px] text-amber-300">
                  Status: {idleDozeData.deepDozeState}
                </span>
              </div>
              <div className="divide-y divide-slate-800/70 rounded-lg border border-slate-800 bg-[#0B0E15] px-3 max-h-60 overflow-y-auto">
                {idleDozeData.whitelist.filter((w) => w.removable).length === 0 ? (
                  <p className="py-3 text-xs text-emerald-400">
                    Tidak ada aplikasi pihak ketiga yang dikecualikan dari Doze.
                  </p>
                ) : (
                  idleDozeData.whitelist
                    .filter((w) => w.removable)
                    .map((item) => (
                      <div
                        key={item.packageId}
                        className="py-2 flex items-center justify-between gap-2 text-xs"
                      >
                        <span className="font-mono text-slate-200 truncate">
                          {item.packageId}
                        </span>
                        <button
                          type="button"
                          disabled={isExecuting}
                          onClick={() => onRemoveDozeWhitelist(item.packageId)}
                          className="px-2.5 py-1 text-[11px] font-semibold rounded border border-red-500/40 bg-red-500/10 text-red-300 hover:bg-red-500/20 disabled:opacity-45 cursor-pointer shrink-0"
                        >
                          Cabut Bebas Tidur
                        </button>
                      </div>
                    ))
                )}
              </div>
            </div>

            {/* Top Alarm Wakeups */}
            <div className="space-y-2">
              <div className="text-xs font-semibold text-slate-300">
                Aplikasi Paling Sering Membangunkan CPU (Alarm Wakeups)
              </div>
              <div className="divide-y divide-slate-800/70 rounded-lg border border-slate-800 bg-[#0B0E15] px-3 max-h-60 overflow-y-auto">
                {idleDozeData.topWakeups.length === 0 ? (
                  <p className="py-3 text-xs text-slate-400">
                    Belum ada catatan wakeup alarm yang signifikan.
                  </p>
                ) : (
                  idleDozeData.topWakeups.map((w) => (
                    <div
                      key={w.packageId}
                      className="py-2 flex items-center justify-between gap-2 text-xs"
                    >
                      <span className="font-mono text-slate-200 truncate">
                        {w.packageId}
                      </span>
                      <div className="flex items-center gap-2 shrink-0">
                        <span className="font-mono text-amber-300 tabular-nums">
                          {w.wakeups}× wakeup
                        </span>
                        {!CRITICAL_IDS.has(w.packageId) && (
                          <button
                            type="button"
                            disabled={isExecuting}
                            onClick={() =>
                              onRunCommands(`Batasi Wakeup ${w.packageId}`, [
                                `cmd appops set ${w.packageId} WAKE_LOCK ignore`,
                                `am set-standby-bucket ${w.packageId} restricted`,
                              ])
                            }
                            className="px-2 py-0.5 text-[11px] rounded border border-slate-700 bg-[#12161F] text-slate-200 hover:border-amber-400/70 cursor-pointer"
                          >
                            Batasi
                          </button>
                        )}
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
    </MotionConfig>
  );
};
