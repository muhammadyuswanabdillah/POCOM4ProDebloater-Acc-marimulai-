import React, { useRef, useState } from 'react';
import {
  Trash2,
  Search,
  Download,
  Upload,
  ExternalLink,
  CheckCircle2,
  AlertCircle,
  Sparkles,
} from 'lucide-react';
import { CLEAN_REPLACEMENT_APPS } from '../data/pocoPackages';
import { formatBytes } from '../utils/apkBackupDb';
import {
  downloadTextFile,
  generateJunkCleanScript,
} from '../utils/scriptGenerator';
import { useProcessNotification } from './ProcessNotificationContext';
import { isSafeHttpsUrl } from '../utils/security';

export interface JunkFolderItem {
  path: string;
  label: string;
  kind: 'log' | 'orphan';
  sizeKb: number;
}

interface JunkAndSideloaderPanelProps {
  isUsbConnected: boolean;
  isExecuting: boolean;
  junkItems: JunkFolderItem[] | null;
  onScanJunk: () => void;
  onCleanJunkPaths: (paths: string[]) => void;
  onBatchInstallApks: (files: FileList) => Promise<
    Array<{ filename: string; ok: boolean; message: string }>
  >;
}

export const JunkAndSideloaderPanel: React.FC<JunkAndSideloaderPanelProps> = ({
  isUsbConnected,
  isExecuting,
  junkItems,
  onScanJunk,
  onCleanJunkPaths,
  onBatchInstallApks,
}) => {
  const { notifyQuickProcess, confirmAction } = useProcessNotification();
  const [selectedPaths, setSelectedPaths] = useState<string[]>([]);
  const apkInputRef = useRef<HTMLInputElement | null>(null);
  const [installResults, setInstallResults] = useState<
    Array<{ filename: string; ok: boolean; message: string }>
  >([]);

  const handleScanClick = () => {
    onScanJunk();
  };

  // Keep selectedPaths synced when junkItems changes if empty
  const activeJunk = junkItems ?? [];
  const selectedSet = new Set(
    selectedPaths.length > 0
      ? selectedPaths
      : activeJunk.map((j) => j.path)
  );

  const totalSelectedKb = activeJunk.reduce(
    (sum, item) => (selectedSet.has(item.path) ? sum + item.sizeKb : sum),
    0
  );

  const togglePath = (path: string) => {
    const base =
      selectedPaths.length > 0 ? selectedPaths : activeJunk.map((j) => j.path);
    setSelectedPaths(
      base.includes(path) ? base.filter((p) => p !== path) : [...base, path]
    );
  };

  const handleFilesSelected = async (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;
    const results = await onBatchInstallApks(files);
    setInstallResults(results);
    e.target.value = '';
  };

  const handleDownloadJunkScript = async (format: 'bat' | 'sh') => {
    const filename = `poco-m4-pro-bersih-log.${format}`;
    const title = `Skrip Pembersih Log (.${format.toUpperCase()})`;
    const confirmed = await confirmAction({
      title: `Unduh ${title}?`,
      message:
        'Skrip pembersih folder log debug MIUI & MediaTek akan diunduh ke komputer Anda.',
      details: `File: ${filename}`,
      confirmLabel: 'Unduh Skrip',
    });
    if (!confirmed) return;

    downloadTextFile(filename, generateJunkCleanScript(format));
    notifyQuickProcess(
      title,
      'Menyiapkan skrip pembersih MIUI/MTKLog...',
      `Mengunduh ${filename}...`,
      `${filename} selesai diunduh.`
    );
  };

  return (
    <div className="pt-5 space-y-6">
      {/* Section 1: Residual & MIUI Log Cleaner */}
      <div className="border border-slate-800 bg-[#0D1018] rounded-xl p-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3 pb-3 border-b border-slate-800/80">
          <div>
            <h2 className="text-base font-semibold text-slate-100">
              Pembersih Log Debug MIUI &amp; Sisa Folder Aplikasi
            </h2>
            <p className="text-xs text-slate-400 mt-1 max-w-2xl leading-relaxed">
              Memindai folder log tersembunyi (<code className="font-mono text-amber-300">MIUI/debug_log</code>, <code className="font-mono text-amber-300">ramdump</code>, <code className="font-mono text-amber-300">mtklog</code>) serta sisa folder di <code className="font-mono text-amber-300">/sdcard/Android/data/</code> dari aplikasi yang sudah dihapus.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {isUsbConnected && (
              <>
                <button
                  type="button"
                  disabled={isExecuting}
                  onClick={handleScanClick}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg bg-amber-400 text-slate-950 hover:bg-amber-300 transition-colors cursor-pointer disabled:opacity-50 whitespace-nowrap"
                >
                  <Search className="w-3.5 h-3.5" />
                  <span>Pindai Folder Sampah</span>
                </button>
                {activeJunk.length > 0 && (
                  <button
                    type="button"
                    disabled={isExecuting || selectedSet.size === 0}
                    onClick={() => onCleanJunkPaths(Array.from(selectedSet))}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg bg-red-500 text-white hover:bg-red-400 transition-colors cursor-pointer disabled:opacity-50 whitespace-nowrap"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>
                      Hapus ({formatBytes(totalSelectedKb * 1024)})
                    </span>
                  </button>
                )}
              </>
            )}

            <button
              type="button"
              onClick={() => handleDownloadJunkScript('bat')}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg bg-slate-100 text-slate-950 hover:bg-white transition-colors cursor-pointer whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Skrip (.bat)</span>
            </button>
            <button
              type="button"
              onClick={() => handleDownloadJunkScript('sh')}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg border border-slate-700 bg-[#0B0E15] text-slate-200 hover:border-slate-500 transition-colors cursor-pointer whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Skrip (.sh)</span>
            </button>
          </div>
        </div>

        {!isUsbConnected ? (
          <p className="text-xs text-slate-400">
            Hubungkan USB untuk memindai ukuran folder sampah langsung dari POCO M4 Pro, atau unduh skrip pembersih otomatis di atas.
          </p>
        ) : junkItems === null ? (
          <p className="text-xs text-slate-400">
            Klik &ldquo;Pindai Folder Sampah&rdquo; untuk mencari log debug MediaTek/MIUI dan folder yatim di penyimpanan HP Anda.
          </p>
        ) : junkItems.length === 0 ? (
          <div className="py-4 text-xs text-emerald-400 font-medium">
            Bersih! Tidak ditemukan folder log debug MIUI/MediaTek atau sisa folder yatim.
          </div>
        ) : (
          <div className="divide-y divide-slate-800/80 border border-slate-800 rounded-lg overflow-hidden">
            {junkItems.map((item) => {
              const checked = selectedSet.has(item.path);
              return (
                <label
                  key={item.path}
                  className="p-3.5 flex items-center justify-between gap-3 hover:bg-slate-800/35 cursor-pointer"
                >
                  <div className="flex items-start gap-3 min-w-0">
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => togglePath(item.path)}
                      className="mt-0.5 w-4 h-4 rounded border-slate-600 bg-[#0B0E15] accent-amber-400 cursor-pointer"
                    />
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-slate-100">
                        {item.label}
                      </div>
                      <div className="text-[11px] font-mono text-slate-400 truncate">
                        {item.path}
                      </div>
                    </div>
                  </div>
                  <span className="text-xs font-mono font-semibold text-amber-300 tabular-nums shrink-0">
                    {formatBytes(item.sizeKb * 1024)}
                  </span>
                </label>
              );
            })}
          </div>
        )}
      </div>

      {/* Section 2: Clean Replacement Apps + Batch APK Sideloader */}
      <div className="border border-slate-800 bg-[#0D1018] rounded-xl p-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3 pb-3 border-b border-slate-800/80">
          <div>
            <h2 className="text-base font-semibold text-slate-100 flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-amber-400" />
              <span>Pengganti Aplikasi Bebas Iklan &amp; Batch APK Sideloader</span>
            </h2>
            <p className="text-xs text-slate-400 mt-1 max-w-2xl leading-relaxed">
              Setelah menghapus Mi Browser, Mi Video, Mi Music, atau Cleaner, gunakan alternatif ringan tanpa iklan di bawah, atau instal beberapa file <code className="font-mono text-amber-300">.apk</code> sekaligus dari komputer ke POCO M4 Pro lewat WebUSB.
            </p>
          </div>

          <div className="shrink-0">
            <button
              type="button"
              disabled={!isUsbConnected || isExecuting}
              onClick={() => apkInputRef.current?.click()}
              title={
                isUsbConnected
                  ? 'Pilih satu atau lebih file .apk dari komputer untuk diinstal ke HP'
                  : 'Hubungkan USB untuk menginstal file .apk langsung dari komputer'
              }
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg bg-amber-400 text-slate-950 hover:bg-amber-300 transition-colors disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer whitespace-nowrap"
            >
              <Upload className="w-3.5 h-3.5" />
              <span>Instal Massal File .APK</span>
            </button>
            <input
              ref={apkInputRef}
              type="file"
              accept=".apk"
              multiple
              onChange={handleFilesSelected}
              className="hidden"
            />
          </div>
        </div>

        {installResults.length > 0 && (
          <div className="space-y-1.5 p-3 rounded-lg bg-[#080A0F] border border-slate-800">
            <div className="text-xs font-semibold text-slate-200 mb-1">
              Hasil Sideload APK:
            </div>
            {installResults.map((res, idx) => (
              <div
                key={`${res.filename}-${idx}`}
                className="flex items-center gap-2 text-xs"
              >
                {res.ok ? (
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                ) : (
                  <AlertCircle className="w-3.5 h-3.5 text-red-400 shrink-0" />
                )}
                <span className="font-mono text-slate-200">{res.filename}</span>
                <span className="text-slate-400">— {res.message}</span>
              </div>
            ))}
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {CLEAN_REPLACEMENT_APPS.map((app) => (
            <div
              key={app.packageId}
              className="p-3.5 rounded-lg border border-slate-800 bg-[#0B0E15] flex flex-col justify-between gap-2.5"
            >
              <div>
                <div className="text-[11px] text-slate-400">
                  Pengganti {app.replaces} · {app.category}
                </div>
                <div className="text-sm font-semibold text-slate-100 mt-0.5">
                  {app.name}
                </div>
                <p className="text-xs text-slate-400 mt-1 leading-relaxed">
                  {app.note}
                </p>
              </div>
              <div className="flex items-center justify-between pt-2 border-t border-slate-800/80">
                <code className="text-[11px] font-mono text-slate-500 truncate mr-2">
                  {app.packageId}
                </code>
                {isSafeHttpsUrl(app.playStoreUrl) && (
                  <a
                    href={app.playStoreUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-xs font-medium text-amber-400 hover:text-amber-300 shrink-0"
                  >
                    <span>Play Store</span>
                    <ExternalLink className="w-3 h-3" />
                  </a>
                )}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
