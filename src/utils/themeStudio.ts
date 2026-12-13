export type WallpaperPattern =
  | 'obsidian_glow'
  | 'minimal_grid'
  | 'aurora_diagonal'
  | 'cyber_mesh'
  | 'horizon_prism'
  | 'pure_oled';

export type MonogramPosition = 'top' | 'center' | 'bottom';
export type IconMaskShape = 'squircle' | 'rounded' | 'circle' | 'original';
export type WallpaperPhotoFit = 'cover' | 'contain';

export type ControlCenterStyle = 'hyperos_cards' | 'miui_classic';
export type QsTileShape = 'rounded' | 'pill' | 'squircle' | 'sharp';
export type LockscreenClockStyle = 'editorial' | 'centered' | 'compact_left';
export type DockStyle = 'floating_pill' | 'glass_bar' | 'minimal_transparent';
export type StatusBarBatteryStyle =
  | 'percentage_inside'
  | 'percentage_next'
  | 'icon_only';

export interface CustomInterfaceConfig {
  controlCenterStyle: ControlCenterStyle;
  qsTileShape: QsTileShape;
  panelOpacity: number; // 55 - 98
  lockscreenClockStyle: LockscreenClockStyle;
  dockStyle: DockStyle;
  homeGridCols: '4' | '5';
  showIconLabels: boolean;
  statusBarBatteryStyle: StatusBarBatteryStyle;
  showNetSpeed: boolean;
  hideGesturePill: boolean;
  dialogCornerRadiusDp: 8 | 16 | 24;
}

export const DEFAULT_CUSTOM_INTERFACE: CustomInterfaceConfig = {
  controlCenterStyle: 'hyperos_cards',
  qsTileShape: 'squircle',
  panelOpacity: 82,
  lockscreenClockStyle: 'editorial',
  dockStyle: 'floating_pill',
  homeGridCols: '4',
  showIconLabels: true,
  statusBarBatteryStyle: 'percentage_next',
  showNetSpeed: true,
  hideGesturePill: false,
  dialogCornerRadiusDp: 16,
};

export const INTERFACE_STYLE_PRESETS: Array<{
  id: string;
  label: string;
  summary: string;
  config: CustomInterfaceConfig;
}> = [
  {
    id: 'hyperos-glass',
    label: 'HyperOS Glass',
    summary: 'Control Center 2×2 modern, dock melayang, jam lockscreen editorial',
    config: {
      controlCenterStyle: 'hyperos_cards',
      qsTileShape: 'squircle',
      panelOpacity: 76,
      lockscreenClockStyle: 'editorial',
      dockStyle: 'floating_pill',
      homeGridCols: '4',
      showIconLabels: true,
      statusBarBatteryStyle: 'percentage_next',
      showNetSpeed: true,
      hideGesturePill: false,
      dialogCornerRadiusDp: 24,
    },
  },
  {
    id: 'minimal-oled',
    label: 'Minimal Pure OLED',
    summary: 'Dock transparan tanpa label, grid padat 5 kolom, panel gelap pekat',
    config: {
      controlCenterStyle: 'hyperos_cards',
      qsTileShape: 'rounded',
      panelOpacity: 95,
      lockscreenClockStyle: 'compact_left',
      dockStyle: 'minimal_transparent',
      homeGridCols: '5',
      showIconLabels: false,
      statusBarBatteryStyle: 'icon_only',
      showNetSpeed: false,
      hideGesturePill: true,
      dialogCornerRadiusDp: 16,
    },
  },
  {
    id: 'gaming-hud',
    label: 'Gaming Clean HUD',
    summary: 'Indikator net speed aktif, bar gestur tersembunyi, tile kapsul tegas',
    config: {
      controlCenterStyle: 'hyperos_cards',
      qsTileShape: 'pill',
      panelOpacity: 88,
      lockscreenClockStyle: 'compact_left',
      dockStyle: 'glass_bar',
      homeGridCols: '4',
      showIconLabels: true,
      statusBarBatteryStyle: 'percentage_next',
      showNetSpeed: true,
      hideGesturePill: true,
      dialogCornerRadiusDp: 8,
    },
  },
  {
    id: 'classic-miui',
    label: 'MIUI Klasik',
    summary: 'Panel notifikasi klasik, jam lockscreen tengah, dock penuh',
    config: {
      controlCenterStyle: 'miui_classic',
      qsTileShape: 'rounded',
      panelOpacity: 84,
      lockscreenClockStyle: 'centered',
      dockStyle: 'glass_bar',
      homeGridCols: '4',
      showIconLabels: true,
      statusBarBatteryStyle: 'percentage_inside',
      showNetSpeed: false,
      hideGesturePill: false,
      dialogCornerRadiusDp: 16,
    },
  },
];

