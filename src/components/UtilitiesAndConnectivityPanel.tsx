import React, { useEffect, useState } from 'react';
import {
  Bluetooth,
  Check,
  Copy,
  Download,
  Lock,
  Navigation,
  Play,
  Radio,
  RefreshCw,
  ShieldCheck,
  Signal,
  Smartphone,
  Terminal,
  Usb,
  Volume2,
  Wifi,
  Zap,
} from 'lucide-react';
import { DeviceModel } from '../data/pocoPackages';
import { formatBytes } from '../utils/apkBackupDb';
import {
  downloadTextFile,
  generateAllInOneMaintenanceScript,
} from '../utils/scriptGenerator';
import {
  AudioBluetoothState,
  NavAndLockScreenState,
  NetworkSignalUsageInfo,
  ShizukuStatusInfo,
} from '../utils/webAdb';
import { useProcessNotification } from './ProcessNotificationContext';

export const SHIZUKU_AUTOBRIDGE_STORAGE_KEY = 'poco_shizuku_autobridge_v1';
const SHIZUKU_AUTOBRIDGE_EVENT = 'poco:shizuku-autobridge-change';

export function loadShizukuAutoBridge(): boolean {
  try {
    return localStorage.getItem(SHIZUKU_AUTOBRIDGE_STORAGE_KEY) === 'true';
  } catch {
    return false;
  }
}

export function saveShizukuAutoBridge(enabled: boolean): void {
  try {
    localStorage.setItem(SHIZUKU_AUTOBRIDGE_STORAGE_KEY, String(enabled));
    window.dispatchEvent(
      new CustomEvent(SHIZUKU_AUTOBRIDGE_EVENT, { detail: enabled })
    );
  } catch {
    // Ignore storage quota errors
  }
}

export function useShizukuAutoBridge(): [boolean, (next: boolean) => void] {
  const [enabled, setEnabled] = useState<boolean>(() => loadShizukuAutoBridge());
  useEffect(() => {
    const onSync = () => setEnabled(loadShizukuAutoBridge());
    window.addEventListener(SHIZUKU_AUTOBRIDGE_EVENT, onSync);
    window.addEventListener('storage', onSync);
    return () => {
      window.removeEventListener(SHIZUKU_AUTOBRIDGE_EVENT, onSync);
      window.removeEventListener('storage', onSync);
    };
  }, []);
  const update = (next: boolean) => {
    setEnabled(next);
    saveShizukuAutoBridge(next);
  };
  return [enabled, update];
}

const SHIZUKU_COMPANION_APPS = [
  { id: 'io.github.s1204it.canta', label: 'Canta (Debloater)' },
  { id: 'com.samolego.canta', label: 'Canta (Upstream)' },
  { id: 'com.aistra.hail', label: 'Hail (App Freezer)' },
  { id: 'rikka.appops', label: 'App Ops (Rikka)' },
  { id: 'com.catchingnow.icebox', label: 'Ice Box Freezer' },
  { id: 'com.rosan.dhizuku', label: 'Dhizuku' },
  { id: 'org.lsposed.lspatch', label: 'LSPatch' },
  { id: 'com.absinthe.libchecker', label: 'LibChecker' },
];

interface UtilitiesAndConnectivityPanelProps {
  model: DeviceModel;
  selectedIds: string[];
  isUsbConnected: boolean;
  isExecuting: boolean;
  userPackages?: Set<string> | null;
  networkSignalInfo: NetworkSignalUsageInfo | null;
  audioBluetoothState: AudioBluetoothState | null;
  navLockState: NavAndLockScreenState | null;
  shizukuStatus: ShizukuStatusInfo | null;
  onConnectUsb: () => void;
  onScanNetworkSignal: () => Promise<void> | void;
  onResetWifi: () => Promise<void> | void;
  onRefreshAudioBluetooth: () => Promise<void> | void;
  onSetStreamVolume: (streamId: number, level: number) => Promise<void> | void;
  onToggleSoundFeedback: (
    key:
      | 'sound_effects_enabled'
      | 'lockscreen_sounds_enabled'
      | 'haptic_feedback_enabled'
      | 'charging_sounds_enabled'
      | 'dtmf_tone',
    enabled: boolean
  ) => Promise<void> | void;
  onRefreshNavLockState: () => Promise<void> | void;
  onSetNavigationMode: (mode: 'gesture' | 'buttons') => Promise<void> | void;
  onSetLockOwnerInfo: (text: string) => Promise<void> | void;
  onRunCommands: (title: string, commands: string[]) => Promise<void> | void;
  onScanShizukuStatus: () => Promise<void> | void;
  onStartShizuku: () => Promise<void> | void;
}

export const UtilitiesAndConnectivityPanel: React.FC<
  UtilitiesAndConnectivityPanelProps
