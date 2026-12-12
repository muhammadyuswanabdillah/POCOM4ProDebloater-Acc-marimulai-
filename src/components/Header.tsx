import React, { useEffect, useRef, useState } from 'react';
import { ChevronDown, Lock, Unplug, Usb } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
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
}

const PRIMARY_NAV_ITEMS: Array<{ id: ActiveTab; label: string }> = [
  { id: 'packages', label: 'Daftar Paket' },
  { id: 'backup', label: 'Backup & Restore' },
  { id: 'ads', label: 'Hapus Iklan' },
  { id: 'performance', label: 'Optimasi' },
];

const MORE_NAV_ITEMS: Array<{ id: ActiveTab; label: string; description: string }> = [
  {
    id: 'security',
    label: 'Keamanan & PIN',
    description: 'Kunci layar lokal & proteksi perintah terminal',
  },
  {
    id: 'guide',
    label: 'Panduan ADB',
    description: 'Langkah aktifkan USB Debugging di POCO M4 Pro',
  },
  {
    id: 'changelog',
    label: 'Log Update',
    description: 'Riwayat pembaruan fitur aplikasi',
  },
];

const ALL_NAV_ITEMS: Array<{ id: ActiveTab; label: string }> = [
  ...PRIMARY_NAV_ITEMS,
  { id: 'security', label: 'Keamanan' },
  { id: 'guide', label: 'Panduan ADB' },
  { id: 'changelog', label: 'Log Update' },
];

export const Header: React.FC<HeaderProps> = ({
  activeTab,
  onSelectTab,
  isUsbConnected,
  isConnecting,
  onToggleUsb,
  isPinEnabled,
  onLockApp,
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
    <header className="sticky top-0 z-30 bg-[#0B0E15]/95 backdrop-blur-md border-b border-slate-800/90">
      <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 h-14 lg:h-16 flex items-center justify-between gap-4 lg:gap-8">
        {/* Zone 1: Single-line Brand Wordmark */}
        <button
          type="button"
          onClick={() => handleSelectNav('packages')}
          className="text-base sm:text-[17px] font-display font-bold tracking-normal text-slate-50 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 rounded-md"
        >
          <span className="text-amber-400">POCO</span> M4 Pro Debloater
        </button>

        {/* Zone 2: Clean 5-Slot Navigation with Flush Active Indicator */}
        <nav
          aria-label="Navigasi utama"
          className="hidden lg:flex items-center h-full gap-7"
        >
          {PRIMARY_NAV_ITEMS.map((item) => {
            const isActive = activeTab === item.id;
            return (
              <motion.button
                key={item.id}
                type="button"
                whileTap={{ scale: 0.97 }}
                onClick={() => handleSelectNav(item.id)}
                className={`relative h-full inline-flex items-center text-sm font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 ${
                  isActive
                    ? 'text-slate-50'
                    : 'text-slate-400 hover:text-slate-100'
                }`}
              >
                <span>{item.label}</span>
                {isActive && (
                  <motion.span
                    layoutId="header-active-underline"
                    transition={{
                      type: 'spring',
                      stiffness: 520,
                      damping: 38,
                      mass: 0.7,
                    }}
                    className="absolute left-0 right-0 bottom-0 h-[2px] bg-amber-400"
                  />
                )}
              </motion.button>
            );
          })}

          <div ref={moreMenuRef} className="relative h-full flex items-center">
            <motion.button
              type="button"
              whileTap={{ scale: 0.97 }}
              aria-expanded={isMoreOpen}
              aria-haspopup="menu"
              onClick={() => setIsMoreOpen((prev) => !prev)}
              className={`relative h-full inline-flex items-center gap-1.5 text-sm font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 ${
                isMoreActive || isMoreOpen
                  ? 'text-slate-50'
                  : 'text-slate-400 hover:text-slate-100'
              }`}
            >
              <span>{activeMoreItem ? activeMoreItem.label : 'Lainnya'}</span>
              <ChevronDown
                className={`w-3.5 h-3.5 transition-transform duration-150 ${
                  isMoreOpen ? 'rotate-180 text-amber-400' : ''
                }`}
              />
              {isMoreActive && (
                <motion.span
                  layoutId="header-active-underline"
                  transition={{
                    type: 'spring',
                    stiffness: 520,
                    damping: 38,
                    mass: 0.7,
                  }}
                  className="absolute left-0 right-0 bottom-0 h-[2px] bg-amber-400"
                />
              )}
            </motion.button>

            <AnimatePresence>
              {isMoreOpen && (
                <motion.div
                  role="menu"
                  initial={{ opacity: 0, y: -6, scale: 0.97 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: -4, scale: 0.98 }}
                  transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
                  className="absolute right-0 top-[calc(100%+6px)] w-64 rounded-xl border border-slate-800 bg-[#0D1018] shadow-2xl p-1.5 space-y-0.5 z-50 origin-top-right"
                >
                  {MORE_NAV_ITEMS.map((item) => {
                    const isActive = activeTab === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        role="menuitem"
                        onClick={() => handleSelectNav(item.id)}
                        className={`w-full text-left px-3 py-2.5 rounded-lg transition-colors cursor-pointer ${
                          isActive
                            ? 'bg-amber-400/12 text-amber-300'
                            : 'text-slate-200 hover:bg-slate-800/70'
                        }`}
                      >
                        <div className="text-xs font-semibold">{item.label}</div>
                        <div className="text-[11px] text-slate-400 mt-0.5 leading-snug">
                          {item.description}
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
        <div className="flex items-center gap-2.5 shrink-0">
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
      <div className="lg:hidden border-t border-slate-800/80 px-4 flex items-center gap-5 overflow-x-auto">
        {ALL_NAV_ITEMS.map((item) => {
          const isActive = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => handleSelectNav(item.id)}
              className={`relative py-2.5 text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                isActive
                  ? 'text-amber-400'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <span>{item.label}</span>
              {isActive && (
                <motion.span
                  layoutId="mobile-active-underline"
                  transition={{
                    type: 'spring',
                    stiffness: 520,
                    damping: 38,
                    mass: 0.7,
                  }}
                  className="absolute left-0 right-0 bottom-0 h-[2px] bg-amber-400"
                />
              )}
            </button>
          );
        })}
      </div>
    </header>
  );
};