export interface CustomIconSlotDef {
  id: string;
  label: string;
  packageFile: string;
}

export interface UploadedCustomIcon {
  slotId: string;
  label: string;
  packageFile: string;
  previewDataUrl: string;
  pngBytes: Uint8Array;
  fileName: string;
}

export const CUSTOM_ICON_SLOTS: CustomIconSlotDef[] = [
  {
    id: 'dialer',
    label: 'Telepon',
    packageFile: 'com.android.contacts.activities.DialtactsActivity.png',
  },
  {
    id: 'messages',
    label: 'Pesan',
    packageFile: 'com.android.mms.png',
  },
  {
    id: 'browser',
    label: 'Browser',
    packageFile: 'com.android.chrome.png',
  },
  {
    id: 'camera',
    label: 'Kamera',
    packageFile: 'com.android.camera.png',
  },
  {
    id: 'settings',
    label: 'Setelan',
    packageFile: 'com.android.settings.png',
  },
  {
    id: 'gallery',
    label: 'Galeri',
    packageFile: 'com.miui.gallery.png',
  },
  {
    id: 'files',
    label: 'File Saya',
    packageFile: 'com.mi.android.globalFileexplorer.png',
  },
  {
    id: 'themes',
    label: 'Tema',
    packageFile: 'com.android.thememanager.png',
  },
  {
    id: 'security',
    label: 'Keamanan',
    packageFile: 'com.miui.securitycenter.png',
  },
  {
    id: 'music',
    label: 'Musik',
    packageFile: 'com.miui.player.png',
  },
];

export interface ThemePresetDefinition {
  id: string;
  name: string;
  author: string;
  accentHex: string;
  secondaryHex: string;
  surfaceHex: string;
  monetStyle: string;
  pattern: WallpaperPattern;
  monogram: string;
  subtitleText: string;
  glowIntensity: number;
  uiVersion: '14' | '15';
}

export interface SavedCustomTheme {
  id: string;
  name: string;
  author: string;
  accentHex: string;
  secondaryHex: string;
  surfaceHex: string;
  monetStyle: string;
  pattern: WallpaperPattern;
  monogram: string;
  subtitleText: string;
  showMonogram: boolean;
  monogramPosition: MonogramPosition;
  glowIntensity: number;
  showEdgeFrame: boolean;
  uiVersion: '14' | '15';
  savedAt: string;
  customInterface?: CustomInterfaceConfig;
}

export interface MaterialTones {
  accent200: string;
  accent500: string;
  accent700: string;
  secondary500: string;
  surfaceBase: string;
  surfaceElevated: string;
  onAccent: string;
}

export const SURFACE_PRESETS: Array<{ label: string; hex: string }> = [
  { label: 'Pure OLED', hex: '#000000' },
  { label: 'Obsidian', hex: '#05070B' },
  { label: 'Graphite Slate', hex: '#0F172A' },
  { label: 'Midnight Plum', hex: '#0E0919' },
];

