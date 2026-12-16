import React, { useEffect, useState } from 'react';
import {
  Activity,
  AppWindow,
  Bookmark,
  Check,
  Compass,
  Copy,
  Download,
  KeyRound,
  Play,
  RefreshCw,
  Sliders,
  Trash2,
  Usb,
  Users,
  Wifi,
  Wrench,
} from 'lucide-react';
import { HIDDEN_MIUI_MENUS, SYSTEM_FIX_ACTIONS } from '../data/pocoPackages';
import { downloadTextFile } from '../utils/scriptGenerator';
import { isValidDnsHostname, isValidPackageId } from '../utils/security';
import { DefaultRoleInfo, DeviceUserProfile } from '../utils/webAdb';
import { useProcessNotification } from './ProcessNotificationContext';

const WIRELESS_PAIR_TARGETS_KEY = 'poco_wireless_pair_targets_v1';

interface SavedWirelessTarget {
  id: string;
  label: string;
  ip: string;
  connectPort: number;
  updatedAt: number;
}

function loadSavedWirelessTargets(): SavedWirelessTarget[] {
  try {
    const raw = localStorage.getItem(WIRELESS_PAIR_TARGETS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (item): item is SavedWirelessTarget =>
          Boolean(item) &&
          typeof item.ip === 'string' &&
          typeof item.connectPort === 'number'
      )
      .slice(0, 8);
  } catch {
    return [];
  }
}

interface SystemFixerAndHiddenPanelProps {
  isUsbConnected: boolean;
  isExecuting: boolean;
  wirelessAdbInfo: {
    port: number;
    wifiIp: string | null;
    message: string;
  } | null;
  pingOutput: string | null;
  deviceUsers: DeviceUserProfile[] | null;
  defaultRoles: DefaultRoleInfo[] | null;
  userPackages: Set<string> | null;
  onConnectUsb: () => void;
  onRunCommands: (title: string, commands: string[]) => Promise<void> | void;
  onEnableWirelessAdb: (port: number) => Promise<void> | void;
  onRunPingTest: (host: string) => Promise<void> | void;
  onScanDeviceUsers: () => Promise<void> | void;
  onRemoveDualAppUserOrPackage: (
    userId: number,
    packageId?: string
  ) => Promise<void> | void;
  onScanDefaultRoles: () => Promise<void> | void;
  onSetDefaultRole: (role: string, packageId: string) => Promise<void> | void;
}

export const SystemFixerAndHiddenPanel: React.FC<
  SystemFixerAndHiddenPanelProps
