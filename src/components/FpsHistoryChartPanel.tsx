import React, { useMemo, useState } from 'react';
import { motion } from 'motion/react';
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

  return (
    <motion.div
      key={`${chartMode}-${pt.index}-${pt.time}`}
      initial={{ opacity: 0, y: 6, scale: 0.97 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
      className="rounded-xl border border-slate-700/90 border-t-amber-400/50 bg-[#080A0F]/95 backdrop-blur-md p-3.5 text-xs shadow-2xl space-y-2 min-w-[248px]"
    >
      <div className="flex items-center justify-between gap-3 border-b border-slate-800/90 pb-2">
        <div className="flex items-center gap-2">
          <span className="w-2 h-2 rounded-[2px] bg-amber-400 shrink-0" />
          <span className="font-mono font-semibold text-slate-100 tabular-nums">
            {pt.time}
          </span>
        </div>
        <span className="text-[11px] font-mono text-slate-400 tabular-nums">
          Sampel #{pt.index}
        </span>
      </div>

      {pt.activePackage && (
        <div className="text-[11px] font-mono text-amber-300 truncate max-w-[240px] bg-amber-400/10 border border-amber-400/30 rounded px-2 py-1">
          {pt.activePackage}
        </div>
      )}

      {chartMode === 'fps' && fpsRatioPct !== null && (
        <div className="space-y-1">
          <div className="flex items-center justify-between text-[10px] font-mono tabular-nums text-slate-400">
            <span>Pencapaian Target ({targetHz} Hz)</span>
            <span className="text-amber-300 font-semibold">
              {fpsRatioPct.toFixed(0)}%
            </span>
          </div>
          <div className="h-1.5 w-full rounded-full bg-slate-800/90 overflow-hidden">
            <div
              className="h-full rounded-full bg-gradient-to-r from-amber-500 to-emerald-400 transition-[width] duration-200 ease-out"
              style={{ width: `${fpsRatioPct}%` }}
            />
          </div>
        </div>
      )}

      <div className="space-y-1.5 font-mono text-[11px] tabular-nums">
        {chartMode === 'fps' && (
          <>
            <div className="flex items-center justify-between gap-4">
              <span className="inline-flex items-center gap-1.5 text-slate-400">
                <span className="w-2.5 h-0.5 bg-amber-400 inline-block" />
                <span>FPS Aktual</span>
              </span>
              <span className="font-semibold text-amber-300">
                {pt.fps !== null ? `${pt.fps} FPS` : '-'}
              </span>
            </div>
            <div className="flex items-center justify-between gap-4">
              <span className="inline-flex items-center gap-1.5 text-slate-400">
                <span className="w-2.5 h-0.5 bg-sky-400 inline-block" />
                <span>1% Low FPS</span>
              </span>
              <span className="font-semibold text-sky-400">
                {pt.onePercentLowFps !== null
                  ? `${pt.onePercentLowFps} FPS`
                  : '-'}
              </span>
            </div>
            <div className="flex items-center justify-between gap-4">
              <span className="text-slate-400 pl-4">Frame Time</span>
              <span className="text-slate-200">
                {pt.frameTimeMs !== null ? `${pt.frameTimeMs} ms` : '-'}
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
                {pt.frameTimeMs !== null ? `${pt.frameTimeMs} ms` : '-'}
              </span>
            </div>
            <div className="flex items-center justify-between gap-4">
              <span className="inline-flex items-center gap-1.5 text-slate-400">
                <span className="w-2.5 h-0.5 border-t border-dashed border-rose-400 inline-block" />
                <span>Worst Frame</span>
              </span>
              <span className="font-semibold text-rose-400">
                {pt.worstFrameTimeMs !== null
                  ? `${pt.worstFrameTimeMs} ms`
                  : '-'}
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
                {pt.socTempC !== null ? `${pt.socTempC.toFixed(1)} °C` : '-'}
              </span>
            </div>
            <div className="flex items-center justify-between gap-4">
              <span className="inline-flex items-center gap-1.5 text-slate-400">
                <span className="w-2.5 h-0.5 bg-emerald-400 inline-block" />
                <span>Suhu Baterai</span>
              </span>
              <span className="font-semibold text-emerald-400">
                {pt.batteryTempC !== null
                  ? `${pt.batteryTempC.toFixed(1)} °C`
                  : '-'}
              </span>
            </div>
            <div className="flex items-center justify-between gap-4">
              <span className="inline-flex items-center gap-1.5 text-slate-400">
                <span className="w-2.5 h-0.5 bg-amber-400 inline-block" />
                <span>FPS Aktual</span>
              </span>
              <span className="font-semibold text-amber-400">
                {pt.fps !== null ? `${pt.fps} FPS` : '-'}
              </span>
            </div>
            <div className="flex items-center justify-between gap-4 pt-1 border-t border-slate-800/80">
              <span className="text-slate-400">CPU Big Clock</span>
              <span className="text-slate-200">
                {pt.cpuBigMhz !== null ? `${pt.cpuBigMhz} MHz` : '-'}
              </span>
            </div>
          </>
        )}
      </div>
    </motion.div>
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

  return (
    <div className="border border-slate-800 bg-[#0D1018] rounded-xl p-5 space-y-4">
      <div className="flex flex-col lg:flex-row lg:items-start lg:justify-between gap-3 pb-3 border-b border-slate-800/80">
        <div>
          <div className="flex flex-wrap items-center gap-x-2 text-xs text-slate-400">
            <span className="font-medium text-slate-300">
              Analisis Kestabilan Gaming Perangkat Android
            </span>
            <span aria-hidden="true">·</span>
            <span className="text-amber-300 font-medium tabular-nums">
              {normalizedPoints.length} Sampel SurfaceFlinger
            </span>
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
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.26, delay: 0, ease: [0.16, 1, 0.3, 1] }}
              whileHover={{
                y: -3,
                scale: 1.012,
                transition: { type: 'spring', stiffness: 420, damping: 26 },
              }}
              whileTap={{ scale: 0.992, transition: { duration: 0.1 } }}
              className="group relative overflow-hidden p-3 rounded-lg bg-[#0B0E15] border border-slate-800 transition-[border-color,box-shadow,background-color] duration-250 ease-out hover:border-emerald-500/45 hover:bg-[#0E131C] hover:shadow-[0_12px_26px_-12px_rgba(16,185,129,0.22)]"
            >
              <div className="pointer-events-none absolute inset-x-0 top-0 h-[1px] bg-gradient-to-r from-transparent via-emerald-400/75 to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-300" />
              <div className="text-[11px] text-slate-400">Stabilitas FPS</div>
              <div
                className={`text-lg font-display font-bold mt-0.5 ${
                  (summary.stabilityPct ?? 0) >= 85
                    ? 'text-emerald-400'
                    : (summary.stabilityPct ?? 0) >= 60
                    ? 'text-amber-300'
                    : 'text-red-400'
                }`}
              >
                {summary.stabilityPct !== null ? `${summary.stabilityPct}%` : '-'}
              </div>
              <div className="text-[11px] text-slate-500">
                {summary.stableCount}/{summary.validFpsCount} &ge;{summary.stableThreshold} FPS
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
              className="group relative overflow-hidden p-3 rounded-lg bg-[#0B0E15] border border-slate-800 transition-[border-color,box-shadow,background-color] duration-250 ease-out hover:border-amber-400/50 hover:bg-[#0E131C] hover:shadow-[0_12px_26px_-12px_rgba(245,158,11,0.22)]"
            >
              <div className="pointer-events-none absolute inset-x-0 top-0 h-[1px] bg-gradient-to-r from-transparent via-amber-400/75 to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-300" />
              <div className="text-[11px] text-slate-400">Rata-rata FPS</div>
              <div className="text-lg font-display font-bold text-amber-400 mt-0.5 transition-colors duration-200 group-hover:text-amber-300">
                {summary.avgFps !== null ? `${summary.avgFps}` : '-'}
              </div>
              <div className="text-[11px] text-slate-500">
                Target {summary.targetHz} Hz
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
              className="group relative overflow-hidden p-3 rounded-lg bg-[#0B0E15] border border-slate-800 transition-[border-color,box-shadow,background-color] duration-250 ease-out hover:border-sky-400/50 hover:bg-[#0E131C] hover:shadow-[0_12px_26px_-12px_rgba(56,189,248,0.22)]"
            >
              <div className="pointer-events-none absolute inset-x-0 top-0 h-[1px] bg-gradient-to-r from-transparent via-sky-400/75 to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-300" />
              <div className="text-[11px] text-slate-400">1% Low Terendah</div>
              <div className="text-lg font-display font-bold text-sky-400 mt-0.5 transition-colors duration-200 group-hover:text-sky-300">
                {summary.minOneLow !== null ? `${summary.minOneLow}` : '-'}
              </div>
              <div className="text-[11px] text-slate-500">
                Indikator frame drop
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
              className="group relative overflow-hidden p-3 rounded-lg bg-[#0B0E15] border border-slate-800 transition-[border-color,box-shadow,background-color] duration-250 ease-out hover:border-slate-600/80 hover:bg-[#0E131C] hover:shadow-[0_12px_26px_-12px_rgba(148,163,184,0.18)]"
            >
              <div className="pointer-events-none absolute inset-x-0 top-0 h-[1px] bg-gradient-to-r from-transparent via-slate-300/60 to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-300" />
              <div className="text-[11px] text-slate-400">Avg Frame Time</div>
              <div className="text-lg font-display font-bold text-slate-100 mt-0.5 transition-colors duration-200 group-hover:text-white">
                {summary.avgFrameTime !== null
                  ? `${summary.avgFrameTime} ms`
                  : '-'}
              </div>
              <div className="text-[11px] text-slate-500">
                Total Jank: {summary.totalJank}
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
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.26, delay: 0.16, ease: [0.16, 1, 0.3, 1] }}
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
                    className={`text-[11px] ${
                      peakSocPulsing ? 'text-red-300' : 'text-slate-400'
                    }`}
                  >
                    Puncak Suhu SoC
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
                    {summary.peakSocTemp !== null
                      ? `${summary.peakSocTemp.toFixed(1)} °C`
                      : '-'}
                  </div>
                  <div
                    className={`text-[11px] ${
                      peakSocPulsing ? 'text-red-200/80' : 'text-slate-500'
                    }`}
                  >
                    Batas pulse: {pulseSettings.thresholdC.toFixed(1)}°C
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
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                  chartMode === 'fps'
                    ? 'bg-amber-400 text-slate-950'
                    : 'text-slate-400 hover:text-slate-100'
                }`}
              >
                <Gauge className="w-3.5 h-3.5" />
                <span>FPS &amp; 1% Low</span>
              </button>
              <button
                type="button"
                disabled={!hasFrameTimeData}
                onClick={() => setChartMode('frametime')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer disabled:opacity-40 whitespace-nowrap ${
                  chartMode === 'frametime'
                    ? 'bg-amber-400 text-slate-950'
                    : 'text-slate-400 hover:text-slate-100'
                }`}
              >
                <Timer className="w-3.5 h-3.5" />
                <span>Frame Time &amp; Jank</span>
              </button>
              <button
                type="button"
                disabled={!hasThermalData}
                onClick={() => setChartMode('thermal')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer disabled:opacity-40 whitespace-nowrap ${
                  chartMode === 'thermal'
                    ? 'bg-amber-400 text-slate-950'
                    : 'text-slate-400 hover:text-slate-100'
                }`}
              >
                <Flame className="w-3.5 h-3.5" />
                <span>FPS vs Suhu SoC</span>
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
                {(['auto', 60, 90, 120] as const).map((opt) => (
                  <button
                    key={String(opt)}
                    type="button"
                    onClick={() => onChangeTargetFpsLimit(opt)}
                    className={`px-2 py-1 text-[11px] font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap tabular-nums ${
                      targetFpsLimit === opt
                        ? 'bg-amber-400 text-slate-950 font-semibold'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {opt === 'auto' ? 'Auto' : `${opt}Hz`}
                  </button>
                ))}
              </div>
              <div className="inline-flex items-center gap-1 p-0.5 rounded-lg bg-[#090B10] border border-slate-800">
                {(['20', '45', 'all'] as const).map((win) => (
                  <button
                    key={win}
                    type="button"
                    onClick={() => setWindowFilter(win)}
                    className={`px-2 py-1 text-[11px] font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                      windowFilter === win
                        ? 'bg-slate-800 text-slate-100'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {win === 'all' ? 'Semua' : `${win} Terakhir`}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Recharts Responsive Viewport */}
          <motion.div
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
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
                        animationEasing="ease-out"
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
                          animationEasing="ease-out"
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
                        animationEasing="ease-out"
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
                        animationEasing="ease-out"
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
                        animationEasing="ease-out"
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
                        animationEasing="ease-out"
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
                        animationEasing="ease-out"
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
                        animationEasing="ease-out"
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
          </motion.div>
        </div>
      )}
    </div>
  );
};