export const THEME_PRESETS: ThemePresetDefinition[] = [
  {
    id: 'obsidian-amber',
    name: 'Obsidian Amber Pro',
    author: 'Android Debloater Studio',
    accentHex: '#F59E0B',
    secondaryHex: '#0EA5E9',
    surfaceHex: '#05070B',
    monetStyle: 'TONAL_SPOT',
    pattern: 'obsidian_glow',
    monogram: 'ANDROID PRO',
    subtitleText: 'AMOLED EDITION',
    glowIntensity: 78,
    uiVersion: '15',
  },
  {
    id: 'cyber-gaming',
    name: 'Cyberpunk 90Hz Neon',
    author: 'Android Debloater Studio',
    accentHex: '#EC4899',
    secondaryHex: '#06B6D4',
    surfaceHex: '#05070B',
    monetStyle: 'VIBRANT',
    pattern: 'cyber_mesh',
    monogram: 'CYBER ANDROID',
    subtitleText: 'GAMING ENGINE',
    glowIntensity: 85,
    uiVersion: '15',
  },
  {
    id: 'stealth-oled',
    name: 'Stealth Matte OLED',
    author: 'Android Debloater Studio',
    accentHex: '#E2E8F0',
    secondaryHex: '#64748B',
    surfaceHex: '#000000',
    monetStyle: 'SPRITZ',
    pattern: 'pure_oled',
    monogram: 'STEALTH OLED',
    subtitleText: 'ULTRA POWER SAVER',
    glowIntensity: 62,
    uiVersion: '14',
  },
  {
    id: 'emerald-hyperos',
    name: 'Emerald HyperOS',
    author: 'Android Debloater Studio',
    accentHex: '#10B981',
    secondaryHex: '#3B82F6',
    surfaceHex: '#05070B',
    monetStyle: 'EXPRESSIVE',
    pattern: 'aurora_diagonal',
    monogram: 'HYPEROS EDITION',
    subtitleText: 'FLUENT AMOLED',
    glowIntensity: 74,
    uiVersion: '15',
  },
  {
    id: 'crimson-turbo',
    name: 'Crimson Turbo Boost',
    author: 'Android Debloater Studio',
    accentHex: '#EF4444',
    secondaryHex: '#F97316',
    surfaceHex: '#05070B',
    monetStyle: 'VIBRANT',
    pattern: 'minimal_grid',
    monogram: 'TURBO 120HZ',
    subtitleText: 'THERMAL GUARD',
    glowIntensity: 80,
    uiVersion: '14',
  },
  {
    id: 'nordic-prism',
    name: 'Nordic Horizon Prism',
    author: 'Android Debloater Studio',
    accentHex: '#38BDF8',
    secondaryHex: '#8B5CF6',
    surfaceHex: '#0F172A',
    monetStyle: 'RAINBOW',
    pattern: 'horizon_prism',
    monogram: 'NORDIC SKY',
    subtitleText: 'AMOLED PRISM',
    glowIntensity: 76,
    uiVersion: '15',
  },
];

export function sanitizeHex(raw: string, fallback = '#F59E0B'): string {
  const trimmed = raw.trim().toUpperCase();
  return /^#[0-9A-F]{6}$/.test(trimmed) ? trimmed : fallback;
}

export function hexToRgb(hex: string): { r: number; g: number; b: number } {
  const clean = sanitizeHex(hex).slice(1);
  const n = parseInt(clean, 16);
  return {
    r: (n >> 16) & 255,
    g: (n >> 8) & 255,
    b: n & 255,
  };
}

export function rgbToHex(r: number, g: number, b: number): string {
  const clamp = (v: number) => Math.max(0, Math.min(255, Math.round(v)));
  return (
    '#' +
    [clamp(r), clamp(g), clamp(b)]
      .map((n) => n.toString(16).padStart(2, '0'))
      .join('')
      .toUpperCase()
  );
}

export function mixHex(hexA: string, hexB: string, ratioB: number): string {
  const t = Math.max(0, Math.min(1, ratioB));
  const a = hexToRgb(hexA);
  const b = hexToRgb(hexB);
  return rgbToHex(
    a.r + (b.r - a.r) * t,
    a.g + (b.g - a.g) * t,
    a.b + (b.b - a.b) * t
  );
}

export function getContrastTextHex(bgHex: string): '#090B10' | '#F8FAFC' {
  const { r, g, b } = hexToRgb(bgHex);
  const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return luminance > 0.58 ? '#090B10' : '#F8FAFC';
}

