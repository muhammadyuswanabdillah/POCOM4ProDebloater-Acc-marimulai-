import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Header, ActiveTab } from './components/Header';
import { PackageManager } from './components/PackageManager';
import { ExecutionSidebar, LogEntry } from './components/ExecutionSidebar';
import { BackupRestoreView } from './components/BackupRestoreView';
import { AdRemovalGuide } from './components/AdRemovalGuide';
import { PerformanceTweaks } from './components/PerformanceTweaks';
import { AdbSetupGuide } from './components/AdbSetupGuide';
import { DeviceHealthMetrics } from './components/DeviceMonitorPanel';
import { JunkFolderItem } from './components/JunkAndSideloaderPanel';
import {
  DeviceModel,
  POCO_PACKAGES,
  PocoPackage,
  PresetId,
} from './data/pocoPackages';
import { ActionMode, buildShellCommand, downloadTextFile } from './utils/scriptGenerator';
import {
  AdbDeviceInfo,
  WebAdbClient,
  isWebUsbSupported,
} from './utils/webAdb';
import {
  ApkBackupFile,
  ApkBackupRecord,
  AppDataBackupRecord,
  clearAllApkBackups,
  clearAllAppDataBackups,
  deleteApkBackup,
  deleteAppDataBackup,
  formatBytes,
  listApkBackups,
  listAppDataBackups,
  saveApkBackup,
  saveAppDataBackup,
} from './utils/apkBackupDb';

const STORAGE_KEYS = {
  model: 'poco_debloat_model_v1',
  selected: 'poco_debloat_selected_v1',
  customPackages: 'poco_debloat_custom_v1',
  adChecklist: 'poco_debloat_ad_steps_v1',
  autoBackup: 'poco_debloat_autobackup_v1',
};

function getPresetIds(preset: PresetId, model: DeviceModel): string[] {
  return POCO_PACKAGES.filter(
    (pkg) =>
      (pkg.models === 'both' || pkg.models === model) &&
      pkg.safety !== 'critical' &&
      pkg.presets.includes(preset)
  ).map((pkg) => pkg.id);
}

