import JSZip from 'jszip';
import { isValidPackageId, sanitizeLocalFilename } from './security';

export interface ParsedApkBundleItem {
  id: string;
  bundleName: string;
  kind: 'single-apk' | 'split-bundle';
  packageId?: string;
  versionLabel?: string;
  totalBytes: number;
  splits: Array<{ filename: string; data: Uint8Array }>;
}

const MAX_SPLITS_PER_BUNDLE = 48;
const MAX_EXTRACTED_BUNDLE_BYTES = 1024 * 1024 * 1024; // 1 GB safety cap

function isBundleArchiveName(name: string): boolean {
  const lower = name.toLowerCase();
  return (
    lower.endsWith('.apkm') ||
    lower.endsWith('.xapk') ||
    lower.endsWith('.apks') ||
    lower.endsWith('.zip')
  );
}

export async function parseDroppedOrSelectedApkFiles(
  files: File[]
): Promise<{ items: ParsedApkBundleItem[]; warnings: string[] }> {
  const items: ParsedApkBundleItem[] = [];
  const warnings: string[] = [];

  for (let i = 0; i < files.length; i++) {
    const file = files[i];
    const lower = file.name.toLowerCase();

    if (lower.endsWith('.apk')) {
      const data = new Uint8Array(await file.arrayBuffer());
      items.push({
        id: `apk-${Date.now()}-${i}-${Math.random().toString(36).slice(2, 6)}`,
        bundleName: file.name,
        kind: 'single-apk',
        totalBytes: data.length,
        splits: [{ filename: sanitizeLocalFilename(file.name), data }],
      });
      continue;
    }

    if (isBundleArchiveName(file.name)) {
      try {
        const zip = await JSZip.loadAsync(await file.arrayBuffer());
        let packageId: string | undefined;
        let versionLabel: string | undefined;

        const manifestFile =
          zip.file('manifest.json') ?? zip.file('info.json');
        if (manifestFile) {
          try {
            const manifestText = await manifestFile.async('text');
            const parsed = JSON.parse(manifestText) as {
              package_name?: string;
              pname?: string;
              version_name?: string;
              release_version?: string;
            };
            const rawPkg = parsed.package_name ?? parsed.pname;
            if (typeof rawPkg === 'string' && isValidPackageId(rawPkg.trim())) {
              packageId = rawPkg.trim();
            }
            const rawVer = parsed.version_name ?? parsed.release_version;
            if (typeof rawVer === 'string' && rawVer.trim()) {
              versionLabel = rawVer.trim().slice(0, 40);
            }
          } catch {
            // Ignore malformed metadata JSON inside archive
          }
        }

        const apkEntries = Object.values(zip.files)
          .filter((entry) => !entry.dir && entry.name.toLowerCase().endsWith('.apk'))
          .slice(0, MAX_SPLITS_PER_BUNDLE);

        if (apkEntries.length === 0) {
          warnings.push(`${file.name}: Tidak ditemukan file .apk di dalam arsip.`);
          continue;
        }

        // Prioritize base.apk first so pm install-write index 0 receives base APK
        apkEntries.sort((a, b) => {
          const aBase = /(^|\/)base\.apk$/i.test(a.name) ? 0 : 1;
          const bBase = /(^|\/)base\.apk$/i.test(b.name) ? 0 : 1;
          return aBase - bBase;
        });

        const splits: Array<{ filename: string; data: Uint8Array }> = [];
        let totalBytes = 0;

        for (const entry of apkEntries) {
          const data = await entry.async('uint8array');
          totalBytes += data.length;
          if (totalBytes > MAX_EXTRACTED_BUNDLE_BYTES) {
            throw new Error('Ukuran total arsip melebihi batas aman browser (1 GB).');
          }
          const rawShort = entry.name.split('/').pop() || 'split.apk';
          splits.push({
            filename: sanitizeLocalFilename(rawShort),
            data,
          });
        }

        items.push({
          id: `bundle-${Date.now()}-${i}-${Math.random().toString(36).slice(2, 6)}`,
          bundleName: file.name,
          kind: 'split-bundle',
          packageId,
          versionLabel,
          totalBytes,
          splits,
        });
      } catch (err) {
        const msg =
          err instanceof Error ? err.message : 'Gagal mengekstrak arsip APK.';
        warnings.push(`${file.name}: ${msg}`);
      }
      continue;
    }

    warnings.push(
      `${file.name}: Format tidak didukung (gunakan .apk, .apkm, .xapk, atau .apks).`
    );
  }

  return { items, warnings };
}
