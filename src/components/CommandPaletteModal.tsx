import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, MotionConfig, motion } from 'motion/react';
import {
  ArchiveRestore,
  BatteryCharging,
  BookOpen,
  FileText,
  Flame,
  Gamepad2,
  History,
  LayoutGrid,
  Package,
  Search,
  ShieldBan,
  ShieldCheck,
  SlidersHorizontal,
  Usb,
  X,
} from 'lucide-react';
import {
  ALL_CURATED_PACKAGES,
  COMMON_BACKGROUND_TARGETS,
  DeviceModel,
  doesPackageMatchModel,
} from '../data/pocoPackages';
import { ActiveTab } from './Header';
import { OPTIM_SUBTAB_GROUPS, OptimSubTab } from './PerformanceTweaks';

interface CommandPaletteModalProps {
  isOpen: boolean;
  onClose: () => void;
  model: DeviceModel;
  isUsbConnected: boolean;
  onSelectTab: (tab: ActiveTab) => void;
  onNavigateOptimSubTab: (subTab: OptimSubTab) => void;
  onToggleUsb: () => void;
  onApplyQuickMode: (mode: 'gaming' | 'daily_eco') => void;
  onOpenAuditReport: () => void;
  onJumpToPackage: (pkgId: string) => void;
}

interface PaletteEntry {
  id: string;
  category: 'Menu Utama' | 'Alat Optimasi' | 'Aksi Cepat' | 'Paket Aplikasi';
  title: string;
  subtitle: string;
  keywords: string;
  Icon: React.ComponentType<{ className?: string }>;
  run: () => void;
}

