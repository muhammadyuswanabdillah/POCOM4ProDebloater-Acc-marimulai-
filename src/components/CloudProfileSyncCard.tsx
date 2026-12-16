import React, { useEffect, useState } from 'react';
import { User } from 'firebase/auth';
import { motion, useReducedMotion } from 'motion/react';
import {
  Check,
  Cloud,
  CloudDownload,
  CloudUpload,
  LogIn,
  LogOut,
  RefreshCw,
  Trash2,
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
  saveUserCloudProfile,
} from '../utils/cloudProfileSync';
import { SystemSettingsSnapshot } from '../utils/webAdb';
import { useChargeLimit80 } from './ChargeLimit80Control';
import { useProcessNotification } from './ProcessNotificationContext';
import { PulsingIndicatorDot } from './TelemetryMotionPrimitives';

const SAVED_THEMES_STORAGE_KEY = 'poco_saved_custom_themes_v1';
const SYSTEM_SNAPSHOTS_STORAGE_KEY = 'poco_system_snapshots_v1';

interface CloudProfileSyncCardProps {
  model: DeviceModel;
  selectedIds: string[];
  customPackages: PocoPackage[];
  completedAdSteps: string[];
  autoBackupBeforeUninstall: boolean;
  onApplyCloudProfile: (profile: CloudProfileRecord) => void;
}

function readLocalArray<T>(key: string): T[] {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as T[]) : [];
  } catch {
    return [];
  }
}

