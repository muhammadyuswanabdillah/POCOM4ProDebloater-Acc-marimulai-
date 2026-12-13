import React, { useMemo, useRef, useState } from 'react';
import {
  Folder,
  File as FileIcon,
  Download,
  Upload,
  ArrowUp,
  RefreshCw,
  Archive,
  Search,
  Usb,
  FolderArchive,
  Smartphone,
  HardDriveDownload,
} from 'lucide-react';
import { formatBytes } from '../utils/apkBackupDb';
import {
  downloadTextFile,
  generatePhoneMediaBackupScript,
  generatePhoneMediaRestoreScript,
} from '../utils/scriptGenerator';
import { useProcessNotification } from './ProcessNotificationContext';

export interface DeviceFileEntry {
  name: string;
  path: string;
  isDir: boolean;
  sizeBytes: number;
}

export const QUICK_MEDIA_FOLDERS: Array<{
  id: string;
  label: string;
  path: string;
  hint: string;
}> = [
  {
    id: 'dcim',
    label: 'Kamera (DCIM)',
    path: '/sdcard/DCIM',
    hint: 'Foto kamera & tangkapan layar',
  },
  {
    id: 'pictures',
    label: 'Gambar (Pictures)',
    path: '/sdcard/Pictures',
    hint: 'Screenshot, hasil edit & unduhan gambar',
  },
  {
    id: 'download',
    label: 'Unduhan (Download)',
    path: '/sdcard/Download',
    hint: 'Dokumen, PDF, APK & file browser',
  },
  {
    id: 'documents',
    label: 'Dokumen (Documents)',
    path: '/sdcard/Documents',
    hint: 'Berkas kerja & catatan lokal',
  },
  {
    id: 'whatsapp',
    label: 'Media WhatsApp',
    path: '/sdcard/Android/media/com.whatsapp/WhatsApp/Media',
    hint: 'Foto, video & dokumen kiriman WhatsApp',
  },
  {
    id: 'music',
    label: 'Musik & Audio',
    path: '/sdcard/Music',
    hint: 'Lagu & rekaman suara lokal',
  },
];

interface FileTransferPanelProps {
  isUsbConnected: boolean;
  isExecuting: boolean;
  currentPath: string;
  entries: DeviceFileEntry[] | null;
  quickFolderSizes: Record<string, number> | null;
  onConnectUsb: () => void;
  onBrowsePath: (path: string) => void;
  onScanQuickFolders: () => void;
  onDownloadSingleFile: (entry: DeviceFileEntry) => void;
  onDownloadSelectedFiles: (entries: DeviceFileEntry[]) => void;
  onBackupItemsAsTar: (
    baseDir: string,
    relativeItems: string[],
    archiveLabel: string
  ) => void;
  onUploadFilesToPhone: (targetDir: string, files: FileList) => void;
  onRestoreArchiveToPhone: (file: File) => void;
}

