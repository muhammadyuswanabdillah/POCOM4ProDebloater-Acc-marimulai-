import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import {
  Activity,
  ArrowRight,
  BatteryCharging,
  Flame,
  Pause,
  Play,
  RefreshCw,
  Usb,
  Zap,
} from 'lucide-react';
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
import type {
  BatteryDiagnosticsData,
  ChargingTelemetrySample,
} from '../utils/webAdb';
import type { DeviceHealthMetrics } from './DeviceMonitorPanel';
import {
  ChargeLimit80Control,
  useChargeLimit80,
} from './ChargeLimit80Control';
import {
  NumberTicker,
  PulsingIndicatorDot,
  SpringAnimatedNumber,
  SpringProgressBar,
  TelemetryChartViewportShell,
  TelemetryStatBadge,
} from './TelemetryMotionPrimitives';

interface BatteryHealthChargingSummaryCardProps {
  isUsbConnected: boolean;
  isExecuting: boolean;
  isCrossOemNonXiaomi?: boolean;
  healthMetrics: DeviceHealthMetrics | null;
  batteryDiagnostics: BatteryDiagnosticsData | null;
  chargingSample: ChargingTelemetrySample | null;
  chargingHistory: ChargingTelemetrySample[];
  onConnectUsb: () => void;
  onRefreshMetrics: (silent?: boolean) => Promise<void> | void;
  onScanBatteryDiagnostics: () => void;
  onSampleCharging?: (silent?: boolean) => Promise<void> | void;
  onOpenMonitorTab: () => void;
  onRunCommands?: (
    title: string,
    commands: string[]
  ) => Promise<boolean | void> | void;
}

interface WattChartPoint {
  idx: number;
  time: string;
  wattageW: number;
  currentMa: number | null;
  voltageV: number | null;
  batteryTempC: number | null;
  level: number | null;
  protocol: string;
}

interface WattTooltipProps {
  active?: boolean;
  payload?: Array<{ payload?: WattChartPoint }>;
}

const WattSummaryTooltip: React.FC<WattTooltipProps> = ({
  active,
  payload,
}) => {
  if (!active || !payload || payload.length === 0) return null;
  const pt = payload[0]?.payload;
  if (!pt) return null;

  const turboRatio = Math.max(0, Math.min(100, (pt.wattageW / 33) * 100));

  return (
    <div className="rounded-xl border border-slate-700/90 border-t-amber-400/60 bg-[#080A0F]/95 backdrop-blur-md p-3 text-xs shadow-2xl space-y-2 min-w-[220px]">
      <div className="flex items-center justify-between gap-3 border-b border-slate-800/90 pb-1.5">
        <span className="inline-flex items-center gap-1.5 font-mono font-semibold text-slate-100 tabular-nums">
          <span className="w-2 h-2 rounded-[2px] bg-amber-400 shrink-0" />
          <span>{pt.time}</span>
        </span>
        <span className="text-[10px] font-mono text-slate-400 tabular-nums">
          #{pt.idx}
        </span>
      </div>

      {pt.protocol && (
        <div className="text-[10px] font-mono text-amber-200 bg-amber-400/10 border border-amber-400/25 rounded px-2 py-0.5 truncate">
          {pt.protocol}
        </div>
      )}

      <div className="space-y-1">
        <div className="flex items-center justify-between text-[10px] font-mono tabular-nums text-slate-400">
          <span>Rasio 33W Turbo</span>
          <span className="text-amber-300 font-semibold">
            {turboRatio.toFixed(0)}%
          </span>
        </div>
        <SpringProgressBar
          percent={turboRatio}
          trackClassName="h-1 w-full rounded-full bg-slate-800/90 overflow-hidden"
          barClassName="h-full rounded-full bg-gradient-to-r from-sky-400 via-amber-400 to-emerald-400"
        />
      </div>

      <div className="space-y-1 font-mono text-[11px] tabular-nums">
        <div className="flex items-center justify-between gap-4">
          <span className="text-slate-400">Daya Masuk</span>
          <span className="font-semibold text-amber-300">
            {pt.wattageW.toFixed(1)} W
          </span>
        </div>
        <div className="flex items-center justify-between gap-4">
          <span className="text-slate-400">Arus / Volt</span>
          <span className="text-slate-200">
            {pt.currentMa !== null ? `${pt.currentMa} mA` : '-'}
            {pt.voltageV !== null ? ` · ${pt.voltageV.toFixed(2)}V` : ''}
          </span>
        </div>
        <div className="flex items-center justify-between gap-4">
          <span className="text-slate-400">Level · Suhu</span>
          <span className="text-emerald-300">
            {pt.level !== null ? `${pt.level}%` : '-'}
            {pt.batteryTempC !== null ? ` · ${pt.batteryTempC.toFixed(1)}°C` : ''}
          </span>
        </div>
      </div>
    </div>
  );
};

const CARD_SPRING = {
  type: 'spring' as const,
  stiffness: 360,
  damping: 27,
  mass: 0.8,
};

const LIVE_POLL_MS = 2500;

export const BatteryHealthChargingSummaryCard: React.FC<
  BatteryHealthChargingSummaryCardProps
