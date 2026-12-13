import React, { useEffect, useMemo, useState } from 'react';
import { motion } from 'motion/react';
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  Clock,
  Cpu,
  Download,
  Flame,
  Gamepad2,
  GitCompare,
  Play,
  ShieldAlert,
  Square,
  Trash2,
} from 'lucide-react';
import { POPULAR_POCO_GAMES } from '../data/pocoPackages';
import {
  SurfaceFlingerFloatingSample,
  ThermalFpsSnapshot,
} from '../utils/webAdb';
import { downloadTextFile } from '../utils/scriptGenerator';
import { escapeCsvCell } from '../utils/security';
import { CustomFpsTarget } from './FloatingFpsOverlay';

export const GAMING_SESSION_REPORTS_STORAGE_KEY =
  'poco_gaming_session_reports_v1';

export type ThrottlingSeverity = 'stable' | 'mild' | 'severe';

export interface GamingSessionReport {
  id: string;
  label: string;
  gamePackage: string;
  startedAtMs: number;
  endedAtMs: number;
  durationSec: number;
  sampleCount: number;
  targetFpsLimit: CustomFpsTarget;
  avgFps: number | null;
  minFps: number | null;
  maxFps: number | null;
  onePercentLowAvg: number | null;
  totalJankFrames: number;
  startSocTempC: number | null;
  peakSocTempC: number | null;
  socTempRiseC: number | null;
  startBatteryTempC: number | null;
  peakBatteryTempC: number | null;
  batteryTempRiseC: number | null;
  startCpuBigMhz: number | null;
  minCpuBigMhz: number | null;
  cpuClockDropPct: number | null;
  throttlingStatus: ThrottlingSeverity;
  throttlingReason: string;
}

interface GamingSessionReportPanelProps {
  isUsbConnected: boolean;
  isExecuting: boolean;
  floatingFpsHistory: SurfaceFlingerFloatingSample[];
  thermalHistory: ThermalFpsSnapshot[];
  isFloatingFpsPolling: boolean;
  targetFpsLimit: CustomFpsTarget;
  onStartLiveSurfaceFps: () => void;
  onSampleThermalFps: (silent?: boolean) => Promise<void> | void;
}

function loadSavedReports(): GamingSessionReport[] {
  try {
    const raw = localStorage.getItem(GAMING_SESSION_REPORTS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (item): item is GamingSessionReport =>
          Boolean(item) &&
          typeof item === 'object' &&
          typeof item.id === 'string' &&
          typeof item.startedAtMs === 'number'
      )
      .slice(0, 20);
  } catch {
    return [];
  }
}

