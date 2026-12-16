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
  HardDrive,
  FolderX,
  Layers,
  PackagePlus,
  X,
} from 'lucide-react';
import { CLEAN_REPLACEMENT_APPS } from '../data/pocoPackages';
import { formatBytes } from '../utils/apkBackupDb';
import {
  ParsedApkBundleItem,
  parseDroppedOrSelectedApkFiles,
} from '../utils/splitApkParser';
import { LargeSdcardFile } from '../utils/webAdb';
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
  largeFiles: LargeSdcardFile[] | null;
  emptyFolders: string[] | null;
  lastCacheTrimResult: string | null;
  onScanJunk: () => void;
  onCleanJunkPaths: (paths: string[]) => void;
  onScanLargeFiles: (minSizeMb: number) => void;
  onDownloadLargeFile: (file: LargeSdcardFile) => void;
  onDeleteLargeFile: (file: LargeSdcardFile) => void;
  onTrimAllCaches: () => void;
  onScanEmptyFolders: () => void;
  onDeleteEmptyFolders: (paths: string[]) => void;
  onBatchInstallApks: (files: FileList) => Promise<
    Array<{ filename: string; ok: boolean; message: string }>
  >;
  onBatchInstallApkBundles?: (bundles: ParsedApkBundleItem[]) => Promise<
    Array<{ filename: string; ok: boolean; message: string }>
  >;
}