export const FileTransferPanel: React.FC<FileTransferPanelProps> = ({
  isUsbConnected,
  isExecuting,
  currentPath,
  entries,
  quickFolderSizes,
  onConnectUsb,
  onBrowsePath,
  onScanQuickFolders,
  onDownloadSingleFile,
  onDownloadSelectedFiles,
  onBackupItemsAsTar,
  onUploadFilesToPhone,
  onRestoreArchiveToPhone,
}) => {
  const { notifyQuickProcess, confirmAction } = useProcessNotification();
  const [search, setSearch] = useState('');
  const [selectedPaths, setSelectedPaths] = useState<string[]>([]);
  const [scriptFolders, setScriptFolders] = useState<string[]>([
    '/sdcard/DCIM',
    '/sdcard/Pictures',
    '/sdcard/Download',
    '/sdcard/Documents',
  ]);

  const uploadInputRef = useRef<HTMLInputElement | null>(null);
  const restoreTarInputRef = useRef<HTMLInputElement | null>(null);

  const visibleEntries = useMemo(() => {
    if (!entries) return [];
    const q = search.trim().toLowerCase();
    if (!q) return entries;
    return entries.filter((e) => e.name.toLowerCase().includes(q));
  }, [entries, search]);

  const selectedEntryObjects = useMemo(() => {
    if (!entries) return [];
    const set = new Set(selectedPaths);
    return entries.filter((e) => set.has(e.path));
  }, [entries, selectedPaths]);

  const selectedFilesOnly = selectedEntryObjects.filter((e) => !e.isDir);

  const toggleSelectEntry = (path: string) => {
    setSelectedPaths((prev) =>
      prev.includes(path) ? prev.filter((p) => p !== path) : [...prev, path]
    );
  };

  const handleNavigate = (nextPath: string) => {
    setSelectedPaths([]);
    setSearch('');
    onBrowsePath(nextPath);
  };

  const parentPath = useMemo(() => {
    if (currentPath === '/sdcard' || !currentPath.startsWith('/sdcard/')) {
      return null;
    }
    const parts = currentPath.split('/');
    parts.pop();
    return parts.join('/') || '/sdcard';
  }, [currentPath]);

  const toggleScriptFolder = (folderPath: string) => {
    setScriptFolders((prev) =>
      prev.includes(folderPath)
        ? prev.filter((f) => f !== folderPath)
        : [...prev, folderPath]
    );
  };

  const handleDownloadTransferScript = async (
    direction: 'backup' | 'restore',
    format: 'bat' | 'sh'
  ) => {
    if (scriptFolders.length === 0) return;
    const filename =
      direction === 'backup'
        ? `poco-backup-file-ke-pc.${format}`
        : `poco-kirim-file-ke-hp-lain.${format}`;
    const processTitle =
      direction === 'backup'
        ? `Skrip Backup File ke PC (.${format.toUpperCase()})`
        : `Skrip Kirim File ke HP Lain (.${format.toUpperCase()})`;

    const confirmed = await confirmAction({
      title: `Unduh ${processTitle}?`,
      message: `Skrip terminal ADB untuk memindahkan ${scriptFolders.length} folder terpilih akan diunduh ke komputer Anda.`,
      details: `File: ${filename}\nFolder:\n${scriptFolders.join('\n')}`,
      confirmLabel: 'Unduh Skrip',
    });
    if (!confirmed) return;

    const content =
      direction === 'backup'
        ? generatePhoneMediaBackupScript(scriptFolders, format)
        : generatePhoneMediaRestoreScript(scriptFolders, format);
    downloadTextFile(filename, content);
    notifyQuickProcess(
      processTitle,
      `Menyiapkan ${scriptFolders.length} folder ${direction === 'backup' ? 'target' : 'tujuan'}...`,
      `Menulis ${filename}...`,
      `${filename} berhasil diunduh ke komputer.`
    );
  };

  return (
    <div className="pt-5 space-y-6">
      {/* Banner Transfer Antar Perangkat */}
      <div className="p-4 rounded-xl bg-[#0D1018] border border-slate-800 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div className="space-y-1">
          <div className="text-sm font-semibold text-slate-100 flex items-center gap-2">
            <Smartphone className="w-4 h-4 text-amber-400" />
            <span>Backup File Memori HP ke PC &amp; Pindah ke Perangkat Lain</span>
          </div>
          <p className="text-xs text-slate-400 max-w-3xl leading-relaxed">
            Salin foto, video, dokumen, atau folder penuh dari memori internal perangkat Android Anda langsung ke PC sebagai file biasa atau arsip <code className="font-mono text-amber-300">.tar</code>, lalu kirim atau ekstrak kembali ke HP lain cukup lewat kabel USB tanpa MTP yang sering putus.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {!isUsbConnected ? (
            <button
              type="button"
              onClick={onConnectUsb}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg bg-amber-400 text-slate-950 hover:bg-amber-300 transition-colors cursor-pointer whitespace-nowrap"
            >
              <Usb className="w-3.5 h-3.5" />
              <span>Hubungkan USB</span>
            </button>
          ) : (
            <button
              type="button"
              disabled={isExecuting}
              onClick={() => restoreTarInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg bg-amber-400 text-slate-950 hover:bg-amber-300 transition-colors disabled:opacity-45 cursor-pointer whitespace-nowrap"
            >
              <FolderArchive className="w-3.5 h-3.5" />
              <span>Pulihkan Arsip .TAR ke HP Lain</span>
            </button>
          )}
          <input
            ref={restoreTarInputRef}
            type="file"
            accept=".tar"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) onRestoreArchiveToPhone(file);
              e.target.value = '';
            }}
            className="hidden"
          />
        </div>
      </div>

      {/* Backup Cepat Folder Penting */}
      <div className="border border-slate-800 bg-[#0D1018] rounded-xl p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <h2 className="text-sm font-semibold text-slate-100">
              Pintasan Folder Penting (Backup Cepat ke PC)
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Klik Buka untuk menelusuri isi folder, atau Backup .TAR untuk mengarsipkan seluruh folder agar mudah dipindah ke PC / HP baru.
            </p>
          </div>
          {isUsbConnected && (
            <button
              type="button"
              disabled={isExecuting}
              onClick={onScanQuickFolders}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg border border-slate-700 bg-[#0B0E15] text-slate-200 hover:border-amber-400/70 transition-colors disabled:opacity-45 cursor-pointer whitespace-nowrap self-start sm:self-auto"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Cek Ukuran Folder</span>
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {QUICK_MEDIA_FOLDERS.map((folder) => {
            const sizeKb = quickFolderSizes?.[folder.path];
            const parentDir =
              folder.path.slice(0, folder.path.lastIndexOf('/')) || '/sdcard';
            const folderName = folder.path.split('/').pop() || folder.id;

            return (
              <div
                key={folder.id}
                className="p-3.5 rounded-lg border border-slate-800 bg-[#0B0E15] flex flex-col justify-between gap-3"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-slate-100">
                      {folder.label}
                    </span>
                    {typeof sizeKb === 'number' && (
                      <span className="text-[11px] font-mono font-semibold text-amber-300 tabular-nums">
                        {formatBytes(sizeKb * 1024)}
                      </span>
                    )}
                  </div>
                  <div className="text-[11px] text-slate-400 mt-0.5">
                    {folder.hint}
                  </div>
                  <code className="block text-[10px] font-mono text-slate-500 mt-1 truncate">
                    {folder.path}
                  </code>
                </div>

                <div className="flex items-center gap-2 pt-2 border-t border-slate-800/80">
                  <button
                    type="button"
                    disabled={!isUsbConnected || isExecuting}
                    onClick={() => handleNavigate(folder.path)}
                    className="flex-1 px-2.5 py-1.5 text-xs font-medium rounded-md border border-slate-700 bg-[#0D1018] text-slate-200 hover:border-slate-500 transition-colors disabled:opacity-40 cursor-pointer whitespace-nowrap"
                  >
                    Buka Folder
                  </button>
                  <button
                    type="button"
                    disabled={!isUsbConnected || isExecuting}
                    onClick={() =>
                      onBackupItemsAsTar(parentDir, [folderName], folder.id)
                    }
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold rounded-md bg-slate-100 text-slate-950 hover:bg-white transition-colors disabled:opacity-40 cursor-pointer whitespace-nowrap"
                  >
                    <Archive className="w-3 h-3" />
                    <span>Backup .TAR</span>
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* File Browser /sdcard */}
      <div className="border border-slate-800 bg-[#0D1018] rounded-xl p-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3 pb-3 border-b border-slate-800/80">
          <div className="min-w-0">
            <div className="text-xs text-slate-400">Lokasi Memori Internal:</div>
            <div className="text-sm font-mono font-semibold text-amber-300 truncate mt-0.5">
              {currentPath}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {parentPath && (
              <button
                type="button"
                disabled={!isUsbConnected || isExecuting}
                onClick={() => handleNavigate(parentPath)}
                className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-700 bg-[#0B0E15] text-slate-200 hover:border-slate-500 transition-colors disabled:opacity-45 cursor-pointer whitespace-nowrap"
              >
                <ArrowUp className="w-3.5 h-3.5" />
                <span>Naik</span>
              </button>
            )}
            <button
              type="button"
              disabled={!isUsbConnected || isExecuting}
              onClick={() => handleNavigate(currentPath)}
              className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-700 bg-[#0B0E15] text-slate-200 hover:border-slate-500 transition-colors disabled:opacity-45 cursor-pointer whitespace-nowrap"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Muat Ulang</span>
            </button>

            <button
              type="button"
              disabled={!isUsbConnected || isExecuting}
              onClick={() => uploadInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg bg-amber-400 text-slate-950 hover:bg-amber-300 transition-colors disabled:opacity-45 cursor-pointer whitespace-nowrap"
            >
              <Upload className="w-3.5 h-3.5" />
              <span>Kirim File PC ke Sini</span>
            </button>
            <input
              ref={uploadInputRef}
              type="file"
              multiple
              onChange={(e) => {
                if (e.target.files && e.target.files.length > 0) {
                  onUploadFilesToPhone(currentPath, e.target.files);
                }
                e.target.value = '';
              }}
              className="hidden"
            />
          </div>
        </div>

        {/* Multi-selection actions */}
        {isUsbConnected && (
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={`Filter file di ${currentPath}...`}
                className="w-full pl-9 pr-3 py-2 text-xs bg-[#0B0E15] border border-slate-800 rounded-lg text-slate-100 placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-amber-400"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={selectedFilesOnly.length === 0 || isExecuting}
                onClick={() => onDownloadSelectedFiles(selectedFilesOnly)}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg bg-slate-100 text-slate-950 hover:bg-white transition-colors disabled:opacity-40 cursor-pointer whitespace-nowrap"
              >
                <HardDriveDownload className="w-3.5 h-3.5" />
                <span>Unduh File ({selectedFilesOnly.length})</span>
              </button>

              <button
                type="button"
                disabled={selectedEntryObjects.length === 0 || isExecuting}
                onClick={() =>
                  onBackupItemsAsTar(
                    currentPath,
                    selectedEntryObjects.map((e) => e.name),
                    currentPath.split('/').pop() || 'pilihan'
                  )
                }
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg border border-slate-700 bg-[#0B0E15] text-slate-200 hover:border-amber-400/70 transition-colors disabled:opacity-40 cursor-pointer whitespace-nowrap"
              >
                <Archive className="w-3.5 h-3.5" />
                <span>Arsipkan Terpilih (.TAR)</span>
              </button>
            </div>
          </div>
        )}

        {!isUsbConnected ? (
          <div className="py-8 text-center text-xs text-slate-400">
            Hubungkan perangkat Android Anda lewat USB untuk menelusuri folder memori internal, mengunduh file ke PC, atau mengirim file ke perangkat lain.
          </div>
        ) : entries === null ? (
          <div className="py-8 text-center text-xs text-slate-400">
            Klik &ldquo;Muat Ulang&rdquo; atau salah satu Pintasan Folder di atas untuk menampilkan isi memori HP.
          </div>
        ) : visibleEntries.length === 0 ? (
          <div className="py-8 text-center text-xs text-slate-400">
            Folder kosong atau tidak ada file yang cocok dengan pencarian.
          </div>
        ) : (
          <div className="divide-y divide-slate-800/80 border border-slate-800 rounded-lg overflow-hidden max-h-96 overflow-y-auto">
            {visibleEntries.map((entry) => {
              const checked = selectedPaths.includes(entry.path);
              return (
                <div
                  key={entry.path}
                  className="px-3.5 py-2.5 flex items-center justify-between gap-3 hover:bg-slate-800/35 transition-colors"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleSelectEntry(entry.path)}
                      aria-label={`Pilih ${entry.name}`}
                      className="w-4 h-4 rounded border-slate-600 bg-[#0B0E15] accent-amber-400 cursor-pointer shrink-0"
                    />

                    {entry.isDir ? (
                      <button
                        type="button"
                        onClick={() => handleNavigate(entry.path)}
                        className="flex items-center gap-2 text-left min-w-0 cursor-pointer group"
                      >
                        <Folder className="w-4 h-4 text-amber-400 shrink-0" />
                        <span className="text-xs font-semibold text-slate-100 group-hover:text-amber-300 truncate">
                          {entry.name}
                        </span>
                      </button>
                    ) : (
                      <div className="flex items-center gap-2 min-w-0">
                        <FileIcon className="w-4 h-4 text-slate-400 shrink-0" />
                        <span className="text-xs text-slate-200 truncate">
                          {entry.name}
                        </span>
                      </div>
                    )}
                  </div>

                  <div className="flex items-center gap-2.5 shrink-0">
                    {!entry.isDir && (
                      <span className="text-[11px] font-mono text-slate-400 tabular-nums">
                        {formatBytes(entry.sizeBytes)}
                      </span>
                    )}

                    {entry.isDir ? (
                      <button
                        type="button"
                        disabled={isExecuting}
                        onClick={() =>
                          onBackupItemsAsTar(
                            currentPath,
                            [entry.name],
                            entry.name
                          )
                        }
                        className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium rounded border border-slate-700 bg-[#0B0E15] text-slate-300 hover:border-amber-400/60 hover:text-amber-300 cursor-pointer whitespace-nowrap"
                      >
                        <Archive className="w-3 h-3" />
                        <span>.TAR</span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        disabled={isExecuting}
                        onClick={() => onDownloadSingleFile(entry)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold rounded bg-slate-100 text-slate-950 hover:bg-white cursor-pointer whitespace-nowrap"
                      >
                        <Download className="w-3 h-3" />
                        <span>Unduh</span>
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Offline Full-Speed Script Backup for Multi-GB Libraries */}
      <div className="border border-slate-800 bg-[#0D1018] rounded-xl p-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3 pb-3 border-b border-slate-800/80">
          <div>
            <h2 className="text-sm font-semibold text-slate-100">
              Skrip Transfer File Berkapasitas Besar (Multi-GB via ADB Terminal)
            </h2>
            <p className="text-xs text-slate-400 mt-0.5 max-w-2xl leading-relaxed">
              Jika galeri kamera atau WhatsApp berukuran puluhan GB, gunakan skrip di bawah untuk menyalin langsung ke hard disk PC (<code className="font-mono text-slate-200">adb pull</code>) lalu mengirimkannya ke HP lain (<code className="font-mono text-slate-200">adb push</code>) tanpa batasan RAM browser.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
          {QUICK_MEDIA_FOLDERS.map((folder) => {
            const active = scriptFolders.includes(folder.path);
            return (
              <label
                key={`script-${folder.id}`}
                className={`flex items-center gap-2.5 p-2.5 rounded-lg border cursor-pointer transition-colors ${
                  active
                    ? 'border-amber-400/70 bg-amber-400/[0.08]'
                    : 'border-slate-800 bg-[#0B0E15]'
                }`}
              >
                <input
                  type="checkbox"
                  checked={active}
                  onChange={() => toggleScriptFolder(folder.path)}
                  className="w-4 h-4 rounded border-slate-600 bg-[#0B0E15] accent-amber-400 cursor-pointer"
                />
                <span className="text-xs font-medium text-slate-200 truncate">
                  {folder.label}
                </span>
              </label>
            );
          })}
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            disabled={scriptFolders.length === 0}
            onClick={() => handleDownloadTransferScript('backup', 'bat')}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg bg-slate-100 text-slate-950 hover:bg-white transition-colors disabled:opacity-40 cursor-pointer whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Backup ke PC (.bat)</span>
          </button>
          <button
            type="button"
            disabled={scriptFolders.length === 0}
            onClick={() => handleDownloadTransferScript('backup', 'sh')}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg border border-slate-700 bg-[#0B0E15] text-slate-200 hover:border-slate-500 transition-colors disabled:opacity-40 cursor-pointer whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Backup ke PC (.sh)</span>
          </button>
          <button
            type="button"
            disabled={scriptFolders.length === 0}
            onClick={() => handleDownloadTransferScript('restore', 'bat')}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-800 bg-[#0B0E15] text-slate-300 hover:text-slate-100 transition-colors disabled:opacity-40 cursor-pointer whitespace-nowrap"
          >
            <Upload className="w-3.5 h-3.5" />
            <span>Kirim ke HP Lain (.bat)</span>
          </button>
          <button
            type="button"
            disabled={scriptFolders.length === 0}
            onClick={() => handleDownloadTransferScript('restore', 'sh')}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-800 bg-[#0B0E15] text-slate-300 hover:text-slate-100 transition-colors disabled:opacity-40 cursor-pointer whitespace-nowrap"
          >
            <Upload className="w-3.5 h-3.5" />
            <span>Kirim ke HP Lain (.sh)</span>
          </button>
        </div>
      </div>
    </div>
  );
};
