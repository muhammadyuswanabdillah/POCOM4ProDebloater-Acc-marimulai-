import React, { useMemo } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import {
  Activity,
  ArrowRight,
  BatteryCharging,
  Flame,
  RefreshCw,
  Usb,
  Zap,
} from 'lucide-react';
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

const CARD_SPRING = {
  type: 'spring' as const,
  stiffness: 360,
  damping: 27,
  mass: 0.8,
};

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
  const shouldReduceMotion = Boolean(useReducedMotion());
  const [chargeLimit80Enabled] = useChargeLimit80();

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
    : isCharging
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
    : statusText
    ? statusText
    : isUsbConnected
    ? 'Siap Pindai USB'
    : 'Menunggu USB ADB';

  const turboBarRatio =
    wattageW !== null && isCharging
      ? Math.max(4, Math.min(100, (Math.abs(wattageW) / 33) * 100))
      : null;

  return (
    <motion.section
      initial={shouldReduceMotion ? false : { opacity: 0, y: 12, scale: 0.992 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={CARD_SPRING}
      className="relative overflow-hidden border border-emerald-500/30 bg-[#0D1018] rounded-xl p-5 space-y-4"
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-[1px] bg-gradient-to-r from-transparent via-emerald-400/55 to-transparent"
      />

      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-start lg:justify-between gap-3 pb-3.5 border-b border-slate-800/80">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400">
            <span className="inline-flex items-center gap-1.5 font-medium text-emerald-400">
              <BatteryCharging className="w-3.5 h-3.5 shrink-0" />
              <span>Ringkasan Kesehatan Baterai &amp; Pengisian</span>
            </span>
            <TelemetryStatBadge
              accent={statusBadgeAccent}
              pulse={isCharging || isBatteryWarm}
              pulseSpeed={isBatteryWarm || isFastCharging ? 'fast' : 'normal'}
            >
              <span>{statusBadgeLabel}</span>
            </TelemetryStatBadge>
          </div>
          <h2 className="text-base sm:text-lg font-semibold text-slate-100">
            Kondisi Sel Baterai, Siklus Cas &amp; Metrik Daya Real-Time
          </h2>
          <p className="text-xs text-slate-400 max-w-3xl leading-relaxed">
            Pantau kesehatan kapasitas baterai terhadap desain pabrik, jumlah siklus pengisian, daya masuk (Watt/mA/Voltase), serta suhu baterai sebelum atau selama sesi gaming.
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
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3">
        {/* 1. Battery Capacity Health */}
        <motion.div
          whileHover={
            shouldReduceMotion
              ? undefined
              : { y: -2, scale: 1.01, transition: { type: 'spring', stiffness: 420, damping: 26 } }
          }
          className="rounded-lg border border-slate-800 bg-[#0B0E15] p-3.5 space-y-2 hover:border-emerald-500/45 transition-colors"
        >
          <div className="flex items-center justify-between gap-2 text-[11px] text-slate-400">
            <span className="inline-flex items-center gap-1.5">
              <PulsingIndicatorDot
                accent={healthPercent !== null && healthPercent < 75 ? 'red' : 'emerald'}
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
              <NumberTicker value={healthPercent} suffix="%" highlightOnChange />
            ) : (
              <span className="text-slate-300 text-base">
                {healthText ?? 'Belum Terbaca'}
              </span>
            )}
          </div>

          <SpringProgressBar
            percent={healthPercent !== null ? Math.min(100, Math.max(4, healthPercent)) : 0}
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
              : { y: -2, scale: 1.01, transition: { type: 'spring', stiffness: 420, damping: 26 } }
          }
          className="rounded-lg border border-slate-800 bg-[#0B0E15] p-3.5 space-y-2 hover:border-sky-400/45 transition-colors"
        >
          <div className="flex items-center justify-between gap-2 text-[11px] text-slate-400">
            <span>Siklus Cas &amp; Keausan</span>
            {degradationPct !== null && (
              <span className="font-mono text-slate-300 tabular-nums">
                -{degradationPct}% aus
              </span>
            )}
          </div>

          <div className="text-xl font-display font-bold text-slate-50 tabular-nums">
            {cycleCount !== null ? (
              <NumberTicker value={cycleCount} suffix="x siklus" highlightOnChange />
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

        {/* 3. Charging Power, Current & Voltage */}
        <motion.div
          whileHover={
            shouldReduceMotion
              ? undefined
              : { y: -2, scale: 1.01, transition: { type: 'spring', stiffness: 420, damping: 26 } }
          }
          className="rounded-lg border border-slate-800 bg-[#0B0E15] p-3.5 space-y-2 hover:border-amber-400/50 transition-colors"
        >
          <div className="flex items-center justify-between gap-2 text-[11px] text-slate-400">
            <span className="inline-flex items-center gap-1">
              <Zap className="w-3 h-3 text-amber-400 shrink-0" />
              <span>Daya &amp; Arus Pengisian</span>
            </span>
            {isFastCharging && (
              <span className="font-mono text-[10px] font-semibold text-amber-300">
                Fast Charge
              </span>
            )}
          </div>

          <div className="flex items-baseline gap-2">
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

          {turboBarRatio !== null ? (
            <SpringProgressBar
              percent={turboBarRatio}
              trackClassName="w-full h-1.5 rounded-full bg-slate-800 overflow-hidden"
              barClassName="h-full rounded-full bg-gradient-to-r from-sky-400 via-amber-400 to-emerald-400"
            />
          ) : (
            <div className="h-1.5 w-full rounded-full bg-slate-800/80" />
          )}

          <div className="text-[11px] font-mono text-slate-400 tabular-nums truncate">
            {voltageV !== null ? `${voltageV.toFixed(2)} V` : 'Voltase -'}
            {chargeProtocol ? ` · ${chargeProtocol}` : ''}
          </div>
        </motion.div>

        {/* 4. Battery Level, Temp & Peak Watt */}
        <motion.div
          whileHover={
            shouldReduceMotion
              ? undefined
              : { y: -2, scale: 1.01, transition: { type: 'spring', stiffness: 420, damping: 26 } }
          }
          className={`rounded-lg border p-3.5 space-y-2 transition-colors ${
            isBatteryWarm
              ? 'border-red-500/60 bg-red-950/20'
              : 'border-slate-800 bg-[#0B0E15] hover:border-slate-600'
          }`}
        >
          <div className="flex items-center justify-between gap-2 text-[11px] text-slate-400">
            <span className="inline-flex items-center gap-1">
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
              percent={levelPct !== null ? Math.min(100, Math.max(0, levelPct)) : 0}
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
