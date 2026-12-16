import React, { useCallback, useEffect, useState } from 'react';
import { User } from 'firebase/auth';
import { AnimatePresence, MotionConfig, motion } from 'motion/react';
import {
  Check,
  Cloud,
  CloudDownload,
  CloudUpload,
  Layers,
  LogIn,
  LogOut,
  Palette,
  RefreshCw,
  Sliders,
  Trash2,
  X,
} from 'lucide-react';
import { DeviceModel, PocoPackage } from '../data/pocoPackages';
import {
  signInWithGoogleCloud,
  signOutGoogleCloud,
  subscribeFirebaseAuth,
} from '../firebase';
import {
  CloudProfileRecord,
  deleteUserCloudProfile,
  listUserCloudProfiles,
  loadPerAppDisplayRules,
  PerAppDisplayRule,
  saveUserCloudProfile,
} from '../utils/cloudProfileSync';
import { SystemSettingsSnapshot } from '../utils/webAdb';
import { useChargeLimit80 } from './ChargeLimit80Control';
import { useProcessNotification } from './ProcessNotificationContext';
import { PulsingIndicatorDot } from './TelemetryMotionPrimitives';

const SAVED_THEMES_STORAGE_KEY = 'poco_saved_custom_themes_v1';
const SYSTEM_SNAPSHOTS_STORAGE_KEY = 'poco_system_snapshots_v1';

export interface CloudRestoreScope {
  debloat: boolean;
  themes: boolean;
  perApp: boolean;
  snapshotsAndBattery: boolean;
}

interface CloudProfileSyncModalProps {
  isOpen: boolean;
  onClose: () => void;
  model: DeviceModel;
  selectedIds: string[];
  customPackages: PocoPackage[];
  completedAdSteps: string[];
  autoBackupBeforeUninstall: boolean;
  onApplyCloudProfile: (
    profile: CloudProfileRecord,
    scope?: CloudRestoreScope
  ) => void;
}

type ModalTab = 'backup' | 'restore';

function readLocalArray<T>(key: string): T[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as T[]) : [];
  } catch {
    return [];
  }
}

function getThemeAccentColor(theme: Record<string, unknown>): string | null {
  const candidate =
    typeof theme.accentHex === 'string'
      ? theme.accentHex
      : typeof theme.seedHex === 'string'
      ? theme.seedHex
      : null;
  if (candidate && /^#[0-9A-Fa-f]{6}$/.test(candidate)) {
    return candidate;
  }
  return null;
}

