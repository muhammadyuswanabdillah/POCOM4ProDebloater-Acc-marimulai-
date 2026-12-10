import { DeviceModel } from '../data/pocoPackages';
import { isValidPackageId, sanitizePackageIdList } from './security';

export type ActionMode = 'uninstall' | 'disable' | 'restore';

export function buildShellCommand(packageId: string, mode: ActionMode): string {
  const cleanPkg = packageId.trim();
  if (!isValidPackageId(cleanPkg)) {
    throw new Error(`Format Package ID tidak valid: ${cleanPkg}`);
  }
  switch (mode) {
    case 'uninstall':
      return `pm uninstall -k --user 0 ${cleanPkg}`;
    case 'disable':
      return `pm disable-user --user 0 ${cleanPkg}`;
    case 'restore':
      return `cmd package install-existing ${cleanPkg}`;
  }
}

export function buildAdbCommand(packageId: string, mode: ActionMode): string {
  return `adb shell ${buildShellCommand(packageId, mode)}`;
}

export function generateWindowsBatScript(
  rawPackages: string[],
  mode: ActionMode,
  model: DeviceModel
): string {
  const packages = sanitizePackageIdList(rawPackages);
  const modeLabel =
    mode === 'uninstall'
      ? 'UNINSTALL (--user 0)'
      : mode === 'disable'
      ? 'DISABLE'
      : 'RESTORE';

  const lines = [
    '@echo off',
    'chcp 65001 >nul',
    `title POCO M4 Pro (${model.toUpperCase()}) Debloater - ${modeLabel}`,
    'echo ============================================================',
    `echo   POCO M4 Pro (${model.toUpperCase()}) - Mode: ${modeLabel}`,
    `echo   Total paket diproses: ${packages.length}`,
    'echo ============================================================',
    'echo.',
    'where adb >nul 2>nul',
    'if %errorlevel% neq 0 (',
    '  echo [ERROR] adb.exe tidak ditemukan di folder ini atau PATH.',
    '  echo Letakkan file .bat ini di dalam folder Android Platform-Tools.',
    '  pause',
    '  exit /b 1',
    ')',
    'echo Memeriksa perangkat terhubung...',
    'adb devices',
    'echo.',
    'echo Pastikan muncul "device" di sebelah serial HP Anda (bukan unauthorized).',
    'pause',
    'echo.',
  ];

  packages.forEach((pkg, idx) => {
    lines.push(`echo [${idx + 1}/${packages.length}] Memproses ${pkg}...`);
    if (mode === 'restore') {
      lines.push(`adb shell cmd package install-existing ${pkg}`);
      lines.push(`adb shell pm enable ${pkg} >nul 2>nul`);
    } else {
      lines.push(`adb shell ${buildShellCommand(pkg, mode)}`);
    }
  });

  lines.push('');
  lines.push('echo ============================================================');
  lines.push('echo   Selesai! Disarankan restart HP Anda untuk hasil maksimal.');
  lines.push('echo ============================================================');
  lines.push('pause');

  return lines.join('\r\n');
}

export function generateUnixShellScript(
  rawPackages: string[],
  mode: ActionMode,
  model: DeviceModel
): string {
  const packages = sanitizePackageIdList(rawPackages);
  const modeLabel =
    mode === 'uninstall'
      ? 'UNINSTALL (--user 0)'
      : mode === 'disable'
      ? 'DISABLE'
      : 'RESTORE';

  const lines = [
    '#!/usr/bin/env bash',
    `# POCO M4 Pro (${model.toUpperCase()}) Debloater - ${modeLabel}`,
    'set -u',
    '',
    'if ! command -v adb >/dev/null 2>&1; then',
    '  echo "[ERROR] adb tidak ditemukan. Install android-platform-tools terlebih dahulu."',
    '  exit 1',
    'fi',
    '',
    `echo "POCO M4 Pro (${model.toUpperCase()}) - Mode: ${modeLabel} (${packages.length} paket)"`,
    'adb devices',
    'read -rp "Tekan Enter jika perangkat sudah berstatus device..."',
    '',
  ];

  packages.forEach((pkg, idx) => {
    lines.push(`echo "[${idx + 1}/${packages.length}] ${pkg}"`);
    if (mode === 'restore') {
      lines.push(`adb shell cmd package install-existing "${pkg}" || true`);
      lines.push(`adb shell pm enable "${pkg}" >/dev/null 2>&1 || true`);
    } else {
      lines.push(`adb shell ${buildShellCommand(pkg, mode)} || true`);
    }
  });

  lines.push('');
  lines.push('echo "Selesai! Disarankan restart POCO M4 Pro Anda."');

  return lines.join('\n');
}

