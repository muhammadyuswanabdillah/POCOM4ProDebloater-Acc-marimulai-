import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
} from 'firebase/firestore';
import { DeviceModel, PocoPackage } from '../data/pocoPackages';
import { auth, db, handleFirestoreError, OperationType } from '../firebase';
import { isValidPackageId } from './security';
import { SystemSettingsSnapshot } from './webAdb';

export const PER_APP_RULES_STORAGE_KEY = 'poco_per_app_display_rules_v1';
export const PER_APP_RULES_SYNC_EVENT = 'poco:per-app-rules-updated';

export interface PerAppDisplayRule {
  packageId: string;
  appLabel: string;
  targetHz: 'default' | '30' | '45' | '60' | '90' | '120' | '144';
  resolutionScale: '1.0' | '0.9' | '0.85' | '0.75' | '0.65' | '0.55';
  customDpi?: number | null;
  displayResolution?: 'native' | '900x2000' | '720x1600';
  lockDisplayHz?: boolean;
  mode: 'performance' | 'battery' | 'standard';
  useAngle: boolean;
  updatedAtMs: number;
}

export function loadPerAppDisplayRules(): PerAppDisplayRule[] {
  try {
    const raw = localStorage.getItem(PER_APP_RULES_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return sanitizePerAppRules(parsed);
  } catch {
    return [];
  }
}

export function savePerAppDisplayRules(rules: PerAppDisplayRule[]): void {
  const clean = sanitizePerAppRules(rules);
  try {
    localStorage.setItem(PER_APP_RULES_STORAGE_KEY, JSON.stringify(clean));
    window.dispatchEvent(new CustomEvent(PER_APP_RULES_SYNC_EVENT));
  } catch {
    // Ignore storage quota errors
  }
}

export interface CloudProfileData {
  ownerId: string;
  name: string;
  deviceModel: DeviceModel;
  selectedIds: string[];
  customPackages: PocoPackage[];
  savedThemes: Record<string, unknown>[];
  systemSnapshots: SystemSettingsSnapshot[];
  perAppRules: PerAppDisplayRule[];
  completedAdSteps: string[];
  chargeLimit80: boolean;
  autoBackupBeforeUninstall: boolean;
  createdAtMs: number;
  updatedAtMs: number;
}

export interface CloudProfileRecord extends CloudProfileData {
  id: string;
}

const CLOUD_PROFILES_COLLECTION = 'cloudProfiles';

function stripUndefinedDeep<T>(val: T): T {
  if (Array.isArray(val)) {
    return val
      .filter((item) => item !== undefined)
      .map((item) => stripUndefinedDeep(item)) as unknown as T;
  }
  if (val && typeof val === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(val as Record<string, unknown>)) {
      if (v !== undefined) {
        out[k] = stripUndefinedDeep(v);
      }
    }
    return out as T;
  }
  return val;
}

export function sanitizePerAppRules(raw: unknown): PerAppDisplayRule[] {
  if (!Array.isArray(raw)) return [];
  const allowedHz = new Set(['default', '30', '45', '60', '90', '120', '144']);
  const allowedScales = new Set(['1.0', '0.9', '0.85', '0.75', '0.65', '0.55']);
  const allowedResolutions = new Set(['native', '900x2000', '720x1600']);
  const allowedModes = new Set(['performance', 'battery', 'standard']);

  const dedup = new Map<string, PerAppDisplayRule>();
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const obj = item as Partial<PerAppDisplayRule>;
    if (typeof obj.packageId !== 'string' || !isValidPackageId(obj.packageId.trim())) {
      continue;
    }
    const pkg = obj.packageId.trim();
    const safeDpi =
      typeof obj.customDpi === 'number' &&
      Number.isFinite(obj.customDpi) &&
      obj.customDpi >= 280 &&
      obj.customDpi <= 600
        ? Math.round(obj.customDpi)
        : null;

    dedup.set(pkg, {
      packageId: pkg,
      appLabel:
        typeof obj.appLabel === 'string' && obj.appLabel.trim()
          ? obj.appLabel.trim().slice(0, 80)
          : pkg,
      targetHz: allowedHz.has(String(obj.targetHz))
        ? (obj.targetHz as PerAppDisplayRule['targetHz'])
        : '90',
      resolutionScale: allowedScales.has(String(obj.resolutionScale))
        ? (obj.resolutionScale as PerAppDisplayRule['resolutionScale'])
        : '1.0',
      customDpi: safeDpi,
      displayResolution: allowedResolutions.has(String(obj.displayResolution))
        ? (obj.displayResolution as PerAppDisplayRule['displayResolution'])
        : 'native',
      lockDisplayHz: Boolean(obj.lockDisplayHz),
      mode: allowedModes.has(String(obj.mode))
        ? (obj.mode as PerAppDisplayRule['mode'])
        : 'performance',
      useAngle: Boolean(obj.useAngle),
      updatedAtMs:
        typeof obj.updatedAtMs === 'number' && Number.isFinite(obj.updatedAtMs)
          ? Math.round(obj.updatedAtMs)
          : Date.now(),
    });
    if (dedup.size >= 60) break;
  }
  return Array.from(dedup.values());
}

