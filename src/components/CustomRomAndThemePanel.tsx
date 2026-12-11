import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  Copy,
  Cpu,
  Download,
  Image as ImageIcon,
  Layers,
  Package,
  Palette,
  Play,
  RefreshCw,
  RotateCcw,
  ShieldAlert,
  Smartphone,
  Terminal,
  Upload,
  Usb,
} from 'lucide-react';
import { buildMtzThemePackage } from '../utils/mtzBuilder';
import {
  CustomRomScriptOptions,
  downloadBinaryFile,
  downloadTextFile,
  generateCustomRomFlashScript,
} from '../utils/scriptGenerator';
import { CustomRomReadinessInfo, MonetThemeState } from '../utils/webAdb';
import { useProcessNotification } from './ProcessNotificationContext';

interface CustomRomAndThemePanelProps {
  isUsbConnected: boolean;
  isExecuting: boolean;
  romReadiness: CustomRomReadinessInfo | null;
  monetState: MonetThemeState | null;
  onConnectUsb: () => void;
  onScanCustomRomReadiness: () => Promise<void> | void;
  onReboot: (target: 'system' | 'recovery' | 'bootloader') => void;
  onRefreshMonetState: () => Promise<void> | void;
  onApplyMonetTheme: (seedHex: string, themeStyle: string) => Promise<void> | void;
  onResetMonetTheme: () => Promise<void> | void;
  onPushWallpaper: (pngBytes: Uint8Array, fileName: string) => Promise<void> | void;
  onPushMtzTheme: (mtzBytes: Uint8Array, fileName: string) => Promise<void> | void;
}

type WallpaperPattern = 'obsidian_glow' | 'minimal_grid' | 'aurora_diagonal' | 'pure_oled';

const MONET_PRESETS = [
  { label: 'Electric Amber', hex: '#F59E0B' },
  { label: 'Emerald Mint', hex: '#10B981' },
  { label: 'Ocean Sky', hex: '#0EA5E9' },
  { label: 'Crimson Red', hex: '#EF4444' },
  { label: 'Royal Violet', hex: '#8B5CF6' },
  { label: 'Monochrome Ice', hex: '#E2E8F0' },
];

const MONET_STYLES = [
  { id: 'TONAL_SPOT', label: 'Tonal Spot (Seimbang)' },
  { id: 'VIBRANT', label: 'Vibrant (Tajam)' },
  { id: 'EXPRESSIVE', label: 'Expressive (Kontras)' },
  { id: 'SPRITZ', label: 'Spritz (Soft Minimal)' },
  { id: 'RAINBOW', label: 'Rainbow (Dinamis)' },
];

function hexToRgb(hex: string): { r: number; g: number; b: number } {
  const clean = hex.replace('#', '');
  const n = parseInt(clean, 16);
  if (Number.isNaN(n)) return { r: 245, g: 158, b: 11 };
  return {
    r: (n >> 16) & 255,
    g: (n >> 8) & 255,
    b: n & 255,
  };
}

