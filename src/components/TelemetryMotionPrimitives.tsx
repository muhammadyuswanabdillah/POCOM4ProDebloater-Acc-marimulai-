import React, { useEffect, useId, useRef, useState } from 'react';
import {
  animate,
  AnimatePresence,
  motion,
  useMotionValue,
  useMotionValueEvent,
  useReducedMotion,
  useSpring,
} from 'motion/react';
import { Clock, SlidersHorizontal } from 'lucide-react';

export const TELEMETRY_LAYOUT_SPRING = {
  type: 'spring' as const,
  stiffness: 420,
  damping: 30,
  mass: 0.74,
};

export function formatIntervalShort(ms: number): string {
  const sec = ms / 1000;
  if (Number.isInteger(sec)) return `${sec}d`;
  return `${sec.toFixed(1)}d`;
}

export function formatIntervalVerbose(ms: number): string {
  const sec = ms / 1000;
  if (Number.isInteger(sec)) return `${sec} detik`;
  return `${sec.toFixed(1).replace('.', ',')} detik`;
}

export function loadSavedPollIntervalMs(
  storageKey: string,
  fallbackMs: number,
  minMs = 500,
  maxMs = 30000
): number {
  try {
    const raw = localStorage.getItem(storageKey);
    if (!raw) return fallbackMs;
    const parsed = Number(raw);
    if (!Number.isFinite(parsed)) return fallbackMs;
    return Math.min(maxMs, Math.max(minMs, Math.round(parsed)));
  } catch {
    return fallbackMs;
  }
}

export function savePollIntervalMs(storageKey: string, ms: number): void {
  try {
    localStorage.setItem(storageKey, String(Math.round(ms)));
  } catch {
    // Ignore storage quota errors
  }
}

interface SpringAnimatedNumberProps {
  value: number | null | undefined;
  decimals?: number;
  locale?: string;
  prefix?: string;
  suffix?: string;
  signed?: boolean;
  fallback?: string;
  className?: string;
  stiffness?: number;
  damping?: number;
  mass?: number;
}

export const SpringAnimatedNumber: React.FC<SpringAnimatedNumberProps> = ({
  value,
  decimals = 0,
  locale = 'id-ID',
  prefix = '',
  suffix = '',
  signed = false,
  fallback = '-',
  className,
  stiffness = 175,
  damping = 24,
  mass = 0.85,
}) => {
  const shouldReduceMotion = useReducedMotion();
  const isValid = typeof value === 'number' && Number.isFinite(value);
  const target = isValid ? value : 0;

  const spring = useSpring(target, {
    stiffness,
    damping,
    mass,
    restDelta: decimals > 0 ? 0.01 : 0.2,
  });

  const [displayNum, setDisplayNum] = useState<number>(target);

  useEffect(() => {
    if (!isValid) return;
    if (shouldReduceMotion) {
      spring.jump(target);
      setDisplayNum(target);
    } else {
      spring.set(target);
    }
  }, [isValid, target, shouldReduceMotion, spring]);

  useMotionValueEvent(spring, 'change', (latest) => {
    if (!isValid) return;
    setDisplayNum(latest);
  });

  if (!isValid) {
    return <span className={className}>{fallback}</span>;
  }

  const factor = Math.pow(10, decimals);
  const rounded = Math.round(displayNum * factor) / factor;
  const normalizedZero = Math.abs(rounded) < 1 / (factor * 2) ? 0 : rounded;
  const signPrefix =
    signed && normalizedZero > 0
      ? '+'
      : signed && normalizedZero < 0
      ? '-'
      : normalizedZero < 0
      ? '-'
      : '';
  const absVal = Math.abs(normalizedZero);

  const formatted =
    locale !== undefined
      ? absVal.toLocaleString(locale, {
          minimumFractionDigits: decimals,
          maximumFractionDigits: decimals,
        })
      : absVal.toFixed(decimals);

  return (
    <span className={className}>
      {prefix}
      {signPrefix}
      {formatted}
      {suffix}
    </span>
  );
};

interface SpringProgressBarProps {
  percent: number | null | undefined;
  trackClassName?: string;
  barClassName?: string;
  delay?: number;
  livePulse?: boolean;
  pulseSpeed?: 'slow' | 'normal' | 'fast';
  pulseAccent?: 'amber' | 'sky' | 'emerald' | 'red';
  pulseTriggerKey?: string | number;
}

const PROGRESS_PULSE_GLOW: Record<
  NonNullable<SpringProgressBarProps['pulseAccent']>,
  { glow: string; tip: string }
> = {
  amber: {
    glow: '0 0 12px rgba(251, 191, 36, 0.45)',
    tip: 'bg-amber-100/90 shadow-[0_0_8px_rgba(253,224,71,0.95)]',
  },
  sky: {
    glow: '0 0 12px rgba(56, 189, 248, 0.45)',
    tip: 'bg-sky-100/90 shadow-[0_0_8px_rgba(125,211,252,0.95)]',
  },
  emerald: {
    glow: '0 0 12px rgba(52, 211, 153, 0.45)',
    tip: 'bg-emerald-100/90 shadow-[0_0_8px_rgba(110,231,183,0.95)]',
  },
  red: {
    glow: '0 0 14px rgba(248, 113, 113, 0.55)',
    tip: 'bg-red-100/90 shadow-[0_0_9px_rgba(252,165,165,0.95)]',
  },
};

