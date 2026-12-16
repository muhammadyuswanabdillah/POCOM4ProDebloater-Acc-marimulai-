import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import { motion, MotionConfig, useReducedMotion } from 'motion/react';
import {
  BatteryCharging,
  Clock,
  Download,
  Flame,
  Gauge,
  Pause,
  Play,
  RefreshCw,
  RotateCcw,
  Usb,
  Zap,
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
import { ChargingTelemetrySample } from '../utils/webAdb';
import { downloadTextFile } from '../utils/scriptGenerator';
import { escapeCsvCell } from '../utils/security';
import {
  NumberTicker,
  PollingIntervalSelector,
  PulsingIndicatorDot,
  SpringAnimatedNumber,
  SpringProgressBar,
  TelemetryChartViewportShell,
  TelemetryStatBadge,
  formatIntervalShort,
  loadSavedPollIntervalMs,
  savePollIntervalMs,
} from './TelemetryMotionPrimitives';
import { useChargeLimit80 } from './ChargeLimit80Control';

const CHARGING_POLL_STORAGE_KEY = 'poco_charging_poll_ms_v1';

interface ChargingMonitorPanelProps {
  isUsbConnected: boolean;
  isExecuting: boolean;
  chargingSample: ChargingTelemetrySample | null;
  chargingHistory: ChargingTelemetrySample[];
  onConnectUsb: () => void;
  onSampleCharging: (silent?: boolean) => Promise<void> | void;
  onResetChargingHistory: () => void;
}

type ChargeChartMode = 'watt' | 'current' | 'level';
type ChargeWindowFilter = '5m' | '15m' | '30m' | 'all';

const WINDOW_DURATION_MS: Record<Exclude<ChargeWindowFilter, 'all'>, number> = {
  '5m': 5 * 60 * 1000,
  '15m': 15 * 60 * 1000,
  '30m': 30 * 60 * 1000,
};

interface ChartRow {
  idx: number;
  time: string;
  wattageW: number | null;
  currentMa: number | null;
  voltageV: number | null;
  batteryTempC: number | null;
  level: number | null;
  protocol: string;
}

function formatDurationShort(ms: number): string {
  if (!Number.isFinite(ms) || ms <= 0) return '0d';
  const sec = Math.round(ms / 1000);
  if (sec < 60) return `${sec}d`;
  const mins = Math.floor(sec / 60);
  const rem = sec % 60;
  return rem > 0 ? `${mins}m ${rem}d` : `${mins}m`;
}

interface ChargingTooltipProps {
  active?: boolean;
  payload?: Array<{ payload?: ChartRow }>;
  chartMode: ChargeChartMode;
}

const ChargingChartTooltip: React.FC<ChargingTooltipProps> = ({
  active,
  payload,
  chartMode,
}) => {
  if (!active || !payload || payload.length === 0) return null;
  const pt = payload[0]?.payload;
  if (!pt) return null;

  const turboRatioPct =
    pt.wattageW !== null
      ? Math.max(0, Math.min(100, (pt.wattageW / 33) * 100))
      : null;

  return (
    <motion.div
      key={`${chartMode}-${pt.idx}-${pt.time}`}
      initial={{ opacity: 0, y: 8, scale: 0.96 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{
        type: 'spring',
        stiffness: 430,
        damping: 28,
        mass: 0.7,
      }}
      className="rounded-xl border border-slate-700/90 border-t-amber-400/50 bg-[#080A0F]/95 backdrop-blur-md p-3.5 text-xs shadow-2xl space-y-2 min-w-[252px]"
    >
      <div className="flex items-center justify-between gap-3 border-b border-slate-800/90 pb-2">
        <div className="flex items-center gap-2">
          <span className="w-2 h-2 rounded-[2px] bg-amber-400 shrink-0" />
          <span className="font-mono font-semibold text-slate-100 tabular-nums">
            {pt.time}
          </span>
        </div>
        <span className="text-[11px] font-mono text-slate-400 tabular-nums">
          Sampel #{pt.idx}
        </span>
      </div>

      {pt.protocol && (
        <div className="text-[11px] font-mono text-amber-200 bg-amber-400/10 border border-amber-400/30 rounded px-2 py-1 truncate">
          {pt.protocol}
        </div>
      )}

      {turboRatioPct !== null && (
        <div className="space-y-1">
          <div className="flex items-center justify-between text-[10px] font-mono tabular-nums text-slate-400">
            <span>Rasio 33W Mi Turbo</span>
            <span className="text-amber-300 font-semibold">
              {turboRatioPct.toFixed(0)}%
            </span>
          </div>
          <SpringProgressBar
            percent={turboRatioPct}
            trackClassName="h-1.5 w-full rounded-full bg-slate-800/90 overflow-hidden"
            barClassName="h-full rounded-full bg-gradient-to-r from-sky-400 via-amber-400 to-emerald-400"
          />
        </div>
      )}

      <div className="space-y-1.5 font-mono text-[11px] tabular-nums">
        <div className="flex items-center justify-between gap-4">
          <span className="inline-flex items-center gap-1.5 text-slate-400">
            <span className="w-2.5 h-0.5 bg-amber-400 inline-block" />
            <span>Daya Masuk</span>
          </span>
          <span className="font-semibold text-amber-300">
            {pt.wattageW !== null ? `${pt.wattageW.toFixed(1)} W` : '-'}
          </span>
        </div>
        <div className="flex items-center justify-between gap-4">
          <span className="inline-flex items-center gap-1.5 text-slate-400">
            <span className="w-2.5 h-0.5 bg-purple-400 inline-block" />
            <span>Arus / Voltase</span>
          </span>
          <span className="text-slate-200">
            {pt.currentMa !== null ? `${pt.currentMa} mA` : '-'}
            {pt.voltageV !== null ? ` · ${pt.voltageV.toFixed(2)}V` : ''}
          </span>
        </div>
        <div className="flex items-center justify-between gap-4">
          <span className="inline-flex items-center gap-1.5 text-slate-400">
            <span className="w-2.5 h-0.5 bg-emerald-400 inline-block" />
            <span>Level Baterai</span>
          </span>
          <span className="font-semibold text-emerald-400">
            {pt.level !== null ? `${pt.level}%` : '-'}
          </span>
        </div>
        <div className="flex items-center justify-between gap-4">
          <span className="inline-flex items-center gap-1.5 text-slate-400">
            <span className="w-2.5 h-0.5 bg-sky-400 inline-block" />
            <span>Suhu Baterai</span>
          </span>
          <span
            className={`font-semibold ${
              (pt.batteryTempC ?? 0) >= 43 ? 'text-red-400' : 'text-sky-300'
            }`}
          >
            {pt.batteryTempC !== null ? `${pt.batteryTempC.toFixed(1)} °C` : '-'}
          </span>
        </div>
      </div>
    </motion.div>
  );
};

export const ChargingMonitorPanel: React.FC<ChargingMonitorPanelProps> = ({
  isUsbConnected,
  isExecuting,
  chargingSample,
  chargingHistory,
  onConnectUsb,
  onSampleCharging,
  onResetChargingHistory,
}) => {
  const tabGroupId = useId();
  const shouldReduceMotion = Boolean(useReducedMotion());
  const [chargeLimit80Enabled] = useChargeLimit80();
  const [chartMode, setChartMode] = useState<ChargeChartMode>('watt');
  const [windowFilter, setWindowFilter] = useState<ChargeWindowFilter>('30m');
  const [isAutoPolling, setIsAutoPolling] = useState(false);
  const [pollIntervalMs, setPollIntervalMs] = useState<number>(() =>
    loadSavedPollIntervalMs(CHARGING_POLL_STORAGE_KEY, 3000, 500, 30000)
  );

  const sampleRef = useRef(onSampleCharging);
  sampleRef.current = onSampleCharging;
  const pollingInFlightRef = useRef(false);

  const handleChangePollInterval = (nextMs: number) => {
    setPollIntervalMs(nextMs);
    savePollIntervalMs(CHARGING_POLL_STORAGE_KEY, nextMs);
  };

  useEffect(() => {
    if (!isUsbConnected) {
      setIsAutoPolling(false);
    }
  }, [isUsbConnected]);

  useEffect(() => {
    if (!isAutoPolling || !isUsbConnected) return;
    let active = true;
    const poll = async () => {
      if (!active || pollingInFlightRef.current) return;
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
  }, [isAutoPolling, isUsbConnected, pollIntervalMs]);

  const filteredHistory = useMemo(() => {
    if (windowFilter === 'all' || chargingHistory.length === 0) {
      return chargingHistory;
    }
    const latestMs =
      chargingHistory[chargingHistory.length - 1]?.capturedAtMs ?? Date.now();
    const cutoff = latestMs - WINDOW_DURATION_MS[windowFilter];
    return chargingHistory.filter((item) => item.capturedAtMs >= cutoff);
  }, [chargingHistory, windowFilter]);

  const chartData = useMemo<ChartRow[]>(() => {
    return filteredHistory.map((item, idx) => ({
      idx: idx + 1,
      time: item.timestamp,
      wattageW: item.wattageW,
      currentMa: item.currentMa !== null ? Math.abs(item.currentMa) : null,
      voltageV:
        item.voltageMv !== null
          ? Math.round((item.voltageMv / 1000) * 100) / 100
          : null,
      batteryTempC: item.batteryTempC,
      level: item.level,
      protocol: item.chargeProtocol,
    }));
  }, [filteredHistory]);

  const stats = useMemo(() => {
    const watts = filteredHistory
      .map((s) => s.wattageW)
      .filter((v): v is number => v !== null && Number.isFinite(v));
    const temps = filteredHistory
      .map((s) => s.batteryTempC)
      .filter((v): v is number => v !== null && Number.isFinite(v));
    const levels = filteredHistory
      .map((s) => s.level)
      .filter((v): v is number => v !== null && Number.isFinite(v));

    const peakW = watts.length > 0 ? Math.max(...watts) : null;
    const avgW =
      watts.length > 0
        ? Math.round((watts.reduce((a, b) => a + b, 0) / watts.length) * 10) / 10
        : null;
    const peakTemp = temps.length > 0 ? Math.max(...temps) : null;
    const levelDelta =
      levels.length >= 2 ? levels[levels.length - 1] - levels[0] : null;
    const spanMs =
      filteredHistory.length >= 2
        ? filteredHistory[filteredHistory.length - 1].capturedAtMs -
          filteredHistory[0].capturedAtMs
        : 0;

    return {
      peakW,
      avgW,
      peakTemp,
      levelDelta,
      spanLabel: formatDurationShort(spanMs),
    };
  }, [filteredHistory]);

  const latest =
    chargingSample ??
    (chargingHistory.length > 0
      ? chargingHistory[chargingHistory.length - 1]
      : null);

  const samplePulseKey =
    latest?.capturedAtMs ?? latest?.timestamp ?? chargingHistory.length;
  const liveChartAnimDuration = isAutoPolling
    ? Math.max(180, Math.min(360, Math.round(pollIntervalMs * 0.25)))
    : 520;

  const handleExportCsv = () => {
    if (filteredHistory.length === 0) return;
    const header = [
      'Waktu',
      'Level (%)',
      'Daya (W)',
      'Arus (mA)',
      'Tegangan (mV)',
      'Suhu Baterai (C)',
      'Status',
      'Protokol',
    ]
      .map(escapeCsvCell)
      .join(',');

    const lines = filteredHistory.map((item) =>
      [
        item.timestamp,
        item.level ?? '',
        item.wattageW !== null ? item.wattageW.toFixed(1) : '',
        item.currentMa ?? '',
        item.voltageMv ?? '',
        item.batteryTempC !== null ? item.batteryTempC.toFixed(1) : '',
        item.statusText,
        item.chargeProtocol,
      ]
        .map((v) => escapeCsvCell(String(v)))
        .join(',')
    );

    downloadTextFile(
      `poco-m4-pro-charging-33w-${Date.now()}.csv`,
      [header, ...lines].join('\n')
    );
  };

  const isLiveOrCharging = Boolean(
    (isAutoPolling && isUsbConnected) ||
      latest?.isCharging ||
      latest?.isFastCharging
  );

  return (
    <MotionConfig reducedMotion="user">
      <div
        className={`relative overflow-hidden border bg-[#0D1018] rounded-xl p-5 space-y-4 transition-colors duration-300 ${
          isAutoPolling && isUsbConnected
            ? 'border-amber-400/45 shadow-[0_0_28px_-14px_rgba(251,191,36,0.38)]'
            : latest?.isCharging
            ? 'border-amber-400/35 shadow-[0_0_24px_-14px_rgba(251,191,36,0.28)]'
            : 'border-slate-800'
        }`}
      >
      {isLiveOrCharging && !shouldReduceMotion && (
        <>
          <motion.div
            aria-hidden="true"
            animate={{ opacity: [0.12, 0.35, 0.12], scale: [0.98, 1.03, 0.98] }}
            transition={{
              duration: isAutoPolling || latest?.isFastCharging ? 2.0 : 3.0,
              repeat: Infinity,
              ease: 'easeInOut',
            }}
            className="pointer-events-none absolute -top-24 right-12 h-44 w-72 rounded-full bg-amber-400/15 blur-3xl"
          />
          <motion.div
            aria-hidden="true"
            animate={{ opacity: [0.3, 0.9, 0.3] }}
            transition={{
              duration: isAutoPolling || latest?.isFastCharging ? 1.8 : 2.8,
              repeat: Infinity,
              ease: 'easeInOut',
            }}
            className="pointer-events-none absolute inset-x-0 top-0 h-[1.5px] bg-gradient-to-r from-transparent via-amber-400/80 to-transparent"
          />
        </>
      )}
      <div className="relative flex flex-col lg:flex-row lg:items-start lg:justify-between gap-3 pb-3 border-b border-slate-800/80">
        <div>
          <div className="flex flex-wrap items-center gap-x-2 text-xs text-slate-400">
            <span className="inline-flex items-center gap-1.5 font-medium text-amber-300">
              <Zap className="w-3.5 h-3.5" />
              <span>Monitor Pengisian Daya 33W &amp; Kesehatan Baterai</span>
            </span>
            <span aria-hidden="true">·</span>
            <TelemetryStatBadge
              accent={isAutoPolling && isUsbConnected ? 'emerald' : 'amber'}
              pulse={filteredHistory.length > 0 || (isAutoPolling && isUsbConnected)}
              pulseSpeed={isAutoPolling && isUsbConnected ? 'fast' : 'slow'}
              className="font-mono"
            >
              <NumberTicker value={filteredHistory.length} decimals={0} />
              <span>sampel ({stats.spanLabel})</span>
            </TelemetryStatBadge>
          </div>
          <h3 className="text-base font-semibold text-slate-100 mt-1">
            Grafik Kecepatan Pengisian &amp; Turbo Charge (Watt, Arus &amp; Suhu)
          </h3>
          <p className="text-xs text-slate-400 mt-1 max-w-3xl leading-relaxed">
            Pantau daya pengisian real-time dari sensor kernel baterai dan USB PMIC perangkat Android Anda untuk mengecek kestabilan output adapter/kabel charger serta memantau suhu pengisian agar baterai tetap awet.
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
                    <span>Pantau Live 33W</span>
                  </>
                )}
              </button>
              <button
                type="button"
                disabled={isExecuting}
                onClick={() => void onSampleCharging(false)}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-slate-700 bg-[#0B0E15] text-slate-200 hover:border-amber-400/70 transition-colors cursor-pointer disabled:opacity-45 whitespace-nowrap"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Ukur Sekali</span>
              </button>
            </>
          )}

          {filteredHistory.length > 0 && (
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
                onClick={onResetChargingHistory}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-slate-700 bg-[#0B0E15] text-slate-300 hover:border-red-400/60 hover:text-red-300 transition-colors cursor-pointer whitespace-nowrap"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Reset</span>
              </button>
            </>
          )}
        </div>
      </div>

      {/* Live KPI Readout */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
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
          className={`group relative overflow-hidden rounded-lg border bg-[#0B0E15] p-3.5 space-y-1 transition-[border-color,box-shadow,background-color] duration-250 ease-out hover:border-amber-400/50 hover:bg-[#0E131C] hover:shadow-[0_12px_26px_-12px_rgba(245,158,11,0.22)] ${
            isLiveOrCharging
              ? 'border-amber-400/40 shadow-[0_0_18px_-11px_rgba(251,191,36,0.45)]'
              : 'border-slate-800'
          }`}
        >
          {isLiveOrCharging && !shouldReduceMotion && (
            <motion.div
              aria-hidden="true"
              animate={{ opacity: [0.28, 0.9, 0.28] }}
              transition={{ duration: 1.6, repeat: Infinity, ease: 'easeInOut' }}
              className="pointer-events-none absolute inset-x-0 top-0 h-[1.5px] bg-gradient-to-r from-transparent via-amber-400/85 to-transparent"
            />
          )}
          <div className="pointer-events-none absolute inset-x-0 top-0 h-[1px] bg-gradient-to-r from-transparent via-amber-400/75 to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-300" />
          <div className="flex items-center justify-between text-[11px] text-slate-400">
            <span className="inline-flex items-center gap-1.5">
              <PulsingIndicatorDot
                accent="amber"
                pulse={isAutoPolling && isUsbConnected}
                speed="fast"
              />
              <span>Daya Pengisian</span>
            </span>
            <Zap className="w-3.5 h-3.5 text-amber-400 transition-transform duration-200 ease-out group-hover:scale-110 group-hover:-rotate-3" />
          </div>
          <div className="text-xl font-display font-bold font-mono tabular-nums text-amber-300 transition-colors duration-200 group-hover:text-amber-200">
            <SpringAnimatedNumber
              value={latest?.wattageW}
              decimals={1}
              suffix=" W"
            />
          </div>
          <div className="text-[11px] text-slate-400 truncate">
            {latest?.chargeProtocol ?? 'Belum disampel'}
          </div>
          {latest?.maxNegotiatedWattW !== null &&
            latest?.maxNegotiatedWattW !== undefined && (
              <div className="text-[10px] font-mono tabular-nums text-sky-300 truncate">
                Maks Negosiasi: {latest.maxNegotiatedWattW.toFixed(1)} W
              </div>
            )}
        </motion.div>

        <motion.div
          initial={{ opacity: 0, y: 12, scale: 0.98 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          transition={{
            type: 'spring',
            stiffness: 340,
            damping: 26,
            mass: 0.85,
            delay: 0.04,
          }}
          whileHover={{
            y: -3,
            scale: 1.012,
            transition: { type: 'spring', stiffness: 420, damping: 26 },
          }}
          whileTap={{ scale: 0.992, transition: { duration: 0.1 } }}
          className="group relative overflow-hidden rounded-lg border border-slate-800 bg-[#0B0E15] p-3.5 space-y-1 transition-[border-color,box-shadow,background-color] duration-250 ease-out hover:border-sky-400/50 hover:bg-[#0E131C] hover:shadow-[0_12px_26px_-12px_rgba(56,189,248,0.22)]"
        >
          <div className="pointer-events-none absolute inset-x-0 top-0 h-[1px] bg-gradient-to-r from-transparent via-sky-400/75 to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-300" />
          <div className="flex items-center justify-between text-[11px] text-slate-400">
            <span className="inline-flex items-center gap-1.5">
              <PulsingIndicatorDot
                accent="sky"
                pulse={isAutoPolling && isUsbConnected}
                speed="normal"
              />
              <span>Arus &amp; Tegangan</span>
            </span>
            <Gauge className="w-3.5 h-3.5 text-sky-400 transition-transform duration-200 ease-out group-hover:scale-110 group-hover:-rotate-3" />
          </div>
          <div className="text-xl font-display font-bold font-mono tabular-nums text-slate-100 transition-colors duration-200 group-hover:text-white">
            <SpringAnimatedNumber
              value={latest?.currentMa}
              decimals={0}
              suffix=" mA"
            />
          </div>
          <div className="text-[11px] font-mono tabular-nums text-slate-400">
            {latest?.voltageMv
              ? `${(latest.voltageMv / 1000).toFixed(2)} V · ${latest.usbTypeRaw}`
              : 'Menunggu bacaan USB/AC'}
          </div>
        </motion.div>

        <motion.div
          initial={{ opacity: 0, y: 12, scale: 0.98 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          transition={{
            type: 'spring',
            stiffness: 340,
            damping: 26,
            mass: 0.85,
            delay: 0.08,
          }}
          whileHover={{
            y: -3,
            scale: 1.012,
            transition: { type: 'spring', stiffness: 420, damping: 26 },
          }}
          whileTap={{ scale: 0.992, transition: { duration: 0.1 } }}
          className="group relative overflow-hidden rounded-lg border border-slate-800 bg-[#0B0E15] p-3.5 space-y-1 transition-[border-color,box-shadow,background-color] duration-250 ease-out hover:border-emerald-500/45 hover:bg-[#0E131C] hover:shadow-[0_12px_26px_-12px_rgba(16,185,129,0.22)]"
        >
          <div className="pointer-events-none absolute inset-x-0 top-0 h-[1px] bg-gradient-to-r from-transparent via-emerald-400/75 to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-300" />
          <div className="flex items-center justify-between text-[11px] text-slate-400">
            <span className="inline-flex items-center gap-1.5">
              <PulsingIndicatorDot
                accent="emerald"
                pulse={isAutoPolling && isUsbConnected}
                speed="slow"
              />
              <span>Level &amp; Kesehatan</span>
            </span>
            <BatteryCharging className="w-3.5 h-3.5 text-emerald-400 transition-transform duration-200 ease-out group-hover:scale-110 group-hover:-rotate-3" />
          </div>
          <div className="text-xl font-display font-bold font-mono tabular-nums text-emerald-400 transition-colors duration-200 group-hover:text-emerald-300">
            <SpringAnimatedNumber
              value={latest?.level}
              decimals={0}
              suffix="%"
            />
            {stats.levelDelta !== null && stats.levelDelta !== 0 && (
              <span className="text-xs ml-1.5 text-slate-300">
                ({stats.levelDelta > 0 ? `+${stats.levelDelta}%` : `${stats.levelDelta}%`})
              </span>
            )}
          </div>
          <div className="text-[11px] font-mono tabular-nums text-slate-400">
            {latest?.healthPercent !== null && latest?.healthPercent !== undefined
              ? `Health ${latest.healthPercent}% (~${latest.estimatedFullMah ?? '-'} mAh)`
              : `Desain ${latest?.designCapacityMah ?? 5000} mAh`}
          </div>
        </motion.div>

        <motion.div
          initial={{ opacity: 0, y: 12, scale: 0.98 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          transition={{
            type: 'spring',
            stiffness: 340,
            damping: 26,
            mass: 0.85,
            delay: 0.12,
          }}
          whileHover={{
            y: -3,
            scale: 1.012,
            transition: { type: 'spring', stiffness: 420, damping: 26 },
          }}
          whileTap={{ scale: 0.992, transition: { duration: 0.1 } }}
          className="group relative overflow-hidden rounded-lg border border-slate-800 bg-[#0B0E15] p-3.5 space-y-1 transition-[border-color,box-shadow,background-color] duration-250 ease-out hover:border-red-400/45 hover:bg-[#0E131C] hover:shadow-[0_12px_26px_-12px_rgba(248,113,113,0.2)]"
        >
          <div className="pointer-events-none absolute inset-x-0 top-0 h-[1px] bg-gradient-to-r from-transparent via-red-400/75 to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-300" />
          <div className="flex items-center justify-between text-[11px] text-slate-400">
            <span className="inline-flex items-center gap-1.5">
              <PulsingIndicatorDot
                accent="red"
                pulse={(latest?.batteryTempC ?? 0) >= 40 || (isAutoPolling && isUsbConnected)}
                speed={(latest?.batteryTempC ?? 0) >= 40 ? 'fast' : 'slow'}
              />
              <span>Suhu &amp; Siklus</span>
            </span>
            <Flame className="w-3.5 h-3.5 text-red-400 transition-transform duration-200 ease-out group-hover:scale-110 group-hover:-rotate-3" />
          </div>
          <div className="text-xl font-display font-bold font-mono tabular-nums text-slate-100 transition-colors duration-200 group-hover:text-white">
            <NumberTicker
              value={latest?.batteryTempC}
              decimals={1}
              locale={undefined}
              suffix=" °C"
              highlightOnChange
            />
          </div>
          <div className="text-[11px] font-mono tabular-nums text-slate-400 flex flex-wrap items-center gap-x-1">
            <span>Puncak:</span>
            <NumberTicker
              value={stats.peakW}
              decimals={1}
              locale={undefined}
              suffix="W"
              fallback="-"
            />
            <span>· Siklus:</span>
            <NumberTicker
              value={latest?.cycleCount}
              decimals={0}
              suffix="x"
              fallback="-"
            />
          </div>
        </motion.div>
      </div>

      {/* Mode, Polling & Window Controls */}
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="inline-flex flex-wrap gap-1 p-1 rounded-lg bg-[#0B0E15] border border-slate-800 self-start">
          {(
            [
              { id: 'watt', label: 'Daya (Watt) & Suhu' },
              { id: 'current', label: 'Arus (mA) & Tegangan' },
              { id: 'level', label: 'Kenaikan Level (%)' },
            ] as const
          ).map((tab) => {
            const active = chartMode === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setChartMode(tab.id)}
                className={`relative px-2.5 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                  active
                    ? 'text-slate-950'
                    : 'text-slate-400 hover:text-slate-100'
                }`}
              >
                {active && (
                  <motion.span
                    layoutId={`charging-mode-pill-${tabGroupId}`}
                    transition={{
                      type: 'spring',
                      stiffness: 480,
                      damping: 34,
                      mass: 0.75,
                    }}
                    className="absolute inset-0 rounded-md bg-amber-400"
                  />
                )}
                <span className="relative z-10">{tab.label}</span>
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <PollingIntervalSelector
            intervalMs={pollIntervalMs}
            onChangeIntervalMs={handleChangePollInterval}
            presetsMs={[1000, 2000, 3000, 5000, 10000]}
            minMs={500}
            maxMs={30000}
            isLive={isAutoPolling}
            accent="amber"
            compact
            samplePulseKey={samplePulseKey}
          />

          <div className="inline-flex items-center gap-1 p-1 rounded-lg bg-[#0B0E15] border border-slate-800 self-start">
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
                      layoutId={`charging-window-pill-${tabGroupId}`}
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

      {/* Interactive Recharts Graph */}
      {chartData.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-800 bg-[#0B0E15] py-10 px-4 text-center space-y-2">
          <p className="text-xs text-slate-300">
            Belum ada data kurva pengisian daya yang terekam.
          </p>
          <p className="text-[11px] text-slate-500 max-w-md mx-auto">
            Hubungkan perangkat Android Anda via USB atau Wi-Fi ADB, colokkan charger (atau gunakan USB port berdaya tinggi), lalu klik <strong className="text-amber-300">Pantau Live 33W</strong>.
          </p>
        </div>
      ) : (
        <TelemetryChartViewportShell
          isLive={isAutoPolling}
          intervalMs={pollIntervalMs}
          samplePulseKey={samplePulseKey}
          accent="amber"
          className="rounded-xl border border-slate-800 bg-[#0B0E15] p-3.5"
        >
          <div className="h-64 w-full cursor-crosshair">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart
                key={`${chartMode}-${windowFilter}`}
                data={chartData}
                margin={{ top: 10, right: 12, left: -12, bottom: 0 }}
              >
                <defs>
                  <linearGradient id="chargeWattFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#F59E0B" stopOpacity={0.35} />
                    <stop offset="95%" stopColor="#F59E0B" stopOpacity={0.02} />
                  </linearGradient>
                  <linearGradient id="chargeLevelFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#10B981" stopOpacity={0.3} />
                    <stop offset="95%" stopColor="#10B981" stopOpacity={0.02} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#1E293B" />
                <XAxis
                  dataKey="time"
                  tick={{ fill: '#94A3B8', fontSize: 10 }}
                  stroke="#334155"
                  minTickGap={22}
                />

                {chartMode === 'watt' && (
                  <>
                    <YAxis
                      yAxisId="left"
                      domain={[0, 38]}
                      tick={{ fill: '#FBBF24', fontSize: 10 }}
                      stroke="#334155"
                      unit="W"
                    />
                    <YAxis
                      yAxisId="right"
                      orientation="right"
                      domain={[20, 50]}
                      tick={{ fill: '#38BDF8', fontSize: 10 }}
                      stroke="#334155"
                      unit="°"
                    />
                    <ReferenceLine
                      yAxisId="left"
                      y={33}
                      stroke="#F59E0B"
                      strokeDasharray="4 4"
                      label={{
                        value: '33W Turbo',
                        position: 'insideTopRight',
                        fill: '#FBBF24',
                        fontSize: 10,
                      }}
                    />
                    <ReferenceLine
                      yAxisId="left"
                      y={18}
                      stroke="#38BDF8"
                      strokeDasharray="3 3"
                      label={{
                        value: '18W Fast',
                        position: 'insideBottomRight',
                        fill: '#38BDF8',
                        fontSize: 10,
                      }}
                    />
                    <Area
                      yAxisId="left"
                      type="monotone"
                      dataKey="wattageW"
                      name="Daya (W)"
                      stroke="#F59E0B"
                      strokeWidth={2}
                      fill="url(#chargeWattFill)"
                      activeDot={{
                        r: 5,
                        fill: '#F59E0B',
                        stroke: '#0B0E15',
                        strokeWidth: 2,
                      }}
                      connectNulls
                      isAnimationActive={true}
                      animationDuration={liveChartAnimDuration}
                      animationEasing="ease-in-out"
                    />
                    <Line
                      yAxisId="right"
                      type="monotone"
                      dataKey="batteryTempC"
                      name="Suhu Baterai (°C)"
                      stroke="#38BDF8"
                      strokeWidth={2}
                      dot={false}
                      activeDot={{
                        r: 4.5,
                        fill: '#38BDF8',
                        stroke: '#0B0E15',
                        strokeWidth: 2,
                      }}
                      connectNulls
                      isAnimationActive={true}
                      animationDuration={liveChartAnimDuration}
                      animationEasing="ease-in-out"
                    />
                  </>
                )}

                {chartMode === 'current' && (
                  <>
                    <YAxis
                      yAxisId="left"
                      tick={{ fill: '#FBBF24', fontSize: 10 }}
                      stroke="#334155"
                    />
                    <YAxis
                      yAxisId="right"
                      orientation="right"
                      domain={[3.2, 5.2]}
                      tick={{ fill: '#A855F7', fontSize: 10 }}
                      stroke="#334155"
                      unit="V"
                    />
                    <Area
                      yAxisId="left"
                      type="monotone"
                      dataKey="currentMa"
                      name="Arus (mA)"
                      stroke="#F59E0B"
                      strokeWidth={2}
                      fill="url(#chargeWattFill)"
                      activeDot={{
                        r: 5,
                        fill: '#F59E0B',
                        stroke: '#0B0E15',
                        strokeWidth: 2,
                      }}
                      connectNulls
                      isAnimationActive={true}
                      animationDuration={liveChartAnimDuration}
                      animationEasing="ease-in-out"
                    />
                    <Line
                      yAxisId="right"
                      type="monotone"
                      dataKey="voltageV"
                      name="Tegangan (V)"
                      stroke="#C084FC"
                      strokeWidth={2}
                      dot={false}
                      activeDot={{
                        r: 4.5,
                        fill: '#C084FC',
                        stroke: '#0B0E15',
                        strokeWidth: 2,
                      }}
                      connectNulls
                      isAnimationActive={true}
                      animationDuration={liveChartAnimDuration}
                      animationEasing="ease-in-out"
                    />
                  </>
                )}

                {chartMode === 'level' && (
                  <>
                    <YAxis
                      yAxisId="left"
                      domain={[0, 100]}
                      tick={{ fill: '#34D399', fontSize: 10 }}
                      stroke="#334155"
                      unit="%"
                    />
                    <YAxis
                      yAxisId="right"
                      orientation="right"
                      domain={[20, 50]}
                      tick={{ fill: '#F87171', fontSize: 10 }}
                      stroke="#334155"
                      unit="°"
                    />
                    {chargeLimit80Enabled && (
                      <ReferenceLine
                        yAxisId="left"
                        y={80}
                        stroke="#34D399"
                        strokeDasharray="4 4"
                        label={{
                          value: 'Batas 80%',
                          position: 'insideTopRight',
                          fill: '#34D399',
                          fontSize: 10,
                        }}
                      />
                    )}
                    <Area
                      yAxisId="left"
                      type="monotone"
                      dataKey="level"
                      name="Level Baterai (%)"
                      stroke="#10B981"
                      strokeWidth={2}
                      fill="url(#chargeLevelFill)"
                      activeDot={{
                        r: 5,
                        fill: '#10B981',
                        stroke: '#0B0E15',
                        strokeWidth: 2,
                      }}
                      connectNulls
                      isAnimationActive={true}
                      animationDuration={liveChartAnimDuration}
                      animationEasing="ease-in-out"
                    />
                    <Line
                      yAxisId="right"
                      type="monotone"
                      dataKey="batteryTempC"
                      name="Suhu Baterai (°C)"
                      stroke="#F87171"
                      strokeWidth={1.8}
                      dot={false}
                      activeDot={{
                        r: 4.5,
                        fill: '#F87171',
                        stroke: '#0B0E15',
                        strokeWidth: 2,
                      }}
                      connectNulls
                      isAnimationActive={true}
                      animationDuration={liveChartAnimDuration}
                      animationEasing="ease-in-out"
                    />
                  </>
                )}

                <Tooltip
                  cursor={{
                    stroke: '#F59E0B',
                    strokeWidth: 1,
                    strokeDasharray: '4 4',
                    strokeOpacity: 0.7,
                  }}
                  isAnimationActive={true}
                  animationDuration={180}
                  animationEasing="ease-out"
                  wrapperStyle={{
                    outline: 'none',
                    pointerEvents: 'none',
                    transition:
                      'transform 140ms cubic-bezier(0.16, 1, 0.3, 1), opacity 140ms ease',
                  }}
                  content={<ChargingChartTooltip chartMode={chartMode} />}
                />
                {chartData.length > 8 && (
                  <Brush
                    dataKey="time"
                    height={20}
                    stroke="#F59E0B"
                    fill="#090B10"
                    travellerWidth={8}
                  />
                )}
              </ComposedChart>
            </ResponsiveContainer>
          </div>
          {stats.avgW !== null && (
            <div className="flex flex-wrap items-center justify-between gap-2 pt-2.5 mt-2 border-t border-slate-800/70 text-[11px] font-mono tabular-nums text-slate-400">
              <span>
                Rata-rata daya: <strong className="text-amber-300">{stats.avgW.toFixed(1)} W</strong> · Puncak:{' '}
                <strong className="text-amber-300">
                  {stats.peakW !== null ? `${stats.peakW.toFixed(1)} W` : '-'}
                </strong>
              </span>
              <span>
                Suhu puncak pengisian:{' '}
                <strong className="text-sky-300">
                  {stats.peakTemp !== null ? `${stats.peakTemp.toFixed(1)} °C` : '-'}
                </strong>
              </span>
            </div>
          )}
        </TelemetryChartViewportShell>
      )}
    </div>
    </MotionConfig>
  );
};
