import React, { useEffect, useState } from 'react';
import {
  Camera,
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  Download,
  History,
  RotateCcw,
  Trash2,
  Usb,
} from 'lucide-react';
import {
  buildRestoreCommandsFromSnapshot,
  SystemSettingsSnapshot,
} from '../utils/webAdb';
import { downloadTextFile } from '../utils/scriptGenerator';
import { useProcessNotification } from './ProcessNotificationContext';

export const SYSTEM_SNAPSHOTS_STORAGE_KEY = 'poco_system_snapshots_v1';
const SNAPSHOT_SYNC_EVENT = 'poco-system-snapshot-updated';

export function loadSystemSnapshots(): SystemSettingsSnapshot[] {
  try {
    const raw = localStorage.getItem(SYSTEM_SNAPSHOTS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (item): item is SystemSettingsSnapshot =>
          Boolean(item) &&
          typeof item === 'object' &&
          typeof item.id === 'string' &&
          typeof item.capturedAtMs === 'number'
      )
      .slice(0, 12);
  } catch {
    return [];
  }
}

export function saveSystemSnapshotEntry(snap: SystemSettingsSnapshot): void {
  const existing = loadSystemSnapshots().filter((item) => item.id !== snap.id);
  const next = [snap, ...existing].slice(0, 12);
  try {
    localStorage.setItem(SYSTEM_SNAPSHOTS_STORAGE_KEY, JSON.stringify(next));
    window.dispatchEvent(new CustomEvent(SNAPSHOT_SYNC_EVENT));
  } catch {
    // Ignore quota errors
  }
}

interface SystemSnapshotPanelProps {
  isUsbConnected: boolean;
  isExecuting: boolean;
  onConnectUsb: () => void;
  onCaptureSnapshot: (
    customLabel?: string
  ) => Promise<SystemSettingsSnapshot | null>;
  onRestoreSnapshot: (snap: SystemSettingsSnapshot) => Promise<void> | void;
}