export function generateWindowsBackupScript(
  rawPackages: string[],
  model: DeviceModel
): string {
  const packages = sanitizePackageIdList(rawPackages);
  const lines = [
    '@echo off',
    'chcp 65001 >nul',
    `title POCO M4 Pro (${model.toUpperCase()}) - Backup APK ke Folder Lokal`,
    'echo ============================================================',
    `echo   Backup APK POCO M4 Pro (${model.toUpperCase()})`,
    `echo   Total paket: ${packages.length}`,
    'echo ============================================================',
    'echo.',
    'where adb >nul 2>nul',
    'if %errorlevel% neq 0 (',
    '  echo [ERROR] adb.exe tidak ditemukan di folder ini atau PATH.',
    '  pause',
    '  exit /b 1',
    ')',
    'if not exist "poco_apk_backup" mkdir "poco_apk_backup"',
    'adb devices',
    'pause',
    'echo.',
  ];

  packages.forEach((pkg, idx) => {
    lines.push(`echo [${idx + 1}/${packages.length}] Mencadangkan ${pkg}...`);
    lines.push(
      `for /f "tokens=2 delims=:" %%a in ('adb shell pm path ${pkg} 2^>nul') do (`
    );
    lines.push(`  for /f "tokens=* delims= " %%p in ("%%a") do (`);
    lines.push(`    set "APK_PATH=%%p"`);
    lines.push(`  )`);
    lines.push(`)`);
    lines.push(
      `for /f "usebackq delims=" %%p in (\`adb shell pm path ${pkg} 2^>nul\`) do (`
    );
    lines.push(`  set "LINE=%%p"`);
    lines.push(`  call :pull_pkg ${pkg} "%%LINE:package:=%%"`);
    lines.push(`)`);
  });

  lines.push('echo.');
  lines.push('echo Selesai! Semua APK tersimpan di folder "poco_apk_backup".');
  lines.push('pause');
  lines.push('goto :eof');
  lines.push('');
  lines.push(':pull_pkg');
  lines.push('set "PKG=%~1"');
  lines.push('set "RPATH=%~2"');
  lines.push('if "%RPATH%"=="" goto :eof');
  lines.push('for %%F in ("%RPATH%") do set "FNAME=%%~nxF"');
  lines.push('if not exist "poco_apk_backup\\%PKG%" mkdir "poco_apk_backup\\%PKG%"');
  lines.push('adb pull "%RPATH%" "poco_apk_backup\\%PKG%\\%FNAME%"');
  lines.push('goto :eof');

  return lines.join('\r\n');
}

export function generateUnixBackupScript(
  rawPackages: string[],
  model: DeviceModel
): string {
  const packages = sanitizePackageIdList(rawPackages);
  const lines = [
    '#!/usr/bin/env bash',
    `# POCO M4 Pro (${model.toUpperCase()}) - Backup APK ke Folder Lokal`,
    'set -u',
    '',
    'if ! command -v adb >/dev/null 2>&1; then',
    '  echo "[ERROR] adb tidak ditemukan."',
    '  exit 1',
    'fi',
    '',
    'BACKUP_DIR="./poco_apk_backup"',
    'mkdir -p "$BACKUP_DIR"',
    'adb devices',
    'read -rp "Tekan Enter jika perangkat sudah terhubung..."',
    '',
  ];

  packages.forEach((pkg, idx) => {
    lines.push(`echo "[${idx + 1}/${packages.length}] Mencadangkan ${pkg}..."`);
    lines.push(`PATHS=$(adb shell pm path "${pkg}" 2>/dev/null | tr -d '\\r' | sed 's/^package://')`);
    lines.push(`if [ -n "$PATHS" ]; then`);
    lines.push(`  mkdir -p "$BACKUP_DIR/${pkg}"`);
    lines.push(`  while IFS= read -r apk_path; do`);
    lines.push(`    [ -n "$apk_path" ] && adb pull "$apk_path" "$BACKUP_DIR/${pkg}/$(basename "$apk_path")"`);
    lines.push(`  done <<< "$PATHS"`);
    lines.push(`else`);
    lines.push(`  echo "  -> Paket tidak terpasang atau dilewati."`);
    lines.push(`fi`);
  });

  lines.push('');
  lines.push('echo "Selesai! Semua file APK disimpan di $BACKUP_DIR"');

  return lines.join('\n');
}