> = ({
  isUsbConnected,
  isExecuting,
  isCrossOemNonXiaomi = false,
  healthMetrics,
  batteryDiagnostics,
  chargingSample,
  chargingHistory,
  onConnectUsb,
  onRefreshMetrics,
  onScanBatteryDiagnostics,
  onSampleCharging,
  onOpenMonitorTab,
  onRunCommands,
}) => {
  const chartUid = useId().replace(/:/g, '');
  const gradId = `battery-summary-watt-grad-${chartUid}`;
  const shouldReduceMotion = Boolean(useReducedMotion());
  const [chargeLimit80Enabled] = useChargeLimit80();
  const [isLiveWattPolling, setIsLiveWattPolling] = useState(false);

  const sampleChargingRef = useRef(onSampleCharging);
  sampleChargingRef.current = onSampleCharging;
  const pollingBusyRef = useRef(false);

  useEffect(() => {
    if (!isUsbConnected || !onSampleCharging) {
      setIsLiveWattPolling(false);
    }
  }, [isUsbConnected, onSampleCharging]);

  useEffect(() => {
    if (!isLiveWattPolling || !isUsbConnected || !sampleChargingRef.current) {
      return;
    }
    let active = true;
    const runSample = async () => {
      if (!active || pollingBusyRef.current || !sampleChargingRef.current) return;
      pollingBusyRef.current = true;
      try {
        await sampleChargingRef.current(true);
      } finally {
        pollingBusyRef.current = false;
      }
    };
    void runSample();
    const timer = window.setInterval(() => {
      void runSample();
    }, LIVE_POLL_MS);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, [isLiveWattPolling, isUsbConnected]);

  const latestHistorySample = useMemo(
    () =>
      chargingHistory.length > 0
        ? chargingHistory[chargingHistory.length - 1]
        : null,
    [chargingHistory]
  );

  const effectiveCharge = chargingSample ?? latestHistorySample;

  const peakWattW = useMemo(() => {
    let peak: number | null =
      effectiveCharge?.maxNegotiatedWattW ??
      batteryDiagnostics?.maxNegotiatedWattW ??
      null;
    for (const s of chargingHistory) {
      if (typeof s.wattageW === 'number' && Number.isFinite(s.wattageW)) {
        if (peak === null || s.wattageW > peak) {
          peak = s.wattageW;
        }
      }
    }
    if (
      typeof effectiveCharge?.wattageW === 'number' &&
      (peak === null || effectiveCharge.wattageW > peak)
    ) {
      peak = effectiveCharge.wattageW;
    }
    return peak;
  }, [chargingHistory, effectiveCharge, batteryDiagnostics]);

  const wattChartData = useMemo<WattChartPoint[]>(() => {
    const valid = chargingHistory.filter(
      (item) => typeof item.wattageW === 'number' && Number.isFinite(item.wattageW)
    );
    const sliced = valid.slice(-36);
    return sliced.map((item, idx) => ({
      idx: idx + 1,
      time: item.timestamp,
      wattageW: Math.max(0, Math.round((item.wattageW ?? 0) * 10) / 10),
      currentMa: item.currentMa !== null ? Math.abs(item.currentMa) : null,
      voltageV:
        item.voltageMv !== null
          ? Math.round((item.voltageMv / 1000) * 100) / 100
          : null,
      batteryTempC: item.batteryTempC,
      level: item.level,
      protocol: item.chargeProtocol,
    }));
  }, [chargingHistory]);

  const wattStats = useMemo(() => {
    if (wattChartData.length === 0) {
      return { avgW: null, maxW: null, minW: null, maxAxisW: 36 };
    }
    const vals = wattChartData.map((d) => d.wattageW);
    const maxW = Math.max(...vals);
    const minW = Math.min(...vals);
    const avgW =
      Math.round((vals.reduce((acc, v) => acc + v, 0) / vals.length) * 10) / 10;
    const maxAxisW = maxW > 34 ? Math.ceil(maxW + 4) : maxW > 20 ? 36 : 22;
    return { avgW, maxW, minW, maxAxisW };
  }, [wattChartData]);

  const levelPct =
    effectiveCharge?.level ??
    batteryDiagnostics?.level ??
    healthMetrics?.batteryLevel ??
    null;

  const tempC =
    effectiveCharge?.batteryTempC ??
    batteryDiagnostics?.temperatureC ??
    healthMetrics?.batteryTempC ??
    null;

  const voltageMv =
    effectiveCharge?.voltageMv ??
    batteryDiagnostics?.voltageMv ??
    healthMetrics?.batteryVoltageMv ??
    null;
  const voltageV = voltageMv !== null ? voltageMv / 1000 : null;

  const currentMa =
    effectiveCharge?.currentMa ?? batteryDiagnostics?.currentMa ?? null;

  const wattageW =
    effectiveCharge?.wattageW ?? batteryDiagnostics?.wattageW ?? null;

  const statusText =
    effectiveCharge?.statusText ??
    batteryDiagnostics?.statusText ??
    healthMetrics?.batteryStatus ??
    null;

  const isCharging =
    effectiveCharge?.isCharging ??
    Boolean(
      statusText &&
        (statusText.toLowerCase().includes('charging') ||
          statusText.toLowerCase().includes('mengisi'))
    );

  const isFastCharging =
    effectiveCharge?.isFastCharging ??
    batteryDiagnostics?.isFastCharging ??
    false;

  const chargeProtocol =
    effectiveCharge?.chargeProtocol ??
    batteryDiagnostics?.chargeProtocol ??
    null;

  const healthPercent =
    batteryDiagnostics?.healthPercent ?? effectiveCharge?.healthPercent ?? null;

  const healthText =
    batteryDiagnostics?.healthText ?? healthMetrics?.batteryHealth ?? null;

  const estimatedFullMah =
    batteryDiagnostics?.estimatedFullMah ??
    effectiveCharge?.estimatedFullMah ??
    null;

  const designCapacityMah =
    batteryDiagnostics?.designCapacityMah ??
    effectiveCharge?.designCapacityMah ??
    null;

  const cycleCount =
    batteryDiagnostics?.cycleCount ?? effectiveCharge?.cycleCount ?? null;

  const degradationPct =
    batteryDiagnostics?.degradationPct ??
    (healthPercent !== null ? Math.max(0, 100 - healthPercent) : null);

  const technology = batteryDiagnostics?.technology ?? null;

  const hasAnyTelemetry = Boolean(
    batteryDiagnostics || effectiveCharge || healthMetrics
  );

  const isBatteryWarm = tempC !== null && tempC >= 40;
  const isAtOrAbove80 = levelPct !== null && levelPct >= 80;
  const isPulseActive =
    isCharging || isFastCharging || isBatteryWarm || isLiveWattPolling;

  const healthBarClass =
    healthPercent === null
      ? 'bg-slate-600'
      : healthPercent >= 85
      ? 'bg-emerald-400'
      : healthPercent >= 75
      ? 'bg-amber-400'
      : 'bg-red-400';

  const healthGradeLabel =
    healthPercent === null
      ? healthText ?? 'Belum Dipindai'
      : healthPercent >= 92
      ? 'Prima'
      : healthPercent >= 80
      ? 'Sehat'
      : healthPercent >= 68
      ? 'Menurun'
      : 'Perlu Ganti Sel';

  const statusBadgeAccent = isBatteryWarm
    ? 'red'
    : isFastCharging
    ? 'amber'
    : isCharging || isLiveWattPolling
    ? 'emerald'
    : hasAnyTelemetry
    ? 'sky'
    : 'slate';

  const statusBadgeLabel = isBatteryWarm
    ? `Suhu Tinggi · ${tempC?.toFixed(1)}°C`
    : isFastCharging
    ? `Fast Charging${wattageW !== null ? ` · ${wattageW.toFixed(1)}W` : ''}`
    : isCharging
    ? `Mengisi Daya${wattageW !== null ? ` · ${wattageW.toFixed(1)}W` : ''}`
    : isLiveWattPolling
    ? 'Pantau Watt Live'
    : statusText
    ? statusText
    : isUsbConnected
    ? 'Siap Pindai USB'
    : 'Menunggu USB ADB';

  const turboBarRatio =
    wattageW !== null && isCharging
      ? Math.max(4, Math.min(100, (Math.abs(wattageW) / 33) * 100))
      : null;

  const sectionBorderClass = isBatteryWarm
    ? 'border-red-500/45 shadow-[0_0_28px_-14px_rgba(248,113,113,0.4)]'
    : isFastCharging || isLiveWattPolling
    ? 'border-amber-400/40 shadow-[0_0_28px_-14px_rgba(251,191,36,0.32)]'
    : isCharging
    ? 'border-emerald-500/40 shadow-[0_0_26px_-14px_rgba(52,211,153,0.32)]'
    : 'border-emerald-500/30';

  const topGlowLineClass = isBatteryWarm
    ? 'via-red-400/75'
    : isFastCharging || isLiveWattPolling
    ? 'via-amber-400/75'
    : 'via-emerald-400/65';

  const ambientRadialClass = isBatteryWarm
    ? 'bg-red-500/10'
    : isFastCharging || isLiveWattPolling
    ? 'bg-amber-400/10'
    : 'bg-emerald-400/10';

  const latestPulseKey =
    effectiveCharge?.capturedAtMs ??
    effectiveCharge?.timestamp ??
    wattChartData.length;

  return (
    <motion.section
      initial={shouldReduceMotion ? false : { opacity: 0, y: 12, scale: 0.992 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={CARD_SPRING}
      className={`relative overflow-hidden border bg-[#0D1018] rounded-xl p-5 space-y-4 transition-colors duration-300 ${sectionBorderClass}`}
    >
      {/* Subtle Ambient Glowing Pulse Layer */}
      {isPulseActive && !shouldReduceMotion && (
        <motion.div
          aria-hidden="true"
          animate={{ opacity: [0.22, 0.55, 0.22], scale: [0.98, 1.03, 0.98] }}
          transition={{
            duration: isFastCharging || isBatteryWarm ? 2.1 : 3.2,
            repeat: Infinity,
            ease: 'easeInOut',
          }}
          className={`pointer-events-none absolute -top-24 right-8 h-48 w-72 rounded-full blur-3xl ${ambientRadialClass}`}
        />
      )}

      {/* Subtle Top Border Pulse */}
      <motion.div
        aria-hidden="true"
        animate={
          isPulseActive && !shouldReduceMotion
            ? { opacity: [0.45, 0.95, 0.45] }
            : { opacity: 0.6 }
        }
        transition={
          isPulseActive && !shouldReduceMotion
            ? {
                duration: isFastCharging || isBatteryWarm ? 1.8 : 2.8,
                repeat: Infinity,
                ease: 'easeInOut',
              }
            : { duration: 0.2 }
        }
        className={`pointer-events-none absolute inset-x-0 top-0 h-[1.5px] bg-gradient-to-r from-transparent ${topGlowLineClass} to-transparent`}
      />

      {/* Header */}
      <div className="relative flex flex-col lg:flex-row lg:items-start lg:justify-between gap-3 pb-3.5 border-b border-slate-800/80">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400">
            <span className="inline-flex items-center gap-1.5 font-medium text-emerald-400">
              <BatteryCharging className="w-3.5 h-3.5 shrink-0" />
              <span>Ringkasan Kesehatan Baterai &amp; Pengisian</span>
            </span>
            <TelemetryStatBadge
              accent={statusBadgeAccent}
              pulse={isPulseActive}
              pulseSpeed={isBatteryWarm || isFastCharging ? 'fast' : 'normal'}
            >
              <span>{statusBadgeLabel}</span>
            </TelemetryStatBadge>
          </div>
          <h2 className="text-base sm:text-lg font-semibold text-slate-100">
            Kondisi Sel Baterai, Siklus Cas &amp; Metrik Daya Real-Time
          </h2>
          <p className="text-xs text-slate-400 max-w-3xl leading-relaxed">
            Pantau kesehatan kapasitas baterai terhadap desain pabrik, jumlah siklus pengisian, grafik daya masuk (Watt/mA/Voltase) secara langsung, serta suhu baterai sebelum atau selama sesi gaming.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {!isUsbConnected ? (
            <button
              type="button"
              onClick={onConnectUsb}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg bg-emerald-400 text-slate-950 hover:bg-emerald-300 transition-colors cursor-pointer whitespace-nowrap"
            >
              <Usb className="w-3.5 h-3.5 shrink-0" />
              <span>Hubungkan USB</span>
            </button>
          ) : (
            <>
              <button
                type="button"
                disabled={isExecuting}
                onClick={onScanBatteryDiagnostics}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg bg-emerald-400 text-slate-950 hover:bg-emerald-300 transition-colors disabled:opacity-45 cursor-pointer whitespace-nowrap"
              >
                <Zap className="w-3.5 h-3.5 shrink-0" />
                <span>Audit Baterai</span>
              </button>
              {onSampleCharging ? (
                <button
                  type="button"
                  disabled={isExecuting}
                  onClick={() => void onSampleCharging(false)}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg border border-amber-400/50 bg-amber-400/10 text-amber-200 hover:bg-amber-400/20 transition-colors disabled:opacity-45 cursor-pointer whitespace-nowrap"
                >
                  <Activity className="w-3.5 h-3.5 shrink-0" />
                  <span>Ukur Daya Cas</span>
                </button>
              ) : (
                <button
                  type="button"
                  disabled={isExecuting}
                  onClick={() => void onRefreshMetrics(false)}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-slate-700 bg-[#0B0E15] text-slate-200 hover:border-emerald-400/70 transition-colors disabled:opacity-45 cursor-pointer whitespace-nowrap"
                >
                  <RefreshCw className="w-3.5 h-3.5 shrink-0" />
                  <span>Segarkan</span>
                </button>
              )}
            </>
          )}

          <button
            type="button"
            onClick={onOpenMonitorTab}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-slate-700 bg-[#0B0E15] text-slate-200 hover:border-sky-400/70 hover:text-sky-200 transition-colors cursor-pointer whitespace-nowrap"
          >
            <span>Grafik &amp; Detail</span>
            <ArrowRight className="w-3.5 h-3.5 shrink-0" />
          </button>
        </div>
      </div>

      {/* 4 Summary Metric Tiles */}
      <div className="relative grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3">
        {/* 1. Battery Capacity Health */}
        <motion.div
          whileHover={
            shouldReduceMotion
              ? undefined
              : {
                  y: -2,
                  scale: 1.01,
                  transition: { type: 'spring', stiffness: 420, damping: 26 },
                }
          }
          className="relative overflow-hidden rounded-lg border border-slate-800 bg-[#0B0E15] p-3.5 space-y-2 hover:border-emerald-500/45 transition-colors"
        >
          {healthPercent !== null && !shouldReduceMotion && (
            <motion.div
              aria-hidden="true"
              animate={{ opacity: [0.18, 0.55, 0.18] }}
              transition={{ duration: 3.4, repeat: Infinity, ease: 'easeInOut' }}
              className="pointer-events-none absolute inset-x-0 top-0 h-[1.5px] bg-gradient-to-r from-transparent via-emerald-400/80 to-transparent"
            />
          )}
          <div className="flex items-center justify-between gap-2 text-[11px] text-slate-400">
            <span className="inline-flex items-center gap-1.5">
              <PulsingIndicatorDot
                accent={
                  healthPercent !== null && healthPercent < 75
                    ? 'red'
                    : 'emerald'
                }
                pulse={healthPercent !== null}
                speed="slow"
              />
              <span>Kesehatan Kapasitas</span>
            </span>
            <span
              className={`font-medium ${
                healthPercent === null
                  ? 'text-slate-500'
                  : healthPercent >= 85
                  ? 'text-emerald-300'
                  : healthPercent >= 75
                  ? 'text-amber-300'
                  : 'text-red-300'
              }`}
            >
              {healthGradeLabel}
            </span>
          </div>

          <div className="text-xl font-display font-bold text-emerald-400 tabular-nums">
            {healthPercent !== null ? (
              <NumberTicker
                value={healthPercent}
                suffix="%"
                highlightOnChange
              />
            ) : (
              <span className="text-slate-300 text-base">
                {healthText ?? 'Belum Terbaca'}
              </span>
            )}
          </div>

          <SpringProgressBar
            percent={
              healthPercent !== null
                ? Math.min(100, Math.max(4, healthPercent))
                : 0
            }
            trackClassName="w-full h-1.5 rounded-full bg-slate-800 overflow-hidden"
            barClassName={`h-full rounded-full ${healthBarClass}`}
          />

          <div className="text-[11px] font-mono text-slate-400 tabular-nums">
            {estimatedFullMah !== null && designCapacityMah !== null
              ? `~${estimatedFullMah.toLocaleString('id-ID')} / ${designCapacityMah.toLocaleString('id-ID')} mAh`
              : designCapacityMah !== null
              ? `Desain pabrik: ${designCapacityMah.toLocaleString('id-ID')} mAh`
              : 'Klik Audit Baterai untuk estimasi mAh'}
          </div>
        </motion.div>

        {/* 2. Cycle Count & Wear */}
        <motion.div
          whileHover={
            shouldReduceMotion
              ? undefined
              : {
                  y: -2,
                  scale: 1.01,
                  transition: { type: 'spring', stiffness: 420, damping: 26 },
                }
          }
          className="relative overflow-hidden rounded-lg border border-slate-800 bg-[#0B0E15] p-3.5 space-y-2 hover:border-sky-400/45 transition-colors"
        >
          {cycleCount !== null && !shouldReduceMotion && (
            <motion.div
              aria-hidden="true"
              animate={{ opacity: [0.16, 0.5, 0.16] }}
              transition={{ duration: 3.8, repeat: Infinity, ease: 'easeInOut' }}
              className="pointer-events-none absolute inset-x-0 top-0 h-[1.5px] bg-gradient-to-r from-transparent via-sky-400/75 to-transparent"
            />
          )}
          <div className="flex items-center justify-between gap-2 text-[11px] text-slate-400">
            <span className="inline-flex items-center gap-1.5">
              <PulsingIndicatorDot
                accent="sky"
                pulse={cycleCount !== null}
                speed="slow"
              />
              <span>Siklus Cas &amp; Keausan</span>
            </span>
            {degradationPct !== null && (
              <span className="font-mono text-slate-300 tabular-nums">
                -{degradationPct}% aus
              </span>
            )}
          </div>

          <div className="text-xl font-display font-bold text-slate-50 tabular-nums">
            {cycleCount !== null ? (
              <NumberTicker
                value={cycleCount}
                suffix="x siklus"
                highlightOnChange
              />
            ) : (
              <span className="text-slate-400 text-base">Belum Diekspos</span>
            )}
          </div>

          <div className="text-[11px] text-slate-400 space-y-0.5 tabular-nums pt-0.5">
            <div>
              Teknologi:{' '}
              <span className="text-slate-200 font-mono">
                {technology || 'Li-ion / Li-poly'}
              </span>
            </div>
            <div>
              {batteryDiagnostics?.chargeCounterMah !== null &&
              batteryDiagnostics?.chargeCounterMah !== undefined
                ? `Muatan saat ini: ${batteryDiagnostics.chargeCounterMah.toLocaleString('id-ID')} mAh`
                : 'Audit kernel untuk detail keausan sel'}
            </div>
          </div>
        </motion.div>

        {/* 3. Charging Power, Current & Voltage — Active Pulsing Glow */}
        <motion.div
          whileHover={
            shouldReduceMotion
              ? undefined
              : {
                  y: -2,
                  scale: 1.01,
                  transition: { type: 'spring', stiffness: 420, damping: 26 },
                }
          }
          className={`relative overflow-hidden rounded-lg border bg-[#0B0E15] p-3.5 space-y-2 transition-colors ${
            isFastCharging || isLiveWattPolling
              ? 'border-amber-400/50 shadow-[0_0_22px_-12px_rgba(251,191,36,0.55)]'
              : isCharging
              ? 'border-amber-400/35 shadow-[0_0_18px_-12px_rgba(251,191,36,0.35)]'
              : 'border-slate-800 hover:border-amber-400/50'
          }`}
        >
          {(isCharging || isFastCharging || isLiveWattPolling) &&
            !shouldReduceMotion && (
              <>
                <motion.div
                  aria-hidden="true"
                  animate={{ opacity: [0.12, 0.34, 0.12] }}
                  transition={{
                    duration: isFastCharging ? 1.5 : 2.3,
                    repeat: Infinity,
                    ease: 'easeInOut',
                  }}
                  className="pointer-events-none absolute -top-10 -right-10 h-28 w-28 rounded-full bg-amber-400/30 blur-2xl"
                />
                <motion.div
                  aria-hidden="true"
                  animate={{ opacity: [0.3, 0.95, 0.3] }}
                  transition={{
                    duration: isFastCharging ? 1.5 : 2.3,
                    repeat: Infinity,
                    ease: 'easeInOut',
                  }}
                  className="pointer-events-none absolute inset-x-0 top-0 h-[1.5px] bg-gradient-to-r from-transparent via-amber-400/85 to-transparent"
                />
              </>
            )}

          <div className="relative flex items-center justify-between gap-2 text-[11px] text-slate-400">
            <span className="inline-flex items-center gap-1.5">
              <PulsingIndicatorDot
                accent={
                  isFastCharging || isCharging || isLiveWattPolling
                    ? 'amber'
                    : 'slate'
                }
                pulse={isFastCharging || isCharging || isLiveWattPolling}
                speed={isFastCharging || isLiveWattPolling ? 'fast' : 'normal'}
              />
              <Zap className="w-3 h-3 text-amber-400 shrink-0" />
              <span>Daya &amp; Arus Pengisian</span>
            </span>
            {isFastCharging && (
              <motion.span
                animate={
                  shouldReduceMotion
                    ? undefined
                    : { opacity: [0.75, 1, 0.75] }
                }
                transition={{
                  duration: 1.5,
                  repeat: Infinity,
                  ease: 'easeInOut',
                }}
                className="font-mono text-[10px] font-semibold text-amber-300"
              >
                Fast Charge
              </motion.span>
            )}
          </div>

          <div className="relative flex items-baseline gap-2">
            <span className="text-xl font-display font-bold text-amber-300 tabular-nums">
              {wattageW !== null ? (
                <SpringAnimatedNumber
                  value={wattageW}
                  decimals={1}
                  locale={undefined}
                  suffix=" W"
                />
              ) : (
                <span className="text-slate-400 text-base">-</span>
              )}
            </span>
            {currentMa !== null && (
              <span className="text-xs font-mono text-slate-300 tabular-nums">
                {currentMa > 0 ? `+${currentMa}` : currentMa} mA
              </span>
            )}
          </div>

          <div className="relative">
            {turboBarRatio !== null ? (
              <div className="relative overflow-hidden rounded-full">
                <SpringProgressBar
                  percent={turboBarRatio}
                  trackClassName="w-full h-1.5 rounded-full bg-slate-800 overflow-hidden"
                  barClassName="h-full rounded-full bg-gradient-to-r from-sky-400 via-amber-400 to-emerald-400"
                />
                {!shouldReduceMotion && (
                  <motion.span
                    aria-hidden="true"
                    animate={{ x: ['-100%', '220%'] }}
                    transition={{
                      duration: isFastCharging ? 1.6 : 2.6,
                      repeat: Infinity,
                      ease: 'easeInOut',
                    }}
                    className="pointer-events-none absolute inset-y-0 left-0 w-1/3 bg-gradient-to-r from-transparent via-white/40 to-transparent"
                  />
                )}
              </div>
            ) : (
              <div className="h-1.5 w-full rounded-full bg-slate-800/80" />
            )}
          </div>

          <div className="relative text-[11px] font-mono text-slate-400 tabular-nums truncate">
            {voltageV !== null ? `${voltageV.toFixed(2)} V` : 'Voltase -'}
            {chargeProtocol ? ` · ${chargeProtocol}` : ''}
          </div>
        </motion.div>

        {/* 4. Battery Level, Temp & Peak Watt */}
        <motion.div
          whileHover={
            shouldReduceMotion
              ? undefined
              : {
                  y: -2,
                  scale: 1.01,
                  transition: { type: 'spring', stiffness: 420, damping: 26 },
                }
          }
          className={`relative overflow-hidden rounded-lg border p-3.5 space-y-2 transition-colors ${
            isBatteryWarm
              ? 'border-red-500/60 bg-red-950/20 shadow-[0_0_22px_-12px_rgba(248,113,113,0.55)]'
              : 'border-slate-800 bg-[#0B0E15] hover:border-slate-600'
          }`}
        >
          {isBatteryWarm && !shouldReduceMotion && (
            <motion.div
              aria-hidden="true"
              animate={{ opacity: [0.18, 0.55, 0.18] }}
              transition={{ duration: 1.4, repeat: Infinity, ease: 'easeInOut' }}
              className="pointer-events-none absolute inset-x-0 top-0 h-[1.5px] bg-gradient-to-r from-transparent via-red-400/90 to-transparent"
            />
          )}
          <div className="flex items-center justify-between gap-2 text-[11px] text-slate-400">
            <span className="inline-flex items-center gap-1.5">
              <PulsingIndicatorDot
                accent={isBatteryWarm ? 'red' : isCharging ? 'emerald' : 'slate'}
                pulse={isBatteryWarm || isCharging}
                speed={isBatteryWarm ? 'fast' : 'slow'}
              />
              <Flame
                className={`w-3 h-3 shrink-0 ${
                  isBatteryWarm ? 'text-red-400' : 'text-amber-400'
                }`}
              />
              <span>Sisa Daya &amp; Suhu</span>
            </span>
            {chargeLimit80Enabled ? (
              <span className="font-mono text-emerald-300 tabular-nums">
                Cap 80%
              </span>
            ) : (
              peakWattW !== null && (
                <span className="font-mono text-amber-300 tabular-nums">
                  Puncak {peakWattW.toFixed(1)}W
                </span>
              )
            )}
          </div>

          <div className="flex items-baseline gap-2.5">
            <span className="text-xl font-display font-bold text-slate-50 tabular-nums">
              {levelPct !== null ? (
                <NumberTicker value={levelPct} suffix="%" highlightOnChange />
              ) : (
                <span className="text-slate-400 text-base">-</span>
              )}
            </span>
            <span
              className={`text-sm font-mono font-semibold tabular-nums ${
                isBatteryWarm ? 'text-red-400' : 'text-amber-300'
              }`}
            >
              {tempC !== null ? (
                <SpringAnimatedNumber
                  value={tempC}
                  decimals={1}
                  locale={undefined}
                  suffix=" °C"
                />
              ) : (
                '-'
              )}
            </span>
          </div>

          <div className="relative">
            <SpringProgressBar
              percent={
                levelPct !== null ? Math.min(100, Math.max(0, levelPct)) : 0
              }
              trackClassName="w-full h-1.5 rounded-full bg-slate-800 overflow-hidden"
              barClassName={`h-full rounded-full ${
                levelPct !== null && levelPct <= 20
                  ? 'bg-red-400'
                  : chargeLimit80Enabled && isAtOrAbove80
                  ? 'bg-amber-400'
                  : 'bg-emerald-400'
              }`}
            />
            {chargeLimit80Enabled && (
              <span
                aria-hidden="true"
                title="Batas pengisian 80%"
                className="pointer-events-none absolute top-[-2px] bottom-[-2px] left-[80%] w-[2px] rounded-full bg-emerald-300 shadow-[0_0_6px_rgba(52,211,153,0.85)]"
              />
            )}
          </div>

          <div className="text-[11px] text-slate-400 truncate tabular-nums">
            {chargeLimit80Enabled && isAtOrAbove80
              ? `Mencapai batas aman ${levelPct}% (≥ 80%)`
              : effectiveCharge?.timestamp
              ? `Sampel terakhir: ${effectiveCharge.timestamp}`
              : chargingHistory.length > 0
              ? `${chargingHistory.length} sampel pengisian tersimpan`
              : statusText || 'Belum ada pembacaan sensor'}
          </div>
        </motion.div>
      </div>

      {/* Live Wattage Graph */}
      <div className="relative rounded-xl border border-slate-800/90 bg-[#090B11] p-4 space-y-3 overflow-hidden">
        {(isLiveWattPolling || isCharging) && !shouldReduceMotion && (
          <motion.div
            aria-hidden="true"
            animate={{ opacity: [0.06, 0.22, 0.06] }}
            transition={{
              duration: isLiveWattPolling ? 2.0 : 3.1,
              repeat: Infinity,
              ease: 'easeInOut',
            }}
            className="pointer-events-none absolute -bottom-16 left-1/3 h-36 w-80 rounded-full bg-amber-400/25 blur-3xl"
          />
        )}

        <div className="relative flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5">
          <div className="space-y-0.5">
            <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-slate-100">
              <PulsingIndicatorDot
                accent={
                  isLiveWattPolling
                    ? 'emerald'
                    : isCharging || wattChartData.length > 0
                    ? 'amber'
                    : 'slate'
                }
                pulse={isLiveWattPolling || isCharging}
                speed={isLiveWattPolling ? 'fast' : 'normal'}
              />
              <span>Grafik Daya Pengisian Live (Watt)</span>
              {wattChartData.length > 0 && (
                <span className="font-mono text-[11px] font-normal text-slate-400 tabular-nums">
                  · {wattChartData.length} titik
                </span>
              )}
            </div>
            <p className="text-[11px] text-slate-400">
              Kurva Watt masuk real-time untuk memantau kestabilan Fast / Turbo Charge dan penurunan arus menjelang penuh.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {wattStats.avgW !== null && (
              <div className="flex items-center gap-3 text-[11px] font-mono tabular-nums text-slate-400 px-2.5 py-1 rounded-lg border border-slate-800 bg-[#0D1018]">
                <span>
                  Rata:{' '}
                  <strong className="text-amber-300">
                    {wattStats.avgW.toFixed(1)}W
                  </strong>
                </span>
                <span aria-hidden="true" className="text-slate-700">
                  |
                </span>
                <span>
                  Puncak:{' '}
                  <strong className="text-emerald-300">
                    {wattStats.maxW !== null
                      ? `${wattStats.maxW.toFixed(1)}W`
                      : '-'}
                  </strong>
                </span>
              </div>
            )}

            {isUsbConnected && onSampleCharging && (
              <button
                type="button"
                onClick={() => setIsLiveWattPolling((v) => !v)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-[11px] font-semibold rounded-lg transition-colors cursor-pointer whitespace-nowrap ${
                  isLiveWattPolling
                    ? 'bg-emerald-400 text-slate-950 hover:bg-emerald-300'
                    : 'border border-amber-400/45 bg-amber-400/10 text-amber-200 hover:bg-amber-400/20'
                }`}
              >
                {isLiveWattPolling ? (
                  <>
                    <Pause className="w-3 h-3" />
                    <span>Jeda Live (2.5d)</span>
                  </>
                ) : (
                  <>
                    <Play className="w-3 h-3" />
                    <span>Pantau Watt Live</span>
                  </>
                )}
              </button>
            )}
          </div>
        </div>

        {wattChartData.length === 0 ? (
          <div className="relative rounded-lg border border-dashed border-slate-800 bg-[#0B0E15]/85 py-6 px-4 text-center space-y-1.5">
            <div className="text-xs font-medium text-slate-300">
              {wattageW !== null
                ? `Pembacaan saat ini: ${wattageW.toFixed(1)} W · Klik "Pantau Watt Live" atau "Ukur Daya Cas" untuk menggambar kurva tren.`
                : 'Belum ada riwayat kurva Watt pengisian pada sesi ini.'}
            </div>
            <p className="text-[11px] text-slate-500 max-w-lg mx-auto">
              {isUsbConnected
                ? 'Aktifkan "Pantau Watt Live" di kanan atas panel grafik untuk merekam fluktuasi daya pengisian setiap 2,5 detik.'
                : 'Hubungkan perangkat via USB ADB lalu aktifkan pantauan live untuk melihat grafik Watt secara real-time.'}
            </p>
          </div>
        ) : (
          <TelemetryChartViewportShell
            isLive={isLiveWattPolling}
            intervalMs={LIVE_POLL_MS}
            samplePulseKey={latestPulseKey}
            accent="amber"
            className="rounded-lg border border-slate-800/80 bg-[#0B0E15] p-2.5"
          >
            <div className="h-40 sm:h-44 w-full cursor-crosshair">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart
                  data={wattChartData}
                  margin={{ top: 8, right: 10, left: -16, bottom: 0 }}
                >
                  <defs>
                    <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#F59E0B" stopOpacity={0.42} />
                      <stop offset="95%" stopColor="#F59E0B" stopOpacity={0.02} />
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
                    minTickGap={22}
                  />
                  <YAxis
                    domain={[0, wattStats.maxAxisW]}
                    tick={{ fill: '#FBBF24', fontSize: 10 }}
                    stroke="#334155"
                    unit="W"
                  />
                  <ReferenceLine
                    y={18}
                    stroke="#38BDF8"
                    strokeDasharray="3 3"
                    strokeOpacity={0.65}
                    label={{
                      value: '18W Fast',
                      position: 'insideBottomRight',
                      fill: '#38BDF8',
                      fontSize: 9,
                    }}
                  />
                  {wattStats.maxAxisW >= 33 && (
                    <ReferenceLine
                      y={33}
                      stroke="#F59E0B"
                      strokeDasharray="4 4"
                      strokeOpacity={0.7}
                      label={{
                        value: '33W Turbo',
                        position: 'insideTopRight',
                        fill: '#FBBF24',
                        fontSize: 9,
                      }}
                    />
                  )}
                  <Tooltip
                    cursor={{
                      stroke: '#F59E0B',
                      strokeWidth: 1,
                      strokeDasharray: '4 4',
                      strokeOpacity: 0.7,
                    }}
                    isAnimationActive={!shouldReduceMotion}
                    animationDuration={160}
                    content={<WattSummaryTooltip />}
                  />
                  <Area
                    type="monotone"
                    dataKey="wattageW"
                    name="Daya Masuk (W)"
                    stroke="#F59E0B"
                    strokeWidth={2}
                    fill={`url(#${gradId})`}
                    dot={
                      wattChartData.length <= 12
                        ? { r: 2.5, fill: '#FBBF24', strokeWidth: 0 }
                        : false
                    }
                    activeDot={{
                      r: 4.5,
                      fill: '#F59E0B',
                      stroke: '#0B0E15',
                      strokeWidth: 2,
                    }}
                    isAnimationActive={!shouldReduceMotion}
                    animationDuration={isLiveWattPolling ? 260 : 480}
                    animationEasing="ease-in-out"
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </TelemetryChartViewportShell>
        )}
      </div>

      {/* 80% Maximum Charging Capacity Limit Switch */}
      <ChargeLimit80Control
        isUsbConnected={isUsbConnected}
        isExecuting={isExecuting}
        isCrossOemNonXiaomi={isCrossOemNonXiaomi}
        currentLevelPct={levelPct}
        variant="inline-footer"
        onRunCommands={onRunCommands}
        onApplied={() => void onRefreshMetrics(true)}
      />

      {!hasAnyTelemetry && (
        <div className="rounded-lg border border-dashed border-slate-800 bg-[#090B10]/70 px-3.5 py-2.5 text-xs text-slate-400 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
          <span>
            {isUsbConnected
              ? 'Perangkat terhubung via USB. Klik "Audit Baterai" atau "Ukur Daya Cas" untuk membaca kesehatan sel & arus pengisian.'
              : 'Hubungkan HP Android via kabel USB ADB untuk membaca metrik kesehatan baterai, siklus pengisian, dan daya masuk secara langsung.'}
          </span>
          {isUsbConnected && (
            <button
              type="button"
              disabled={isExecuting}
              onClick={() => void onRefreshMetrics(false)}
              className="text-xs font-semibold text-emerald-300 hover:text-emerald-200 underline underline-offset-2 cursor-pointer self-start sm:self-auto shrink-0"
            >
              Baca Sensor Sekarang
            </button>
          )}
        </div>
      )}
    </motion.section>
  );
};