export const SystemSnapshotPanel: React.FC<SystemSnapshotPanelProps> = ({
  isUsbConnected,
  isExecuting,
  onConnectUsb,
  onCaptureSnapshot,
  onRestoreSnapshot,
}) => {
  const { confirmAction, notifyQuickProcess } = useProcessNotification();
  const [snapshots, setSnapshots] = useState<SystemSettingsSnapshot[]>(() =>
    loadSystemSnapshots()
  );
  const [labelInput, setLabelInput] = useState('');
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  useEffect(() => {
    const sync = () => {
      setSnapshots(loadSystemSnapshots());
    };
    window.addEventListener(SNAPSHOT_SYNC_EVENT, sync);
    window.addEventListener('storage', sync);
    return () => {
      window.removeEventListener(SNAPSHOT_SYNC_EVENT, sync);
      window.removeEventListener('storage', sync);
    };
  }, []);

  const persistSnapshots = (next: SystemSettingsSnapshot[]) => {
    setSnapshots(next);
    try {
      localStorage.setItem(SYSTEM_SNAPSHOTS_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Ignore quota errors
    }
  };

  const handleCapture = async () => {
    const snap = await onCaptureSnapshot(labelInput.trim() || undefined);
    if (snap) {
      saveSystemSnapshotEntry(snap);
      setSnapshots(loadSystemSnapshots());
      setLabelInput('');
      setExpandedId(snap.id);
    }
  };

  const handleRestore = async (snap: SystemSettingsSnapshot) => {
    const cmds = buildRestoreCommandsFromSnapshot(snap);
    const confirmed = await confirmAction({
      title: `Pulihkan "${snap.label}"?`,
      message: `Sebanyak ${cmds.length} perintah ADB akan dijalankan untuk mengembalikan DPI, resolusi, refresh rate, animasi, Private DNS, dan governor CPU seperti saat snapshot diambil.`,
      details: cmds.map((c) => `adb shell ${c}`).join('\n'),
      confirmLabel: 'Pulihkan Pengaturan Sekarang',
    });
    if (!confirmed) return;
    await onRestoreSnapshot(snap);
  };

  const handleCopyScript = async (snap: SystemSettingsSnapshot) => {
    const cmds = buildRestoreCommandsFromSnapshot(snap);
    const text = cmds.map((c) => `adb shell ${c}`).join('\n');
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(snap.id);
      setTimeout(() => setCopiedId(null), 1800);
      notifyQuickProcess(
        'Salin Skrip Rollback',
        'Menyusun skrip pemulihan...',
        'Menyalin ke clipboard...',
        `Skrip pemulihan "${snap.label}" berhasil disalin.`
      );
    } catch {
      // Ignore clipboard failure
    }
  };

  const handleDownloadScript = (
    snap: SystemSettingsSnapshot,
    ext: 'bat' | 'sh'
  ) => {
    const cmds = buildRestoreCommandsFromSnapshot(snap);
    const content =
      ext === 'bat'
        ? [
            '@echo off',
            `REM Rollback Snapshot: ${snap.label} (${snap.capturedAtLabel})`,
            ...cmds.map((c) => `adb shell "${c.replace(/"/g, '\\"')}"`),
            'echo Selesai memulihkan pengaturan perangkat Android.',
            'pause',
          ].join('\r\n')
        : [
            '#!/usr/bin/env bash',
            `# Rollback Snapshot: ${snap.label} (${snap.capturedAtLabel})`,
            ...cmds.map((c) => `adb shell '${c.replace(/'/g, "'\\''")}'`),
            'echo "Selesai memulihkan pengaturan perangkat Android."',
          ].join('\n');

    const safeSlug = snap.label
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/(^-|-$)/g, '');
    downloadTextFile(
      `rollback-${safeSlug || snap.id}.${ext}`,
      content
    );
  };

  return (
    <div className="border border-slate-800 bg-[#0D1018] rounded-xl p-5 space-y-4">
      <div className="flex flex-col lg:flex-row lg:items-start lg:justify-between gap-3 pb-3 border-b border-slate-800/80">
        <div>
          <div className="flex flex-wrap items-center gap-x-2 text-xs text-slate-400">
            <span className="inline-flex items-center gap-1.5 font-medium text-amber-300">
              <History className="w-3.5 h-3.5" />
              <span>Snapshot &amp; Restore Pengaturan Sistem</span>
            </span>
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums text-slate-300">
              {snapshots.length}/12 snapshot tersimpan
            </span>
          </div>
          <h2 className="text-base font-semibold text-slate-100 mt-1">
            Cadangkan &amp; Pulihkan Setelan Layar, Refresh Rate, Animasi &amp; DNS
          </h2>
          <p className="text-xs text-slate-400 mt-1 max-w-3xl leading-relaxed">
            Simpan kondisi pengaturan HP saat ini (DPI, resolusi, refresh rate, skala animasi, Speed Mode, DNS pribadi, pemindaian Wi-Fi/BLE) sebelum bereksperimen agar bisa langsung dipulihkan dalam satu klik.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <input
            type="text"
            value={labelInput}
            onChange={(e) => setLabelInput(e.target.value)}
            placeholder="Label opsional (mis. Standar Harian)"
            className="px-3 py-2 text-xs bg-[#0B0E15] border border-slate-800 rounded-lg text-slate-100 w-52 focus:outline-none focus:ring-2 focus:ring-amber-400"
          />
          {!isUsbConnected ? (
            <button
              type="button"
              onClick={onConnectUsb}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg bg-amber-400 text-slate-950 hover:bg-amber-300 transition-colors cursor-pointer whitespace-nowrap"
            >
              <Usb className="w-3.5 h-3.5" />
              <span>Hubungkan USB</span>
            </button>
          ) : (
            <button
              type="button"
              disabled={isExecuting}
              onClick={() => void handleCapture()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg bg-amber-400 text-slate-950 hover:bg-amber-300 transition-colors cursor-pointer disabled:opacity-45 whitespace-nowrap"
            >
              <Camera className="w-3.5 h-3.5" />
              <span>Ambil Snapshot Sekarang</span>
            </button>
          )}
        </div>
      </div>

      {snapshots.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-800 bg-[#0B0E15] py-7 px-4 text-center text-xs text-slate-400">
          Belum ada snapshot pengaturan sistem. Klik <strong className="text-amber-300">Ambil Snapshot Sekarang</strong> sebelum menerapkan tweak gaming atau DPI baru agar Anda selalu memiliki titik balik yang akurat.
        </div>
      ) : (
        <div className="space-y-2.5">
          {snapshots.map((snap) => {
            const cmds = buildRestoreCommandsFromSnapshot(snap);
            const isExpanded = expandedId === snap.id;
            return (
              <div
                key={snap.id}
                className="rounded-xl border border-slate-800 bg-[#0B0E15] p-3.5 space-y-2.5"
              >
                <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-2.5">
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-x-2">
                      <span className="text-sm font-semibold text-slate-100">
                        {snap.label}
                      </span>
                      <span className="text-[11px] font-mono text-slate-400">
                        {snap.capturedAtLabel}
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] font-mono tabular-nums text-slate-300">
                      <span>
                        DPI: {snap.overrideDensity ?? snap.physicalDensity ?? 'Bawaan'}
                      </span>
                      <span>·</span>
                      <span>
                        Resolusi: {snap.overrideSize ?? snap.physicalSize ?? 'FHD+'}
                      </span>
                      <span>·</span>
                      <span>
                        Refresh: {snap.peakRefreshRate ?? snap.userRefreshRate ?? 'Auto'}Hz
                      </span>
                      <span>·</span>
                      <span>
                        Animasi: {snap.windowAnimationScale ?? 1}x
                      </span>
                      <span>·</span>
                      <span>
                        DNS:{' '}
                        {snap.privateDnsMode === 'hostname'
                          ? snap.privateDnsSpecifier ?? 'Custom'
                          : snap.privateDnsMode ?? 'Auto'}
                      </span>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                    {isUsbConnected && (
                      <button
                        type="button"
                        disabled={isExecuting}
                        onClick={() => void handleRestore(snap)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold rounded-lg bg-emerald-400 text-slate-950 hover:bg-emerald-300 transition-colors cursor-pointer disabled:opacity-45 whitespace-nowrap"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        <span>Pulihkan</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => void handleCopyScript(snap)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-lg border border-slate-700 bg-[#12161F] text-slate-200 hover:border-slate-500 cursor-pointer whitespace-nowrap"
                    >
                      {copiedId === snap.id ? (
                        <>
                          <Check className="w-3.5 h-3.5 text-emerald-400" />
                          <span>Tersalin</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5" />
                          <span>Salin</span>
                        </>
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDownloadScript(snap, 'bat')}
                      className="inline-flex items-center gap-1 px-2 py-1.5 text-[11px] font-mono rounded-lg border border-slate-700 bg-[#12161F] text-slate-300 hover:border-amber-400/60 cursor-pointer"
                    >
                      <Download className="w-3 h-3" />
                      <span>.bat</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDownloadScript(snap, 'sh')}
                      className="inline-flex items-center gap-1 px-2 py-1.5 text-[11px] font-mono rounded-lg border border-slate-700 bg-[#12161F] text-slate-300 hover:border-amber-400/60 cursor-pointer"
                    >
                      <Download className="w-3 h-3" />
                      <span>.sh</span>
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setExpandedId((prev) =>
                          prev === snap.id ? null : snap.id
                        )
                      }
                      aria-label="Lihat detail skrip pemulihan"
                      className="inline-flex items-center p-1.5 text-slate-400 hover:text-slate-100 rounded-lg border border-slate-800 cursor-pointer"
                    >
                      {isExpanded ? (
                        <ChevronUp className="w-3.5 h-3.5" />
                      ) : (
                        <ChevronDown className="w-3.5 h-3.5" />
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        persistSnapshots(
                          snapshots.filter((item) => item.id !== snap.id)
                        )
                      }
                      aria-label={`Hapus snapshot ${snap.label}`}
                      className="inline-flex items-center p-1.5 text-slate-400 hover:text-red-400 rounded-lg border border-slate-800 hover:border-red-400/40 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                {isExpanded && (
                  <pre className="p-3 rounded-lg bg-[#07090D] border border-slate-800 text-[11px] font-mono text-amber-200 overflow-x-auto max-h-44">
                    {cmds.map((c) => `adb shell ${c}`).join('\n')}
                  </pre>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
