import {
  CustomInterfaceConfig,
  DEFAULT_CUSTOM_INTERFACE,
  deriveMaterialTones,
  hexWithAlpha,
  IconMaskShape,
  sanitizeHex,
} from './themeStudio';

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

export interface MtzCustomIconEntry {
  packageFile: string;
  pngBytes: Uint8Array;
  label: string;
}

export interface MtzThemeMeta {
  title: string;
  author: string;
  accentHex: string;
  secondaryHex?: string;
  surfaceHex: string;
  uiVersion?: '14' | '15';
  iconShape?: IconMaskShape;
  customInterface?: CustomInterfaceConfig;
  wallpaperPng: Uint8Array;
  lockscreenWallpaperPng?: Uint8Array;
  previewPng: Uint8Array;
  lockscreenPreviewPng?: Uint8Array;
  iconPreviewPng?: Uint8Array;
  customIcons?: MtzCustomIconEntry[];
}

export function buildMtzXmlPreviews(
  meta: Omit<
    MtzThemeMeta,
    | 'wallpaperPng'
    | 'lockscreenWallpaperPng'
    | 'previewPng'
    | 'lockscreenPreviewPng'
    | 'iconPreviewPng'
    | 'customIcons'
  > & { customIconCount?: number }
): {
  descriptionXml: string;
  frameworkValuesXml: string;
  systemUiValuesXml: string;
  launcherValuesXml: string;
  lockscreenValuesXml: string;
  iconsTransformXml: string;
} {
  const safeTitle = escapeXml(meta.title.trim() || 'Android AMOLED Theme');
  const safeAuthor = escapeXml(meta.author.trim() || 'Android Debloater Studio');
  const safeAccent = sanitizeHex(meta.accentHex, '#F59E0B');
  const safeSecondary = sanitizeHex(meta.secondaryHex ?? '#0EA5E9', '#0EA5E9');
  const safeSurface = sanitizeHex(meta.surfaceHex, '#05070B');
  const uiVersion = meta.uiVersion === '15' ? '15' : '14';
  const tones = deriveMaterialTones(safeAccent, safeSecondary, safeSurface);
  const iface = meta.customInterface ?? DEFAULT_CUSTOM_INTERFACE;
  const iconShape = meta.iconShape ?? 'squircle';
  const radiusDp =
    iconShape === 'circle'
      ? '50%'
      : iconShape === 'squircle'
      ? '24'
      : iconShape === 'rounded'
      ? '16'
      : '0';

  const qsTileRadiusDp =
    iface.qsTileShape === 'pill'
      ? '28dp'
      : iface.qsTileShape === 'rounded'
      ? '18dp'
      : iface.qsTileShape === 'squircle'
      ? '12dp'
      : '6dp';

  const dockRadiusDp =
    iface.dockStyle === 'floating_pill'
      ? '24dp'
      : iface.dockStyle === 'glass_bar'
      ? '16dp'
      : '0dp';

  const dockBgColor =
    iface.dockStyle === 'minimal_transparent'
      ? '#00000000'
      : hexWithAlpha(tones.surfaceBase, iface.panelOpacity);

  const panelBgColor = hexWithAlpha(tones.surfaceBase, iface.panelOpacity);
  const folderBgColor = hexWithAlpha(tones.surfaceElevated, Math.min(96, iface.panelOpacity + 6));

  const descriptionXml = `<?xml version="1.0" encoding="utf-8"?>
<MIUI-Theme>
  <title>${safeTitle}</title>
  <designer>${safeAuthor}</designer>
  <author>${safeAuthor}</author>
  <version>2.2</version>
  <uiVersion>${uiVersion}</uiVersion>
  <description>Paket tema &amp; custom interface AMOLED (${safeAccent}) dibuat dari Android Debloater Pro Tema Studio: ${
    iface.controlCenterStyle === 'hyperos_cards' ? 'Control Center HyperOS' : 'Panel Klasik'
  }, Lockscreen ${iface.lockscreenClockStyle}, Grid ${iface.homeGridCols} kolom${
    meta.customIconCount && meta.customIconCount > 0
      ? `, dan ${meta.customIconCount} ikon menu kustom`
      : ''
  }.</description>
</MIUI-Theme>
`;

  const frameworkValuesXml = `<?xml version="1.0" encoding="utf-8"?>
<MIUI_Theme_Values>
  <color name="accent_device_default_dark">${tones.accent500}</color>
  <color name="accent_device_default_light">${tones.accent700}</color>
  <color name="background_device_default_dark">${tones.surfaceBase}</color>
  <color name="background_floating_device_default_dark">${tones.surfaceElevated}</color>
  <color name="system_accent1_200">${tones.accent200}</color>
  <color name="system_accent1_500">${tones.accent500}</color>
  <color name="system_accent1_700">${tones.accent700}</color>
  <color name="system_accent2_500">${tones.secondary500}</color>
  <dimen name="config_dialogCornerRadius">${iface.dialogCornerRadiusDp}dp</dimen>
</MIUI_Theme_Values>
`;

  const systemUiValuesXml = `<?xml version="1.0" encoding="utf-8"?>
<MIUI_Theme_Values>
  <color name="qs_tile_active_bg_color">${tones.accent500}</color>
  <color name="qs_tile_active_icon_color">${tones.onAccent}</color>
  <color name="qs_tile_secondary_bg_color">${tones.secondary500}</color>
  <color name="qs_panel_background_color">${panelBgColor}</color>
  <color name="brightness_bar_progress_color">${tones.accent200}</color>
  <color name="notification_panel_header_accent">${tones.secondary500}</color>
  <dimen name="qs_tile_corner_radius">${qsTileRadiusDp}</dimen>
  <dimen name="brightness_slider_corner_radius">${qsTileRadiusDp}</dimen>
  <dimen name="notification_card_corner_radius">${iface.dialogCornerRadiusDp}dp</dimen>
  <bool name="config_use_control_panel">${iface.controlCenterStyle === 'hyperos_cards'}</bool>
  <bool name="status_bar_show_network_speed">${iface.showNetSpeed}</bool>
</MIUI_Theme_Values>
`;

  const launcherValuesXml = `<?xml version="1.0" encoding="utf-8"?>
<MIUI_Theme_Values>
  <color name="folder_background_color_dark">${folderBgColor}</color>
  <color name="hotseat_background_color">${dockBgColor}</color>
  <color name="hotseat_accent_indicator">${tones.accent500}</color>
  <dimen name="hotseat_background_corner_radius">${dockRadiusDp}</dimen>
  <dimen name="folder_background_corner_radius">${iface.dialogCornerRadiusDp}dp</dimen>
  <integer name="desktop_column_count">${iface.homeGridCols}</integer>
  <bool name="icon_title_visibility">${iface.showIconLabels}</bool>
</MIUI_Theme_Values>
`;

  const lockscreenValuesXml = `<?xml version="1.0" encoding="utf-8"?>
<MIUI_Theme_Values>
  <string name="lockscreen_clock_style">${iface.lockscreenClockStyle}</string>
  <color name="lockscreen_clock_accent_color">${tones.accent200}</color>
  <color name="lockscreen_widget_bg_color">${panelBgColor}</color>
  <dimen name="lockscreen_card_corner_radius">${iface.dialogCornerRadiusDp}dp</dimen>
</MIUI_Theme_Values>
`;

  const iconsTransformXml = `<?xml version="1.0" encoding="utf-8"?>
<IconTransform>
  <shape>${iconShape}</shape>
  <corner_radius>${radiusDp}</corner_radius>
  <scale>0.92</scale>
  <custom_icons_count>${meta.customIconCount ?? 0}</custom_icons_count>
</IconTransform>
`;

  return {
    descriptionXml,
    frameworkValuesXml,
    systemUiValuesXml,
    launcherValuesXml,
    lockscreenValuesXml,
    iconsTransformXml,
  };
}

