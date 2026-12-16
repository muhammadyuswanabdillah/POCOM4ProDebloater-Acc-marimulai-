import React, { useRef, useState } from 'react';
import {
  Archive,
  Cloud,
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
  FolderSync,
  Contact,
  Usb,
} from 'lucide-react';
import { ContactBackupResult } from '../utils/webAdb';
import { isValidDnsHostname } from '../utils/security';
import {
  FileTransferPanel,
  DeviceFileEntry,
} from './FileTransferPanel';
import { useProcessNotification } from './ProcessNotificationContext';
import { SelectionCounterBadge } from './TelemetryMotionPrimitives';
import { DeviceModel, PocoPackage } from '../data/pocoPackages';
import { CloudProfileRecord } from '../utils/cloudProfileSync';
import { CloudProfileSyncCard } from './CloudProfileSyncCard';
import {
  CloudProfileSyncModal,
  CloudRestoreScope,
} from './CloudProfileSyncModal';

class CloudSyncErrorBoundary extends React.Component<
  { children: React.ReactNode },
  { hasError: boolean; message: string }
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }
  static getDerivedStateFromError(error: unknown) {
    return {
      hasError: true,
      message: error instanceof Error ? error.message : 'Terjadi kesalahan Cloud Sync.',
    };
  }
  render() {
    if (this.state.hasError) {
      return (
        <div className="p-4 rounded-xl border border-rose-500/40 bg-rose-500/10 text-xs text-rose-200 space-y-2">
          <div className="font-semibold">Sinkronisasi Cloud mengalami gangguan:</div>
          <div className="font-mono text-[11px] break-all">{this.state.message}</div>
          <button
            type="button"
            onClick={() => this.setState({ hasError: false, message: '' })}
            className="px-3 py-1 rounded bg-rose-500/20 border border-rose-400/40 text-rose-100 hover:bg-rose-500/30 cursor-pointer"
          >
            Muat Ulang Panel Cloud Sync
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}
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

type VaultSubTab = 'apk' | 'data' | 'files' | 'contacts' | 'profile';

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
  onImportLocalApks: (files: FileList, customPkgId?: string) => Promise<boolean>;
  onBackupDataSelectedViaUsb: () => void;
  onRestoreDataBackupViaUsb: (record: AppDataBackupRecord) => void;
  onDeleteDataBackup: (packageId: string) => void;
  onClearAllDataBackups: () => void;
  onImportLocalDataTar: (file: File, customPkgId?: string) => Promise<boolean>;
  onExportProfileJson: () => void;
  onImportProfileJson: (file: File) => Promise<boolean>;
  customPackagesCount: number;
  completedAdStepsCount: number;
  customPackages?: PocoPackage[];
  completedAdSteps?: string[];
  autoBackupBeforeUninstall?: boolean;
  onApplyCloudProfile?: (
    profile: CloudProfileRecord,
    scope?: CloudRestoreScope
  ) => void;
  // File transfer props
  currentSdcardPath: string;
  sdCardEntries: DeviceFileEntry[] | null;
  quickFolderSizes: Record<string, number> | null;
  onConnectUsb: () => void;
  onBrowseSdcard: (path: string) => void;
  onScanQuickFolders: () => void;
  onDownloadSdcardFile: (entry: DeviceFileEntry) => void;
  onDownloadSelectedSdcardFiles: (entries: DeviceFileEntry[]) => void;
  onBackupSdcardItemsAsTar: (
    baseDir: string,
    relativeItems: string[],
    archiveLabel: string
  ) => void;
  onUploadFilesToPhone: (targetDir: string, files: FileList) => void;
  onRestoreFilesTarToPhone: (file: File) => void;
  contactBackup: ContactBackupResult | null;
  onScanContactsVcf: () => Promise<void> | void;
  onRunCommands?: (title: string, commands: string[]) => Promise<void> | void;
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
  customPackages = [],
  completedAdSteps = [],
  autoBackupBeforeUninstall = true,
  onApplyCloudProfile,
  currentSdcardPath,
  sdCardEntries,
  quickFolderSizes,
  onConnectUsb,
  onBrowseSdcard,
  onScanQuickFolders,
  onDownloadSdcardFile,
  onDownloadSelectedSdcardFiles,
  onBackupSdcardItemsAsTar,
  onUploadFilesToPhone,
  onRestoreFilesTarToPhone,
  contactBackup,
  onScanContactsVcf,
  onRunCommands,
}) => {
  const { notifyQuickProcess, confirmAction } = useProcessNotification();
  const [subTab, setSubTab] = useState<VaultSubTab>('apk');
  const [isCloudModalOpen, setIsCloudModalOpen] = useState(false);
  const apkInputRef = useRef<HTMLInputElement | null>(null);
  const tarInputRef = useRef<HTMLInputElement | null>(null);
  const jsonInputRef = useRef<HTMLInputElement | null>(null);

  const [search, setSearch] = useState('');
  const [importError, setImportError] = useState<string | null>(null);
  const [importSuccess, setImportSuccess] = useState<string | null>(null);
  const [importPkgId, setImportPkgId] = useState('');
  const [bundleIncludeDebloat, setBundleIncludeDebloat] = useState(true);
  const [bundleDebloatAction, setBundleDebloatAction] = useState<'uninstall' | 'disable'>('uninstall');
  const [bundleIncludeDns, setBundleIncludeDns] = useState(true);
  const [bundleDnsHost, setBundleDnsHost] = useState('dns.adguard-dns.com');
  const [bundleIncludeSmooth90Hz, setBundleIncludeSmooth90Hz] = useState(true);
  const [bundleIncludeDarkAndMonet, setBundleIncludeDarkAndMonet] = useState(true);
  const [bundleIncludeDozeTrim, setBundleIncludeDozeTrim] = useState(true);
  const [copiedBundle, setCopiedBundle] = useState(false);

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

  const handleDownloadApkFiles = async (record: ApkBackupRecord) => {
    const confirmed = await confirmAction({
      title: `Simpan File .APK ${record.appName}?`,
      message: `${record.files.length} file APK (${formatBytes(record.totalBytes)}) dari gudang lokal akan diunduh ke komputer Anda.`,
      details: `Paket: ${record.packageId}`,
      confirmLabel: 'Simpan ke PC',
    });
    if (!confirmed) return;

    record.files.forEach((f) => {
      const outName =
        record.files.length === 1
          ? `${record.packageId}.apk`
          : `${record.packageId}_${f.filename}`;
      downloadBinaryFile(outName, f.data);
    });
    notifyQuickProcess(
      `Simpan APK: ${record.appName}`,
      `Menyiapkan ${record.files.length} file APK...`,
      `Mengemas ${formatBytes(record.totalBytes)}...`,
      `${record.appName} berhasil disimpan ke folder unduhan PC.`
    );
  };

  const handleDownloadDataArchive = async (record: AppDataBackupRecord) => {
    const confirmed = await confirmAction({
      title: `Simpan Arsip Data ${record.appName}?`,
      message: `Arsip ${record.archiveFilename} (${formatBytes(record.totalBytes)}) akan diunduh ke komputer Anda.`,
      details: `Paket: ${record.packageId}`,
      confirmLabel: 'Unduh Arsip .TAR',
    });
    if (!confirmed) return;

    downloadBinaryFile(
      record.archiveFilename,
      record.archiveData,
      'application/x-tar'
    );
    notifyQuickProcess(
      `Simpan Data .TAR: ${record.appName}`,
      `Menyiapkan arsip ${record.archiveFilename}...`,
      `Menyimpan ${formatBytes(record.totalBytes)}...`,
      `Arsip ${record.archiveFilename} selesai diunduh.`
    );
  };

  const handleDownloadScript = async (
    filename: string,
    content: string,
    label: string
  ) => {
    const confirmed = await confirmAction({
      title: `Unduh ${label}?`,
      message: `Skrip ADB untuk ${selectedIds.length} paket terpilih akan diunduh ke komputer.`,
      details: `File: ${filename}`,
      confirmLabel: 'Unduh Skrip',
    });
    if (!confirmed) return;

    downloadTextFile(filename, content);
    notifyQuickProcess(
      label,
      `Menyiapkan skrip ${filename}...`,
      'Menulis perintah ADB...',
      `${filename} berhasil diunduh ke komputer.`
    );
  };

  const handleApkFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;
    setImportError(null);
    setImportSuccess(null);
    try {
      const ok = await onImportLocalApks(files, importPkgId.trim() || undefined);
      if (ok) {
        setImportPkgId('');
        setImportSuccess('File APK berhasil dimuat ke gudang cadangan lokal.');
      }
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
      const ok = await onImportLocalDataTar(
        file,
        importPkgId.trim() || undefined
      );
      if (ok) {
        setImportPkgId('');
        setImportSuccess('Arsip data (.tar) berhasil dimuat ke gudang lokal.');
      }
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
      const ok = await onImportProfileJson(file);
      if (ok) {
        setImportSuccess('Profil debloat dan daftar paket berhasil dipulihkan.');
      }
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
        <div className="flex flex-col gap-4 pb-5 border-b border-slate-800/80">
          <div className="flex flex-col lg:flex-row lg:items-start lg:justify-between gap-3">
            <div>
              <h1 className="text-xl sm:text-2xl font-display font-bold text-slate-50">
                Pusat Backup, Transfer File &amp; Pemulihan Lokal
              </h1>
              <p className="text-sm text-slate-300 mt-1 max-w-3xl">
                Cadangkan file instalasi (<code className="font-mono text-amber-300">.apk</code>), folder data aplikasi (<code className="font-mono text-amber-300">/sdcard/Android/data</code>), foto/dokumen memori HP ke PC atau perangkat lain, serta konfigurasi profil debloat Anda.
              </p>
            </div>
            {onApplyCloudProfile && (
              <button
                type="button"
                onClick={() => setIsCloudModalOpen(true)}
                className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-lg bg-sky-400 text-slate-950 hover:bg-sky-300 transition-colors cursor-pointer whitespace-nowrap self-start shrink-0"
              >
                <Cloud className="w-4 h-4 shrink-0" />
                <span>Sinkronisasi Cloud</span>
              </button>
            )}
          </div>

          <div className="flex flex-wrap gap-1 p-1 bg-[#0B0E15] border border-slate-800 rounded-lg self-start">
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
                setSubTab('files');
                setImportError(null);
                setImportSuccess(null);
              }}
              className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                subTab === 'files'
                  ? 'bg-amber-400 text-slate-950'
                  : 'text-slate-400 hover:text-slate-100'
              }`}
            >
              <FolderSync className="w-3.5 h-3.5 shrink-0" />
              <span>Transfer File HP</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setSubTab('contacts');
                setImportError(null);
                setImportSuccess(null);
              }}
              className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                subTab === 'contacts'
                  ? 'bg-amber-400 text-slate-950'
                  : 'text-slate-400 hover:text-slate-100'
              }`}
            >
              <Contact className="w-3.5 h-3.5 shrink-0" />
              <span>Kontak (.VCF)</span>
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
              <Cloud className="w-3.5 h-3.5 shrink-0" />
              <span>Profil &amp; Cloud Sync</span>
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
                  <span className="inline-flex items-center gap-1.5">
                    <span>Cadangkan APK Terpilih</span>
                    <SelectionCounterBadge
                      count={selectedIds.length}
                      variant="inline"
                      className="!bg-slate-950/15 !border-slate-950/25 !text-slate-950"
                    />
                  </span>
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
                  Hubungkan perangkat Android Anda lewat USB dan klik &ldquo;Cadangkan Data Terpilih&rdquo; untuk menarik folder data aplikasi dari penyimpanan internal ke arsip lokal.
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

        {/* === SUB-TAB 3: FILE TRANSFER & MEDIA BACKUP === */}
        {subTab === 'files' && (
          <FileTransferPanel
            isUsbConnected={isUsbConnected}
            isExecuting={isExecuting}
            currentPath={currentSdcardPath}
            entries={sdCardEntries}
            quickFolderSizes={quickFolderSizes}
            onConnectUsb={onConnectUsb}
            onBrowsePath={onBrowseSdcard}
            onScanQuickFolders={onScanQuickFolders}
            onDownloadSingleFile={onDownloadSdcardFile}
            onDownloadSelectedFiles={onDownloadSelectedSdcardFiles}
            onBackupItemsAsTar={onBackupSdcardItemsAsTar}
            onUploadFilesToPhone={onUploadFilesToPhone}
            onRestoreArchiveToPhone={onRestoreFilesTarToPhone}
          />
        )}

        {/* === SUB-TAB 4: ALL-IN-ONE PROFILE BUNDLE & RE-SETUP === */}
        {subTab === 'profile' && (() => {
          let savedThemesCount = 0;
          let savedSnapshotsCount = 0;
          let latestThemeHex: string | null = null;
          let latestThemeStyle = 'TONAL_SPOT';
          try {
            const rawThemes = window.localStorage.getItem('poco_saved_custom_themes_v1');
            if (rawThemes) {
              const parsed = JSON.parse(rawThemes);
              if (Array.isArray(parsed)) {
                savedThemesCount = parsed.length;
                if (parsed[0]?.seedHex) latestThemeHex = parsed[0].seedHex;
                if (parsed[0]?.themeStyle) latestThemeStyle = parsed[0].themeStyle;
              }
            }
            const rawSnaps = window.localStorage.getItem('poco_system_snapshots_v1');
            if (rawSnaps) {
              const parsed = JSON.parse(rawSnaps);
              if (Array.isArray(parsed)) savedSnapshotsCount = parsed.length;
            }
          } catch {
            // Ignore localStorage parsing errors
          }

          const cleanDns = isValidDnsHostname(bundleDnsHost)
            ? bundleDnsHost.trim()
            : 'dns.adguard-dns.com';

          const reSetupCommands: string[] = [];
          if (bundleIncludeDebloat && selectedIds.length > 0) {
            selectedIds.forEach((id) => {
              reSetupCommands.push(
                bundleDebloatAction === 'disable'
                  ? `pm disable-user --user 0 ${id}`
                  : `pm uninstall -k --user 0 ${id}`
              );
            });
          }
          if (bundleIncludeDns) {
            reSetupCommands.push(
              'settings put global private_dns_mode hostname',
              `settings put global private_dns_specifier ${cleanDns}`
            );
          }
          if (bundleIncludeSmooth90Hz) {
            reSetupCommands.push(
              'settings put system user_refresh_rate 90',
              'settings put system min_refresh_rate 90',
              'settings put system peak_refresh_rate 90',
              'settings put global window_animation_scale 0.5',
              'settings put global transition_animation_scale 0.5',
              'settings put global animator_duration_scale 0.5'
            );
          }
          if (bundleIncludeDarkAndMonet) {
            reSetupCommands.push('cmd uimode night yes');
            if (latestThemeHex && /^#[0-9A-Fa-f]{6}$/.test(latestThemeHex)) {
              const overlayJson = JSON.stringify({
                'android.theme.customization.color_source': 'preset',
                'android.theme.customization.system_palette': latestThemeHex
                  .replace('#', '')
                  .toUpperCase(),
                'android.theme.customization.theme_style': latestThemeStyle,
              }).replace(/'/g, '');
              reSetupCommands.push(
                `settings put secure theme_customization_overlay_packages '${overlayJson}'`
              );
            }
          }
          if (bundleIncludeDozeTrim) {
            reSetupCommands.push(
              'settings put global cached_apps_freezer enabled',
              'settings put secure upload_log_pref 0',
              'settings put global send_action_app_error 0',
              'pm trim-caches 999G',
              'sm fstrim'
            );
          }

          return (
            <div className="pt-5 space-y-5">
              {/* Cloud Profile Sync (Firebase Auth + Firestore) */}
              {onApplyCloudProfile && (
                <CloudSyncErrorBoundary>
                  <CloudProfileSyncCard
                    model={model}
                    selectedIds={selectedIds}
                    customPackages={customPackages}
                    completedAdSteps={completedAdSteps}
                    autoBackupBeforeUninstall={autoBackupBeforeUninstall}
                    onApplyCloudProfile={onApplyCloudProfile}
                  />
                </CloudSyncErrorBoundary>
              )}

              {/* Summary Inventory Strip */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="rounded-xl border border-slate-800 bg-[#0D1018] p-3.5">
                  <div className="text-[11px] text-slate-400">Paket Debloat</div>
                  <div className="mt-1.5">
                    <SelectionCounterBadge
                      count={selectedIds.length}
                      suffix="paket"
                      variant="display"
                      showDot={selectedIds.length > 0}
                    />
                  </div>
                  <div className="text-[11px] text-slate-500 mt-1">
                    +{customPackagesCount} paket kustom
                  </div>
                </div>
                <div className="rounded-xl border border-slate-800 bg-[#0D1018] p-3.5">
                  <div className="text-[11px] text-slate-400">Progres Iklan</div>
                  <div className="mt-1 text-lg font-mono tabular-nums font-bold text-amber-400">
                    {completedAdStepsCount}
                  </div>
                  <div className="text-[11px] text-slate-500">Langkah selesai</div>
                </div>
                <div className="rounded-xl border border-slate-800 bg-[#0D1018] p-3.5">
                  <div className="text-[11px] text-slate-400">Tema Kustom</div>
                  <div className="mt-1 text-lg font-mono tabular-nums font-bold text-sky-400">
                    {savedThemesCount}
                  </div>
                  <div className="text-[11px] text-slate-500">Preset Tema Studio</div>
                </div>
                <div className="rounded-xl border border-slate-800 bg-[#0D1018] p-3.5">
                  <div className="text-[11px] text-slate-400">Snapshot Sistem</div>
                  <div className="mt-1 text-lg font-mono tabular-nums font-bold text-emerald-400">
                    {savedSnapshotsCount}
                  </div>
                  <div className="text-[11px] text-slate-500">Titik rollback</div>
                </div>
              </div>

              {/* Export & Import All-in-One JSON Bundle */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="border border-slate-800 bg-[#0D1018] rounded-xl p-5 space-y-3">
                  <h2 className="text-sm font-semibold text-slate-100">
                    Ekspor Bundel Konfigurasi Total (.JSON v2)
                  </h2>
                  <p className="text-xs text-slate-400 leading-relaxed">
                    Menggabungkan seluruh pilihan debloat ({selectedIds.length} paket), paket kustom, progres checklist iklan, {savedThemesCount} preset tema &amp; interface kustom, {savedSnapshotsCount} snapshot sistem, pengaturan ambang suhu, dan laporan gaming ke satu file <code className="font-mono text-amber-300">.json</code>.
                  </p>
                  <button
                    type="button"
                    onClick={onExportProfileJson}
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg bg-amber-400 text-slate-950 hover:bg-amber-300 transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Unduh Bundel Konfigurasi (.json)</span>
                  </button>
                </div>

                <div className="border border-slate-800 bg-[#0D1018] rounded-xl p-5 space-y-3">
                  <h2 className="text-sm font-semibold text-slate-100">
                    Pulihkan Bundel Konfigurasi (.JSON v1 / v2)
                  </h2>
                  <p className="text-xs text-slate-400 leading-relaxed">
                    Impor kembali file profil JSON di komputer/browser baru atau setelah instal ulang agar seluruh preset paket, tema kustom, dan snapshot Anda langsung kembali utuh.
                  </p>
                  <button
                    type="button"
                    onClick={() => jsonInputRef.current?.click()}
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg border border-slate-700 bg-[#0B0E15] text-slate-200 hover:border-slate-500 transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <Upload className="w-3.5 h-3.5" />
                    <span>Pilih File Bundel (.json)</span>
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

              {/* Automated Post-Reset / New-ROM All-in-One Re-Setup Script */}
              <div className="border border-slate-800 bg-[#0D1018] rounded-xl p-5 space-y-4">
                <div className="flex flex-col lg:flex-row lg:items-start lg:justify-between gap-3 pb-3 border-b border-slate-800/80">
                  <div>
                    <h3 className="text-sm font-semibold text-slate-100">
                      Skrip Re-Setup Otomatis Pasca Reset Pabrik / Ganti ROM
                    </h3>
                    <p className="text-xs text-slate-400 mt-1 max-w-3xl leading-relaxed">
                      Gabungkan debloat paket, Private DNS AdGuard, kunci 90Hz + animasi 0.5x, mode gelap + aksen tema kustom, dan Doze/UFS Trim ke satu alur eksekusi otomatis setelah ponsel di-reset atau ganti ROM.
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {isUsbConnected && onRunCommands && (
                      <button
                        type="button"
                        disabled={isExecuting || reSetupCommands.length === 0}
                        onClick={() =>
                          void onRunCommands(
                            `Re-Setup Total (${reSetupCommands.length} Perintah)`,
                            reSetupCommands
                          )
                        }
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg bg-amber-400 text-slate-950 hover:bg-amber-300 transition-colors disabled:opacity-45 cursor-pointer whitespace-nowrap"
                      >
                        <Archive className="w-3.5 h-3.5" />
                        <span>Terapkan Semua via USB ({reSetupCommands.length})</span>
                      </button>
                    )}

                    <button
                      type="button"
                      disabled={reSetupCommands.length === 0}
                      onClick={async () => {
                        const text = reSetupCommands.map((c) => `adb shell ${c}`).join('\n');
                        try {
                          await navigator.clipboard.writeText(text);
                          setCopiedBundle(true);
                          setTimeout(() => setCopiedBundle(false), 1800);
                        } catch {
                          // Ignore clipboard failure
                        }
                      }}
                      className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-slate-700 bg-[#0B0E15] text-slate-200 hover:border-slate-500 transition-colors disabled:opacity-45 cursor-pointer whitespace-nowrap"
                    >
                      {copiedBundle ? (
                        <>
                          <Check className="w-3.5 h-3.5 text-emerald-400" />
                          <span>Tersalin</span>
                        </>
                      ) : (
                        <>
                          <FileJson className="w-3.5 h-3.5" />
                          <span>Salin ADB</span>
                        </>
                      )}
                    </button>

                    <button
                      type="button"
                      disabled={reSetupCommands.length === 0}
                      onClick={() =>
                        handleDownloadScript(
                          `android-debloater-${model}-all-in-one-setup.bat`,
                          `@echo off\necho === Android Debloater Pro (${model.toUpperCase()}) All-in-One Re-Setup ===\n${reSetupCommands
                            .map((c) => `adb shell ${c}`)
                            .join('\n')}\necho Selesai!\npause\n`,
                          'Skrip All-in-One Re-Setup (.BAT)'
                        )
                      }
                      className="inline-flex items-center gap-1.5 px-2.5 py-2 text-xs font-medium rounded-lg border border-slate-700 bg-[#0B0E15] text-slate-200 hover:border-slate-500 transition-colors disabled:opacity-45 cursor-pointer whitespace-nowrap"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>.BAT</span>
                    </button>

                    <button
                      type="button"
                      disabled={reSetupCommands.length === 0}
                      onClick={() =>
                        handleDownloadScript(
                          `android-debloater-${model}-all-in-one-setup.sh`,
                          `#!/usr/bin/env bash\nset -e\necho "=== Android Debloater Pro (${model.toUpperCase()}) All-in-One Re-Setup ==="\n${reSetupCommands
                            .map((c) => `adb shell ${c}`)
                            .join('\n')}\necho "Selesai!"\n`,
                          'Skrip All-in-One Re-Setup (.SH)'
                        )
                      }
                      className="inline-flex items-center gap-1.5 px-2.5 py-2 text-xs font-medium rounded-lg border border-slate-700 bg-[#0B0E15] text-slate-200 hover:border-slate-500 transition-colors disabled:opacity-45 cursor-pointer whitespace-nowrap"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>.SH</span>
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 text-xs">
                  <div className="p-3 rounded-lg border border-slate-800 bg-[#090B10] space-y-2">
                    <label className="flex items-start gap-2 text-slate-200 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={bundleIncludeDebloat}
                        onChange={(e) => setBundleIncludeDebloat(e.target.checked)}
                        className="w-3.5 h-3.5 mt-0.5 rounded border-slate-600 bg-[#07090D] accent-amber-400"
                      />
                      <span>Debloat {selectedIds.length} Paket Terpilih</span>
                    </label>
                    <select
                      value={bundleDebloatAction}
                      disabled={!bundleIncludeDebloat}
                      onChange={(e) =>
                        setBundleDebloatAction(e.target.value as 'uninstall' | 'disable')
                      }
                      className="w-full px-2.5 py-1.5 text-[11px] rounded border border-slate-800 bg-[#0D1018] text-slate-200 disabled:opacity-45"
                    >
                      <option value="uninstall">Uninstall User 0 (pm uninstall -k)</option>
                      <option value="disable">Nonaktifkan (pm disable-user)</option>
                    </select>
                  </div>

                  <div className="p-3 rounded-lg border border-slate-800 bg-[#090B10] space-y-2">
                    <label className="flex items-start gap-2 text-slate-200 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={bundleIncludeDns}
                        onChange={(e) => setBundleIncludeDns(e.target.checked)}
                        className="w-3.5 h-3.5 mt-0.5 rounded border-slate-600 bg-[#07090D] accent-amber-400"
                      />
                      <span>Pasang Private DNS Anti-Iklan</span>
                    </label>
                    <input
                      type="text"
                      value={bundleDnsHost}
                      disabled={!bundleIncludeDns}
                      onChange={(e) => setBundleDnsHost(e.target.value)}
                      placeholder="dns.adguard-dns.com"
                      className="w-full px-2.5 py-1.5 text-[11px] font-mono rounded border border-slate-800 bg-[#0D1018] text-amber-200 disabled:opacity-45"
                    />
                  </div>

                  <div className="p-3 rounded-lg border border-slate-800 bg-[#090B10] space-y-2">
                    <label className="flex items-start gap-2 text-slate-200 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={bundleIncludeSmooth90Hz}
                        onChange={(e) => setBundleIncludeSmooth90Hz(e.target.checked)}
                        className="w-3.5 h-3.5 mt-0.5 rounded border-slate-600 bg-[#07090D] accent-amber-400"
                      />
                      <span>Kunci 90Hz &amp; Animasi 0.5x</span>
                    </label>
                    <label className="flex items-start gap-2 text-slate-200 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={bundleIncludeDarkAndMonet}
                        onChange={(e) => setBundleIncludeDarkAndMonet(e.target.checked)}
                        className="w-3.5 h-3.5 mt-0.5 rounded border-slate-600 bg-[#07090D] accent-amber-400"
                      />
                      <span>
                        Dark AMOLED{latestThemeHex ? ` + Monet ${latestThemeHex}` : ''}
                      </span>
                    </label>
                    <label className="flex items-start gap-2 text-slate-200 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={bundleIncludeDozeTrim}
                        onChange={(e) => setBundleIncludeDozeTrim(e.target.checked)}
                        className="w-3.5 h-3.5 mt-0.5 rounded border-slate-600 bg-[#07090D] accent-amber-400"
                      />
                      <span>App Freezer, Anti-Log &amp; UFS Trim</span>
                    </label>
                  </div>
                </div>
              </div>
            </div>
          );
        })()}

        {/* === SUB-TAB 5: CONTACTS VCF BACKUP === */}
        {subTab === 'contacts' && (
          <div className="pt-5 space-y-4">
            <div className="border border-slate-800 bg-[#0D1018] rounded-xl p-5 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3 pb-3 border-b border-slate-800/80">
                <div>
                  <div className="flex flex-wrap items-center gap-x-2 text-xs text-slate-400">
                    <span className="font-medium text-slate-300">
                      Cadangan Offline Sebelum Reset / Ganti ROM
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="text-emerald-400 font-medium">
                      100% lokal di browser tanpa cloud
                    </span>
                  </div>
                  <h2 className="text-base font-semibold text-slate-100 flex items-center gap-2 mt-1">
                    <Contact className="w-4 h-4 text-amber-400" />
                    <span>Ekspor Daftar Kontak Telepon ke File .VCF (vCard)</span>
                  </h2>
                  <p className="text-xs text-slate-400 mt-1 max-w-2xl leading-relaxed">
                    Tarik seluruh nomor telepon &amp; email kontak langsung dari perangkat Android Anda melalui ADB menjadi satu berkas standar <code className="font-mono text-amber-300">.vcf</code> yang dapat diimpor ulang ke Android, One UI, ColorOS, MIUI/HyperOS, maupun Custom ROM mana saja.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  {!isUsbConnected ? (
                    <button
                      type="button"
                      onClick={onConnectUsb}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg bg-amber-400 text-slate-950 hover:bg-amber-300 transition-colors cursor-pointer whitespace-nowrap"
                    >
                      <Usb className="w-3.5 h-3.5" />
                      <span>Hubungkan USB</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={isExecuting}
                      onClick={() => onScanContactsVcf()}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg bg-amber-400 text-slate-950 hover:bg-amber-300 transition-colors disabled:opacity-45 cursor-pointer whitespace-nowrap"
                    >
                      <Contact className="w-3.5 h-3.5" />
                      <span>Baca Kontak dari HP</span>
                    </button>
                  )}

                  {contactBackup && contactBackup.vcfContent && (
                    <button
                      type="button"
                      onClick={async () => {
                        const filename = `android-kontak-${new Date()
                          .toISOString()
                          .slice(0, 10)}.vcf`;
                        const confirmed = await confirmAction({
                          title: 'Unduh Cadangan Kontak (.VCF)?',
                          message: `${contactBackup.contacts.length} kontak akan disimpan sebagai berkas vCard standar (${filename}).`,
                          confirmLabel: 'Unduh File .VCF',
                        });
                        if (!confirmed) return;
                        downloadTextFile(filename, contactBackup.vcfContent);
                        notifyQuickProcess(
                          'Ekspor Kontak .VCF',
                          'Menyusun format vCard 3.0...',
                          `Menyimpan ${filename}...`,
                          `${contactBackup.contacts.length} kontak selesai diunduh.`
                        );
                      }}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg bg-slate-100 text-slate-950 hover:bg-white transition-colors cursor-pointer whitespace-nowrap"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>Unduh .VCF ({contactBackup.contacts.length})</span>
                    </button>
                  )}
                </div>
              </div>

              {!contactBackup ? (
                <div className="py-6 text-center text-xs text-slate-400 space-y-1">
                  <p className="font-medium text-slate-200">
                    Belum ada data kontak yang dibaca dari perangkat.
                  </p>
                  <p>
                    Klik tombol <span className="text-amber-300 font-semibold">Baca Kontak dari HP</span> saat USB terhubung untuk menyiapkan cadangan .VCF.
                  </p>
                </div>
              ) : contactBackup.permissionBlocked ? (
                <div className="p-3.5 rounded-lg border border-amber-500/40 bg-amber-500/[0.06] text-xs text-amber-200 leading-relaxed">
                  {contactBackup.message}
                </div>
              ) : contactBackup.contacts.length === 0 ? (
                <div className="py-5 text-center text-xs text-slate-400">
                  {contactBackup.message}
                </div>
              ) : (
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400 tabular-nums">
                    <span>
                      Terbaca{' '}
                      <strong className="text-slate-100">
                        {contactBackup.contacts.length}
                      </strong>{' '}
                      kontak dari perangkat Android
                    </span>
                    <span>Format Standar vCard 3.0 (.VCF)</span>
                  </div>
                  <div className="border border-slate-800 rounded-lg divide-y divide-slate-800/80 max-h-72 overflow-y-auto bg-[#0B0E15]">
                    {contactBackup.contacts.slice(0, 80).map((c) => (
                      <div
                        key={c.id}
                        className="px-3.5 py-2.5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1 text-xs"
                      >
                        <span className="font-semibold text-slate-100 truncate">
                          {c.name}
                        </span>
                        <span className="font-mono text-slate-400 tabular-nums truncate">
                          {c.phones.join(' · ') || c.emails.join(' · ') || '-'}
                        </span>
                      </div>
                    ))}
                  </div>
                  {contactBackup.contacts.length > 80 && (
                    <p className="text-[11px] text-slate-400 tabular-nums">
                      Menampilkan 80 dari {contactBackup.contacts.length} kontak di pratinjau. Seluruh kontak tetap disertakan saat unduh .VCF.
                    </p>
                  )}
                </div>
              )}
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
                  handleDownloadScript(
                    `poco-m4-pro-${model}-backup-apk.bat`,
                    generateWindowsBackupScript(selectedIds, model),
                    'Skrip Backup APK (.BAT)'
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
                  handleDownloadScript(
                    `poco-m4-pro-${model}-backup-apk.sh`,
                    generateUnixBackupScript(selectedIds, model),
                    'Skrip Backup APK (.SH)'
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
                  handleDownloadScript(
                    `poco-m4-pro-${model}-restore-apk.bat`,
                    generateWindowsRestoreApkScript(selectedIds, model),
                    'Skrip Restore APK (.BAT)'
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
                  handleDownloadScript(
                    `poco-m4-pro-${model}-restore-apk.sh`,
                    generateUnixRestoreApkScript(selectedIds, model),
                    'Skrip Restore APK (.SH)'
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
                  handleDownloadScript(
                    `poco-m4-pro-${model}-backup-data.bat`,
                    generateWindowsDataBackupScript(selectedIds, model),
                    'Skrip Backup Data (.BAT)'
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
                  handleDownloadScript(
                    `poco-m4-pro-${model}-backup-data.sh`,
                    generateUnixDataBackupScript(selectedIds, model),
                    'Skrip Backup Data (.SH)'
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
                  handleDownloadScript(
                    `poco-m4-pro-${model}-restore-data.bat`,
                    generateWindowsDataRestoreScript(selectedIds, model),
                    'Skrip Restore Data (.BAT)'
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
                  handleDownloadScript(
                    `poco-m4-pro-${model}-restore-data.sh`,
                    generateUnixDataRestoreScript(selectedIds, model),
                    'Skrip Restore Data (.SH)'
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

      {onApplyCloudProfile && (
        <CloudSyncErrorBoundary>
          <CloudProfileSyncModal
            isOpen={isCloudModalOpen}
            onClose={() => setIsCloudModalOpen(false)}
            model={model}
            selectedIds={selectedIds}
            customPackages={customPackages}
            completedAdSteps={completedAdSteps}
            autoBackupBeforeUninstall={autoBackupBeforeUninstall}
            onApplyCloudProfile={onApplyCloudProfile}
          />
        </CloudSyncErrorBoundary>
      )}
    </div>
  );
};
