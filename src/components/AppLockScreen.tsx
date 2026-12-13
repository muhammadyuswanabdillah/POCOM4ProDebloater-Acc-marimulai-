import React, { useEffect, useState } from 'react';
import { Lock, Unlock, Eye, EyeOff, ShieldAlert, Unplug } from 'lucide-react';
import {
  SecurityLockConfig,
  verifyPinWithBackoff,
} from '../utils/security';

interface AppLockScreenProps {
  securityConfig: SecurityLockConfig;
  isUsbConnected: boolean;
  onUnlockSuccess: (updatedConfig: SecurityLockConfig) => void;
  onConfigUpdate: (updatedConfig: SecurityLockConfig) => void;
  onEmergencyDisconnectUsb: () => void;
}

export const AppLockScreen: React.FC<AppLockScreenProps> = ({
  securityConfig,
  isUsbConnected,
  onUnlockSuccess,
  onConfigUpdate,
  onEmergencyDisconnectUsb,
}) => {
  const [pin, setPin] = useState('');
  const [showPin, setShowPin] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isVerifying, setIsVerifying] = useState(false);
  const [cooldownLeft, setCooldownLeft] = useState<number>(() => {
    const rem = Math.ceil((securityConfig.lockedUntil - Date.now()) / 1000);
    return rem > 0 ? rem : 0;
  });

  useEffect(() => {
    if (cooldownLeft <= 0) return;
    const timer = window.setInterval(() => {
      const rem = Math.ceil((securityConfig.lockedUntil - Date.now()) / 1000);
      setCooldownLeft(rem > 0 ? rem : 0);
    }, 500);
    return () => window.clearInterval(timer);
  }, [cooldownLeft, securityConfig.lockedUntil]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pin.trim() || isVerifying || cooldownLeft > 0) return;

    setIsVerifying(true);
    setErrorMsg(null);
    try {
      const result = await verifyPinWithBackoff(pin, securityConfig);
      onConfigUpdate(result.updatedConfig);
      if (result.ok) {
        setPin('');
        onUnlockSuccess(result.updatedConfig);
      } else if (result.cooldownSeconds > 0) {
        setCooldownLeft(result.cooldownSeconds);
        setErrorMsg(
          `Terlalu banyak percobaan gagal. Coba lagi dalam ${result.cooldownSeconds} detik.`
        );
      } else {
        const remainingBeforeLock = Math.max(
          0,
          5 - result.updatedConfig.failedAttempts
        );
        setErrorMsg(
          remainingBeforeLock > 0
            ? `PIN salah. Sisa ${remainingBeforeLock} percobaan sebelum kunci sementara.`
            : 'PIN salah. Coba lagi.'
        );
      }
    } finally {
      setIsVerifying(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="app-lock-title"
      className="fixed inset-0 z-[75] bg-[#090B10]/95 backdrop-blur-md flex items-center justify-center p-4"
    >
      <div className="w-full max-w-md bg-[#12161F] border border-slate-800 rounded-xl shadow-2xl p-6 space-y-5">
        <div className="flex items-start gap-3.5">
          <div className="w-10 h-10 rounded-lg bg-amber-400/15 border border-amber-400/30 text-amber-400 flex items-center justify-center shrink-0">
            <Lock className="w-5 h-5" />
          </div>
          <div>
            <h1
              id="app-lock-title"
              className="text-lg font-display font-bold text-slate-50"
            >
              Android Debloater Pro Terkunci
            </h1>
            <p className="text-xs text-slate-400 mt-1 leading-relaxed">
              Masukkan PIN keamanan Anda untuk mengakses kontrol ADB, daftar aplikasi, dan cadangan file lokal.
            </p>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <label
              htmlFor="unlock-pin-input"
              className="block text-xs font-medium text-slate-300"
            >
              PIN Keamanan (4–8 digit)
            </label>
            <div className="relative">
              <input
                id="unlock-pin-input"
                type={showPin ? 'text' : 'password'}
                inputMode="numeric"
                autoComplete="current-password"
                autoFocus
                maxLength={8}
                value={pin}
                disabled={cooldownLeft > 0 || isVerifying}
                onChange={(e) => {
                  const digitsOnly = e.target.value.replace(/\D/g, '');
                  setPin(digitsOnly);
                  if (errorMsg) setErrorMsg(null);
                }}
                placeholder="Masukkan PIN..."
                className="w-full pl-3.5 pr-10 py-2.5 text-sm font-mono tracking-widest bg-[#0B0E15] border border-slate-800 rounded-lg text-slate-100 placeholder:text-slate-500 placeholder:tracking-normal focus:outline-none focus:ring-2 focus:ring-amber-400 disabled:opacity-50"
              />
              <button
                type="button"
                onClick={() => setShowPin((v) => !v)}
                aria-label={showPin ? 'Sembunyikan PIN' : 'Tampilkan PIN'}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-100 cursor-pointer"
              >
                {showPin ? (
                  <EyeOff className="w-4 h-4" />
                ) : (
                  <Eye className="w-4 h-4" />
                )}
              </button>
            </div>
          </div>

          {(errorMsg || cooldownLeft > 0) && (
            <div className="p-3 rounded-lg bg-red-950/50 border border-red-900/70 flex items-start gap-2 text-xs text-red-200">
              <ShieldAlert className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
              <span>
                {cooldownLeft > 0
                  ? `Akses ditahan sementara untuk mencegah tebakan brute-force. Tunggu ${cooldownLeft} detik.`
                  : errorMsg}
              </span>
            </div>
          )}

          <button
            type="submit"
            disabled={pin.length < 4 || cooldownLeft > 0 || isVerifying}
            className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold rounded-lg bg-amber-400 text-slate-950 hover:bg-amber-300 transition-colors cursor-pointer disabled:opacity-45"
          >
            <Unlock className="w-3.5 h-3.5" />
            <span>
              {isVerifying
                ? 'Memverifikasi PIN...'
                : cooldownLeft > 0
                ? `Terkunci (${cooldownLeft} dtk)`
                : 'Buka Kunci Aplikasi'}
            </span>
          </button>
        </form>

        {isUsbConnected && (
          <div className="pt-3 border-t border-slate-800 flex items-center justify-between gap-3">
            <span className="text-[11px] text-slate-400">
              Kabel USB masih terhubung ke perangkat.
            </span>
            <button
              type="button"
              onClick={onEmergencyDisconnectUsb}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md border border-slate-700 bg-[#0B0E15] text-slate-200 hover:border-red-400/70 hover:text-red-300 transition-colors cursor-pointer whitespace-nowrap"
            >
              <Unplug className="w-3.5 h-3.5" />
              <span>Putuskan USB</span>
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
