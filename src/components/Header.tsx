import React, { useEffect, useRef, useState } from 'react';
import {
  ArchiveRestore,
  BookOpen,
  ChevronDown,
  History,
  LayoutGrid,
  Lock,
  MoreHorizontal,
  Search,
  ShieldBan,
  ShieldCheck,
  SlidersHorizontal,
  Unplug,
  Usb,
} from 'lucide-react';
import { AnimatePresence, MotionConfig, motion } from 'motion/react';
import { PWAInstallButton } from './PWAInstallButton';

export type ActiveTab =
  | 'packages'
  | 'backup'
  | 'ads'
  | 'performance'
  | 'security'
  | 'changelog'
  | 'guide';

interface HeaderProps {
  activeTab: ActiveTab;
  onSelectTab: (tab: ActiveTab) => void;
  isUsbConnected: boolean;
  isConnecting: boolean;
  onToggleUsb: () => void;
  isPinEnabled?: boolean;
  onLockApp?: () => void;
  onOpenCommandPalette?: () => void;
}

type NavIconComponent = React.ComponentType<{
  className?: string;
  strokeWidth?: number;
}>;

const PRIMARY_NAV_ITEMS: Array<{
  id: ActiveTab;
  label: string;
  compactLabel?: string;
  Icon: NavIconComponent;
}> = [
  { id: 'packages', label: 'Daftar Paket', Icon: LayoutGrid },
  {
    id: 'backup',
    label: 'Backup & Restore',
    compactLabel: 'Backup',
    Icon: ArchiveRestore,
  },
  { id: 'ads', label: 'Hapus Iklan', Icon: ShieldBan },
  { id: 'performance', label: 'Optimasi', Icon: SlidersHorizontal },
];

const MORE_NAV_ITEMS: Array<{
  id: ActiveTab;
  label: string;
  description: string;
  Icon: NavIconComponent;
}> = [
  {
    id: 'security',
    label: 'Keamanan & PIN',
    description: 'Kunci layar lokal & proteksi perintah terminal',
    Icon: ShieldCheck,
  },
  {
    id: 'guide',
    label: 'Panduan ADB',
    description: 'Langkah aktifkan USB Debugging di semua merek HP Android',
    Icon: BookOpen,
  },
  {
    id: 'changelog',
    label: 'Log Update',
    description: 'Riwayat pembaruan fitur aplikasi',
    Icon: History,
  },
];

const ALL_NAV_ITEMS: Array<{
  id: ActiveTab;
  label: string;
  Icon: NavIconComponent;
}> = [
  { id: 'packages', label: 'Daftar Paket', Icon: LayoutGrid },
  { id: 'backup', label: 'Backup', Icon: ArchiveRestore },
  { id: 'ads', label: 'Hapus Iklan', Icon: ShieldBan },
  { id: 'performance', label: 'Optimasi', Icon: SlidersHorizontal },
  { id: 'security', label: 'Keamanan', Icon: ShieldCheck },
  { id: 'guide', label: 'Panduan ADB', Icon: BookOpen },
  { id: 'changelog', label: 'Log Update', Icon: History },
];

const NAV_SPRING = {
  type: 'spring' as const,
  stiffness: 500,
  damping: 36,
  mass: 0.72,
};

