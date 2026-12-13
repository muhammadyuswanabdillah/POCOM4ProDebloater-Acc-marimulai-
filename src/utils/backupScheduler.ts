import { DeviceModel } from '../data/pocoPackages';
import { isValidPackageId, sanitizePackageIdList } from './security';

export type BackupScheduleFrequency =
  | 'hourly_6'
  | 'daily'
  | 'every_3d'
  | 'weekly'
  | 'custom_hours';

export type BackupScheduleTargetMode =
  | 'selected_queue'
  | 'all_user_apps'
  | 'custom_list';

export interface BackupScheduleRunLog {
  id: string;
  startedAt: number;
  finishedAt: number;
  trigger: 'auto_timer' | 'auto_usb_connect' | 'manual_now';
  status: 'success' | 'partial' | 'error';
  totalPackages: number;
  apkSavedCount: number;
  dataSavedCount: number;
  note: string;
}

export interface BackupScheduleSettings {
  enabled: boolean;
  frequency: BackupScheduleFrequency;
  customIntervalHours: number;
  includeApk: boolean;
  includeAppData: boolean;
  targetMode: BackupScheduleTargetMode;
  customPackageIds: string[];
  autoRunOnUsbConnectIfDue: boolean;
  autoRunWhileUsbConnected: boolean;
  lastRunAt: number | null;
  nextRunAt: number | null;
  lastRunStatus: 'idle' | 'running' | 'success' | 'partial' | 'error' | 'waiting_usb';
  lastRunSummary: string | null;
  history: BackupScheduleRunLog[];
}

const STORAGE_KEY = 'android_debloater_backup_schedule_v1';

export const FREQUENCY_OPTIONS: ReadonlyArray<{
  id: BackupScheduleFrequency;
  label: string;
  hours: number;
  description: string;
}> = [
  {
    id: 'hourly_6',
    label: 'Setiap 6 Jam',
    hours: 6,
    description: 'Cadangan rutin empat kali sehari saat perangkat aktif.',
  },
  {
    id: 'daily',
    label: 'Harian (24 Jam)',
    hours: 24,
    description: 'Direkomendasikan untuk menjaga data harian tetap aman.',
  },
  {
    id: 'every_3d',
    label: 'Setiap 3 Hari',
    hours: 72,
    description: 'Keseimbangan ruang penyimpanan lokal dan keamanan data.',
  },
  {
    id: 'weekly',
    label: 'Mingguan (7 Hari)',
    hours: 168,
    description: 'Arsip berkala seminggu sekali untuk cadangan jangka panjang.',
  },
  {
    id: 'custom_hours',
    label: 'Interval Kustom',
    hours: 12,
    description: 'Tentukan jeda jam sendiri antara 1 hingga 720 jam.',
  },
];

export const DEFAULT_BACKUP_SCHEDULE_SETTINGS: BackupScheduleSettings = {
  enabled: false,
  frequency: 'daily',
  customIntervalHours: 12,
  includeApk: true,
  includeAppData: true,
  targetMode: 'selected_queue',
  customPackageIds: [],
  autoRunOnUsbConnectIfDue: true,
  autoRunWhileUsbConnected: true,
  lastRunAt: null,
  nextRunAt: null,
  lastRunStatus: 'idle',
  lastRunSummary: null,
  history: [],
};

export function clampCustomHours(val: number): number {
  if (!Number.isFinite(val)) return 12;
  return Math.max(1, Math.min(720, Math.round(val)));
}

export function getScheduleIntervalHours(
  settings: Pick<BackupScheduleSettings, 'frequency' | 'customIntervalHours'>
): number {
  if (settings.frequency === 'custom_hours') {
    return clampCustomHours(settings.customIntervalHours);
  }
  const found = FREQUENCY_OPTIONS.find((opt) => opt.id === settings.frequency);
  return found ? found.hours : 24;
}

export function getScheduleIntervalMs(
  settings: Pick<BackupScheduleSettings, 'frequency' | 'customIntervalHours'>
): number {
  return getScheduleIntervalHours(settings) * 60 * 60 * 1000;
}

export function computeNextRunTimestamp(
  settings: Pick<
    BackupScheduleSettings,
    'enabled' | 'frequency' | 'customIntervalHours' | 'lastRunAt'
  >,
  nowMs = Date.now()
): number | null {
  if (!settings.enabled) return null;
  const intervalMs = getScheduleIntervalMs(settings);
  const base =
    typeof settings.lastRunAt === 'number' && Number.isFinite(settings.lastRunAt)
      ? settings.lastRunAt
      : nowMs;
  return base + intervalMs;
}

