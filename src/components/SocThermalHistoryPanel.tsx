import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  Bell,
  BellOff,
  Cpu,
  Download,
  Flame,
  Pause,
  Play,
  RefreshCw,
  RotateCcw,
  Thermometer,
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
import { useProcessNotification } from './ProcessNotificationContext';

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
  onTriggerPhoneVibration?: () => Promise<void> | void;
}

type ThermalChartMode = 'thermal' | 'clock';
type ThermalWindowFilter = '20' | '45' | 'all';
type ThermalAlertMode = 'both' | 'sound' | 'vibrate' | 'off';

const DEFAULT_SOC_ALERT_THRESHOLD_C = 42.0;
const MIN_SOC_ALERT_THRESHOLD_C = 36.0;
const MAX_SOC_ALERT_THRESHOLD_C = 50.0;
const ALERT_THRESHOLD_PRESETS = [38, 40, 42, 44, 45, 47] as const;
const ALERT_THRESHOLD_STORAGE_KEY = 'poco_soc_alert_threshold_c';
const ALERT_COOLDOWN_MS = 12000;

function loadSavedAlertThresholdC(): number {
  if (typeof window === 'undefined') return DEFAULT_SOC_ALERT_THRESHOLD_C;
  try {
    const raw = window.localStorage.getItem(ALERT_THRESHOLD_STORAGE_KEY);
    if (!raw) return DEFAULT_SOC_ALERT_THRESHOLD_C;
    const parsed = Number(raw);
    if (
      Number.isFinite(parsed) &&
      parsed >= MIN_SOC_ALERT_THRESHOLD_C &&
      parsed <= MAX_SOC_ALERT_THRESHOLD_C
    ) {
      return Math.round(parsed * 2) / 2;
    }
  } catch {
    // Ignore storage read errors
  }
  return DEFAULT_SOC_ALERT_THRESHOLD_C;
}

function playThermalAlertBeep(): boolean {
  if (typeof window === 'undefined') return false;
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext })
      .webkitAudioContext;
  if (!AudioCtx) return false;

  try {
    const ctx = new AudioCtx();
    if (ctx.state === 'suspended') {
      void ctx.resume();
    }
    const now = ctx.currentTime;

    const scheduleTone = (freq: number, startOffset: number, dur: number) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now + startOffset);
      gain.gain.setValueAtTime(0.001, now + startOffset);
      gain.gain.exponentialRampToValueAtTime(0.2, now + startOffset + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, now + startOffset + dur);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + startOffset);
      osc.stop(now + startOffset + dur + 0.02);
    };

    scheduleTone(880, 0, 0.14);
    scheduleTone(1174.66, 0.18, 0.18);

    window.setTimeout(() => {
      void ctx.close().catch(() => {});
    }, 650);
    return true;
  } catch {
    return false;
  }
}

interface ThermalChartPoint {
  index: number;
  time: string;
  socTempC: number | null;
  batteryTempC: number | null;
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
}