export function hexWithAlpha(hex: string, opacityPct: number): string {
  const clean = sanitizeHex(hex, '#05070B').slice(1);
  const clamped = Math.max(0, Math.min(100, opacityPct));
  const alphaByte = Math.round((clamped / 100) * 255)
    .toString(16)
    .padStart(2, '0')
    .toUpperCase();
  return `#${alphaByte}${clean}`;
}

export function deriveMaterialTones(
  accentHex: string,
  secondaryHex: string,
  surfaceHex: string
): MaterialTones {
  const safeAccent = sanitizeHex(accentHex, '#F59E0B');
  const safeSecondary = sanitizeHex(secondaryHex, '#0EA5E9');
  const safeSurface = sanitizeHex(surfaceHex, '#05070B');

  return {
    accent200: mixHex(safeAccent, '#FFFFFF', 0.42),
    accent500: safeAccent,
    accent700: mixHex(safeAccent, '#000000', 0.34),
    secondary500: safeSecondary,
    surfaceBase: safeSurface,
    surfaceElevated: mixHex(safeSurface, safeAccent, 0.1),
    onAccent: getContrastTextHex(safeAccent),
  };
}

export interface WallpaperRenderOptions {
  pattern: WallpaperPattern;
  accentHex: string;
  secondaryHex: string;
  surfaceHex: string;
  glowIntensity: number; // 20 - 100
  monogram: string;
  subtitleText: string;
  showMonogram: boolean;
  monogramPosition: MonogramPosition;
  showEdgeFrame: boolean;
  customPhoto?: HTMLImageElement | null;
  customPhotoOpacity?: number; // 15 - 100
  purePhotoMode?: boolean;
  wallpaperFit?: WallpaperPhotoFit;
}