function drawThemeWallpaperToCanvas(
  canvas: HTMLCanvasElement,
  width: number,
  height: number,
  opts: {
    pattern: WallpaperPattern;
    accentHex: string;
    secondaryHex: string;
    monogram: string;
    showMonogram: boolean;
  }
): void {
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const accent = hexToRgb(opts.accentHex);
  const secondary = hexToRgb(opts.secondaryHex);

  // Base AMOLED black canvas
  ctx.fillStyle = opts.pattern === 'pure_oled' ? '#000000' : '#05070B';
  ctx.fillRect(0, 0, width, height);

  if (opts.pattern === 'obsidian_glow') {
    const g1 = ctx.createRadialGradient(
      width * 0.5,
      height * 0.36,
      width * 0.04,
      width * 0.5,
      height * 0.38,
      width * 0.72
    );
    g1.addColorStop(0, `rgba(${accent.r}, ${accent.g}, ${accent.b}, 0.38)`);
    g1.addColorStop(0.5, `rgba(${secondary.r}, ${secondary.g}, ${secondary.b}, 0.14)`);
    g1.addColorStop(1, 'rgba(5, 7, 11, 0)');
    ctx.fillStyle = g1;
    ctx.fillRect(0, 0, width, height);

    // Subtle concentric rings
    ctx.strokeStyle = `rgba(${accent.r}, ${accent.g}, ${accent.b}, 0.18)`;
    ctx.lineWidth = Math.max(1, width * 0.0022);
    [0.24, 0.36, 0.48].forEach((rMul) => {
      ctx.beginPath();
      ctx.arc(width * 0.5, height * 0.38, width * rMul, 0, Math.PI * 2);
      ctx.stroke();
    });
  } else if (opts.pattern === 'minimal_grid') {
    const step = Math.round(width / 12);
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.08)';
    ctx.lineWidth = Math.max(1, width * 0.0014);
    for (let x = step; x < width; x += step) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, height);
      ctx.stroke();
    }
    for (let y = step; y < height; y += step) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(width, y);
      ctx.stroke();
    }

    const beam = ctx.createLinearGradient(0, 0, width, height);
    beam.addColorStop(0, 'rgba(5, 7, 11, 0)');
    beam.addColorStop(0.45, `rgba(${accent.r}, ${accent.g}, ${accent.b}, 0.22)`);
    beam.addColorStop(0.65, `rgba(${secondary.r}, ${secondary.g}, ${secondary.b}, 0.12)`);
    beam.addColorStop(1, 'rgba(5, 7, 11, 0)');
    ctx.fillStyle = beam;
    ctx.fillRect(0, 0, width, height);
  } else if (opts.pattern === 'aurora_diagonal') {
    const grad = ctx.createLinearGradient(0, height * 0.12, width, height * 0.85);
    grad.addColorStop(0, 'rgba(5, 7, 11, 0)');
    grad.addColorStop(0.35, `rgba(${secondary.r}, ${secondary.g}, ${secondary.b}, 0.28)`);
    grad.addColorStop(0.62, `rgba(${accent.r}, ${accent.g}, ${accent.b}, 0.36)`);
    grad.addColorStop(1, 'rgba(5, 7, 11, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, width, height);

    ctx.strokeStyle = `rgba(${accent.r}, ${accent.g}, ${accent.b}, 0.28)`;
    ctx.lineWidth = Math.max(1.5, width * 0.003);
    for (let i = -2; i <= 2; i++) {
      ctx.beginPath();
      const yOffset = height * (0.45 + i * 0.06);
      ctx.moveTo(-width * 0.1, yOffset + height * 0.1);
      ctx.bezierCurveTo(
        width * 0.35,
        yOffset - height * 0.12,
        width * 0.65,
        yOffset + height * 0.14,
        width * 1.1,
        yOffset - height * 0.08
      );
      ctx.stroke();
    }
  } else {
    // Pure OLED minimalist horizon line
    const lineGrad = ctx.createLinearGradient(width * 0.15, 0, width * 0.85, 0);
    lineGrad.addColorStop(0, 'rgba(0,0,0,0)');
    lineGrad.addColorStop(0.5, `rgba(${accent.r}, ${accent.g}, ${accent.b}, 0.72)`);
    lineGrad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.strokeStyle = lineGrad;
    ctx.lineWidth = Math.max(2, width * 0.004);
    ctx.beginPath();
    ctx.moveTo(width * 0.15, height * 0.56);
    ctx.lineTo(width * 0.85, height * 0.56);
    ctx.stroke();
  }

  if (opts.showMonogram && opts.monogram.trim()) {
    const cleanText = opts.monogram.trim().slice(0, 22).toUpperCase();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = `rgba(${accent.r}, ${accent.g}, ${accent.b}, 0.92)`;
    ctx.font = `700 ${Math.round(width * 0.062)}px "Plus Jakarta Sans", system-ui, sans-serif`;
    ctx.fillText(cleanText, width * 0.5, height * 0.51);

    ctx.fillStyle = 'rgba(226, 232, 240, 0.55)';
    ctx.font = `500 ${Math.round(width * 0.025)}px "JetBrains Mono", monospace`;
    ctx.fillText('AMOLED EDITION', width * 0.5, height * 0.545);
  }
}

async function canvasToPngBytes(canvas: HTMLCanvasElement): Promise<Uint8Array> {
  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((b) => {
      if (b) resolve(b);
      else reject(new Error('Gagal merender gambar PNG dari canvas.'));
    }, 'image/png');
  });
  const buf = await blob.arrayBuffer();
  return new Uint8Array(buf);
}