function formatDurationClock(totalSec: number): string {
  const s = Math.max(0, Math.round(totalSec));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${String(m).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
}

function computeSessionMetrics(
  startMs: number,
  endMs: number,
  label: string,
  gamePackage: string,
  targetFpsLimit: CustomFpsTarget,
  fpsSamples: SurfaceFlingerFloatingSample[],
  thermalSamples: ThermalFpsSnapshot[]
): Omit<GamingSessionReport, 'id'> {
  const winFps = fpsSamples.filter(
    (s) => s.capturedAtMs >= startMs && s.capturedAtMs <= endMs
  );
  const winThermal = thermalSamples.filter(
    (s) =>
      typeof s.capturedAtMs === 'number' &&
      s.capturedAtMs >= startMs &&
      s.capturedAtMs <= endMs
  );

  const fpsVals = winFps
    .map((s) => s.fps)
    .filter((v): v is number => v !== null && Number.isFinite(v) && v > 0);
  const lowVals = winFps
    .map((s) => s.onePercentLowFps)
    .filter((v): v is number => v !== null && Number.isFinite(v) && v > 0);

  const avgFps =
    fpsVals.length > 0
      ? Math.round((fpsVals.reduce((a, b) => a + b, 0) / fpsVals.length) * 10) /
        10
      : null;
  const minFps =
    fpsVals.length > 0 ? Math.round(Math.min(...fpsVals) * 10) / 10 : null;
  const maxFps =
    fpsVals.length > 0 ? Math.round(Math.max(...fpsVals) * 10) / 10 : null;
  const onePercentLowAvg =
    lowVals.length > 0
      ? Math.round((lowVals.reduce((a, b) => a + b, 0) / lowVals.length) * 10) /
        10
      : null;
  const totalJankFrames = winFps.reduce((sum, s) => sum + (s.jankFramesCount || 0), 0);

  const socTemps = [
    ...winFps.map((s) => s.socTempC),
    ...winThermal.map((s) => s.socTempC),
  ].filter((v): v is number => v !== null && Number.isFinite(v));

  const battTemps = [
    ...winFps.map((s) => s.batteryTempC),
    ...winThermal.map((s) => s.batteryTempC),
  ].filter((v): v is number => v !== null && Number.isFinite(v));

  const bigClocks = [
    ...winFps.map((s) => s.cpuBigMhz),
    ...winThermal.map((s) => s.cpuBigMhz),
  ].filter((v): v is number => v !== null && Number.isFinite(v) && v > 0);

  const startSocTempC = socTemps.length > 0 ? socTemps[0] : null;
  const peakSocTempC = socTemps.length > 0 ? Math.max(...socTemps) : null;
  const socTempRiseC =
    startSocTempC !== null && peakSocTempC !== null
      ? Math.round((peakSocTempC - startSocTempC) * 10) / 10
      : null;

  const startBatteryTempC = battTemps.length > 0 ? battTemps[0] : null;
  const peakBatteryTempC = battTemps.length > 0 ? Math.max(...battTemps) : null;
  const batteryTempRiseC =
    startBatteryTempC !== null && peakBatteryTempC !== null
      ? Math.round((peakBatteryTempC - startBatteryTempC) * 10) / 10
      : null;

  const startCpuBigMhz = bigClocks.length > 0 ? bigClocks[0] : null;
  const maxCpuBigMhz = bigClocks.length > 0 ? Math.max(...bigClocks) : null;
  const minCpuBigMhz = bigClocks.length > 0 ? Math.min(...bigClocks) : null;
  const cpuClockDropPct =
    maxCpuBigMhz !== null && minCpuBigMhz !== null && maxCpuBigMhz > 0
      ? Math.round(((maxCpuBigMhz - minCpuBigMhz) / maxCpuBigMhz) * 1000) / 10
      : null;

  const numericTargetFps =
    typeof targetFpsLimit === 'number' ? targetFpsLimit : 90;

  let throttlingStatus: ThrottlingSeverity = 'stable';
  let throttlingReason =
    'Clock CPU & frame rate terjaga konsisten sepanjang sesi.';

  if (
    (cpuClockDropPct !== null &&
      cpuClockDropPct >= 18 &&
      peakSocTempC !== null &&
      peakSocTempC >= 43) ||
    (avgFps !== null &&
      minFps !== null &&
      avgFps < numericTargetFps * 0.72 &&
      minFps < numericTargetFps * 0.55 &&
      (socTempRiseC ?? 0) >= 3.5)
  ) {
    throttlingStatus = 'severe';
    throttlingReason = `Penurunan clock CPU ${cpuClockDropPct ?? '-'}% pada suhu puncak ${peakSocTempC?.toFixed(1) ?? '-'}°C memicu thermal throttling.`;
  } else if (
    (cpuClockDropPct !== null && cpuClockDropPct >= 10) ||
    (peakSocTempC !== null &&
      peakSocTempC >= 42 &&
      avgFps !== null &&
      onePercentLowAvg !== null &&
      onePercentLowAvg < avgFps * 0.72)
  ) {
    throttlingStatus = 'mild';
    throttlingReason = `Terdeteksi penyesuaian clock ringan (${cpuClockDropPct ?? '-'}%) atau fluktuasi 1% Low FPS saat suhu naik.`;
  } else if (winFps.length + winThermal.length < 2) {
    throttlingReason =
      'Sampel masih minimal; rekam minimal 15–30 detik sambil bermain agar deteksi throttling akurat.';
  }

  return {
    label,
    gamePackage,
    startedAtMs: startMs,
    endedAtMs: endMs,
    durationSec: Math.max(1, Math.round((endMs - startMs) / 1000)),
    sampleCount: Math.max(winFps.length, winThermal.length),
    targetFpsLimit,
    avgFps,
    minFps,
    maxFps,
    onePercentLowAvg,
    totalJankFrames,
    startSocTempC,
    peakSocTempC,
    socTempRiseC,
    startBatteryTempC,
    peakBatteryTempC,
    batteryTempRiseC,
    startCpuBigMhz,
    minCpuBigMhz,
    cpuClockDropPct,
    throttlingStatus,
    throttlingReason,
  };
}

export const GamingSessionReportPanel: React.FC<GamingSessionReportPanelProps> = ({
  isUsbConnected,
  isExecuting,
  floatingFpsHistory,
  thermalHistory,
  isFloatingFpsPolling,
  targetFpsLimit,
  onStartLiveSurfaceFps,
  onSampleThermalFps,
}) => {
  const [reports, setReports] = useState<GamingSessionReport[]>(() =>
    loadSavedReports()
  );
  const [sessionLabel, setSessionLabel] = useState('Push Rank 90Hz');
  const [selectedGamePkg, setSelectedGamePkg] = useState('com.mobile.legends');
  const [activeStartMs, setActiveStartMs] = useState<number | null>(null);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const [compareLeftId, setCompareLeftId] = useState<string>('');
  const [compareRightId, setCompareRightId] = useState<string>('');

  useEffect(() => {
    try {
      localStorage.setItem(
        GAMING_SESSION_REPORTS_STORAGE_KEY,
        JSON.stringify(reports)
      );
    } catch {
      // Ignore storage quota errors
    }
  }, [reports]);

  useEffect(() => {
    if (reports.length >= 2) {
      if (!compareLeftId || !reports.some((r) => r.id === compareLeftId)) {
        setCompareLeftId(reports[1].id);
      }
      if (!compareRightId || !reports.some((r) => r.id === compareRightId)) {
        setCompareRightId(reports[0].id);
      }
    }
  }, [reports, compareLeftId, compareRightId]);

  useEffect(() => {
    if (activeStartMs === null) return;
    const timer = window.setInterval(() => {
      setNowMs(Date.now());
    }, 1000);
    return () => window.clearInterval(timer);
  }, [activeStartMs]);

  const liveMetrics = useMemo(() => {
    if (activeStartMs === null) return null;
    return computeSessionMetrics(
      activeStartMs,
      nowMs,
      sessionLabel.trim() || 'Sesi Gaming',
      selectedGamePkg,
      targetFpsLimit,
      floatingFpsHistory,
      thermalHistory
    );
  }, [
    activeStartMs,
    nowMs,
    sessionLabel,
    selectedGamePkg,
    targetFpsLimit,
    floatingFpsHistory,
    thermalHistory,
  ]);

  const handleStartSession = () => {
    const start = Date.now();
    setActiveStartMs(start);
    setNowMs(start);
    if (isUsbConnected) {
      if (!isFloatingFpsPolling) {
        onStartLiveSurfaceFps();
      }
      void onSampleThermalFps(true);
    }
  };

  const handleStopAndSave = () => {
    if (activeStartMs === null) return;
    const end = Date.now();
    const computed = computeSessionMetrics(
      activeStartMs,
      end,
      sessionLabel.trim() || `Sesi ${new Date(activeStartMs).toLocaleTimeString('id-ID')}`,
      selectedGamePkg,
      targetFpsLimit,
      floatingFpsHistory,
      thermalHistory
    );
    const saved: GamingSessionReport = {
      id: `gs_${end}_${Math.random().toString(36).slice(2, 6)}`,
      ...computed,
    };
    setReports((prev) => [saved, ...prev].slice(0, 20));
    setActiveStartMs(null);
  };

  const handleDeleteReport = (id: string) => {
    setReports((prev) => prev.filter((r) => r.id !== id));
  };

  const handleExportReportCsv = (r: GamingSessionReport) => {
    const rows = [
      ['Metrik', 'Nilai'],
      ['Label Sesi', r.label],
      ['Game', r.gamePackage],
      ['Durasi', formatDurationClock(r.durationSec)],
      ['Sampel', String(r.sampleCount)],
      [
        'Target FPS',
        r.targetFpsLimit === 'auto'
          ? 'Otomatis (Layar)'
          : `${r.targetFpsLimit} FPS`,
      ],
      ['Rata-rata FPS', r.avgFps !== null ? r.avgFps.toFixed(1) : '-'],
      ['Min FPS', r.minFps !== null ? r.minFps.toFixed(1) : '-'],
      ['1% Low FPS', r.onePercentLowAvg !== null ? r.onePercentLowAvg.toFixed(1) : '-'],
      ['Total Jank Frames', String(r.totalJankFrames)],
      ['Puncak Suhu SoC (C)', r.peakSocTempC !== null ? r.peakSocTempC.toFixed(1) : '-'],
      ['Kenaikan Suhu SoC (C)', r.socTempRiseC !== null ? r.socTempRiseC.toFixed(1) : '-'],
      ['Puncak Suhu Baterai (C)', r.peakBatteryTempC !== null ? r.peakBatteryTempC.toFixed(1) : '-'],
      ['Drop Clock CPU Big (%)', r.cpuClockDropPct !== null ? `${r.cpuClockDropPct}%` : '-'],
      ['Status Throttling', r.throttlingStatus.toUpperCase()],
      ['Catatan Analisis', r.throttlingReason],
    ]
      .map((pair) => pair.map(escapeCsvCell).join(','))
      .join('\n');

    downloadTextFile(`laporan-gaming-${r.id}.csv`, rows);
  };

  const leftReport = reports.find((r) => r.id === compareLeftId) ?? null;
  const rightReport = reports.find((r) => r.id === compareRightId) ?? null;

  const renderStatusLabel = (status: ThrottlingSeverity) => {
    if (status === 'severe') {
      return (
        <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-red-400">
          <ShieldAlert className="w-3.5 h-3.5" />
          <span>Thermal Throttling Aktif</span>
        </span>
      );
    }
    if (status === 'mild') {
      return (
        <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-amber-300">
          <AlertTriangle className="w-3.5 h-3.5" />
          <span>Throttle Ringan</span>
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-400">
        <CheckCircle2 className="w-3.5 h-3.5" />
        <span>Stabil (Tanpa Throttling)</span>
      </span>
    );
  };

  return (
    <div className="border border-slate-800 bg-[#0D1018] rounded-xl p-5 space-y-4">
      <div className="flex flex-col lg:flex-row lg:items-start lg:justify-between gap-3 pb-3 border-b border-slate-800/80">
        <div>
          <div className="flex flex-wrap items-center gap-x-2 text-xs text-slate-400">
            <span className="inline-flex items-center gap-1.5 font-medium text-amber-300">
              <Gamepad2 className="w-3.5 h-3.5" />
              <span>Laporan Sesi Gaming &amp; Deteksi Throttling</span>
            </span>
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums text-slate-300">
              {reports.length} laporan tersimpan
            </span>
          </div>
          <h3 className="text-base font-semibold text-slate-100 mt-1">
            Rekam Stabilitas FPS, Kenaikan Suhu &amp; Penurunan Clock CPU
          </h3>
          <p className="text-xs text-slate-400 mt-1 max-w-3xl leading-relaxed">
            Mulai perekaman sesi saat bermain untuk menghitung rata-rata FPS, 1% Low FPS, delta suhu SoC/baterai, serta mendeteksi otomatis apakah CPU MediaTek mengalami thermal throttling. Bandingkan hasil sebelum dan sesudah debloat/optimasi.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {activeStartMs === null ? (
            <button
              type="button"
              disabled={isExecuting}
              onClick={handleStartSession}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg bg-amber-400 text-slate-950 hover:bg-amber-300 transition-colors cursor-pointer disabled:opacity-45 whitespace-nowrap"
            >
              <Play className="w-3.5 h-3.5" />
              <span>Mulai Rekam Sesi Gaming</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={handleStopAndSave}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg bg-red-500 text-white hover:bg-red-400 transition-colors cursor-pointer whitespace-nowrap"
            >
              <Square className="w-3.5 h-3.5" />
              <span>Akhiri &amp; Simpan ({formatDurationClock(liveMetrics?.durationSec ?? 0)})</span>
            </button>
          )}
        </div>
      </div>

      {/* Session Label & Game Selector */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        <div className="space-y-1">
          <label className="text-[11px] font-medium text-slate-300">
            Nama / Catatan Sesi
          </label>
          <input
            type="text"
            value={sessionLabel}
            onChange={(e) => setSessionLabel(e.target.value)}
            disabled={activeStartMs !== null}
            placeholder="Contoh: Sesudah Debloat MIUI + Mode 90Hz"
            className="w-full px-3 py-2 text-xs bg-[#0B0E15] border border-slate-800 rounded-lg text-slate-100 focus:outline-none focus:ring-2 focus:ring-amber-400 disabled:opacity-60"
          />
        </div>

        <div className="space-y-1">
          <label className="text-[11px] font-medium text-slate-300">
            Target Game
          </label>
          <select
            value={selectedGamePkg}
            onChange={(e) => setSelectedGamePkg(e.target.value)}
            disabled={activeStartMs !== null}
            aria-label="Pilih game sesi"
            className="w-full px-3 py-2 text-xs bg-[#0B0E15] border border-slate-800 rounded-lg text-slate-100 focus:outline-none focus:ring-2 focus:ring-amber-400 disabled:opacity-60"
          >
            {POPULAR_POCO_GAMES.map((g) => (
              <option key={g.id} value={g.id}>
                {g.name} ({g.id})
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Live Recording HUD Summary */}
      {liveMetrics && (
        <div className="rounded-xl border border-amber-400/50 bg-amber-400/[0.05] p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-semibold text-amber-300">
              <Clock className="w-3.5 h-3.5" />
              <span className="font-mono tabular-nums">
                Sedang Merekam · {formatDurationClock(liveMetrics.durationSec)} ·{' '}
                {liveMetrics.sampleCount} sampel
              </span>
            </div>
            {renderStatusLabel(liveMetrics.throttlingStatus)}
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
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
              className="group relative overflow-hidden rounded-lg bg-[#090B10] border border-slate-800 p-2.5 transition-[border-color,box-shadow,background-color] duration-250 ease-out hover:border-emerald-500/45 hover:bg-[#0D111A] hover:shadow-[0_12px_24px_-12px_rgba(16,185,129,0.22)]"
            >
              <div className="pointer-events-none absolute inset-x-0 top-0 h-[1px] bg-gradient-to-r from-transparent via-emerald-400/75 to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-300" />
              <div className="text-[10px] text-slate-400">Rata-rata / Min FPS</div>
              <div className="text-sm font-mono font-bold tabular-nums text-emerald-300 mt-0.5 transition-colors duration-200 group-hover:text-emerald-200">
                {liveMetrics.avgFps !== null ? liveMetrics.avgFps.toFixed(1) : '-'} /{' '}
                {liveMetrics.minFps !== null ? liveMetrics.minFps.toFixed(1) : '-'}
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
              className="group relative overflow-hidden rounded-lg bg-[#090B10] border border-slate-800 p-2.5 transition-[border-color,box-shadow,background-color] duration-250 ease-out hover:border-amber-400/50 hover:bg-[#0D111A] hover:shadow-[0_12px_24px_-12px_rgba(245,158,11,0.22)]"
            >
              <div className="pointer-events-none absolute inset-x-0 top-0 h-[1px] bg-gradient-to-r from-transparent via-amber-400/75 to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-300" />
              <div className="text-[10px] text-slate-400">1% Low FPS</div>
              <div className="text-sm font-mono font-bold tabular-nums text-amber-300 mt-0.5 transition-colors duration-200 group-hover:text-amber-200">
                {liveMetrics.onePercentLowAvg !== null
                  ? `${liveMetrics.onePercentLowAvg.toFixed(1)} FPS`
                  : '-'}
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
              className="group relative overflow-hidden rounded-lg bg-[#090B10] border border-slate-800 p-2.5 transition-[border-color,box-shadow,background-color] duration-250 ease-out hover:border-red-400/50 hover:bg-[#0D111A] hover:shadow-[0_12px_24px_-12px_rgba(248,113,113,0.22)]"
            >
              <div className="pointer-events-none absolute inset-x-0 top-0 h-[1px] bg-gradient-to-r from-transparent via-red-400/75 to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-300" />
              <div className="text-[10px] text-slate-400">Puncak Suhu SoC</div>
              <div className="text-sm font-mono font-bold tabular-nums text-red-300 mt-0.5 transition-colors duration-200 group-hover:text-red-200">
                {liveMetrics.peakSocTempC !== null
                  ? `${liveMetrics.peakSocTempC.toFixed(1)} °C`
                  : '-'}
                {liveMetrics.socTempRiseC !== null
                  ? ` (+${liveMetrics.socTempRiseC.toFixed(1)}°)`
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
              className="group relative overflow-hidden rounded-lg bg-[#090B10] border border-slate-800 p-2.5 transition-[border-color,box-shadow,background-color] duration-250 ease-out hover:border-sky-400/50 hover:bg-[#0D111A] hover:shadow-[0_12px_24px_-12px_rgba(56,189,248,0.22)]"
            >
              <div className="pointer-events-none absolute inset-x-0 top-0 h-[1px] bg-gradient-to-r from-transparent via-sky-400/75 to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-300" />
              <div className="text-[10px] text-slate-400">Drop Clock CPU Big</div>
              <div className="text-sm font-mono font-bold tabular-nums text-sky-300 mt-0.5 transition-colors duration-200 group-hover:text-sky-200">
                {liveMetrics.cpuClockDropPct !== null
                  ? `${liveMetrics.cpuClockDropPct.toFixed(1)}%`
                  : '-'}
              </div>
            </motion.div>
          </div>
          <p className="text-[11px] text-slate-300">{liveMetrics.throttlingReason}</p>
        </div>
      )}

      {/* Before vs After Comparison */}
      {reports.length >= 2 && leftReport && rightReport && (
        <div className="rounded-xl border border-slate-800 bg-[#0B0E15] p-4 space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-semibold text-slate-200">
              <GitCompare className="w-4 h-4 text-amber-400" />
              <span>Bandingkan Sesi (Sebelum vs Sesudah Optimasi)</span>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <select
              value={compareLeftId}
              onChange={(e) => setCompareLeftId(e.target.value)}
              aria-label="Pilih sesi pembanding A"
              className="px-2.5 py-1.5 text-xs bg-[#07090D] border border-slate-800 rounded-lg text-slate-200"
            >
              {reports.map((r) => (
                <option key={r.id} value={r.id}>
                  A: {r.label} ({r.avgFps !== null ? `${r.avgFps} FPS` : 'No FPS'})
                </option>
              ))}
            </select>
            <select
              value={compareRightId}
              onChange={(e) => setCompareRightId(e.target.value)}
              aria-label="Pilih sesi pembanding B"
              className="px-2.5 py-1.5 text-xs bg-[#07090D] border border-slate-800 rounded-lg text-slate-200"
            >
              {reports.map((r) => (
                <option key={r.id} value={r.id}>
                  B: {r.label} ({r.avgFps !== null ? `${r.avgFps} FPS` : 'No FPS'})
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs font-mono tabular-nums">
            {(() => {
              const fpsDiff =
                leftReport.avgFps !== null && rightReport.avgFps !== null
                  ? Math.round((rightReport.avgFps - leftReport.avgFps) * 10) / 10
                  : null;
              const lowDiff =
                leftReport.onePercentLowAvg !== null &&
                rightReport.onePercentLowAvg !== null
                  ? Math.round(
                      (rightReport.onePercentLowAvg -
                        leftReport.onePercentLowAvg) *
                        10
                    ) / 10
                  : null;
              const tempDiff =
                leftReport.peakSocTempC !== null &&
                rightReport.peakSocTempC !== null
                  ? Math.round(
                      (rightReport.peakSocTempC - leftReport.peakSocTempC) * 10
                    ) / 10
                  : null;
              const dropDiff =
                leftReport.cpuClockDropPct !== null &&
                rightReport.cpuClockDropPct !== null
                  ? Math.round(
                      (rightReport.cpuClockDropPct - leftReport.cpuClockDropPct) *
                        10
                    ) / 10
                  : null;

              return (
                <>
                  <motion.div
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.24, delay: 0, ease: [0.16, 1, 0.3, 1] }}
                    whileHover={{
                      y: -2.5,
                      scale: 1.012,
                      transition: { type: 'spring', stiffness: 420, damping: 26 },
                    }}
                    className="group relative overflow-hidden rounded-lg bg-[#090B10] border border-slate-800 p-2.5 transition-[border-color,box-shadow,background-color] duration-250 ease-out hover:border-emerald-500/45 hover:bg-[#0D111A] hover:shadow-[0_10px_24px_-12px_rgba(16,185,129,0.2)]"
                  >
                    <div className="text-[10px] font-sans text-slate-400">Selisih Avg FPS</div>
                    <div
                      className={`text-sm font-bold mt-0.5 ${
                        fpsDiff === null
                          ? 'text-slate-300'
                          : fpsDiff >= 0
                          ? 'text-emerald-400'
                          : 'text-red-400'
                      }`}
                    >
                      {fpsDiff !== null
                        ? `${fpsDiff > 0 ? '+' : ''}${fpsDiff.toFixed(1)} FPS`
                        : '-'}
                    </div>
                  </motion.div>
                  <motion.div
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.24, delay: 0.04, ease: [0.16, 1, 0.3, 1] }}
                    whileHover={{
                      y: -2.5,
                      scale: 1.012,
                      transition: { type: 'spring', stiffness: 420, damping: 26 },
                    }}
                    className="group relative overflow-hidden rounded-lg bg-[#090B10] border border-slate-800 p-2.5 transition-[border-color,box-shadow,background-color] duration-250 ease-out hover:border-amber-400/50 hover:bg-[#0D111A] hover:shadow-[0_10px_24px_-12px_rgba(245,158,11,0.2)]"
                  >
                    <div className="text-[10px] font-sans text-slate-400">Selisih 1% Low</div>
                    <div
                      className={`text-sm font-bold mt-0.5 ${
                        lowDiff === null
                          ? 'text-slate-300'
                          : lowDiff >= 0
                          ? 'text-emerald-400'
                          : 'text-red-400'
                      }`}
                    >
                      {lowDiff !== null
                        ? `${lowDiff > 0 ? '+' : ''}${lowDiff.toFixed(1)} FPS`
                        : '-'}
                    </div>
                  </motion.div>
                  <motion.div
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.24, delay: 0.08, ease: [0.16, 1, 0.3, 1] }}
                    whileHover={{
                      y: -2.5,
                      scale: 1.012,
                      transition: { type: 'spring', stiffness: 420, damping: 26 },
                    }}
                    className="group relative overflow-hidden rounded-lg bg-[#090B10] border border-slate-800 p-2.5 transition-[border-color,box-shadow,background-color] duration-250 ease-out hover:border-red-400/45 hover:bg-[#0D111A] hover:shadow-[0_10px_24px_-12px_rgba(248,113,113,0.2)]"
                  >
                    <div className="text-[10px] font-sans text-slate-400">Selisih Puncak SoC</div>
                    <div
                      className={`text-sm font-bold mt-0.5 ${
                        tempDiff === null
                          ? 'text-slate-300'
                          : tempDiff <= 0
                          ? 'text-emerald-400'
                          : 'text-red-400'
                      }`}
                    >
                      {tempDiff !== null
                        ? `${tempDiff > 0 ? '+' : ''}${tempDiff.toFixed(1)} °C`
                        : '-'}
                    </div>
                  </motion.div>
                  <motion.div
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.24, delay: 0.12, ease: [0.16, 1, 0.3, 1] }}
                    whileHover={{
                      y: -2.5,
                      scale: 1.012,
                      transition: { type: 'spring', stiffness: 420, damping: 26 },
                    }}
                    className="group relative overflow-hidden rounded-lg bg-[#090B10] border border-slate-800 p-2.5 transition-[border-color,box-shadow,background-color] duration-250 ease-out hover:border-sky-400/50 hover:bg-[#0D111A] hover:shadow-[0_10px_24px_-12px_rgba(56,189,248,0.2)]"
                  >
                    <div className="text-[10px] font-sans text-slate-400">Selisih Drop Clock</div>
                    <div
                      className={`text-sm font-bold mt-0.5 ${
                        dropDiff === null
                          ? 'text-slate-300'
                          : dropDiff <= 0
                          ? 'text-emerald-400'
                          : 'text-red-400'
                      }`}
                    >
                      {dropDiff !== null
                        ? `${dropDiff > 0 ? '+' : ''}${dropDiff.toFixed(1)}%`
                        : '-'}
                    </div>
                  </motion.div>
                </>
              );
            })()}
          </div>
        </div>
      )}

      {/* Saved Reports History List */}
      {reports.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-800 bg-[#0B0E15] py-7 px-4 text-center text-xs text-slate-400">
          Belum ada laporan sesi gaming tersimpan. Klik <strong className="text-amber-300">Mulai Rekam Sesi Gaming</strong> lalu mainkan game selama beberapa menit untuk merekam metrik FPS, suhu, dan throttling CPU.
        </div>
      ) : (
        <div className="divide-y divide-slate-800/80 rounded-xl border border-slate-800 bg-[#0B0E15] px-4">
          {reports.map((r) => (
            <div key={r.id} className="py-3.5 space-y-2">
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                    <span className="text-sm font-semibold text-slate-100">
                      {r.label}
                    </span>
                    <span className="text-[11px] font-mono text-slate-400">
                      {r.gamePackage}
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-x-2 text-[11px] font-mono tabular-nums text-slate-400 mt-0.5">
                    <span>{new Date(r.startedAtMs).toLocaleString('id-ID')}</span>
                    <span aria-hidden="true">·</span>
                    <span>Durasi {formatDurationClock(r.durationSec)}</span>
                    <span aria-hidden="true">·</span>
                    <span>{r.sampleCount} sampel</span>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  {renderStatusLabel(r.throttlingStatus)}
                  <button
                    type="button"
                    onClick={() => handleExportReportCsv(r)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium rounded border border-slate-700 bg-[#12161F] text-slate-200 hover:border-amber-400/70 cursor-pointer"
                  >
                    <Download className="w-3 h-3" />
                    <span>CSV</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDeleteReport(r.id)}
                    aria-label={`Hapus laporan ${r.label}`}
                    className="inline-flex items-center p-1.5 text-slate-400 hover:text-red-400 rounded border border-slate-800 hover:border-red-400/40 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] font-mono tabular-nums text-slate-300">
                <span className="inline-flex items-center gap-1">
                  <Activity className="w-3 h-3 text-emerald-400" />
                  Avg {r.avgFps !== null ? `${r.avgFps.toFixed(1)}` : '-'} / Min{' '}
                  {r.minFps !== null ? `${r.minFps.toFixed(1)}` : '-'} FPS (1% Low:{' '}
                  {r.onePercentLowAvg !== null
                    ? `${r.onePercentLowAvg.toFixed(1)}`
                    : '-'}
                  )
                </span>
                <span className="inline-flex items-center gap-1">
                  <Flame className="w-3 h-3 text-red-400" />
                  SoC Puncak {r.peakSocTempC !== null ? `${r.peakSocTempC.toFixed(1)}°C` : '-'}
                  {r.socTempRiseC !== null ? ` (+${r.socTempRiseC.toFixed(1)}°)` : ''}
                </span>
                <span className="inline-flex items-center gap-1">
                  <Cpu className="w-3 h-3 text-sky-400" />
                  Drop Clock:{' '}
                  {r.cpuClockDropPct !== null ? `${r.cpuClockDropPct.toFixed(1)}%` : '-'}
                </span>
              </div>
              <p className="text-[11px] text-slate-400">{r.throttlingReason}</p>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