export function drawThemeWallpaperToCanvas(
  canvas: HTMLCanvasElement,
  width: number,
  height: number,
  opts: WallpaperRenderOptions
): void {
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const accent = hexToRgb(opts.accentHex);
  const secondary = hexToRgb(opts.secondaryHex);
  const safeSurface = sanitizeHex(opts.surfaceHex, '#05070B');
  const glowScale = Math.max(0.2, Math.min(1.0, opts.glowIntensity / 100));

  // Base AMOLED surface
  ctx.fillStyle = opts.pattern === 'pure_oled' ? '#000000' : safeSurface;
  ctx.fillRect(0, 0, width, height);

  const hasCustomPhoto =
    Boolean(opts.customPhoto) &&
    opts.customPhoto!.complete &&
    opts.customPhoto!.naturalWidth > 0;
  const isPurePhoto = hasCustomPhoto && Boolean(opts.purePhotoMode);

  // Optional local photo background with cover/contain fit
  if (hasCustomPhoto && opts.customPhoto) {
    const img = opts.customPhoto;
    const imgAspect = img.naturalWidth / img.naturalHeight;
    const canvasAspect = width / height;
    const fitMode = opts.wallpaperFit ?? 'cover';
    let drawW = width;
    let drawH = height;
    let offsetX = 0;
    let offsetY = 0;

    if (fitMode === 'cover') {
      if (imgAspect > canvasAspect) {
        drawH = height;
        drawW = height * imgAspect;
        offsetX = (width - drawW) / 2;
      } else {
        drawW = width;
        drawH = width / imgAspect;
        offsetY = (height - drawH) / 2;
      }
    } else {
      if (imgAspect > canvasAspect) {
        drawW = width;
        drawH = width / imgAspect;
        offsetY = (height - drawH) / 2;
      } else {
        drawH = height;
        drawW = height * imgAspect;
        offsetX = (width - drawW) / 2;
      }
    }

    ctx.save();
    ctx.globalAlpha = isPurePhoto
      ? 1
      : Math.max(0.15, Math.min(1, (opts.customPhotoOpacity ?? 75) / 100));
    ctx.drawImage(img, offsetX, offsetY, drawW, drawH);
    ctx.restore();

    if (!isPurePhoto) {
      const vignette = ctx.createLinearGradient(0, 0, 0, height);
      vignette.addColorStop(0, 'rgba(0, 0, 0, 0.45)');
      vignette.addColorStop(0.5, 'rgba(0, 0, 0, 0.18)');
      vignette.addColorStop(1, 'rgba(0, 0, 0, 0.56)');
      ctx.fillStyle = vignette;
      ctx.fillRect(0, 0, width, height);
    }
  }

  if (isPurePhoto) {
    // Skip procedural pattern overlays so user's uploaded wallpaper stays crisp and faithful
  } else if (opts.pattern === 'obsidian_glow') {
    const g1 = ctx.createRadialGradient(
      width * 0.5,
      height * 0.36,
      width * 0.04,
      width * 0.5,
      height * 0.38,
      width * 0.76
    );
    g1.addColorStop(
      0,
      `rgba(${accent.r}, ${accent.g}, ${accent.b}, ${0.44 * glowScale})`
    );
    g1.addColorStop(
      0.52,
      `rgba(${secondary.r}, ${secondary.g}, ${secondary.b}, ${0.18 * glowScale})`
    );
    g1.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = g1;
    ctx.fillRect(0, 0, width, height);

    ctx.strokeStyle = `rgba(${accent.r}, ${accent.g}, ${accent.b}, ${0.22 * glowScale})`;
    ctx.lineWidth = Math.max(1, width * 0.0022);
    [0.22, 0.34, 0.46, 0.58].forEach((rMul) => {
      ctx.beginPath();
      ctx.arc(width * 0.5, height * 0.38, width * rMul, 0, Math.PI * 2);
      ctx.stroke();
    });
  } else if (opts.pattern === 'minimal_grid') {
    const step = Math.round(width / 12);
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.09)';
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
    beam.addColorStop(0, 'rgba(0, 0, 0, 0)');
    beam.addColorStop(
      0.45,
      `rgba(${accent.r}, ${accent.g}, ${accent.b}, ${0.28 * glowScale})`
    );
    beam.addColorStop(
      0.68,
      `rgba(${secondary.r}, ${secondary.g}, ${secondary.b}, ${0.16 * glowScale})`
    );
    beam.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = beam;
    ctx.fillRect(0, 0, width, height);
  } else if (opts.pattern === 'aurora_diagonal') {
    const grad = ctx.createLinearGradient(0, height * 0.1, width, height * 0.88);
    grad.addColorStop(0, 'rgba(0, 0, 0, 0)');
    grad.addColorStop(
      0.32,
      `rgba(${secondary.r}, ${secondary.g}, ${secondary.b}, ${0.32 * glowScale})`
    );
    grad.addColorStop(
      0.64,
      `rgba(${accent.r}, ${accent.g}, ${accent.b}, ${0.4 * glowScale})`
    );
    grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, width, height);

    ctx.strokeStyle = `rgba(${accent.r}, ${accent.g}, ${accent.b}, ${0.32 * glowScale})`;
    ctx.lineWidth = Math.max(1.5, width * 0.003);
    for (let i = -3; i <= 3; i++) {
      ctx.beginPath();
      const yOffset = height * (0.45 + i * 0.055);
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
  } else if (opts.pattern === 'cyber_mesh') {
    const hexSize = Math.max(18, Math.round(width * 0.07));
    const dx = hexSize * 1.5;
    const dy = hexSize * Math.sqrt(3);
    ctx.strokeStyle = `rgba(${secondary.r}, ${secondary.g}, ${secondary.b}, ${0.14 * glowScale})`;
    ctx.lineWidth = Math.max(1, width * 0.0016);

    for (let col = -1; col < width / dx + 2; col++) {
      for (let row = -1; row < height / dy + 2; row++) {
        const cx = col * dx;
        const cy = row * dy + (col % 2 === 0 ? 0 : dy / 2);
        ctx.beginPath();
        for (let i = 0; i < 6; i++) {
          const angle = (Math.PI / 3) * i;
          const vx = cx + hexSize * 0.56 * Math.cos(angle);
          const vy = cy + hexSize * 0.56 * Math.sin(angle);
          if (i === 0) ctx.moveTo(vx, vy);
          else ctx.lineTo(vx, vy);
        }
        ctx.closePath();
        ctx.stroke();
      }
    }

    const core = ctx.createRadialGradient(
      width * 0.5,
      height * 0.44,
      width * 0.03,
      width * 0.5,
      height * 0.44,
      width * 0.66
    );
    core.addColorStop(
      0,
      `rgba(${accent.r}, ${accent.g}, ${accent.b}, ${0.36 * glowScale})`
    );
    core.addColorStop(
      0.5,
      `rgba(${secondary.r}, ${secondary.g}, ${secondary.b}, ${0.18 * glowScale})`
    );
    core.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = core;
    ctx.fillRect(0, 0, width, height);
  } else if (opts.pattern === 'horizon_prism') {
    const topGlow = ctx.createLinearGradient(0, 0, 0, height * 0.62);
    topGlow.addColorStop(
      0,
      `rgba(${secondary.r}, ${secondary.g}, ${secondary.b}, ${0.28 * glowScale})`
    );
    topGlow.addColorStop(
      0.7,
      `rgba(${accent.r}, ${accent.g}, ${accent.b}, ${0.32 * glowScale})`
    );
    topGlow.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = topGlow;
    ctx.fillRect(0, 0, width, height * 0.62);

    // Horizon light blade
    const blade = ctx.createLinearGradient(0, 0, width, 0);
    blade.addColorStop(0, 'rgba(0,0,0,0)');
    blade.addColorStop(
      0.5,
      `rgba(${accent.r}, ${accent.g}, ${accent.b}, ${0.88 * glowScale})`
    );
    blade.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.strokeStyle = blade;
    ctx.lineWidth = Math.max(2, width * 0.005);
    ctx.beginPath();
    ctx.moveTo(0, height * 0.58);
    ctx.lineTo(width, height * 0.58);
    ctx.stroke();

    // Deterministic star specks
    ctx.fillStyle = `rgba(248, 250, 252, ${0.45 * glowScale})`;
    for (let i = 1; i <= 42; i++) {
      const sx = ((i * 73) % 97) / 97;
      const sy = ((i * 41) % 53) / 100;
      const r = (i % 3 === 0 ? 0.003 : 0.0018) * width;
      ctx.beginPath();
      ctx.arc(width * sx, height * sy, r, 0, Math.PI * 2);
      ctx.fill();
    }
  } else {
    // Pure OLED minimalist horizon line
    const lineGrad = ctx.createLinearGradient(width * 0.14, 0, width * 0.86, 0);
    lineGrad.addColorStop(0, 'rgba(0,0,0,0)');
    lineGrad.addColorStop(
      0.5,
      `rgba(${accent.r}, ${accent.g}, ${accent.b}, ${0.82 * glowScale})`
    );
    lineGrad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.strokeStyle = lineGrad;
    ctx.lineWidth = Math.max(2, width * 0.0042);
    ctx.beginPath();
    ctx.moveTo(width * 0.14, height * 0.56);
    ctx.lineTo(width * 0.86, height * 0.56);
    ctx.stroke();
  }

  // Optional subtle AMOLED perimeter edge frame
  if (opts.showEdgeFrame) {
    const pad = Math.round(width * 0.025);
    const radius = Math.round(width * 0.075);
    const edgeGrad = ctx.createLinearGradient(0, 0, width, height);
    edgeGrad.addColorStop(
      0,
      `rgba(${accent.r}, ${accent.g}, ${accent.b}, ${0.58 * glowScale})`
    );
    edgeGrad.addColorStop(
      0.5,
      `rgba(${secondary.r}, ${secondary.g}, ${secondary.b}, ${0.35 * glowScale})`
    );
    edgeGrad.addColorStop(
      1,
      `rgba(${accent.r}, ${accent.g}, ${accent.b}, ${0.58 * glowScale})`
    );
    ctx.strokeStyle = edgeGrad;
    ctx.lineWidth = Math.max(1.5, width * 0.0045);
    ctx.beginPath();
    ctx.roundRect(pad, pad, width - pad * 2, height - pad * 2, radius);
    ctx.stroke();
  }

  if (opts.showMonogram && opts.monogram.trim()) {
    const cleanText = opts.monogram.trim().slice(0, 24).toUpperCase();
    const cleanSub = (opts.subtitleText.trim() || 'AMOLED EDITION')
      .slice(0, 28)
      .toUpperCase();
    const anchorY =
      opts.monogramPosition === 'top'
        ? height * 0.27
        : opts.monogramPosition === 'bottom'
        ? height * 0.78
        : height * 0.51;

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = `rgba(${accent.r}, ${accent.g}, ${accent.b}, 0.94)`;
    ctx.font = `700 ${Math.round(width * 0.062)}px "Plus Jakarta Sans", system-ui, sans-serif`;
    ctx.fillText(cleanText, width * 0.5, anchorY);

    ctx.fillStyle = 'rgba(226, 232, 240, 0.62)';
    ctx.font = `500 ${Math.round(width * 0.024)}px "JetBrains Mono", monospace`;
    ctx.fillText(cleanSub, width * 0.5, anchorY + height * 0.034);
  }
}

