import React, { useRef, useState } from 'react';
import {
  Archive,
  Download,
  RotateCcw,
  Trash2,
  Upload,
  HardDrive,
  Search,
  AlertCircle,
  Database,
  FileJson,
  Check,
} from 'lucide-react';
import { DeviceModel } from '../data/pocoPackages';
import {
  ApkBackupRecord,
  AppDataBackupRecord,
  formatBytes,
} from '../utils/apkBackupDb';
import {
  downloadBinaryFile,
  downloadTextFile,
  generateUnixBackupScript,
  generateUnixDataBackupScript,
  generateUnixDataRestoreScript,
  generateUnixRestoreApkScript,
  generateWindowsBackupScript,
  generateWindowsDataBackupScript,
  generateWindowsDataRestoreScript,
  generateWindowsRestoreApkScript,
} from '../utils/scriptGenerator';

type VaultSubTab = 'apk' | 'data' | 'profile';

interface BackupRestoreViewProps {
  model: DeviceModel;
  selectedIds: string[];
  backups: ApkBackupRecord[];
  dataBackups: AppDataBackupRecord[];
  isLoadingBackups: boolean;
  isUsbConnected: boolean;
  isExecuting: boolean;
  backupProgressText: string | null;
  onBackupSelectedViaUsb: () => void;
  onRestoreBackupViaUsb: (record: ApkBackupRecord) => void;
  onDeleteBackup: (packageId: string) => void;
  onClearAllBackups: () => void;
  onImportLocalApks: (files: FileList, customPkgId?: string) => Promise<void>;
  onBackupDataSelectedViaUsb: () => void;
  onRestoreDataBackupViaUsb: (record: AppDataBackupRecord) => void;
  onDeleteDataBackup: (packageId: string) => void;
  onClearAllDataBackups: () => void;
  onImportLocalDataTar: (file: File, customPkgId?: string) => Promise<void>;
  onExportProfileJson: () => void;
  onImportProfileJson: (file: File) => Promise<void>;
  customPackagesCount: number;
  completedAdStepsCount: number;
}