export function isBackupScheduleDue(
  settings: BackupScheduleSettings,
  nowMs = Date.now()
): boolean {
  if (!settings.enabled) return false;
  if (!settings.includeApk && !settings.includeAppData) return false;
  if (typeof settings.nextRunAt !== 'number') return true;
  return nowMs >= settings.nextRunAt;
}

export function formatCountdownDuration(
  targetMs: number | null,
  nowMs = Date.now()
): string {
  if (targetMs === null || !Number.isFinite(targetMs)) return 'Belum dijadwalkan';
  const diffMs = targetMs - nowMs;
  if (diffMs <= 0) return 'Siap dijalankan sekarang (Jatuh tempo)';

  const totalMinutes = Math.ceil(diffMs / 60000);
  if (totalMinutes < 60) {
    return `${totalMinutes} menit lagi`;
  }
  const totalHours = Math.floor(totalMinutes / 60);
  const remMinutes = totalMinutes % 60;
  if (totalHours < 24) {
    return remMinutes > 0
      ? `${totalHours} jam ${remMinutes} menit lagi`
      : `${totalHours} jam lagi`;
  }
  const days = Math.floor(totalHours / 24);
  const remHours = totalHours % 24;
  return remHours > 0 ? `${days} hari ${remHours} jam lagi` : `${days} hari lagi`;
}

function normalizeScheduleSettings(
  raw: Partial<BackupScheduleSettings>
): BackupScheduleSettings {
  const validFreq: BackupScheduleFrequency =
    raw.frequency === 'hourly_6' ||
    raw.frequency === 'daily' ||
    raw.frequency === 'every_3d' ||
    raw.frequency === 'weekly' ||
    raw.frequency === 'custom_hours'
      ? raw.frequency
      : 'daily';

  const validTarget: BackupScheduleTargetMode =
    raw.targetMode === 'selected_queue' ||
    raw.targetMode === 'all_user_apps' ||
    raw.targetMode === 'custom_list'
      ? raw.targetMode
      : 'selected_queue';

  const customPackageIds = Array.isArray(raw.customPackageIds)
    ? sanitizePackageIdList(
        raw.customPackageIds.filter(
          (id): id is string => typeof id === 'string' && isValidPackageId(id)
        )
      )
    : [];

  const history: BackupScheduleRunLog[] = Array.isArray(raw.history)
    ? raw.history
        .filter(
          (item): item is BackupScheduleRunLog =>
            Boolean(item) &&
            typeof item === 'object' &&
            typeof item.id === 'string' &&
            typeof item.startedAt === 'number' &&
            typeof item.finishedAt === 'number'
        )
        .slice(0, 15)
    : [];

  const validStatus: BackupScheduleSettings['lastRunStatus'] =
    raw.lastRunStatus === 'idle' ||
    raw.lastRunStatus === 'running' ||
    raw.lastRunStatus === 'success' ||
    raw.lastRunStatus === 'partial' ||
    raw.lastRunStatus === 'error' ||
    raw.lastRunStatus === 'waiting_usb'
      ? raw.lastRunStatus === 'running'
        ? 'idle'
        : raw.lastRunStatus
      : 'idle';

  const enabled = Boolean(raw.enabled);
  const customIntervalHours = clampCustomHours(
    typeof raw.customIntervalHours === 'number' ? raw.customIntervalHours : 12
  );
  const lastRunAt =
    typeof raw.lastRunAt === 'number' && Number.isFinite(raw.lastRunAt)
      ? raw.lastRunAt
      : null;

  let nextRunAt =
    typeof raw.nextRunAt === 'number' && Number.isFinite(raw.nextRunAt)
      ? raw.nextRunAt
      : null;
  if (enabled && nextRunAt === null) {
    nextRunAt = computeNextRunTimestamp({
      enabled,
      frequency: validFreq,
      customIntervalHours,
      lastRunAt,
    });
  }
  if (!enabled) {
    nextRunAt = null;
  }

  return {
    enabled,
    frequency: validFreq,
    customIntervalHours,
    includeApk: typeof raw.includeApk === 'boolean' ? raw.includeApk : true,
    includeAppData:
      typeof raw.includeAppData === 'boolean' ? raw.includeAppData : true,
    targetMode: validTarget,
    customPackageIds,
    autoRunOnUsbConnectIfDue:
      typeof raw.autoRunOnUsbConnectIfDue === 'boolean'
        ? raw.autoRunOnUsbConnectIfDue
        : true,
    autoRunWhileUsbConnected:
      typeof raw.autoRunWhileUsbConnected === 'boolean'
        ? raw.autoRunWhileUsbConnected
        : true,
    lastRunAt,
    nextRunAt,
    lastRunStatus: validStatus,
    lastRunSummary:
      typeof raw.lastRunSummary === 'string' ? raw.lastRunSummary : null,
    history,
  };
}

