import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, LayoutGroup, motion, MotionConfig } from 'motion/react';
import {
  Activity,
  Clock,
  Cpu,
  Download,
  Flame,
  MemoryStick,
  Minus,
  Pause,
  Play,
  RefreshCw,
  RotateCcw,
  Thermometer,
  TrendingDown,
  TrendingUp,
  Usb,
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
import { DebloatSessionTelemetryPoint } from '../utils/webAdb';
import { downloadTextFile } from '../utils/scriptGenerator';
import { escapeCsvCell } from '../utils/security';
import {
  evaluateThermalAlertTrigger,
  getThermalPulseClassName,
  isThermalPulseTriggered,
  playCustomThermalAlertSound,
  triggerCustomBrowserVibration,
  tryAcquireGlobalThermalAlertLock,
  useThermalPulseSettings,
} from '../utils/thermalAlertSettings';
import {
  CounterTransitionBadge,
  NumberTicker,
  PollingIntervalSelector,
  PulsingIndicatorDot,
  SpringAnimatedNumber,
  SpringProgressBar,
  TELEMETRY_LAYOUT_SPRING,
  TelemetryChartViewportShell,
  TelemetryStatBadge,
  TelemetryTooltipSection,
  TelemetryTooltipShell,
  formatIntervalShort,
  loadSavedPollIntervalMs,
  savePollIntervalMs,
} from './TelemetryMotionPrimitives';

const RAM_THERMAL_POLL_STORAGE_KEY = 'poco_ram_thermal_poll_ms_v1';

interface DebloatRamThermalChartPanelProps {
  isUsbConnected: boolean;
  isExecuting: boolean;
  telemetryHistory: DebloatSessionTelemetryPoint[];
  onConnectUsb: () => void;
  onSampleTelemetry: (silent?: boolean) => Promise<void> | void;
  onResetTelemetryHistory: () => void;
}

type RamMetricMode = 'usedMb' | 'availMb' | 'usedPct';
type TimeWindowFilter = '5m' | '15m' | '30m' | 'all';

const WINDOW_DURATION_MS: Record<Exclude<TimeWindowFilter, 'all'>, number> = {
  '5m': 5 * 60 * 1000,
  '15m': 15 * 60 * 1000,
  '30m': 30 * 60 * 1000,
};

const KPI_GRID_VARIANTS = {
  hidden: {},
  visible: {
    transition: {
      staggerChildren: 0.06,
      delayChildren: 0.02,
    },
  },
};

const KPI_CARD_VARIANTS = {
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

interface ChartRow {
  idx: number;
  id: string;
  time: string;
  ramValue: number | null;
  memUsedMb: number | null;
  memAvailableMb: number | null;
  memTotalMb: number | null;
  memUsedPct: number | null;
  socTempC: number | null;
  batteryTempC: number | null;
  cpuBigMhz: number | null;
  eventKind?: DebloatSessionTelemetryPoint['eventKind'];
  eventLabel?: string;
  packagesAffected?: number;
}

interface CustomTooltipProps {
  active?: boolean;
  payload?: Array<{ payload?: ChartRow }>;
  baselineRamMb: number | null;
  baselineSocC: number | null;
  thresholdC: number;
}

const DebloatTelemetryTooltip: React.FC<CustomTooltipProps> = ({
  active,
  payload,
  baselineRamMb,
  baselineSocC,
  thresholdC,
}) => {
  if (!active || !payload || payload.length === 0) return null;
  const pt = payload[0]?.payload;
  if (!pt) return null;

  const ramDeltaVsBaseline =
    pt.memUsedMb !== null && baselineRamMb !== null
      ? pt.memUsedMb - baselineRamMb
      : null;
  const socDeltaVsBaseline =
    pt.socTempC !== null && baselineSocC !== null
      ? pt.socTempC - baselineSocC
      : null;
  const isOverThreshold = pt.socTempC !== null && pt.socTempC >= thresholdC;
  const socToneClass =
    pt.socTempC === null
      ? 'text-slate-300'
      : pt.socTempC >= 45 || isOverThreshold
      ? 'text-red-400'
      : pt.socTempC >= 40
      ? 'text-amber-300'
      : 'text-emerald-400';

  const ramBarWidth =
    pt.memUsedPct !== null && Number.isFinite(pt.memUsedPct)
      ? Math.max(0, Math.min(100, pt.memUsedPct))
      : null;

  return (
    <TelemetryTooltipShell
      accent={isOverThreshold ? 'red' : 'sky'}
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
          key={pt.idx}
          initial={{ scale: 0.9, opacity: 0.7 }}
          animate={{ scale: 1, opacity: 1 }}
          transition={TELEMETRY_LAYOUT_SPRING}
          className="px-1.5 py-0.5 rounded bg-slate-800/80 border border-slate-700/70 text-[10px] font-mono text-slate-300 tabular-nums"
        >
          Sampel #{pt.idx}
        </motion.span>
      </motion.div>

      <AnimatePresence mode="popLayout" initial={false}>
        {pt.eventLabel && (
          <TelemetryTooltipSection
            sectionKey={`ev-${pt.eventLabel}`}
            className="rounded-md bg-amber-400/10 border border-amber-400/35 px-2.5 py-1.5 text-[11px] font-medium text-amber-200 flex items-center justify-between gap-2"
          >
            <span className="truncate">{pt.eventLabel}</span>
            {pt.packagesAffected ? (
              <span className="font-mono text-amber-300 shrink-0 tabular-nums">
                {pt.packagesAffected} pkt
              </span>
            ) : null}
          </TelemetryTooltipSection>
        )}

        {ramBarWidth !== null && (
          <TelemetryTooltipSection
            sectionKey="ram-bar"
            className="space-y-1"
          >
            <div className="flex items-center justify-between text-[10px] font-mono tabular-nums text-slate-400">
              <span>Beban Memori</span>
              <span className="text-sky-300 font-semibold">
                <SpringAnimatedNumber
                  value={ramBarWidth}
                  decimals={1}
                  suffix="%"
                  stiffness={280}
                  damping={24}
                  mass={0.6}
                />
              </span>
            </div>
            <SpringProgressBar
              percent={ramBarWidth}
              trackClassName="h-1.5 w-full rounded-full bg-slate-800/90 overflow-hidden"
              barClassName="h-full rounded-full bg-gradient-to-r from-sky-500 to-sky-300"
            />
          </TelemetryTooltipSection>
        )}
      </AnimatePresence>

      <motion.div
        layout="position"
        className="space-y-1.5 font-mono text-[11px] tabular-nums"
      >
        <div className="flex items-center justify-between gap-4">
          <span className="inline-flex items-center gap-1.5 text-slate-400">
            <span className="w-2.5 h-0.5 bg-sky-400 inline-block" />
            <span>RAM Terpakai</span>
          </span>
          <span className="font-semibold text-sky-300">
            <SpringAnimatedNumber
              value={pt.memUsedMb}
              decimals={0}
              suffix=" MB"
              stiffness={280}
              damping={24}
              mass={0.6}
            />
            {ramDeltaVsBaseline !== null && pt.idx > 1 ? (
              <span
                className={`ml-1.5 text-[10px] ${
                  ramDeltaVsBaseline <= 0 ? 'text-emerald-400' : 'text-amber-300'
                }`}
              >
                ({ramDeltaVsBaseline > 0 ? '+' : ''}
                {ramDeltaVsBaseline.toLocaleString('id-ID')})
              </span>
            ) : null}
          </span>
        </div>

        <div className="flex items-center justify-between gap-4">
          <span className="text-slate-400 pl-4">RAM Tersedia</span>
          <span className="text-slate-200">
            <SpringAnimatedNumber
              value={pt.memAvailableMb}
              decimals={0}
              suffix=" MB"
              stiffness={280}
              damping={24}
              mass={0.6}
            />
            {pt.memTotalMb !== null
              ? ` / ${pt.memTotalMb.toLocaleString('id-ID')}`
              : ''}
          </span>
        </div>

        <div className="flex items-center justify-between gap-4">
          <span className="inline-flex items-center gap-1.5 text-slate-400">
            <span className="w-2.5 h-0.5 bg-amber-400 inline-block" />
            <span>Suhu CPU / SoC</span>
          </span>
          <span className={`font-semibold ${socToneClass}`}>
            <SpringAnimatedNumber
              value={pt.socTempC}
              decimals={1}
              locale={undefined}
              suffix=" °C"
              stiffness={280}
              damping={24}
              mass={0.6}
            />
            {socDeltaVsBaseline !== null && pt.idx > 1 ? (
              <span
                className={`ml-1.5 text-[10px] ${
                  socDeltaVsBaseline <= 0 ? 'text-emerald-400' : 'text-amber-300'
                }`}
              >
                ({socDeltaVsBaseline > 0 ? '+' : ''}
                {socDeltaVsBaseline.toFixed(1)}°)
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
          </span>
        </div>

        <AnimatePresence mode="popLayout" initial={false}>
          {pt.cpuBigMhz !== null && (
            <TelemetryTooltipSection
              sectionKey="cpu-big-mhz"
              className="flex items-center justify-between gap-4 pt-1 border-t border-slate-800/80"
            >
              <span className="text-slate-400">CPU Big Clock</span>
              <span className="text-slate-200">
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
            </TelemetryTooltipSection>
          )}
        </AnimatePresence>
      </motion.div>
    </TelemetryTooltipShell>
  );
};

function formatSpanDuration(ms: number): string {
  if (!Number.isFinite(ms) || ms <= 0) return '0d';
  const sec = Math.round(ms / 1000);
  if (sec < 60) return `${sec}d`;
  const mins = Math.floor(sec / 60);
  const rem = sec % 60;
  return rem > 0 ? `${mins}m ${rem}d` : `${mins}m`;
}

export const DebloatRamThermalChartPanel: React.FC<
  DebloatRamThermalChartPanelProps
> = ({
  isUsbConnected,
  isExecuting,
  telemetryHistory,
  onConnectUsb,
  onSampleTelemetry,
  onResetTelemetryHistory,
}) => {
  const { settings: pulseSettings } = useThermalPulseSettings();
  const [ramMode, setRamMode] = useState<RamMetricMode>('usedMb');
  const [windowFilter, setWindowFilter] = useState<TimeWindowFilter>('30m');
  const [showRamSeries, setShowRamSeries] = useState(true);
  const [showSocSeries, setShowSocSeries] = useState(true);
  const [showBatterySeries, setShowBatterySeries] = useState(false);
  const [showEventMarkers, setShowEventMarkers] = useState(true);
  const [isAutoPolling, setIsAutoPolling] = useState(false);
  const [hoveredIndex, setHoveredIndex] = useState<number | null>(null);
  const [hoveredEventId, setHoveredEventId] = useState<string | null>(null);
  const [pollIntervalMs, setPollIntervalMs] = useState<number>(() =>
    loadSavedPollIntervalMs(RAM_THERMAL_POLL_STORAGE_KEY, 3000, 500, 30000)
  );

  const handleChangePollIntervalMs = (nextMs: number) => {
    setPollIntervalMs(nextMs);
    savePollIntervalMs(RAM_THERMAL_POLL_STORAGE_KEY, nextMs);
  };

  const sampleRef = useRef(onSampleTelemetry);
  sampleRef.current = onSampleTelemetry;
  const pollingInFlightRef = useRef(false);

  useEffect(() => {
    if (!isUsbConnected) {
      setIsAutoPolling(false);
    }
  }, [isUsbConnected]);

  useEffect(() => {
    if (!isAutoPolling || !isUsbConnected) return;
    let active = true;
    const poll = async () => {
      if (!active || isExecuting || pollingInFlightRef.current) return;
      pollingInFlightRef.current = true;
      try {
        await sampleRef.current(true);
      } finally {
        pollingInFlightRef.current = false;
      }
    };
    void poll();
    const timer = window.setInterval(() => {
      void poll();
    }, pollIntervalMs);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, [isAutoPolling, isUsbConnected, isExecuting, pollIntervalMs]);

  const filteredPoints = useMemo(() => {
    if (windowFilter === 'all' || telemetryHistory.length === 0) {
      return telemetryHistory;
    }
    const latestMs =
      telemetryHistory[telemetryHistory.length - 1]?.capturedAtMs ?? Date.now();
    const cutoff = latestMs - WINDOW_DURATION_MS[windowFilter];
    return telemetryHistory.filter((pt) => pt.capturedAtMs >= cutoff);
  }, [telemetryHistory, windowFilter]);

  const chartData = useMemo<ChartRow[]>(() => {
    return filteredPoints.map((pt, index) => {
      const ramValue =
        ramMode === 'usedMb'
          ? pt.memUsedMb
          : ramMode === 'availMb'
          ? pt.memAvailableMb
          : pt.memUsedPct;

      return {
        idx: index + 1,
        id: pt.id,
        time: pt.timestamp,
        ramValue,
        memUsedMb: pt.memUsedMb,
        memAvailableMb: pt.memAvailableMb,
        memTotalMb: pt.memTotalMb,
        memUsedPct: pt.memUsedPct,
        socTempC: pt.socTempC,
        batteryTempC: pt.batteryTempC,
        cpuBigMhz: pt.cpuBigMhz,
        eventKind: pt.eventKind,
        eventLabel: pt.eventLabel,
        packagesAffected: pt.packagesAffected,
      };
    });
  }, [filteredPoints, ramMode]);

  const eventMarkers = useMemo(() => {
    return chartData.filter(
      (row) =>
        row.eventKind &&
        row.eventKind !== 'sample' &&
        Boolean(row.eventLabel)
    );
  }, [chartData]);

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
    const latest =
      filteredPoints.length > 0
        ? filteredPoints[filteredPoints.length - 1]
        : null;
    const firstWithRam = filteredPoints.find((p) => p.memUsedMb !== null) ?? null;

    const ramUsedDeltaMb =
      latest &&
      latest.memUsedMb !== null &&
      firstWithRam &&
      firstWithRam.memUsedMb !== null
        ? latest.memUsedMb - firstWithRam.memUsedMb
        : null;

    const socTemps = filteredPoints
      .map((p) => p.socTempC)
      .filter((v): v is number => v !== null && Number.isFinite(v));
    const peakSocTempC = socTemps.length > 0 ? Math.max(...socTemps) : null;

    const totalPackagesAffected = filteredPoints.reduce(
      (sum, pt) => sum + (pt.packagesAffected ?? 0),
      0
    );

    const spanMs =
      filteredPoints.length >= 2
        ? filteredPoints[filteredPoints.length - 1].capturedAtMs -
          filteredPoints[0].capturedAtMs
        : 0;

    // Pair the latest baseline -> post-debloat/tweak transition if available;
    // otherwise fall back to first vs latest telemetry sample in the active window.
    let beforePoint: DebloatSessionTelemetryPoint | null = null;
    let afterPoint: DebloatSessionTelemetryPoint | null = null;
    let isActionPair = false;

    for (let i = filteredPoints.length - 1; i >= 0; i--) {
      const pt = filteredPoints[i];
      if (pt.eventKind === 'baseline') {
        if (i < filteredPoints.length - 1) {
          beforePoint = pt;
          const postAction = filteredPoints
            .slice(i + 1)
            .reverse()
            .find(
              (cand) =>
                cand.eventKind === 'debloat' ||
                cand.eventKind === 'disable' ||
                cand.eventKind === 'restore' ||
                cand.eventKind === 'tweak'
            );
          afterPoint = postAction ?? filteredPoints[filteredPoints.length - 1];
          isActionPair = true;
        }
        break;
      }
    }

    if (!beforePoint && filteredPoints.length >= 2) {
      beforePoint = filteredPoints[0];
      afterPoint = filteredPoints[filteredPoints.length - 1];
    }

    const beforeSocC = beforePoint?.socTempC ?? null;
    const afterSocC = afterPoint?.socTempC ?? null;
    const socDropC =
      beforeSocC !== null && afterSocC !== null ? beforeSocC - afterSocC : null;
    const socDropPct =
      socDropC !== null && beforeSocC !== null && beforeSocC > 0
        ? (socDropC / beforeSocC) * 100
        : null;

    const beforeRamUsedMb = beforePoint?.memUsedMb ?? null;
    const afterRamUsedMb = afterPoint?.memUsedMb ?? null;
    const ramSavedMb =
      beforeRamUsedMb !== null && afterRamUsedMb !== null
        ? beforeRamUsedMb - afterRamUsedMb
        : null;
    const ramSavedPct =
      ramSavedMb !== null && beforeRamUsedMb !== null && beforeRamUsedMb > 0
        ? (ramSavedMb / beforeRamUsedMb) * 100
        : null;
    const ramCapacityShareDiffPct =
      beforePoint?.memUsedPct !== null &&
      beforePoint?.memUsedPct !== undefined &&
      afterPoint?.memUsedPct !== null &&
      afterPoint?.memUsedPct !== undefined
        ? beforePoint.memUsedPct - afterPoint.memUsedPct
        : null;

    return {
      latest,
      ramUsedDeltaMb,
      peakSocTempC,
      totalPackagesAffected,
      spanLabel: formatSpanDuration(spanMs),
      comparison: {
        isActionPair,
        beforePoint,
        afterPoint,
        beforeSocC,
        afterSocC,
        socDropC,
        socDropPct,
        beforeRamUsedMb,
        afterRamUsedMb,
        ramSavedMb,
        ramSavedPct,
        ramCapacityShareDiffPct,
      },
    };
  }, [filteredPoints]);

  const isSocPulseActive = isThermalPulseTriggered(
    pulseSettings,
    summary.latest?.socTempC ?? null,
    summary.latest?.batteryTempC ?? null
  );
  const pulseClassName = isSocPulseActive
    ? getThermalPulseClassName(pulseSettings.pulseSpeed)
    : '';

  const lastDebloatAlertKeyRef = useRef<string | null>(null);
  const lastDebloatAlertAtMsRef = useRef<number>(0);
  const wasDebloatAboveRef = useRef(false);

  useEffect(() => {
    if (!isAutoPolling || pulseSettings.alertChannel === 'off') return;
    const latest = summary.latest;
    if (!latest) return;

    const evalResult = evaluateThermalAlertTrigger(
      pulseSettings,
      latest.socTempC,
      latest.batteryTempC
    );
    if (evalResult.maxTempC === null) return;

    const sampleKey = `${latest.id}-${pulseSettings.thresholdC}-${pulseSettings.sensorTarget}`;
    if (lastDebloatAlertKeyRef.current === sampleKey) return;
    lastDebloatAlertKeyRef.current = sampleKey;

    if (
      !evalResult.triggered &&
      evalResult.maxTempC < pulseSettings.thresholdC - 0.5
    ) {
      wasDebloatAboveRef.current = false;
      return;
    }

    if (evalResult.triggered) {
      const nowMs = Date.now();
      const cooldownMs = pulseSettings.cooldownSec * 1000;
      const crossedFreshly = !wasDebloatAboveRef.current;
      const cooldownElapsed =
        nowMs - lastDebloatAlertAtMsRef.current >= cooldownMs;
      if (
        (crossedFreshly || cooldownElapsed) &&
        tryAcquireGlobalThermalAlertLock(cooldownMs)
      ) {
        wasDebloatAboveRef.current = true;
        lastDebloatAlertAtMsRef.current = nowMs;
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
        }
      }
    }
  }, [isAutoPolling, summary.latest, pulseSettings]);

  const handleExportCsv = () => {
    if (filteredPoints.length === 0) return;
    const header = [
      'Waktu',
      'RAM Terpakai (MB)',
      'RAM Tersedia (MB)',
      'Total RAM (MB)',
      'RAM Terpakai (%)',
      'Suhu SoC (C)',
      'Suhu Baterai (C)',
      'CPU Big (MHz)',
      'Aksi Sesi Debloat',
      'Jumlah Paket',
    ]
      .map(escapeCsvCell)
      .join(',');

    const rows = filteredPoints.map((pt) =>
      [
        pt.timestamp,
        pt.memUsedMb ?? '',
        pt.memAvailableMb ?? '',
        pt.memTotalMb ?? '',
        pt.memUsedPct !== null ? pt.memUsedPct.toFixed(1) : '',
        pt.socTempC !== null ? pt.socTempC.toFixed(1) : '',
        pt.batteryTempC !== null ? pt.batteryTempC.toFixed(1) : '',
        pt.cpuBigMhz ?? '',
        pt.eventLabel ?? '',
        pt.packagesAffected ?? '',
      ]
        .map((v) => escapeCsvCell(String(v)))
        .join(',')
    );

    downloadTextFile(
      `poco-m4-pro-debloat-ram-soc-${Date.now()}.csv`,
      [header, ...rows].join('\n')
    );
  };

  const ramUnitLabel =
    ramMode === 'usedPct' ? '%' : ' MB';

  return (
    <MotionConfig reducedMotion="user">
      <div className="border border-slate-800 bg-[#0D1018] rounded-xl p-5 space-y-4">
      <div className="flex flex-col lg:flex-row lg:items-start lg:justify-between gap-3 pb-3 border-b border-slate-800/80">
        <div>
          <div className="flex flex-wrap items-center gap-x-2 text-xs text-slate-400">
            <span className="inline-flex items-center gap-1.5 font-medium text-sky-300">
              <MemoryStick className="w-3.5 h-3.5" />
              <span>Histori RAM &amp; Suhu SoC Selama Sesi Debloat</span>
            </span>
            <span aria-hidden="true">·</span>
            <TelemetryStatBadge
              accent={isAutoPolling && isUsbConnected ? 'emerald' : 'sky'}
              pulse={filteredPoints.length > 0 || (isAutoPolling && isUsbConnected)}
              pulseSpeed={isAutoPolling && isUsbConnected ? 'fast' : 'normal'}
              className="font-mono"
            >
              <NumberTicker value={filteredPoints.length} />
              <span>titik ({summary.spanLabel})</span>
            </TelemetryStatBadge>
            {summary.latest?.memUsedPct !== null &&
              summary.latest?.memUsedPct !== undefined && (
                <TelemetryStatBadge
                  accent={summary.latest.memUsedPct >= 85 ? 'red' : 'sky'}
                  pulse={isAutoPolling && isUsbConnected}
                  pulseSpeed={summary.latest.memUsedPct >= 85 ? 'fast' : 'normal'}
                  entranceDelay={0.05}
                  className="font-mono"
                >
                  <span>RAM</span>
                  <NumberTicker
                    value={summary.latest.memUsedPct}
                    decimals={1}
                    suffix="%"
                  />
                </TelemetryStatBadge>
              )}
            {summary.latest?.socTempC !== null &&
              summary.latest?.socTempC !== undefined && (
                <TelemetryStatBadge
                  accent={isSocPulseActive ? 'red' : 'amber'}
                  pulse={Boolean(summary.latest.socTempC) || isSocPulseActive}
                  pulseSpeed={isSocPulseActive ? 'fast' : 'normal'}
                  entranceDelay={0.1}
                  className="font-mono"
                >
                  <span>SoC</span>
                  <NumberTicker
                    value={summary.latest.socTempC}
                    decimals={1}
                    locale={undefined}
                    suffix="°C"
                  />
                </TelemetryStatBadge>
              )}
          </div>
          <h2 className="text-base font-semibold text-slate-100 mt-1">
            Grafik Interaktif Penggunaan RAM &amp; Temperatur SoC MediaTek
          </h2>
          <p className="text-xs text-slate-400 mt-1 max-w-3xl leading-relaxed">
            Membandingkan pemakaian RAM (<code className="font-mono text-slate-300">/proc/meminfo</code>) dan suhu SoC secara otomatis sebelum serta sesudah proses debloat/optimasi paket, lengkap dengan penanda waktu aksi di grafik.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {!isUsbConnected ? (
            <button
              type="button"
              onClick={onConnectUsb}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg bg-amber-400 text-slate-950 hover:bg-amber-300 transition-colors cursor-pointer whitespace-nowrap"
            >
              <Usb className="w-3.5 h-3.5" />
              <span>Hubungkan USB</span>
            </button>
          ) : (
            <>
              <button
                type="button"
                onClick={() => setIsAutoPolling((v) => !v)}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg transition-colors cursor-pointer whitespace-nowrap ${
                  isAutoPolling
                    ? 'bg-emerald-500 text-slate-950 hover:bg-emerald-400'
                    : 'bg-amber-400 text-slate-950 hover:bg-amber-300'
                }`}
              >
                {isAutoPolling ? (
                  <>
                    <Pause className="w-3.5 h-3.5" />
                    <span>Jeda Live ({formatIntervalShort(pollIntervalMs)})</span>
                  </>
                ) : (
                  <>
                    <Play className="w-3.5 h-3.5" />
                    <span>
                      Pantau Live RAM &amp; SoC ({formatIntervalShort(pollIntervalMs)})
                    </span>
                  </>
                )}
              </button>
              <button
                type="button"
                disabled={isExecuting}
                onClick={() => void onSampleTelemetry(false)}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-slate-700 bg-[#0B0E15] text-slate-200 hover:border-amber-400/70 transition-colors cursor-pointer disabled:opacity-45 whitespace-nowrap"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Ukur Sekarang</span>
              </button>
            </>
          )}

          {filteredPoints.length > 0 && (
            <>
              <button
                type="button"
                onClick={handleExportCsv}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-slate-700 bg-[#0B0E15] text-slate-200 hover:border-slate-500 transition-colors cursor-pointer whitespace-nowrap"
              >
                <Download className="w-3.5 h-3.5" />
                <span>CSV</span>
              </button>
              <button
                type="button"
                onClick={onResetTelemetryHistory}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-slate-700 bg-[#0B0E15] text-slate-300 hover:border-red-400/60 hover:text-red-300 transition-colors cursor-pointer whitespace-nowrap"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Reset</span>
              </button>
            </>
          )}
        </div>
      </div>

      {/* 4 Precision KPI Summary Cards */}
      <motion.div
        variants={KPI_GRID_VARIANTS}
        initial="hidden"
        animate="visible"
        className="grid grid-cols-2 lg:grid-cols-4 gap-3"
      >
        <motion.div
          variants={KPI_CARD_VARIANTS}
          whileHover={{
            y: -3,
            scale: 1.014,
            transition: { type: 'spring', stiffness: 420, damping: 25 },
          }}
          whileTap={{ scale: 0.992, transition: { duration: 0.1 } }}
          className="group relative overflow-hidden rounded-lg border border-slate-800 bg-[#0B0E15] p-3.5 space-y-1 transition-[border-color,box-shadow,background-color] duration-250 ease-out hover:border-sky-400/65 hover:bg-[#0E131D] hover:shadow-[0_0_24px_-4px_rgba(56,189,248,0.28)]"
        >
          <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_top_right,rgba(56,189,248,0.12),transparent_65%)] opacity-0 group-hover:opacity-100 transition-opacity duration-300" />
          <div className="pointer-events-none absolute inset-x-3 top-0 h-[1.5px] bg-gradient-to-r from-transparent via-sky-400/90 to-transparent opacity-0 scale-x-0 group-hover:opacity-100 group-hover:scale-x-100 transition-all duration-300 ease-out" />
          <div className="pointer-events-none absolute inset-x-6 bottom-0 h-[1px] bg-gradient-to-r from-transparent via-sky-400/45 to-transparent opacity-0 scale-x-0 group-hover:opacity-100 group-hover:scale-x-100 transition-all duration-300 ease-out" />
          <div className="relative z-10 flex items-center justify-between text-[11px] text-slate-400">
            <span className="inline-flex items-center gap-1.5">
              <PulsingIndicatorDot
                accent="sky"
                pulse={Boolean(summary.latest?.memUsedMb) || (isAutoPolling && isUsbConnected)}
                speed={isAutoPolling && isUsbConnected ? 'fast' : 'slow'}
              />
              <span>RAM Terpakai Saat Ini</span>
            </span>
            <MemoryStick className="w-3.5 h-3.5 text-sky-400 transition-transform duration-200 ease-out group-hover:scale-110 group-hover:-rotate-3" />
          </div>
          <div className="relative z-10 text-xl font-display font-bold font-mono tabular-nums text-sky-300 transition-colors duration-200 group-hover:text-sky-200">
            <NumberTicker
              value={summary.latest?.memUsedMb}
              decimals={0}
              suffix=" MB"
              fallback="-"
              highlightOnChange
            />
          </div>
          <div className="relative z-10 text-[11px] font-mono tabular-nums text-slate-400">
            {summary.latest?.memTotalMb ? (
              <span className="inline-flex flex-wrap items-center gap-1">
                <span>Dari</span>
                <NumberTicker value={summary.latest.memTotalMb} decimals={0} />
                <span>MB (</span>
                <NumberTicker
                  value={summary.latest.memUsedPct}
                  decimals={1}
                  suffix="%"
                  fallback="-"
                />
                <span>)</span>
              </span>
            ) : (
              'Belum ada bacaan RAM'
            )}
          </div>
        </motion.div>

        <motion.div
          variants={KPI_CARD_VARIANTS}
          whileHover={{
            y: -3,
            scale: 1.014,
            transition: { type: 'spring', stiffness: 420, damping: 25 },
          }}
          whileTap={{ scale: 0.992, transition: { duration: 0.1 } }}
          className="group relative overflow-hidden rounded-lg border border-slate-800 bg-[#0B0E15] p-3.5 space-y-1 transition-[border-color,box-shadow,background-color] duration-250 ease-out hover:border-emerald-400/65 hover:bg-[#0E131D] hover:shadow-[0_0_24px_-4px_rgba(16,185,129,0.28)]"
        >
          <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_top_right,rgba(16,185,129,0.12),transparent_65%)] opacity-0 group-hover:opacity-100 transition-opacity duration-300" />
          <div className="pointer-events-none absolute inset-x-3 top-0 h-[1.5px] bg-gradient-to-r from-transparent via-emerald-400/90 to-transparent opacity-0 scale-x-0 group-hover:opacity-100 group-hover:scale-x-100 transition-all duration-300 ease-out" />
          <div className="pointer-events-none absolute inset-x-6 bottom-0 h-[1px] bg-gradient-to-r from-transparent via-emerald-400/45 to-transparent opacity-0 scale-x-0 group-hover:opacity-100 group-hover:scale-x-100 transition-all duration-300 ease-out" />
          <div className="relative z-10 flex items-center justify-between text-[11px] text-slate-400">
            <span className="inline-flex items-center gap-1.5">
              <PulsingIndicatorDot
                accent={
                  summary.ramUsedDeltaMb !== null && summary.ramUsedDeltaMb > 0
                    ? 'amber'
                    : 'emerald'
                }
                pulse={summary.ramUsedDeltaMb !== null}
                speed="slow"
              />
              <span>Selisih RAM Sesi Debloat</span>
            </span>
            <Activity className="w-3.5 h-3.5 text-emerald-400 transition-transform duration-200 ease-out group-hover:scale-110 group-hover:-rotate-3" />
          </div>
          <div
            className={`relative z-10 text-xl font-display font-bold font-mono tabular-nums ${
              summary.ramUsedDeltaMb === null
                ? 'text-slate-200'
                : summary.ramUsedDeltaMb <= 0
                ? 'text-emerald-400'
                : 'text-amber-300'
            }`}
          >
            <NumberTicker
              value={summary.ramUsedDeltaMb}
              decimals={0}
              signed
              suffix=" MB"
              fallback="-"
              highlightOnChange
            />
          </div>
          <div className="relative z-10 text-[11px] text-slate-400">
            <CounterTransitionBadge
              transitionKey={
                summary.ramUsedDeltaMb === null
                  ? 'none'
                  : summary.ramUsedDeltaMb < 0
                  ? 'saved'
                  : summary.ramUsedDeltaMb === 0
                  ? 'stable'
                  : 'increased'
              }
              entranceDelay={0.06}
              dotAccent={
                summary.ramUsedDeltaMb === null
                  ? 'slate'
                  : summary.ramUsedDeltaMb <= 0
                  ? 'emerald'
                  : 'amber'
              }
              pulseDot={summary.ramUsedDeltaMb !== null}
              dotSpeed={isAutoPolling && isUsbConnected ? 'fast' : 'normal'}
            >
              {summary.ramUsedDeltaMb === null ? (
                <span>Butuh min. 2 titik sampel</span>
              ) : summary.ramUsedDeltaMb < 0 ? (
                <span className="inline-flex items-center gap-1 text-emerald-300/90 font-mono tabular-nums">
                  <span>Hemat</span>
                  <NumberTicker
                    value={Math.abs(summary.ramUsedDeltaMb)}
                    decimals={0}
                    suffix=" MB"
                  />
                  <span className="font-sans">bebas</span>
                </span>
              ) : summary.ramUsedDeltaMb === 0 ? (
                <span>Pemakaian RAM stabil</span>
              ) : (
                <span>Beban RAM bertambah</span>
              )}
            </CounterTransitionBadge>
          </div>
        </motion.div>

        <motion.div
          variants={KPI_CARD_VARIANTS}
          whileHover={{
            y: -3,
            scale: 1.014,
            transition: { type: 'spring', stiffness: 420, damping: 25 },
          }}
          whileTap={{ scale: 0.992, transition: { duration: 0.1 } }}
          className={`group relative overflow-hidden rounded-lg border bg-[#0B0E15] p-3.5 space-y-1 transition-[border-color,box-shadow,background-color] duration-250 ease-out ${
            isSocPulseActive
              ? `border-red-500/75 bg-red-500/[0.06] hover:border-red-400 hover:shadow-[0_0_26px_-4px_rgba(248,113,113,0.34)] ${pulseClassName}`
              : 'border-slate-800 hover:border-amber-400/65 hover:bg-[#0E131D] hover:shadow-[0_0_24px_-4px_rgba(245,158,11,0.28)]'
          }`}
        >
          <div
            className={`pointer-events-none absolute inset-0 opacity-0 group-hover:opacity-100 transition-opacity duration-300 ${
              isSocPulseActive
                ? 'bg-[radial-gradient(ellipse_at_top_right,rgba(248,113,113,0.14),transparent_65%)]'
                : 'bg-[radial-gradient(ellipse_at_top_right,rgba(245,158,11,0.12),transparent_65%)]'
            }`}
          />
          <div
            className={`pointer-events-none absolute inset-x-3 top-0 h-[1.5px] bg-gradient-to-r from-transparent ${
              isSocPulseActive ? 'via-red-400/90' : 'via-amber-400/90'
            } to-transparent opacity-0 scale-x-0 group-hover:opacity-100 group-hover:scale-x-100 transition-all duration-300 ease-out`}
          />
          <div
            className={`pointer-events-none absolute inset-x-6 bottom-0 h-[1px] bg-gradient-to-r from-transparent ${
              isSocPulseActive ? 'via-red-400/45' : 'via-amber-400/45'
            } to-transparent opacity-0 scale-x-0 group-hover:opacity-100 group-hover:scale-x-100 transition-all duration-300 ease-out`}
          />
          <div className="relative z-10 flex items-center justify-between text-[11px] text-slate-400">
            <span className="inline-flex items-center gap-1.5">
              <PulsingIndicatorDot
                accent={isSocPulseActive ? 'red' : 'amber'}
                pulse={Boolean(summary.latest?.socTempC) || isSocPulseActive}
                speed={isSocPulseActive ? 'fast' : 'normal'}
              />
              <span className={isSocPulseActive ? 'text-red-300 font-medium' : ''}>
                Suhu CPU / SoC
              </span>
            </span>
            <Thermometer
              className={`w-3.5 h-3.5 transition-transform duration-200 ease-out group-hover:scale-110 group-hover:-rotate-3 ${
                isSocPulseActive ? 'text-red-400' : 'text-amber-400'
              }`}
            />
          </div>
          <div
            className={`relative z-10 text-xl font-display font-bold font-mono tabular-nums ${
              isSocPulseActive ? 'text-red-400' : 'text-amber-300'
            }`}
          >
            <NumberTicker
              value={summary.latest?.socTempC}
              decimals={1}
              locale={undefined}
              suffix=" °C"
              fallback="-"
              highlightOnChange
            />
          </div>
          <div className="relative z-10 text-[11px] font-mono tabular-nums text-slate-400 flex flex-wrap items-center gap-x-1">
            <span>Puncak:</span>
            <NumberTicker
              value={summary.peakSocTempC}
              decimals={1}
              locale={undefined}
              suffix=" °C"
              fallback="-"
            />
            <span aria-hidden="true">·</span>
            <span>Batas:</span>
            <NumberTicker
              value={pulseSettings.thresholdC}
              decimals={1}
              locale={undefined}
              suffix="°C"
            />
          </div>
        </motion.div>

        <motion.div
          variants={KPI_CARD_VARIANTS}
          whileHover={{
            y: -3,
            scale: 1.014,
            transition: { type: 'spring', stiffness: 420, damping: 25 },
          }}
          whileTap={{ scale: 0.992, transition: { duration: 0.1 } }}
          className="group relative overflow-hidden rounded-lg border border-slate-800 bg-[#0B0E15] p-3.5 space-y-1 transition-[border-color,box-shadow,background-color] duration-250 ease-out hover:border-amber-400/55 hover:bg-[#0E131D] hover:shadow-[0_0_24px_-4px_rgba(245,158,11,0.24)]"
        >
          <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_top_right,rgba(245,158,11,0.11),transparent_65%)] opacity-0 group-hover:opacity-100 transition-opacity duration-300" />
          <div className="pointer-events-none absolute inset-x-3 top-0 h-[1.5px] bg-gradient-to-r from-transparent via-amber-400/85 to-transparent opacity-0 scale-x-0 group-hover:opacity-100 group-hover:scale-x-100 transition-all duration-300 ease-out" />
          <div className="pointer-events-none absolute inset-x-6 bottom-0 h-[1px] bg-gradient-to-r from-transparent via-amber-400/40 to-transparent opacity-0 scale-x-0 group-hover:opacity-100 group-hover:scale-x-100 transition-all duration-300 ease-out" />
          <div className="relative z-10 flex items-center justify-between text-[11px] text-slate-400">
            <span className="inline-flex items-center gap-1.5">
              <PulsingIndicatorDot
                accent="amber"
                pulse={summary.totalPackagesAffected > 0 || eventMarkers.length > 0}
                speed="slow"
              />
              <span>Aksi Debloat Sesi</span>
            </span>
            <Cpu className="w-3.5 h-3.5 text-amber-400 transition-transform duration-200 ease-out group-hover:scale-110 group-hover:-rotate-3" />
          </div>
          <div className="relative z-10 text-xl font-display font-bold font-mono tabular-nums text-slate-100 transition-colors duration-200 group-hover:text-white flex items-baseline gap-1.5">
            <NumberTicker
              value={
                summary.totalPackagesAffected > 0
                  ? summary.totalPackagesAffected
                  : eventMarkers.length
              }
              decimals={0}
              highlightOnChange
            />
            <CounterTransitionBadge
              transitionKey={
                summary.totalPackagesAffected > 0 ? 'paket' : 'titik'
              }
              className="text-base font-semibold text-slate-300"
            >
              <span>
                {summary.totalPackagesAffected > 0 ? 'Paket' : 'Titik'}
              </span>
            </CounterTransitionBadge>
          </div>
          <div className="relative z-10 text-[11px] font-mono tabular-nums text-slate-400">
            {summary.latest?.cpuBigMhz ? (
              <span className="inline-flex items-center gap-1">
                <span>CPU Big:</span>
                <NumberTicker
                  value={summary.latest.cpuBigMhz}
                  decimals={0}
                  locale={undefined}
                  suffix=" MHz"
                />
              </span>
            ) : (
              'Menunggu aksi atau sampel'
            )}
          </div>
        </motion.div>
      </motion.div>

      {/* Mode, Series Toggles, Polling Interval & Window Filter */}
      <div className="flex flex-col gap-2.5">
        <div className="flex flex-col xl:flex-row xl:items-center xl:justify-between gap-2.5">
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex flex-wrap gap-1 p-1 rounded-lg bg-[#0B0E15] border border-slate-800">
              {(
                [
                  { id: 'usedMb', label: 'RAM Terpakai (MB)' },
                  { id: 'availMb', label: 'RAM Tersedia (MB)' },
                  { id: 'usedPct', label: 'Persentase (%)' },
                ] as const
              ).map((opt) => {
                const active = ramMode === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setRamMode(opt.id)}
                    className={`relative px-2.5 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                      active
                        ? 'text-slate-950'
                        : 'text-slate-400 hover:text-slate-100'
                    }`}
                  >
                    {active && (
                      <motion.span
                        layoutId="debloat-ram-mode-pill"
                        transition={{
                          type: 'spring',
                          stiffness: 500,
                          damping: 35,
                          mass: 0.7,
                        }}
                        className="absolute inset-0 rounded-md bg-amber-400"
                      />
                    )}
                    <span className="relative z-10">{opt.label}</span>
                  </button>
                );
              })}
            </div>

            <div className="inline-flex flex-wrap items-center gap-1.5 text-[11px]">
              <button
                type="button"
                onClick={() => setShowRamSeries((v) => !v)}
                className={`px-2.5 py-1.5 rounded-md border font-medium transition-colors cursor-pointer whitespace-nowrap ${
                  showRamSeries
                    ? 'border-sky-400/60 bg-sky-400/12 text-sky-300'
                    : 'border-slate-800 bg-[#0B0E15] text-slate-500'
                }`}
              >
                Kurva RAM
              </button>
              <button
                type="button"
                onClick={() => setShowSocSeries((v) => !v)}
                className={`px-2.5 py-1.5 rounded-md border font-medium transition-colors cursor-pointer whitespace-nowrap ${
                  showSocSeries
                    ? 'border-amber-400/60 bg-amber-400/12 text-amber-300'
                    : 'border-slate-800 bg-[#0B0E15] text-slate-500'
                }`}
              >
                Suhu SoC
              </button>
              <button
                type="button"
                onClick={() => setShowBatterySeries((v) => !v)}
                className={`px-2.5 py-1.5 rounded-md border font-medium transition-colors cursor-pointer whitespace-nowrap ${
                  showBatterySeries
                    ? 'border-emerald-400/60 bg-emerald-400/12 text-emerald-300'
                    : 'border-slate-800 bg-[#0B0E15] text-slate-500'
                }`}
              >
                Suhu Baterai
              </button>
              <button
                type="button"
                onClick={() => setShowEventMarkers((v) => !v)}
                className={`px-2.5 py-1.5 rounded-md border font-medium transition-colors cursor-pointer whitespace-nowrap ${
                  showEventMarkers
                    ? 'border-rose-400/60 bg-rose-400/12 text-rose-300'
                    : 'border-slate-800 bg-[#0B0E15] text-slate-500'
                }`}
              >
                <span className="inline-flex items-center gap-1">
                  <span>Penanda Debloat (</span>
                  <NumberTicker value={eventMarkers.length} decimals={0} />
                  <span>)</span>
                </span>
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 self-start xl:self-auto">
            <PollingIntervalSelector
              intervalMs={pollIntervalMs}
              onChangeIntervalMs={handleChangePollIntervalMs}
              presetsMs={[1000, 2000, 3000, 5000, 10000]}
              minMs={500}
              maxMs={30000}
              isLive={isAutoPolling && isUsbConnected}
              accent="sky"
              label="Polling"
              samplePulseKey={summary.latest?.id}
            />

            <div className="inline-flex items-center gap-1 p-1 rounded-lg bg-[#0B0E15] border border-slate-800">
              <Clock className="w-3.5 h-3.5 text-slate-400 ml-1.5 mr-1" />
              {(['5m', '15m', '30m', 'all'] as const).map((win) => {
                const active = windowFilter === win;
                return (
                  <button
                    key={win}
                    type="button"
                    onClick={() => setWindowFilter(win)}
                    className={`relative px-2 py-1 text-[11px] font-mono rounded transition-colors cursor-pointer ${
                      active
                        ? 'text-slate-950 font-semibold'
                        : 'text-slate-400 hover:text-slate-100'
                    }`}
                  >
                    {active && (
                      <motion.span
                        layoutId="debloat-ram-window-pill"
                        transition={{
                          type: 'spring',
                          stiffness: 500,
                          damping: 35,
                          mass: 0.7,
                        }}
                        className="absolute inset-0 rounded bg-slate-200"
                      />
                    )}
                    <span className="relative z-10">
                      {win === 'all' ? 'Semua' : win}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>

      {/* Before-vs-After Debloat Percentage Summary Cards Above Recharts Graph */}
      {(() => {
        const cmp = summary.comparison;
        const hasSocPair = cmp.socDropPct !== null && cmp.socDropC !== null;
        const socCooled = hasSocPair && (cmp.socDropC ?? 0) > 0.05;
        const socWarmed = hasSocPair && (cmp.socDropC ?? 0) < -0.05;

        const hasRamPair =
          cmp.ramSavedPct !== null && cmp.ramSavedMb !== null;
        const ramSaved = hasRamPair && (cmp.ramSavedMb ?? 0) > 0;
        const ramIncreased = hasRamPair && (cmp.ramSavedMb ?? 0) < 0;

        const pairCaption = cmp.beforePoint && cmp.afterPoint
          ? cmp.isActionPair
            ? `${cmp.beforePoint.eventLabel || 'Sebelum'} (${cmp.beforePoint.timestamp}) → ${cmp.afterPoint.eventLabel || 'Sesudah'} (${cmp.afterPoint.timestamp})`
            : `Sampel awal (${cmp.beforePoint.timestamp}) → terbaru (${cmp.afterPoint.timestamp})`
          : 'Menunggu minimal 2 titik data sebelum & sesudah debloat';

        return (
          <motion.div
            variants={KPI_GRID_VARIANTS}
            initial="hidden"
            animate="visible"
            className="grid grid-cols-1 md:grid-cols-2 gap-3"
          >
            {/* SoC Temperature Reduction % Card */}
            <motion.div
              variants={KPI_CARD_VARIANTS}
              whileHover={{
                y: -3,
                scale: 1.01,
                transition: { type: 'spring', stiffness: 420, damping: 25 },
              }}
              whileTap={{ scale: 0.994, transition: { duration: 0.1 } }}
              className="group relative overflow-hidden rounded-xl border border-slate-800 bg-[#0B0E15] p-4 flex flex-col justify-between gap-2.5 transition-[border-color,box-shadow,background-color] duration-250 ease-out hover:border-amber-400/60 hover:bg-[#0E131D] hover:shadow-[0_0_26px_-4px_rgba(245,158,11,0.26)]"
            >
              <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_top_right,rgba(245,158,11,0.11),transparent_65%)] opacity-0 group-hover:opacity-100 transition-opacity duration-300" />
              <div className="pointer-events-none absolute inset-x-4 top-0 h-[1.5px] bg-gradient-to-r from-transparent via-amber-400/90 to-transparent opacity-0 scale-x-0 group-hover:opacity-100 group-hover:scale-x-100 transition-all duration-300 ease-out" />
              <div className="pointer-events-none absolute inset-x-8 bottom-0 h-[1px] bg-gradient-to-r from-transparent via-amber-400/45 to-transparent opacity-0 scale-x-0 group-hover:opacity-100 group-hover:scale-x-100 transition-all duration-300 ease-out" />
              <div className="relative z-10 flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 text-xs font-medium text-slate-300">
                    <Thermometer className="w-3.5 h-3.5 text-amber-400 shrink-0 transition-transform duration-200 ease-out group-hover:scale-110 group-hover:-rotate-3" />
                    <span>Selisih Penurunan Suhu SoC (Sebelum vs Sesudah)</span>
                  </div>
                  <p className="text-[11px] font-mono text-slate-400 mt-0.5 truncate">
                    {pairCaption}
                  </p>
                </div>
                <CounterTransitionBadge
                  transitionKey={
                    !hasSocPair
                      ? 'soc-unmeasured'
                      : socCooled
                      ? 'soc-cooled'
                      : socWarmed
                      ? 'soc-warmed'
                      : 'soc-stable'
                  }
                  entranceDelay={0.06}
                  dotAccent={
                    !hasSocPair
                      ? 'slate'
                      : socCooled
                      ? 'emerald'
                      : socWarmed
                      ? 'amber'
                      : 'slate'
                  }
                  pulseDot={hasSocPair}
                  dotSpeed={socWarmed ? 'fast' : 'normal'}
                  className={`text-xs font-medium shrink-0 px-2 py-0.5 rounded-md border ${
                    !hasSocPair
                      ? 'text-slate-400 border-slate-800 bg-slate-900/60'
                      : socCooled
                      ? 'text-emerald-300 border-emerald-500/35 bg-emerald-500/10'
                      : socWarmed
                      ? 'text-amber-300 border-amber-500/35 bg-amber-500/10'
                      : 'text-slate-300 border-slate-700 bg-slate-800/60'
                  }`}
                >
                  {socCooled ? (
                    <>
                      <TrendingDown className="w-3.5 h-3.5" />
                      <span>Lebih Dingin</span>
                    </>
                  ) : socWarmed ? (
                    <>
                      <TrendingUp className="w-3.5 h-3.5" />
                      <span>Lebih Hangat</span>
                    </>
                  ) : (
                    <>
                      <Minus className="w-3.5 h-3.5" />
                      <span>{hasSocPair ? 'Stabil' : 'Belum Diukur'}</span>
                    </>
                  )}
                </CounterTransitionBadge>
              </div>

              <div className="flex flex-wrap items-baseline justify-between gap-2 pt-1 border-t border-slate-800/80">
                <div className="flex items-baseline gap-2">
                  <span
                    className={`text-2xl font-display font-bold font-mono tabular-nums ${
                      !hasSocPair
                        ? 'text-slate-300'
                        : socCooled
                        ? 'text-emerald-400'
                        : socWarmed
                        ? 'text-amber-300'
                        : 'text-slate-100'
                    }`}
                  >
                    {hasSocPair ? (
                      <NumberTicker
                        value={
                          socCooled
                            ? -Math.abs(cmp.socDropPct ?? 0)
                            : socWarmed
                            ? Math.abs(cmp.socDropPct ?? 0)
                            : 0
                        }
                        decimals={1}
                        signed={socCooled || socWarmed}
                        locale={undefined}
                        suffix="%"
                        highlightOnChange
                      />
                    ) : (
                      '-'
                    )}
                  </span>
                  {hasSocPair && (
                    <span className="text-xs font-mono tabular-nums text-slate-400 inline-flex items-baseline">
                      <span>(</span>
                      <NumberTicker
                        value={-(cmp.socDropC ?? 0)}
                        decimals={1}
                        signed
                        locale={undefined}
                        suffix=" °C"
                      />
                      <span>)</span>
                    </span>
                  )}
                </div>

                <div className="text-xs font-mono tabular-nums text-slate-300">
                  {cmp.beforeSocC !== null && cmp.afterSocC !== null ? (
                    <span className="inline-flex items-center gap-1">
                      <NumberTicker
                        value={cmp.beforeSocC}
                        decimals={1}
                        locale={undefined}
                        suffix="°C"
                      />
                      <span aria-hidden="true">→</span>
                      <NumberTicker
                        value={cmp.afterSocC}
                        decimals={1}
                        locale={undefined}
                        suffix="°C"
                      />
                    </span>
                  ) : (
                    'Sensor SoC: -'
                  )}
                </div>
              </div>
            </motion.div>

            {/* RAM Savings % Card */}
            <motion.div
              variants={KPI_CARD_VARIANTS}
              whileHover={{
                y: -3,
                scale: 1.01,
                transition: { type: 'spring', stiffness: 420, damping: 25 },
              }}
              whileTap={{ scale: 0.994, transition: { duration: 0.1 } }}
              className="group relative overflow-hidden rounded-xl border border-slate-800 bg-[#0B0E15] p-4 flex flex-col justify-between gap-2.5 transition-[border-color,box-shadow,background-color] duration-250 ease-out hover:border-sky-400/60 hover:bg-[#0E131D] hover:shadow-[0_0_26px_-4px_rgba(56,189,248,0.26)]"
            >
              <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_top_right,rgba(56,189,248,0.11),transparent_65%)] opacity-0 group-hover:opacity-100 transition-opacity duration-300" />
              <div className="pointer-events-none absolute inset-x-4 top-0 h-[1.5px] bg-gradient-to-r from-transparent via-sky-400/90 to-transparent opacity-0 scale-x-0 group-hover:opacity-100 group-hover:scale-x-100 transition-all duration-300 ease-out" />
              <div className="pointer-events-none absolute inset-x-8 bottom-0 h-[1px] bg-gradient-to-r from-transparent via-sky-400/45 to-transparent opacity-0 scale-x-0 group-hover:opacity-100 group-hover:scale-x-100 transition-all duration-300 ease-out" />
              <div className="relative z-10 flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 text-xs font-medium text-slate-300">
                    <MemoryStick className="w-3.5 h-3.5 text-sky-400 shrink-0 transition-transform duration-200 ease-out group-hover:scale-110 group-hover:-rotate-3" />
                    <span>Penghematan RAM (Sebelum vs Sesudah)</span>
                  </div>
                  <p className="text-[11px] font-mono text-slate-400 mt-0.5 truncate">
                    {pairCaption}
                  </p>
                </div>
                <CounterTransitionBadge
                  transitionKey={
                    !hasRamPair
                      ? 'ram-unmeasured'
                      : ramSaved
                      ? 'ram-saved'
                      : ramIncreased
                      ? 'ram-increased'
                      : 'ram-stable'
                  }
                  entranceDelay={0.1}
                  dotAccent={
                    !hasRamPair
                      ? 'slate'
                      : ramSaved
                      ? 'emerald'
                      : ramIncreased
                      ? 'amber'
                      : 'sky'
                  }
                  pulseDot={hasRamPair}
                  dotSpeed={isAutoPolling && isUsbConnected ? 'fast' : 'normal'}
                  className={`text-xs font-medium shrink-0 px-2 py-0.5 rounded-md border ${
                    !hasRamPair
                      ? 'text-slate-400 border-slate-800 bg-slate-900/60'
                      : ramSaved
                      ? 'text-emerald-300 border-emerald-500/35 bg-emerald-500/10'
                      : ramIncreased
                      ? 'text-amber-300 border-amber-500/35 bg-amber-500/10'
                      : 'text-slate-300 border-slate-700 bg-slate-800/60'
                  }`}
                >
                  {ramSaved ? (
                    <>
                      <TrendingDown className="w-3.5 h-3.5" />
                      <span>Hemat RAM</span>
                    </>
                  ) : ramIncreased ? (
                    <>
                      <TrendingUp className="w-3.5 h-3.5" />
                      <span>RAM Naik</span>
                    </>
                  ) : (
                    <>
                      <Minus className="w-3.5 h-3.5" />
                      <span>{hasRamPair ? 'Stabil' : 'Belum Diukur'}</span>
                    </>
                  )}
                </CounterTransitionBadge>
              </div>

              <div className="flex flex-wrap items-baseline justify-between gap-2 pt-1 border-t border-slate-800/80">
                <div className="flex items-baseline gap-2">
                  <span
                    className={`text-2xl font-display font-bold font-mono tabular-nums ${
                      !hasRamPair
                        ? 'text-slate-300'
                        : ramSaved
                        ? 'text-emerald-400'
                        : ramIncreased
                        ? 'text-amber-300'
                        : 'text-slate-100'
                    }`}
                  >
                    {hasRamPair ? (
                      <NumberTicker
                        value={Math.abs(cmp.ramSavedPct ?? 0)}
                        decimals={1}
                        prefix={ramIncreased ? '+' : ''}
                        locale={undefined}
                        suffix="%"
                        highlightOnChange
                      />
                    ) : (
                      '-'
                    )}
                  </span>
                  {hasRamPair && (
                    <span className="text-xs font-mono tabular-nums text-slate-400 inline-flex items-baseline flex-wrap gap-0.5">
                      <span>({ramSaved ? 'Hemat ' : ramIncreased ? '+' : ''}</span>
                      <NumberTicker
                        value={Math.abs(cmp.ramSavedMb ?? 0)}
                        decimals={0}
                        suffix=" MB"
                      />
                      {cmp.ramCapacityShareDiffPct !== null &&
                        Math.abs(cmp.ramCapacityShareDiffPct) >= 0.1 && (
                          <>
                            <span> · </span>
                            <NumberTicker
                              value={-cmp.ramCapacityShareDiffPct}
                              decimals={1}
                              signed
                              locale={undefined}
                              suffix=" pp"
                            />
                          </>
                        )}
                      <span>)</span>
                    </span>
                  )}
                </div>

                <div className="text-xs font-mono tabular-nums text-slate-300">
                  {cmp.beforeRamUsedMb !== null && cmp.afterRamUsedMb !== null ? (
                    <span className="inline-flex items-center gap-1">
                      <NumberTicker
                        value={cmp.beforeRamUsedMb}
                        decimals={0}
                        suffix=" MB"
                      />
                      <span aria-hidden="true">→</span>
                      <NumberTicker
                        value={cmp.afterRamUsedMb}
                        decimals={0}
                        suffix=" MB"
                      />
                    </span>
                  ) : (
                    'Meminfo: -'
                  )}
                </div>
              </div>
            </motion.div>
          </motion.div>
        );
      })()}

      {/* Main Interactive Recharts Dual-Axis Graph */}
      {chartData.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-800 bg-[#0B0E15] py-10 px-4 text-center space-y-2">
          <p className="text-xs text-slate-300">
            Belum ada histori penggunaan RAM dan suhu SoC pada sesi ini.
          </p>
          <p className="text-[11px] text-slate-500 max-w-lg mx-auto">
            Saat Anda menjalankan debloat paket lewat USB, titik pra-debloat &amp; pasca-debloat otomatis direkam ke grafik ini. Anda juga bisa klik <strong className="text-amber-300">Pantau Live RAM &amp; SoC</strong> untuk pemantauan berkelanjutan.
          </p>
        </div>
      ) : (
        <LayoutGroup id="debloat-ram-chart-group">
          <TelemetryChartViewportShell
            isLive={isAutoPolling && isUsbConnected}
            intervalMs={pollIntervalMs}
            samplePulseKey={summary.latest?.id}
            accent="sky"
            className="rounded-xl border border-slate-800 bg-[#0B0E15] p-3.5 space-y-3"
          >
            {/* Interactive Framer Motion Layout Inspector Strip on Data Point Hover */}
            <motion.div
              layout
              transition={{ layout: TELEMETRY_LAYOUT_SPRING }}
              className={`rounded-lg border px-3 py-2 text-[11px] transition-colors ${
                hoveredPoint
                  ? 'border-sky-400/50 bg-[#080B12]'
                  : 'border-slate-800/80 bg-[#07090E]/80'
              }`}
            >
              <AnimatePresence mode="popLayout" initial={false}>
                {hoveredPoint ? (
                  <motion.div
                    key="hover-inspector-active"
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
                    className="flex flex-wrap items-center justify-between gap-2"
                  >
                    <div className="flex flex-wrap items-center gap-2 font-mono tabular-nums">
                      <span className="inline-flex items-center gap-1.5 text-sky-300 font-semibold">
                        <span className="w-2 h-2 rounded-full bg-sky-400 animate-pulse" />
                        <span>
                          Sampel #{hoveredPoint.idx} · {hoveredPoint.time}
                        </span>
                      </span>
                      {hoveredPoint.eventLabel && (
                        <motion.span
                          layout
                          transition={TELEMETRY_LAYOUT_SPRING}
                          className="px-2 py-0.5 rounded bg-amber-400/15 border border-amber-400/40 text-amber-200 font-sans font-medium"
                        >
                          {hoveredPoint.eventLabel}
                        </motion.span>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-2.5 font-mono tabular-nums">
                      <span className="inline-flex items-center gap-1 text-sky-300 font-semibold">
                        <span className="text-slate-400 font-normal">RAM:</span>
                        <SpringAnimatedNumber
                          value={hoveredPoint.memUsedMb}
                          decimals={0}
                          suffix=" MB"
                          stiffness={280}
                          damping={24}
                          mass={0.6}
                        />
                        {hoveredPoint.memUsedPct !== null && (
                          <span className="text-slate-400">
                            ({hoveredPoint.memUsedPct.toFixed(1)}%)
                          </span>
                        )}
                      </span>
                      <span aria-hidden="true" className="text-slate-700">
                        ·
                      </span>
                      <span className="inline-flex items-center gap-1 text-amber-300 font-semibold">
                        <span className="text-slate-400 font-normal">SoC:</span>
                        <SpringAnimatedNumber
                          value={hoveredPoint.socTempC}
                          decimals={1}
                          locale={undefined}
                          suffix=" °C"
                          stiffness={280}
                          damping={24}
                          mass={0.6}
                        />
                      </span>
                      {hoveredPoint.batteryTempC !== null && (
                        <>
                          <span aria-hidden="true" className="text-slate-700">
                            ·
                          </span>
                          <span className="inline-flex items-center gap-1 text-emerald-400 font-semibold">
                            <span className="text-slate-400 font-normal">Bat:</span>
                            <SpringAnimatedNumber
                              value={hoveredPoint.batteryTempC}
                              decimals={1}
                              locale={undefined}
                              suffix=" °C"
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
                    key="hover-inspector-idle"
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
                      Arahkan kursor ke titik kurva untuk inspeksi RAM, suhu SoC &amp; selisih debloat secara presisi.
                    </span>
                    <span className="font-mono tabular-nums text-slate-300 inline-flex items-center gap-1">
                      <NumberTicker value={chartData.length} decimals={0} />
                      <span>titik aktif</span>
                    </span>
                  </motion.div>
                )}
              </AnimatePresence>
            </motion.div>

            <div className="h-72 w-full cursor-crosshair">
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart
                  key={`${ramMode}-${windowFilter}`}
                  data={chartData}
                  margin={{ top: 12, right: 14, left: -6, bottom: 0 }}
                  onMouseMove={handleChartMouseMove}
                  onMouseLeave={handleChartMouseLeave}
                >
                <defs>
                  <linearGradient id="debloatRamFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#38BDF8" stopOpacity={0.34} />
                    <stop offset="95%" stopColor="#38BDF8" stopOpacity={0.02} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#1E293B" />
                <XAxis
                  dataKey="time"
                  tick={{ fill: '#94A3B8', fontSize: 10 }}
                  stroke="#334155"
                  minTickGap={24}
                />
                <YAxis
                  yAxisId="ram"
                  domain={ramMode === 'usedPct' ? [0, 100] : ['auto', 'auto']}
                  tick={{ fill: '#38BDF8', fontSize: 10 }}
                  stroke="#334155"
                  unit={ramUnitLabel}
                />
                <YAxis
                  yAxisId="temp"
                  orientation="right"
                  domain={[22, 58]}
                  tick={{ fill: '#FBBF24', fontSize: 10 }}
                  stroke="#334155"
                  unit="°"
                />

                {pulseSettings.pulseEnabled && (
                  <ReferenceLine
                    yAxisId="temp"
                    y={pulseSettings.thresholdC}
                    stroke="#EF4444"
                    strokeDasharray="4 4"
                    label={{
                      value: `Batas ${pulseSettings.thresholdC.toFixed(0)}°C`,
                      position: 'insideTopRight',
                      fill: '#F87171',
                      fontSize: 10,
                    }}
                  />
                )}

                {showEventMarkers &&
                  eventMarkers.map((ev) => {
                    const isFocused =
                      hoveredEventId === ev.id || hoveredPoint?.id === ev.id;
                    return (
                      <ReferenceLine
                        key={ev.id}
                        yAxisId="ram"
                        x={ev.time}
                        stroke={
                          isFocused
                            ? '#FBBF24'
                            : ev.eventKind === 'debloat' ||
                              ev.eventKind === 'disable'
                            ? '#34D399'
                            : '#FB7185'
                        }
                        strokeWidth={isFocused ? 2 : 1}
                        strokeDasharray={isFocused ? '0' : '3 3'}
                        label={{
                          value: ev.eventKind === 'baseline' ? 'Pra' : 'Aksi',
                          position: 'insideTopLeft',
                          fill: isFocused ? '#FDE68A' : '#E2E8F0',
                          fontSize: isFocused ? 10 : 9,
                        }}
                      />
                    );
                  })}

                {showRamSeries && (
                  <Area
                    yAxisId="ram"
                    type="monotone"
                    dataKey="ramValue"
                    name={
                      ramMode === 'usedMb'
                        ? 'RAM Terpakai (MB)'
                        : ramMode === 'availMb'
                        ? 'RAM Tersedia (MB)'
                        : 'RAM Terpakai (%)'
                    }
                    stroke="#38BDF8"
                    strokeWidth={2}
                    fill="url(#debloatRamFill)"
                    activeDot={{
                      r: 5,
                      fill: '#38BDF8',
                      stroke: '#090B10',
                      strokeWidth: 2,
                    }}
                    connectNulls
                    isAnimationActive={true}
                    animationDuration={
                      isAutoPolling
                        ? Math.min(380, Math.max(180, Math.round(pollIntervalMs * 0.28)))
                        : 540
                    }
                    animationEasing="ease-in-out"
                  />
                )}

                {showSocSeries && (
                  <Line
                    yAxisId="temp"
                    type="monotone"
                    dataKey="socTempC"
                    name="Suhu SoC (°C)"
                    stroke="#F59E0B"
                    strokeWidth={2.2}
                    dot={{ r: 2.5, fill: '#F59E0B' }}
                    activeDot={{
                      r: 5.5,
                      fill: '#F59E0B',
                      stroke: '#090B10',
                      strokeWidth: 2,
                    }}
                    connectNulls
                    isAnimationActive={true}
                    animationDuration={
                      isAutoPolling
                        ? Math.min(380, Math.max(180, Math.round(pollIntervalMs * 0.28)))
                        : 580
                    }
                    animationEasing="ease-in-out"
                  />
                )}

                {showBatterySeries && (
                  <Line
                    yAxisId="temp"
                    type="monotone"
                    dataKey="batteryTempC"
                    name="Suhu Baterai (°C)"
                    stroke="#10B981"
                    strokeWidth={1.8}
                    dot={false}
                    activeDot={{
                      r: 4.5,
                      fill: '#10B981',
                      stroke: '#090B10',
                      strokeWidth: 2,
                    }}
                    connectNulls
                    isAnimationActive={true}
                    animationDuration={
                      isAutoPolling
                        ? Math.min(380, Math.max(180, Math.round(pollIntervalMs * 0.28)))
                        : 580
                    }
                    animationEasing="ease-in-out"
                  />
                )}

                <Tooltip
                  cursor={{
                    stroke: '#38BDF8',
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
                    <DebloatTelemetryTooltip
                      baselineRamMb={summary.comparison.beforeRamUsedMb}
                      baselineSocC={summary.comparison.beforeSocC}
                      thresholdC={pulseSettings.thresholdC}
                    />
                  }
                />

                {chartData.length > 6 && (
                  <Brush
                    dataKey="time"
                    height={20}
                    stroke="#38BDF8"
                    fill="#090B10"
                    travellerWidth={8}
                  />
                )}
              </ComposedChart>
            </ResponsiveContainer>
          </div>

          {eventMarkers.length > 0 && (
            <motion.div
              layout="position"
              transition={{ layout: TELEMETRY_LAYOUT_SPRING }}
              className="border-t border-slate-800/80 pt-3 space-y-1.5"
            >
              <div className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-300">
                <Flame className="w-3.5 h-3.5 text-amber-400" />
                <span className="inline-flex items-center gap-1">
                  <span>Titik Eksekusi Sesi Debloat (</span>
                  <NumberTicker value={eventMarkers.length} decimals={0} />
                  <span>)</span>
                </span>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2 max-h-36 overflow-y-auto pr-1">
                {eventMarkers
                  .slice()
                  .reverse()
                  .map((ev, idx) => {
                    const isHighlighted =
                      hoveredPoint?.id === ev.id || hoveredEventId === ev.id;
                    return (
                      <motion.div
                        key={ev.id}
                        layout
                        onMouseEnter={() => setHoveredEventId(ev.id)}
                        onMouseLeave={() =>
                          setHoveredEventId((prev) =>
                            prev === ev.id ? null : prev
                          )
                        }
                        initial={{ opacity: 0, y: 8 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{
                          duration: 0.22,
                          delay: Math.min(idx * 0.03, 0.24),
                          ease: [0.16, 1, 0.3, 1],
                          layout: TELEMETRY_LAYOUT_SPRING,
                        }}
                        whileHover={{
                          y: -2,
                          transition: {
                            type: 'spring',
                            stiffness: 440,
                            damping: 28,
                          },
                        }}
                        className="group relative overflow-hidden flex items-center justify-between gap-2 rounded-lg border border-slate-800/90 bg-[#090B10] px-3 py-2 text-[11px] transition-[border-color,box-shadow,background-color] duration-200 ease-out hover:border-amber-400/50 hover:bg-[#0D121B] hover:shadow-[0_8px_20px_-10px_rgba(245,158,11,0.22)]"
                      >
                        {isHighlighted && (
                          <motion.div
                            layoutId="debloat-hovered-event-ring"
                            transition={TELEMETRY_LAYOUT_SPRING}
                            className="pointer-events-none absolute inset-0 rounded-lg border border-amber-400/80 bg-amber-400/[0.07]"
                          />
                        )}
                        <div className="relative z-10 min-w-0">
                          <div className="font-semibold text-slate-200 truncate transition-colors duration-200 group-hover:text-white">
                            {ev.eventLabel}
                          </div>
                          <div className="font-mono text-slate-400 tabular-nums">
                            {ev.time}
                            {ev.packagesAffected
                              ? ` · ${ev.packagesAffected} paket`
                              : ''}
                          </div>
                        </div>
                        <div className="relative z-10 text-right font-mono tabular-nums shrink-0">
                          <div className="text-sky-300 font-semibold">
                            {ev.memUsedMb !== null
                              ? `${ev.memUsedMb.toLocaleString('id-ID')} MB`
                              : '-'}
                          </div>
                          <div className="text-amber-300">
                            {ev.socTempC !== null
                              ? `${ev.socTempC.toFixed(1)}°C`
                              : '-'}
                          </div>
                        </div>
                      </motion.div>
                    );
                  })}
              </div>
            </motion.div>
          )}
        </TelemetryChartViewportShell>
        </LayoutGroup>
      )}
    </div>
    </MotionConfig>
  );
};
