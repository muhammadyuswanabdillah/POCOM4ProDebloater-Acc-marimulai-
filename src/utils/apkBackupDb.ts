export interface ApkBackupFile {
  filename: string;
  remotePath: string;
  data: Uint8Array;
}

export interface ApkBackupRecord {
  packageId: string;
  appName: string;
  createdAt: number;
  totalBytes: number;
  deviceModel: string;
  files: ApkBackupFile[];
}

export interface AppDataBackupRecord {
  packageId: string;
  appName: string;
  createdAt: number;
  totalBytes: number;
  deviceModel: string;
  includedPaths: string[];
  archiveFilename: string;
  archiveData: Uint8Array;
}

const DB_NAME = 'poco_m4_pro_apk_vault';
const DB_VERSION = 2;
const APK_STORE_NAME = 'apk_backups';
const DATA_STORE_NAME = 'data_backups';

function openBackupDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB tidak tersedia di browser ini.'));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(APK_STORE_NAME)) {
        db.createObjectStore(APK_STORE_NAME, { keyPath: 'packageId' });
      }
      if (!db.objectStoreNames.contains(DATA_STORE_NAME)) {
        db.createObjectStore(DATA_STORE_NAME, { keyPath: 'packageId' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () =>
      reject(req.error ?? new Error('Gagal membuka penyimpanan lokal.'));
  });
}

// === APK BACKUPS ===

export async function listApkBackups(): Promise<ApkBackupRecord[]> {
  const db = await openBackupDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(APK_STORE_NAME, 'readonly');
    const store = tx.objectStore(APK_STORE_NAME);
    const req = store.getAll();
    req.onsuccess = () => {
      const list = (req.result as ApkBackupRecord[]) ?? [];
      list.sort((a, b) => b.createdAt - a.createdAt);
      resolve(list);
    };
    req.onerror = () =>
      reject(req.error ?? new Error('Gagal membaca daftar cadangan APK.'));
  });
}

export async function saveApkBackup(record: ApkBackupRecord): Promise<void> {
  const db = await openBackupDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(APK_STORE_NAME, 'readwrite');
    const store = tx.objectStore(APK_STORE_NAME);
    const req = store.put(record);
    req.onsuccess = () => resolve();
    req.onerror = () =>
      reject(
        req.error ?? new Error('Gagal menyimpan cadangan APK ke memori lokal.')
      );
  });
}

export async function deleteApkBackup(packageId: string): Promise<void> {
  const db = await openBackupDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(APK_STORE_NAME, 'readwrite');
    const store = tx.objectStore(APK_STORE_NAME);
    const req = store.delete(packageId);
    req.onsuccess = () => resolve();
    req.onerror = () =>
      reject(req.error ?? new Error('Gagal menghapus cadangan APK.'));
  });
}

export async function clearAllApkBackups(): Promise<void> {
  const db = await openBackupDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(APK_STORE_NAME, 'readwrite');
    const store = tx.objectStore(APK_STORE_NAME);
    const req = store.clear();
    req.onsuccess = () => resolve();
    req.onerror = () =>
      reject(req.error ?? new Error('Gagal mengosongkan gudang cadangan APK.'));
  });
}

// === APP DATA BACKUPS ===

export async function listAppDataBackups(): Promise<AppDataBackupRecord[]> {
  const db = await openBackupDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(DATA_STORE_NAME, 'readonly');
    const store = tx.objectStore(DATA_STORE_NAME);
    const req = store.getAll();
    req.onsuccess = () => {
      const list = (req.result as AppDataBackupRecord[]) ?? [];
      list.sort((a, b) => b.createdAt - a.createdAt);
      resolve(list);
    };
    req.onerror = () =>
      reject(req.error ?? new Error('Gagal membaca daftar cadangan data aplikasi.'));
  });
}

export async function saveAppDataBackup(
  record: AppDataBackupRecord
): Promise<void> {
  const db = await openBackupDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(DATA_STORE_NAME, 'readwrite');
    const store = tx.objectStore(DATA_STORE_NAME);
    const req = store.put(record);
    req.onsuccess = () => resolve();
    req.onerror = () =>
      reject(
        req.error ??
          new Error('Gagal menyimpan cadangan data aplikasi ke memori lokal.')
      );
  });
}

export async function deleteAppDataBackup(packageId: string): Promise<void> {
  const db = await openBackupDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(DATA_STORE_NAME, 'readwrite');
    const store = tx.objectStore(DATA_STORE_NAME);
    const req = store.delete(packageId);
    req.onsuccess = () => resolve();
    req.onerror = () =>
      reject(req.error ?? new Error('Gagal menghapus cadangan data aplikasi.'));
  });
}

export async function clearAllAppDataBackups(): Promise<void> {
  const db = await openBackupDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(DATA_STORE_NAME, 'readwrite');
    const store = tx.objectStore(DATA_STORE_NAME);
    const req = store.clear();
    req.onsuccess = () => resolve();
    req.onerror = () =>
      reject(
        req.error ?? new Error('Gagal mengosongkan gudang cadangan data aplikasi.')
      );
  });
}

export function formatBytes(bytes: number): string {
  if (bytes <= 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB'];
  const i = Math.min(
    Math.floor(Math.log(bytes) / Math.log(1024)),
    units.length - 1
  );
  const val = bytes / Math.pow(1024, i);
  return `${val >= 10 || i === 0 ? val.toFixed(0) : val.toFixed(1)} ${units[i]}`;
}
