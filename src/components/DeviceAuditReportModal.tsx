import React, { useMemo, useState } from 'react';
import { AnimatePresence, MotionConfig, motion } from 'motion/react';
import {
  Check,
  Copy,
  Download,
  FileText,
  ShieldCheck,
  Thermometer,
  Battery,
  X,
} from 'lucide-react';
import {
  AuditReportPayload,
  buildAuditPlainTextSummary,
  buildPrintableAuditHtml,
  computeAuditReportSummary,
} from '../utils/auditReportGenerator';
import { downloadTextFile } from '../utils/scriptGenerator';
import { useProcessNotification } from './ProcessNotificationContext';

interface DeviceAuditReportModalProps {
  isOpen: boolean;
  onClose: () => void;
  payload: AuditReportPayload;
}

export const DeviceAuditReportModal: React.FC<DeviceAuditReportModalProps> = ({
  isOpen,
  onClose,
  payload,
}) => {
  const { notifyQuickProcess } = useProcessNotification();
  const [copiedText, setCopiedText] = useState(false);

  const summary = useMemo(
    () => computeAuditReportSummary(payload),
    [payload]
  );

  const handleDownloadHtmlReport = () => {
    const html = buildPrintableAuditHtml(payload);
    const stamp = new Date().toISOString().slice(0, 10);
    const safePrefix = payload.deviceInfo?.modelName
      ? payload.deviceInfo.modelName
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, '-')
          .replace(/^-|-$/g, '')
      : payload.model;
    const filename = `laporan-audit-hp-${safePrefix || 'android'}-${stamp}.html`;
    downloadTextFile(filename, html, 'text/html;charset=utf-8');
    notifyQuickProcess(
      'Ekspor Laporan Audit HP',
      'Menyusun metrik baterai, suhu, FPS & keamanan...',
      `Mengunduh ${filename}...`,
      'Laporan HTML siap buka & cetak PDF berhasil diunduh.'
    );
  };

  const handleCopyTextSummary = async () => {
    const text = buildAuditPlainTextSummary(payload);
    try {
      await navigator.clipboard.writeText(text);
      setCopiedText(true);
      window.setTimeout(() => setCopiedText(false), 2000);
      notifyQuickProcess(
        'Salin Ringkasan Audit',
        'Menyiapkan ringkasan kondisi perangkat...',
        'Menyalin ke clipboard...',
        'Ringkasan audit berhasil disalin.'
      );
    } catch {
      // Clipboard blocked
    }
  };

  const statusTone =
    summary.overallStatus === 'Prima'
      ? 'text-emerald-300 border-emerald-500/45 bg-emerald-500/10'
      : summary.overallStatus === 'Perlu Perhatian'
      ? 'text-amber-300 border-amber-500/45 bg-amber-500/10'
      : 'text-red-300 border-red-500/45 bg-red-500/10';

  return (
    <MotionConfig reducedMotion="user">
      <AnimatePresence>
        {isOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.14 }}
            onClick={onClose}
            className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
          >
            <motion.div
              role="dialog"
              aria-modal="true"
              aria-label="Laporan Audit HP & Keamanan"
              initial={{ opacity: 0, y: 12, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 8, scale: 0.98 }}
              transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-2xl rounded-2xl border border-slate-700/90 bg-[#0D1018] shadow-2xl overflow-hidden"
            >
              <div className="flex items-start justify-between gap-3 px-5 py-4 border-b border-slate-800">
                <div>
                  <div className="flex items-center gap-2 text-xs font-semibold text-amber-300">
                    <FileText className="w-4 h-4" />
                    <span>Laporan Audit HP &amp; Keamanan</span>
                  </div>
                  <h3 className="text-base font-display font-bold text-slate-50 mt-1">
                    {summary.deviceTitle}
                  </h3>
                  <p className="text-xs text-slate-400 mt-0.5">
                    {summary.socLabel} · {summary.androidLabel}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <span
                    className={`px-2.5 py-1 rounded-md border text-[11px] font-semibold whitespace-nowrap ${statusTone}`}
                  >
                    Status: {summary.overallStatus}
                  </span>
                  <button
                    type="button"
                    onClick={onClose}
                    aria-label="Tutup modal laporan audit"
                    className="p-1.5 rounded-lg text-slate-400 hover:text-slate-100 hover:bg-slate-800 cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>

              <div className="p-5 space-y-4 max-h-[68vh] overflow-y-auto">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div className="p-3.5 rounded-xl border border-slate-800 bg-[#0B0E15] space-y-1">
                    <div className="flex items-center justify-between text-[11px] text-slate-400">
                      <span>Kesehatan Baterai</span>
                      <Battery className="w-3.5 h-3.5 text-emerald-400" />
                    </div>
                    <div className="text-xl font-display font-bold font-mono tabular-nums text-emerald-400">
                      {summary.batteryHealthPct !== null
                        ? `${summary.batteryHealthPct}%`
                        : 'Belum Scan'}
                    </div>
                    <div className="text-[11px] font-mono tabular-nums text-slate-400">
                      {summary.batteryEstMah !== null
                        ? `${summary.batteryEstMah.toLocaleString('id-ID')} / ${summary.batteryDesignMah.toLocaleString('id-ID')} mAh`
                        : `Desain ${summary.batteryDesignMah.toLocaleString('id-ID')} mAh`}
                    </div>
                  </div>

                  <div className="p-3.5 rounded-xl border border-slate-800 bg-[#0B0E15] space-y-1">
                    <div className="flex items-center justify-between text-[11px] text-slate-400">
                      <span>Puncak Suhu &amp; FPS</span>
                      <Thermometer className="w-3.5 h-3.5 text-amber-400" />
                    </div>
                    <div className="text-xl font-display font-bold font-mono tabular-nums text-amber-300">
                      {summary.peakSocTempC !== null
                        ? `${summary.peakSocTempC.toFixed(1)} °C`
                        : summary.peakBatteryTempC !== null
                        ? `${summary.peakBatteryTempC.toFixed(1)} °C`
                        : '-'}
                    </div>
                    <div className="text-[11px] font-mono tabular-nums text-slate-400">
                      Batas {payload.thermalThresholdC.toFixed(1)}°C ·{' '}
                      {summary.avgFps !== null ? `${summary.avgFps} FPS` : 'FPS -'}
                    </div>
                  </div>

                  <div className="p-3.5 rounded-xl border border-slate-800 bg-[#0B0E15] space-y-1">
                    <div className="flex items-center justify-between text-[11px] text-slate-400">
                      <span>Audit Spyware &amp; Izin</span>
                      <ShieldCheck className="w-3.5 h-3.5 text-sky-400" />
                    </div>
                    <div className="text-xl font-display font-bold font-mono tabular-nums text-slate-100">
                      {summary.highRiskAppsCount} Tinggi
                    </div>
                    <div className="text-[11px] font-mono tabular-nums text-slate-400">
                      {summary.mediumRiskAppsCount} Sedang · {summary.sideloadedCount} Sideload
                    </div>
                  </div>
                </div>

                <div className="p-3.5 rounded-xl border border-slate-800 bg-[#0B0E15] text-xs space-y-1.5 text-slate-300">
                  <div className="font-semibold text-slate-100">
                    Isi Berkas Laporan Siap Cetak (.HTML → Save as PDF)
                  </div>
                  <p className="text-[11px] text-slate-400 leading-relaxed">
                    Berkas HTML disusun mandiri dengan tata letak cetak A4 yang rapi mencakup identitas perangkat, perbandingan kapasitas baterai asli (mAh), siklus pengisian, protokol charger, riwayat risiko spyware, dan daftar konsumsi baterai teratas. Buka file di browser lalu tekan <span className="font-mono text-slate-200">Ctrl + P</span> untuk menyimpannya sebagai PDF.
                  </p>
                </div>
              </div>

              <div className="px-5 py-3.5 border-t border-slate-800 bg-[#0B0E15] flex flex-wrap items-center justify-between gap-2.5">
                <button
                  type="button"
                  onClick={handleCopyTextSummary}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg border border-slate-700 bg-[#12161F] text-slate-200 hover:border-amber-400/70 transition-colors cursor-pointer"
                >
                  {copiedText ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-emerald-400" />
                      <span>Ringkasan Tersalin!</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" />
                      <span>Salin Ringkasan Teks</span>
                    </>
                  )}
                </button>

                <button
                  type="button"
                  onClick={handleDownloadHtmlReport}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg bg-amber-400 text-slate-950 hover:bg-amber-300 transition-colors cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Unduh Laporan (.HTML / Siap PDF)</span>
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </MotionConfig>
  );
};