export const BackupRestoreView: React.FC<BackupRestoreViewProps> = ({
  model,
  selectedIds,
  backups,
  dataBackups,
  isLoadingBackups,
  isUsbConnected,
  isExecuting,
  backupProgressText,
  onBackupSelectedViaUsb,
  onRestoreBackupViaUsb,
  onDeleteBackup,
  onClearAllBackups,
  onImportLocalApks,
  onBackupDataSelectedViaUsb,
  onRestoreDataBackupViaUsb,
  onDeleteDataBackup,
  onClearAllDataBackups,
  onImportLocalDataTar,
  onExportProfileJson,
  onImportProfileJson,
  customPackagesCount,
  completedAdStepsCount,
}) => {
  const [subTab, setSubTab] = useState<VaultSubTab>('apk');
  const apkInputRef = useRef<HTMLInputElement | null>(null);
  const tarInputRef = useRef<HTMLInputElement | null>(null);
  const jsonInputRef = useRef<HTMLInputElement | null>(null);

  const [search, setSearch] = useState('');
  const [importError, setImportError] = useState<string | null>(null);
  const [importSuccess, setImportSuccess] = useState<string | null>(null);
  const [importPkgId, setImportPkgId] = useState('');

  const totalApkBytes = backups.reduce((sum, item) => sum + item.totalBytes, 0);
  const totalDataBytes = dataBackups.reduce(
    (sum, item) => sum + item.totalBytes,
    0
  );

  const filteredBackups = backups.filter((item) => {
    if (!search.trim()) return true;
    const q = search.trim().toLowerCase();
    return (
      item.appName.toLowerCase().includes(q) ||
      item.packageId.toLowerCase().includes(q)
    );
  });

  const filteredDataBackups = dataBackups.filter((item) => {
    if (!search.trim()) return true;
    const q = search.trim().toLowerCase();
    return (
      item.appName.toLowerCase().includes(q) ||
      item.packageId.toLowerCase().includes(q)
    );
  });

  const handleDownloadApkFiles = (record: ApkBackupRecord) => {
    record.files.forEach((f) => {
      const outName =
        record.files.length === 1
          ? `${record.packageId}.apk`
          : `${record.packageId}_${f.filename}`;
      downloadBinaryFile(outName, f.data);
    });
  };

  const handleDownloadDataArchive = (record: AppDataBackupRecord) => {
    downloadBinaryFile(
      record.archiveFilename,
      record.archiveData,
      'application/x-tar'
    );
  };

  const handleApkFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;
    setImportError(null);
    setImportSuccess(null);
    try {
      await onImportLocalApks(files, importPkgId.trim() || undefined);
      setImportPkgId('');
      setImportSuccess('File APK berhasil dimuat ke gudang cadangan lokal.');
    } catch (err) {
      setImportError(
        err instanceof Error ? err.message : 'Gagal memuat file APK.'
      );
    } finally {
      e.target.value = '';
    }
  };

  const handleTarFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setImportError(null);
    setImportSuccess(null);
    try {
      await onImportLocalDataTar(file, importPkgId.trim() || undefined);
      setImportPkgId('');
      setImportSuccess('Arsip data (.tar) berhasil dimuat ke gudang lokal.');
    } catch (err) {
      setImportError(
        err instanceof Error ? err.message : 'Gagal memuat arsip data.'
      );
    } finally {
      e.target.value = '';
    }
  };

  const handleJsonFileChange = async (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setImportError(null);
    setImportSuccess(null);
    try {
      await onImportProfileJson(file);
      setImportSuccess('Profil debloat dan daftar paket berhasil dipulihkan.');
    } catch (err) {
      setImportError(
        err instanceof Error ? err.message : 'Gagal membaca file profil JSON.'
      );
    } finally {
      e.target.value = '';
    }
  };

  const formatDate = (ts: number) =>
    new Date(ts).toLocaleString('id-ID', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });

  return (
    <div className="space-y-6">
      <section className="bg-[#12161F] border border-slate-800/90 rounded-xl p-5 sm:p-6">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 pb-5 border-b border-slate-800/80">
          <div>
            <h1 className="text-xl sm:text-2xl font-display font-bold text-slate-50">
              Pusat Backup &amp; Pemulihan Lokal
            </h1>
            <p className="text-sm text-slate-300 mt-1 max-w-2xl">
              Cadangkan file instalasi (<code className="font-mono text-amber-300">.apk</code>), folder data aplikasi (<code className="font-mono text-amber-300">/sdcard/Android/data</code>), serta konfigurasi profil debloat Anda secara lokal.
            </p>
          </div>

          <div className="inline-flex p-1 bg-[#0B0E15] border border-slate-800 rounded-lg self-start shrink-0 overflow-x-auto">
            <button
              type="button"
              onClick={() => {
                setSubTab('apk');
                setImportError(null);
                setImportSuccess(null);
              }}
              className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                subTab === 'apk'
                  ? 'bg-amber-400 text-slate-950'
                  : 'text-slate-400 hover:text-slate-100'
              }`}
            >
              <Archive className="w-3.5 h-3.5 shrink-0" />
              <span>Cadangan APK ({backups.length})</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setSubTab('data');
                setImportError(null);
                setImportSuccess(null);
              }}
              className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                subTab === 'data'
                  ? 'bg-amber-400 text-slate-950'
                  : 'text-slate-400 hover:text-slate-100'
              }`}
            >
              <Database className="w-3.5 h-3.5 shrink-0" />
              <span>Data Aplikasi ({dataBackups.length})</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setSubTab('profile');
                setImportError(null);
                setImportSuccess(null);
              }}
              className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                subTab === 'profile'
                  ? 'bg-amber-400 text-slate-950'
                  : 'text-slate-400 hover:text-slate-100'
              }`}
            >
              <FileJson className="w-3.5 h-3.5 shrink-0" />
              <span>Profil &amp; Data App</span>
            </button>
          </div>
        </div>

        {backupProgressText && (
          <div className="mt-4 p-3 rounded-lg bg-amber-950/40 border border-amber-700/60 text-xs font-medium text-amber-200">
            {backupProgressText}
          </div>
        )}

        {importError && (
          <div className="mt-4 p-3 rounded-lg bg-red-950/50 border border-red-800/70 flex items-start gap-2 text-xs text-red-200">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-red-400" />
            <span>{importError}</span>
          </div>
        )}

        {importSuccess && (
          <div className="mt-4 p-3 rounded-lg bg-emerald-950/40 border border-emerald-800/70 flex items-start gap-2 text-xs text-emerald-200">
            <Check className="w-4 h-4 shrink-0 mt-0.5 text-emerald-400" />
            <span>{importSuccess}</span>
          </div>
        )}

        {/* === SUB-TAB 1: APK BACKUPS === */}
        {subTab === 'apk' && (
          <div className="pt-5 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-400">
                <span className="inline-flex items-center gap-1.5 font-medium text-slate-100">
                  <HardDrive className="w-3.5 h-3.5 text-amber-400" />
                  <span className="tabular-nums">
                    {backups.length} Paket APK
                  </span>
                </span>
                <span aria-hidden="true">·</span>
                <span className="tabular-nums">
                  Memori Terpakai: {formatBytes(totalApkBytes)}
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={onBackupSelectedViaUsb}
                  disabled={
                    !isUsbConnected || selectedIds.length === 0 || isExecuting
                  }
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg bg-amber-400 text-slate-950 hover:bg-amber-300 transition-colors disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer whitespace-nowrap"
                >
                  <Archive className="w-3.5 h-3.5 shrink-0" />
                  <span>Cadangkan APK Terpilih ({selectedIds.length})</span>
                </button>

                <button
                  type="button"
                  onClick={() => apkInputRef.current?.click()}
                  disabled={isExecuting}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg border border-slate-700 bg-[#0B0E15] text-slate-200 hover:border-slate-500 transition-colors cursor-pointer whitespace-nowrap"
                >
                  <Upload className="w-3.5 h-3.5 shrink-0" />
                  <span>Muat File .APK</span>
                </button>
                <input
                  ref={apkInputRef}
                  type="file"
                  accept=".apk"
                  multiple
                  onChange={handleApkFileChange}
                  className="hidden"
                />
              </div>
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 pb-1">
              <input
                type="text"
                value={importPkgId}
                onChange={(e) => setImportPkgId(e.target.value)}
                placeholder="Opsional: package ID saat muat .apk dari disk"
                aria-label="Opsional package ID saat muat APK"
                className="sm:w-72 px-2.5 py-1.5 text-xs font-mono bg-[#0B0E15] border border-slate-800 rounded-md text-slate-100 placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-amber-400"
              />
              {backups.length > 0 && (
                <button
                  type="button"
                  onClick={onClearAllBackups}
                  disabled={isExecuting}
                  className="text-xs font-medium text-red-400 hover:text-red-300 underline underline-offset-2 cursor-pointer whitespace-nowrap self-start sm:self-auto"
                >
                  Hapus Semua APK
                </button>
              )}
            </div>

            {backups.length > 0 && (
              <div className="relative">
                <Search className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Cari cadangan APK..."
                  aria-label="Cari cadangan APK"
                  className="w-full pl-9 pr-3 py-2 text-xs bg-[#0B0E15] border border-slate-800 rounded-lg text-slate-100 placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-amber-400"
                />
              </div>
            )}

            {isLoadingBackups ? (
              <div className="py-10 text-center text-xs text-slate-400">
                Memuat cadangan dari memori lokal...
              </div>
            ) : backups.length === 0 ? (
              <div className="py-10 px-4 text-center border border-dashed border-slate-800 rounded-xl bg-[#0D1018]">
                <p className="text-sm font-semibold text-slate-100">
                  Belum ada cadangan APK tersimpan
                </p>
                <p className="text-xs text-slate-400 mt-1 max-w-md mx-auto leading-relaxed">
                  Hubungkan HP lewat USB untuk mencadangkan file APK ke memori lokal, atau muat file <code className="font-mono text-amber-300">.apk</code> dari komputer.
                </p>
              </div>
            ) : filteredBackups.length === 0 ? (
              <div className="py-8 text-center text-xs text-slate-400">
                Tidak ada cadangan APK yang cocok dengan &ldquo;{search}&rdquo;.
              </div>
            ) : (
              <div className="divide-y divide-slate-800/80 border border-slate-800 rounded-xl overflow-hidden">
                {filteredBackups.map((record) => (
                  <div
                    key={record.packageId}
                    className="p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 hover:bg-slate-800/35 transition-colors"
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5">
                        <span className="text-sm font-semibold text-slate-100">
                          {record.appName}
                        </span>
                        <code className="text-xs font-mono text-slate-400 break-all">
                          {record.packageId}
                        </code>
                      </div>
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-400 mt-1">
                        <span className="tabular-nums font-medium text-amber-300">
                          {formatBytes(record.totalBytes)}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="tabular-nums">
                          {record.files.length} file APK
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>{formatDate(record.createdAt)}</span>
                        <span aria-hidden="true">·</span>
                        <span>{record.deviceModel}</span>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => onRestoreBackupViaUsb(record)}
                        disabled={!isUsbConnected || isExecuting}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg bg-slate-100 text-slate-950 hover:bg-white transition-colors disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer whitespace-nowrap"
                      >
                        <RotateCcw className="w-3.5 h-3.5 shrink-0" />
                        <span>Pulihkan ke HP</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => handleDownloadApkFiles(record)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-700 bg-[#0B0E15] text-slate-200 hover:border-slate-500 transition-colors cursor-pointer whitespace-nowrap"
                      >
                        <Download className="w-3.5 h-3.5 shrink-0" />
                        <span>Simpan .APK</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => onDeleteBackup(record.packageId)}
                        disabled={isExecuting}
                        aria-label={`Hapus cadangan ${record.appName}`}
                        className="inline-flex items-center justify-center p-1.5 text-slate-400 hover:text-red-400 rounded-lg border border-transparent hover:border-red-900/70 hover:bg-red-950/40 transition-colors cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* === SUB-TAB 2: APP DATA BACKUPS === */}
        {subTab === 'data' && (
          <div className="pt-5 space-y-4">
            <div className="p-3.5 rounded-lg bg-[#0B0E15] border border-slate-800 text-xs text-slate-300 leading-relaxed space-y-1.5">
              <p>
                <span className="font-semibold text-slate-100">
                  Cakupan Backup Data Tanpa Root:
                </span>{' '}
                Mencadangkan folder data eksternal (<code className="font-mono text-amber-300">/sdcard/Android/data</code>, <code className="font-mono text-amber-300">media</code>, dan <code className="font-mono text-amber-300">obb</code>) ke arsip <code className="font-mono text-amber-300">.tar</code> lokal yang tetap bisa diakses oleh ADB meskipun diblokir pengelola file Android 11–14.
              </p>
              <p className="text-slate-400">
                Untuk aplikasi yang dihapus dengan mode <code className="font-mono text-slate-200">pm uninstall -k --user 0</code>, data internal tetap dipertahankan di HP oleh flag <code className="font-mono text-slate-200">-k</code> dan otomatis aktif lagi saat Anda melakukan Restore.
              </p>
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-400">
                <span className="inline-flex items-center gap-1.5 font-medium text-slate-100">
                  <Database className="w-3.5 h-3.5 text-amber-400" />
                  <span className="tabular-nums">
                    {dataBackups.length} Arsip Data
                  </span>
                </span>
                <span aria-hidden="true">·</span>
                <span className="tabular-nums">
                  Memori Terpakai: {formatBytes(totalDataBytes)}
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={onBackupDataSelectedViaUsb}
                  disabled={
                    !isUsbConnected || selectedIds.length === 0 || isExecuting
                  }
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg bg-amber-400 text-slate-950 hover:bg-amber-300 transition-colors disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer whitespace-nowrap"
                >
                  <Database className="w-3.5 h-3.5 shrink-0" />
                  <span>Cadangkan Data Terpilih ({selectedIds.length})</span>
                </button>

                <button
                  type="button"
                  onClick={() => tarInputRef.current?.click()}
                  disabled={isExecuting}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg border border-slate-700 bg-[#0B0E15] text-slate-200 hover:border-slate-500 transition-colors cursor-pointer whitespace-nowrap"
                >
                  <Upload className="w-3.5 h-3.5 shrink-0" />
                  <span>Muat Arsip .TAR</span>
                </button>
                <input
                  ref={tarInputRef}
                  type="file"
                  accept=".tar"
                  onChange={handleTarFileChange}
                  className="hidden"
                />
              </div>
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 pb-1">
              <input
                type="text"
                value={importPkgId}
                onChange={(e) => setImportPkgId(e.target.value)}
                placeholder="Opsional: package ID saat muat arsip .tar"
                aria-label="Opsional package ID saat muat arsip data"
                className="sm:w-72 px-2.5 py-1.5 text-xs font-mono bg-[#0B0E15] border border-slate-800 rounded-md text-slate-100 placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-amber-400"
              />
              {dataBackups.length > 0 && (
                <button
                  type="button"
                  onClick={onClearAllDataBackups}
                  disabled={isExecuting}
                  className="text-xs font-medium text-red-400 hover:text-red-300 underline underline-offset-2 cursor-pointer whitespace-nowrap self-start sm:self-auto"
                >
                  Hapus Semua Data
                </button>
              )}
            </div>

            {dataBackups.length === 0 ? (
              <div className="py-10 px-4 text-center border border-dashed border-slate-800 rounded-xl bg-[#0D1018]">
                <p className="text-sm font-semibold text-slate-100">
                  Belum ada cadangan data aplikasi tersimpan
                </p>
                <p className="text-xs text-slate-400 mt-1 max-w-md mx-auto leading-relaxed">
                  Hubungkan POCO M4 Pro lewat USB dan klik &ldquo;Cadangkan Data Terpilih&rdquo; untuk menarik folder data aplikasi dari penyimpanan internal ke arsip lokal.
                </p>
              </div>
            ) : filteredDataBackups.length === 0 ? (
              <div className="py-8 text-center text-xs text-slate-400">
                Tidak ada cadangan data yang cocok dengan &ldquo;{search}&rdquo;.
              </div>
            ) : (
              <div className="divide-y divide-slate-800/80 border border-slate-800 rounded-xl overflow-hidden">
                {filteredDataBackups.map((record) => (
                  <div
                    key={record.packageId}
                    className="p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 hover:bg-slate-800/35 transition-colors"
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5">
                        <span className="text-sm font-semibold text-slate-100">
                          {record.appName}
                        </span>
                        <code className="text-xs font-mono text-slate-400 break-all">
                          {record.packageId}
                        </code>
                      </div>
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-400 mt-1">
                        <span className="tabular-nums font-medium text-amber-300">
                          {formatBytes(record.totalBytes)}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>{record.includedPaths.join(', ')}</span>
                        <span aria-hidden="true">·</span>
                        <span>{formatDate(record.createdAt)}</span>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => onRestoreDataBackupViaUsb(record)}
                        disabled={!isUsbConnected || isExecuting}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg bg-slate-100 text-slate-950 hover:bg-white transition-colors disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer whitespace-nowrap"
                      >
                        <RotateCcw className="w-3.5 h-3.5 shrink-0" />
                        <span>Pulihkan Data ke HP</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => handleDownloadDataArchive(record)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-700 bg-[#0B0E15] text-slate-200 hover:border-slate-500 transition-colors cursor-pointer whitespace-nowrap"
                      >
                        <Download className="w-3.5 h-3.5 shrink-0" />
                        <span>Simpan .TAR</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => onDeleteDataBackup(record.packageId)}
                        disabled={isExecuting}
                        aria-label={`Hapus data ${record.appName}`}
                        className="inline-flex items-center justify-center p-1.5 text-slate-400 hover:text-red-400 rounded-lg border border-transparent hover:border-red-900/70 hover:bg-red-950/40 transition-colors cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* === SUB-TAB 3: PROFILE & DEBLOATER DATA BACKUP (JSON) === */}
        {subTab === 'profile' && (
          <div className="pt-5 space-y-5">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="border border-slate-800 bg-[#0D1018] rounded-xl p-5 space-y-3">
                <h2 className="text-sm font-semibold text-slate-100">
                  Ekspor Konfigurasi &amp; Data Profil (.JSON)
                </h2>
                <p className="text-xs text-slate-400 leading-relaxed">
                  Menyimpan seluruh pilihan Anda saat ini ke satu file cadangan: varian HP ({model.toUpperCase()}), <span className="tabular-nums text-slate-200">{selectedIds.length}</span> paket terpilih, <span className="tabular-nums text-slate-200">{customPackagesCount}</span> paket manual, dan <span className="tabular-nums text-slate-200">{completedAdStepsCount}</span> progres checklist iklan.
                </p>
                <button
                  type="button"
                  onClick={onExportProfileJson}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg bg-amber-400 text-slate-950 hover:bg-amber-300 transition-colors cursor-pointer whitespace-nowrap"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Unduh Backup Profil (.json)</span>
                </button>
              </div>

              <div className="border border-slate-800 bg-[#0D1018] rounded-xl p-5 space-y-3">
                <h2 className="text-sm font-semibold text-slate-100">
                  Impor &amp; Pulihkan Profil (.JSON)
                </h2>
                <p className="text-xs text-slate-400 leading-relaxed">
                  Muat kembali file <code className="font-mono text-amber-300">.json</code> yang pernah diekspor sebelumnya untuk memulihkan daftar paket, paket kustom, serta progres checklist hapus iklan Anda di perangkat atau browser baru.
                </p>
                <button
                  type="button"
                  onClick={() => jsonInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg border border-slate-700 bg-[#0B0E15] text-slate-200 hover:border-slate-500 transition-colors cursor-pointer whitespace-nowrap"
                >
                  <Upload className="w-3.5 h-3.5" />
                  <span>Pilih File Profil (.json)</span>
                </button>
                <input
                  ref={jsonInputRef}
                  type="file"
                  accept=".json,application/json"
                  onChange={handleJsonFileChange}
                  className="hidden"
                />
              </div>
            </div>
          </div>
        )}
      </section>

      {/* Offline Script Backup & Restore */}
      <section className="bg-[#12161F] border border-slate-800/90 rounded-xl p-5 sm:p-6 space-y-4">
        <div className="pb-4 border-b border-slate-800/80">
          <h2 className="text-base font-display font-bold text-slate-50">
            Skrip Backup &amp; Restore Offline (Untuk Terminal PC)
          </h2>
          <p className="text-xs text-slate-400 mt-1 max-w-2xl leading-relaxed">
            Unduh skrip siap pakai untuk mencadangkan atau memulihkan APK maupun folder data aplikasi (<code className="font-mono text-amber-300">Android/data</code>, <code className="font-mono text-amber-300">media</code>, <code className="font-mono text-amber-300">obb</code>) untuk {selectedIds.length} paket terpilih langsung melalui terminal komputer.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="border border-slate-800 bg-[#0D1018] rounded-xl p-4 space-y-3">
            <div>
              <h3 className="text-sm font-semibold text-slate-100">
                Backup &amp; Restore APK ({selectedIds.length} Paket)
              </h3>
              <p className="text-xs text-slate-400 mt-0.5">
                Menarik &amp; menginstal ulang file APK ke folder <code className="font-mono text-slate-200">poco_apk_backup/</code>.
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                disabled={selectedIds.length === 0}
                onClick={() =>
                  downloadTextFile(
                    `poco-m4-pro-${model}-backup-apk.bat`,
                    generateWindowsBackupScript(selectedIds, model)
                  )
                }
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg bg-slate-100 text-slate-950 hover:bg-white transition-colors disabled:opacity-40 cursor-pointer whitespace-nowrap"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Backup APK (.bat)</span>
              </button>
              <button
                type="button"
                disabled={selectedIds.length === 0}
                onClick={() =>
                  downloadTextFile(
                    `poco-m4-pro-${model}-backup-apk.sh`,
                    generateUnixBackupScript(selectedIds, model)
                  )
                }
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg border border-slate-700 bg-[#0B0E15] text-slate-200 hover:border-slate-500 transition-colors disabled:opacity-40 cursor-pointer whitespace-nowrap"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Backup APK (.sh)</span>
              </button>
              <button
                type="button"
                disabled={selectedIds.length === 0}
                onClick={() =>
                  downloadTextFile(
                    `poco-m4-pro-${model}-restore-apk.bat`,
                    generateWindowsRestoreApkScript(selectedIds, model)
                  )
                }
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-800 bg-[#0B0E15] text-slate-300 hover:text-slate-100 transition-colors disabled:opacity-40 cursor-pointer whitespace-nowrap"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Restore APK (.bat)</span>
              </button>
              <button
                type="button"
                disabled={selectedIds.length === 0}
                onClick={() =>
                  downloadTextFile(
                    `poco-m4-pro-${model}-restore-apk.sh`,
                    generateUnixRestoreApkScript(selectedIds, model)
                  )
                }
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-800 bg-[#0B0E15] text-slate-300 hover:text-slate-100 transition-colors disabled:opacity-40 cursor-pointer whitespace-nowrap"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Restore APK (.sh)</span>
              </button>
            </div>
          </div>

          <div className="border border-slate-800 bg-[#0D1018] rounded-xl p-4 space-y-3">
            <div>
              <h3 className="text-sm font-semibold text-slate-100">
                Backup &amp; Restore Data Aplikasi ({selectedIds.length} Paket)
              </h3>
              <p className="text-xs text-slate-400 mt-0.5">
                Menyalin folder <code className="font-mono text-slate-200">Android/data|media|obb</code> ke folder <code className="font-mono text-slate-200">poco_data_backup/</code>.
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                disabled={selectedIds.length === 0}
                onClick={() =>
                  downloadTextFile(
                    `poco-m4-pro-${model}-backup-data.bat`,
                    generateWindowsDataBackupScript(selectedIds, model)
                  )
                }
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg bg-slate-100 text-slate-950 hover:bg-white transition-colors disabled:opacity-40 cursor-pointer whitespace-nowrap"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Backup Data (.bat)</span>
              </button>
              <button
                type="button"
                disabled={selectedIds.length === 0}
                onClick={() =>
                  downloadTextFile(
                    `poco-m4-pro-${model}-backup-data.sh`,
                    generateUnixDataBackupScript(selectedIds, model)
                  )
                }
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg border border-slate-700 bg-[#0B0E15] text-slate-200 hover:border-slate-500 transition-colors disabled:opacity-40 cursor-pointer whitespace-nowrap"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Backup Data (.sh)</span>
              </button>
              <button
                type="button"
                disabled={selectedIds.length === 0}
                onClick={() =>
                  downloadTextFile(
                    `poco-m4-pro-${model}-restore-data.bat`,
                    generateWindowsDataRestoreScript(selectedIds, model)
                  )
                }
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-800 bg-[#0B0E15] text-slate-300 hover:text-slate-100 transition-colors disabled:opacity-40 cursor-pointer whitespace-nowrap"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Restore Data (.bat)</span>
              </button>
              <button
                type="button"
                disabled={selectedIds.length === 0}
                onClick={() =>
                  downloadTextFile(
                    `poco-m4-pro-${model}-restore-data.sh`,
                    generateUnixDataRestoreScript(selectedIds, model)
                  )
                }
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-800 bg-[#0B0E15] text-slate-300 hover:text-slate-100 transition-colors disabled:opacity-40 cursor-pointer whitespace-nowrap"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Restore Data (.sh)</span>
              </button>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
};
