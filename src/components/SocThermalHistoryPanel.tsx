import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, LayoutGroup, motion, MotionConfig } from 'motion/react';
import {
  Activity,
  AlertTriangle,
  Battery,
  Bell,
  BellOff,
  Clock,
  Cpu,
  Download,
  Flame,
  Pause,
  Play,
  RefreshCw,
  RotateCcw,
  Thermometer,
  TrendingUp,
  Usb,
  Vibrate,
  Volume2,
} from 'lucide-react';
import {
  Area,
  Brush,
  CartesianGrid,
  ComposedChart,
  Line,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { DeviceModel } from '../data/pocoPackages';
import {
  SurfaceFlingerFloatingSample,
  ThermalFpsSnapshot,
} from '../utils/webAdb';
import { downloadTextFile } from '../utils/scriptGenerator';
import {
  evaluateThermalAlertTrigger,
  getPhoneVibrationDurationMs,
  getThermalPulseClassName,
  isThermalPulseTriggered,
  playCustomThermalAlertSound,
  resetGlobalThermalAlertLock,
  THERMAL_SOUND_PRESETS,
  THERMAL_VIBRATION_PATTERNS,
  ThermalAlertChannel,
  triggerCustomBrowserVibration,
  tryAcquireGlobalThermalAlertLock,
  useThermalPulseSettings,
} from '../utils/thermalAlertSettings';
import { ThermalPulseSettingsPanel } from './ThermalPulseSettingsPanel';
import { useProcessNotification } from './ProcessNotificationContext';
import {
  CounterTransitionBadge,
  NumberTicker,
  PollingIntervalSelector,
  PulsingIndicatorDot,
  SpringAnimatedNumber,
  TELEMETRY_LAYOUT_SPRING,
  TelemetryChartViewportShell,
  TelemetryStatBadge,
  TelemetryTooltipSection,
  TelemetryTooltipShell,
  formatIntervalShort,
  formatIntervalVerbose,
  loadSavedPollIntervalMs,
  savePollIntervalMs,
} from './TelemetryMotionPrimitives';

const SOC_THERMAL_POLL_STORAGE_KEY = 'poco_soc_thermal_poll_ms_v1';

interface SocThermalHistoryPanelProps {
  model: DeviceModel;
  isUsbConnected: boolean;
  isExecuting: boolean;
  thermalFps: ThermalFpsSnapshot | null;
  thermalHistory: ThermalFpsSnapshot[];
  floatingFpsHistory?: SurfaceFlingerFloatingSample[];
  isFloatingFpsPolling?: boolean;
  onConnectUsb: () => void;
  onSampleThermal: (silent?: boolean) => Promise<void> | void;
  onResetThermalHistory: () => void;
  onTriggerPhoneVibration?: (durationMs?: number) => Promise<void> | void;
}

type ThermalChartMode = 'thermal' | 'rise' | 'clock';
type ThermalWindowFilter = '5m' | '15m' | '30m' | 'all';

const WINDOW_DURATION_MS: Record<Exclude<ThermalWindowFilter, 'all'>, number> = {
  '5m': 5 * 60 * 1000,
  '15m': 15 * 60 * 1000,
  '30m': 30 * 60 * 1000,
};

const THERMAL_KPI_GRID_VARIANTS = {
  hidden: {},
  visible: {
    transition: {
      staggerChildren: 0.06,
      delayChildren: 0.02,
    },
  },
};

const THERMAL_KPI_CARD_VARIANTS = {
  hidden: { opacity: 0, y: 14, scale: 0.975 },
  visible: {
    opacity: 1,
    y: 0,
    scale: 1,
    transition: {
      type: 'spring' as const,
      stiffness: 340,
      damping: 26,
      mass: 0.85,
    },
  },
};

function formatDeltaC(val: number | null): string {
  if (val === null || !Number.isFinite(val)) return '-';
  const sign = val > 0 ? '+' : '';
  return `${sign}${val.toFixed(1)}°C`;
}

function formatSpanDuration(durationMs: number): string {
  if (!Number.isFinite(durationMs) || durationMs <= 0) return '0d';
  const totalSec = Math.round(durationMs / 1000);
  if (totalSec < 60) return `${totalSec}d`;
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  return secs > 0 ? `${mins}m ${secs}d` : `${mins}m`;
}

interface ThermalChartPoint {
  index: number;
  time: string;
  socTempC: number | null;
  batteryTempC: number | null;
  socRiseC: number | null;
  batteryRiseC: number | null;
  cpuLittleMhz: number | null;
  cpuBigMhz: number | null;
  estimatedFps: number | null;
  targetRefreshHz: number | null;
  zonesSummary: string;
}

interface ThermalTooltipProps {
  active?: boolean;
  payload?: Array<{ payload?: ThermalChartPoint }>;
  chartMode: ThermalChartMode;
  alertThresholdC: number;
  socSpecName: string;
}

const ThermalChartTooltip: React.FC<ThermalTooltipProps> = ({
  active,
  payload,
  chartMode,
  alertThresholdC,
  socSpecName,
}) => {
  if (!active || !payload || payload.length === 0) return null;
  const pt = payload[0]?.payload;
  if (!pt) return null;

  const isOverThreshold =
    pt.socTempC !== null && pt.socTempC >= alertThresholdC;
  const thresholdDiff =
    pt.socTempC !== null ? pt.socTempC - alertThresholdC : null;

  const socStatus =
    pt.socTempC === null
      ? '-'
      : pt.socTempC >= 45
      ? 'Panas · Risiko Throttle'
      : isOverThreshold
      ? 'Melewati Batas Alert'
      : pt.socTempC >= 40
      ? 'Hangat'
      : 'Adem & Stabil';

  return (
    <TelemetryTooltipShell
      accent={isOverThreshold ? 'red' : 'amber'}
      className="min-w-[274px]"
    >
      <motion.div
        layout="position"
        className="flex items-center justify-between gap-3 border-b border-slate-800/90 pb-2"
      >
        <div className="flex items-center gap-2">
          <motion.span
            animate={{
              scale: isOverThreshold ? [1, 1.35, 1] : 1,
            }}
            transition={{ type: 'spring', stiffness: 450, damping: 20 }}
            className={`w-2 h-2 rounded-[2px] shrink-0 ${
              isOverThreshold ? 'bg-red-400' : 'bg-amber-400'
            }`}
          />
          <span className="font-mono font-semibold text-slate-100 tabular-nums">
            {pt.time}
          </span>
        </div>
        <motion.span
          key={pt.index}
          initial={{ scale: 0.9, opacity: 0.7 }}
          animate={{ scale: 1, opacity: 1 }}
          transition={TELEMETRY_LAYOUT_SPRING}
          className="px-1.5 py-0.5 rounded bg-slate-800/80 border border-slate-700/70 text-[10px] font-mono text-slate-300 tabular-nums"
        >
          Sampel #{pt.index}
        </motion.span>
      </motion.div>

      <motion.div
        layout="position"
        className="space-y-1.5 font-mono text-[11px] tabular-nums"
      >
        <div className="flex items-center justify-between gap-4">
          <span className="inline-flex items-center gap-1.5 text-slate-400">
            <span className="w-2.5 h-0.5 bg-amber-400 inline-block" />
            <span>CPU / {socSpecName}</span>
          </span>
          <span
            className={`font-semibold ${
              (pt.socTempC ?? 0) >= 45 || isOverThreshold
                ? 'text-red-400'
                : (pt.socTempC ?? 0) >= 40
                ? 'text-amber-300'
                : 'text-emerald-400'
            }`}
          >
            <SpringAnimatedNumber
              value={pt.socTempC}
              decimals={1}
              locale={undefined}
              suffix=" °C"
              stiffness={280}
              damping={24}
              mass={0.6}
            />
            {pt.socRiseC !== null ? (
              <span className="ml-1 text-[10px] text-amber-300">
                ({formatDeltaC(pt.socRiseC)})
              </span>
            ) : null}
          </span>
        </div>

        <div className="flex items-center justify-between gap-4">
          <span className="inline-flex items-center gap-1.5 text-slate-400">
            <span className="w-2.5 h-0.5 bg-emerald-400 inline-block" />
            <span>Suhu Baterai</span>
          </span>
          <span className="font-semibold text-emerald-400">
            <SpringAnimatedNumber
              value={pt.batteryTempC}
              decimals={1}
              locale={undefined}
              suffix=" °C"
              stiffness={280}
              damping={24}
              mass={0.6}
            />
            {pt.batteryRiseC !== null ? (
              <span className="ml-1 text-[10px] text-emerald-300">
                ({formatDeltaC(pt.batteryRiseC)})
              </span>
            ) : null}
          </span>
        </div>

        <div className="flex items-center justify-between gap-4">
          <span className="text-slate-400 pl-4">Status Termal</span>
          <span
            className={
              isOverThreshold || (pt.socTempC ?? 0) >= 45
                ? 'text-red-300 font-semibold'
                : 'text-slate-200'
            }
          >
            {socStatus}
          </span>
        </div>

        <AnimatePresence mode="popLayout" initial={false}>
          {thresholdDiff !== null && (
            <TelemetryTooltipSection
              sectionKey="threshold-diff"
              className="flex items-center justify-between gap-4"
            >
              <span className="text-slate-400 pl-4">
                Margin Batas ({alertThresholdC.toFixed(1)}°C)
              </span>
              <span
                className={
                  thresholdDiff >= 0 ? 'text-red-300' : 'text-emerald-300'
                }
              >
                {thresholdDiff >= 0
                  ? `+${thresholdDiff.toFixed(1)}°C di atas`
                  : `${Math.abs(thresholdDiff).toFixed(1)}°C aman`}
              </span>
            </TelemetryTooltipSection>
          )}

          {(chartMode === 'clock' || pt.cpuBigMhz !== null) && (
            <TelemetryTooltipSection
              sectionKey="cpu-clocks"
              className="pt-1 border-t border-slate-800/80 space-y-1"
            >
              <div className="flex items-center justify-between gap-4">
                <span className="inline-flex items-center gap-1.5 text-slate-400">
                  <span className="w-2.5 h-0.5 bg-sky-400 inline-block" />
                  <span>CPU Big (A76)</span>
                </span>
                <span className="font-semibold text-sky-400">
                  <SpringAnimatedNumber
                    value={pt.cpuBigMhz}
                    decimals={0}
                    locale={undefined}
                    suffix=" MHz"
                    stiffness={280}
                    damping={24}
                    mass={0.6}
                  />
                </span>
              </div>
              <div className="flex items-center justify-between gap-4">
                <span className="inline-flex items-center gap-1.5 text-slate-400">
                  <span className="w-2.5 h-0.5 border-t border-dashed border-violet-400 inline-block" />
                  <span>CPU Little (A55)</span>
                </span>
                <span className="text-violet-300">
                  <SpringAnimatedNumber
                    value={pt.cpuLittleMhz}
                    decimals={0}
                    locale={undefined}
                    suffix=" MHz"
                    stiffness={280}
                    damping={24}
                    mass={0.6}
                  />
                </span>
              </div>
            </TelemetryTooltipSection>
          )}

          {pt.estimatedFps !== null && (
            <TelemetryTooltipSection
              sectionKey="estimated-fps"
              className="flex items-center justify-between gap-4"
            >
              <span className="text-slate-400 pl-4">Layar / FPS</span>
              <span className="text-amber-300">
                <SpringAnimatedNumber
                  value={pt.estimatedFps}
                  decimals={0}
                  locale={undefined}
                  suffix=" FPS"
                  stiffness={280}
                  damping={24}
                  mass={0.6}
                />{' '}
                ({pt.targetRefreshHz ?? '-'} Hz)
              </span>
            </TelemetryTooltipSection>
          )}

          {pt.zonesSummary && (
            <TelemetryTooltipSection
              sectionKey="zones-summary"
              className="pt-1.5 border-t border-slate-800/80 text-[10px] font-mono text-slate-400 leading-relaxed"
            >
              {pt.zonesSummary}
            </TelemetryTooltipSection>
          )}
        </AnimatePresence>
      </motion.div>
    </TelemetryTooltipShell>
  );
};

export const SocThermalHistoryPanel: React.FC<SocThermalHistoryPanelProps> = ({
  model,
  isUsbConnected,
  isExecuting,
  thermalFps,
  thermalHistory,
  floatingFpsHistory = [],
  isFloatingFpsPolling = false,
  onConnectUsb,
  onSampleThermal,
  onResetThermalHistory,
  onTriggerPhoneVibration,
}) => {
  const { confirmAction, notifyQuickProcess } = useProcessNotification();
  const [chartMode, setChartMode] = useState<ThermalChartMode>('thermal');
  const [windowFilter, setWindowFilter] = useState<ThermalWindowFilter>('30m');
  const [showCpuSeries, setShowCpuSeries] = useState(true);
  const [showBatterySeries, setShowBatterySeries] = useState(true);
  const [isLiveThermal, setIsLiveThermal] = useState(false);
  const [hoveredIndex, setHoveredIndex] = useState<number | null>(null);
  const [hoveredZoneName, setHoveredZoneName] = useState<string | null>(null);
  const [pollIntervalMs, setPollIntervalMs] = useState<number>(() =>
    loadSavedPollIntervalMs(SOC_THERMAL_POLL_STORAGE_KEY, 2000, 500, 30000)
  );
  const handleChangePollIntervalMs = (nextMs: number) => {
    setPollIntervalMs(nextMs);
    savePollIntervalMs(SOC_THERMAL_POLL_STORAGE_KEY, nextMs);
  };
  const { settings: pulseSettings, updateSettings: updatePulseSettings } =
    useThermalPulseSettings();
  const alertMode = pulseSettings.alertChannel;
  const setAlertMode = (channel: ThermalAlertChannel) => {
    updatePulseSettings({ alertChannel: channel });
  };
  const alertThresholdC = pulseSettings.thresholdC;
  const [lastAlertInfo, setLastAlertInfo] = useState<{
    tempC: number;
    time: string;
    channels: string;
    sensorLabel?: string;
  } | null>(null);
  const pollingInFlightRef = useRef(false);
  const lastAlertAtMsRef = useRef<number>(0);
  const lastAlertSampleStampRef = useRef<string | null>(null);
  const wasAboveThresholdRef = useRef<boolean>(false);

  const handleThresholdChangedResetHysteresis = () => {
    wasAboveThresholdRef.current = false;
    lastAlertAtMsRef.current = 0;
    resetGlobalThermalAlertLock();
  };

  const socSpec = useMemo(
    () =>
      model === '4g'
        ? {
            name: 'MediaTek Helio G96',
            architecture: 'MT6781 · 12nm · 2× Cortex-A76 + 6× Cortex-A55',
            modelLabel: 'POCO M4 Pro 4G (fleur)',
          }
        : model === '5g'
        ? {
            name: 'MediaTek Dimensity 810',
            architecture: 'MT6833 · 6nm 5G · 2× Cortex-A76 + 6× Cortex-A55',
            modelLabel: 'POCO M4 Pro 5G (evergreen)',
          }
        : {
            name: 'SoC Android Universal',
            architecture: 'Sensor Termal Kernel Multi-Chipset (Snapdragon / MediaTek / Exynos)',
            modelLabel: 'Android Universal (Multi-OEM)',
          },
    [model]
  );

  // Stop live polling cleanly if USB disconnects
  useEffect(() => {
    if (!isUsbConnected && isLiveThermal) {
      setIsLiveThermal(false);
    }
  }, [isUsbConnected, isLiveThermal]);

  // Non-overlapping live ADB thermal polling loop with customizable interval
  useEffect(() => {
    if (!isUsbConnected || !isLiveThermal) return;
    let cancelled = false;

    const tick = async () => {
      if (cancelled || isExecuting || pollingInFlightRef.current) return;
      pollingInFlightRef.current = true;
      try {
        await onSampleThermal(true);
      } finally {
        pollingInFlightRef.current = false;
      }
    };

    const timer = window.setInterval(() => {
      void tick();
    }, pollIntervalMs);

    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [isUsbConnected, isLiveThermal, isExecuting, onSampleThermal, pollIntervalMs]);

  const triggerThermalWarningChannels = (
    mode: ThermalAlertChannel,
    tempC: number,
    sampleStamp: string,
    isManualTest = false,
    sensorLabel = 'CPU / SoC'
  ) => {
    if (mode === 'off') return;
    const executedChannels: string[] = [];

    if (mode === 'both' || mode === 'sound') {
      const okAudio = playCustomThermalAlertSound(
        pulseSettings.soundPreset,
        pulseSettings.soundVolume
      );
      if (okAudio) {
        const presetName =
          THERMAL_SOUND_PRESETS.find((p) => p.id === pulseSettings.soundPreset)
            ?.label ?? 'Audio';
        executedChannels.push(`Audio (${presetName})`);
      }
    }

    if (mode === 'both' || mode === 'vibrate') {
      let vibed = triggerCustomBrowserVibration(pulseSettings.vibrationPattern);
      const adbDurationMs = getPhoneVibrationDurationMs(
        pulseSettings.vibrationPattern
      );
      if (isUsbConnected && onTriggerPhoneVibration && !isExecuting) {
        void onTriggerPhoneVibration(adbDurationMs);
        vibed = true;
      }
      if (vibed) {
        const patternName =
          THERMAL_VIBRATION_PATTERNS.find(
            (p) => p.id === pulseSettings.vibrationPattern
          )?.label ?? `${adbDurationMs}ms`;
        executedChannels.push(`Getar (${patternName})`);
      }
    }

    if (executedChannels.length > 0 || isManualTest) {
      setLastAlertInfo({
        tempC,
        time: sampleStamp,
        channels:
          executedChannels.length > 0
            ? executedChannels.join(' + ')
            : 'Peringatan Visual',
        sensorLabel,
      });
    }
  };

  const handleToggleLiveThermal = async () => {
    if (isLiveThermal) {
      setIsLiveThermal(false);
      return;
    }
    const targetDesc =
      pulseSettings.sensorTarget === 'soc_or_battery'
        ? 'CPU/SoC atau Baterai'
        : 'CPU/SoC';
    const confirmed = await confirmAction({
      title: `Aktifkan Monitor Suhu ${socSpec.name}?`,
      message: `Sensor /sys/class/thermal/thermal_zone*, suhu baterai, dan frekuensi CPU Little/Big akan dibaca via ADB setiap ${formatIntervalVerbose(pollIntervalMs)} dan disimpan hingga 30 menit terakhir. Indikator audio/getar kustom otomatis aktif jika suhu ${targetDesc} melewati batas ${alertThresholdC.toFixed(1)}°C.`,
      confirmLabel: 'Mulai Monitor Live',
    });
    if (!confirmed) return;
    if (alertMode === 'both' || alertMode === 'sound') {
      playCustomThermalAlertSound(
        pulseSettings.soundPreset,
        pulseSettings.soundVolume
      );
    }
    lastAlertAtMsRef.current = 0;
    wasAboveThresholdRef.current = false;
    resetGlobalThermalAlertLock();
    setIsLiveThermal(true);
    await onSampleThermal(false);
  };

  // Use dedicated thermalHistory primarily; if empty, seamlessly reuse real thermal telemetry captured by Floating FPS HUD
  const effectiveSnapshots: ThermalFpsSnapshot[] = useMemo(() => {
    if (thermalHistory.length > 0) return thermalHistory;
    if (floatingFpsHistory.length === 0) return [];
    return floatingFpsHistory
      .filter(
        (s) =>
          s.socTempC !== null ||
          s.batteryTempC !== null ||
          s.cpuBigMhz !== null ||
          s.cpuLittleMhz !== null
      )
      .map((s) => ({
        estimatedFps: s.fps,
        targetRefreshHz: s.targetRefreshHz,
        jankFramesCount: s.jankFramesCount,
        batteryTempC: s.batteryTempC,
        socTempC: s.socTempC,
        cpuLittleMhz: s.cpuLittleMhz,
        cpuBigMhz: s.cpuBigMhz,
        thermalZones: [],
        capturedAtMs: s.capturedAtMs,
        timestamp: s.timestamp,
      }));
  }, [thermalHistory, floatingFpsHistory]);

  const isRealtimeActive = isLiveThermal || isFloatingFpsPolling;

  // Automatic custom threshold SoC & Battery alert monitor whenever real-time telemetry updates
  useEffect(() => {
    if (!isRealtimeActive || alertMode === 'off') return;
    if (effectiveSnapshots.length === 0) return;

    const latest = effectiveSnapshots[effectiveSnapshots.length - 1];
    const evalResult = evaluateThermalAlertTrigger(
      pulseSettings,
      latest.socTempC,
      latest.batteryTempC
    );
    if (evalResult.maxTempC === null) return;

    const sampleKey = `${latest.timestamp}-${effectiveSnapshots.length}-${alertThresholdC}-${pulseSettings.sensorTarget}`;
    if (lastAlertSampleStampRef.current === sampleKey) return;
    lastAlertSampleStampRef.current = sampleKey;

    if (!evalResult.triggered && evalResult.maxTempC < alertThresholdC - 0.5) {
      wasAboveThresholdRef.current = false;
      return;
    }

    if (evalResult.triggered) {
      const nowMs = Date.now();
      const cooldownMs = pulseSettings.cooldownSec * 1000;
      const crossedFreshly = !wasAboveThresholdRef.current;
      const cooldownElapsed = nowMs - lastAlertAtMsRef.current >= cooldownMs;

      if (
        (crossedFreshly || cooldownElapsed) &&
        tryAcquireGlobalThermalAlertLock(cooldownMs)
      ) {
        wasAboveThresholdRef.current = true;
        lastAlertAtMsRef.current = nowMs;
        triggerThermalWarningChannels(
          alertMode,
          evalResult.maxTempC,
          latest.timestamp,
          false,
          evalResult.triggerLabel
        );
      }
    }
  });

  // Time-based filtering across up to the last 30 minutes
  const filteredSnapshots = useMemo(() => {
    if (effectiveSnapshots.length === 0) return [];
    if (windowFilter === 'all') return effectiveSnapshots;

    const durationMs = WINDOW_DURATION_MS[windowFilter];
    const lastCaptured =
      effectiveSnapshots[effectiveSnapshots.length - 1]?.capturedAtMs;
    const referenceMs =
      typeof lastCaptured === 'number' && Number.isFinite(lastCaptured)
        ? Math.max(Date.now(), lastCaptured)
        : Date.now();
    const cutoffMs = referenceMs - durationMs;

    const hasTimestamps = effectiveSnapshots.some(
      (s) => typeof s.capturedAtMs === 'number'
    );
    if (!hasTimestamps) {
      // Fallback estimate (~2s/sample) when legacy points lack capturedAtMs
      const approxCount =
        windowFilter === '5m' ? 150 : windowFilter === '15m' ? 450 : 900;
      return effectiveSnapshots.slice(-approxCount);
    }

    return effectiveSnapshots.filter(
      (item) =>
        typeof item.capturedAtMs !== 'number' || item.capturedAtMs >= cutoffMs
    );
  }, [effectiveSnapshots, windowFilter]);

  const chartData: ThermalChartPoint[] = useMemo(() => {
    let baselineSoc: number | null = null;
    let baselineBattery: number | null = null;

    for (const item of filteredSnapshots) {
      const s = item.socTempC ?? item.batteryTempC ?? null;
      if (baselineSoc === null && s !== null) baselineSoc = s;
      if (baselineBattery === null && item.batteryTempC !== null) {
        baselineBattery = item.batteryTempC;
      }
      if (baselineSoc !== null && baselineBattery !== null) break;
    }

    return filteredSnapshots.map((item, idx) => {
      const soc = item.socTempC ?? item.batteryTempC ?? null;
      const bat = item.batteryTempC;
      const socRise =
        soc !== null && baselineSoc !== null
          ? Number((soc - baselineSoc).toFixed(1))
          : null;
      const batRise =
        bat !== null && baselineBattery !== null
          ? Number((bat - baselineBattery).toFixed(1))
          : null;

      return {
        index: idx + 1,
        time: item.timestamp,
        socTempC: soc,
        batteryTempC: bat,
        socRiseC: socRise,
        batteryRiseC: batRise,
        cpuLittleMhz: item.cpuLittleMhz,
        cpuBigMhz: item.cpuBigMhz,
        estimatedFps: item.estimatedFps,
        targetRefreshHz: item.targetRefreshHz,
        zonesSummary:
          item.thermalZones && item.thermalZones.length > 0
            ? item.thermalZones
                .slice(0, 3)
                .map((z) => `${z.name}: ${z.tempC.toFixed(1)}°C`)
                .join(' · ')
            : '',
      };
    });
  }, [filteredSnapshots]);

  const hoveredPoint =
    hoveredIndex !== null && hoveredIndex >= 0 && hoveredIndex < chartData.length
      ? chartData[hoveredIndex]
      : null;

  const handleChartMouseMove = useCallback(
    (state: {
      activeTooltipIndex?: number | string | null;
      isTooltipActive?: boolean;
    }) => {
      if (
        !state.isTooltipActive ||
        state.activeTooltipIndex === undefined ||
        state.activeTooltipIndex === null
      ) {
        setHoveredIndex(null);
        return;
      }
      const nextIdx =
        typeof state.activeTooltipIndex === 'number'
          ? state.activeTooltipIndex
          : Number(state.activeTooltipIndex);
      if (Number.isInteger(nextIdx) && nextIdx >= 0) {
        setHoveredIndex((prev) => (prev === nextIdx ? prev : nextIdx));
      } else {
        setHoveredIndex(null);
      }
    },
    []
  );

  const handleChartMouseLeave = useCallback(() => {
    setHoveredIndex(null);
  }, []);

  const summary = useMemo(() => {
    if (chartData.length === 0) return null;
    const socVals = chartData
      .map((d) => d.socTempC)
      .filter((v): v is number => v !== null);
    const batVals = chartData
      .map((d) => d.batteryTempC)
      .filter((v): v is number => v !== null);

    const latest = chartData[chartData.length - 1];
    const firstSoc = socVals.length > 0 ? socVals[0] : null;
    const firstBat = batVals.length > 0 ? batVals[0] : null;
    const latestSoc = latest.socTempC;
    const maxSoc = socVals.length > 0 ? Math.max(...socVals) : null;
    const minSoc = socVals.length > 0 ? Math.min(...socVals) : null;
    const avgSoc =
      socVals.length > 0
        ? Number((socVals.reduce((a, b) => a + b, 0) / socVals.length).toFixed(1))
        : null;

    const latestBat = latest.batteryTempC;
    const maxBat = batVals.length > 0 ? Math.max(...batVals) : null;
    const minBat = batVals.length > 0 ? Math.min(...batVals) : null;
    const avgBat =
      batVals.length > 0
        ? Number((batVals.reduce((a, b) => a + b, 0) / batVals.length).toFixed(1))
        : null;

    const socRiseC =
      latestSoc !== null && firstSoc !== null
        ? Number((latestSoc - firstSoc).toFixed(1))
        : null;
    const batteryRiseC =
      latestBat !== null && firstBat !== null
        ? Number((latestBat - firstBat).toFixed(1))
        : null;
    const thermalDeltaSocBat =
      latestSoc !== null && latestBat !== null
        ? Number((latestSoc - latestBat).toFixed(1))
        : null;

    const firstMs = filteredSnapshots[0]?.capturedAtMs;
    const lastMs = filteredSnapshots[filteredSnapshots.length - 1]?.capturedAtMs;
    const spanMs =
      typeof firstMs === 'number' && typeof lastMs === 'number'
        ? Math.max(0, lastMs - firstMs)
        : Math.max(0, (filteredSnapshots.length - 1) * 2000);

    return {
      latestSoc,
      firstSoc,
      maxSoc,
      minSoc,
      avgSoc,
      socRiseC,
      latestBat,
      firstBat,
      maxBat,
      minBat,
      avgBat,
      batteryRiseC,
      thermalDeltaSocBat,
      spanLabel: formatSpanDuration(spanMs),
      latestCpuBigMhz: latest.cpuBigMhz,
      latestCpuLittleMhz: latest.cpuLittleMhz,
    };
  }, [chartData, filteredSnapshots]);

  const tempYAxisDomain: [number, number] = useMemo(() => {
    const temps: number[] = [];
    for (const pt of chartData) {
      if (pt.socTempC !== null) temps.push(pt.socTempC);
      if (pt.batteryTempC !== null) temps.push(pt.batteryTempC);
    }
    if (temps.length === 0) return [24, 52];
    const minT = Math.min(...temps);
    const maxT = Math.max(...temps, alertThresholdC);
    return [Math.max(20, Math.floor(minT - 3)), Math.ceil(maxT + 4)];
  }, [chartData, alertThresholdC]);

  const handleExportCsv = () => {
    if (filteredSnapshots.length === 0) return;
    const header = [
      'Index',
      'Timestamp',
      'SoC_Temp_C',
      'SoC_Rise_Delta_C',
      'Battery_Temp_C',
      'Battery_Rise_Delta_C',
      'CPU_Big_MHz',
      'CPU_Little_MHz',
      'Estimated_FPS',
      'Target_Hz',
      'Thermal_Zones',
    ].join(',');

    const rows = filteredSnapshots.map((s, idx) => {
      const pt = chartData[idx];
      const zones = (s.thermalZones || [])
        .map((z) => `${z.name}=${z.tempC.toFixed(1)}C`)
        .join('; ');
      return [
        idx + 1,
        s.timestamp,
        s.socTempC ?? '',
        pt?.socRiseC ?? '',
        s.batteryTempC ?? '',
        pt?.batteryRiseC ?? '',
        s.cpuBigMhz ?? '',
        s.cpuLittleMhz ?? '',
        s.estimatedFps ?? '',
        s.targetRefreshHz ?? '',
        `"${zones.replace(/"/g, '""')}"`,
      ].join(',');
    });

    const stamp = new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-');
    downloadTextFile(
      `poco-m4-pro-thermal-30m-${model}-${stamp}.csv`,
      [header, ...rows].join('\n')
    );
    notifyQuickProcess(
      'Ekspor CSV Riwayat Suhu 30 Menit',
      'Menyusun log kenaikan suhu baterai, CPU/SoC & clock CPU...',
      'Membuat berkas CSV...',
      `${filteredSnapshots.length} sampel suhu ${socSpec.name} & baterai berhasil diekspor.`
    );
  };

  const handleReset = () => {
    setIsLiveThermal(false);
    setLastAlertInfo(null);
    lastAlertAtMsRef.current = 0;
    wasAboveThresholdRef.current = false;
    onResetThermalHistory();
  };

  const activeZones =
    thermalFps?.thermalZones && thermalFps.thermalZones.length > 0
      ? thermalFps.thermalZones
      : thermalHistory.length > 0
      ? thermalHistory[thermalHistory.length - 1].thermalZones
      : [];

  const getSocStatusMeta = (temp: number | null) => {
    if (temp === null) {
      return {
        label: 'Belum terukur',
        tone: 'text-slate-400',
      };
    }
    if (temp >= 45) {
      return {
        label:
          temp >= alertThresholdC
            ? 'Panas · Melewati Batas & Risiko Throttle'
            : 'Panas · Risiko Throttle',
        tone: 'text-red-400',
      };
    }
    if (temp >= alertThresholdC) {
      return {
        label: `Melewati Batas (${alertThresholdC.toFixed(1)}°C)`,
        tone: 'text-orange-400',
      };
    }
    if (temp >= 40) {
      return {
        label: 'Hangat (Beban Gaming)',
        tone: 'text-amber-400',
      };
    }
    return {
      label: 'Adem & Stabil',
      tone: 'text-emerald-400',
    };
  };

  const socStatusMeta = getSocStatusMeta(summary?.latestSoc ?? null);
  const pulseClass = getThermalPulseClassName(pulseSettings.pulseSpeed);
  const isSocCardPulsing =
    pulseSettings.pulseEnabled &&
    summary?.latestSoc !== null &&
    summary?.latestSoc !== undefined &&
    summary.latestSoc >= alertThresholdC;
  const isBatteryCardPulsing =
    pulseSettings.pulseEnabled &&
    pulseSettings.sensorTarget === 'soc_or_battery' &&
    summary?.latestBat !== null &&
    summary?.latestBat !== undefined &&
    summary.latestBat >= alertThresholdC;
  const isAboveCustomThreshold = isThermalPulseTriggered(
    pulseSettings,
    summary?.latestSoc ?? null,
    summary?.latestBat ?? null
  );

  const toggleCpuVisible = () => {
    if (showCpuSeries && !showBatterySeries) return;
    setShowCpuSeries((prev) => !prev);
  };

  const toggleBatteryVisible = () => {
    if (showBatterySeries && !showCpuSeries) return;
    setShowBatterySeries((prev) => !prev);
  };

  return (
    <MotionConfig reducedMotion="user">
    <div className="border border-slate-800 bg-[#0D1018] rounded-xl p-5 space-y-4">
      {/* Header & Controls */}
      <div className="flex flex-col xl:flex-row xl:items-center xl:justify-between gap-3 pb-3 border-b border-slate-800/80">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs">
            <span className="inline-flex items-center gap-1.5 font-semibold text-slate-100">
              <Thermometer className="w-4 h-4 text-amber-400" />
              <span>Riwayat Kenaikan Suhu Baterai &amp; CPU (30 Menit Terakhir)</span>
            </span>
            <span aria-hidden="true" className="text-slate-600">
              ·
            </span>
            <TelemetryStatBadge
              accent={
                isAboveCustomThreshold
                  ? 'red'
                  : isLiveThermal && isUsbConnected
                  ? 'emerald'
                  : 'amber'
              }
              pulse={Boolean(summary) || (isLiveThermal && isUsbConnected)}
              pulseSpeed={isAboveCustomThreshold ? 'fast' : 'normal'}
              className="font-mono"
            >
              <span>{socSpec.name}</span>
              {summary && (
                <>
                  <span aria-hidden="true" className="text-slate-500">·</span>
                  <NumberTicker value={chartData.length} decimals={0} />
                  <span>sampel</span>
                </>
              )}
            </TelemetryStatBadge>
            {summary?.latestSoc !== null && summary?.latestSoc !== undefined && (
              <TelemetryStatBadge
                accent={isSocCardPulsing ? 'red' : 'amber'}
                pulse={Boolean(summary.latestSoc) || isSocCardPulsing}
                pulseSpeed={isSocCardPulsing ? 'fast' : 'normal'}
                entranceDelay={0.05}
                className="font-mono"
              >
                <span>CPU</span>
                <NumberTicker
                  value={summary.latestSoc}
                  decimals={1}
                  locale={undefined}
                  suffix="°C"
                />
              </TelemetryStatBadge>
            )}
            {summary?.latestBat !== null && summary?.latestBat !== undefined && (
              <TelemetryStatBadge
                accent={isBatteryCardPulsing ? 'red' : 'emerald'}
                pulse={Boolean(summary.latestBat) || isBatteryCardPulsing}
                pulseSpeed={isBatteryCardPulsing ? 'fast' : 'slow'}
                entranceDelay={0.1}
                className="font-mono"
              >
                <span>Baterai</span>
                <NumberTicker
                  value={summary.latestBat}
                  decimals={1}
                  locale={undefined}
                  suffix="°C"
                />
              </TelemetryStatBadge>
            )}
          </div>
          <p className="text-xs text-slate-400 leading-relaxed max-w-3xl">
            Grafik interaktif Recharts memantau kenaikan suhu <span className="text-slate-200">CPU / SoC {socSpec.name}</span> dan <span className="text-slate-200">Baterai Li-Po</span> selama 30 menit terakhir pada <span className="text-slate-200">{socSpec.modelLabel}</span> beserta pergerakan clock Cortex-A76/A55 untuk mendeteksi pemanasan &amp; thermal throttling.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 shrink-0">
          {isUsbConnected ? (
            <>
              <button
                type="button"
                disabled={isExecuting}
                onClick={() => {
                  void onSampleThermal(false);
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg bg-amber-400 text-slate-950 hover:bg-amber-300 transition-colors cursor-pointer disabled:opacity-50 whitespace-nowrap"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Ukur Suhu Sekarang</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  void handleToggleLiveThermal();
                }}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg border transition-colors cursor-pointer whitespace-nowrap ${
                  isLiveThermal
                    ? 'border-emerald-500/60 bg-emerald-500/15 text-emerald-300'
                    : 'border-slate-700 bg-[#0B0E15] text-slate-200 hover:border-slate-500'
                }`}
              >
                {isLiveThermal ? (
                  <>
                    <Pause className="w-3.5 h-3.5" />
                    <span>Hentikan Live ({formatIntervalShort(pollIntervalMs)})</span>
                  </>
                ) : (
                  <>
                    <Play className="w-3.5 h-3.5 text-amber-400" />
                    <span>Pantau Live ({formatIntervalShort(pollIntervalMs)})</span>
                  </>
                )}
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={onConnectUsb}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg bg-amber-400 text-slate-950 hover:bg-amber-300 transition-colors cursor-pointer whitespace-nowrap"
            >
              <Usb className="w-3.5 h-3.5" />
              <span>Hubungkan USB</span>
            </button>
          )}

          {effectiveSnapshots.length > 0 && (
            <>
              <button
                type="button"
                onClick={handleExportCsv}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-lg border border-slate-700 bg-[#0B0E15] text-slate-200 hover:border-slate-500 transition-colors cursor-pointer whitespace-nowrap"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Ekspor CSV</span>
              </button>
              <button
                type="button"
                onClick={handleReset}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-lg border border-slate-700 bg-[#0B0E15] text-slate-300 hover:text-red-300 hover:border-red-500/40 transition-colors cursor-pointer whitespace-nowrap"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Reset</span>
              </button>
            </>
          )}
        </div>
      </div>

      {/* Auto Custom-Threshold Thermal Alert Controls */}
      <div className="p-3.5 rounded-lg border border-slate-800 bg-[#0B0E15] space-y-3">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-2.5">
          <div className="flex items-start gap-2.5 min-w-0">
            {alertMode === 'off' ? (
              <BellOff className="w-4 h-4 text-slate-500 shrink-0 mt-0.5" />
            ) : (
              <Bell className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
            )}
            <div className="space-y-0.5 min-w-0">
              <div className="flex flex-wrap items-center gap-x-2 text-xs font-semibold text-slate-100">
                <span>
                  Peringatan Audio &amp; Getar Batas{' '}
                  <span className="font-mono text-orange-300 tabular-nums">
                    {alertThresholdC.toFixed(1)}°C
                  </span>
                </span>
                <CounterTransitionBadge
                  transitionKey={
                    alertMode === 'off'
                      ? 'alert-off'
                      : isRealtimeActive
                      ? 'alert-live'
                      : 'alert-ready'
                  }
                  dotAccent={
                    alertMode === 'off'
                      ? 'slate'
                      : isAboveCustomThreshold
                      ? 'red'
                      : isRealtimeActive
                      ? 'emerald'
                      : 'amber'
                  }
                  pulseDot={alertMode !== 'off' && (isRealtimeActive || isAboveCustomThreshold)}
                  dotSpeed={isAboveCustomThreshold ? 'fast' : 'normal'}
                  className={`text-[11px] font-mono px-2 py-0.5 rounded-md border ${
                    alertMode === 'off'
                      ? 'border-slate-800 bg-slate-900/60 text-slate-500'
                      : isAboveCustomThreshold
                      ? 'border-red-500/45 bg-red-500/10 text-red-300'
                      : isRealtimeActive
                      ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300'
                      : 'border-amber-400/35 bg-amber-400/10 text-amber-300'
                  }`}
                >
                  <span>
                    {alertMode === 'off'
                      ? 'Nonaktif'
                      : isRealtimeActive
                      ? 'Aktif (Siaga Live)'
                      : 'Siap saat Live Aktif'}
                  </span>
                </CounterTransitionBadge>
              </div>
              <p className="text-[11px] text-slate-400 leading-relaxed">
                Otomatis membunyikan nada{' '}
                <span className="text-amber-300 font-medium">
                  {THERMAL_SOUND_PRESETS.find((p) => p.id === pulseSettings.soundPreset)?.label ?? 'Radar'}
                </span>{' '}
                &amp; pola getar{' '}
                <span className="text-emerald-300 font-medium">
                  {THERMAL_VIBRATION_PATTERNS.find((p) => p.id === pulseSettings.vibrationPattern)?.label ?? 'Ganda 2×'}
                </span>{' '}
                saat suhu{' '}
                <span className="text-slate-200 font-medium">
                  {pulseSettings.sensorTarget === 'soc_or_battery'
                    ? 'CPU/SoC atau Baterai'
                    : 'CPU/SoC'}
                </span>{' '}
                melewati <span className="font-mono text-orange-300 tabular-nums">{alertThresholdC.toFixed(1)}°C</span>.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 shrink-0">
            <div className="inline-flex rounded-lg border border-slate-800 bg-[#07090D] p-0.5 gap-0.5">
              {(
                [
                  { id: 'both', label: 'Suara + Getar', Icon: Bell },
                  { id: 'sound', label: 'Suara', Icon: Volume2 },
                  { id: 'vibrate', label: 'Getar', Icon: Vibrate },
                  { id: 'off', label: 'Mati', Icon: BellOff },
                ] as const
              ).map(({ id, label, Icon }) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setAlertMode(id)}
                  className={`inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                    alertMode === id
                      ? id === 'off'
                        ? 'bg-slate-800 text-slate-200'
                        : 'bg-amber-400 text-slate-950'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  <Icon className="w-3 h-3" />
                  <span>{label}</span>
                </button>
              ))}
            </div>

            <button
              type="button"
              disabled={alertMode === 'off'}
              onClick={() => {
                const testMode = alertMode === 'off' ? 'both' : alertMode;
                const stamp = new Date().toLocaleTimeString('id-ID', {
                  hour12: false,
                });
                triggerThermalWarningChannels(
                  testMode,
                  summary?.latestSoc ?? summary?.latestBat ?? alertThresholdC,
                  stamp,
                  true,
                  pulseSettings.sensorTarget === 'soc_or_battery'
                    ? 'SoC / Baterai'
                    : 'CPU / SoC'
                );
                notifyQuickProcess(
                  `Tes Peringatan Suhu >= ${alertThresholdC.toFixed(1)}°C`,
                  'Menguji sinyal suara Web Audio & getar haptic...',
                  'Mengirim sinyal peringatan...',
                  'Tes peringatan suara/getar selesai dijalankan.'
                );
              }}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-semibold rounded-lg border border-slate-700 bg-[#07090D] text-slate-200 hover:border-amber-400/70 disabled:opacity-45 transition-colors cursor-pointer whitespace-nowrap"
            >
              <span>Tes Peringatan</span>
            </button>
          </div>
        </div>
      </div>

      {/* Dedicated Custom Pulse Glow & Audio/Vibrate Threshold Settings Panel */}
      <ThermalPulseSettingsPanel
        currentSocTempC={summary?.latestSoc ?? thermalFps?.socTempC ?? null}
        currentBatteryTempC={
          summary?.latestBat ?? thermalFps?.batteryTempC ?? null
        }
        onThresholdChanged={handleThresholdChangedResetHysteresis}
        onTriggerPhoneVibration={onTriggerPhoneVibration}
      />

      {/* Active Overheat Warning Banner when latest temperature >= custom threshold */}
      {isAboveCustomThreshold && (
        <div
          className={`p-3 rounded-lg border border-red-500/70 bg-red-950/30 ${pulseClass} flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 text-xs transition-colors`}
        >
          <div className="flex items-start gap-2.5">
            <AlertTriangle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
            <div className="space-y-0.5">
              <div className="font-semibold text-red-300 tabular-nums flex flex-wrap items-center gap-1">
                <span>Peringatan Suhu Tinggi:</span>
                {summary?.latestSoc !== null && summary?.latestSoc !== undefined ? (
                  <span className="inline-flex items-center gap-1">
                    <span>SoC {socSpec.name}</span>
                    <NumberTicker
                      value={summary.latestSoc}
                      decimals={1}
                      locale={undefined}
                      suffix=" °C"
                    />
                  </span>
                ) : (
                  <span>Suhu perangkat</span>
                )}
                {isBatteryCardPulsing &&
                  summary?.latestBat !== null &&
                  summary?.latestBat !== undefined && (
                    <span className="inline-flex items-center gap-1">
                      <span>· Baterai</span>
                      <NumberTicker
                        value={summary.latestBat}
                        decimals={1}
                        locale={undefined}
                        suffix=" °C"
                      />
                    </span>
                  )}
                <span>(&ge; {alertThresholdC.toFixed(1)}°C)</span>
              </div>
              <div className="text-[11px] text-red-200/80">
                Suhu melewati batas peringatan kustom Anda. Aktifkan preset Thermal Throttle Guard atau turunkan refresh rate/grafik game untuk menjaga stabilitas.
                {lastAlertInfo
                  ? ` · Peringatan terakhir (${lastAlertInfo.channels}${lastAlertInfo.sensorLabel ? ` · ${lastAlertInfo.sensorLabel}` : ''}) pukul ${lastAlertInfo.time}.`
                  : ''}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Mode Switcher, Polling Interval & 30-Minute Time Window Filter */}
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="inline-flex flex-wrap rounded-lg border border-slate-800 bg-[#07090D] p-1 gap-1">
          {(
            [
              {
                id: 'thermal',
                label: 'Suhu CPU & Baterai (°C)',
                Icon: Flame,
                pillBg: 'bg-amber-400',
              },
              {
                id: 'rise',
                label: 'Kenaikan Suhu (Δ°C)',
                Icon: TrendingUp,
                pillBg: 'bg-emerald-400',
              },
              {
                id: 'clock',
                label: 'Suhu vs Clock CPU (MHz)',
                Icon: Cpu,
                pillBg: 'bg-sky-400',
              },
            ] as const
          ).map(({ id, label, Icon, pillBg }) => {
            const active = chartMode === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => setChartMode(id)}
                className={`relative inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                  active ? 'text-slate-950' : 'text-slate-300 hover:text-slate-100'
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="soc-thermal-mode-pill"
                    transition={{
                      type: 'spring',
                      stiffness: 500,
                      damping: 35,
                      mass: 0.7,
                    }}
                    className={`absolute inset-0 rounded-md ${pillBg}`}
                  />
                )}
                <Icon className="relative z-10 w-3.5 h-3.5" />
                <span className="relative z-10">{label}</span>
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-2 text-[11px]">
          <PollingIntervalSelector
            intervalMs={pollIntervalMs}
            onChangeIntervalMs={handleChangePollIntervalMs}
            presetsMs={[1000, 1500, 2000, 3000, 5000, 10000]}
            minMs={500}
            maxMs={30000}
            isLive={isLiveThermal && isUsbConnected}
            accent="amber"
            label="Polling"
            samplePulseKey={chartData[chartData.length - 1]?.time}
          />

          <div className="inline-flex items-center gap-1">
            <span className="inline-flex items-center gap-1 text-slate-400">
              <Clock className="w-3.5 h-3.5 text-amber-400" />
              <span className="hidden sm:inline">Rentang:</span>
            </span>
            <div className="inline-flex rounded-lg border border-slate-800 bg-[#07090D] p-0.5 gap-0.5 tabular-nums">
              {(
                [
                  { id: '5m', label: '5 Menit' },
                  { id: '15m', label: '15 Menit' },
                  { id: '30m', label: '30 Menit Terakhir' },
                  { id: 'all', label: `Semua (${effectiveSnapshots.length})` },
                ] as const
              ).map((opt) => {
                const active = windowFilter === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setWindowFilter(opt.id)}
                    className={`relative px-2.5 py-1 rounded-md font-semibold transition-colors cursor-pointer ${
                      active
                        ? 'text-amber-300'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {active && (
                      <motion.span
                        layoutId="soc-thermal-window-pill"
                        transition={{
                          type: 'spring',
                          stiffness: 500,
                          damping: 35,
                          mass: 0.7,
                        }}
                        className="absolute inset-0 rounded-md bg-slate-800"
                      />
                    )}
                    <span className="relative z-10 inline-flex items-center gap-0.5">
                      {opt.id === 'all' ? (
                        <>
                          <span>Semua (</span>
                          <NumberTicker
                            value={effectiveSnapshots.length}
                            decimals={0}
                          />
                          <span>)</span>
                        </>
                      ) : (
                        opt.label
                      )}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>

      {/* Empty / Disconnected or Chart Body */}
      {chartData.length === 0 ? (
        <div className="p-6 rounded-xl border border-dashed border-slate-800 bg-[#07090D] text-center space-y-2">
          <Activity className="w-5 h-5 text-slate-500 mx-auto" />
          <p className="text-xs font-semibold text-slate-200">
            {isUsbConnected
              ? `Belum ada rekaman suhu baterai & CPU ${socSpec.name} pada rentang ini`
              : `Hubungkan perangkat via USB untuk memantau kenaikan suhu 30 menit terakhir`}
          </p>
          <p className="text-[11px] text-slate-400 max-w-xl mx-auto leading-relaxed">
            {isUsbConnected
              ? `Klik "Pantau Live (${formatIntervalShort(pollIntervalMs)})" atau "Ukur Suhu Sekarang" untuk merekam riwayat kenaikan suhu baterai dan CPU secara real-time hingga 30 menit terakhir langsung dari sensor kernel perangkat.`
              : 'Seluruh titik grafik dibaca langsung dari sensor perangkat keras (/sys/class/thermal/thermal_zone*, dumpsys battery, dan scaling_cur_freq) tanpa data simulasi.'}
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {/* 4-Column Thermal & 30-Minute Rise KPI Summary */}
          {summary && (
            <motion.div
              variants={THERMAL_KPI_GRID_VARIANTS}
              initial="hidden"
              animate="visible"
              className="grid grid-cols-2 lg:grid-cols-4 gap-2.5"
            >
              <motion.div
                variants={THERMAL_KPI_CARD_VARIANTS}
                whileHover={{
                  y: -3,
                  scale: 1.014,
                  transition: { type: 'spring', stiffness: 420, damping: 25 },
                }}
                whileTap={{ scale: 0.992, transition: { duration: 0.1 } }}
                className={`group relative overflow-hidden p-3 rounded-lg border transition-[border-color,box-shadow,background-color] duration-250 ease-out ${
                  isSocCardPulsing
                    ? `bg-red-950/25 border-red-500/80 hover:border-red-400 hover:shadow-[0_0_24px_-4px_rgba(248,113,113,0.34)] ${pulseClass}`
                    : 'bg-[#0B0E15] border-slate-800 hover:border-amber-400/65 hover:bg-[#0E131D] hover:shadow-[0_0_24px_-4px_rgba(245,158,11,0.28)]'
                }`}
              >
                <div
                  className={`pointer-events-none absolute inset-0 opacity-0 group-hover:opacity-100 transition-opacity duration-300 ${
                    isSocCardPulsing
                      ? 'bg-[radial-gradient(ellipse_at_top_right,rgba(248,113,113,0.14),transparent_65%)]'
                      : 'bg-[radial-gradient(ellipse_at_top_right,rgba(245,158,11,0.12),transparent_65%)]'
                  }`}
                />
                <div
                  className={`pointer-events-none absolute inset-x-3 top-0 h-[1.5px] bg-gradient-to-r from-transparent ${
                    isSocCardPulsing ? 'via-red-400/90' : 'via-amber-400/90'
                  } to-transparent opacity-0 scale-x-0 group-hover:opacity-100 group-hover:scale-x-100 transition-all duration-300 ease-out`}
                />
                <div
                  className={`pointer-events-none absolute inset-x-6 bottom-0 h-[1px] bg-gradient-to-r from-transparent ${
                    isSocCardPulsing ? 'via-red-400/45' : 'via-amber-400/45'
                  } to-transparent opacity-0 scale-x-0 group-hover:opacity-100 group-hover:scale-x-100 transition-all duration-300 ease-out`}
                />
                <div
                  className={`relative z-10 flex items-center justify-between gap-2 text-[11px] ${
                    isSocCardPulsing ? 'text-red-300' : 'text-slate-400'
                  }`}
                >
                  <span className="inline-flex items-center gap-1.5">
                    <PulsingIndicatorDot
                      accent={isSocCardPulsing ? 'red' : 'amber'}
                      pulse={summary.latestSoc !== null}
                      speed={isSocCardPulsing ? 'fast' : 'normal'}
                    />
                    <span>Suhu CPU / SoC</span>
                  </span>
                  <CounterTransitionBadge
                    transitionKey={
                      summary.socRiseC === null
                        ? 'soc-rise-none'
                        : summary.socRiseC > 0
                        ? 'soc-rise-up'
                        : summary.socRiseC < 0
                        ? 'soc-rise-down'
                        : 'soc-rise-flat'
                    }
                    entranceDelay={0.05}
                    dotAccent={
                      isSocCardPulsing
                        ? 'red'
                        : (summary.socRiseC ?? 0) > 0
                        ? 'amber'
                        : (summary.socRiseC ?? 0) < 0
                        ? 'emerald'
                        : 'slate'
                    }
                    pulseDot={summary.socRiseC !== null}
                    dotSpeed={isSocCardPulsing ? 'fast' : 'normal'}
                    className={`font-mono font-semibold tabular-nums px-1.5 py-0.5 rounded bg-slate-900/80 border border-slate-800 ${
                      (summary.socRiseC ?? 0) > 0
                        ? 'text-amber-300'
                        : (summary.socRiseC ?? 0) < 0
                        ? 'text-emerald-300'
                        : 'text-slate-400'
                    }`}
                  >
                    <span>Δ</span>
                    <NumberTicker
                      value={summary.socRiseC}
                      decimals={1}
                      signed
                      locale={undefined}
                      suffix="°C"
                      fallback="-"
                    />
                  </CounterTransitionBadge>
                </div>
                <div
                  className={`relative z-10 text-lg font-display font-bold tabular-nums mt-0.5 ${
                    isSocCardPulsing ? 'text-red-400' : socStatusMeta.tone
                  }`}
                >
                  <NumberTicker
                    value={summary.latestSoc}
                    decimals={1}
                    locale={undefined}
                    suffix=" °C"
                    fallback="-"
                    highlightOnChange
                  />
                </div>
                <div
                  className={`relative z-10 text-[11px] font-medium truncate ${
                    isSocCardPulsing ? 'text-red-300' : socStatusMeta.tone
                  }`}
                >
                  <CounterTransitionBadge
                    transitionKey={socStatusMeta.label}
                    entranceDelay={0.08}
                    dotAccent={
                      isSocCardPulsing
                        ? 'red'
                        : (summary.latestSoc ?? 0) >= 40
                        ? 'amber'
                        : 'emerald'
                    }
                    pulseDot={summary.latestSoc !== null}
                    dotSpeed={isSocCardPulsing ? 'fast' : 'normal'}
                  >
                    <span className="truncate">{socStatusMeta.label}</span>
                  </CounterTransitionBadge>
                </div>
              </motion.div>

              <motion.div
                variants={THERMAL_KPI_CARD_VARIANTS}
                whileHover={{
                  y: -3,
                  scale: 1.014,
                  transition: { type: 'spring', stiffness: 420, damping: 25 },
                }}
                whileTap={{ scale: 0.992, transition: { duration: 0.1 } }}
                className={`group relative overflow-hidden p-3 rounded-lg border transition-[border-color,box-shadow,background-color] duration-250 ease-out ${
                  isBatteryCardPulsing
                    ? `bg-red-950/25 border-red-500/80 hover:border-red-400 hover:shadow-[0_0_24px_-4px_rgba(248,113,113,0.34)] ${pulseClass}`
                    : 'bg-[#0B0E15] border-slate-800 hover:border-emerald-400/65 hover:bg-[#0E131D] hover:shadow-[0_0_24px_-4px_rgba(16,185,129,0.28)]'
                }`}
              >
                <div
                  className={`pointer-events-none absolute inset-0 opacity-0 group-hover:opacity-100 transition-opacity duration-300 ${
                    isBatteryCardPulsing
                      ? 'bg-[radial-gradient(ellipse_at_top_right,rgba(248,113,113,0.14),transparent_65%)]'
                      : 'bg-[radial-gradient(ellipse_at_top_right,rgba(16,185,129,0.12),transparent_65%)]'
                  }`}
                />
                <div
                  className={`pointer-events-none absolute inset-x-3 top-0 h-[1.5px] bg-gradient-to-r from-transparent ${
                    isBatteryCardPulsing ? 'via-red-400/90' : 'via-emerald-400/90'
                  } to-transparent opacity-0 scale-x-0 group-hover:opacity-100 group-hover:scale-x-100 transition-all duration-300 ease-out`}
                />
                <div
                  className={`pointer-events-none absolute inset-x-6 bottom-0 h-[1px] bg-gradient-to-r from-transparent ${
                    isBatteryCardPulsing ? 'via-red-400/45' : 'via-emerald-400/45'
                  } to-transparent opacity-0 scale-x-0 group-hover:opacity-100 group-hover:scale-x-100 transition-all duration-300 ease-out`}
                />
                <div
                  className={`relative z-10 flex items-center justify-between gap-2 text-[11px] ${
                    isBatteryCardPulsing ? 'text-red-300' : 'text-slate-400'
                  }`}
                >
                  <span className="inline-flex items-center gap-1.5">
                    <PulsingIndicatorDot
                      accent={isBatteryCardPulsing ? 'red' : 'emerald'}
                      pulse={summary.latestBat !== null}
                      speed={isBatteryCardPulsing ? 'fast' : 'slow'}
                    />
                    <Battery
                      className={`w-3.5 h-3.5 transition-transform duration-200 ease-out group-hover:scale-110 group-hover:-rotate-3 ${
                        isBatteryCardPulsing
                          ? 'text-red-400'
                          : 'text-emerald-400'
                      }`}
                    />
                    <span>Suhu Baterai</span>
                  </span>
                  <CounterTransitionBadge
                    transitionKey={
                      summary.batteryRiseC === null
                        ? 'bat-rise-none'
                        : summary.batteryRiseC > 0
                        ? 'bat-rise-up'
                        : summary.batteryRiseC < 0
                        ? 'bat-rise-down'
                        : 'bat-rise-flat'
                    }
                    entranceDelay={0.09}
                    dotAccent={
                      isBatteryCardPulsing
                        ? 'red'
                        : (summary.batteryRiseC ?? 0) > 0
                        ? 'amber'
                        : (summary.batteryRiseC ?? 0) < 0
                        ? 'emerald'
                        : 'slate'
                    }
                    pulseDot={summary.batteryRiseC !== null}
                    dotSpeed={isBatteryCardPulsing ? 'fast' : 'normal'}
                    className={`font-mono font-semibold tabular-nums px-1.5 py-0.5 rounded bg-slate-900/80 border border-slate-800 ${
                      (summary.batteryRiseC ?? 0) > 0
                        ? 'text-amber-300'
                        : (summary.batteryRiseC ?? 0) < 0
                        ? 'text-emerald-300'
                        : 'text-slate-400'
                    }`}
                  >
                    <span>Δ</span>
                    <NumberTicker
                      value={summary.batteryRiseC}
                      decimals={1}
                      signed
                      locale={undefined}
                      suffix="°C"
                      fallback="-"
                    />
                  </CounterTransitionBadge>
                </div>
                <div
                  className={`relative z-10 text-lg font-display font-bold tabular-nums mt-0.5 ${
                    isBatteryCardPulsing ? 'text-red-400' : 'text-emerald-400'
                  }`}
                >
                  <NumberTicker
                    value={summary.latestBat}
                    decimals={1}
                    locale={undefined}
                    suffix=" °C"
                    fallback="-"
                    highlightOnChange
                  />
                </div>
                <div
                  className={`relative z-10 text-[11px] font-mono tabular-nums flex flex-wrap items-center gap-x-1 ${
                    isBatteryCardPulsing ? 'text-red-200/80' : 'text-slate-400'
                  }`}
                >
                  <span className="font-sans">Rentang:</span>
                  <NumberTicker
                    value={summary.minBat}
                    decimals={1}
                    locale={undefined}
                    fallback="-"
                  />
                  <span>–</span>
                  <NumberTicker
                    value={summary.maxBat}
                    decimals={1}
                    locale={undefined}
                    suffix="°C"
                    fallback="-"
                  />
                  {summary.thermalDeltaSocBat !== null && (
                    <span className="inline-flex items-center gap-0.5">
                      <span>· Δ CPU:</span>
                      <NumberTicker
                        value={summary.thermalDeltaSocBat}
                        decimals={1}
                        signed
                        locale={undefined}
                        suffix="°C"
                      />
                    </span>
                  )}
                </div>
              </motion.div>

              <motion.div
                variants={THERMAL_KPI_CARD_VARIANTS}
                whileHover={{
                  y: -3,
                  scale: 1.014,
                  transition: { type: 'spring', stiffness: 420, damping: 25 },
                }}
                whileTap={{ scale: 0.992, transition: { duration: 0.1 } }}
                className="group relative overflow-hidden p-3 rounded-lg bg-[#0B0E15] border border-slate-800 transition-[border-color,box-shadow,background-color] duration-250 ease-out hover:border-slate-400/60 hover:bg-[#0E131D] hover:shadow-[0_0_24px_-4px_rgba(148,163,184,0.22)]"
              >
                <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_top_right,rgba(148,163,184,0.11),transparent_65%)] opacity-0 group-hover:opacity-100 transition-opacity duration-300" />
                <div className="pointer-events-none absolute inset-x-3 top-0 h-[1.5px] bg-gradient-to-r from-transparent via-slate-300/80 to-transparent opacity-0 scale-x-0 group-hover:opacity-100 group-hover:scale-x-100 transition-all duration-300 ease-out" />
                <div className="pointer-events-none absolute inset-x-6 bottom-0 h-[1px] bg-gradient-to-r from-transparent via-slate-300/40 to-transparent opacity-0 scale-x-0 group-hover:opacity-100 group-hover:scale-x-100 transition-all duration-300 ease-out" />
                <div className="relative z-10 flex items-center gap-1.5 text-[11px] text-slate-400">
                  <PulsingIndicatorDot
                    accent="slate"
                    pulse={summary.maxSoc !== null}
                    speed="slow"
                  />
                  <span>Puncak &amp; Rata-Rata CPU</span>
                </div>
                <div className="relative z-10 text-lg font-display font-bold text-slate-100 tabular-nums mt-0.5 transition-colors duration-200 group-hover:text-white">
                  <NumberTicker
                    value={summary.maxSoc}
                    decimals={1}
                    locale={undefined}
                    suffix=" °C"
                    fallback="-"
                    highlightOnChange
                  />
                </div>
                <div className="relative z-10 text-[11px] font-mono text-slate-400 tabular-nums flex flex-wrap items-center gap-x-1">
                  <span className="font-sans">Min:</span>
                  <NumberTicker
                    value={summary.minSoc}
                    decimals={1}
                    locale={undefined}
                    suffix="°C"
                    fallback="-"
                  />
                  <span>·</span>
                  <span className="font-sans">Rata2:</span>
                  <NumberTicker
                    value={summary.avgSoc}
                    decimals={1}
                    locale={undefined}
                    suffix="°C"
                    fallback="-"
                  />
                </div>
              </motion.div>

              <motion.div
                variants={THERMAL_KPI_CARD_VARIANTS}
                whileHover={{
                  y: -3,
                  scale: 1.014,
                  transition: { type: 'spring', stiffness: 420, damping: 25 },
                }}
                whileTap={{ scale: 0.992, transition: { duration: 0.1 } }}
                className="group relative overflow-hidden p-3 rounded-lg bg-[#0B0E15] border border-slate-800 transition-[border-color,box-shadow,background-color] duration-250 ease-out hover:border-sky-400/65 hover:bg-[#0E131D] hover:shadow-[0_0_24px_-4px_rgba(56,189,248,0.28)]"
              >
                <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_top_right,rgba(56,189,248,0.12),transparent_65%)] opacity-0 group-hover:opacity-100 transition-opacity duration-300" />
                <div className="pointer-events-none absolute inset-x-3 top-0 h-[1.5px] bg-gradient-to-r from-transparent via-sky-400/90 to-transparent opacity-0 scale-x-0 group-hover:opacity-100 group-hover:scale-x-100 transition-all duration-300 ease-out" />
                <div className="pointer-events-none absolute inset-x-6 bottom-0 h-[1px] bg-gradient-to-r from-transparent via-sky-400/45 to-transparent opacity-0 scale-x-0 group-hover:opacity-100 group-hover:scale-x-100 transition-all duration-300 ease-out" />
                <div className="relative z-10 flex items-center gap-1.5 text-[11px] text-slate-400">
                  <PulsingIndicatorDot
                    accent="sky"
                    pulse={summary.latestCpuBigMhz !== null}
                    speed="normal"
                  />
                  <span>Clock CPU &amp; Durasi Rekam</span>
                </div>
                <div className="relative z-10 text-lg font-display font-bold text-sky-400 tabular-nums mt-0.5 transition-colors duration-200 group-hover:text-sky-300">
                  <NumberTicker
                    value={summary.latestCpuBigMhz}
                    decimals={0}
                    locale={undefined}
                    suffix=" MHz"
                    fallback="-"
                    highlightOnChange
                  />
                </div>
                <div className="relative z-10 text-[11px] font-mono text-slate-400 tabular-nums flex flex-wrap items-center gap-x-1">
                  <span>A55:</span>
                  <NumberTicker
                    value={summary.latestCpuLittleMhz}
                    decimals={0}
                    locale={undefined}
                    suffix=" MHz"
                    fallback="-"
                  />
                  <span>· Durasi: {summary.spanLabel}</span>
                </div>
              </motion.div>
            </motion.div>
          )}

          {/* Recharts Area / Composed Chart */}
          <LayoutGroup id="soc-thermal-chart-group">
            <TelemetryChartViewportShell
              isLive={isRealtimeActive && isUsbConnected}
              intervalMs={pollIntervalMs}
              samplePulseKey={chartData[chartData.length - 1]?.time}
              accent="amber"
              className="p-3 sm:p-4 rounded-xl border border-slate-800 bg-[#07090D] space-y-2.5"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-400">
                <div className="flex flex-wrap items-center gap-2">
                  {chartMode !== 'clock' ? (
                    <>
                      <button
                        type="button"
                        onClick={toggleCpuVisible}
                        className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded border transition-colors cursor-pointer ${
                          showCpuSeries
                            ? 'border-amber-400/50 bg-amber-400/10 text-slate-100'
                            : 'border-slate-800 bg-[#0B0E15] text-slate-500'
                        }`}
                      >
                        <span className="w-2.5 h-0.5 bg-amber-400 inline-block" />
                        <span>
                          {chartMode === 'rise'
                            ? 'Kenaikan CPU/SoC (Δ°C)'
                            : `Suhu CPU / ${socSpec.name} (°C)`}
                        </span>
                      </button>
                      <button
                        type="button"
                        onClick={toggleBatteryVisible}
                        className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded border transition-colors cursor-pointer ${
                          showBatterySeries
                            ? 'border-emerald-400/50 bg-emerald-400/10 text-slate-100'
                            : 'border-slate-800 bg-[#0B0E15] text-slate-500'
                        }`}
                      >
                        <span className="w-2.5 h-0.5 bg-emerald-400 inline-block" />
                        <span>
                          {chartMode === 'rise'
                            ? 'Kenaikan Baterai (Δ°C)'
                            : 'Suhu Baterai (°C)'}
                        </span>
                      </button>
                      {chartMode === 'thermal' && (
                        <>
                          <span className="inline-flex items-center gap-1.5 text-orange-400 ml-1">
                            <span className="w-2.5 h-0.5 border-t border-dashed border-orange-400 inline-block" />
                            <span>Peringatan ({alertThresholdC.toFixed(1)}°C)</span>
                          </span>
                          <span className="inline-flex items-center gap-1.5 text-red-400">
                            <span className="w-2.5 h-0.5 border-t border-dashed border-red-400 inline-block" />
                            <span>Throttle (45°C)</span>
                          </span>
                        </>
                      )}
                    </>
                  ) : (
                    <>
                      <span className="inline-flex items-center gap-1.5 text-slate-200">
                        <span className="w-2.5 h-0.5 bg-amber-400 inline-block" />
                        <span>Suhu CPU / SoC (°C)</span>
                      </span>
                      <span className="inline-flex items-center gap-1.5 text-slate-200">
                        <span className="w-2.5 h-0.5 bg-sky-400 inline-block" />
                        <span>CPU Big A76 (MHz)</span>
                      </span>
                      <span className="inline-flex items-center gap-1.5 text-slate-200">
                        <span className="w-2.5 h-0.5 border-t border-dashed border-violet-400 inline-block" />
                        <span>CPU Little A55 (MHz)</span>
                      </span>
                    </>
                  )}
                </div>
                <span className="font-mono tabular-nums text-slate-400 inline-flex items-center gap-1">
                  <NumberTicker value={chartData.length} decimals={0} />
                  <span>sampel ({summary?.spanLabel ?? '0d'})</span>
                  {isLiveThermal ? ` · Live ${formatIntervalShort(pollIntervalMs)}` : ''}
                </span>
              </div>

              {/* Interactive Framer Motion Layout Inspector Bar for Thermal Hover Points */}
              <motion.div
                layout
                transition={{ layout: TELEMETRY_LAYOUT_SPRING }}
                className={`rounded-lg border px-3 py-2 text-[11px] transition-colors ${
                  hoveredPoint
                    ? 'border-amber-400/55 bg-[#090C12]'
                    : 'border-slate-800/80 bg-[#080A0F]/80'
                }`}
              >
                <AnimatePresence mode="popLayout" initial={false}>
                  {hoveredPoint ? (
                    <motion.div
                      key="thermal-hover-active"
                      layout
                      initial={{ opacity: 0, y: -4, scale: 0.985 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      exit={{ opacity: 0, y: 4, scale: 0.985 }}
                      transition={{
                        opacity: { duration: 0.14 },
                        y: TELEMETRY_LAYOUT_SPRING,
                        scale: TELEMETRY_LAYOUT_SPRING,
                        layout: TELEMETRY_LAYOUT_SPRING,
                      }}
                      className="flex flex-wrap items-center justify-between gap-2 font-mono tabular-nums"
                    >
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="inline-flex items-center gap-1.5 text-amber-300 font-semibold">
                          <PulsingIndicatorDot
                            accent={isSocCardPulsing ? 'red' : 'amber'}
                            pulse
                            speed="fast"
                          />
                          <span>
                            Sampel #{hoveredPoint.index} · {hoveredPoint.time}
                          </span>
                        </span>
                        {hoveredPoint.socTempC !== null &&
                          hoveredPoint.socTempC >= alertThresholdC && (
                            <motion.span
                              layout
                              transition={TELEMETRY_LAYOUT_SPRING}
                              className="px-2 py-0.5 rounded bg-red-500/15 border border-red-500/45 text-red-300 font-sans font-semibold"
                            >
                              &ge; {alertThresholdC.toFixed(1)}°C
                            </motion.span>
                          )}
                      </div>

                      <div className="flex flex-wrap items-center gap-2.5">
                        <span className="inline-flex items-center gap-1 text-amber-300 font-semibold">
                          <span className="text-slate-400 font-normal">CPU:</span>
                          <SpringAnimatedNumber
                            value={
                              chartMode === 'rise'
                                ? hoveredPoint.socRiseC
                                : hoveredPoint.socTempC
                            }
                            decimals={1}
                            signed={chartMode === 'rise'}
                            locale={undefined}
                            suffix=" °C"
                            stiffness={280}
                            damping={24}
                            mass={0.6}
                          />
                        </span>
                        <span aria-hidden="true" className="text-slate-700">
                          ·
                        </span>
                        <span className="inline-flex items-center gap-1 text-emerald-400 font-semibold">
                          <span className="text-slate-400 font-normal">Bat:</span>
                          <SpringAnimatedNumber
                            value={
                              chartMode === 'rise'
                                ? hoveredPoint.batteryRiseC
                                : hoveredPoint.batteryTempC
                            }
                            decimals={1}
                            signed={chartMode === 'rise'}
                            locale={undefined}
                            suffix=" °C"
                            stiffness={280}
                            damping={24}
                            mass={0.6}
                          />
                        </span>
                        {hoveredPoint.cpuBigMhz !== null && (
                          <>
                            <span aria-hidden="true" className="text-slate-700">
                              ·
                            </span>
                            <span className="inline-flex items-center gap-1 text-sky-300 font-semibold">
                              <span className="text-slate-400 font-normal">A76:</span>
                              <SpringAnimatedNumber
                                value={hoveredPoint.cpuBigMhz}
                                decimals={0}
                                locale={undefined}
                                suffix=" MHz"
                                stiffness={280}
                                damping={24}
                                mass={0.6}
                              />
                            </span>
                          </>
                        )}
                      </div>
                    </motion.div>
                  ) : (
                    <motion.div
                      key="thermal-hover-idle"
                      layout
                      initial={{ opacity: 0, y: 4 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -4 }}
                      transition={{
                        opacity: { duration: 0.14 },
                        y: TELEMETRY_LAYOUT_SPRING,
                        layout: TELEMETRY_LAYOUT_SPRING,
                      }}
                      className="flex flex-wrap items-center justify-between gap-2 text-slate-400"
                    >
                      <span>
                        Arahkan kursor ke titik suhu untuk membaca detail CPU, baterai &amp; clock MHz dengan transisi layout halus.
                      </span>
                      <span className="font-mono tabular-nums text-slate-300">
                        Batas alert: {alertThresholdC.toFixed(1)}°C
                      </span>
                    </motion.div>
                  )}
                </AnimatePresence>
              </motion.div>

              <div className="w-full h-[280px] cursor-crosshair">
                <ResponsiveContainer width="100%" height="100%">
                  <ComposedChart
                    key={`${chartMode}-${windowFilter}`}
                    data={chartData}
                    margin={{ top: 10, right: 12, left: -8, bottom: 0 }}
                    onMouseMove={handleChartMouseMove}
                    onMouseLeave={handleChartMouseLeave}
                  >
                  <defs>
                    <linearGradient
                      id="socThermalAreaGrad"
                      x1="0"
                      y1="0"
                      x2="0"
                      y2="1"
                    >
                      <stop
                        offset="5%"
                        stopColor="#F59E0B"
                        stopOpacity={0.36}
                      />
                      <stop
                        offset="95%"
                        stopColor="#EF4444"
                        stopOpacity={0.03}
                      />
                    </linearGradient>
                    <linearGradient
                      id="batteryThermalAreaGrad"
                      x1="0"
                      y1="0"
                      x2="0"
                      y2="1"
                    >
                      <stop
                        offset="5%"
                        stopColor="#10B981"
                        stopOpacity={0.28}
                      />
                      <stop
                        offset="95%"
                        stopColor="#10B981"
                        stopOpacity={0.02}
                      />
                    </linearGradient>
                  </defs>
                  <CartesianGrid
                    stroke="#1E293B"
                    strokeDasharray="3 3"
                    vertical={false}
                  />
                  <XAxis
                    dataKey="time"
                    stroke="#64748B"
                    tick={{ fill: '#94A3B8', fontSize: 10 }}
                    tickLine={false}
                    minTickGap={24}
                  />

                  {chartMode === 'rise' ? (
                    <YAxis
                      yAxisId="rise"
                      stroke="#64748B"
                      tick={{ fill: '#94A3B8', fontSize: 10 }}
                      tickLine={false}
                      domain={[
                        (dataMin: number) =>
                          Math.floor(Math.min(-0.5, dataMin - 0.5) * 2) / 2,
                        (dataMax: number) =>
                          Math.ceil(Math.max(1.5, dataMax + 0.5) * 2) / 2,
                      ]}
                      tickFormatter={(v: number) =>
                        `${v > 0 ? '+' : ''}${v.toFixed(1)}°`
                      }
                    />
                  ) : (
                    <YAxis
                      yAxisId="temp"
                      stroke="#64748B"
                      tick={{ fill: '#94A3B8', fontSize: 10 }}
                      tickLine={false}
                      domain={tempYAxisDomain}
                      unit="°C"
                    />
                  )}

                  {chartMode === 'clock' && (
                    <YAxis
                      yAxisId="mhz"
                      orientation="right"
                      stroke="#64748B"
                      tick={{ fill: '#7DD3FC', fontSize: 10 }}
                      tickLine={false}
                      domain={[400, 2500]}
                      unit="MHz"
                    />
                  )}

                  <Tooltip
                    cursor={{
                      stroke: '#F59E0B',
                      strokeWidth: 1.2,
                      strokeDasharray: '4 4',
                      strokeOpacity: 0.75,
                    }}
                    isAnimationActive={false}
                    wrapperStyle={{
                      outline: 'none',
                      pointerEvents: 'none',
                      zIndex: 30,
                      transition:
                        'transform 150ms cubic-bezier(0.22, 1, 0.36, 1)',
                    }}
                    content={
                      <ThermalChartTooltip
                        chartMode={chartMode}
                        alertThresholdC={alertThresholdC}
                        socSpecName={socSpec.name}
                      />
                    }
                  />

                  {chartMode === 'rise' ? (
                    <>
                      <ReferenceLine
                        yAxisId="rise"
                        y={0}
                        stroke="#64748B"
                        strokeDasharray="4 4"
                        label={{
                          value: '0.0°C Awal Rentang',
                          position: 'insideTopRight',
                          fill: '#94A3B8',
                          fontSize: 10,
                        }}
                      />
                      {showCpuSeries && (
                        <Area
                          yAxisId="rise"
                          type="monotone"
                          dataKey="socRiseC"
                          name="Kenaikan CPU/SoC (Δ°C)"
                          stroke="#F59E0B"
                          strokeWidth={2.2}
                          fill="url(#socThermalAreaGrad)"
                          dot={chartData.length <= 16 ? { r: 2.5 } : false}
                          activeDot={{
                            r: 5,
                            fill: '#F59E0B',
                            stroke: '#07090D',
                            strokeWidth: 2,
                          }}
                          connectNulls
                          isAnimationActive={true}
                          animationDuration={
                            isLiveThermal
                              ? Math.min(360, Math.max(180, Math.round(pollIntervalMs * 0.28)))
                              : 520
                          }
                          animationEasing="ease-in-out"
                        />
                      )}
                      {showBatterySeries && (
                        <Area
                          yAxisId="rise"
                          type="monotone"
                          dataKey="batteryRiseC"
                          name="Kenaikan Baterai (Δ°C)"
                          stroke="#10B981"
                          strokeWidth={2.1}
                          fill="url(#batteryThermalAreaGrad)"
                          dot={chartData.length <= 16 ? { r: 2.5 } : false}
                          activeDot={{
                            r: 5,
                            fill: '#10B981',
                            stroke: '#07090D',
                            strokeWidth: 2,
                          }}
                          connectNulls
                          isAnimationActive={true}
                          animationDuration={
                            isLiveThermal
                              ? Math.min(360, Math.max(180, Math.round(pollIntervalMs * 0.28)))
                              : 560
                          }
                          animationEasing="ease-in-out"
                        />
                      )}
                    </>
                  ) : (
                    <>
                      <ReferenceLine
                        yAxisId="temp"
                        y={alertThresholdC}
                        stroke="#FB923C"
                        strokeDasharray="4 4"
                        label={{
                          value: `${alertThresholdC.toFixed(1)}°C Alert`,
                          position:
                            alertThresholdC >= 44.5
                              ? 'insideBottomLeft'
                              : 'insideBottomRight',
                          fill: '#FDBA74',
                          fontSize: 10,
                        }}
                      />
                      {Math.abs(alertThresholdC - 45) >= 0.5 && (
                        <ReferenceLine
                          yAxisId="temp"
                          y={45}
                          stroke="#EF4444"
                          strokeDasharray="4 4"
                          label={{
                            value: '45°C Throttle',
                            position: 'insideTopRight',
                            fill: '#F87171',
                            fontSize: 10,
                          }}
                        />
                      )}

                      {(chartMode === 'clock' || showCpuSeries) && (
                        <Area
                          yAxisId="temp"
                          type="monotone"
                          dataKey="socTempC"
                          name="Suhu CPU / SoC (°C)"
                          stroke="#F59E0B"
                          strokeWidth={2.2}
                          fill="url(#socThermalAreaGrad)"
                          dot={chartData.length <= 15 ? { r: 2.5 } : false}
                          activeDot={{
                            r: 5,
                            fill: '#F59E0B',
                            stroke: '#07090D',
                            strokeWidth: 2,
                          }}
                          connectNulls
                          isAnimationActive={true}
                          animationDuration={
                            isLiveThermal
                              ? Math.min(360, Math.max(180, Math.round(pollIntervalMs * 0.28)))
                              : 520
                          }
                          animationEasing="ease-in-out"
                        />
                      )}

                      {chartMode === 'thermal' ? (
                        showBatterySeries && (
                          <Area
                            yAxisId="temp"
                            type="monotone"
                            dataKey="batteryTempC"
                            name="Suhu Baterai (°C)"
                            stroke="#10B981"
                            strokeWidth={2.1}
                            fill="url(#batteryThermalAreaGrad)"
                            dot={chartData.length <= 15 ? { r: 2.5 } : false}
                            activeDot={{
                              r: 5,
                              fill: '#10B981',
                              stroke: '#07090D',
                              strokeWidth: 2,
                            }}
                            connectNulls
                            isAnimationActive={true}
                            animationDuration={
                              isLiveThermal
                                ? Math.min(360, Math.max(180, Math.round(pollIntervalMs * 0.28)))
                                : 560
                            }
                            animationEasing="ease-in-out"
                          />
                        )
                      ) : (
                        <>
                          <Line
                            yAxisId="mhz"
                            type="monotone"
                            dataKey="cpuBigMhz"
                            name="CPU Big (MHz)"
                            stroke="#38BDF8"
                            strokeWidth={2}
                            dot={false}
                            activeDot={{
                              r: 4.5,
                              fill: '#38BDF8',
                              stroke: '#07090D',
                              strokeWidth: 2,
                            }}
                            connectNulls
                            isAnimationActive={true}
                            animationDuration={
                              isLiveThermal
                                ? Math.min(360, Math.max(180, Math.round(pollIntervalMs * 0.28)))
                                : 560
                            }
                            animationEasing="ease-in-out"
                          />
                          <Line
                            yAxisId="mhz"
                            type="monotone"
                            dataKey="cpuLittleMhz"
                            name="CPU Little (MHz)"
                            stroke="#A78BFA"
                            strokeWidth={1.75}
                            strokeDasharray="4 3"
                            dot={false}
                            activeDot={{
                              r: 4.5,
                              fill: '#A78BFA',
                              stroke: '#07090D',
                              strokeWidth: 2,
                            }}
                            connectNulls
                            isAnimationActive={true}
                            animationDuration={
                              isLiveThermal
                                ? Math.min(360, Math.max(180, Math.round(pollIntervalMs * 0.28)))
                                : 560
                            }
                            animationEasing="ease-in-out"
                          />
                        </>
                      )}
                    </>
                  )}

                  {chartData.length >= 8 && (
                    <Brush
                      dataKey="time"
                      height={22}
                      stroke="#475569"
                      fill="#090B10"
                      travellerWidth={8}
                    />
                  )}
                </ComposedChart>
              </ResponsiveContainer>
            </div>
            </TelemetryChartViewportShell>
          </LayoutGroup>

          {/* MediaTek Kernel Thermal Zones Readout */}
          {activeZones.length > 0 && (
            <motion.div
              layout="position"
              transition={{ layout: TELEMETRY_LAYOUT_SPRING }}
              className="space-y-1.5"
            >
              <div className="text-[11px] font-medium text-slate-400">
                Pembacaan Sensor Kernel (<span className="font-mono">/sys/class/thermal/thermal_zone*</span>)
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {activeZones.map((zone, idx) => {
                  const zoneKey = `${zone.name}-${idx}`;
                  const isZoneHovered = hoveredZoneName === zoneKey;
                  return (
                    <motion.div
                      key={zoneKey}
                      layout
                      onMouseEnter={() => setHoveredZoneName(zoneKey)}
                      onMouseLeave={() =>
                        setHoveredZoneName((prev) =>
                          prev === zoneKey ? null : prev
                        )
                      }
                      initial={{ opacity: 0, y: 6 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{
                        duration: 0.22,
                        delay: Math.min(idx * 0.025, 0.2),
                        ease: [0.16, 1, 0.3, 1],
                        layout: TELEMETRY_LAYOUT_SPRING,
                      }}
                      whileHover={{
                        y: -2,
                        scale: 1.015,
                        transition: {
                          type: 'spring',
                          stiffness: 440,
                          damping: 28,
                        },
                      }}
                      className="group relative overflow-hidden px-2.5 py-2 rounded-lg border border-slate-800 bg-[#0B0E15] flex items-center justify-between gap-2 text-xs tabular-nums transition-[border-color,box-shadow,background-color] duration-200 ease-out hover:border-amber-400/45 hover:bg-[#0E131C] hover:shadow-[0_8px_20px_-10px_rgba(245,158,11,0.2)]"
                    >
                      {isZoneHovered && (
                        <motion.span
                          layoutId="soc-active-zone-pill"
                          transition={TELEMETRY_LAYOUT_SPRING}
                          className="pointer-events-none absolute inset-0 rounded-lg border border-amber-400/70 bg-amber-400/[0.06]"
                        />
                      )}
                      <span className="relative z-10 font-mono text-[11px] text-slate-400 truncate transition-colors duration-200 group-hover:text-slate-200">
                        {zone.name}
                      </span>
                      <span
                        className={`relative z-10 font-mono font-semibold ${
                          zone.tempC >= 45
                            ? 'text-red-400'
                            : zone.tempC >= 40
                            ? 'text-amber-300'
                            : 'text-emerald-400'
                        }`}
                      >
                        <NumberTicker
                          value={zone.tempC}
                          decimals={1}
                          locale={undefined}
                          suffix="°C"
                        />
                      </span>
                    </motion.div>
                  );
                })}
              </div>
            </motion.div>
          )}
        </div>
      )}
    </div>
    </MotionConfig>
  );
};
