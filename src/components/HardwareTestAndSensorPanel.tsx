import React, { useEffect, useRef, useState } from 'react';
import {
  Activity,
  Cpu,
  Eye,
  Hand,
  Monitor,
  Play,
  RefreshCw,
  Search,
  Smartphone,
  Square,
  Usb,
  Volume2,
  X,
} from 'lucide-react';
import { AdbDeviceInfo, DeviceSensorEntry } from '../utils/webAdb';
import { useProcessNotification } from './ProcessNotificationContext';

interface HardwareTestAndSensorPanelProps {
  deviceInfo?: AdbDeviceInfo | null;
  isUsbConnected: boolean;
  isExecuting: boolean;
  sensors: DeviceSensorEntry[] | null;
  onConnectUsb: () => void;
  onScanSensors: () => Promise<void> | void;
  onTestVibration: () => Promise<void> | void;
  onRunCommands: (title: string, commands: string[]) => Promise<void> | void;
}

const AMOLED_TEST_SLIDES = [
  { id: 'red', label: 'Merah Murni (Cek Subpixel Merah)', bg: '#FF0000', darkText: false },
  { id: 'green', label: 'Hijau Murni (Cek Subpixel Hijau)', bg: '#00FF00', darkText: true },
  { id: 'blue', label: 'Biru Murni (Cek Subpixel Biru)', bg: '#0000FF', darkText: false },
  { id: 'white', label: 'Putih Murni (Cek Burn-In Status Bar / TikTok)', bg: '#FFFFFF', darkText: true },
  { id: 'gray', label: 'Abu-Abu 50% (Cek Uniformitas OLED / Mura)', bg: '#808080', darkText: false },
  { id: 'black', label: 'Hitam AMOLED (Cek Pixel Mati / Light Bleed)', bg: '#000000', darkText: false },
];

export const HardwareTestAndSensorPanel: React.FC<
  HardwareTestAndSensorPanelProps
