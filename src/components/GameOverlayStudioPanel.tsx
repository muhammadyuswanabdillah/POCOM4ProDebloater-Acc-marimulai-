import React, { useMemo, useState } from 'react';
import {
  Check,
  Copy,
  Download,
  Gamepad2,
  Gauge,
  Layers,
  Play,
  RefreshCw,
  RotateCcw,
  Trash2,
  Usb,
} from 'lucide-react';
import { DeviceModel, POPULAR_POCO_GAMES } from '../data/pocoPackages';
import { isValidPackageId } from '../utils/security';
import { downloadTextFile } from '../utils/scriptGenerator';
import { GameOverlayStateEntry } from '../utils/webAdb';
import { useProcessNotification } from './ProcessNotificationContext';

interface GameOverlayStudioPanelProps {
  model: DeviceModel;
  isUsbConnected: boolean;
  isExecuting: boolean;
  userPackages: Set<string> | null;
  overlayStates: GameOverlayStateEntry[] | null;
  onConnectUsb: () => void;
  onScanGameOverlays: () => Promise<void> | void;
  onRunCommands: (title: string, commands: string[]) => Promise<void> | void;
}

const DOWNSCALE_OPTIONS = [
  { value: '1.0', label: '1.00x (1080p Native Tajam)', gpuLoad: '100% GPU' },
  { value: '0.85', label: '0.85x (Seimbang Tajam)', gpuLoad: '72% GPU' },
  { value: '0.75', label: '0.75x (Rekomendasi Rank)', gpuLoad: '56% GPU' },
  { value: '0.65', label: '0.65x (FPS Ekstra Dingin)', gpuLoad: '42% GPU' },
];

const FPS_CAP_OPTIONS = [
  { value: '90', label: '90 FPS (Maksimal Layar)' },
  { value: '60', label: '60 FPS (Stabil & Hemat Panas)' },
  { value: '45', label: '45 FPS (RPG Panjang)' },
  { value: '30', label: '30 FPS (Hemat Daya Maks)' },
];

