import React, { useEffect, useState } from 'react';
import {
  ShieldCheck,
  Lock,
  KeyRound,
  RefreshCw,
  Trash2,
  Check,
  ShieldAlert,
  Eye,
  EyeOff,
} from 'lucide-react';
import {
  SecurityLockConfig,
  clearSecurityLockConfig,
  createPinSecurityConfig,
  isValidPinFormat,
  saveSecurityLockConfig,
  verifyPinWithBackoff,
} from '../utils/security';
import {
  getAdbPublicKeyFingerprint,
  resetStoredAdbKey,
} from '../utils/webAdb';
import { useProcessNotification } from './ProcessNotificationContext';

interface SecurityPanelProps {
  securityConfig: SecurityLockConfig;
  isUsbConnected: boolean;
  onUpdateSecurityConfig: (next: SecurityLockConfig) => void;
  onLockNow: () => void;
  onPanicWipeLocalData: () => Promise<void>;
}

export const SecurityPanel: React.FC<SecurityPanelProps> = ({
  securityConfig,
  isUsbConnected,
  onUpdateSecurityConfig,
  onLockNow,
  onPanicWipeLocalData,
}) => {
  const { confirmAction, notifyQuickProcess } = useProcessNotification();

  const [rsaFingerprint, setRsaFingerprint] = useState<string | null>(null);
  const [newPin, setNewPin] = useState('');
  const [confirmPin, setConfirmPin] = useState('');
  const [currentPin, setCurrentPin] = useState('');
  const [showPins, setShowPins] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [isSavingPin, setIsSavingPin] = useState(false);

  const loadFingerprint = async () => {
    const fp = await getAdbPublicKeyFingerprint();
    setRsaFingerprint(fp);
  };

  useEffect(() => {
    loadFingerprint();
  }, [isUsbConnected]);

  const handleEnableOrChangePin = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    if (securityConfig.enabled) {
      if (!isValidPinFormat(currentPin)) {
        setFormError('Masukkan PIN saat ini (4–8 digit) untuk verifikasi.');
        return;
      }
      const check = await verifyPinWithBackoff(currentPin, securityConfig);
      onUpdateSecurityConfig(check.updatedConfig);
      if (!check.ok) {
        setFormError(
          check.cooldownSeconds > 0
            ? `Percobaan terlalu sering. Tunggu ${check.cooldownSeconds} detik.`
            : 'PIN saat ini tidak cocok.'
        );
        return;
      }
    }

    if (!isValidPinFormat(newPin)) {
      setFormError('PIN baru harus terdiri dari 4 hingga 8 digit angka.');
      return;
    }
    if (newPin !== confirmPin) {
      setFormError('Konfirmasi PIN baru tidak cocok.');
      return;
    }

    const confirmed = await confirmAction({
      title: securityConfig.enabled
        ? 'Perbarui PIN Keamanan Aplikasi?'
        : 'Aktifkan Kunci PIN Keamanan?',
      message:
        'PIN akan di-hash menggunakan PBKDF2-SHA256 dengan salt acak dan disimpan aman secara lokal di browser. Tidak ada PIN default atau cadangan jika Anda lupa.',
      confirmLabel: securityConfig.enabled ? 'Perbarui PIN' : 'Aktifkan PIN',
    });
    if (!confirmed) return;

    setIsSavingPin(true);
    try {
      const updated = await createPinSecurityConfig(
        newPin,
        securityConfig.autoLockMinutes,
        securityConfig.strictTerminalGuard
      );
      onUpdateSecurityConfig(updated);
      setCurrentPin('');
      setNewPin('');
      setConfirmPin('');
      notifyQuickProcess(
        'Kunci PIN Keamanan',
        'Membuat salt acak & hash PBKDF2-SHA256...',
        'Menyimpan konfigurasi kunci...',
        securityConfig.enabled
          ? 'PIN keamanan berhasil diperbarui.'
          : 'Kunci PIN keamanan berhasil diaktifkan.'
      );
    } catch (err) {
      setFormError(
        err instanceof Error ? err.message : 'Gagal menyimpan PIN keamanan.'
      );
    } finally {
      setIsSavingPin(false);
    }
  };

  const handleDisablePin = async () => {
    setFormError(null);
    if (!isValidPinFormat(currentPin)) {
      setFormError('Masukkan PIN saat ini terlebih dahulu untuk menonaktifkan kunci.');
      return;
    }
    const check = await verifyPinWithBackoff(currentPin, securityConfig);
    onUpdateSecurityConfig(check.updatedConfig);
    if (!check.ok) {
      setFormError(
        check.cooldownSeconds > 0
          ? `Terlalu banyak percobaan salah. Tunggu ${check.cooldownSeconds} detik.`
          : 'PIN saat ini salah.'
      );
      return;
    }

    const confirmed = await confirmAction({
      title: 'Nonaktifkan Kunci PIN Aplikasi?',
      message:
        'Setelah dinonaktifkan, siapa pun yang membuka browser ini dapat mengakses alat ADB dan cadangan lokal tanpa memasukkan PIN.',
      confirmLabel: 'Nonaktifkan PIN',
      tone: 'danger',
    });
    if (!confirmed) return;

    clearSecurityLockConfig();
    const disabledCfg: SecurityLockConfig = {
      ...securityConfig,
      enabled: false,
      saltHex: '',
      hashHex: '',
      failedAttempts: 0,
      lockedUntil: 0,
    };
    saveSecurityLockConfig(disabledCfg);
    onUpdateSecurityConfig(disabledCfg);
    setCurrentPin('');
    setNewPin('');
    setConfirmPin('');
    notifyQuickProcess(
      'Nonaktifkan Kunci PIN',
      'Memverifikasi PIN aktif...',
      'Menghapus kredensial kunci lokal...',
      'Kunci PIN aplikasi berhasil dinonaktifkan.'
    );
  };

  const handleAutoLockChange = async (minutes: 0 | 3 | 5 | 15) => {
    const label = minutes === 0 ? 'Nonaktif' : `${minutes} Menit`;
    const confirmed = await confirmAction({
      title: `Ubah Penguncian Otomatis ke "${label}"?`,
      message:
        minutes === 0
          ? 'Aplikasi hanya akan terkunci jika Anda menekan tombol Kunci Layar secara manual.'
          : `Aplikasi akan mengunci layar otomatis jika tidak ada aktivitas selama ${minutes} menit.`,
      confirmLabel: 'Simpan Pengaturan',
    });
    if (!confirmed) return;
    const next: SecurityLockConfig = {
      ...securityConfig,
      autoLockMinutes: minutes,
    };
    saveSecurityLockConfig(next);
    onUpdateSecurityConfig(next);
    notifyQuickProcess(
      'Pengaturan Auto-Lock',
      'Memperbarui batas waktu diam...',
      'Menyimpan konfigurasi...',
      `Auto-Lock diatur ke: ${label}.`
    );
  };

  const handleToggleStrictTerminal = async () => {
    const nextVal = !securityConfig.strictTerminalGuard;
    const confirmed = await confirmAction({
      title: nextVal
        ? 'Aktifkan Mode Ketat Terminal ADB?'
        : 'Matikan Mode Ketat Terminal ADB?',
      message: nextVal
        ? 'Terminal ADB akan memblokir perintah berisiko merusak sistem seperti penghapusan rekursif partisi utama, dd, mkfs, atau reboot EDL.'
        : 'Peringatan: Mematikan Mode Ketat membuat terminal ADB mengizinkan perintah shell lebih bebas. Gunakan hanya jika Anda paham risiko tiap perintah.',
      confirmLabel: nextVal ? 'Aktifkan Mode Ketat' : 'Matikan Mode Ketat',
      tone: nextVal ? 'default' : 'danger',
    });
    if (!confirmed) return;
    const next: SecurityLockConfig = {
      ...securityConfig,
      strictTerminalGuard: nextVal,
    };
    saveSecurityLockConfig(next);
    onUpdateSecurityConfig(next);
    notifyQuickProcess(
      'Mode Ketat Terminal ADB',
      'Memperbarui aturan sanitasi shell...',
      'Menyimpan preferensi keamanan...',
      nextVal
        ? 'Mode Ketat Terminal ADB aktif.'
        : 'Mode Ketat Terminal ADB dimatikan.'
    );
  };

  const handleRotateRsaKey = async () => {
    const confirmed = await confirmAction({
      title: 'Putar / Reset Kunci RSA WebUSB ADB?',
      message:
        'Pasangan kunci RSA 2048-bit yang tersimpan di browser ini akan dihapus. Pada koneksi USB berikutnya, browser akan membuat kunci baru dan HP akan meminta persetujuan dialog USB Debugging ulang.',
      confirmLabel: 'Reset Kunci RSA',
      tone: 'danger',
    });
    if (!confirmed) return;
    resetStoredAdbKey();
    setRsaFingerprint(null);
    notifyQuickProcess(
      'Reset Kunci RSA WebUSB',
      'Menghapus pasangan kunci RSA lama...',
      'Membersihkan otorisasi browser...',
      'Kunci RSA WebUSB direset. Kunci baru akan dibuat saat koneksi berikutnya.'
    );
  };

  const safeguards = [
    {
      title: 'Hash PIN Kriptografis PBKDF2-SHA256 + Anti Brute-Force',
      detail:
        'PIN tidak pernah disimpan sebagai teks biasa; diverifikasi memakai 120.000 iterasi PBKDF2 dengan salt acak 16-byte dan jeda tunggu otomatis setelah 5 kali salah.',
    },
    {
      title: 'Validasi Ketat Perintah ADB, Package ID & DNS Hostname',
      detail:
        'Seluruh Package ID, nama folder media, path APK, dan hostname Private DNS divalidasi dengan daftar karakter aman untuk mencegah injeksi perintah pada skrip .bat/.sh maupun WebUSB.',
    },
    {
      title: 'Sanitasi Impor Profil JSON & Netralisasi Formula CSV',
      detail:
        'File profil .json yang diimpor disaring ulang skemanya agar tidak menyusupkan karakter berbahaya, dan ekspor .csv menetralkan awalan formula berbahaya.',
    },
    {
      title: 'Konfinemen Path Memori & Pemrosesan 100% Lokal',
      detail:
        'Transfer file dibatasi ketat di dalam /sdcard tanpa path traversal, seluruh kunci WebUSB & cadangan diproses langsung di browser tanpa server eksternal.',
    },
  ];

  return (
    <div className="space-y-5">
      <section className="bg-[#12161F] border border-slate-800/90 rounded-xl p-5 sm:p-6 space-y-6">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-5 border-b border-slate-800/80">
          <div>
            <div className="flex items-center gap-2 text-xs text-amber-400 font-medium mb-1">
              <ShieldCheck className="w-4 h-4" />
              <span>Pusat Keamanan &amp; Perlindungan Sesi</span>
            </div>
            <h1 className="text-xl sm:text-2xl font-display font-bold text-slate-50">
              Keamanan Aplikasi &amp; Kontrol Akses
            </h1>
            <p className="text-sm text-slate-300 mt-1 max-w-2xl">
              Lindungi akses WebUSB ADB, terminal shell, dan gudang cadangan APK/data Anda dari penggunaan tanpa izin maupun manipulasi skrip.
            </p>
          </div>

          {securityConfig.enabled && (
            <button
              type="button"
              onClick={onLockNow}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-lg bg-amber-400 text-slate-950 hover:bg-amber-300 transition-colors cursor-pointer whitespace-nowrap self-start sm:self-auto"
            >
              <Lock className="w-3.5 h-3.5" />
              <span>Kunci Layar Sekarang</span>
            </button>
          )}
        </div>

        {/* 1. App Lock PIN Setup & Auto-lock */}
        <div className="grid grid-cols-1 lg:grid-cols-[1.15fr_0.85fr] gap-5">
          <div className="border border-slate-800 bg-[#0D1018] rounded-xl p-5 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-sm font-semibold text-slate-100">
                <Lock className="w-4 h-4 text-amber-400" />
                <span>Kunci PIN Aplikasi</span>
              </div>
              <span
                className={`text-xs font-medium ${
                  securityConfig.enabled ? 'text-emerald-400' : 'text-slate-400'
                }`}
              >
                {securityConfig.enabled ? 'PIN Aktif' : 'Belum Diaktifkan'}
              </span>
            </div>

            <form onSubmit={handleEnableOrChangePin} className="space-y-3">
              {securityConfig.enabled && (
                <div className="space-y-1">
                  <label
                    htmlFor="sec-current-pin"
                    className="block text-xs font-medium text-slate-300"
                  >
                    PIN Saat Ini
                  </label>
                  <input
                    id="sec-current-pin"
                    type={showPins ? 'text' : 'password'}
                    inputMode="numeric"
                    maxLength={8}
                    value={currentPin}
                    onChange={(e) =>
                      setCurrentPin(e.target.value.replace(/\D/g, ''))
                    }
                    placeholder="Masukkan PIN saat ini..."
                    className="w-full px-3 py-2 text-xs font-mono bg-[#0B0E15] border border-slate-800 rounded-lg text-slate-100 placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-amber-400"
                  />
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label
                    htmlFor="sec-new-pin"
                    className="block text-xs font-medium text-slate-300"
                  >
                    {securityConfig.enabled
                      ? 'PIN Baru (4–8 digit)'
                      : 'Buat PIN (4–8 digit)'}
                  </label>
                  <input
                    id="sec-new-pin"
                    type={showPins ? 'text' : 'password'}
                    inputMode="numeric"
                    maxLength={8}
                    value={newPin}
                    onChange={(e) =>
                      setNewPin(e.target.value.replace(/\D/g, ''))
                    }
                    placeholder="Angka 4–8 digit"
                    className="w-full px-3 py-2 text-xs font-mono bg-[#0B0E15] border border-slate-800 rounded-lg text-slate-100 placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-amber-400"
                  />
                </div>

                <div className="space-y-1">
                  <label
                    htmlFor="sec-confirm-pin"
                    className="block text-xs font-medium text-slate-300"
                  >
                    Ulangi PIN Baru
                  </label>
                  <input
                    id="sec-confirm-pin"
                    type={showPins ? 'text' : 'password'}
                    inputMode="numeric"
                    maxLength={8}
                    value={confirmPin}
                    onChange={(e) =>
                      setConfirmPin(e.target.value.replace(/\D/g, ''))
                    }
                    placeholder="Konfirmasi PIN"
                    className="w-full px-3 py-2 text-xs font-mono bg-[#0B0E15] border border-slate-800 rounded-lg text-slate-100 placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-amber-400"
                  />
                </div>
              </div>

              <div className="flex items-center justify-between pt-1">
                <button
                  type="button"
                  onClick={() => setShowPins((v) => !v)}
                  className="inline-flex items-center gap-1.5 text-xs text-slate-400 hover:text-slate-200 cursor-pointer"
                >
                  {showPins ? (
                    <EyeOff className="w-3.5 h-3.5" />
                  ) : (
                    <Eye className="w-3.5 h-3.5" />
                  )}
                  <span>{showPins ? 'Sembunyikan angka' : 'Tampilkan angka'}</span>
                </button>
              </div>

              {formError && (
                <div className="p-2.5 rounded-lg bg-red-950/50 border border-red-900/70 text-xs text-red-200 flex items-start gap-2">
                  <ShieldAlert className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
                  <span>{formError}</span>
                </div>
              )}

              <div className="flex flex-wrap items-center gap-2 pt-1">
                <button
                  type="submit"
                  disabled={isSavingPin}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg bg-amber-400 text-slate-950 hover:bg-amber-300 transition-colors cursor-pointer disabled:opacity-50 whitespace-nowrap"
                >
                  <Lock className="w-3.5 h-3.5" />
                  <span>
                    {securityConfig.enabled ? 'Ubah PIN' : 'Aktifkan Kunci PIN'}
                  </span>
                </button>

                {securityConfig.enabled && (
                  <button
                    type="button"
                    onClick={handleDisablePin}
                    className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-slate-700 bg-[#0B0E15] text-red-300 hover:border-red-500/70 transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <span>Nonaktifkan PIN</span>
                  </button>
                )}
              </div>
            </form>

            {/* Auto-lock idle timeout */}
            <div className="pt-3 border-t border-slate-800 space-y-2">
              <div className="text-xs font-medium text-slate-300">
                Penguncian Otomatis Saat Browser Diam (Auto-Lock)
              </div>
              <div className="flex flex-wrap gap-1.5">
                {([0, 3, 5, 15] as const).map((min) => {
                  const active = securityConfig.autoLockMinutes === min;
                  return (
                    <button
                      key={min}
                      type="button"
                      disabled={!securityConfig.enabled}
                      onClick={() => handleAutoLockChange(min)}
                      className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer disabled:opacity-45 whitespace-nowrap ${
                        active
                          ? 'bg-amber-400 text-slate-950 font-semibold'
                          : 'bg-[#0B0E15] text-slate-300 border border-slate-800 hover:border-slate-600'
                      }`}
                    >
                      {min === 0 ? 'Manual Saja' : `${min} Menit`}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* 2. RSA Key Management & Strict Terminal + Panic Wipe */}
          <div className="space-y-4">
            <div className="border border-slate-800 bg-[#0D1018] rounded-xl p-5 space-y-3">
              <div className="flex items-center gap-2 text-sm font-semibold text-slate-100">
                <KeyRound className="w-4 h-4 text-amber-400" />
                <span>Kunci RSA WebUSB ADB</span>
              </div>
              <p className="text-xs text-slate-400 leading-relaxed">
                Sidik jari kunci RSA-2048 yang dipakai browser untuk mengautentikasi koneksi ADB dengan perangkat Android Anda:
              </p>
              <div className="p-2.5 rounded-lg bg-[#07090D] border border-slate-800 font-mono text-xs text-amber-300 break-all tabular-nums">
                {rsaFingerprint
                  ? `SHA-256: ${rsaFingerprint}`
                  : 'Belum ada kunci RSA tersimpan (dibuat saat USB terhubung)'}
              </div>
              <button
                type="button"
                disabled={!rsaFingerprint}
                onClick={handleRotateRsaKey}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-slate-700 bg-[#0B0E15] text-slate-200 hover:border-amber-400/70 transition-colors cursor-pointer disabled:opacity-45 whitespace-nowrap"
              >
                <RefreshCw className="w-3.5 h-3.5 text-amber-400" />
                <span>Putar / Reset Kunci RSA</span>
              </button>
            </div>

            <div className="border border-slate-800 bg-[#0D1018] rounded-xl p-5 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-semibold text-slate-100">
                  Mode Ketat Terminal ADB
                </span>
                <button
                  type="button"
                  onClick={handleToggleStrictTerminal}
                  className={`px-3 py-1 text-xs font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                    securityConfig.strictTerminalGuard
                      ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                      : 'bg-slate-800 text-slate-300 border border-slate-700'
                  }`}
                >
                  {securityConfig.strictTerminalGuard ? 'Aktif (Disarankan)' : 'Nonaktif'}
                </button>
              </div>
              <p className="text-xs text-slate-400 leading-relaxed">
                Memblokir perintah destruktif tingkat partisi (seperti format sistem, dd, wipe, atau reboot EDL) di Terminal ADB Shell browser.
              </p>
            </div>
          </div>
        </div>

        {/* 3. Verified Safeguards Overview */}
        <div className="border border-slate-800 bg-[#0D1018] rounded-xl p-5 space-y-3">
          <h2 className="text-sm font-semibold text-slate-100">
            Lapisan Pengamanan Aktif di Aplikasi
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            {safeguards.map((item) => (
              <div
                key={item.title}
                className="p-3.5 rounded-lg bg-[#0B0E15] border border-slate-800/90 space-y-1"
              >
                <div className="flex items-start gap-2">
                  <Check className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                  <span className="text-xs font-semibold text-slate-100">
                    {item.title}
                  </span>
                </div>
                <p className="text-[11px] text-slate-400 leading-relaxed pl-6">
                  {item.detail}
                </p>
              </div>
            ))}
          </div>
        </div>

        {/* 4. Emergency Local Data Wipe */}
        <div className="border border-red-900/60 bg-red-950/20 rounded-xl p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div className="space-y-1">
            <h2 className="text-sm font-semibold text-red-200">
              Pembersihan Data &amp; Jejak Lokal Darurat
            </h2>
            <p className="text-xs text-slate-300 max-w-2xl leading-relaxed">
              Gunakan jika Anda meminjam komputer umum/orang lain. Menghapus permanen seluruh cadangan APK &amp; data di browser, paket kustom, log konsol, kunci RSA WebUSB, dan mengunci sesi.
            </p>
          </div>
          <button
            type="button"
            onClick={onPanicWipeLocalData}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg bg-red-500 text-white hover:bg-red-400 transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>Hapus Semua Data Lokal</span>
          </button>
        </div>
      </section>
    </div>
  );
};
