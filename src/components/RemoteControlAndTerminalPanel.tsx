import React, { useState } from 'react';
import {
  Keyboard,
  Send,
  Copy,
  Check,
  Terminal,
  Play,
  Trash2,
  Usb,
  Home,
  ArrowLeft,
  Layers,
  Power,
  Volume2,
  Volume1,
  PlayCircle,
  Bell,
  MonitorSmartphone,
  RefreshCw,
  Pause,
  ArrowUp,
  ArrowDown,
  ArrowRight,
  MousePointerClick,
  Video,
  Download,
  Sun,
  RotateCw,
  Sparkles,
  ExternalLink,
  Gauge,
} from 'lucide-react';
import { QuickDisplayDemoState } from '../utils/webAdb';
import { useProcessNotification } from './ProcessNotificationContext';

interface TerminalEntry {
  id: string;
  command: string;
  output: string;
  time: string;
}

interface RemoteControlAndTerminalPanelProps {
  isUsbConnected: boolean;
  isExecuting: boolean;
  screenshotUrl: string | null;
  recordedVideoUrl: string | null;
  displaySize: { physical: string | null; override: string | null } | null;
  quickDisplayState: QuickDisplayDemoState | null;
  onConnectUsb: () => void;
  onRunCommands: (title: string, commands: string[]) => Promise<void> | void;
  onRunTerminalCommand: (cmd: string) => Promise<string | null>;
  onCaptureMirrorFrame: (silent?: boolean) => Promise<void> | void;
  onSendTouchTap: (x: number, y: number) => Promise<void> | void;
  onSendTouchSwipe: (
    x1: number,
    y1: number,
    x2: number,
    y2: number
  ) => Promise<void> | void;
  onRecordScreenMp4: (options: {
    durationSec: number;
    bitrateMbps: number;
    resolution: 'native' | '720p';
  }) => Promise<void> | void;
  onRefreshQuickDisplayState: () => Promise<void> | void;
  onToggleDemoMode: (enable: boolean) => Promise<void> | void;
  onLaunchAppOrIntent: (payload: {
    type: 'package' | 'url' | 'tel';
    value: string;
  }) => Promise<void> | void;
  isFloatingFpsOpen?: boolean;
  onToggleFloatingFps?: () => void;
}

const VIRTUAL_KEYS: Array<{
  id: string;
  label: string;
  command: string;
  icon: React.ReactNode;
}> = [
  {
    id: 'home',
    label: 'Home',
    command: 'input keyevent 3',
    icon: <Home className="w-3.5 h-3.5 text-amber-400" />,
  },
  {
    id: 'back',
    label: 'Back',
    command: 'input keyevent 4',
    icon: <ArrowLeft className="w-3.5 h-3.5 text-sky-400" />,
  },
  {
    id: 'recents',
    label: 'Recent Apps',
    command: 'input keyevent 187',
    icon: <Layers className="w-3.5 h-3.5 text-slate-300" />,
  },
  {
    id: 'power',
    label: 'Power / Layar',
    command: 'input keyevent 26',
    icon: <Power className="w-3.5 h-3.5 text-red-400" />,
  },
  {
    id: 'vol-up',
    label: 'Volume +',
    command: 'input keyevent 24',
    icon: <Volume2 className="w-3.5 h-3.5 text-emerald-400" />,
  },
  {
    id: 'vol-down',
    label: 'Volume -',
    command: 'input keyevent 25',
    icon: <Volume1 className="w-3.5 h-3.5 text-emerald-400" />,
  },
  {
    id: 'play-pause',
    label: 'Play / Pause',
    command: 'input keyevent 85',
    icon: <PlayCircle className="w-3.5 h-3.5 text-amber-300" />,
  },
  {
    id: 'notif',
    label: 'Panel Notifikasi',
    command: 'cmd statusbar expand-notifications',
    icon: <Bell className="w-3.5 h-3.5 text-sky-400" />,
  },
];

const QUICK_TERMINAL_SAMPLES: Array<{ label: string; cmd: string }> = [
  { label: 'Kode Perangkat', cmd: 'getprop ro.product.device' },
  { label: 'Resolusi & DPI', cmd: 'wm size && wm density' },
  { label: 'Status Baterai', cmd: 'dumpsys battery | head -n 16' },
  { label: 'IP Wi-Fi (wlan0)', cmd: 'ip -4 addr show wlan0' },
  { label: 'Aplikasi Pengguna', cmd: 'pm list packages -3 | head -n 25' },
  { label: 'Uptime Sistem', cmd: 'uptime' },
];