export const CloudProfileSyncCard: React.FC<CloudProfileSyncCardProps> = ({
  model,
  selectedIds,
  customPackages,
  completedAdSteps,
  autoBackupBeforeUninstall,
  onApplyCloudProfile,
}) => {
  const shouldReduceMotion = Boolean(useReducedMotion());
  const { confirmAction, notifyQuickProcess } = useProcessNotification();
  const [chargeLimit80] = useChargeLimit80();

  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [profiles, setProfiles] = useState<CloudProfileRecord[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [isSyncing, setIsSyncing] = useState(false);
  const [profileName, setProfileName] = useState(() =>
    model === 'universal'
      ? 'Profil Android Universal'
      : `POCO M4 Pro (${model.toUpperCase()})`
  );
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  useEffect(() => {
    const unsub = subscribeFirebaseAuth((nextUser, ready) => {
      setUser(nextUser);
      setAuthReady(ready);
    });
    return unsub;
  }, []);

  const refreshProfiles = async (uid: string) => {
    setIsLoading(true);
    setErrorMsg(null);
    try {
      const list = await listUserCloudProfiles(uid);
      setProfiles(list);
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Gagal memuat daftar profil cloud.'
      );
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    if (!authReady || !user) {
      setProfiles([]);
      return;
    }
    void refreshProfiles(user.uid);
  }, [authReady, user]);

  const handleSignIn = async () => {
    setErrorMsg(null);
    try {
      await signInWithGoogleCloud();
      notifyQuickProcess(
        'Masuk Cloud Sync',
        'Menghubungkan akun Google...',
        'Memverifikasi sesi...',
        'Berhasil masuk untuk sinkronisasi profil lintas perangkat.'
      );
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Gagal masuk dengan Google.'
      );
    }
  };

  const handleSignOut = async () => {
    setErrorMsg(null);
    setSuccessMsg(null);
    await signOutGoogleCloud();
  };

  const handleSaveToCloud = async (existingId?: string, existingName?: string) => {
    if (!user) return;
    const targetName = (existingName ?? profileName).trim() || 'Profil Android';
    const savedThemes = readLocalArray<Record<string, unknown>>(
      SAVED_THEMES_STORAGE_KEY
    );
    const systemSnapshots = readLocalArray<SystemSettingsSnapshot>(
      SYSTEM_SNAPSHOTS_STORAGE_KEY
    );
    const perAppRules = loadPerAppDisplayRules();

    const confirmed = await confirmAction({
      title: existingId
        ? `Perbarui Profil Cloud "${targetName}"?`
        : `Simpan Profil Baru "${targetName}" ke Cloud?`,
      message:
        'Daftar paket debloat, paket kustom, tema Studio, snapshot sistem, aturan Refresh Rate/Resolusi per-aplikasi, dan batas cas 80% akan disinkronkan ke akun Anda.',
      details: `${selectedIds.length} paket debloat · ${savedThemes.length} tema · ${systemSnapshots.length} snapshot · ${perAppRules.length} aturan per-app`,
      confirmLabel: existingId ? 'Perbarui di Cloud' : 'Simpan ke Cloud',
    });
    if (!confirmed) return;

    setIsSyncing(true);
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      await saveUserCloudProfile({
        profileId: existingId,
        name: targetName,
        deviceModel: model,
        selectedIds,
        customPackages,
        savedThemes,
        systemSnapshots,
        perAppRules,
        completedAdSteps,
        chargeLimit80,
        autoBackupBeforeUninstall,
      });
      await refreshProfiles(user.uid);
      setSuccessMsg(
        `Profil "${targetName}" berhasil disinkronkan ke Cloud (${new Date().toLocaleTimeString('id-ID')}).`
      );
      notifyQuickProcess(
        'Sinkronisasi Cloud Selesai',
        `Mengunggah "${targetName}"...`,
        'Menulis ke cloud database...',
        `Profil "${targetName}" siap diakses dari perangkat atau browser lain.`
      );
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Gagal menyimpan profil ke Cloud.'
      );
    } finally {
      setIsSyncing(false);
    }
  };

  const handleApplyProfile = async (profile: CloudProfileRecord) => {
    const confirmed = await confirmAction({
      title: `Terapkan Profil Cloud "${profile.name}"?`,
      message:
        'Daftar debloat, tema kustom, snapshot sistem, aturan Refresh Rate/Resolusi per-aplikasi, dan batas baterai 80% pada browser ini akan diperbarui sesuai data Cloud.',
      details: `${profile.selectedIds.length} paket · ${profile.savedThemes.length} tema · ${profile.systemSnapshots.length} snapshot · ${profile.perAppRules.length} aturan per-app`,
      confirmLabel: 'Terapkan Profil',
    });
    if (!confirmed) return;

    onApplyCloudProfile(profile);
    setSuccessMsg(
      `Profil "${profile.name}" berhasil diterapkan ke browser/perangkat ini.`
    );
  };

  const handleDeleteProfile = async (profile: CloudProfileRecord) => {
    if (!user) return;
    const confirmed = await confirmAction({
      title: `Hapus Profil Cloud "${profile.name}"?`,
      message:
        'Profil ini akan dihapus permanen dari Cloud Sync. Data lokal di browser ini tidak akan terhapus.',
      confirmLabel: 'Hapus dari Cloud',
      tone: 'danger',
    });
    if (!confirmed) return;

    setIsSyncing(true);
    setErrorMsg(null);
    try {
      await deleteUserCloudProfile(profile.id);
      await refreshProfiles(user.uid);
      setSuccessMsg(`Profil "${profile.name}" telah dihapus dari Cloud.`);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Gagal menghapus profil cloud.'
      );
    } finally {
      setIsSyncing(false);
    }
  };

  const savedThemesCount = readLocalArray(SAVED_THEMES_STORAGE_KEY).length;
  const snapshotsCount = readLocalArray(SYSTEM_SNAPSHOTS_STORAGE_KEY).length;
  const perAppCount = loadPerAppDisplayRules().length;

  return (
    <motion.div
      initial={shouldReduceMotion ? false : { opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ type: 'spring', stiffness: 360, damping: 28 }}
      className="border border-sky-500/35 bg-[#0D1018] rounded-xl p-5 space-y-4 relative overflow-hidden"
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-[1.5px] bg-gradient-to-r from-transparent via-sky-400/75 to-transparent"
      />

      <div className="flex flex-col lg:flex-row lg:items-start lg:justify-between gap-3 pb-3 border-b border-slate-800/80">
        <div>
          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400">
            <span className="inline-flex items-center gap-1.5 font-medium text-sky-300">
              <Cloud className="w-3.5 h-3.5" />
              <span>Sinkronisasi Profil Cloud / Lintas Perangkat</span>
            </span>
            {user && (
              <span className="inline-flex items-center gap-1.5 text-[11px] font-mono text-emerald-300">
                <PulsingIndicatorDot accent="emerald" pulse speed="slow" />
                <span>Terhubung ({profiles.length} profil)</span>
              </span>
            )}
          </div>
          <h3 className="text-base font-semibold text-slate-100 mt-1">
            Simpan &amp; Sinkronkan Daftar Debloat, Tema, Snapshot &amp; Aturan Per-App
          </h3>
          <p className="text-xs text-slate-400 mt-1 max-w-2xl leading-relaxed">
            Masuk dengan akun Google untuk menyimpan konfigurasi Anda secara aman di Cloud agar daftar debloat, tema kustom, snapshot sistem, dan aturan refresh rate per-app dapat langsung dipulihkan di komputer atau browser lain.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {!authReady ? (
            <span className="text-xs text-slate-400">Menyiapkan autentikasi...</span>
          ) : !user ? (
            <button
              type="button"
              onClick={() => void handleSignIn()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg bg-sky-400 text-slate-950 hover:bg-sky-300 transition-colors cursor-pointer whitespace-nowrap"
            >
              <LogIn className="w-3.5 h-3.5" />
              <span>Masuk dengan Google</span>
            </button>
          ) : (
            <div className="flex flex-wrap items-center gap-2">
              <div className="px-2.5 py-1.5 rounded-lg border border-slate-800 bg-[#0B0E15] text-xs text-slate-200 flex items-center gap-2">
                {user.photoURL && (
                  <img
                    src={user.photoURL}
                    alt={user.displayName || 'Akun Google'}
                    className="w-5 h-5 rounded-full"
                    referrerPolicy="no-referrer"
                  />
                )}
                <span className="max-w-[160px] truncate font-medium">
                  {user.displayName || user.email}
                </span>
              </div>
              <button
                type="button"
                disabled={isLoading || isSyncing}
                onClick={() => void refreshProfiles(user.uid)}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs rounded-lg border border-slate-700 bg-[#0B0E15] text-slate-200 hover:border-sky-400/70 transition-colors cursor-pointer disabled:opacity-45"
              >
                <RefreshCw
                  className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`}
                />
                <span>Segarkan</span>
              </button>
              <button
                type="button"
                onClick={() => void handleSignOut()}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs rounded-lg border border-slate-700 bg-[#0B0E15] text-slate-300 hover:border-red-400/60 hover:text-red-300 transition-colors cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Keluar</span>
              </button>
            </div>
          )}
        </div>
      </div>

      {errorMsg && (
        <div className="p-3 rounded-lg border border-red-500/40 bg-red-500/10 text-xs text-red-300 break-words">
          {errorMsg}
        </div>
      )}

      {successMsg && (
        <div className="p-3 rounded-lg border border-emerald-500/40 bg-emerald-500/10 text-xs text-emerald-300 flex items-center gap-2">
          <Check className="w-4 h-4 shrink-0" />
          <span>{successMsg}</span>
        </div>
      )}

      {user && (
        <div className="space-y-4">
          {/* Save new cloud snapshot */}
          <div className="p-3.5 rounded-xl border border-slate-800 bg-[#0B0E15] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="space-y-1 flex-1">
              <div className="text-xs font-semibold text-slate-200">
                Simpan Konfigurasi Saat Ini ke Cloud
              </div>
              <div className="text-[11px] font-mono text-slate-400 tabular-nums">
                {selectedIds.length} paket debloat · {savedThemesCount} tema ·{' '}
                {snapshotsCount} snapshot · {perAppCount} aturan per-app · Cap 80%:{' '}
                {chargeLimit80 ? 'Aktif' : 'Mati'}
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <input
                type="text"
                maxLength={80}
                value={profileName}
                onChange={(e) => setProfileName(e.target.value)}
                placeholder="Nama profil (mis. Gaming POCO)"
                className="px-3 py-1.5 text-xs bg-[#090B10] border border-slate-700 rounded-lg text-slate-100 w-48 focus:outline-none focus:ring-2 focus:ring-sky-400"
              />
              <button
                type="button"
                disabled={isSyncing}
                onClick={() => void handleSaveToCloud()}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold rounded-lg bg-sky-400 text-slate-950 hover:bg-sky-300 transition-colors cursor-pointer disabled:opacity-45 whitespace-nowrap"
              >
                <CloudUpload className="w-3.5 h-3.5" />
                <span>Simpan Profil Baru</span>
              </button>
            </div>
          </div>

          {/* List of saved cloud profiles */}
          {isLoading ? (
            <div className="py-5 text-center text-xs text-slate-400">
              Memuat profil cloud dari akun Anda...
            </div>
          ) : profiles.length === 0 ? (
            <div className="py-5 text-center text-xs text-slate-400 border border-dashed border-slate-800 rounded-lg">
              Belum ada profil tersimpan di Cloud. Klik{' '}
              <strong className="text-sky-300">Simpan Profil Baru</strong> untuk mencadangkan setelan Anda lintas perangkat.
            </div>
          ) : (
            <div className="divide-y divide-slate-800/80 border border-slate-800 rounded-xl overflow-hidden bg-[#0B0E15]">
              {profiles.map((prof) => (
                <div
                  key={prof.id}
                  className="p-3.5 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3 hover:bg-slate-800/25 transition-colors"
                >
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-xs font-semibold text-slate-100">
                        {prof.name}
                      </span>
                      <span className="px-1.5 py-0.5 rounded bg-slate-800 text-[10px] font-mono text-amber-300 uppercase">
                        {prof.deviceModel}
                      </span>
                      <span className="text-[11px] font-mono text-slate-400 tabular-nums">
                        Diperbarui{' '}
                        {new Date(prof.updatedAtMs).toLocaleString('id-ID')}
                      </span>
                    </div>
                    <div className="text-[11px] font-mono text-slate-400 tabular-nums">
                      {prof.selectedIds.length} paket · {prof.savedThemes.length} tema ·{' '}
                      {prof.systemSnapshots.length} snapshot ·{' '}
                      {prof.perAppRules.length} aturan per-app · Batas 80%:{' '}
                      {prof.chargeLimit80 ? 'Aktif' : 'Nonaktif'}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      disabled={isSyncing}
                      onClick={() => void handleApplyProfile(prof)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-semibold rounded-md bg-emerald-400 text-slate-950 hover:bg-emerald-300 transition-colors cursor-pointer disabled:opacity-45"
                    >
                      <CloudDownload className="w-3 h-3" />
                      <span>Muat &amp; Terapkan</span>
                    </button>
                    <button
                      type="button"
                      disabled={isSyncing}
                      onClick={() => void handleSaveToCloud(prof.id, prof.name)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-medium rounded-md border border-slate-700 bg-[#0D1018] text-slate-200 hover:border-sky-400/70 transition-colors cursor-pointer disabled:opacity-45"
                    >
                      <CloudUpload className="w-3 h-3" />
                      <span>Timpa</span>
                    </button>
                    <button
                      type="button"
                      disabled={isSyncing}
                      onClick={() => void handleDeleteProfile(prof)}
                      className="inline-flex items-center gap-1 px-2 py-1.5 text-[11px] font-medium rounded-md border border-slate-800 bg-[#0D1018] text-slate-400 hover:border-red-500/60 hover:text-red-300 transition-colors cursor-pointer disabled:opacity-45"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </motion.div>
  );
};