function sanitizeThemes(raw: unknown): Record<string, unknown>[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((item): item is Record<string, unknown> =>
      Boolean(item) && typeof item === 'object' && !Array.isArray(item)
    )
    .slice(0, 20)
    .map((item) => stripUndefinedDeep(item));
}

function sanitizeSnapshots(raw: unknown): SystemSettingsSnapshot[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter(
      (item): item is SystemSettingsSnapshot =>
        Boolean(item) &&
        typeof item === 'object' &&
        typeof item.id === 'string' &&
        typeof item.capturedAtMs === 'number'
    )
    .slice(0, 12)
    .map((item) => stripUndefinedDeep(item));
}

function sanitizeCustomPackages(raw: unknown): PocoPackage[] {
  if (!Array.isArray(raw)) return [];
  const allowedCategories = new Set(['ads', 'miui', 'google', 'vendor', 'critical']);
  const allowedSafety = new Set(['safe', 'caution', 'critical']);
  return raw
    .filter(
      (item): item is PocoPackage =>
        Boolean(item) &&
        typeof item === 'object' &&
        typeof item.id === 'string' &&
        isValidPackageId(item.id)
    )
    .slice(0, 100)
    .map((item) => ({
      id: item.id.trim(),
      name:
        typeof item.name === 'string' && item.name.trim()
          ? item.name.trim().slice(0, 80)
          : item.id.trim(),
      category: allowedCategories.has(item.category) ? item.category : 'vendor',
      safety: allowedSafety.has(item.safety) ? item.safety : 'caution',
      models:
        item.models === '4g' || item.models === '5g' || item.models === 'universal'
          ? item.models
          : 'both',
      ramImpactMb:
        typeof item.ramImpactMb === 'number' &&
        Number.isFinite(item.ramImpactMb) &&
        item.ramImpactMb >= 0 &&
        item.ramImpactMb <= 2048
          ? Math.round(item.ramImpactMb)
          : 20,
      description:
        typeof item.description === 'string'
          ? item.description.slice(0, 240)
          : 'Paket kustom.',
      presets: [],
    }));
}

function toMillis(val: unknown, fallback: number): number {
  if (val instanceof Timestamp) return val.toMillis();
  if (val && typeof val === 'object' && 'toMillis' in val && typeof (val as { toMillis: () => number }).toMillis === 'function') {
    return (val as { toMillis: () => number }).toMillis();
  }
  if (typeof val === 'number' && Number.isFinite(val)) return val;
  return fallback;
}

export async function listUserCloudProfiles(
  uid: string
): Promise<CloudProfileRecord[]> {
  if (!uid) return [];
  try {
    const q = query(
      collection(db, CLOUD_PROFILES_COLLECTION),
      where('ownerId', '==', uid),
      limit(25)
    );
    const snap = await getDocs(q);
    const records: CloudProfileRecord[] = snap.docs.map((docSnap) => {
      const data = docSnap.data() as Record<string, unknown>;
      const now = Date.now();
      return {
        id: docSnap.id,
        ownerId: String(data.ownerId ?? uid),
        name:
          typeof data.name === 'string' && data.name.trim()
            ? data.name.trim()
            : 'Profil Android',
        deviceModel:
          data.deviceModel === '4g' ||
          data.deviceModel === '5g' ||
          data.deviceModel === 'universal'
            ? data.deviceModel
            : 'universal',
        selectedIds: Array.isArray(data.selectedIds)
          ? data.selectedIds
              .filter((id): id is string => typeof id === 'string')
              .slice(0, 500)
          : [],
        customPackages: sanitizeCustomPackages(data.customPackages),
        savedThemes: sanitizeThemes(data.savedThemes),
        systemSnapshots: sanitizeSnapshots(data.systemSnapshots),
        perAppRules: sanitizePerAppRules(data.perAppRules),
        completedAdSteps: Array.isArray(data.completedAdSteps)
          ? data.completedAdSteps
              .filter((s): s is string => typeof s === 'string')
              .slice(0, 50)
          : [],
        chargeLimit80: Boolean(data.chargeLimit80),
        autoBackupBeforeUninstall: Boolean(data.autoBackupBeforeUninstall),
        createdAtMs: toMillis(data.createdAt, now),
        updatedAtMs: toMillis(data.updatedAt, now),
      };
    });

    return records.sort((a, b) => b.updatedAtMs - a.updatedAtMs);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, CLOUD_PROFILES_COLLECTION);
  }
}

