import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  Download,
  Gauge,
  GripHorizontal,
  Maximize2,
  Minimize2,
  Monitor,
  Pause,
  Play,
  RefreshCw,
  RotateCcw,
  Thermometer,
  X,
} from 'lucide-react';
import { SurfaceFlingerFloatingSample } from '../utils/webAdb';
import { downloadTextFile } from '../utils/scriptGenerator';
import {
  getThermalPulseClassName,
  isThermalPulseTriggered,
  useThermalPulseSettings,
} from '../utils/thermalAlertSettings';
import { useProcessNotification } from './ProcessNotificationContext';

export type CustomFpsTarget = 'auto' | 60 | 90 | 120;

interface FloatingFpsOverlayProps {
  isOpen: boolean;
  isUsbConnected: boolean;
  isExecuting: boolean;
  isPolling: boolean;
  intervalMs: number;
  targetFpsLimit: CustomFpsTarget;
  sample: SurfaceFlingerFloatingSample | null;
  history: SurfaceFlingerFloatingSample[];
  onClose: () => void;
  onTogglePolling: () => void;
  onChangeIntervalMs: (ms: number) => void;
  onChangeTargetFpsLimit: (target: CustomFpsTarget) => void;
  onSampleOnce: () => void;
  onResetSession: () => void;
  onTogglePhoneOverlay: (enabled: boolean) => Promise<void> | void;
}

function getFpsTier(
  fps: number | null,
  targetHz: number
): { label: string; textClass: string } {
  if (fps === null) {
    return { label: 'Diam / Idle', textClass: 'text-slate-400' };
  }
  const ref = targetHz >= 30 ? targetHz : 60;
  const ratio = fps / ref;
  if (ratio >= 0.88) {
    return { label: 'Stabil', textClass: 'text-emerald-400' };
  }
  if (ratio >= 0.6) {
    return { label: 'Fluktuatif', textClass: 'text-amber-300' };
  }
  return { label: 'Drop Frame', textClass: 'text-red-400' };
}

