import React, { useId, useMemo, useState } from 'react';
import { AnimatePresence, motion, MotionConfig } from 'motion/react';
import {
  Activity,
  AreaChart as AreaChartIcon,
  Download,
  Flame,
  Gauge,
  Play,
  RotateCcw,
  Timer,
} from 'lucide-react';
import {
  Area,
  Bar,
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
import {
  SurfaceFlingerFloatingSample,
  ThermalFpsSnapshot,
} from '../utils/webAdb';
import { downloadTextFile } from '../utils/scriptGenerator';
import {
  getThermalPulseClassName,
  isThermalPulseTriggered,
  useThermalPulseSettings,
} from '../utils/thermalAlertSettings';
import { useProcessNotification } from './ProcessNotificationContext';
import { CustomFpsTarget } from './FloatingFpsOverlay';
import {
  NumberTicker,
  PulsingIndicatorDot,
  SpringAnimatedNumber,
  SpringProgressBar,
  TELEMETRY_LAYOUT_SPRING,
  TelemetryChartViewportShell,
  TelemetryStatBadge,
  TelemetryTooltipSection,
  TelemetryTooltipShell,
} from './TelemetryMotionPrimitives';

interface FpsHistoryChartPanelProps {
  floatingFpsHistory: SurfaceFlingerFloatingSample[];
  thermalHistory: ThermalFpsSnapshot[];
  isFloatingFpsOpen: boolean;
  isFloatingFpsPolling: boolean;
  targetFpsLimit: CustomFpsTarget;
  onChangeTargetFpsLimit: (target: CustomFpsTarget) => void;
  onStartLiveSurfaceFps: () => void;
  onSampleSurfaceFpsOnce: () => void;
  onResetFpsHistory: () => void;
  isExecuting: boolean;
}

type ChartMode = 'fps' | 'frametime' | 'thermal';
type WindowFilter = '20' | '45' | 'all';

interface FpsChartPoint {
  index: number;
  time: string;
  fps: number | null;
  onePercentLowFps: number | null;
  frameTimeMs: number | null;
  worstFrameTimeMs: number | null;
  jankFramesCount: number;
  targetRefreshHz: number | null;
  socTempC: number | null;
  batteryTempC: number | null;
  cpuBigMhz: number | null;
  activePackage: string | null;
  layerKind: string;
}

interface CustomTooltipProps {
  active?: boolean;
  payload?: Array<{ payload?: FpsChartPoint }>;
  chartMode: ChartMode;
  targetHz: number;
  targetBudgetMs: number;
  thresholdC: number;
}

const FpsChartTooltip: React.FC<CustomTooltipProps> = ({
  active,
  payload,
  chartMode,
  targetHz,
  targetBudgetMs,
  thresholdC,
}) => {
  if (!active || !payload || payload.length === 0) return null;
  const pt = payload[0]?.payload;
  if (!pt) return null;

  const fpsRatioPct =
    pt.fps !== null && targetHz > 0
      ? Math.max(0, Math.min(100, (pt.fps / targetHz) * 100))
      : null;

  const isThermalOver =
    chartMode === 'thermal' &&
    pt.socTempC !== null &&
    pt.socTempC >= thresholdC;

  return (
    <TelemetryTooltipShell
      accent={isThermalOver ? 'red' : 'amber'}
      className="min-w-[258px]"
    >
      <motion.div
        layout="position"
        className="flex items-center justify-between gap-3 border-b border-slate-800/90 pb-2"
      >
        <div className="flex items-center gap-2">
          <span
            className={`w-2 h-2 rounded-[2px] shrink-0 ${
              isThermalOver ? 'bg-red-400' : 'bg-amber-400'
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

      <AnimatePresence mode="popLayout" initial={false}>
        {pt.activePackage && (
          <TelemetryTooltipSection
            sectionKey={`pkg-${pt.activePackage}`}
            className="text-[11px] font-mono text-amber-300 truncate max-w-[240px] bg-amber-400/10 border border-amber-400/30 rounded px-2 py-1"
          >
            {pt.activePackage}
          </TelemetryTooltipSection>
        )}

        {chartMode === 'fps' && fpsRatioPct !== null && (
          <TelemetryTooltipSection
            sectionKey="fps-ratio"
            className="space-y-1"
          >
            <div className="flex items-center justify-between text-[10px] font-mono tabular-nums text-slate-400">
              <span>Pencapaian Target ({targetHz} Hz)</span>
              <span className="text-amber-300 font-semibold">
                <SpringAnimatedNumber
                  value={fpsRatioPct}
                  decimals={0}
                  suffix="%"
                  stiffness={280}
                  damping={24}
                  mass={0.6}
                />
              </span>
            </div>
            <SpringProgressBar
              percent={fpsRatioPct}
              trackClassName="h-1.5 w-full rounded-full bg-slate-800/90 overflow-hidden"
              barClassName="h-full rounded-full bg-gradient-to-r from-amber-500 to-emerald-400"
            />
          </TelemetryTooltipSection>
        )}
      </AnimatePresence>

      <motion.div
        layout="position"
        className="space-y-1.5 font-mono text-[11px] tabular-nums"
      >
        {chartMode === 'fps' && (
          <>
            <div className="flex items-center justify-between gap-4">
              <span className="inline-flex items-center gap-1.5 text-slate-400">
                <span className="w-2.5 h-0.5 bg-amber-400 inline-block" />
                <span>FPS Aktual</span>
              </span>
              <span className="font-semibold text-amber-300">
                <SpringAnimatedNumber
                  value={pt.fps}
                  decimals={0}
                  suffix=" FPS"
                  stiffness={280}
                  damping={24}
                  mass={0.6}
                />
              </span>
            </div>
            <div className="flex items-center justify-between gap-4">
              <span className="inline-flex items-center gap-1.5 text-slate-400">
                <span className="w-2.5 h-0.5 bg-sky-400 inline-block" />
                <span>1% Low FPS</span>
              </span>
              <span className="font-semibold text-sky-400">
                <SpringAnimatedNumber
                  value={pt.onePercentLowFps}
                  decimals={0}
                  suffix=" FPS"
                  stiffness={280}
                  damping={24}
                  mass={0.6}
                />
              </span>
            </div>
            <div className="flex items-center justify-between gap-4">
              <span className="text-slate-400 pl-4">Frame Time</span>
              <span className="text-slate-200">
                <SpringAnimatedNumber
                  value={pt.frameTimeMs}
                  decimals={1}
                  suffix=" ms"
                  stiffness={280}
                  damping={24}
                  mass={0.6}
                />
              </span>
            </div>
            <div className="flex items-center justify-between gap-4 pt-1 border-t border-slate-800/80">
              <span className="text-slate-400">Jank / Target</span>
              <span
                className={
                  pt.jankFramesCount > 0 ? 'text-rose-300' : 'text-emerald-300'
                }
              >
                {pt.jankFramesCount} jank · {pt.targetRefreshHz ?? '-'} Hz
              </span>
            </div>
          </>
        )}

        {chartMode === 'frametime' && (
          <>
            <div className="flex items-center justify-between gap-4">
              <span className="inline-flex items-center gap-1.5 text-slate-400">
                <span className="w-2.5 h-0.5 bg-amber-400 inline-block" />
                <span>Avg Frame Time</span>
              </span>
              <span
                className={`font-semibold ${
                  (pt.frameTimeMs ?? 0) > targetBudgetMs
                    ? 'text-amber-300'
                    : 'text-emerald-400'
                }`}
              >
                <SpringAnimatedNumber
                  value={pt.frameTimeMs}
                  decimals={1}
                  suffix=" ms"
                  stiffness={280}
                  damping={24}
                  mass={0.6}
                />
              </span>
            </div>
            <div className="flex items-center justify-between gap-4">
              <span className="inline-flex items-center gap-1.5 text-slate-400">
                <span className="w-2.5 h-0.5 border-t border-dashed border-rose-400 inline-block" />
                <span>Worst Frame</span>
              </span>
              <span className="font-semibold text-rose-400">
                <SpringAnimatedNumber
                  value={pt.worstFrameTimeMs}
                  decimals={1}
                  suffix=" ms"
                  stiffness={280}
                  damping={24}
                  mass={0.6}
                />
              </span>
            </div>
            <div className="flex items-center justify-between gap-4">
              <span className="inline-flex items-center gap-1.5 text-slate-400">
                <span className="w-2 h-2 rounded-[2px] bg-red-500/70 inline-block" />
                <span>Jank Frames</span>
              </span>
              <span className="text-red-400 font-semibold">
                {pt.jankFramesCount} frame
              </span>
            </div>
            <div className="flex items-center justify-between gap-4 pt-1 border-t border-slate-800/80">
              <span className="text-slate-400">Budget / FPS</span>
              <span className="text-slate-200">
                {targetBudgetMs} ms · {pt.fps !== null ? `${pt.fps} FPS` : '-'}
              </span>
            </div>
          </>
        )}

        {chartMode === 'thermal' && (
          <>
            <div className="flex items-center justify-between gap-4">
              <span className="inline-flex items-center gap-1.5 text-slate-400">
                <span className="w-2.5 h-0.5 bg-red-500 inline-block" />
                <span>Suhu SoC</span>
              </span>
              <span
                className={`font-semibold ${
                  (pt.socTempC ?? 0) >= thresholdC
                    ? 'text-red-400'
                    : 'text-amber-300'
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
            <div className="flex items-center justify-between gap-4">
              <span className="inline-flex items-center gap-1.5 text-slate-400">
                <span className="w-2.5 h-0.5 bg-amber-400 inline-block" />
                <span>FPS Aktual</span>
              </span>
              <span className="font-semibold text-amber-400">
                <SpringAnimatedNumber
                  value={pt.fps}
                  decimals={0}
                  suffix=" FPS"
                  stiffness={280}
                  damping={24}
                  mass={0.6}
                />
              </span>
            </div>
            <div className="flex items-center justify-between gap-4 pt-1 border-t border-slate-800/80">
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
            </div>
          </>
        )}
      </motion.div>
    </TelemetryTooltipShell>
  );
};

export const FpsHistoryChartPanel: React.FC<FpsHistoryChartPanelProps> = ({
  floatingFpsHistory,
  thermalHistory,
  isFloatingFpsOpen,
  isFloatingFpsPolling,
  targetFpsLimit,
  onChangeTargetFpsLimit,
  onStartLiveSurfaceFps,
  onSampleSurfaceFpsOnce,
  onResetFpsHistory,
  isExecuting,
}) => {
  const tabGroupId = useId();
  const { notifyQuickProcess } = useProcessNotification();
  const { settings: pulseSettings } = useThermalPulseSettings();
  const [chartMode, setChartMode] = useState<ChartMode>('fps');
  const [windowFilter, setWindowFilter] = useState<WindowFilter>('all');
  const [showOnePercentLow, setShowOnePercentLow] = useState(true);
  const [showTargetGuide, setShowTargetGuide] = useState(true);

  const normalizedPoints = useMemo<FpsChartPoint[]>(() => {
    if (floatingFpsHistory.length > 0) {
      return floatingFpsHistory.map((item, idx) => ({
        index: idx + 1,
        time: item.timestamp,
        fps: item.fps,
        onePercentLowFps: item.onePercentLowFps,
        frameTimeMs: item.frameTimeMs,
        worstFrameTimeMs: item.worstFrameTimeMs,
        jankFramesCount: item.jankFramesCount,
        targetRefreshHz: item.targetRefreshHz,
        socTempC: item.socTempC,
        batteryTempC: item.batteryTempC,
        cpuBigMhz: item.cpuBigMhz,
        activePackage: item.activePackage,
        layerKind: item.layerKind,
      }));
    }

    return thermalHistory.map((item, idx) => ({
      index: idx + 1,
      time: item.timestamp,
      fps: item.estimatedFps,
      onePercentLowFps: null,
      frameTimeMs:
        item.estimatedFps && item.estimatedFps > 0
          ? Math.round((1000 / item.estimatedFps) * 10) / 10
          : null,
      worstFrameTimeMs: null,
      jankFramesCount: item.jankFramesCount,
      targetRefreshHz: item.targetRefreshHz,
      socTempC: item.socTempC,
      batteryTempC: item.batteryTempC,
      cpuBigMhz: item.cpuBigMhz,
      activePackage: null,
      layerKind: 'Thermal & SurfaceFlinger Snapshot',
    }));
  }, [floatingFpsHistory, thermalHistory]);

  const visiblePoints = useMemo(() => {
    if (windowFilter === '20') return normalizedPoints.slice(-20);
    if (windowFilter === '45') return normalizedPoints.slice(-45);
    return normalizedPoints;
  }, [normalizedPoints, windowFilter]);

  const summary = useMemo(() => {
    const fpsVals = visiblePoints
      .map((p) => p.fps)
      .filter((v): v is number => v !== null && v > 0);
    const lowVals = visiblePoints
      .map((p) => p.onePercentLowFps)
      .filter((v): v is number => v !== null && v > 0);
    const ftVals = visiblePoints
      .map((p) => p.frameTimeMs)
      .filter((v): v is number => v !== null && v > 0);
    const socVals = visiblePoints
      .map((p) => p.socTempC)
      .filter((v): v is number => v !== null && v > 0);

    const detectedHz =
      visiblePoints.find((p) => p.targetRefreshHz && p.targetRefreshHz >= 30)
        ?.targetRefreshHz ?? 60;
    const targetHz =
      targetFpsLimit === 'auto' ? detectedHz : targetFpsLimit;
    const stableThreshold = Math.round(targetHz * 0.88);
    const targetBudgetMs = Math.round((1000 / targetHz) * 100) / 100;

    const avgFps =
      fpsVals.length > 0
        ? Math.round(
            (fpsVals.reduce((s, v) => s + v, 0) / fpsVals.length) * 10
          ) / 10
        : null;
    const minOneLow = lowVals.length > 0 ? Math.min(...lowVals) : null;
    const avgFrameTime =
      ftVals.length > 0
        ? Math.round(
            (ftVals.reduce((s, v) => s + v, 0) / ftVals.length) * 10
          ) / 10
        : null;
    const peakSocTemp = socVals.length > 0 ? Math.max(...socVals) : null;
    const stableCount = fpsVals.filter((v) => v >= stableThreshold).length;
    const stabilityPct =
      fpsVals.length > 0
        ? Math.round((stableCount / fpsVals.length) * 100)
        : null;
    const totalJank = visiblePoints.reduce(
      (sum, p) => sum + (p.jankFramesCount || 0),
      0
    );

    return {
      avgFps,
      minOneLow,
      avgFrameTime,
      peakSocTemp,
      stabilityPct,
      stableCount,
      validFpsCount: fpsVals.length,
      stableThreshold,
      targetHz,
      targetBudgetMs,
      totalJank,
    };
  }, [visiblePoints, targetFpsLimit]);

  const handleExportCsv = () => {
    if (normalizedPoints.length === 0) return;
    const header = [
      'Sampel',
      'Waktu',
      'FPS',
      '1% Low FPS',
      'Frame Time (ms)',
      'Worst Frame (ms)',
      'Jank Frames',
      'Target Hz',
      'Suhu SoC (C)',
      'Suhu Baterai (C)',
      'CPU Big (MHz)',
      'Paket Aktif',
    ].join(',');
    const rows = normalizedPoints.map((pt) =>
      [
        pt.index,
        `"${pt.time}"`,
        pt.fps ?? '',
        pt.onePercentLowFps ?? '',
        pt.frameTimeMs ?? '',
        pt.worstFrameTimeMs ?? '',
        pt.jankFramesCount,
        pt.targetRefreshHz ?? '',
        pt.socTempC ?? '',
        pt.batteryTempC ?? '',
        pt.cpuBigMhz ?? '',
        `"${(pt.activePackage ?? '').replace(/"/g, '""')}"`,
      ].join(',')
    );
    const stamp = new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-');
    downloadTextFile(
      `analisis-stabilitas-fps-poco-m4-pro-${stamp}.csv`,
      [header, ...rows].join('\n')
    );
    notifyQuickProcess(
      'Ekspor Histori FPS',
      'Menyiapkan grafik data CSV SurfaceFlinger...',
      'Mengunduh file...',
      `${normalizedPoints.length} sampel histori FPS berhasil diunduh.`
    );
  };

  const hasFrameTimeData = visiblePoints.some((p) => p.frameTimeMs !== null);
  const hasThermalData = visiblePoints.some(
    (p) => p.socTempC !== null || p.batteryTempC !== null
  );
  const hasOnePercentLow = visiblePoints.some(
    (p) => p.onePercentLowFps !== null
  );

  const isLivePolling = isFloatingFpsOpen && isFloatingFpsPolling;
  const samplePulseKey =
    visiblePoints.length > 0
      ? `${visiblePoints[visiblePoints.length - 1].index}-${visiblePoints[visiblePoints.length - 1].time}`
      : '0';

  return (
    <MotionConfig reducedMotion="user">
      <div className="border border-slate-800 bg-[#0D1018] rounded-xl p-5 space-y-4">
      <div className="flex flex-col lg:flex-row lg:items-start lg:justify-between gap-3 pb-3 border-b border-slate-800/80">
        <div>
          <div className="flex flex-wrap items-center gap-x-2 text-xs text-slate-400">
            <span className="font-medium text-slate-300">
              Analisis Kestabilan Gaming Perangkat Android
            </span>
            <span aria-hidden="true">·</span>
            <TelemetryStatBadge
              accent={isFloatingFpsOpen && isFloatingFpsPolling ? 'emerald' : 'amber'}
              pulse={normalizedPoints.length > 0 || (isFloatingFpsOpen && isFloatingFpsPolling)}
              pulseSpeed={isFloatingFpsOpen && isFloatingFpsPolling ? 'fast' : 'slow'}
              className="font-mono"
            >
              <NumberTicker value={normalizedPoints.length} decimals={0} />
              <span>Sampel SurfaceFlinger</span>
            </TelemetryStatBadge>
          </div>
          <h3 className="text-base font-semibold text-slate-100 flex items-center gap-2 mt-1">
            <AreaChartIcon className="w-4 h-4 text-amber-400" />
            <span>Grafik Histori FPS, Frame Time &amp; Korelasi Thermal</span>
          </h3>
          <p className="text-xs text-slate-400 mt-1 max-w-2xl leading-relaxed">
            Visualisasi interaktif dari rekaman SurfaceFlinger ADB untuk mengecek konsistensi FPS, drop 1% Low, lonjakan frame time (stutter), dan pengaruh panas SoC Helio G96 selama sesi gaming.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 shrink-0">
          <button
            type="button"
            disabled={isExecuting}
            onClick={onSampleSurfaceFpsOnce}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-700 bg-[#0B0E15] text-slate-200 hover:border-amber-400/70 transition-colors cursor-pointer disabled:opacity-45 whitespace-nowrap"
          >
            <Activity className="w-3.5 h-3.5 text-amber-400" />
            <span>Tambah Sampel</span>
          </button>
          <button
            type="button"
            onClick={onStartLiveSurfaceFps}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors cursor-pointer whitespace-nowrap ${
              isFloatingFpsOpen && isFloatingFpsPolling
                ? 'bg-emerald-500 text-slate-950 hover:bg-emerald-400'
                : 'bg-amber-400 text-slate-950 hover:bg-amber-300'
            }`}
          >
            <Play className="w-3.5 h-3.5" />
            <span>
              {isFloatingFpsOpen && isFloatingFpsPolling
                ? 'Rekam Live Aktif'
                : 'Rekam Live FPS'}
            </span>
          </button>
          <button
            type="button"
            disabled={normalizedPoints.length === 0}
            onClick={handleExportCsv}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-lg border border-slate-700 bg-[#0B0E15] text-slate-200 hover:border-slate-500 transition-colors cursor-pointer disabled:opacity-45 whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            <span>CSV</span>
          </button>
          <button
            type="button"
            disabled={normalizedPoints.length === 0}
            onClick={onResetFpsHistory}
            title="Hapus histori grafik sesi ini"
            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-lg border border-slate-700 bg-[#0B0E15] text-slate-300 hover:border-red-400/60 hover:text-red-300 transition-colors cursor-pointer disabled:opacity-45 whitespace-nowrap"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Reset</span>
          </button>
        </div>
      </div>

      {normalizedPoints.length === 0 ? (
        <div className="py-10 px-4 rounded-lg border border-dashed border-slate-800 bg-[#0B0E15] text-center space-y-2.5">
          <Gauge className="w-7 h-7 text-amber-400 mx-auto" />
          <div className="text-sm font-semibold text-slate-200">
            Belum Ada Rekaman Histori FPS SurfaceFlinger
          </div>
          <p className="text-xs text-slate-400 max-w-lg mx-auto leading-relaxed">
            Klik <strong className="text-amber-300">Rekam Live FPS</strong> (atau buka Floating FPS HUD sambil membuka game di perangkat Android) untuk mengumpulkan deret sampel real-time dan melihat analisis kestabilannya di grafik ini.
          </p>
          <div className="pt-1">
            <button
              type="button"
              onClick={onStartLiveSurfaceFps}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg bg-amber-400 text-slate-950 hover:bg-amber-300 transition-colors cursor-pointer whitespace-nowrap"
            >
              <Play className="w-3.5 h-3.5" />
              <span>Mulai Rekam &amp; Buka Floating FPS</span>
            </button>
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          {/* Stability KPI Strip */}
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5 text-xs tabular-nums">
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
              className="group relative overflow-hidden p-3 rounded-lg bg-[#0B0E15] border border-slate-800 transition-[border-color,box-shadow,background-color] duration-250 ease-out hover:border-emerald-500/45 hover:bg-[#0E131C] hover:shadow-[0_12px_26px_-12px_rgba(16,185,129,0.22)]"
            >
              <div className="pointer-events-none absolute inset-x-0 top-0 h-[1px] bg-gradient-to-r from-transparent via-emerald-400/75 to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-300" />
              <div className="flex items-center gap-1.5 text-[11px] text-slate-400">
                <PulsingIndicatorDot
                  accent={
                    (summary.stabilityPct ?? 0) >= 85
                      ? 'emerald'
                      : (summary.stabilityPct ?? 0) >= 60
                      ? 'amber'
                      : 'red'
                  }
                  pulse={isFloatingFpsOpen && isFloatingFpsPolling}
                  speed="normal"
                />
                <span>Stabilitas FPS</span>
              </div>
              <div
                className={`text-lg font-display font-bold mt-0.5 ${
                  (summary.stabilityPct ?? 0) >= 85
                    ? 'text-emerald-400'
                    : (summary.stabilityPct ?? 0) >= 60
                    ? 'text-amber-300'
                    : 'text-red-400'
                }`}
              >
                <SpringAnimatedNumber
                  value={summary.stabilityPct}
                  decimals={0}
                  suffix="%"
                />
              </div>
              <div className="text-[11px] text-slate-500">
                {summary.stableCount}/{summary.validFpsCount} &ge;{summary.stableThreshold} FPS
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
                delay: 0.04,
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
                  pulse={isFloatingFpsOpen && isFloatingFpsPolling}
                  speed="fast"
                />
                <span>Rata-rata FPS</span>
              </div>
              <div className="text-lg font-display font-bold text-amber-400 mt-0.5 transition-colors duration-200 group-hover:text-amber-300">
                <SpringAnimatedNumber
                  value={summary.avgFps}
                  decimals={1}
                />
              </div>
              <div className="text-[11px] text-slate-500">
                Target {summary.targetHz} Hz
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
              className="group relative overflow-hidden p-3 rounded-lg bg-[#0B0E15] border border-slate-800 transition-[border-color,box-shadow,background-color] duration-250 ease-out hover:border-sky-400/50 hover:bg-[#0E131C] hover:shadow-[0_12px_26px_-12px_rgba(56,189,248,0.22)]"
            >
              <div className="pointer-events-none absolute inset-x-0 top-0 h-[1px] bg-gradient-to-r from-transparent via-sky-400/75 to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-300" />
              <div className="flex items-center gap-1.5 text-[11px] text-slate-400">
                <PulsingIndicatorDot
                  accent="sky"
                  pulse={isFloatingFpsOpen && isFloatingFpsPolling}
                  speed="slow"
                />
                <span>1% Low Terendah</span>
              </div>
              <div className="text-lg font-display font-bold text-sky-400 mt-0.5 transition-colors duration-200 group-hover:text-sky-300">
                <SpringAnimatedNumber
                  value={summary.minOneLow}
                  decimals={0}
                />
              </div>
              <div className="text-[11px] text-slate-500">
                Indikator frame drop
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
              className="group relative overflow-hidden p-3 rounded-lg bg-[#0B0E15] border border-slate-800 transition-[border-color,box-shadow,background-color] duration-250 ease-out hover:border-slate-600/80 hover:bg-[#0E131C] hover:shadow-[0_12px_26px_-12px_rgba(148,163,184,0.18)]"
            >
              <div className="pointer-events-none absolute inset-x-0 top-0 h-[1px] bg-gradient-to-r from-transparent via-slate-300/60 to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-300" />
              <div className="flex items-center gap-1.5 text-[11px] text-slate-400">
                <PulsingIndicatorDot
                  accent="slate"
                  pulse={isFloatingFpsOpen && isFloatingFpsPolling}
                  speed="slow"
                />
                <span>Avg Frame Time</span>
              </div>
              <div className="text-lg font-display font-bold text-slate-100 mt-0.5 transition-colors duration-200 group-hover:text-white">
                <SpringAnimatedNumber
                  value={summary.avgFrameTime}
                  decimals={1}
                  suffix=" ms"
                />
              </div>
              <div className="text-[11px] text-slate-500 inline-flex items-center gap-1 tabular-nums">
                <span>Total Jank:</span>
                <NumberTicker value={summary.totalJank} decimals={0} />
              </div>
            </motion.div>

            {(() => {
              const peakSocPulsing = isThermalPulseTriggered(
                pulseSettings,
                summary.peakSocTemp,
                null
              );
              const pulseClass = getThermalPulseClassName(
                pulseSettings.pulseSpeed
              );
              return (
                <motion.div
                  initial={{ opacity: 0, y: 12, scale: 0.98 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  transition={{
                    type: 'spring',
                    stiffness: 340,
                    damping: 26,
                    mass: 0.85,
                    delay: 0.16,
                  }}
                  whileHover={{
                    y: -3,
                    scale: 1.012,
                    transition: { type: 'spring', stiffness: 420, damping: 26 },
                  }}
                  whileTap={{ scale: 0.992, transition: { duration: 0.1 } }}
                  className={`group relative overflow-hidden p-3 rounded-lg border transition-[border-color,box-shadow,background-color] duration-250 ease-out col-span-2 sm:col-span-1 ${
                    peakSocPulsing
                      ? `bg-red-950/25 border-red-500/80 hover:border-red-400 hover:shadow-[0_12px_26px_-12px_rgba(248,113,113,0.3)] ${pulseClass}`
                      : 'bg-[#0B0E15] border-slate-800 hover:border-emerald-500/45 hover:bg-[#0E131C] hover:shadow-[0_12px_26px_-12px_rgba(16,185,129,0.2)]'
                  }`}
                >
                  <div
                    className={`pointer-events-none absolute inset-x-0 top-0 h-[1px] bg-gradient-to-r from-transparent ${
                      peakSocPulsing ? 'via-red-400/80' : 'via-emerald-400/75'
                    } to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-300`}
                  />
                  <div
                    className={`flex items-center gap-1.5 text-[11px] ${
                      peakSocPulsing ? 'text-red-300' : 'text-slate-400'
                    }`}
                  >
                    <PulsingIndicatorDot
                      accent={peakSocPulsing ? 'red' : 'emerald'}
                      pulse={summary.peakSocTemp !== null || peakSocPulsing}
                      speed={peakSocPulsing ? 'fast' : 'slow'}
                    />
                    <span>Puncak Suhu SoC</span>
                  </div>
                  <div
                    className={`text-lg font-display font-bold mt-0.5 tabular-nums ${
                      peakSocPulsing
                        ? 'text-red-400'
                        : (summary.peakSocTemp ?? 0) >= pulseSettings.thresholdC
                        ? 'text-orange-400'
                        : 'text-emerald-400'
                    }`}
                  >
                    <NumberTicker
                      value={summary.peakSocTemp}
                      decimals={1}
                      locale={undefined}
                      suffix=" °C"
                      highlightOnChange
                    />
                  </div>
                  <div
                    className={`text-[11px] font-mono tabular-nums inline-flex items-center gap-1 ${
                      peakSocPulsing ? 'text-red-200/80' : 'text-slate-500'
                    }`}
                  >
                    <span className="font-sans">Batas pulse:</span>
                    <NumberTicker
                      value={pulseSettings.thresholdC}
                      decimals={1}
                      locale={undefined}
                      suffix="°C"
                    />
                  </div>
                </motion.div>
              );
            })()}
          </div>

          {/* Interactive Chart Mode & Filter Controls */}
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <div className="inline-flex flex-wrap items-center gap-1 p-1 rounded-lg bg-[#090B10] border border-slate-800">
              <button
                type="button"
                onClick={() => setChartMode('fps')}
                className={`relative inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                  chartMode === 'fps'
                    ? 'text-slate-950'
                    : 'text-slate-400 hover:text-slate-100'
                }`}
              >
                {chartMode === 'fps' && (
                  <motion.span
                    layoutId={`fps-mode-pill-${tabGroupId}`}
                    transition={{
                      type: 'spring',
                      stiffness: 480,
                      damping: 34,
                      mass: 0.75,
                    }}
                    className="absolute inset-0 rounded-md bg-amber-400"
                  />
                )}
                <Gauge className="relative z-10 w-3.5 h-3.5" />
                <span className="relative z-10">FPS &amp; 1% Low</span>
              </button>
              <button
                type="button"
                disabled={!hasFrameTimeData}
                onClick={() => setChartMode('frametime')}
                className={`relative inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer disabled:opacity-40 whitespace-nowrap ${
                  chartMode === 'frametime'
                    ? 'text-slate-950'
                    : 'text-slate-400 hover:text-slate-100'
                }`}
              >
                {chartMode === 'frametime' && (
                  <motion.span
                    layoutId={`fps-mode-pill-${tabGroupId}`}
                    transition={{
                      type: 'spring',
                      stiffness: 480,
                      damping: 34,
                      mass: 0.75,
                    }}
                    className="absolute inset-0 rounded-md bg-amber-400"
                  />
                )}
                <Timer className="relative z-10 w-3.5 h-3.5" />
                <span className="relative z-10">Frame Time &amp; Jank</span>
              </button>
              <button
                type="button"
                disabled={!hasThermalData}
                onClick={() => setChartMode('thermal')}
                className={`relative inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer disabled:opacity-40 whitespace-nowrap ${
                  chartMode === 'thermal'
                    ? 'text-slate-950'
                    : 'text-slate-400 hover:text-slate-100'
                }`}
              >
                {chartMode === 'thermal' && (
                  <motion.span
                    layoutId={`fps-mode-pill-${tabGroupId}`}
                    transition={{
                      type: 'spring',
                      stiffness: 480,
                      damping: 34,
                      mass: 0.75,
                    }}
                    className="absolute inset-0 rounded-md bg-amber-400"
                  />
                )}
                <Flame className="relative z-10 w-3.5 h-3.5" />
                <span className="relative z-10">FPS vs Suhu SoC</span>
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2 text-xs">
              {chartMode === 'fps' && hasOnePercentLow && (
                <label className="inline-flex items-center gap-1.5 text-slate-300 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={showOnePercentLow}
                    onChange={(e) => setShowOnePercentLow(e.target.checked)}
                    className="accent-sky-400 rounded"
                  />
                  <span>Garis 1% Low</span>
                </label>
              )}
              <label className="inline-flex items-center gap-1.5 text-slate-300 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={showTargetGuide}
                  onChange={(e) => setShowTargetGuide(e.target.checked)}
                  className="accent-amber-400 rounded"
                />
                <span>Garis Referensi</span>
              </label>
              <div className="inline-flex items-center gap-1 p-0.5 rounded-lg bg-[#090B10] border border-slate-800">
                {(['auto', 60, 90, 120] as const).map((opt) => {
                  const active = targetFpsLimit === opt;
                  return (
                    <button
                      key={String(opt)}
                      type="button"
                      onClick={() => onChangeTargetFpsLimit(opt)}
                      className={`relative px-2 py-1 text-[11px] font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap tabular-nums ${
                        active
                          ? 'text-slate-950 font-semibold'
                          : 'text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      {active && (
                        <motion.span
                          layoutId={`fps-target-pill-${tabGroupId}`}
                          transition={{
                            type: 'spring',
                            stiffness: 500,
                            damping: 35,
                            mass: 0.7,
                          }}
                          className="absolute inset-0 rounded-md bg-amber-400"
                        />
                      )}
                      <span className="relative z-10">
                        {opt === 'auto' ? 'Auto' : `${opt}Hz`}
                      </span>
                    </button>
                  );
                })}
              </div>
              <div className="inline-flex items-center gap-1 p-0.5 rounded-lg bg-[#090B10] border border-slate-800">
                {(['20', '45', 'all'] as const).map((win) => {
                  const active = windowFilter === win;
                  return (
                    <button
                      key={win}
                      type="button"
                      onClick={() => setWindowFilter(win)}
                      className={`relative px-2 py-1 text-[11px] font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                        active
                          ? 'text-slate-100'
                          : 'text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      {active && (
                        <motion.span
                          layoutId={`fps-window-pill-${tabGroupId}`}
                          transition={{
                            type: 'spring',
                            stiffness: 500,
                            damping: 35,
                            mass: 0.7,
                          }}
                          className="absolute inset-0 rounded-md bg-slate-800"
                        />
                      )}
                      <span className="relative z-10">
                        {win === 'all' ? 'Semua' : `${win} Terakhir`}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Recharts Responsive Viewport */}
          <TelemetryChartViewportShell
            isLive={isLivePolling}
            intervalMs={1200}
            samplePulseKey={samplePulseKey}
            accent="amber"
            className="rounded-lg border border-slate-800 bg-[#090B10] p-3 pt-4"
          >
            <div className="w-full h-[270px] min-w-0 cursor-crosshair">
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart
                  key={`${chartMode}-${windowFilter}`}
                  data={visiblePoints}
                  margin={{ top: 8, right: 12, left: -12, bottom: 4 }}
                >
                  <defs>
                    <linearGradient id="fpsAreaGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#F59E0B" stopOpacity={0.38} />
                      <stop offset="95%" stopColor="#F59E0B" stopOpacity={0.02} />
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
                    tick={{ fill: '#94A3B8', fontSize: 11 }}
                    tickLine={false}
                    minTickGap={22}
                  />

                  {chartMode === 'fps' && (
                    <>
                      <YAxis
                        domain={[
                          0,
                          (dataMax: number) =>
                            Math.max(
                              summary.targetHz + 8,
                              Math.ceil(dataMax / 10) * 10
                            ),
                        ]}
                        stroke="#64748B"
                        tick={{ fill: '#94A3B8', fontSize: 11 }}
                        tickLine={false}
                        unit=" fps"
                      />
                      <Tooltip
                        cursor={{
                          stroke: '#F59E0B',
                          strokeWidth: 1,
                          strokeDasharray: '4 4',
                          strokeOpacity: 0.7,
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
                          <FpsChartTooltip
                            chartMode="fps"
                            targetHz={summary.targetHz}
                            targetBudgetMs={summary.targetBudgetMs}
                            thresholdC={pulseSettings.thresholdC}
                          />
                        }
                      />
                      {showTargetGuide && (
                        <>
                          <ReferenceLine
                            y={summary.targetHz}
                            stroke="#10B981"
                            strokeDasharray="4 4"
                            label={{
                              value: `Target ${summary.targetHz} FPS`,
                              position: 'insideTopRight',
                              fill: '#10B981',
                              fontSize: 10,
                            }}
                          />
                          {summary.targetHz > 60 && (
                            <ReferenceLine
                              y={60}
                              stroke="#38BDF8"
                              strokeDasharray="4 4"
                              label={{
                                value: '60 FPS',
                                position: 'insideBottomRight',
                                fill: '#38BDF8',
                                fontSize: 10,
                              }}
                            />
                          )}
                        </>
                      )}
                      <Area
                        type="monotone"
                        dataKey="fps"
                        name="FPS Aktual"
                        stroke="#F59E0B"
                        strokeWidth={2.2}
                        fill="url(#fpsAreaGrad)"
                        activeDot={{
                          r: 5,
                          fill: '#F59E0B',
                          stroke: '#090B10',
                          strokeWidth: 2,
                        }}
                        connectNulls
                        isAnimationActive={true}
                        animationDuration={isFloatingFpsPolling ? 260 : 520}
                        animationEasing="ease-in-out"
                      />
                      {showOnePercentLow && hasOnePercentLow && (
                        <Line
                          type="monotone"
                          dataKey="onePercentLowFps"
                          name="1% Low FPS"
                          stroke="#38BDF8"
                          strokeWidth={1.8}
                          dot={false}
                          activeDot={{
                            r: 4.5,
                            fill: '#38BDF8',
                            stroke: '#090B10',
                            strokeWidth: 2,
                          }}
                          connectNulls
                          isAnimationActive={true}
                          animationDuration={isFloatingFpsPolling ? 260 : 560}
                          animationEasing="ease-in-out"
                        />
                      )}
                    </>
                  )}

                  {chartMode === 'frametime' && (
                    <>
                      <YAxis
                        yAxisId="ft"
                        domain={[0, 'auto']}
                        stroke="#64748B"
                        tick={{ fill: '#94A3B8', fontSize: 11 }}
                        tickLine={false}
                        unit=" ms"
                      />
                      <YAxis
                        yAxisId="jank"
                        orientation="right"
                        allowDecimals={false}
                        stroke="#64748B"
                        tick={{ fill: '#94A3B8', fontSize: 11 }}
                        tickLine={false}
                      />
                      <Tooltip
                        cursor={{
                          stroke: '#F59E0B',
                          strokeWidth: 1,
                          strokeDasharray: '4 4',
                          strokeOpacity: 0.7,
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
                          <FpsChartTooltip
                            chartMode="frametime"
                            targetHz={summary.targetHz}
                            targetBudgetMs={summary.targetBudgetMs}
                            thresholdC={pulseSettings.thresholdC}
                          />
                        }
                      />
                      {showTargetGuide && (
                        <ReferenceLine
                          yAxisId="ft"
                          y={summary.targetBudgetMs}
                          stroke="#10B981"
                          strokeDasharray="4 4"
                          label={{
                            value: `${summary.targetBudgetMs}ms (${summary.targetHz}Hz)`,
                            position: 'insideTopRight',
                            fill: '#10B981',
                            fontSize: 10,
                          }}
                        />
                      )}
                      <Bar
                        yAxisId="jank"
                        dataKey="jankFramesCount"
                        name="Jank Frames"
                        fill="#EF4444"
                        fillOpacity={0.42}
                        barSize={12}
                        radius={[3, 3, 0, 0]}
                        isAnimationActive={true}
                        animationDuration={isFloatingFpsPolling ? 260 : 480}
                        animationEasing="ease-in-out"
                      />
                      <Line
                        yAxisId="ft"
                        type="monotone"
                        dataKey="frameTimeMs"
                        name="Avg Frame Time (ms)"
                        stroke="#F59E0B"
                        strokeWidth={2}
                        dot={false}
                        activeDot={{
                          r: 4.5,
                          fill: '#F59E0B',
                          stroke: '#090B10',
                          strokeWidth: 2,
                        }}
                        connectNulls
                        isAnimationActive={true}
                        animationDuration={isFloatingFpsPolling ? 260 : 520}
                        animationEasing="ease-in-out"
                      />
                      <Line
                        yAxisId="ft"
                        type="monotone"
                        dataKey="worstFrameTimeMs"
                        name="Worst Frame (ms)"
                        stroke="#FB7185"
                        strokeWidth={1.6}
                        strokeDasharray="4 3"
                        dot={false}
                        activeDot={{
                          r: 4.5,
                          fill: '#FB7185',
                          stroke: '#090B10',
                          strokeWidth: 2,
                        }}
                        connectNulls
                        isAnimationActive={true}
                        animationDuration={isFloatingFpsPolling ? 260 : 560}
                        animationEasing="ease-in-out"
                      />
                    </>
                  )}

                  {chartMode === 'thermal' && (
                    <>
                      <YAxis
                        yAxisId="fps"
                        domain={[0, 100]}
                        stroke="#64748B"
                        tick={{ fill: '#F59E0B', fontSize: 11 }}
                        tickLine={false}
                        unit=" fps"
                      />
                      <YAxis
                        yAxisId="temp"
                        orientation="right"
                        domain={[25, 65]}
                        stroke="#64748B"
                        tick={{ fill: '#F87171', fontSize: 11 }}
                        tickLine={false}
                        unit="°C"
                      />
                      <Tooltip
                        cursor={{
                          stroke: '#F59E0B',
                          strokeWidth: 1,
                          strokeDasharray: '4 4',
                          strokeOpacity: 0.7,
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
                          <FpsChartTooltip
                            chartMode="thermal"
                            targetHz={summary.targetHz}
                            targetBudgetMs={summary.targetBudgetMs}
                            thresholdC={pulseSettings.thresholdC}
                          />
                        }
                      />
                      {showTargetGuide && (
                        <ReferenceLine
                          yAxisId="temp"
                          y={45}
                          stroke="#EF4444"
                          strokeDasharray="4 4"
                          label={{
                            value: '45°C Batas Panas',
                            position: 'insideTopRight',
                            fill: '#F87171',
                            fontSize: 10,
                          }}
                        />
                      )}
                      <Line
                        yAxisId="fps"
                        type="monotone"
                        dataKey="fps"
                        name="FPS Aktual"
                        stroke="#F59E0B"
                        strokeWidth={2.2}
                        dot={false}
                        activeDot={{
                          r: 4.5,
                          fill: '#F59E0B',
                          stroke: '#090B10',
                          strokeWidth: 2,
                        }}
                        connectNulls
                        isAnimationActive={true}
                        animationDuration={isFloatingFpsPolling ? 260 : 520}
                        animationEasing="ease-in-out"
                      />
                      <Line
                        yAxisId="temp"
                        type="monotone"
                        dataKey="socTempC"
                        name="Suhu SoC (°C)"
                        stroke="#EF4444"
                        strokeWidth={2}
                        dot={false}
                        activeDot={{
                          r: 4.5,
                          fill: '#EF4444',
                          stroke: '#090B10',
                          strokeWidth: 2,
                        }}
                        connectNulls
                        isAnimationActive={true}
                        animationDuration={isFloatingFpsPolling ? 260 : 560}
                        animationEasing="ease-in-out"
                      />
                      <Line
                        yAxisId="temp"
                        type="monotone"
                        dataKey="batteryTempC"
                        name="Suhu Baterai (°C)"
                        stroke="#10B981"
                        strokeWidth={1.6}
                        dot={false}
                        activeDot={{
                          r: 4.5,
                          fill: '#10B981',
                          stroke: '#090B10',
                          strokeWidth: 2,
                        }}
                        connectNulls
                        isAnimationActive={true}
                        animationDuration={isFloatingFpsPolling ? 260 : 560}
                        animationEasing="ease-in-out"
                      />
                    </>
                  )}

                  {visiblePoints.length >= 10 && (
                    <Brush
                      dataKey="time"
                      height={20}
                      stroke="#F59E0B"
                      fill="#0D1018"
                      travellerWidth={8}
                    />
                  )}
                </ComposedChart>
              </ResponsiveContainer>
            </div>

            {/* Clean Chart Legend Footer */}
            <div className="flex flex-wrap items-center justify-between gap-2 pt-2.5 mt-2 border-t border-slate-800/80 text-[11px] text-slate-400">
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
                {chartMode === 'fps' && (
                  <>
                    <span className="inline-flex items-center gap-1.5">
                      <span className="w-2.5 h-0.5 bg-amber-400 inline-block" />
                      <span>FPS Aktual</span>
                    </span>
                    {showOnePercentLow && hasOnePercentLow && (
                      <span className="inline-flex items-center gap-1.5">
                        <span className="w-2.5 h-0.5 bg-sky-400 inline-block" />
                        <span>1% Low FPS</span>
                      </span>
                    )}
                  </>
                )}
                {chartMode === 'frametime' && (
                  <>
                    <span className="inline-flex items-center gap-1.5">
                      <span className="w-2.5 h-0.5 bg-amber-400 inline-block" />
                      <span>Avg Frame Time (ms)</span>
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <span className="w-2.5 h-0.5 bg-rose-400 inline-block" />
                      <span>Worst Frame (ms)</span>
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <span className="w-2.5 h-2 bg-red-500/60 inline-block rounded-xs" />
                      <span>Jank Frames</span>
                    </span>
                  </>
                )}
                {chartMode === 'thermal' && (
                  <>
                    <span className="inline-flex items-center gap-1.5">
                      <span className="w-2.5 h-0.5 bg-amber-400 inline-block" />
                      <span>FPS Aktual</span>
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <span className="w-2.5 h-0.5 bg-red-500 inline-block" />
                      <span>Suhu SoC (°C)</span>
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <span className="w-2.5 h-0.5 bg-emerald-500 inline-block" />
                      <span>Suhu Baterai (°C)</span>
                    </span>
                  </>
                )}
              </div>
              <span>
                {visiblePoints.length >= 10
                  ? 'Geser slider bawah untuk zoom rentang waktu tertentu'
                  : 'Arahkan kursor ke titik grafik untuk detail tiap sampel'}
              </span>
            </div>
          </TelemetryChartViewportShell>
        </div>
      )}
    </div>
    </MotionConfig>
  );
};
