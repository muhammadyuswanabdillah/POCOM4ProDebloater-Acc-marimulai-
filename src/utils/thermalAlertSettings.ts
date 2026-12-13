import { useCallback, useEffect, useState } from 'react';

export type ThermalPulseSpeed = 'calm' | 'normal' | 'intense';
export type ThermalPulseSensorTarget = 'soc' | 'soc_or_battery';
export type ThermalAlertChannel = 'both' | 'sound' | 'vibrate' | 'off';
export type ThermalSoundPreset = 'chime' | 'radar' | 'pulse_alarm' | 'siren';
export type ThermalVibrationPattern = 'short' | 'double' | 'triple' | 'intense';

export interface ThermalPulseSettings {
  thresholdC: number;
  pulseEnabled: boolean;
  pulseSpeed: ThermalPulseSpeed;
  sensorTarget: ThermalPulseSensorTarget;
  alertChannel: ThermalAlertChannel;
  soundPreset: ThermalSoundPreset;
  soundVolume: number;
  vibrationPattern: ThermalVibrationPattern;
  cooldownSec: number;
}

export const DEFAULT_THERMAL_THRESHOLD_C = 43.0;
export const MIN_THERMAL_THRESHOLD_C = 34.0;
export const MAX_THERMAL_THRESHOLD_C = 52.0;
export const THERMAL_THRESHOLD_PRESETS = [38, 40, 42, 43, 44, 45, 47] as const;

export const THERMAL_SOUND_PRESETS: ReadonlyArray<{
  id: ThermalSoundPreset;
  label: string;
}> = [
  { id: 'radar', label: 'Beep Radar' },
  { id: 'chime', label: 'Chime Lembut' },
  { id: 'pulse_alarm', label: 'Alarm Tegas' },
  { id: 'siren', label: 'Sirine Cepat' },
];

export const THERMAL_VIBRATION_PATTERNS: ReadonlyArray<{
  id: ThermalVibrationPattern;
  label: string;
  pattern: number[];
  adbMs: number;
}> = [
  { id: 'short', label: 'Pendek (180ms)', pattern: [180], adbMs: 180 },
  { id: 'double', label: 'Ganda 2×', pattern: [200, 90, 260], adbMs: 280 },
  { id: 'triple', label: 'Triple 3×', pattern: [150, 75, 150, 75, 220], adbMs: 360 },
  { id: 'intense', label: 'Kuat (520ms)', pattern: [450, 100, 450], adbMs: 520 },
];

const LEGACY_THRESHOLD_STORAGE_KEY = 'poco_soc_alert_threshold_c';
const LEGACY_SETTINGS_STORAGE_KEY = 'poco_thermal_pulse_settings_v1';
const SETTINGS_STORAGE_KEY = 'android_thermal_alert_settings_v2';
const SETTINGS_CHANGE_EVENT = 'poco-thermal-pulse-settings-changed';

export const DEFAULT_THERMAL_PULSE_SETTINGS: ThermalPulseSettings = {
  thresholdC: DEFAULT_THERMAL_THRESHOLD_C,
  pulseEnabled: true,
  pulseSpeed: 'normal',
  sensorTarget: 'soc_or_battery',
  alertChannel: 'both',
  soundPreset: 'radar',
  soundVolume: 0.75,
  vibrationPattern: 'double',
  cooldownSec: 12,
};

export function clampThermalThresholdC(val: number): number {
  if (!Number.isFinite(val)) return DEFAULT_THERMAL_THRESHOLD_C;
  const rounded = Math.round(val * 2) / 2;
  return Math.max(
    MIN_THERMAL_THRESHOLD_C,
    Math.min(MAX_THERMAL_THRESHOLD_C, rounded)
  );
}

export function clampSoundVolume(val: number): number {
  if (!Number.isFinite(val)) return DEFAULT_THERMAL_PULSE_SETTINGS.soundVolume;
  return Math.max(0.15, Math.min(1, Math.round(val * 20) / 20));
}

export function clampCooldownSec(val: number): number {
  if (!Number.isFinite(val)) return DEFAULT_THERMAL_PULSE_SETTINGS.cooldownSec;
  return Math.max(5, Math.min(60, Math.round(val)));
}