const ThermalChartTooltip: React.FC<ThermalTooltipProps> = ({
  active,
  payload,
  chartMode,
}) => {
  if (!active || !payload || payload.length === 0) return null;
  const pt = payload[0]?.payload;
  if (!pt) return null;

  const socStatus =
    pt.socTempC === null
      ? '-'
      : pt.socTempC >= 45
      ? 'Panas / Risiko Throttle'
      : pt.socTempC >= 40
      ? 'Hangat'
      : 'Adem';

  return (
    <div className="rounded-lg border border-slate-700 bg-[#090B10]/95 backdrop-blur-md p-3 text-xs shadow-xl space-y-1.5 min-w-[220px]">
      <div className="flex items-center justify-between gap-3 border-b border-slate-800 pb-1.5">
        <span className="font-mono font-semibold text-slate-100 tabular-nums">
          {pt.time}
        </span>
        <span className="text-[11px] text-slate-400">Sampel #{pt.index}</span>
      </div>

      <div className="space-y-1 font-mono text-[11px] tabular-nums">
        <div className="flex justify-between gap-4">
          <span className="text-slate-400">Suhu SoC:</span>
          <span
            className={`font-semibold ${
              (pt.socTempC ?? 0) >= 45
                ? 'text-red-400'
                : (pt.socTempC ?? 0) >= 40
                ? 'text-amber-400'
                : 'text-emerald-400'
            }`}
          >
            {pt.socTempC !== null ? `${pt.socTempC.toFixed(1)} °C` : '-'}
          </span>
        </div>

        <div className="flex justify-between gap-4">
          <span className="text-slate-400">Status Termal:</span>
          <span className="text-slate-200">{socStatus}</span>
        </div>

        <div className="flex justify-between gap-4">
          <span className="text-slate-400">Suhu Baterai:</span>
          <span className="font-semibold text-emerald-400">
            {pt.batteryTempC !== null ? `${pt.batteryTempC.toFixed(1)} °C` : '-'}
          </span>
        </div>

        {chartMode === 'clock' || pt.cpuBigMhz !== null ? (
          <>
            <div className="flex justify-between gap-4">
              <span className="text-slate-400">CPU Big (A76):</span>
              <span className="font-semibold text-sky-400">
                {pt.cpuBigMhz !== null ? `${pt.cpuBigMhz} MHz` : '-'}
              </span>
            </div>
            <div className="flex justify-between gap-4">
              <span className="text-slate-400">CPU Little (A55):</span>
              <span className="text-violet-300">
                {pt.cpuLittleMhz !== null ? `${pt.cpuLittleMhz} MHz` : '-'}
              </span>
            </div>
          </>
        ) : null}

        {pt.estimatedFps !== null && (
          <div className="flex justify-between gap-4">
            <span className="text-slate-400">Layar / FPS:</span>
            <span className="text-amber-300">
              {pt.estimatedFps} FPS ({pt.targetRefreshHz ?? '-'} Hz)
            </span>
          </div>
        )}
      </div>

      {pt.zonesSummary && (
        <div className="pt-1 border-t border-slate-800/80 text-[10px] font-mono text-slate-400 leading-relaxed">
          {pt.zonesSummary}
        </div>
      )}
    </div>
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
  const [windowFilter, setWindowFilter] = useState<ThermalWindowFilter>('45');
  const [isLiveThermal, setIsLiveThermal] = useState(false);
  const [alertMode, setAlertMode] = useState<ThermalAlertMode>('both');
  const [alertThresholdC, setAlertThresholdC] = useState<number>(() =>
    loadSavedAlertThresholdC()
  );
  const [lastAlertInfo, setLastAlertInfo] = useState<{
    tempC: number;
    time: string;
    channels: string;
  } | null>(null);
  const pollingInFlightRef = useRef(false);
  const lastAlertAtMsRef = useRef<number>(0);
  const lastAlertSampleStampRef = useRef<string | null>(null);
  const wasAboveThresholdRef = useRef<boolean>(false);

  const handleUpdateAlertThreshold = (nextVal: number) => {
    const clamped = Math.max(
      MIN_SOC_ALERT_THRESHOLD_C,
      Math.min(MAX_SOC_ALERT_THRESHOLD_C, Math.round(nextVal * 2) / 2)
    );
    setAlertThresholdC(clamped);
    wasAboveThresholdRef.current = false;
    lastAlertAtMsRef.current = 0;
    try {
      window.localStorage.setItem(ALERT_THRESHOLD_STORAGE_KEY, String(clamped));
    } catch {
      // Ignore storage write errors
    }
  };

  const socSpec = useMemo(
    () =>
      model === '4g'
        ? {
            name: 'MediaTek Helio G96',
            architecture: 'MT6781 · 12nm · 2× Cortex-A76 + 6× Cortex-A55',
            modelLabel: 'POCO M4 Pro 4G (fleur)',
          }
        : {
            name: 'MediaTek Dimensity 810',
            architecture: 'MT6833 · 6nm 5G · 2× Cortex-A76 + 6× Cortex-A55',
            modelLabel: 'POCO M4 Pro 5G (evergreen)',
          },
    [model]
  );

  // Stop live polling cleanly if USB disconnects
  useEffect(() => {
    if (!isUsbConnected && isLiveThermal) {
      setIsLiveThermal(false);
    }
  }, [isUsbConnected, isLiveThermal]);

  // Non-overlapping live ADB thermal polling loop (every 2.0s)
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
    }, 2000);

    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [isUsbConnected, isLiveThermal, isExecuting, onSampleThermal]);

  const triggerThermalWarningChannels = (
    mode: ThermalAlertMode,
    tempC: number,
    sampleStamp: string,
    isManualTest = false
  ) => {
    if (mode === 'off') return;
    const executedChannels: string[] = [];

    if (mode === 'both' || mode === 'sound') {
      const okAudio = playThermalAlertBeep();
      if (okAudio) executedChannels.push('Suara');
    }

    if (mode === 'both' || mode === 'vibrate') {
      let vibed = false;
      if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
        try {
          navigator.vibrate([180, 90, 220]);
          vibed = true;
        } catch {
          // Ignore browser vibrate errors
        }
      }
      if (isUsbConnected && onTriggerPhoneVibration && !isExecuting) {
        void onTriggerPhoneVibration();
        vibed = true;
      }
      if (vibed) executedChannels.push('Getar');
    }

    if (executedChannels.length > 0 || isManualTest) {
      setLastAlertInfo({
        tempC,
        time: sampleStamp,
        channels:
          executedChannels.length > 0
            ? executedChannels.join(' + ')
            : 'Peringatan Visual',
      });
    }
  };

  const handleToggleLiveThermal = async () => {
    if (isLiveThermal) {
      setIsLiveThermal(false);
      return;
    }
    const confirmed = await confirmAction({
      title: `Aktifkan Monitor Suhu ${socSpec.name}?`,
      message: `Sensor /sys/class/thermal/thermal_zone*, suhu baterai, dan frekuensi CPU Little/Big akan dibaca via ADB setiap 2 detik. Peringatan suara/getar otomatis aktif jika suhu SoC melewati batas ${alertThresholdC.toFixed(1)}°C.`,
      confirmLabel: 'Mulai Monitor Live',
    });
    if (!confirmed) return;
    // Prime audio context permission cleanly during user click if sound alert is active
    if (alertMode === 'both' || alertMode === 'sound') {
      playThermalAlertBeep();
    }
    lastAlertAtMsRef.current = 0;
    wasAboveThresholdRef.current = false;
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
        timestamp: s.timestamp,
      }));
  }, [thermalHistory, floatingFpsHistory]);

  const isRealtimeActive = isLiveThermal || isFloatingFpsPolling;

  // Automatic custom threshold SoC alert monitor whenever real-time telemetry updates
  useEffect(() => {
    if (!isRealtimeActive || alertMode === 'off') return;
    if (effectiveSnapshots.length === 0) return;

    const latest = effectiveSnapshots[effectiveSnapshots.length - 1];
    const latestTemp = latest.socTempC;
    if (latestTemp === null) return;

    const sampleKey = `${latest.timestamp}-${effectiveSnapshots.length}-${alertThresholdC}`;
    if (lastAlertSampleStampRef.current === sampleKey) return;
    lastAlertSampleStampRef.current = sampleKey;

    if (latestTemp < alertThresholdC - 0.5) {
      wasAboveThresholdRef.current = false;
      return;
    }

    if (latestTemp >= alertThresholdC) {
      const nowMs = Date.now();
      const crossedFreshly = !wasAboveThresholdRef.current;
      const cooldownElapsed =
        nowMs - lastAlertAtMsRef.current >= ALERT_COOLDOWN_MS;

      if (crossedFreshly || cooldownElapsed) {
        wasAboveThresholdRef.current = true;
        lastAlertAtMsRef.current = nowMs;
        triggerThermalWarningChannels(alertMode, latestTemp, latest.timestamp);
      }
    }
  });

  const filteredSnapshots = useMemo(() => {
    if (windowFilter === '20') return effectiveSnapshots.slice(-20);
    if (windowFilter === '45') return effectiveSnapshots.slice(-45);
    return effectiveSnapshots;
  }, [effectiveSnapshots, windowFilter]);

  const chartData: ThermalChartPoint[] = useMemo(
    () =>
      filteredSnapshots.map((item, idx) => ({
        index: idx + 1,
        time: item.timestamp,
        socTempC: item.socTempC ?? item.batteryTempC ?? null,
        batteryTempC: item.batteryTempC,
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
      })),
    [filteredSnapshots]
  );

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
    const latestSoc = latest.socTempC;
    const maxSoc = socVals.length > 0 ? Math.max(...socVals) : null;
    const minSoc = socVals.length > 0 ? Math.min(...socVals) : null;
    const avgSoc =
      socVals.length > 0
        ? Number((socVals.reduce((a, b) => a + b, 0) / socVals.length).toFixed(1))
        : null;
    const latestBat = latest.batteryTempC;
    const maxBat = batVals.length > 0 ? Math.max(...batVals) : null;
    const deltaTrend =
      latestSoc !== null && firstSoc !== null
        ? Number((latestSoc - firstSoc).toFixed(1))
        : null;
    const thermalDeltaSocBat =
      latestSoc !== null && latestBat !== null
        ? Number((latestSoc - latestBat).toFixed(1))
        : null;

    return {
      latestSoc,
      maxSoc,
      minSoc,
      avgSoc,
      latestBat,
      maxBat,
      deltaTrend,
      thermalDeltaSocBat,
      latestCpuBigMhz: latest.cpuBigMhz,
      latestCpuLittleMhz: latest.cpuLittleMhz,
    };
  }, [chartData]);

  const handleExportCsv = () => {
    if (filteredSnapshots.length === 0) return;
    const header = [
      'Index',
      'Timestamp',
      'SoC_Temp_C',
      'Battery_Temp_C',
      'CPU_Big_MHz',
      'CPU_Little_MHz',
      'Estimated_FPS',
      'Target_Hz',
      'Thermal_Zones',
    ].join(',');

    const rows = filteredSnapshots.map((s, idx) => {
      const zones = (s.thermalZones || [])
        .map((z) => `${z.name}=${z.tempC.toFixed(1)}C`)
        .join('; ');
      return [
        idx + 1,
        s.timestamp,
        s.socTempC ?? '',
        s.batteryTempC ?? '',
        s.cpuBigMhz ?? '',
        s.cpuLittleMhz ?? '',
        s.estimatedFps ?? '',
        s.targetRefreshHz ?? '',
        `"${zones.replace(/"/g, '""')}"`,
      ].join(',');
    });

    const stamp = new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-');
    downloadTextFile(
      `poco-m4-pro-soc-thermal-${model}-${stamp}.csv`,
      [header, ...rows].join('\n')
    );
    notifyQuickProcess(
      'Ekspor CSV Histori Suhu SoC',
      'Menyusun log sensor thermal_zone & clock CPU...',
      'Membuat berkas CSV...',
      `${filteredSnapshots.length} sampel suhu ${socSpec.name} berhasil diekspor.`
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
  const isAboveCustomThreshold =
    summary?.latestSoc !== null &&
    summary?.latestSoc !== undefined &&
    summary.latestSoc >= alertThresholdC;

  return (
    <div className="border border-slate-800 bg-[#0D1018] rounded-xl p-5 space-y-4">
      {/* Header & Controls */}
      <div className="flex flex-col xl:flex-row xl:items-center xl:justify-between gap-3 pb-3 border-b border-slate-800/80">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs">
            <span className="inline-flex items-center gap-1.5 font-semibold text-slate-100">
              <Thermometer className="w-4 h-4 text-amber-400" />
              <span>Grafik Histori Suhu SoC Real-Time</span>
            </span>
            <span aria-hidden="true" className="text-slate-600">
              ·
            </span>
            <span className="font-mono text-amber-300">{socSpec.name}</span>
          </div>
          <p className="text-xs text-slate-400 leading-relaxed max-w-3xl">
            Pantau kurva kenaikan suhu <span className="text-slate-200">{socSpec.name}</span> ({socSpec.architecture}) pada <span className="text-slate-200">{socSpec.modelLabel}</span> beserta suhu baterai dan penurunan clock CPU Cortex-A76/A55 untuk menguji efektivitas preset <span className="text-slate-200">Extreme Gaming</span> vs <span className="text-slate-200">Thermal Throttle Guard</span>.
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
                    <span>Hentikan Live (2.0d)</span>
                  </>
                ) : (
                  <>
                    <Play className="w-3.5 h-3.5 text-amber-400" />
                    <span>Pantau Live (2.0d)</span>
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

          {chartData.length > 0 && (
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
                  Peringatan Otomatis Batas{' '}
                  <span className="font-mono text-orange-300 tabular-nums">
                    {alertThresholdC.toFixed(1)}°C
                  </span>
                </span>
                <span
                  className={`text-[11px] font-mono ${
                    alertMode === 'off'
                      ? 'text-slate-500'
                      : isRealtimeActive
                      ? 'text-emerald-400'
                      : 'text-amber-300'
                  }`}
                >
                  {alertMode === 'off'
                    ? 'Nonaktif'
                    : isRealtimeActive
                    ? 'Aktif (Siaga Live)'
                    : 'Siap saat Live Aktif'}
                </span>
              </div>
              <p className="text-[11px] text-slate-400 leading-relaxed">
                Otomatis membunyikan nada peringatan dan menggetarkan perangkat + HP POCO M4 Pro via ADB saat suhu SoC melewati batas pilihan Anda (<span className="font-mono text-orange-300 tabular-nums">{alertThresholdC.toFixed(1)}°C</span>) ketika pemantauan real-time berjalan.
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
                  summary?.latestSoc ?? alertThresholdC,
                  stamp,
                  true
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

        {/* Custom Temperature Threshold Selector (Presets + 0.5°C Fine Slider) */}
        <div className="pt-2.5 border-t border-slate-800/80 flex flex-col md:flex-row md:items-center md:justify-between gap-2.5">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] font-medium text-slate-300 mr-1">
              Ambang Pemicu Kustom:
            </span>
            {ALERT_THRESHOLD_PRESETS.map((presetTemp) => {
              const active = Math.abs(alertThresholdC - presetTemp) < 0.05;
              return (
                <button
                  key={presetTemp}
                  type="button"
                  onClick={() => handleUpdateAlertThreshold(presetTemp)}
                  className={`px-2 py-1 text-[11px] font-mono font-semibold rounded-md border transition-colors cursor-pointer tabular-nums ${
                    active
                      ? 'border-orange-400/70 bg-orange-400/15 text-orange-300'
                      : 'border-slate-800 bg-[#07090D] text-slate-400 hover:text-slate-200 hover:border-slate-600'
                  }`}
                >
                  {presetTemp}°C
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-2.5 sm:min-w-[230px]">
            <span className="text-[11px] font-mono text-slate-400 tabular-nums whitespace-nowrap">
              {MIN_SOC_ALERT_THRESHOLD_C}°C
            </span>
            <input
              type="range"
              aria-label="Atur ambang batas suhu pemicu peringatan"
              min={MIN_SOC_ALERT_THRESHOLD_C}
              max={MAX_SOC_ALERT_THRESHOLD_C}
              step={0.5}
              value={alertThresholdC}
              onChange={(e) =>
                handleUpdateAlertThreshold(Number(e.target.value))
              }
              className="flex-1 h-1.5 rounded-lg bg-slate-800 accent-orange-400 cursor-pointer"
            />
            <span className="text-[11px] font-mono font-semibold text-orange-300 tabular-nums whitespace-nowrap min-w-[46px] text-right">
              {alertThresholdC.toFixed(1)}°C
            </span>
          </div>
        </div>
      </div>

      {/* Active Overheat Warning Banner when latest SoC >= alertThresholdC */}
      {isAboveCustomThreshold && summary?.latestSoc !== null && (
        <div className="p-3 rounded-lg border border-red-500/70 bg-red-950/30 thermal-alert-pulse flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 text-xs transition-colors">
          <div className="flex items-start gap-2.5">
            <AlertTriangle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
            <div className="space-y-0.5">
              <div className="font-semibold text-red-300 tabular-nums">
                Peringatan Suhu Tinggi: SoC {socSpec.name} mencapai{' '}
                {summary.latestSoc.toFixed(1)} °C (&ge;{' '}
                {alertThresholdC.toFixed(1)}°C)
              </div>
              <div className="text-[11px] text-red-200/80">
                Suhu melewati batas peringatan kustom Anda. Aktifkan preset Thermal Throttle Guard atau turunkan refresh rate/grafik game untuk menjaga stabilitas.
                {lastAlertInfo
                  ? ` · Peringatan terakhir (${lastAlertInfo.channels}) pukul ${lastAlertInfo.time}.`
                  : ''}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Mode Switcher & Sample Window Filter */}
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="inline-flex flex-wrap rounded-lg border border-slate-800 bg-[#07090D] p-1 gap-1">
          <button
            type="button"
            onClick={() => setChartMode('thermal')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
              chartMode === 'thermal'
                ? 'bg-amber-400 text-slate-950'
                : 'text-slate-300 hover:text-slate-100'
            }`}
          >
            <Flame className="w-3.5 h-3.5" />
            <span>Suhu SoC &amp; Baterai (°C)</span>
          </button>
          <button
            type="button"
            onClick={() => setChartMode('clock')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
              chartMode === 'clock'
                ? 'bg-sky-400 text-slate-950'
                : 'text-slate-300 hover:text-slate-100'
            }`}
          >
            <Cpu className="w-3.5 h-3.5" />
            <span>Suhu vs Clock CPU (MHz)</span>
          </button>
        </div>

        <div className="flex items-center gap-2 text-[11px]">
          <span className="text-slate-400">Rentang Sampel:</span>
          <div className="inline-flex rounded-lg border border-slate-800 bg-[#07090D] p-0.5 gap-0.5 tabular-nums">
            {(
              [
                { id: '20', label: '20 Terakhir' },
                { id: '45', label: '45 Terakhir' },
                { id: 'all', label: `Semua (${effectiveSnapshots.length})` },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setWindowFilter(opt.id)}
                className={`px-2.5 py-1 rounded-md font-semibold transition-colors cursor-pointer ${
                  windowFilter === opt.id
                    ? 'bg-slate-800 text-amber-300'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Empty / Disconnected or Chart Body */}
      {chartData.length === 0 ? (
        <div className="p-6 rounded-xl border border-dashed border-slate-800 bg-[#07090D] text-center space-y-2">
          <Activity className="w-5 h-5 text-slate-500 mx-auto" />
          <p className="text-xs font-semibold text-slate-200">
            {isUsbConnected
              ? `Belum ada rekaman suhu ${socSpec.name}`
              : `Hubungkan POCO M4 Pro via USB untuk memantau suhu ${socSpec.name}`}
          </p>
          <p className="text-[11px] text-slate-400 max-w-xl mx-auto leading-relaxed">
            {isUsbConnected
              ? 'Klik "Pantau Live (2.0d)" atau "Ukur Suhu Sekarang" untuk merekam suhu real-time langsung dari sensor thermal_zone kernel MediaTek dan memantau apakah CPU mengalami thermal throttling.'
              : 'Seluruh titik grafik dibaca langsung dari sensor perangkat keras (/sys/class/thermal/thermal_zone*, dumpsys battery, dan scaling_cur_freq) tanpa data simulasi.'}
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {/* 4-Column Thermal KPI Summary */}
          {summary && (
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5">
              <div
                className={`p-3 rounded-lg border transition-colors ${
                  isAboveCustomThreshold
                    ? 'bg-red-950/25 border-red-500/80 thermal-alert-pulse'
                    : 'bg-[#0B0E15] border-slate-800'
                }`}
              >
                <div
                  className={`text-[11px] ${
                    isAboveCustomThreshold ? 'text-red-300' : 'text-slate-400'
                  }`}
                >
                  Suhu SoC Saat Ini
                </div>
                <div
                  className={`text-lg font-display font-bold tabular-nums mt-0.5 ${
                    isAboveCustomThreshold ? 'text-red-400' : socStatusMeta.tone
                  }`}
                >
                  {summary.latestSoc !== null
                    ? `${summary.latestSoc.toFixed(1)} °C`
                    : '-'}
                </div>
                <div
                  className={`text-[11px] font-medium ${
                    isAboveCustomThreshold ? 'text-red-300' : socStatusMeta.tone
                  }`}
                >
                  {socStatusMeta.label}
                </div>
              </div>

              <div className="p-3 rounded-lg bg-[#0B0E15] border border-slate-800">
                <div className="text-[11px] text-slate-400">
                  Puncak &amp; Rata-Rata SoC
                </div>
                <div className="text-lg font-display font-bold text-slate-100 tabular-nums mt-0.5">
                  {summary.maxSoc !== null
                    ? `${summary.maxSoc.toFixed(1)} °C`
                    : '-'}
                </div>
                <div className="text-[11px] text-slate-400 tabular-nums">
                  Rata2: {summary.avgSoc !== null ? `${summary.avgSoc.toFixed(1)} °C` : '-'}
                  {summary.deltaTrend !== null
                    ? ` · Tren: ${summary.deltaTrend >= 0 ? '+' : ''}${summary.deltaTrend.toFixed(1)}°C`
                    : ''}
                </div>
              </div>

              <div className="p-3 rounded-lg bg-[#0B0E15] border border-slate-800">
                <div className="text-[11px] text-slate-400">Suhu Baterai</div>
                <div className="text-lg font-display font-bold text-emerald-400 tabular-nums mt-0.5">
                  {summary.latestBat !== null
                    ? `${summary.latestBat.toFixed(1)} °C`
                    : '-'}
                </div>
                <div className="text-[11px] text-slate-400 tabular-nums">
                  Maks: {summary.maxBat !== null ? `${summary.maxBat.toFixed(1)} °C` : '-'}
                  {summary.thermalDeltaSocBat !== null
                    ? ` · Δ SoC: ${summary.thermalDeltaSocBat >= 0 ? '+' : ''}${summary.thermalDeltaSocBat.toFixed(1)}°C`
                    : ''}
                </div>
              </div>

              <div className="p-3 rounded-lg bg-[#0B0E15] border border-slate-800">
                <div className="text-[11px] text-slate-400">
                  Clock CPU (Big / Little)
                </div>
                <div className="text-lg font-display font-bold text-sky-400 tabular-nums mt-0.5">
                  {summary.latestCpuBigMhz !== null
                    ? `${summary.latestCpuBigMhz} MHz`
                    : '-'}
                </div>
                <div className="text-[11px] text-slate-400 tabular-nums">
                  Little A55:{' '}
                  {summary.latestCpuLittleMhz !== null
                    ? `${summary.latestCpuLittleMhz} MHz`
                    : '-'}
                </div>
              </div>
            </div>
          )}

          {/* Recharts Area / Composed Chart */}
          <div className="p-3 sm:p-4 rounded-xl border border-slate-800 bg-[#07090D] space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-400">
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
                {chartMode === 'thermal' ? (
                  <>
                    <span className="inline-flex items-center gap-1.5 text-slate-200">
                      <span className="w-2.5 h-0.5 bg-amber-400 inline-block" />
                      <span>Suhu SoC {socSpec.name} (°C)</span>
                    </span>
                    <span className="inline-flex items-center gap-1.5 text-slate-200">
                      <span className="w-2.5 h-0.5 bg-emerald-400 inline-block" />
                      <span>Suhu Baterai (°C)</span>
                    </span>
                    <span className="inline-flex items-center gap-1.5 text-orange-400">
                      <span className="w-2.5 h-0.5 border-t border-dashed border-orange-400 inline-block" />
                      <span>Peringatan ({alertThresholdC.toFixed(1)}°C)</span>
                    </span>
                    <span className="inline-flex items-center gap-1.5 text-red-400">
                      <span className="w-2.5 h-0.5 border-t border-dashed border-red-400 inline-block" />
                      <span>Ambang Throttle (45°C)</span>
                    </span>
                  </>
                ) : (
                  <>
                    <span className="inline-flex items-center gap-1.5 text-slate-200">
                      <span className="w-2.5 h-0.5 bg-amber-400 inline-block" />
                      <span>Suhu SoC (°C)</span>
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
              <span className="font-mono tabular-nums text-slate-400">
                {chartData.length} sampel aktif
                {isLiveThermal ? ' · Live 2.0d' : ''}
              </span>
            </div>

            <div className="w-full h-[260px]">
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart
                  data={chartData}
                  margin={{ top: 10, right: 12, left: -10, bottom: 0 }}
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
                        stopOpacity={0.38}
                      />
                      <stop
                        offset="95%"
                        stopColor="#EF4444"
                        stopOpacity={0.03}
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
                    minTickGap={22}
                  />

                  <YAxis
                    yAxisId="temp"
                    stroke="#64748B"
                    tick={{ fill: '#94A3B8', fontSize: 10 }}
                    tickLine={false}
                    domain={[24, 60]}
                    unit="°C"
                  />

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
                    content={<ThermalChartTooltip chartMode={chartMode} />}
                  />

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

                  <Area
                    yAxisId="temp"
                    type="monotone"
                    dataKey="socTempC"
                    name="Suhu SoC (°C)"
                    stroke="#F59E0B"
                    strokeWidth={2.2}
                    fill="url(#socThermalAreaGrad)"
                    connectNulls
                    isAnimationActive={false}
                  />

                  {chartMode === 'thermal' ? (
                    <Line
                      yAxisId="temp"
                      type="monotone"
                      dataKey="batteryTempC"
                      name="Suhu Baterai (°C)"
                      stroke="#10B981"
                      strokeWidth={2}
                      dot={chartData.length <= 15 ? { r: 2.5 } : false}
                      connectNulls
                      isAnimationActive={false}
                    />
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
                        connectNulls
                        isAnimationActive={false}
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
                        connectNulls
                        isAnimationActive={false}
                      />
                    </>
                  )}

                  {chartData.length >= 10 && (
                    <Brush
                      dataKey="time"
                      height={20}
                      stroke="#475569"
                      fill="#090B10"
                      travellerWidth={8}
                    />
                  )}
                </ComposedChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* MediaTek Kernel Thermal Zones Readout */}
          {activeZones.length > 0 && (
            <div className="space-y-1.5">
              <div className="text-[11px] font-medium text-slate-400">
                Pembacaan Sensor Kernel (<span className="font-mono">/sys/class/thermal/thermal_zone*</span>)
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {activeZones.map((zone, idx) => (
                  <div
                    key={`${zone.name}-${idx}`}
                    className="px-2.5 py-2 rounded-lg border border-slate-800 bg-[#0B0E15] flex items-center justify-between gap-2 text-xs tabular-nums"
                  >
                    <span className="font-mono text-[11px] text-slate-400 truncate">
                      {zone.name}
                    </span>
                    <span
                      className={`font-mono font-semibold ${
                        zone.tempC >= 45
                          ? 'text-red-400'
                          : zone.tempC >= 40
                          ? 'text-amber-300'
                          : 'text-emerald-400'
                      }`}
                    >
                      {zone.tempC.toFixed(1)}°C
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