export interface SaveCloudProfileInput {
  profileId?: string;
  name: string;
  deviceModel: DeviceModel;
  selectedIds: string[];
  customPackages: PocoPackage[];
  savedThemes: unknown[];
  systemSnapshots: SystemSettingsSnapshot[];
  perAppRules: PerAppDisplayRule[];
  completedAdSteps: string[];
  chargeLimit80: boolean;
  autoBackupBeforeUninstall: boolean;
}

export async function saveUserCloudProfile(
  input: SaveCloudProfileInput
): Promise<string> {
  const uid = auth.currentUser?.uid;
  if (!uid) {
    throw new Error('Silakan masuk dengan akun Google terlebih dahulu.');
  }

  const safeName = input.name.trim().slice(0, 80) || 'Profil Android Saya';
  const safeSelected = input.selectedIds
    .filter((id) => typeof id === 'string' && isValidPackageId(id))
    .slice(0, 500);
  const safeCustom = sanitizeCustomPackages(input.customPackages);
  const safeThemes = sanitizeThemes(input.savedThemes);
  const safeSnapshots = sanitizeSnapshots(input.systemSnapshots);
  const safePerApp = sanitizePerAppRules(input.perAppRules);
  const safeAdSteps = input.completedAdSteps
    .filter((s) => typeof s === 'string' && s.length > 0 && s.length <= 64)
    .slice(0, 50);

  const isUpdate = Boolean(
    input.profileId && /^[a-zA-Z0-9_\-]{1,128}$/.test(input.profileId)
  );
  const docId =
    isUpdate && input.profileId
      ? input.profileId
      : `prof_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;

  const docRef = doc(db, CLOUD_PROFILES_COLLECTION, docId);
  const path = `${CLOUD_PROFILES_COLLECTION}/${docId}`;

  if (isUpdate) {
    try {
      await updateDoc(docRef, {
        name: safeName,
        deviceModel: input.deviceModel,
        selectedIds: safeSelected,
        customPackages: safeCustom,
        savedThemes: safeThemes,
        systemSnapshots: safeSnapshots,
        perAppRules: safePerApp,
        completedAdSteps: safeAdSteps,
        chargeLimit80: Boolean(input.chargeLimit80),
        autoBackupBeforeUninstall: Boolean(input.autoBackupBeforeUninstall),
        updatedAt: serverTimestamp(),
      });
      return docId;
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, path);
    }
  } else {
    try {
      await setDoc(docRef, {
        ownerId: uid,
        name: safeName,
        deviceModel: input.deviceModel,
        selectedIds: safeSelected,
        customPackages: safeCustom,
        savedThemes: safeThemes,
        systemSnapshots: safeSnapshots,
        perAppRules: safePerApp,
        completedAdSteps: safeAdSteps,
        chargeLimit80: Boolean(input.chargeLimit80),
        autoBackupBeforeUninstall: Boolean(input.autoBackupBeforeUninstall),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      return docId;
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, path);
    }
  }
}

export async function deleteUserCloudProfile(profileId: string): Promise<void> {
  if (!/^[a-zA-Z0-9_\-]{1,128}$/.test(profileId)) {
    throw new Error('ID profil cloud tidak valid.');
  }
  const path = `${CLOUD_PROFILES_COLLECTION}/${profileId}`;
  try {
    await deleteDoc(doc(db, CLOUD_PROFILES_COLLECTION, profileId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}