export function buildMtzThemePackage(meta: MtzThemeMeta): Uint8Array {
  const encoder = new TextEncoder();
  const safeAccent = sanitizeHex(meta.accentHex, '#F59E0B');
  const safeSecondary = sanitizeHex(meta.secondaryHex ?? '#0EA5E9', '#0EA5E9');
  const iface = meta.customInterface ?? DEFAULT_CUSTOM_INTERFACE;
  const customIcons = meta.customIcons ?? [];
  const {
    descriptionXml,
    frameworkValuesXml,
    systemUiValuesXml,
    launcherValuesXml,
    lockscreenValuesXml,
    iconsTransformXml,
  } = buildMtzXmlPreviews({
    ...meta,
    customIconCount: customIcons.length,
  });

  const iconManifestLines =
    customIcons.length > 0
      ? customIcons
          .map((ic) => `  - icons/res/drawable-xxhdpi/${ic.packageFile} (${ic.label})`)
          .join('\n')
      : '  (Belum ada ikon menu kustom yang diunggah)';

  const readmeTxt = `Paket Tema & Custom Interface MIUI / HyperOS (.mtz)
Judul     : ${meta.title}
Desainer  : ${meta.author}
Target UI : ${meta.uiVersion === '15' ? 'HyperOS (uiVersion 15)' : 'MIUI 14 (uiVersion 14)'}
Aksen     : ${safeAccent} / Sekunder ${safeSecondary}

Konfigurasi Custom Interface:
- Control Center : ${iface.controlCenterStyle} (Bentuk Tile: ${iface.qsTileShape}, Opasitas Panel: ${iface.panelOpacity}%)
- Lockscreen Jam : ${iface.lockscreenClockStyle}
- Homescreen     : Dock ${iface.dockStyle}, Grid ${iface.homeGridCols} kolom, Label Ikon ${iface.showIconLabels ? 'Tampil' : 'Tersembunyi'}
- Sudut Dialog   : ${iface.dialogCornerRadiusDp}dp

Isi Paket:
- description.xml
- framework-res/theme_values.xml (Palet Material You Monet & Radius Sistem)
- com.android.systemui/theme_values.xml (Control Center, QS Tile & Brightness)
- com.miui.home/theme_values.xml (Launcher Dock, Folder & Grid)
- lockscreen/theme_values.xml (Gaya Jam & Kartu Lockscreen)
- wallpaper/default_wallpaper.png (1080x2400 Homescreen)
- wallpaper/default_lock_wallpaper.png (1080x2400 Lockscreen${
    meta.lockscreenWallpaperPng ? ' Kustom' : ''
  })
- Ikon Menu Kustom (${customIcons.length} ikon 192x192 PNG):
${iconManifestLines}

Cara pakai:
1. Salin file .mtz ini ke /sdcard/MIUI/theme/
2. Buka aplikasi Tema (MIUI Themes) -> Profil -> Tema -> Impor.
Catatan: Jika memakai MIUI/HyperOS resmi terkunci tanpa akun Theme Designer, gunakan tombol "Terapkan Monet + Wallpaper via USB" serta "Terapkan Interface ADB" di aplikasi untuk penerapan langsung tanpa root.
`;

  const entries: ZipEntryInput[] = [
    { name: 'description.xml', data: encoder.encode(descriptionXml) },
    { name: 'framework-res/theme_values.xml', data: encoder.encode(frameworkValuesXml) },
    { name: 'com.android.systemui/theme_values.xml', data: encoder.encode(systemUiValuesXml) },
    { name: 'com.miui.home/theme_values.xml', data: encoder.encode(launcherValuesXml) },
    { name: 'lockscreen/theme_values.xml', data: encoder.encode(lockscreenValuesXml) },
    { name: 'wallpaper/default_wallpaper.png', data: meta.wallpaperPng },
    {
      name: 'wallpaper/default_lock_wallpaper.png',
      data: meta.lockscreenWallpaperPng ?? meta.wallpaperPng,
    },
    { name: 'preview/preview_launcher_0.png', data: meta.previewPng },
    {
      name: 'preview/preview_lockscreen_0.png',
      data: meta.lockscreenPreviewPng ?? meta.previewPng,
    },
    { name: 'README_INSTALASI.txt', data: encoder.encode(readmeTxt) },
  ];

  if (customIcons.length > 0) {
    entries.push({
      name: 'icons/transform_config.xml',
      data: encoder.encode(iconsTransformXml),
    });
    for (const ic of customIcons) {
      const safeFileName = ic.packageFile.replace(/[^a-zA-Z0-9._-]/g, '_');
      entries.push({
        name: `icons/res/drawable-xxhdpi/${safeFileName}`,
        data: ic.pngBytes,
      });
    }
    if (meta.iconPreviewPng) {
      entries.push({
        name: 'preview/preview_icons_0.png',
        data: meta.iconPreviewPng,
      });
    }
  }

  return buildZipArchive(entries);
}


