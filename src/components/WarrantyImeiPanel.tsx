import React, { useEffect, useState } from 'react';
import {
  BadgeCheck,
  Check,
  Copy,
  ExternalLink,
  Phone,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Smartphone,
  Usb,
} from 'lucide-react';
import {
  AdbDeviceInfo,
  DeviceSensorEntry,
  verifyImeiLuhn,
  WarrantyImeiInfo,
} from '../utils/webAdb';
import { HardwareTestAndSensorPanel } from './HardwareTestAndSensorPanel';
import { useProcessNotification } from './ProcessNotificationContext';

interface WarrantyImeiPanelProps {
  deviceInfo?: AdbDeviceInfo | null;
  isUsbConnected: boolean;
  isExecuting: boolean;
  warrantyInfo: WarrantyImeiInfo | null;
  sensors?: DeviceSensorEntry[] | null;
  onConnectUsb: () => void;
  onScanWarrantyImei: () => Promise<void> | void;
  onOpenDialerImei: () => Promise<void> | void;
  onScanSensors?: () => Promise<void> | void;
  onTestVibration?: () => Promise<void> | void;
  onRunCommands?: (title: string, commands: string[]) => Promise<void> | void;
}

export const WarrantyImeiPanel: React.FC<WarrantyImeiPanelProps> = ({
  deviceInfo = null,
  isUsbConnected,
  isExecuting,
  warrantyInfo,
  sensors = null,
  onConnectUsb,
  onScanWarrantyImei,
  onOpenDialerImei,
  onScanSensors,
  onTestVibration,
  onRunCommands,
}) => {
  const { confirmAction, notifyQuickProcess } = useProcessNotification();
  const [imeiInput, setImeiInput] = useState('');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  useEffect(() => {
    if (warrantyInfo?.imei1) {
      setImeiInput(warrantyInfo.imei1);
    }
  }, [warrantyInfo?.imei1]);

  const cleanImei = imeiInput.replace(/\D/g, '').slice(0, 15);
  const isLengthValid = cleanImei.length === 15;
  const isLuhnValid = isLengthValid && verifyImeiLuhn(cleanImei);
  const tacCode = cleanImei.length >= 8 ? cleanImei.slice(0, 8) : '-';
  const snSegment = cleanImei.length >= 14 ? cleanImei.slice(8, 14) : '-';
  const checkDigit = cleanImei.length === 15 ? cleanImei.slice(14, 15) : '-';

  const handleCopy = async (key: string, label: string, value: string) => {
    if (!value || value === '-') return;
    const confirmed = await confirmAction({
      title: `Salin ${label}?`,
      message: `${label} akan disalin ke clipboard komputer Anda untuk ditempelkan ke portal verifikasi resmi.`,
      details: value,
      confirmLabel: 'Salin Sekarang',
    });
    if (!confirmed) return;

    try {
      await navigator.clipboard.writeText(value);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(null), 1600);
      notifyQuickProcess(
        `Salin ${label}`,
        `Menyiapkan ${label}...`,
        'Menyalin ke clipboard...',
        `${label} berhasil disalin.`
      );
    } catch {
      // Ignore clipboard failure
    }
  };

  const imeiInfoLookupUrl = isLuhnValid
    ? `https://www.imei.info/?imei=${encodeURIComponent(cleanImei)}`
    : 'https://www.imei.info/';

  return (
    <div className="pt-5 space-y-6">
      {!isUsbConnected && (
        <div className="p-4 rounded-xl border border-dashed border-slate-700 bg-[#0D1018] flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div className="space-y-1">
            <h2 className="text-sm font-semibold text-slate-100">
              Hubungkan USB untuk Membaca IMEI, Serial &amp; SKU Resmi Otomatis
            </h2>
            <p className="text-xs text-slate-400 max-w-2xl leading-relaxed">
              Anda tetap dapat memvalidasi 15 digit IMEI dan membuka portal lookup resmi Xiaomi atau Kemenperin secara manual di bawah tanpa kabel USB. Hubungkan USB jika ingin membaca nomor seri, kode SKU Indonesia, dan status bootloader langsung dari HP.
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

      {/* Section 1: WebUSB Hardware, IMEI & Warranty Eligibility */}
      <div className="border border-slate-800 bg-[#0D1018] rounded-xl p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3 pb-3 border-b border-slate-800/80">
          <div>
            <div className="flex flex-wrap items-center gap-x-2 text-xs text-slate-400">
              <span className="font-medium text-slate-300">
                Identitas Perangkat &amp; Kelayakan Garansi
              </span>
              <span aria-hidden="true">·</span>
              <span className="text-emerald-400 font-medium">
                Pembacaan ADB Langsung + Audit SKU Indonesia
              </span>
            </div>
            <h2 className="text-base font-semibold text-slate-100 flex items-center gap-2 mt-1">
              <BadgeCheck className="w-4 h-4 text-amber-400" />
              <span>Cek Identitas IMEI, SKU Resmi &amp; Status Bootloader Garansi</span>
            </h2>
            <p className="text-xs text-slate-400 mt-1 max-w-2xl leading-relaxed">
              Membaca IMEI 1/2, Nomor Seri (S/N), kode wilayah SKU (<code className="font-mono text-amber-300">_id_global</code> vs regional lain), serta status kunci bootloader untuk memastikan unit perangkat Android Anda memenuhi syarat garansi resmi.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              disabled={!isUsbConnected || isExecuting}
              onClick={() => onScanWarrantyImei()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg bg-amber-400 text-slate-950 hover:bg-amber-300 transition-colors disabled:opacity-45 cursor-pointer whitespace-nowrap"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Baca IMEI &amp; Garansi</span>
            </button>
            <button
              type="button"
              disabled={!isUsbConnected || isExecuting}
              onClick={() => onOpenDialerImei()}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-slate-700 bg-[#0B0E15] text-slate-200 hover:border-amber-400/70 transition-colors disabled:opacity-45 cursor-pointer whitespace-nowrap"
            >
              <Phone className="w-3.5 h-3.5" />
              <span>Buka *#06# di HP</span>
            </button>
          </div>
        </div>

        {!warrantyInfo ? (
          <div className="py-6 text-center text-xs text-slate-400 space-y-1">
            <p className="font-medium text-slate-200">
              Belum ada data identitas perangkat yang dipindai.
            </p>
            <p>
              Klik <strong className="text-amber-300">Baca IMEI &amp; Garansi</strong> saat USB tersambung untuk memeriksa IMEI, Serial Number, wilayah SKU, dan status bootloader.
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="p-3 rounded-lg border border-slate-800 bg-[#0B0E15] text-xs text-slate-300 leading-relaxed">
              {warrantyInfo.readMethodNote}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
              <div className="p-3.5 rounded-lg border border-slate-800 bg-[#0B0E15] space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] text-slate-400">IMEI Slot 1</span>
                  {warrantyInfo.imei1 && (
                    <button
                      type="button"
                      onClick={() =>
                        handleCopy('imei1', 'IMEI 1', warrantyInfo.imei1 ?? '')
                      }
                      className="inline-flex items-center gap-1 text-[11px] font-medium text-amber-300 hover:text-amber-200 cursor-pointer"
                    >
                      {copiedKey === 'imei1' ? (
                        <Check className="w-3 h-3" />
                      ) : (
                        <Copy className="w-3 h-3" />
                      )}
                      <span>{copiedKey === 'imei1' ? 'Tersalin' : 'Salin'}</span>
                    </button>
                  )}
                </div>
                <div className="font-mono font-semibold text-slate-100 tabular-nums">
                  {warrantyInfo.imei1 || 'Tersembunyi (Cek *#06#)'}
                </div>
                <div className="text-[11px] text-slate-400">
                  {warrantyInfo.imei1
                    ? 'Valid GSMA Luhn'
                    : 'Ketik manual dari layar *#06#'}
                </div>
              </div>

              <div className="p-3.5 rounded-lg border border-slate-800 bg-[#0B0E15] space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] text-slate-400">IMEI Slot 2</span>
                  {warrantyInfo.imei2 && (
                    <button
                      type="button"
                      onClick={() =>
                        handleCopy('imei2', 'IMEI 2', warrantyInfo.imei2 ?? '')
                      }
                      className="inline-flex items-center gap-1 text-[11px] font-medium text-amber-300 hover:text-amber-200 cursor-pointer"
                    >
                      {copiedKey === 'imei2' ? (
                        <Check className="w-3 h-3" />
                      ) : (
                        <Copy className="w-3 h-3" />
                      )}
                      <span>{copiedKey === 'imei2' ? 'Tersalin' : 'Salin'}</span>
                    </button>
                  )}
                </div>
                <div className="font-mono font-semibold text-slate-100 tabular-nums">
                  {warrantyInfo.imei2 || '-'}
                </div>
                <div className="text-[11px] text-slate-400">
                  {warrantyInfo.imei2
                    ? 'Valid GSMA Luhn'
                    : 'Slot SIM kedua tidak terbaca / sama'}
                </div>
              </div>

              <div className="p-3.5 rounded-lg border border-slate-800 bg-[#0B0E15] space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] text-slate-400">Serial Number (S/N)</span>
                  {warrantyInfo.serialNumber !== '-' && (
                    <button
                      type="button"
                      onClick={() =>
                        handleCopy('sn', 'Serial Number', warrantyInfo.serialNumber)
                      }
                      className="inline-flex items-center gap-1 text-[11px] font-medium text-amber-300 hover:text-amber-200 cursor-pointer"
                    >
                      {copiedKey === 'sn' ? (
                        <Check className="w-3 h-3" />
                      ) : (
                        <Copy className="w-3 h-3" />
                      )}
                      <span>{copiedKey === 'sn' ? 'Tersalin' : 'Salin'}</span>
                    </button>
                  )}
                </div>
                <div className="font-mono font-semibold text-slate-100 truncate">
                  {warrantyInfo.serialNumber}
                </div>
                <div className="text-[11px] text-slate-400">
                  Dapat dipakai di portal verifikasi Xiaomi
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
              <div className="p-3 rounded-lg border border-slate-800 bg-[#0B0E15] space-y-1">
                <div className="text-[11px] text-slate-400">Model &amp; Codename</div>
                <div className="font-semibold text-slate-100">
                  {warrantyInfo.marketName}
                </div>
                <div className="text-[11px] font-mono text-slate-400">
                  {warrantyInfo.modelCode} · {warrantyInfo.codename}
                </div>
              </div>

              <div className="p-3 rounded-lg border border-slate-800 bg-[#0B0E15] space-y-1">
                <div className="text-[11px] text-slate-400">Distribusi SKU &amp; Wilayah</div>
                <div
                  className={`font-semibold ${
                    warrantyInfo.isOfficialIndonesiaSku
                      ? 'text-emerald-400'
                      : 'text-amber-300'
                  }`}
                >
                  {warrantyInfo.isOfficialIndonesiaSku
                    ? 'Resmi Indonesia (ID)'
                    : 'Global / Regional Lain'}
                </div>
                <div className="text-[11px] font-mono text-slate-400 truncate">
                  {warrantyInfo.modDevice} · HWC: {warrantyInfo.hwCountry}
                </div>
              </div>

              <div className="p-3 rounded-lg border border-slate-800 bg-[#0B0E15] space-y-1">
                <div className="text-[11px] text-slate-400">Kebijakan Garansi Seri</div>
                <div className="font-semibold text-slate-100">
                  {warrantyInfo.warrantyDurationLabel}
                </div>
                <div className="text-[11px] text-slate-400 tabular-nums">
                  Build OS: {warrantyInfo.buildDateText}
                </div>
              </div>

              <div className="p-3 rounded-lg border border-slate-800 bg-[#0B0E15] space-y-1">
                <div className="text-[11px] text-slate-400">Integritas Bootloader</div>
                <div
                  className={`font-semibold flex items-center gap-1.5 ${
                    warrantyInfo.bootloaderUnlocked === true
                      ? 'text-amber-300'
                      : warrantyInfo.bootloaderUnlocked === false
                      ? 'text-emerald-400'
                      : 'text-slate-200'
                  }`}
                >
                  {warrantyInfo.bootloaderUnlocked === true ? (
                    <>
                      <ShieldAlert className="w-3.5 h-3.5 shrink-0" />
                      <span>Unlocked (UBL)</span>
                    </>
                  ) : warrantyInfo.bootloaderUnlocked === false ? (
                    <>
                      <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                      <span>Terkunci (Locked)</span>
                    </>
                  ) : (
                    <span>Tidak Diketahui</span>
                  )}
                </div>
                <div className="text-[11px] text-slate-400">
                  {warrantyInfo.bootloaderUnlocked === true
                    ? 'Relock ke ROM resmi sebelum klaim'
                    : `Verified Boot: ${warrantyInfo.verifiedBootState}`}
                </div>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Section 2: IMEI Checksum Validator & Official Online Lookup Portals */}
      <div className="border border-slate-800 bg-[#0D1018] rounded-xl p-5 space-y-4">
        <div className="pb-3 border-b border-slate-800/80">
          <div className="flex flex-wrap items-center gap-x-2 text-xs text-slate-400">
            <span className="font-medium text-slate-300">
              Validasi Format &amp; Portal Resmi Online
            </span>
            <span aria-hidden="true">·</span>
            <span className="text-emerald-400 font-medium">
              Verifikasi GSMA Luhn, Xiaomi Server, Kemenperin RI &amp; Service Center
            </span>
          </div>
          <h2 className="text-base font-semibold text-slate-100 flex items-center gap-2 mt-1">
            <Smartphone className="w-4 h-4 text-amber-400" />
            <span>Validator IMEI 15-Digit &amp; Lookup Garansi Resmi Online</span>
          </h2>
          <p className="text-xs text-slate-400 mt-1 max-w-3xl leading-relaxed">
            Portal garansi resmi Xiaomi &amp; Kemenperin memakai verifikasi CAPTCHA interaktif untuk keamanan data. Masukkan 15 digit IMEI di bawah untuk memeriksa validitas checksum GSMA Luhn, menyalin nomor IMEI, lalu membuka portal lookup resmi yang Anda butuhkan.
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-[1.2fr_1fr] gap-4 items-start">
          <div className="p-4 rounded-lg border border-slate-800 bg-[#0B0E15] space-y-3">
            <label className="block text-xs font-semibold text-slate-200">
              Nomor IMEI Perangkat (15 Digit Angka)
            </label>
            <div className="flex flex-col sm:flex-row gap-2">
              <input
                type="text"
                inputMode="numeric"
                maxLength={17}
                value={imeiInput}
                onChange={(e) => setImeiInput(e.target.value)}
                placeholder="Ketik / tempel 15 digit IMEI (misal dari *#06#)"
                className="flex-1 px-3 py-2 text-xs font-mono bg-[#0D1018] border border-slate-800 rounded-lg text-slate-100 placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-amber-400 tabular-nums"
              />
              <button
                type="button"
                disabled={!cleanImei}
                onClick={() => handleCopy('manual-imei', 'Nomor IMEI', cleanImei)}
                className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg bg-slate-100 text-slate-950 hover:bg-white transition-colors disabled:opacity-45 cursor-pointer whitespace-nowrap"
              >
                {copiedKey === 'manual-imei' ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-emerald-700" />
                    <span>IMEI Tersalin</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" />
                    <span>Salin IMEI</span>
                  </>
                )}
              </button>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1 text-xs">
              <div className="p-2.5 rounded border border-slate-800 bg-[#0D1018]">
                <div className="text-[11px] text-slate-400">Digit</div>
                <div className="font-mono font-semibold text-slate-100 tabular-nums">
                  {cleanImei.length}/15
                </div>
              </div>
              <div className="p-2.5 rounded border border-slate-800 bg-[#0D1018]">
                <div className="text-[11px] text-slate-400">Checksum Luhn</div>
                <div
                  className={`font-semibold ${
                    !isLengthValid
                      ? 'text-slate-400'
                      : isLuhnValid
                      ? 'text-emerald-400'
                      : 'text-red-400'
                  }`}
                >
                  {!isLengthValid
                    ? 'Menunggu'
                    : isLuhnValid
                    ? 'Valid'
                    : 'Tidak Valid'}
                </div>
              </div>
              <div className="p-2.5 rounded border border-slate-800 bg-[#0D1018]">
                <div className="text-[11px] text-slate-400">Kode TAC</div>
                <div className="font-mono font-semibold text-amber-300 tabular-nums">
                  {tacCode}
                </div>
              </div>
              <div className="p-2.5 rounded border border-slate-800 bg-[#0D1018]">
                <div className="text-[11px] text-slate-400">SNR / Cek</div>
                <div className="font-mono font-semibold text-slate-100 tabular-nums">
                  {snSegment} · {checkDigit}
                </div>
              </div>
            </div>
          </div>

          <div className="space-y-2.5">
            <a
              href="https://www.mi.com/global/verify/#/en/tab/imei"
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center justify-between gap-3 p-3.5 rounded-lg border border-amber-500/40 bg-amber-400/[0.06] hover:border-amber-400 transition-colors"
            >
              <div>
                <div className="text-xs font-semibold text-amber-300">
                  1. Portal Verifikasi Resmi Xiaomi Global (IMEI / S/N)
                </div>
                <div className="text-[11px] text-slate-300 mt-0.5">
                  Cek keaslian unit, tanggal aktivasi &amp; status garansi server Xiaomi
                </div>
              </div>
              <ExternalLink className="w-4 h-4 text-amber-300 shrink-0" />
            </a>

            <a
              href="https://imei.kemenperin.go.id/"
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center justify-between gap-3 p-3.5 rounded-lg border border-slate-800 bg-[#0B0E15] hover:border-emerald-400/70 transition-colors"
            >
              <div>
                <div className="text-xs font-semibold text-slate-100">
                  2. Cek IMEI Terdaftar Kemenperin RI
                </div>
                <div className="text-[11px] text-slate-400 mt-0.5">
                  Pastikan IMEI terdaftar legal di database pemerintah Indonesia
                </div>
              </div>
              <ExternalLink className="w-4 h-4 text-slate-400 shrink-0" />
            </a>

            <a
              href="https://www.mi.co.id/id/support/warranty/"
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center justify-between gap-3 p-3.5 rounded-lg border border-slate-800 bg-[#0B0E15] hover:border-amber-400/70 transition-colors"
            >
              <div>
                <div className="text-xs font-semibold text-slate-100">
                  3. Ketentuan &amp; Layanan Garansi Xiaomi Indonesia
                </div>
                <div className="text-[11px] text-slate-400 mt-0.5">
                  Informasi garansi resmi 15 bulan &amp; klaim Service Center POCO
                </div>
              </div>
              <ExternalLink className="w-4 h-4 text-slate-400 shrink-0" />
            </a>

            <a
              href={imeiInfoLookupUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center justify-between gap-3 p-3.5 rounded-lg border border-slate-800 bg-[#0B0E15] hover:border-sky-400/70 transition-colors"
            >
              <div>
                <div className="text-xs font-semibold text-slate-100">
                  4. Lookup Database TAC GSMA Online (IMEI.info)
                </div>
                <div className="text-[11px] text-slate-400 mt-0.5">
                  {isLuhnValid
                    ? `Buka lookup TAC otomatis untuk IMEI ${cleanImei}`
                    : 'Masukkan 15 digit IMEI valid untuk mengisi URL lookup otomatis'}
                </div>
              </div>
              <ExternalLink className="w-4 h-4 text-slate-400 shrink-0" />
            </a>
          </div>
        </div>
      </div>

      {/* Hardware Diagnostic & Sensor Inspector */}
      <HardwareTestAndSensorPanel
        deviceInfo={deviceInfo}
        isUsbConnected={isUsbConnected}
        isExecuting={isExecuting}
        sensors={sensors}
        onConnectUsb={onConnectUsb}
        onScanSensors={() => onScanSensors?.()}
        onTestVibration={() => onTestVibration?.()}
        onRunCommands={(title, cmds) => onRunCommands?.(title, cmds)}
      />
    </div>
  );
};
