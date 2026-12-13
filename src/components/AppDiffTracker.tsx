import React, { useEffect, useMemo, useState } from 'react';
import {
  Camera,
  Check,
  GitCompare,
  History,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  Trash2,
  Usb,
} from 'lucide-react';
import { PocoPackage } from '../data/pocoPackages';
import { sanitizePackageIdList } from '../utils/security';
import { useProcessNotification } from './ProcessNotificationContext';

export const APP_SNAPSHOTS_STORAGE_KEY = 'poco_debloat_app_snapshots_v1';

interface AppSnapshot {
  id: string;
  label: string;
  createdAt: number;
  totalCount: number;
  packages: string[];
}

interface AppDiffTrackerProps {
  isUsbConnected: boolean;
  isExecuting: boolean;
  installedPackages: Set<string> | null;
  userPackages: Set<string> | null;
  selectedIds: string[];
  curatedPackages: PocoPackage[];
  onConnectUsb: () => void;
  onRescan: () => void;
  onAddToQueue: (pkgId: string) => void;
  onRunCommands: (title: string, commands: string[]) => Promise<void> | void;
}

function loadSavedSnapshots(): AppSnapshot[] {
  try {
    const raw = localStorage.getItem(APP_SNAPSHOTS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (item): item is AppSnapshot =>
          Boolean(item) &&
          typeof item === 'object' &&
          typeof item.id === 'string' &&
          typeof item.label === 'string' &&
          typeof item.createdAt === 'number' &&
          Array.isArray(item.packages)
      )
      .slice(0, 15)
      .map((item) => {
        const cleanPkgs = sanitizePackageIdList(item.packages);
        return {
          id: item.id,
          label: item.label.trim().slice(0, 80) || 'Snapshot Aplikasi',
          createdAt: item.createdAt,
          totalCount: cleanPkgs.length,
          packages: cleanPkgs,
        };
      });
  } catch {
    return [];
  }
}