export const FloatingFpsOverlay: React.FC<FloatingFpsOverlayProps> = ({
  isOpen,
  isUsbConnected,
  isExecuting,
  isPolling,
  intervalMs,
  targetFpsLimit,
  sample,
  history,
  onClose,
  onTogglePolling,
  onChangeIntervalMs,
  onChangeTargetFpsLimit,
  onSampleOnce,
  onResetSession,
  onTogglePhoneOverlay,
}) => {
  const { notifyQuickProcess } = useProcessNotification();
  const { settings: pulseSettings } = useThermalPulseSettings();
  const [isCompact, setIsCompact] = useState(false);
  const [pos, setPos] = useState<{ x: number; y: number }>(() => {
    if (typeof window === 'undefined') return { x: 24, y: 84 };
    return {
      x: Math.max(16, window.innerWidth - 388),
      y: 80,
    };
  });

  const panelRef = useRef<HTMLDivElement | null>(null);
  const dragStateRef = useRef<{
    dragging: boolean;
    startX: number;
    startY: number;
    origX: number;
    origY: number;
  }>({
    dragging: false,
    startX: 0,
    startY: 0,
    origX: 0,
    origY: 0,
  });

  useEffect(() => {
    const clampToViewport = () => {
      if (typeof window === 'undefined') return;
      const width = panelRef.current?.offsetWidth ?? (isCompact ? 260 : 368);
      const height = panelRef.current?.offsetHeight ?? (isCompact ? 110 : 360);
      setPos((prev) => ({
        x: Math.max(8, Math.min(window.innerWidth - width - 8, prev.x)),
        y: Math.max(8, Math.min(window.innerHeight - height - 8, prev.y)),
      }));
    };
    clampToViewport();
    window.addEventListener('resize', clampToViewport);
    return () => window.removeEventListener('resize', clampToViewport);
  }, [isCompact, isOpen]);

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest('button, select')) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    dragStateRef.current = {
      dragging: true,
      startX: e.clientX,
      startY: e.clientY,
      origX: pos.x,
      origY: pos.y,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragStateRef.current.dragging) return;
    const dx = e.clientX - dragStateRef.current.startX;
    const dy = e.clientY - dragStateRef.current.startY;
    const width = panelRef.current?.offsetWidth ?? (isCompact ? 260 : 368);
    const height = panelRef.current?.offsetHeight ?? (isCompact ? 110 : 360);
    setPos({
      x: Math.max(
        8,
        Math.min(window.innerWidth - width - 8, dragStateRef.current.origX + dx)
      ),
      y: Math.max(
        8,
        Math.min(window.innerHeight - height - 8, dragStateRef.current.origY + dy)
      ),
    });
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (dragStateRef.current.dragging) {
      dragStateRef.current.dragging = false;
      try {
        e.currentTarget.releasePointerCapture(e.pointerId);
      } catch {
        // Ignore release errors
      }
    }
  };

  const snapCorner = (corner: 'tl' | 'tr' | 'bl' | 'br') => {
    if (typeof window === 'undefined') return;
    const width = panelRef.current?.offsetWidth ?? (isCompact ? 260 : 368);
    const height = panelRef.current?.offsetHeight ?? (isCompact ? 110 : 380);
    const pad = 16;
    const topPad = 76;
    if (corner === 'tl') setPos({ x: pad, y: topPad });
    if (corner === 'tr')
      setPos({ x: Math.max(pad, window.innerWidth - width - pad), y: topPad });
    if (corner === 'bl')
      setPos({
        x: pad,
        y: Math.max(topPad, window.innerHeight - height - pad),
      });
    if (corner === 'br')
      setPos({
        x: Math.max(pad, window.innerWidth - width - pad),
        y: Math.max(topPad, window.innerHeight - height - pad),
      });
  };

  const effectiveTargetHz =
    targetFpsLimit === 'auto'
      ? sample?.targetRefreshHz && sample.targetRefreshHz >= 30
        ? sample.targetRefreshHz
        : 60
      : targetFpsLimit;

  const sessionStats = useMemo(() => {
    const validFps = history
      .map((item) => item.fps)
      .filter((v): v is number => v !== null && v > 0);
    const totalJank = history.reduce(
      (acc, item) => acc + (item.jankFramesCount || 0),
      0
    );
    if (validFps.length === 0) {
      return {
        minFps: null as number | null,
        avgFps: null as number | null,
        maxFps: null as number | null,
        stabilityPct: null as number | null,
        totalJank,
      };
    }
    const minFps = Math.min(...validFps);
    const maxFps = Math.max(...validFps);
    const avgFps =
      Math.round(
        (validFps.reduce((sum, v) => sum + v, 0) / validFps.length) * 10
      ) / 10;
    const stableThreshold = effectiveTargetHz * 0.88;
    const stableFrames = validFps.filter((v) => v >= stableThreshold).length;
    const stabilityPct = Math.round((stableFrames / validFps.length) * 100);
    return { minFps, avgFps, maxFps, stabilityPct, totalJank };
  }, [history, effectiveTargetHz]);

  const handleExportCsv = () => {
    if (history.length === 0) return;
    const header = [
      'Waktu',
      'FPS',
      '1% Low FPS',
      'Frame Time (ms)',
      'Worst Frame (ms)',
      'Jank Frames',
      'Target Hz',
      'Paket Aktif',
      'Sumber Layer',
      'Suhu SoC (C)',
      'Suhu Baterai (C)',
      'CPU Little (MHz)',
      'CPU Big (MHz)',
    ].join(',');
    const rows = history.map((item) =>
      [
        `"${item.timestamp}"`,
        item.fps ?? '',
        item.onePercentLowFps ?? '',
        item.frameTimeMs ?? '',
        item.worstFrameTimeMs ?? '',
        item.jankFramesCount,
        item.targetRefreshHz ?? '',
        `"${(item.activePackage ?? '').replace(/"/g, '""')}"`,
        `"${item.layerKind}"`,
        item.socTempC ?? '',
        item.batteryTempC ?? '',
        item.cpuLittleMhz ?? '',
        item.cpuBigMhz ?? '',
      ].join(',')
    );
    const stamp = new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-');
    downloadTextFile(
      `poco-m4-pro-fps-gaming-${stamp}.csv`,
      [header, ...rows].join('\n')
    );
    notifyQuickProcess(
      'Ekspor Log FPS Gaming',
      'Menyusun tabel CSV telemetri SurfaceFlinger...',
      'Mengunduh file laporan...',
      `${history.length} sampel FPS berhasil diekspor ke CSV.`
    );
  };

  if (!isOpen) return null;

  const tier = getFpsTier(sample?.fps ?? null, effectiveTargetHz);
  const recentBars = history.slice(-24);
  const chartScaleMax = Math.max(effectiveTargetHz, 60);
  const targetBudgetMs = Math.round((1000 / effectiveTargetHz) * 10) / 10;
  const targetAchievementPct =
    sample?.fps !== null && sample?.fps !== undefined
      ? Math.min(100, Math.round((sample.fps / effectiveTargetHz) * 100))
      : null;
  const fpsDeltaFromTarget =
    sample?.fps !== null && sample?.fps !== undefined
      ? Math.round((sample.fps - effectiveTargetHz) * 10) / 10
      : null;

  return (
    <div
      ref={panelRef}
      role="region"
      aria-label="Floating SurfaceFlinger FPS Counter"
      style={{ transform: `translate3d(${pos.x}px, ${pos.y}px, 0)` }}
      className={`fixed top-0 left-0 z-40 rounded-xl border border-slate-700/90 bg-[#0B0E15]/95 backdrop-blur-md shadow-2xl text-slate-100 select-none ${
        isCompact ? 'w-[272px]' : 'w-[368px] max-w-[calc(100vw-16px)]'
      }`}
    >
      {/* Draggable Header Bar */}
      <div
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        className="flex items-center justify-between gap-2 px-3 py-2 border-b border-slate-800/90 cursor-grab active:cursor-grabbing touch-none"
      >
        <div className="flex items-center gap-2 min-w-0">
          <GripHorizontal className="w-3.5 h-3.5 text-slate-500 shrink-0" />
          <Gauge className="w-3.5 h-3.5 text-amber-400 shrink-0" />
          <span className="text-xs font-semibold text-slate-100 truncate">
            SurfaceFlinger FPS HUD
          </span>
          {isPolling && isUsbConnected && (
            <span className="text-[11px] font-medium text-emerald-400 whitespace-nowrap">
              · Live
            </span>
          )}
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={onTogglePolling}
            disabled={!isUsbConnected}
            title={isPolling ? 'Jeda polling SurfaceFlinger' : 'Mulai polling SurfaceFlinger'}
            aria-label={isPolling ? 'Jeda polling SurfaceFlinger' : 'Mulai polling SurfaceFlinger'}
            className="p-1.5 rounded-md text-slate-300 hover:bg-slate-800 hover:text-amber-300 transition-colors disabled:opacity-40 cursor-pointer"
          >
            {isPolling ? (
              <Pause className="w-3.5 h-3.5" />
            ) : (
              <Play className="w-3.5 h-3.5 text-emerald-400" />
            )}
          </button>
          <button
            type="button"
            onClick={() => setIsCompact((prev) => !prev)}
            title={isCompact ? 'Perluas detail gaming' : 'Perkecil ke mode ringkas'}
            aria-label={isCompact ? 'Perluas detail gaming' : 'Perkecil ke mode ringkas'}
            className="p-1.5 rounded-md text-slate-300 hover:bg-slate-800 hover:text-slate-100 transition-colors cursor-pointer"
          >
            {isCompact ? (
              <Maximize2 className="w-3.5 h-3.5" />
            ) : (
              <Minimize2 className="w-3.5 h-3.5" />
            )}
          </button>
          <button
            type="button"
            onClick={onClose}
            title="Tutup Floating FPS Counter"
            aria-label="Tutup Floating FPS Counter"
            className="p-1.5 rounded-md text-slate-400 hover:bg-red-500/15 hover:text-red-300 transition-colors cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {!isUsbConnected ? (
        <div className="p-3.5 text-xs text-slate-400 leading-relaxed">
          Hubungkan perangkat Android Anda lewat USB untuk membaca frame SurfaceFlinger secara real-time saat bermain game.
        </div>
      ) : isCompact ? (
        /* COMPACT MODE */
        <div className="p-3 flex items-center justify-between gap-3">
          <div>
            <div className="flex items-baseline gap-2">
              <span className={`text-2xl font-display font-bold tabular-nums ${tier.textClass}`}>
                {sample?.fps !== null && sample?.fps !== undefined
                  ? sample.fps.toFixed(1)
                  : '--'}
              </span>
              <span className="text-[11px] font-semibold text-slate-300">
                FPS · {tier.label}
              </span>
            </div>
            <div className="text-[11px] font-mono text-slate-400 tabular-nums mt-0.5 truncate max-w-[165px]">
              {sample?.activePackage || 'Menunggu layar aktif'}
            </div>
          </div>

          <div className="text-right font-mono text-[11px] tabular-nums space-y-0.5 shrink-0">
            <div className="text-slate-200">
              Target {effectiveTargetHz}Hz{' '}
              {targetAchievementPct !== null ? `(${targetAchievementPct}%)` : ''}
            </div>
            <div className="text-slate-400">
              1%L: {sample?.onePercentLowFps ?? '-'} ·{' '}
              {sample?.socTempC ?? sample?.batteryTempC ?? '-'}°C
            </div>
          </div>
        </div>
      ) : (
        /* EXPANDED GAMING TELEMETRY HUD */
        <div className="p-3.5 space-y-3">
          {/* Primary Readout + 1% Low + Frame Time */}
          <div className="flex items-end justify-between gap-3 pb-2.5 border-b border-slate-800/80">
            <div>
              <div className="text-[11px] text-slate-400">
                FPS Aktual ({sample?.layerKind || 'SurfaceFlinger'})
              </div>
              <div className="flex items-baseline gap-2 mt-0.5">
                <span className={`text-3xl font-display font-bold tabular-nums ${tier.textClass}`}>
                  {sample?.fps !== null && sample?.fps !== undefined
                    ? sample.fps.toFixed(1)
                    : '--'}
                </span>
                <span className={`text-xs font-semibold ${tier.textClass}`}>
                  {tier.label}
                </span>
              </div>
            </div>

            <div className="text-right font-mono text-[11px] tabular-nums space-y-0.5">
              <div className="text-slate-200">
                1% Low:{' '}
                <span className="font-semibold text-amber-300">
                  {sample?.onePercentLowFps !== null &&
                  sample?.onePercentLowFps !== undefined
                    ? `${sample.onePercentLowFps} FPS`
                    : '-'}
                </span>
              </div>
              <div className="text-slate-400">
                Frame: {sample?.frameTimeMs ?? '-'} ms /{' '}
                <span className="text-slate-300">{targetBudgetMs} ms</span>
              </div>
              <div className="text-slate-400">
                Target: {effectiveTargetHz} Hz (
                {targetAchievementPct !== null ? `${targetAchievementPct}%` : '-'}
                {fpsDeltaFromTarget !== null
                  ? ` · ${fpsDeltaFromTarget >= 0 ? '+' : ''}${fpsDeltaFromTarget}`
                  : ''}
                ) · Jank:{' '}
                <span
                  className={
                    (sample?.jankFramesCount ?? 0) > 2
                      ? 'text-red-400 font-semibold'
                      : 'text-slate-200'
                  }
                >
                  {sample?.jankFramesCount ?? 0}
                </span>
              </div>
            </div>
          </div>

          {/* Custom Target FPS Limit Selector (60 / 90 / 120 / Auto) */}
          <div className="flex items-center justify-between gap-2 text-[11px]">
            <span className="text-slate-400 shrink-0">Batas Target Uji:</span>
            <div
              role="group"
              aria-label="Pilih batas target FPS perbandingan"
              className="inline-flex items-center gap-1 p-0.5 rounded-lg bg-[#090B10] border border-slate-800"
            >
              {(['auto', 60, 90, 120] as const).map((opt) => {
                const isActive = targetFpsLimit === opt;
                return (
                  <button
                    key={String(opt)}
                    type="button"
                    onClick={() => onChangeTargetFpsLimit(opt)}
                    className={`px-2 py-1 text-[11px] font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap tabular-nums ${
                      isActive
                        ? 'bg-amber-400 text-slate-950'
                        : 'text-slate-400 hover:text-slate-100'
                    }`}
                  >
                    {opt === 'auto' ? 'Auto' : `${opt}Hz`}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Active Game / SurfaceFlinger Layer */}
          <div className="text-[11px] space-y-0.5">
            <div className="flex items-center justify-between gap-2 text-slate-300">
              <span className="text-slate-400 shrink-0">Game / App:</span>
              <span className="font-mono text-amber-300 truncate">
                {sample?.activePackage || 'Tidak terdeteksi'}
              </span>
            </div>
            <div className="flex items-center justify-between gap-2 text-slate-400">
              <span className="shrink-0">Layer SF:</span>
              <span className="font-mono truncate" title={sample?.activeLayer || ''}>
                {sample?.activeLayer || 'Display default'}
              </span>
            </div>
          </div>

          {/* Session Summary Row */}
          <div className="grid grid-cols-5 gap-1 text-center font-mono text-[11px] tabular-nums bg-[#090B10] border border-slate-800 rounded-lg p-2">
            <div>
              <div className="text-[10px] text-slate-500">Min</div>
              <div className="font-semibold text-slate-200">
                {sessionStats.minFps ?? '-'}
              </div>
            </div>
            <div>
              <div className="text-[10px] text-slate-500">Rata2</div>
              <div className="font-semibold text-amber-300">
                {sessionStats.avgFps ?? '-'}
              </div>
            </div>
            <div>
              <div className="text-[10px] text-slate-500">Maks</div>
              <div className="font-semibold text-emerald-400">
                {sessionStats.maxFps ?? '-'}
              </div>
            </div>
            <div>
              <div className="text-[10px] text-slate-500">Stabil</div>
              <div
                className={`font-semibold ${
                  (sessionStats.stabilityPct ?? 0) >= 85
                    ? 'text-emerald-400'
                    : (sessionStats.stabilityPct ?? 0) >= 60
                    ? 'text-amber-300'
                    : 'text-red-400'
                }`}
              >
                {sessionStats.stabilityPct !== null
                  ? `${sessionStats.stabilityPct}%`
                  : '-'}
              </div>
            </div>
            <div>
              <div className="text-[10px] text-slate-500">Jank</div>
              <div className="font-semibold text-slate-200">
                {sessionStats.totalJank}
              </div>
            </div>
          </div>

          {/* Real-Time Sparkline */}
          <div className="space-y-1">
            <div className="flex items-center justify-between text-[11px] text-slate-400 tabular-nums">
              <span className="inline-flex items-center gap-1">
                <Activity className="w-3 h-3 text-amber-400" />
                <span>
                  Riwayat Frame vs {effectiveTargetHz}Hz ({history.length})
                </span>
              </span>
              <span>{sample?.timestamp || '-'}</span>
            </div>
            <div className="relative h-12 flex items-end gap-[3px] p-1.5 rounded-lg bg-[#07090D] border border-slate-800 overflow-hidden">
              <div
                aria-hidden="true"
                className="pointer-events-none absolute left-0 right-0 border-t border-dashed border-sky-400/50"
                style={{ bottom: '88%' }}
              />
              {recentBars.length === 0 ? (
                <div className="w-full text-center text-[11px] text-slate-500 self-center">
                  Menunggu sampel SurfaceFlinger pertama...
                </div>
              ) : (
                recentBars.map((item, idx) => {
                  const val = item.fps ?? 0;
                  const pct =
                    val > 0
                      ? Math.max(
                          10,
                          Math.min(100, Math.round((val / chartScaleMax) * 100))
                        )
                      : 8;
                  const ratio = val / effectiveTargetHz;
                  const barColor =
                    val === 0
                      ? 'bg-slate-700'
                      : ratio >= 0.88
                      ? 'bg-emerald-400/85'
                      : ratio >= 0.6
                      ? 'bg-amber-400/85'
                      : 'bg-red-400/85';
                  return (
                    <div
                      key={`${item.capturedAtMs}-${idx}`}
                      title={`${item.timestamp}: ${item.fps ?? '-'} / ${effectiveTargetHz} FPS | 1% Low ${item.onePercentLowFps ?? '-'} | ${item.frameTimeMs ?? '-'}ms | SoC ${item.socTempC ?? '-'}°C`}
                      className={`flex-1 rounded-xs ${barColor}`}
                      style={{ height: `${pct}%` }}
                    />
                  );
                })
              )}
            </div>
          </div>

          {/* Hardware Thermal & CPU Clock Row */}
          {(() => {
            const isHudTempPulsing = isThermalPulseTriggered(
              pulseSettings,
              sample?.socTempC,
              sample?.batteryTempC
            );
            const hudPulseClass = getThermalPulseClassName(
              pulseSettings.pulseSpeed
            );
            return (
              <div
                className={`flex items-center justify-between gap-2 text-[11px] font-mono tabular-nums px-2 py-1 rounded-md border transition-colors ${
                  isHudTempPulsing
                    ? `bg-red-950/35 border-red-500/80 text-red-200 ${hudPulseClass}`
                    : 'border-transparent text-slate-300 px-0 py-0.5'
                }`}
              >
                <span className="inline-flex items-center gap-1">
                  <Thermometer
                    className={`w-3 h-3 shrink-0 ${
                      isHudTempPulsing ? 'text-red-400' : 'text-amber-400'
                    }`}
                  />
                  <span>
                    SoC:{' '}
                    {sample?.socTempC !== null &&
                    sample?.socTempC !== undefined
                      ? `${sample.socTempC.toFixed(1)}°C`
                      : '-'}{' '}
                    · Bat:{' '}
                    {sample?.batteryTempC !== null &&
                    sample?.batteryTempC !== undefined
                      ? `${sample.batteryTempC.toFixed(1)}°C`
                      : '-'}
                  </span>
                </span>
                <span
                  className={
                    isHudTempPulsing ? 'text-red-300' : 'text-slate-400'
                  }
                >
                  {sample?.cpuLittleMhz ?? '-'}/{sample?.cpuBigMhz ?? '-'} MHz
                </span>
              </div>
            );
          })()}

          {/* Controls Footer */}
          <div className="pt-2 border-t border-slate-800/80 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-1.5">
              <div className="flex items-center gap-1">
                <select
                  aria-label="Interval sampling FPS"
                  value={intervalMs}
                  onChange={(e) => onChangeIntervalMs(Number(e.target.value))}
                  className="px-2 py-1 text-[11px] rounded-md bg-[#090B10] border border-slate-700 text-slate-200 focus:outline-none focus:ring-1 focus:ring-amber-400 cursor-pointer"
                >
                  <option value={1000}>1.0 dtk</option>
                  <option value={1500}>1.5 dtk</option>
                  <option value={2200}>2.2 dtk</option>
                </select>
                <button
                  type="button"
                  disabled={isExecuting}
                  onClick={onSampleOnce}
                  title="Baca satu sampel SurfaceFlinger sekarang"
                  className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium rounded-md border border-slate-700 bg-[#090B10] text-slate-200 hover:border-amber-400/70 transition-colors cursor-pointer disabled:opacity-45 whitespace-nowrap"
                >
                  <RefreshCw className="w-3 h-3" />
                  <span>Ukur</span>
                </button>
                <button
                  type="button"
                  onClick={onResetSession}
                  disabled={history.length === 0}
                  title="Reset riwayat sesi gaming"
                  className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium rounded-md border border-slate-700 bg-[#090B10] text-slate-200 hover:border-slate-500 transition-colors cursor-pointer disabled:opacity-45 whitespace-nowrap"
                >
                  <RotateCcw className="w-3 h-3" />
                  <span>Reset</span>
                </button>
              </div>

              <button
                type="button"
                onClick={handleExportCsv}
                disabled={history.length === 0}
                className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold rounded-md bg-amber-400 text-slate-950 hover:bg-amber-300 transition-colors cursor-pointer disabled:opacity-45 whitespace-nowrap"
              >
                <Download className="w-3 h-3" />
                <span>CSV</span>
              </button>
            </div>

            <div className="flex items-center justify-between gap-2">
              <button
                type="button"
                disabled={isExecuting}
                onClick={() =>
                  onTogglePhoneOverlay(!(sample?.refreshOverlayOnPhone ?? false))
                }
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-medium rounded-md border transition-colors cursor-pointer disabled:opacity-45 whitespace-nowrap ${
                  sample?.refreshOverlayOnPhone
                    ? 'border-emerald-500/60 bg-emerald-500/15 text-emerald-300'
                    : 'border-slate-700 bg-[#090B10] text-slate-300 hover:border-amber-400/70'
                }`}
              >
                <Monitor className="w-3 h-3 shrink-0" />
                <span>
                  {sample?.refreshOverlayOnPhone
                    ? 'Overlay Hz di HP: Aktif'
                    : 'Tampilkan Hz di Layar HP'}
                </span>
              </button>

              <div className="flex items-center gap-1 text-[10px] text-slate-400">
                <span>Posisi:</span>
                <button
                  type="button"
                  onClick={() => snapCorner('tl')}
                  className="px-1.5 py-0.5 rounded border border-slate-800 hover:border-slate-600 cursor-pointer"
                  title="Tempel ke kiri atas"
                >
                  KA
                </button>
                <button
                  type="button"
                  onClick={() => snapCorner('tr')}
                  className="px-1.5 py-0.5 rounded border border-slate-800 hover:border-slate-600 cursor-pointer"
                  title="Tempel ke kanan atas"
                >
                  KnA
                </button>
                <button
                  type="button"
                  onClick={() => snapCorner('br')}
                  className="px-1.5 py-0.5 rounded border border-slate-800 hover:border-slate-600 cursor-pointer"
                  title="Tempel ke kanan bawah"
                >
                  KnB
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