export function loadBackupScheduleSettings(): BackupScheduleSettings {
  if (typeof window === 'undefined') return DEFAULT_BACKUP_SCHEDULE_SETTINGS;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_BACKUP_SCHEDULE_SETTINGS;
    const parsed = JSON.parse(raw) as Partial<BackupScheduleSettings>;
    if (!parsed || typeof parsed !== 'object') {
      return DEFAULT_BACKUP_SCHEDULE_SETTINGS;
    }
    return normalizeScheduleSettings(parsed);
  } catch {
    return DEFAULT_BACKUP_SCHEDULE_SETTINGS;
  }
}

export function saveBackupScheduleSettings(
  next: BackupScheduleSettings
): BackupScheduleSettings {
  const normalized = normalizeScheduleSettings(next);
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(normalized));
    } catch {
      // Ignore storage quota errors
    }
  }
  return normalized;
}

export function generateWindowsScheduledBackupBat(
  rawPackages: string[],
  options: {
    includeApk: boolean;
    includeAppData: boolean;
    model: DeviceModel;
    intervalHours: number;
    targetAllUserApps: boolean;
  }
): string {
  const packages = sanitizePackageIdList(rawPackages);
  const label =
    options.model === 'universal'
      ? 'Android Universal'
      : `POCO M4 Pro (${options.model.toUpperCase()})`;

  const lines = [
    '@echo off',
    'chcp 65001 >nul',
    `title Android Debloater Pro - Jadwal Backup Otomatis (${label})`,
    'setlocal enabledelayedexpansion',
    'where adb >nul 2>nul',
    'if %errorlevel% neq 0 (',
    '  echo [ERROR] adb.exe tidak ditemukan di PATH atau folder saat ini.',
    '  exit /b 1',
    ')',
    'for /f "tokens=1-4 delims=/ " %%a in ("%date%") do set "STAMP=%%d-%%b-%%c"',
    'set "OUT_DIR=%~dp0android_scheduled_backups"',
    'if not exist "%OUT_DIR%" mkdir "%OUT_DIR%"',
    'echo === Memeriksa perangkat ADB terhubung ===',
    'adb get-state 1>nul 2>nul',
    'if %errorlevel% neq 0 (',
    '  echo [SKIP] Tidak ada perangkat Android yang terhubung via USB/Wi-Fi ADB.',
    '  exit /b 0',
    ')',
  ];

  const writePackageSteps = (pkgExpr: string) => {
    lines.push(`echo Memproses ${pkgExpr}...`);
    if (options.includeApk) {
      lines.push(`if not exist "%OUT_DIR%\\apk\\${pkgExpr}" mkdir "%OUT_DIR%\\apk\\${pkgExpr}"`);
      lines.push(
        `for /f "usebackq delims=" %%p in (\`adb shell pm path ${pkgExpr} 2^>nul\`) do (`
      );
      lines.push(`  set "LINE=%%p"`);
      lines.push(`  set "RPATH=!LINE:package:=!"`);
      lines.push(`  for %%F in ("!RPATH!") do adb pull "!RPATH!" "%OUT_DIR%\\apk\\${pkgExpr}\\%%~nxF" >nul`);
      lines.push(`)`);
    }
    if (options.includeAppData) {
      lines.push(`if not exist "%OUT_DIR%\\data\\${pkgExpr}" mkdir "%OUT_DIR%\\data\\${pkgExpr}"`);
      lines.push(
        `adb shell "[ -d /sdcard/Android/data/${pkgExpr} ]" && adb pull "/sdcard/Android/data/${pkgExpr}" "%OUT_DIR%\\data\\${pkgExpr}\\data" >nul 2>nul`
      );
      lines.push(
        `adb shell "[ -d /sdcard/Android/media/${pkgExpr} ]" && adb pull "/sdcard/Android/media/${pkgExpr}" "%OUT_DIR%\\data\\${pkgExpr}\\media" >nul 2>nul`
      );
      lines.push(
        `adb shell "[ -d /sdcard/Android/obb/${pkgExpr} ]" && adb pull "/sdcard/Android/obb/${pkgExpr}" "%OUT_DIR%\\data\\${pkgExpr}\\obb" >nul 2>nul`
      );
    }
  };

  if (options.targetAllUserApps) {
    lines.push('for /f "usebackq delims=" %%k in (`adb shell pm list packages -3`) do (');
    lines.push('  set "PKGLINE=%%k"');
    lines.push('  set "PKG=!PKGLINE:package:=!"');
    writePackageSteps('!PKG!');
    lines.push(')');
  } else {
    packages.forEach((pkg) => {
      writePackageSteps(pkg);
    });
  }

  lines.push('');
  lines.push(`echo Backup terjadwal (interval ${options.intervalHours} jam) selesai ke "%OUT_DIR%".`);
  lines.push('endlocal');
  return lines.join('\r\n');
}

