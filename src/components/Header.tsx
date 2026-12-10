import React from 'react';
import { Usb, Unplug, Lock } from 'lucide-react';
import { motion } from 'motion/react';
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

const NAV_ITEMS: Array<{ id: ActiveTab; label: string }> = [
  { id: 'packages', label: 'Daftar Paket' },
  { id: 'backup', label: 'Backup & Restore' },
  { id: 'ads', label: 'Hapus Iklan' },
  { id: 'performance', label: 'Optimasi' },
  { id: 'security', label: 'Keamanan' },
  { id: 'changelog', label: 'Log Update' },
  { id: 'guide', label: 'Panduan ADB' },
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
  return (
    <header className="sticky top-0 z-30 bg-[#0B0E15]/90 backdrop-blur-md border-b border-slate-800/90">
      <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4 lg:gap-6">
        <button
          type="button"
          onClick={() => onSelectTab('packages')}
          className="text-lg font-display font-bold tracking-tight text-slate-50 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 rounded-md"
        >
          <span className="text-amber-400">POCO</span> M4 Pro Debloater
        </button>

        <nav
          aria-label="Navigasi utama"
          className="hidden lg:flex items-center gap-5"
        >
          {NAV_ITEMS.map((item) => {
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectTab(item.id)}
                className={`relative py-2 text-sm font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 ${
                  isActive
                    ? 'text-slate-50'
                    : 'text-slate-400 hover:text-slate-100'
                }`}
              >
                {item.label}
                {isActive && (
                  <motion.span
                    layoutId="header-active-underline"
                    transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
                    className="absolute left-0 right-0 -bottom-[1px] h-0.5 bg-amber-400 rounded-full"
                  />
                )}
              </button>
            );
          })}
        </nav>

        <div className="flex items-center gap-2 shrink-0">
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

      <div className="lg:hidden border-t border-slate-800/80 px-4 flex items-center gap-4 overflow-x-auto">
        {NAV_ITEMS.map((item) => {
          const isActive = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelectTab(item.id)}
              className={`py-2.5 text-xs font-medium whitespace-nowrap shrink-0 border-b-2 transition-colors ${
                isActive
                  ? 'text-amber-400 border-amber-400'
                  : 'text-slate-400 border-transparent'
              }`}
            >
              {item.label}
            </button>
          );
        })}
      </div>
    </header>
  );
};