export const CommandPaletteModal: React.FC<CommandPaletteModalProps> = ({
  isOpen,
  onClose,
  model,
  isUsbConnected,
  onSelectTab,
  onNavigateOptimSubTab,
  onToggleUsb,
  onApplyQuickMode,
  onOpenAuditReport,
  onJumpToPackage,
}) => {
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setQuery('');
    setActiveIndex(0);
    const timer = window.setTimeout(() => {
      inputRef.current?.focus();
    }, 40);
    return () => window.clearTimeout(timer);
  }, [isOpen]);

  const entries = useMemo<PaletteEntry[]>(() => {
    const baseEntries: PaletteEntry[] = [
      // Quick Actions
      {
        id: 'act-quick-gaming',
        category: 'Aksi Cepat',
        title: 'Aktifkan Mode Gaming Penuh (1-Klik)',
        subtitle:
          'Naikkan refresh rate, animasi 0.5x, batasi background & siapkan alert suhu 43°C',
        keywords: 'gaming fps overdrive mode cepat boost game',
        Icon: Gamepad2,
        run: () => onApplyQuickMode('gaming'),
      },
      {
        id: 'act-quick-eco',
        category: 'Aksi Cepat',
        title: 'Aktifkan Mode Hemat Baterai Harian (1-Klik)',
        subtitle:
          'Pulihkan mode standar 60Hz, standby bucket hemat daya & bersihkan cache',
        keywords: 'hemat baterai harian eco battery saver daily mode cepat',
        Icon: BatteryCharging,
        run: () => onApplyQuickMode('daily_eco'),
      },
      {
        id: 'act-audit-report',
        category: 'Aksi Cepat',
        title: 'Buat Laporan Audit HP & Keamanan (.HTML / PDF)',
        subtitle:
          'Ekspor ringkasan baterai mAh, suhu 43°C, risiko spyware & paket terdebloat',
        keywords: 'laporan pdf html audit export cetak report keamanan',
        Icon: FileText,
        run: () => onOpenAuditReport(),
      },
      {
        id: 'act-usb-toggle',
        category: 'Aksi Cepat',
        title: isUsbConnected ? 'Putuskan Koneksi USB ADB' : 'Hubungkan HP via USB ADB',
        subtitle: isUsbConnected
          ? 'Akhiri sesi WebUSB ADB dengan aman'
          : 'Mulai koneksi WebUSB langsung dari browser',
        keywords: 'usb adb connect disconnect kabel hp',
        Icon: Usb,
        run: () => onToggleUsb(),
      },
      // Main Tabs
      {
        id: 'tab-packages',
        category: 'Menu Utama',
        title: 'Daftar Paket & Preset Debloat',
        subtitle: 'Pilih bloatware aman, preset gaming background, atau pulihkan paket',
        keywords: 'daftar paket debloat preset bloatware samsung oppo vivo xiaomi',
        Icon: LayoutGrid,
        run: () => onSelectTab('packages'),
      },
      {
        id: 'tab-backup',
        category: 'Menu Utama',
        title: 'Backup & Restore APK / Profil',
        subtitle: 'Cadangkan APK, transfer file, atau ekspor bundel pengaturan .JSON',
        keywords: 'backup restore apk file transfer json profil',
        Icon: ArchiveRestore,
        run: () => onSelectTab('backup'),
      },
      {
        id: 'tab-ads',
        category: 'Menu Utama',
        title: 'Hapus Iklan Sistem & Private DNS',
        subtitle: 'Pasang DNS AdGuard & matikan layanan rekomendasi/iklan OEM',
        keywords: 'iklan adguard dns blokir ads',
        Icon: ShieldBan,
        run: () => onSelectTab('ads'),
      },
      {
        id: 'tab-performance',
        category: 'Menu Utama',
        title: 'Optimasi Performa, Layar & Pemeliharaan HP',
        subtitle: 'Pusat 13 alat tweaking, spyware audit, monitor suhu & hardware test',
        keywords: 'optimasi performa layar tweak',
        Icon: SlidersHorizontal,
        run: () => onSelectTab('performance'),
      },
      {
        id: 'tab-security',
        category: 'Menu Utama',
        title: 'Keamanan & Kunci PIN Aplikasi',
        subtitle: 'Atur kunci PIN lokal dan Mode Ketat perintah terminal',
        keywords: 'keamanan pin kunci lock security',
        Icon: ShieldCheck,
        run: () => onSelectTab('security'),
      },
      {
        id: 'tab-guide',
        category: 'Menu Utama',
        title: 'Panduan USB Debugging (Semua Merek)',
        subtitle: 'Tutorial langkah demi langkah Samsung, OPPO, vivo, Infinix, Xiaomi, Pixel',
        keywords: 'panduan adb usb debugging developer options',
        Icon: BookOpen,
        run: () => onSelectTab('guide'),
      },
      {
        id: 'tab-changelog',
        category: 'Menu Utama',
        title: 'Log Update & Fitur Terbaru',
        subtitle: 'Catatan rilis dan pembaruan Android Debloater Pro',
        keywords: 'log update changelog versi baru',
        Icon: History,
        run: () => onSelectTab('changelog'),
      },
    ];

    // 13 Optimization sub-tabs
    OPTIM_SUBTAB_GROUPS.forEach((group) => {
      group.items.forEach((item) => {
        baseEntries.push({
          id: `subtab-${item.id}`,
          category: 'Alat Optimasi',
          title: item.label,
          subtitle: `Optimasi → ${group.title}`,
          keywords: `${item.label} ${group.title} ${item.id} 43c thermal baterai mah fps spyware logcat`,
          Icon: item.id === 'monitor' ? Flame : item.Icon,
          run: () => onNavigateOptimSubTab(item.id),
        });
      });
    });

    const trimmed = query.trim().toLowerCase();
    if (trimmed.length >= 2) {
      const seenPkg = new Set<string>();
      const pkgCandidates = [
        ...ALL_CURATED_PACKAGES.filter((p) => doesPackageMatchModel(p, model)),
        ...COMMON_BACKGROUND_TARGETS.map((p) => ({
          id: p.id,
          name: p.name,
          category: 'Background / Wakelock',
          safety: 'safe' as const,
        })),
      ];
      let added = 0;
      for (const pkg of pkgCandidates) {
        if (seenPkg.has(pkg.id)) continue;
        const hay = `${pkg.name} ${pkg.id} ${pkg.category}`.toLowerCase();
        if (hay.includes(trimmed)) {
          seenPkg.add(pkg.id);
          baseEntries.push({
            id: `pkg-${pkg.id}`,
            category: 'Paket Aplikasi',
            title: pkg.name,
            subtitle: `${pkg.id} · ${pkg.category}`,
            keywords: hay,
            Icon: Package,
            run: () => onJumpToPackage(pkg.id),
          });
          added += 1;
          if (added >= 8) break;
        }
      }
    }

    return baseEntries;
  }, [
    model,
    isUsbConnected,
    query,
    onApplyQuickMode,
    onOpenAuditReport,
    onToggleUsb,
    onSelectTab,
    onNavigateOptimSubTab,
    onJumpToPackage,
  ]);

  const filteredEntries = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return entries.slice(0, 12);
    const tokens = q.split(/\s+/).filter(Boolean);
    return entries
      .filter((entry) => {
        const hay = `${entry.title} ${entry.subtitle} ${entry.category} ${entry.keywords}`.toLowerCase();
        return tokens.every((tok) => hay.includes(tok));
      })
      .slice(0, 16);
  }, [entries, query]);

  useEffect(() => {
    setActiveIndex(0);
  }, [filteredEntries.length, query]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        setActiveIndex((prev) =>
          filteredEntries.length === 0 ? 0 : (prev + 1) % filteredEntries.length
        );
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setActiveIndex((prev) =>
          filteredEntries.length === 0
            ? 0
            : (prev - 1 + filteredEntries.length) % filteredEntries.length
        );
      } else if (e.key === 'Enter' && filteredEntries[activeIndex]) {
        e.preventDefault();
        filteredEntries[activeIndex].run();
        onClose();
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [isOpen, filteredEntries, activeIndex, onClose]);

  return (
    <MotionConfig reducedMotion="user">
      <AnimatePresence>
        {isOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.14 }}
            onClick={onClose}
            className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-start justify-center pt-[10vh] px-4"
          >
            <motion.div
              role="dialog"
              aria-modal="true"
              aria-label="Pencarian cepat fitur dan paket"
              initial={{ opacity: 0, y: -10, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -8, scale: 0.98 }}
              transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-2xl rounded-2xl border border-slate-700/90 bg-[#0D1018] shadow-2xl overflow-hidden"
            >
              <div className="flex items-center gap-3 px-4 py-3.5 border-b border-slate-800">
                <Search className="w-4 h-4 text-amber-400 shrink-0" />
                <input
                  ref={inputRef}
                  type="text"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Cari fitur, sub-tab optimasi, aksi cepat, atau nama paket..."
                  className="flex-1 bg-transparent text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none"
                />
                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Tutup pencarian cepat"
                  className="p-1 rounded-md text-slate-400 hover:text-slate-100 hover:bg-slate-800 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="max-h-[58vh] overflow-y-auto p-2 space-y-1">
                {filteredEntries.length === 0 ? (
                  <div className="py-10 text-center text-xs text-slate-400">
                    Tidak ada hasil untuk &ldquo;{query}&rdquo;. Coba kata kunci seperti{' '}
                    <span className="text-slate-200">gaming</span>,{' '}
                    <span className="text-slate-200">baterai</span>,{' '}
                    <span className="text-slate-200">spyware</span>, atau{' '}
                    <span className="text-slate-200">laporan</span>.
                  </div>
                ) : (
                  filteredEntries.map((item, idx) => {
                    const selected = idx === activeIndex;
                    const Icon = item.Icon;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onMouseEnter={() => setActiveIndex(idx)}
                        onClick={() => {
                          item.run();
                          onClose();
                        }}
                        className={`w-full text-left px-3 py-2.5 rounded-xl flex items-center justify-between gap-3 transition-colors cursor-pointer ${
                          selected
                            ? 'bg-amber-400/15 text-slate-50 border border-amber-400/40'
                            : 'text-slate-200 hover:bg-slate-800/50 border border-transparent'
                        }`}
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <div
                            className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${
                              selected
                                ? 'bg-amber-400 text-slate-950'
                                : 'bg-[#0B0E15] border border-slate-800 text-amber-400'
                            }`}
                          >
                            <Icon className="w-4 h-4" />
                          </div>
                          <div className="min-w-0">
                            <div className="text-xs font-semibold truncate">
                              {item.title}
                            </div>
                            <div className="text-[11px] text-slate-400 truncate mt-0.5">
                              {item.subtitle}
                            </div>
                          </div>
                        </div>
                        <span className="text-[10px] font-mono text-slate-400 whitespace-nowrap shrink-0">
                          {item.category}
                        </span>
                      </button>
                    );
                  })
                )}
              </div>

              <div className="px-4 py-2.5 border-t border-slate-800 bg-[#0B0E15] flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-400">
                <span>Gunakan ↑ ↓ untuk memilih, Enter untuk membuka</span>
                <span className="font-mono text-slate-500">ESC untuk tutup</span>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </MotionConfig>
  );
};