export async function canvasToPngBytes(
  canvas: HTMLCanvasElement
): Promise<Uint8Array> {
  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((b) => {
      if (b) resolve(b);
      else reject(new Error('Gagal merender gambar PNG dari canvas.'));
    }, 'image/png');
  });
  const buf = await blob.arrayBuffer();
  return new Uint8Array(buf);
}

export function extractPaletteFromImage(img: HTMLImageElement): {
  accentHex: string;
  secondaryHex: string;
} {
  const size = 48;
  const offscreen = document.createElement('canvas');
  offscreen.width = size;
  offscreen.height = size;
  const ctx = offscreen.getContext('2d');
  if (!ctx) {
    return { accentHex: '#F59E0B', secondaryHex: '#0EA5E9' };
  }
  ctx.drawImage(img, 0, 0, size, size);
  const { data } = ctx.getImageData(0, 0, size, size);

  const buckets = new Map<
    string,
    { rSum: number; gSum: number; bSum: number; score: number }
  >();

  for (let i = 0; i < data.length; i += 4) {
    const a = data[i + 3];
    if (a < 180) continue;
    const r = data[i];
    const g = data[i + 1];
    const b = data[i + 2];
    const max = Math.max(r, g, b);
    const min = Math.min(r, g, b);
    const luma = (max + min) / 510;
    if (luma < 0.14 || luma > 0.92) continue;

    const sat = max === 0 ? 0 : (max - min) / max;
    const weight = 0.25 + sat * 2.4;

    const key = `${r >> 5}-${g >> 5}-${b >> 5}`;
    const prev = buckets.get(key) ?? { rSum: 0, gSum: 0, bSum: 0, score: 0 };
    buckets.set(key, {
      rSum: prev.rSum + r * weight,
      gSum: prev.gSum + g * weight,
      bSum: prev.bSum + b * weight,
      score: prev.score + weight,
    });
  }

  const ranked = Array.from(buckets.values())
    .sort((a, b) => b.score - a.score)
    .map((b) =>
      rgbToHex(b.rSum / b.score, b.gSum / b.score, b.bSum / b.score)
    );

  if (ranked.length === 0) {
    return { accentHex: '#F59E0B', secondaryHex: '#0EA5E9' };
  }
  const primary = ranked[0];
  const primaryRgb = hexToRgb(primary);
  const secondary =
    ranked.find((hex) => {
      const c = hexToRgb(hex);
      const dist =
        Math.abs(c.r - primaryRgb.r) +
        Math.abs(c.g - primaryRgb.g) +
        Math.abs(c.b - primaryRgb.b);
      return dist > 110;
    }) ?? mixHex(primary, '#38BDF8', 0.5);

  return { accentHex: primary, secondaryHex: secondary };
}

