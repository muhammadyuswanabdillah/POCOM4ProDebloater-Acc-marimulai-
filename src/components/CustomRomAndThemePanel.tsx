import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  LayoutGrid,
  SlidersHorizontal,
  Bookmark,
  Camera,
  Check,
  Code2,
  Compass,
  Copy,
  Cpu,
  Download,
  Folder,
  Image as ImageIcon,
  Layers,
  MessageSquare,
  Moon,
  Music,
  Package,
  Palette,
  Phone,
  Play,
  Plus,
  RefreshCw,
  RotateCcw,
  Settings,
  Shield,
  ShieldAlert,
  Shuffle,
  Smartphone,
  Sun,
  Terminal,
  Trash2,
  Upload,
  Usb,
  Wifi,
  Bluetooth,
  Zap,
} from 'lucide-react';
import {
  buildMtzThemePackage,
  buildMtzXmlPreviews,
} from '../utils/mtzBuilder';
import {
  canvasToPngBytes,
  ControlCenterStyle,
  CUSTOM_ICON_SLOTS,
  CustomIconSlotDef,
  CustomInterfaceConfig,
  DEFAULT_CUSTOM_INTERFACE,
  deriveMaterialTones,
  DockStyle,
  drawThemeWallpaperToCanvas,
  extractPaletteFromImage,
  IconMaskShape,
  INTERFACE_STYLE_PRESETS,
  LockscreenClockStyle,
  MonogramPosition,
  processCustomIconImage,
  QsTileShape,
  renderIconsPreviewPng,
  sanitizeHex,
  SavedCustomTheme,
  StatusBarBatteryStyle,
  SURFACE_PRESETS,
  THEME_PRESETS,
  ThemePresetDefinition,
  UploadedCustomIcon,
  WallpaperPattern,
  WallpaperPhotoFit,
} from '../utils/themeStudio';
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
  onSetSystemNightMode: (mode: 'yes' | 'no' | 'auto') => Promise<void> | void;
  onPushWallpaper: (pngBytes: Uint8Array, fileName: string) => Promise<void> | void;
  onPushMtzTheme: (mtzBytes: Uint8Array, fileName: string) => Promise<void> | void;
  onRunCommands?: (title: string, commands: string[]) => void;
}

type MockupOverlayMode = 'homescreen' | 'lockscreen' | 'control_center' | 'clean';
type XmlInspectTab =
  | 'framework'
  | 'systemui'
  | 'launcher'
  | 'lockscreen'
  | 'icons'
  | 'description';

const SAVED_THEMES_STORAGE_KEY = 'poco_saved_custom_themes_v1';

const MONET_PRESETS = [
  { label: 'Electric Amber', hex: '#F59E0B' },
  { label: 'Emerald Mint', hex: '#10B981' },
  { label: 'Ocean Sky', hex: '#0EA5E9' },
  { label: 'Crimson Red', hex: '#EF4444' },
  { label: 'Royal Violet', hex: '#8B5CF6' },
  { label: 'Hyper Pink', hex: '#EC4899' },
  { label: 'Monochrome Ice', hex: '#E2E8F0' },
];

const MONET_STYLES = [
  { id: 'TONAL_SPOT', label: 'Tonal Spot (Seimbang)' },
  { id: 'VIBRANT', label: 'Vibrant (Tajam)' },
  { id: 'EXPRESSIVE', label: 'Expressive (Kontras)' },
  { id: 'SPRITZ', label: 'Spritz (Soft Minimal)' },
  { id: 'RAINBOW', label: 'Rainbow (Dinamis)' },
  { id: 'FRUIT_SALAD', label: 'Fruit Salad (Dual Tone)' },
];

