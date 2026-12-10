import React, { useState } from 'react';
import {
  Activity,
  BatteryCharging,
  Cpu,
  HardDrive,
  Camera,
  Power,
  RefreshCw,
  Download,
  Usb,
  AlertTriangle,
} from 'lucide-react';

export interface DeviceHealthMetrics {
  batteryLevel: number | null;
  batteryTempC: number | null;
  batteryVoltageMv: number | null;
  batteryStatus: string;
  batteryHealth: string;
  memTotalMb: number;
  memAvailableMb: number;
  memUsedMb: number;
  swapTotalMb: number;
  storageTotalGb: number;
  storageFreeGb: number;
}

interface DeviceMonitorPanelProps {
  isUsbConnected: boolean;
  isExecuting: boolean;
  metrics: DeviceHealthMetrics | null;
  screenshotUrl: string | null;
  onConnectUsb: () => void;
  onRefreshMetrics: () => void;
  onCaptureScreenshot: () => void;
  onReboot: (target: 'system' | 'recovery' | 'bootloader') => void;
}

export const DeviceMonitorPanel: React.FC<DeviceMonitorPanelProps> = ({
  isUsbConnected,
  isExecuting,
  metrics,
  screenshotUrl,
  onConnectUsb,
  onRefreshMetrics,
  onCaptureScreenshot,
  onReboot,
}) => {
  const [confirmReboot, setConfirmReboot] = useState<
    'system' | 'recovery' | 'bootloader' | null
  >(null);

  if (!isUsbConnected) {
    return (
      <div className="pt-5">
        <div className="p-6 rounded-xl border border-dashed border-slate-700 bg-[#0D1018] flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div className="space-y-1">
            <h2 className="text-sm font-semibold text-slate-100">
              Monitor Kesehatan HP, Kontrol Daya &amp; Screenshot
            </h2>
            <p className="text-xs text-slate-400 max-w-xl leading-relaxed">
              Hubungkan POCO M4 Pro lewat USB untuk membaca suhu baterai, kapasitas RAM bebas, ruang penyimpanan secara real-time, serta mengambil screenshot atau me-restart perangkat langsung dari browser.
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
      </div>
    );
  }

  const ramPct =
    metrics && metrics.memTotalMb > 0
      ? Math.round((metrics.memUsedMb / metrics.memTotalMb) * 100)
      : 0;
  const storageUsedGb =
    metrics && metrics.storageTotalGb > 0
      ? Math.max(0, metrics.storageTotalGb - metrics.storageFreeGb)
      : 0;
  const storagePct =
    metrics && metrics.storageTotalGb > 0
      ? Math.round((storageUsedGb / metrics.storageTotalGb) * 100)
      : 0;

  return (
    <div className="pt-5 space-y-5">
      {/* Live Health Metrics */}
      <div className="border border-slate-800 bg-[#0D1018] rounded-xl p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-3 border-b border-slate-800/80">
          <div className="flex items-center gap-2 text-sm font-semibold text-slate-100">
            <Activity className="w-4 h-4 text-amber-400" />
            <span>Statistik Perangkat Langsung</span>
          </div>
          <button
            type="button"
            onClick={onRefreshMetrics}
            disabled={isExecuting}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg bg-amber-400 text-slate-950 hover:bg-amber-300 transition-colors cursor-pointer disabled:opacity-50 whitespace-nowrap self-start sm:self-auto"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Segarkan Data HP</span>
          </button>
        </div>

        {!metrics ? (
          <div className="py-6 text-center text-xs text-slate-400">
            Klik &ldquo;Segarkan Data HP&rdquo; untuk membaca sensor baterai, RAM, dan penyimpanan dari POCO M4 Pro.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {/* Battery */}
            <div className="p-4 rounded-lg bg-[#0B0E15] border border-slate-800 space-y-2">
              <div className="flex items-center justify-between text-xs text-slate-400">
                <span className="inline-flex items-center gap-1.5">
                  <BatteryCharging className="w-3.5 h-3.5 text-emerald-400" />
                  <span>Baterai &amp; Suhu</span>
                </span>
                <span className="font-medium text-emerald-400">
                  {metrics.batteryHealth}
                </span>
              </div>
              <div className="flex items-baseline gap-2.5">
                <span className="text-2xl font-display font-bold text-slate-50 tabular-nums">
                  {metrics.batteryLevel ?? '-'}%
                </span>
                <span className="text-sm font-mono font-semibold text-amber-300 tabular-nums">
                  {metrics.batteryTempC !== null
                    ? `${metrics.batteryTempC.toFixed(1)} °C`
                    : '-'}
                </span>
              </div>
              <div className="text-[11px] text-slate-400">
                {metrics.batteryStatus}
                {metrics.batteryVoltageMv
                  ? ` · ${(metrics.batteryVoltageMv / 1000).toFixed(2)}V`
                  : ''}
              </div>
            </div>

            {/* RAM */}
            <div className="p-4 rounded-lg bg-[#0B0E15] border border-slate-800 space-y-2">
              <div className="flex items-center justify-between text-xs text-slate-400">
                <span className="inline-flex items-center gap-1.5">
                  <Cpu className="w-3.5 h-3.5 text-amber-400" />
                  <span>RAM Fisik</span>
                </span>
                <span className="font-mono tabular-nums text-slate-300">
                  {ramPct}% terpakai
                </span>
              </div>
              <div className="text-2xl font-display font-bold text-slate-50 tabular-nums">
                {metrics.memAvailableMb.toLocaleString('id-ID')} MB{' '}
                <span className="text-xs font-normal text-slate-400">bebas</span>
              </div>
              <div className="w-full h-1.5 rounded-full bg-slate-800 overflow-hidden">
                <div
                  className="h-full bg-amber-400 rounded-full"
                  style={{ width: `${Math.min(100, ramPct)}%` }}
                />
              </div>
              <div className="text-[11px] text-slate-400 tabular-nums">
                Total: {metrics.memTotalMb.toLocaleString('id-ID')} MB
                {metrics.swapTotalMb > 0
                  ? ` · Swap/Ekstensi: ${metrics.swapTotalMb} MB`
                  : ' · Swap Nonaktif'}
              </div>
            </div>

            {/* Storage */}
            <div className="p-4 rounded-lg bg-[#0B0E15] border border-slate-800 space-y-2">
              <div className="flex items-center justify-between text-xs text-slate-400">
                <span className="inline-flex items-center gap-1.5">
                  <HardDrive className="w-3.5 h-3.5 text-sky-400" />
                  <span>Penyimpanan (/data)</span>
                </span>
                <span className="font-mono tabular-nums text-slate-300">
                  {storagePct}% terisi
                </span>
              </div>
              <div className="text-2xl font-display font-bold text-slate-50 tabular-nums">
                {metrics.storageFreeGb.toFixed(1)} GB{' '}
                <span className="text-xs font-normal text-slate-400">kosong</span>
              </div>
              <div className="w-full h-1.5 rounded-full bg-slate-800 overflow-hidden">
                <div
                  className="h-full bg-sky-400 rounded-full"
                  style={{ width: `${Math.min(100, storagePct)}%` }}
                />
              </div>
              <div className="text-[11px] text-slate-400 tabular-nums">
                Terpakai {storageUsedGb.toFixed(1)} GB dari{' '}
                {metrics.storageTotalGb.toFixed(1)} GB
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Power Control & Live Screenshot */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* Power Control */}
        <div className="border border-slate-800 bg-[#0D1018] rounded-xl p-5 space-y-4">
          <div className="flex items-center gap-2 text-sm font-semibold text-slate-100">
            <Power className="w-4 h-4 text-amber-400" />
            <span>Kontrol Daya Perangkat</span>
          </div>
          <p className="text-xs text-slate-400 leading-relaxed">
            Disarankan me-restart POCO M4 Pro setelah selesai menghapus aplikasi sistem agar seluruh cache proses latar belakang bersih tuntas.
          </p>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={isExecuting}
              onClick={() => setConfirmReboot('system')}
              className="px-3.5 py-2 text-xs font-semibold rounded-lg bg-slate-100 text-slate-950 hover:bg-white transition-colors cursor-pointer disabled:opacity-50 whitespace-nowrap"
            >
              Restart HP (Normal)
            </button>
            <button
              type="button"
              disabled={isExecuting}
              onClick={() => setConfirmReboot('recovery')}
              className="px-3.5 py-2 text-xs font-medium rounded-lg border border-slate-700 bg-[#0B0E15] text-slate-200 hover:border-amber-400/70 transition-colors cursor-pointer disabled:opacity-50 whitespace-nowrap"
            >
              Masuk Recovery
            </button>
            <button
              type="button"
              disabled={isExecuting}
              onClick={() => setConfirmReboot('bootloader')}
              className="px-3.5 py-2 text-xs font-medium rounded-lg border border-slate-700 bg-[#0B0E15] text-slate-200 hover:border-amber-400/70 transition-colors cursor-pointer disabled:opacity-50 whitespace-nowrap"
            >
              Masuk Fastboot
            </button>
          </div>

          {confirmReboot && (
            <div className="p-3.5 rounded-lg bg-amber-950/40 border border-amber-700/60 space-y-2.5">
              <div className="flex items-start gap-2 text-xs text-amber-200">
                <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                <span>
                  Konfirmasi perintah{' '}
                  <span className="font-semibold">
                    {confirmReboot === 'system'
                      ? 'Restart HP Normal'
                      : confirmReboot === 'recovery'
                      ? 'Reboot ke Mode Recovery'
                      : 'Reboot ke Mode Fastboot'}
                  </span>
                  ? Koneksi WebUSB akan terputus sementara HP menyala ulang.
                </span>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    const target = confirmReboot;
                    setConfirmReboot(null);
                    onReboot(target);
                  }}
                  className="px-3 py-1.5 text-xs font-semibold rounded-md bg-amber-400 text-slate-950 hover:bg-amber-300 cursor-pointer"
                >
                  Ya, Lanjutkan
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmReboot(null)}
                  className="px-3 py-1.5 text-xs font-medium rounded-md border border-slate-700 text-slate-300 hover:text-slate-100 cursor-pointer"
                >
                  Batal
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Screenshot Capture */}
        <div className="border border-slate-800 bg-[#0D1018] rounded-xl p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-sm font-semibold text-slate-100">
              <Camera className="w-4 h-4 text-amber-400" />
              <span>Screenshot Layar via USB</span>
            </div>
            <button
              type="button"
              disabled={isExecuting}
              onClick={onCaptureScreenshot}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg bg-amber-400 text-slate-950 hover:bg-amber-300 transition-colors cursor-pointer disabled:opacity-50 whitespace-nowrap"
            >
              <Camera className="w-3.5 h-3.5" />
              <span>Ambil Screenshot</span>
            </button>
          </div>

          {screenshotUrl ? (
            <div className="space-y-3">
              <div className="rounded-lg overflow-hidden border border-slate-800 bg-[#07090D] max-h-64 flex items-center justify-center">
                <img
                  src={screenshotUrl}
                  alt="Tangkapan layar POCO M4 Pro"
                  referrerPolicy="no-referrer"
                  className="max-h-64 w-auto object-contain"
                />
              </div>
              <a
                href={screenshotUrl}
                download={`poco-m4-pro-screenshot-${Date.now()}.png`}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg bg-slate-100 text-slate-950 hover:bg-white transition-colors"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Unduh PNG</span>
              </a>
            </div>
          ) : (
            <p className="text-xs text-slate-400 leading-relaxed">
              Klik &ldquo;Ambil Screenshot&rdquo; untuk menangkap tampilan layar POCO M4 Pro saat ini secara instan dan mengunduhnya sebagai gambar PNG ke komputer Anda.
            </p>
          )}
        </div>
      </div>
    </div>
  );
};