function normalizeSettings(
  parsed: Partial<ThermalPulseSettings>
): ThermalPulseSettings {
  return {
    thresholdC:
      typeof parsed.thresholdC === 'number'
        ? clampThermalThresholdC(parsed.thresholdC)
        : DEFAULT_THERMAL_THRESHOLD_C,
    pulseEnabled:
      typeof parsed.pulseEnabled === 'boolean' ? parsed.pulseEnabled : true,
    pulseSpeed:
      parsed.pulseSpeed === 'calm' ||
      parsed.pulseSpeed === 'normal' ||
      parsed.pulseSpeed === 'intense'
        ? parsed.pulseSpeed
        : 'normal',
    sensorTarget:
      parsed.sensorTarget === 'soc' || parsed.sensorTarget === 'soc_or_battery'
        ? parsed.sensorTarget
        : 'soc_or_battery',
    alertChannel:
      parsed.alertChannel === 'both' ||
      parsed.alertChannel === 'sound' ||
      parsed.alertChannel === 'vibrate' ||
      parsed.alertChannel === 'off'
        ? parsed.alertChannel
        : 'both',
    soundPreset:
      parsed.soundPreset === 'chime' ||
      parsed.soundPreset === 'radar' ||
      parsed.soundPreset === 'pulse_alarm' ||
      parsed.soundPreset === 'siren'
        ? parsed.soundPreset
        : 'radar',
    soundVolume:
      typeof parsed.soundVolume === 'number'
        ? clampSoundVolume(parsed.soundVolume)
        : DEFAULT_THERMAL_PULSE_SETTINGS.soundVolume,
    vibrationPattern:
      parsed.vibrationPattern === 'short' ||
      parsed.vibrationPattern === 'double' ||
      parsed.vibrationPattern === 'triple' ||
      parsed.vibrationPattern === 'intense'
        ? parsed.vibrationPattern
        : 'double',
    cooldownSec:
      typeof parsed.cooldownSec === 'number'
        ? clampCooldownSec(parsed.cooldownSec)
        : DEFAULT_THERMAL_PULSE_SETTINGS.cooldownSec,
  };
}

export function loadThermalPulseSettings(): ThermalPulseSettings {
  if (typeof window === 'undefined') return DEFAULT_THERMAL_PULSE_SETTINGS;
  try {
    const rawV2 = window.localStorage.getItem(SETTINGS_STORAGE_KEY);
    if (rawV2) {
      const parsed = JSON.parse(rawV2) as Partial<ThermalPulseSettings>;
      if (parsed && typeof parsed === 'object') {
        return normalizeSettings(parsed);
      }
    }

    const rawV1 = window.localStorage.getItem(LEGACY_SETTINGS_STORAGE_KEY);
    if (rawV1) {
      const parsedV1 = JSON.parse(rawV1) as Partial<ThermalPulseSettings>;
      if (parsedV1 && typeof parsedV1 === 'object') {
        // Migrate visual pulse speed cleanly while adopting 43°C + soc_or_battery default
        return normalizeSettings({
          pulseEnabled: parsedV1.pulseEnabled,
          pulseSpeed: parsedV1.pulseSpeed,
        });
      }
    }
  } catch {
    // Ignore storage read errors
  }
  return DEFAULT_THERMAL_PULSE_SETTINGS;
}