export function generateWindowsRestoreApkScript(
  rawPackages: string[],
  model: DeviceModel
): string {
  const packages = sanitizePackageIdList(rawPackages);
  const lines = [
    '@echo off',
    'chcp 65001 >nul',
    `title POCO M4 Pro (${model.toUpperCase()}) - Pulihkan APK dari Folder Lokal`,
    'echo ============================================================',
    `echo   Pulihkan APK POCO M4 Pro (${model.toUpperCase()})`,
    'echo   Mencari APK di folder "poco_apk_backup" atau fallback sistem',
    'echo ============================================================',
    'echo.',
    'where adb >nul 2>nul',
    'if %errorlevel% neq 0 (',
    '  echo [ERROR] adb.exe tidak ditemukan.',
    '  pause',
    '  exit /b 1',
    ')',
    'adb devices',
    'pause',
    'echo.',
  ];

  packages.forEach((pkg, idx) => {
    lines.push(`echo [${idx + 1}/${packages.length}] Memulihkan ${pkg}...`);
    lines.push(`if exist "poco_apk_backup\\${pkg}\\base.apk" (`);
    lines.push(`  adb install -r -d "poco_apk_backup\\${pkg}\\base.apk"`);
    lines.push(`) else (`);
    lines.push(`  adb shell cmd package install-existing ${pkg}`);
    lines.push(`  adb shell pm enable ${pkg} >nul 2>nul`);
    lines.push(`)`);
  });

  lines.push('');
  lines.push('echo Selesai memulihkan aplikasi!');
  lines.push('pause');

  return lines.join('\r\n');
}

export function generateUnixRestoreApkScript(
  rawPackages: string[],
  model: DeviceModel
): string {
  const packages = sanitizePackageIdList(rawPackages);
  const lines = [
    '#!/usr/bin/env bash',
    `# POCO M4 Pro (${model.toUpperCase()}) - Pulihkan APK dari Folder Lokal`,
    'set -u',
    '',
    'BACKUP_DIR="./poco_apk_backup"',
    'adb devices',
    'read -rp "Tekan Enter untuk mulai memulihkan..."',
    '',
  ];

  packages.forEach((pkg, idx) => {
    lines.push(`echo "[${idx + 1}/${packages.length}] Memulihkan ${pkg}..."`);
    lines.push(`if [ -d "$BACKUP_DIR/${pkg}" ]; then`);
    lines.push(`  APK_COUNT=$(ls -1 "$BACKUP_DIR/${pkg}"/*.apk 2>/dev/null | wc -l)`);
    lines.push(`  if [ "$APK_COUNT" -gt 1 ]; then`);
    lines.push(`    adb install-multiple -r -d "$BACKUP_DIR/${pkg}"/*.apk || adb shell cmd package install-existing "${pkg}"`);
    lines.push(`  elif [ "$APK_COUNT" -eq 1 ]; then`);
    lines.push(`    adb install -r -d "$BACKUP_DIR/${pkg}"/*.apk || adb shell cmd package install-existing "${pkg}"`);
    lines.push(`  else`);
    lines.push(`    adb shell cmd package install-existing "${pkg}"`);
    lines.push(`  fi`);
    lines.push(`else`);
    lines.push(`  adb shell cmd package install-existing "${pkg}" || true`);
    lines.push(`  adb shell pm enable "${pkg}" >/dev/null 2>&1 || true`);
    lines.push(`fi`);
  });

  lines.push('');
  lines.push('echo "Selesai memulihkan aplikasi!"');

  return lines.join('\n');
}