export const SpringProgressBar: React.FC<SpringProgressBarProps> = ({
  percent,
  trackClassName = 'w-full h-1.5 rounded-full bg-slate-800 overflow-hidden',
  barClassName = 'h-full rounded-full bg-amber-400',
  delay = 0,
  livePulse = false,
  pulseSpeed = 'normal',
  pulseAccent = 'amber',
  pulseTriggerKey,
}) => {
  const shouldReduceMotion = Boolean(useReducedMotion());
  const clamped =
    typeof percent === 'number' && Number.isFinite(percent)
      ? Math.max(0, Math.min(100, percent))
      : 0;

  const palette = PROGRESS_PULSE_GLOW[pulseAccent];
  const sheenDuration =
    pulseSpeed === 'fast' ? 1.55 : pulseSpeed === 'slow' ? 3.2 : 2.25;
  const shouldAnimatePulse = livePulse && !shouldReduceMotion && clamped > 0;

  return (
    <div className={`relative ${trackClassName}`}>
      <motion.div
        className={`relative overflow-hidden ${barClassName}`}
        initial={shouldReduceMotion ? false : { width: 0, opacity: 0.65 }}
        animate={{
          width: `${clamped}%`,
          opacity: 1,
          boxShadow: shouldAnimatePulse ? palette.glow : 'none',
        }}
        transition={
          shouldReduceMotion
            ? { duration: 0 }
            : {
                width: {
                  type: 'spring',
                  stiffness: 145,
                  damping: 22,
                  mass: 0.92,
                  delay,
                },
                opacity: { duration: 0.22, delay },
                boxShadow: { duration: 0.3 },
              }
        }
      >
        {shouldAnimatePulse && (
          <>
            <motion.span
              aria-hidden="true"
              animate={{ x: ['-120%', '240%'] }}
              transition={{
                duration: sheenDuration,
                repeat: Infinity,
                repeatDelay: 0.45,
                ease: [0.4, 0, 0.2, 1],
              }}
              className="pointer-events-none absolute inset-y-0 left-0 w-1/2 bg-gradient-to-r from-transparent via-white/40 to-transparent"
            />
            {pulseTriggerKey !== undefined && (
              <motion.span
                key={`sample-${pulseTriggerKey}`}
                aria-hidden="true"
                initial={{ opacity: 0.65, x: '-20%' }}
                animate={{ opacity: 0, x: '110%' }}
                transition={{ duration: 0.55, ease: 'easeOut' }}
                className="pointer-events-none absolute inset-y-0 left-0 w-1/3 bg-gradient-to-r from-transparent via-white/55 to-transparent"
              />
            )}
            <motion.span
              aria-hidden="true"
              animate={{ opacity: [0.45, 1, 0.45], scaleY: [0.9, 1.15, 0.9] }}
              transition={{
                duration: sheenDuration * 0.8,
                repeat: Infinity,
                ease: 'easeInOut',
              }}
              className={`pointer-events-none absolute right-0 top-0 bottom-0 w-1.5 rounded-full ${palette.tip}`}
            />
          </>
        )}
      </motion.div>
    </div>
  );
};

const TICKER_DIGITS = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9] as const;

interface TickerCharToken {
  slotKey: string;
  char: string;
  digit: number | null;
}

function buildPlaceValueTokens(formattedNumber: string): TickerCharToken[] {
  // Identify decimal separator position (either '.' or ',' depending on locale)
  // Note: id-ID uses '.' for thousands and ',' for decimal; undefined uses '.' for decimal.
  // Walk right-to-left so units, tens, hundreds stay stably keyed even when digit count grows.
  const tokens: TickerCharToken[] = [];
  let placeIdx = 0;
  for (let i = formattedNumber.length - 1; i >= 0; i--) {
    const ch = formattedNumber[i];
    const code = ch.charCodeAt(0);
    if (code >= 48 && code <= 57) {
      tokens.unshift({
        slotKey: `d-${placeIdx}`,
        char: ch,
        digit: code - 48,
      });
      placeIdx++;
    } else {
      tokens.unshift({
        slotKey: `s-${placeIdx}-${ch}`,
        char: ch,
        digit: null,
      });
    }
  }
  return tokens;
}

interface NumberTickerDigitProps {
  digit: number;
  reduceMotion: boolean;
}

const NumberTickerDigit: React.FC<NumberTickerDigitProps> = ({
  digit,
  reduceMotion,
}) => {
  if (reduceMotion) {
    return <span className="inline-block tabular-nums">{digit}</span>;
  }

  return (
    <span
      aria-hidden="true"
      className="relative inline-block h-[1.16em] overflow-hidden align-bottom tabular-nums leading-[1.16em]"
    >
      <span className="invisible select-none">0</span>
      <motion.span
        initial={false}
        animate={{ y: `-${digit * 10}%` }}
        transition={{
          type: 'spring',
          stiffness: 310,
          damping: 27,
          mass: 0.72,
        }}
        className="absolute inset-x-0 top-0 flex flex-col items-center leading-[1.16em] will-change-transform"
      >
        {TICKER_DIGITS.map((d) => (
          <span
            key={d}
            className="h-[1.16em] flex items-center justify-center select-none"
          >
            {d}
          </span>
        ))}
      </motion.span>
    </span>
  );
};