export interface ProcessIconOptions {
  size?: number;
  shape: IconMaskShape;
  useBackdrop: boolean;
  backdropHex: string;
  accentHex: string;
}

export async function processCustomIconImage(
  img: HTMLImageElement,
  opts: ProcessIconOptions
): Promise<{ previewDataUrl: string; pngBytes: Uint8Array }> {
  const size = opts.size ?? 192;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Gagal membuat kanvas ikon.');
  }

  ctx.clearRect(0, 0, size, size);

  const applyClipPath = () => {
    ctx.beginPath();
    if (opts.shape === 'circle') {
      ctx.arc(size / 2, size / 2, size * 0.48, 0, Math.PI * 2);
    } else if (opts.shape === 'squircle') {
      ctx.roundRect(size * 0.04, size * 0.04, size * 0.92, size * 0.92, size * 0.25);
    } else if (opts.shape === 'rounded') {
      ctx.roundRect(size * 0.04, size * 0.04, size * 0.92, size * 0.92, size * 0.16);
    } else {
      ctx.rect(0, 0, size, size);
    }
    ctx.closePath();
  };

  ctx.save();
  if (opts.shape !== 'original') {
    applyClipPath();
    ctx.clip();
  }

  if (opts.useBackdrop) {
    const baseHex = sanitizeHex(opts.backdropHex, '#0D1018');
    const accentHex = sanitizeHex(opts.accentHex, '#F59E0B');
    const bgGrad = ctx.createLinearGradient(0, 0, size, size);
    bgGrad.addColorStop(0, mixHex(baseHex, accentHex, 0.16));
    bgGrad.addColorStop(1, baseHex);
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, size, size);
  }

  const nw = Math.max(1, img.naturalWidth);
  const nh = Math.max(1, img.naturalHeight);
  const pad = opts.useBackdrop ? size * 0.16 : opts.shape === 'original' ? 0 : size * 0.04;
  const targetBox = size - pad * 2;
  const scale = opts.useBackdrop
    ? Math.min(targetBox / nw, targetBox / nh)
    : Math.max(targetBox / nw, targetBox / nh);
  const dw = nw * scale;
  const dh = nh * scale;
  const dx = (size - dw) / 2;
  const dy = (size - dh) / 2;

  ctx.drawImage(img, dx, dy, dw, dh);

  if (opts.useBackdrop && opts.shape !== 'original') {
    const accentRgb = hexToRgb(opts.accentHex);
    ctx.strokeStyle = `rgba(${accentRgb.r}, ${accentRgb.g}, ${accentRgb.b}, 0.42)`;
    ctx.lineWidth = Math.max(2, size * 0.022);
    applyClipPath();
    ctx.stroke();
  }

  ctx.restore();

  const previewDataUrl = canvas.toDataURL('image/png');
  const pngBytes = await canvasToPngBytes(canvas);
  return { previewDataUrl, pngBytes };
}