export function generateWindowsDataBackupScript(
  rawPackages: string[],
  model: DeviceModel
): string {
  const packages = sanitizePackageIdList(rawPackages);
  const lines = [
    '@echo off',
    'chcp 65001 >nul',
    `title POCO M4 Pro (${model.toUpperCase()}) - Backup Data Aplikasi`,
    'echo ============================================================',
    `echo   Backup Data Aplikasi POCO M4 Pro (${model.toUpperCase()})`,
    `echo   Total paket: ${packages.length}`,
    'echo ============================================================',
    'echo.',
    'where adb >nul 2>nul',
    'if %errorlevel% neq 0 (',
    '  echo [ERROR] adb.exe tidak ditemukan di folder ini atau PATH.',
    '  pause',
    '  exit /b 1',
    ')',
    'if not exist "poco_data_backup" mkdir "poco_data_backup"',
    'adb devices',
    'pause',
    'echo.',
  ];

  packages.forEach((pkg, idx) => {
    lines.push(`echo [${idx + 1}/${packages.length}] Memeriksa data ${pkg}...`);
    lines.push(`if not exist "poco_data_backup\\${pkg}" mkdir "poco_data_backup\\${pkg}"`);
    lines.push(
      `adb shell "[ -d /sdcard/Android/data/${pkg} ]" && adb pull "/sdcard/Android/data/${pkg}" "poco_data_backup\\${pkg}\\data" >nul 2>nul`
    );
    lines.push(
      `adb shell "[ -d /sdcard/Android/media/${pkg} ]" && adb pull "/sdcard/Android/media/${pkg}" "poco_data_backup\\${pkg}\\media" >nul 2>nul`
    );
    lines.push(
      `adb shell "[ -d /sdcard/Android/obb/${pkg} ]" && adb pull "/sdcard/Android/obb/${pkg}" "poco_data_backup\\${pkg}\\obb" >nul 2>nul`
    );
  });

  lines.push('echo.');
  lines.push('echo Selesai! Data eksternal tersimpan di folder "poco_data_backup".');
  lines.push('echo Untuk data internal (.ab), Anda juga dapat menjalankan: adb backup -f app.ab -noapk NAMA_PAKET');
  lines.push('pause');

  return lines.join('\r\n');
}

export function generateUnixDataBackupScript(
  rawPackages: string[],
  model: DeviceModel
): string {
  const packages = sanitizePackageIdList(rawPackages);
  const lines = [
    '#!/usr/bin/env bash',
    `# POCO M4 Pro (${model.toUpperCase()}) - Backup Data Aplikasi`,
    'set -u',
    '',
    'if ! command -v adb >/dev/null 2>&1; then',
    '  echo "[ERROR] adb tidak ditemukan."',
    '  exit 1',
    'fi',
    '',
    'DATA_DIR="./poco_data_backup"',
    'mkdir -p "$DATA_DIR"',
    'adb devices',
    'read -rp "Tekan Enter jika perangkat sudah terhubung..."',
    '',
  ];

  packages.forEach((pkg, idx) => {
    lines.push(`echo "[${idx + 1}/${packages.length}] Mencadangkan data ${pkg}..."`);
    lines.push(`for sub in data media obb; do`);
    lines.push(`  if adb shell "[ -d /sdcard/Android/$sub/${pkg} ]" 2>/dev/null; then`);
    lines.push(`    mkdir -p "$DATA_DIR/${pkg}"`);
    lines.push(`    adb pull "/sdcard/Android/$sub/${pkg}" "$DATA_DIR/${pkg}/$sub"`);
    lines.push(`  fi`);
    lines.push(`done`);
  });

  lines.push('');
  lines.push('echo "Selesai! Data aplikasi disimpan di $DATA_DIR"');

  return lines.join('\n');
}