interface NumberTickerProps {
  value: number | null | undefined;
  decimals?: number;
  locale?: string;
  prefix?: string;
  suffix?: string;
  signed?: boolean;
  fallback?: string;
  className?: string;
  highlightOnChange?: boolean;
}

export const NumberTicker: React.FC<NumberTickerProps> = ({
  value,
  decimals = 0,
  locale = 'id-ID',
  prefix = '',
  suffix = '',
  signed = false,
  fallback = '-',
  className = '',
  highlightOnChange = false,
}) => {
  const shouldReduceMotion = Boolean(useReducedMotion());
  const isValid = typeof value === 'number' && Number.isFinite(value);
  const prevTextRef = React.useRef<string | null>(null);
  const [pulsePhase, setPulsePhase] = useState(false);

  const formattedBundle = React.useMemo(() => {
    if (!isValid) return null;
    const factor = Math.pow(10, decimals);
    const rounded = Math.round((value as number) * factor) / factor;
    const normalizedZero = Math.abs(rounded) < 1 / (factor * 2) ? 0 : rounded;
    const signPrefix =
      signed && normalizedZero > 0
        ? '+'
        : normalizedZero < 0
        ? '-'
        : '';
    const absVal = Math.abs(normalizedZero);
    const numStr =
      locale !== undefined
        ? absVal.toLocaleString(locale, {
            minimumFractionDigits: decimals,
            maximumFractionDigits: decimals,
          })
        : absVal.toFixed(decimals);
    return {
      signPrefix,
      numStr,
      tokens: buildPlaceValueTokens(numStr),
      fullText: `${prefix}${signPrefix}${numStr}${suffix}`,
    };
  }, [isValid, value, decimals, locale, signed, prefix, suffix]);

  useEffect(() => {
    if (!formattedBundle || shouldReduceMotion || !highlightOnChange) return;
    const nextText = formattedBundle.fullText;
    if (prevTextRef.current !== null && prevTextRef.current !== nextText) {
      setPulsePhase(true);
      const timer = window.setTimeout(() => setPulsePhase(false), 180);
      prevTextRef.current = nextText;
      return () => window.clearTimeout(timer);
    }
    prevTextRef.current = nextText;
  }, [formattedBundle, shouldReduceMotion, highlightOnChange]);

  if (!formattedBundle) {
    return <span className={`tabular-nums ${className}`}>{fallback}</span>;
  }

  if (shouldReduceMotion) {
    return (
      <span className={`tabular-nums ${className}`}>
        {formattedBundle.fullText}
      </span>
    );
  }

  return (
    <motion.span
      animate={{ scale: pulsePhase ? 1.035 : 1 }}
      transition={{ type: 'spring', stiffness: 460, damping: 24, mass: 0.65 }}
      className={`inline-flex items-baseline tabular-nums origin-left ${className}`}
    >
      <span className="sr-only">{formattedBundle.fullText}</span>
      <span aria-hidden="true" className="inline-flex items-baseline">
        {prefix && <span>{prefix}</span>}
        {formattedBundle.signPrefix && (
          <motion.span
            key={`sign-${formattedBundle.signPrefix}`}
            initial={{ opacity: 0, y: -4 }}
            animate={{ opacity: 1, y: 0 }}
            transition={TELEMETRY_LAYOUT_SPRING}
            className="inline-block"
          >
            {formattedBundle.signPrefix}
          </motion.span>
        )}
        <AnimatePresence mode="popLayout" initial={false}>
          {formattedBundle.tokens.map((tok) =>
            tok.digit !== null ? (
              <motion.span
                key={tok.slotKey}
                layout="position"
                initial={{ opacity: 0, y: 6, scale: 0.85 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: -6, scale: 0.85 }}
                transition={{
                  opacity: { duration: 0.14 },
                  layout: TELEMETRY_LAYOUT_SPRING,
                  y: TELEMETRY_LAYOUT_SPRING,
                  scale: TELEMETRY_LAYOUT_SPRING,
                }}
                className="inline-flex items-baseline"
              >
                <NumberTickerDigit
                  digit={tok.digit}
                  reduceMotion={shouldReduceMotion}
                />
              </motion.span>
            ) : (
              <motion.span
                key={tok.slotKey}
                layout="position"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.14, layout: TELEMETRY_LAYOUT_SPRING }}
                className="inline-block"
              >
                {tok.char}
              </motion.span>
            )
          )}
        </AnimatePresence>
        {suffix && <span className="whitespace-pre">{suffix}</span>}
      </span>
    </motion.span>
  );
};

export const TELEMETRY_ENTRANCE_SPRING = {
  type: 'spring' as const,
  stiffness: 430,
  damping: 21,
  mass: 0.68,
};

export type TelemetryAccent = 'amber' | 'sky' | 'emerald' | 'red' | 'slate';

const DOT_PALETTE: Record<
  TelemetryAccent,
  { core: string; halo: string; badge: string }
