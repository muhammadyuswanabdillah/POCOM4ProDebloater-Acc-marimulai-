import React, { useState } from 'react';
import {
  Eye,
  Flame,
  Minus,
  Plus,
  RotateCcw,
  SlidersHorizontal,
  Thermometer,
} from 'lucide-react';
import {
  DEFAULT_THERMAL_THRESHOLD_C,
  getThermalPulseClassName,
  isThermalPulseTriggered,
  MAX_THERMAL_THRESHOLD_C,
  MIN_THERMAL_THRESHOLD_C,
  THERMAL_THRESHOLD_PRESETS,
  ThermalPulseSensorTarget,
  ThermalPulseSpeed,
  useThermalPulseSettings,
} from '../utils/thermalAlertSettings';

interface ThermalPulseSettingsPanelProps {
  currentSocTempC?: number | null;
  currentBatteryTempC?: number | null;
  compact?: boolean;
  onThresholdChanged?: (nextThresholdC: number) => void;
}

export const ThermalPulseSettingsPanel: React.FC<
  ThermalPulseSettingsPanelProps
> = ({
  currentSocTempC = null,
  currentBatteryTempC = null,
  compact = false,
  onThresholdChanged,
}) => {
  const { settings, updateSettings, resetSettings } = useThermalPulseSettings();
  const [isPreviewForced, setIsPreviewForced] = useState(false);

  const handleSetThreshold = (val: number) => {
    const clamped = Math.max(
      MIN_THERMAL_THRESHOLD_C,
      Math.min(MAX_THERMAL_THRESHOLD_C, Math.round(val * 2) / 2)
    );
    updateSettings({ thresholdC: clamped });
    onThresholdChanged?.(clamped);
  };

  const liveTriggered = isThermalPulseTriggered(
    settings,
    currentSocTempC,
    currentBatteryTempC
  );
  const previewPulsing =
    settings.pulseEnabled && (isPreviewForced || liveTriggered);
  const pulseClass = getThermalPulseClassName(settings.pulseSpeed);
  const previewDisplayTemp = isPreviewForced
    ? Number((settings.thresholdC + 0.5).toFixed(1))
    : currentSocTempC;

  return (
    <div className="p-4 rounded-xl border border-slate-800 bg-[#0B0E15] space-y-3.5">
      {/* Header & Main Toggle */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5 pb-2.5 border-b border-slate-800/80">
        <div className="space-y-0.5">
          <div className="flex flex-wrap items-center gap-x-2 text-xs font-semibold text-slate-100">
            <SlidersHorizontal className="w-3.5 h-3.5 text-red-400 shrink-0" />
            <span>Pengaturan Ambang Denyut Merah (Pulse Glow)</span>
            <span aria-hidden="true" className="text-slate-600">
              ·
            </span>
            <span className="font-mono text-orange-300 tabular-nums">
              {settings.thresholdC.toFixed(1)}°C
            </span>
          </div>
          <p className="text-[11px] text-slate-400 leading-relaxed">
            Atur batas suhu kustom untuk memicu animasi denyut cahaya merah pada seluruh kartu indikator suhu saat perangkat mulai panas.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() =>
              updateSettings({ pulseEnabled: !settings.pulseEnabled })
            }
            aria-pressed={settings.pulseEnabled}
            className={`px-3 py-1.5 text-[11px] font-semibold rounded-lg border transition-colors cursor-pointer whitespace-nowrap ${
              settings.pulseEnabled
                ? 'border-red-500/60 bg-red-500/15 text-red-300 hover:bg-red-500/25'
                : 'border-slate-700 bg-[#07090D] text-slate-400 hover:text-slate-200'
            }`}
          >
            {settings.pulseEnabled
              ? 'Denyut Merah: Aktif'
              : 'Denyut Merah: Nonaktif'}
          </button>

          <button
            type="button"
            onClick={() => {
              resetSettings();
              setIsPreviewForced(false);
              onThresholdChanged?.(DEFAULT_THERMAL_THRESHOLD_C);
            }}
            title="Kembalikan ke pengaturan awal 42.0°C"
            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-medium rounded-lg border border-slate-700 bg-[#07090D] text-slate-300 hover:text-slate-100 hover:border-slate-500 transition-colors cursor-pointer whitespace-nowrap"
          >
            <RotateCcw className="w-3 h-3" />
            <span>Reset 42°C</span>
          </button>
        </div>
      </div>

      {/* Threshold Presets + Fine Slider + Direct Numeric Stepper */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-3 items-start">
        <div className="xl:col-span-8 space-y-2.5">
          {/* Quick Presets */}
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] font-medium text-slate-300 mr-1">
              Batas Suhu Kustom:
            </span>
            {THERMAL_THRESHOLD_PRESETS.map((presetTemp) => {
              const active = Math.abs(settings.thresholdC - presetTemp) < 0.05;
              return (
                <button
                  key={presetTemp}
                  type="button"
                  onClick={() => handleSetThreshold(presetTemp)}
                  className={`px-2.5 py-1 text-[11px] font-mono font-semibold rounded-md border transition-colors cursor-pointer tabular-nums ${
                    active
                      ? 'border-red-400/75 bg-red-500/15 text-red-300'
                      : 'border-slate-800 bg-[#07090D] text-slate-400 hover:text-slate-200 hover:border-slate-600'
                  }`}
                >
                  {presetTemp}°C
                </button>
              );
            })}
          </div>

          {/* Slider + Exact Numeric Stepper */}
          <div className="flex flex-col sm:flex-row sm:items-center gap-2.5">
            <div className="flex-1 flex items-center gap-2.5">
              <span className="text-[11px] font-mono text-slate-400 tabular-nums whitespace-nowrap">
                {MIN_THERMAL_THRESHOLD_C}°C
              </span>
              <input
                type="range"
                aria-label="Atur batas ambang suhu kustom untuk pulse glow merah"
                min={MIN_THERMAL_THRESHOLD_C}
                max={MAX_THERMAL_THRESHOLD_C}
                step={0.5}
                value={settings.thresholdC}
                onChange={(e) => handleSetThreshold(Number(e.target.value))}
                className="flex-1 h-1.5 rounded-lg bg-slate-800 accent-red-400 cursor-pointer"
              />
              <span className="text-[11px] font-mono text-slate-400 tabular-nums whitespace-nowrap">
                {MAX_THERMAL_THRESHOLD_C}°C
              </span>
            </div>

            <div className="inline-flex items-center rounded-lg border border-slate-700 bg-[#07090D] overflow-hidden shrink-0 self-start sm:self-auto">
              <button
                type="button"
                aria-label="Kurangi ambang suhu 0.5 derajat"
                onClick={() => handleSetThreshold(settings.thresholdC - 0.5)}
                disabled={settings.thresholdC <= MIN_THERMAL_THRESHOLD_C}
                className="px-2 py-1.5 text-slate-300 hover:bg-slate-800 disabled:opacity-40 cursor-pointer"
              >
                <Minus className="w-3 h-3" />
              </button>
              <input
                type="number"
                aria-label="Input angka ambang batas suhu kustom"
                min={MIN_THERMAL_THRESHOLD_C}
                max={MAX_THERMAL_THRESHOLD_C}
                step={0.5}
                value={settings.thresholdC}
                onChange={(e) => {
                  const n = Number(e.target.value);
                  if (Number.isFinite(n)) handleSetThreshold(n);
                }}
                className="w-16 px-1.5 py-1 text-center text-xs font-mono font-semibold text-red-300 bg-transparent focus:outline-none tabular-nums"
              />
              <span className="pr-2 text-[11px] font-mono text-slate-400">
                °C
              </span>
              <button
                type="button"
                aria-label="Tambah ambang suhu 0.5 derajat"
                onClick={() => handleSetThreshold(settings.thresholdC + 0.5)}
                disabled={settings.thresholdC >= MAX_THERMAL_THRESHOLD_C}
                className="px-2 py-1.5 text-slate-300 hover:bg-slate-800 disabled:opacity-40 cursor-pointer border-l border-slate-800"
              >
                <Plus className="w-3 h-3" />
              </button>
            </div>
          </div>

          {/* Speed & Sensor Target Selectors */}
          {!compact && (
            <div className="flex flex-wrap items-center gap-x-5 gap-y-2 pt-1 text-[11px]">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-slate-400">Kecepatan Denyut:</span>
                <div className="inline-flex rounded-lg border border-slate-800 bg-[#07090D] p-0.5 gap-0.5">
                  {(
                    [
                      { id: 'calm', label: 'Halus' },
                      { id: 'normal', label: 'Normal' },
                      { id: 'intense', label: 'Cepat' },
                    ] as Array<{ id: ThermalPulseSpeed; label: string }>
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      disabled={!settings.pulseEnabled}
                      onClick={() => updateSettings({ pulseSpeed: opt.id })}
                      className={`px-2 py-1 rounded-md font-semibold transition-colors cursor-pointer disabled:opacity-40 ${
                        settings.pulseSpeed === opt.id
                          ? 'bg-red-500/20 text-red-300'
                          : 'text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-slate-400">Sensor Pemicu:</span>
                <div className="inline-flex rounded-lg border border-slate-800 bg-[#07090D] p-0.5 gap-0.5">
                  {(
                    [
                      { id: 'soc', label: 'CPU / SoC' },
                      { id: 'soc_or_battery', label: 'CPU atau Baterai' },
                    ] as Array<{ id: ThermalPulseSensorTarget; label: string }>
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => updateSettings({ sensorTarget: opt.id })}
                      className={`px-2 py-1 rounded-md font-semibold transition-colors cursor-pointer ${
                        settings.sensorTarget === opt.id
                          ? 'bg-amber-400/20 text-amber-300'
                          : 'text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Live Pulse Glow Indicator Card Preview */}
        <div
          className={`xl:col-span-4 p-3 rounded-lg border transition-colors space-y-2 ${
            previewPulsing
              ? `bg-red-950/30 border-red-500/80 ${pulseClass}`
              : 'bg-[#07090D] border-slate-800'
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <span
              className={`inline-flex items-center gap-1.5 text-[11px] font-medium ${
                previewPulsing ? 'text-red-300' : 'text-slate-400'
              }`}
            >
              {previewPulsing ? (
                <Flame className="w-3.5 h-3.5 text-red-400" />
              ) : (
                <Thermometer className="w-3.5 h-3.5 text-emerald-400" />
              )}
              <span>Pratinjau Kartu Suhu</span>
            </span>

            <button
              type="button"
              disabled={!settings.pulseEnabled}
              onClick={() => setIsPreviewForced((prev) => !prev)}
              className={`inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-semibold rounded border transition-colors cursor-pointer disabled:opacity-40 whitespace-nowrap ${
                isPreviewForced
                  ? 'border-red-400/70 bg-red-500/20 text-red-200'
                  : 'border-slate-700 bg-[#0B0E15] text-slate-300 hover:border-slate-500'
              }`}
            >
              <Eye className="w-3 h-3" />
              <span>{isPreviewForced ? 'Hentikan Tes' : 'Simulasikan'}</span>
            </button>
          </div>

          <div className="flex items-baseline justify-between gap-2">
            <span
              className={`text-lg font-display font-bold tabular-nums ${
                previewPulsing
                  ? 'text-red-400'
                  : currentSocTempC !== null
                  ? 'text-emerald-400'
                  : 'text-slate-300'
              }`}
            >
              {previewDisplayTemp !== null
                ? `${previewDisplayTemp.toFixed(1)} °C`
                : `≥ ${settings.thresholdC.toFixed(1)} °C`}
            </span>
            <span
              className={`text-[11px] font-mono tabular-nums ${
                previewPulsing ? 'text-red-300' : 'text-slate-400'
              }`}
            >
              {!settings.pulseEnabled
                ? 'Denyut Dimatikan'
                : previewPulsing
                ? 'Denyut Merah Aktif'
                : `Batas ${settings.thresholdC.toFixed(1)}°C`}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
};