export function generateWindowsDataRestoreScript(
  rawPackages: string[],
  model: DeviceModel
): string {
  const packages = sanitizePackageIdList(rawPackages);
  const lines = [
    '@echo off',
    'chcp 65001 >nul',
    `title POCO M4 Pro (${model.toUpperCase()}) - Pulihkan Data Aplikasi`,
    'echo ============================================================',
    `echo   Pulihkan Data Aplikasi POCO M4 Pro (${model.toUpperCase()})`,
    'echo   Mengembalikan folder dari "poco_data_backup" ke /sdcard/Android/',
    'echo ============================================================',
    'echo.',
    'where adb >nul 2>nul',
    'if %errorlevel% neq 0 (',
    '  echo [ERROR] adb.exe tidak ditemukan.',
    '  pause',
    '  exit /b 1',
    ')',
    'adb devices',
    'pause',
    'echo.',
  ];

  packages.forEach((pkg, idx) => {
    lines.push(`echo [${idx + 1}/${packages.length}] Memulihkan data ${pkg}...`);
    lines.push(`if exist "poco_data_backup\\${pkg}\\data" adb push "poco_data_backup\\${pkg}\\data" "/sdcard/Android/data/${pkg}"`);
    lines.push(`if exist "poco_data_backup\\${pkg}\\media" adb push "poco_data_backup\\${pkg}\\media" "/sdcard/Android/media/${pkg}"`);
    lines.push(`if exist "poco_data_backup\\${pkg}\\obb" adb push "poco_data_backup\\${pkg}\\obb" "/sdcard/Android/obb/${pkg}"`);
  });

  lines.push('');
  lines.push('echo Selesai memulihkan data aplikasi!');
  lines.push('pause');

  return lines.join('\r\n');
}

export function generateUnixDataRestoreScript(
  rawPackages: string[],
  model: DeviceModel
): string {
  const packages = sanitizePackageIdList(rawPackages);
  const lines = [
    '#!/usr/bin/env bash',
    `# POCO M4 Pro (${model.toUpperCase()}) - Pulihkan Data Aplikasi`,
    'set -u',
    '',
    'DATA_DIR="./poco_data_backup"',
    'adb devices',
    'read -rp "Tekan Enter untuk mulai memulihkan data..."',
    '',
  ];

  packages.forEach((pkg, idx) => {
    lines.push(`echo "[${idx + 1}/${packages.length}] Memulihkan data ${pkg}..."`);
    lines.push(`for sub in data media obb; do`);
    lines.push(`  if [ -d "$DATA_DIR/${pkg}/$sub" ]; then`);
    lines.push(`    adb push "$DATA_DIR/${pkg}/$sub" "/sdcard/Android/$sub/${pkg}"`);
    lines.push(`  fi`);
    lines.push(`done`);
  });

  lines.push('');
  lines.push('echo "Selesai memulihkan data aplikasi!"');

  return lines.join('\n');
}

export function generateBackgroundLimitScript(
  rawPackages: string[],
  action: 'limit' | 'restore',
  platform: 'bat' | 'sh'
): string {
  const packages = sanitizePackageIdList(rawPackages);
  const isBat = platform === 'bat';
  const lines = isBat
    ? [
        '@echo off',
        'chcp 65001 >nul',
        `title POCO M4 Pro - ${action === 'limit' ? 'Batasi Background' : 'Pulihkan Background'}`,
        'adb devices',
        'pause',
      ]
    : [
        '#!/usr/bin/env bash',
        `# POCO M4 Pro - ${action === 'limit' ? 'Batasi Background' : 'Pulihkan Background'}`,
        'adb devices',
        'read -rp "Tekan Enter untuk melanjutkan..."',
      ];

  packages.forEach((pkg) => {
    if (action === 'limit') {
      lines.push(`adb shell cmd appops set ${pkg} RUN_IN_BACKGROUND ignore`);
      lines.push(`adb shell cmd appops set ${pkg} RUN_ANY_IN_BACKGROUND ignore`);
      lines.push(`adb shell am set-standby-bucket ${pkg} restricted`);
      lines.push(`adb shell am force-stop ${pkg}`);
    } else {
      lines.push(`adb shell cmd appops set ${pkg} RUN_IN_BACKGROUND allow`);
      lines.push(`adb shell cmd appops set ${pkg} RUN_ANY_IN_BACKGROUND allow`);
      lines.push(`adb shell am set-standby-bucket ${pkg} active`);
    }
  });

  if (isBat) lines.push('pause');
  return lines.join(isBat ? '\r\n' : '\n');
}