> = ({
  isUsbConnected,
  isExecuting,
  wirelessAdbInfo,
  pingOutput,
  deviceUsers,
  defaultRoles,
  userPackages,
  onConnectUsb,
  onRunCommands,
  onEnableWirelessAdb,
  onRunPingTest,
  onScanDeviceUsers,
  onRemoveDualAppUserOrPackage,
  onScanDefaultRoles,
  onSetDefaultRole,
}) => {
  const { confirmAction, notifyQuickProcess } = useProcessNotification();
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [tcpipPort, setTcpipPort] = useState(5555);
  const [pingHost, setPingHost] = useState('dns.google');
  const [roleInputs, setRoleInputs] = useState<Record<string, string>>({});

  // Android 11+ Wireless ADB Pairing state
  const [pairIp, setPairIp] = useState('192.168.1.100');
  const [pairPort, setPairPort] = useState('37829');
  const [pairCode, setPairCode] = useState('');
  const [connectPort, setConnectPort] = useState('41235');
  const [pairLabel, setPairLabel] = useState('HP Utama');
  const [savedTargets, setSavedTargets] = useState<SavedWirelessTarget[]>(() =>
    loadSavedWirelessTargets()
  );

  useEffect(() => {
    if (wirelessAdbInfo?.wifiIp) {
      setPairIp(wirelessAdbInfo.wifiIp);
    }
  }, [wirelessAdbInfo?.wifiIp]);

  const cleanPairIp = pairIp.trim();
  const cleanPairPort = Number(pairPort.trim());
  const cleanConnectPort = Number(connectPort.trim());
  const cleanPairCode = pairCode.replace(/\D/g, '').slice(0, 6);

  const isIpValid = /^(\d{1,3}\.){3}\d{1,3}$/.test(cleanPairIp) &&
    cleanPairIp.split('.').every((n) => Number(n) >= 0 && Number(n) <= 255);
  const isPairPortValid =
    Number.isInteger(cleanPairPort) && cleanPairPort >= 1024 && cleanPairPort <= 65535;
  const isConnectPortValid =
    Number.isInteger(cleanConnectPort) &&
    cleanConnectPort >= 1024 &&
    cleanConnectPort <= 65535;
  const isPairCodeValid = /^\d{6}$/.test(cleanPairCode);

  const pairCommandText =
    isIpValid && isPairPortValid && isPairCodeValid
      ? `adb pair ${cleanPairIp}:${cleanPairPort} ${cleanPairCode}`
      : `adb pair ${cleanPairIp || '<IP_HP>'}:${pairPort || '<PORT_PAIRING>'} ${cleanPairCode || '<KODE_6_DIGIT>'}`;

  const connectCommandText =
    isIpValid && isConnectPortValid
      ? `adb connect ${cleanPairIp}:${cleanConnectPort}`
      : `adb connect ${cleanPairIp || '<IP_HP>'}:${connectPort || '<PORT_CONNECT>'}`;

  const fullPairAndConnectCmd = `${pairCommandText} && ${connectCommandText}`;

  const handleSaveTarget = () => {
    if (!isIpValid || !isConnectPortValid) return;
    const next: SavedWirelessTarget[] = [
      {
        id: `${cleanPairIp}:${cleanConnectPort}`,
        label: pairLabel.trim().slice(0, 40) || 'Perangkat Wi-Fi',
        ip: cleanPairIp,
        connectPort: cleanConnectPort,
        updatedAt: Date.now(),
      },
      ...savedTargets.filter((t) => t.id !== `${cleanPairIp}:${cleanConnectPort}`),
    ].slice(0, 8);
    setSavedTargets(next);
    try {
      localStorage.setItem(WIRELESS_PAIR_TARGETS_KEY, JSON.stringify(next));
    } catch {
      // Ignore storage failure
    }
    notifyQuickProcess(
      'Simpan Target Wireless ADB',
      'Menyimpan alamat IP & Port perangkat...',
      'Menyimpan ke profil browser...',
      `Target ${cleanPairIp}:${cleanConnectPort} disimpan.`
    );
  };

  const handleDeleteTarget = (id: string) => {
    const next = savedTargets.filter((t) => t.id !== id);
    setSavedTargets(next);
    try {
      localStorage.setItem(WIRELESS_PAIR_TARGETS_KEY, JSON.stringify(next));
    } catch {
      // Ignore storage failure
    }
  };

  const handleDownloadAutoPairScript = async (os: 'bat' | 'sh') => {
    const filename = `wireless-adb-pair.${os}`;
    const confirmed = await confirmAction({
      title: `Unduh Skrip Auto-Pair Wireless ADB (.${os.toUpperCase()})?`,
      message:
        'Skrip ini akan otomatis menjalankan pairing kode 6 digit Android 11+ lalu menyambungkan ADB via Wi-Fi tanpa kabel USB.',
      details: `${pairCommandText}\n${connectCommandText}`,
      confirmLabel: 'Unduh Skrip',
    });
    if (!confirmed) return;

    const content =
      os === 'bat'
        ? `@echo off\necho === Wireless ADB Pairing (Android 11+) ===\n${pairCommandText}\nif %errorlevel% neq 0 (\n  echo Pairing gagal. Pastikan kode 6 digit & port pairing masih aktif di layar HP.\n  pause\n  exit /b 1\n)\necho Menyambungkan ke ${cleanPairIp}:${cleanConnectPort}...\n${connectCommandText}\nadb devices\npause\n`
        : `#!/usr/bin/env bash\nset -e\necho "=== Wireless ADB Pairing (Android 11+) ==="\n${pairCommandText}\necho "Menyambungkan ke ${cleanPairIp}:${cleanConnectPort}..."\n${connectCommandText}\nadb devices\n`;
    downloadTextFile(filename, content);
    notifyQuickProcess(
      `Unduh ${filename}`,
      'Menyusun skrip pairing nirkabel...',
      `Menulis ${filename}...`,
      `${filename} siap dijalankan di terminal PC.`
    );
  };

  const isPingHostValid =
    isValidDnsHostname(pingHost) || /^\d{1,3}(\.\d{1,3}){3}$/.test(pingHost.trim());

  const handleCopy = async (key: string, text: string) => {
    const confirmed = await confirmAction({
      title: 'Salin Perintah ADB?',
      message: 'Perintah berikut akan disalin ke clipboard komputer Anda.',
      details: text,
      confirmLabel: 'Salin Perintah',
    });
    if (!confirmed) return;
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(null), 1600);
      notifyQuickProcess(
        'Salin Perintah ADB',
        'Menyiapkan perintah...',
        'Menyalin ke clipboard...',
        'Perintah berhasil disalin.'
      );
    } catch {
      // Ignore clipboard failure
    }
  };

  return (
    <div className="pt-5 space-y-5">
      {!isUsbConnected && (
        <div className="p-4 rounded-xl border border-dashed border-slate-700 bg-[#0D1018] flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div className="space-y-1">
            <h2 className="text-sm font-semibold text-slate-100">
              Hubungkan USB untuk Menjalankan Langsung di HP
            </h2>
            <p className="text-xs text-slate-400 max-w-xl leading-relaxed">
              Anda tetap dapat melakukan pairing Wireless ADB Android 11+ atau menyalin perintah ADB untuk perbaikan sistem, atau hubungkan USB untuk menjalankannya langsung dalam 1 klik.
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

      {/* 1. Android 11+ Wireless ADB Pairing & Wi-Fi TCP/IP Studio */}
      <div className="border border-slate-800 bg-[#0D1018] rounded-xl p-5 space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-start lg:justify-between gap-3 pb-3 border-b border-slate-800/80">
          <div>
            <div className="flex items-center gap-2 text-xs font-medium text-sky-400">
              <KeyRound className="w-3.5 h-3.5" />
              <span>Android 11+ Wireless Debugging (Tanpa Kabel USB)</span>
            </div>
            <h2 className="text-sm sm:text-base font-semibold text-slate-100 flex items-center gap-2 mt-1">
              <Wifi className="w-4 h-4 text-sky-400" />
              <span>Wireless ADB Pairing (Kode 6 Digit &amp; IP:Port)</span>
            </h2>
            <p className="text-xs text-slate-400 mt-1 max-w-2xl leading-relaxed">
              Di HP Anda, buka <span className="text-slate-200 font-medium">Setelan &rsaquo; Opsi Pengembang &rsaquo; Wireless debugging &rsaquo; Pair device with pairing code</span>. Masukkan IP, Port Pairing, dan kode 6 digit di bawah untuk menyambungkan PC tanpa kabel USB (browser memakai CLI lokal karena WebUSB browser hanya mendukung kabel fisik).
            </p>
          </div>

          {isUsbConnected && (
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                disabled={isExecuting}
                onClick={() =>
                  onRunCommands('Aktifkan Wireless Debugging (Android 11+)', [
                    'settings put global adb_wifi_enabled 1',
                    'am start -a android.settings.APPLICATION_DEVELOPMENT_SETTINGS',
                  ])
                }
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg bg-sky-400 text-slate-950 hover:bg-sky-300 transition-colors disabled:opacity-50 cursor-pointer whitespace-nowrap"
              >
                <Wifi className="w-3.5 h-3.5" />
                <span>Nyalakan Wireless Debugging di HP</span>
              </button>
            </div>
          )}
        </div>

        {/* 6-Digit Pairing Inputs */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          <div className="space-y-1">
            <label className="text-[11px] font-medium text-slate-400 block">
              IP Wi-Fi HP
            </label>
            <input
              type="text"
              value={pairIp}
              onChange={(e) => setPairIp(e.target.value)}
              placeholder="192.168.1.45"
              className="w-full px-3 py-2 text-xs font-mono bg-[#0B0E15] border border-slate-800 rounded-lg text-slate-100 focus:outline-none focus:ring-2 focus:ring-sky-400"
            />
          </div>

          <div className="space-y-1">
            <label className="text-[11px] font-medium text-slate-400 block">
              Port Pairing (Sementara)
            </label>
            <input
              type="number"
              min={1024}
              max={65535}
              value={pairPort}
              onChange={(e) => setPairPort(e.target.value)}
              placeholder="37829"
              className="w-full px-3 py-2 text-xs font-mono tabular-nums bg-[#0B0E15] border border-slate-800 rounded-lg text-slate-100 focus:outline-none focus:ring-2 focus:ring-sky-400"
            />
          </div>

          <div className="space-y-1">
            <label className="text-[11px] font-medium text-amber-300 block">
              Kode Pairing 6 Digit
            </label>
            <input
              type="text"
              inputMode="numeric"
              maxLength={6}
              value={cleanPairCode}
              onChange={(e) => setPairCode(e.target.value)}
              placeholder="482910"
              className="w-full px-3 py-2 text-xs font-mono tracking-[0.22em] tabular-nums bg-[#0B0E15] border border-amber-400/45 rounded-lg text-amber-300 font-bold focus:outline-none focus:ring-2 focus:ring-amber-400"
            />
          </div>

          <div className="space-y-1">
            <label className="text-[11px] font-medium text-slate-400 block">
              Port Connect Utama
            </label>
            <input
              type="number"
              min={1024}
              max={65535}
              value={connectPort}
              onChange={(e) => setConnectPort(e.target.value)}
              placeholder="41235"
              className="w-full px-3 py-2 text-xs font-mono tabular-nums bg-[#0B0E15] border border-slate-800 rounded-lg text-slate-100 focus:outline-none focus:ring-2 focus:ring-sky-400"
            />
          </div>

          <div className="space-y-1">
            <label className="text-[11px] font-medium text-slate-400 block">
              Label Perangkat
            </label>
            <div className="flex gap-1.5">
              <input
                type="text"
                maxLength={40}
                value={pairLabel}
                onChange={(e) => setPairLabel(e.target.value)}
                placeholder="POCO M4 Pro"
                className="w-full min-w-0 px-2.5 py-2 text-xs bg-[#0B0E15] border border-slate-800 rounded-lg text-slate-100 focus:outline-none focus:ring-2 focus:ring-sky-400"
              />
              <button
                type="button"
                disabled={!isIpValid || !isConnectPortValid}
                onClick={handleSaveTarget}
                title="Simpan IP & Port Connect untuk sesi berikutnya"
                className="px-2.5 py-2 rounded-lg border border-slate-700 bg-[#0B0E15] text-amber-300 hover:border-amber-400/70 disabled:opacity-40 cursor-pointer shrink-0"
              >
                <Bookmark className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>

        {/* Live 6-digit visual pin strip */}
        <div className="flex flex-wrap items-center justify-between gap-3 p-3.5 rounded-xl bg-[#0B0E15] border border-slate-800">
          <div className="flex items-center gap-2">
            <span className="text-[11px] text-slate-400 mr-1">PIN Pairing:</span>
            {[0, 1, 2, 3, 4, 5].map((idx) => (
              <span
                key={idx}
                className={`w-7 h-8 rounded-md border flex items-center justify-center font-mono text-sm font-bold tabular-nums ${
                  cleanPairCode[idx]
                    ? 'border-amber-400/60 bg-amber-400/10 text-amber-300'
                    : 'border-slate-800 bg-[#07090D] text-slate-600'
                }`}
              >
                {cleanPairCode[idx] || '•'}
              </span>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={!isIpValid || !isPairPortValid || !isPairCodeValid}
              onClick={() => handleCopy('pair-all', fullPairAndConnectCmd)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg bg-amber-400 text-slate-950 hover:bg-amber-300 transition-colors disabled:opacity-45 cursor-pointer whitespace-nowrap"
            >
              {copiedKey === 'pair-all' ? (
                <>
                  <Check className="w-3.5 h-3.5" />
                  <span>Tersalin</span>
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5" />
                  <span>Salin Pair &amp; Connect</span>
                </>
              )}
            </button>

            <button
              type="button"
              disabled={!isIpValid || !isPairPortValid || !isPairCodeValid || !isConnectPortValid}
              onClick={() => void handleDownloadAutoPairScript('bat')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-700 bg-[#0D1018] text-slate-200 hover:border-slate-500 disabled:opacity-45 cursor-pointer whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Auto-Pair .BAT</span>
            </button>

            <button
              type="button"
              disabled={!isIpValid || !isPairPortValid || !isPairCodeValid || !isConnectPortValid}
              onClick={() => void handleDownloadAutoPairScript('sh')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-700 bg-[#0D1018] text-slate-200 hover:border-slate-500 disabled:opacity-45 cursor-pointer whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Auto-Pair .SH</span>
            </button>
          </div>
        </div>

        <pre className="p-3 rounded-lg bg-[#07090D] border border-slate-800 text-[11px] font-mono text-sky-300 overflow-x-auto">
          {`# 1. Pairing perangkat (sekali per PC)\n${pairCommandText}\n\n# 2. Sambungkan sesi Wireless ADB\n${connectCommandText}`}
        </pre>

        {savedTargets.length > 0 && (
          <div className="space-y-2">
            <div className="text-[11px] font-medium text-slate-400">
              Target Wireless Tersimpan ({savedTargets.length}) — klik untuk isi cepat:
            </div>
            <div className="flex flex-wrap gap-2">
              {savedTargets.map((target) => (
                <div
                  key={target.id}
                  className="inline-flex items-center gap-1.5 pl-2.5 pr-1.5 py-1 rounded-lg border border-slate-800 bg-[#0B0E15] text-xs"
                >
                  <button
                    type="button"
                    onClick={() => {
                      setPairIp(target.ip);
                      setConnectPort(String(target.connectPort));
                      setPairLabel(target.label);
                    }}
                    className="text-slate-200 hover:text-amber-300 font-mono cursor-pointer"
                  >
                    <span className="font-sans font-semibold text-amber-300 mr-1.5">
                      {target.label}
                    </span>
                    {target.ip}:{target.connectPort}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDeleteTarget(target.id)}
                    className="p-0.5 text-slate-500 hover:text-rose-400 cursor-pointer"
                    aria-label="Hapus target"
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Legacy USB-to-TCP/IP helper */}
        <div className="pt-4 border-t border-slate-800/80 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
          <div>
            <div className="text-xs font-semibold text-slate-200">
              Alternatif Klasik via USB (<code className="font-mono text-sky-300">adb tcpip</code>)
            </div>
            <p className="text-[11px] text-slate-400 mt-0.5 max-w-2xl">
              Jika HP sedang terhubung USB, aktifkan port TCP/IP 5555 lalu cabut kabel dan sambungkan via Wi-Fi tanpa perlu pairing kode 6 digit.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <label className="inline-flex items-center gap-1.5 text-xs text-slate-300">
              <span>Port:</span>
              <input
                type="number"
                min={1024}
                max={65535}
                value={tcpipPort}
                onChange={(e) => setTcpipPort(Number(e.target.value) || 5555)}
                className="w-20 px-2.5 py-1.5 text-xs font-mono bg-[#0B0E15] border border-slate-800 rounded-lg text-slate-100 focus:outline-none focus:ring-2 focus:ring-amber-400"
              />
            </label>
            {isUsbConnected ? (
              <button
                type="button"
                disabled={isExecuting}
                onClick={() => onEnableWirelessAdb(tcpipPort)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg bg-slate-100 text-slate-950 hover:bg-white transition-colors cursor-pointer disabled:opacity-50 whitespace-nowrap"
              >
                <Wifi className="w-3.5 h-3.5" />
                <span>Aktifkan TCP/IP ({tcpipPort})</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => handleCopy('tcpip-cli', `adb tcpip ${tcpipPort}`)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg border border-slate-700 bg-[#0B0E15] text-slate-200 hover:border-slate-500 transition-colors cursor-pointer whitespace-nowrap"
              >
                {copiedKey === 'tcpip-cli' ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-emerald-400" />
                    <span>Tersalin</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" />
                    <span>Salin Perintah TCP/IP</span>
                  </>
                )}
              </button>
            )}
          </div>
        </div>

        {wirelessAdbInfo && (
          <div className="p-4 rounded-xl bg-emerald-500/10 border border-emerald-500/35 space-y-2.5">
            <div className="text-xs font-semibold text-emerald-300">
              {wirelessAdbInfo.message}
            </div>
            <p className="text-xs text-slate-300 leading-relaxed">
              Sekarang Anda dapat mencabut kabel USB lalu jalankan perintah berikut di terminal komputer (pastikan HP &amp; PC berada di Wi-Fi yang sama):
            </p>
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 p-2.5 rounded-lg bg-[#07090D] border border-slate-800">
              <code className="text-xs font-mono text-amber-300">
                adb connect {wirelessAdbInfo.wifiIp || '<IP_HP_ANDA>'}:
                {wirelessAdbInfo.port}
              </code>
              <button
                type="button"
                onClick={() =>
                  handleCopy(
                    'adb-connect-ip',
                    `adb connect ${wirelessAdbInfo.wifiIp || '<IP_HP_ANDA>'}:${wirelessAdbInfo.port}`
                  )
                }
                className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold rounded bg-slate-100 text-slate-950 hover:bg-white cursor-pointer self-start sm:self-auto"
              >
                <Copy className="w-3 h-3" />
                <span>Salin Perintah Connect</span>
              </button>
            </div>
          </div>
        )}
      </div>

      {/* 2. Hidden MIUI & Android Settings Launcher */}
      <div className="border border-slate-800 bg-[#0D1018] rounded-xl p-5 space-y-4">
        <div className="pb-3 border-b border-slate-800/80">
          <div className="flex items-center gap-2 text-sm font-semibold text-slate-100">
            <Compass className="w-4 h-4 text-amber-400" />
            <span>Peluncur Menu Tersembunyi MIUI &amp; Android</span>
          </div>
          <p className="text-xs text-slate-400 mt-1 max-w-3xl">
            Buka langsung menu pengaturan penting yang tersembunyi di MIUI/HyperOS—seperti kunci sinyal 4G/LTE Only atau penghemat baterai per-aplikasi—cukup 1 klik dari PC.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {HIDDEN_MIUI_MENUS.map((menu) => (
            <div
              key={menu.id}
              className="p-4 rounded-xl border border-slate-800 bg-[#0B0E15] flex flex-col justify-between gap-3"
            >
              <div className="space-y-1">
                <div className="text-[11px] font-medium text-amber-300">
                  {menu.category}
                </div>
                <h3 className="text-xs sm:text-sm font-semibold text-slate-100">
                  {menu.title}
                </h3>
                <p className="text-[11px] text-slate-400 leading-relaxed">
                  {menu.description}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-800/70">
                {isUsbConnected && (
                  <button
                    type="button"
                    disabled={isExecuting}
                    onClick={() =>
                      onRunCommands(`Buka Menu: ${menu.title}`, [menu.command])
                    }
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg bg-amber-400 text-slate-950 hover:bg-amber-300 transition-colors cursor-pointer disabled:opacity-50"
                  >
                    <Play className="w-3.5 h-3.5" />
                    <span>Buka di Layar HP</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() =>
                    handleCopy(`hidden-${menu.id}`, `adb shell "${menu.command}"`)
                  }
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg bg-slate-100 text-slate-950 hover:bg-white transition-colors cursor-pointer"
                >
                  {copiedKey === `hidden-${menu.id}` ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-emerald-700" />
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
          ))}
        </div>
      </div>

      {/* 3. System & Play Store Quick Fixer + Ping Diagnostic */}
      <div className="border border-slate-800 bg-[#0D1018] rounded-xl p-5 space-y-5">
        <div className="pb-3 border-b border-slate-800/80">
          <div className="flex items-center gap-2 text-sm font-semibold text-slate-100">
            <Wrench className="w-4 h-4 text-emerald-400" />
            <span>Perbaikan Cepat Sistem, Play Store &amp; Galeri</span>
          </div>
          <p className="text-xs text-slate-400 mt-1 max-w-3xl">
            Atasi unduhan Play Store macet, foto/video baru belum muncul di Galeri, error SSL jam HP, hingga pemulihan darurat layanan inti MIUI tanpa root.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {SYSTEM_FIX_ACTIONS.map((fix) => (
            <div
              key={fix.id}
              className="p-4 rounded-xl border border-slate-800 bg-[#0B0E15] flex flex-col justify-between gap-3"
            >
              <div className="space-y-1">
                <div className="text-[11px] font-medium text-emerald-400">
                  {fix.impact}
                </div>
                <h3 className="text-xs sm:text-sm font-semibold text-slate-100">
                  {fix.title}
                </h3>
                <p className="text-[11px] text-slate-400 leading-relaxed">
                  {fix.description}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-800/70">
                {isUsbConnected && (
                  <button
                    type="button"
                    disabled={isExecuting}
                    onClick={() => onRunCommands(fix.title, fix.commands)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg bg-emerald-400 text-slate-950 hover:bg-emerald-300 transition-colors cursor-pointer disabled:opacity-50"
                  >
                    <Sliders className="w-3.5 h-3.5" />
                    <span>Jalankan Perbaikan</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() =>
                    handleCopy(
                      `fix-${fix.id}`,
                      fix.commands.map((c) => `adb shell ${c}`).join('\n')
                    )
                  }
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg bg-slate-100 text-slate-950 hover:bg-white transition-colors cursor-pointer"
                >
                  {copiedKey === `fix-${fix.id}` ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-emerald-700" />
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
          ))}
        </div>

        {/* Ping & DNS Connectivity Test */}
        <div className="p-4 rounded-xl border border-slate-800 bg-[#0B0E15] space-y-3">
          <div className="flex items-center gap-2 text-xs font-semibold text-slate-100">
            <Activity className="w-4 h-4 text-sky-400" />
            <span>Tes Latensi Ping &amp; Resolusi Jaringan Langsung dari HP</span>
          </div>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (isUsbConnected && isPingHostValid && !isExecuting) {
                onRunPingTest(pingHost.trim());
              }
            }}
            className="flex flex-col sm:flex-row gap-2"
          >
            <input
              type="text"
              value={pingHost}
              onChange={(e) => setPingHost(e.target.value)}
              placeholder="Hostname atau IP (contoh: dns.google atau 1.1.1.1)"
              className="flex-1 px-3 py-2 text-xs font-mono bg-[#07090D] border border-slate-800 rounded-lg text-slate-100 placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-amber-400"
            />
            <button
              type="submit"
              disabled={!isUsbConnected || !isPingHostValid || isExecuting}
              className="inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg bg-sky-400 text-slate-950 hover:bg-sky-300 transition-colors disabled:opacity-45 cursor-pointer whitespace-nowrap"
            >
              <Play className="w-3.5 h-3.5" />
              <span>Tes Ping dari HP</span>
            </button>
          </form>
          <div className="flex flex-wrap gap-1.5">
            {['dns.google', '1.1.1.1', 'dns.adguard-dns.com'].map((host) => (
              <button
                key={host}
                type="button"
                onClick={() => setPingHost(host)}
                className="px-2.5 py-1 text-[11px] font-mono rounded border border-slate-800 bg-[#12161F] text-slate-300 hover:border-amber-400/60 cursor-pointer"
              >
                {host}
              </button>
            ))}
          </div>
          {!isPingHostValid && pingHost.trim() && (
            <p className="text-[11px] text-red-400">
              Format hostname atau alamat IP tidak valid.
            </p>
          )}
          {pingOutput && (
            <pre className="p-3 rounded-lg bg-[#07090D] border border-slate-800 text-[11px] font-mono text-emerald-300 overflow-x-auto whitespace-pre-wrap">
              {pingOutput}
            </pre>
          )}
        </div>
      </div>

      {/* 4. Dual Apps / Multi-User Cleaner (--user 999) */}
      <div className="border border-slate-800 bg-[#0D1018] rounded-xl p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-3 border-b border-slate-800/80">
          <div>
            <div className="flex items-center gap-2 text-sm font-semibold text-slate-100">
              <Users className="w-4 h-4 text-amber-400" />
              <span>
                Pembersih Sisa Dual Apps &amp; Multi-User Tersembunyi (--user 999)
              </span>
            </div>
            <p className="text-xs text-slate-400 mt-1 max-w-2xl">
              MIUI/HyperOS membuat profil terpisah <code className="font-mono text-amber-300">user 999</code> (XSpace) untuk Dual Apps yang kerap tetap aktif memakan RAM meski aplikasi gandanya sudah dihapus.
            </p>
          </div>
          <button
            type="button"
            disabled={!isUsbConnected || isExecuting}
            onClick={() => onScanDeviceUsers()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg bg-amber-400 text-slate-950 hover:bg-amber-300 transition-colors disabled:opacity-45 cursor-pointer whitespace-nowrap self-start sm:self-auto"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Pindai Profil User</span>
          </button>
        </div>

        {!isUsbConnected ? (
          <p className="text-xs text-slate-400">
            Hubungkan USB untuk memeriksa daftar profil user dan sisa paket Dual Apps di perangkat.
          </p>
        ) : deviceUsers === null ? (
          <p className="text-xs text-slate-400">
            Klik &ldquo;Pindai Profil User&rdquo; untuk mendeteksi profil Dual Apps (999), Work Profile, atau Tamu yang aktif.
          </p>
        ) : (
          <div className="space-y-3">
            {deviceUsers.map((usr) => (
              <div
                key={usr.userId}
                className="p-4 rounded-xl border border-slate-800 bg-[#0B0E15] space-y-2.5"
              >
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                  <div>
                    <div className="flex flex-wrap items-center gap-x-2 text-xs">
                      <span className="font-semibold text-slate-100">
                        User {usr.userId} ({usr.name})
                      </span>
                      <span aria-hidden="true" className="text-slate-600">·</span>
                      <span
                        className={
                          usr.userId === 0
                            ? 'text-emerald-400 font-medium'
                            : usr.isDualAppProfile
                            ? 'text-amber-300 font-medium'
                            : 'text-sky-400 font-medium'
                        }
                      >
                        {usr.userId === 0
                          ? 'Profil Utama (Dilindungi)'
                          : usr.isDualAppProfile
                          ? 'Profil Dual Apps / XSpace'
                          : 'Profil Sekunder'}
                      </span>
                    </div>
                    {usr.userId !== 0 && (
                      <p className="text-[11px] text-slate-400 mt-0.5 tabular-nums">
                        {usr.packages.length} aplikasi pengguna terdeteksi di profil ini
                      </p>
                    )}
                  </div>

                  {usr.userId !== 0 && (
                    <button
                      type="button"
                      disabled={isExecuting}
                      onClick={() => onRemoveDualAppUserOrPackage(usr.userId)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg border border-red-500/40 bg-red-500/10 text-red-300 hover:bg-red-500/20 disabled:opacity-45 cursor-pointer self-start sm:self-auto"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Hapus Profil User {usr.userId}</span>
                    </button>
                  )}
                </div>

                {usr.userId !== 0 && usr.packages.length > 0 && (
                  <div className="divide-y divide-slate-800/70 rounded-lg border border-slate-800 bg-[#07090D] px-3 max-h-48 overflow-y-auto">
                    {usr.packages.map((pkg) => (
                      <div
                        key={`${usr.userId}-${pkg}`}
                        className="py-2 flex items-center justify-between gap-2 text-xs"
                      >
                        <span className="font-mono text-slate-200 truncate">
                          {pkg}
                        </span>
                        <button
                          type="button"
                          disabled={isExecuting}
                          onClick={() =>
                            onRemoveDualAppUserOrPackage(usr.userId, pkg)
                          }
                          className="px-2.5 py-1 text-[11px] font-semibold rounded border border-red-500/40 bg-red-500/10 text-red-300 hover:bg-red-500/20 disabled:opacity-45 cursor-pointer shrink-0"
                        >
                          Hapus dari User {usr.userId}
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* 5. Default Apps & Role Manager */}
      <div className="border border-slate-800 bg-[#0D1018] rounded-xl p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-3 border-b border-slate-800/80">
          <div>
            <div className="flex items-center gap-2 text-sm font-semibold text-slate-100">
              <AppWindow className="w-4 h-4 text-sky-400" />
              <span>Manajer Aplikasi Default (Role &amp; Default Handler)</span>
            </div>
            <p className="text-xs text-slate-400 mt-1 max-w-2xl">
              Periksa dan alihkan aplikasi utama untuk Browser, Launcher, Telepon, SMS, dan Asisten langsung lewat ADB setelah menghapus aplikasi bawaan Xiaomi.
            </p>
          </div>
          <button
            type="button"
            disabled={!isUsbConnected || isExecuting}
            onClick={() => onScanDefaultRoles()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg bg-sky-400 text-slate-950 hover:bg-sky-300 transition-colors disabled:opacity-45 cursor-pointer whitespace-nowrap self-start sm:self-auto"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Periksa Aplikasi Default</span>
          </button>
        </div>

        {!isUsbConnected ? (
          <p className="text-xs text-slate-400">
            Hubungkan USB untuk membaca dan mengubah penetapan aplikasi default perangkat.
          </p>
        ) : defaultRoles === null ? (
          <p className="text-xs text-slate-400">
            Klik &ldquo;Periksa Aplikasi Default&rdquo; untuk membaca pemegang role aktif di perangkat Android Anda.
          </p>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {defaultRoles.map((item) => {
              const targetVal = roleInputs[item.role] ?? '';
              const validTarget = isValidPackageId(targetVal);
              const quickChoices: Array<{ label: string; pkg: string }> =
                item.role === 'android.app.role.BROWSER'
                  ? [
                      { label: 'Chrome', pkg: 'com.android.chrome' },
                      { label: 'Firefox', pkg: 'org.mozilla.firefox' },
                      { label: 'Brave', pkg: 'com.brave.browser' },
                    ]
                  : item.role === 'android.app.role.HOME'
                  ? [
                      { label: 'One UI Home', pkg: 'com.sec.android.app.launcher' },
                      { label: 'Pixel Launcher', pkg: 'com.google.android.apps.nexuslauncher' },
                      { label: 'POCO Launcher', pkg: 'com.mi.android.globallauncher' },
                      { label: 'Nova Launcher', pkg: 'com.teslacoilsw.launcher' },
                      { label: 'Lawnchair', pkg: 'app.lawnchair' },
                    ]
                  : item.role === 'android.app.role.DIALER'
                  ? [{ label: 'Google Phone', pkg: 'com.google.android.dialer' }]
                  : item.role === 'android.app.role.SMS'
                  ? [{ label: 'Google Messages', pkg: 'com.google.android.apps.messaging' }]
                  : [
                      {
                        label: 'Google Assistant',
                        pkg: 'com.google.android.googlequicksearchbox',
                      },
                    ];

              return (
                <div
                  key={item.role}
                  className="p-4 rounded-xl border border-slate-800 bg-[#0B0E15] space-y-2.5"
                >
                  <div>
                    <h3 className="text-xs sm:text-sm font-semibold text-slate-100">
                      {item.label}
                    </h3>
                    <p className="text-[11px] text-slate-400 mt-0.5">
                      {item.description}
                    </p>
                    <div className="text-[11px] font-mono text-amber-300 mt-1.5 truncate">
                      Aktif: {item.currentPackage ?? 'Belum ditetapkan'}
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-1.5">
                    {quickChoices
                      .filter(
                        (c) => !userPackages || userPackages.has(c.pkg) || c.pkg.includes('google') || c.pkg.includes('mi.')
                      )
                      .map((c) => (
                        <button
                          key={c.pkg}
                          type="button"
                          onClick={() =>
                            setRoleInputs((prev) => ({
                              ...prev,
                              [item.role]: c.pkg,
                            }))
                          }
                          className="px-2 py-1 text-[11px] rounded border border-slate-800 bg-[#12161F] text-slate-300 hover:border-amber-400/60 cursor-pointer"
                        >
                          {c.label}
                        </button>
                      ))}
                  </div>

                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={targetVal}
                      onChange={(e) =>
                        setRoleInputs((prev) => ({
                          ...prev,
                          [item.role]: e.target.value,
                        }))
                      }
                      placeholder="Package ID baru (contoh: com.brave.browser)"
                      className="flex-1 min-w-0 px-2.5 py-1.5 text-xs font-mono bg-[#07090D] border border-slate-800 rounded-lg text-slate-100 placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-amber-400"
                    />
                    <button
                      type="button"
                      disabled={isExecuting || !validTarget}
                      onClick={() => onSetDefaultRole(item.role, targetVal.trim())}
                      className="px-3 py-1.5 text-xs font-semibold rounded-lg bg-amber-400 text-slate-950 hover:bg-amber-300 disabled:opacity-45 cursor-pointer whitespace-nowrap"
                    >
                      Atur
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
