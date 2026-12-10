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
} from 'lucide-react';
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
  onConnectUsb: () => void;
  onRunCommands: (title: string, commands: string[]) => Promise<void> | void;
  onRunTerminalCommand: (cmd: string) => Promise<string | null>;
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
  // Android `input text` interprets `%s` as space; single-quote escape for shell safety
  const withSpaces = sanitized.replace(/ /g, '%s');
  const shellEscaped = withSpaces.replace(/'/g, "'\\''");
  return `input text '${shellEscaped}'`;
}

export const RemoteControlAndTerminalPanel: React.FC<
  RemoteControlAndTerminalPanelProps
> = ({
  isUsbConnected,
  isExecuting,
  onConnectUsb,
  onRunCommands,
  onRunTerminalCommand,
}) => {
  const { confirmAction, notifyQuickProcess } = useProcessNotification();
  const [textToSend, setTextToSend] = useState('');
  const [terminalInput, setTerminalInput] = useState('');
  const [terminalHistory, setTerminalHistory] = useState<TerminalEntry[]>([]);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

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

  return (
    <div className="pt-5 space-y-5">
      {!isUsbConnected && (
        <div className="p-4 rounded-xl border border-dashed border-slate-700 bg-[#0D1018] flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div className="space-y-1">
            <h2 className="text-sm font-semibold text-slate-100">
              Mode Offline: Salin Perintah Remote atau Hubungkan USB
            </h2>
            <p className="text-xs text-slate-400 max-w-xl leading-relaxed">
              Hubungkan POCO M4 Pro lewat USB untuk mengetik langsung dari keyboard PC ke layar HP, menekan tombol virtual, dan menjalankan perintah ADB Shell secara interaktif.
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

      {/* 1. Remote Keyboard + Virtual Keys */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* Remote Text Input */}
        <div className="border border-slate-800 bg-[#0D1018] rounded-xl p-5 space-y-4">
          <div className="flex items-center gap-2 text-sm font-semibold text-slate-100">
            <Keyboard className="w-4 h-4 text-amber-400" />
            <span>Ketik dari Keyboard PC ke HP</span>
          </div>
          <p className="text-xs text-slate-400 leading-relaxed">
            Berguna untuk menempelkan kata sandi panjang, tautan panjang, atau teks ke kolom input yang sedang aktif di layar POCO M4 Pro.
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

      {/* 2. Interactive Browser ADB Shell Terminal */}
      <div className="border border-slate-800 bg-[#0D1018] rounded-xl p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-3 border-b border-slate-800/80">
          <div>
            <div className="flex items-center gap-2 text-sm font-semibold text-slate-100">
              <Terminal className="w-4 h-4 text-amber-400" />
              <span>Terminal ADB Shell Langsung (Konsol Browser)</span>
            </div>
            <p className="text-xs text-slate-400 mt-1">
              Jalankan perintah <code className="font-mono text-amber-300">adb shell</code> kustom langsung ke POCO M4 Pro tanpa perlu membuka Command Prompt di PC.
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