function buildSafeInputTextCommand(raw: string): string {
  const sanitized = raw.replace(/[\r\n\t]+/g, ' ').trim();
  const withSpaces = sanitized.replace(/ /g, '%s');
  const shellEscaped = withSpaces.replace(/'/g, "'\\''");
  return `input text '${shellEscaped}'`;
}

function parsePhysicalResolution(
  displaySize: { physical: string | null; override: string | null } | null
): { w: number; h: number } {
  const raw = displaySize?.override || displaySize?.physical || '1080x2400';
  const m = raw.match(/(\d+)x(\d+)/);
  if (!m) return { w: 1080, h: 2400 };
  return { w: Number(m[1]) || 1080, h: Number(m[2]) || 2400 };
}

export const RemoteControlAndTerminalPanel: React.FC<
  RemoteControlAndTerminalPanelProps
> = ({
  isUsbConnected,
  isExecuting,
  screenshotUrl,
  isFloatingFpsOpen,
  onToggleFloatingFps,
  recordedVideoUrl,
  displaySize,
  quickDisplayState,
  onConnectUsb,
  onRunCommands,
  onRunTerminalCommand,
  onCaptureMirrorFrame,
  onSendTouchTap,
  onSendTouchSwipe,
  onRecordScreenMp4,
  onRefreshQuickDisplayState,
  onToggleDemoMode,
  onLaunchAppOrIntent,
}) => {
  const { confirmAction, notifyQuickProcess } = useProcessNotification();
  const [textToSend, setTextToSend] = useState('');
  const [terminalInput, setTerminalInput] = useState('');
  const [terminalHistory, setTerminalHistory] = useState<TerminalEntry[]>([]);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [isLiveMirror, setIsLiveMirror] = useState(false);
  const [lastTouchCoord, setLastTouchCoord] = useState<string | null>(null);
  const [recDurationSec, setRecDurationSec] = useState<number>(15);
  const [recBitrateMbps, setRecBitrateMbps] = useState<number>(8);
  const [recResolution, setRecResolution] = useState<'native' | '720p'>('720p');
  const [brightnessVal, setBrightnessVal] = useState<number>(128);
  const [launchType, setLaunchType] = useState<'package' | 'url' | 'tel'>('package');
  const [launchValue, setLaunchValue] = useState<string>('');
  const dragStartRef = React.useRef<{
    clientX: number;
    clientY: number;
    devX: number;
    devY: number;
  } | null>(null);

  React.useEffect(() => {
    if (
      quickDisplayState?.brightness !== null &&
      quickDisplayState?.brightness !== undefined
    ) {
      setBrightnessVal(
        Math.max(10, Math.min(255, quickDisplayState.brightness))
      );
    }
  }, [quickDisplayState?.brightness]);

  React.useEffect(() => {
    if (!isUsbConnected || !isLiveMirror) return;
    const timer = window.setInterval(() => {
      if (!isExecuting) {
        onCaptureMirrorFrame(true);
      }
    }, 1800);
    return () => window.clearInterval(timer);
  }, [isUsbConnected, isLiveMirror, isExecuting, onCaptureMirrorFrame]);

  const handleToggleLiveMirror = async () => {
    if (isLiveMirror) {
      setIsLiveMirror(false);
      return;
    }
    const confirmed = await confirmAction({
      title: 'Aktifkan Live Mirror & Kontrol Sentuh PC?',
      message:
        'Layar perangkat Android akan ditangkap berkala tiap 1,8 detik sehingga Anda bisa melihat tampilan layar dan melakukan klik/geser langsung dari mouse komputer.',
      confirmLabel: 'Aktifkan Live Mirror',
    });
    if (!confirmed) return;
    setIsLiveMirror(true);
    onCaptureMirrorFrame(false);
  };

  const mapPointerToDevice = (
    e: React.PointerEvent<HTMLImageElement>
  ): { devX: number; devY: number } => {
    const rect = e.currentTarget.getBoundingClientRect();
    const fallback = parsePhysicalResolution(displaySize);
    const devW = e.currentTarget.naturalWidth || fallback.w;
    const devH = e.currentTarget.naturalHeight || fallback.h;
    const relX = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    const relY = Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height));
    return {
      devX: Math.round(relX * devW),
      devY: Math.round(relY * devH),
    };
  };

  const handleMirrorPointerDown = (e: React.PointerEvent<HTMLImageElement>) => {
    if (!isUsbConnected || isExecuting) return;
    const { devX, devY } = mapPointerToDevice(e);
    dragStartRef.current = {
      clientX: e.clientX,
      clientY: e.clientY,
      devX,
      devY,
    };
  };

  const handleMirrorPointerUp = async (
    e: React.PointerEvent<HTMLImageElement>
  ) => {
    const start = dragStartRef.current;
    dragStartRef.current = null;
    if (!start || !isUsbConnected || isExecuting) return;

    const end = mapPointerToDevice(e);
    const dist = Math.hypot(
      e.clientX - start.clientX,
      e.clientY - start.clientY
    );

    if (dist >= 18) {
      setLastTouchCoord(
        `Swipe (${start.devX},${start.devY}) -> (${end.devX},${end.devY})`
      );
      await onSendTouchSwipe(start.devX, start.devY, end.devX, end.devY);
    } else {
      setLastTouchCoord(`Tap (${start.devX}, ${start.devY})`);
      await onSendTouchTap(start.devX, start.devY);
    }
    window.setTimeout(() => {
      onCaptureMirrorFrame(true);
    }, 450);
  };

  const handleCopyCommand = async (key: string, fullCmd: string) => {
    const confirmed = await confirmAction({
      title: 'Salin Perintah ADB?',
      message: 'Perintah ADB berikut akan disalin ke clipboard komputer Anda.',
      details: fullCmd,
      confirmLabel: 'Salin Perintah',
    });
    if (!confirmed) return;
    try {
      await navigator.clipboard.writeText(fullCmd);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(null), 1600);
      notifyQuickProcess(
        'Salin Perintah ADB',
        'Menyiapkan baris perintah...',
        'Menyalin ke clipboard...',
        'Perintah berhasil disalin.'
      );
    } catch {
      // Ignore clipboard failure
    }
  };

  const handleSendTextToPhone = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!textToSend.trim()) return;
    const cmd = buildSafeInputTextCommand(textToSend);
    if (isUsbConnected) {
      await onRunCommands('Kirim Teks ke HP', [cmd]);
      setTextToSend('');
    } else {
      await handleCopyCommand('input-text', `adb shell ${cmd}`);
    }
  };

  const handleExecuteTerminal = async (rawCmd: string) => {
    const cleaned = rawCmd.trim();
    if (!cleaned || !isUsbConnected || isExecuting) return;
    const out = await onRunTerminalCommand(cleaned);
    if (out === null) return;
    const now = new Date().toLocaleTimeString('id-ID', {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
    setTerminalHistory((prev) => [
      {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        command: cleaned,
        output: out || '(Selesai tanpa output teks)',
        time: now,
      },
      ...prev,
    ]);
  };

  const handleClearTerminal = async () => {
    if (terminalHistory.length === 0) return;
    const confirmed = await confirmAction({
      title: 'Bersihkan Riwayat Konsol ADB?',
      message: `Seluruh ${terminalHistory.length} output perintah terminal di layar akan dibersihkan.`,
      confirmLabel: 'Bersihkan',
    });
    if (!confirmed) return;
    setTerminalHistory([]);
    notifyQuickProcess(
      'Bersihkan Konsol ADB',
      'Membersihkan log terminal di layar...',
      'Mengosongkan riwayat...',
      'Konsol terminal berhasil dibersihkan.'
    );
  };

  const res = parsePhysicalResolution(displaySize);
  const midX = Math.round(res.w / 2);
  const midY = Math.round(res.h / 2);

  return (
    <div className="pt-5 space-y-5">
      {!isUsbConnected && (
        <div className="p-4 rounded-xl border border-dashed border-slate-700 bg-[#0D1018] flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div className="space-y-1">
            <h2 className="text-sm font-semibold text-slate-100">
              Mode Offline: Salin Perintah Remote atau Hubungkan USB
            </h2>
            <p className="text-xs text-slate-400 max-w-xl leading-relaxed">
              Hubungkan perangkat Android Anda lewat USB untuk menayangkan layar HP ke PC, mengklik &amp; menggeser layar pakai mouse, mengetik langsung dari keyboard PC, dan menjalankan ADB Shell interaktif.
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

      {/* 0. Mini Screen Mirroring & Touch Control */}
      <div className="border border-slate-800 bg-[#0D1018] rounded-xl p-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3 pb-3 border-b border-slate-800/80">
          <div>
            <div className="flex items-center gap-2 text-sm font-semibold text-slate-100">
              <MonitorSmartphone className="w-4 h-4 text-amber-400" />
              <span>Kontrol Layar &amp; Sentuh dari PC (Mini Screen Mirroring)</span>
            </div>
            <p className="text-xs text-slate-400 mt-1 max-w-2xl">
              Klik atau seret langsung di pratinjau layar di bawah untuk mengetuk (tap) dan menggeser (swipe) layar perangkat Android lewat mouse komputer.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              disabled={!isUsbConnected || isExecuting}
              onClick={() => onCaptureMirrorFrame(false)}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg bg-amber-400 text-slate-950 hover:bg-amber-300 transition-colors disabled:opacity-45 cursor-pointer whitespace-nowrap"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Ambil Frame Layar</span>
            </button>
            <button
              type="button"
              disabled={!isUsbConnected}
              onClick={handleToggleLiveMirror}
              className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg border transition-colors disabled:opacity-45 cursor-pointer whitespace-nowrap ${
                isLiveMirror
                  ? 'border-emerald-500/60 bg-emerald-500/15 text-emerald-300'
                  : 'border-slate-700 bg-[#0B0E15] text-slate-200 hover:border-slate-500'
              }`}
            >
              {isLiveMirror ? (
                <>
                  <Pause className="w-3.5 h-3.5" />
                  <span>Hentikan Live Mirror</span>
                </>
              ) : (
                <>
                  <Play className="w-3.5 h-3.5 text-amber-400" />
                  <span>Live Mirror (1.8d)</span>
                </>
              )}
            </button>
            {onToggleFloatingFps && (
              <button
                type="button"
                onClick={onToggleFloatingFps}
                className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg border transition-colors cursor-pointer whitespace-nowrap ${
                  isFloatingFpsOpen
                    ? 'border-amber-400 bg-amber-400 text-slate-950'
                    : 'border-slate-700 bg-[#0B0E15] text-slate-200 hover:border-amber-400/70'
                }`}
              >
                <Gauge className="w-3.5 h-3.5" />
                <span>{isFloatingFpsOpen ? 'Tutup FPS HUD' : 'Floating FPS'}</span>
              </button>
            )}
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-[260px_1fr] gap-5 items-start">
          {/* Interactive Phone Frame */}
          <div className="mx-auto w-[230px] rounded-2xl border-2 border-slate-700 bg-[#07090D] p-2 shadow-xl">
            {screenshotUrl ? (
              <img
                src={screenshotUrl}
                alt="Pratinjau Layar Perangkat Android Interaktif"
                referrerPolicy="no-referrer"
                draggable={false}
                onPointerDown={handleMirrorPointerDown}
                onPointerUp={handleMirrorPointerUp}
                className="w-full h-auto rounded-xl cursor-crosshair select-none touch-none"
                title="Klik untuk Tap atau tahan & geser untuk Swipe di layar HP"
              />
            ) : (
              <div className="aspect-[9/20] rounded-xl border border-dashed border-slate-800 flex flex-col items-center justify-center text-center p-4 space-y-2">
                <MousePointerClick className="w-6 h-6 text-slate-500" />
                <p className="text-[11px] text-slate-400 leading-relaxed">
                  Klik &ldquo;Ambil Frame Layar&rdquo; atau aktifkan &ldquo;Live Mirror&rdquo; untuk melihat &amp; mengontrol layar HP dari mouse PC.
                </p>
              </div>
            )}
          </div>

          {/* Touch Controls & Coordinate Feedback */}
          <div className="space-y-4">
            <div className="p-3.5 rounded-lg bg-[#0B0E15] border border-slate-800 space-y-1.5">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="font-semibold text-slate-200">
                  Panduan Sentuh Mouse (Resolusi {res.w}×{res.h})
                </span>
                {lastTouchCoord && (
                  <span className="font-mono text-[11px] text-emerald-400">
                    {lastTouchCoord}
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-400 leading-relaxed">
                · <strong className="text-slate-200">Klik kiri sekali</strong> pada gambar layar untuk mengirim ketukan (<code className="font-mono text-amber-300">tap</code>).<br />
                · <strong className="text-slate-200">Tahan &amp; geser mouse</strong> pada layar untuk menggulir halaman atau membuka kunci (<code className="font-mono text-amber-300">swipe</code>).
              </p>
            </div>

            <div className="space-y-2">
              <div className="text-xs font-semibold text-slate-200">
                Navigasi Geser Cepat (Swipe Gestures)
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                <button
                  type="button"
                  disabled={!isUsbConnected || isExecuting}
                  onClick={async () => {
                    await onSendTouchSwipe(
                      midX,
                      Math.round(res.h * 0.72),
                      midX,
                      Math.round(res.h * 0.28)
                    );
                    window.setTimeout(() => onCaptureMirrorFrame(true), 450);
                  }}
                  className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-slate-800 bg-[#0B0E15] text-slate-200 hover:border-amber-400/70 disabled:opacity-45 cursor-pointer"
                >
                  <ArrowUp className="w-3.5 h-3.5 text-amber-400" />
                  <span>Scroll Bawah</span>
                </button>
                <button
                  type="button"
                  disabled={!isUsbConnected || isExecuting}
                  onClick={async () => {
                    await onSendTouchSwipe(
                      midX,
                      Math.round(res.h * 0.28),
                      midX,
                      Math.round(res.h * 0.72)
                    );
                    window.setTimeout(() => onCaptureMirrorFrame(true), 450);
                  }}
                  className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-slate-800 bg-[#0B0E15] text-slate-200 hover:border-amber-400/70 disabled:opacity-45 cursor-pointer"
                >
                  <ArrowDown className="w-3.5 h-3.5 text-amber-400" />
                  <span>Scroll Atas</span>
                </button>
                <button
                  type="button"
                  disabled={!isUsbConnected || isExecuting}
                  onClick={async () => {
                    await onSendTouchSwipe(
                      Math.round(res.w * 0.8),
                      midY,
                      Math.round(res.w * 0.2),
                      midY
                    );
                    window.setTimeout(() => onCaptureMirrorFrame(true), 450);
                  }}
                  className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-slate-800 bg-[#0B0E15] text-slate-200 hover:border-amber-400/70 disabled:opacity-45 cursor-pointer"
                >
                  <ArrowLeft className="w-3.5 h-3.5 text-sky-400" />
                  <span>Geser Kanan</span>
                </button>
                <button
                  type="button"
                  disabled={!isUsbConnected || isExecuting}
                  onClick={async () => {
                    await onSendTouchSwipe(
                      Math.round(res.w * 0.2),
                      midY,
                      Math.round(res.w * 0.8),
                      midY
                    );
                    window.setTimeout(() => onCaptureMirrorFrame(true), 450);
                  }}
                  className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-slate-800 bg-[#0B0E15] text-slate-200 hover:border-amber-400/70 disabled:opacity-45 cursor-pointer"
                >
                  <ArrowRight className="w-3.5 h-3.5 text-sky-400" />
                  <span>Geser Kiri</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* 0B. ADB USB Screen Recorder (.MP4) */}
      <div className="border border-slate-800 bg-[#0D1018] rounded-xl p-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3 pb-3 border-b border-slate-800/80">
          <div>
            <div className="flex items-center gap-2 text-sm font-semibold text-slate-100">
              <Video className="w-4 h-4 text-red-400" />
              <span>Perekam Layar USB Tanpa Lag (ADB Screen Recorder .MP4)</span>
            </div>
            <p className="text-xs text-slate-400 mt-1 max-w-2xl">
              Rekam layar perangkat Android langsung melalui engine sistem <code className="font-mono text-amber-300">screenrecord</code> tanpa iklan aplikasi perekam bawaan, lalu unduh otomatis sebagai file video MP4 ke PC.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              disabled={!isUsbConnected || isExecuting}
              onClick={() =>
                onRecordScreenMp4({
                  durationSec: recDurationSec,
                  bitrateMbps: recBitrateMbps,
                  resolution: recResolution,
                })
              }
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg bg-red-500 text-white hover:bg-red-400 transition-colors disabled:opacity-45 cursor-pointer whitespace-nowrap"
            >
              <Video className="w-3.5 h-3.5" />
              <span>Rekam {recDurationSec} Detik (.MP4)</span>
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <div className="p-3 rounded-lg bg-[#0B0E15] border border-slate-800 space-y-2">
            <div className="text-[11px] font-semibold text-slate-300">
              Durasi Rekaman
            </div>
            <div className="flex flex-wrap gap-1.5">
              {[10, 15, 30, 45, 60].map((sec) => (
                <button
                  key={sec}
                  type="button"
                  onClick={() => setRecDurationSec(sec)}
                  className={`px-2.5 py-1 text-[11px] font-semibold rounded transition-colors cursor-pointer tabular-nums ${
                    recDurationSec === sec
                      ? 'bg-amber-400 text-slate-950'
                      : 'bg-[#12161F] text-slate-300 border border-slate-800'
                  }`}
                >
                  {sec}d
                </button>
              ))}
            </div>
          </div>

          <div className="p-3 rounded-lg bg-[#0B0E15] border border-slate-800 space-y-2">
            <div className="text-[11px] font-semibold text-slate-300">
              Bitrate Video
            </div>
            <div className="flex flex-wrap gap-1.5">
              {[4, 8, 12].map((mbps) => (
                <button
                  key={mbps}
                  type="button"
                  onClick={() => setRecBitrateMbps(mbps)}
                  className={`px-2.5 py-1 text-[11px] font-semibold rounded transition-colors cursor-pointer tabular-nums ${
                    recBitrateMbps === mbps
                      ? 'bg-amber-400 text-slate-950'
                      : 'bg-[#12161F] text-slate-300 border border-slate-800'
                  }`}
                >
                  {mbps} Mbps
                </button>
              ))}
            </div>
          </div>

          <div className="p-3 rounded-lg bg-[#0B0E15] border border-slate-800 space-y-2">
            <div className="text-[11px] font-semibold text-slate-300">
              Resolusi Video
            </div>
            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() => setRecResolution('720p')}
                className={`px-2.5 py-1 text-[11px] font-semibold rounded transition-colors cursor-pointer ${
                  recResolution === '720p'
                    ? 'bg-amber-400 text-slate-950'
                    : 'bg-[#12161F] text-slate-300 border border-slate-800'
                }`}
              >
                720p (Cepat)
              </button>
              <button
                type="button"
                onClick={() => setRecResolution('native')}
                className={`px-2.5 py-1 text-[11px] font-semibold rounded transition-colors cursor-pointer ${
                  recResolution === 'native'
                    ? 'bg-amber-400 text-slate-950'
                    : 'bg-[#12161F] text-slate-300 border border-slate-800'
                }`}
              >
                FHD+ Asli
              </button>
            </div>
          </div>
        </div>

        {recordedVideoUrl && (
          <div className="p-3.5 rounded-lg bg-[#07090D] border border-slate-800 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-emerald-400">
                Hasil Rekaman Layar Siap Diputar &amp; Diunduh
              </span>
              <a
                href={recordedVideoUrl}
                download={`poco-m4-pro-screenrecord-${Date.now()}.mp4`}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg bg-slate-100 text-slate-950 hover:bg-white transition-colors"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Unduh .MP4</span>
              </a>
            </div>
            <video
              src={recordedVideoUrl}
              controls
              className="w-full max-h-72 rounded-lg bg-black"
            />
          </div>
        )}
      </div>

      {/* 1. Remote Keyboard + Virtual Keys */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* Remote Text Input */}
        <div className="border border-slate-800 bg-[#0D1018] rounded-xl p-5 space-y-4">
          <div className="flex items-center gap-2 text-sm font-semibold text-slate-100">
            <Keyboard className="w-4 h-4 text-amber-400" />
            <span>Ketik dari Keyboard PC ke HP</span>
          </div>
          <p className="text-xs text-slate-400 leading-relaxed">
            Berguna untuk menempelkan kata sandi panjang, tautan panjang, atau teks ke kolom input yang sedang aktif di layar perangkat Android.
          </p>
          <form onSubmit={handleSendTextToPhone} className="space-y-3">
            <input
              type="text"
              value={textToSend}
              onChange={(e) => setTextToSend(e.target.value)}
              placeholder="Ketik teks atau tempel kata sandi untuk dikirim ke HP..."
              aria-label="Teks untuk dikirim ke HP"
              className="w-full px-3 py-2 text-xs font-mono bg-[#0B0E15] border border-slate-800 rounded-lg text-slate-100 placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-amber-400"
            />
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="submit"
                disabled={!textToSend.trim() || (isUsbConnected && isExecuting)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg bg-amber-400 text-slate-950 hover:bg-amber-300 transition-colors disabled:opacity-45 cursor-pointer whitespace-nowrap"
              >
                {isUsbConnected ? (
                  <>
                    <Send className="w-3.5 h-3.5" />
                    <span>Kirim ke Layar HP</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" />
                    <span>Salin Perintah Input</span>
                  </>
                )}
              </button>
              {isUsbConnected && (
                <button
                  type="button"
                  disabled={isExecuting}
                  onClick={() => onRunCommands('Tekan Enter di HP', ['input keyevent 66'])}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-slate-700 bg-[#0B0E15] text-slate-200 hover:border-amber-400/70 transition-colors disabled:opacity-45 cursor-pointer whitespace-nowrap"
                >
                  <span>Tekan Enter</span>
                </button>
              )}
            </div>
          </form>
        </div>

        {/* Virtual Keys */}
        <div className="border border-slate-800 bg-[#0D1018] rounded-xl p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <span className="text-sm font-semibold text-slate-100">
              Tombol Navigasi &amp; Daya Virtual
            </span>
            <span className="text-[11px] text-slate-400">
              {isUsbConnected ? 'Klik untuk kirim langsung' : 'Klik untuk salin ADB'}
            </span>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {VIRTUAL_KEYS.map((item) => (
              <button
                key={item.id}
                type="button"
                disabled={isUsbConnected && isExecuting}
                onClick={() => {
                  if (isUsbConnected) {
                    onRunCommands(`Tombol Virtual: ${item.label}`, [item.command]);
                  } else {
                    handleCopyCommand(item.id, `adb shell ${item.command}`);
                  }
                }}
                className="flex flex-col items-center justify-center gap-1.5 p-3 rounded-lg border border-slate-800 bg-[#0B0E15] hover:border-amber-400/70 text-slate-200 transition-colors cursor-pointer disabled:opacity-45"
              >
                {copiedKey === item.id ? (
                  <Check className="w-3.5 h-3.5 text-emerald-400" />
                ) : (
                  item.icon
                )}
                <span className="text-[11px] font-medium text-center leading-tight">
                  {copiedKey === item.id ? 'Tersalin' : item.label}
                </span>
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* 1B. Quick Display, Screen Timeout, Demo Status Bar & App/Intent Launcher */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* Quick Display & Clean Status Bar Demo Mode */}
        <div className="border border-slate-800 bg-[#0D1018] rounded-xl p-5 space-y-4">
          <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-slate-800/80">
            <div className="flex items-center gap-2 text-sm font-semibold text-slate-100">
              <Sun className="w-4 h-4 text-amber-400" />
              <span>Kontrol Layar, Timeout &amp; Demo Status Bar</span>
            </div>
            <button
              type="button"
              disabled={!isUsbConnected || isExecuting}
              onClick={() => onRefreshQuickDisplayState()}
              className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold rounded border border-slate-700 bg-[#0B0E15] text-slate-200 hover:border-amber-400/70 disabled:opacity-45 cursor-pointer"
            >
              <RefreshCw className="w-3 h-3" />
              <span>Baca Status</span>
            </button>
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs text-slate-300">
              <span>Batas Waktu Layar Mati (Screen Timeout)</span>
              {quickDisplayState?.screenOffTimeoutMs !== null &&
                quickDisplayState?.screenOffTimeoutMs !== undefined && (
                  <span className="font-mono text-[11px] text-amber-300 tabular-nums">
                    Aktif:{' '}
                    {quickDisplayState.screenOffTimeoutMs >= 60000
                      ? `${Math.round(quickDisplayState.screenOffTimeoutMs / 60000)} menit`
                      : `${Math.round(quickDisplayState.screenOffTimeoutMs / 1000)} detik`}
                  </span>
                )}
            </div>
            <div className="flex flex-wrap gap-1.5">
              {[
                { label: '15d', ms: 15000 },
                { label: '30d', ms: 30000 },
                { label: '1m', ms: 60000 },
                { label: '5m', ms: 300000 },
                { label: '10m', ms: 600000 },
                { label: '30m', ms: 1800000 },
              ].map((t) => {
                const active = quickDisplayState?.screenOffTimeoutMs === t.ms;
                return (
                  <button
                    key={t.ms}
                    type="button"
                    disabled={!isUsbConnected || isExecuting}
                    onClick={async () => {
                      await onRunCommands(`Atur Screen Timeout ${t.label}`, [
                        `settings put system screen_off_timeout ${t.ms}`,
                      ]);
                      onRefreshQuickDisplayState();
                    }}
                    className={`px-2.5 py-1 text-[11px] font-semibold rounded transition-colors cursor-pointer disabled:opacity-45 tabular-nums ${
                      active
                        ? 'bg-amber-400 text-slate-950'
                        : 'border border-slate-800 bg-[#0B0E15] text-slate-300 hover:border-amber-400/60'
                    }`}
                  >
                    {t.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs text-slate-300">
              <span>Kecerahan Layar Manual (10–255)</span>
              <span className="font-mono text-[11px] text-amber-300 tabular-nums">
                {brightnessVal}
              </span>
            </div>
            <div className="flex items-center gap-2">
              <input
                type="range"
                min={10}
                max={255}
                value={brightnessVal}
                onChange={(e) => setBrightnessVal(Number(e.target.value))}
                className="flex-1 accent-amber-400 cursor-pointer"
              />
              <button
                type="button"
                disabled={!isUsbConnected || isExecuting}
                onClick={async () => {
                  await onRunCommands(`Atur Kecerahan (${brightnessVal})`, [
                    'settings put system screen_brightness_mode 0',
                    `settings put system screen_brightness ${brightnessVal}`,
                  ]);
                  onRefreshQuickDisplayState();
                }}
                className="px-3 py-1.5 text-[11px] font-semibold rounded-lg bg-amber-400 text-slate-950 hover:bg-amber-300 disabled:opacity-45 cursor-pointer"
              >
                Terapkan
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 pt-1 border-t border-slate-800/80">
            <button
              type="button"
              disabled={!isUsbConnected || isExecuting}
              onClick={async () => {
                const nextRot = quickDisplayState?.autoRotate ? 0 : 1;
                await onRunCommands(
                  nextRot === 1 ? 'Aktifkan Rotasi Otomatis' : 'Kunci Rotasi Layar',
                  [`settings put system accelerometer_rotation ${nextRot}`]
                );
                onRefreshQuickDisplayState();
              }}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors disabled:opacity-45 cursor-pointer ${
                quickDisplayState?.autoRotate
                  ? 'border-emerald-500/50 bg-emerald-500/10 text-emerald-300'
                  : 'border-slate-700 bg-[#0B0E15] text-slate-300 hover:border-amber-400/60'
              }`}
            >
              <RotateCw className="w-3.5 h-3.5" />
              <span>
                Rotasi Otomatis: {quickDisplayState?.autoRotate ? 'Aktif' : 'Terkunci'}
              </span>
            </button>

            <button
              type="button"
              disabled={!isUsbConnected || isExecuting}
              onClick={() =>
                onToggleDemoMode(!(quickDisplayState?.demoModeEnabled ?? false))
              }
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg border transition-colors disabled:opacity-45 cursor-pointer ${
                quickDisplayState?.demoModeEnabled
                  ? 'border-amber-400 bg-amber-400/15 text-amber-300'
                  : 'border-slate-700 bg-[#0B0E15] text-slate-200 hover:border-amber-400/60'
              }`}
            >
              <Sparkles className="w-3.5 h-3.5 text-amber-400" />
              <span>
                {quickDisplayState?.demoModeEnabled
                  ? 'Matikan Demo Status Bar'
                  : 'Status Bar Bersih (12:00 / 100%)'}
              </span>
            </button>
          </div>
        </div>

        {/* App, URL & Intent Launcher */}
        <div className="border border-slate-800 bg-[#0D1018] rounded-xl p-5 space-y-4">
          <div className="pb-2.5 border-b border-slate-800/80">
            <div className="flex items-center gap-2 text-sm font-semibold text-slate-100">
              <ExternalLink className="w-4 h-4 text-sky-400" />
              <span>Peluncur Aplikasi, Tautan Web &amp; Dial dari PC</span>
            </div>
            <p className="text-xs text-slate-400 mt-1">
              Buka aplikasi tertentu di layar HP, kirim tautan <code className="font-mono text-amber-300">https://</code> langsung ke browser HP, atau buka dialer telepon via ADB.
            </p>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {[
              { id: 'package' as const, label: 'Buka Package Aplikasi' },
              { id: 'url' as const, label: 'Buka URL / Tautan' },
              { id: 'tel' as const, label: 'Buka Dial Nomor' },
            ].map((modeOpt) => (
              <button
                key={modeOpt.id}
                type="button"
                onClick={() => setLaunchType(modeOpt.id)}
                className={`px-2.5 py-1.5 text-[11px] font-semibold rounded-lg transition-colors cursor-pointer ${
                  launchType === modeOpt.id
                    ? 'bg-sky-400 text-slate-950'
                    : 'bg-[#0B0E15] border border-slate-800 text-slate-300 hover:border-slate-600'
                }`}
              >
                {modeOpt.label}
              </button>
            ))}
          </div>

          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (!launchValue.trim() || !isUsbConnected || isExecuting) return;
              await onLaunchAppOrIntent({
                type: launchType,
                value: launchValue.trim(),
              });
            }}
            className="space-y-3"
          >
            <input
              type="text"
              value={launchValue}
              onChange={(e) => setLaunchValue(e.target.value)}
              placeholder={
                launchType === 'package'
                  ? 'Contoh: com.android.settings atau com.whatsapp'
                  : launchType === 'url'
                  ? 'Contoh: https://miui.com atau https://speed.cloudflare.com'
                  : 'Contoh: *#06# atau 08123456789'
              }
              className="w-full px-3 py-2 text-xs font-mono bg-[#0B0E15] border border-slate-800 rounded-lg text-slate-100 placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-amber-400"
            />
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap gap-1.5">
                {launchType === 'package' &&
                  [
                    { label: 'Play Store', val: 'com.android.vending' },
                    { label: 'Setelan', val: 'com.android.settings' },
                    { label: 'YouTube', val: 'com.google.android.youtube' },
                  ].map((preset) => (
                    <button
                      key={preset.val}
                      type="button"
                      onClick={() => setLaunchValue(preset.val)}
                      className="px-2 py-1 text-[11px] rounded border border-slate-800 bg-[#0B0E15] text-slate-300 hover:border-sky-400/60 cursor-pointer"
                    >
                      {preset.label}
                    </button>
                  ))}
                {launchType === 'url' && (
                  <button
                    type="button"
                    onClick={() => setLaunchValue('https://speed.cloudflare.com')}
                    className="px-2 py-1 text-[11px] rounded border border-slate-800 bg-[#0B0E15] text-slate-300 hover:border-sky-400/60 cursor-pointer"
                  >
                    Speedtest Cloudflare
                  </button>
                )}
              </div>
              <button
                type="submit"
                disabled={!isUsbConnected || !launchValue.trim() || isExecuting}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg bg-sky-400 text-slate-950 hover:bg-sky-300 transition-colors disabled:opacity-45 cursor-pointer whitespace-nowrap"
              >
                <Play className="w-3.5 h-3.5" />
                <span>Luncurkan di HP</span>
              </button>
            </div>
          </form>
        </div>
      </div>

      {/* 2. Interactive Browser ADB Shell Terminal */}
      <div className="border border-slate-800 bg-[#0D1018] rounded-xl p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-3 border-b border-slate-800/80">
          <div>
            <div className="flex items-center gap-2 text-sm font-semibold text-slate-100">
              <Terminal className="w-4 h-4 text-amber-400" />
              <span>Terminal ADB Shell Langsung (Konsol Browser)</span>
            </div>
            <p className="text-xs text-slate-400 mt-1">
              Jalankan perintah <code className="font-mono text-amber-300">adb shell</code> kustom langsung ke perangkat Android tanpa perlu membuka Command Prompt di PC.
            </p>
          </div>
          {terminalHistory.length > 0 && (
            <button
              type="button"
              onClick={handleClearTerminal}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-700 bg-[#0B0E15] text-slate-300 hover:border-red-400/70 hover:text-red-300 transition-colors cursor-pointer whitespace-nowrap self-start sm:self-auto"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Bersihkan Konsol</span>
            </button>
          )}
        </div>

        {/* Quick sample commands */}
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-[11px] text-slate-400 mr-1">Contoh cepat:</span>
          {QUICK_TERMINAL_SAMPLES.map((sample) => (
            <button
              key={sample.cmd}
              type="button"
              onClick={() => setTerminalInput(sample.cmd)}
              className="px-2.5 py-1 text-[11px] font-medium rounded-md border border-slate-800 bg-[#0B0E15] text-slate-300 hover:border-amber-400/70 hover:text-amber-300 transition-colors cursor-pointer"
            >
              {sample.label}
            </button>
          ))}
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            handleExecuteTerminal(terminalInput);
          }}
          className="flex flex-col sm:flex-row gap-2"
        >
          <div className="relative flex-1">
            <span className="absolute left-3 top-1/2 -translate-y-1/2 text-xs font-mono text-amber-400 select-none">
              shell$
            </span>
            <input
              type="text"
              value={terminalInput}
              onChange={(e) => setTerminalInput(e.target.value)}
              placeholder="Contoh: getprop ro.build.version.release atau wm size"
              aria-label="Perintah ADB Shell"
              className="w-full pl-14 pr-3 py-2.5 text-xs font-mono bg-[#07090D] border border-slate-800 rounded-lg text-slate-100 placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-amber-400"
            />
          </div>
          <button
            type="submit"
            disabled={!isUsbConnected || !terminalInput.trim() || isExecuting}
            className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 text-xs font-semibold rounded-lg bg-amber-400 text-slate-950 hover:bg-amber-300 transition-colors disabled:opacity-45 cursor-pointer whitespace-nowrap"
          >
            <Play className="w-3.5 h-3.5" />
            <span>Jalankan</span>
          </button>
        </form>

        {/* Terminal output log */}
        <div className="bg-[#07090D] border border-slate-800 rounded-lg p-3.5 max-h-80 overflow-y-auto font-mono text-xs space-y-3">
          {terminalHistory.length === 0 ? (
            <p className="text-slate-500 text-center py-4">
              {isUsbConnected
                ? 'Belum ada perintah dijalankan. Ketik perintah atau klik salah satu contoh cepat di atas.'
                : 'Hubungkan USB terlebih dahulu untuk menjalankan perintah di konsol interaktif.'}
            </p>
          ) : (
            terminalHistory.map((entry) => (
              <div
                key={entry.id}
                className="pb-2.5 border-b border-slate-800/70 last:border-b-0 last:pb-0 space-y-1"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-amber-300 font-semibold break-all">
                    $ {entry.command}
                  </span>
                  <span className="text-[11px] text-slate-500 tabular-nums shrink-0">
                    {entry.time}
                  </span>
                </div>
                <pre className="text-slate-300 whitespace-pre-wrap break-words leading-relaxed text-[11px]">
                  {entry.output}
                </pre>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
};