> = ({
  deviceInfo = null,
  isUsbConnected,
  isExecuting,
  sensors,
  onConnectUsb,
  onScanSensors,
  onTestVibration,
  onRunCommands,
}) => {
  const { notifyQuickProcess } = useProcessNotification();

  // AMOLED screen test overlay
  const [screenTestIdx, setScreenTestIdx] = useState<number | null>(null);

  // Touch Grid test (6x8 cells)
  const [touchedCells, setTouchedCells] = useState<Set<number>>(() => new Set());
  const [isDrawingTouch, setIsDrawingTouch] = useState(false);

  // Stereo audio test via Web Audio API
  const audioCtxRef = useRef<AudioContext | null>(null);
  const activeOscRef = useRef<OscillatorNode | null>(null);
  const [playingChannel, setPlayingChannel] = useState<
    'left' | 'right' | 'both' | 'sweep' | null
  >(null);

  // Sensor search
  const [sensorSearch, setSensorSearch] = useState('');

  useEffect(() => {
    if (screenTestIdx === null) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setScreenTestIdx(null);
      } else if (e.key === 'ArrowRight' || e.key === ' ') {
        e.preventDefault();
        setScreenTestIdx((prev) =>
          prev === null ? null : (prev + 1) % AMOLED_TEST_SLIDES.length
        );
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        setScreenTestIdx((prev) =>
          prev === null
            ? null
            : (prev - 1 + AMOLED_TEST_SLIDES.length) % AMOLED_TEST_SLIDES.length
        );
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [screenTestIdx]);

  const stopAudioTest = () => {
    if (activeOscRef.current) {
      try {
        activeOscRef.current.stop();
        activeOscRef.current.disconnect();
      } catch {
        // Ignore already stopped
      }
      activeOscRef.current = null;
    }
    setPlayingChannel(null);
  };

  useEffect(() => {
    return () => {
      stopAudioTest();
      if (audioCtxRef.current) {
        audioCtxRef.current.close().catch(() => undefined);
      }
    };
  }, []);

  const playStereoTone = (channel: 'left' | 'right' | 'both' | 'sweep') => {
    if (playingChannel === channel) {
      stopAudioTest();
      return;
    }
    stopAudioTest();

    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext })
          .webkitAudioContext;
      if (!audioCtxRef.current) {
        audioCtxRef.current = new AudioCtx();
      }
      const ctx = audioCtxRef.current;
      if (ctx.state === 'suspended') {
        void ctx.resume();
      }

      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const panner = ctx.createStereoPanner();

      osc.type = channel === 'sweep' ? 'sine' : 'triangle';
      const now = ctx.currentTime;

      if (channel === 'sweep') {
        osc.frequency.setValueAtTime(140, now);
        osc.frequency.exponentialRampToValueAtTime(3200, now + 3.2);
        panner.pan.setValueAtTime(0, now);
      } else {
        osc.frequency.setValueAtTime(
          channel === 'left' ? 440 : channel === 'right' ? 587.33 : 523.25,
          now
        );
        panner.pan.setValueAtTime(
          channel === 'left' ? -1 : channel === 'right' ? 1 : 0,
          now
        );
      }

      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.18, now + 0.06);
      gain.gain.setValueAtTime(0.18, now + 3.0);
      gain.gain.linearRampToValueAtTime(0.0001, now + 3.4);

      osc.connect(gain);
      gain.connect(panner);
      panner.connect(ctx.destination);

      osc.onended = () => {
        setPlayingChannel((prev) => (prev === channel ? null : prev));
      };

      activeOscRef.current = osc;
      setPlayingChannel(channel);
      osc.start(now);
      osc.stop(now + 3.45);
    } catch {
      notifyQuickProcess(
        'Audio Test Tidak Tersedia',
        'Memeriksa Web Audio API...',
        'Browser memblokir pemutaran audio.',
        'Pastikan tab tidak dalam mode mute.'
      );
    }
  };

  const filteredSensors = (sensors ?? []).filter((s) => {
    const q = sensorSearch.trim().toLowerCase();
    if (!q) return true;
    return (
      s.name.toLowerCase().includes(q) ||
      s.vendor.toLowerCase().includes(q) ||
      s.sensorType.toLowerCase().includes(q)
    );
  });

  const activeSlide =
    screenTestIdx !== null ? AMOLED_TEST_SLIDES[screenTestIdx] : null;

  return (
    <div className="space-y-5">
      {/* Fullscreen AMOLED Burn-In & Dead Pixel Overlay */}
      {activeSlide && (
        <div
          role="dialog"
          aria-modal="true"
          onClick={() =>
            setScreenTestIdx((prev) =>
              prev === null
                ? null
                : prev + 1 >= AMOLED_TEST_SLIDES.length
                ? null
                : prev + 1
            )
          }
          style={{ backgroundColor: activeSlide.bg }}
          className="fixed inset-0 z-[120] flex flex-col items-center justify-between p-6 cursor-pointer select-none"
        >
          <div className="w-full flex justify-end">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setScreenTestIdx(null);
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-black/70 text-white text-xs font-semibold border border-white/20"
            >
              <X className="w-3.5 h-3.5" />
              <span>Tutup (ESC)</span>
            </button>
          </div>

          <div
            className={`px-4 py-2.5 rounded-xl text-center space-y-1 ${
              activeSlide.darkText
                ? 'bg-black/15 text-slate-950'
                : 'bg-black/55 text-white'
            }`}
          >
            <div className="text-sm font-semibold">{activeSlide.label}</div>
            <div className="text-xs opacity-80">
              Slide {(screenTestIdx ?? 0) + 1} / {AMOLED_TEST_SLIDES.length} ·
              Klik layar untuk warna berikutnya
            </div>
          </div>

          <div className="h-4" />
        </div>
      )}

      {/* Section 1: Display, Multi-Touch & Stereo Speaker Tester */}
      <div className="border border-slate-800 bg-[#0D1018] rounded-xl p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3 pb-4 border-b border-slate-800/80">
          <div>
            <div className="flex flex-wrap items-center gap-x-2 text-xs text-slate-400">
              <span className="font-medium text-amber-400">
                Uji Fisik &amp; Kualitas Panel
              </span>
              <span aria-hidden="true">·</span>
              <span>AMOLED 90Hz · Dual Speaker · Haptic</span>
            </div>
            <h2 className="text-base sm:text-lg font-semibold text-slate-100 flex items-center gap-2 mt-1">
              <Monitor className="w-4 h-4 text-amber-400 shrink-0" />
              <span>
                Diagnostic Layar AMOLED, Sentuhan, Speaker Stereo &amp; Sensor HP
              </span>
            </h2>
            <p className="text-xs text-slate-400 mt-1 max-w-3xl leading-relaxed">
              Cocok untuk cek unit baru/bekas atau memantau kesehatan komponen: uji burn-in &amp; dead pixel warna solid penuh, tes sensitivitas grid sentuh, uji speaker kiri/kanan, getar, dan pindai seluruh sensor aktif via ADB.
            </p>
          </div>

          {isUsbConnected && (
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {(!deviceInfo || deviceInfo.isXiaomiFamily) && (
                <button
                  type="button"
                  disabled={isExecuting}
                  onClick={() =>
                    void onRunCommands('Buka Menu Engineering Test CIT Xiaomi', [
                      'am start -n com.miui.cit/.CitLauncherActivity 2>/dev/null || am start -a android.intent.action.DIAL -d "tel:*#*#6484#*#*"',
                    ])
                  }
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg bg-amber-400 text-slate-950 hover:bg-amber-300 transition-colors disabled:opacity-45 cursor-pointer whitespace-nowrap"
                >
                  <Smartphone className="w-3.5 h-3.5" />
                  <span>Menu CIT Xiaomi (*#*#6484#*#*)</span>
                </button>
              )}
              {deviceInfo?.detectedBrandId === 'samsung' && (
                <button
                  type="button"
                  disabled={isExecuting}
                  onClick={() =>
                    void onRunCommands('Buka Menu Diagnostik Samsung (*#0*#)', [
                      'am start -n com.sec.android.app.hwmoduletest/.HwModuleTest 2>/dev/null || am start -a android.intent.action.DIAL -d "tel:*%230*%23"',
                    ])
                  }
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg bg-amber-400 text-slate-950 hover:bg-amber-300 transition-colors disabled:opacity-45 cursor-pointer whitespace-nowrap"
                >
                  <Smartphone className="w-3.5 h-3.5" />
                  <span>Samsung HwTest (*#0*#)</span>
                </button>
              )}
              <button
                type="button"
                disabled={isExecuting}
                onClick={() =>
                  void onRunCommands('Buka Menu Info Radio & Baterai Universal', [
                    'am start -n com.android.settings/.TestingSettings 2>/dev/null || am start -n com.android.phone/.settings.RadioInfo 2>/dev/null || am start -a android.intent.action.DIAL -d "tel:*#*#4636#*#*"',
                  ])
                }
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-slate-700 bg-[#0B0E15] text-slate-200 hover:border-amber-400/70 transition-colors disabled:opacity-45 cursor-pointer whitespace-nowrap"
              >
                <Smartphone className="w-3.5 h-3.5 text-sky-400" />
                <span>Info Android (*#*#4636#*#*)</span>
              </button>
              <button
                type="button"
                disabled={isExecuting}
                onClick={() => void onTestVibration()}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-slate-700 bg-[#0B0E15] text-slate-200 hover:border-amber-400/70 transition-colors disabled:opacity-45 cursor-pointer whitespace-nowrap"
              >
                <Activity className="w-3.5 h-3.5 text-amber-400" />
                <span>Uji Getar HP</span>
              </button>
            </div>
          )}
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          {/* Card A: AMOLED Screen Test */}
          <div className="rounded-xl border border-slate-800 bg-[#090B10] p-4 space-y-3">
            <div className="flex items-center gap-2 text-xs font-semibold text-slate-100">
              <Eye className="w-4 h-4 text-amber-400 shrink-0" />
              <span>Cek Burn-In &amp; Dead Pixel Layar</span>
            </div>
            <p className="text-[11px] text-slate-400 leading-relaxed">
              Menampilkan warna RGB, putih, abu-abu 50%, dan hitam murni penuh layar untuk mendeteksi bayangan ikon/navigasi (burn-in) atau sub-pixel mati.
            </p>
            <div className="flex flex-wrap gap-1.5">
              {AMOLED_TEST_SLIDES.map((slide, idx) => (
                <button
                  key={slide.id}
                  type="button"
                  onClick={() => setScreenTestIdx(idx)}
                  title={slide.label}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border border-slate-700 bg-[#0D1018] hover:border-amber-400/70 text-[11px] text-slate-200 cursor-pointer"
                >
                  <span
                    className="w-3 h-3 rounded-sm border border-white/25 shrink-0"
                    style={{ backgroundColor: slide.bg }}
                  />
                  <span className="capitalize">{slide.id}</span>
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={() => setScreenTestIdx(0)}
              className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg bg-slate-100 text-slate-950 hover:bg-white transition-colors cursor-pointer"
            >
              <Play className="w-3.5 h-3.5" />
              <span>Mulai Tes Layar Penuh</span>
            </button>
          </div>

          {/* Card B: Touch Grid Diagnostic */}
          <div className="rounded-xl border border-slate-800 bg-[#090B10] p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-semibold text-slate-100">
                <Hand className="w-4 h-4 text-sky-400 shrink-0" />
                <span>Uji Grid Sentuhan Layar</span>
              </div>
              <button
                type="button"
                onClick={() => setTouchedCells(new Set())}
                className="text-[11px] font-mono text-slate-400 hover:text-amber-300 cursor-pointer"
              >
                Reset ({touchedCells.size}/32)
              </button>
            </div>
            <p className="text-[11px] text-slate-400">
              Usap seluruh kotak di bawah untuk memastikan tidak ada zona sentuh yang macet atau putus.
            </p>
            <div
              onPointerLeave={() => setIsDrawingTouch(false)}
              onPointerUp={() => setIsDrawingTouch(false)}
              className="grid grid-cols-8 gap-1 select-none touch-none"
            >
              {Array.from({ length: 32 }, (_, idx) => {
                const hit = touchedCells.has(idx);
                return (
                  <div
                    key={idx}
                    onPointerDown={() => {
                      setIsDrawingTouch(true);
                      setTouchedCells((prev) => {
                        const next = new Set(prev);
                        next.add(idx);
                        return next;
                      });
                    }}
                    onPointerEnter={() => {
                      if (!isDrawingTouch) return;
                      setTouchedCells((prev) => {
                        if (prev.has(idx)) return prev;
                        const next = new Set(prev);
                        next.add(idx);
                        return next;
                      });
                    }}
                    className={`h-6 rounded border transition-colors cursor-crosshair ${
                      hit
                        ? 'bg-emerald-400/80 border-emerald-300'
                        : 'bg-[#0D1018] border-slate-800 hover:border-slate-600'
                    }`}
                  />
                );
              })}
            </div>
          </div>

          {/* Card C: Stereo Speaker & Audio Sweep */}
          <div className="rounded-xl border border-slate-800 bg-[#090B10] p-4 space-y-3">
            <div className="flex items-center gap-2 text-xs font-semibold text-slate-100">
              <Volume2 className="w-4 h-4 text-emerald-400 shrink-0" />
              <span>Tes Speaker Stereo L/R &amp; Frekuensi</span>
            </div>
            <p className="text-[11px] text-slate-400 leading-relaxed">
              Uji keseimbangan speaker atas (earpiece) dan bawah, serta sapuan frekuensi 140Hz–3.2kHz untuk mengecek suara sember/pecah.
            </p>
            <div className="grid grid-cols-2 gap-2">
              {(
                [
                  { id: 'left', label: 'Kanal Kiri (L)' },
                  { id: 'right', label: 'Kanal Kanan (R)' },
                  { id: 'both', label: 'Stereo Penuh' },
                  { id: 'sweep', label: 'Sapuan 140–3.2kHz' },
                ] as const
              ).map((ch) => {
                const active = playingChannel === ch.id;
                return (
                  <button
                    key={ch.id}
                    type="button"
                    onClick={() => playStereoTone(ch.id)}
                    className={`inline-flex items-center justify-center gap-1.5 px-2.5 py-2 rounded-lg border text-xs font-medium transition-colors cursor-pointer ${
                      active
                        ? 'border-emerald-400 bg-emerald-400/15 text-emerald-300'
                        : 'border-slate-700 bg-[#0D1018] text-slate-200 hover:border-amber-400/60'
                    }`}
                  >
                    {active ? (
                      <Square className="w-3 h-3" />
                    ) : (
                      <Play className="w-3 h-3" />
                    )}
                    <span>{ch.label}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>

      {/* Section 2: Live ADB Sensorservice Inspector */}
      <div className="border border-slate-800 bg-[#0D1018] rounded-xl p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <h3 className="text-sm font-semibold text-slate-100 flex items-center gap-2">
              <Cpu className="w-4 h-4 text-amber-400 shrink-0" />
              <span>
                Inspektor Sensor Hardware Aktif (dumpsys sensorservice)
              </span>
            </h3>
            <p className="text-xs text-slate-400 mt-0.5">
              Membaca daftar sensor fisik &amp; virtual (Gyroscope, Accelerometer, Magnetometer, Proximity, Light) langsung dari chip {deviceInfo?.socDisplayName || 'SoC'} perangkat.
            </p>
          </div>

          {isUsbConnected ? (
            <button
              type="button"
              disabled={isExecuting}
              onClick={() => void onScanSensors()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg bg-amber-400 text-slate-950 hover:bg-amber-300 transition-colors disabled:opacity-45 cursor-pointer whitespace-nowrap self-start"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>{sensors ? 'Pindai Ulang Sensor' : 'Pindai Sensor HP'}</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={onConnectUsb}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg bg-amber-400 text-slate-950 hover:bg-amber-300 transition-colors cursor-pointer whitespace-nowrap self-start"
            >
              <Usb className="w-3.5 h-3.5" />
              <span>Hubungkan USB</span>
            </button>
          )}
        </div>

        {sensors && (
          <div className="space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div className="relative flex-1 max-w-md">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={sensorSearch}
                  onChange={(e) => setSensorSearch(e.target.value)}
                  placeholder="Cari sensor (gyro, accelerometer, proximity, stmicro)..."
                  className="w-full pl-8 pr-3 py-1.5 text-xs rounded-lg border border-slate-800 bg-[#090B10] text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-amber-400"
                />
              </div>
              <div className="text-xs font-mono tabular-nums text-slate-400">
                {filteredSensors.length} dari {sensors.length} sensor terdeteksi
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-2 max-h-72 overflow-y-auto pr-1">
              {filteredSensors.map((s) => (
                <div
                  key={`${s.name}-${s.vendor}`}
                  className="p-3 rounded-lg border border-slate-800 bg-[#090B10] space-y-1"
                >
                  <div className="text-xs font-semibold text-slate-100 truncate">
                    {s.name}
                  </div>
                  <div className="flex flex-wrap items-center gap-x-1.5 text-[11px] font-mono text-slate-400">
                    <span>Vendor: {s.vendor}</span>
                    <span aria-hidden="true">·</span>
                    <span className="text-amber-300 truncate">{s.sensorType}</span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