export const AppDiffTracker: React.FC<AppDiffTrackerProps> = ({
  isUsbConnected,
  isExecuting,
  installedPackages,
  userPackages,
  selectedIds,
  curatedPackages,
  onConnectUsb,
  onRescan,
  onAddToQueue,
  onRunCommands,
}) => {
  const { confirmAction, notifyQuickProcess } = useProcessNotification();
  const [snapshots, setSnapshots] = useState<AppSnapshot[]>(() =>
    loadSavedSnapshots()
  );
  const [selectedSnapshotId, setSelectedSnapshotId] = useState<string>(
    () => loadSavedSnapshots()[0]?.id ?? ''
  );
  const [snapshotName, setSnapshotName] = useState('');
  const [diffFilter, setDiffFilter] = useState<'all' | 'added' | 'removed'>('all');
  const [search, setSearch] = useState('');

  useEffect(() => {
    try {
      localStorage.setItem(APP_SNAPSHOTS_STORAGE_KEY, JSON.stringify(snapshots));
    } catch {
      // Ignore storage quota failure
    }
  }, [snapshots]);

  const curatedMap = useMemo(
    () => new Map(curatedPackages.map((p) => [p.id, p])),
    [curatedPackages]
  );

  const selectedSet = useMemo(() => new Set(selectedIds), [selectedIds]);

  const activeSnapshot = useMemo(
    () => snapshots.find((s) => s.id === selectedSnapshotId) ?? snapshots[0] ?? null,
    [snapshots, selectedSnapshotId]
  );

  const diffResult = useMemo(() => {
    if (!activeSnapshot || !installedPackages) {
      return { added: [] as string[], removed: [] as string[] };
    }
    const baseSet = new Set(activeSnapshot.packages);
    const added: string[] = [];
    const removed: string[] = [];

    installedPackages.forEach((pkgId) => {
      if (!baseSet.has(pkgId)) added.push(pkgId);
    });
    activeSnapshot.packages.forEach((pkgId) => {
      if (!installedPackages.has(pkgId)) removed.push(pkgId);
    });

    added.sort((a, b) => a.localeCompare(b));
    removed.sort((a, b) => a.localeCompare(b));
    return { added, removed };
  }, [activeSnapshot, installedPackages]);

  const visibleDiffItems = useMemo(() => {
    const combined: Array<{ pkgId: string; status: 'added' | 'removed' }> = [];
    if (diffFilter === 'all' || diffFilter === 'added') {
      diffResult.added.forEach((pkgId) =>
        combined.push({ pkgId, status: 'added' })
      );
    }
    if (diffFilter === 'all' || diffFilter === 'removed') {
      diffResult.removed.forEach((pkgId) =>
        combined.push({ pkgId, status: 'removed' })
      );
    }
    const q = search.trim().toLowerCase();
    if (!q) return combined;
    return combined.filter(({ pkgId }) => {
      const curated = curatedMap.get(pkgId);
      return (
        pkgId.toLowerCase().includes(q) ||
        (curated?.name.toLowerCase().includes(q) ?? false)
      );
    });
  }, [diffResult, diffFilter, search, curatedMap]);

  const handleSaveSnapshot = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!installedPackages || installedPackages.size === 0) return;

    const defaultLabel = `Snapshot ${new Date().toLocaleDateString('id-ID', {
      day: '2-digit',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
    })}`;
    const label = (snapshotName.trim() || defaultLabel).slice(0, 80);

    const confirmed = await confirmAction({
      title: 'Simpan Snapshot Daftar Aplikasi HP?',
      message: `Sebanyak ${installedPackages.size} paket yang saat ini terpasang di perangkat Android akan disimpan sebagai titik pembanding "${label}".`,
      confirmLabel: 'Simpan Snapshot',
    });
    if (!confirmed) return;

    const cleanList = sanitizePackageIdList(Array.from(installedPackages));
    const nextSnap: AppSnapshot = {
      id: `snap-${Date.now()}`,
      label,
      createdAt: Date.now(),
      totalCount: cleanList.length,
      packages: cleanList,
    };

    setSnapshots((prev) => [nextSnap, ...prev].slice(0, 15));
    setSelectedSnapshotId(nextSnap.id);
    setSnapshotName('');
    notifyQuickProcess(
      'Simpan Snapshot Aplikasi',
      `Merekam ${cleanList.length} paket...`,
      'Menyimpan ke penyimpanan lokal...',
      `Snapshot "${label}" berhasil disimpan.`
    );
  };

  const handleDeleteSnapshot = async (snap: AppSnapshot) => {
    const confirmed = await confirmAction({
      title: 'Hapus Snapshot Ini?',
      message: `Snapshot "${snap.label}" (${snap.totalCount} paket) akan dihapus dari penyimpanan lokal browser.`,
      confirmLabel: 'Hapus Snapshot',
      tone: 'danger',
    });
    if (!confirmed) return;

    const remaining = snapshots.filter((s) => s.id !== snap.id);
    setSnapshots(remaining);
    if (selectedSnapshotId === snap.id) {
      setSelectedSnapshotId(remaining[0]?.id ?? '');
    }
    notifyQuickProcess(
      'Hapus Snapshot',
      `Menghapus ${snap.label}...`,
      'Memperbarui daftar snapshot...',
      'Snapshot berhasil dihapus.'
    );
  };

  return (
    <div className="p-4 sm:p-5 space-y-5">
      {/* Header & Save Snapshot Form */}
      <div className="p-4 rounded-xl border border-slate-800 bg-[#0D1018] space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
          <div>
            <div className="flex items-center gap-2 text-sm font-semibold text-slate-100">
              <GitCompare className="w-4 h-4 text-amber-400" />
              <span>Pemantau Perubahan Aplikasi (App Diff &amp; Update Tracker)</span>
            </div>
            <p className="text-xs text-slate-400 mt-1 max-w-2xl leading-relaxed">
              Simpan potret daftar aplikasi saat ini sebelum atau sesudah update MIUI/HyperOS, lalu lacak aplikasi baru, bloatware yang diam-diam muncul lagi, atau paket yang terhapus.
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {isUsbConnected ? (
              <button
                type="button"
                disabled={isExecuting}
                onClick={onRescan}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-slate-700 bg-[#0B0E15] text-slate-200 hover:border-amber-400/70 transition-colors cursor-pointer disabled:opacity-50 whitespace-nowrap"
              >
                <RefreshCw className="w-3.5 h-3.5 text-amber-400" />
                <span>Pindai Ulang HP</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={onConnectUsb}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg bg-amber-400 text-slate-950 hover:bg-amber-300 transition-colors cursor-pointer whitespace-nowrap"
              >
                <Usb className="w-3.5 h-3.5" />
                <span>Hubungkan USB</span>
              </button>
            )}
          </div>
        </div>

        <form
          onSubmit={handleSaveSnapshot}
          className="flex flex-col sm:flex-row gap-2.5 pt-3 border-t border-slate-800/80"
        >
          <input
            type="text"
            value={snapshotName}
            onChange={(e) => setSnapshotName(e.target.value)}
            placeholder="Nama snapshot (misal: Sebelum Update HyperOS 1.0.5)..."
            aria-label="Nama snapshot aplikasi"
            className="flex-1 px-3 py-2 text-xs bg-[#080A0F] border border-slate-800 rounded-lg text-slate-100 placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-amber-400"
          />
          <button
            type="submit"
            disabled={!isUsbConnected || !installedPackages || isExecuting}
            className="inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg bg-amber-400 text-slate-950 hover:bg-amber-300 transition-colors disabled:opacity-45 cursor-pointer whitespace-nowrap"
          >
            <Camera className="w-3.5 h-3.5" />
            <span>
              Simpan Snapshot ({installedPackages ? installedPackages.size : 0} Paket)
            </span>
          </button>
        </form>
      </div>

      {/* Saved Snapshots Picker */}
      <div className="space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-200">
            <History className="w-3.5 h-3.5 text-amber-400" />
            <span>Snapshot Tersimpan ({snapshots.length}/15)</span>
          </div>
          {snapshots.length > 0 && activeSnapshot && (
            <span className="text-[11px] text-slate-400">
              Membandingkan terhadap: <strong className="text-slate-200">{activeSnapshot.label}</strong>
            </span>
          )}
        </div>

        {snapshots.length === 0 ? (
          <div className="p-6 rounded-xl border border-dashed border-slate-800 bg-[#0D1018] text-center space-y-1.5">
            <p className="text-xs font-semibold text-slate-200">
              Belum ada snapshot pembanding tersimpan.
            </p>
            <p className="text-[11px] text-slate-400 max-w-md mx-auto leading-relaxed">
              Hubungkan perangkat Android via USB lalu klik &ldquo;Simpan Snapshot&rdquo; untuk merekam kondisi paket aplikasi saat ini.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
            {snapshots.map((snap) => {
              const isSelected = activeSnapshot?.id === snap.id;
              return (
                <div
                  key={snap.id}
                  className={`p-3 rounded-xl border transition-colors flex items-start justify-between gap-2 ${
                    isSelected
                      ? 'border-amber-400 bg-amber-400/[0.08]'
                      : 'border-slate-800 bg-[#0D1018] hover:border-slate-700'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => setSelectedSnapshotId(snap.id)}
                    className="text-left min-w-0 flex-1 cursor-pointer"
                  >
                    <div className="text-xs font-semibold text-slate-100 truncate">
                      {snap.label}
                    </div>
                    <div className="text-[11px] text-slate-400 mt-0.5 tabular-nums">
                      {snap.totalCount} paket ·{' '}
                      {new Date(snap.createdAt).toLocaleString('id-ID', {
                        day: '2-digit',
                        month: 'short',
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDeleteSnapshot(snap)}
                    title="Hapus snapshot ini"
                    className="p-1.5 text-slate-500 hover:text-red-400 rounded-md transition-colors cursor-pointer shrink-0"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Comparison Results */}
      {activeSnapshot && (
        <div className="space-y-4">
          {!installedPackages ? (
            <div className="p-5 rounded-xl border border-dashed border-slate-700 bg-[#0D1018] text-center space-y-2">
              <p className="text-xs font-semibold text-slate-200">
                Hubungkan USB untuk Membandingkan Kondisi HP Saat Ini
              </p>
              <p className="text-[11px] text-slate-400 max-w-md mx-auto">
                Snapshot &ldquo;{activeSnapshot.label}&rdquo; ({activeSnapshot.totalCount} paket) siap dibandingkan segera setelah perangkat Android terhubung.
              </p>
            </div>
          ) : (
            <>
              {/* Metrics Row */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="p-3.5 rounded-xl border border-slate-800 bg-[#0D1018]">
                  <div className="text-[11px] text-slate-400">Paket di Snapshot</div>
                  <div className="text-lg font-bold text-slate-100 tabular-nums mt-0.5">
                    {activeSnapshot.totalCount}
                  </div>
                </div>
                <div className="p-3.5 rounded-xl border border-slate-800 bg-[#0D1018]">
                  <div className="text-[11px] text-slate-400">Terpasang Saat Ini</div>
                  <div className="text-lg font-bold text-slate-100 tabular-nums mt-0.5">
                    {installedPackages.size}
                  </div>
                </div>
                <div className="p-3.5 rounded-xl border border-amber-400/30 bg-amber-400/[0.06]">
                  <div className="text-[11px] text-amber-300">Baru / Muncul Lagi</div>
                  <div className="text-lg font-bold text-amber-400 tabular-nums mt-0.5">
                    +{diffResult.added.length}
                  </div>
                </div>
                <div className="p-3.5 rounded-xl border border-emerald-500/30 bg-emerald-500/[0.06]">
                  <div className="text-[11px] text-emerald-300">Dihapus / Hilang</div>
                  <div className="text-lg font-bold text-emerald-400 tabular-nums mt-0.5">
                    -{diffResult.removed.length}
                  </div>
                </div>
              </div>

              {/* Filter & Search Bar */}
              <div className="flex flex-col sm:flex-row sm:items-center gap-3">
                <div className="relative flex-1">
                  <Search className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Cari perubahan package ID atau nama aplikasi..."
                    className="w-full pl-8 pr-3 py-2 text-xs bg-[#0B0E15] border border-slate-800 rounded-lg text-slate-100 placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-amber-400"
                  />
                </div>
                <div className="inline-flex p-1 bg-[#0B0E15] border border-slate-800 rounded-lg self-start">
                  <button
                    type="button"
                    onClick={() => setDiffFilter('all')}
                    className={`px-2.5 py-1.5 text-[11px] font-semibold rounded transition-colors cursor-pointer ${
                      diffFilter === 'all'
                        ? 'bg-amber-400 text-slate-950'
                        : 'text-slate-400 hover:text-slate-100'
                    }`}
                  >
                    Semua ({diffResult.added.length + diffResult.removed.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setDiffFilter('added')}
                    className={`px-2.5 py-1.5 text-[11px] font-semibold rounded transition-colors cursor-pointer ${
                      diffFilter === 'added'
                        ? 'bg-amber-400 text-slate-950'
                        : 'text-slate-400 hover:text-slate-100'
                    }`}
                  >
                    Baru (+{diffResult.added.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setDiffFilter('removed')}
                    className={`px-2.5 py-1.5 text-[11px] font-semibold rounded transition-colors cursor-pointer ${
                      diffFilter === 'removed'
                        ? 'bg-amber-400 text-slate-950'
                        : 'text-slate-400 hover:text-slate-100'
                    }`}
                  >
                    Dihapus (-{diffResult.removed.length})
                  </button>
                </div>
              </div>

              {/* Diff List */}
              {visibleDiffItems.length === 0 ? (
                <div className="p-8 rounded-xl border border-slate-800 bg-[#0D1018] text-center">
                  <p className="text-xs font-semibold text-slate-200">
                    {diffResult.added.length === 0 && diffResult.removed.length === 0
                      ? 'Tidak ada perubahan paket dibanding snapshot terpilih.'
                      : 'Tidak ada item perubahan yang cocok dengan filter pencarian.'}
                  </p>
                  <p className="text-[11px] text-slate-400 mt-1">
                    Daftar aplikasi di HP identik dengan snapshot &ldquo;{activeSnapshot.label}&rdquo;.
                  </p>
                </div>
              ) : (
                <div className="divide-y divide-slate-800/80 rounded-xl border border-slate-800 bg-[#0D1018] max-h-[460px] overflow-y-auto">
                  {visibleDiffItems.map(({ pkgId, status }) => {
                    const curated = curatedMap.get(pkgId);
                    const isCritical = curated?.safety === 'critical';
                    const isQueued = selectedSet.has(pkgId);
                    const isUserApp = userPackages ? userPackages.has(pkgId) : false;

                    return (
                      <div
                        key={`${status}-${pkgId}`}
                        className="px-4 py-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5 hover:bg-slate-800/25"
                      >
                        <div className="min-w-0 space-y-0.5">
                          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                            <span
                              className={`text-[11px] font-semibold ${
                                status === 'added'
                                  ? 'text-amber-400'
                                  : 'text-emerald-400'
                              }`}
                            >
                              {status === 'added'
                                ? '+ Baru / Muncul Kembali'
                                : '- Dihapus / Nonaktif'}
                            </span>
                            <span className="text-xs font-semibold text-slate-100">
                              {curated?.name ?? pkgId}
                            </span>
                            {isUserApp && (
                              <span className="text-[11px] text-sky-400">
                                · Aplikasi Pengguna
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] font-mono text-slate-400 break-all">
                            {pkgId}
                          </div>
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          {status === 'added' ? (
                            isCritical ? (
                              <span className="text-[11px] font-medium text-red-400">
                                Komponen Kritis
                              </span>
                            ) : isQueued ? (
                              <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-400">
                                <Check className="w-3.5 h-3.5" />
                                <span>Di Antrean</span>
                              </span>
                            ) : (
                              <button
                                type="button"
                                onClick={() => onAddToQueue(pkgId)}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-semibold rounded-md bg-amber-400 text-slate-950 hover:bg-amber-300 transition-colors cursor-pointer whitespace-nowrap"
                              >
                                <Plus className="w-3 h-3" />
                                <span>+ Debloat</span>
                              </button>
                            )
                          ) : (
                            <button
                              type="button"
                              disabled={!isUsbConnected || isExecuting}
                              onClick={() =>
                                onRunCommands(`Pulihkan Paket: ${pkgId}`, [
                                  `cmd package install-existing ${pkgId}`,
                                  `pm enable ${pkgId}`,
                                ])
                              }
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-semibold rounded-md border border-emerald-500/40 bg-emerald-500/10 text-emerald-300 hover:bg-emerald-500/20 transition-colors disabled:opacity-45 cursor-pointer whitespace-nowrap"
                            >
                              <RotateCcw className="w-3 h-3" />
                              <span>Pulihkan ke HP</span>
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </>
          )}
        </div>
      )}
    </div>
  );
};