function loadSavedCustomThemes(): SavedCustomTheme[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(SAVED_THEMES_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed.slice(0, 8) as SavedCustomTheme[]) : [];
  } catch {
    return [];
  }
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
  onSetSystemNightMode,
  onPushWallpaper,
  onPushMtzTheme,
  onRunCommands,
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
  const [themeTitle, setThemeTitle] = useState('Obsidian Amber Pro');
  const [themeAuthor, setThemeAuthor] = useState('Android Debloater Studio');
  const [wallPattern, setWallPattern] = useState<WallpaperPattern>('obsidian_glow');
  const [secondaryHex, setSecondaryHex] = useState('#0EA5E9');
  const [surfaceHex, setSurfaceHex] = useState('#05070B');
  const [glowIntensity, setGlowIntensity] = useState(78);
  const [monogram, setMonogram] = useState('ANDROID PRO');
  const [subtitleText, setSubtitleText] = useState('AMOLED EDITION');
  const [showMonogram, setShowMonogram] = useState(true);
  const [monogramPosition, setMonogramPosition] =
    useState<MonogramPosition>('center');
  const [showEdgeFrame, setShowEdgeFrame] = useState(false);
  const [uiVersion, setUiVersion] = useState<'14' | '15'>('15');
  const [mockupMode, setMockupMode] = useState<MockupOverlayMode>('homescreen');
  const [showXmlInspector, setShowXmlInspector] = useState(false);
  const [xmlTab, setXmlTab] = useState<XmlInspectTab>('framework');
  const [customInterface, setCustomInterface] = useState<CustomInterfaceConfig>(
    DEFAULT_CUSTOM_INTERFACE
  );
  const [savedThemes, setSavedThemes] = useState<SavedCustomTheme[]>(() =>
    loadSavedCustomThemes()
  );

  useEffect(() => {
    const syncThemes = () => {
      setSavedThemes(loadSavedCustomThemes());
    };
    window.addEventListener('poco:themes-updated', syncThemes);
    return () => window.removeEventListener('poco:themes-updated', syncThemes);
  }, []);

  // Local custom wallpaper photos (Homescreen + optional Lockscreen)
  const [customPhotoUrl, setCustomPhotoUrl] = useState<string | null>(null);
  const [customPhotoName, setCustomPhotoName] = useState<string | null>(null);
  const [customPhotoOpacity, setCustomPhotoOpacity] = useState(85);
  const [purePhotoMode, setPurePhotoMode] = useState(true);
  const [wallpaperFit, setWallpaperFit] = useState<WallpaperPhotoFit>('cover');
  const [autoExtractOnUpload, setAutoExtractOnUpload] = useState(true);
  const customPhotoImgRef = useRef<HTMLImageElement | null>(null);
  const [customPhotoVersion, setCustomPhotoVersion] = useState(0);

  const [lockscreenPhotoUrl, setLockscreenPhotoUrl] = useState<string | null>(null);
  const [lockscreenPhotoName, setLockscreenPhotoName] = useState<string | null>(null);
  const lockscreenPhotoImgRef = useRef<HTMLImageElement | null>(null);
  const [lockscreenPhotoVersion, setLockscreenPhotoVersion] = useState(0);

  // Custom menu icons state
  const [extraIconSlots, setExtraIconSlots] = useState<CustomIconSlotDef[]>([]);
  const [customIcons, setCustomIcons] = useState<Record<string, UploadedCustomIcon>>({});
  const [iconShape, setIconShape] = useState<IconMaskShape>('squircle');
  const [useIconBackdrop, setUseIconBackdrop] = useState(true);
  const [newIconLabel, setNewIconLabel] = useState('');
  const [newIconPkg, setNewIconPkg] = useState('');
  const rawIconImgsRef = useRef<
    Record<
      string,
      { img: HTMLImageElement; label: string; packageFile: string; fileName: string }
    >
  >({});
  const activeUploadSlotRef = useRef<CustomIconSlotDef | null>(null);

  const previewCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const photoInputRef = useRef<HTMLInputElement | null>(null);
  const lockscreenPhotoInputRef = useRef<HTMLInputElement | null>(null);
  const singleIconInputRef = useRef<HTMLInputElement | null>(null);
  const batchIconInputRef = useRef<HTMLInputElement | null>(null);

  const allIconSlots = useMemo(
    () => [...CUSTOM_ICON_SLOTS, ...extraIconSlots],
    [extraIconSlots]
  );

  const uploadedIconList = useMemo(
    () => Object.values(customIcons),
    [customIcons]
  );

  useEffect(() => {
    return () => {
      if (customPhotoUrl) {
        URL.revokeObjectURL(customPhotoUrl);
      }
    };
  }, [customPhotoUrl]);

  useEffect(() => {
    return () => {
      if (lockscreenPhotoUrl) {
        URL.revokeObjectURL(lockscreenPhotoUrl);
      }
    };
  }, [lockscreenPhotoUrl]);

  // Re-process existing uploaded raw icon images whenever shape/backdrop/colors change
  useEffect(() => {
    const entries = Object.entries(rawIconImgsRef.current);
    if (entries.length === 0) return;
    let cancelled = false;

    Promise.all(
      entries.map(async ([slotId, raw]) => {
        const processed = await processCustomIconImage(raw.img, {
          size: 192,
          shape: iconShape,
          useBackdrop: useIconBackdrop,
          backdropHex: surfaceHex,
          accentHex: monetHex,
        });
        return {
          slotId,
          item: {
            slotId,
            label: raw.label,
            packageFile: raw.packageFile,
            fileName: raw.fileName,
            previewDataUrl: processed.previewDataUrl,
            pngBytes: processed.pngBytes,
          } satisfies UploadedCustomIcon,
        };
      })
    ).then((results) => {
      if (cancelled) return;
      const nextMap: Record<string, UploadedCustomIcon> = {};
      for (const r of results) {
        nextMap[r.slotId] = r.item;
      }
      setCustomIcons(nextMap);
    });

    return () => {
      cancelled = true;
    };
  }, [iconShape, useIconBackdrop, surfaceHex, monetHex]);

  const materialTones = useMemo(
    () => deriveMaterialTones(monetHex, secondaryHex, surfaceHex),
    [monetHex, secondaryHex, surfaceHex]
  );

  const xmlPreviews = useMemo(
    () =>
      buildMtzXmlPreviews({
        title: themeTitle,
        author: themeAuthor,
        accentHex: monetHex,
        secondaryHex,
        surfaceHex,
        uiVersion,
        iconShape,
        customInterface,
        customIconCount: uploadedIconList.length,
      }),
    [
      themeTitle,
      themeAuthor,
      monetHex,
      secondaryHex,
      surfaceHex,
      uiVersion,
      iconShape,
      customInterface,
      uploadedIconList.length,
    ]
  );

  const interfaceAdbCommands = useMemo(() => {
    const batteryVal =
      customInterface.statusBarBatteryStyle === 'percentage_inside'
        ? 1
        : customInterface.statusBarBatteryStyle === 'percentage_next'
        ? 2
        : 0;
    return [
      `settings put system use_control_panel ${
        customInterface.controlCenterStyle === 'hyperos_cards' ? 1 : 0
      }`,
      `settings put system status_bar_show_battery_percent ${batteryVal}`,
      `settings put system status_bar_show_network_speed ${
        customInterface.showNetSpeed ? 1 : 0
      }`,
      `settings put global hide_gesture_line ${
        customInterface.hideGesturePill ? 1 : 0
      }`,
    ];
  }, [customInterface]);

  useEffect(() => {
    const canvas = previewCanvasRef.current;
    if (!canvas) return;
    const activePhoto =
      mockupMode === 'lockscreen' && lockscreenPhotoImgRef.current
        ? lockscreenPhotoImgRef.current
        : customPhotoImgRef.current;
    drawThemeWallpaperToCanvas(canvas, 360, 800, {
      pattern: wallPattern,
      accentHex: monetHex,
      secondaryHex,
      surfaceHex,
      glowIntensity,
      monogram,
      subtitleText,
      showMonogram,
      monogramPosition,
      showEdgeFrame,
      customPhoto: activePhoto,
      customPhotoOpacity,
      purePhotoMode,
      wallpaperFit,
    });
  }, [
    mockupMode,
    wallPattern,
    monetHex,
    secondaryHex,
    surfaceHex,
    glowIntensity,
    monogram,
    subtitleText,
    showMonogram,
    monogramPosition,
    showEdgeFrame,
    customPhotoVersion,
    lockscreenPhotoVersion,
    customPhotoOpacity,
    purePhotoMode,
    wallpaperFit,
  ]);

  const renderFullWallpaperBytes = async (
    width: number,
    height: number,
    target: 'homescreen' | 'lockscreen' = 'homescreen'
  ): Promise<Uint8Array> => {
    const offscreen = document.createElement('canvas');
    const photo =
      target === 'lockscreen' && lockscreenPhotoImgRef.current
        ? lockscreenPhotoImgRef.current
        : customPhotoImgRef.current;
    drawThemeWallpaperToCanvas(offscreen, width, height, {
      pattern: wallPattern,
      accentHex: monetHex,
      secondaryHex,
      surfaceHex,
      glowIntensity,
      monogram,
      subtitleText,
      showMonogram,
      monogramPosition,
      showEdgeFrame,
      customPhoto: photo,
      customPhotoOpacity,
      purePhotoMode,
      wallpaperFit,
    });
    return await canvasToPngBytes(offscreen);
  };

  const applyThemePreset = (preset: ThemePresetDefinition) => {
    setThemeTitle(preset.name);
    setThemeAuthor(preset.author);
    setMonetHex(preset.accentHex);
    setSecondaryHex(preset.secondaryHex);
    setSurfaceHex(preset.surfaceHex);
    setMonetStyle(preset.monetStyle);
    setWallPattern(preset.pattern);
    setMonogram(preset.monogram);
    setSubtitleText(preset.subtitleText);
    setGlowIntensity(preset.glowIntensity);
    setUiVersion(preset.uiVersion);
    setShowMonogram(true);
  };

  const handleRandomizeTheme = () => {
    const randomPreset =
      THEME_PRESETS[Math.floor(Math.random() * THEME_PRESETS.length)];
    const patterns: WallpaperPattern[] = [
      'obsidian_glow',
      'minimal_grid',
      'aurora_diagonal',
      'cyber_mesh',
      'horizon_prism',
      'pure_oled',
    ];
    const styles = MONET_STYLES.map((s) => s.id);
    const hue = Math.floor(Math.random() * 360);
    const hslToHex = (h: number, s: number, l: number): string => {
      const a = s * Math.min(l, 1 - l);
      const f = (n: number) => {
        const k = (n + h / 30) % 12;
        const color = l - a * Math.max(Math.min(k - 3, 9 - k, 1), -1);
        return Math.round(255 * color)
          .toString(16)
          .padStart(2, '0');
      };
      return `#${f(0)}${f(8)}${f(4)}`.toUpperCase();
    };

    const nextAccent = hslToHex(hue, 0.86, 0.56);
    const nextSecondary = hslToHex((hue + 48 + Math.floor(Math.random() * 75)) % 360, 0.82, 0.55);
    const nextPattern = patterns[Math.floor(Math.random() * patterns.length)];
    const nextStyle = styles[Math.floor(Math.random() * styles.length)];

    setMonetHex(nextAccent);
    setSecondaryHex(nextSecondary);
    setWallPattern(nextPattern);
    setMonetStyle(nextStyle);
    setThemeTitle(`POCO Custom ${nextAccent.slice(1)}`);
    setGlowIntensity(68 + Math.floor(Math.random() * 24));
    if (!showMonogram) setShowMonogram(true);
    setMonogram(randomPreset.monogram);
  };

  const handleSaveCurrentThemePreset = () => {
    const item: SavedCustomTheme = {
      id: `custom-${Date.now()}`,
      name: themeTitle.trim() || 'Android Custom Theme',
      author: themeAuthor.trim() || 'Android Debloater Studio',
      accentHex: sanitizeHex(monetHex, '#F59E0B'),
      secondaryHex: sanitizeHex(secondaryHex, '#0EA5E9'),
      surfaceHex: sanitizeHex(surfaceHex, '#05070B'),
      monetStyle,
      pattern: wallPattern,
      monogram,
      subtitleText,
      showMonogram,
      monogramPosition,
      glowIntensity,
      showEdgeFrame,
      uiVersion,
      customInterface,
      savedAt: new Date().toLocaleTimeString('id-ID', {
        hour: '2-digit',
        minute: '2-digit',
      }),
    };
    const next = [item, ...savedThemes].slice(0, 8);
    setSavedThemes(next);
    try {
      window.localStorage.setItem(SAVED_THEMES_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Ignore storage errors
    }
    notifyQuickProcess(
      'Simpan Preset Tema',
      `Menyimpan konfigurasi ${item.name}...`,
      'Menyimpan ke browser...',
      `Preset "${item.name}" tersimpan.`
    );
  };

  const handleLoadSavedTheme = (item: SavedCustomTheme) => {
    setThemeTitle(item.name);
    setThemeAuthor(item.author);
    setMonetHex(item.accentHex);
    setSecondaryHex(item.secondaryHex);
    setSurfaceHex(item.surfaceHex);
    setMonetStyle(item.monetStyle);
    setWallPattern(item.pattern);
    setMonogram(item.monogram);
    setSubtitleText(item.subtitleText);
    setShowMonogram(item.showMonogram);
    setMonogramPosition(item.monogramPosition);
    setGlowIntensity(item.glowIntensity);
    setShowEdgeFrame(item.showEdgeFrame);
    setUiVersion(item.uiVersion);
    if (item.customInterface) {
      setCustomInterface(item.customInterface);
    }
  };

  const handleDeleteSavedTheme = (id: string) => {
    const next = savedThemes.filter((t) => t.id !== id);
    setSavedThemes(next);
    try {
      window.localStorage.setItem(SAVED_THEMES_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Ignore storage errors
    }
  };

  const handleUploadCustomPhoto = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) return;

    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      customPhotoImgRef.current = img;
      setCustomPhotoName(file.name);
      setCustomPhotoUrl((prev) => {
        if (prev) URL.revokeObjectURL(prev);
        return url;
      });
      setCustomPhotoVersion((v) => v + 1);

      if (autoExtractOnUpload) {
        const palette = extractPaletteFromImage(img);
        setMonetHex(palette.accentHex);
        setSecondaryHex(palette.secondaryHex);
        notifyQuickProcess(
          'Wallpaper & Palet Monet Dimuat',
          `Memuat ${file.name} (${img.naturalWidth}×${img.naturalHeight})...`,
          'Menerapkan gambar wallpaper & aksen warna...',
          `Wallpaper aktif · Aksen ${palette.accentHex} · Sekunder ${palette.secondaryHex}`
        );
      } else {
        notifyQuickProcess(
          'Wallpaper Kustom Dimuat',
          `Memuat ${file.name} (${img.naturalWidth}×${img.naturalHeight})...`,
          'Memperbarui pratinjau layar...',
          `Gambar wallpaper ${file.name} siap dipasang atau diekspor.`
        );
      }
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
    };
    img.src = url;
    e.target.value = '';
  };

  const handleClearCustomPhoto = () => {
    customPhotoImgRef.current = null;
    setCustomPhotoName(null);
    setCustomPhotoUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return null;
    });
    setCustomPhotoVersion((v) => v + 1);
  };

  const handleExtractFromCurrentWallpaper = () => {
    const img = customPhotoImgRef.current;
    if (!img) return;
    const palette = extractPaletteFromImage(img);
    setMonetHex(palette.accentHex);
    setSecondaryHex(palette.secondaryHex);
    notifyQuickProcess(
      'Ekstrak Warna dari Wallpaper',
      'Menganalisis warna dominan gambar wallpaper...',
      'Memperbarui aksen Monet...',
      `Warna diekstrak: ${palette.accentHex} & ${palette.secondaryHex}`
    );
  };

  const handleUploadLockscreenPhoto = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) return;

    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      lockscreenPhotoImgRef.current = img;
      setLockscreenPhotoName(file.name);
      setLockscreenPhotoUrl((prev) => {
        if (prev) URL.revokeObjectURL(prev);
        return url;
      });
      setLockscreenPhotoVersion((v) => v + 1);
      setMockupMode('lockscreen');
      notifyQuickProcess(
        'Wallpaper Lockscreen Dimuat',
        `Memuat ${file.name}...`,
        'Menampilkan pratinjau Lockscreen...',
        `Wallpaper Lockscreen "${file.name}" ditambahkan ke paket .MTZ.`
      );
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
    };
    img.src = url;
    e.target.value = '';
  };

  const handleClearLockscreenPhoto = () => {
    lockscreenPhotoImgRef.current = null;
    setLockscreenPhotoName(null);
    setLockscreenPhotoUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return null;
    });
    setLockscreenPhotoVersion((v) => v + 1);
  };

  const loadAndStoreSlotIcon = async (
    slot: CustomIconSlotDef,
    file: File
  ): Promise<UploadedCustomIcon | null> => {
    if (!file.type.startsWith('image/')) return null;
    const url = URL.createObjectURL(file);
    try {
      const img = await new Promise<HTMLImageElement>((resolve, reject) => {
        const im = new Image();
        im.onload = () => resolve(im);
        im.onerror = () => reject(new Error('Gagal memuat gambar ikon.'));
        im.src = url;
      });
      rawIconImgsRef.current[slot.id] = {
        img,
        label: slot.label,
        packageFile: slot.packageFile,
        fileName: file.name,
      };
      const processed = await processCustomIconImage(img, {
        size: 192,
        shape: iconShape,
        useBackdrop: useIconBackdrop,
        backdropHex: surfaceHex,
        accentHex: monetHex,
      });
      return {
        slotId: slot.id,
        label: slot.label,
        packageFile: slot.packageFile,
        fileName: file.name,
        previewDataUrl: processed.previewDataUrl,
        pngBytes: processed.pngBytes,
      };
    } catch {
      return null;
    } finally {
      URL.revokeObjectURL(url);
    }
  };

  const handleTriggerSlotUpload = (slot: CustomIconSlotDef) => {
    activeUploadSlotRef.current = slot;
    singleIconInputRef.current?.click();
  };

  const handleSingleSlotFileChange = async (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    const slot = activeUploadSlotRef.current;
    e.target.value = '';
    if (!file || !slot) return;
    const uploaded = await loadAndStoreSlotIcon(slot, file);
    if (!uploaded) return;
    setCustomIcons((prev) => ({ ...prev, [slot.id]: uploaded }));
    setMockupMode('homescreen');
    notifyQuickProcess(
      `Ikon ${slot.label} Diperbarui`,
      `Memproses ${file.name} menjadi 192×192 PNG...`,
      'Memperbarui pratinjau Homescreen...',
      `Ikon menu "${slot.label}" siap digunakan.`
    );
  };

  const handleBatchIconsUpload = async (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const files = Array.from(e.target.files ?? []).filter((f) =>
      f.type.startsWith('image/')
    );
    e.target.value = '';
    if (files.length === 0) return;

    const keywordMap: Record<string, string[]> = {
      dialer: ['phone', 'telepon', 'dial', 'call', 'contacts'],
      messages: ['sms', 'mms', 'message', 'pesan', 'chat'],
      browser: ['browser', 'chrome', 'web', 'internet'],
      camera: ['camera', 'kamera', 'cam'],
      settings: ['setting', 'setelan', 'gear', 'config'],
      gallery: ['gallery', 'galeri', 'photo', 'foto'],
      files: ['file', 'folder', 'explorer', 'berkas'],
      themes: ['theme', 'tema', 'palette'],
      security: ['security', 'keamanan', 'shield'],
      music: ['music', 'musik', 'player', 'audio'],
    };

    const assignedSlots = new Set<string>();
    const pairs: Array<{ slot: CustomIconSlotDef; file: File }> = [];

    for (const file of files) {
      const lower = file.name.toLowerCase();
      let matched = allIconSlots.find((slot) => {
        if (assignedSlots.has(slot.id)) return false;
        const kws = keywordMap[slot.id] ?? [slot.label.toLowerCase()];
        return (
          lower.includes(slot.packageFile.replace('.png', '').toLowerCase()) ||
          kws.some((kw) => lower.includes(kw))
        );
      });
      if (!matched) {
        matched = allIconSlots.find(
          (slot) => !assignedSlots.has(slot.id) && !customIcons[slot.id]
        );
      }
      if (!matched) {
        matched = allIconSlots.find((slot) => !assignedSlots.has(slot.id));
      }
      if (matched) {
        assignedSlots.add(matched.id);
        pairs.push({ slot: matched, file });
      }
    }

    const results = await Promise.all(
      pairs.map((p) => loadAndStoreSlotIcon(p.slot, p.file))
    );
    const updates: Record<string, UploadedCustomIcon> = {};
    for (const r of results) {
      if (r) updates[r.slotId] = r;
    }
    const count = Object.keys(updates).length;
    if (count > 0) {
      setCustomIcons((prev) => ({ ...prev, ...updates }));
      setMockupMode('homescreen');
      notifyQuickProcess(
        'Upload Batch Ikon Menu',
        `Mengolah ${count} file ikon ke format 192×192 PNG...`,
        'Menempelkan ikon ke grid Homescreen...',
        `${count} ikon menu kustom berhasil dipasang.`
      );
    }
  };

  const handleRemoveSlotIcon = (slotId: string) => {
    delete rawIconImgsRef.current[slotId];
    setCustomIcons((prev) => {
      const next = { ...prev };
      delete next[slotId];
      return next;
    });
  };

  const handleClearAllIcons = () => {
    rawIconImgsRef.current = {};
    setCustomIcons({});
  };

  const handleAddExtraIconSlot = () => {
    const cleanLabel = newIconLabel.trim();
    const rawPkg = newIconPkg.trim();
    if (!cleanLabel || !rawPkg) return;
    const normalizedPkg = rawPkg.toLowerCase().endsWith('.png')
      ? rawPkg
      : `${rawPkg}.png`;
    const slotId = `extra-${Date.now()}`;
    setExtraIconSlots((prev) => [
      ...prev,
      { id: slotId, label: cleanLabel, packageFile: normalizedPkg },
    ]);
    setNewIconLabel('');
    setNewIconPkg('');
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
      message: 'Gambar PNG beresolusi penuh layar FHD+ perangkat Android akan diunduh ke komputer Anda.',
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

  const handleApplyFullBundleViaUsb = async () => {
    await onApplyMonetTheme(monetHex, monetStyle);
    await handlePushWallpaperViaUsb();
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
        title: `Ekspor Paket Tema ${uiVersion === '15' ? 'HyperOS' : 'MIUI 14'} (.MTZ)?`,
        message:
          `Paket arsip .mtz berisi XML SystemUI/Launcher, wallpaper FHD+ 1080×2400${
            lockscreenPhotoUrl ? ' (+ Lockscreen kustom)' : ''
          }${
            uploadedIconList.length > 0
              ? `, dan ${uploadedIconList.length} ikon menu kustom (192×192 PNG)`
              : ''
          } akan dibuat lokal di browser.`,
        details: `File: ${fileName} · Target UI: ${uiVersion === '15' ? 'HyperOS' : 'MIUI 14'} · Ikon Kustom: ${uploadedIconList.length}`,
        confirmLabel: 'Buat & Unduh .MTZ',
      });
      if (!confirmed) return;
    }

    const [wallpaperPng, lockscreenWallpaperPng, previewPng, lockPreviewPng, iconPreviewPng] =
      await Promise.all([
        renderFullWallpaperBytes(1080, 2400, 'homescreen'),
        lockscreenPhotoImgRef.current
          ? renderFullWallpaperBytes(1080, 2400, 'lockscreen')
          : Promise.resolve(undefined),
        renderFullWallpaperBytes(540, 1200, 'homescreen'),
        renderFullWallpaperBytes(540, 1200, 'lockscreen'),
        renderIconsPreviewPng(uploadedIconList, monetHex, surfaceHex),
      ]);

    const mtzBytes = buildMtzThemePackage({
      title: themeTitle,
      author: themeAuthor,
      accentHex: monetHex,
      secondaryHex,
      surfaceHex,
      uiVersion,
      iconShape,
      customInterface,
      wallpaperPng,
      lockscreenWallpaperPng,
      previewPng,
      lockscreenPreviewPng: lockPreviewPng,
      iconPreviewPng,
      customIcons: uploadedIconList.map((ic) => ({
        packageFile: ic.packageFile,
        pngBytes: ic.pngBytes,
        label: ic.label,
      })),
    });

    if (action === 'download') {
      downloadBinaryFile(fileName, mtzBytes, 'application/octet-stream');
      notifyQuickProcess(
        'Ekspor Paket Tema .MTZ',
        `Merakit arsip XML, wallpaper & ${uploadedIconList.length} ikon menu...`,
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
              Anda sudah dapat menyusun skrip flash Custom ROM (.bat/.sh) serta mendesain wallpaper &amp; paket tema .MTZ secara offline, atau hubungkan USB untuk memeriksa kesiapan Bootloader serta menerapkan tema Material You langsung ke perangkat Android Anda.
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
              <span className="font-medium text-slate-300">Tema Studio Pro</span>
              <span aria-hidden="true">·</span>
              <span className="text-emerald-400 font-medium">
                Tanpa Root · Material You + Wallpaper 1080×2400 + .MTZ HyperOS/MIUI
              </span>
            </div>
            <h2 className="text-base sm:text-lg font-semibold text-slate-100 flex items-center gap-2 mt-1">
              <Palette className="w-4 h-4 text-amber-400" />
              <span>Tema Generator Studio (Monet SystemUI, Wallpaper AMOLED &amp; .MTZ)</span>
            </h2>
            <p className="text-xs text-slate-400 mt-1 max-w-3xl leading-relaxed">
              Pilih paket tema satu-klik, ekstrak warna langsung dari foto Anda, pratinjau tampilan Lockscreen &amp; Control Center secara real-time, lalu terapkan warna sistem + wallpaper via USB atau ekspor menjadi arsip <code className="font-mono text-amber-300">.mtz</code>.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 shrink-0 self-start">
            <button
              type="button"
              onClick={handleRandomizeTheme}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg border border-slate-700 bg-[#0B0E15] text-slate-200 hover:border-amber-400/70 transition-colors cursor-pointer whitespace-nowrap"
            >
              <Shuffle className="w-3.5 h-3.5 text-amber-400" />
              <span>Acak Harmoni</span>
            </button>
            <button
              type="button"
              onClick={handleSaveCurrentThemePreset}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg border border-slate-700 bg-[#0B0E15] text-slate-200 hover:border-emerald-400/70 transition-colors cursor-pointer whitespace-nowrap"
            >
              <Bookmark className="w-3.5 h-3.5 text-emerald-400" />
              <span>Simpan Preset</span>
            </button>
            <button
              type="button"
              disabled={!isUsbConnected || isExecuting}
              onClick={() => onRefreshMonetState()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg border border-slate-700 bg-[#0B0E15] text-slate-200 hover:border-amber-400/70 transition-colors disabled:opacity-45 cursor-pointer whitespace-nowrap"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Baca Status HP</span>
            </button>
          </div>
        </div>

        {/* 1-Click Complete Theme Packs + User Saved Themes */}
        <div className="space-y-3 pb-5 border-b border-slate-800/80">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="font-semibold text-slate-200">
              1. Paket Tema Satu-Klik (Lengkapi Aksen, Pola &amp; Permukaan AMOLED)
            </span>
            <span className="text-[11px] text-slate-400">
              Klik untuk memuat seluruh set tema
            </span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2">
            {THEME_PRESETS.map((preset) => {
              const isCurrent =
                monetHex.toUpperCase() === preset.accentHex &&
                wallPattern === preset.pattern &&
                secondaryHex.toUpperCase() === preset.secondaryHex;
              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => applyThemePreset(preset)}
                  className={`p-2.5 rounded-lg border text-left transition-colors cursor-pointer space-y-1.5 ${
                    isCurrent
                      ? 'border-amber-400 bg-amber-400/10'
                      : 'border-slate-800 bg-[#0B0E15] hover:border-slate-600'
                  }`}
                >
                  <div className="flex items-center gap-1.5">
                    <span
                      className="w-3 h-3 rounded-sm border border-white/20 shrink-0"
                      style={{ backgroundColor: preset.accentHex }}
                      aria-hidden="true"
                    />
                    <span
                      className="w-3 h-3 rounded-sm border border-white/20 shrink-0"
                      style={{ backgroundColor: preset.secondaryHex }}
                      aria-hidden="true"
                    />
                    <span
                      className="w-3 h-3 rounded-sm border border-slate-700 shrink-0"
                      style={{ backgroundColor: preset.surfaceHex }}
                      aria-hidden="true"
                    />
                  </div>
                  <div className="text-[11px] font-semibold text-slate-100 truncate">
                    {preset.name}
                  </div>
                  <div className="text-[10px] font-mono text-slate-400 truncate">
                    {preset.monetStyle}
                  </div>
                </button>
              );
            })}
          </div>

          {savedThemes.length > 0 && (
            <div className="pt-1 space-y-1.5">
              <div className="text-[11px] text-slate-400 font-medium">
                Preset Kustom Tersimpan ({savedThemes.length})
              </div>
              <div className="flex flex-wrap gap-2">
                {savedThemes.map((item) => (
                  <div
                    key={item.id}
                    className="inline-flex items-center gap-1.5 pl-2.5 pr-1.5 py-1 rounded-lg border border-slate-800 bg-[#0B0E15] text-xs"
                  >
                    <button
                      type="button"
                      onClick={() => handleLoadSavedTheme(item)}
                      className="inline-flex items-center gap-1.5 text-slate-200 hover:text-amber-300 cursor-pointer"
                    >
                      <span
                        className="w-2.5 h-2.5 rounded-sm border border-white/20"
                        style={{ backgroundColor: item.accentHex }}
                        aria-hidden="true"
                      />
                      <span className="font-medium truncate max-w-[140px]">
                        {item.name}
                      </span>
                      <span className="text-[10px] font-mono text-slate-500">
                        {item.savedAt}
                      </span>
                    </button>
                    <button
                      type="button"
                      aria-label={`Hapus preset ${item.name}`}
                      onClick={() => handleDeleteSavedTheme(item.id)}
                      className="p-1 text-slate-500 hover:text-red-400 cursor-pointer"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Sub-part A: Material You Monet System Accent + Dark/Light Mode */}
        <div className="space-y-3 pb-5 border-b border-slate-800/80">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="text-xs font-semibold text-slate-200">
              2. Palet Aksen Material You Sistem &amp; Mode Gelap (Android 12–14 / HyperOS)
            </div>
            {monetState && (
              <div className="text-xs text-slate-400 font-mono tabular-nums">
                Aktif: {monetState.seedHex ?? 'Otomatis'} ·{' '}
                {monetState.themeStyle ?? 'Default'} · UI:{' '}
                {monetState.darkMode === 'yes'
                  ? 'Dark'
                  : monetState.darkMode === 'no'
                  ? 'Light'
                  : 'Auto'}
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

          {/* Tonal Strip Preview generated automatically from Accent + Secondary + Surface */}
          <div className="p-2.5 rounded-lg bg-[#07090D] border border-slate-800 flex flex-wrap items-center justify-between gap-2 text-[11px]">
            <span className="text-slate-400 font-medium">
              Turunan Palet Tonal Otomatis:
            </span>
            <div className="flex flex-wrap items-center gap-2 font-mono tabular-nums">
              {[
                { label: 'A200', hex: materialTones.accent200 },
                { label: 'A500', hex: materialTones.accent500 },
                { label: 'A700', hex: materialTones.accent700 },
                { label: 'Sec', hex: materialTones.secondary500 },
                { label: 'Surf', hex: materialTones.surfaceBase },
              ].map((sw) => (
                <span
                  key={sw.label}
                  className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded border border-slate-800 bg-[#0D1018] text-slate-300"
                >
                  <span
                    className="w-2.5 h-2.5 rounded-sm border border-white/20"
                    style={{ backgroundColor: sw.hex }}
                    aria-hidden="true"
                  />
                  <span>{sw.label}</span>
                  <span className="text-slate-500">{sw.hex}</span>
                </span>
              ))}
            </div>
          </div>

          <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3 pt-1">
            <div className="flex flex-wrap items-center gap-2">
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

              {isUsbConnected && (
                <div className="inline-flex rounded-lg border border-slate-800 bg-[#07090D] p-0.5 gap-0.5">
                  <button
                    type="button"
                    disabled={isExecuting}
                    onClick={() => onSetSystemNightMode('yes')}
                    className={`inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-semibold rounded-md transition-colors cursor-pointer disabled:opacity-45 ${
                      monetState?.darkMode === 'yes'
                        ? 'bg-amber-400 text-slate-950'
                        : 'text-slate-300 hover:text-slate-100'
                    }`}
                  >
                    <Moon className="w-3 h-3" />
                    <span>Dark</span>
                  </button>
                  <button
                    type="button"
                    disabled={isExecuting}
                    onClick={() => onSetSystemNightMode('no')}
                    className={`inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-semibold rounded-md transition-colors cursor-pointer disabled:opacity-45 ${
                      monetState?.darkMode === 'no'
                        ? 'bg-amber-400 text-slate-950'
                        : 'text-slate-300 hover:text-slate-100'
                    }`}
                  >
                    <Sun className="w-3 h-3" />
                    <span>Light</span>
                  </button>
                  <button
                    type="button"
                    disabled={isExecuting}
                    onClick={() => onSetSystemNightMode('auto')}
                    className={`px-2.5 py-1.5 text-[11px] font-semibold rounded-md transition-colors cursor-pointer disabled:opacity-45 ${
                      monetState?.darkMode === 'auto'
                        ? 'bg-slate-800 text-amber-300'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    Auto
                  </button>
                </div>
              )}
            </div>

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
                    <span>Terapkan Aksen Monet</span>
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
                    <span>Salin ADB Monet</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>

        {/* Sub-part B: AMOLED Wallpaper, Custom Wallpaper Upload, Custom Menu Icons & .MTZ Theme Pack Builder */}
        <div className="grid grid-cols-1 lg:grid-cols-[270px_1fr] gap-6 items-start">
          {/* Live Phone Canvas Preview with Homescreen / Lockscreen / Control Center Overlay Toggle */}
          <div className="mx-auto w-full max-w-[254px] space-y-2.5 lg:sticky lg:top-4">
            <div className="text-[11px] text-slate-400 text-center font-mono tabular-nums">
              Pratinjau 1080×2400 ({uiVersion === '15' ? 'HyperOS' : 'MIUI 14'})
            </div>

            <div className="flex justify-center">
              <div className="inline-flex flex-wrap justify-center rounded-lg border border-slate-800 bg-[#07090D] p-0.5 gap-0.5 text-[10px] font-semibold">
                {(
                  [
                    { id: 'homescreen', label: 'Homescreen' },
                    { id: 'lockscreen', label: 'Lockscreen' },
                    { id: 'control_center', label: 'Control' },
                    { id: 'clean', label: 'Polos' },
                  ] as const
                ).map((mode) => (
                  <button
                    key={mode.id}
                    type="button"
                    onClick={() => setMockupMode(mode.id)}
                    className={`px-2 py-1 rounded transition-colors cursor-pointer ${
                      mockupMode === mode.id
                        ? 'bg-amber-400 text-slate-950'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {mode.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="relative rounded-[26px] p-2 bg-[#07090D] border border-slate-700/80 shadow-xl">
              <div className="relative rounded-[18px] overflow-hidden bg-black aspect-[9/20]">
                <canvas
                  ref={previewCanvasRef}
                  className="w-full h-full block"
                />

                {/* Top Center Punch-Hole Camera Mockup */}
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute top-2 left-1/2 -translate-x-1/2 w-2.5 h-2.5 rounded-full bg-black border border-slate-800 z-10"
                />

                {/* Homescreen Preview Overlay with Custom Interface Layout */}
                {mockupMode === 'homescreen' && (() => {
                  const gridColsClass =
                    customInterface.homeGridCols === '5'
                      ? 'grid-cols-5'
                      : 'grid-cols-4';
                  const dockOpacityAlpha = Math.round(
                    (customInterface.panelOpacity / 100) * 255
                  )
                    .toString(16)
                    .padStart(2, '0');
                  const dockBoxClass =
                    customInterface.dockStyle === 'floating_pill'
                      ? 'rounded-2xl border px-2 py-1.5 backdrop-blur-md'
                      : customInterface.dockStyle === 'glass_bar'
                      ? 'rounded-lg border px-2 py-1.5 backdrop-blur-md'
                      : 'px-1 py-1';
                  const batteryBadge =
                    customInterface.statusBarBatteryStyle === 'icon_only'
                      ? '5G'
                      : customInterface.statusBarBatteryStyle === 'percentage_inside'
                      ? '5G · [88]'
                      : '5G · 88%';
                  const visibleHomeSlots =
                    customInterface.homeGridCols === '5'
                      ? allIconSlots.slice(4, 14)
                      : allIconSlots.slice(4, 12);

                  return (
                    <div className="pointer-events-none absolute inset-0 p-3 pt-6 flex flex-col justify-between select-none">
                      <div className="space-y-3">
                        <div className="flex items-center justify-between px-0.5 text-[9px] font-mono text-slate-200/90 tabular-nums drop-shadow">
                          <span>
                            09:41
                            {customInterface.showNetSpeed ? ' · 1.4M/s' : ''}
                          </span>
                          <span>{batteryBadge}</span>
                        </div>

                        {/* Compact Clock Widget */}
                        <div className="px-1 pt-0.5 text-left drop-shadow">
                          <div
                            className="text-2xl font-display font-bold tracking-tight tabular-nums leading-none"
                            style={{ color: materialTones.accent200 }}
                          >
                            09:41
                          </div>
                          <div className="text-[9px] text-slate-200/85 mt-0.5">
                            Kam, 11 Des · Android Pro
                          </div>
                        </div>

                        {/* Dynamic 4-col or 5-col App/Menu Grid */}
                        <div
                          className={`grid ${gridColsClass} gap-x-1 gap-y-2.5 pt-2`}
                        >
                          {visibleHomeSlots.map((slot) => {
                            const uploaded = customIcons[slot.id];
                            const shapeClass =
                              iconShape === 'circle'
                                ? 'rounded-full'
                                : iconShape === 'rounded'
                                ? 'rounded-lg'
                                : iconShape === 'original'
                                ? 'rounded-none'
                                : 'rounded-[11px]';
                            const FallbackGlyph =
                              slot.id === 'settings'
                                ? Settings
                                : slot.id === 'gallery'
                                ? ImageIcon
                                : slot.id === 'files'
                                ? Folder
                                : slot.id === 'themes'
                                ? Palette
                                : slot.id === 'security'
                                ? Shield
                                : slot.id === 'music'
                                ? Music
                                : Layers;

                            return (
                              <div
                                key={slot.id}
                                className="flex flex-col items-center gap-0.5"
                              >
                                {uploaded ? (
                                  <img
                                    src={uploaded.previewDataUrl}
                                    alt={slot.label}
                                    className="w-7 h-7 object-contain drop-shadow"
                                  />
                                ) : (
                                  <div
                                    className={`w-7 h-7 flex items-center justify-center border shadow-sm ${shapeClass}`}
                                    style={{
                                      backgroundColor: `${materialTones.surfaceElevated}D9`,
                                      borderColor: `${materialTones.accent500}55`,
                                      color: materialTones.accent200,
                                    }}
                                  >
                                    <FallbackGlyph className="w-3.5 h-3.5" />
                                  </div>
                                )}
                                {customInterface.showIconLabels && (
                                  <span className="text-[7px] text-slate-100/95 truncate max-w-[40px] drop-shadow">
                                    {slot.label}
                                  </span>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      </div>

                      {/* Bottom Dock */}
                      <div className="space-y-1.5">
                        <div
                          className={`${dockBoxClass} grid grid-cols-4 gap-1.5`}
                          style={
                            customInterface.dockStyle === 'minimal_transparent'
                              ? undefined
                              : {
                                  backgroundColor: `${materialTones.surfaceBase}${dockOpacityAlpha}`,
                                  borderColor: `${materialTones.accent500}33`,
                                }
                          }
                        >
                          {allIconSlots.slice(0, 4).map((slot) => {
                            const uploaded = customIcons[slot.id];
                            const shapeClass =
                              iconShape === 'circle'
                                ? 'rounded-full'
                                : iconShape === 'rounded'
                                ? 'rounded-lg'
                                : iconShape === 'original'
                                ? 'rounded-none'
                                : 'rounded-[11px]';
                            const DockGlyph =
                              slot.id === 'dialer'
                                ? Phone
                                : slot.id === 'messages'
                                ? MessageSquare
                                : slot.id === 'browser'
                                ? Compass
                                : Camera;
                            return (
                              <div
                                key={slot.id}
                                className="flex items-center justify-center"
                              >
                                {uploaded ? (
                                  <img
                                    src={uploaded.previewDataUrl}
                                    alt={slot.label}
                                    className="w-8 h-8 object-contain drop-shadow"
                                  />
                                ) : (
                                  <div
                                    className={`w-8 h-8 flex items-center justify-center border ${shapeClass}`}
                                    style={{
                                      backgroundColor: `${materialTones.accent500}26`,
                                      borderColor: `${materialTones.accent500}66`,
                                      color: materialTones.accent200,
                                    }}
                                  >
                                    <DockGlyph className="w-4 h-4" />
                                  </div>
                                )}
                              </div>
                            );
                          })}
                        </div>
                        {!customInterface.hideGesturePill && (
                          <div className="mx-auto w-14 h-1 rounded-full bg-white/40" />
                        )}
                      </div>
                    </div>
                  );
                })()}

                {/* Lockscreen Preview Overlay */}
                {mockupMode === 'lockscreen' && (() => {
                  const cardRadiusClass =
                    customInterface.dialogCornerRadiusDp === 24
                      ? 'rounded-2xl'
                      : customInterface.dialogCornerRadiusDp === 8
                      ? 'rounded-md'
                      : 'rounded-lg';
                  return (
                    <div className="pointer-events-none absolute inset-0 flex flex-col justify-between p-3.5 select-none">
                      {customInterface.lockscreenClockStyle === 'editorial' ? (
                        <div className="pt-5 text-center space-y-0.5 drop-shadow">
                          <div
                            className="text-4xl font-display font-bold tracking-tight tabular-nums leading-[0.9]"
                            style={{ color: materialTones.accent200 }}
                          >
                            09
                          </div>
                          <div className="text-4xl font-display font-bold tracking-tight tabular-nums leading-[0.9] text-slate-100">
                            41
                          </div>
                          <div className="text-[10px] font-medium text-slate-200/90 pt-1">
                            Kam, 11 Des · Android Pro
                          </div>
                        </div>
                      ) : customInterface.lockscreenClockStyle === 'compact_left' ? (
                        <div className="pt-4 text-left px-1 space-y-0.5 drop-shadow">
                          <div className="text-[9px] font-mono uppercase tracking-wider text-slate-300">
                            Kam, 11 Des
                          </div>
                          <div
                            className="text-3xl font-display font-bold tracking-tight tabular-nums leading-none"
                            style={{ color: materialTones.accent200 }}
                          >
                            09:41
                          </div>
                          <div className="text-[9px] text-slate-300/85">
                            {customInterface.showNetSpeed ? '1.4 MB/s · ' : ''}Android Pro
                          </div>
                        </div>
                      ) : (
                        <div className="pt-4 text-center space-y-0.5 drop-shadow">
                          <div
                            className="text-3xl font-display font-bold tracking-tight tabular-nums leading-none"
                            style={{ color: materialTones.accent200 }}
                          >
                            09:41
                          </div>
                          <div className="text-[10px] font-medium text-slate-200/90">
                            Kam, 11 Des · Android Pro
                          </div>
                        </div>
                      )}

                      <div className="space-y-2 pb-1.5">
                        <div
                          className={`mx-auto px-2.5 py-1.5 ${cardRadiusClass} backdrop-blur-md border text-left flex items-center justify-between gap-2`}
                          style={{
                            backgroundColor: `${materialTones.surfaceElevated}CC`,
                            borderColor: `${materialTones.accent500}55`,
                          }}
                        >
                          <div className="min-w-0">
                            <div
                              className="text-[9px] font-semibold truncate"
                              style={{ color: materialTones.accent200 }}
                            >
                              {themeTitle || 'Obsidian Theme'}
                            </div>
                            <div className="text-[8px] text-slate-300/80 truncate">
                              {lockscreenPhotoName
                                ? `Lock: ${lockscreenPhotoName}`
                                : `${customInterface.lockscreenClockStyle} · ${monetHex}`}
                            </div>
                          </div>
                          <span
                            className="w-2 h-2 rounded-full shrink-0"
                            style={{ backgroundColor: materialTones.accent500 }}
                          />
                        </div>
                        {!customInterface.hideGesturePill && (
                          <div className="mx-auto w-14 h-1 rounded-full bg-white/40" />
                        )}
                      </div>
                    </div>
                  );
                })()}

                {/* HyperOS / MIUI Control Center Overlay */}
                {mockupMode === 'control_center' && (() => {
                  const tileRadiusClass =
                    customInterface.qsTileShape === 'pill'
                      ? 'rounded-full'
                      : customInterface.qsTileShape === 'rounded'
                      ? 'rounded-xl'
                      : customInterface.qsTileShape === 'squircle'
                      ? 'rounded-lg'
                      : 'rounded';
                  const panelAlphaHex = Math.round(
                    (customInterface.panelOpacity / 100) * 255
                  )
                    .toString(16)
                    .padStart(2, '0');
                  return (
                    <div
                      className="pointer-events-none absolute inset-0 backdrop-blur-[2px] p-3 pt-7 flex flex-col justify-between select-none"
                      style={{
                        backgroundColor: `${materialTones.surfaceBase}${panelAlphaHex}`,
                      }}
                    >
                      <div className="space-y-2.5">
                        <div className="flex items-center justify-between px-0.5 text-[9px] font-mono text-slate-200 tabular-nums">
                          <span>
                            09:41
                            {customInterface.showNetSpeed ? ' · 1.4M/s' : ''}
                          </span>
                          <span>
                            {customInterface.statusBarBatteryStyle === 'icon_only'
                              ? '5G · 90Hz'
                              : '90Hz · 88%'}
                          </span>
                        </div>

                        {customInterface.controlCenterStyle === 'hyperos_cards' ? (
                          <div className="grid grid-cols-2 gap-1.5">
                            <div
                              className={`p-2 ${tileRadiusClass} flex items-center gap-1.5 shadow-sm`}
                              style={{
                                backgroundColor: materialTones.accent500,
                                color: materialTones.onAccent,
                              }}
                            >
                              <Wifi className="w-3.5 h-3.5 shrink-0" />
                              <div className="min-w-0 text-left">
                                <div className="text-[9px] font-bold truncate">Wi-Fi</div>
                                <div className="text-[8px] opacity-80 truncate">5GHz Pro</div>
                              </div>
                            </div>
                            <div
                              className={`p-2 ${tileRadiusClass} flex items-center gap-1.5`}
                              style={{
                                backgroundColor: materialTones.secondary500,
                                color: '#F8FAFC',
                              }}
                            >
                              <Bluetooth className="w-3.5 h-3.5 shrink-0" />
                              <div className="min-w-0 text-left">
                                <div className="text-[9px] font-bold truncate">Bluetooth</div>
                                <div className="text-[8px] opacity-80 truncate">AAC Aktif</div>
                              </div>
                            </div>
                          </div>
                        ) : (
                          <div className="grid grid-cols-4 gap-1.5">
                            {[
                              { label: 'Wi-Fi', active: true, Icon: Wifi },
                              { label: 'BT', active: true, Icon: Bluetooth },
                              { label: '90Hz', active: false, Icon: Zap },
                              { label: 'Dark', active: true, Icon: Moon },
                            ].map((t) => (
                              <div
                                key={t.label}
                                className="flex flex-col items-center gap-0.5"
                              >
                                <div
                                  className={`w-9 h-9 ${tileRadiusClass} flex items-center justify-center border`}
                                  style={
                                    t.active
                                      ? {
                                          backgroundColor: materialTones.accent500,
                                          borderColor: materialTones.accent200,
                                          color: materialTones.onAccent,
                                        }
                                      : {
                                          backgroundColor: `${materialTones.surfaceElevated}`,
                                          borderColor: `${materialTones.accent500}33`,
                                          color: '#94A3B8',
                                        }
                                  }
                                >
                                  <t.Icon className="w-3.5 h-3.5" />
                                </div>
                                <span className="text-[7px] text-slate-300">
                                  {t.label}
                                </span>
                              </div>
                            ))}
                          </div>
                        )}

                        {/* Brightness Slider Mockup */}
                        <div
                          className={`p-1.5 ${tileRadiusClass} border flex items-center gap-2`}
                          style={{
                            backgroundColor: `${materialTones.surfaceBase}E6`,
                            borderColor: `${materialTones.accent500}40`,
                          }}
                        >
                          <Sun
                            className="w-3 h-3 shrink-0 ml-0.5"
                            style={{ color: materialTones.accent200 }}
                          />
                          <div className="flex-1 h-2 rounded-full bg-slate-800 overflow-hidden">
                            <div
                              className="h-full w-3/4 rounded-full"
                              style={{ backgroundColor: materialTones.accent200 }}
                            />
                          </div>
                        </div>

                        {/* Quick Mode Card */}
                        <div
                          className={`px-2.5 py-2 ${tileRadiusClass} border flex items-center justify-between text-[9px]`}
                          style={{
                            backgroundColor: `${materialTones.surfaceElevated}E6`,
                            borderColor: `${materialTones.accent500}35`,
                          }}
                        >
                          <span className="inline-flex items-center gap-1 font-semibold text-slate-100">
                            <Zap
                              className="w-3 h-3"
                              style={{ color: materialTones.accent500 }}
                            />
                            <span>Mode Performa</span>
                          </span>
                          <span
                            className="font-mono font-bold"
                            style={{ color: materialTones.accent200 }}
                          >
                            ON
                          </span>
                        </div>
                      </div>

                      {!customInterface.hideGesturePill && (
                        <div className="mx-auto w-14 h-1 rounded-full bg-white/40 mb-1" />
                      )}
                    </div>
                  );
                })()}
              </div>
            </div>

            <div className="text-[10px] text-slate-400 text-center font-mono">
              {uploadedIconList.length > 0
                ? `${uploadedIconList.length} ikon kustom · ${customInterface.homeGridCols} kolom`
                : `Grid ${customInterface.homeGridCols} kolom · ${customInterface.qsTileShape} tiles`}
            </div>
          </div>

          {/* Studio Form, Wallpaper Upload, Custom Icon Upload & Export Actions */}
          <div className="space-y-5 min-w-0">
            {/* Hidden File Inputs */}
            <input
              ref={photoInputRef}
              type="file"
              accept="image/*"
              onChange={handleUploadCustomPhoto}
              className="hidden"
            />
            <input
              ref={lockscreenPhotoInputRef}
              type="file"
              accept="image/*"
              onChange={handleUploadLockscreenPhoto}
              className="hidden"
            />
            <input
              ref={singleIconInputRef}
              type="file"
              accept="image/*"
              onChange={handleSingleSlotFileChange}
              className="hidden"
            />
            <input
              ref={batchIconInputRef}
              type="file"
              accept="image/*"
              multiple
              onChange={handleBatchIconsUpload}
              className="hidden"
            />

            {/* Step 3: Custom Wallpaper Upload & AMOLED Surface */}
            <div className="space-y-3.5 pb-5 border-b border-slate-800/80">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="text-xs font-semibold text-slate-200 flex items-center gap-2">
                  <ImageIcon className="w-3.5 h-3.5 text-amber-400" />
                  <span>3. Upload Gambar Wallpaper &amp; Kustomisasi Latar AMOLED</span>
                </div>
                <label className="inline-flex items-center gap-1.5 text-[11px] text-slate-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={autoExtractOnUpload}
                    onChange={(e) => setAutoExtractOnUpload(e.target.checked)}
                    className="w-3.5 h-3.5 rounded border-slate-600 bg-[#0B0E15] accent-amber-400"
                  />
                  <span>Otomatis ekstrak warna Monet saat upload gambar</span>
                </label>
              </div>

              {/* Dedicated Wallpaper Upload Cards (Homescreen + Optional Lockscreen) */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {/* Main / Homescreen Wallpaper Upload */}
                <div className="rounded-xl border border-slate-800 bg-[#0B0E15] p-3 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-slate-100">
                        Gambar Wallpaper Utama (Homescreen)
                      </div>
                      <div className="text-[10px] text-slate-400 truncate">
                        {customPhotoName
                          ? `Terpasang: ${customPhotoName}`
                          : 'PNG / JPG / WebP · otomatis diukur ke 1080×2400'}
                      </div>
                    </div>
                    {customPhotoUrl && (
                      <img
                        src={customPhotoUrl}
                        alt="Pratinjau wallpaper utama"
                        className="w-9 h-12 rounded border border-slate-700 object-cover shrink-0"
                      />
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => photoInputRef.current?.click()}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-[11px] font-semibold rounded-lg bg-amber-400 text-slate-950 hover:bg-amber-300 transition-colors cursor-pointer"
                    >
                      <Upload className="w-3 h-3" />
                      <span>
                        {customPhotoUrl ? 'Ganti Gambar Wallpaper' : 'Upload Gambar Wallpaper'}
                      </span>
                    </button>

                    {customPhotoUrl && (
                      <>
                        <button
                          type="button"
                          onClick={handleExtractFromCurrentWallpaper}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-medium rounded-lg border border-slate-700 bg-[#07090D] text-slate-200 hover:border-amber-400/70 transition-colors cursor-pointer"
                        >
                          <Palette className="w-3 h-3 text-amber-400" />
                          <span>Ekstrak Warna</span>
                        </button>
                        <button
                          type="button"
                          onClick={handleClearCustomPhoto}
                          className="inline-flex items-center gap-1 px-2 py-1.5 text-[11px] font-medium rounded-lg border border-red-500/40 bg-red-500/10 text-red-300 hover:bg-red-500/20 transition-colors cursor-pointer"
                        >
                          <Trash2 className="w-3 h-3" />
                          <span>Hapus</span>
                        </button>
                      </>
                    )}
                  </div>

                  {customPhotoUrl && (
                    <div className="pt-1.5 border-t border-slate-800/80 space-y-2 text-[11px]">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="inline-flex rounded-md border border-slate-800 bg-[#07090D] p-0.5 gap-0.5">
                          <button
                            type="button"
                            onClick={() => setPurePhotoMode(true)}
                            className={`px-2 py-0.5 rounded font-semibold cursor-pointer ${
                              purePhotoMode
                                ? 'bg-amber-400 text-slate-950'
                                : 'text-slate-400 hover:text-slate-200'
                            }`}
                          >
                            Foto Asli 100%
                          </button>
                          <button
                            type="button"
                            onClick={() => setPurePhotoMode(false)}
                            className={`px-2 py-0.5 rounded font-semibold cursor-pointer ${
                              !purePhotoMode
                                ? 'bg-amber-400 text-slate-950'
                                : 'text-slate-400 hover:text-slate-200'
                            }`}
                          >
                            Blend AMOLED
                          </button>
                        </div>

                        <div className="inline-flex rounded-md border border-slate-800 bg-[#07090D] p-0.5 gap-0.5">
                          <button
                            type="button"
                            onClick={() => setWallpaperFit('cover')}
                            className={`px-2 py-0.5 rounded font-medium cursor-pointer ${
                              wallpaperFit === 'cover'
                                ? 'bg-slate-700 text-slate-100'
                                : 'text-slate-400 hover:text-slate-200'
                            }`}
                          >
                            Penuh (Crop)
                          </button>
                          <button
                            type="button"
                            onClick={() => setWallpaperFit('contain')}
                            className={`px-2 py-0.5 rounded font-medium cursor-pointer ${
                              wallpaperFit === 'contain'
                                ? 'bg-slate-700 text-slate-100'
                                : 'text-slate-400 hover:text-slate-200'
                            }`}
                          >
                            Utuh (Fit)
                          </button>
                        </div>
                      </div>

                      {!purePhotoMode && (
                        <div className="space-y-1">
                          <div className="flex items-center justify-between">
                            <span className="text-slate-400">Opasitas Gambar Latar</span>
                            <span className="font-mono text-sky-300 tabular-nums">
                              {customPhotoOpacity}%
                            </span>
                          </div>
                          <input
                            type="range"
                            aria-label="Atur opasitas gambar wallpaper"
                            min={15}
                            max={100}
                            step={5}
                            value={customPhotoOpacity}
                            onChange={(e) => setCustomPhotoOpacity(Number(e.target.value))}
                            className="w-full h-1.5 rounded-lg bg-slate-800 accent-sky-400 cursor-pointer"
                          />
                        </div>
                      )}
                    </div>
                  )}
                </div>

                {/* Optional Separate Lockscreen Wallpaper */}
                <div className="rounded-xl border border-slate-800 bg-[#0B0E15] p-3 space-y-2.5 flex flex-col justify-between">
                  <div className="flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-slate-100">
                        Wallpaper Lockscreen (Opsional di .MTZ)
                      </div>
                      <div className="text-[10px] text-slate-400 truncate">
                        {lockscreenPhotoName
                          ? `Terpasang: ${lockscreenPhotoName}`
                          : 'Default mengikuti Wallpaper Utama jika kosong'}
                      </div>
                    </div>
                    {lockscreenPhotoUrl && (
                      <img
                        src={lockscreenPhotoUrl}
                        alt="Pratinjau wallpaper lockscreen"
                        className="w-9 h-12 rounded border border-slate-700 object-cover shrink-0"
                      />
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => lockscreenPhotoInputRef.current?.click()}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-[11px] font-semibold rounded-lg border border-slate-700 bg-[#07090D] text-slate-200 hover:border-amber-400/70 transition-colors cursor-pointer"
                    >
                      <Upload className="w-3 h-3 text-amber-400" />
                      <span>
                        {lockscreenPhotoUrl ? 'Ganti Lockscreen' : 'Upload Wallpaper Lockscreen'}
                      </span>
                    </button>
                    {lockscreenPhotoUrl && (
                      <button
                        type="button"
                        onClick={handleClearLockscreenPhoto}
                        className="inline-flex items-center gap-1 px-2 py-1.5 text-[11px] font-medium rounded-lg border border-red-500/40 bg-red-500/10 text-red-300 hover:bg-red-500/20 transition-colors cursor-pointer"
                      >
                        <Trash2 className="w-3 h-3" />
                        <span>Samakan</span>
                      </button>
                    )}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3 text-xs">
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
                    Target Sistem (.MTZ)
                  </label>
                  <select
                    value={uiVersion}
                    onChange={(e) => setUiVersion(e.target.value as '14' | '15')}
                    className="w-full px-3 py-2 bg-[#0B0E15] border border-slate-800 rounded-lg text-slate-100 focus:outline-none focus:ring-2 focus:ring-amber-400"
                  >
                    <option value="15">HyperOS (uiVersion 15)</option>
                    <option value="14">MIUI 13 / 14 (uiVersion 14)</option>
                  </select>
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
                    <option value="cyber_mesh">Cyber Hexagon Matrix</option>
                    <option value="horizon_prism">Horizon Prism &amp; Stars</option>
                    <option value="pure_oled">Pure OLED Black (Hemat Daya)</option>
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

                <div>
                  <label className="block text-[11px] text-slate-400 mb-1">
                    Permukaan Dasar AMOLED
                  </label>
                  <div className="grid grid-cols-4 gap-1.5">
                    {SURFACE_PRESETS.map((surf) => {
                      const active = surfaceHex.toUpperCase() === surf.hex;
                      return (
                        <button
                          key={surf.hex}
                          type="button"
                          title={`${surf.label} (${surf.hex})`}
                          onClick={() => setSurfaceHex(surf.hex)}
                          className={`h-[36px] rounded-lg border flex items-center justify-center text-[10px] font-mono cursor-pointer transition-colors ${
                            active
                              ? 'border-amber-400 ring-1 ring-amber-400/50 text-amber-300'
                              : 'border-slate-700 text-slate-400 hover:border-slate-500'
                          }`}
                          style={{ backgroundColor: surf.hex }}
                        >
                          {active ? '✓' : surf.label.split(' ')[0]}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* Glow Slider & Edge Frame */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs bg-[#0B0E15] border border-slate-800 rounded-lg p-3">
                <div className="space-y-1">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="text-slate-300 font-medium">
                      Intensitas Cahaya / Glow Pola
                    </span>
                    <span className="font-mono text-amber-300 tabular-nums">
                      {glowIntensity}%
                    </span>
                  </div>
                  <input
                    type="range"
                    aria-label="Atur intensitas glow pola AMOLED"
                    min={20}
                    max={100}
                    step={2}
                    value={glowIntensity}
                    onChange={(e) => setGlowIntensity(Number(e.target.value))}
                    className="w-full h-1.5 rounded-lg bg-slate-800 accent-amber-400 cursor-pointer"
                  />
                </div>

                <div className="flex items-center justify-between gap-2 text-[11px] text-slate-400">
                  <span>Bingkai Tepi Layar AMOLED (Edge Frame)</span>
                  <label className="inline-flex items-center gap-2 text-slate-200 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={showEdgeFrame}
                      onChange={(e) => setShowEdgeFrame(e.target.checked)}
                      className="w-4 h-4 rounded border-slate-600 bg-[#07090D] accent-amber-400"
                    />
                    <span>{showEdgeFrame ? 'Aktif' : 'Nonaktif'}</span>
                  </label>
                </div>
              </div>

              {/* Monogram & Position Controls */}
              <div className="space-y-2.5 text-xs bg-[#0B0E15] border border-slate-800 rounded-lg p-3">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <label className="inline-flex items-center gap-2 text-slate-200 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={showMonogram}
                      onChange={(e) => setShowMonogram(e.target.checked)}
                      className="w-4 h-4 rounded border-slate-600 bg-[#07090D] accent-amber-400"
                    />
                    <span className="font-medium">Tampilkan Monogram di Wallpaper</span>
                  </label>

                  <div className="flex items-center gap-1.5">
                    <span className="text-[11px] text-slate-400">Posisi:</span>
                    {(
                      [
                        { id: 'top', label: 'Atas' },
                        { id: 'center', label: 'Tengah' },
                        { id: 'bottom', label: 'Bawah' },
                      ] as const
                    ).map((pos) => (
                      <button
                        key={pos.id}
                        type="button"
                        disabled={!showMonogram}
                        onClick={() => setMonogramPosition(pos.id)}
                        className={`px-2 py-1 text-[11px] font-semibold rounded border transition-colors cursor-pointer disabled:opacity-40 ${
                          monogramPosition === pos.id
                            ? 'border-amber-400 bg-amber-400/15 text-amber-300'
                            : 'border-slate-800 bg-[#07090D] text-slate-400 hover:text-slate-200'
                        }`}
                      >
                        {pos.label}
                      </button>
                    ))}
                  </div>
                </div>

                {showMonogram && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <input
                      type="text"
                      value={monogram}
                      onChange={(e) => setMonogram(e.target.value)}
                      maxLength={24}
                      placeholder="Teks utama (mis. ANDROID PRO)"
                      className="px-3 py-1.5 font-mono bg-[#07090D] border border-slate-800 rounded-lg text-slate-100 focus:outline-none focus:ring-2 focus:ring-amber-400"
                    />
                    <input
                      type="text"
                      value={subtitleText}
                      onChange={(e) => setSubtitleText(e.target.value)}
                      maxLength={28}
                      placeholder="Subjudul (mis. AMOLED EDITION)"
                      className="px-3 py-1.5 font-mono bg-[#07090D] border border-slate-800 rounded-lg text-slate-100 focus:outline-none focus:ring-2 focus:ring-amber-400"
                    />
                  </div>
                )}
              </div>
            </div>

            {/* Step 4: Custom Menu Icon Pack Uploader */}
            <div className="space-y-3 pb-4 border-b border-slate-800/80">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="text-xs font-semibold text-slate-200 flex items-center gap-2">
                    <Layers className="w-3.5 h-3.5 text-amber-400" />
                    <span>
                      4. Upload Ikon Menu Custom ({uploadedIconList.length}/{allIconSlots.length} Aktif · 192×192 PNG ke .MTZ)
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-400 mt-0.5">
                    Klik kartu menu di bawah untuk mengunggah gambar ikon (PNG/SVG/JPG/WebP). Ikon langsung tampil pada pratinjau Homescreen dan otomatis dibundel ke folder <code className="font-mono text-amber-300">icons/</code> dalam paket <code className="font-mono text-amber-300">.mtz</code>.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => batchIconInputRef.current?.click()}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-[11px] font-semibold rounded-lg border border-amber-400/50 bg-amber-400/10 text-amber-300 hover:bg-amber-400/20 transition-colors cursor-pointer"
                  >
                    <Upload className="w-3 h-3" />
                    <span>Upload Banyak Ikon</span>
                  </button>
                  {uploadedIconList.length > 0 && (
                    <button
                      type="button"
                      onClick={handleClearAllIcons}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-medium rounded-lg border border-red-500/40 bg-red-500/10 text-red-300 hover:bg-red-500/20 transition-colors cursor-pointer"
                    >
                      <Trash2 className="w-3 h-3" />
                      <span>Hapus Semua</span>
                    </button>
                  )}
                </div>
              </div>

              {/* Icon Shape & Backdrop Options */}
              <div className="flex flex-wrap items-center justify-between gap-3 p-2.5 rounded-lg bg-[#0B0E15] border border-slate-800 text-[11px]">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-slate-400 mr-1">Bentuk Ikon:</span>
                  {(
                    [
                      { id: 'squircle', label: 'Squircle HyperOS' },
                      { id: 'rounded', label: 'Kotak Rounded' },
                      { id: 'circle', label: 'Lingkaran' },
                      { id: 'original', label: 'Asli (Transparan)' },
                    ] as const
                  ).map((shape) => (
                    <button
                      key={shape.id}
                      type="button"
                      onClick={() => setIconShape(shape.id)}
                      className={`px-2 py-1 rounded border font-medium transition-colors cursor-pointer ${
                        iconShape === shape.id
                          ? 'border-amber-400 bg-amber-400/15 text-amber-300'
                          : 'border-slate-800 bg-[#07090D] text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      {shape.label}
                    </button>
                  ))}
                </div>

                <label className="inline-flex items-center gap-2 text-slate-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={useIconBackdrop}
                    onChange={(e) => setUseIconBackdrop(e.target.checked)}
                    className="w-3.5 h-3.5 rounded border-slate-600 bg-[#07090D] accent-amber-400"
                  />
                  <span>Beri bingkai latar AMOLED di belakang ikon</span>
                </label>
              </div>

              {/* Menu Icon Slots Grid */}
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-2">
                {allIconSlots.map((slot) => {
                  const uploaded = customIcons[slot.id];
                  return (
                    <div
                      key={slot.id}
                      className={`group relative rounded-lg border p-2.5 flex flex-col items-center text-center gap-1.5 transition-colors ${
                        uploaded
                          ? 'border-amber-400/60 bg-amber-400/5'
                          : 'border-slate-800 bg-[#0B0E15] hover:border-slate-600'
                      }`}
                    >
                      {uploaded && (
                        <button
                          type="button"
                          aria-label={`Hapus ikon ${slot.label}`}
                          onClick={() => handleRemoveSlotIcon(slot.id)}
                          className="absolute top-1.5 right-1.5 p-1 rounded bg-[#07090D]/90 text-slate-400 hover:text-red-400 cursor-pointer"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => handleTriggerSlotUpload(slot)}
                        className="w-full flex flex-col items-center gap-1.5 cursor-pointer"
                      >
                        {uploaded ? (
                          <img
                            src={uploaded.previewDataUrl}
                            alt={slot.label}
                            className="w-11 h-11 object-contain"
                          />
                        ) : (
                          <div className="w-11 h-11 rounded-xl border border-dashed border-slate-700 bg-[#07090D] flex items-center justify-center text-slate-500 group-hover:border-amber-400/60 group-hover:text-amber-300 transition-colors">
                            <Upload className="w-4 h-4" />
                          </div>
                        )}
                        <div className="w-full">
                          <div className="text-[11px] font-semibold text-slate-100 truncate">
                            {slot.label}
                          </div>
                          <div className="text-[9px] font-mono text-slate-500 truncate">
                            {uploaded ? uploaded.fileName : slot.packageFile}
                          </div>
                        </div>
                      </button>
                    </div>
                  );
                })}
              </div>

              {/* Add Extra Custom Package Slot */}
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 p-2.5 rounded-lg bg-[#07090D] border border-slate-800 text-xs">
                <span className="text-[11px] text-slate-400 font-medium shrink-0">
                  Tambah Paket Lain:
                </span>
                <input
                  type="text"
                  value={newIconLabel}
                  onChange={(e) => setNewIconLabel(e.target.value)}
                  placeholder="Nama Menu (mis. WhatsApp)"
                  maxLength={24}
                  className="px-2.5 py-1.5 bg-[#0B0E15] border border-slate-800 rounded-lg text-slate-100 text-[11px] focus:outline-none focus:ring-1 focus:ring-amber-400 sm:w-40"
                />
                <input
                  type="text"
                  value={newIconPkg}
                  onChange={(e) => setNewIconPkg(e.target.value)}
                  placeholder="Nama Paket (mis. com.whatsapp.png)"
                  maxLength={64}
                  className="px-2.5 py-1.5 font-mono bg-[#0B0E15] border border-slate-800 rounded-lg text-slate-100 text-[11px] focus:outline-none focus:ring-1 focus:ring-amber-400 flex-1"
                />
                <button
                  type="button"
                  onClick={handleAddExtraIconSlot}
                  disabled={!newIconLabel.trim() || !newIconPkg.trim()}
                  className="inline-flex items-center justify-center gap-1 px-3 py-1.5 text-[11px] font-semibold rounded-lg border border-slate-700 bg-[#0B0E15] text-slate-200 hover:border-amber-400/70 disabled:opacity-40 cursor-pointer whitespace-nowrap"
                >
                  <Plus className="w-3 h-3 text-amber-400" />
                  <span>Tambah Slot</span>
                </button>
              </div>
            </div>

            {/* Step 5: Custom Interface & SystemUI Studio (.MTZ + ADB Tanpa Root) */}
            <div className="space-y-3.5 pb-4 border-b border-slate-800/80">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="text-xs font-semibold text-slate-200 flex items-center gap-2">
                    <SlidersHorizontal className="w-3.5 h-3.5 text-amber-400" />
                    <span>
                      5. Kustomisasi Antarmuka (Custom Interface · SystemUI, Launcher &amp; Lockscreen)
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-400 mt-0.5">
                    Atur bentuk Control Center, dock Homescreen, gaya jam Lockscreen, grid ikon, dan Status Bar. Semua perubahan langsung tampil di pratinjau HP, masuk ke XML paket <code className="font-mono text-amber-300">.mtz</code>, serta dapat diterapkan sebagian langsung via WebUSB ADB tanpa root.
                  </p>
                </div>
              </div>

              {/* 1-Click Interface Style Presets */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
                {INTERFACE_STYLE_PRESETS.map((preset) => {
                  const isActive =
                    customInterface.controlCenterStyle ===
                      preset.config.controlCenterStyle &&
                    customInterface.qsTileShape === preset.config.qsTileShape &&
                    customInterface.lockscreenClockStyle ===
                      preset.config.lockscreenClockStyle &&
                    customInterface.dockStyle === preset.config.dockStyle;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => {
                        setCustomInterface(preset.config);
                        setMockupMode('control_center');
                      }}
                      className={`p-2.5 rounded-lg border text-left transition-colors cursor-pointer space-y-1 ${
                        isActive
                          ? 'border-amber-400 bg-amber-400/10'
                          : 'border-slate-800 bg-[#0B0E15] hover:border-slate-600'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1.5">
                        <span className="text-[11px] font-semibold text-slate-100 truncate">
                          {preset.label}
                        </span>
                        {isActive && (
                          <Check className="w-3 h-3 text-amber-400 shrink-0" />
                        )}
                      </div>
                      <p className="text-[10px] text-slate-400 leading-snug">
                        {preset.summary}
                      </p>
                    </button>
                  );
                })}
              </div>

              {/* Detailed Custom Interface Controls Grid */}
              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3 text-xs">
                <div>
                  <label className="block text-[11px] text-slate-400 mb-1">
                    Gaya Control Center (.MTZ + ADB)
                  </label>
                  <select
                    value={customInterface.controlCenterStyle}
                    onChange={(e) => {
                      setCustomInterface((prev) => ({
                        ...prev,
                        controlCenterStyle: e.target.value as ControlCenterStyle,
                      }));
                      setMockupMode('control_center');
                    }}
                    className="w-full px-3 py-2 bg-[#0B0E15] border border-slate-800 rounded-lg text-slate-100 focus:outline-none focus:ring-2 focus:ring-amber-400"
                  >
                    <option value="hyperos_cards">Control Center HyperOS (Kartu 2×2)</option>
                    <option value="miui_classic">Panel Notifikasi Klasik MIUI</option>
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] text-slate-400 mb-1">
                    Bentuk Tile Quick Settings (.MTZ)
                  </label>
                  <select
                    value={customInterface.qsTileShape}
                    onChange={(e) => {
                      setCustomInterface((prev) => ({
                        ...prev,
                        qsTileShape: e.target.value as QsTileShape,
                      }));
                      setMockupMode('control_center');
                    }}
                    className="w-full px-3 py-2 bg-[#0B0E15] border border-slate-800 rounded-lg text-slate-100 focus:outline-none focus:ring-2 focus:ring-amber-400"
                  >
                    <option value="squircle">Squircle HyperOS (12dp)</option>
                    <option value="rounded">Rounded Modern (18dp)</option>
                    <option value="pill">Kapsul Penuh (28dp)</option>
                    <option value="sharp">Tegas Minimal (6dp)</option>
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] text-slate-400 mb-1">
                    Gaya Jam Lockscreen (.MTZ)
                  </label>
                  <select
                    value={customInterface.lockscreenClockStyle}
                    onChange={(e) => {
                      setCustomInterface((prev) => ({
                        ...prev,
                        lockscreenClockStyle: e.target
                          .value as LockscreenClockStyle,
                      }));
                      setMockupMode('lockscreen');
                    }}
                    className="w-full px-3 py-2 bg-[#0B0E15] border border-slate-800 rounded-lg text-slate-100 focus:outline-none focus:ring-2 focus:ring-amber-400"
                  >
                    <option value="editorial">Editorial Bertumpuk (HyperOS)</option>
                    <option value="centered">Tengah Klasik MIUI</option>
                    <option value="compact_left">Rapat Kiri Minimalis</option>
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] text-slate-400 mb-1">
                    Gaya Dock Homescreen (.MTZ)
                  </label>
                  <select
                    value={customInterface.dockStyle}
                    onChange={(e) => {
                      setCustomInterface((prev) => ({
                        ...prev,
                        dockStyle: e.target.value as DockStyle,
                      }));
                      setMockupMode('homescreen');
                    }}
                    className="w-full px-3 py-2 bg-[#0B0E15] border border-slate-800 rounded-lg text-slate-100 focus:outline-none focus:ring-2 focus:ring-amber-400"
                  >
                    <option value="floating_pill">Floating Pill Dock (24dp)</option>
                    <option value="glass_bar">Glass Bar Dock (16dp)</option>
                    <option value="minimal_transparent">Transparan Tanpa Kotak</option>
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] text-slate-400 mb-1">
                    Indikator Baterai Status Bar (ADB)
                  </label>
                  <select
                    value={customInterface.statusBarBatteryStyle}
                    onChange={(e) =>
                      setCustomInterface((prev) => ({
                        ...prev,
                        statusBarBatteryStyle: e.target
                          .value as StatusBarBatteryStyle,
                      }))
                    }
                    className="w-full px-3 py-2 bg-[#0B0E15] border border-slate-800 rounded-lg text-slate-100 focus:outline-none focus:ring-2 focus:ring-amber-400"
                  >
                    <option value="percentage_next">Persentase di Samping Ikon</option>
                    <option value="percentage_inside">Persentase di Dalam Ikon</option>
                    <option value="icon_only">Ikon Bersih Tanpa Angka</option>
                  </select>
                </div>

                <div className="space-y-1">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="text-slate-400">Opasitas Panel &amp; Dock</span>
                    <span className="font-mono text-amber-300 tabular-nums">
                      {customInterface.panelOpacity}%
                    </span>
                  </div>
                  <input
                    type="range"
                    aria-label="Atur opasitas panel dan dock"
                    min={55}
                    max={98}
                    step={1}
                    value={customInterface.panelOpacity}
                    onChange={(e) =>
                      setCustomInterface((prev) => ({
                        ...prev,
                        panelOpacity: Number(e.target.value),
                      }))
                    }
                    className="w-full h-1.5 rounded-lg bg-slate-800 accent-amber-400 cursor-pointer mt-2"
                  />
                </div>
              </div>

              {/* Grid Columns, Dialog Radius & Status Bar Toggles */}
              <div className="flex flex-wrap items-center justify-between gap-3 p-3 rounded-lg bg-[#0B0E15] border border-slate-800 text-[11px]">
                <div className="flex flex-wrap items-center gap-3">
                  <div className="inline-flex items-center gap-1.5">
                    <LayoutGrid className="w-3.5 h-3.5 text-slate-400" />
                    <span className="text-slate-400">Grid:</span>
                    {(['4', '5'] as const).map((cols) => (
                      <button
                        key={cols}
                        type="button"
                        onClick={() => {
                          setCustomInterface((prev) => ({
                            ...prev,
                            homeGridCols: cols,
                          }));
                          setMockupMode('homescreen');
                        }}
                        className={`px-2 py-0.5 rounded border font-mono cursor-pointer ${
                          customInterface.homeGridCols === cols
                            ? 'border-amber-400 bg-amber-400/15 text-amber-300'
                            : 'border-slate-800 bg-[#07090D] text-slate-400'
                        }`}
                      >
                        {cols}×6
                      </button>
                    ))}
                  </div>

                  <div className="inline-flex items-center gap-1.5">
                    <span className="text-slate-400">Sudut Kartu:</span>
                    {([8, 16, 24] as const).map((dp) => (
                      <button
                        key={dp}
                        type="button"
                        onClick={() =>
                          setCustomInterface((prev) => ({
                            ...prev,
                            dialogCornerRadiusDp: dp,
                          }))
                        }
                        className={`px-2 py-0.5 rounded border font-mono cursor-pointer ${
                          customInterface.dialogCornerRadiusDp === dp
                            ? 'border-amber-400 bg-amber-400/15 text-amber-300'
                            : 'border-slate-800 bg-[#07090D] text-slate-400'
                        }`}
                      >
                        {dp}dp
                      </button>
                    ))}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-4 text-slate-300">
                  <label className="inline-flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={customInterface.showIconLabels}
                      onChange={(e) => {
                        setCustomInterface((prev) => ({
                          ...prev,
                          showIconLabels: e.target.checked,
                        }));
                        setMockupMode('homescreen');
                      }}
                      className="w-3.5 h-3.5 rounded border-slate-600 bg-[#07090D] accent-amber-400"
                    />
                    <span>Label Ikon</span>
                  </label>
                  <label className="inline-flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={customInterface.showNetSpeed}
                      onChange={(e) =>
                        setCustomInterface((prev) => ({
                          ...prev,
                          showNetSpeed: e.target.checked,
                        }))
                      }
                      className="w-3.5 h-3.5 rounded border-slate-600 bg-[#07090D] accent-amber-400"
                    />
                    <span>Kecepatan Internet Status Bar</span>
                  </label>
                  <label className="inline-flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={customInterface.hideGesturePill}
                      onChange={(e) =>
                        setCustomInterface((prev) => ({
                          ...prev,
                          hideGesturePill: e.target.checked,
                        }))
                      }
                      className="w-3.5 h-3.5 rounded border-slate-600 bg-[#07090D] accent-amber-400"
                    />
                    <span>Sembunyikan Bar Gestur</span>
                  </label>
                </div>
              </div>

              {/* Direct ADB Interface Apply & Copy */}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-[11px] text-slate-400">
                  Tanpa root: kontrol Status Bar, bar gestur &amp; gaya Control Center bisa langsung diterapkan via WebUSB ADB.
                </span>
                <div className="flex flex-wrap items-center gap-2">
                  {isUsbConnected && onRunCommands && (
                    <button
                      type="button"
                      disabled={isExecuting}
                      onClick={() =>
                        onRunCommands(
                          'Terapkan Custom Interface SystemUI',
                          interfaceAdbCommands
                        )
                      }
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-[11px] font-semibold rounded-lg border border-sky-400/60 bg-sky-400/12 text-sky-300 hover:bg-sky-400/20 transition-colors disabled:opacity-45 cursor-pointer whitespace-nowrap"
                    >
                      <SlidersHorizontal className="w-3 h-3" />
                      <span>Terapkan Interface ADB</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() =>
                      handleCopyText(
                        'interface-adb',
                        'Perintah ADB Custom Interface',
                        interfaceAdbCommands.map((c) => `adb shell ${c}`).join('\n')
                      )
                    }
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-[11px] font-medium rounded-lg border border-slate-700 bg-[#0B0E15] text-slate-200 hover:border-amber-400/70 transition-colors cursor-pointer whitespace-nowrap"
                  >
                    {copiedKey === 'interface-adb' ? (
                      <>
                        <Check className="w-3 h-3 text-emerald-400" />
                        <span>Tersalin</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3 h-3" />
                        <span>Salin ADB Interface</span>
                      </>
                    )}
                  </button>
                </div>
              </div>
            </div>

            {/* Export & USB Apply Actions */}
            <div className="flex flex-wrap items-center gap-2 pt-1">
              {isUsbConnected && (
                <>
                  <button
                    type="button"
                    disabled={isExecuting}
                    onClick={handleApplyFullBundleViaUsb}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg bg-amber-400 text-slate-950 hover:bg-amber-300 transition-colors disabled:opacity-45 cursor-pointer whitespace-nowrap"
                  >
                    <Zap className="w-3.5 h-3.5" />
                    <span>Terapkan Monet + Wallpaper via USB</span>
                  </button>
                  <button
                    type="button"
                    disabled={isExecuting}
                    onClick={handlePushWallpaperViaUsb}
                    className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg border border-amber-400/50 bg-amber-400/10 text-amber-300 hover:bg-amber-400/20 transition-colors disabled:opacity-45 cursor-pointer whitespace-nowrap"
                  >
                    <Smartphone className="w-3.5 h-3.5" />
                    <span>Pasang Wallpaper Saja</span>
                  </button>
                </>
              )}

              <button
                type="button"
                onClick={handleDownloadWallpaperPng}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg bg-slate-100 text-slate-950 hover:bg-white transition-colors cursor-pointer whitespace-nowrap"
              >
                <ImageIcon className="w-3.5 h-3.5" />
                <span>Unduh Wallpaper PNG</span>
              </button>

              <button
                type="button"
                onClick={() => handleBuildMtz('download')}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg border border-slate-700 bg-[#0B0E15] text-slate-200 hover:border-amber-400/70 transition-colors cursor-pointer whitespace-nowrap"
              >
                <Package className="w-3.5 h-3.5 text-amber-400" />
                <span>
                  Unduh Paket (.MTZ{uploadedIconList.length > 0 ? ` + ${uploadedIconList.length} Ikon` : ''})
                </span>
              </button>

              {isUsbConnected && (
                <button
                  type="button"
                  disabled={isExecuting}
                  onClick={() => handleBuildMtz('push')}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-slate-700 bg-[#0B0E15] text-slate-200 hover:border-emerald-400/70 transition-colors disabled:opacity-45 cursor-pointer whitespace-nowrap"
                >
                  <Upload className="w-3.5 h-3.5 text-emerald-400" />
                  <span>Kirim .MTZ ke HP</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => setShowXmlInspector((v) => !v)}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-slate-800 bg-[#07090D] text-slate-300 hover:border-slate-600 transition-colors cursor-pointer whitespace-nowrap"
              >
                <Code2 className="w-3.5 h-3.5 text-sky-400" />
                <span>{showXmlInspector ? 'Tutup Inspeksi XML' : 'Inspeksi Isi .MTZ'}</span>
              </button>
            </div>

            {showXmlInspector && (
              <div className="rounded-xl border border-slate-800 bg-[#07090D] p-3.5 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap gap-1.5 text-[11px] font-mono">
                    {(
                      [
                        { id: 'framework', label: 'framework-res/theme_values.xml' },
                        { id: 'systemui', label: 'com.android.systemui/theme_values.xml' },
                        { id: 'launcher', label: 'com.miui.home/theme_values.xml' },
                        { id: 'lockscreen', label: 'lockscreen/theme_values.xml' },
                        { id: 'icons', label: `icons/transform_config.xml (${uploadedIconList.length})` },
                        { id: 'description', label: 'description.xml' },
                      ] as const
                    ).map((t) => (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => setXmlTab(t.id)}
                        className={`px-2 py-1 rounded border transition-colors cursor-pointer ${
                          xmlTab === t.id
                            ? 'border-sky-400/60 bg-sky-400/10 text-sky-300'
                            : 'border-slate-800 bg-[#0B0E15] text-slate-400 hover:text-slate-200'
                        }`}
                      >
                        {t.label}
                      </button>
                    ))}
                  </div>
                </div>
                <pre className="p-3 rounded-lg bg-[#05070B] border border-slate-800/80 text-[11px] font-mono text-amber-200 overflow-x-auto max-h-48">
                  {xmlTab === 'framework'
                    ? xmlPreviews.frameworkValuesXml
                    : xmlTab === 'systemui'
                    ? xmlPreviews.systemUiValuesXml
                    : xmlTab === 'launcher'
                    ? xmlPreviews.launcherValuesXml
                    : xmlTab === 'lockscreen'
                    ? xmlPreviews.lockscreenValuesXml
                    : xmlTab === 'icons'
                    ? `${xmlPreviews.iconsTransformXml}${
                        uploadedIconList.length > 0
                          ? `\n<!-- Aset PNG Ikon Menu (192x192): -->\n${uploadedIconList
                              .map((ic) => `icons/res/drawable-xxhdpi/${ic.packageFile}`)
                              .join('\n')}`
                          : '\n<!-- Belum ada ikon menu kustom diunggah -->'
                      }`
                    : xmlPreviews.descriptionXml}
                </pre>
              </div>
            )}

            <p className="text-[11px] text-slate-400 leading-relaxed">
              Info .MTZ: Impor file .mtz pihak ketiga di MIUI Themes resmi memerlukan akun Xiaomi Theme Designer atau ROM Xiaomi.eu/mod (termasuk ikon menu kustom di folder <code className="font-mono text-slate-300">icons/</code>). Untuk MIUI/HyperOS standar bawaan pabrik, tombol <strong className="text-slate-200">Terapkan Monet + Wallpaper via USB</strong> akan langsung memasang gambar wallpaper dan warna aksen tanpa root.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};