export function saveThermalPulseSettings(
  next: Partial<ThermalPulseSettings>
): void {
  if (typeof window === 'undefined') return;
  try {
    const normalized = normalizeSettings(next);
    window.localStorage.setItem(
      SETTINGS_STORAGE_KEY,
      JSON.stringify(normalized)
    );
    window.localStorage.setItem(
      LEGACY_THRESHOLD_STORAGE_KEY,
      String(normalized.thresholdC)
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

export interface ThermalTriggerEvaluation {
  triggered: boolean;
  socTriggered: boolean;
  batteryTriggered: boolean;
  maxTempC: number | null;
  triggerLabel: string;
}

export function evaluateThermalAlertTrigger(
  settings: ThermalPulseSettings,
  socTempC: number | null | undefined,
  batteryTempC?: number | null | undefined
): ThermalTriggerEvaluation {
  const validSoc =
    typeof socTempC === 'number' && Number.isFinite(socTempC) ? socTempC : null;
  const validBat =
    typeof batteryTempC === 'number' && Number.isFinite(batteryTempC)
      ? batteryTempC
      : null;

  const socTriggered = validSoc !== null && validSoc >= settings.thresholdC;
  const batteryTriggered =
    settings.sensorTarget === 'soc_or_battery' &&
    validBat !== null &&
    validBat >= settings.thresholdC;

  const candidates: number[] = [];
  if (socTriggered && validSoc !== null) candidates.push(validSoc);
  if (batteryTriggered && validBat !== null) candidates.push(validBat);
  if (candidates.length === 0) {
    if (validSoc !== null) candidates.push(validSoc);
    if (settings.sensorTarget === 'soc_or_battery' && validBat !== null) {
      candidates.push(validBat);
    }
  }

  const maxTempC = candidates.length > 0 ? Math.max(...candidates) : null;
  const triggerLabel =
    socTriggered && batteryTriggered
      ? 'SoC & Baterai'
      : socTriggered
      ? 'CPU / SoC'
      : batteryTriggered
      ? 'Baterai'
      : 'Normal';

  return {
    triggered: socTriggered || batteryTriggered,
    socTriggered,
    batteryTriggered,
    maxTempC,
    triggerLabel,
  };
}

export function isThermalPulseTriggered(
  settings: ThermalPulseSettings,
  socTempC: number | null | undefined,
  batteryTempC?: number | null | undefined
): boolean {
  if (!settings.pulseEnabled) return false;
  return evaluateThermalAlertTrigger(settings, socTempC, batteryTempC).triggered;
}

export function playCustomThermalAlertSound(
  preset: ThermalSoundPreset,
  volume = 0.75
): boolean {
  if (typeof window === 'undefined') return false;
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext })
      .webkitAudioContext;
  if (!AudioCtx) return false;

  const gainPeak = Math.max(0.05, Math.min(0.45, clampSoundVolume(volume) * 0.36));

  try {
    const ctx = new AudioCtx();
    if (ctx.state === 'suspended') {
      void ctx.resume();
    }
    const now = ctx.currentTime;

    const scheduleTone = (
      freq: number,
      startOffset: number,
      dur: number,
      type: OscillatorType = 'triangle',
      endFreq?: number
    ) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, now + startOffset);
      if (endFreq !== undefined) {
        osc.frequency.exponentialRampToValueAtTime(
          endFreq,
          now + startOffset + dur
        );
      }
      gain.gain.setValueAtTime(0.001, now + startOffset);
      gain.gain.exponentialRampToValueAtTime(gainPeak, now + startOffset + 0.018);
      gain.gain.exponentialRampToValueAtTime(0.001, now + startOffset + dur);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + startOffset);
      osc.stop(now + startOffset + dur + 0.025);
    };

    if (preset === 'chime') {
      scheduleTone(880, 0, 0.14, 'sine');
      scheduleTone(1174.66, 0.16, 0.2, 'sine');
    } else if (preset === 'pulse_alarm') {
      scheduleTone(659.25, 0, 0.12, 'triangle');
      scheduleTone(880, 0.14, 0.12, 'triangle');
      scheduleTone(1318.51, 0.28, 0.2, 'triangle');
    } else if (preset === 'siren') {
      scheduleTone(620, 0, 0.24, 'triangle', 1240);
      scheduleTone(1240, 0.25, 0.24, 'triangle', 680);
    } else {
      // 'radar' default: crisp 3-pulse tactical radar beep
      scheduleTone(987.77, 0, 0.09, 'triangle');
      scheduleTone(987.77, 0.13, 0.09, 'triangle');
      scheduleTone(1318.51, 0.26, 0.15, 'triangle');
    }

    window.setTimeout(() => {
      void ctx.close().catch(() => {});
    }, 850);
    return true;
  } catch {
    return false;
  }
}

export function triggerCustomBrowserVibration(
  patternId: ThermalVibrationPattern
): boolean {
  if (typeof navigator === 'undefined' || !('vibrate' in navigator)) {
    return false;
  }
  const meta =
    THERMAL_VIBRATION_PATTERNS.find((p) => p.id === patternId) ??
    THERMAL_VIBRATION_PATTERNS[1];
  try {
    return Boolean(navigator.vibrate(meta.pattern));
  } catch {
    return false;
  }
}

export function getPhoneVibrationDurationMs(
  patternId: ThermalVibrationPattern
): number {
  const meta =
    THERMAL_VIBRATION_PATTERNS.find((p) => p.id === patternId) ??
    THERMAL_VIBRATION_PATTERNS[1];
  return meta.adbMs;
}

let globalLastThermalAlertMs = 0;

export function tryAcquireGlobalThermalAlertLock(cooldownMs: number): boolean {
  const now = Date.now();
  if (now - globalLastThermalAlertMs < Math.max(1500, cooldownMs)) {
    return false;
  }
  globalLastThermalAlertMs = now;
  return true;
}

export function resetGlobalThermalAlertLock(): void {
  globalLastThermalAlertMs = 0;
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
        const normalized = normalizeSettings(rawNext);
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