export function generatePermissionScript(
  rawPackages: string[],
  commandsPerPkg: (pkg: string) => string[],
  platform: 'bat' | 'sh'
): string {
  const packages = sanitizePackageIdList(rawPackages);
  const isBat = platform === 'bat';
  const lines = isBat
    ? [
        '@echo off',
        'chcp 65001 >nul',
        'title POCO M4 Pro - Pengaturan Izin Massal',
        'adb devices',
        'pause',
      ]
    : [
        '#!/usr/bin/env bash',
        '# POCO M4 Pro - Pengaturan Izin Massal',
        'adb devices',
        'read -rp "Tekan Enter untuk melanjutkan..."',
      ];

  packages.forEach((pkg) => {
    commandsPerPkg(pkg).forEach((cmd) => {
      const cleaned = cmd.replace(/ 2>\/dev\/null \|\| true$/, '');
      lines.push(`adb shell ${cleaned}`);
    });
  });

  if (isBat) lines.push('pause');
  return lines.join(isBat ? '\r\n' : '\n');
}

export function generateJunkCleanScript(platform: 'bat' | 'sh'): string {
  const isBat = platform === 'bat';
  const lines = isBat
    ? [
        '@echo off',
        'chcp 65001 >nul',
        'title POCO M4 Pro - Pembersih Log MIUI & Cache',
        'adb devices',
        'pause',
      ]
    : [
        '#!/usr/bin/env bash',
        '# POCO M4 Pro - Pembersih Log MIUI & Cache',
        'adb devices',
        'read -rp "Tekan Enter untuk membersihkan log & cache..."',
      ];

  const targets = [
    '/sdcard/MIUI/debug_log',
    '/sdcard/MIUI/.debug_log',
    '/sdcard/ramdump',
    '/sdcard/diag_logs',
    '/sdcard/mtklog',
    '/sdcard/debuglogger',
  ];

  targets.forEach((p) => {
    lines.push(`adb shell "rm -rf '${p}'"`);
  });
  lines.push('adb shell pm trim-caches 999G');

  if (isBat) lines.push('pause');
  return lines.join(isBat ? '\r\n' : '\n');
}

