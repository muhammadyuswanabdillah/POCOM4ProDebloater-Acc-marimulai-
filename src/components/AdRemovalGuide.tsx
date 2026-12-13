import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Circle,
  Copy,
  Check,
  Play,
  Shield,
  Wifi,
  RefreshCw,
  PowerOff,
} from 'lucide-react';
import { AD_SETTINGS_CHECKLIST, DNS_PROVIDERS } from '../data/pocoPackages';
import { isValidDnsHostname } from '../utils/security';
import { useProcessNotification } from './ProcessNotificationContext';

export interface NetworkDnsStatus {
  dnsMode: string;
  dnsSpecifier: string;
  wifiIp: string | null;
  wifiScanAlways: boolean;
  bleScanAlways: boolean;
  stayAwake: string;
}

interface AdRemovalGuideProps {
  completedSteps: string[];
  onToggleStep: (id: string) => void;
  isUsbConnected: boolean;
  onApplyDns: (hostname: string | null, label: string) => void;
  isApplyingDns: boolean;
  networkStatus: NetworkDnsStatus | null;
  onCheckNetworkStatus: () => void;
}

export const AdRemovalGuide: React.FC<AdRemovalGuideProps> = ({
  completedSteps,
  onToggleStep,
  isUsbConnected,
  onApplyDns,
  isApplyingDns,
  networkStatus,
  onCheckNetworkStatus,
}) => {
  const { notifyQuickProcess, confirmAction } = useProcessNotification();
  const [selectedDnsId, setSelectedDnsId] = useState<string>('adguard');
  const [customHostname, setCustomHostname] = useState<string>('');
  const [copiedDns, setCopiedDns] = useState(false);

  const customHostInvalid =
    selectedDnsId === 'custom' &&
    customHostname.trim().length > 0 &&
    !isValidDnsHostname(customHostname);

  const activeConfig = useMemo(() => {
    if (selectedDnsId === 'off') {
      return {
        label: 'Matikan DNS Pribadi (Default Operator)',
        hostname: null as string | null,
        commands: ['adb shell settings put global private_dns_mode off'],
      };
    }
    if (selectedDnsId === 'custom') {
      const clean = isValidDnsHostname(customHostname)
        ? customHostname.trim()
        : 'dns.nextdns.io';
      return {
        label: `Custom Private DNS (${clean})`,
        hostname: clean,
        commands: [
          'adb shell settings put global private_dns_mode hostname',
          `adb shell settings put global private_dns_specifier ${clean}`,
        ],
      };
    }
    const found =
      DNS_PROVIDERS.find((p) => p.id === selectedDnsId) || DNS_PROVIDERS[0];
    return {
      label: found.name,
      hostname: found.hostname,
      commands: [
        'adb shell settings put global private_dns_mode hostname',
        `adb shell settings put global private_dns_specifier ${found.hostname}`,
      ],
    };
  }, [selectedDnsId, customHostname]);

  const dnsCommandText = activeConfig.commands.join('\n');

  const handleCopyDns = async () => {
    const confirmed = await confirmAction({
      title: `Salin Perintah ${activeConfig.label}?`,
      message:
        'Perintah konfigurasi Private DNS di bawah akan disalin ke clipboard komputer Anda.',
      details: dnsCommandText,
      confirmLabel: 'Salin Perintah',
    });
    if (!confirmed) return;
    try {
      await navigator.clipboard.writeText(dnsCommandText);
      setCopiedDns(true);
      setTimeout(() => setCopiedDns(false), 2000);
      notifyQuickProcess(
        'Salin Perintah Private DNS',
        `Menyiapkan konfigurasi ${activeConfig.label}...`,
        'Menyalin ke clipboard...',
        'Perintah Private DNS berhasil disalin.'
      );
    } catch {
      // Ignore clipboard failure
    }
  };

  return (
    <div className="space-y-6">
      <div className="bg-[#12161F] border border-slate-800/90 rounded-xl p-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-5 border-b border-slate-800/80">
          <div>
            <h1 className="text-xl sm:text-2xl font-display font-bold text-slate-50">
              Blokir Iklan Sistem &amp; Private DNS (Semua Android)
            </h1>
            <p className="text-sm text-slate-300 mt-1 max-w-2xl">
              Atur Private DNS pemblokir iklan untuk semua HP Android (Samsung, OPPO, Realme, vivo, Infinix, Xiaomi/POCO, Pixel), lalu lengkapi checklist sakelar iklan bawaan MIUI/HyperOS jika memakai perangkat Xiaomi.
            </p>
          </div>
          <div className="text-right shrink-0">
            <div className="text-xs text-slate-400">Progres Pengaturan</div>
            <div className="text-2xl font-display font-bold text-amber-400 tabular-nums">
              {completedSteps.length} / {AD_SETTINGS_CHECKLIST.length}
            </div>
          </div>
        </div>

        {/* Private DNS Selector + Network Checker */}
        <div className="my-5 bg-[#0D1018] border border-slate-800 rounded-xl p-4 sm:p-5 space-y-4">
          <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
            <div className="space-y-1">
              <div className="flex items-center gap-2 text-sm font-semibold text-slate-100">
                <Shield className="w-4 h-4 text-amber-400" />
                <span>Pengaturan DNS Pribadi &amp; Status Jaringan HP</span>
              </div>
              <p className="text-xs text-slate-400 max-w-2xl leading-relaxed">
                Pilih penyedia DNS pemblokir iklan atau keamanan, gunakan NextDNS / hostname pribadi, atau periksa status DNS dan IP Wi-Fi yang sedang aktif di perangkat Android Anda.
              </p>
            </div>

            {isUsbConnected && (
              <button
                type="button"
                disabled={isApplyingDns}
                onClick={onCheckNetworkStatus}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-slate-700 bg-[#0B0E15] text-slate-200 hover:border-amber-400/70 transition-colors cursor-pointer disabled:opacity-50 whitespace-nowrap self-start lg:self-auto"
              >
                <RefreshCw className="w-3.5 h-3.5 text-amber-400" />
                <span>Cek Status DNS &amp; IP HP</span>
              </button>
            )}
          </div>

          {/* Live network/DNS status readout */}
          {networkStatus && (
            <div className="p-3.5 rounded-lg bg-[#0B0E15] border border-slate-800 flex flex-wrap items-center gap-x-4 gap-y-2 text-xs">
              <span className="inline-flex items-center gap-1.5 text-slate-300">
                <Wifi className="w-3.5 h-3.5 text-emerald-400" />
                <span>IP Wi-Fi:</span>
                <strong className="font-mono text-slate-100 tabular-nums">
                  {networkStatus.wifiIp ?? 'Tidak terhubung Wi-Fi'}
                </strong>
              </span>
              <span aria-hidden="true" className="text-slate-600">·</span>
              <span className="text-slate-300">
                Mode DNS:{' '}
                <strong className="font-mono text-amber-300">
                  {networkStatus.dnsMode}
                </strong>
              </span>
              <span aria-hidden="true" className="text-slate-600">·</span>
              <span className="text-slate-300">
                Host Aktif:{' '}
                <strong className="font-mono text-slate-100">
                  {networkStatus.dnsSpecifier}
                </strong>
              </span>
              <span aria-hidden="true" className="text-slate-600">·</span>
              <span className="text-slate-400">
                Scan Latar Wi-Fi/BLE:{' '}
                <span className={networkStatus.wifiScanAlways || networkStatus.bleScanAlways ? 'text-amber-300' : 'text-emerald-400'}>
                  {networkStatus.wifiScanAlways || networkStatus.bleScanAlways
                    ? 'Aktif'
                    : 'Nonaktif'}
                </span>
              </span>
            </div>
          )}

          {/* DNS Provider Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
            {DNS_PROVIDERS.map((provider) => {
              const active = selectedDnsId === provider.id;
              return (
                <button
                  key={provider.id}
                  type="button"
                  onClick={() => setSelectedDnsId(provider.id)}
                  className={`text-left p-3 rounded-lg border transition-colors cursor-pointer ${
                    active
                      ? 'border-amber-400 bg-amber-400/10'
                      : 'border-slate-800 bg-[#0B0E15] hover:border-slate-700'
                  }`}
                >
                  <div className="text-xs font-semibold text-slate-100">
                    {provider.name}
                  </div>
                  <div className="text-[11px] font-mono text-amber-300 mt-0.5 truncate">
                    {provider.hostname}
                  </div>
                  <div className="text-[11px] text-slate-400 mt-1 leading-relaxed">
                    {provider.summary}
                  </div>
                </button>
              );
            })}

            {/* Custom Hostname / NextDNS */}
            <button
              type="button"
              onClick={() => setSelectedDnsId('custom')}
              className={`text-left p-3 rounded-lg border transition-colors cursor-pointer ${
                selectedDnsId === 'custom'
                  ? 'border-amber-400 bg-amber-400/10'
                  : 'border-slate-800 bg-[#0B0E15] hover:border-slate-700'
              }`}
            >
              <div className="text-xs font-semibold text-slate-100">
                NextDNS / Hostname Kustom
              </div>
              <div className="text-[11px] font-mono text-amber-300 mt-0.5">
                abc123.dns.nextdns.io
              </div>
              <div className="text-[11px] text-slate-400 mt-1 leading-relaxed">
                Masukkan ID profil NextDNS pribadi atau alamat Private DNS DoT pilihan Anda.
              </div>
            </button>

            {/* Turn Off Private DNS */}
            <button
              type="button"
              onClick={() => setSelectedDnsId('off')}
              className={`text-left p-3 rounded-lg border transition-colors cursor-pointer ${
                selectedDnsId === 'off'
                  ? 'border-amber-400 bg-amber-400/10'
                  : 'border-slate-800 bg-[#0B0E15] hover:border-slate-700'
              }`}
            >
              <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-100">
                <PowerOff className="w-3.5 h-3.5 text-slate-400" />
                <span>Matikan DNS Pribadi</span>
              </div>
              <div className="text-[11px] font-mono text-slate-400 mt-0.5">
                private_dns_mode = off
              </div>
              <div className="text-[11px] text-slate-400 mt-1 leading-relaxed">
                Kembalikan resolusi DNS ke standar jaringan Wi-Fi atau kartu SIM operator.
              </div>
            </button>
          </div>

          {selectedDnsId === 'custom' && (
            <div className="space-y-1.5">
              <label
                htmlFor="custom-dns-host"
                className="block text-xs font-medium text-slate-300"
              >
                Alamat Hostname DNS Pribadi (DNS-over-TLS):
              </label>
              <input
                id="custom-dns-host"
                type="text"
                value={customHostname}
                onChange={(e) => setCustomHostname(e.target.value)}
                placeholder="Contoh: 1a2b3c.dns.nextdns.io atau one.one.one.one"
                className="w-full px-3 py-2 text-xs font-mono bg-[#0B0E15] border border-slate-800 rounded-lg text-slate-100 placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-amber-400"
              />
              {customHostInvalid && (
                <p className="text-xs text-red-400">
                  Format hostname tidak valid. Gunakan huruf, angka, tanda hubung, dan titik (contoh: 1a2b3c.dns.nextdns.io).
                </p>
              )}
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <div className="flex flex-wrap items-center gap-2">
              {isUsbConnected && (
                <button
                  type="button"
                  onClick={() =>
                    onApplyDns(activeConfig.hostname, activeConfig.label)
                  }
                  disabled={
                    isApplyingDns ||
                    (selectedDnsId === 'custom' &&
                      (!customHostname.trim() || customHostInvalid))
                  }
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg bg-amber-400 text-slate-950 hover:bg-amber-300 transition-colors cursor-pointer disabled:opacity-50 whitespace-nowrap"
                >
                  <Play className="w-3.5 h-3.5 shrink-0" />
                  <span>
                    {isApplyingDns
                      ? 'Menerapkan...'
                      : `Terapkan ${selectedDnsId === 'off' ? 'Nonaktif' : 'via USB'}`}
                  </span>
                </button>
              )}
              <button
                type="button"
                onClick={handleCopyDns}
                disabled={
                  selectedDnsId === 'custom' &&
                  (!customHostname.trim() || customHostInvalid)
                }
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg bg-slate-100 text-slate-950 hover:bg-white transition-colors cursor-pointer disabled:opacity-50 whitespace-nowrap"
              >
                {copiedDns ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
                    <span>Perintah Tersalin</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5 shrink-0" />
                    <span>Salin Perintah ADB DNS</span>
                  </>
                )}
              </button>
            </div>
          </div>

          <pre className="p-3 bg-[#07090D] border border-slate-800 text-amber-300 rounded-lg text-xs font-mono overflow-x-auto">
            {dnsCommandText}
          </pre>
        </div>

        {/* Checklist rows */}
        <div className="divide-y divide-slate-800/80">
          {AD_SETTINGS_CHECKLIST.map((step, index) => {
            const done = completedSteps.includes(step.id);
            return (
              <button
                key={step.id}
                type="button"
                onClick={() => onToggleStep(step.id)}
                className="w-full text-left py-4 flex items-start gap-4 hover:bg-slate-800/35 transition-colors px-3 -mx-3 rounded-lg cursor-pointer"
              >
                <div className="mt-0.5 shrink-0">
                  {done ? (
                    <CheckCircle2 className="w-5 h-5 text-emerald-400" />
                  ) : (
                    <Circle className="w-5 h-5 text-slate-600" />
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-400">
                    <span className="font-mono tabular-nums text-amber-400">
                      {String(index + 1).padStart(2, '0')}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="font-medium text-slate-300">{step.app}</span>
                    {done && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="text-emerald-400 font-medium">Selesai</span>
                      </>
                    )}
                  </div>
                  <div
                    className={`text-sm font-semibold mt-0.5 ${
                      done ? 'text-slate-500 line-through' : 'text-slate-100'
                    }`}
                  >
                    {step.title}
                  </div>
                  <div className="text-xs font-mono text-amber-300 mt-1">
                    {step.path}
                  </div>
                  <p className="text-xs text-slate-300 mt-1 leading-relaxed">
                    {step.detail}
                  </p>
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};
