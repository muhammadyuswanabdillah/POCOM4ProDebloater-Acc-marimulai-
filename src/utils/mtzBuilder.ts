// Pure TypeScript uncompressed (STORE) ZIP & MIUI .MTZ archive builder
// Generates standard .mtz bundles locally in the browser without external dependencies.

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let k = 0; k < 8; k++) {
      c = (c & 1) !== 0 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[i] = c >>> 0;
  }
  return table;
})();

function crc32(bytes: Uint8Array): number {
  let crc = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) {
    crc = CRC_TABLE[(crc ^ bytes[i]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

export interface ZipEntryInput {
  name: string;
  data: Uint8Array;
}

export function buildZipArchive(entries: ZipEntryInput[]): Uint8Array {
  const encoder = new TextEncoder();
  const localParts: Uint8Array[] = [];
  const centralParts: Uint8Array[] = [];
  let offset = 0;

  for (const entry of entries) {
    const cleanName = entry.name.replace(/^\/+/, '');
    const nameBytes = encoder.encode(cleanName);
    const data = entry.data;
    const checksum = crc32(data);
    const size = data.length;

    // Local file header (30 bytes + name)
    const localHeader = new Uint8Array(30 + nameBytes.length);
    const lv = new DataView(localHeader.buffer);
    lv.setUint32(0, 0x04034b50, true);
    lv.setUint16(4, 20, true); // Version needed
    lv.setUint16(6, 0x0800, true); // UTF-8 filename flag
    lv.setUint16(8, 0, true); // Compression: STORE (0)
    lv.setUint16(10, 0, true); // Mod time
    lv.setUint16(12, 0x5421, true); // Mod date
    lv.setUint32(14, checksum, true);
    lv.setUint32(18, size, true);
    lv.setUint32(22, size, true);
    lv.setUint16(26, nameBytes.length, true);
    lv.setUint16(28, 0, true); // Extra len
    localHeader.set(nameBytes, 30);

    localParts.push(localHeader, data);

    // Central directory header (46 bytes + name)
    const centralHeader = new Uint8Array(46 + nameBytes.length);
    const cv = new DataView(centralHeader.buffer);
    cv.setUint32(0, 0x02014b50, true);
    cv.setUint16(4, 20, true);
    cv.setUint16(6, 20, true);
    cv.setUint16(8, 0x0800, true);
    cv.setUint16(10, 0, true); // STORE
    cv.setUint16(12, 0, true);
    cv.setUint16(14, 0x5421, true);
    cv.setUint32(16, checksum, true);
    cv.setUint32(20, size, true);
    cv.setUint32(24, size, true);
    cv.setUint16(28, nameBytes.length, true);
    cv.setUint16(30, 0, true);
    cv.setUint16(32, 0, true);
    cv.setUint16(34, 0, true);
    cv.setUint16(36, 0, true);
    cv.setUint32(38, 0, true);
    cv.setUint32(42, offset, true);
    centralHeader.set(nameBytes, 46);

    centralParts.push(centralHeader);
    offset += localHeader.length + data.length;
  }

  let centralSize = 0;
  for (const part of centralParts) centralSize += part.length;

  // End of central directory record (22 bytes)
  const eocd = new Uint8Array(22);
  const ev = new DataView(eocd.buffer);
  ev.setUint32(0, 0x06054b50, true);
  ev.setUint16(4, 0, true);
  ev.setUint16(6, 0, true);
  ev.setUint16(8, entries.length, true);
  ev.setUint16(10, entries.length, true);
  ev.setUint32(12, centralSize, true);
  ev.setUint32(16, offset, true);
  ev.setUint16(20, 0, true);

  const totalLen = offset + centralSize + eocd.length;
  const output = new Uint8Array(totalLen);
  let cursor = 0;
  for (const part of localParts) {
    output.set(part, cursor);
    cursor += part.length;
  }
  for (const part of centralParts) {
    output.set(part, cursor);
    cursor += part.length;
  }
  output.set(eocd, cursor);
  return output;
}

function escapeXml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

export interface MtzThemeMeta {
  title: string;
  author: string;
  accentHex: string;
  surfaceHex: string;
  wallpaperPng: Uint8Array;
  previewPng: Uint8Array;
}

export function buildMtzThemePackage(meta: MtzThemeMeta): Uint8Array {
  const encoder = new TextEncoder();
  const safeTitle = escapeXml(meta.title.trim() || 'POCO AMOLED Theme');
  const safeAuthor = escapeXml(meta.author.trim() || 'POCO M4 Pro Studio');
  const safeAccent = /^#[0-9a-fA-F]{6}$/.test(meta.accentHex)
    ? meta.accentHex.toUpperCase()
    : '#F59E0B';
  const safeSurface = /^#[0-9a-fA-F]{6}$/.test(meta.surfaceHex)
    ? meta.surfaceHex.toUpperCase()
    : '#090B10';

  const descriptionXml = `<?xml version="1.0" encoding="utf-8"?>
<MIUI-Theme>
  <title>${safeTitle}</title>
  <designer>${safeAuthor}</designer>
  <author>${safeAuthor}</author>
  <version>1.0</version>
  <uiVersion>14</uiVersion>
  <description>Paket tema AMOLED kustom dibuat dari POCO M4 Pro Tema Studio.</description>
</MIUI-Theme>
`;

  const themeValuesXml = `<?xml version="1.0" encoding="utf-8"?>
<MIUI_Theme_Values>
  <color name="accent_device_default_dark">${safeAccent}</color>
  <color name="accent_device_default_light">${safeAccent}</color>
  <color name="background_device_default_dark">${safeSurface}</color>
  <color name="system_accent1_500">${safeAccent}</color>
</MIUI_Theme_Values>
`;

  const readmeTxt = `Paket Tema MIUI / HyperOS (.mtz)
Judul   : ${meta.title}
Desainer: ${meta.author}
Aksen   : ${safeAccent}

Cara pakai:
1. Salin file .mtz ini ke /sdcard/MIUI/theme/
2. Buka aplikasi Tema (MIUI Themes) -> Profil -> Tema -> Impor.
Catatan: Jika memakai MIUI/HyperOS standar terkunci tanpa akun Theme Designer, gunakan fitur "Material You / Monet + Pasang Wallpaper via USB" di aplikasi untuk penerapan langsung tanpa root.
`;

  return buildZipArchive([
    { name: 'description.xml', data: encoder.encode(descriptionXml) },
    { name: 'framework-res/theme_values.xml', data: encoder.encode(themeValuesXml) },
    { name: 'wallpaper/default_wallpaper.png', data: meta.wallpaperPng },
    { name: 'wallpaper/default_lock_wallpaper.png', data: meta.wallpaperPng },
    { name: 'preview/preview_launcher_0.png', data: meta.previewPng },
    { name: 'preview/preview_lockscreen_0.png', data: meta.previewPng },
    { name: 'README_INSTALASI.txt', data: encoder.encode(readmeTxt) },
  ]);
}