function sanitizeMediaFolders(folders: string[]): string[] {
  return folders.filter(
    (f) =>
      typeof f === 'string' &&
      f.startsWith('/sdcard/') &&
      !f.includes('..') &&
      !/["'`$;|&<>%\r\n]/.test(f)
  );
}

export function generatePhoneMediaBackupScript(
  rawFolders: string[],
  platform: 'bat' | 'sh'
): string {
  const folders = sanitizeMediaFolders(rawFolders);
  const isBat = platform === 'bat';
  const lines = isBat
    ? [
        '@echo off',
        'chcp 65001 >nul',
        'title POCO M4 Pro - Backup File Memori HP ke PC',
        'echo ============================================================',
        'echo   Backup File Memori Internal HP ke Folder "poco_files_backup"',
        'echo ============================================================',
        'where adb >nul 2>nul',
        'if %errorlevel% neq 0 (echo [ERROR] adb.exe tidak ditemukan. & pause & exit /b 1)',
        'if not exist "poco_files_backup" mkdir "poco_files_backup"',
        'adb devices',
        'pause',
      ]
    : [
        '#!/usr/bin/env bash',
        '# POCO M4 Pro - Backup File Memori HP ke PC',
        'set -u',
        'BACKUP_DIR="./poco_files_backup"',
        'mkdir -p "$BACKUP_DIR"',
        'adb devices',
        'read -rp "Tekan Enter untuk mulai menyalin file dari HP ke PC..."',
      ];

  folders.forEach((folder) => {
    const clean = folder.replace(/^\/sdcard\/?/, '');
    const folderName = clean.split('/').pop() || 'folder';
    if (isBat) {
      lines.push(`echo Menyalin /sdcard/${clean} ...`);
      lines.push(`adb pull "/sdcard/${clean}" "poco_files_backup\\${folderName}"`);
    } else {
      lines.push(`echo "Menyalin /sdcard/${clean} ..."`);
      lines.push(`adb pull "/sdcard/${clean}" "$BACKUP_DIR/${folderName}" || true`);
    }
  });

  if (isBat) {
    lines.push('echo Selesai! File tersimpan di folder "poco_files_backup".');
    lines.push('pause');
  } else {
    lines.push('echo "Selesai! Semua file tersimpan di $BACKUP_DIR"');
  }

  return lines.join(isBat ? '\r\n' : '\n');
}

export function generatePhoneMediaRestoreScript(
  rawFolders: string[],
  platform: 'bat' | 'sh'
): string {
  const folders = sanitizeMediaFolders(rawFolders);
  const isBat = platform === 'bat';
  const lines = isBat
    ? [
        '@echo off',
        'chcp 65001 >nul',
        'title POCO M4 Pro - Kirim Backup File dari PC ke HP Lain',
        'echo ============================================================',
        'echo   Pulihkan File dari "poco_files_backup" ke Memori Internal HP',
        'echo ============================================================',
        'where adb >nul 2>nul',
        'if %errorlevel% neq 0 (echo [ERROR] adb.exe tidak ditemukan. & pause & exit /b 1)',
        'adb devices',
        'pause',
      ]
    : [
        '#!/usr/bin/env bash',
        '# POCO M4 Pro - Kirim Backup File dari PC ke HP Lain',
        'set -u',
        'BACKUP_DIR="./poco_files_backup"',
        'adb devices',
        'read -rp "Hubungkan HP tujuan lalu tekan Enter untuk memulihkan..."',
      ];

  folders.forEach((folder) => {
    const clean = folder.replace(/^\/sdcard\/?/, '');
    const folderName = clean.split('/').pop() || 'folder';
    const parentRel = clean.includes('/')
      ? clean.slice(0, clean.lastIndexOf('/'))
      : '';
    const targetParent = parentRel ? `/sdcard/${parentRel}` : '/sdcard';

    if (isBat) {
      lines.push(
        `if exist "poco_files_backup\\${folderName}" (`
      );
      lines.push(`  echo Mengirim ${folderName} ke ${targetParent}...`);
      lines.push(`  adb shell mkdir -p "${targetParent}"`);
      lines.push(
        `  adb push "poco_files_backup\\${folderName}" "${targetParent}/${folderName}"`
      );
      lines.push(')');
    } else {
      lines.push(`if [ -d "$BACKUP_DIR/${folderName}" ]; then`);
      lines.push(`  echo "Mengirim ${folderName} ke ${targetParent}..."`);
      lines.push(`  adb shell mkdir -p "${targetParent}"`);
      lines.push(
        `  adb push "$BACKUP_DIR/${folderName}" "${targetParent}/${folderName}"`
      );
      lines.push('fi');
    }
  });

  if (isBat) {
    lines.push('echo Selesai mengirim file ke perangkat!');
    lines.push('pause');
  } else {
    lines.push('echo "Selesai mengirim file ke perangkat!"');
  }

  return lines.join(isBat ? '\r\n' : '\n');
}

export function generateLadbOneLiner(rawPackages: string[], mode: ActionMode): string {
  const packages = sanitizePackageIdList(rawPackages);
  if (packages.length === 0) return '';
  return packages
    .map((pkg) => {
      if (mode === 'restore') {
        return `cmd package install-existing ${pkg}; pm enable ${pkg} 2>/dev/null`;
      }
      return buildShellCommand(pkg, mode);
    })
    .join(' && ');
}

export function downloadTextFile(filename: string, content: string): void {
  const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function downloadBinaryFile(
  filename: string,
  data: Uint8Array,
  mime = 'application/vnd.android.package-archive'
): void {
  const buffer = data.slice().buffer;
  const blob = new Blob([buffer], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