export const JunkAndSideloaderPanel: React.FC<JunkAndSideloaderPanelProps> = ({
  isUsbConnected,
  isExecuting,
  junkItems,
  largeFiles,
  emptyFolders,
  lastCacheTrimResult,
  onScanJunk,
  onCleanJunkPaths,
  onScanLargeFiles,
  onDownloadLargeFile,
  onDeleteLargeFile,
  onTrimAllCaches,
  onScanEmptyFolders,
  onDeleteEmptyFolders,
  onBatchInstallApks,
  onBatchInstallApkBundles,
}) => {
  const { notifyQuickProcess, confirmAction } = useProcessNotification();
  const [selectedPaths, setSelectedPaths] = useState<string[]>([]);
  const [minLargeMb, setMinLargeMb] = useState<number>(50);
  const apkInputRef = useRef<HTMLInputElement | null>(null);
  const [isDraggingApk, setIsDraggingApk] = useState(false);
  const [isParsingBundles, setIsParsingBundles] = useState(false);
  const [queuedBundles, setQueuedBundles] = useState<ParsedApkBundleItem[]>([]);
  const [bundleWarnings, setBundleWarnings] = useState<string[]>([]);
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

  const enqueueIncomingFiles = async (files: FileList | File[]) => {
    const arr = Array.from(files);
    if (arr.length === 0) return;
    setIsParsingBundles(true);
    setBundleWarnings([]);
    try {
      const { items, warnings } = await parseDroppedOrSelectedApkFiles(arr);
      if (warnings.length > 0) {
        setBundleWarnings(warnings);
      }
      if (items.length > 0) {
        setQueuedBundles((prev) => {
          const map = new Map<string, ParsedApkBundleItem>();
          for (const existing of prev) {
            map.set(existing.bundleName, existing);
          }
          for (const next of items) {
            map.set(next.bundleName, next);
          }
          return Array.from(map.values()).slice(0, 20);
        });
      }
    } finally {
      setIsParsingBundles(false);
    }
  };

  const handleFilesSelected = async (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;
    await enqueueIncomingFiles(files);
    e.target.value = '';
  };

  const handleDropApkFiles = async (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDraggingApk(false);
    if (e.dataTransfer?.files && e.dataTransfer.files.length > 0) {
      await enqueueIncomingFiles(e.dataTransfer.files);
    }
  };

  const handleInstallQueuedBundles = async () => {
    if (!isUsbConnected || isExecuting || queuedBundles.length === 0) return;
    if (onBatchInstallApkBundles) {
      const results = await onBatchInstallApkBundles(queuedBundles);
      setInstallResults(results);
      const failedNames = new Set(
        results.filter((r) => !r.ok).map((r) => r.filename)
      );
      setQueuedBundles((prev) =>
        prev.filter((item) => failedNames.has(item.bundleName))
      );
      return;
    }

    // Legacy fallback for single .apk FileList if bundle handler isn't provided
    const dt = new DataTransfer();
    queuedBundles.forEach((b) => {
      const split = b.splits[0];
      if (split) {
        dt.items.add(
          new File([new Uint8Array(split.data)], split.filename, {
            type: 'application/vnd.android.package-archive',
          })
        );
      }
    });
    const results = await onBatchInstallApks(dt.files);
    setInstallResults(results);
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
            Hubungkan USB untuk memindai ukuran folder sampah langsung dari perangkat Android Anda, atau unduh skrip pembersih otomatis di atas.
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

      {/* Section 1B: Large File Hunter */}
      <div className="border border-slate-800 bg-[#0D1018] rounded-xl p-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3 pb-3 border-b border-slate-800/80">
          <div>
            <h2 className="text-base font-semibold text-slate-100 flex items-center gap-2">
              <HardDrive className="w-4 h-4 text-sky-400" />
              <span>Pemburu File Jumbo &amp; Pemakan Memori (/sdcard)</span>
            </h2>
            <p className="text-xs text-slate-400 mt-1 max-w-2xl leading-relaxed">
              Temukan video besar, arsip WhatsApp/Telegram, atau file APK lawas di penyimpanan internal perangkat Android yang diam-diam memenuhi memori, lalu pindahkan ke PC atau hapus aman.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <div className="inline-flex p-1 bg-[#0B0E15] border border-slate-800 rounded-lg">
              {[20, 50, 100, 250].map((mb) => (
                <button
                  key={mb}
                  type="button"
                  onClick={() => setMinLargeMb(mb)}
                  className={`px-2.5 py-1 text-[11px] font-semibold rounded transition-colors cursor-pointer ${
                    minLargeMb === mb
                      ? 'bg-sky-400 text-slate-950'
                      : 'text-slate-400 hover:text-slate-100'
                  }`}
                >
                  &gt;{mb} MB
                </button>
              ))}
            </div>
            <button
              type="button"
              disabled={!isUsbConnected || isExecuting}
              onClick={() => onScanLargeFiles(minLargeMb)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg bg-sky-400 text-slate-950 hover:bg-sky-300 transition-colors cursor-pointer disabled:opacity-45 whitespace-nowrap"
            >
              <Search className="w-3.5 h-3.5" />
              <span>Pindai File &gt;{minLargeMb} MB</span>
            </button>
          </div>
        </div>

        {!isUsbConnected ? (
          <p className="text-xs text-slate-400">
            Hubungkan USB untuk memindai file berukuran jumbo di penyimpanan internal perangkat Android.
          </p>
        ) : largeFiles === null ? (
          <p className="text-xs text-slate-400">
            Pilih batas ukuran minimum di atas lalu klik &ldquo;Pindai File&rdquo; untuk mengurutkan 45 file terbesar di <code className="font-mono text-amber-300">/sdcard</code>.
          </p>
        ) : largeFiles.length === 0 ? (
          <div className="py-4 text-xs text-emerald-400 font-medium">
            Tidak ditemukan file di atas {minLargeMb} MB di penyimpanan internal.
          </div>
        ) : (
          <div className="space-y-2.5">
            <div className="text-xs text-slate-300 tabular-nums">
              Ditemukan {largeFiles.length} file (&gt;{minLargeMb} MB) · Total:{' '}
              <strong className="text-amber-300">
                {formatBytes(
                  largeFiles.reduce((acc, item) => acc + item.sizeBytes, 0)
                )}
              </strong>
            </div>
            <div className="divide-y divide-slate-800/80 border border-slate-800 rounded-lg max-h-80 overflow-y-auto bg-[#0B0E15]">
              {largeFiles.map((file) => (
                <div
                  key={file.path}
                  className="p-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5 hover:bg-slate-800/25"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-baseline gap-x-2">
                      <span className="text-xs font-semibold text-slate-100 break-all">
                        {file.name}
                      </span>
                      <span className="text-[11px] font-mono text-amber-300 tabular-nums shrink-0">
                        {formatBytes(file.sizeBytes)}
                      </span>
                      <span className="text-[11px] text-sky-400">
                        · {file.folderGroup}
                      </span>
                    </div>
                    <div className="text-[11px] font-mono text-slate-400 truncate">
                      {file.path}
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      disabled={isExecuting}
                      onClick={() => onDownloadLargeFile(file)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-semibold rounded-md bg-slate-100 text-slate-950 hover:bg-white transition-colors disabled:opacity-45 cursor-pointer whitespace-nowrap"
                    >
                      <Download className="w-3 h-3" />
                      <span>Unduh</span>
                    </button>
                    <button
                      type="button"
                      disabled={isExecuting}
                      onClick={() => onDeleteLargeFile(file)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-semibold rounded-md border border-red-500/40 bg-red-500/10 text-red-300 hover:bg-red-500/20 transition-colors disabled:opacity-45 cursor-pointer whitespace-nowrap"
                    >
                      <Trash2 className="w-3 h-3" />
                      <span>Hapus</span>
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Section 1C: Global App Cache Trimmer & Empty Folder Sweeper */}
      <div className="border border-slate-800 bg-[#0D1018] rounded-xl p-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3 pb-3 border-b border-slate-800/80">
          <div>
            <h2 className="text-base font-semibold text-slate-100 flex items-center gap-2">
              <Layers className="w-4 h-4 text-emerald-400" />
              <span>Sapu Bersih Cache Global &amp; Folder Kosong (/sdcard)</span>
            </h2>
            <p className="text-xs text-slate-400 mt-1 max-w-2xl leading-relaxed">
              Pangkas cache sementara seluruh aplikasi sekaligus lewat perintah sistem <code className="font-mono text-amber-300">pm trim-caches</code> tanpa menghapus data login, serta bersihkan folder kosong sisa aplikasi lama.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              disabled={!isUsbConnected || isExecuting}
              onClick={onTrimAllCaches}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg bg-emerald-400 text-slate-950 hover:bg-emerald-300 transition-colors cursor-pointer disabled:opacity-45 whitespace-nowrap"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>Sapu Cache Semua App</span>
            </button>
            <button
              type="button"
              disabled={!isUsbConnected || isExecuting}
              onClick={onScanEmptyFolders}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg border border-slate-700 bg-[#0B0E15] text-slate-200 hover:border-amber-400/70 transition-colors cursor-pointer disabled:opacity-45 whitespace-nowrap"
            >
              <FolderX className="w-3.5 h-3.5 text-amber-400" />
              <span>Pindai Folder Kosong</span>
            </button>
          </div>
        </div>

        {lastCacheTrimResult && (
          <div className="p-3 rounded-lg bg-emerald-500/10 border border-emerald-500/35 text-xs text-emerald-300">
            {lastCacheTrimResult}
          </div>
        )}

        {!isUsbConnected ? (
          <p className="text-xs text-slate-400">
            Hubungkan USB untuk menyapu cache global aplikasi dan memindai folder kosong di memori HP.
          </p>
        ) : emptyFolders === null ? (
          <p className="text-xs text-slate-400">
            Klik &ldquo;Pindai Folder Kosong&rdquo; untuk menemukan direktori kosong (<code className="font-mono text-amber-300">0 byte</code>) yang mengotori penyimpanan internal.
          </p>
        ) : emptyFolders.length === 0 ? (
          <div className="py-2 text-xs text-emerald-400 font-medium">
            Bersih! Tidak ditemukan folder kosong pada kedalaman standar di /sdcard.
          </div>
        ) : (
          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs text-slate-300 tabular-nums">
                Ditemukan {emptyFolders.length} folder kosong di /sdcard
              </span>
              <button
                type="button"
                disabled={isExecuting}
                onClick={() => onDeleteEmptyFolders(emptyFolders)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg bg-red-500 text-white hover:bg-red-400 transition-colors disabled:opacity-45 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Hapus Semua ({emptyFolders.length})</span>
              </button>
            </div>
            <div className="divide-y divide-slate-800/80 border border-slate-800 rounded-lg max-h-52 overflow-y-auto bg-[#0B0E15] px-3">
              {emptyFolders.map((folderPath) => (
                <div
                  key={folderPath}
                  className="py-2 flex items-center justify-between gap-2 text-xs font-mono text-slate-300"
                >
                  <span className="truncate">{folderPath}</span>
                  <span className="text-[11px] text-slate-500 shrink-0">kosong</span>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Section 2: Clean Replacement Apps + Batch Drag-and-Drop APK / Split-APK Sideloader */}
      <div className="border border-slate-800 bg-[#0D1018] rounded-xl p-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3 pb-3 border-b border-slate-800/80">
          <div>
            <h2 className="text-base font-semibold text-slate-100 flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-amber-400" />
              <span>
                Batch Drag-and-Drop APK &amp; Split-APKs (.apkm / .xapk / .apks)
              </span>
            </h2>
            <p className="text-xs text-slate-400 mt-1 max-w-2xl leading-relaxed">
              Seret dan lepas banyak file <code className="font-mono text-amber-300">.apk</code> maupun bundel Split-APK (<code className="font-mono text-amber-300">.apkm</code>, <code className="font-mono text-amber-300">.xapk</code>, <code className="font-mono text-amber-300">.apks</code>) langsung dari komputer untuk diekstrak di browser lalu dipasang ke HP lewat sesi <code className="font-mono text-slate-300">pm install-create</code> WebUSB.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              disabled={isExecuting || isParsingBundles}
              onClick={() => apkInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg border border-slate-700 bg-[#0B0E15] text-slate-100 hover:border-amber-400/70 transition-colors disabled:opacity-45 cursor-pointer whitespace-nowrap"
            >
              <Upload className="w-3.5 h-3.5 text-amber-400" />
              <span>Pilih File (.apk/.apkm/.xapk)</span>
            </button>
            <input
              ref={apkInputRef}
              type="file"
              accept=".apk,.apkm,.xapk,.apks"
              multiple
              onChange={handleFilesSelected}
              className="hidden"
            />
          </div>
        </div>

        {/* Interactive Drag-and-Drop Zone */}
        <div
          onDragEnter={(e) => {
            e.preventDefault();
            e.stopPropagation();
            setIsDraggingApk(true);
          }}
          onDragOver={(e) => {
            e.preventDefault();
            e.stopPropagation();
            if (!isDraggingApk) setIsDraggingApk(true);
          }}
          onDragLeave={(e) => {
            e.preventDefault();
            e.stopPropagation();
            setIsDraggingApk(false);
          }}
          onDrop={(e) => void handleDropApkFiles(e)}
          onClick={() => apkInputRef.current?.click()}
          className={`rounded-xl border-2 border-dashed p-5 text-center transition-colors cursor-pointer ${
            isDraggingApk
              ? 'border-amber-400 bg-amber-400/10'
              : 'border-slate-700/90 bg-[#090B10] hover:border-slate-500'
          }`}
        >
          <div className="flex flex-col items-center gap-1.5">
            <PackagePlus
              className={`w-7 h-7 ${
                isDraggingApk ? 'text-amber-300' : 'text-slate-400'
              }`}
            />
            <div className="text-xs font-semibold text-slate-100">
              {isParsingBundles
                ? 'Membongkar arsip Split-APK (.apkm / .xapk)...'
                : isDraggingApk
                ? 'Lepaskan file di sini untuk masuk ke antrean instalasi!'
                : 'Seret & lepas file .APK, .APKM, .XAPK, atau .APKS ke kotak ini'}
            </div>
            <div className="text-[11px] text-slate-400">
              Mendukung multi-file batch, bundel APKMirror (.apkm), dan APKPure (.xapk) hingga 1 GB per bundel.
            </div>
          </div>
        </div>

        {bundleWarnings.length > 0 && (
          <div className="p-3 rounded-lg border border-amber-500/40 bg-amber-500/10 space-y-1 text-xs text-amber-200">
            {bundleWarnings.map((w, idx) => (
              <div key={idx} className="flex items-start gap-2">
                <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5 text-amber-400" />
                <span>{w}</span>
              </div>
            ))}
          </div>
        )}

        {queuedBundles.length > 0 && (
          <div className="p-3.5 rounded-xl border border-slate-800 bg-[#0B0E15] space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-xs font-semibold text-slate-100 tabular-nums">
                Antrean Instalasi Siap Pasang ({queuedBundles.length} bundel/APK ·{' '}
                {formatBytes(
                  queuedBundles.reduce((sum, b) => sum + b.totalBytes, 0)
                )}
                )
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={isExecuting}
                  onClick={() => setQueuedBundles([])}
                  className="px-2.5 py-1.5 text-[11px] font-medium rounded-lg border border-slate-700 text-slate-300 hover:border-slate-500 disabled:opacity-40 cursor-pointer"
                >
                  Kosongkan Antrean
                </button>
                <button
                  type="button"
                  disabled={!isUsbConnected || isExecuting || isParsingBundles}
                  onClick={() => void handleInstallQueuedBundles()}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold rounded-lg bg-amber-400 text-slate-950 hover:bg-amber-300 disabled:opacity-45 cursor-pointer whitespace-nowrap"
                >
                  <Upload className="w-3.5 h-3.5" />
                  <span>
                    {isUsbConnected
                      ? `Instal Semua Antrean (${queuedBundles.length})`
                      : 'Hubungkan USB untuk Instal'}
                  </span>
                </button>
              </div>
            </div>

            <div className="divide-y divide-slate-800/80 max-h-56 overflow-y-auto">
              {queuedBundles.map((bundle) => (
                <div
                  key={bundle.id}
                  className="py-2.5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 text-xs"
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`px-1.5 py-0.5 rounded text-[10px] font-semibold uppercase ${
                          bundle.kind === 'split-bundle'
                            ? 'bg-sky-500/15 text-sky-300 border border-sky-500/30'
                            : 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30'
                        }`}
                      >
                        {bundle.kind === 'split-bundle'
                          ? `Split Bundle (${bundle.splits.length} APK)`
                          : 'Single APK'}
                      </span>
                      <span className="font-mono font-semibold text-slate-100 truncate">
                        {bundle.bundleName}
                      </span>
                      <span className="text-slate-400 tabular-nums">
                        {formatBytes(bundle.totalBytes)}
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-400 font-mono truncate">
                      {bundle.packageId ? `${bundle.packageId} · ` : ''}
                      {bundle.splits.map((s) => s.filename).join(', ')}
                    </div>
                  </div>

                  <button
                    type="button"
                    disabled={isExecuting}
                    onClick={() =>
                      setQueuedBundles((prev) =>
                        prev.filter((item) => item.id !== bundle.id)
                      )
                    }
                    className="self-start sm:self-center p-1.5 rounded-md border border-slate-800 text-slate-400 hover:text-rose-400 hover:border-rose-500/40 cursor-pointer shrink-0"
                    title="Hapus dari antrean"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        {installResults.length > 0 && (
          <div className="space-y-1.5 p-3 rounded-lg bg-[#080A0F] border border-slate-800">
            <div className="text-xs font-semibold text-slate-200 mb-1">
              Hasil Sideload APK / Split-APK:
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
