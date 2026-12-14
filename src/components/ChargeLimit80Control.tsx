import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { Check, ChevronDown, Copy, ShieldCheck } from 'lucide-react';
import { useProcessNotification } from './ProcessNotificationContext';
import { TelemetryStatBadge } from './TelemetryMotionPrimitives';

export const CHARGE_LIMIT_80_STORAGE_KEY = 'poco_charge_limit_80_v1';
const CHARGE_LIMIT_80_EVENT = 'poco:charge-limit-80-change';

export function loadSavedChargeLimit80(): boolean {
  try {
    return localStorage.getItem(CHARGE_LIMIT_80_STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

export function saveChargeLimit80(enabled: boolean): void {
  try {
    localStorage.setItem(CHARGE_LIMIT_80_STORAGE_KEY, enabled ? '1' : '0');
  } catch {
    // Ignore storage quota errors
  }
  if (typeof window !== 'undefined') {
    window.dispatchEvent(
      new CustomEvent<boolean>(CHARGE_LIMIT_80_EVENT, { detail: enabled })
    );
  }
}

export function useChargeLimit80(): [boolean, (next: boolean) => void] {
  const [enabled, setEnabledState] = useState<boolean>(() =>
    loadSavedChargeLimit80()
  );

  useEffect(() => {
    const handleCustom = (ev: Event) => {
      const detail = (ev as CustomEvent<boolean>).detail;
      if (typeof detail === 'boolean') {
        setEnabledState(detail);
      }
    };
    const handleStorage = (ev: StorageEvent) => {
      if (ev.key === CHARGE_LIMIT_80_STORAGE_KEY) {
        setEnabledState(ev.newValue === '1');
      }
    };

    window.addEventListener(CHARGE_LIMIT_80_EVENT, handleCustom);
    window.addEventListener('storage', handleStorage);
    return () => {
      window.removeEventListener(CHARGE_LIMIT_80_EVENT, handleCustom);
      window.removeEventListener('storage', handleStorage);
    };
  }, []);

  const setEnabled = useCallback((next: boolean) => {
    setEnabledState(next);
    saveChargeLimit80(next);
  }, []);

  return [enabled, setEnabled];
}

export function buildChargeLimit80Commands(
  enable: boolean,
  isCrossOemNonXiaomi: boolean
): string[] {
  const cmds: string[] = [];

  if (!isCrossOemNonXiaomi) {
    cmds.push(
      `settings put system miui_battery_protect_enable ${enable ? 1 : 0}`,
      `settings put global night_charging_optimize ${enable ? 1 : 0}`
    );
  }

  if (enable) {
    cmds.push(
      'settings put secure adaptive_charging_enabled 1',
      'settings put global protect_battery 1',
      'settings put system charge_limit_80 1',
      'for f in /sys/class/power_supply/battery/charge_control_limit /sys/class/power_supply/battery/batt_charge_control_limit; do [ -w "$f" ] && echo 80 > "$f" 2>/dev/null; done; true',
      'if [ "$(cat /sys/class/power_supply/battery/capacity 2>/dev/null || echo 0)" -ge 80 ]; then for f in /sys/class/power_supply/battery/charging_enabled /sys/class/power_supply/battery/battery_charging_enabled; do [ -w "$f" ] && echo 0 > "$f" 2>/dev/null; done; fi; true'
    );
  } else {
    cmds.push(
      'settings put global protect_battery 0',
      'settings put system charge_limit_80 0',
      'for f in /sys/class/power_supply/battery/charge_control_limit /sys/class/power_supply/battery/batt_charge_control_limit; do [ -w "$f" ] && echo 100 > "$f" 2>/dev/null; done; true',
      'for f in /sys/class/power_supply/battery/charging_enabled /sys/class/power_supply/battery/battery_charging_enabled; do [ -w "$f" ] && echo 1 > "$f" 2>/dev/null; done; true'
    );
  }

  return cmds;
}

const SWITCH_SPRING = {
  type: 'spring' as const,
  stiffness: 520,
  damping: 32,
  mass: 0.65,
};

interface ChargeLimit80ControlProps {
  isUsbConnected: boolean;
  isExecuting: boolean;
  isCrossOemNonXiaomi?: boolean;
  currentLevelPct?: number | null;
  variant?: 'inline-footer' | 'panel';
  onRunCommands?: (
    title: string,
    commands: string[]
  ) => Promise<boolean | void> | void;
  onApplied?: () => void;
}

export const ChargeLimit80Control: React.FC<ChargeLimit80ControlProps> = ({
  isUsbConnected,
  isExecuting,
  isCrossOemNonXiaomi = false,
  currentLevelPct = null,
  variant = 'panel',
  onRunCommands,
  onApplied,
}) => {
  const shouldReduceMotion = Boolean(useReducedMotion());
  const { notifyQuickProcess } = useProcessNotification();
  const [chargeLimit80Enabled, setChargeLimit80Enabled] = useChargeLimit80();
  const [showLimitCmdPreview, setShowLimitCmdPreview] = useState(false);
  const [copiedLimitCmd, setCopiedLimitCmd] = useState(false);

  const chargeLimitCommands = useMemo(
    () => buildChargeLimit80Commands(chargeLimit80Enabled, isCrossOemNonXiaomi),
    [chargeLimit80Enabled, isCrossOemNonXiaomi]
  );

  const isAtOrAbove80 =
    typeof currentLevelPct === 'number' &&
    Number.isFinite(currentLevelPct) &&
    currentLevelPct >= 80;

  const handleToggle = async () => {
    const nextEnabled = !chargeLimit80Enabled;
    const cmds = buildChargeLimit80Commands(nextEnabled, isCrossOemNonXiaomi);

    if (isUsbConnected && onRunCommands) {
      const result = await onRunCommands(
        nextEnabled
          ? 'Aktifkan Batas Pengisian Maksimal 80%'
          : 'Nonaktifkan Batas Pengisian 80% (Normal 100%)',
        cmds
      );
      if (result === false) {
        return;
      }
      setChargeLimit80Enabled(nextEnabled);
      onApplied?.();
      return;
    }

    setChargeLimit80Enabled(nextEnabled);
    notifyQuickProcess(
      nextEnabled
        ? 'Batas Pengisian 80% Diaktifkan'
        : 'Batas Pengisian 80% Dinonaktifkan',
      'Menyimpan preferensi proteksi umur sel baterai...',
      nextEnabled
        ? 'Target batas pengisian diatur ke 80% (mode offline)...'
        : 'Target pengisian dikembalikan ke 100%...',
      isUsbConnected
        ? 'Preferensi disimpan.'
        : 'Disimpan. Hubungkan USB atau salin perintah ADB untuk menerapkan ke HP.'
    );
  };

  const handleCopyCommands = async () => {
    const text = chargeLimitCommands.map((c) => `adb shell ${c}`).join('\n');
    try {
      await navigator.clipboard.writeText(text);
      setCopiedLimitCmd(true);
      window.setTimeout(() => setCopiedLimitCmd(false), 1800);
      notifyQuickProcess(
        chargeLimit80Enabled
          ? 'Salin Skrip Batas Cas 80%'
          : 'Salin Skrip Reset Cas 100%',
        'Menyusun perintah proteksi baterai ADB...',
        'Menyalin ke clipboard...',
        `${chargeLimitCommands.length} perintah ADB berhasil disalin.`
      );
    } catch {
      // Ignore clipboard failure
    }
  };

  const containerClass =
    variant === 'inline-footer'
      ? 'pt-3.5 border-t border-slate-800/80 space-y-2.5'
      : `p-4 rounded-xl border space-y-2.5 transition-colors ${
          chargeLimit80Enabled
            ? 'border-emerald-500/45 bg-emerald-500/[0.05]'
            : 'border-slate-800 bg-[#0B0E15]'
        }`;

  return (
    <div className={containerClass}>
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3.5">
        <div className="space-y-1 min-w-0">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="inline-flex items-center gap-1.5 font-semibold text-slate-100">
              <ShieldCheck
                className={`w-4 h-4 shrink-0 ${
                  chargeLimit80Enabled ? 'text-emerald-400' : 'text-slate-400'
                }`}
              />
              <span>Batasi Kapasitas Pengisian Maksimal ke 80%</span>
            </span>
            <TelemetryStatBadge
              accent={chargeLimit80Enabled ? 'emerald' : 'slate'}
              pulse={chargeLimit80Enabled}
              pulseSpeed="slow"
              className="font-mono text-[11px]"
            >
              <span>
                {chargeLimit80Enabled ? 'Aktif · Maks 80%' : 'Nonaktif · 100%'}
              </span>
            </TelemetryStatBadge>
          </div>
          <p className="text-xs text-slate-400 max-w-3xl leading-relaxed">
            Mengurangi stres tegangan tinggi pada sel Li-ion/Li-poly dengan membatasi pengisian hingga 80% demi menjaga umur kesehatan baterai jangka panjang.
            {typeof currentLevelPct === 'number' &&
            Number.isFinite(currentLevelPct) &&
            chargeLimit80Enabled
              ? isAtOrAbove80
                ? ` Baterai saat ini berada di ${currentLevelPct}% (≥ 80% — pengisian dibatasi).`
                : ` Sisa pengisian menuju batas proteksi: ${Math.max(0, 80 - currentLevelPct)}%.`
              : ''}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            role="switch"
            aria-checked={chargeLimit80Enabled}
            aria-label="Batasi kapasitas pengisian maksimal ke 80%"
            disabled={isExecuting}
            onClick={() => void handleToggle()}
            className={`group inline-flex items-center gap-2.5 min-h-[40px] px-3 py-1.5 rounded-lg border transition-colors cursor-pointer disabled:opacity-45 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400 ${
              chargeLimit80Enabled
                ? 'border-emerald-400/60 bg-emerald-400/12 text-emerald-200 hover:bg-emerald-400/18'
                : 'border-slate-700 bg-[#090B10] text-slate-300 hover:border-slate-500'
            }`}
          >
            <span
              className={`relative inline-flex items-center w-11 h-6 rounded-full p-0.5 transition-colors duration-200 shrink-0 ${
                chargeLimit80Enabled ? 'bg-emerald-400' : 'bg-slate-700'
              }`}
            >
              <motion.span
                animate={{ x: chargeLimit80Enabled ? 20 : 0 }}
                transition={
                  shouldReduceMotion ? { duration: 0 } : SWITCH_SPRING
                }
                className={`inline-block w-5 h-5 rounded-full shadow-sm ${
                  chargeLimit80Enabled ? 'bg-slate-950' : 'bg-slate-100'
                }`}
              />
            </span>
            <span className="text-xs font-semibold tabular-nums whitespace-nowrap">
              {chargeLimit80Enabled ? 'Batas 80% Aktif' : 'Izinkan 100%'}
            </span>
          </button>

          <button
            type="button"
            onClick={() => void handleCopyCommands()}
            className="inline-flex items-center gap-1.5 min-h-[40px] px-3 py-2 text-xs font-semibold rounded-lg bg-slate-100 text-slate-950 hover:bg-white transition-colors cursor-pointer whitespace-nowrap"
          >
            {copiedLimitCmd ? (
              <>
                <Check className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
                <span>Tersalin</span>
              </>
            ) : (
              <>
                <Copy className="w-3.5 h-3.5 shrink-0" />
                <span>Salin ADB</span>
              </>
            )}
          </button>

          <button
            type="button"
            aria-expanded={showLimitCmdPreview}
            onClick={() => setShowLimitCmdPreview((prev) => !prev)}
            className="inline-flex items-center gap-1 min-h-[40px] px-2.5 py-2 text-xs font-medium rounded-lg border border-slate-700 bg-[#090B10] text-slate-300 hover:border-slate-500 hover:text-slate-100 transition-colors cursor-pointer whitespace-nowrap"
          >
            <span>Skrip</span>
            <ChevronDown
              className={`w-3.5 h-3.5 transition-transform duration-150 ${
                showLimitCmdPreview ? 'rotate-180 text-emerald-400' : ''
              }`}
            />
          </button>
        </div>
      </div>

      <AnimatePresence initial={false}>
        {showLimitCmdPreview && (
          <motion.pre
            initial={shouldReduceMotion ? false : { opacity: 0, y: -4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={shouldReduceMotion ? undefined : { opacity: 0, y: -4 }}
            transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
            className="p-3 rounded-lg bg-[#07090D] border border-slate-800 text-[11px] font-mono text-emerald-300 overflow-x-auto"
          >
            {chargeLimitCommands.map((c) => `adb shell ${c}`).join('\n')}
          </motion.pre>
        )}
      </AnimatePresence>
    </div>
  );
};