export async function renderIconsPreviewPng(
  icons: UploadedCustomIcon[],
  accentHex: string,
  surfaceHex: string
): Promise<Uint8Array | undefined> {
  if (icons.length === 0) return undefined;
  const width = 540;
  const height = 960;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return undefined;

  ctx.fillStyle = sanitizeHex(surfaceHex, '#05070B');
  ctx.fillRect(0, 0, width, height);

  const safeAccent = sanitizeHex(accentHex, '#F59E0B');
  ctx.fillStyle = safeAccent;
  ctx.font = '700 22px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('CUSTOM MENU ICONS PREVIEW', width / 2, 72);

  const loadedImages = await Promise.all(
    icons.slice(0, 12).map(
      (ic) =>
        new Promise<{ icon: UploadedCustomIcon; img: HTMLImageElement | null }>((resolve) => {
          const im = new Image();
          im.onload = () => resolve({ icon: ic, img: im });
          im.onerror = () => resolve({ icon: ic, img: null });
          im.src = ic.previewDataUrl;
        })
    )
  );

  const cols = 3;
  const cellW = 148;
  const cellH = 160;
  const startX = (width - cols * cellW) / 2;
  const startY = 135;

  loadedImages.forEach((entry, idx) => {
    const col = idx % cols;
    const row = Math.floor(idx / cols);
    const cx = startX + col * cellW + cellW / 2;
    const cy = startY + row * cellH + 54;
    if (entry.img) {
      ctx.drawImage(entry.img, cx - 44, cy - 44, 88, 88);
    }
    ctx.fillStyle = '#E2E8F0';
    ctx.font = '500 13px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(entry.icon.label.slice(0, 14), cx, cy + 68);
  });

  return canvasToPngBytes(canvas);
}