export const CustomRomAndThemePanel: React.FC<CustomRomAndThemePanelProps> = ({
  isUsbConnected,
  isExecuting,
  romReadiness,
  monetState,
  onConnectUsb,
  onScanCustomRomReadiness,
  onReboot,
  onRefreshMonetState,
  onApplyMonetTheme,
  onResetMonetTheme,
  onPushWallpaper,
  onPushMtzTheme,
}) => {
  const { confirmAction, notifyQuickProcess } = useProcessNotification();
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  // Custom ROM Assistant state
  const [romVariant, setRomVariant] = useState<'4g_fleur' | '5g_evergreen'>('4g_fleur');
  const [romMethod, setRomMethod] = useState<CustomRomScriptOptions['method']>(
    'aosp_recovery_sideload'
  );
  const [bootImageName, setBootImageName] = useState('boot.img');
  const [romZipName, setRomZipName] = useState('custom-rom-poco.zip');
  const [disableVbmetaVerity, setDisableVbmetaVerity] = useState(true);
  const [formatData, setFormatData] = useState(true);

  useEffect(() => {
    if (romReadiness?.variantDetected === '4g_fleur') {
      setRomVariant('4g_fleur');
    } else if (romReadiness?.variantDetected === '5g_evergreen') {
      setRomVariant('5g_evergreen');
    }
  }, [romReadiness]);

  const generatedRomScriptSh = useMemo(
    () =>
      generateCustomRomFlashScript(
        {
          variant: romVariant,
          method: romMethod,
          bootImageName,
          romZipName,
          disableVbmetaVerity,
          formatData,
        },
        'sh'
      ),
    [romVariant, romMethod, bootImageName, romZipName, disableVbmetaVerity, formatData]
  );

  // Monet & Theme Studio state
  const [monetHex, setMonetHex] = useState('#F59E0B');
  const [monetStyle, setMonetStyle] = useState('TONAL_SPOT');
  const [themeTitle, setThemeTitle] = useState('Obsidian Amber POCO');
  const [themeAuthor, setThemeAuthor] = useState('POCO M4 Pro Studio');
  const [wallPattern, setWallPattern] = useState<WallpaperPattern>('obsidian_glow');
  const [secondaryHex, setSecondaryHex] = useState('#0EA5E9');
  const [monogram, setMonogram] = useState('POCO M4 PRO');
  const [showMonogram, setShowMonogram] = useState(true);

  const previewCanvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = previewCanvasRef.current;
    if (!canvas) return;
    drawThemeWallpaperToCanvas(canvas, 360, 800, {
      pattern: wallPattern,
      accentHex: monetHex,
      secondaryHex,
      monogram,
      showMonogram,
    });
  }, [wallPattern, monetHex, secondaryHex, monogram, showMonogram]);

  const renderFullWallpaperBytes = async (
    width: number,
    height: number
  ): Promise<Uint8Array> => {
    const offscreen = document.createElement('canvas');
    drawThemeWallpaperToCanvas(offscreen, width, height, {
      pattern: wallPattern,
      accentHex: monetHex,
      secondaryHex,
      monogram,
      showMonogram,
    });
    return await canvasToPngBytes(offscreen);
  };

  const handleCopyText = async (key: string, title: string, text: string) => {
    const confirmed = await confirmAction({
      title: `Salin ${title}?`,
      message: 'Baris perintah berikut akan disalin ke clipboard komputer Anda.',
      details: text.slice(0, 420),
      confirmLabel: 'Salin Perintah',
    });
    if (!confirmed) return;
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(null), 1800);
      notifyQuickProcess(
        title,
        'Menyiapkan skrip perintah...',
        'Menyalin ke clipboard...',
        'Perintah berhasil disalin.'
      );
    } catch {
      // Clipboard fallback ignored
    }
  };

  const handleDownloadRomScript = async (format: 'bat' | 'sh') => {
    const filename = `poco-m4-pro-${romVariant === '4g_fleur' ? '4g' : '5g'}-flash-rom.${format}`;
    const content = generateCustomRomFlashScript(
      {
        variant: romVariant,
        method: romMethod,
        bootImageName,
        romZipName,
        disableVbmetaVerity,
        formatData,
      },
      format
    );
    const confirmed = await confirmAction({
      title: `Unduh Skrip Flash (.${format.toUpperCase()})?`,
      message:
        'Skrip ini dirancang dijalankan lewat terminal PC pada mode Fastboot/Recovery setelah Bootloader berstatus Unlocked.',
      details: `File: ${filename}`,
      confirmLabel: 'Unduh Skrip',
    });
    if (!confirmed) return;
    downloadTextFile(filename, content);
    notifyQuickProcess(
      'Ekspor Skrip Custom ROM',
      'Menyusun urutan perintah Fastboot & Sideload...',
      `Mengunduh ${filename}...`,
      `${filename} berhasil diunduh.`
    );
  };

  const handleDownloadWallpaperPng = async () => {
    const cleanName =
      themeTitle
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '') || 'poco-amoled';
    const fileName = `${cleanName}-1080x2400.png`;
    const confirmed = await confirmAction({
      title: 'Unduh Wallpaper AMOLED (1080×2400)?',
      message: 'Gambar PNG beresolusi penuh layar POCO M4 Pro akan diunduh ke komputer Anda.',
      details: `File: ${fileName}`,
      confirmLabel: 'Unduh Wallpaper',
    });
    if (!confirmed) return;
    const bytes = await renderFullWallpaperBytes(1080, 2400);
    downloadBinaryFile(fileName, bytes, 'image/png');
    notifyQuickProcess(
      'Render Wallpaper 1080×2400',
      'Merender kanvas AMOLED resolusi penuh...',
      `Mengunduh ${fileName}...`,
      `${fileName} selesai diunduh.`
    );
  };

  const handlePushWallpaperViaUsb = async () => {
    const cleanName =
      themeTitle
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '') || 'poco-amoled';
    const bytes = await renderFullWallpaperBytes(1080, 2400);
    await onPushWallpaper(bytes, `${cleanName}.png`);
  };

  const handleBuildMtz = async (action: 'download' | 'push') => {
    const cleanName =
      themeTitle
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '') || 'poco-amoled-theme';
    const fileName = `${cleanName}.mtz`;

    if (action === 'download') {
      const confirmed = await confirmAction({
        title: 'Ekspor Paket Tema MIUI (.MTZ)?',
        message:
          'Paket arsip .mtz berisi description.xml, theme_values.xml, wallpaper FHD+, dan gambar pratinjau akan dibuat lokal di browser.',
        details: `File: ${fileName}`,
        confirmLabel: 'Buat & Unduh .MTZ',
      });
      if (!confirmed) return;
    }

    const [wallpaperPng, previewPng] = await Promise.all([
      renderFullWallpaperBytes(1080, 2400),
      renderFullWallpaperBytes(540, 1200),
    ]);
    const mtzBytes = buildMtzThemePackage({
      title: themeTitle,
      author: themeAuthor,
      accentHex: monetHex,
      surfaceHex: '#090B10',
      wallpaperPng,
      previewPng,
    });

    if (action === 'download') {
      downloadBinaryFile(fileName, mtzBytes, 'application/octet-stream');
      notifyQuickProcess(
        'Ekspor Paket Tema .MTZ',
        'Merakit arsip XML & aset wallpaper...',
        `Mengunduh ${fileName}...`,
        `${fileName} berhasil dibuat.`
      );
    } else {
      await onPushMtzTheme(mtzBytes, fileName);
    }
  };

  return (
    <div className="pt-5 space-y-6">
      {!isUsbConnected && (
        <div className="p-4 rounded-xl border border-dashed border-slate-700 bg-[#0D1018] flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div className="space-y-1">
            <h2 className="text-sm font-semibold text-slate-100">
              Mode Generator Aktif — Hubungkan USB untuk Kontrol Langsung di HP
            </h2>
            <p className="text-xs text-slate-400 max-w-2xl leading-relaxed">
              Anda sudah dapat menyusun skrip flash Custom ROM (.bat/.sh) serta mendesain wallpaper &amp; paket tema .MTZ secara offline, atau hubungkan USB untuk memeriksa kesiapan Bootloader serta menerapkan tema Material You langsung ke POCO M4 Pro.
            </p>
          </div>
          <button
            type="button"
            onClick={onConnectUsb}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-lg bg-amber-400 text-slate-950 hover:bg-amber-300 transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <Usb className="w-3.5 h-3.5" />
            <span>Hubungkan USB</span>
          </button>
        </div>
      )}

      {/* === SECTION 1: CUSTOM ROM READINESS & FASTBOOT/SIDELOAD GENERATOR === */}
      <div className="border border-slate-800 bg-[#0D1018] rounded-xl p-5 space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-start lg:justify-between gap-3 pb-4 border-b border-slate-800/80">
          <div>
            <div className="flex flex-wrap items-center gap-x-2 text-xs text-slate-400">
              <span className="font-medium text-slate-300">Custom ROM Assistant</span>
              <span aria-hidden="true">·</span>
              <span className="text-amber-300 font-medium">
                Wajib Unlock Bootloader (UBL) sebelum flash
              </span>
            </div>
            <h2 className="text-base sm:text-lg font-semibold text-slate-100 flex items-center gap-2 mt-1">
              <Cpu className="w-4 h-4 text-amber-400" />
              <span>Asisten Kesiapan Custom ROM &amp; Generator Skrip Flash (4G / 5G)</span>
            </h2>
            <p className="text-xs text-slate-400 mt-1 max-w-3xl leading-relaxed">
              Periksa varian hardware asli HP (<code className="font-mono text-amber-300">fleur</code> vs <code className="font-mono text-amber-300">evergreen</code>), status kunci Bootloader, slot partisi Virtual A/B, dan buat skrip Fastboot + ADB Sideload aman untuk dijalankan di terminal PC (menghindari risiko putus koneksi browser saat menulis partisi sistem).
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              disabled={!isUsbConnected || isExecuting}
              onClick={() => onScanCustomRomReadiness()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg bg-amber-400 text-slate-950 hover:bg-amber-300 transition-colors disabled:opacity-45 cursor-pointer whitespace-nowrap"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Cek Kesiapan ROM</span>
            </button>
            <button
              type="button"
              disabled={!isUsbConnected || isExecuting}
              onClick={() => onReboot('bootloader')}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-slate-700 bg-[#0B0E15] text-slate-200 hover:border-amber-400/70 transition-colors disabled:opacity-45 cursor-pointer whitespace-nowrap"
            >
              <Terminal className="w-3.5 h-3.5" />
              <span>Reboot Fastboot</span>
            </button>
            <button
              type="button"
              disabled={!isUsbConnected || isExecuting}
              onClick={() => onReboot('recovery')}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-slate-700 bg-[#0B0E15] text-slate-200 hover:border-amber-400/70 transition-colors disabled:opacity-45 cursor-pointer whitespace-nowrap"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reboot Recovery</span>
            </button>
          </div>
        </div>

        {/* Readiness Table / Grid */}
        {romReadiness ? (
          <div className="space-y-3">
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3 text-xs bg-[#0B0E15] rounded-lg p-3.5">
              <div>
                <div className="text-[11px] text-slate-400">Codename &amp; Model</div>
                <div className="font-mono font-semibold text-slate-100 mt-0.5 tabular-nums">
                  {romReadiness.codename} · {romReadiness.marketName}
                </div>
              </div>
              <div>
                <div className="text-[11px] text-slate-400">Status Bootloader</div>
                <div
                  className={`font-semibold mt-0.5 ${
                    romReadiness.bootloaderUnlocked === true
                      ? 'text-emerald-400'
                      : romReadiness.bootloaderUnlocked === false
                      ? 'text-red-400'
                      : 'text-amber-300'
                  }`}
                >
                  {romReadiness.bootloaderLabel}
                </div>
              </div>
              <div>
                <div className="text-[11px] text-slate-400">Slot Aktif &amp; Partisi</div>
                <div className="font-mono text-slate-100 mt-0.5 tabular-nums">
                  {romReadiness.activeSlot} · {romReadiness.dynamicPartitions ? 'Dynamic' : 'Legacy'}
                </div>
              </div>
              <div>
                <div className="text-[11px] text-slate-400">Anti-Rollback &amp; VNDK</div>
                <div className="font-mono text-slate-100 mt-0.5 tabular-nums">
                  anti:{romReadiness.antiRollbackIndex} · VNDK {romReadiness.vndkVersion}
                </div>
              </div>
            </div>

            {romReadiness.bootloaderUnlocked === false && (
              <div className="p-3 rounded-lg bg-red-500/10 border border-red-500/35 text-xs text-red-200 flex items-start gap-2.5">
                <ShieldAlert className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
                <span>
                  Bootloader HP ini masih <strong>Terkunci (Locked)</strong>. Anda wajib melakukan <em>Unlock Bootloader (UBL)</em> via Mi Unlock Tool resmi Xiaomi terlebih dahulu sebelum menjalankan perintah flash Custom ROM/Recovery apa pun.
                </span>
              </div>
            )}
          </div>
        ) : (
          <p className="text-xs text-slate-400">
            {isUsbConnected
              ? 'Klik "Cek Kesiapan ROM" untuk membaca codename, status UBL, slot A/B, dan anti-rollback perangkat Anda.'
              : 'Hubungkan USB jika ingin membaca status UBL & codename perangkat otomatis; atau langsung pilih varian 4G/5G di bawah untuk menyusun skrip flash.'}
          </p>
        )}

        {/* Custom ROM Script Configurator */}
        <div className="pt-2 border-t border-slate-800/80 space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
            <div>
              <label className="block text-[11px] text-slate-400 mb-1">
                Varian Perangkat
              </label>
              <select
                value={romVariant}
                onChange={(e) =>
                  setRomVariant(e.target.value as '4g_fleur' | '5g_evergreen')
                }
                className="w-full px-3 py-2 bg-[#0B0E15] border border-slate-800 rounded-lg text-slate-100 focus:outline-none focus:ring-2 focus:ring-amber-400"
              >
                <option value="4g_fleur">POCO M4 Pro 4G (fleur / Helio G96)</option>
                <option value="5g_evergreen">POCO M4 Pro 5G (evergreen / Dimensity 810)</option>
              </select>
            </div>

            <div>
              <label className="block text-[11px] text-slate-400 mb-1">
                Metode Flashing
              </label>
              <select
                value={romMethod}
                onChange={(e) =>
                  setRomMethod(e.target.value as CustomRomScriptOptions['method'])
                }
                className="w-full px-3 py-2 bg-[#0B0E15] border border-slate-800 rounded-lg text-slate-100 focus:outline-none focus:ring-2 focus:ring-amber-400"
              >
                <option value="aosp_recovery_sideload">AOSP / PixelOS / LineageOS (ADB Sideload)</option>
                <option value="twrp_orangefox_zip">TWRP / OrangeFox Recovery + ZIP</option>
                <option value="xiaomi_eu_fastboot">Xiaomi.eu / HyperOS Port (Fastboot)</option>
              </select>
            </div>

            <div>
              <label className="block text-[11px] text-slate-400 mb-1">
                Nama File Boot / Recovery (.img)
              </label>
              <input
                type="text"
                value={bootImageName}
                onChange={(e) => setBootImageName(e.target.value)}
                placeholder="boot.img"
                disabled={romMethod === 'xiaomi_eu_fastboot'}
                className="w-full px-3 py-2 font-mono bg-[#0B0E15] border border-slate-800 rounded-lg text-slate-100 disabled:opacity-45 focus:outline-none focus:ring-2 focus:ring-amber-400"
              />
            </div>

            <div>
              <label className="block text-[11px] text-slate-400 mb-1">
                Nama File Paket ROM (.zip)
              </label>
              <input
                type="text"
                value={romZipName}
                onChange={(e) => setRomZipName(e.target.value)}
                placeholder="custom-rom-poco.zip"
                disabled={romMethod === 'xiaomi_eu_fastboot'}
                className="w-full px-3 py-2 font-mono bg-[#0B0E15] border border-slate-800 rounded-lg text-slate-100 disabled:opacity-45 focus:outline-none focus:ring-2 focus:ring-amber-400"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-5 text-xs text-slate-300">
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={disableVbmetaVerity}
                onChange={(e) => setDisableVbmetaVerity(e.target.checked)}
                className="w-4 h-4 rounded border-slate-600 bg-[#0B0E15] accent-amber-400"
              />
              <span>Sertakan nonaktif DM-Verity (vbmeta)</span>
            </label>
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={formatData}
                onChange={(e) => setFormatData(e.target.checked)}
                className="w-4 h-4 rounded border-slate-600 bg-[#0B0E15] accent-amber-400"
              />
              <span>Panduan Format Data (Clean Flash wajib beda ROM)</span>
            </label>
          </div>

          <pre className="p-3.5 bg-[#07090D] border border-slate-800 text-amber-300 rounded-lg text-xs font-mono overflow-x-auto max-h-56">
            {generatedRomScriptSh}
          </pre>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => handleDownloadRomScript('bat')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg bg-slate-100 text-slate-950 hover:bg-white transition-colors cursor-pointer whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Unduh Skrip Windows (.bat)</span>
            </button>
            <button
              type="button"
              onClick={() => handleDownloadRomScript('sh')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg border border-slate-700 bg-[#0B0E15] text-slate-200 hover:border-slate-500 transition-colors cursor-pointer whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Unduh Skrip Linux/Mac (.sh)</span>
            </button>
            <button
              type="button"
              onClick={() =>
                handleCopyText('custom-rom-sh', 'Skrip Custom ROM', generatedRomScriptSh)
              }
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg border border-slate-800 bg-[#0B0E15] text-slate-300 hover:border-amber-400/70 transition-colors cursor-pointer whitespace-nowrap"
            >
              {copiedKey === 'custom-rom-sh' ? (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-400" />
                  <span>Tersalin</span>
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5" />
                  <span>Salin Perintah</span>
                </>
              )}
            </button>
          </div>
        </div>
      </div>

      {/* === SECTION 2: MATERIAL YOU MONET & AMOLED WALLPAPER + .MTZ THEME STUDIO === */}
      <div className="border border-slate-800 bg-[#0D1018] rounded-xl p-5 space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-start lg:justify-between gap-3 pb-4 border-b border-slate-800/80">
          <div>
            <div className="flex flex-wrap items-center gap-x-2 text-xs text-slate-400">
              <span className="font-medium text-slate-300">Tema Studio</span>
              <span aria-hidden="true">·</span>
              <span className="text-emerald-400 font-medium">
                Tanpa Root · Material You + Wallpaper 1080×2400 + .MTZ
              </span>
            </div>
            <h2 className="text-base sm:text-lg font-semibold text-slate-100 flex items-center gap-2 mt-1">
              <Palette className="w-4 h-4 text-amber-400" />
              <span>Tema Generator (Material You Monet, Wallpaper AMOLED &amp; Ekspor .MTZ)</span>
            </h2>
            <p className="text-xs text-slate-400 mt-1 max-w-3xl leading-relaxed">
              Ubah warna aksen sistem Android secara instan lewat injeksi palet Monet ADB, desain wallpaper AMOLED beresolusi penuh POCO M4 Pro (<span className="font-mono tabular-nums">1080×2400</span>), atau bungkus menjadi arsip tema <code className="font-mono text-amber-300">.mtz</code> untuk MIUI/HyperOS.
            </p>
          </div>

          <button
            type="button"
            disabled={!isUsbConnected || isExecuting}
            onClick={() => onRefreshMonetState()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg border border-slate-700 bg-[#0B0E15] text-slate-200 hover:border-amber-400/70 transition-colors disabled:opacity-45 cursor-pointer whitespace-nowrap self-start"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Baca Status Tema HP</span>
          </button>
        </div>

        {/* Sub-part A: Material You Monet System Accent */}
        <div className="space-y-3 pb-5 border-b border-slate-800/80">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="text-xs font-semibold text-slate-200">
              1. Palet Aksen Material You Sistem (Berfungsi Langsung di Android 12–14 / HyperOS)
            </div>
            {monetState && (
              <div className="text-xs text-slate-400 font-mono tabular-nums">
                Aktif: {monetState.seedHex ?? 'Otomatis Wallpaper'} ·{' '}
                {monetState.themeStyle ?? 'Default'}
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {MONET_PRESETS.map((preset) => {
              const active = monetHex.toUpperCase() === preset.hex.toUpperCase();
              return (
                <button
                  key={preset.hex}
                  type="button"
                  onClick={() => setMonetHex(preset.hex)}
                  className={`inline-flex items-center gap-2 px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors cursor-pointer whitespace-nowrap ${
                    active
                      ? 'border-amber-400 bg-amber-400/15 text-slate-50'
                      : 'border-slate-800 bg-[#0B0E15] text-slate-300 hover:border-slate-600'
                  }`}
                >
                  <span
                    className="w-3 h-3 rounded-sm shrink-0 border border-white/20"
                    style={{ backgroundColor: preset.hex }}
                    aria-hidden="true"
                  />
                  <span>{preset.label}</span>
                </button>
              );
            })}

            <label className="inline-flex items-center gap-2 px-2.5 py-1 text-xs rounded-lg border border-slate-800 bg-[#0B0E15] text-slate-300 cursor-pointer">
              <input
                type="color"
                value={monetHex}
                onChange={(e) => setMonetHex(e.target.value.toUpperCase())}
                aria-label="Pilih warna aksen kustom"
                className="w-5 h-5 bg-transparent border-0 cursor-pointer"
              />
              <span className="font-mono tabular-nums">{monetHex}</span>
            </label>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center gap-3 pt-1">
            <select
              value={monetStyle}
              onChange={(e) => setMonetStyle(e.target.value)}
              aria-label="Pilih gaya kontras Material You"
              className="px-3 py-2 text-xs bg-[#0B0E15] border border-slate-800 rounded-lg text-slate-100 focus:outline-none focus:ring-2 focus:ring-amber-400"
            >
              {MONET_STYLES.map((st) => (
                <option key={st.id} value={st.id}>
                  Gaya: {st.label}
                </option>
              ))}
            </select>

            <div className="flex flex-wrap items-center gap-2">
              {isUsbConnected && (
                <>
                  <button
                    type="button"
                    disabled={isExecuting}
                    onClick={() => onApplyMonetTheme(monetHex, monetStyle)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg bg-amber-400 text-slate-950 hover:bg-amber-300 transition-colors disabled:opacity-45 cursor-pointer whitespace-nowrap"
                  >
                    <Play className="w-3.5 h-3.5" />
                    <span>Terapkan Aksen ke HP via USB</span>
                  </button>
                  <button
                    type="button"
                    disabled={isExecuting}
                    onClick={() => onResetMonetTheme()}
                    className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-slate-700 bg-[#0B0E15] text-slate-200 hover:border-slate-500 transition-colors disabled:opacity-45 cursor-pointer whitespace-nowrap"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>Reset Otomatis</span>
                  </button>
                </>
              )}

              <button
                type="button"
                onClick={() => {
                  const bare = monetHex.replace('#', '').toUpperCase();
                  const json = JSON.stringify({
                    'android.theme.customization.system_palette': bare,
                    'android.theme.customization.accent_color': bare,
                    'android.theme.customization.theme_style': monetStyle,
                    'android.theme.customization.color_source': 'preset',
                  });
                  handleCopyText(
                    'monet-adb',
                    'Perintah ADB Monet',
                    `adb shell settings put secure theme_customization_overlay_packages '${json}'`
                  );
                }}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg bg-slate-100 text-slate-950 hover:bg-white transition-colors cursor-pointer whitespace-nowrap"
              >
                {copiedKey === 'monet-adb' ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-emerald-700" />
                    <span>Tersalin</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" />
                    <span>Salin Perintah ADB</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>

        {/* Sub-part B: AMOLED Wallpaper & .MTZ Theme Pack Builder */}
        <div className="grid grid-cols-1 lg:grid-cols-[260px_1fr] gap-6 items-start">
          {/* Live Phone Canvas Preview */}
          <div className="mx-auto w-full max-w-[230px] space-y-2">
            <div className="text-[11px] text-slate-400 text-center font-mono tabular-nums">
              Pratinjau Layar 1080×2400 (AMOLED)
            </div>
            <div className="rounded-[24px] p-2 bg-[#07090D] border border-slate-700/80">
              <canvas
                ref={previewCanvasRef}
                className="w-full aspect-[9/20] rounded-[18px] block bg-black"
              />
            </div>
          </div>

          {/* Studio Form & Export Actions */}
          <div className="space-y-4 min-w-0">
            <div className="text-xs font-semibold text-slate-200 flex items-center gap-2">
              <Layers className="w-3.5 h-3.5 text-amber-400" />
              <span>2. Studio Wallpaper AMOLED &amp; Ekspor Paket Tema MIUI (.MTZ)</span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div>
                <label className="block text-[11px] text-slate-400 mb-1">
                  Nama Tema
                </label>
                <input
                  type="text"
                  value={themeTitle}
                  onChange={(e) => setThemeTitle(e.target.value)}
                  maxLength={32}
                  className="w-full px-3 py-2 bg-[#0B0E15] border border-slate-800 rounded-lg text-slate-100 focus:outline-none focus:ring-2 focus:ring-amber-400"
                />
              </div>
              <div>
                <label className="block text-[11px] text-slate-400 mb-1">
                  Nama Desainer / Pembuat
                </label>
                <input
                  type="text"
                  value={themeAuthor}
                  onChange={(e) => setThemeAuthor(e.target.value)}
                  maxLength={32}
                  className="w-full px-3 py-2 bg-[#0B0E15] border border-slate-800 rounded-lg text-slate-100 focus:outline-none focus:ring-2 focus:ring-amber-400"
                />
              </div>
              <div>
                <label className="block text-[11px] text-slate-400 mb-1">
                  Pola Latar Belakang AMOLED
                </label>
                <select
                  value={wallPattern}
                  onChange={(e) =>
                    setWallPattern(e.target.value as WallpaperPattern)
                  }
                  className="w-full px-3 py-2 bg-[#0B0E15] border border-slate-800 rounded-lg text-slate-100 focus:outline-none focus:ring-2 focus:ring-amber-400"
                >
                  <option value="obsidian_glow">Obsidian Radial Glow</option>
                  <option value="minimal_grid">AMOLED Tech Grid</option>
                  <option value="aurora_diagonal">Aurora Diagonal Mesh</option>
                  <option value="pure_oled">Pure OLED Black (Hemat Daya Maksimal)</option>
                </select>
              </div>
              <div>
                <label className="block text-[11px] text-slate-400 mb-1">
                  Warna Cahaya Sekunder
                </label>
                <div className="flex items-center gap-2 px-3 py-1.5 bg-[#0B0E15] border border-slate-800 rounded-lg">
                  <input
                    type="color"
                    value={secondaryHex}
                    onChange={(e) =>
                      setSecondaryHex(e.target.value.toUpperCase())
                    }
                    aria-label="Pilih warna sekunder"
                    className="w-6 h-6 bg-transparent border-0 cursor-pointer"
                  />
                  <span className="font-mono text-slate-200 tabular-nums">
                    {secondaryHex}
                  </span>
                </div>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center gap-3 text-xs">
              <label className="inline-flex items-center gap-2 text-slate-300 cursor-pointer shrink-0">
                <input
                  type="checkbox"
                  checked={showMonogram}
                  onChange={(e) => setShowMonogram(e.target.checked)}
                  className="w-4 h-4 rounded border-slate-600 bg-[#0B0E15] accent-amber-400"
                />
                <span>Tampilkan teks monogram di tengah:</span>
              </label>
              <input
                type="text"
                value={monogram}
                onChange={(e) => setMonogram(e.target.value)}
                disabled={!showMonogram}
                maxLength={22}
                placeholder="POCO M4 PRO"
                className="flex-1 px-3 py-1.5 font-mono bg-[#0B0E15] border border-slate-800 rounded-lg text-slate-100 disabled:opacity-45 focus:outline-none focus:ring-2 focus:ring-amber-400"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2 pt-2">
              {isUsbConnected && (
                <button
                  type="button"
                  disabled={isExecuting}
                  onClick={handlePushWallpaperViaUsb}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg bg-amber-400 text-slate-950 hover:bg-amber-300 transition-colors disabled:opacity-45 cursor-pointer whitespace-nowrap"
                >
                  <Smartphone className="w-3.5 h-3.5" />
                  <span>Pasang Wallpaper ke HP via USB</span>
                </button>
              )}

              <button
                type="button"
                onClick={handleDownloadWallpaperPng}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg bg-slate-100 text-slate-950 hover:bg-white transition-colors cursor-pointer whitespace-nowrap"
              >
                <ImageIcon className="w-3.5 h-3.5" />
                <span>Unduh Wallpaper PNG (FHD+)</span>
              </button>

              <button
                type="button"
                onClick={() => handleBuildMtz('download')}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg border border-slate-700 bg-[#0B0E15] text-slate-200 hover:border-amber-400/70 transition-colors cursor-pointer whitespace-nowrap"
              >
                <Package className="w-3.5 h-3.5 text-amber-400" />
                <span>Unduh Paket Tema (.MTZ)</span>
              </button>

              {isUsbConnected && (
                <button
                  type="button"
                  disabled={isExecuting}
                  onClick={() => handleBuildMtz('push')}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg border border-slate-700 bg-[#0B0E15] text-slate-200 hover:border-emerald-400/70 transition-colors disabled:opacity-45 cursor-pointer whitespace-nowrap"
                >
                  <Upload className="w-3.5 h-3.5 text-emerald-400" />
                  <span>Kirim .MTZ ke HP &amp; Buka Themes</span>
                </button>
              )}
            </div>

            <p className="text-[11px] text-slate-400 leading-relaxed">
              Info .MTZ: Impor file .mtz pihak ketiga di MIUI Themes resmi memerlukan akun Xiaomi Theme Designer atau ROM Xiaomi.eu/mod. Untuk MIUI/HyperOS standar bawaan pabrik, gunakan tombol <strong className="text-slate-200">Terapkan Aksen ke HP via USB</strong> dan <strong className="text-slate-200">Pasang Wallpaper ke HP via USB</strong> yang langsung berjalan tanpa syarat tambahan.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};