export function generateUnixScheduledBackupSh(
  rawPackages: string[],
  options: {
    includeApk: boolean;
    includeAppData: boolean;
    model: DeviceModel;
    intervalHours: number;
    targetAllUserApps: boolean;
  }
): string {
  const packages = sanitizePackageIdList(rawPackages);
  const lines = [
    '#!/usr/bin/env bash',
    `# Android Debloater Pro - Jadwal Backup Otomatis (${options.intervalHours} jam)`,
    'set -u',
    '',
    'command -v adb >/dev/null 2>&1 || { echo "[ERROR] adb tidak ditemukan."; exit 1; }',
    'if ! adb get-state >/dev/null 2>&1; then',
    '  echo "[SKIP] Tidak ada perangkat Android terhubung lewat ADB."',
    '  exit 0',
    'fi',
    '',
    'OUT_DIR="${HOME}/android_scheduled_backups"',
    'mkdir -p "$OUT_DIR/apk" "$OUT_DIR/data"',
    '',
    'backup_one() {',
    '  local pkg="$1"',
    '  echo "Memproses $pkg..."',
  ];

  if (options.includeApk) {
    lines.push('  PATHS=$(adb shell pm path "$pkg" 2>/dev/null | tr -d "\\r" | sed "s/^package://")');
    lines.push('  if [ -n "$PATHS" ]; then');
    lines.push('    mkdir -p "$OUT_DIR/apk/$pkg"');
    lines.push('    while IFS= read -r apk_path; do');
    lines.push('      [ -n "$apk_path" ] && adb pull "$apk_path" "$OUT_DIR/apk/$pkg/$(basename "$apk_path")" >/dev/null 2>&1 || true');
    lines.push('    done <<< "$PATHS"');
    lines.push('  fi');
  }

  if (options.includeAppData) {
    lines.push('  for sub in data media obb; do');
    lines.push('    if adb shell "[ -d /sdcard/Android/$sub/$pkg ]" 2>/dev/null; then');
    lines.push('      mkdir -p "$OUT_DIR/data/$pkg"');
    lines.push('      adb pull "/sdcard/Android/$sub/$pkg" "$OUT_DIR/data/$pkg/$sub" >/dev/null 2>&1 || true');
    lines.push('    fi');
    lines.push('  done');
  }

  lines.push('}');
  lines.push('');

  if (options.targetAllUserApps) {
    lines.push('for pkg in $(adb shell pm list packages -3 | tr -d "\\r" | sed "s/^package://"); do');
    lines.push('  backup_one "$pkg"');
    lines.push('done');
  } else {
    packages.forEach((pkg) => {
      lines.push(`backup_one "${pkg}"`);
    });
  }

  lines.push('');
  lines.push(`echo "Backup terjadwal selesai disimpan di $OUT_DIR"`);
  return lines.join('\n');
}

export function buildWindowsSchtasksCommand(intervalHours: number): string {
  const safeHours = clampCustomHours(intervalHours);
  if (safeHours >= 24 && safeHours % 24 === 0) {
    const days = Math.max(1, Math.round(safeHours / 24));
    return `schtasks /Create /SC DAILY /MO ${days} /TN "AndroidDebloaterAutoBackup" /TR "%USERPROFILE%\\Downloads\\android-auto-backup.bat" /F`;
  }
  return `schtasks /Create /SC HOURLY /MO ${Math.min(23, safeHours)} /TN "AndroidDebloaterAutoBackup" /TR "%USERPROFILE%\\Downloads\\android-auto-backup.bat" /F`;
}

export function buildUnixCrontabLine(intervalHours: number): string {
  const safeHours = clampCustomHours(intervalHours);
  if (safeHours >= 24) {
    const days = Math.max(1, Math.round(safeHours / 24));
    if (days >= 7) {
      return `0 2 * * 0 /bin/bash "$HOME/Downloads/android-auto-backup.sh" >> "$HOME/android_backup.log" 2>&1`;
    }
    return `0 2 */${days} * * /bin/bash "$HOME/Downloads/android-auto-backup.sh" >> "$HOME/android_backup.log" 2>&1`;
  }
  return `0 */${safeHours} * * * /bin/bash "$HOME/Downloads/android-auto-backup.sh" >> "$HOME/android_backup.log" 2>&1`;
}
