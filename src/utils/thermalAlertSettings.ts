import { useCallback, useEffect, useState } from 'react';

export type ThermalPulseSpeed = 'calm' | 'normal' | 'intense';
export type ThermalPulseSensorTarget = 'soc' | 'soc_or_battery';

export interface ThermalPulseSettings {
  thresholdC: number;
  pulseEnabled: boolean;
  pulseSpeed: ThermalPulseSpeed;
  sensorTarget: ThermalPulseSensorTarget;
}

export const DEFAULT_THERMAL_THRESHOLD_C = 42.0;
export const MIN_THERMAL_THRESHOLD_C = 34.0;
export const MAX_THERMAL_THRESHOLD_C = 52.0;
export const THERMAL_THRESHOLD_PRESETS = [36, 38, 40, 42, 44, 45, 47] as const;

const LEGACY_THRESHOLD_STORAGE_KEY = 'poco_soc_alert_threshold_c';
const SETTINGS_STORAGE_KEY = 'poco_thermal_pulse_settings_v1';
const SETTINGS_CHANGE_EVENT = 'poco-thermal-pulse-settings-changed';

export const DEFAULT_THERMAL_PULSE_SETTINGS: ThermalPulseSettings = {
  thresholdC: DEFAULT_THERMAL_THRESHOLD_C,
  pulseEnabled: true,
  pulseSpeed: 'normal',
  sensorTarget: 'soc',
};

export function clampThermalThresholdC(val: number): number {
  if (!Number.isFinite(val)) return DEFAULT_THERMAL_THRESHOLD_C;
  const rounded = Math.round(val * 2) / 2;
  return Math.max(
    MIN_THERMAL_THRESHOLD_C,
    Math.min(MAX_THERMAL_THRESHOLD_C, rounded)
  );
}

export function loadThermalPulseSettings(): ThermalPulseSettings {
  if (typeof window === 'undefined') return DEFAULT_THERMAL_PULSE_SETTINGS;
  try {
    const raw = window.localStorage.getItem(SETTINGS_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<ThermalPulseSettings>;
      if (parsed && typeof parsed === 'object') {
        return {
          thresholdC:
            typeof parsed.thresholdC === 'number'
              ? clampThermalThresholdC(parsed.thresholdC)
              : DEFAULT_THERMAL_THRESHOLD_C,
          pulseEnabled:
            typeof parsed.pulseEnabled === 'boolean'
              ? parsed.pulseEnabled
              : true,
          pulseSpeed:
            parsed.pulseSpeed === 'calm' ||
            parsed.pulseSpeed === 'normal' ||
            parsed.pulseSpeed === 'intense'
              ? parsed.pulseSpeed
              : 'normal',
          sensorTarget:
            parsed.sensorTarget === 'soc' ||
            parsed.sensorTarget === 'soc_or_battery'
              ? parsed.sensorTarget
              : 'soc',
        };
      }
    }

    const legacyRaw = window.localStorage.getItem(LEGACY_THRESHOLD_STORAGE_KEY);
    if (legacyRaw) {
      const parsedLegacy = Number(legacyRaw);
      if (Number.isFinite(parsedLegacy)) {
        return {
          ...DEFAULT_THERMAL_PULSE_SETTINGS,
          thresholdC: clampThermalThresholdC(parsedLegacy),
        };
      }
    }
  } catch {
    // Ignore storage read errors
  }
  return DEFAULT_THERMAL_PULSE_SETTINGS;
}

export function saveThermalPulseSettings(next: ThermalPulseSettings): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(next));
    window.localStorage.setItem(
      LEGACY_THRESHOLD_STORAGE_KEY,
      String(next.thresholdC)
    );
    window.dispatchEvent(new CustomEvent(SETTINGS_CHANGE_EVENT));
  } catch {
    // Ignore storage write errors
  }
}

export function getThermalPulseClassName(speed: ThermalPulseSpeed): string {
  if (speed === 'calm') return 'thermal-alert-pulse-calm';
  if (speed === 'intense') return 'thermal-alert-pulse-intense';
  return 'thermal-alert-pulse';
}

export function isThermalPulseTriggered(
  settings: ThermalPulseSettings,
  socTempC: number | null | undefined,
  batteryTempC?: number | null | undefined
): boolean {
  if (!settings.pulseEnabled) return false;
  if (
    typeof socTempC === 'number' &&
    Number.isFinite(socTempC) &&
    socTempC >= settings.thresholdC
  ) {
    return true;
  }
  if (
    settings.sensorTarget === 'soc_or_battery' &&
    typeof batteryTempC === 'number' &&
    Number.isFinite(batteryTempC) &&
    batteryTempC >= settings.thresholdC
  ) {
    return true;
  }
  return false;
}

export function useThermalPulseSettings() {
  const [settings, setSettings] = useState<ThermalPulseSettings>(() =>
    loadThermalPulseSettings()
  );

  useEffect(() => {
    const syncFromStorage = () => {
      setSettings(loadThermalPulseSettings());
    };
    window.addEventListener(SETTINGS_CHANGE_EVENT, syncFromStorage);
    window.addEventListener('storage', syncFromStorage);
    return () => {
      window.removeEventListener(SETTINGS_CHANGE_EVENT, syncFromStorage);
      window.removeEventListener('storage', syncFromStorage);
    };
  }, []);

  const updateSettings = useCallback(
    (
      patch:
        | Partial<ThermalPulseSettings>
        | ((prev: ThermalPulseSettings) => ThermalPulseSettings)
    ) => {
      setSettings((prev) => {
        const rawNext =
          typeof patch === 'function' ? patch(prev) : { ...prev, ...patch };
        const normalized: ThermalPulseSettings = {
          ...rawNext,
          thresholdC: clampThermalThresholdC(rawNext.thresholdC),
        };
        saveThermalPulseSettings(normalized);
        return normalized;
      });
    },
    []
  );

  const resetSettings = useCallback(() => {
    setSettings(DEFAULT_THERMAL_PULSE_SETTINGS);
    saveThermalPulseSettings(DEFAULT_THERMAL_PULSE_SETTINGS);
  }, []);

  return {
    settings,
    updateSettings,
    resetSettings,
  };
}
