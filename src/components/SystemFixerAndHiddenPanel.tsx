import React, { useState } from 'react';
import {
  Activity,
  AppWindow,
  Check,
  Compass,
  Copy,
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
import { isValidDnsHostname, isValidPackageId } from '../utils/security';
import { DefaultRoleInfo, DeviceUserProfile } from '../utils/webAdb';
import { useProcessNotification } from './ProcessNotificationContext';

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
              Anda tetap dapat menyalin perintah ADB untuk membuka menu tersembunyi MIUI atau perbaikan sistem, atau hubungkan USB untuk menjalankannya langsung dalam 1 klik.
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

      {/* 1. Wireless ADB Wi-Fi Enabler */}
      <div className="border border-slate-800 bg-[#0D1018] rounded-xl p-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3 pb-3 border-b border-slate-800/80">
          <div>
            <div className="flex items-center gap-2 text-sm font-semibold text-slate-100">
              <Wifi className="w-4 h-4 text-sky-400" />
              <span>Pengaktif Wireless ADB via Wi-Fi (adb tcpip)</span>
            </div>
            <p className="text-xs text-slate-400 mt-1 max-w-2xl leading-relaxed">
              Aktifkan mode debugging nirkabel saat kabel USB tersambung agar Anda dapat melepas kabel lalu terhubung dari Command Prompt/Terminal PC melalui jaringan Wi-Fi yang sama.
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
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg bg-sky-400 text-slate-950 hover:bg-sky-300 transition-colors cursor-pointer disabled:opacity-50 whitespace-nowrap"
              >
                <Wifi className="w-3.5 h-3.5" />
                <span>Aktifkan Wireless ADB</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => handleCopy('tcpip-cli', `adb tcpip ${tcpipPort}`)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg bg-slate-100 text-slate-950 hover:bg-white transition-colors cursor-pointer whitespace-nowrap"
              >
                {copiedKey === 'tcpip-cli' ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-emerald-700" />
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