export const CloudProfileSyncModal: React.FC<CloudProfileSyncModalProps> = ({
  isOpen,
  onClose,
  model,
  selectedIds,
  customPackages,
  completedAdSteps,
  autoBackupBeforeUninstall,
  onApplyCloudProfile,
}) => {
  const { confirmAction, notifyQuickProcess } = useProcessNotification();
  const [chargeLimit80] = useChargeLimit80();

  const [activeTab, setActiveTab] = useState<ModalTab>('backup');
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [profiles, setProfiles] = useState<CloudProfileRecord[]>([]);
  const [selectedProfileId, setSelectedProfileId] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [isSyncing, setIsSyncing] = useState(false);
  const [profileName, setProfileName] = useState(() =>
    model === 'universal'
      ? 'Profil Android Universal'
      : `POCO M4 Pro (${model.toUpperCase()})`
  );
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  // Local snapshot of themes, system snapshots, and per-app rules refreshed on open
  const [localThemes, setLocalThemes] = useState<Record<string, unknown>[]>([]);
  const [localSnapshots, setLocalSnapshots] = useState<SystemSettingsSnapshot[]>(
    []
  );
  const [localPerAppRules, setLocalPerAppRules] = useState<PerAppDisplayRule[]>(
    []
  );

  // Selective backup toggles
  const [backupScope, setBackupScope] = useState<CloudRestoreScope>({
    debloat: true,
    themes: true,
    perApp: true,
    snapshotsAndBattery: true,
  });

  // Selective restore toggles
  const [restoreScope, setRestoreScope] = useState<CloudRestoreScope>({
    debloat: true,
    themes: true,
    perApp: true,
    snapshotsAndBattery: true,
  });

  const refreshLocalInventory = useCallback(() => {
    setLocalThemes(readLocalArray<Record<string, unknown>>(SAVED_THEMES_STORAGE_KEY));
    setLocalSnapshots(
      readLocalArray<SystemSettingsSnapshot>(SYSTEM_SNAPSHOTS_STORAGE_KEY)
    );
    setLocalPerAppRules(loadPerAppDisplayRules());
  }, []);

  useEffect(() => {
    if (!isOpen) return;
    refreshLocalInventory();
    setErrorMsg(null);
    setSuccessMsg(null);
  }, [isOpen, refreshLocalInventory]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isOpen) {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  useEffect(() => {
    const unsub = subscribeFirebaseAuth((nextUser, ready) => {
      setUser(nextUser);
      setAuthReady(ready);
    });
    return unsub;
  }, []);

  const refreshProfiles = useCallback(async (uid: string) => {
    setIsLoading(true);
    setErrorMsg(null);
    try {
      const list = await listUserCloudProfiles(uid);
      setProfiles(list);
      setSelectedProfileId((prev) => {
        if (prev && list.some((p) => p.id === prev)) return prev;
        return list[0]?.id ?? null;
      });
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Gagal memuat daftar profil dari Firebase Firestore.'
      );
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!isOpen) return;
    if (!authReady || !user) {
      setProfiles([]);
      setSelectedProfileId(null);
      return;
    }
    void refreshProfiles(user.uid);
  }, [isOpen, authReady, user, refreshProfiles]);

  const handleSignIn = async () => {
    setErrorMsg(null);
    try {
      await signInWithGoogleCloud();
      notifyQuickProcess(
        'Masuk Cloud Sync',
        'Menghubungkan akun Google ke Firebase...',
        'Memverifikasi sesi...',
        'Berhasil masuk untuk cadangan & sinkronisasi lintas perangkat.'
      );
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Gagal masuk dengan akun Google.'
      );
    }
  };

  const handleSignOut = async () => {
    setErrorMsg(null);
    setSuccessMsg(null);
    await signOutGoogleCloud();
  };

  const handleSaveToCloud = async (
    existingId?: string,
    existingName?: string
  ) => {
    if (!user) return;
    const hasAnySelection =
      backupScope.debloat ||
      backupScope.themes ||
      backupScope.perApp ||
      backupScope.snapshotsAndBattery;

    if (!hasAnySelection) {
      setErrorMsg(
        'Pilih minimal satu kategori data untuk dicadangkan ke Cloud.'
      );
      return;
    }

    const targetName =
      (existingName ?? profileName).trim() || 'Profil Android Saya';

    const confirmed = await confirmAction({
      title: existingId
        ? `Perbarui Cadangan Cloud "${targetName}"?`
        : `Simpan Cadangan Cloud "${targetName}"?`,
      message:
        'Konfigurasi terpilih akan diunggah ke Firebase Firestore agar bisa dipulihkan dari komputer atau browser mana pun.',
      details: `${backupScope.debloat ? selectedIds.length : 0} paket debloat · ${backupScope.themes ? localThemes.length : 0} tema · ${backupScope.perApp ? localPerAppRules.length : 0} override per-app`,
      confirmLabel: existingId ? 'Perbarui Cloud' : 'Cadangkan ke Cloud',
    });
    if (!confirmed) return;

    setIsSyncing(true);
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      const savedId = await saveUserCloudProfile({
        profileId: existingId,
        name: targetName,
        deviceModel: model,
        selectedIds: backupScope.debloat ? selectedIds : [],
        customPackages: backupScope.debloat ? customPackages : [],
        completedAdSteps: backupScope.debloat ? completedAdSteps : [],
        savedThemes: backupScope.themes ? localThemes : [],
        perAppRules: backupScope.perApp ? localPerAppRules : [],
        systemSnapshots: backupScope.snapshotsAndBattery ? localSnapshots : [],
        chargeLimit80: backupScope.snapshotsAndBattery ? chargeLimit80 : false,
        autoBackupBeforeUninstall,
      });
      await refreshProfiles(user.uid);
      setSelectedProfileId(savedId);
      setSuccessMsg(
        `Profil "${targetName}" tersinkron ke Firestore (${new Date().toLocaleTimeString('id-ID')}).`
      );
      notifyQuickProcess(
        'Backup Cloud Selesai',
        `Mengunggah "${targetName}" ke Firestore...`,
        'Menyimpan konfigurasi lintas perangkat...',
        `Profil "${targetName}" berhasil dicadangkan ke Cloud.`
      );
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Gagal menyimpan cadangan ke Firebase Firestore.'
      );
    } finally {
      setIsSyncing(false);
    }
  };

  const handleRestoreProfile = async (profile: CloudProfileRecord) => {
    const hasAnySelection =
      restoreScope.debloat ||
      restoreScope.themes ||
      restoreScope.perApp ||
      restoreScope.snapshotsAndBattery;

    if (!hasAnySelection) {
      setErrorMsg(
        'Pilih minimal satu kategori data untuk dipulihkan ke perangkat ini.'
      );
      return;
    }

    const parts: string[] = [];
    if (restoreScope.debloat) {
      parts.push(`${profile.selectedIds.length} paket debloat`);
    }
    if (restoreScope.themes) {
      parts.push(`${profile.savedThemes.length} tema`);
    }
    if (restoreScope.perApp) {
      parts.push(`${profile.perAppRules.length} override per-app`);
    }
    if (restoreScope.snapshotsAndBattery) {
      parts.push(`${profile.systemSnapshots.length} snapshot`);
    }

    const confirmed = await confirmAction({
      title: `Pulihkan Profil "${profile.name}"?`,
      message:
        'Konfigurasi lokal untuk kategori yang dicentang akan digantikan oleh data dari Firebase Firestore.',
      details: parts.join(' · '),
      confirmLabel: 'Pulihkan Sekarang',
    });
    if (!confirmed) return;

    onApplyCloudProfile(profile, restoreScope);
    refreshLocalInventory();
    setSuccessMsg(
      `Berhasil memulihkan ${parts.join(', ')} dari profil "${profile.name}".`
    );
  };

  const handleDeleteProfile = async (profile: CloudProfileRecord) => {
    if (!user) return;
    const confirmed = await confirmAction({
      title: `Hapus Profil Cloud "${profile.name}"?`,
      message:
        'Profil ini akan dihapus permanen dari Firebase Firestore. Pengaturan lokal di browser ini tidak berubah.',
      confirmLabel: 'Hapus Profil',
      tone: 'danger',
    });
    if (!confirmed) return;

    setIsSyncing(true);
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      await deleteUserCloudProfile(profile.id);
      await refreshProfiles(user.uid);
      setSuccessMsg(`Profil "${profile.name}" dihapus dari Firebase Firestore.`);
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Gagal menghapus profil dari Firebase Firestore.'
      );
    } finally {
      setIsSyncing(false);
    }
  };

  const selectedProfile =
    profiles.find((p) => p.id === selectedProfileId) ?? profiles[0] ?? null;

  return (
    <MotionConfig reducedMotion="user">
      <AnimatePresence>
        {isOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.15 }}
            onClick={onClose}
            className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
          >
            <motion.div
              role="dialog"
              aria-modal="true"
              aria-label="Sinkronisasi Profil Cloud Lintas Perangkat"
              initial={{ opacity: 0, y: 14, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 8, scale: 0.98 }}
              transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-3xl rounded-2xl border border-slate-700/90 bg-[#0D1018] shadow-2xl overflow-hidden flex flex-col max-h-[88vh]"
            >
              {/* Modal Header */}
              <div className="flex items-start justify-between gap-4 px-5 sm:px-6 py-4 border-b border-slate-800 bg-[#10141F]">
                <div>
                  <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400">
                    <span className="inline-flex items-center gap-1.5 font-medium text-sky-300">
                      <Cloud className="w-3.5 h-3.5" />
                      <span>Firebase Firestore Cloud Sync</span>
                    </span>
                    {user && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="inline-flex items-center gap-1.5 text-emerald-300 font-mono tabular-nums">
                          <PulsingIndicatorDot
                            accent="emerald"
                            pulse
                            speed="slow"
                          />
                          <span>{profiles.length} profil tersinkron</span>
                        </span>
                      </>
                    )}
                  </div>
                  <h2 className="text-lg font-display font-bold text-slate-50 mt-1">
                    Sinkronisasi Profil Cloud Lintas Perangkat
                  </h2>
                  <p className="text-xs text-slate-400 mt-0.5 max-w-2xl">
                    Cadangkan dan pulihkan daftar debloat, tema kustom Studio, serta override Refresh Rate/Resolusi per-aplikasi antar komputer maupun browser.
                  </p>
                </div>

                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Tutup modal sinkronisasi cloud"
                  className="p-2 rounded-lg text-slate-400 hover:text-slate-100 hover:bg-slate-800 transition-colors cursor-pointer shrink-0"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Account Connection Bar */}
              <div className="px-5 sm:px-6 py-3 border-b border-slate-800/80 bg-[#0B0E15] flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                {!authReady ? (
                  <span className="text-xs text-slate-400">
                    Memeriksa sesi autentikasi Google...
                  </span>
                ) : !user ? (
                  <>
                    <span className="text-xs text-slate-300">
                      Masuk dengan akun Google untuk mengakses ruang profil Cloud pribadi Anda.
                    </span>
                    <button
                      type="button"
                      onClick={() => void handleSignIn()}
                      className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg bg-sky-400 text-slate-950 hover:bg-sky-300 transition-colors cursor-pointer whitespace-nowrap self-start sm:self-auto"
                    >
                      <LogIn className="w-3.5 h-3.5" />
                      <span>Masuk dengan Google</span>
                    </button>
                  </>
                ) : (
                  <>
                    <div className="flex items-center gap-2.5 min-w-0">
                      {user.photoURL ? (
                        <img
                          src={user.photoURL}
                          alt={user.displayName || 'Foto Profil Google'}
                          className="w-7 h-7 rounded-full border border-slate-700 shrink-0"
                          referrerPolicy="no-referrer"
                        />
                      ) : (
                        <div className="w-7 h-7 rounded-full bg-sky-500/20 border border-sky-500/40 flex items-center justify-center text-xs font-semibold text-sky-300 shrink-0">
                          {(user.displayName || user.email || 'U')[0].toUpperCase()}
                        </div>
                      )}
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-slate-100 truncate">
                          {user.displayName || 'Pengguna Google'}
                        </div>
                        <div className="text-[11px] font-mono text-slate-400 truncate">
                          {user.email}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        disabled={isLoading || isSyncing}
                        onClick={() => void refreshProfiles(user.uid)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-700 bg-[#0D1018] text-slate-200 hover:border-sky-400/70 transition-colors cursor-pointer disabled:opacity-45"
                      >
                        <RefreshCw
                          className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`}
                        />
                        <span>Segarkan</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleSignOut()}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-700 bg-[#0D1018] text-slate-300 hover:border-red-400/60 hover:text-red-300 transition-colors cursor-pointer"
                      >
                        <LogOut className="w-3.5 h-3.5" />
                        <span>Keluar</span>
                      </button>
                    </div>
                  </>
                )}
              </div>

              {/* Scrollable Body */}
              <div className="p-5 sm:p-6 space-y-5 overflow-y-auto flex-1">
                {errorMsg && (
                  <div className="p-3 rounded-lg border border-red-500/40 bg-red-500/10 text-xs text-red-200 break-words">
                    {errorMsg}
                  </div>
                )}

                {successMsg && (
                  <div className="p-3 rounded-lg border border-emerald-500/40 bg-emerald-500/10 text-xs text-emerald-200 flex items-center gap-2">
                    <Check className="w-4 h-4 shrink-0 text-emerald-400" />
                    <span>{successMsg}</span>
                  </div>
                )}

                {!user ? (
                  <div className="py-10 px-6 text-center border border-dashed border-slate-800 rounded-xl bg-[#0B0E15] space-y-4">
                    <Cloud className="w-8 h-8 text-sky-400 mx-auto" />
                    <div className="space-y-1.5 max-w-md mx-auto">
                      <h3 className="text-sm font-semibold text-slate-100">
                        Siap Sinkronkan Konfigurasi ke Firebase Firestore
                      </h3>
                      <p className="text-xs text-slate-400 leading-relaxed">
                        Saat ini tersimpan secara lokal:{' '}
                        <span className="text-slate-200 font-mono tabular-nums">
                          {selectedIds.length} paket debloat
                        </span>
                        ,{' '}
                        <span className="text-slate-200 font-mono tabular-nums">
                          {localThemes.length} tema Studio
                        </span>
                        , dan{' '}
                        <span className="text-slate-200 font-mono tabular-nums">
                          {localPerAppRules.length} override per-app
                        </span>
                        . Masuk dengan Google untuk mencadangkan atau memulihkannya di perangkat lain.
                      </p>
                    </div>
                  </div>
                ) : (
                  <>
                    {/* Segmented Mode Tabs */}
                    <div className="flex items-center justify-between gap-3 flex-wrap">
                      <div className="flex items-center gap-1 p-1 bg-[#0B0E15] border border-slate-800 rounded-lg">
                        <button
                          type="button"
                          onClick={() => {
                            setActiveTab('backup');
                            setErrorMsg(null);
                          }}
                          className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                            activeTab === 'backup'
                              ? 'bg-sky-400 text-slate-950'
                              : 'text-slate-400 hover:text-slate-100'
                          }`}
                        >
                          <CloudUpload className="w-3.5 h-3.5" />
                          <span>Backup ke Cloud</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setActiveTab('restore');
                            setErrorMsg(null);
                          }}
                          className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                            activeTab === 'restore'
                              ? 'bg-emerald-400 text-slate-950'
                              : 'text-slate-400 hover:text-slate-100'
                          }`}
                        >
                          <CloudDownload className="w-3.5 h-3.5" />
                          <span>
                            Pulihkan dari Cloud ({profiles.length})
                          </span>
                        </button>
                      </div>

                      <div className="text-xs text-slate-400 font-mono tabular-nums">
                        Model aktif: {model.toUpperCase()}
                      </div>
                    </div>

                    {/* === TAB 1: BACKUP TO CLOUD === */}
                    {activeTab === 'backup' && (
                      <div className="space-y-5">
                        {/* Local Data Selection Checklist */}
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          <label className="p-3.5 rounded-xl border border-slate-800 bg-[#0B0E15] flex items-start gap-3 cursor-pointer hover:border-slate-700 transition-colors">
                            <input
                              type="checkbox"
                              checked={backupScope.debloat}
                              onChange={(e) =>
                                setBackupScope((prev) => ({
                                  ...prev,
                                  debloat: e.target.checked,
                                }))
                              }
                              className="mt-0.5 w-4 h-4 accent-sky-400 rounded"
                            />
                            <div className="min-w-0 flex-1 space-y-1">
                              <div className="flex items-center justify-between gap-2">
                                <span className="text-xs font-semibold text-slate-100 flex items-center gap-1.5">
                                  <Layers className="w-3.5 h-3.5 text-amber-400" />
                                  <span>Daftar Debloat</span>
                                </span>
                                <span className="text-xs font-mono tabular-nums text-amber-300">
                                  {selectedIds.length} paket
                                </span>
                              </div>
                              <p className="text-[11px] text-slate-400 tabular-nums">
                                Termasuk {customPackages.length} paket kustom &amp;{' '}
                                {completedAdSteps.length} progres anti-iklan.
                              </p>
                            </div>
                          </label>

                          <label className="p-3.5 rounded-xl border border-slate-800 bg-[#0B0E15] flex items-start gap-3 cursor-pointer hover:border-slate-700 transition-colors">
                            <input
                              type="checkbox"
                              checked={backupScope.themes}
                              onChange={(e) =>
                                setBackupScope((prev) => ({
                                  ...prev,
                                  themes: e.target.checked,
                                }))
                              }
                              className="mt-0.5 w-4 h-4 accent-sky-400 rounded"
                            />
                            <div className="min-w-0 flex-1 space-y-1">
                              <div className="flex items-center justify-between gap-2">
                                <span className="text-xs font-semibold text-slate-100 flex items-center gap-1.5">
                                  <Palette className="w-3.5 h-3.5 text-sky-400" />
                                  <span>Tema Kustom Studio</span>
                                </span>
                                <span className="text-xs font-mono tabular-nums text-sky-300">
                                  {localThemes.length} tema
                                </span>
                              </div>
                              <div className="flex items-center gap-1.5 text-[11px] text-slate-400">
                                {localThemes.length === 0 ? (
                                  <span>Belum ada preset tema lokal.</span>
                                ) : (
                                  <>
                                    <span>Palet:</span>
                                    {localThemes.slice(0, 5).map((t, idx) => {
                                      const hex = getThemeAccentColor(t);
                                      return (
                                        <span
                                          key={idx}
                                          title={
                                            typeof t.name === 'string'
                                              ? t.name
                                              : 'Tema'
                                          }
                                          className="w-3 h-3 rounded-sm border border-slate-600 inline-block"
                                          style={{
                                            backgroundColor: hex ?? '#64748b',
                                          }}
                                        />
                                      );
                                    })}
                                  </>
                                )}
                              </div>
                            </div>
                          </label>

                          <label className="p-3.5 rounded-xl border border-slate-800 bg-[#0B0E15] flex items-start gap-3 cursor-pointer hover:border-slate-700 transition-colors">
                            <input
                              type="checkbox"
                              checked={backupScope.perApp}
                              onChange={(e) =>
                                setBackupScope((prev) => ({
                                  ...prev,
                                  perApp: e.target.checked,
                                }))
                              }
                              className="mt-0.5 w-4 h-4 accent-sky-400 rounded"
                            />
                            <div className="min-w-0 flex-1 space-y-1">
                              <div className="flex items-center justify-between gap-2">
                                <span className="text-xs font-semibold text-slate-100 flex items-center gap-1.5">
                                  <Sliders className="w-3.5 h-3.5 text-emerald-400" />
                                  <span>Override Per-App</span>
                                </span>
                                <span className="text-xs font-mono tabular-nums text-emerald-300">
                                  {localPerAppRules.length} aturan
                                </span>
                              </div>
                              <p className="text-[11px] text-slate-400 truncate">
                                {localPerAppRules.length > 0
                                  ? localPerAppRules
                                      .slice(0, 2)
                                      .map((r) => `${r.appLabel} (${r.targetHz}Hz)`)
                                      .join(', ')
                                  : 'Refresh rate, resolusi & DPI per game.'}
                              </p>
                            </div>
                          </label>

                          <label className="p-3.5 rounded-xl border border-slate-800 bg-[#0B0E15] flex items-start gap-3 cursor-pointer hover:border-slate-700 transition-colors">
                            <input
                              type="checkbox"
                              checked={backupScope.snapshotsAndBattery}
                              onChange={(e) =>
                                setBackupScope((prev) => ({
                                  ...prev,
                                  snapshotsAndBattery: e.target.checked,
                                }))
                              }
                              className="mt-0.5 w-4 h-4 accent-sky-400 rounded"
                            />
                            <div className="min-w-0 flex-1 space-y-1">
                              <div className="flex items-center justify-between gap-2">
                                <span className="text-xs font-semibold text-slate-100">
                                  Snapshot &amp; Batas Cas 80%
                                </span>
                                <span className="text-xs font-mono tabular-nums text-slate-300">
                                  {localSnapshots.length} titik
                                </span>
                              </div>
                              <p className="text-[11px] text-slate-400 tabular-nums">
                                Cap pengisian 80%: {chargeLimit80 ? 'Aktif' : 'Nonaktif'}
                              </p>
                            </div>
                          </label>
                        </div>

                        {/* Save New Cloud Profile Form */}
                        <div className="p-4 rounded-xl border border-slate-800 bg-[#0B0E15] flex flex-col sm:flex-row sm:items-center gap-3">
                          <div className="flex-1 min-w-0">
                            <label
                              htmlFor="cloud-modal-profile-name"
                              className="block text-xs font-semibold text-slate-200 mb-1"
                            >
                              Nama Profil Baru di Cloud
                            </label>
                            <input
                              id="cloud-modal-profile-name"
                              type="text"
                              maxLength={80}
                              value={profileName}
                              onChange={(e) => setProfileName(e.target.value)}
                              placeholder="Mis. Setup Gaming POCO Harian"
                              className="w-full px-3 py-2 text-xs bg-[#090B10] border border-slate-700 rounded-lg text-slate-100 placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-sky-400"
                            />
                          </div>
                          <button
                            type="button"
                            disabled={isSyncing}
                            onClick={() => void handleSaveToCloud()}
                            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold rounded-lg bg-sky-400 text-slate-950 hover:bg-sky-300 transition-colors cursor-pointer disabled:opacity-45 whitespace-nowrap sm:self-end"
                          >
                            <CloudUpload className="w-3.5 h-3.5" />
                            <span>
                              {isSyncing
                                ? 'Menyinkronkan...'
                                : 'Simpan Profil Baru'}
                            </span>
                          </button>
                        </div>

                        {/* Quick Overwrite Existing Profiles */}
                        {profiles.length > 0 && (
                          <div className="space-y-2">
                            <div className="text-xs font-medium text-slate-400">
                              Atau perbarui profil Cloud yang sudah ada:
                            </div>
                            <div className="divide-y divide-slate-800/80 border border-slate-800 rounded-xl overflow-hidden bg-[#0B0E15]">
                              {profiles.map((prof) => (
                                <div
                                  key={prof.id}
                                  className="px-4 py-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2"
                                >
                                  <div className="min-w-0">
                                    <div className="flex flex-wrap items-center gap-2 text-xs">
                                      <span className="font-semibold text-slate-100">
                                        {prof.name}
                                      </span>
                                      <span aria-hidden="true" className="text-slate-600">
                                        ·
                                      </span>
                                      <span className="font-mono text-amber-300 uppercase">
                                        {prof.deviceModel}
                                      </span>
                                      <span aria-hidden="true" className="text-slate-600">
                                        ·
                                      </span>
                                      <span className="font-mono text-slate-400 tabular-nums">
                                        {new Date(prof.updatedAtMs).toLocaleString('id-ID')}
                                      </span>
                                    </div>
                                  </div>
                                  <button
                                    type="button"
                                    disabled={isSyncing}
                                    onClick={() =>
                                      void handleSaveToCloud(prof.id, prof.name)
                                    }
                                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-700 bg-[#0D1018] text-slate-200 hover:border-sky-400/70 transition-colors cursor-pointer disabled:opacity-45 whitespace-nowrap self-start sm:self-auto"
                                  >
                                    <CloudUpload className="w-3.5 h-3.5" />
                                    <span>Perbarui Profil Ini</span>
                                  </button>
                                </div>
                              ))}
                            </div>
                          </div>
                        )}
                      </div>
                    )}

                    {/* === TAB 2: RESTORE FROM CLOUD === */}
                    {activeTab === 'restore' && (
                      <div className="space-y-4">
                        {isLoading ? (
                          <div className="py-10 text-center text-xs text-slate-400">
                            Memuat profil dari Firebase Firestore...
                          </div>
                        ) : profiles.length === 0 ? (
                          <div className="py-10 px-4 text-center border border-dashed border-slate-800 rounded-xl bg-[#0B0E15] space-y-2">
                            <p className="text-sm font-semibold text-slate-100">
                              Belum ada profil Cloud tersimpan
                            </p>
                            <p className="text-xs text-slate-400 max-w-md mx-auto">
                              Pindah ke tab{' '}
                              <strong className="text-sky-300">
                                Backup ke Cloud
                              </strong>{' '}
                              untuk mengunggah daftar debloat, tema, dan override per-app Anda.
                            </p>
                          </div>
                        ) : (
                          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
                            {/* Left: Cloud Profiles List */}
                            <div className="lg:col-span-5 border border-slate-800 rounded-xl bg-[#0B0E15] divide-y divide-slate-800/80 overflow-hidden self-start">
                              {profiles.map((prof) => {
                                const isSelected = selectedProfile?.id === prof.id;
                                return (
                                  <button
                                    key={prof.id}
                                    type="button"
                                    onClick={() => setSelectedProfileId(prof.id)}
                                    className={`w-full text-left p-3.5 transition-colors cursor-pointer ${
                                      isSelected
                                        ? 'bg-slate-800/70'
                                        : 'hover:bg-slate-800/30'
                                    }`}
                                  >
                                    <div className="flex items-center justify-between gap-2">
                                      <span className="text-xs font-semibold text-slate-100 truncate">
                                        {prof.name}
                                      </span>
                                      <span className="text-[11px] font-mono text-amber-300 uppercase shrink-0">
                                        {prof.deviceModel}
                                      </span>
                                    </div>
                                    <div className="text-[11px] font-mono text-slate-400 tabular-nums mt-1">
                                      {prof.selectedIds.length} paket ·{' '}
                                      {prof.savedThemes.length} tema ·{' '}
                                      {prof.perAppRules.length} per-app
                                    </div>
                                    <div className="text-[11px] text-slate-500 mt-0.5 tabular-nums">
                                      {new Date(prof.updatedAtMs).toLocaleString('id-ID')}
                                    </div>
                                  </button>
                                );
                              })}
                            </div>

                            {/* Right: Selected Profile Inspector & Selective Restore */}
                            {selectedProfile && (
                              <div className="lg:col-span-7 border border-slate-800 rounded-xl bg-[#0B0E15] p-4 space-y-4">
                                <div className="flex items-start justify-between gap-3 pb-3 border-b border-slate-800/80">
                                  <div className="min-w-0">
                                    <h3 className="text-sm font-semibold text-slate-100 truncate">
                                      {selectedProfile.name}
                                    </h3>
                                    <div className="text-[11px] font-mono text-slate-400 tabular-nums mt-0.5">
                                      Model {selectedProfile.deviceModel.toUpperCase()} ·
                                      Diperbarui{' '}
                                      {new Date(
                                        selectedProfile.updatedAtMs
                                      ).toLocaleString('id-ID')}
                                    </div>
                                  </div>
                                  <button
                                    type="button"
                                    disabled={isSyncing}
                                    onClick={() =>
                                      void handleDeleteProfile(selectedProfile)
                                    }
                                    aria-label={`Hapus profil ${selectedProfile.name}`}
                                    className="p-1.5 rounded-lg border border-slate-800 text-slate-400 hover:text-rose-300 hover:border-rose-500/50 transition-colors cursor-pointer disabled:opacity-45 shrink-0"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                </div>

                                {/* Selective Restore Toggles + Live Preview */}
                                <div className="space-y-2.5">
                                  <div className="text-xs font-medium text-slate-300">
                                    Pilih komponen yang ingin dipulihkan:
                                  </div>

                                  <label className="p-3 rounded-lg border border-slate-800 bg-[#0D1018] flex items-start gap-2.5 cursor-pointer">
                                    <input
                                      type="checkbox"
                                      checked={restoreScope.debloat}
                                      onChange={(e) =>
                                        setRestoreScope((prev) => ({
                                          ...prev,
                                          debloat: e.target.checked,
                                        }))
                                      }
                                      className="mt-0.5 w-3.5 h-3.5 accent-emerald-400 rounded"
                                    />
                                    <div className="min-w-0 flex-1">
                                      <div className="flex items-center justify-between text-xs">
                                        <span className="font-semibold text-slate-100">
                                          Daftar Debloat &amp; Paket Kustom
                                        </span>
                                        <span className="font-mono tabular-nums text-amber-300">
                                          {selectedProfile.selectedIds.length} paket
                                        </span>
                                      </div>
                                      {selectedProfile.selectedIds.length > 0 && (
                                        <div className="text-[11px] font-mono text-slate-400 truncate mt-1">
                                          {selectedProfile.selectedIds
                                            .slice(0, 3)
                                            .join(', ')}
                                          {selectedProfile.selectedIds.length > 3
                                            ? ` (+${selectedProfile.selectedIds.length - 3} lainnya)`
                                            : ''}
                                        </div>
                                      )}
                                    </div>
                                  </label>

                                  <label className="p-3 rounded-lg border border-slate-800 bg-[#0D1018] flex items-start gap-2.5 cursor-pointer">
                                    <input
                                      type="checkbox"
                                      checked={restoreScope.themes}
                                      onChange={(e) =>
                                        setRestoreScope((prev) => ({
                                          ...prev,
                                          themes: e.target.checked,
                                        }))
                                      }
                                      className="mt-0.5 w-3.5 h-3.5 accent-emerald-400 rounded"
                                    />
                                    <div className="min-w-0 flex-1">
                                      <div className="flex items-center justify-between text-xs">
                                        <span className="font-semibold text-slate-100">
                                          Tema Kustom Studio
                                        </span>
                                        <span className="font-mono tabular-nums text-sky-300">
                                          {selectedProfile.savedThemes.length} tema
                                        </span>
                                      </div>
                                      {selectedProfile.savedThemes.length > 0 && (
                                        <div className="flex items-center gap-2 mt-1 text-[11px] text-slate-400 truncate">
                                          {selectedProfile.savedThemes
                                            .slice(0, 4)
                                            .map((t, idx) => {
                                              const hex = getThemeAccentColor(t);
                                              return (
                                                <span
                                                  key={idx}
                                                  className="inline-flex items-center gap-1"
                                                >
                                                  <span
                                                    className="w-2.5 h-2.5 rounded-sm border border-slate-600 inline-block"
                                                    style={{
                                                      backgroundColor:
                                                        hex ?? '#64748b',
                                                    }}
                                                  />
                                                  <span>
                                                    {typeof t.name === 'string'
                                                      ? t.name
                                                      : 'Tema'}
                                                  </span>
                                                </span>
                                              );
                                            })}
                                        </div>
                                      )}
                                    </div>
                                  </label>

                                  <label className="p-3 rounded-lg border border-slate-800 bg-[#0D1018] flex items-start gap-2.5 cursor-pointer">
                                    <input
                                      type="checkbox"
                                      checked={restoreScope.perApp}
                                      onChange={(e) =>
                                        setRestoreScope((prev) => ({
                                          ...prev,
                                          perApp: e.target.checked,
                                        }))
                                      }
                                      className="mt-0.5 w-3.5 h-3.5 accent-emerald-400 rounded"
                                    />
                                    <div className="min-w-0 flex-1">
                                      <div className="flex items-center justify-between text-xs">
                                        <span className="font-semibold text-slate-100">
                                          Override Per-App (Hz, Resolusi &amp; DPI)
                                        </span>
                                        <span className="font-mono tabular-nums text-emerald-300">
                                          {selectedProfile.perAppRules.length} aturan
                                        </span>
                                      </div>
                                      {selectedProfile.perAppRules.length > 0 && (
                                        <div className="text-[11px] font-mono text-slate-400 truncate mt-1">
                                          {selectedProfile.perAppRules
                                            .slice(0, 2)
                                            .map(
                                              (r) =>
                                                `${r.appLabel} (${r.targetHz}Hz${r.customDpi ? ` · ${r.customDpi} DPI` : ''})`
                                            )
                                            .join(' · ')}
                                          {selectedProfile.perAppRules.length > 2
                                            ? ` +${selectedProfile.perAppRules.length - 2}`
                                            : ''}
                                        </div>
                                      )}
                                    </div>
                                  </label>

                                  <label className="p-3 rounded-lg border border-slate-800 bg-[#0D1018] flex items-start gap-2.5 cursor-pointer">
                                    <input
                                      type="checkbox"
                                      checked={restoreScope.snapshotsAndBattery}
                                      onChange={(e) =>
                                        setRestoreScope((prev) => ({
                                          ...prev,
                                          snapshotsAndBattery: e.target.checked,
                                        }))
                                      }
                                      className="mt-0.5 w-3.5 h-3.5 accent-emerald-400 rounded"
                                    />
                                    <div className="min-w-0 flex-1">
                                      <div className="flex items-center justify-between text-xs">
                                        <span className="font-semibold text-slate-100">
                                          Snapshot Sistem &amp; Batas Cas 80%
                                        </span>
                                        <span className="font-mono tabular-nums text-slate-300">
                                          {selectedProfile.systemSnapshots.length}{' '}
                                          snapshot
                                        </span>
                                      </div>
                                      <div className="text-[11px] text-slate-400 mt-0.5 tabular-nums">
                                        Batas cas 80%:{' '}
                                        {selectedProfile.chargeLimit80
                                          ? 'Aktif'
                                          : 'Nonaktif'}
                                      </div>
                                    </div>
                                  </label>
                                </div>

                                <div className="flex flex-wrap items-center gap-2 pt-2">
                                  <button
                                    type="button"
                                    disabled={isSyncing}
                                    onClick={() =>
                                      void handleRestoreProfile(selectedProfile)
                                    }
                                    className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg bg-emerald-400 text-slate-950 hover:bg-emerald-300 transition-colors cursor-pointer disabled:opacity-45"
                                  >
                                    <CloudDownload className="w-3.5 h-3.5" />
                                    <span>Pulihkan ke Perangkat Ini</span>
                                  </button>
                                  <button
                                    type="button"
                                    disabled={isSyncing}
                                    onClick={() =>
                                      void handleSaveToCloud(
                                        selectedProfile.id,
                                        selectedProfile.name
                                      )
                                    }
                                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg border border-slate-700 bg-[#0D1018] text-slate-200 hover:border-sky-400/70 transition-colors cursor-pointer disabled:opacity-45"
                                  >
                                    <CloudUpload className="w-3.5 h-3.5" />
                                    <span>Timpa dengan Data Lokal</span>
                                  </button>
                                </div>
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    )}
                  </>
                )}
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </MotionConfig>
  );
};