export const GameOverlayStudioPanel: React.FC<GameOverlayStudioPanelProps> = ({
  model,
  isUsbConnected,
  isExecuting,
  userPackages,
  overlayStates,
  onConnectUsb,
  onScanGameOverlays,
  onRunCommands,
}) => {
  const { confirmAction, notifyQuickProcess } = useProcessNotification();

  const [selectedGamePkg, setSelectedGamePkg] = useState('com.mobile.legends');
  const [gameMode, setGameMode] = useState<'performance' | 'battery' | 'standard'>('performance');
  const [downscaleFactor, setDownscaleFactor] = useState('0.75');
  const [fpsCap, setFpsCap] = useState('90');
  const [loadingBoost, setLoadingBoost] = useState(true);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const cleanPkg = selectedGamePkg.trim();
  const isPkgValid = isValidPackageId(cleanPkg);

  const gameOptions = useMemo(() => {
    const base = POPULAR_POCO_GAMES.map((g) => ({
      id: g.id,
      name: `${g.name} (${g.genre})`,
      installed: userPackages ? userPackages.has(g.id) : false,
    }));
    if (userPackages) {
      userPackages.forEach((id) => {
        if (
          !base.some((b) => b.id === id) &&
          /(game|legends|tencent|garena|hoyoverse|mihoyo|supercell|roblox|minecraft|pubg|ea\.|gameloft)/i.test(
            id
          )
        ) {
          base.push({ id, name: id, installed: true });
        }
      });
    }
    return base;
  }, [userPackages]);

  const commands = useMemo(() => {
    if (!isPkgValid) return [];
    if (gameMode === 'standard') {
      return [
        `cmd device_config delete game_overlay ${cleanPkg}`,
        `cmd game mode standard ${cleanPkg} 2>/dev/null || true`,
      ];
    }

    const modeNum = gameMode === 'performance' ? 2 : 3;
    const loadingPart = loadingBoost ? ',useAngle=true' : '';
    const spec = `mode=${modeNum},downscaleFactor=${downscaleFactor},fps=${fpsCap}${loadingPart}`;

    return [
      `cmd device_config put game_overlay ${cleanPkg} "${spec}"`,
      `cmd game mode ${gameMode} ${cleanPkg} 2>/dev/null || true`,
      `cmd game set --mode ${gameMode} --fps ${fpsCap} --downscale ${downscaleFactor} ${cleanPkg} 2>/dev/null || true`,
    ];
  }, [isPkgValid, cleanPkg, gameMode, downscaleFactor, fpsCap, loadingBoost]);

  const handleApplyOverlay = async () => {
    if (!isUsbConnected || commands.length === 0) return;
    const confirmed = await confirmAction({
      title:
        gameMode === 'standard'
          ? `Reset Profil GPU & FPS untuk ${cleanPkg}?`
          : `Terapkan Downscale ${downscaleFactor}x & ${fpsCap} FPS untuk ${cleanPkg}?`,
      message:
        'Pengaturan game_overlay hanya berlaku saat game target dijalankan—Homescreen dan aplikasi harian Anda tetap tajam di resolusi native FHD+.',
      details: commands.join('\n'),
      confirmLabel:
        gameMode === 'standard' ? 'Reset Game' : 'Terapkan ke Game',
    });
    if (!confirmed) return;

    await onRunCommands(
      gameMode === 'standard'
        ? `Reset Game Overlay (${cleanPkg})`
        : `Per-Game ${downscaleFactor}x · ${fpsCap} FPS (${cleanPkg})`,
      commands
    );
    await onScanGameOverlays();
  };

  const handleCopyCommands = async () => {
    if (commands.length === 0) return;
    const text = commands.map((c) => `adb shell ${c}`).join('\n');
    const confirmed = await confirmAction({
      title: 'Salin Perintah Per-Game Overlay?',
      message: 'Baris perintah ADB akan disalin ke clipboard komputer Anda.',
      details: text,
      confirmLabel: 'Salin Perintah',
    });
    if (!confirmed) return;
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey('game-overlay');
      setTimeout(() => setCopiedKey(null), 1800);
      notifyQuickProcess(
        'Salin Perintah Game Overlay',
        'Menyiapkan perintah ADB per-game...',
        'Menyalin ke clipboard...',
        'Perintah Per-Game Overlay berhasil disalin.'
      );
    } catch {
      // Ignore clipboard failure
    }
  };

  const handleDownloadScript = async (os: 'bat' | 'sh') => {
    if (commands.length === 0) return;
    const filename = `poco-m4-pro-${model}-game-overlay.${os}`;
    const confirmed = await confirmAction({
      title: `Unduh Skrip Per-Game Overlay (.${os.toUpperCase()})?`,
      message: `Skrip ADB untuk ${cleanPkg} akan diunduh ke komputer Anda.`,
      details: `File: ${filename}`,
      confirmLabel: 'Unduh Skrip',
    });
    if (!confirmed) return;

    const body = commands.map((c) => `adb shell ${c}`).join('\n');
    const content =
      os === 'bat'
        ? `@echo off\necho === Per-Game GPU Downscale & FPS Cap (${cleanPkg}) ===\n${body}\npause\n`
        : `#!/usr/bin/env bash\nset -e\necho "=== Per-Game GPU Downscale & FPS Cap (${cleanPkg}) ==="\n${body}\n`;
    downloadTextFile(filename, content);
  };

  return (
    <div className="border border-slate-800 bg-[#0D1018] rounded-xl p-5 space-y-4">
      <div className="flex flex-col lg:flex-row lg:items-start lg:justify-between gap-3 pb-4 border-b border-slate-800/80">
        <div>
          <div className="flex flex-wrap items-center gap-x-2 text-xs text-slate-400">
            <span className="font-medium text-amber-400">
              Android 12+ Game Overlay API
            </span>
            <span aria-hidden="true">·</span>
            <span>Homescreen Tetap 1080p FHD+</span>
          </div>
          <h2 className="text-base sm:text-lg font-semibold text-slate-100 flex items-center gap-2 mt-1">
            <Layers className="w-4 h-4 text-amber-400 shrink-0" />
            <span>
              Per-Game GPU Downscale &amp; FPS Cap Studio (Tanpa Ubah Layar Utama)
            </span>
          </h2>
          <p className="text-xs text-slate-400 mt-1 max-w-3xl leading-relaxed">
            Berbeda dengan <code className="font-mono text-slate-300">wm size</code> yang mengecilkan seluruh tampilan HP, fitur{' '}
            <code className="font-mono text-amber-300">game_overlay</code> hanya menurunkan skala render GPU dan mengunci batas FPS untuk satu game tertentu saja—sehingga UI Homescreen dan teks tetap tajam.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {isUsbConnected ? (
            <button
              type="button"
              disabled={isExecuting}
              onClick={() => void onScanGameOverlays()}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-slate-700 bg-[#0B0E15] text-slate-200 hover:border-amber-400/70 transition-colors disabled:opacity-45 cursor-pointer whitespace-nowrap"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Cek Profil Game Aktif</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={onConnectUsb}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg bg-amber-400 text-slate-950 hover:bg-amber-300 transition-colors cursor-pointer whitespace-nowrap"
            >
              <Usb className="w-3.5 h-3.5" />
              <span>Hubungkan USB</span>
            </button>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Left: Target Game + Downscale + FPS */}
        <div className="lg:col-span-7 space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-slate-300 block">
                Pilih Game Terpasang / Populer
              </label>
              <select
                value={
                  gameOptions.some((g) => g.id === selectedGamePkg)
                    ? selectedGamePkg
                    : 'custom'
                }
                onChange={(e) => {
                  if (e.target.value !== 'custom') {
                    setSelectedGamePkg(e.target.value);
                  }
                }}
                className="w-full px-3 py-2 text-xs rounded-lg border border-slate-800 bg-[#090B10] text-slate-100 focus:outline-none focus:border-amber-400"
              >
                {gameOptions.map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.name} {g.installed ? '· Terpasang' : ''}
                  </option>
                ))}
                <option value="custom">Package ID Kustom...</option>
              </select>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-medium text-slate-300 block">
                Package ID Game Target
              </label>
              <input
                type="text"
                value={selectedGamePkg}
                onChange={(e) => setSelectedGamePkg(e.target.value)}
                placeholder="com.mobile.legends"
                className="w-full px-3 py-2 text-xs font-mono rounded-lg border border-slate-800 bg-[#090B10] text-amber-200 focus:outline-none focus:border-amber-400"
              />
            </div>
          </div>

          {/* Mode + Downscale + FPS */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-slate-300 block">
                Mode Game API
              </label>
              <select
                value={gameMode}
                onChange={(e) =>
                  setGameMode(
                    e.target.value as 'performance' | 'battery' | 'standard'
                  )
                }
                className="w-full px-3 py-2 text-xs rounded-lg border border-slate-800 bg-[#090B10] text-slate-100 focus:outline-none focus:border-amber-400"
              >
                <option value="performance">Performance (FPS Maksimal)</option>
                <option value="battery">Battery (Adem &amp; Hemat)</option>
                <option value="standard">Standard (Reset Bawaan)</option>
              </select>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-medium text-slate-300 block">
                Skala Render GPU Mali
              </label>
              <select
                value={downscaleFactor}
                disabled={gameMode === 'standard'}
                onChange={(e) => setDownscaleFactor(e.target.value)}
                className="w-full px-3 py-2 text-xs rounded-lg border border-slate-800 bg-[#090B10] text-slate-100 focus:outline-none focus:border-amber-400 disabled:opacity-45"
              >
                {DOWNSCALE_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-medium text-slate-300 block">
                Batas Frame Rate (FPS Cap)
              </label>
              <select
                value={fpsCap}
                disabled={gameMode === 'standard'}
                onChange={(e) => setFpsCap(e.target.value)}
                className="w-full px-3 py-2 text-xs rounded-lg border border-slate-800 bg-[#090B10] text-slate-100 focus:outline-none focus:border-amber-400 disabled:opacity-45"
              >
                {FPS_CAP_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <label className="inline-flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
            <input
              type="checkbox"
              checked={loadingBoost}
              disabled={gameMode === 'standard'}
              onChange={(e) => setLoadingBoost(e.target.checked)}
              className="w-3.5 h-3.5 rounded border-slate-600 bg-[#07090D] accent-amber-400"
            />
            <span>
              Aktifkan hint akselerasi shader Vulkan/ANGLE (<code className="font-mono text-amber-300">useAngle=true</code>) bila didukung game
            </span>
          </label>

          {!isPkgValid && selectedGamePkg.trim().length > 0 && (
            <p className="text-[11px] text-rose-400">
              Format Package ID tidak valid (contoh: com.miHoYo.GenshinImpact).
            </p>
          )}
        </div>

        {/* Right: Quick Presets & Active Overrides */}
        <div className="lg:col-span-5 rounded-xl border border-slate-800 bg-[#090B10] p-3.5 space-y-3">
          <div className="text-xs font-semibold text-slate-200 flex items-center gap-1.5">
            <Gauge className="w-3.5 h-3.5 text-amber-400" />
            <span>Preset Skala Cepat GPU Mali-G57</span>
          </div>
          <div className="grid grid-cols-1 gap-2">
            {[
              {
                label: 'MOBA / FPS Kompetitif (0.85x · 90 FPS)',
                mode: 'performance' as const,
                scale: '0.85',
                fps: '90',
              },
              {
                label: 'RPG Berat / Genshin (0.75x · 60 FPS Dingin)',
                mode: 'performance' as const,
                scale: '0.75',
                fps: '60',
              },
              {
                label: 'Ultra Ringan Turnamen (0.65x · 90 FPS)',
                mode: 'performance' as const,
                scale: '0.65',
                fps: '90',
              },
            ].map((p) => (
              <button
                key={p.label}
                type="button"
                onClick={() => {
                  setGameMode(p.mode);
                  setDownscaleFactor(p.scale);
                  setFpsCap(p.fps);
                }}
                className="text-left px-3 py-2 rounded-lg border border-slate-800 bg-[#0D1018] hover:border-amber-400/60 text-xs text-slate-200 transition-colors cursor-pointer"
              >
                {p.label}
              </button>
            ))}
          </div>

          {overlayStates && overlayStates.length > 0 && (
            <div className="pt-2 border-t border-slate-800/80 space-y-1.5">
              <div className="text-[11px] font-medium text-emerald-400">
                Profil Aktif Terdeteksi di HP ({overlayStates.length}):
              </div>
              <div className="max-h-28 overflow-y-auto space-y-1">
                {overlayStates.map((st) => (
                  <div
                    key={st.packageId}
                    className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded bg-[#0D1018] border border-slate-800 text-[11px] font-mono"
                  >
                    <span className="text-slate-200 truncate">{st.packageId}</span>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className="text-amber-300 tabular-nums">
                        {st.downscaleFactor ?? '-'}x · {st.fpsCap ?? '-'}fps
                      </span>
                      {isUsbConnected && (
                        <button
                          type="button"
                          disabled={isExecuting}
                          onClick={async () => {
                            await onRunCommands(`Hapus Overlay ${st.packageId}`, [
                              `cmd device_config delete game_overlay ${st.packageId}`,
                              `cmd game mode standard ${st.packageId} 2>/dev/null || true`,
                            ]);
                            await onScanGameOverlays();
                          }}
                          title="Reset profil game ini"
                          className="text-slate-400 hover:text-rose-400 cursor-pointer"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Preview & Actions */}
      <pre className="p-3 rounded-lg bg-[#07090D] border border-slate-800 text-[11px] font-mono text-amber-200 overflow-x-auto">
        {commands.length > 0
          ? commands.map((c) => `adb shell ${c}`).join('\n')
          : '# Masukkan Package ID game yang valid.'}
      </pre>

      <div className="flex flex-wrap items-center justify-end gap-2">
        {isUsbConnected && (
          <button
            type="button"
            disabled={!isPkgValid || isExecuting}
            onClick={() => void handleApplyOverlay()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg bg-amber-400 text-slate-950 hover:bg-amber-300 transition-colors disabled:opacity-45 cursor-pointer whitespace-nowrap"
          >
            {gameMode === 'standard' ? (
              <RotateCcw className="w-3.5 h-3.5" />
            ) : (
              <Play className="w-3.5 h-3.5" />
            )}
            <span>
              {gameMode === 'standard'
                ? 'Reset Game ke Standar'
                : 'Terapkan Profil Per-Game'}
            </span>
          </button>
        )}

        <button
          type="button"
          disabled={!isPkgValid}
          onClick={() => void handleCopyCommands()}
          className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-slate-700 bg-[#0B0E15] text-slate-200 hover:border-slate-500 transition-colors disabled:opacity-45 cursor-pointer whitespace-nowrap"
        >
          {copiedKey === 'game-overlay' ? (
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

        <button
          type="button"
          disabled={!isPkgValid}
          onClick={() => void handleDownloadScript('bat')}
          className="inline-flex items-center gap-1.5 px-2.5 py-2 text-xs font-medium rounded-lg border border-slate-700 bg-[#0B0E15] text-slate-200 hover:border-slate-500 transition-colors disabled:opacity-45 cursor-pointer whitespace-nowrap"
        >
          <Download className="w-3.5 h-3.5" />
          <span>.BAT</span>
        </button>

        <button
          type="button"
          disabled={!isPkgValid}
          onClick={() => void handleDownloadScript('sh')}
          className="inline-flex items-center gap-1.5 px-2.5 py-2 text-xs font-medium rounded-lg border border-slate-700 bg-[#0B0E15] text-slate-200 hover:border-slate-500 transition-colors disabled:opacity-45 cursor-pointer whitespace-nowrap"
        >
          <Download className="w-3.5 h-3.5" />
          <span>.SH</span>
        </button>
      </div>
    </div>
  );
};