> = ({
  model,
  selectedIds,
  isUsbConnected,
  isExecuting,
  userPackages = null,
  networkSignalInfo,
  audioBluetoothState,
  navLockState,
  shizukuStatus,
  onConnectUsb,
  onScanNetworkSignal,
  onResetWifi,
  onRefreshAudioBluetooth,
  onSetStreamVolume,
  onToggleSoundFeedback,
  onRefreshNavLockState,
  onSetNavigationMode,
  onSetLockOwnerInfo,
  onRunCommands,
  onScanShizukuStatus,
  onStartShizuku,
}) => {
  const { confirmAction, notifyQuickProcess } = useProcessNotification();

  // Audio local slider edits before applying
  const [draftVolumes, setDraftVolumes] = useState<Record<number, number>>({});

  // Lock screen owner text draft
  const [ownerDraft, setOwnerDraft] = useState('');

  // All-in-One Script Bundle state
  const [bundleDebloat, setBundleDebloat] = useState(true);
  const [bundleDebloatMode, setBundleDebloatMode] = useState<'uninstall' | 'disable'>('uninstall');
  const [bundleDisplayAnim, setBundleDisplayAnim] = useState(true);
  const [bundleDns, setBundleDns] = useState(true);
  const [bundleDnsHost, setBundleDnsHost] = useState('dns.adguard-dns.com');
  const [bundleDarkDoze, setBundleDarkDoze] = useState(true);
  const [bundleTrim, setBundleTrim] = useState(true);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [shizukuAutoBridge, setShizukuAutoBridge] = useShizukuAutoBridge();
  const detectedCompanions = userPackages
    ? SHIZUKU_COMPANION_APPS.filter((app) => userPackages.has(app.id))
    : [];

  const handleCopy = async (key: string, text: string) => {
    const confirmed = await confirmAction({
      title: 'Salin Perintah ADB?',
      message: 'Perintah ADB berikut akan disalin ke clipboard komputer Anda.',
      details: text,
      confirmLabel: 'Salin Perintah',
    });
    if (!confirmed) return;
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(null), 1600);
      notifyQuickProcess(
        'Salin Perintah',
        'Menyiapkan perintah...',
        'Menyalin ke clipboard...',
        'Perintah berhasil disalin.'
      );
    } catch {
      // Ignore clipboard failure
    }
  };

  const handleDownloadBundle = async (platform: 'bat' | 'sh') => {
    const ext = platform === 'bat' ? 'bat' : 'sh';
    const filename = `poco-m4-pro-${model}-all-in-one.${ext}`;
    const scriptText = generateAllInOneMaintenanceScript(
      {
        model,
        debloatPackages: selectedIds,
        debloatMode: bundleDebloatMode,
        includeDebloat: bundleDebloat,
        includeDisplayAndAnim: bundleDisplayAnim,
        includePrivateDns: bundleDns,
        dnsHostname: bundleDnsHost,
        includeDarkModeAndDoze: bundleDarkDoze,
        includeTrimCacheAndUfs: bundleTrim,
      },
      platform
    );

    const confirmed = await confirmAction({
      title: `Unduh Bundel Skrip All-in-One (.${ext.toUpperCase()})?`,
      message: `Skrip pemeliharaan gabungan (${selectedIds.length} paket debloat & opsi optimasi terpilih) siap dijalankan satu klik di komputer.`,
      details: `File: ${filename}`,
      confirmLabel: 'Unduh Bundel Skrip',
    });
    if (!confirmed) return;

    downloadTextFile(filename, scriptText);
    notifyQuickProcess(
      'Generator Skrip All-in-One',
      'Menyusun bundel skrip optimasi...',
      `Mengunduh ${filename}...`,
      `${filename} selesai diunduh.`
    );
  };

  return (
    <div className="pt-5 space-y-6">
      {!isUsbConnected && (
        <div className="p-4 rounded-xl border border-dashed border-slate-700 bg-[#0D1018] flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div className="space-y-1">
            <h2 className="text-sm font-semibold text-slate-100">
              Hubungkan USB untuk Membaca Sinyal, Audio &amp; Shizuku Langsung
            </h2>
            <p className="text-xs text-slate-400 max-w-2xl leading-relaxed">
              Koneksikan perangkat Android lewat WebUSB ADB untuk memantau sinyal seluler/Wi-Fi, mengatur slider volume audio, mengganti navigasi layar, dan mengaktifkan Shizuku. Generator Skrip All-in-One di bawah tetap dapat diunduh kapan saja tanpa USB.
            </p>
          </div>
          <button
            type="button"
            onClick={onConnectUsb}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-lg bg-amber-400 text-slate-950 hover:bg-amber-300 transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <Usb className="w-3.5 h-3.5" />
            <span>Hubungkan USB</span>
          </button>
        </div>
      )}

      {/* 1. Network & Signal Guard */}
      <div className="border border-slate-800 bg-[#0D1018] rounded-xl p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3 pb-3 border-b border-slate-800/80">
          <div>
            <div className="flex flex-wrap items-center gap-x-2 text-xs text-slate-400">
              <span className="font-medium text-slate-300">
                Konektivitas &amp; Kuota
              </span>
              <span aria-hidden="true">·</span>
              <span className="text-emerald-400 font-medium">
                Monitor Sinyal 4G/5G, Pita Wi-Fi &amp; Trafik Aplikasi
              </span>
            </div>
            <h2 className="text-base font-semibold text-slate-100 flex items-center gap-2 mt-1">
              <Radio className="w-4 h-4 text-amber-400" />
              <span>Inspektor Sinyal Seluler, Wi-Fi &amp; Kuota Data</span>
            </h2>
            <p className="text-xs text-slate-400 mt-1 max-w-2xl leading-relaxed">
              Periksa kekuatan sinyal seluler (dBm), band frekuensi Wi-Fi (2.4 GHz vs 5 GHz), kecepatan link Mbps, serta daftar aplikasi yang paling banyak mengirim/menerima data.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              disabled={!isUsbConnected || isExecuting}
              onClick={() => onScanNetworkSignal()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg bg-amber-400 text-slate-950 hover:bg-amber-300 transition-colors disabled:opacity-45 cursor-pointer whitespace-nowrap"
            >
              <Signal className="w-3.5 h-3.5" />
              <span>Pindai Sinyal &amp; Kuota</span>
            </button>
            <button
              type="button"
              disabled={!isUsbConnected || isExecuting}
              onClick={() => onResetWifi()}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-slate-700 bg-[#0B0E15] text-slate-200 hover:border-amber-400/70 transition-colors disabled:opacity-45 cursor-pointer whitespace-nowrap"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Segarkan Wi-Fi</span>
            </button>
          </div>
        </div>

        {!networkSignalInfo ? (
          <div className="py-5 text-center text-xs text-slate-400">
            Klik <strong className="text-slate-200">Pindai Sinyal &amp; Kuota</strong> untuk membaca metrik jaringan langsung dari perangkat.
          </div>
        ) : (
          <div className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
              <div className="p-3 rounded-lg border border-slate-800 bg-[#0B0E15] space-y-1">
                <div className="text-[11px] text-slate-400">Operator &amp; Jaringan</div>
                <div className="font-semibold text-slate-100 truncate">
                  {networkSignalInfo.operatorName}
                </div>
                <div className="text-[11px] text-slate-400 tabular-nums">
                  Tipe: <span className="text-amber-300">{networkSignalInfo.networkType}</span>
                </div>
              </div>

              <div className="p-3 rounded-lg border border-slate-800 bg-[#0B0E15] space-y-1">
                <div className="text-[11px] text-slate-400">Kekuatan Sinyal Seluler</div>
                <div className="font-semibold text-slate-100 tabular-nums">
                  {networkSignalInfo.cellularDbm !== null
                    ? `${networkSignalInfo.cellularDbm} dBm`
                    : networkSignalInfo.cellularLevel !== null
                    ? `Level ${networkSignalInfo.cellularLevel}/4`
                    : 'Tidak terbaca'}
                </div>
                <div className="text-[11px] text-slate-400 tabular-nums">
                  {networkSignalInfo.cellularLevel !== null
                    ? `Bar sinyal: ${networkSignalInfo.cellularLevel} dari 4`
                    : 'Mode idle / kartu tidak aktif'}
                </div>
              </div>

              <div className="p-3 rounded-lg border border-slate-800 bg-[#0B0E15] space-y-1">
                <div className="text-[11px] text-slate-400 flex items-center gap-1">
                  <Wifi className="w-3 h-3 text-sky-400" />
                  <span>Wi-Fi Terhubung</span>
                </div>
                <div className="font-semibold text-slate-100 truncate">
                  {networkSignalInfo.wifiSsid}
                </div>
                <div className="text-[11px] text-slate-400 tabular-nums">
                  {networkSignalInfo.wifiIp ? `IP: ${networkSignalInfo.wifiIp}` : 'IP tidak aktif'}
                </div>
              </div>

              <div className="p-3 rounded-lg border border-slate-800 bg-[#0B0E15] space-y-1">
                <div className="text-[11px] text-slate-400">Pita &amp; Kecepatan Link</div>
                <div className="font-semibold text-slate-100 tabular-nums">
                  {networkSignalInfo.wifiBandLabel}
                  {networkSignalInfo.wifiLinkSpeedMbps !== null
                    ? ` · ${networkSignalInfo.wifiLinkSpeedMbps} Mbps`
                    : ''}
                </div>
                <div className="text-[11px] text-slate-400 tabular-nums">
                  RSSI:{' '}
                  {networkSignalInfo.wifiRssi !== null
                    ? `${networkSignalInfo.wifiRssi} dBm`
                    : '-'}
                </div>
              </div>
            </div>

            {networkSignalInfo.note && (
              <p className="text-xs text-slate-400">{networkSignalInfo.note}</p>
            )}

            {networkSignalInfo.topDataApps.length > 0 && (
              <div className="space-y-2">
                <div className="text-xs font-semibold text-slate-200">
                  Aplikasi dengan Trafik Data Tertinggi (Sejak Boot / Siklus Sistem)
                </div>
                <div className="border border-slate-800 rounded-lg divide-y divide-slate-800/80 max-h-60 overflow-y-auto bg-[#0B0E15]">
                  {networkSignalInfo.topDataApps.map((app) => (
                    <div
                      key={app.packageId}
                      className="px-3.5 py-2 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1 text-xs"
                    >
                      <span className="font-mono text-slate-200 truncate">
                        {app.packageId}
                      </span>
                      <span className="text-slate-400 tabular-nums shrink-0">
                        Unduh {formatBytes(app.rxBytes)} · Unggah {formatBytes(app.txBytes)} ·{' '}
                        <strong className="text-amber-300">
                          Total {formatBytes(app.totalBytes)}
                        </strong>
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* 2. Audio, Volume Streams & Bluetooth Codec */}
      <div className="border border-slate-800 bg-[#0D1018] rounded-xl p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3 pb-3 border-b border-slate-800/80">
          <div>
            <div className="flex flex-wrap items-center gap-x-2 text-xs text-slate-400">
              <span className="font-medium text-slate-300">
                Suara &amp; Aksesori
              </span>
              <span aria-hidden="true">·</span>
              <span className="text-emerald-400 font-medium">
                Volume presisi, codec Bluetooth &amp; suara sistem
              </span>
            </div>
            <h2 className="text-base font-semibold text-slate-100 flex items-center gap-2 mt-1">
              <Volume2 className="w-4 h-4 text-amber-400" />
              <span>Penyetel Audio, Bluetooth Codec &amp; Umpan Balik Sentuh</span>
            </h2>
            <p className="text-xs text-slate-400 mt-1 max-w-2xl leading-relaxed">
              Geser level volume Media, Dering, Alarm, Notifikasi, atau Panggilan langsung dari PC, lihat codec audio TWS/headset Bluetooth aktif, serta matikan suara sentuh atau kunci layar yang mengganggu.
            </p>
          </div>

          <button
            type="button"
            disabled={!isUsbConnected || isExecuting}
            onClick={() => onRefreshAudioBluetooth()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg border border-slate-700 bg-[#0B0E15] text-slate-200 hover:border-amber-400/70 transition-colors disabled:opacity-45 cursor-pointer whitespace-nowrap self-start"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Baca Status Audio</span>
          </button>
        </div>

        {!audioBluetoothState ? (
          <div className="py-5 text-center text-xs text-slate-400">
            Klik <strong className="text-slate-200">Baca Status Audio</strong> untuk menampilkan slider volume, Bluetooth codec &amp; sakelar suara sistem.
          </div>
        ) : (
          <div className="space-y-4">
            {/* Bluetooth & Stream Summary */}
            <div className="p-3.5 rounded-lg border border-slate-800 bg-[#0B0E15] flex flex-wrap items-center justify-between gap-3 text-xs">
              <div className="flex items-center gap-2 text-slate-200">
                <Bluetooth className="w-4 h-4 text-sky-400" />
                <span>
                  Bluetooth:{' '}
                  <strong>
                    {audioBluetoothState.bluetoothEnabled ? 'Aktif' : 'Nonaktif'}
                  </strong>
                  {audioBluetoothState.connectedDeviceName
                    ? ` · Perangkat: ${audioBluetoothState.connectedDeviceName}`
                    : ''}
                </span>
              </div>
              <div className="text-slate-400 tabular-nums">
                Codec Audio Aktif:{' '}
                <strong className="text-amber-300">
                  {audioBluetoothState.activeCodec || 'Standar / Belum ada audio BT'}
                </strong>
              </div>
            </div>

            {/* Volume sliders */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {audioBluetoothState.streams.map((stream) => {
                const value = draftVolumes[stream.streamId] ?? stream.current;
                return (
                  <div
                    key={stream.streamId}
                    className="p-3.5 rounded-lg border border-slate-800 bg-[#0B0E15] space-y-2"
                  >
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-slate-200">
                        {stream.label}
                      </span>
                      <span className="font-mono text-amber-300 tabular-nums">
                        {value} / {stream.max}
                      </span>
                    </div>
                    <div className="flex items-center gap-2.5">
                      <input
                        type="range"
                        min={0}
                        max={stream.max}
                        value={value}
                        onChange={(e) =>
                          setDraftVolumes((prev) => ({
                            ...prev,
                            [stream.streamId]: Number(e.target.value),
                          }))
                        }
                        aria-label={`Volume ${stream.label}`}
                        className="flex-1 accent-amber-400 cursor-pointer"
                      />
                      <button
                        type="button"
                        disabled={!isUsbConnected || isExecuting}
                        onClick={() => onSetStreamVolume(stream.streamId, value)}
                        className="px-2.5 py-1 text-[11px] font-semibold rounded-md bg-amber-400 text-slate-950 hover:bg-amber-300 transition-colors disabled:opacity-45 cursor-pointer whitespace-nowrap"
                      >
                        Terapkan
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Sound Feedback Toggles */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
              {(
                [
                  {
                    key: 'sound_effects_enabled',
                    label: 'Suara Sentuh Menu',
                    active: audioBluetoothState.touchSounds,
                  },
                  {
                    key: 'lockscreen_sounds_enabled',
                    label: 'Suara Kunci Layar',
                    active: audioBluetoothState.lockSounds,
                  },
                  {
                    key: 'haptic_feedback_enabled',
                    label: 'Getar Navigasi & Ketik',
                    active: audioBluetoothState.hapticFeedback,
                  },
                  {
                    key: 'charging_sounds_enabled',
                    label: 'Suara Colok Charger',
                    active: audioBluetoothState.chargingSounds,
                  },
                  {
                    key: 'dtmf_tone',
                    label: 'Nada Tombol Dial',
                    active: audioBluetoothState.dialTone,
                  },
                ] as const
              ).map((item) => (
                <button
                  key={item.key}
                  type="button"
                  disabled={!isUsbConnected || isExecuting}
                  onClick={() => onToggleSoundFeedback(item.key, !item.active)}
                  className="p-3 rounded-lg border border-slate-800 bg-[#0B0E15] hover:border-amber-400/60 transition-colors flex items-center justify-between gap-2 text-xs cursor-pointer disabled:opacity-45"
                >
                  <span className="font-medium text-slate-200 truncate">
                    {item.label}
                  </span>
                  <span
                    className={`font-semibold shrink-0 ${
                      item.active ? 'text-emerald-400' : 'text-slate-400'
                    }`}
                  >
                    {item.active ? 'Aktif' : 'Mati'}
                  </span>
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* 3. Navigation Gestures & Lock Screen Tweaks */}
      <div className="border border-slate-800 bg-[#0D1018] rounded-xl p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3 pb-3 border-b border-slate-800/80">
          <div>
            <div className="flex flex-wrap items-center gap-x-2 text-xs text-slate-400">
              <span className="font-medium text-slate-300">
                Antarmuka &amp; Keamanan Layar
              </span>
              <span aria-hidden="true">·</span>
              <span className="text-emerald-400 font-medium">
                Gestur Penuh, Pesan Pemilik &amp; Double Tap
              </span>
            </div>
            <h2 className="text-base font-semibold text-slate-100 flex items-center gap-2 mt-1">
              <Navigation className="w-4 h-4 text-amber-400" />
              <span>Kontrol Gestur Navigasi &amp; Layar Kunci</span>
            </h2>
            <p className="text-xs text-slate-400 mt-1 max-w-2xl leading-relaxed">
              Beralih cepat antara navigasi Gestur Layar Penuh vs 3-Tombol klasik, tulis informasi kontak pemilik di Layar Kunci (berguna jika HP tertinggal), serta atur jeda kunci otomatis.
            </p>
          </div>

          <button
            type="button"
            disabled={!isUsbConnected || isExecuting}
            onClick={() => onRefreshNavLockState()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg border border-slate-700 bg-[#0B0E15] text-slate-200 hover:border-amber-400/70 transition-colors disabled:opacity-45 cursor-pointer whitespace-nowrap self-start"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Cek Status Layar</span>
          </button>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="p-3.5 rounded-lg border border-slate-800 bg-[#0B0E15] space-y-3">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-slate-200 flex items-center gap-1.5">
                <Smartphone className="w-3.5 h-3.5 text-amber-400" />
                <span>Mode Navigasi Sistem</span>
              </span>
              {navLockState && (
                <span className="text-slate-400">
                  Aktif:{' '}
                  <strong className="text-amber-300">
                    {navLockState.navMode === 'gesture'
                      ? 'Gestur Penuh'
                      : navLockState.navMode === 'buttons'
                      ? '3-Tombol'
                      : 'Tidak diketahui'}
                  </strong>
                </span>
              )}
            </div>

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                disabled={!isUsbConnected || isExecuting}
                onClick={() => onSetNavigationMode('gesture')}
                className={`px-3.5 py-2 text-xs font-semibold rounded-lg border transition-colors cursor-pointer disabled:opacity-45 whitespace-nowrap ${
                  navLockState?.navMode === 'gesture'
                    ? 'border-amber-400 bg-amber-400 text-slate-950'
                    : 'border-slate-700 bg-[#12161F] text-slate-200 hover:border-amber-400/70'
                }`}
              >
                Gestur Layar Penuh
              </button>
              <button
                type="button"
                disabled={!isUsbConnected || isExecuting}
                onClick={() => onSetNavigationMode('buttons')}
                className={`px-3.5 py-2 text-xs font-semibold rounded-lg border transition-colors cursor-pointer disabled:opacity-45 whitespace-nowrap ${
                  navLockState?.navMode === 'buttons'
                    ? 'border-amber-400 bg-amber-400 text-slate-950'
                    : 'border-slate-700 bg-[#12161F] text-slate-200 hover:border-amber-400/70'
                }`}
              >
                3-Tombol Klasik
              </button>
            </div>

            <div className="pt-2 border-t border-slate-800/80 flex flex-wrap gap-2">
              <button
                type="button"
                disabled={!isUsbConnected || isExecuting}
                onClick={async () => {
                  const next = navLockState ? !navLockState.doubleTapToWake : true;
                  await onRunCommands(
                    next
                      ? 'Aktifkan Ketuk 2x Bangun Layar'
                      : 'Matikan Ketuk 2x Bangun Layar',
                    [`settings put system double_tap_to_wake ${next ? 1 : 0}`]
                  );
                  onRefreshNavLockState();
                }}
                className="px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-700 bg-[#12161F] text-slate-200 hover:border-amber-400/70 transition-colors cursor-pointer disabled:opacity-45 whitespace-nowrap"
              >
                Double Tap Wake:{' '}
                <strong className="text-amber-300">
                  {navLockState?.doubleTapToWake === false ? 'Mati' : 'Aktif'}
                </strong>
              </button>
              <button
                type="button"
                disabled={!isUsbConnected || isExecuting}
                onClick={async () => {
                  await onRunCommands('Kunci Layar Otomatis Setelah 15 Detik', [
                    'settings put secure lock_screen_lock_after_timeout 15000',
                  ]);
                  onRefreshNavLockState();
                }}
                className="px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-700 bg-[#12161F] text-slate-200 hover:border-amber-400/70 transition-colors cursor-pointer disabled:opacity-45 whitespace-nowrap tabular-nums"
              >
                Auto-Lock 15 dtk
              </button>
            </div>
          </div>

          <div className="p-3.5 rounded-lg border border-slate-800 bg-[#0B0E15] space-y-3">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-slate-200 flex items-center gap-1.5">
                <Lock className="w-3.5 h-3.5 text-amber-400" />
                <span>Pesan Info Pemilik di Layar Kunci</span>
              </span>
              {navLockState?.ownerInfoText && (
                <span className="text-[11px] text-emerald-400 truncate max-w-[180px]">
                  Aktif: {navLockState.ownerInfoText}
                </span>
              )}
            </div>
            <div className="flex flex-col sm:flex-row gap-2">
              <input
                type="text"
                maxLength={80}
                value={ownerDraft}
                onChange={(e) => setOwnerDraft(e.target.value)}
                placeholder="Contoh: Milik Budi · Hubungi 0812-xxxx jika ditemukan"
                className="flex-1 px-3 py-2 text-xs bg-[#0D1018] border border-slate-800 rounded-lg text-slate-100 placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-amber-400"
              />
              <button
                type="button"
                disabled={!isUsbConnected || isExecuting}
                onClick={() => onSetLockOwnerInfo(ownerDraft)}
                className="px-3.5 py-2 text-xs font-semibold rounded-lg bg-amber-400 text-slate-950 hover:bg-amber-300 transition-colors disabled:opacity-45 cursor-pointer whitespace-nowrap"
              >
                Simpan Teks
              </button>
              <button
                type="button"
                disabled={!isUsbConnected || isExecuting}
                onClick={() => {
                  setOwnerDraft('');
                  onSetLockOwnerInfo('');
                }}
                className="px-3 py-2 text-xs font-medium rounded-lg border border-slate-700 bg-[#12161F] text-slate-300 hover:border-slate-500 transition-colors disabled:opacity-45 cursor-pointer whitespace-nowrap"
              >
                Hapus
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* 4. Shizuku Assistant & All-in-One Script Bundle */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* Shizuku Assistant & Auto-Bridge */}
        <div className="border border-slate-800 bg-[#0D1018] rounded-xl p-5 space-y-4">
          <div className="flex items-start justify-between gap-3 pb-3 border-b border-slate-800/80">
            <div>
              <div className="text-xs font-medium text-amber-300 flex items-center gap-1.5">
                <Zap className="w-3.5 h-3.5" />
                <span>Hak Akses ADB Lanjutan · Shizuku Auto-Bridge</span>
              </div>
              <h2 className="text-base font-semibold text-slate-100 flex items-center gap-2 mt-1">
                <ShieldCheck className="w-4 h-4 text-amber-400" />
                <span>Asisten Aktivasi &amp; Auto-Bridge Shizuku</span>
              </h2>
              <p className="text-xs text-slate-400 mt-1 leading-relaxed">
                Deteksi aplikasi Shizuku dan nyalakan daemon-nya otomatis saat kabel USB tersambung, sehingga aplikasi pendukung seperti Canta, Hail, atau App Ops langsung siap dipakai.
              </p>
            </div>
          </div>

          <label className="flex items-center justify-between gap-3 p-3 rounded-lg border border-slate-800 bg-[#0B0E15] cursor-pointer">
            <div className="space-y-0.5">
              <div className="text-xs font-semibold text-slate-100">
                Auto-Bridge Shizuku Saat USB Terhubung
              </div>
              <div className="text-[11px] text-slate-400">
                Otomatis jalankan <code className="font-mono text-amber-300">start.sh</code> jika Shizuku terdeteksi belum aktif saat HP terhubung via WebUSB.
              </div>
            </div>
            <input
              type="checkbox"
              checked={shizukuAutoBridge}
              onChange={(e) => {
                const next = e.target.checked;
                setShizukuAutoBridge(next);
                notifyQuickProcess(
                  'Shizuku Auto-Bridge',
                  'Menyimpan preferensi...',
                  next ? 'Mengaktifkan Auto-Bridge...' : 'Mematikan Auto-Bridge...',
                  next
                    ? 'Shizuku akan otomatis dinyalakan saat WebUSB terhubung.'
                    : 'Auto-Bridge Shizuku dinonaktifkan.'
                );
              }}
              className="w-4 h-4 accent-amber-400 shrink-0"
            />
          </label>

          {shizukuStatus && (
            <div className="grid grid-cols-2 gap-2.5 text-xs">
              <div className="p-3 rounded-lg border border-slate-800 bg-[#0B0E15]">
                <div className="text-[11px] text-slate-400">Aplikasi Shizuku</div>
                <div
                  className={`font-semibold mt-0.5 ${
                    shizukuStatus.installed ? 'text-emerald-400' : 'text-amber-300'
                  }`}
                >
                  {shizukuStatus.installed
                    ? `Terpasang (${shizukuStatus.versionName || 'OK'})`
                    : 'Belum Terpasang'}
                </div>
              </div>
              <div className="p-3 rounded-lg border border-slate-800 bg-[#0B0E15]">
                <div className="text-[11px] text-slate-400">Layanan Daemon</div>
                <div
                  className={`font-semibold mt-0.5 tabular-nums ${
                    shizukuStatus.running ? 'text-emerald-400' : 'text-slate-300'
                  }`}
                >
                  {shizukuStatus.running
                    ? `Berjalan (PID ${shizukuStatus.pid || '-'})`
                    : 'Belum Aktif'}
                </div>
              </div>
            </div>
          )}

          {userPackages && (
            <div className="p-3 rounded-lg border border-slate-800 bg-[#0B0E15] space-y-1.5">
              <div className="text-[11px] font-medium text-slate-400">
                Aplikasi Ekosistem Shizuku Terpasang ({detectedCompanions.length}):
              </div>
              {detectedCompanions.length === 0 ? (
                <div className="text-[11px] text-slate-500">
                  Belum terdeteksi Canta, Hail, App Ops, atau Dhizuku di profil user.
                </div>
              ) : (
                <div className="flex flex-wrap gap-1.5">
                  {detectedCompanions.map((comp) => (
                    <span
                      key={comp.id}
                      className="px-2 py-0.5 rounded bg-emerald-500/10 border border-emerald-500/30 text-[11px] text-emerald-300 font-medium"
                    >
                      {comp.label}
                    </span>
                  ))}
                </div>
              )}
            </div>
          )}

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={!isUsbConnected || isExecuting}
              onClick={() => onScanShizukuStatus()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg border border-slate-700 bg-[#0B0E15] text-slate-200 hover:border-amber-400/70 transition-colors disabled:opacity-45 cursor-pointer whitespace-nowrap"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Cek Status Shizuku</span>
            </button>
            <button
              type="button"
              disabled={!isUsbConnected || isExecuting}
              onClick={() => onStartShizuku()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg bg-amber-400 text-slate-950 hover:bg-amber-300 transition-colors disabled:opacity-45 cursor-pointer whitespace-nowrap"
            >
              <Play className="w-3.5 h-3.5" />
              <span>Aktifkan Shizuku</span>
            </button>
            <button
              type="button"
              onClick={() =>
                handleCopy(
                  'shizuku-cmd',
                  'adb shell sh /sdcard/Android/data/moe.shizuku.privileged.api/start.sh'
                )
              }
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-slate-700 bg-[#0B0E15] text-slate-200 hover:border-slate-500 transition-colors cursor-pointer whitespace-nowrap"
            >
              {copiedKey === 'shizuku-cmd' ? (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-400" />
                  <span>Tersalin</span>
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5" />
                  <span>Salin Perintah</span>
                </>
              )}
            </button>
          </div>
        </div>

        {/* All-in-One Script Pack */}
        <div className="border border-slate-800 bg-[#0D1018] rounded-xl p-5 space-y-4">
          <div className="pb-3 border-b border-slate-800/80">
            <div className="text-xs font-medium text-slate-400">
              Bundel Offline Portabel
            </div>
            <h2 className="text-base font-semibold text-slate-100 flex items-center gap-2 mt-1">
              <Terminal className="w-4 h-4 text-amber-400" />
              <span>Generator Skrip Pemeliharaan All-in-One</span>
            </h2>
            <p className="text-xs text-slate-400 mt-1 leading-relaxed">
              Gabungkan debloat, kunci 90Hz, skala animasi 0.5x, Private DNS, Mode Gelap, dan trim cache ke dalam satu berkas <code className="font-mono text-amber-300">.bat</code> / <code className="font-mono text-amber-300">.sh</code> siap pakai kapan saja.
            </p>
          </div>

          <div className="space-y-2 text-xs">
            <label className="flex items-center justify-between gap-2 p-2.5 rounded-lg border border-slate-800 bg-[#0B0E15] cursor-pointer">
              <span className="text-slate-200">
                Sertakan Daftar Debloat Terpilih ({selectedIds.length} paket)
              </span>
              <input
                type="checkbox"
                checked={bundleDebloat}
                onChange={(e) => setBundleDebloat(e.target.checked)}
                className="accent-amber-400"
              />
            </label>

            {bundleDebloat && (
              <div className="flex items-center gap-2 px-1">
                <span className="text-slate-400">Mode Debloat:</span>
                <button
                  type="button"
                  onClick={() => setBundleDebloatMode('uninstall')}
                  className={`px-2.5 py-1 rounded text-[11px] font-semibold cursor-pointer ${
                    bundleDebloatMode === 'uninstall'
                      ? 'bg-amber-400 text-slate-950'
                      : 'bg-[#0B0E15] text-slate-300 border border-slate-800'
                  }`}
                >
                  Uninstall User 0
                </button>
                <button
                  type="button"
                  onClick={() => setBundleDebloatMode('disable')}
                  className={`px-2.5 py-1 rounded text-[11px] font-semibold cursor-pointer ${
                    bundleDebloatMode === 'disable'
                      ? 'bg-amber-400 text-slate-950'
                      : 'bg-[#0B0E15] text-slate-300 border border-slate-800'
                  }`}
                >
                  Disable
                </button>
              </div>
            )}

            <label className="flex items-center justify-between gap-2 p-2.5 rounded-lg border border-slate-800 bg-[#0B0E15] cursor-pointer">
              <span className="text-slate-200">
                Kunci 90Hz + Animasi 0.5x + Matikan Memory Extension
              </span>
              <input
                type="checkbox"
                checked={bundleDisplayAnim}
                onChange={(e) => setBundleDisplayAnim(e.target.checked)}
                className="accent-amber-400"
              />
            </label>

            <div className="p-2.5 rounded-lg border border-slate-800 bg-[#0B0E15] space-y-2">
              <label className="flex items-center justify-between gap-2 cursor-pointer">
                <span className="text-slate-200">
                  Pasang Private DNS Pemblokir Iklan
                </span>
                <input
                  type="checkbox"
                  checked={bundleDns}
                  onChange={(e) => setBundleDns(e.target.checked)}
                  className="accent-amber-400"
                />
              </label>
              {bundleDns && (
                <input
                  type="text"
                  value={bundleDnsHost}
                  onChange={(e) => setBundleDnsHost(e.target.value)}
                  placeholder="dns.adguard-dns.com"
                  className="w-full px-2.5 py-1.5 text-xs font-mono bg-[#0D1018] border border-slate-800 rounded text-slate-100 focus:outline-none focus:ring-2 focus:ring-amber-400"
                />
              )}
            </div>

            <label className="flex items-center justify-between gap-2 p-2.5 rounded-lg border border-slate-800 bg-[#0B0E15] cursor-pointer">
              <span className="text-slate-200">
                Mode Gelap AMOLED + Deep Doze Step
              </span>
              <input
                type="checkbox"
                checked={bundleDarkDoze}
                onChange={(e) => setBundleDarkDoze(e.target.checked)}
                className="accent-amber-400"
              />
            </label>

            <label className="flex items-center justify-between gap-2 p-2.5 rounded-lg border border-slate-800 bg-[#0B0E15] cursor-pointer">
              <span className="text-slate-200">
                Sapu Cache Global &amp; UFS 2.2 Fstrim
              </span>
              <input
                type="checkbox"
                checked={bundleTrim}
                onChange={(e) => setBundleTrim(e.target.checked)}
                className="accent-amber-400"
              />
            </label>
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => handleDownloadBundle('bat')}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg bg-amber-400 text-slate-950 hover:bg-amber-300 transition-colors cursor-pointer whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Unduh Bundel Windows (.BAT)</span>
            </button>
            <button
              type="button"
              onClick={() => handleDownloadBundle('sh')}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg border border-slate-700 bg-[#0B0E15] text-slate-200 hover:border-slate-500 transition-colors cursor-pointer whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Unduh Bundel macOS/Linux (.SH)</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
