import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Download,
  FileWarning,
  Pause,
  Play,
  RefreshCw,
  Search,
  Trash2,
  Usb,
} from 'lucide-react';
import { LogcatEntry } from '../utils/webAdb';
import { downloadTextFile } from '../utils/scriptGenerator';
import { useProcessNotification } from './ProcessNotificationContext';

type LogFilterLevel = 'all' | 'warn-plus' | 'error-fatal' | 'crash-only';

interface LogcatViewerPanelProps {
  isUsbConnected: boolean;
  isExecuting: boolean;
  entries: LogcatEntry[] | null;
  onConnectUsb: () => void;
  onFetchLogcat: (silent?: boolean) => Promise<void> | void;
  onClearLogcat: () => Promise<void> | void;
}

export const LogcatViewerPanel: React.FC<LogcatViewerPanelProps> = ({
  isUsbConnected,
  isExecuting,
  entries,
  onConnectUsb,
  onFetchLogcat,
  onClearLogcat,
}) => {
  const { confirmAction, notifyQuickProcess } = useProcessNotification();
  const [levelFilter, setLevelFilter] = useState<LogFilterLevel>('error-fatal');
  const [query, setQuery] = useState('');
  const [isAutoLive, setIsAutoLive] = useState(false);

  useEffect(() => {
    if (!isUsbConnected || !isAutoLive) return;
    const id = window.setInterval(() => {
      if (!isExecuting) {
        onFetchLogcat(true);
      }
    }, 2500);
    return () => window.clearInterval(id);
  }, [isUsbConnected, isAutoLive, isExecuting, onFetchLogcat]);

  const crashEntries = useMemo(
    () => (entries ?? []).filter((e) => e.isCrash),
    [entries]
  );

  const filteredEntries = useMemo(() => {
    const q = query.trim().toLowerCase();
    return (entries ?? []).filter((item) => {
      if (levelFilter === 'crash-only' && !item.isCrash) return false;
      if (
        levelFilter === 'error-fatal' &&
        item.level !== 'E' &&
        item.level !== 'F' &&
        !item.isCrash
      ) {
        return false;
      }
      if (
        levelFilter === 'warn-plus' &&
        item.level !== 'W' &&
        item.level !== 'E' &&
        item.level !== 'F' &&
        !item.isCrash
      ) {
        return false;
      }
      if (!q) return true;
      return (
        item.tag.toLowerCase().includes(q) ||
        item.message.toLowerCase().includes(q) ||
        item.pid.includes(q)
      );
    });
  }, [entries, levelFilter, query]);

  const handleExportTxt = async () => {
    if (!filteredEntries.length) return;
    const confirmed = await confirmAction({
      title: 'Ekspor Hasil Logcat (.TXT)?',
      message: `Sebanyak ${filteredEntries.length} baris log sesuai filter saat ini akan disimpan sebagai file teks ke komputer Anda.`,
      confirmLabel: 'Ekspor .TXT',
    });
    if (!confirmed) return;

    const lines = [
      `ANDROID DEBLOATER PRO LIVE LOGCAT EXPORT (${new Date().toLocaleString('id-ID')})`,
      `Filter Level: ${levelFilter} | Total Baris: ${filteredEntries.length}`,
      '='.repeat(72),
      '',
      ...filteredEntries.map((e) => e.raw),
    ];
    const filename = `poco-m4-pro-logcat-${Date.now()}.txt`;
    downloadTextFile(filename, lines.join('\n'));
    notifyQuickProcess(
      'Ekspor Logcat (.TXT)',
      `Menyiapkan ${filteredEntries.length} baris log...`,
      `Menulis ${filename}...`,
      `${filename} berhasil diunduh ke komputer.`
    );
  };

  if (!isUsbConnected) {
    return (
      <div className="pt-5">
        <div className="p-6 rounded-xl border border-dashed border-slate-700 bg-[#0D1018] flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div className="space-y-1">
            <h2 className="text-sm font-semibold text-slate-100">
              Live Logcat &amp; Pelacak Crash Aplikasi
            </h2>
            <p className="text-xs text-slate-400 max-w-xl leading-relaxed">
              Hubungkan perangkat Android lewat USB untuk memantau log sistem Android secara real-time, mendeteksi penyebab aplikasi force close atau ANR setelah debloat, dan mengekspor log ke komputer.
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

  return (
    <div className="pt-5 space-y-5">
      <div className="border border-slate-800 bg-[#0D1018] rounded-xl p-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3 pb-4 border-b border-slate-800/80">
          <div>
            <div className="flex items-center gap-2 text-sm font-semibold text-slate-100">
              <FileWarning className="w-4 h-4 text-amber-400" />
              <span>Live Logcat &amp; Pelacak Crash Aplikasi (Real-Time)</span>
            </div>
            <p className="text-xs text-slate-400 mt-1 max-w-2xl">
              Pantau pesan error sistem, pelacak Force Close / ANR, dan aktivitas modul MIUI secara langsung tanpa akses root.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => onFetchLogcat(false)}
              disabled={isExecuting}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg bg-amber-400 text-slate-950 hover:bg-amber-300 transition-colors cursor-pointer disabled:opacity-50 whitespace-nowrap"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Ambil Logcat</span>
            </button>

            <button
              type="button"
              onClick={() => setIsAutoLive((v) => !v)}
              className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg border transition-colors cursor-pointer whitespace-nowrap ${
                isAutoLive
                  ? 'border-emerald-500/60 bg-emerald-500/15 text-emerald-300'
                  : 'border-slate-700 bg-[#0B0E15] text-slate-200 hover:border-slate-500'
              }`}
            >
              {isAutoLive ? (
                <>
                  <Pause className="w-3.5 h-3.5" />
                  <span>Hentikan Live (2.5d)</span>
                </>
              ) : (
                <>
                  <Play className="w-3.5 h-3.5 text-amber-400" />
                  <span>Mode Live Auto</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={handleExportTxt}
              disabled={filteredEntries.length === 0}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg bg-slate-100 text-slate-950 hover:bg-white transition-colors disabled:opacity-45 cursor-pointer whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Ekspor .TXT</span>
            </button>

            <button
              type="button"
              onClick={() => onClearLogcat()}
              disabled={isExecuting}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-red-500/40 bg-red-500/10 text-red-300 hover:bg-red-500/20 transition-colors disabled:opacity-45 cursor-pointer whitespace-nowrap"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Bersihkan Buffer</span>
            </button>
          </div>
        </div>

        {/* Crash Alert Summary */}
        {entries && crashEntries.length > 0 && (
          <div className="p-3.5 rounded-lg border border-red-500/40 bg-red-500/10 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-semibold text-red-300">
                <AlertTriangle className="w-4 h-4 text-red-400 shrink-0" />
                <span>
                  Terdeteksi {crashEntries.length} Indikasi Crash / ANR / Fatal Error
                </span>
              </div>
              <button
                type="button"
                onClick={() => setLevelFilter('crash-only')}
                className="text-[11px] font-semibold text-amber-300 hover:underline cursor-pointer"
              >
                Tampilkan Khusus Crash
              </button>
            </div>
            <div className="text-[11px] font-mono text-red-200/90 space-y-1 max-h-24 overflow-y-auto">
              {crashEntries.slice(0, 4).map((c) => (
                <div key={c.id} className="truncate">
                  [{c.timestamp}] {c.tag}: {c.message}
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Filter Controls */}
        <div className="flex flex-col sm:flex-row gap-3 items-stretch sm:items-center justify-between">
          <div className="flex flex-wrap gap-1 p-1 bg-[#0B0E15] border border-slate-800 rounded-lg">
            {(
              [
                { id: 'error-fatal', label: 'Error & Fatal' },
                { id: 'warn-plus', label: 'Warning+' },
                { id: 'crash-only', label: 'Crash / ANR' },
                { id: 'all', label: 'Semua Log' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setLevelFilter(opt.id)}
                className={`px-2.5 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                  levelFilter === opt.id
                    ? 'bg-amber-400 text-slate-950'
                    : 'text-slate-400 hover:text-slate-100'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <div className="relative flex-1 max-w-sm">
            <Search className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Cari tag, pesan, atau nama paket..."
              className="w-full pl-8 pr-3 py-2 text-xs bg-[#0B0E15] border border-slate-800 rounded-lg text-slate-100 placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-amber-400"
            />
          </div>
        </div>

        {/* Log Output Table */}
        {!entries ? (
          <div className="py-8 text-center text-xs text-slate-400">
            Klik &ldquo;Ambil Logcat&rdquo; atau aktifkan &ldquo;Mode Live Auto&rdquo; untuk membaca 300 entri log terbaru dari perangkat Android.
          </div>
        ) : filteredEntries.length === 0 ? (
          <div className="py-8 text-center text-xs text-slate-400">
            Tidak ada baris log yang cocok dengan filter ({entries.length} entri terbaca). Coba ubah filter ke &ldquo;Semua Log&rdquo;.
          </div>
        ) : (
          <div className="rounded-lg border border-slate-800 bg-[#07090D] max-h-[420px] overflow-y-auto divide-y divide-slate-800/70 font-mono text-[11px]">
            {filteredEntries.map((item) => {
              const levelStyle =
                item.isCrash || item.level === 'F'
                  ? 'text-red-400 bg-red-500/15 border-red-500/40'
                  : item.level === 'E'
                  ? 'text-red-300 bg-red-500/10 border-red-500/30'
                  : item.level === 'W'
                  ? 'text-amber-300 bg-amber-400/10 border-amber-400/30'
                  : 'text-slate-400 bg-slate-800/60 border-slate-700';

              return (
                <div
                  key={item.id}
                  className={`px-3 py-2 flex flex-col sm:flex-row sm:items-start gap-2 ${
                    item.isCrash ? 'bg-red-500/[0.06]' : ''
                  }`}
                >
                  <div className="flex items-center gap-2 shrink-0">
                    <span
                      className={`px-1.5 py-0.5 text-[10px] font-bold rounded border ${levelStyle}`}
                    >
                      {item.isCrash ? 'CRASH' : item.level}
                    </span>
                    <span className="text-slate-500 tabular-nums">
                      {item.timestamp}
                    </span>
                    <span className="text-sky-300 max-w-[160px] truncate">
                      {item.tag}
                    </span>
                  </div>
                  <div className="text-slate-200 break-words leading-relaxed flex-1">
                    {item.message}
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