> = {
  amber: {
    core: 'bg-amber-400 shadow-[0_0_8px_rgba(251,191,36,0.65)]',
    halo: 'bg-amber-400/70',
    badge: 'border-amber-400/35 bg-amber-400/[0.08] text-amber-200',
  },
  sky: {
    core: 'bg-sky-400 shadow-[0_0_8px_rgba(56,189,248,0.65)]',
    halo: 'bg-sky-400/70',
    badge: 'border-sky-400/35 bg-sky-400/[0.08] text-sky-200',
  },
  emerald: {
    core: 'bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.65)]',
    halo: 'bg-emerald-400/70',
    badge: 'border-emerald-500/40 bg-emerald-500/[0.09] text-emerald-200',
  },
  red: {
    core: 'bg-red-400 shadow-[0_0_9px_rgba(248,113,113,0.75)]',
    halo: 'bg-red-400/75',
    badge: 'border-red-500/45 bg-red-500/[0.11] text-red-200',
  },
  slate: {
    core: 'bg-slate-400',
    halo: 'bg-slate-400/55',
    badge: 'border-slate-700/80 bg-slate-800/75 text-slate-200',
  },
};

interface PulsingIndicatorDotProps {
  accent?: TelemetryAccent;
  pulse?: boolean;
  speed?: 'normal' | 'fast' | 'slow';
  size?: 'sm' | 'md';
  className?: string;
}

export const PulsingIndicatorDot: React.FC<PulsingIndicatorDotProps> = ({
  accent = 'emerald',
  pulse = true,
  speed = 'normal',
  size = 'sm',
  className = '',
}) => {
  const shouldReduceMotion = Boolean(useReducedMotion());
  const palette = DOT_PALETTE[accent];
  const dims = size === 'md' ? 'w-2.5 h-2.5' : 'w-2 h-2';
  const pulseDuration = speed === 'fast' ? 1.15 : speed === 'slow' ? 2.6 : 1.75;

  return (
    <motion.span
      aria-hidden="true"
      initial={shouldReduceMotion ? false : { scale: 0, opacity: 0 }}
      animate={{ scale: 1, opacity: 1 }}
      transition={{ type: 'spring', stiffness: 480, damping: 20, mass: 0.58 }}
      className={`relative inline-flex items-center justify-center ${dims} shrink-0 ${className}`}
    >
      {pulse && !shouldReduceMotion && (
        <>
          <motion.span
            animate={{
              scale: [1, 2.35, 2.35],
              opacity: [0.75, 0, 0],
            }}
            transition={{
              duration: pulseDuration,
              repeat: Infinity,
              ease: 'easeOut',
            }}
            className={`absolute inset-0 rounded-full ${palette.halo} pointer-events-none`}
          />
          <motion.span
            animate={{
              scale: [1, 1.8, 1.8],
              opacity: [0.45, 0, 0],
            }}
            transition={{
              duration: pulseDuration,
              repeat: Infinity,
              delay: pulseDuration * 0.22,
              ease: 'easeOut',
            }}
            className={`absolute inset-0 rounded-full ${palette.halo} pointer-events-none`}
          />
        </>
      )}
      <motion.span
        animate={
          pulse && !shouldReduceMotion
            ? { scale: [1, 1.2, 1] }
            : { scale: 1 }
        }
        transition={
          pulse && !shouldReduceMotion
            ? {
                duration: pulseDuration,
                repeat: Infinity,
                ease: 'easeInOut',
              }
            : { duration: 0.15 }
        }
        className={`relative rounded-full w-full h-full ${palette.core}`}
      />
    </motion.span>
  );
};

interface TelemetryStatBadgeProps {
  children: React.ReactNode;
  accent?: TelemetryAccent;
  pulse?: boolean;
  pulseSpeed?: 'normal' | 'fast' | 'slow';
  showDot?: boolean;
  entranceDelay?: number;
  className?: string;
}

