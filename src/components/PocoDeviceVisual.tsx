import React from 'react';
import { DEVICE_SPECS, DeviceModel } from '../data/pocoPackages';
import type { AdbDeviceInfo } from '../utils/webAdb';
import { NumberTicker, SelectionCounterBadge } from './TelemetryMotionPrimitives';

interface PocoDeviceVisualProps {
  model: DeviceModel;
  deviceInfo?: AdbDeviceInfo | null;
  selectedCount: number;
  estimatedRamMb: number;
  isUsbConnected: boolean;
  backedUpCount: number;
}

export const PocoDeviceVisual: React.FC<PocoDeviceVisualProps> = ({
  model,
  deviceInfo = null,
  selectedCount,
  estimatedRamMb,
  isUsbConnected,
  backedUpCount,
}) => {
  const spec = DEVICE_SPECS[model];
  const is4g = model === '4g';
  const isUniversal = model === 'universal';

  const brandLabel = isUniversal
    ? deviceInfo
      ? deviceInfo.brand.toUpperCase().slice(0, 10)
      : 'ANDROID'
    : 'POCO';

  const codenameTag = isUniversal
    ? deviceInfo?.deviceCodename || 'multi-oem'
    : spec.codename.split(' ')[0];

  const rightBadge = isUniversal
    ? deviceInfo
      ? `API ${deviceInfo.androidVersion}`
      : 'OEM'
    : is4g
    ? '4G'
    : '5G';

  return (
    <div className="relative flex items-center justify-center p-4 sm:p-5 rounded-xl bg-[#0B0E15] border border-slate-800/90 overflow-hidden select-none">
      {/* Subtle hardware radial glow behind device */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-16 -right-16 w-56 h-56 rounded-full opacity-20 blur-3xl"
        style={{
          background: isUniversal
            ? 'radial-gradient(circle, rgba(56,189,248,0.45) 0%, rgba(56,189,248,0) 70%)'
            : 'radial-gradient(circle, rgba(250,204,21,0.55) 0%, rgba(250,204,21,0) 70%)',
        }}
      />

      <div className="relative flex items-center gap-5 w-full justify-center">
        {/* Back Camera Visor Silhouette */}
        <div
          aria-hidden="true"
          className="hidden sm:flex flex-col justify-between w-[112px] h-[206px] rounded-[20px] p-2.5 border border-slate-700/80 shadow-lg shrink-0"
          style={{
            background: isUniversal
              ? 'linear-gradient(155deg, #1E293B 0%, #0D111A 100%)'
              : is4g
              ? 'linear-gradient(155deg, #27272A 0%, #111318 100%)'
              : 'linear-gradient(155deg, #1E2433 0%, #0E1118 100%)',
          }}
        >
          {isUniversal ? (
            /* Clean Universal Multi-OEM Vertical Camera Island */
            <div className="w-[46px] h-[88px] rounded-[14px] bg-[#07090F] border border-slate-700/80 p-1.5 flex flex-col items-center justify-between">
              <div className="w-6 h-6 rounded-full bg-[#141926] border border-sky-400/60 flex items-center justify-center">
                <div className="w-2.5 h-2.5 rounded-full bg-slate-950 border border-slate-600" />
              </div>
              <div className="w-5 h-5 rounded-full bg-[#141926] border border-slate-600 flex items-center justify-center">
                <div className="w-2 h-2 rounded-full bg-slate-950 border border-slate-700" />
              </div>
              <div className="w-2 h-2 rounded-full bg-amber-200/75" />
            </div>
          ) : (
            /* Full-width iconic POCO camera visor */
            <div className="w-full h-[64px] rounded-[12px] bg-[#07080C] border border-slate-700/80 p-2 flex items-center justify-between">
              <div className="grid grid-cols-2 gap-1.5">
                <div className="w-5 h-5 rounded-full bg-[#151822] border border-amber-400/70 flex items-center justify-center">
                  <div className="w-2 h-2 rounded-full bg-slate-950 border border-slate-600" />
                </div>
                <div className="w-4 h-4 rounded-full bg-[#151822] border border-slate-600 self-center" />
                <div className="w-3.5 h-3.5 rounded-full bg-[#151822] border border-slate-700" />
                <div className="w-2 h-2 rounded-full bg-amber-200/70 self-center justify-self-center" />
              </div>
              <div className="flex flex-col items-end justify-between h-full py-0.5">
                <span className="text-[7px] font-display font-bold tracking-widest text-amber-400">
                  POCO
                </span>
                <span className="text-[6px] font-mono text-slate-400">
                  {is4g ? '64MP' : '50MP'}
                </span>
              </div>
            </div>
          )}

          <div className="flex flex-col gap-0.5 px-1 pb-1">
            {isUniversal && (
              <span className="text-[7px] font-display font-bold tracking-widest text-sky-400">
                {brandLabel}
              </span>
            )}
            <div className="flex items-end justify-between">
              <span className="text-[8px] font-mono text-slate-500 truncate max-w-[60px]">
                {codenameTag}
              </span>
              <span className="text-[8px] font-display font-bold tracking-wider text-slate-400">
                {rightBadge}
              </span>
            </div>
          </div>
        </div>

        {/* Front Display Mockup showing live state */}
        <div className="w-[164px] h-[226px] rounded-[22px] bg-[#06070A] border-2 border-slate-700/90 p-2.5 flex flex-col justify-between shadow-xl shrink-0">
          {/* Top punch hole + status bar */}
          <div className="flex items-center justify-between px-1">
            <span className="text-[9px] font-mono text-slate-400">
              {isUniversal ? '60–144Hz' : '90Hz'}
            </span>
            <div className="w-2.5 h-2.5 rounded-full bg-slate-800 border border-slate-700" />
            <span className="text-[9px] font-mono text-amber-400">
              {isUsbConnected ? 'ADB' : 'OFF'}
            </span>
          </div>

          {/* Screen live summary */}
          <div className="space-y-2 my-auto">
            <div className="p-2 rounded-lg bg-[#121621] border border-slate-800">
              <div className="text-[9px] text-slate-400">Antrean Debloat</div>
              <div className="mt-1">
                <SelectionCounterBadge
                  count={selectedCount}
                  suffix="Paket"
                  variant="display"
                  showDot={selectedCount > 0}
                />
              </div>
            </div>

            <div className="p-2 rounded-lg bg-[#121621] border border-slate-800">
              <div className="text-[9px] text-slate-400">Estimasi RAM Lega</div>
              <div className="text-base font-display font-bold text-amber-400 tabular-nums leading-tight mt-0.5">
                <NumberTicker value={estimatedRamMb} prefix="~" suffix=" MB" />
              </div>
            </div>

            <div className="flex items-center justify-between px-1 text-[9px] text-slate-400 font-mono">
              <span>Vault APK</span>
              <span className="text-slate-200 tabular-nums">{backedUpCount}</span>
            </div>
          </div>

          {/* Gesture bar */}
          <div className="w-12 h-1 rounded-full bg-slate-700 mx-auto" />
        </div>
      </div>
    </div>
  );
};