export const Header: React.FC<HeaderProps> = ({
  activeTab,
  onSelectTab,
  isUsbConnected,
  isConnecting,
  onToggleUsb,
  isPinEnabled,
  onLockApp,
  onOpenCommandPalette,
}) => {
  const [isMoreOpen, setIsMoreOpen] = useState(false);
  const moreMenuRef = useRef<HTMLDivElement | null>(null);

  const activeMoreItem = MORE_NAV_ITEMS.find((item) => item.id === activeTab);
  const isMoreActive = Boolean(activeMoreItem);

  useEffect(() => {
    if (!isMoreOpen) return;

    const handlePointerDown = (event: MouseEvent) => {
      if (
        moreMenuRef.current &&
        !moreMenuRef.current.contains(event.target as Node)
      ) {
        setIsMoreOpen(false);
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setIsMoreOpen(false);
      }
    };

    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isMoreOpen]);

  const handleSelectNav = (tab: ActiveTab) => {
    setIsMoreOpen(false);
    onSelectTab(tab);
  };

  return (
    <MotionConfig reducedMotion="user">
      <header className="sticky top-0 z-30 bg-[#0B0E15]/92 backdrop-blur-md border-b border-slate-800/80">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 h-14 lg:h-16 flex items-center justify-between gap-4 lg:gap-8">
          {/* Zone 1: Single-line Brand Wordmark */}
          <button
            type="button"
            onClick={() => handleSelectNav('packages')}
            className="text-base sm:text-[17px] font-display font-bold tracking-tight text-slate-50 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 rounded-md"
          >
            <span className="text-amber-400">Android</span> Debloater Pro
          </button>

          {/* Zone 2: Minimalist Segmented Navigation with Modern Icons & Framer Motion Indicator */}
          <nav
            aria-label="Navigasi utama"
            className="hidden lg:flex items-center p-1 rounded-xl bg-[#07090D]/90 border border-slate-800/80 gap-0.5"
          >
            {PRIMARY_NAV_ITEMS.map((item) => {
              const isActive = activeTab === item.id;
              const Icon = item.Icon;
              return (
                <motion.button
                  key={item.id}
                  type="button"
                  whileTap={{ scale: 0.97 }}
                  onClick={() => handleSelectNav(item.id)}
                  className={`relative px-3 xl:px-3.5 py-1.5 rounded-lg inline-flex items-center gap-2 text-xs font-medium whitespace-nowrap shrink-0 transition-colors duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 ${
                    isActive
                      ? 'text-slate-50'
                      : 'text-slate-400 hover:text-slate-100 hover:bg-slate-800/40'
                  }`}
                >
                  {isActive && (
                    <>
                      <motion.span
                        layoutId="header-active-pill"
                        transition={NAV_SPRING}
                        className="absolute inset-0 rounded-lg bg-[#151A26] border border-slate-700/85 shadow-[0_2px_12px_-3px_rgba(251,191,36,0.22)]"
                      />
                      <motion.span
                        layoutId="header-active-bar"
                        transition={NAV_SPRING}
                        className="absolute left-3 right-3 bottom-0 h-[2px] rounded-full bg-amber-400"
                      />
                    </>
                  )}
                  <motion.span
                    className="relative z-10 inline-flex items-center"
                    animate={{ scale: isActive ? 1.06 : 1 }}
                    transition={NAV_SPRING}
                  >
                    <Icon
                      strokeWidth={1.9}
                      className={`w-3.5 h-3.5 transition-colors duration-150 ${
                        isActive ? 'text-amber-400' : 'text-slate-400'
                      }`}
                    />
                  </motion.span>
                  <span className="relative z-10">
                    {item.compactLabel ? (
                      <>
                        <span>{item.compactLabel}</span>
                        <span className="hidden xl:inline"> &amp; Restore</span>
                      </>
                    ) : (
                      item.label
                    )}
                  </span>
                </motion.button>
              );
            })}

            <div ref={moreMenuRef} className="relative flex items-center">
              <motion.button
                type="button"
                whileTap={{ scale: 0.97 }}
                aria-expanded={isMoreOpen}
                aria-haspopup="menu"
                onClick={() => setIsMoreOpen((prev) => !prev)}
                className={`relative px-3 xl:px-3.5 py-1.5 rounded-lg inline-flex items-center gap-1.5 text-xs font-medium whitespace-nowrap shrink-0 transition-colors duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 ${
                  isMoreActive || isMoreOpen
                    ? 'text-slate-50'
                    : 'text-slate-400 hover:text-slate-100 hover:bg-slate-800/40'
                }`}
              >
                {isMoreActive && (
                  <>
                    <motion.span
                      layoutId="header-active-pill"
                      transition={NAV_SPRING}
                      className="absolute inset-0 rounded-lg bg-[#151A26] border border-slate-700/85 shadow-[0_2px_12px_-3px_rgba(251,191,36,0.22)]"
                    />
                    <motion.span
                      layoutId="header-active-bar"
                      transition={NAV_SPRING}
                      className="absolute left-3 right-3 bottom-0 h-[2px] rounded-full bg-amber-400"
                    />
                  </>
                )}
                {activeMoreItem ? (
                  <activeMoreItem.Icon
                    strokeWidth={1.9}
                    className="relative z-10 w-3.5 h-3.5 text-amber-400"
                  />
                ) : (
                  <MoreHorizontal
                    strokeWidth={1.9}
                    className="relative z-10 w-3.5 h-3.5 text-slate-400"
                  />
                )}
                <span className="relative z-10">
                  {activeMoreItem ? activeMoreItem.label : 'Lainnya'}
                </span>
                <ChevronDown
                  className={`relative z-10 w-3.5 h-3.5 transition-transform duration-150 ${
                    isMoreOpen ? 'rotate-180 text-amber-400' : 'text-slate-400'
                  }`}
                />
              </motion.button>

              <AnimatePresence>
                {isMoreOpen && (
                  <motion.div
                    role="menu"
                    initial={{ opacity: 0, y: -6, scale: 0.97 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: -4, scale: 0.98 }}
                    transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
                    className="absolute right-0 top-[calc(100%+8px)] w-68 rounded-xl border border-slate-800 bg-[#0D1018]/95 backdrop-blur-md shadow-2xl p-1.5 space-y-0.5 z-50 origin-top-right"
                  >
                    {MORE_NAV_ITEMS.map((item) => {
                      const isActive = activeTab === item.id;
                      const ItemIcon = item.Icon;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          role="menuitem"
                          onClick={() => handleSelectNav(item.id)}
                          className={`w-full text-left px-3 py-2.5 rounded-lg transition-colors duration-150 cursor-pointer flex items-start gap-2.5 ${
                            isActive
                              ? 'bg-amber-400/12 text-amber-300'
                              : 'text-slate-200 hover:bg-slate-800/65'
                          }`}
                        >
                          <ItemIcon
                            strokeWidth={1.85}
                            className={`w-4 h-4 shrink-0 mt-0.5 ${
                              isActive ? 'text-amber-400' : 'text-slate-400'
                            }`}
                          />
                          <div className="min-w-0 flex-1">
                            <div className="text-xs font-semibold leading-tight">
                              {item.label}
                            </div>
                            <div className="text-[11px] text-slate-400 mt-0.5 leading-snug">
                              {item.description}
                            </div>
                          </div>
                        </button>
                      );
                    })}
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </nav>

          {/* Zone 3: Primary Action & Utility Controls */}
          <div className="flex items-center gap-2 shrink-0">
            {onOpenCommandPalette && (
              <button
                type="button"
                onClick={onOpenCommandPalette}
                title="Pencarian cepat fitur, menu optimasi, atau paket (Ctrl + K)"
                className="inline-flex items-center gap-2 px-2.5 py-2 text-xs font-medium rounded-lg border border-slate-700/90 bg-[#12161F] text-slate-300 hover:text-slate-100 hover:border-amber-400/70 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Search className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                <span className="hidden xl:inline">Cari</span>
                <kbd className="hidden xl:inline-flex items-center px-1.5 py-0.5 text-[10px] font-mono rounded bg-[#07090D] border border-slate-700 text-slate-400">
                  Ctrl K
                </kbd>
              </button>
            )}

            <PWAInstallButton />

            {isPinEnabled && onLockApp && (
              <button
                type="button"
                onClick={onLockApp}
                title="Kunci layar aplikasi sekarang"
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-slate-700 bg-[#12161F] text-slate-200 hover:border-amber-400/70 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Lock className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                <span className="hidden sm:inline">Kunci</span>
              </button>
            )}

            <button
              type="button"
              onClick={onToggleUsb}
              disabled={isConnecting}
              className={`inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-offset-[#0B0E15] focus-visible:ring-amber-400 disabled:opacity-60 ${
                isUsbConnected
                  ? 'bg-emerald-500 text-slate-950 hover:bg-emerald-400'
                  : 'bg-amber-400 text-slate-950 hover:bg-amber-300'
              }`}
            >
              {isUsbConnected ? (
                <>
                  <Unplug className="w-4 h-4 shrink-0" />
                  <span>Putuskan USB</span>
                </>
              ) : (
                <>
                  <Usb className="w-4 h-4 shrink-0" />
                  <span>{isConnecting ? 'Menghubungkan...' : 'Hubungkan USB'}</span>
                </>
              )}
            </button>
          </div>
        </div>

        {/* Compact Mobile Navigation */}
        <nav
          aria-label="Navigasi seluler"
          className="lg:hidden border-t border-slate-800/80 px-3 py-1.5 flex items-center gap-1 overflow-x-auto bg-[#080B10]/90"
        >
          {ALL_NAV_ITEMS.map((item) => {
            const isActive = activeTab === item.id;
            const Icon = item.Icon;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleSelectNav(item.id)}
                className={`relative px-2.5 py-1.5 rounded-lg inline-flex items-center gap-1.5 text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  isActive
                    ? 'text-slate-50'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {isActive && (
                  <>
                    <motion.span
                      layoutId="mobile-active-pill"
                      transition={NAV_SPRING}
                      className="absolute inset-0 rounded-lg bg-[#151A26] border border-slate-700/80"
                    />
                    <motion.span
                      layoutId="mobile-active-bar"
                      transition={NAV_SPRING}
                      className="absolute left-2.5 right-2.5 bottom-0 h-[2px] rounded-full bg-amber-400"
                    />
                  </>
                )}
                <Icon
                  strokeWidth={1.9}
                  className={`relative z-10 w-3.5 h-3.5 shrink-0 ${
                    isActive ? 'text-amber-400' : 'text-slate-400'
                  }`}
                />
                <span className="relative z-10">{item.label}</span>
              </button>
            );
          })}
        </nav>
      </header>
    </MotionConfig>
  );
};