export const TelemetryStatBadge: React.FC<TelemetryStatBadgeProps> = ({
  children,
  accent = 'slate',
  pulse = true,
  pulseSpeed = 'normal',
  showDot = true,
  entranceDelay = 0,
  className = '',
}) => {
  const shouldReduceMotion = Boolean(useReducedMotion());
  const palette = DOT_PALETTE[accent];

  return (
    <motion.span
      layout="position"
      initial={shouldReduceMotion ? false : { opacity: 0, y: 10, scale: 0.86 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      whileHover={
        shouldReduceMotion
          ? undefined
          : {
              y: -1,
              scale: 1.025,
              transition: { type: 'spring', stiffness: 460, damping: 24 },
            }
      }
      transition={{
        opacity: { duration: 0.18, delay: entranceDelay },
        y: { ...TELEMETRY_ENTRANCE_SPRING, delay: entranceDelay },
        scale: { ...TELEMETRY_ENTRANCE_SPRING, delay: entranceDelay },
        layout: TELEMETRY_LAYOUT_SPRING,
      }}
      className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md border text-[11px] font-medium tabular-nums ${palette.badge} ${className}`}
    >
      {showDot && (
        <PulsingIndicatorDot
          accent={accent}
          pulse={pulse}
          speed={pulseSpeed}
          size="sm"
        />
      )}
      <span className="inline-flex items-center gap-1">{children}</span>
    </motion.span>
  );
};

interface CounterTransitionBadgeProps {
  transitionKey: string | number;
  children: React.ReactNode;
  className?: string;
  entranceDelay?: number;
  dotAccent?: TelemetryAccent;
  pulseDot?: boolean;
  dotSpeed?: 'normal' | 'fast' | 'slow';
}

export const CounterTransitionBadge: React.FC<CounterTransitionBadgeProps> = ({
  transitionKey,
  children,
  className = '',
  entranceDelay = 0,
  dotAccent,
  pulseDot = true,
  dotSpeed = 'normal',
}) => {
  const shouldReduceMotion = Boolean(useReducedMotion());

  if (shouldReduceMotion) {
    return (
      <span className={`inline-flex items-center gap-1.5 ${className}`}>
        {dotAccent && (
          <PulsingIndicatorDot
            accent={dotAccent}
            pulse={false}
            size="sm"
          />
        )}
        <span>{children}</span>
      </span>
    );
  }

  return (
    <motion.span
      layout
      initial={{ opacity: 0, y: 10, scale: 0.86 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      whileHover={{
        scale: 1.03,
        transition: { type: 'spring', stiffness: 460, damping: 24 },
      }}
      transition={{
        opacity: { duration: 0.18, delay: entranceDelay },
        y: { ...TELEMETRY_ENTRANCE_SPRING, delay: entranceDelay },
        scale: { ...TELEMETRY_ENTRANCE_SPRING, delay: entranceDelay },
        layout: TELEMETRY_LAYOUT_SPRING,
      }}
      className={`inline-flex items-center gap-1.5 overflow-hidden ${className}`}
    >
      {dotAccent && (
        <PulsingIndicatorDot
          accent={dotAccent}
          pulse={pulseDot}
          speed={dotSpeed}
          size="sm"
        />
      )}
      <AnimatePresence mode="popLayout" initial={false}>
        <motion.span
          key={String(transitionKey)}
          initial={{ opacity: 0, y: -6, scale: 0.92 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: 6, scale: 0.92 }}
          transition={{
            opacity: { duration: 0.15 },
            y: TELEMETRY_LAYOUT_SPRING,
            scale: TELEMETRY_LAYOUT_SPRING,
          }}
          className="inline-flex items-center gap-1"
        >
          {children}
        </motion.span>
      </AnimatePresence>
    </motion.span>
  );
};

interface PollingIntervalSelectorProps {
  intervalMs: number;
  onChangeIntervalMs: (nextMs: number) => void;
  presetsMs?: number[];
  minMs?: number;
  maxMs?: number;
  isLive?: boolean;
  accent?: 'amber' | 'sky' | 'emerald';
  label?: string;
  compact?: boolean;
  samplePulseKey?: string | number;
}

export const PollingIntervalSelector: React.FC<PollingIntervalSelectorProps> = ({
  intervalMs,
  onChangeIntervalMs,
  presetsMs = [1000, 2000, 3000, 5000, 10000],
  minMs = 500,
  maxMs = 30000,
  isLive = false,
  accent = 'amber',
  label = 'Interval',
  compact = false,
  samplePulseKey,
}) => {
  const groupId = useId();
  const [showCustom, setShowCustom] = useState(false);
  const [customInputSec, setCustomInputSec] = useState(() =>
    (intervalMs / 1000).toFixed(intervalMs % 1000 === 0 ? 0 : 1)
  );

  useEffect(() => {
    setCustomInputSec(
      (intervalMs / 1000).toFixed(intervalMs % 1000 === 0 ? 0 : 1)
    );
  }, [intervalMs]);

  const isPresetMatch = presetsMs.includes(intervalMs);

  const activePillClass =
    accent === 'sky'
      ? 'bg-sky-400 text-slate-950'
      : accent === 'emerald'
      ? 'bg-emerald-400 text-slate-950'
      : 'bg-amber-400 text-slate-950';

  const liveDotClass =
    accent === 'sky'
      ? 'bg-sky-400'
      : accent === 'emerald'
      ? 'bg-emerald-400'
      : 'bg-amber-400';

  const applyCustomSeconds = (raw: string) => {
    const num = Number(raw.replace(',', '.'));
    if (!Number.isFinite(num)) return;
    const clampedMs = Math.min(
      maxMs,
      Math.max(minMs, Math.round((num * 1000) / 100) * 100)
    );
    onChangeIntervalMs(clampedMs);
  };

  return (
    <div className="inline-flex flex-wrap items-center gap-1.5">
      <div className="inline-flex items-center gap-1 p-1 rounded-lg bg-[#090B10] border border-slate-800">
        <span className="inline-flex items-center gap-1.5 pl-1.5 pr-1 text-[11px] text-slate-400 whitespace-nowrap">
          {isLive ? (
            <motion.span
              key={`dot-${samplePulseKey ?? 'idle'}`}
              initial={{ scale: 1.45, opacity: 1 }}
              animate={{ scale: [1.35, 0.9, 1], opacity: [1, 0.55, 1] }}
              transition={{
                type: 'spring',
                stiffness: 340,
                damping: 18,
              }}
              className={`w-2 h-2 rounded-full ${liveDotClass} shrink-0`}
            />
          ) : (
            <Clock className="w-3 h-3 text-slate-400 shrink-0" />
          )}
          {!compact && <span>{label}:</span>}
        </span>

        {presetsMs.map((ms) => {
          const active = intervalMs === ms && !showCustom;
          return (
            <button
              key={ms}
              type="button"
              onClick={() => {
                setShowCustom(false);
                onChangeIntervalMs(ms);
              }}
              className={`relative px-2 py-1 text-[11px] font-mono tabular-nums rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                active
                  ? 'text-slate-950 font-semibold'
                  : 'text-slate-400 hover:text-slate-100'
              }`}
            >
              {active && (
                <motion.span
                  layoutId={`poll-pill-${groupId}`}
                  transition={{
                    type: 'spring',
                    stiffness: 500,
                    damping: 35,
                    mass: 0.7,
                  }}
                  className={`absolute inset-0 rounded-md ${activePillClass}`}
                />
              )}
              <span className="relative z-10">{formatIntervalShort(ms)}</span>
            </button>
          );
        })}

        <button
          type="button"
          onClick={() => setShowCustom((v) => !v)}
          title="Atur interval polling kustom (detik)"
          className={`relative inline-flex items-center gap-1 px-2 py-1 text-[11px] font-mono tabular-nums rounded-md transition-colors cursor-pointer whitespace-nowrap ${
            showCustom || !isPresetMatch
              ? 'text-slate-950 font-semibold'
              : 'text-slate-400 hover:text-slate-100'
          }`}
        >
          {(showCustom || !isPresetMatch) && (
            <motion.span
              layoutId={`poll-pill-${groupId}`}
              transition={{
                type: 'spring',
                stiffness: 500,
                damping: 35,
                mass: 0.7,
              }}
              className={`absolute inset-0 rounded-md ${activePillClass}`}
            />
          )}
          <SlidersHorizontal className="relative z-10 w-3 h-3" />
          <span className="relative z-10">
            {!isPresetMatch ? formatIntervalShort(intervalMs) : 'Kustom'}
          </span>
        </button>
      </div>

      {showCustom && (
        <motion.div
          initial={{ opacity: 0, scale: 0.94, x: -4 }}
          animate={{ opacity: 1, scale: 1, x: 0 }}
          transition={{ type: 'spring', stiffness: 460, damping: 30 }}
          className="inline-flex items-center gap-1.5 px-2 py-1 rounded-lg bg-[#090B10] border border-slate-700/90 text-[11px]"
        >
          <input
            type="range"
            min={minMs}
            max={maxMs}
            step={500}
            value={intervalMs}
            aria-label="Slider interval polling"
            onChange={(e) => onChangeIntervalMs(Number(e.target.value))}
            className="w-20 accent-amber-400 cursor-pointer"
          />
          <input
            type="number"
            min={minMs / 1000}
            max={maxMs / 1000}
            step={0.5}
            value={customInputSec}
            aria-label="Input interval polling dalam detik"
            onChange={(e) => setCustomInputSec(e.target.value)}
            onBlur={() => applyCustomSeconds(customInputSec)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                applyCustomSeconds(customInputSec);
              }
            }}
            className="w-12 px-1.5 py-0.5 rounded bg-[#12161F] border border-slate-700 text-slate-100 font-mono text-[11px] tabular-nums text-center focus:outline-none focus:ring-1 focus:ring-amber-400"
          />
          <span className="text-slate-400 font-mono">dtk</span>
        </motion.div>
      )}
    </div>
  );
};

interface TelemetryChartViewportShellProps {
  children: React.ReactNode;
  isLive?: boolean;
  intervalMs?: number;
  samplePulseKey?: string | number;
  accent?: 'amber' | 'sky' | 'emerald';
  className?: string;
}

export const TelemetryChartViewportShell: React.FC<
  TelemetryChartViewportShellProps
> = ({
  children,
  isLive = false,
  intervalMs = 2000,
  samplePulseKey,
  accent = 'amber',
  className = '',
}) => {
  const sweepGradient =
    accent === 'sky'
      ? 'from-transparent via-sky-400/80 to-transparent'
      : accent === 'emerald'
      ? 'from-transparent via-emerald-400/80 to-transparent'
      : 'from-transparent via-amber-400/80 to-transparent';

  const progressFill =
    accent === 'sky'
      ? 'bg-sky-400/70'
      : accent === 'emerald'
      ? 'bg-emerald-400/70'
      : 'bg-amber-400/70';

  return (
    <motion.div
      layout="position"
      initial={{ opacity: 0, y: 10, scale: 0.992 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{
        type: 'spring',
        stiffness: 310,
        damping: 27,
        mass: 0.85,
        layout: TELEMETRY_LAYOUT_SPRING,
      }}
      className={`relative overflow-hidden ${className}`}
    >
      {isLive && (
        <>
          <motion.div
            key={`sweep-${samplePulseKey ?? '0'}`}
            initial={{ opacity: 0.9, scaleX: 0.15 }}
            animate={{ opacity: 1, scaleX: 1 }}
            transition={{
              type: 'spring',
              stiffness: 220,
              damping: 26,
            }}
            className={`pointer-events-none absolute inset-x-0 top-0 h-[2px] bg-gradient-to-r ${sweepGradient} origin-center z-10`}
          />
          <div className="pointer-events-none absolute inset-x-0 top-0 h-[1.5px] bg-slate-800/50 overflow-hidden z-0">
            <motion.div
              key={`cadence-${intervalMs}-${samplePulseKey ?? '0'}`}
              initial={{ width: '0%' }}
              animate={{ width: '100%' }}
              transition={{
                duration: Math.max(0.4, intervalMs / 1000),
                ease: 'linear',
              }}
              className={`h-full ${progressFill}`}
            />
          </div>
        </>
      )}
      {children}
    </motion.div>
  );
};

interface TelemetryTooltipShellProps {
  children: React.ReactNode;
  accent?: 'amber' | 'sky' | 'emerald' | 'red';
  className?: string;
}

export const TelemetryTooltipShell: React.FC<TelemetryTooltipShellProps> = ({
  children,
  accent = 'amber',
  className = 'min-w-[264px]',
}) => {
  const topBorderClass =
    accent === 'sky'
      ? 'border-t-sky-400/60'
      : accent === 'emerald'
      ? 'border-t-emerald-400/60'
      : accent === 'red'
      ? 'border-t-red-400/70'
      : 'border-t-amber-400/60';

  return (
    <motion.div
      layout
      initial={{ opacity: 0, y: 10, scale: 0.95 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{
        opacity: { duration: 0.16 },
        y: TELEMETRY_LAYOUT_SPRING,
        scale: TELEMETRY_LAYOUT_SPRING,
        layout: TELEMETRY_LAYOUT_SPRING,
      }}
      className={`rounded-xl border border-slate-700/90 ${topBorderClass} bg-[#080A0F]/95 backdrop-blur-md p-3.5 text-xs shadow-[0_18px_40px_-12px_rgba(0,0,0,0.8)] space-y-2.5 ${className}`}
    >
      {children}
    </motion.div>
  );
};

interface TelemetryTooltipSectionProps {
  sectionKey: string;
  children: React.ReactNode;
  className?: string;
}

export const TelemetryTooltipSection: React.FC<
  TelemetryTooltipSectionProps
> = ({ sectionKey, children, className }) => {
  return (
    <motion.div
      key={sectionKey}
      layout
      initial={{ opacity: 0, y: -4, scale: 0.97 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, y: -4, scale: 0.97 }}
      transition={{
        opacity: { duration: 0.14 },
        y: TELEMETRY_LAYOUT_SPRING,
        scale: TELEMETRY_LAYOUT_SPRING,
        layout: TELEMETRY_LAYOUT_SPRING,
      }}
      className={className}
    >
      {children}
    </motion.div>
  );
};

interface SelectionCounterBadgeProps {
  count: number;
  suffix?: string;
  variant?: 'pill' | 'prominent' | 'inline' | 'display';
  showDot?: boolean;
  className?: string;
}

export const SelectionCounterBadge: React.FC<SelectionCounterBadgeProps> = ({
  count,
  suffix,
  variant = 'pill',
  showDot,
  className = '',
}) => {
  const shouldReduceMotion = Boolean(useReducedMotion());
  const scaleMV = useMotionValue(1);
  const yMV = useMotionValue(0);
  const numberScaleMV = useMotionValue(1);
  const controlsRef = useRef<Array<ReturnType<typeof animate>>>([]);
  const prevCountRef = useRef<number>(count);
  const [pulseNonce, setPulseNonce] = useState(0);
  const [lastDirection, setLastDirection] = useState<'up' | 'down' | 'idle'>(
    'idle'
  );

  const isActive = count > 0;
  const resolveShowDot =
    showDot !== undefined ? showDot : variant === 'pill' && isActive;

  useEffect(() => {
    return () => {
      controlsRef.current.forEach((ctrl) => ctrl.stop());
      controlsRef.current = [];
    };
  }, []);

  useEffect(() => {
    const prev = prevCountRef.current;
    if (prev === count) return;
    const delta = count - prev;
    const absDelta = Math.abs(delta);
    prevCountRef.current = count;

    controlsRef.current.forEach((ctrl) => ctrl.stop());
    controlsRef.current = [];

    if (shouldReduceMotion) {
      scaleMV.set(1);
      yMV.set(0);
      numberScaleMV.set(1);
      return;
    }

    const isUp = delta > 0;
    setLastDirection(isUp ? 'up' : 'down');
    setPulseNonce((n) => n + 1);

    const variantScale =
      variant === 'inline' ? 0.72 : variant === 'display' ? 0.92 : 1;
    const bulkBoost = absDelta >= 5 ? 0.07 : absDelta >= 2 ? 0.035 : 0;

    const peakScale = isUp
      ? 1 + (0.21 + bulkBoost) * variantScale
      : 1 - ((count === 0 ? 0.14 : 0.11) + bulkBoost * 0.5) * variantScale;
    const peakY = (isUp ? -3.5 - (absDelta >= 5 ? 1 : 0) : 2.2) * variantScale;
    const numberPeak = isUp
      ? 1 + (0.17 + bulkBoost * 0.75) * variantScale
      : 1 - 0.11 * variantScale;

    let cancelled = false;

    const kickScale = animate(scaleMV, peakScale, {
      duration: 0.08,
      ease: [0.2, 0, 0.2, 1],
    });
    const kickY = animate(yMV, peakY, {
      duration: 0.08,
      ease: [0.2, 0, 0.2, 1],
    });
    const kickNumber = animate(numberScaleMV, numberPeak, {
      duration: 0.075,
      ease: [0.2, 0, 0.2, 1],
    });

    controlsRef.current = [kickScale, kickY, kickNumber];

    const settleSpring = {
      type: 'spring' as const,
      stiffness: isUp ? 470 : 440,
      damping: isUp ? 11.5 : 13,
      mass: 0.68,
    };

    const numberSpring = {
      type: 'spring' as const,
      stiffness: 540,
      damping: 12.5,
      mass: 0.56,
    };

    void Promise.all([kickScale, kickY, kickNumber]).then(() => {
      if (cancelled) return;
      const settleScale = animate(scaleMV, 1, settleSpring);
      const settleY = animate(yMV, 0, settleSpring);
      const settleNumber = animate(numberScaleMV, 1, numberSpring);
      controlsRef.current = [settleScale, settleY, settleNumber];
    });

    return () => {
      cancelled = true;
    };
  }, [count, shouldReduceMotion, variant, scaleMV, yMV, numberScaleMV]);

  const variantClasses =
    variant === 'prominent'
      ? isActive
        ? 'px-3 py-1 rounded-xl border border-amber-400/50 bg-amber-400/[0.12] text-amber-300 shadow-[0_0_20px_-6px_rgba(251,191,36,0.45)] text-2xl font-display font-bold'
        : 'px-3 py-1 rounded-xl border border-slate-800 bg-[#0B0E15] text-slate-400 text-2xl font-display font-bold'
      : variant === 'display'
      ? isActive
        ? 'px-2 py-0.5 rounded-lg border border-amber-400/45 bg-amber-400/[0.11] text-amber-300 text-base font-display font-bold'
        : 'px-2 py-0.5 rounded-lg border border-slate-800 bg-[#0B0E15] text-slate-300 text-base font-display font-bold'
      : variant === 'inline'
      ? isActive
        ? 'px-1.5 py-0.5 rounded-md border border-amber-400/45 bg-amber-400/15 text-amber-200 text-[11px] font-mono font-bold'
        : 'px-1.5 py-0.5 rounded-md border border-slate-700/80 bg-slate-900/70 text-slate-400 text-[11px] font-mono font-semibold'
      : isActive
      ? 'px-2.5 py-1 rounded-lg border border-amber-400/45 bg-amber-400/[0.11] text-amber-200 shadow-[0_0_14px_-4px_rgba(251,191,36,0.35)] text-xs font-semibold'
      : 'px-2.5 py-1 rounded-lg border border-slate-800 bg-[#0B0E15] text-slate-400 text-xs font-medium';

  if (shouldReduceMotion) {
    return (
      <span
        className={`relative inline-flex items-center gap-1.5 tabular-nums whitespace-nowrap select-none transition-colors ${variantClasses} ${className}`}
      >
        {resolveShowDot && (
          <PulsingIndicatorDot
            accent={isActive ? 'amber' : 'slate'}
            pulse={false}
            size="sm"
          />
        )}
        <span>{count.toLocaleString('id-ID')}</span>
        {suffix && <span className="font-normal opacity-90">{suffix}</span>}
      </span>
    );
  }

  const haloBorderClass =
    variant === 'inline'
      ? 'border-current/50'
      : lastDirection === 'up'
      ? 'border-amber-400/75'
      : isActive
      ? 'border-amber-400/45'
      : 'border-slate-400/55';

  const flashBgClass =
    variant === 'inline'
      ? 'bg-current/20'
      : lastDirection === 'up'
      ? 'bg-amber-300/25'
      : 'bg-slate-200/15';

  return (
    <motion.span
      layout="position"
      style={{ scale: scaleMV, y: yMV, transformOrigin: 'center' }}
      className={`relative inline-flex items-center tabular-nums whitespace-nowrap select-none shrink-0 will-change-transform transition-colors ${variantClasses} ${className}`}
    >
      {pulseNonce > 0 && (
        <>
          <motion.span
            key={`burst-${pulseNonce}`}
            aria-hidden="true"
            initial={{
              opacity: lastDirection === 'up' ? 0.78 : 0.52,
              scale: 0.94,
            }}
            animate={{
              opacity: 0,
              scale:
                variant === 'inline'
                  ? 1.28
                  : lastDirection === 'up'
                  ? 1.46
                  : 1.32,
            }}
            transition={{
              type: 'spring',
              stiffness: 260,
              damping: 20,
            }}
            className={`pointer-events-none absolute inset-0 rounded-[inherit] border ${haloBorderClass}`}
          />
          <span
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 overflow-hidden rounded-[inherit]"
          >
            <motion.span
              key={`flash-${pulseNonce}`}
              initial={{
                opacity: lastDirection === 'up' ? 0.55 : 0.35,
                scale: 0.85,
              }}
              animate={{ opacity: 0, scale: 1.08 }}
              transition={{ duration: 0.36, ease: [0.22, 1, 0.36, 1] }}
              className={`block h-full w-full rounded-[inherit] ${flashBgClass}`}
            />
          </span>
        </>
      )}
      <motion.span
        whileHover={{
          scale: variant === 'inline' ? 1.02 : 1.035,
          transition: { type: 'spring', stiffness: 480, damping: 22 },
        }}
        className="relative z-10 inline-flex items-center gap-1.5"
      >
        {resolveShowDot && (
          <PulsingIndicatorDot
            accent={isActive ? 'amber' : 'slate'}
            pulse={isActive}
            speed={isActive ? 'normal' : 'slow'}
            size="sm"
          />
        )}
        <motion.span
          style={{ scale: numberScaleMV, transformOrigin: 'center' }}
          className="inline-flex items-center will-change-transform"
        >
          <NumberTicker
            value={count}
            locale="id-ID"
            className="leading-none"
          />
        </motion.span>
        {suffix && (
          <span
            className={
              variant === 'prominent' || variant === 'display'
                ? 'text-xs font-sans font-medium opacity-85'
                : 'font-normal opacity-90'
            }
          >
            {suffix}
          </span>
        )}
      </motion.span>
    </motion.span>
  );
};

export { AnimatePresence };