function nowTimeLabel(): string {
  const d = new Date();
  return d.toLocaleTimeString('id-ID', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}

export default function App() {
  const [activeTab, setActiveTab] = useState<ActiveTab>('packages');

  const [model, setModel] = useState<DeviceModel>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEYS.model);
      if (saved === '4g' || saved === '5g') return saved;
    } catch {
      // Ignore storage errors
    }
    return '4g';
  });

  const [customPackages, setCustomPackages] = useState<PocoPackage[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEYS.customPackages);
      if (saved) return JSON.parse(saved) as PocoPackage[];
    } catch {
      // Ignore storage errors
    }
    return [];
  });

  const [selectedIds, setSelectedIds] = useState<string[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEYS.selected);
      if (saved) return JSON.parse(saved) as string[];
    } catch {
      // Ignore storage errors
    }
    return getPresetIds('recommended', '4g');
  });

  const [completedAdSteps, setCompletedAdSteps] = useState<string[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEYS.adChecklist);
      if (saved) return JSON.parse(saved) as string[];
    } catch {
      // Ignore storage errors
    }
    return [];
  });

  const [autoBackupBeforeUninstall, setAutoBackupBeforeUninstall] = useState<boolean>(
    () => {
      try {
        const saved = localStorage.getItem(STORAGE_KEYS.autoBackup);
        if (saved !== null) return saved === 'true';
      } catch {
        // Ignore
      }
      return true;
    }
  );

  const [mode, setMode] = useState<ActionMode>('uninstall');

  // Local IndexedDB APK & App Data backups
  const [apkBackups, setApkBackups] = useState<ApkBackupRecord[]>([]);
  const [dataBackups, setDataBackups] = useState<AppDataBackupRecord[]>([]);
  const [isLoadingBackups, setIsLoadingBackups] = useState(true);
  const [backupProgressText, setBackupProgressText] = useState<string | null>(
    null
  );

  // WebUSB ADB states
  const adbRef = useRef<WebAdbClient | null>(null);
  const [isUsbConnected, setIsUsbConnected] = useState(false);
  const [isConnecting, setIsConnecting] = useState(false);
  const [isExecuting, setIsExecuting] = useState(false);
  const [deviceInfo, setDeviceInfo] = useState<AdbDeviceInfo | null>(null);
  const [usbError, setUsbError] = useState<string | null>(null);
  const [installedPackages, setInstalledPackages] = useState<Set<string> | null>(
    null
  );
  const [userPackages, setUserPackages] = useState<Set<string> | null>(null);
  const [systemPackages, setSystemPackages] = useState<Set<string> | null>(null);
  const [displayDensity, setDisplayDensity] = useState<{
    physical: number | null;
    override: number | null;
  } | null>(null);
  const [healthMetrics, setHealthMetrics] =
    useState<DeviceHealthMetrics | null>(null);
  const [screenshotUrl, setScreenshotUrl] = useState<string | null>(null);
  const [junkItems, setJunkItems] = useState<JunkFolderItem[] | null>(null);
  const [logs, setLogs] = useState<LogEntry[]>([]);

  const reloadBackups = useCallback(async () => {
    try {
      const [apks, dataList] = await Promise.all([
        listApkBackups(),
        listAppDataBackups(),
      ]);
      setApkBackups(apks);
      setDataBackups(dataList);
    } catch {
      // IndexedDB unavailable
    } finally {
      setIsLoadingBackups(false);
    }
  }, []);

  useEffect(() => {
    reloadBackups();
  }, [reloadBackups]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.model, model);
    } catch {
      // Ignore
    }
  }, [model]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.selected, JSON.stringify(selectedIds));
    } catch {
      // Ignore
    }
  }, [selectedIds]);

  useEffect(() => {
    try {
      localStorage.setItem(
        STORAGE_KEYS.customPackages,
        JSON.stringify(customPackages)
      );
    } catch {
      // Ignore
    }
  }, [customPackages]);

  useEffect(() => {
    try {
      localStorage.setItem(
        STORAGE_KEYS.adChecklist,
        JSON.stringify(completedAdSteps)
      );
    } catch {
      // Ignore
    }
  }, [completedAdSteps]);

  useEffect(() => {
    try {
      localStorage.setItem(
        STORAGE_KEYS.autoBackup,
        String(autoBackupBeforeUninstall)
      );
    } catch {
      // Ignore
    }
  }, [autoBackupBeforeUninstall]);

  const allPackages = useMemo(
    () => [...POCO_PACKAGES, ...customPackages],
    [customPackages]
  );

  const backedUpIds = useMemo(
    () => new Set(apkBackups.map((b) => b.packageId)),
    [apkBackups]
  );

  const estimatedRamMb = useMemo(() => {
    const selectedSet = new Set(selectedIds);
    return allPackages.reduce((sum, pkg) => {
      if (selectedSet.has(pkg.id)) return sum + pkg.ramImpactMb;
      return sum;
    }, 0);
  }, [allPackages, selectedIds]);

  const appendLog = (
    command: string,
    output: string,
    status: LogEntry['status']
  ) => {
    setLogs((prev) => [
      {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        time: nowTimeLabel(),
        command,
        output,
        status,
      },
      ...prev,
    ]);
  };

  const scanInstalledPackages = async (client: WebAdbClient) => {
    const detailed = await client.listInstalledPackagesDetailed();
    setInstalledPackages(detailed.all);
    setUserPackages(detailed.user);
    setSystemPackages(detailed.system);
    appendLog(
      'pm list packages',
      `Terdeteksi ${detailed.all.size} paket (${detailed.user.size} aplikasi pengguna, ${detailed.system.size} sistem).`,
      'info'
    );
  };

  const refreshDisplayDensity = async (client: WebAdbClient) => {
    try {
      const density = await client.getDisplayDensity();
      setDisplayDensity(density);
    } catch {
      // Ignore density read failure
    }
  };

  const refreshHealthMetrics = async (client: WebAdbClient) => {
    try {
      const metrics = await client.getDeviceHealthMetrics();
      setHealthMetrics(metrics);
    } catch {
      // Ignore health read failure
    }
  };

  const resetDeviceSessionStates = () => {
    setIsUsbConnected(false);
    setDeviceInfo(null);
    setInstalledPackages(null);
    setUserPackages(null);
    setSystemPackages(null);
    setDisplayDensity(null);
    setHealthMetrics(null);
    setJunkItems(null);
    setScreenshotUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return null;
    });
  };

  const handleToggleUsb = async () => {
    if (isUsbConnected && adbRef.current) {
      await adbRef.current.disconnect();
      adbRef.current = null;
      resetDeviceSessionStates();
      setUsbError(null);
      return;
    }

    if (!isWebUsbSupported()) {
      setUsbError(
        'Browser ini tidak mendukung WebUSB. Buka aplikasi di Google Chrome / Microsoft Edge pada tab langsung, atau unduh Skrip Windows (.bat) / Mac-Linux (.sh) di Panel Eksekusi.'
      );
      return;
    }

    setUsbError(null);
    setIsConnecting(true);
    const client = new WebAdbClient();

    try {
      const info = await client.connect((statusMsg) => {
        appendLog('WebUSB ADB', statusMsg, 'info');
      });
      adbRef.current = client;
      setDeviceInfo(info);
      setIsUsbConnected(true);

      const codename = info.deviceCodename.toLowerCase();
      if (codename.includes('evergreen')) {
        setModel('5g');
      } else if (codename.includes('fleur') || codename.includes('miel')) {
        setModel('4g');
      }

      await scanInstalledPackages(client);
      await refreshDisplayDensity(client);
      await refreshHealthMetrics(client);
    } catch (err) {
      await client.disconnect();
      const message =
        err instanceof Error
          ? err.message
          : 'Gagal menghubungkan ke perangkat USB.';

      if (
        message.toLowerCase().includes('permissions policy') ||
        message.toLowerCase().includes('disallowed') ||
        message.toLowerCase().includes('access denied')
      ) {
        setUsbError(
          'Akses WebUSB diblokir oleh kebijakan jendela iframe/preview. Buka aplikasi di tab browser penuh (Chrome/Edge) untuk koneksi USB langsung, atau gunakan tombol Skrip Windows (.bat) / Mac-Linux (.sh).'
        );
      } else if (message.toLowerCase().includes('no device selected')) {
        setUsbError(null);
      } else {
        setUsbError(message);
      }
    } finally {
      setIsConnecting(false);
    }
  };

  const pullAndStoreApk = async (
    client: WebAdbClient,
    pkgId: string,
    appName: string
  ): Promise<boolean> => {
    const paths = await client.getPackageApkPaths(pkgId);
    if (paths.length === 0) {
      appendLog(
        `pm path ${pkgId}`,
        'Paket tidak ditemukan atau sudah dihapus sebelumnya.',
        'info'
      );
      return false;
    }

    const files: ApkBackupFile[] = [];
    let totalBytes = 0;

    for (let i = 0; i < paths.length; i++) {
      const remotePath = paths[i];
      const filename = remotePath.split('/').pop() || `part_${i}.apk`;
      setBackupProgressText(
        `Menarik APK ${appName} (${i + 1}/${paths.length}): ${filename}...`
      );
      const data = await client.pullFile(remotePath, (bytes) => {
        setBackupProgressText(
          `Menarik ${appName} (${filename}): ${formatBytes(bytes)}...`
        );
      });
      files.push({ filename, remotePath, data });
      totalBytes += data.length;
    }

    const record: ApkBackupRecord = {
      packageId: pkgId,
      appName,
      createdAt: Date.now(),
      totalBytes,
      deviceModel: deviceInfo?.modelName || `POCO M4 Pro (${model.toUpperCase()})`,
      files,
    };

    await saveApkBackup(record);
    appendLog(
      `backup ${pkgId}`,
      `Berhasil mencadangkan ${files.length} file APK (${formatBytes(totalBytes)}) ke memori lokal.`,
      'ok'
    );
    return true;
  };

  const handleBackupPackageIds = async (pkgIds: string[]) => {
    const client = adbRef.current;
    if (!client || !client.isConnected() || pkgIds.length === 0) return;

    setIsExecuting(true);
    setUsbError(null);
    try {
      for (const id of pkgIds) {
        const pkg = allPackages.find((p) => p.id === id);
        const appName = pkg?.name ?? id;
        try {
          await pullAndStoreApk(client, id, appName);
        } catch (err) {
          appendLog(
            `backup ${id}`,
            err instanceof Error ? err.message : 'Gagal menarik APK.',
            'error'
          );
        }
      }
      await reloadBackups();
    } finally {
      setBackupProgressText(null);
      setIsExecuting(false);
    }
  };

  const handleRestoreRecord = async (record: ApkBackupRecord) => {
    const client = adbRef.current;
    if (!client || !client.isConnected()) return;

    setIsExecuting(true);
    setUsbError(null);
    try {
      setBackupProgressText(`Memulihkan ${record.appName} ke perangkat...`);
      const out = await client.installApkFiles(
        record.files.map((f) => ({ filename: f.filename, data: f.data })),
        record.packageId,
        (msg) => setBackupProgressText(msg)
      );
      appendLog(`restore ${record.packageId}`, out, 'ok');
      await scanInstalledPackages(client);
    } catch (err) {
      appendLog(
        `restore ${record.packageId}`,
        err instanceof Error ? err.message : 'Gagal memulihkan APK.',
        'error'
      );
    } finally {
      setBackupProgressText(null);
      setIsExecuting(false);
    }
  };

  const handleRestoreSingleById = async (packageId: string) => {
    const record = apkBackups.find((b) => b.packageId === packageId);
    if (record) {
      await handleRestoreRecord(record);
    }
  };

  const handleDeleteBackup = async (packageId: string) => {
    await deleteApkBackup(packageId);
    await reloadBackups();
  };

  const handleClearAllBackups = async () => {
    await clearAllApkBackups();
    await reloadBackups();
  };

  const handleImportLocalApks = async (
    fileList: FileList,
    customPkgId?: string
  ) => {
    const filesArr = Array.from(fileList);
    if (filesArr.length === 0) return;

    const firstFile = filesArr[0];
    const inferredPkgId =
      customPkgId ||
      firstFile.name
        .replace(/\.apk$/i, '')
        .replace(/_(base|split_.*)$/i, '');

    if (!inferredPkgId) {
      throw new Error('Nama file APK atau package ID tidak valid.');
    }

    const loadedFiles: ApkBackupFile[] = [];
    let totalBytes = 0;

    for (const file of filesArr) {
      const buf = new Uint8Array(await file.arrayBuffer());
      loadedFiles.push({
        filename: file.name,
        remotePath: 'local-import',
        data: buf,
      });
      totalBytes += buf.length;
    }

    const matchedPkg = allPackages.find((p) => p.id === inferredPkgId);
    const record: ApkBackupRecord = {
      packageId: inferredPkgId,
      appName: matchedPkg?.name ?? inferredPkgId,
      createdAt: Date.now(),
      totalBytes,
      deviceModel: 'File Lokal (.apk)',
      files: loadedFiles,
    };

    await saveApkBackup(record);
    await reloadBackups();
  };

  const handleBackupDataPackageIds = async (pkgIds: string[]) => {
    const client = adbRef.current;
    if (!client || !client.isConnected() || pkgIds.length === 0) return;

    setIsExecuting(true);
    setUsbError(null);
    try {
      for (const id of pkgIds) {
        const pkg = allPackages.find((p) => p.id === id);
        const appName = pkg?.name ?? id;
        try {
          const { archiveData, includedPaths } =
            await client.pullPackageDataTar(id, (msg) =>
              setBackupProgressText(msg)
            );
          const record: AppDataBackupRecord = {
            packageId: id,
            appName,
            createdAt: Date.now(),
            totalBytes: archiveData.length,
            deviceModel:
              deviceInfo?.modelName || `POCO M4 Pro (${model.toUpperCase()})`,
            includedPaths,
            archiveFilename: `${id}_data.tar`,
            archiveData,
          };
          await saveAppDataBackup(record);
          appendLog(
            `backup-data ${id}`,
            `Berhasil mencadangkan data (${includedPaths.join(', ')}) sebesar ${formatBytes(archiveData.length)}.`,
            'ok'
          );
        } catch (err) {
          appendLog(
            `backup-data ${id}`,
            err instanceof Error ? err.message : 'Gagal mencadangkan data.',
            'info'
          );
        }
      }
      await reloadBackups();
    } finally {
      setBackupProgressText(null);
      setIsExecuting(false);
    }
  };

  const handleRestoreDataRecord = async (record: AppDataBackupRecord) => {
    const client = adbRef.current;
    if (!client || !client.isConnected()) return;

    setIsExecuting(true);
    setUsbError(null);
    try {
      const out = await client.restorePackageDataTar(
        record.packageId,
        record.archiveData,
        (msg) => setBackupProgressText(msg)
      );
      appendLog(`restore-data ${record.packageId}`, out, 'ok');
    } catch (err) {
      appendLog(
        `restore-data ${record.packageId}`,
        err instanceof Error ? err.message : 'Gagal memulihkan data aplikasi.',
        'error'
      );
    } finally {
      setBackupProgressText(null);
      setIsExecuting(false);
    }
  };

  const handleDeleteDataBackup = async (packageId: string) => {
    await deleteAppDataBackup(packageId);
    await reloadBackups();
  };

  const handleClearAllDataBackups = async () => {
    await clearAllAppDataBackups();
    await reloadBackups();
  };

  const handleImportLocalDataTar = async (
    file: File,
    customPkgId?: string
  ) => {
    const inferredPkgId =
      customPkgId ||
      file.name.replace(/_data\.tar$/i, '').replace(/\.tar$/i, '');

    if (!inferredPkgId) {
      throw new Error('Nama file arsip .tar atau package ID tidak valid.');
    }

    const archiveData = new Uint8Array(await file.arrayBuffer());
    const matchedPkg = allPackages.find((p) => p.id === inferredPkgId);
    const record: AppDataBackupRecord = {
      packageId: inferredPkgId,
      appName: matchedPkg?.name ?? inferredPkgId,
      createdAt: Date.now(),
      totalBytes: archiveData.length,
      deviceModel: 'Arsip Lokal (.tar)',
      includedPaths: [`Android/data/${inferredPkgId}`],
      archiveFilename: file.name,
      archiveData,
    };

    await saveAppDataBackup(record);
    await reloadBackups();
  };

  const handleExportProfileJson = () => {
    const payload = {
      schema: 'poco-m4-pro-debloater-profile-v1',
      exportedAt: new Date().toISOString(),
      model,
      selectedIds,
      customPackages,
      completedAdSteps,
      autoBackupBeforeUninstall,
    };
    downloadTextFile(
      `poco-m4-pro-${model}-profil-debloat.json`,
      JSON.stringify(payload, null, 2)
    );
  };

  const handleImportProfileJson = async (file: File) => {
    const text = await file.text();
    const parsed = JSON.parse(text) as {
      schema?: string;
      model?: DeviceModel;
      selectedIds?: string[];
      customPackages?: PocoPackage[];
      completedAdSteps?: string[];
      autoBackupBeforeUninstall?: boolean;
    };

    if (
      parsed.schema !== 'poco-m4-pro-debloater-profile-v1' ||
      !Array.isArray(parsed.selectedIds)
    ) {
      throw new Error('Format file profil JSON tidak valid.');
    }

    if (parsed.model === '4g' || parsed.model === '5g') {
      setModel(parsed.model);
    }
    if (Array.isArray(parsed.customPackages)) {
      setCustomPackages(parsed.customPackages);
    }
    setSelectedIds(parsed.selectedIds);
    if (Array.isArray(parsed.completedAdSteps)) {
      setCompletedAdSteps(parsed.completedAdSteps);
    }
    if (typeof parsed.autoBackupBeforeUninstall === 'boolean') {
      setAutoBackupBeforeUninstall(parsed.autoBackupBeforeUninstall);
    }
  };

  const handleChangeModel = (nextModel: DeviceModel) => {
    setModel(nextModel);
    setSelectedIds((prev) =>
      prev.filter((id) => {
        const pkg = allPackages.find((p) => p.id === id);
        return !pkg || pkg.models === 'both' || pkg.models === nextModel;
      })
    );
  };

  const handleChangeMode = (nextMode: ActionMode) => {
    setMode(nextMode);
    if (nextMode !== 'restore') {
      setSelectedIds((prev) =>
        prev.filter((id) => {
          const pkg = allPackages.find((p) => p.id === id);
          return !pkg || pkg.safety !== 'critical';
        })
      );
    }
  };

  const handleTogglePackage = (id: string) => {
    const pkg = allPackages.find((p) => p.id === id);
    if (pkg?.safety === 'critical' && mode !== 'restore') return;

    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const handleApplyPreset = (preset: PresetId) => {
    setMode('uninstall');
    setSelectedIds(getPresetIds(preset, model));
  };

  const handleSelectVisibleSafe = (ids: string[]) => {
    setSelectedIds((prev) => {
      const merged = new Set(prev);
      ids.forEach((id) => merged.add(id));
      return Array.from(merged);
    });
  };

  const handleAddCustomPackage = (packageId: string) => {
    if (!allPackages.some((p) => p.id === packageId)) {
      const customPkg: PocoPackage = {
        id: packageId,
        name: packageId,
        category: 'vendor',
        safety: 'caution',
        models: 'both',
        ramImpactMb: 20,
        description: 'Paket kustom yang ditambahkan secara manual oleh pengguna.',
        presets: [],
      };
      setCustomPackages((prev) => [...prev, customPkg]);
    }
    setSelectedIds((prev) =>
      prev.includes(packageId) ? prev : [...prev, packageId]
    );
  };

  const handleExecuteUsb = async () => {
    const client = adbRef.current;
    if (!client || !client.isConnected() || selectedIds.length === 0) return;

    setIsExecuting(true);
    setUsbError(null);

    try {
      for (const pkgId of selectedIds) {
        const pkg = allPackages.find((p) => p.id === pkgId);
        const appName = pkg?.name ?? pkgId;

        if (mode === 'uninstall' && autoBackupBeforeUninstall) {
          try {
            await pullAndStoreApk(client, pkgId, appName);
          } catch (backupErr) {
            appendLog(
              `backup ${pkgId}`,
              backupErr instanceof Error
                ? backupErr.message
                : 'Backup dilewati karena paket tidak ditemukan.',
              'info'
            );
          }
        }

        const cmd = buildShellCommand(pkgId, mode);
        try {
          const out = await client.shell(cmd);
          const normalized = out || 'Selesai';
          const isSuccess =
            normalized.toLowerCase().includes('success') ||
            normalized.toLowerCase().includes('installed') ||
            normalized.toLowerCase().includes('new state') ||
            normalized === 'Selesai';

          appendLog(cmd, normalized, isSuccess ? 'ok' : 'error');

          if (mode === 'restore') {
            await client.shell(`pm enable ${pkgId}`);
          }
        } catch (cmdErr) {
          appendLog(
            cmd,
            cmdErr instanceof Error ? cmdErr.message : 'Gagal menjalankan perintah.',
            'error'
          );
        }
      }
      await reloadBackups();
      await scanInstalledPackages(client);
    } catch (err) {
      setUsbError(
        err instanceof Error
          ? err.message
          : 'Koneksi USB terputus saat menjalankan perintah.'
      );
    } finally {
      setBackupProgressText(null);
      setIsExecuting(false);
    }
  };

  const handleRunRawCommands = async (title: string, commands: string[]) => {
    const client = adbRef.current;
    if (!client || !client.isConnected()) return;

    setIsExecuting(true);
    try {
      for (const cmd of commands) {
        const out = await client.shell(cmd);
        appendLog(cmd, out || `${title}: diterapkan`, 'ok');
      }
    } catch (err) {
      appendLog(
        title,
        err instanceof Error ? err.message : 'Gagal menerapkan optimasi.',
        'error'
      );
    } finally {
      setIsExecuting(false);
    }
  };

  const handleRefreshMetrics = async () => {
    const client = adbRef.current;
    if (!client || !client.isConnected()) return;
    setIsExecuting(true);
    try {
      const metrics = await client.getDeviceHealthMetrics();
      setHealthMetrics(metrics);
      appendLog(
        'dumpsys battery / meminfo / df',
        `Baterai ${metrics.batteryLevel ?? '-'}% (${metrics.batteryTempC !== null ? `${metrics.batteryTempC.toFixed(1)}°C` : '-'}), RAM bebas ${metrics.memAvailableMb} MB.`,
        'info'
      );
    } catch (err) {
      appendLog(
        'Monitor Perangkat',
        err instanceof Error ? err.message : 'Gagal membaca statistik HP.',
        'error'
      );
    } finally {
      setIsExecuting(false);
    }
  };

  const handleCaptureScreenshot = async () => {
    const client = adbRef.current;
    if (!client || !client.isConnected()) return;
    setIsExecuting(true);
    try {
      const pngBytes = await client.captureScreenshot();
      const blob = new Blob([pngBytes.slice().buffer], { type: 'image/png' });
      const nextUrl = URL.createObjectURL(blob);
      setScreenshotUrl((prev) => {
        if (prev) URL.revokeObjectURL(prev);
        return nextUrl;
      });
      appendLog(
        'screencap -p',
        `Screenshot layar berhasil ditangkap (${formatBytes(pngBytes.length)}).`,
        'ok'
      );
    } catch (err) {
      appendLog(
        'screencap -p',
        err instanceof Error ? err.message : 'Gagal mengambil screenshot.',
        'error'
      );
    } finally {
      setIsExecuting(false);
    }
  };

  const handleReboot = async (target: 'system' | 'recovery' | 'bootloader') => {
    const client = adbRef.current;
    if (!client || !client.isConnected()) return;
    setIsExecuting(true);
    try {
      await client.rebootDevice(target);
      adbRef.current = null;
      resetDeviceSessionStates();
      appendLog(
        `adb reboot ${target === 'system' ? '' : target}`.trim(),
        'Perintah reboot dikirim ke POCO M4 Pro. Hubungkan ulang USB setelah HP menyala.',
        'ok'
      );
    } catch (err) {
      appendLog(
        `adb reboot ${target}`,
        err instanceof Error ? err.message : 'Gagal mengirim perintah reboot.',
        'error'
      );
    } finally {
      setIsExecuting(false);
    }
  };

  const handleScanJunk = async () => {
    const client = adbRef.current;
    if (!client || !client.isConnected()) return;
    setIsExecuting(true);
    try {
      const found = await client.scanJunkFolders(installedPackages);
      setJunkItems(found);
      const totalKb = found.reduce((s, item) => s + item.sizeKb, 0);
      appendLog(
        'scan junk & orphan folders',
        `Ditemukan ${found.length} folder sisa/log (${formatBytes(totalKb * 1024)}).`,
        'info'
      );
    } catch (err) {
      appendLog(
        'scan junk',
        err instanceof Error ? err.message : 'Gagal memindai folder sampah.',
        'error'
      );
    } finally {
      setIsExecuting(false);
    }
  };

  const handleCleanJunkPaths = async (paths: string[]) => {
    const client = adbRef.current;
    if (!client || !client.isConnected() || paths.length === 0) return;

    const safePaths = paths.filter(
      (p) =>
        p.startsWith('/sdcard/') &&
        p !== '/sdcard/' &&
        p !== '/sdcard/Android/data' &&
        p !== '/sdcard/Android/data/' &&
        !p.includes('"') &&
        !p.includes('..')
    );
    if (safePaths.length === 0) return;

    setIsExecuting(true);
    try {
      for (const p of safePaths) {
        await client.shell(`rm -rf "${p}"`);
        appendLog(`rm -rf "${p}"`, 'Folder sampah berhasil dihapus.', 'ok');
      }
      const updated = await client.scanJunkFolders(installedPackages);
      setJunkItems(updated);
      await refreshHealthMetrics(client);
    } catch (err) {
      appendLog(
        'clean junk',
        err instanceof Error ? err.message : 'Gagal membersihkan folder.',
        'error'
      );
    } finally {
      setIsExecuting(false);
    }
  };

  const handleBatchInstallApks = async (
    fileList: FileList
  ): Promise<Array<{ filename: string; ok: boolean; message: string }>> => {
    const client = adbRef.current;
    if (!client || !client.isConnected()) return [];

    const files = Array.from(fileList);
    const results: Array<{ filename: string; ok: boolean; message: string }> = [];
    setIsExecuting(true);

    try {
      for (let i = 0; i < files.length; i++) {
        const file = files[i];
        try {
          setBackupProgressText(
            `Memasang APK (${i + 1}/${files.length}): ${file.name}...`
          );
          const data = new Uint8Array(await file.arrayBuffer());
          const out = await client.installApkFiles(
            [{ filename: file.name, data }],
            undefined,
            (msg) => setBackupProgressText(msg)
          );
          appendLog(`pm install ${file.name}`, out, 'ok');
          results.push({ filename: file.name, ok: true, message: out });
        } catch (err) {
          const msg =
            err instanceof Error ? err.message : 'Gagal menginstal APK.';
          appendLog(`pm install ${file.name}`, msg, 'error');
          results.push({ filename: file.name, ok: false, message: msg });
        }
      }
      await scanInstalledPackages(client);
      return results;
    } finally {
      setBackupProgressText(null);
      setIsExecuting(false);
    }
  };

  const handleToggleAdStep = (stepId: string) => {
    setCompletedAdSteps((prev) =>
      prev.includes(stepId)
        ? prev.filter((id) => id !== stepId)
        : [...prev, stepId]
    );
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#090B10] text-slate-100">
      <Header
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        isUsbConnected={isUsbConnected}
        isConnecting={isConnecting}
        onToggleUsb={handleToggleUsb}
      />

      <main className="flex-1 max-w-[1440px] w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8">
        <div className="grid grid-cols-1 xl:grid-cols-[1fr_380px] gap-6 items-start">
          <div className="min-w-0">
            <AnimatePresence mode="wait">
              <motion.div
                key={activeTab}
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -4 }}
                transition={{ duration: 0.15, ease: [0.16, 1, 0.3, 1] }}
              >
                {activeTab === 'packages' && (
                  <PackageManager
                    model={model}
                    onChangeModel={handleChangeModel}
                    packages={allPackages}
                    selectedIds={selectedIds}
                    estimatedRamMb={estimatedRamMb}
                    onTogglePackage={handleTogglePackage}
                    onApplyPreset={handleApplyPreset}
                    onSelectVisibleSafe={handleSelectVisibleSafe}
                    onAddCustomPackage={handleAddCustomPackage}
                    installedPackages={installedPackages}
                    userPackages={userPackages}
                    systemPackages={systemPackages}
                    backedUpIds={backedUpIds}
                    isUsbConnected={isUsbConnected}
                    isExecuting={isExecuting}
                    onConnectUsb={handleToggleUsb}
                    onRescanInstalled={() => {
                      if (adbRef.current && adbRef.current.isConnected()) {
                        scanInstalledPackages(adbRef.current);
                      }
                    }}
                    onRunCommands={handleRunRawCommands}
                    onBackupSinglePackage={(pkg) =>
                      handleBackupPackageIds([pkg.id])
                    }
                    onRestoreSinglePackage={handleRestoreSingleById}
                    mode={mode}
                  />
                )}

                {activeTab === 'backup' && (
                  <BackupRestoreView
                    model={model}
                    selectedIds={selectedIds}
                    backups={apkBackups}
                    dataBackups={dataBackups}
                    isLoadingBackups={isLoadingBackups}
                    isUsbConnected={isUsbConnected}
                    isExecuting={isExecuting}
                    backupProgressText={backupProgressText}
                    onBackupSelectedViaUsb={() =>
                      handleBackupPackageIds(selectedIds)
                    }
                    onRestoreBackupViaUsb={handleRestoreRecord}
                    onDeleteBackup={handleDeleteBackup}
                    onClearAllBackups={handleClearAllBackups}
                    onImportLocalApks={handleImportLocalApks}
                    onBackupDataSelectedViaUsb={() =>
                      handleBackupDataPackageIds(selectedIds)
                    }
                    onRestoreDataBackupViaUsb={handleRestoreDataRecord}
                    onDeleteDataBackup={handleDeleteDataBackup}
                    onClearAllDataBackups={handleClearAllDataBackups}
                    onImportLocalDataTar={handleImportLocalDataTar}
                    onExportProfileJson={handleExportProfileJson}
                    onImportProfileJson={handleImportProfileJson}
                    customPackagesCount={customPackages.length}
                    completedAdStepsCount={completedAdSteps.length}
                  />
                )}

                {activeTab === 'ads' && (
                  <AdRemovalGuide
                    completedSteps={completedAdSteps}
                    onToggleStep={handleToggleAdStep}
                    isUsbConnected={isUsbConnected}
                    isApplyingDns={isExecuting}
                    onApplyAdGuardDns={() =>
                      handleRunRawCommands('AdGuard Private DNS', [
                        'settings put global private_dns_mode hostname',
                        'settings put global private_dns_specifier dns.adguard-dns.com',
                      ])
                    }
                  />
                )}

                {activeTab === 'performance' && (
                  <PerformanceTweaks
                    isUsbConnected={isUsbConnected}
                    isExecuting={isExecuting}
                    userPackages={userPackages}
                    displayDensity={displayDensity}
                    healthMetrics={healthMetrics}
                    screenshotUrl={screenshotUrl}
                    junkItems={junkItems}
                    onConnectUsb={handleToggleUsb}
                    onRefreshDensity={() => {
                      if (adbRef.current && adbRef.current.isConnected()) {
                        refreshDisplayDensity(adbRef.current);
                      }
                    }}
                    onRunCommands={handleRunRawCommands}
                    onRefreshMetrics={handleRefreshMetrics}
                    onCaptureScreenshot={handleCaptureScreenshot}
                    onReboot={handleReboot}
                    onScanJunk={handleScanJunk}
                    onCleanJunkPaths={handleCleanJunkPaths}
                    onBatchInstallApks={handleBatchInstallApks}
                  />
                )}

                {activeTab === 'guide' && <AdbSetupGuide />}
              </motion.div>
            </AnimatePresence>
          </div>

          <div className="xl:sticky xl:top-24">
            <ExecutionSidebar
              model={model}
              selectedIds={selectedIds}
              estimatedRamMb={estimatedRamMb}
              mode={mode}
              onChangeMode={handleChangeMode}
              onClearSelection={() => setSelectedIds([])}
              isUsbConnected={isUsbConnected}
              deviceInfo={deviceInfo}
              usbError={usbError}
              isExecuting={isExecuting}
              onExecuteUsb={handleExecuteUsb}
              onScanInstalled={() => {
                if (adbRef.current && adbRef.current.isConnected()) {
                  scanInstalledPackages(adbRef.current);
                }
              }}
              autoBackupBeforeUninstall={autoBackupBeforeUninstall}
              onToggleAutoBackup={setAutoBackupBeforeUninstall}
              backedUpCount={apkBackups.length}
              onBackupSelectedViaUsb={() => handleBackupPackageIds(selectedIds)}
              onOpenBackupTab={() => setActiveTab('backup')}
              logs={logs}
              onClearLogs={() => setLogs([])}
            />
          </div>
        </div>
      </main>

      <footer className="border-t border-slate-800/90 bg-[#0B0E15] mt-12">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 text-xs text-slate-400">
          <span>
            POCO M4 Pro Debloater · Pembersihan aman tanpa root untuk MIUI 13/14 &amp; HyperOS
          </span>
          <span>
            Cadangan APK &amp; data disimpan secara lokal di perangkat Anda dan dapat dipulihkan kapan saja.
          </span>
        </div>
      </footer>
    </div>
  );
}
