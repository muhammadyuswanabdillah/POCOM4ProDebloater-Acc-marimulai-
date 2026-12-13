const SECURITY_LOCK_STORAGE = 'poco_debloater_sec_lock_v1';
const PBKDF2_ITERATIONS = 120000;

export interface SecurityLockConfig {
  enabled: boolean;
  saltHex: string;
  hashHex: string;
  iterations: number;
  autoLockMinutes: 0 | 3 | 5 | 15;
  failedAttempts: number;
  lockedUntil: number;
  strictTerminalGuard: boolean;
}

const DEFAULT_LOCK_CONFIG: SecurityLockConfig = {
  enabled: false,
  saltHex: '',
  hashHex: '',
  iterations: PBKDF2_ITERATIONS,
  autoLockMinutes: 5,
  failedAttempts: 0,
  lockedUntil: 0,
  strictTerminalGuard: true,
};

function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function hexToBytes(hex: string): Uint8Array {
  const clean = hex.trim();
  if (!clean || clean.length % 2 !== 0) return new Uint8Array(0);
  const out = new Uint8Array(clean.length / 2);
  for (let i = 0; i < out.length; i++) {
    out[i] = parseInt(clean.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

function timingSafeEqualHex(a: string, b: string): boolean {
  if (a.length !== b.length || a.length === 0) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

export async function derivePinHashHex(
  pin: string,
  saltHex: string,
  iterations = PBKDF2_ITERATIONS
): Promise<string> {
  const enc = new TextEncoder();
  const baseKey = await crypto.subtle.importKey(
    'raw',
    enc.encode(pin),
    { name: 'PBKDF2' },
    false,
    ['deriveBits']
  );
  const saltBytes = hexToBytes(saltHex);
  const bits = await crypto.subtle.deriveBits(
    {
      name: 'PBKDF2',
      salt: saltBytes.buffer as ArrayBuffer,
      iterations,
      hash: 'SHA-256',
    },
    baseKey,
    256
  );
  return bytesToHex(new Uint8Array(bits));
}

export async function sha256ShortFingerprint(text: string): Promise<string> {
  const bytes = new TextEncoder().encode(text);
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return bytesToHex(new Uint8Array(digest))
    .slice(0, 16)
    .toUpperCase()
    .match(/.{1,4}/g)!
    .join(':');
}

export function loadSecurityLockConfig(): SecurityLockConfig {
  try {
    const raw = localStorage.getItem(SECURITY_LOCK_STORAGE);
    if (!raw) return { ...DEFAULT_LOCK_CONFIG };
    const parsed = JSON.parse(raw) as Partial<SecurityLockConfig>;
    const autoLock =
      parsed.autoLockMinutes === 0 ||
      parsed.autoLockMinutes === 3 ||
      parsed.autoLockMinutes === 5 ||
      parsed.autoLockMinutes === 15
        ? parsed.autoLockMinutes
        : 5;
    return {
      enabled: Boolean(parsed.enabled && parsed.saltHex && parsed.hashHex),
      saltHex: typeof parsed.saltHex === 'string' ? parsed.saltHex : '',
      hashHex: typeof parsed.hashHex === 'string' ? parsed.hashHex : '',
      iterations:
        typeof parsed.iterations === 'number' && parsed.iterations >= 10000
          ? parsed.iterations
          : PBKDF2_ITERATIONS,
      autoLockMinutes: autoLock,
      failedAttempts:
        typeof parsed.failedAttempts === 'number' && parsed.failedAttempts >= 0
          ? parsed.failedAttempts
          : 0,
      lockedUntil:
        typeof parsed.lockedUntil === 'number' && parsed.lockedUntil >= 0
          ? parsed.lockedUntil
          : 0,
      strictTerminalGuard:
        typeof parsed.strictTerminalGuard === 'boolean'
          ? parsed.strictTerminalGuard
          : true,
    };
  } catch {
    return { ...DEFAULT_LOCK_CONFIG };
  }
}

export function saveSecurityLockConfig(cfg: SecurityLockConfig): void {
  try {
    localStorage.setItem(SECURITY_LOCK_STORAGE, JSON.stringify(cfg));
  } catch {
    // Ignore storage quota failure
  }
}

export function clearSecurityLockConfig(): void {
  try {
    localStorage.removeItem(SECURITY_LOCK_STORAGE);
  } catch {
    // Ignore storage error
  }
}

export function isValidPinFormat(pin: string): boolean {
  return /^\d{4,8}$/.test(pin.trim());
}

export async function createPinSecurityConfig(
  pin: string,
  autoLockMinutes: 0 | 3 | 5 | 15,
  strictTerminalGuard: boolean
): Promise<SecurityLockConfig> {
  if (!isValidPinFormat(pin)) {
    throw new Error('PIN harus terdiri dari 4 sampai 8 digit angka.');
  }
  const saltBytes = crypto.getRandomValues(new Uint8Array(16));
  const saltHex = bytesToHex(saltBytes);
  const hashHex = await derivePinHashHex(pin.trim(), saltHex, PBKDF2_ITERATIONS);
  const cfg: SecurityLockConfig = {
    enabled: true,
    saltHex,
    hashHex,
    iterations: PBKDF2_ITERATIONS,
    autoLockMinutes,
    failedAttempts: 0,
    lockedUntil: 0,
    strictTerminalGuard,
  };
  saveSecurityLockConfig(cfg);
  return cfg;
}

export async function verifyPinWithBackoff(
  pin: string,
  cfg: SecurityLockConfig
): Promise<{
  ok: boolean;
  updatedConfig: SecurityLockConfig;
  cooldownSeconds: number;
}> {
  const now = Date.now();
  if (cfg.lockedUntil > now) {
    return {
      ok: false,
      updatedConfig: cfg,
      cooldownSeconds: Math.ceil((cfg.lockedUntil - now) / 1000),
    };
  }

  const candidateHash = await derivePinHashHex(
    pin.trim(),
    cfg.saltHex,
    cfg.iterations
  );
  if (timingSafeEqualHex(candidateHash, cfg.hashHex)) {
    const updatedConfig: SecurityLockConfig = {
      ...cfg,
      failedAttempts: 0,
      lockedUntil: 0,
    };
    saveSecurityLockConfig(updatedConfig);
    return { ok: true, updatedConfig, cooldownSeconds: 0 };
  }

  const nextFails = cfg.failedAttempts + 1;
  let cooldownSeconds = 0;
  if (nextFails >= 5) {
    const step = Math.min(4, nextFails - 5);
    cooldownSeconds = Math.min(300, 30 * Math.pow(2, step));
  }
  const updatedConfig: SecurityLockConfig = {
    ...cfg,
    failedAttempts: nextFails,
    lockedUntil: cooldownSeconds > 0 ? now + cooldownSeconds * 1000 : 0,
  };
  saveSecurityLockConfig(updatedConfig);
  return { ok: false, updatedConfig, cooldownSeconds };
}

// === INPUT & COMMAND INJECTION GUARDS ===

const PACKAGE_ID_REGEX = /^[a-zA-Z0-9_]+(\.[a-zA-Z0-9_]+)+$/;
const DNS_HOSTNAME_REGEX =
  /^[a-zA-Z0-9]([a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?(\.[a-zA-Z0-9]([a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?)+$/;

export function isValidPackageId(pkgId: string): boolean {
  const trimmed = pkgId.trim();
  return (
    trimmed.length >= 3 &&
    trimmed.length <= 128 &&
    PACKAGE_ID_REGEX.test(trimmed)
  );
}

export function sanitizePackageIdList(ids: unknown): string[] {
  if (!Array.isArray(ids)) return [];
  const seen = new Set<string>();
  const valid: string[] = [];
  for (const raw of ids) {
    if (typeof raw !== 'string') continue;
    const trimmed = raw.trim();
    if (isValidPackageId(trimmed) && !seen.has(trimmed)) {
      seen.add(trimmed);
      valid.push(trimmed);
    }
  }
  return valid;
}

export function isValidDnsHostname(hostname: string): boolean {
  const trimmed = hostname.trim();
  return (
    trimmed.length >= 4 &&
    trimmed.length <= 253 &&
    DNS_HOSTNAME_REGEX.test(trimmed)
  );
}

export function isSafeRemoteApkPath(apkPath: string): boolean {
  const p = apkPath.trim();
  if (!p || p.includes('..') || /["'`$;|&<>\\\r\n]/.test(p)) return false;
  return (
    p.startsWith('/data/app/') ||
    p.startsWith('/system/') ||
    p.startsWith('/product/') ||
    p.startsWith('/vendor/') ||
    p.startsWith('/system_ext/') ||
    p.startsWith('/apex/') ||
    p.startsWith('/odm/')
  );
}

export function sanitizeLocalFilename(name: string): string {
  const cleaned = name
    .replace(/[/\\:*?"<>|`$\r\n]/g, '_')
    .replace(/\.\./g, '_')
    .trim();
  return cleaned || `file_${Date.now()}`;
}

export function escapeCsvCell(value: string): string {
  const str = String(value ?? '');
  const formulaSafe = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
  return `"${formulaSafe.replace(/"/g, '""')}"`;
}

export function escapeHtml(value: string): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function isSafeHttpsUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    return parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

export function validateTerminalShellCommand(
  rawCmd: string,
  strictGuard: boolean
): { ok: boolean; cleanCmd: string; reason?: string } {
  const stripped = rawCmd.trim().replace(/^adb\s+shell\s+/i, '');
  if (!stripped) {
    return { ok: false, cleanCmd: '', reason: 'Perintah tidak boleh kosong.' };
  }
  if (/[\x00-\x08\x0b\x0c\x0e-\x1f\r\n]/.test(stripped)) {
    return {
      ok: false,
      cleanCmd: '',
      reason: 'Perintah mengandung karakter kontrol atau baris baru yang tidak diizinkan.',
    };
  }
  if (stripped.length > 500) {
    return {
      ok: false,
      cleanCmd: '',
      reason: 'Panjang perintah melebihi batas aman (500 karakter).',
    };
  }

  if (strictGuard) {
    const dangerousPatterns: Array<{ re: RegExp; msg: string }> = [
      {
        re: /(?:^|[;&|]\s*)rm\s+-[^\s]*r[^\s]*\s+\/?(?:$|\*|system|data|vendor|sdcard\/?\s*$)/i,
        msg: 'Perintah penghapusan rekursif pada partisi root/utama diblokir oleh Mode Ketat.',
      },
      {
        re: /\b(dd\s+if=|mkfs|mke2fs|wipe\s+data|format\s+)/i,
        msg: 'Perintah tulis/format partisi mentah diblokir untuk mencegah kerusakan sistem.',
      },
      {
        re: /\breboot\s+edl\b/i,
        msg: 'Perintah reboot ke mode EDL diblokir oleh Mode Ketat.',
      },
      {
        re: /(?:^|[;&|]\s*)su(?:\s|$)/i,
        msg: 'Perintah eskalasi root (su) diblokir dalam mode non-root.',
      },
    ];
    for (const check of dangerousPatterns) {
      if (check.re.test(stripped)) {
        return { ok: false, cleanCmd: stripped, reason: check.msg };
      }
    }
  }

  return { ok: true, cleanCmd: stripped };
}
