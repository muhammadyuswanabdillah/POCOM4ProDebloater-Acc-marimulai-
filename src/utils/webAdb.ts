// Minimal, self-contained WebUSB ADB client for Chromium browsers.
// Supports shell commands and ADB sync: file pull/push for APK backup & restore.
import {
  isSafeRemoteApkPath,
  isValidDnsHostname,
  isValidPackageId,
  sanitizeLocalFilename,
  sha256ShortFingerprint,
} from './security';

const ADB_CLASS = 0xff;
const ADB_SUBCLASS = 0x42;
const ADB_PROTOCOL = 0x01;

const CMD_CNXN = 0x4e584e43;
const CMD_AUTH = 0x48545541;
const CMD_OPEN = 0x4e45504f;
const CMD_OKAY = 0x59414b4f;
const CMD_CLSE = 0x45534c43;
const CMD_WRTE = 0x45545257;

const AUTH_TOKEN = 1;
const AUTH_SIGNATURE = 2;
const AUTH_RSAPUBLICKEY = 3;

const ADB_VERSION = 0x01000000;
const MAX_PAYLOAD = 256 * 1024;
const SYNC_DATA_MAX = 64 * 1024;

interface UsbEndpoint {
  endpointNumber: number;
  direction: 'in' | 'out';
  type: 'bulk' | 'interrupt' | 'isochronous';
}

interface UsbAlternateInterface {
  interfaceClass: number;
  interfaceSubclass: number;
  interfaceProtocol: number;
  endpoints: UsbEndpoint[];
}

interface UsbInterface {
  interfaceNumber: number;
  alternates: UsbAlternateInterface[];
}

interface UsbConfiguration {
  configurationValue: number;
  interfaces: UsbInterface[];
}

export interface UsbDeviceLike {
  productName?: string;
  manufacturerName?: string;
  serialNumber?: string;
  opened: boolean;
  configuration: UsbConfiguration | null;
  configurations: UsbConfiguration[];
  open(): Promise<void>;
  close(): Promise<void>;
  selectConfiguration(configurationValue: number): Promise<void>;
  claimInterface(interfaceNumber: number): Promise<void>;
  releaseInterface(interfaceNumber: number): Promise<void>;
  transferIn(
    endpointNumber: number,
    length: number
  ): Promise<{ data?: DataView; status: string }>;
  transferOut(
    endpointNumber: number,
    data: BufferSource
  ): Promise<{ bytesWritten: number; status: string }>;
}

interface NavigatorWithUsb {
  usb?: {
    requestDevice(options: {
      filters: Array<{
        classCode: number;
        subclassCode: number;
        protocolCode: number;
      }>;
    }): Promise<UsbDeviceLike>;
  };
}

export type DetectedAndroidBrand =
  | 'xiaomi'
  | 'samsung'
  | 'oppo'
  | 'vivo'
  | 'transsion'
  | 'google'
  | 'other';

export interface AdbDeviceInfo {
  productName: string;
  serial: string;
  deviceCodename: string;
  modelName: string;
  androidVersion: string;
  miuiVersion: string;
  brand: string;
  manufacturer: string;
  platform: string;
  hardware: string;
  detectedBrandId: DetectedAndroidBrand;
  isXiaomiFamily: boolean;
  socDisplayName: string;
}

export function detectAndroidBrandFromProps(
  brandRaw: string,
  manufacturerRaw: string,
  modelRaw: string
): DetectedAndroidBrand {
  const combined = `${brandRaw} ${manufacturerRaw} ${modelRaw}`.toLowerCase();
  if (/(xiaomi|poco|redmi|blackshark)/i.test(combined)) return 'xiaomi';
  if (/(samsung|galaxy)/i.test(combined)) return 'samsung';
  if (/(oppo|realme|oneplus|oplus)/i.test(combined)) return 'oppo';
  if (/(vivo|iqoo)/i.test(combined)) return 'vivo';
  if (/(infinix|tecno|itel|transsion)/i.test(combined)) return 'transsion';
  if (/(google|pixel)/i.test(combined)) return 'google';
  return 'other';
}

export function detectSocDisplayName(
  platformRaw: string,
  hardwareRaw: string,
  codenameRaw: string
): string {
  const combined = `${platformRaw} ${hardwareRaw} ${codenameRaw}`.toLowerCase();
  if (/(fleur|miel|mt6781)/i.test(combined)) return 'MediaTek Helio G96';
  if (/(evergreen|mt6833)/i.test(combined)) return 'MediaTek Dimensity 810';
  if (/(mt6\d{3}|mt8\d{3}|mediatek)/i.test(combined)) {
    const mtMatch = combined.match(/mt\d{4}[a-z]?/i);
    return mtMatch ? `MediaTek (${mtMatch[0].toUpperCase()})` : 'MediaTek SoC';
  }
  if (/(qcom|qualcomm|sm\d{4}|sdm\d+|msm\d+|lahaina|taro|kalama|pineapple|kona|bengal|trinket)/i.test(combined)) {
    const qMatch = combined.match(/sm\d{4}/i);
    return qMatch ? `Qualcomm Snapdragon (${qMatch[0].toUpperCase()})` : 'Qualcomm Snapdragon';
  }
  if (/(exynos|s5e\d+|universal\d+)/i.test(combined)) {
    return 'Samsung Exynos';
  }
  if (/(gs\d{3}|tensor|zuma|cloudripper|oriole|cheetah)/i.test(combined)) {
    return 'Google Tensor';
  }
  if (/(unisoc|ums\d+|sp\d+)/i.test(combined)) {
    return 'UNISOC SoC';
  }
  return platformRaw ? platformRaw.toUpperCase() : 'Android SoC';
}

interface AdbPacket {
  command: number;
  arg0: number;
  arg1: number;
  payload: Uint8Array;
}

const KEY_STORAGE = 'poco_debloater_adb_rsa_v1';

// PKCS#1 v1.5 SHA-1 DigestInfo prefix
const SHA1_DER_PREFIX = new Uint8Array([
  0x30, 0x21, 0x30, 0x09, 0x06, 0x05, 0x2b, 0x0e, 0x03, 0x02, 0x1a, 0x05, 0x00,
  0x04, 0x14,
]);

function base64ToBytes(b64: string): Uint8Array {
  const bin = atob(b64.replace(/-/g, '+').replace(/_/g, '/'));
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

function bytesToBase64(bytes: Uint8Array): string {
  let bin = '';
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  return btoa(bin);
}

function modPow(base: bigint, exp: bigint, mod: bigint): bigint {
  let result = 1n;
  let b = base % mod;
  let e = exp;
  while (e > 0n) {
    if ((e & 1n) === 1n) result = (result * b) % mod;
    e >>= 1n;
    b = (b * b) % mod;
  }
  return result;
}

function modInverse(a: bigint, m: bigint): bigint {
  const m0 = m;
  let y = 0n;
  let x = 1n;
  let aa = a;
  let mm = m;
  while (aa > 1n) {
    const q = aa / mm;
    let t = mm;
    mm = aa % mm;
    aa = t;
    t = y;
    y = x - q * y;
    x = t;
  }
  if (x < 0n) x += m0;
  return x;
}

function bytesToBigInt(bytes: Uint8Array): bigint {
  let res = 0n;
  for (let i = 0; i < bytes.length; i++) {
    res = (res << 8n) | BigInt(bytes[i]);
  }
  return res;
}

function bigIntToBytesLE(val: bigint, byteLen: number): Uint8Array {
  const out = new Uint8Array(byteLen);
  let v = val;
  for (let i = 0; i < byteLen; i++) {
    out[i] = Number(v & 0xffn);
    v >>= 8n;
  }
  return out;
}

function bigIntToBytesBE(val: bigint, byteLen: number): Uint8Array {
  const out = new Uint8Array(byteLen);
  let v = val;
  for (let i = byteLen - 1; i >= 0; i--) {
    out[i] = Number(v & 0xffn);
    v >>= 8n;
  }
  return out;
}

interface StoredRsaKey {
  jwk: JsonWebKey;
  adbPublicKey: string;
}

function encodeAdbPublicKey(nBytesBE: Uint8Array, eVal: bigint): string {
  const modWords = 64; // 2048 bits / 32
  const n = bytesToBigInt(nBytesBE);
  const r32 = 1n << 32n;
  const n0inv = Number((r32 - modInverse(n % r32, r32)) % r32);
  const r = 1n << 2048n;
  const rr = (r * r) % n;

  const buf = new ArrayBuffer(524);
  const view = new DataView(buf);
  const u8 = new Uint8Array(buf);

  view.setUint32(0, modWords, true);
  view.setUint32(4, n0inv, true);
  u8.set(bigIntToBytesLE(n, 256), 8);
  u8.set(bigIntToBytesLE(rr, 256), 264);
  view.setUint32(520, Number(eVal), true);

  return `${bytesToBase64(u8)} poco-debloater@webusb\0`;
}

export async function getAdbPublicKeyFingerprint(): Promise<string | null> {
  try {
    const saved = localStorage.getItem(KEY_STORAGE);
    if (!saved) return null;
    const parsed = JSON.parse(saved) as StoredRsaKey;
    if (!parsed.adbPublicKey || typeof parsed.adbPublicKey !== 'string') {
      return null;
    }
    return await sha256ShortFingerprint(parsed.adbPublicKey);
  } catch {
    return null;
  }
}

export function resetStoredAdbKey(): void {
  try {
    localStorage.removeItem(KEY_STORAGE);
  } catch {
    // Ignore storage removal errors
  }
}

async function getOrCreateAdbKey(): Promise<StoredRsaKey> {
  try {
    const saved = localStorage.getItem(KEY_STORAGE);
    if (saved) {
      const parsed = JSON.parse(saved) as StoredRsaKey;
      if (parsed.jwk && parsed.adbPublicKey) return parsed;
    }
  } catch {
    // Ignore storage read errors
  }

  const keyPair = await crypto.subtle.generateKey(
    {
      name: 'RSASSA-PKCS1-v1_5',
      modulusLength: 2048,
      publicExponent: new Uint8Array([0x01, 0x00, 0x01]),
      hash: 'SHA-1',
    },
    true,
    ['sign', 'verify']
  );

  const jwk = await crypto.subtle.exportKey('jwk', keyPair.privateKey);
  const nBytes = base64ToBytes(jwk.n!);
  const eBytes = base64ToBytes(jwk.e!);
  const adbPublicKey = encodeAdbPublicKey(nBytes, bytesToBigInt(eBytes));

  const record: StoredRsaKey = { jwk, adbPublicKey };
  try {
    localStorage.setItem(KEY_STORAGE, JSON.stringify(record));
  } catch {
    // Ignore storage write errors
  }
  return record;
}

function signAdbToken(token: Uint8Array, jwk: JsonWebKey): Uint8Array {
  const n = bytesToBigInt(base64ToBytes(jwk.n!));
  const d = bytesToBigInt(base64ToBytes(jwk.d!));
  const k = 256;
  const t = new Uint8Array(SHA1_DER_PREFIX.length + token.length);
  t.set(SHA1_DER_PREFIX, 0);
  t.set(token, SHA1_DER_PREFIX.length);

  const psLen = k - t.length - 3;
  const em = new Uint8Array(k);
  em[0] = 0x00;
  em[1] = 0x01;
  em.fill(0xff, 2, 2 + psLen);
  em[2 + psLen] = 0x00;
  em.set(t, 3 + psLen);

  const m = bytesToBigInt(em);
  const s = modPow(m, d, n);
  return bigIntToBytesBE(s, k);
}

function concatUint8(chunks: Uint8Array[]): Uint8Array {
  let total = 0;
  for (const c of chunks) total += c.length;
  const out = new Uint8Array(total);
  let offset = 0;
  for (const c of chunks) {
    out.set(c, offset);
    offset += c.length;
  }
  return out;
}

function buildSyncRequest(tag: string, strArg: string): Uint8Array {
  const encoder = new TextEncoder();
  const argBytes = encoder.encode(strArg);
  const buf = new ArrayBuffer(8 + argBytes.length);
  const view = new DataView(buf);
  const u8 = new Uint8Array(buf);
  for (let i = 0; i < 4; i++) u8[i] = tag.charCodeAt(i);
  view.setUint32(4, argBytes.length, true);
  u8.set(argBytes, 8);
  return u8;
}

function buildSyncIntPacket(tag: string, value: number, data?: Uint8Array): Uint8Array {
  const payload = data ?? new Uint8Array(0);
  const buf = new ArrayBuffer(8 + payload.length);
  const view = new DataView(buf);
  const u8 = new Uint8Array(buf);
  for (let i = 0; i < 4; i++) u8[i] = tag.charCodeAt(i);
  view.setUint32(4, value, true);
  if (payload.length > 0) u8.set(payload, 8);
  return u8;
}

export function isWebUsbSupported(): boolean {
  return typeof navigator !== 'undefined' && 'usb' in navigator;
}

export class WebAdbClient {
  private device: UsbDeviceLike | null = null;
  private interfaceNumber = -1;
  private inEndpoint = -1;
  private outEndpoint = -1;
  private nextLocalId = 1;
  private connected = false;
  private queue: Promise<unknown> = Promise.resolve();

  public isConnected(): boolean {
    return this.connected && this.device !== null;
  }

  private enqueue<T>(fn: () => Promise<T>): Promise<T> {
    const run = this.queue.then(fn, fn);
    this.queue = run.then(
      () => undefined,
      () => undefined
    );
    return run;
  }

  private async writePacket(
    command: number,
    arg0: number,
    arg1: number,
    payload?: Uint8Array
  ): Promise<void> {
    if (!this.device) throw new Error('Perangkat USB belum terhubung.');
    const data = payload ?? new Uint8Array(0);
    let checksum = 0;
    for (let i = 0; i < data.length; i++) {
      checksum = (checksum + data[i]) >>> 0;
    }

    const header = new ArrayBuffer(24);
    const view = new DataView(header);
    view.setUint32(0, command, true);
    view.setUint32(4, arg0, true);
    view.setUint32(8, arg1, true);
    view.setUint32(12, data.length, true);
    view.setUint32(16, checksum, true);
    view.setUint32(20, (command ^ 0xffffffff) >>> 0, true);

    await this.device.transferOut(this.outEndpoint, header);
    if (data.length > 0) {
      await this.device.transferOut(
        this.outEndpoint,
        data as unknown as BufferSource
      );
    }
  }

  private async readExact(length: number): Promise<Uint8Array> {
    if (!this.device) throw new Error('Perangkat USB terputus.');
    const out = new Uint8Array(length);
    let offset = 0;
    while (offset < length) {
      const res = await this.device.transferIn(
        this.inEndpoint,
        Math.max(64, length - offset)
      );
      if (res.status !== 'ok' || !res.data) {
        throw new Error(`Gagal membaca USB (${res.status}).`);
      }
      const chunk = new Uint8Array(
        res.data.buffer,
        res.data.byteOffset,
        res.data.byteLength
      );
      if (chunk.length > length - offset) {
        out.set(chunk.subarray(0, length - offset), offset);
        offset = length;
      } else {
        out.set(chunk, offset);
        offset += chunk.length;
      }
    }
    return out;
  }

  private async readPacket(): Promise<AdbPacket> {
    const headerBytes = await this.readExact(24);
    const view = new DataView(headerBytes.buffer, headerBytes.byteOffset, 24);
    const command = view.getUint32(0, true);
    const arg0 = view.getUint32(4, true);
    const arg1 = view.getUint32(8, true);
    const length = view.getUint32(12, true);
    const payload =
      length > 0 ? await this.readExact(length) : new Uint8Array(0);
    return { command, arg0, arg1, payload };
  }

  public async connect(onStatus?: (msg: string) => void): Promise<AdbDeviceInfo> {
    const nav = navigator as unknown as NavigatorWithUsb;
    if (!nav.usb) {
      throw new Error(
        'Browser ini tidak mendukung WebUSB. Gunakan Google Chrome atau Microsoft Edge di komputer/Android.'
      );
    }

    onStatus?.('Memilih perangkat Android via WebUSB...');
    const device = await nav.usb.requestDevice({
      filters: [
        {
          classCode: ADB_CLASS,
          subclassCode: ADB_SUBCLASS,
          protocolCode: ADB_PROTOCOL,
        },
      ],
    });

    this.device = device;
    await device.open();

    if (!device.configuration && device.configurations.length > 0) {
      await device.selectConfiguration(
        device.configurations[0].configurationValue
      );
    }

    const config = device.configuration ?? device.configurations[0];
    if (!config) throw new Error('Konfigurasi USB perangkat tidak ditemukan.');

    let foundIface = -1;
    let foundIn = -1;
    let foundOut = -1;

    for (const iface of config.interfaces) {
      for (const alt of iface.alternates) {
        if (
          alt.interfaceClass === ADB_CLASS &&
          alt.interfaceSubclass === ADB_SUBCLASS &&
          alt.interfaceProtocol === ADB_PROTOCOL
        ) {
          foundIface = iface.interfaceNumber;
          for (const ep of alt.endpoints) {
            if (ep.direction === 'in' && ep.type === 'bulk')
              foundIn = ep.endpointNumber;
            if (ep.direction === 'out' && ep.type === 'bulk')
              foundOut = ep.endpointNumber;
          }
          break;
        }
      }
      if (foundIface !== -1) break;
    }

    if (foundIface === -1 || foundIn === -1 || foundOut === -1) {
      throw new Error('Antarmuka ADB tidak ditemukan pada perangkat ini.');
    }

    this.interfaceNumber = foundIface;
    this.inEndpoint = foundIn;
    this.outEndpoint = foundOut;

    try {
      await device.claimInterface(foundIface);
    } catch {
      await device.close();
      this.device = null;
      throw new Error(
        'Port USB sedang dipakai oleh ADB lain di komputer Anda. Jalankan "adb kill-server" di terminal komputer, lalu coba hubungkan lagi.'
      );
    }

    onStatus?.('Melakukan handshake ADB...');
    const encoder = new TextEncoder();
    const banner = encoder.encode('host::features=shell_v2,cmd\0');
    await this.writePacket(CMD_CNXN, ADB_VERSION, MAX_PAYLOAD, banner);

    const rsaKey = await getOrCreateAdbKey();
    let triedSignature = false;

    while (true) {
      const pkt = await this.readPacket();
      if (pkt.command === CMD_CNXN) {
        this.connected = true;
        break;
      }
      if (pkt.command === CMD_AUTH && pkt.arg0 === AUTH_TOKEN) {
        if (!triedSignature) {
          triedSignature = true;
          const sig = signAdbToken(pkt.payload, rsaKey.jwk);
          await this.writePacket(CMD_AUTH, AUTH_SIGNATURE, 0, sig);
        } else {
          onStatus?.(
            'Menunggu persetujuan "Izinkan USB Debugging" di layar perangkat Android Anda...'
          );
          const pubBytes = encoder.encode(rsaKey.adbPublicKey);
          await this.writePacket(CMD_AUTH, AUTH_RSAPUBLICKEY, 0, pubBytes);
        }
      } else {
        throw new Error('Autentikasi ADB ditolak atau gagal.');
      }
    }

    onStatus?.('Membaca informasi perangkat...');
    const propsOutput = await this.shell(
      'echo "DEVICE=$(getprop ro.product.device)"; echo "MODEL=$(getprop ro.product.model)"; echo "BRAND=$(getprop ro.product.brand)"; echo "MANUFACTURER=$(getprop ro.product.manufacturer)"; echo "ANDROID=$(getprop ro.build.version.release)"; echo "MIUI=$(getprop ro.miui.ui.version.name)"; echo "ONEUI=$(getprop ro.build.version.oneui)"; echo "OPPOROM=$(getprop ro.build.version.opporom)"; echo "VIVOOS=$(getprop ro.vivo.os.version)"; echo "PLATFORM=$(getprop ro.board.platform)"; echo "HARDWARE=$(getprop ro.hardware)"'
    );

    const parseProp = (key: string) => {
      const match = propsOutput.match(new RegExp(`^${key}=(.*)$`, 'm'));
      return match ? match[1].trim() : '';
    };

    const codename = parseProp('DEVICE') || 'unknown';
    const modelName = parseProp('MODEL') || device.productName || 'Android Device';
    const brand = parseProp('BRAND') || device.manufacturerName || '';
    const manufacturer = parseProp('MANUFACTURER') || brand || '';
    const platform = parseProp('PLATFORM');
    const hardware = parseProp('HARDWARE');
    const miuiRaw = parseProp('MIUI');
    const oneUiRaw = parseProp('ONEUI');
    const oppoRomRaw = parseProp('OPPOROM');
    const vivoOsRaw = parseProp('VIVOOS');
    const detectedBrandId = detectAndroidBrandFromProps(brand, manufacturer, modelName);
    const isXiaomiFamily = detectedBrandId === 'xiaomi';

    let uiLabel = miuiRaw || '';
    if (!uiLabel && oneUiRaw) uiLabel = `One UI (${oneUiRaw})`;
    if (!uiLabel && oppoRomRaw) uiLabel = `ColorOS / Realme UI (${oppoRomRaw})`;
    if (!uiLabel && vivoOsRaw) uiLabel = `Funtouch / OriginOS (${vivoOsRaw})`;
    if (!uiLabel) {
      uiLabel = isXiaomiFamily ? 'MIUI / HyperOS' : `Android ${parseProp('ANDROID') || '-'}`;
    }

    return {
      productName: device.productName || modelName || 'Android Device',
      serial: device.serialNumber || '-',
      deviceCodename: codename,
      modelName,
      androidVersion: parseProp('ANDROID') || '-',
      miuiVersion: uiLabel,
      brand: brand || manufacturer || '-',
      manufacturer: manufacturer || brand || '-',
      platform,
      hardware,
      detectedBrandId,
      isXiaomiFamily,
      socDisplayName: detectSocDisplayName(platform, hardware, codename),
    };
  }

  private async runShellRaw(command: string): Promise<string> {
    if (!this.connected || !this.device) {
      throw new Error('Perangkat belum terhubung.');
    }

    const localId = this.nextLocalId++;
    const encoder = new TextEncoder();
    const decoder = new TextDecoder();
    const dest = encoder.encode(`shell:${command}\0`);

    await this.writePacket(CMD_OPEN, localId, 0, dest);

    let remoteId = 0;
    let output = '';

    while (true) {
      const pkt = await this.readPacket();
      if (pkt.arg1 !== localId) continue;

      if (pkt.command === CMD_OKAY) {
        if (remoteId === 0) remoteId = pkt.arg0;
      } else if (pkt.command === CMD_WRTE) {
        if (remoteId === 0) remoteId = pkt.arg0;
        output += decoder.decode(pkt.payload, { stream: true });
        await this.writePacket(CMD_OKAY, localId, remoteId);
      } else if (pkt.command === CMD_CLSE) {
        await this.writePacket(CMD_CLSE, localId, pkt.arg0);
        break;
      }
    }

    output += decoder.decode();
    return output.trim();
  }

  public shell(command: string): Promise<string> {
    return this.enqueue(() => this.runShellRaw(command));
  }

  private async waitForOkay(localId: number, currentRemoteId: number): Promise<number> {
    let remoteId = currentRemoteId;
    while (true) {
      const pkt = await this.readPacket();
      if (pkt.arg1 !== localId) continue;
      if (pkt.command === CMD_OKAY) {
        return pkt.arg0;
      }
      if (pkt.command === CMD_CLSE) {
        await this.writePacket(CMD_CLSE, localId, pkt.arg0);
        throw new Error('Stream ADB ditutup oleh perangkat.');
      }
      if (pkt.command === CMD_WRTE) {
        if (remoteId === 0) remoteId = pkt.arg0;
        await this.writePacket(CMD_OKAY, localId, remoteId);
      }
    }
  }

  public pullFile(
    remotePath: string,
    onProgress?: (bytesRead: number) => void
  ): Promise<Uint8Array> {
    return this.enqueue(async () => {
      if (!this.connected || !this.device) {
        throw new Error('Perangkat belum terhubung.');
      }

      const localId = this.nextLocalId++;
      const encoder = new TextEncoder();
      const decoder = new TextDecoder();
      await this.writePacket(CMD_OPEN, localId, 0, encoder.encode('sync:\0'));

      let remoteId = await this.waitForOkay(localId, 0);
      await this.writePacket(
        CMD_WRTE,
        localId,
        remoteId,
        buildSyncRequest('RECV', remotePath)
      );

      let buffer: Uint8Array = new Uint8Array(0);
      const dataChunks: Uint8Array[] = [];
      let totalReceived = 0;
      let done = false;

      const appendToBuffer = (next: Uint8Array) => {
        if (buffer.length === 0) {
          buffer = next;
        } else {
          buffer = concatUint8([buffer, next]);
        }
      };

      while (!done) {
        const pkt = await this.readPacket();
        if (pkt.arg1 !== localId) continue;

        if (pkt.command === CMD_OKAY) {
          continue;
        } else if (pkt.command === CMD_WRTE) {
          await this.writePacket(CMD_OKAY, localId, remoteId);
          appendToBuffer(pkt.payload);

          while (buffer.length >= 8) {
            const tag = String.fromCharCode(
              buffer[0],
              buffer[1],
              buffer[2],
              buffer[3]
            );
            const len = new DataView(
              buffer.buffer,
              buffer.byteOffset,
              buffer.byteLength
            ).getUint32(4, true);

            if (tag === 'DONE') {
              buffer = buffer.subarray(8);
              done = true;
              break;
            }

            if (buffer.length < 8 + len) {
              break;
            }

            const body = buffer.slice(8, 8 + len);
            buffer = buffer.subarray(8 + len);

            if (tag === 'DATA') {
              dataChunks.push(body);
              totalReceived += body.length;
              onProgress?.(totalReceived);
            } else if (tag === 'FAIL') {
              const errMsg = decoder.decode(body);
              await this.writePacket(CMD_CLSE, localId, remoteId);
              throw new Error(`ADB pull gagal (${remotePath}): ${errMsg}`);
            } else {
              await this.writePacket(CMD_CLSE, localId, remoteId);
              throw new Error(`Respons sync tidak dikenal: ${tag}`);
            }
          }
        } else if (pkt.command === CMD_CLSE) {
          await this.writePacket(CMD_CLSE, localId, pkt.arg0);
          if (!done) throw new Error('Koneksi sync terputus sebelum selesai.');
          break;
        }
      }

      if (!done) {
        throw new Error('Transfer file belum selesai.');
      }

      try {
        await this.writePacket(
          CMD_WRTE,
          localId,
          remoteId,
          buildSyncIntPacket('QUIT', 0)
        );
        await this.writePacket(CMD_CLSE, localId, remoteId);
      } catch {
        // Ignore close cleanup error
      }

      return concatUint8(dataChunks);
    });
  }

  public pushFile(
    remotePath: string,
    data: Uint8Array,
    onProgress?: (bytesWritten: number) => void
  ): Promise<void> {
    return this.enqueue(async () => {
      if (!this.connected || !this.device) {
        throw new Error('Perangkat belum terhubung.');
      }

      const localId = this.nextLocalId++;
      const encoder = new TextEncoder();
      const decoder = new TextDecoder();
      await this.writePacket(CMD_OPEN, localId, 0, encoder.encode('sync:\0'));

      const remoteId = await this.waitForOkay(localId, 0);

      // 33188 = 0100644 (regular file rw-r--r--)
      await this.writePacket(
        CMD_WRTE,
        localId,
        remoteId,
        buildSyncRequest('SEND', `${remotePath},33188`)
      );
      await this.waitForOkay(localId, remoteId);

      let offset = 0;
      while (offset < data.length) {
        const end = Math.min(offset + SYNC_DATA_MAX, data.length);
        const slice = data.subarray(offset, end);
        await this.writePacket(
          CMD_WRTE,
          localId,
          remoteId,
          buildSyncIntPacket('DATA', slice.length, slice)
        );
        await this.waitForOkay(localId, remoteId);
        offset = end;
        onProgress?.(offset);
      }

      const mtime = Math.floor(Date.now() / 1000);
      await this.writePacket(
        CMD_WRTE,
        localId,
        remoteId,
        buildSyncIntPacket('DONE', mtime)
      );
      await this.waitForOkay(localId, remoteId);

      // Read sync OKAY or FAIL response
      while (true) {
        const pkt = await this.readPacket();
        if (pkt.arg1 !== localId) continue;
        if (pkt.command === CMD_WRTE) {
          await this.writePacket(CMD_OKAY, localId, remoteId);
          if (pkt.payload.length >= 8) {
            const tag = String.fromCharCode(
              pkt.payload[0],
              pkt.payload[1],
              pkt.payload[2],
              pkt.payload[3]
            );
            if (tag === 'FAIL') {
              const len = new DataView(
                pkt.payload.buffer,
                pkt.payload.byteOffset,
                pkt.payload.byteLength
              ).getUint32(4, true);
              const msg = decoder.decode(pkt.payload.subarray(8, 8 + len));
              throw new Error(`ADB push gagal (${remotePath}): ${msg}`);
            }
          }
          break;
        } else if (pkt.command === CMD_CLSE) {
          await this.writePacket(CMD_CLSE, localId, pkt.arg0);
          break;
        }
      }

      try {
        await this.writePacket(
          CMD_WRTE,
          localId,
          remoteId,
          buildSyncIntPacket('QUIT', 0)
        );
        await this.writePacket(CMD_CLSE, localId, remoteId);
      } catch {
        // Ignore cleanup errors
      }
    });
  }

  public async getPackageApkPaths(packageId: string): Promise<string[]> {
    if (!isValidPackageId(packageId)) {
      throw new Error('Format Package ID tidak valid.');
    }
    const raw = await this.shell(`pm path ${packageId}`);
    return raw
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter((line) => line.startsWith('package:'))
      .map((line) => line.slice('package:'.length).trim())
      .filter((p) => Boolean(p) && isSafeRemoteApkPath(p));
  }

  public async installApkFiles(
    files: Array<{ filename: string; data: Uint8Array }>,
    packageId?: string,
    onProgress?: (msg: string) => void
  ): Promise<string> {
    if (files.length === 0) {
      throw new Error('Tidak ada file APK untuk dipasang.');
    }
    if (packageId && !isValidPackageId(packageId)) {
      throw new Error('Format Package ID tujuan tidak valid.');
    }

    if (files.length === 1) {
      const safeName = sanitizeLocalFilename(files[0].filename);
      const remoteTmp = `/data/local/tmp/poco_restore_${Date.now()}.apk`;
      onProgress?.(`Mengirim ${safeName} ke perangkat...`);
      await this.pushFile(remoteTmp, files[0].data);
      onProgress?.(`Menginstal ${safeName}...`);
      const out = await this.shell(`pm install -r -d "${remoteTmp}"`);
      await this.shell(`rm -f "${remoteTmp}"`);

      if (out.toLowerCase().includes('success')) {
        return out;
      }

      // If standard pm install fails for preinstalled system package, fallback to install-existing
      if (packageId) {
        onProgress?.(`Mencoba pemulihan sistem untuk ${packageId}...`);
        const existingOut = await this.shell(
          `cmd package install-existing ${packageId}`
        );
        await this.shell(`pm enable ${packageId}`);
        if (
          existingOut.toLowerCase().includes('installed') ||
          existingOut.toLowerCase().includes('success')
        ) {
          return existingOut;
        }
      }

      throw new Error(out || 'Gagal menginstal APK.');
    }

    // Multiple split APKs: use pm install-create session
    onProgress?.('Membuat sesi instalasi multi-APK...');
    const createOut = await this.shell('pm install-create -r -d');
    const sessionMatch = createOut.match(/\[(\d+)\]/);
    if (!sessionMatch) {
      throw new Error(`Gagal membuat sesi instalasi: ${createOut}`);
    }
    const sessionId = sessionMatch[1];
    const tmpPaths: string[] = [];

    try {
      for (let i = 0; i < files.length; i++) {
        const f = files[i];
        const safeName = sanitizeLocalFilename(f.filename);
        const remoteTmp = `/data/local/tmp/poco_split_${Date.now()}_${i}.apk`;
        tmpPaths.push(remoteTmp);
        onProgress?.(
          `Mengirim split APK (${i + 1}/${files.length}): ${safeName}...`
        );
        await this.pushFile(remoteTmp, f.data);
        const writeOut = await this.shell(
          `pm install-write -S ${f.data.length} ${sessionId} ${i} "${remoteTmp}"`
        );
        if (!writeOut.toLowerCase().includes('success')) {
          throw new Error(`Gagal menulis split ${safeName}: ${writeOut}`);
        }
      }

      onProgress?.('Menyelesaikan instalasi multi-APK...');
      const commitOut = await this.shell(`pm install-commit ${sessionId}`);
      if (!commitOut.toLowerCase().includes('success')) {
        throw new Error(`Gagal commit instalasi: ${commitOut}`);
      }
      return commitOut;
    } finally {
      for (const p of tmpPaths) {
        try {
          await this.shell(`rm -f "${p}"`);
        } catch {
          // Ignore cleanup errors
        }
      }
    }
  }

  public async pullPackageDataTar(
    packageId: string,
    onProgress?: (msg: string) => void
  ): Promise<{ archiveData: Uint8Array; includedPaths: string[] }> {
    if (!isValidPackageId(packageId)) {
      throw new Error('Format Package ID tidak valid.');
    }
    const candidateRelPaths = [
      `Android/data/${packageId}`,
      `Android/media/${packageId}`,
      `Android/obb/${packageId}`,
    ];

    onProgress?.(`Memeriksa folder data ${packageId} di penyimpanan HP...`);
    const checkCmd = candidateRelPaths
      .map((rel) => `[ -d "/sdcard/${rel}" ] && echo "${rel}"`)
      .join('; ');
    const foundRaw = await this.shell(checkCmd);
    const includedPaths = foundRaw
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter((l) => l.startsWith('Android/'));

    if (includedPaths.length === 0) {
      throw new Error(
        `Tidak ditemukan folder data eksternal (/sdcard/Android/data|media|obb/${packageId}) untuk paket ini.`
      );
    }

    const remoteTar = `/data/local/tmp/poco_data_${Date.now()}.tar`;
    const quotedTargets = includedPaths.map((p) => `"${p}"`).join(' ');

    try {
      onProgress?.(`Mengarsipkan ${includedPaths.length} folder data...`);
      const tarOut = await this.shell(
        `tar -cf "${remoteTar}" -C /sdcard ${quotedTargets}`
      );
      if (tarOut && tarOut.toLowerCase().includes('error')) {
        throw new Error(tarOut);
      }

      onProgress?.(`Menarik arsip data ${packageId} ke browser...`);
      const archiveData = await this.pullFile(remoteTar, (bytes) => {
        onProgress?.(
          `Menarik data ${packageId}: ${(bytes / (1024 * 1024)).toFixed(1)} MB...`
        );
      });

      if (archiveData.length === 0) {
        throw new Error('Arsip data kosong.');
      }

      return { archiveData, includedPaths };
    } finally {
      try {
        await this.shell(`rm -f "${remoteTar}"`);
      } catch {
        // Ignore cleanup errors
      }
    }
  }

  public async restorePackageDataTar(
    packageId: string,
    archiveData: Uint8Array,
    onProgress?: (msg: string) => void
  ): Promise<string> {
    if (!isValidPackageId(packageId)) {
      throw new Error('Format Package ID tidak valid.');
    }
    const remoteTar = `/data/local/tmp/poco_restore_data_${Date.now()}.tar`;
    try {
      onProgress?.(`Mengirim arsip data ${packageId} ke perangkat Android...`);
      await this.pushFile(remoteTar, archiveData, (bytes) => {
        onProgress?.(
          `Mengirim data ${packageId}: ${(bytes / (1024 * 1024)).toFixed(1)} MB...`
        );
      });

      onProgress?.(`Mengekstrak data ${packageId} ke /sdcard/...`);
      const extractOut = await this.shell(`tar -xf "${remoteTar}" -C /sdcard`);
      if (extractOut && extractOut.toLowerCase().includes('error')) {
        throw new Error(extractOut);
      }
      return `Data ${packageId} berhasil dipulihkan ke penyimpanan internal.`;
    } finally {
      try {
        await this.shell(`rm -f "${remoteTar}"`);
      } catch {
        // Ignore cleanup errors
      }
    }
  }

  public async listInstalledPackagesDetailed(): Promise<{
    all: Set<string>;
    user: Set<string>;
    system: Set<string>;
  }> {
    const [userRaw, systemRaw] = await Promise.all([
      this.shell('pm list packages -3'),
      this.shell('pm list packages -s'),
    ]);

    const parseSet = (raw: string) => {
      const s = new Set<string>();
      raw.split(/\r?\n/).forEach((line) => {
        const t = line.trim();
        if (t.startsWith('package:')) s.add(t.slice('package:'.length));
      });
      return s;
    };

    const user = parseSet(userRaw);
    const system = parseSet(systemRaw);
    const all = new Set<string>([...user, ...system]);
    return { all, user, system };
  }

  public async getDisplayDensity(): Promise<{
    physical: number | null;
    override: number | null;
  }> {
    const out = await this.shell('wm density');
    const physMatch = out.match(/Physical density:\s*(\d+)/i);
    const overMatch = out.match(/Override density:\s*(\d+)/i);
    return {
      physical: physMatch ? Number(physMatch[1]) : null,
      override: overMatch ? Number(overMatch[1]) : null,
    };
  }

  public async getDisplaySize(): Promise<{
    physical: string | null;
    override: string | null;
  }> {
    const out = await this.shell('wm size');
    const physMatch = out.match(/Physical size:\s*(\d+x\d+)/i);
    const overMatch = out.match(/Override size:\s*(\d+x\d+)/i);
    return {
      physical: physMatch ? physMatch[1] : null,
      override: overMatch ? overMatch[1] : null,
    };
  }

  public async getTopRamProcesses(): Promise<
    Array<{
      pid: string;
      processName: string;
      packageId: string;
      ramMb: number;
    }>
  > {
    const out = await this.shell(
      "dumpsys meminfo | sed -n '/Total PSS by process:/,/Total PSS by OOM adjustment:/p' | head -n 40"
    );
    const rows: Array<{
      pid: string;
      processName: string;
      packageId: string;
      ramMb: number;
    }> = [];

    out.split(/\r?\n/).forEach((line) => {
      const m = line.match(
        /^\s*([\d.,]+)\s*K:\s+([a-zA-Z0-9_.:-]+)(?:\s+\(pid\s+(\d+))?/i
      );
      if (!m) return;
      const kb = Number(m[1].replace(/[.,]/g, ''));
      if (Number.isNaN(kb) || kb <= 0) return;
      const processName = m[2].trim();
      const packageId = processName.split(':')[0];
      const pid = m[3] || '-';
      rows.push({
        pid,
        processName,
        packageId,
        ramMb: Math.round((kb / 1024) * 10) / 10,
      });
    });

    rows.sort((a, b) => b.ramMb - a.ramMb);
    return rows.slice(0, 25);
  }

  public async getNetworkAndDnsStatus(): Promise<{
    dnsMode: string;
    dnsSpecifier: string;
    wifiIp: string | null;
    wifiScanAlways: boolean;
    bleScanAlways: boolean;
    stayAwake: string;
  }> {
    const cmd = [
      'echo "DNS_MODE=$(settings get global private_dns_mode)"',
      'echo "DNS_SPEC=$(settings get global private_dns_specifier)"',
      'echo "WIFI_SCAN=$(settings get global wifi_scan_always_enabled)"',
      'echo "BLE_SCAN=$(settings get global ble_scan_always_enabled)"',
      'echo "STAY=$(settings get global stay_on_while_plugged_in)"',
      'ip -4 addr show wlan0 2>/dev/null | grep inet | head -n 1',
    ].join('; ');
    const out = await this.shell(cmd);

    const readVal = (key: string) => {
      const m = out.match(new RegExp(`^${key}=(.*)$`, 'm'));
      const v = m ? m[1].trim() : '';
      return v === 'null' ? '' : v;
    };

    const ipMatch = out.match(/inet\s+(\d+\.\d+\.\d+\.\d+\/\d+)/);

    return {
      dnsMode: readVal('DNS_MODE') || 'opportunistic',
      dnsSpecifier: readVal('DNS_SPEC') || '-',
      wifiIp: ipMatch ? ipMatch[1] : null,
      wifiScanAlways: readVal('WIFI_SCAN') === '1',
      bleScanAlways: readVal('BLE_SCAN') === '1',
      stayAwake: readVal('STAY') || '0',
    };
  }

  public async getInstalledPackagesWithPaths(): Promise<
    Array<{ packageId: string; apkPath: string }>
  > {
    const out = await this.shell('pm list packages -f');
    const list: Array<{ packageId: string; apkPath: string }> = [];
    out.split(/\r?\n/).forEach((line) => {
      const trimmed = line.trim();
      if (!trimmed.startsWith('package:')) return;
      const body = trimmed.slice('package:'.length);
      const eqIdx = body.lastIndexOf('=');
      if (eqIdx === -1) return;
      const apkPath = body.slice(0, eqIdx).trim();
      const packageId = body.slice(eqIdx + 1).trim();
      if (packageId && isValidPackageId(packageId)) {
        list.push({ packageId, apkPath });
      }
    });
    return list;
  }

  public async getDeviceHealthMetrics(): Promise<{
    batteryLevel: number | null;
    batteryTempC: number | null;
    batteryVoltageMv: number | null;
    batteryStatus: string;
    batteryHealth: string;
    memTotalMb: number;
    memAvailableMb: number;
    memUsedMb: number;
    swapTotalMb: number;
    storageTotalGb: number;
    storageFreeGb: number;
  }> {
    const [battRaw, memRaw, dfRaw] = await Promise.all([
      this.shell('dumpsys battery'),
      this.shell('cat /proc/meminfo'),
      this.shell('df -k /data'),
    ]);

    const numMatch = (src: string, re: RegExp): number | null => {
      const m = src.match(re);
      return m ? Number(m[1]) : null;
    };

    const level = numMatch(battRaw, /level:\s*(\d+)/i);
    const tempTenths = numMatch(battRaw, /temperature:\s*(\d+)/i);
    const voltageMv = numMatch(battRaw, /voltage:\s*(\d+)/i);
    const statusCode = numMatch(battRaw, /status:\s*(\d+)/i);
    const healthCode = numMatch(battRaw, /health:\s*(\d+)/i);

    const statusMap: Record<number, string> = {
      2: 'Mengisi Daya',
      3: 'Tidak Mengisi (Baterai)',
      4: 'Tidak Mengisi',
      5: 'Penuh',
    };
    const healthMap: Record<number, string> = {
      2: 'Baik',
      3: 'Terlalu Panas',
      4: 'Rusak',
      5: 'Tegangan Berlebih',
      7: 'Dingin',
    };

    const memTotalKb = numMatch(memRaw, /MemTotal:\s*(\d+)/i) ?? 0;
    const memAvailKb =
      numMatch(memRaw, /MemAvailable:\s*(\d+)/i) ??
      numMatch(memRaw, /MemFree:\s*(\d+)/i) ??
      0;
    const swapTotalKb = numMatch(memRaw, /SwapTotal:\s*(\d+)/i) ?? 0;

    let storageTotalGb = 0;
    let storageFreeGb = 0;
    const dfLines = dfRaw.split(/\r?\n/).filter((l) => l.trim().length > 0);
    if (dfLines.length >= 2) {
      const cols = dfLines[dfLines.length - 1].trim().split(/\s+/);
      // Filesystem 1K-blocks Used Available Use% Mounted
      if (cols.length >= 4) {
        const totalKb = Number(cols[1]);
        const availKb = Number(cols[3]);
        if (!Number.isNaN(totalKb)) storageTotalGb = totalKb / (1024 * 1024);
        if (!Number.isNaN(availKb)) storageFreeGb = availKb / (1024 * 1024);
      }
    }

    const memTotalMb = Math.round(memTotalKb / 1024);
    const memAvailableMb = Math.round(memAvailKb / 1024);
    const memUsedMb = Math.max(0, memTotalMb - memAvailableMb);

    return {
      batteryLevel: level,
      batteryTempC: tempTenths !== null ? tempTenths / 10 : null,
      batteryVoltageMv: voltageMv,
      batteryStatus: (statusCode && statusMap[statusCode]) || 'Normal',
      batteryHealth: (healthCode && healthMap[healthCode]) || 'Baik',
      memTotalMb,
      memAvailableMb,
      memUsedMb,
      swapTotalMb: Math.round(swapTotalKb / 1024),
      storageTotalGb,
      storageFreeGb,
    };
  }

  public async scanJunkFolders(installedPackages: Set<string> | null): Promise<
    Array<{
      path: string;
      label: string;
      kind: 'log' | 'orphan';
      sizeKb: number;
    }>
  > {
    const knownLogPaths: Array<{ path: string; label: string }> = [
      { path: '/sdcard/MIUI/debug_log', label: 'Log Debug MIUI' },
      { path: '/sdcard/MIUI/.debug_log', label: 'Log Tersembunyi MIUI' },
      { path: '/sdcard/ramdump', label: 'File Ramdump Sistem' },
      { path: '/sdcard/diag_logs', label: 'Log Diagnostik Qualcomm/Sistem' },
      { path: '/sdcard/mtklog', label: 'Log MediaTek (MTKLog)' },
      { path: '/sdcard/debuglogger', label: 'MediaTek DebugLogger' },
    ];

    const checkCmd = knownLogPaths
      .map((item) => `[ -d "${item.path}" ] && du -sk "${item.path}" 2>/dev/null`)
      .join('; ');
    const logDuRaw = await this.shell(checkCmd);

    const results: Array<{
      path: string;
      label: string;
      kind: 'log' | 'orphan';
      sizeKb: number;
    }> = [];

    logDuRaw.split(/\r?\n/).forEach((line) => {
      const m = line.trim().match(/^(\d+)\s+(.+)$/);
      if (!m) return;
      const sizeKb = Number(m[1]);
      const p = m[2].trim();
      const matched = knownLogPaths.find((k) => k.path === p);
      if (matched) {
        results.push({
          path: p,
          label: matched.label,
          kind: 'log',
          sizeKb,
        });
      }
    });

    if (installedPackages && installedPackages.size > 0) {
      const dataDirsRaw = await this.shell('ls -1 /sdcard/Android/data 2>/dev/null');
      const orphanCandidates = dataDirsRaw
        .split(/\r?\n/)
        .map((l) => l.trim())
        .filter(
          (name) =>
            name.includes('.') &&
            !name.startsWith('.') &&
            !installedPackages.has(name)
        )
        .slice(0, 30);

      if (orphanCandidates.length > 0) {
        const orphanCmd = orphanCandidates
          .map((pkg) => `du -sk "/sdcard/Android/data/${pkg}" 2>/dev/null`)
          .join('; ');
        const orphanDu = await this.shell(orphanCmd);
        orphanDu.split(/\r?\n/).forEach((line) => {
          const m = line.trim().match(/^(\d+)\s+(.+)$/);
          if (!m) return;
          const sizeKb = Number(m[1]);
          const fullPath = m[2].trim();
          const pkgName = fullPath.split('/').pop() || fullPath;
          results.push({
            path: fullPath,
            label: `Sisa Folder: ${pkgName}`,
            kind: 'orphan',
            sizeKb,
          });
        });
      }
    }

    return results;
  }

  private sanitizeSdcardPath(rawPath: string): string {
    const cleaned = rawPath.replace(/\/+$/, '') || '/sdcard';
    if (
      (cleaned !== '/sdcard' && !cleaned.startsWith('/sdcard/')) ||
      cleaned.includes('..') ||
      cleaned.includes('"') ||
      cleaned.includes('`') ||
      cleaned.includes('$')
    ) {
      throw new Error('Path penyimpanan internal tidak valid.');
    }
    return cleaned;
  }

  public async listSdcardDirectory(dirPath: string): Promise<
    Array<{
      name: string;
      path: string;
      isDir: boolean;
      sizeBytes: number;
    }>
  > {
    const safeDir = this.sanitizeSdcardPath(dirPath);
    const cmd = `cd "${safeDir}" 2>/dev/null && for f in *; do [ -e "$f" ] || continue; if [ -d "$f" ]; then echo "D|0|$f"; else sz=$(stat -c %s "$f" 2>/dev/null); [ -z "$sz" ] && sz=0; echo "F|$sz|$f"; fi; done`;
    const raw = await this.shell(cmd);

    const items: Array<{
      name: string;
      path: string;
      isDir: boolean;
      sizeBytes: number;
    }> = [];

    raw.split(/\r?\n/).forEach((line) => {
      const trimmed = line.trim();
      if (!trimmed) return;
      const parts = trimmed.split('|');
      if (parts.length < 3) return;
      const kind = parts[0];
      const sizeBytes = Number(parts[1]) || 0;
      const name = parts.slice(2).join('|');
      if (!name || name === '.' || name === '..') return;
      items.push({
        name,
        path: `${safeDir}/${name}`,
        isDir: kind === 'D',
        sizeBytes,
      });
    });

    items.sort((a, b) => {
      if (a.isDir !== b.isDir) return a.isDir ? -1 : 1;
      return a.name.localeCompare(b.name, 'id-ID');
    });
    return items;
  }

  public async getQuickFolderSizes(
    paths: string[]
  ): Promise<Record<string, number>> {
    const safePaths = paths.map((p) => this.sanitizeSdcardPath(p));
    if (safePaths.length === 0) return {};
    const cmd = safePaths
      .map((p) => `[ -d "${p}" ] && du -sk "${p}" 2>/dev/null`)
      .join('; ');
    const raw = await this.shell(cmd);
    const sizes: Record<string, number> = {};
    raw.split(/\r?\n/).forEach((line) => {
      const m = line.trim().match(/^(\d+)\s+(.+)$/);
      if (m) {
        sizes[m[2].trim()] = Number(m[1]) || 0;
      }
    });
    return sizes;
  }

  public async pullFilesArchiveTar(
    baseDir: string,
    relativeItems: string[],
    onProgress?: (msg: string) => void
  ): Promise<Uint8Array> {
    const safeBase = this.sanitizeSdcardPath(baseDir);
    if (relativeItems.length === 0) {
      throw new Error('Tidak ada file atau folder yang dipilih untuk diarsipkan.');
    }
    const safeRelItems = relativeItems.map((rel) => {
      if (
        !rel ||
        rel.startsWith('/') ||
        rel.includes('..') ||
        rel.includes('"') ||
        rel.includes('`') ||
        rel.includes('$')
      ) {
        throw new Error(`Nama item tidak valid: ${rel}`);
      }
      return rel;
    });

    const remoteTar = `/data/local/tmp/poco_files_${Date.now()}.tar`;
    const quoted = safeRelItems.map((item) => `"${item}"`).join(' ');

    try {
      onProgress?.(`Mengarsipkan ${safeRelItems.length} item di perangkat Android...`);
      const tarOut = await this.shell(
        `tar -cf "${remoteTar}" -C "${safeBase}" ${quoted}`
      );
      if (tarOut && tarOut.toLowerCase().includes('error')) {
        throw new Error(tarOut);
      }

      onProgress?.('Mengunduh arsip file ke komputer...');
      const data = await this.pullFile(remoteTar, (bytes) => {
        onProgress?.(
          `Mengunduh arsip file: ${(bytes / (1024 * 1024)).toFixed(1)} MB...`
        );
      });
      if (data.length === 0) {
        throw new Error('Arsip file kosong atau folder tidak berisi file.');
      }
      return data;
    } finally {
      try {
        await this.shell(`rm -f "${remoteTar}"`);
      } catch {
        // Ignore cleanup errors
      }
    }
  }

  public async restoreFilesArchiveTar(
    archiveData: Uint8Array,
    targetDir = '/sdcard',
    onProgress?: (msg: string) => void
  ): Promise<string> {
    const safeTarget = this.sanitizeSdcardPath(targetDir);
    const remoteTar = `/data/local/tmp/poco_restore_files_${Date.now()}.tar`;

    try {
      onProgress?.('Mengirim arsip file (.tar) ke perangkat...');
      await this.pushFile(remoteTar, archiveData, (bytes) => {
        onProgress?.(
          `Mengirim arsip ke HP: ${(bytes / (1024 * 1024)).toFixed(1)} MB...`
        );
      });
      onProgress?.(`Mengekstrak file ke ${safeTarget}...`);
      const out = await this.shell(`tar -xf "${remoteTar}" -C "${safeTarget}"`);
      if (out && out.toLowerCase().includes('error')) {
        throw new Error(out);
      }
      return `Arsip file berhasil diekstrak ke ${safeTarget}.`;
    } finally {
      try {
        await this.shell(`rm -f "${remoteTar}"`);
      } catch {
        // Ignore cleanup errors
      }
    }
  }

  public async captureScreenshot(): Promise<Uint8Array> {
    const remotePng = `/data/local/tmp/poco_shot_${Date.now()}.png`;
    try {
      await this.shell(`screencap -p "${remotePng}"`);
      const bytes = await this.pullFile(remotePng);
      if (bytes.length === 0) {
        throw new Error('Hasil screenshot kosong.');
      }
      return bytes;
    } finally {
      try {
        await this.shell(`rm -f "${remotePng}"`);
      } catch {
        // Ignore cleanup errors
      }
    }
  }

  public async readLogcatSnapshot(options?: {
    limit?: number;
  }): Promise<LogcatEntry[]> {
    const rawLimit = options?.limit ?? 300;
    const safeLimit = Math.max(50, Math.min(600, Math.round(rawLimit)));
    const raw = await this.shell(`logcat -d -v threadtime -t ${safeLimit}`);
    const entries: LogcatEntry[] = [];
    const lineRe =
      /^(\d{2}-\d{2}\s+\d{2}:\d{2}:\d{2}\.\d{3})\s+(\d+)\s+(\d+)\s+([VDIWEF])\s+([^:]+):\s*(.*)$/;

    raw.split(/\r?\n/).forEach((line, idx) => {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith('--------- beginning of')) return;
      const m = trimmed.match(lineRe);
      if (m) {
        const [, timestamp, pid, tid, levelRaw, tag, message] = m;
        const level = levelRaw as LogcatEntry['level'];
        const isCrash =
          level === 'F' ||
          /FATAL EXCEPTION|AndroidRuntime|ANR in|has died|SIGSEGV|SIGABRT|OutOfMemoryError/i.test(
            `${tag} ${message}`
          );
        entries.push({
          id: `${idx}-${timestamp}-${pid}`,
          timestamp,
          pid,
          tid,
          level,
          tag: tag.trim(),
          message,
          isCrash,
          raw: trimmed,
        });
      } else {
        const isCrash =
          /FATAL EXCEPTION|AndroidRuntime|ANR in|OutOfMemoryError/i.test(
            trimmed
          );
        entries.push({
          id: `${idx}-raw`,
          timestamp: '-',
          pid: '-',
          tid: '-',
          level: isCrash ? 'E' : 'I',
          tag: 'System',
          message: trimmed,
          isCrash,
          raw: trimmed,
        });
      }
    });

    return entries.reverse();
  }

  public async clearLogcatBuffer(): Promise<void> {
    await this.shell('logcat -c');
  }

  public async getBatteryDiagnostics(): Promise<BatteryDiagnosticsData> {
    const [battRaw, sysfsRaw, uidPkgRaw, statsRaw, learnedRaw] = await Promise.all([
      this.shell('dumpsys battery'),
      this.shell(
        [
          'echo "CYCLE=$(cat /sys/class/power_supply/battery/cycle_count /sys/class/power_supply/bms/cycle_count 2>/dev/null | head -n 1 || true)"',
          'echo "CFULL=$(cat /sys/class/power_supply/battery/charge_full /sys/class/power_supply/bms/charge_full 2>/dev/null | head -n 1 || true)"',
          'echo "CDESIGN=$(cat /sys/class/power_supply/battery/charge_full_design /sys/class/power_supply/bms/charge_full_design 2>/dev/null | head -n 1 || true)"',
          'echo "CURR=$(cat /sys/class/power_supply/battery/current_now 2>/dev/null || true)"',
          'echo "USBTYPE=$(cat /sys/class/power_supply/usb/real_type /sys/class/power_supply/usb/type 2>/dev/null | head -n 1 || true)"',
          'echo "FAST=$(cat /sys/class/power_supply/usb/fast_charger_mode 2>/dev/null || true)"',
        ].join('; ')
      ),
      this.shell('pm list packages -U'),
      this.shell(
        "dumpsys batterystats --charged 2>/dev/null | sed -n '/Estimated power use/,/All kernel wake locks\\|Per-PID Stats/p' | head -n 60"
      ),
      this.shell(
        "dumpsys batterystats 2>/dev/null | grep -iE 'Capacity:|Min learned battery capacity|Max learned battery capacity|Estimated battery capacity' | head -n 12"
      ),
    ]);

    const numMatch = (src: string, re: RegExp): number | null => {
      const m = src.match(re);
      if (!m) return null;
      const n = Number(m[1]);
      return Number.isFinite(n) ? n : null;
    };

    const readKv = (key: string): number | null => {
      const m = sysfsRaw.match(new RegExp(`^${key}=(-?\\d+)`, 'm'));
      if (!m) return null;
      const n = Number(m[1]);
      return Number.isFinite(n) ? n : null;
    };

    const readStrKv = (key: string): string => {
      const m = sysfsRaw.match(new RegExp(`^${key}=(.*)$`, 'm'));
      return m ? m[1].trim() : '';
    };

    const level = numMatch(battRaw, /level:\s*(\d+)/i);
    const tempTenths = numMatch(battRaw, /temperature:\s*(-?\d+)/i);
    const voltageMv = numMatch(battRaw, /voltage:\s*(\d+)/i);
    const statusCode = numMatch(battRaw, /status:\s*(\d+)/i);
    const healthCode = numMatch(battRaw, /health:\s*(\d+)/i);
    const chargeCounterRaw = numMatch(battRaw, /Charge counter:\s*(\d+)/i);
    const maxChgCurrUa = numMatch(battRaw, /Max charging current:\s*(\d+)/i);
    const maxChgVoltUv = numMatch(battRaw, /Max charging voltage:\s*(\d+)/i);
    const techMatch = battRaw.match(/technology:\s*([^\r\n]+)/i);

    const statusMap: Record<number, string> = {
      2: 'Mengisi Daya',
      3: 'Tidak Mengisi (Baterai)',
      4: 'Tidak Mengisi',
      5: 'Penuh',
    };
    const healthMap: Record<number, string> = {
      2: 'Baik',
      3: 'Terlalu Panas',
      4: 'Rusak',
      5: 'Tegangan Berlebih',
      7: 'Dingin',
    };

    const chargeCounterMah =
      chargeCounterRaw !== null && chargeCounterRaw > 0
        ? Math.round(
            chargeCounterRaw > 50000 ? chargeCounterRaw / 1000 : chargeCounterRaw
          )
        : null;

    const rawFull = readKv('CFULL');
    const chargeFullMah =
      rawFull !== null && rawFull > 0
        ? Math.round(rawFull > 50000 ? rawFull / 1000 : rawFull)
        : null;

    const learnedMin = numMatch(
      learnedRaw,
      /Min learned battery capacity:\s*(\d+)/i
    );
    const learnedMax = numMatch(
      learnedRaw,
      /Max learned battery capacity:\s*(\d+)/i
    );
    const learnedEst = numMatch(
      learnedRaw,
      /Estimated battery capacity:\s*(\d+)/i
    );
    const statsDesignRaw = numMatch(learnedRaw, /Capacity:\s*(\d+)/i);

    const rawDesign = readKv('CDESIGN');
    const designCapacityMah =
      rawDesign !== null && rawDesign > 1000
        ? Math.round(rawDesign > 50000 ? rawDesign / 1000 : rawDesign)
        : statsDesignRaw !== null && statsDesignRaw > 1000
        ? Math.round(
            statsDesignRaw > 50000 ? statsDesignRaw / 1000 : statsDesignRaw
          )
        : 5000;

    let estimatedFullMah: number | null = chargeFullMah;
    let capacitySource: BatteryDiagnosticsData['capacitySource'] =
      chargeFullMah !== null ? 'kernel_sysfs' : undefined;

    if (estimatedFullMah === null) {
      const learnedAvg =
        learnedEst !== null && learnedEst > 1000
          ? learnedEst
          : learnedMin !== null && learnedMax !== null
          ? Math.round((learnedMin + learnedMax) / 2)
          : learnedMax ?? learnedMin;
      if (learnedAvg !== null && learnedAvg > 1000) {
        estimatedFullMah = Math.round(
          learnedAvg > 50000 ? learnedAvg / 1000 : learnedAvg
        );
        capacitySource = 'batterystats_learned';
      }
    }

    if (
      estimatedFullMah === null &&
      chargeCounterMah !== null &&
      level !== null &&
      level >= 15
    ) {
      estimatedFullMah = Math.round((chargeCounterMah / level) * 100);
      capacitySource = 'charge_counter';
    }

    const healthPercent =
      estimatedFullMah !== null && designCapacityMah > 0
        ? Math.max(
            1,
            Math.min(100, Math.round((estimatedFullMah / designCapacityMah) * 100))
          )
        : null;

    const degradationMah =
      estimatedFullMah !== null && designCapacityMah > 0
        ? Math.max(0, designCapacityMah - estimatedFullMah)
        : null;
    const degradationPct =
      healthPercent !== null ? Math.max(0, 100 - healthPercent) : null;

    const cycleCount = readKv('CYCLE');
    const rawCurr = readKv('CURR');
    const currentMa =
      rawCurr !== null
        ? Math.round(Math.abs(rawCurr) > 15000 ? rawCurr / 1000 : rawCurr)
        : null;
    const wattageW =
      currentMa !== null && voltageMv !== null
        ? Math.round(
            ((Math.abs(currentMa) / 1000) * (voltageMv / 1000)) * 10
          ) / 10
        : null;

    const maxNegotiatedWattW =
      maxChgCurrUa !== null &&
      maxChgCurrUa > 0 &&
      maxChgVoltUv !== null &&
      maxChgVoltUv > 0
        ? Math.round(
            ((maxChgCurrUa > 50000 ? maxChgCurrUa / 1000000 : maxChgCurrUa / 1000) *
              (maxChgVoltUv > 50000 ? maxChgVoltUv / 1000000 : maxChgVoltUv / 1000)) *
              10
          ) / 10
        : null;

    const usbTypeRaw = readStrKv('USBTYPE');
    const fastModeRaw = readStrKv('FAST');
    const isCharging =
      statusCode === 2 ||
      statusCode === 5 ||
      /AC powered:\s*true|USB powered:\s*true|Wireless powered:\s*true/i.test(
        battRaw
      );
    const effectivePower = Math.max(wattageW ?? 0, maxNegotiatedWattW ?? 0);
    let chargeProtocol = 'Baterai (Tidak Mengisi)';
    let isFastCharging = false;
    if (statusCode === 5) {
      chargeProtocol = 'Penuh (Trickle / Stop)';
    } else if (isCharging) {
      if (
        effectivePower >= 24 ||
        /pd_pps|turbo|mi_turbo|vooc|super|warp|flash/i.test(usbTypeRaw) ||
        fastModeRaw === '1'
      ) {
        chargeProtocol = 'Super Fast / Turbo / USB PD-PPS';
        isFastCharging = true;
      } else if (effectivePower >= 12 || /pd|dcp|hvdcp/i.test(usbTypeRaw)) {
        chargeProtocol = 'Fast Charging (~15W–20W)';
        isFastCharging = true;
      } else if (/USB powered:\s*true/i.test(battRaw)) {
        chargeProtocol = 'USB Reguler (~2.5W–7.5W)';
      } else {
        chargeProtocol = 'Pengisian Standar AC';
      }
    }

    // Map numeric UID -> package IDs
    const uidMap = new Map<string, string[]>();
    uidPkgRaw.split(/\r?\n/).forEach((line) => {
      const m = line.trim().match(/^package:([^\s]+)\s+uid:(\d+)/i);
      if (!m) return;
      const pkg = m[1].trim();
      const numericUid = Number(m[2]);
      if (!isValidPackageId(pkg) || !Number.isFinite(numericUid)) return;
      const appIdOffset = numericUid % 100000;
      const androidUid =
        appIdOffset >= 10000 ? `u0a${appIdOffset - 10000}` : String(appIdOffset);
      const list = uidMap.get(androidUid) ?? [];
      list.push(pkg);
      uidMap.set(androidUid, list);
      uidMap.set(String(numericUid), list);
    });

    const drainList: BatteryDrainAppItem[] = [];
    let totalMah = 0;
    statsRaw.split(/\r?\n/).forEach((line) => {
      const m = line.match(
        /Uid\s+([a-zA-Z0-9_]+):\s*([\d.]+)(?:\s*\(.*?\))?/i
      );
      if (!m) return;
      const uidKey = m[1].trim();
      const mah = Number(m[2]);
      if (!Number.isFinite(mah) || mah <= 0) return;
      totalMah += mah;
      const mappedPkgs = uidMap.get(uidKey);
      const pkgLabel =
        mappedPkgs && mappedPkgs.length > 0 ? mappedPkgs[0] : `UID ${uidKey}`;
      if (!pkgLabel.includes('.')) return;
      drainList.push({
        uid: uidKey,
        packageId: pkgLabel,
        mah: Math.round(mah * 10) / 10,
        pctOfTotal: null,
      });
    });

    drainList.sort((a, b) => b.mah - a.mah);
    const topDrainApps = drainList.slice(0, 12).map((item) => ({
      ...item,
      pctOfTotal:
        totalMah > 0 ? Math.round((item.mah / totalMah) * 1000) / 10 : null,
    }));

    return {
      level,
      temperatureC: tempTenths !== null ? tempTenths / 10 : null,
      voltageMv,
      currentMa,
      wattageW,
      chargeCounterMah,
      chargeFullMah,
      designCapacityMah,
      estimatedFullMah,
      healthPercent,
      cycleCount,
      technology: techMatch ? techMatch[1].trim() : 'Li-Po',
      statusText: (statusCode && statusMap[statusCode]) || 'Normal',
      healthText: (healthCode && healthMap[healthCode]) || 'Baik',
      topDrainApps,
      capacitySource,
      degradationMah,
      degradationPct,
      maxNegotiatedWattW,
      chargeProtocol,
      isFastCharging,
    };
  }

  public async inspectPackageAppOps(packageId: string): Promise<AppOpEntry[]> {
    if (!isValidPackageId(packageId)) {
      throw new Error('Format Package ID tidak valid.');
    }
    const raw = await this.shell(`cmd appops get ${packageId}`);
    const parsedModes = new Map<string, { mode: AppOpEntry['mode']; raw: string }>();

    raw.split(/\r?\n/).forEach((line) => {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith('Uid mode:')) return;
      const m = trimmed.match(/^([A-Z0-9_]+):\s*(allow|ignore|deny|default|foreground)/i);
      if (m) {
        parsedModes.set(m[1].toUpperCase(), {
          mode: m[2].toLowerCase() as AppOpEntry['mode'],
          raw: trimmed,
        });
      }
    });

    return INSPECTED_APP_OPS.map((def) => {
      const hit = parsedModes.get(def.op);
      return {
        op: def.op,
        label: def.label,
        mode: hit ? hit.mode : 'default',
        rawLine: hit ? hit.raw : `${def.op}: default`,
      };
    });
  }

  public async setPackageAppOp(
    packageId: string,
    op: string,
    mode: 'allow' | 'ignore'
  ): Promise<string> {
    if (!isValidPackageId(packageId)) {
      throw new Error('Format Package ID tidak valid.');
    }
    const upperOp = op.trim().toUpperCase();
    if (!ALLOWED_APP_OPS_SET.has(upperOp)) {
      throw new Error(`Operasi AppOps "${op}" tidak masuk daftar aman.`);
    }
    return await this.shell(`cmd appops set ${packageId} ${upperOp} ${mode}`);
  }

  public async sendTap(x: number, y: number): Promise<void> {
    const sx = Math.max(0, Math.min(4000, Math.round(x)));
    const sy = Math.max(0, Math.min(4000, Math.round(y)));
    await this.shell(`input tap ${sx} ${sy}`);
  }

  public async sendSwipe(
    x1: number,
    y1: number,
    x2: number,
    y2: number,
    durationMs = 240
  ): Promise<void> {
    const sx1 = Math.max(0, Math.min(4000, Math.round(x1)));
    const sy1 = Math.max(0, Math.min(4000, Math.round(y1)));
    const sx2 = Math.max(0, Math.min(4000, Math.round(x2)));
    const sy2 = Math.max(0, Math.min(4000, Math.round(y2)));
    const dur = Math.max(50, Math.min(2000, Math.round(durationMs)));
    await this.shell(`input swipe ${sx1} ${sy1} ${sx2} ${sy2} ${dur}`);
  }

  public async testDeviceNetworkPing(host = 'dns.google'): Promise<string> {
    const cleanHost = host.trim();
    if (!/^[a-zA-Z0-9.-]{2,120}$/.test(cleanHost)) {
      throw new Error('Hostname atau IP tujuan ping tidak valid.');
    }
    return await this.shell(`ping -c 3 -W 2 ${cleanHost}`);
  }

  public async enableTcpipMode(port = 5555): Promise<{
    port: number;
    wifiIp: string | null;
    message: string;
  }> {
    if (!this.connected || !this.device) {
      throw new Error('Perangkat belum terhubung.');
    }
    const safePort = Math.max(1024, Math.min(65535, Math.round(port)));
    const ipOut = await this.shell('ip -4 addr show wlan0 2>/dev/null | grep inet | head -n 1');
    const ipMatch = ipOut.match(/inet\s+(\d+\.\d+\.\d+\.\d+)/);
    const wifiIp = ipMatch ? ipMatch[1] : null;

    const localId = this.nextLocalId++;
    const encoder = new TextEncoder();
    const decoder = new TextDecoder();
    await this.writePacket(
      CMD_OPEN,
      localId,
      0,
      encoder.encode(`tcpip:${safePort}\0`)
    );

    let remoteId = 0;
    let output = '';
    while (true) {
      const pkt = await this.readPacket();
      if (pkt.arg1 !== localId) continue;
      if (pkt.command === CMD_OKAY) {
        if (remoteId === 0) remoteId = pkt.arg0;
      } else if (pkt.command === CMD_WRTE) {
        if (remoteId === 0) remoteId = pkt.arg0;
        output += decoder.decode(pkt.payload, { stream: true });
        await this.writePacket(CMD_OKAY, localId, remoteId);
      } else if (pkt.command === CMD_CLSE) {
        await this.writePacket(CMD_CLSE, localId, pkt.arg0);
        break;
      }
    }
    output += decoder.decode();
    return {
      port: safePort,
      wifiIp,
      message: output.trim() || `Mode Wireless ADB aktif di port ${safePort}.`,
    };
  }

  public async detectForegroundActivity(): Promise<ForegroundActivityInfo> {
    const out = await this.shell(
      'dumpsys window windows 2>/dev/null | grep -E "mCurrentFocus|mFocusedApp" | head -n 6; echo "---ACT---"; dumpsys activity activities 2>/dev/null | grep -E "topResumedActivity|mResumedActivity" | head -n 4'
    );

    const lines = out
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);

    let packageId: string | null = null;
    let activityName: string | null = null;
    let rawFocusLine = lines[0] || '';

    for (const line of lines) {
      const m = line.match(
        /\b([a-zA-Z0-9_]+(?:\.[a-zA-Z0-9_]+)+)\/([a-zA-Z0-9_.$]+)/
      );
      if (m) {
        packageId = m[1];
        activityName = `${m[1]}/${m[2]}`;
        rawFocusLine = line;
        break;
      }
    }

    if (!packageId) {
      for (const line of lines) {
        const m = line.match(/\b([a-zA-Z0-9_]+(?:\.[a-zA-Z0-9_]+)+)\b/);
        if (m && isValidPackageId(m[1])) {
          packageId = m[1];
          rawFocusLine = line;
          break;
        }
      }
    }

    let overlayMode: ForegroundActivityInfo['overlayMode'] = null;
    if (packageId && isValidPackageId(packageId)) {
      try {
        const opOut = await this.shell(
          `cmd appops get ${packageId} SYSTEM_ALERT_WINDOW 2>/dev/null`
        );
        const opMatch = opOut.match(
          /SYSTEM_ALERT_WINDOW:\s*(allow|ignore|deny|default|foreground)/i
        );
        overlayMode = opMatch
          ? (opMatch[1].toLowerCase() as ForegroundActivityInfo['overlayMode'])
          : 'default';
      } catch {
        overlayMode = null;
      }
    }

    return {
      packageId,
      activityName,
      rawFocusLine,
      overlayMode,
      timestamp: new Date().toLocaleTimeString('id-ID', {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      }),
    };
  }

  public async getThermalAndFpsTelemetry(): Promise<ThermalFpsSnapshot> {
    const [battRaw, thermalRaw, freqRaw, sfRaw, hzRaw, memRaw] = await Promise.all([
      this.shell('dumpsys battery | grep temperature | head -n 2'),
      this.shell(
        'for z in /sys/class/thermal/thermal_zone*; do t=$(cat "$z/type" 2>/dev/null); v=$(cat "$z/temp" 2>/dev/null); [ -n "$t" ] && [ -n "$v" ] && echo "$t|$v"; done | head -n 30'
      ),
      this.shell(
        'echo "L=$(cat /sys/devices/system/cpu/cpu0/cpufreq/scaling_cur_freq 2>/dev/null)"; echo "B=$(cat /sys/devices/system/cpu/cpu6/cpufreq/scaling_cur_freq 2>/dev/null)"'
      ),
      this.shell('dumpsys SurfaceFlinger --latency 2>/dev/null | head -n 128'),
      this.shell(
        'echo "PEAK=$(settings get system peak_refresh_rate)"; echo "USER=$(settings get system user_refresh_rate)"; dumpsys display 2>/dev/null | grep -E "mRefreshRate|renderFrameRate" | head -n 3'
      ),
      this.shell('head -n 8 /proc/meminfo'),
    ]);

    const memNum = (re: RegExp): number | null => {
      const m = memRaw.match(re);
      if (!m) return null;
      const n = Number(m[1]);
      return Number.isFinite(n) ? n : null;
    };
    const memTotalKb = memNum(/MemTotal:\s*(\d+)/i);
    const memAvailKb =
      memNum(/MemAvailable:\s*(\d+)/i) ?? memNum(/MemFree:\s*(\d+)/i);
    const memTotalMb =
      memTotalKb !== null && memTotalKb > 0 ? Math.round(memTotalKb / 1024) : null;
    const memAvailableMb =
      memAvailKb !== null && memAvailKb >= 0
        ? Math.round(memAvailKb / 1024)
        : null;
    const memUsedMb =
      memTotalMb !== null && memAvailableMb !== null
        ? Math.max(0, memTotalMb - memAvailableMb)
        : null;
    const memUsedPct =
      memTotalMb !== null && memUsedMb !== null && memTotalMb > 0
        ? Math.round((memUsedMb / memTotalMb) * 1000) / 10
        : null;

    const battMatch = battRaw.match(/temperature:\s*(\d+)/i);
    const batteryTempC = battMatch ? Number(battMatch[1]) / 10 : null;

    const thermalZones: Array<{ name: string; tempC: number }> = [];
    let socTempC: number | null = null;
    thermalRaw.split(/\r?\n/).forEach((line) => {
      const [rawName, rawVal] = line.split('|');
      if (!rawName || !rawVal) return;
      const num = Number(rawVal.trim());
      if (!Number.isFinite(num) || num <= 0) return;
      const tempC = num > 1000 ? num / 1000 : num > 200 ? num / 10 : num;
      if (tempC < 10 || tempC > 115) return;
      const name = rawName.trim();
      thermalZones.push({ name, tempC: Math.round(tempC * 10) / 10 });
      if (
        socTempC === null &&
        /(cpu|soc|ap|tsens|mtktscpu|gpu|big|little)/i.test(name)
      ) {
        socTempC = Math.round(tempC * 10) / 10;
      }
    });
    if (socTempC === null && thermalZones.length > 0) {
      socTempC = thermalZones[0].tempC;
    }

    const lMatch = freqRaw.match(/^L=(\d+)/m);
    const bMatch = freqRaw.match(/^B=(\d+)/m);
    const cpuLittleMhz = lMatch ? Math.round(Number(lMatch[1]) / 1000) : null;
    const cpuBigMhz = bMatch ? Math.round(Number(bMatch[1]) / 1000) : null;

    let targetRefreshHz: number | null = null;
    const hzPeak = hzRaw.match(/PEAK=([\d.]+)/);
    const hzUser = hzRaw.match(/USER=([\d.]+)/);
    const hzDisp = hzRaw.match(/(?:mRefreshRate|renderFrameRate)[=:\s]+([\d.]+)/i);
    const rawHz =
      (hzUser && Number(hzUser[1]) > 10 ? Number(hzUser[1]) : null) ??
      (hzPeak && Number(hzPeak[1]) > 10 ? Number(hzPeak[1]) : null) ??
      (hzDisp && Number(hzDisp[1]) > 10 ? Number(hzDisp[1]) : null);
    if (rawHz && Number.isFinite(rawHz)) {
      targetRefreshHz = Math.round(rawHz);
    }

    let estimatedFps: number | null = null;
    let jankFramesCount = 0;
    const sfLines = sfRaw
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    if (sfLines.length >= 4) {
      const refreshPeriodNs = Number(sfLines[0]);
      const presentTimestamps: number[] = [];
      for (let i = 1; i < sfLines.length; i++) {
        const cols = sfLines[i].split(/\s+/);
        if (cols.length < 3) continue;
        const desired = Number(cols[0]);
        const actual = Number(cols[1]);
        if (
          Number.isFinite(actual) &&
          actual > 0 &&
          actual < 9223372036854775000
        ) {
          presentTimestamps.push(actual);
          if (
            Number.isFinite(refreshPeriodNs) &&
            refreshPeriodNs > 0 &&
            Number.isFinite(desired) &&
            actual - desired > refreshPeriodNs * 1.5
          ) {
            jankFramesCount++;
          }
        }
      }
      if (presentTimestamps.length >= 2) {
        const spanNs =
          presentTimestamps[presentTimestamps.length - 1] - presentTimestamps[0];
        if (spanNs > 50_000_000) {
          const rawFps = ((presentTimestamps.length - 1) * 1_000_000_000) / spanNs;
          if (Number.isFinite(rawFps) && rawFps > 0 && rawFps <= 144) {
            estimatedFps = Math.round(rawFps * 10) / 10;
          }
        }
      }
    }

    return {
      estimatedFps,
      targetRefreshHz,
      jankFramesCount,
      batteryTempC,
      socTempC,
      cpuLittleMhz,
      cpuBigMhz,
      memTotalMb,
      memAvailableMb,
      memUsedMb,
      memUsedPct,
      thermalZones: thermalZones.slice(0, 8),
      capturedAtMs: Date.now(),
      timestamp: new Date().toLocaleTimeString('id-ID', {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      }),
    };
  }

  public async getSurfaceFlingerGamingFps(): Promise<SurfaceFlingerFloatingSample> {
    const [focusRaw, layerListRaw, battRaw, thermalRaw, freqRaw, hzRaw] =
      await Promise.all([
        this.shell(
          'dumpsys window windows 2>/dev/null | grep -E "mCurrentFocus|mFocusedApp" | head -n 4'
        ),
        this.shell('dumpsys SurfaceFlinger --list 2>/dev/null | head -n 140'),
        this.shell('dumpsys battery | grep temperature | head -n 2'),
        this.shell(
          'for z in /sys/class/thermal/thermal_zone*; do t=$(cat "$z/type" 2>/dev/null); v=$(cat "$z/temp" 2>/dev/null); [ -n "$t" ] && [ -n "$v" ] && echo "$t|$v"; done | head -n 24'
        ),
        this.shell(
          'echo "L=$(cat /sys/devices/system/cpu/cpu0/cpufreq/scaling_cur_freq 2>/dev/null)"; echo "B=$(cat /sys/devices/system/cpu/cpu6/cpufreq/scaling_cur_freq 2>/dev/null)"'
        ),
        this.shell(
          'echo "PEAK=$(settings get system peak_refresh_rate)"; echo "USER=$(settings get system user_refresh_rate)"; echo "SHOWHZ=$(settings get system show_refresh_rate)"; dumpsys display 2>/dev/null | grep -E "mRefreshRate|renderFrameRate" | head -n 3'
        ),
      ]);

    // Extract active foreground package
    let activePackage: string | null = null;
    const focusMatches = [
      ...focusRaw.matchAll(
        /([a-zA-Z0-9_]+(?:\.[a-zA-Z0-9_]+)+)\/([a-zA-Z0-9_.$]+)/g
      ),
    ];
    for (const m of focusMatches) {
      const pkg = m[1];
      if (pkg && !pkg.includes('NotificationShade')) {
        activePackage = pkg;
        break;
      }
    }

    // Pick best SurfaceFlinger layer (prioritizing SurfaceView of active game/app)
    const candidateLayers = layerListRaw
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(
        (l) =>
          l.length > 0 &&
          l.length < 180 &&
          !/^(Wallpaper|NavigationBar|StatusBar|ScreenDecor|NotificationShade|InputMethod|PointerLocation)/i.test(
            l
          )
      );

    let chosenLayer: string | null = null;
    let layerKind: SurfaceFlingerFloatingSample['layerKind'] = 'Display VSync';

    if (activePackage) {
      const svActive = candidateLayers.find(
        (l) => l.includes(activePackage!) && /SurfaceView/i.test(l)
      );
      const winActive = candidateLayers.find(
        (l) =>
          l.includes(activePackage!) &&
          !/Splash Screen|SnapshotStartingWindow/i.test(l)
      );
      if (svActive) {
        chosenLayer = svActive;
        layerKind = 'SurfaceView (Game Engine)';
      } else if (winActive) {
        chosenLayer = winActive;
        layerKind = 'Window Surface';
      }
    }

    if (!chosenLayer) {
      const anyGameSv = candidateLayers.find(
        (l) =>
          /SurfaceView/i.test(l) &&
          !/com\.android\.systemui|launcher|Wallpaper/i.test(l)
      );
      if (anyGameSv) {
        chosenLayer = anyGameSv;
        layerKind = 'SurfaceView (Game Engine)';
      }
    }

    const parseLatency = (rawText: string) => {
      const lines = rawText
        .split(/\r?\n/)
        .map((l) => l.trim())
        .filter(Boolean);
      if (lines.length < 4) return null;

      const refreshPeriodNs = Number(lines[0]);
      const presentTimestamps: number[] = [];
      let missedVsyncCount = 0;

      for (let i = 1; i < lines.length; i++) {
        const cols = lines[i].split(/\s+/);
        if (cols.length < 3) continue;
        const desired = Number(cols[0]);
        const actual = Number(cols[1]);
        if (
          Number.isFinite(actual) &&
          actual > 0 &&
          actual < 9223372036854775000
        ) {
          presentTimestamps.push(actual);
          if (
            Number.isFinite(refreshPeriodNs) &&
            refreshPeriodNs > 0 &&
            Number.isFinite(desired) &&
            actual - desired > refreshPeriodNs * 1.5
          ) {
            missedVsyncCount++;
          }
        }
      }

      if (presentTimestamps.length < 3) return null;

      const frameDeltasMs: number[] = [];
      for (let i = 1; i < presentTimestamps.length; i++) {
        const dtMs = (presentTimestamps[i] - presentTimestamps[i - 1]) / 1_000_000;
        if (dtMs > 2 && dtMs < 1000) {
          frameDeltasMs.push(dtMs);
        }
      }

      if (frameDeltasMs.length < 2) return null;

      const spanNs =
        presentTimestamps[presentTimestamps.length - 1] - presentTimestamps[0];
      if (spanNs <= 40_000_000) return null;

      const rawFps = ((presentTimestamps.length - 1) * 1_000_000_000) / spanNs;
      if (!Number.isFinite(rawFps) || rawFps <= 0 || rawFps > 160) return null;

      const avgDtMs =
        frameDeltasMs.reduce((sum, v) => sum + v, 0) / frameDeltasMs.length;
      const sortedDesc = [...frameDeltasMs].sort((a, b) => b - a);
      const p99Idx = Math.max(
        0,
        Math.min(sortedDesc.length - 1, Math.floor(sortedDesc.length * 0.01))
      );
      const p99DtMs = sortedDesc[p99Idx] || avgDtMs;
      const worstFrameTimeMs = Math.round(sortedDesc[0] * 10) / 10;
      const onePercentLowFps = Math.min(
        Math.round((1000 / Math.max(1, p99DtMs)) * 10) / 10,
        Math.round(rawFps * 10) / 10
      );

      let frameDeltaJank = 0;
      const refreshMs =
        Number.isFinite(refreshPeriodNs) && refreshPeriodNs > 0
          ? refreshPeriodNs / 1_000_000
          : 16.67;
      for (const dt of frameDeltasMs) {
        if (dt > refreshMs * 1.65) frameDeltaJank++;
      }

      return {
        fps: Math.round(rawFps * 10) / 10,
        onePercentLowFps,
        frameTimeMs: Math.round(avgDtMs * 10) / 10,
        worstFrameTimeMs,
        jankFramesCount: Math.max(missedVsyncCount, frameDeltaJank),
        sampleFrameCount: presentTimestamps.length,
        refreshPeriodNs,
      };
    };

    let parsed = null;
    if (chosenLayer && /^[a-zA-Z0-9._/\[\]#@:\-\s()]+$/.test(chosenLayer)) {
      const safeLayer = chosenLayer.replace(/'/g, "'\\''");
      const layerLatencyRaw = await this.shell(
        `dumpsys SurfaceFlinger --latency '${safeLayer}' 2>/dev/null | head -n 128`
      );
      parsed = parseLatency(layerLatencyRaw);
    }

    if (!parsed) {
      const fallbackRaw = await this.shell(
        'dumpsys SurfaceFlinger --latency 2>/dev/null | head -n 128'
      );
      parsed = parseLatency(fallbackRaw);
      if (parsed) {
        layerKind = 'Display VSync';
      }
    }

    const battMatch = battRaw.match(/temperature:\s*(\d+)/i);
    const batteryTempC = battMatch ? Number(battMatch[1]) / 10 : null;

    let socTempC: number | null = null;
    thermalRaw.split(/\r?\n/).forEach((line) => {
      const [rawName, rawVal] = line.split('|');
      if (!rawName || !rawVal) return;
      const num = Number(rawVal.trim());
      if (!Number.isFinite(num) || num <= 0) return;
      const tempC = num > 1000 ? num / 1000 : num > 200 ? num / 10 : num;
      if (tempC < 10 || tempC > 115) return;
      if (
        socTempC === null &&
        /(cpu|soc|ap|tsens|mtktscpu|gpu|big|little)/i.test(rawName)
      ) {
        socTempC = Math.round(tempC * 10) / 10;
      }
    });

    const lMatch = freqRaw.match(/^L=(\d+)/m);
    const bMatch = freqRaw.match(/^B=(\d+)/m);
    const cpuLittleMhz = lMatch ? Math.round(Number(lMatch[1]) / 1000) : null;
    const cpuBigMhz = bMatch ? Math.round(Number(bMatch[1]) / 1000) : null;

    let targetRefreshHz: number | null = null;
    const hzPeak = hzRaw.match(/PEAK=([\d.]+)/);
    const hzUser = hzRaw.match(/USER=([\d.]+)/);
    const hzDisp = hzRaw.match(
      /(?:mRefreshRate|renderFrameRate)[=:\s]+([\d.]+)/i
    );
    const rawHz =
      (hzUser && Number(hzUser[1]) > 10 ? Number(hzUser[1]) : null) ??
      (hzPeak && Number(hzPeak[1]) > 10 ? Number(hzPeak[1]) : null) ??
      (hzDisp && Number(hzDisp[1]) > 10 ? Number(hzDisp[1]) : null);
    if (rawHz && Number.isFinite(rawHz)) {
      targetRefreshHz = Math.round(rawHz);
    } else if (parsed && parsed.refreshPeriodNs > 0) {
      targetRefreshHz = Math.round(1_000_000_000 / parsed.refreshPeriodNs);
    }

    const showHzMatch = hzRaw.match(/SHOWHZ=(\d)/);
    const refreshOverlayOnPhone = showHzMatch?.[1] === '1';

    return {
      fps: parsed?.fps ?? null,
      onePercentLowFps: parsed?.onePercentLowFps ?? null,
      frameTimeMs: parsed?.frameTimeMs ?? null,
      worstFrameTimeMs: parsed?.worstFrameTimeMs ?? null,
      jankFramesCount: parsed?.jankFramesCount ?? 0,
      sampleFrameCount: parsed?.sampleFrameCount ?? 0,
      targetRefreshHz,
      activePackage,
      activeLayer: chosenLayer,
      layerKind,
      batteryTempC,
      socTempC,
      cpuLittleMhz,
      cpuBigMhz,
      refreshOverlayOnPhone,
      capturedAtMs: Date.now(),
      timestamp: new Date().toLocaleTimeString('id-ID', {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      }),
    };
  }

  public async setPhoneRefreshRateOverlay(enabled: boolean): Promise<string> {
    const val = enabled ? 1 : 0;
    const [settingsOut, sfOut] = await Promise.all([
      this.shell(`settings put system show_refresh_rate ${val}`),
      this.shell(`service call SurfaceFlinger 1034 i32 ${val} 2>/dev/null || true`),
    ]);
    const sfBlocked = /permission|error|failed/i.test(sfOut);
    if (enabled) {
      return sfBlocked
        ? `Overlay refresh rate sistem diaktifkan via settings (show_refresh_rate=1).${settingsOut ? ` (${settingsOut})` : ''}`
        : 'Overlay SurfaceFlinger & refresh rate sistem diaktifkan langsung di layar HP.';
    }
    return 'Overlay SurfaceFlinger & refresh rate di layar HP berhasil dimatikan.';
  }

  public async getChargingTelemetrySample(): Promise<ChargingTelemetrySample> {
    const [battRaw, sysfsRaw] = await Promise.all([
      this.shell('dumpsys battery'),
      this.shell(
        [
          'echo "CYCLE=$(cat /sys/class/power_supply/battery/cycle_count /sys/class/power_supply/bms/cycle_count 2>/dev/null | head -n 1 || true)"',
          'echo "CFULL=$(cat /sys/class/power_supply/battery/charge_full /sys/class/power_supply/bms/charge_full 2>/dev/null | head -n 1 || true)"',
          'echo "CDESIGN=$(cat /sys/class/power_supply/battery/charge_full_design /sys/class/power_supply/bms/charge_full_design 2>/dev/null | head -n 1 || true)"',
          'echo "CURR=$(cat /sys/class/power_supply/battery/current_now 2>/dev/null || true)"',
          'echo "VOLT=$(cat /sys/class/power_supply/battery/voltage_now 2>/dev/null || true)"',
          'echo "USBTYPE=$(cat /sys/class/power_supply/usb/real_type /sys/class/power_supply/usb/type 2>/dev/null | head -n 1 || true)"',
          'echo "FAST=$(cat /sys/class/power_supply/usb/fast_charger_mode 2>/dev/null || true)"',
        ].join('; ')
      ),
    ]);

    const numMatch = (src: string, re: RegExp): number | null => {
      const m = src.match(re);
      if (!m) return null;
      const n = Number(m[1]);
      return Number.isFinite(n) ? n : null;
    };

    const readKv = (key: string): number | null => {
      const m = sysfsRaw.match(new RegExp(`^${key}=(-?\\d+)`, 'm'));
      if (!m) return null;
      const n = Number(m[1]);
      return Number.isFinite(n) ? n : null;
    };

    const readStrKv = (key: string): string => {
      const m = sysfsRaw.match(new RegExp(`^${key}=(.*)$`, 'm'));
      return m ? m[1].trim() : '';
    };

    const level = numMatch(battRaw, /level:\s*(\d+)/i);
    const tempTenths = numMatch(battRaw, /temperature:\s*(-?\d+)/i);
    const batteryTempC =
      tempTenths !== null ? Math.round((tempTenths / 10) * 10) / 10 : null;
    const dumpVoltMv = numMatch(battRaw, /voltage:\s*(\d+)/i);
    const rawSysfsVolt = readKv('VOLT');
    const voltageMv =
      dumpVoltMv !== null && dumpVoltMv > 0
        ? dumpVoltMv
        : rawSysfsVolt !== null && rawSysfsVolt > 0
        ? Math.round(rawSysfsVolt > 20000 ? rawSysfsVolt / 1000 : rawSysfsVolt)
        : null;

    const statusCode = numMatch(battRaw, /status:\s*(\d+)/i);
    const isAc = /AC powered:\s*true/i.test(battRaw);
    const isUsb = /USB powered:\s*true/i.test(battRaw);
    const isWireless = /Wireless powered:\s*true/i.test(battRaw);
    const isCharging = statusCode === 2 || statusCode === 5 || isAc || isUsb || isWireless;

    const statusMap: Record<number, string> = {
      2: 'Mengisi Daya',
      3: 'Tidak Mengisi (Baterai)',
      4: 'Tidak Mengisi',
      5: 'Penuh',
    };

    const rawCurr = readKv('CURR');
    const currentMa =
      rawCurr !== null
        ? Math.round(Math.abs(rawCurr) > 15000 ? rawCurr / 1000 : rawCurr)
        : null;

    const signedPowerWatts =
      currentMa !== null && voltageMv !== null
        ? Math.round(((Math.abs(currentMa) / 1000) * (voltageMv / 1000)) * 10) / 10
        : null;
    const wattageW = signedPowerWatts;

    const chargeCounterRaw = numMatch(battRaw, /Charge counter:\s*(\d+)/i);
    const chargeCounterMah =
      chargeCounterRaw !== null && chargeCounterRaw > 0
        ? Math.round(
            chargeCounterRaw > 50000 ? chargeCounterRaw / 1000 : chargeCounterRaw
          )
        : null;
    const rawFull = readKv('CFULL');
    const chargeFullMah =
      rawFull !== null && rawFull > 0
        ? Math.round(rawFull > 50000 ? rawFull / 1000 : rawFull)
        : null;
    const rawDesign = readKv('CDESIGN');
    const designCapacityMah =
      rawDesign !== null && rawDesign > 1000
        ? Math.round(rawDesign > 50000 ? rawDesign / 1000 : rawDesign)
        : 5000;

    let estimatedFullMah: number | null = chargeFullMah;
    if (
      estimatedFullMah === null &&
      chargeCounterMah !== null &&
      level !== null &&
      level >= 15
    ) {
      estimatedFullMah = Math.round((chargeCounterMah / level) * 100);
    }

    const healthPercent =
      estimatedFullMah !== null && designCapacityMah > 0
        ? Math.max(
            1,
            Math.min(100, Math.round((estimatedFullMah / designCapacityMah) * 100))
          )
        : null;

    const cycleCount = readKv('CYCLE');
    const usbTypeRaw = readStrKv('USBTYPE');
    const fastModeRaw = readStrKv('FAST');

    const maxChgCurrUa = numMatch(battRaw, /Max charging current:\s*(\d+)/i);
    const maxChgVoltUv = numMatch(battRaw, /Max charging voltage:\s*(\d+)/i);
    const maxNegotiatedWattW =
      maxChgCurrUa !== null &&
      maxChgCurrUa > 0 &&
      maxChgVoltUv !== null &&
      maxChgVoltUv > 0
        ? Math.round(
            ((maxChgCurrUa > 50000 ? maxChgCurrUa / 1000000 : maxChgCurrUa / 1000) *
              (maxChgVoltUv > 50000 ? maxChgVoltUv / 1000000 : maxChgVoltUv / 1000)) *
              10
          ) / 10
        : null;

    let chargeProtocol = 'Baterai (Discharging)';
    let isFastCharging = false;
    if (statusCode === 5) {
      chargeProtocol = 'Penuh (Trickle/Stop)';
    } else if (isCharging) {
      const effectivePower = Math.max(wattageW ?? 0, maxNegotiatedWattW ?? 0);
      if (
        effectivePower >= 24 ||
        /pd_pps|turbo|mi_turbo|hvdcp|vooc|super|warp|flash/i.test(usbTypeRaw) ||
        fastModeRaw === '1'
      ) {
        chargeProtocol = 'Super Fast / Turbo / USB PD-PPS';
        isFastCharging = true;
      } else if (effectivePower >= 12 || /pd|dcp/i.test(usbTypeRaw)) {
        chargeProtocol = 'Fast Charging (~15W–20W)';
        isFastCharging = true;
      } else if (isUsb) {
        chargeProtocol = 'USB Data / Reguler';
      } else {
        chargeProtocol = 'Pengisian Standar AC';
      }
    }

    const capturedAtMs = Date.now();
    const timestamp = new Date(capturedAtMs).toLocaleTimeString('id-ID', {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });

    return {
      level,
      batteryTempC,
      voltageMv,
      currentMa,
      wattageW,
      isCharging,
      statusText: (statusCode && statusMap[statusCode]) || (isCharging ? 'Mengisi Daya' : 'Baterai'),
      chargeProtocol,
      usbTypeRaw: usbTypeRaw || (isAc ? 'AC' : isUsb ? 'USB' : 'Battery'),
      estimatedFullMah,
      designCapacityMah,
      healthPercent,
      cycleCount,
      maxNegotiatedWattW,
      isFastCharging,
      capturedAtMs,
      timestamp,
    };
  }

  public async captureSystemSettingsSnapshot(): Promise<SystemSettingsSnapshot> {
    const [settingsOut, densityInfo, sizeInfo] = await Promise.all([
      this.shell(
        [
          'echo "WIN_ANIM=$(settings get global window_animation_scale 2>/dev/null || true)"',
          'echo "TRANS_ANIM=$(settings get global transition_animation_scale 2>/dev/null || true)"',
          'echo "ANIM_DUR=$(settings get global animator_duration_scale 2>/dev/null || true)"',
          'echo "USER_RR=$(settings get system user_refresh_rate 2>/dev/null || true)"',
          'echo "MIN_RR=$(settings get system min_refresh_rate 2>/dev/null || true)"',
          'echo "PEAK_RR=$(settings get system peak_refresh_rate 2>/dev/null || true)"',
          'echo "SPEED_MODE=$(settings get system speed_mode 2>/dev/null || true)"',
          'echo "DNS_MODE=$(settings get global private_dns_mode 2>/dev/null || true)"',
          'echo "DNS_HOST=$(settings get global private_dns_specifier 2>/dev/null || true)"',
          'echo "WIFI_SCAN=$(settings get global wifi_scan_always_enabled 2>/dev/null || true)"',
          'echo "BLE_SCAN=$(settings get global ble_scan_always_enabled 2>/dev/null || true)"',
          'echo "HEADS_UP=$(settings get global heads_up_notifications_enabled 2>/dev/null || true)"',
          'echo "BRIGHT_MODE=$(settings get system screen_brightness_mode 2>/dev/null || true)"',
          'echo "FREEZER=$(settings get global cached_apps_freezer 2>/dev/null || true)"',
          'echo "MIUI_EXTM=$(settings get global persist.sys.miui.extm.enable 2>/dev/null || true)"',
        ].join('; ')
      ),
      this.getDisplayDensity(),
      this.getDisplaySize(),
    ]);

    const readRaw = (key: string): string | null => {
      const m = settingsOut.match(new RegExp(`^${key}=(.*)$`, 'm'));
      if (!m) return null;
      const val = m[1].trim();
      if (!val || val === 'null' || val === 'None') return null;
      return val;
    };

    const readNum = (key: string, min: number, max: number): number | null => {
      const raw = readRaw(key);
      if (raw === null) return null;
      const n = Number(raw);
      if (!Number.isFinite(n) || n < min || n > max) return null;
      return Math.round(n * 100) / 100;
    };

    const dnsModeRaw = readRaw('DNS_MODE');
    const dnsMode =
      dnsModeRaw === 'off' || dnsModeRaw === 'opportunistic' || dnsModeRaw === 'hostname'
        ? dnsModeRaw
        : null;
    const dnsHostRaw = readRaw('DNS_HOST');
    const dnsHost =
      dnsHostRaw && isValidDnsHostname(dnsHostRaw) ? dnsHostRaw : null;

    const freezerRaw = readRaw('FREEZER');
    const cachedAppsFreezer =
      freezerRaw === 'enabled' || freezerRaw === 'disabled' || freezerRaw === 'default'
        ? freezerRaw
        : null;

    const capturedAtMs = Date.now();
    return {
      id: `snap_${capturedAtMs}_${Math.random().toString(36).slice(2, 6)}`,
      label: `Snapshot ${new Date(capturedAtMs).toLocaleTimeString('id-ID', {
        hour: '2-digit',
        minute: '2-digit',
      })}`,
      capturedAtMs,
      capturedAtLabel: new Date(capturedAtMs).toLocaleString('id-ID'),
      physicalDensity: densityInfo.physical,
      overrideDensity: densityInfo.override,
      physicalSize: sizeInfo.physical,
      overrideSize: sizeInfo.override,
      windowAnimationScale: readNum('WIN_ANIM', 0, 10),
      transitionAnimationScale: readNum('TRANS_ANIM', 0, 10),
      animatorDurationScale: readNum('ANIM_DUR', 0, 10),
      userRefreshRate: readNum('USER_RR', 30, 144),
      minRefreshRate: readNum('MIN_RR', 30, 144),
      peakRefreshRate: readNum('PEAK_RR', 30, 144),
      speedMode: readNum('SPEED_MODE', 0, 1),
      privateDnsMode: dnsMode,
      privateDnsSpecifier: dnsHost,
      wifiScanAlwaysEnabled: readNum('WIFI_SCAN', 0, 1),
      bleScanAlwaysEnabled: readNum('BLE_SCAN', 0, 1),
      headsUpEnabled: readNum('HEADS_UP', 0, 1),
      screenBrightnessMode: readNum('BRIGHT_MODE', 0, 1),
      cachedAppsFreezer,
      miuiExtmEnable: readNum('MIUI_EXTM', 0, 1),
    };
  }

  public async scanLargeFiles(minSizeMb = 50): Promise<LargeSdcardFile[]> {
    const safeMin = Math.max(5, Math.min(2048, Math.round(minSizeMb)));
    const out = await this.shell(
      `find /sdcard -type f -size +${safeMin}M -exec stat -c "%s|%Y|%n" {} + 2>/dev/null | sort -rn | head -n 45`
    );

    const files: LargeSdcardFile[] = [];
    out.split(/\r?\n/).forEach((line) => {
      const trimmed = line.trim();
      if (!trimmed) return;
      const firstSep = trimmed.indexOf('|');
      const secondSep =
        firstSep !== -1 ? trimmed.indexOf('|', firstSep + 1) : -1;
      if (firstSep === -1 || secondSep === -1) return;

      const sizeBytes = Number(trimmed.slice(0, firstSep));
      const modifiedEpoch = Number(trimmed.slice(firstSep + 1, secondSep));
      const fullPath = trimmed.slice(secondSep + 1).trim();

      if (
        !Number.isFinite(sizeBytes) ||
        sizeBytes <= 0 ||
        !fullPath.startsWith('/sdcard/') ||
        fullPath.includes('..')
      ) {
        return;
      }

      const name = fullPath.split('/').pop() || fullPath;
      const rel = fullPath.slice('/sdcard/'.length);
      const topFolder = rel.includes('/') ? rel.split('/')[0] : 'Root /sdcard';

      files.push({
        path: fullPath,
        name,
        folderGroup: topFolder,
        sizeBytes,
        modifiedEpoch: Number.isFinite(modifiedEpoch) ? modifiedEpoch : null,
      });
    });

    return files;
  }

  public async getSpecialAccessAudits(): Promise<SpecialAccessEntry[]> {
    const [accRaw, notifRaw, adminRaw] = await Promise.all([
      this.shell('settings get secure enabled_accessibility_services'),
      this.shell('settings get secure enabled_notification_listeners'),
      this.shell('dumpsys device_policy 2>/dev/null | grep -E "ComponentInfo|Admin:" | head -n 30'),
    ]);

    const results: SpecialAccessEntry[] = [];
    const componentRe = /^([a-zA-Z0-9_]+(?:\.[a-zA-Z0-9_]+)+)\/([a-zA-Z0-9_.$]+)$/;

    const pushColonList = (
      raw: string,
      kind: 'accessibility' | 'notification'
    ) => {
      const clean = raw.trim();
      if (!clean || clean === 'null') return;
      clean.split(':').forEach((part) => {
        const comp = part.trim();
        const m = comp.match(componentRe);
        if (!m) return;
        results.push({
          kind,
          component: comp,
          packageId: m[1],
        });
      });
    };

    pushColonList(accRaw, 'accessibility');
    pushColonList(notifRaw, 'notification');

    const seenAdmin = new Set<string>();
    adminRaw.split(/\r?\n/).forEach((line) => {
      const m = line.match(
        /([a-zA-Z0-9_]+(?:\.[a-zA-Z0-9_]+)+)\/([a-zA-Z0-9_.$]+)/
      );
      if (!m) return;
      const comp = `${m[1]}/${m[2]}`;
      if (!seenAdmin.has(comp)) {
        seenAdmin.add(comp);
        results.push({
          kind: 'device_admin',
          component: comp,
          packageId: m[1],
        });
      }
    });

    return results;
  }

  public async revokeSpecialAccess(entry: SpecialAccessEntry): Promise<string> {
    const componentRe =
      /^[a-zA-Z0-9_]+(\.[a-zA-Z0-9_]+)+\/[a-zA-Z0-9_.$]+$/;
    if (!componentRe.test(entry.component)) {
      throw new Error('Nama komponen layanan Android tidak valid.');
    }

    if (entry.kind === 'notification') {
      const out = await this.shell(
        `cmd notification disallow_listener ${entry.component}`
      );
      const current = await this.shell(
        'settings get secure enabled_notification_listeners'
      );
      const remaining = current
        .split(':')
        .map((s) => s.trim())
        .filter((s) => s && s !== 'null' && s !== entry.component);
      if (remaining.length > 0) {
        await this.shell(
          `settings put secure enabled_notification_listeners "${remaining.join(':')}"`
        );
      } else {
        await this.shell(
          'settings delete secure enabled_notification_listeners'
        );
      }
      return (
        out ||
        `Akses pembaca notifikasi untuk ${entry.packageId} berhasil dicabut.`
      );
    }

    if (entry.kind === 'accessibility') {
      const current = await this.shell(
        'settings get secure enabled_accessibility_services'
      );
      const remaining = current
        .split(':')
        .map((s) => s.trim())
        .filter((s) => s && s !== 'null' && s !== entry.component);
      if (remaining.length > 0) {
        await this.shell(
          `settings put secure enabled_accessibility_services "${remaining.join(':')}"`
        );
      } else {
        await this.shell(
          'settings delete secure enabled_accessibility_services && settings put secure accessibility_enabled 0'
        );
      }
      return `Layanan Aksesibilitas untuk ${entry.packageId} berhasil dinonaktifkan.`;
    }

    const out = await this.shell(
      `dpm remove-active-admin ${entry.component}`
    );
    return out || `Device Admin ${entry.component} dicabut.`;
  }

  public async recordDeviceScreenMp4(
    options: {
      durationSec: number;
      bitrateMbps: number;
      resolution: 'native' | '720p';
    },
    onProgress?: (msg: string) => void
  ): Promise<Uint8Array> {
    const sec = Math.max(3, Math.min(60, Math.round(options.durationSec)));
    const mbps = Math.max(2, Math.min(16, Math.round(options.bitrateMbps)));
    const bitRate = mbps * 1_000_000;
    const sizeArg = options.resolution === '720p' ? ' --size 720x1600' : '';
    const remoteMp4 = `/data/local/tmp/poco_rec_${Date.now()}.mp4`;

    try {
      onProgress?.(
        `Merekam layar perangkat Android (${sec} detik · ${mbps} Mbps)...`
      );
      await this.shell(
        `screenrecord --time-limit ${sec} --bit-rate ${bitRate}${sizeArg} "${remoteMp4}"`
      );
      onProgress?.('Menarik file rekaman MP4 dari HP ke komputer...');
      const bytes = await this.pullFile(remoteMp4, (received) => {
        onProgress?.(
          `Mengunduh video MP4: ${(received / (1024 * 1024)).toFixed(1)} MB...`
        );
      });
      if (bytes.length === 0) {
        throw new Error(
          'File rekaman MP4 kosong. Pastikan layar HP menyala saat merekam.'
        );
      }
      return bytes;
    } finally {
      try {
        await this.shell(`rm -f "${remoteMp4}"`);
      } catch {
        // Ignore cleanup errors
      }
    }
  }

  public async scanPackageInstallSources(): Promise<PackageInstallSourceInfo[]> {
    const raw = await this.shell('pm list packages -i -3');
    const items: PackageInstallSourceInfo[] = [];

    raw.split(/\r?\n/).forEach((line) => {
      const trimmed = line.trim();
      if (!trimmed) return;
      const m = trimmed.match(/^package:([^\s]+)\s+installer=([^\s]+)$/i);
      if (!m) return;
      const packageId = m[1].trim();
      const rawInstaller = m[2].trim();
      if (!isValidPackageId(packageId)) return;

      let sourceCategory: PackageInstallSourceInfo['sourceCategory'] = 'other_store';
      let installerLabel = rawInstaller;

      if (rawInstaller === 'com.android.vending') {
        sourceCategory = 'play_store';
        installerLabel = 'Google Play Store';
      } else if (
        rawInstaller === 'com.xiaomi.mipicks' ||
        rawInstaller === 'com.xiaomi.market'
      ) {
        sourceCategory = 'getapps';
        installerLabel = 'Xiaomi GetApps';
      } else if (
        rawInstaller === 'null' ||
        rawInstaller === 'com.google.android.packageinstaller' ||
        rawInstaller === 'com.miui.packageinstaller' ||
        rawInstaller === 'com.android.packageinstaller'
      ) {
        sourceCategory = 'sideload';
        installerLabel =
          rawInstaller === 'null'
            ? 'Tanpa Sumber / Sideload ADB'
            : 'Instalasi APK Manual';
      } else if (rawInstaller === 'com.android.shell') {
        sourceCategory = 'sideload';
        installerLabel = 'Sideload USB ADB (shell)';
      }

      items.push({
        packageId,
        installerPackage: rawInstaller,
        installerLabel,
        sourceCategory,
      });
    });

    const rank: Record<PackageInstallSourceInfo['sourceCategory'], number> = {
      sideload: 0,
      other_store: 1,
      getapps: 2,
      play_store: 3,
    };

    return items.sort(
      (a, b) =>
        rank[a.sourceCategory] - rank[b.sourceCategory] ||
        a.packageId.localeCompare(b.packageId)
    );
  }

  public async scanDeviceUsers(): Promise<DeviceUserProfile[]> {
    const raw = await this.shell('pm list users');
    const users: DeviceUserProfile[] = [];
    const userRe = /UserInfo\{(\d+):([^:}]+):([0-9a-fA-F]+)\}/g;

    for (const m of raw.matchAll(userRe)) {
      const userId = Number(m[1]);
      const name = m[2].trim();
      const flagsHex = m[3].trim();
      if (!Number.isFinite(userId)) continue;

      let packages: string[] = [];
      if (userId !== 0) {
        try {
          const pkgOut = await this.shell(`pm list packages -3 --user ${userId}`);
          packages = pkgOut
            .split(/\r?\n/)
            .map((line) => line.replace(/^package:/, '').trim())
            .filter((pkg) => isValidPackageId(pkg));
        } catch {
          packages = [];
        }
      }

      users.push({
        userId,
        name,
        flagsHex,
        isDualAppProfile: userId === 999 || /xspace|dual/i.test(name),
        packages,
      });
    }

    return users.sort((a, b) => a.userId - b.userId);
  }

  public async removeDualAppUserOrPackage(
    userId: number,
    packageId?: string
  ): Promise<string> {
    if (!Number.isInteger(userId) || userId <= 0 || userId > 9999) {
      throw new Error('User ID target tidak valid atau tidak boleh user utama (0).');
    }

    if (packageId) {
      if (!isValidPackageId(packageId)) {
        throw new Error('Package ID tidak valid.');
      }
      const out = await this.shell(`pm uninstall --user ${userId} ${packageId}`);
      return (
        out ||
        `Paket ${packageId} pada profil User ${userId} berhasil dihapus.`
      );
    }

    const out = await this.shell(`pm remove-user ${userId}`);
    return (
      out ||
      `Perintah penghapusan profil User ${userId} selesai dijalankan.`
    );
  }

  public async getDefaultRoleHolders(): Promise<DefaultRoleInfo[]> {
    const roles: Array<{
      role: DefaultRoleInfo['role'];
      label: string;
      description: string;
    }> = [
      {
        role: 'android.app.role.BROWSER',
        label: 'Browser Default',
        description: 'Menangani tautan web HTTP/HTTPS dari semua aplikasi.',
      },
      {
        role: 'android.app.role.HOME',
        label: 'Launcher / Layar Utama',
        description: 'Aplikasi layar beranda saat tombol Home ditekan.',
      },
      {
        role: 'android.app.role.DIALER',
        label: 'Aplikasi Telepon Default',
        description: 'Menangani panggilan masuk/keluar dan tautan nomor telepon.',
      },
      {
        role: 'android.app.role.SMS',
        label: 'Aplikasi Pesan SMS Default',
        description: 'Menerima dan mengirim SMS OTP serta pesan teks seluler.',
      },
      {
        role: 'android.app.role.ASSISTANT',
        label: 'Asisten Suara / Tombol Daya',
        description: 'Asisten digital saat menahan tombol daya atau gestur sudut.',
      },
    ];

    const outList = await Promise.all(
      roles.map(async (item) => {
        let holder: string | null = null;
        try {
          const raw = await this.shell(
            `cmd role get-role-holders ${item.role} 2>/dev/null`
          );
          const candidate = raw
            .split(/[\r\n,\s]+/)
            .map((s) => s.trim())
            .find((s) => isValidPackageId(s));
          if (candidate) holder = candidate;
        } catch {
          holder = null;
        }

        if (!holder && item.role === 'android.app.role.HOME') {
          try {
            const homeOut = await this.shell(
              'cmd shortcut get-default-launcher 2>/dev/null || pm resolve-activity -c android.intent.category.HOME -a android.intent.action.MAIN 2>/dev/null | grep packageName'
            );
            const m = homeOut.match(/([a-zA-Z0-9_]+(?:\.[a-zA-Z0-9_]+)+)/);
            if (m && isValidPackageId(m[1])) holder = m[1];
          } catch {
            // ignore fallback failure
          }
        }

        return {
          role: item.role,
          label: item.label,
          description: item.description,
          currentPackage: holder,
        };
      })
    );

    return outList;
  }

  public async setDefaultRoleHolder(
    role: string,
    packageId: string
  ): Promise<string> {
    if (!ALLOWED_ANDROID_ROLES.has(role)) {
      throw new Error('Role aplikasi default tidak diizinkan.');
    }
    if (!isValidPackageId(packageId)) {
      throw new Error('Format Package ID tujuan tidak valid.');
    }

    const out = await this.shell(
      `cmd role add-role-holder ${role} ${packageId}`
    );
    if (role === 'android.app.role.BROWSER') {
      try {
        await this.shell(`pm set-default-browser ${packageId} 2>/dev/null || true`);
      } catch {
        // ignore legacy fallback error
      }
    }
    return (
      out || `Aplikasi default untuk ${role.split('.').pop()} diatur ke ${packageId}.`
    );
  }

  public async getQuickDisplayAndDemoState(): Promise<QuickDisplayDemoState> {
    const raw = await this.shell(
      [
        'echo "TO=$(settings get system screen_off_timeout)"',
        'echo "BR=$(settings get system screen_brightness)"',
        'echo "BM=$(settings get system screen_brightness_mode)"',
        'echo "ROT=$(settings get system accelerometer_rotation)"',
        'echo "DEMO=$(settings get global sysui_demo_allowed)"',
      ].join('; ')
    );

    const readNum = (key: string): number | null => {
      const m = raw.match(new RegExp(`^${key}=(-?\\d+)`, 'm'));
      if (!m) return null;
      const n = Number(m[1]);
      return Number.isFinite(n) ? n : null;
    };

    const timeoutMs = readNum('TO');
    const brightness = readNum('BR');
    const brightnessMode = readNum('BM');
    const autoRotate = readNum('ROT');
    const demoAllowed = readNum('DEMO');

    return {
      screenOffTimeoutMs: timeoutMs,
      brightness,
      autoBrightness: brightnessMode === 1,
      autoRotate: autoRotate === 1,
      demoModeEnabled: demoAllowed === 1,
    };
  }

  public async applyDemoStatusBarMode(enable: boolean): Promise<string> {
    if (enable) {
      await this.shell(
        [
          'settings put global sysui_demo_allowed 1',
          'am broadcast -a com.android.systemui.demo -e command enter',
          'am broadcast -a com.android.systemui.demo -e command clock -e hhmm 1200',
          'am broadcast -a com.android.systemui.demo -e command battery -e level 100 -e plugged false',
          'am broadcast -a com.android.systemui.demo -e command network -e wifi show -e level 4 -e mobile show -e datatype 5g -e level 4',
          'am broadcast -a com.android.systemui.demo -e command notifications -e visible false',
        ].join(' && ')
      );
      return 'Mode Demo Status Bar aktif (Jam 12:00 · Baterai 100% · Sinyal penuh).';
    }

    await this.shell(
      'am broadcast -a com.android.systemui.demo -e command exit && settings put global sysui_demo_allowed 0'
    );
    return 'Mode Demo Status Bar dimatikan kembali ke normal.';
  }

  public async launchAppOrIntentOnDevice(payload: {
    type: 'package' | 'url' | 'tel';
    value: string;
  }): Promise<string> {
    const val = payload.value.trim();
    if (!val) {
      throw new Error('Target peluncuran tidak boleh kosong.');
    }

    if (payload.type === 'package') {
      if (!isValidPackageId(val)) {
        throw new Error('Package ID aplikasi tidak valid.');
      }
      const out = await this.shell(
        `monkey -p ${val} -c android.intent.category.LAUNCHER 1`
      );
      return out || `Aplikasi ${val} dibuka di layar perangkat Android.`;
    }

    if (payload.type === 'url') {
      if (
        !/^https?:\/\/[^\s"'`$;|&<>\\]+$/i.test(val) ||
        val.length > 500
      ) {
        throw new Error(
          'URL harus diawali http:// atau https:// dan tidak boleh mengandung spasi atau karakter shell.'
        );
      }
      const out = await this.shell(
        `am start -a android.intent.action.VIEW -d "${val}"`
      );
      return out || `Tautan ${val} dibuka di browser perangkat.`;
    }

    const cleanTel = val.replace(/\s+/g, '');
    if (!/^[0-9+*#]{2,20}$/.test(cleanTel)) {
      throw new Error('Format nomor telepon / kode dial tidak valid.');
    }
    const encodedTel = cleanTel.replace(/#/g, '%23');
    const out = await this.shell(
      `am start -a android.intent.action.DIAL -d "tel:${encodedTel}"`
    );
    return out || `Dialer dibuka dengan nomor ${cleanTel}.`;
  }

  public async scanIdleAndDozeWhitelist(): Promise<IdleDozeAuditData> {
    const [wlRaw, stateRaw, alarmRaw] = await Promise.all([
      this.shell('dumpsys deviceidle whitelist 2>/dev/null'),
      this.shell('dumpsys deviceidle get deep 2>/dev/null'),
      this.shell(
        "dumpsys alarm 2>/dev/null | grep -E 'wakeups|Wakeups|u0a' | head -n 60"
      ),
    ]);

    const whitelist: DozeWhitelistEntry[] = [];
    const seen = new Set<string>();
    wlRaw.split(/\r?\n/).forEach((line) => {
      const trimmed = line.trim();
      if (!trimmed) return;
      const m = trimmed.match(/^(system-excidle|system|user):([^,\s]+)(?:,(\d+))?/i);
      if (m) {
        const type = m[1].toLowerCase() as DozeWhitelistEntry['type'];
        const pkg = m[2].trim();
        if (isValidPackageId(pkg) && !seen.has(pkg)) {
          seen.add(pkg);
          whitelist.push({
            packageId: pkg,
            type,
            removable: type === 'user',
          });
        }
        return;
      }
      const pkgFallback = trimmed.replace(/^[+-]/, '').split(',')[0].trim();
      if (isValidPackageId(pkgFallback) && !seen.has(pkgFallback)) {
        seen.add(pkgFallback);
        whitelist.push({
          packageId: pkgFallback,
          type: 'user',
          removable: true,
        });
      }
    });

    whitelist.sort((a, b) => Number(b.removable) - Number(a.removable) || a.packageId.localeCompare(b.packageId));

    const wakeMap = new Map<string, number>();
    alarmRaw.split(/\r?\n/).forEach((line) => {
      const wakeMatch = line.match(/(\d+)\s+wakeups/i);
      const pkgMatch = line.match(/u0a\d+:([a-zA-Z0-9_]+(?:\.[a-zA-Z0-9_]+)+)/);
      if (wakeMatch && pkgMatch && isValidPackageId(pkgMatch[1])) {
        const pkg = pkgMatch[1];
        const count = Number(wakeMatch[1]);
        if (Number.isFinite(count) && count > 0) {
          wakeMap.set(pkg, (wakeMap.get(pkg) ?? 0) + count);
        }
      }
    });

    const topWakeups = Array.from(wakeMap.entries())
      .map(([packageId, wakeups]) => ({ packageId, wakeups }))
      .sort((a, b) => b.wakeups - a.wakeups)
      .slice(0, 12);

    return {
      deepDozeState: stateRaw.trim() || 'UNKNOWN',
      whitelist,
      topWakeups,
    };
  }

  public async removeFromDozeWhitelist(packageId: string): Promise<string> {
    if (!isValidPackageId(packageId)) {
      throw new Error('Format Package ID tidak valid.');
    }
    const out = await this.shell(`dumpsys deviceidle whitelist -${packageId}`);
    return (
      out ||
      `${packageId} dihapus dari pengecualian Doze (kini ikut hemat baterai saat layar mati).`
    );
  }

  public async triggerDeepDozeNow(restore = false): Promise<string> {
    if (restore) {
      await this.shell(
        'dumpsys deviceidle unforce 2>/dev/null; dumpsys battery reset 2>/dev/null'
      );
      return 'Status Deep Doze & simulasi baterai dikembalikan ke normal.';
    }
    const out = await this.shell(
      'dumpsys deviceidle enable all 2>/dev/null; dumpsys deviceidle force-idle deep 2>/dev/null || dumpsys deviceidle force-idle'
    );
    const curState = await this.shell('dumpsys deviceidle get deep 2>/dev/null');
    return (
      out || `HP dipaksa masuk mode hemat tidur (${curState.trim() || 'IDLE'}).`
    );
  }

  public async trimAllAppCaches(): Promise<{
    output: string;
    beforeFreeKb: number | null;
    afterFreeKb: number | null;
  }> {
    const parseAvailKb = (dfOut: string): number | null => {
      const lines = dfOut.trim().split(/\r?\n/);
      const last = lines[lines.length - 1] || '';
      const cols = last.trim().split(/\s+/);
      if (cols.length >= 4) {
        const kb = Number(cols[3]);
        return Number.isFinite(kb) ? kb : null;
      }
      return null;
    };

    const beforeOut = await this.shell('df -k /data 2>/dev/null');
    const beforeFreeKb = parseAvailKb(beforeOut);

    const trimOut = await this.shell('pm trim-caches 999999999999999');

    const afterOut = await this.shell('df -k /data 2>/dev/null');
    const afterFreeKb = parseAvailKb(afterOut);

    return {
      output: trimOut || 'Pemangkasan cache sistem seluruh aplikasi selesai.',
      beforeFreeKb,
      afterFreeKb,
    };
  }

  public async scanEmptyFoldersSdcard(): Promise<string[]> {
    const out = await this.shell(
      'find /sdcard -mindepth 2 -maxdepth 4 -type d -empty 2>/dev/null | head -n 60'
    );
    return out
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(
        (p) =>
          p.startsWith('/sdcard/') &&
          p !== '/sdcard/Android/data' &&
          p !== '/sdcard/Android/obb' &&
          !p.includes('..') &&
          !/["`$\r\n]/.test(p)
      );
  }

  public async deleteEmptyFoldersSdcard(paths: string[]): Promise<number> {
    const safePaths = paths.filter(
      (p) =>
        p.startsWith('/sdcard/') &&
        p !== '/sdcard/' &&
        p !== '/sdcard/Android/data' &&
        !p.includes('..') &&
        !/["`$\r\n]/.test(p)
    );
    let removed = 0;
    for (const p of safePaths) {
      await this.shell(`rmdir "${p}" 2>/dev/null || true`);
      removed++;
    }
    return removed;
  }

  public async getHardwareDeepDiagnostics(): Promise<HardwareDeepInfo> {
    const [propsRaw, memRaw, swapsRaw, uptimeRaw] = await Promise.all([
      this.shell(
        [
          'echo "MIUI=$(getprop ro.miui.ui.version.name)"',
          'echo "PATCH=$(getprop ro.build.version.security_patch)"',
          'echo "BOARD=$(getprop ro.board.platform)"',
          'echo "HW=$(getprop ro.boot.hardware)"',
          'echo "LOCKED=$(getprop ro.boot.flash.locked)"',
          'echo "VBOOT=$(getprop ro.boot.verifiedbootstate)"',
          'echo "OP=$(getprop gsm.operator.alpha)"',
          'echo "MOD=$(getprop ro.product.mod_device)"',
          'echo "SDK=$(getprop ro.build.version.sdk)"',
        ].join('; ')
      ),
      this.shell('grep -E "MemTotal|MemAvailable" /proc/meminfo 2>/dev/null'),
      this.shell('cat /proc/swaps 2>/dev/null'),
      this.shell('uptime -p 2>/dev/null || uptime'),
    ]);

    const readProp = (k: string): string => {
      const m = propsRaw.match(new RegExp(`^${k}=(.*)$`, 'm'));
      return m && m[1].trim() ? m[1].trim() : '-';
    };

    const memTotalMatch = memRaw.match(/MemTotal:\s+(\d+)/);
    const ramTotalGb = memTotalMatch
      ? Math.round((Number(memTotalMatch[1]) / (1024 * 1024)) * 10) / 10
      : null;

    let zramTotalMb = 0;
    let zramUsedMb = 0;
    swapsRaw.split(/\r?\n/).forEach((line) => {
      const cols = line.trim().split(/\s+/);
      if (cols.length >= 4 && cols[0].startsWith('/dev/')) {
        const sizeKb = Number(cols[2]);
        const usedKb = Number(cols[3]);
        if (Number.isFinite(sizeKb)) zramTotalMb += Math.round(sizeKb / 1024);
        if (Number.isFinite(usedKb)) zramUsedMb += Math.round(usedKb / 1024);
      }
    });

    const lockedRaw = readProp('LOCKED');
    const bootloaderStatus =
      lockedRaw === '1'
        ? 'Terkunci (Locked / Resmi)'
        : lockedRaw === '0'
        ? 'Terbuka (Unlocked)'
        : `Status: ${lockedRaw}`;

    return {
      miuiVersion: readProp('MIUI'),
      securityPatch: readProp('PATCH'),
      boardPlatform: readProp('BOARD'),
      hardwareName: readProp('HW'),
      bootloaderStatus,
      verifiedBoot: readProp('VBOOT'),
      operatorName: readProp('OP'),
      sdkLevel: readProp('SDK'),
      ramTotalGb,
      zramTotalMb,
      zramUsedMb,
      uptimeText: uptimeRaw.trim() || '-',
    };
  }

  public async testDeviceVibration(durationMs = 350): Promise<string> {
    const safeMs = Math.max(80, Math.min(1200, Math.round(durationMs)));
    await this.shell(
      `cmd vibrator_manager synced -d ${safeMs} oneshot ${safeMs} 2>/dev/null || cmd vibrator vibrate ${safeMs} poco_hw_test 2>/dev/null`
    );
    return `Sinyal getar (${safeMs} ms) dikirim ke motor haptic perangkat.`;
  }

  public async getFocusAndReadabilityState(): Promise<FocusReadabilityState> {
    const raw = await this.shell(
      [
        'echo "HU=$(settings get global heads_up_notifications_enabled)"',
        'echo "ZEN=$(settings get global zen_mode)"',
        'echo "BM=$(settings get system screen_brightness_mode)"',
        'echo "FS=$(settings get system font_scale)"',
        'echo "NIGHT=$(cmd uimode night 2>/dev/null)"',
      ].join('; ')
    );

    const readVal = (key: string): string => {
      const m = raw.match(new RegExp(`^${key}=(.*)$`, 'm'));
      return m ? m[1].trim() : '';
    };

    const huRaw = readVal('HU');
    const zenRaw = Number(readVal('ZEN'));
    const bmRaw = Number(readVal('BM'));
    const fsRaw = Number(readVal('FS'));
    const nightRaw = readVal('NIGHT').toLowerCase();

    return {
      headsUpEnabled: huRaw !== '0',
      dndActive: Number.isFinite(zenRaw) && zenRaw > 0,
      autoBrightness: bmRaw === 1,
      fontScale: Number.isFinite(fsRaw) && fsRaw >= 0.5 && fsRaw <= 2.0 ? fsRaw : 1.0,
      darkMode: nightRaw.includes('yes') ? 'yes' : nightRaw.includes('no') ? 'no' : 'auto',
    };
  }

  public async setPerAppLocale(
    packageId: string,
    localeTag: string
  ): Promise<string> {
    if (!isValidPackageId(packageId)) {
      throw new Error('Package ID aplikasi tidak valid.');
    }
    const cleanLocale = localeTag.trim();
    if (!/^(default|[a-zA-Z]{2,3}(?:-[a-zA-Z0-9]{2,4})?)$/.test(cleanLocale)) {
      throw new Error('Kode bahasa tidak valid (gunakan id-ID, en-US, atau default).');
    }

    const arg = cleanLocale === 'default' ? '""' : cleanLocale;
    const out = await this.shell(
      `cmd locale set-app-locales ${packageId} --locales ${arg}`
    );
    if (/unknown command|can't find service|exception/i.test(out)) {
      throw new Error(
        'Fitur bahasa per-aplikasi membutuhkan Android 13 / HyperOS pada perangkat.'
      );
    }
    return (
      out ||
      (cleanLocale === 'default'
        ? `Bahasa ${packageId} dikembalikan mengikuti sistem.`
        : `Bahasa aplikasi ${packageId} diatur ke "${cleanLocale}".`)
    );
  }

  public async getCustomRomReadiness(): Promise<CustomRomReadinessInfo> {
    const raw = await this.shell(
      [
        'echo "DEV=$(getprop ro.product.device)"',
        'echo "MOD=$(getprop ro.product.model)"',
        'echo "MKT=$(getprop ro.product.marketname)"',
        'echo "BRD=$(getprop ro.board.platform)"',
        'echo "AND=$(getprop ro.build.version.release)"',
        'echo "SDK=$(getprop ro.build.version.sdk)"',
        'echo "MIUI=$(getprop ro.miui.ui.version.name)"',
        'echo "LOCK=$(getprop ro.boot.flash.locked)"',
        'echo "VBOOT=$(getprop ro.boot.verifiedbootstate)"',
        'echo "SLOT=$(getprop ro.boot.slot_suffix)"',
        'echo "DYN=$(getprop ro.boot.dynamic_partitions)"',
        'echo "AB=$(getprop ro.build.ab_update)"',
        'echo "ANTI=$(getprop ro.boot.anti)"',
        'echo "TREBLE=$(getprop ro.treble.enabled)"',
        'echo "VNDK=$(getprop ro.vndk.version)"',
      ].join('; ')
    );

    const readVal = (key: string): string => {
      const m = raw.match(new RegExp(`^${key}=(.*)$`, 'm'));
      return m && m[1].trim() ? m[1].trim() : '-';
    };

    const codename = readVal('DEV').toLowerCase();
    const lockRaw = readVal('LOCK');
    const bootloaderUnlocked =
      lockRaw === '0' ? true : lockRaw === '1' ? false : null;

    let variantDetected: CustomRomReadinessInfo['variantDetected'] = 'other';
    if (codename === 'fleur' || codename === 'miel') {
      variantDetected = '4g_fleur';
    } else if (codename === 'evergreen' || codename === 'opal') {
      variantDetected = '5g_evergreen';
    }

    return {
      codename: readVal('DEV'),
      marketName: readVal('MKT') !== '-' ? readVal('MKT') : readVal('MOD'),
      variantDetected,
      boardPlatform: readVal('BRD'),
      androidVersion: readVal('AND'),
      sdkLevel: readVal('SDK'),
      miuiVersion: readVal('MIUI'),
      bootloaderUnlocked,
      bootloaderLabel:
        lockRaw === '0'
          ? 'Terbuka (Unlocked / Siap Flash Recovery)'
          : lockRaw === '1'
          ? 'Terkunci (Locked / Wajib Mi Unlock dulu)'
          : `Tidak Diketahui (${lockRaw})`,
      verifiedBootState: readVal('VBOOT'),
      activeSlot: readVal('SLOT') !== '-' ? readVal('SLOT') : 'Non-A/B',
      dynamicPartitions: readVal('DYN') === 'true',
      abUpdateSupport: readVal('AB') === 'true',
      antiRollbackIndex: readVal('ANTI'),
      trebleEnabled: readVal('TREBLE') === 'true',
      vndkVersion: readVal('VNDK'),
    };
  }

  public async getCurrentMonetSettings(): Promise<MonetThemeState> {
    const raw = await this.shell(
      [
        'echo "MONET=$(settings get secure theme_customization_overlay_packages)"',
        'echo "NIGHT=$(cmd uimode night 2>/dev/null)"',
      ].join('; ')
    );
    const monetMatch = raw.match(/^MONET=(.*)$/m);
    const nightMatch = raw.match(/^NIGHT=(.*)$/m);
    const rawJson =
      monetMatch && monetMatch[1].trim() && monetMatch[1].trim() !== 'null'
        ? monetMatch[1].trim()
        : '{}';
    const nightLower = (nightMatch?.[1] ?? '').toLowerCase();

    let seedHex: string | null = null;
    let themeStyle: string | null = null;
    try {
      const parsed = JSON.parse(rawJson) as Record<string, string>;
      const pal =
        parsed['android.theme.customization.system_palette'] ||
        parsed['android.theme.customization.accent_color'];
      if (typeof pal === 'string' && /^[0-9a-fA-F]{6,8}$/.test(pal)) {
        seedHex = `#${pal.slice(-6).toUpperCase()}`;
      }
      if (typeof parsed['android.theme.customization.theme_style'] === 'string') {
        themeStyle = parsed['android.theme.customization.theme_style'];
      }
    } catch {
      // Non-JSON or empty Monet setting
    }

    return {
      seedHex,
      themeStyle,
      rawJson,
      darkMode: nightLower.includes('yes')
        ? 'yes'
        : nightLower.includes('no')
        ? 'no'
        : 'auto',
    };
  }

  public async applyMaterialYouTheme(
    seedHex: string,
    themeStyle: string
  ): Promise<string> {
    const cleanHex = seedHex.trim();
    if (!/^#[0-9a-fA-F]{6}$/.test(cleanHex)) {
      throw new Error('Kode warna hex aksen tidak valid (harus #RRGGBB).');
    }
    if (!ALLOWED_MONET_STYLES.has(themeStyle)) {
      throw new Error('Gaya palet Material You tidak valid.');
    }
    const bareHex = cleanHex.slice(1).toUpperCase();
    const payload = JSON.stringify({
      'android.theme.customization.system_palette': bareHex,
      'android.theme.customization.accent_color': bareHex,
      'android.theme.customization.theme_style': themeStyle,
      'android.theme.customization.color_source': 'preset',
    });

    await this.shell(
      `settings put secure theme_customization_overlay_packages '${payload}'`
    );
    return `Tema aksen Material You (${cleanHex} · ${themeStyle}) berhasil diterapkan ke sistem.`;
  }

  public async resetMaterialYouTheme(): Promise<string> {
    await this.shell(
      'settings delete secure theme_customization_overlay_packages'
    );
    return 'Palet Material You dikembalikan ke warna otomatis mengikuti wallpaper.';
  }

  public async setSystemNightMode(
    mode: 'yes' | 'no' | 'auto'
  ): Promise<string> {
    const allowed = new Set(['yes', 'no', 'auto']);
    if (!allowed.has(mode)) {
      throw new Error('Mode tampilan Dark/Light tidak valid.');
    }
    await this.shell(`cmd uimode night ${mode}`);
    const label =
      mode === 'yes'
        ? 'Mode Gelap (Dark AMOLED)'
        : mode === 'no'
        ? 'Mode Terang (Light)'
        : 'Otomatis Sistem';
    return `Mode tampilan perangkat diatur ke: ${label}.`;
  }

  public async pushAndApplyWallpaper(
    pngBytes: Uint8Array,
    fileName: string
  ): Promise<string> {
    const cleanName = sanitizeLocalFilename(fileName).replace(/\.png$/i, '') + '.png';
    const remoteDir = '/sdcard/Pictures/POCO_Themes';
    const remotePath = `${remoteDir}/${cleanName}`;
    await this.shell(`mkdir -p "${remoteDir}"`);
    await this.pushFile(remotePath, pngBytes);
    await this.shell(
      `am broadcast -a android.intent.action.MEDIA_SCANNER_SCAN_FILE -d "file://${remotePath}" >/dev/null 2>&1 || true`
    );
    await this.shell(
      'am start -a android.intent.action.SET_WALLPAPER >/dev/null 2>&1 || true'
    );
    return `Wallpaper tersimpan di ${remotePath} dan pemilih wallpaper dibuka di layar HP.`;
  }

  public async pushMtzThemeFile(
    mtzBytes: Uint8Array,
    fileName: string
  ): Promise<string> {
    const cleanName = sanitizeLocalFilename(fileName).replace(/\.mtz$/i, '') + '.mtz';
    const remoteDir = '/sdcard/MIUI/theme';
    const remotePath = `${remoteDir}/${cleanName}`;
    await this.shell(`mkdir -p "${remoteDir}"`);
    await this.pushFile(remotePath, mtzBytes);
    await this.shell(
      'monkey -p com.android.thememanager -c android.intent.category.LAUNCHER 1 >/dev/null 2>&1 || true'
    );
    return `Paket tema dikirim ke ${remotePath} dan aplikasi Tema MIUI dibuka.`;
  }

  public async scanArtDexoptStatus(): Promise<ArtDexoptEntry[]> {
    const raw = await this.shell(
      "dumpsys package dexopt 2>/dev/null | grep -E '^[[:space:]]*\\[[a-zA-Z0-9_]+\\.|\\[status=' | head -n 1800"
    );

    const priorityUiSet = new Set([
      'com.miui.home',
      'com.android.systemui',
      'com.android.settings',
      'com.miui.securitycenter',
      'com.android.vending',
      'com.google.android.gms',
      'com.miui.gallery',
      'com.android.camera',
      'com.xiaomi.joyose',
      'com.miui.powerkeeper',
    ]);

    const entries: ArtDexoptEntry[] = [];
    const seen = new Set<string>();
    let currentPkg: string | null = null;

    for (const rawLine of raw.split(/\r?\n/)) {
      const line = rawLine.trim();
      if (!line) continue;

      const pkgMatch = line.match(/^\[([a-zA-Z0-9_]+(?:\.[a-zA-Z0-9_]+)+)\]$/);
      if (pkgMatch) {
        currentPkg = pkgMatch[1];
        continue;
      }

      if (currentPkg && line.includes('[status=')) {
        const statusMatch = line.match(/\[status=([^\]]+)\]/);
        const reasonMatch = line.match(/\[reason=([^\]]+)\]/);
        const abiMatch = line.match(/^([a-zA-Z0-9_-]+):/);

        if (!seen.has(currentPkg)) {
          seen.add(currentPkg);
          entries.push({
            packageId: currentPkg,
            abi: abiMatch ? abiMatch[1] : 'arm64',
            status: statusMatch ? statusMatch[1].trim().toLowerCase() : 'unknown',
            reason: reasonMatch ? reasonMatch[1].trim() : '-',
            isPriorityUi: priorityUiSet.has(currentPkg),
          });
        }
        currentPkg = null;
      }
    }

    return entries.sort((a, b) => {
      if (a.isPriorityUi !== b.isPriorityUi) return a.isPriorityUi ? -1 : 1;
      return a.packageId.localeCompare(b.packageId);
    });
  }

  public async scanBackgroundWakelockAudit(): Promise<
    BackgroundWakelockEntry[]
  > {
    const raw = await this.shell(
      [
        'PKGS="$(pm list packages -3 2>/dev/null | sed \'s/package://\' | head -n 55) com.miui.analytics com.miui.daemon com.miui.msa.global com.xiaomi.mipicks com.miui.gallery com.android.fileexplorer com.android.thememanager com.miui.player com.miui.videoplayer com.miui.weather2"',
        'for p in $PKGS; do b=$(am get-standby-bucket "$p" 2>/dev/null | head -n 1 | tr -dc \'0-9\'); ops=$(cmd appops get "$p" 2>/dev/null | grep -E \'WAKE_LOCK|RUN_ANY_IN_BACKGROUND|START_FOREGROUND\' | tr \'\\n\' \'|\'); echo "$p::$b::$ops"; done',
      ].join('; ')
    );

    const bucketFromCode = (
      code: number | null
    ): BackgroundWakelockEntry['standbyBucket'] => {
      if (code === null || Number.isNaN(code)) return 'unknown';
      if (code <= 5) return 'exempted';
      if (code <= 10) return 'active';
      if (code <= 20) return 'working_set';
      if (code <= 30) return 'frequent';
      if (code <= 40) return 'rare';
      return 'restricted';
    };

    const parseOpMode = (
      opsStr: string,
      opName: string
    ): 'allow' | 'ignore' | 'deny' | 'default' => {
      const m = opsStr.match(
        new RegExp(`${opName}:\\s*(allow|ignore|deny|default)`, 'i')
      );
      if (!m) return 'default';
      const val = m[1].toLowerCase();
      if (val === 'allow' || val === 'ignore' || val === 'deny') return val;
      return 'default';
    };

    const seen = new Set<string>();
    const results: BackgroundWakelockEntry[] = [];

    for (const rawLine of raw.split(/\r?\n/)) {
      const line = rawLine.trim();
      if (!line.includes('::')) continue;
      const [pkgRaw, bucketRaw = '', opsRaw = ''] = line.split('::');
      const pkg = pkgRaw.trim();
      if (!pkg || !isValidPackageId(pkg) || seen.has(pkg)) continue;
      seen.add(pkg);

      const parsedCode = bucketRaw.trim() ? Number(bucketRaw.trim()) : null;
      const standbyBucketCode =
        parsedCode !== null && Number.isFinite(parsedCode) ? parsedCode : null;

      results.push({
        packageId: pkg,
        standbyBucket: bucketFromCode(standbyBucketCode),
        standbyBucketCode,
        wakeLockMode: parseOpMode(opsRaw, 'WAKE_LOCK'),
        runAnyBgMode: parseOpMode(opsRaw, 'RUN_ANY_IN_BACKGROUND'),
        startFgMode: parseOpMode(opsRaw, 'START_FOREGROUND'),
      });
    }

    return results.sort((a, b) => a.packageId.localeCompare(b.packageId));
  }

  public async scanGameOverlayStates(): Promise<GameOverlayStateEntry[]> {
    const raw = await this.shell(
      [
        'echo "===CFG==="',
        'cmd device_config list game_overlay 2>/dev/null || device_config list game_overlay 2>/dev/null || true',
        'echo "===DUMP==="',
        'dumpsys game 2>/dev/null | grep -E "GameManagerService|packageName|gameMode|downscale" | head -n 120 || true',
      ].join('; ')
    );

    const cfgSection = (
      raw.match(/===CFG===([\s\S]*?)(?====DUMP===|$)/)?.[1] ?? ''
    ).trim();

    const entries: GameOverlayStateEntry[] = [];
    for (const rawLine of cfgSection.split(/\r?\n/)) {
      const line = rawLine.trim();
      if (!line || !line.includes('=')) continue;
      const eqIdx = line.indexOf('=');
      const pkg = line.slice(0, eqIdx).trim();
      const spec = line.slice(eqIdx + 1).trim();
      if (!isValidPackageId(pkg) || !spec) continue;

      const perfSegment =
        spec.split(':').find((seg) => seg.includes('mode=2')) ?? spec;
      const downscaleMatch = perfSegment.match(/downscaleFactor=([0-9.]+)/);
      const fpsMatch = perfSegment.match(/fps=([0-9]+)/);

      entries.push({
        packageId: pkg,
        rawSpec: spec,
        downscaleFactor: downscaleMatch ? Number(downscaleMatch[1]) : null,
        fpsCap: fpsMatch ? Number(fpsMatch[1]) : null,
      });
    }

    return entries.sort((a, b) => a.packageId.localeCompare(b.packageId));
  }

  public async scanDeviceSensors(): Promise<DeviceSensorEntry[]> {
    const raw = await this.shell(
      'dumpsys sensorservice 2>/dev/null | grep "|" | head -n 70 || true'
    );

    const seen = new Set<string>();
    const sensors: DeviceSensorEntry[] = [];

    for (const rawLine of raw.split(/\r?\n/)) {
      const line = rawLine.trim();
      if (!line || !line.includes('|')) continue;
      const parts = line.split('|').map((s) => s.trim());
      if (parts.length < 2) continue;

      const name = parts[0].replace(/^0x[0-9a-fA-F]+\)\s*/, '').trim();
      const vendor = parts[1].trim() || '-';
      if (!name || name.length < 2 || seen.has(name)) continue;
      seen.add(name);

      const typeMatch = line.match(/type:\s*([^\s|]+)/i);
      const sensorType = typeMatch ? typeMatch[1] : 'hardware.sensor';

      sensors.push({
        name,
        vendor,
        sensorType,
        rawLine: line,
      });
    }

    return sensors;
  }

  public async scanInstalledAppPermissionsAudit(): Promise<SpywareRiskEntry[]> {
    const raw = await this.shell(
      [
        'echo "===USERPKGS==="',
        'pm list packages -i -3 2>/dev/null || pm list packages -3 2>/dev/null || true',
        'echo "===ACCESS==="',
        'settings get secure enabled_accessibility_services 2>/dev/null || true',
        'for op in SYSTEM_ALERT_WINDOW REQUEST_INSTALL_PACKAGES CAMERA RECORD_AUDIO FINE_LOCATION READ_SMS READ_CONTACTS; do echo "===OP:$op==="; cmd appops query-op --user 0 $op allow 2>/dev/null || appops query-op $op allow 2>/dev/null || true; done',
      ].join('; ')
    );

    const sectionMatch = (marker: string): string => {
      const escaped = marker.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const re = new RegExp(`===${escaped}===([\\s\\S]*?)(?====(?:USERPKGS|ACCESS|OP:[A-Z_]+)===|$)`);
      return (raw.match(re)?.[1] ?? '').trim();
    };

    const userPkgsRaw = sectionMatch('USERPKGS');
    const accessRaw = sectionMatch('ACCESS');

    const parseOpSet = (opName: string): Set<string> => {
      const block = sectionMatch(`OP:${opName}`);
      const set = new Set<string>();
      for (const line of block.split(/\r?\n/)) {
        const cleaned = line.trim().replace(/^package:/i, '').split(/\s+/)[0];
        if (cleaned && isValidPackageId(cleaned)) {
          set.add(cleaned);
        }
      }
      return set;
    };

    const overlaySet = parseOpSet('SYSTEM_ALERT_WINDOW');
    const installPkgSet = parseOpSet('REQUEST_INSTALL_PACKAGES');
    const cameraSet = parseOpSet('CAMERA');
    const micSet = parseOpSet('RECORD_AUDIO');
    const locationSet = parseOpSet('FINE_LOCATION');
    const smsSet = parseOpSet('READ_SMS');
    const contactsSet = parseOpSet('READ_CONTACTS');

    const accessibilitySet = new Set<string>();
    if (accessRaw && !/^null$/i.test(accessRaw)) {
      for (const item of accessRaw.split(':')) {
        const pkg = item.split('/')[0]?.trim();
        if (pkg && isValidPackageId(pkg)) {
          accessibilitySet.add(pkg);
        }
      }
    }

    const oemStorePackages = new Set([
      'com.xiaomi.market',
      'com.xiaomi.mipicks',
      'com.sec.android.app.samsungapps',
      'com.heytap.market',
      'com.oppo.market',
      'com.vivo.appstore',
      'com.transsion.palmstore',
      'com.afmobi.palmplay',
      'com.huawei.appmarket',
      'com.amazon.venezia',
    ]);

    const entries: SpywareRiskEntry[] = [];
    const seen = new Set<string>();

    for (const rawLine of userPkgsRaw.split(/\r?\n/)) {
      const line = rawLine.trim();
      if (!line.startsWith('package:')) continue;
      const pkgMatch = line.match(/^package:([^\s]+)/);
      if (!pkgMatch) continue;
      const pkgId = pkgMatch[1].trim();
      if (!isValidPackageId(pkgId) || seen.has(pkgId)) continue;
      seen.add(pkgId);

      const instMatch = line.match(/installer=([^\s]+)/);
      const rawInst = instMatch ? instMatch[1].trim() : '';
      const installerPackage =
        !rawInst || rawInst === 'null' ? null : rawInst;

      let installerCategory: SpywareRiskEntry['installerCategory'] =
        'sideloaded';
      let installerLabel = 'Sideload / APK Eksternal';

      if (installerPackage === 'com.android.vending') {
        installerCategory = 'play_store';
        installerLabel = 'Google Play Store';
      } else if (installerPackage && oemStorePackages.has(installerPackage)) {
        installerCategory = 'oem_store';
        installerLabel = `Toko Bawaan (${installerPackage})`;
      } else if (installerPackage) {
        installerCategory = 'sideloaded';
        if (/whatsapp/i.test(installerPackage)) {
          installerLabel = 'Sideload via WhatsApp';
        } else if (/telegram/i.test(installerPackage)) {
          installerLabel = 'Sideload via Telegram';
        } else if (/chrome|browser|opera|firefox|phoenix/i.test(installerPackage)) {
          installerLabel = `Sideload via Browser (${installerPackage})`;
        } else if (/packageinstaller|files|documentsui/i.test(installerPackage)) {
          installerLabel = 'Sideload Installer Lokal (APK)';
        } else {
          installerLabel = `Sumber: ${installerPackage}`;
        }
      }

      const overlay = overlaySet.has(pkgId);
      const accessibility = accessibilitySet.has(pkgId);
      const installPackages = installPkgSet.has(pkgId);
      const camera = cameraSet.has(pkgId);
      const microphone = micSet.has(pkgId);
      const location = locationSet.has(pkgId);
      const readSmsOrContacts = smsSet.has(pkgId) || contactsSet.has(pkgId);

      let riskScore = 0;
      const activeRiskFlags: string[] = [];

      if (accessibility) {
        riskScore += 45;
        activeRiskFlags.push('Layanan Aksesibilitas Aktif (Kontrol Layar)');
      }
      if (installerCategory === 'sideloaded') {
        riskScore += 30;
        activeRiskFlags.push('Diinstal di Luar Play Store (APK Eksternal)');
      }
      if (overlay) {
        riskScore += 20;
        activeRiskFlags.push('Izin Overlay Layar (Tampil di Atas Aplikasi)');
      }
      if (installPackages) {
        riskScore += 20;
        activeRiskFlags.push('Dapat Memasang APK Lain');
      }
      if (readSmsOrContacts) {
        riskScore += 20;
        activeRiskFlags.push('Akses Baca SMS / Kontak');
      }
      if (camera) {
        riskScore += 10;
        activeRiskFlags.push('Akses Kamera');
      }
      if (microphone) {
        riskScore += 12;
        activeRiskFlags.push('Akses Mikrofon');
      }
      if (location) {
        riskScore += 10;
        activeRiskFlags.push('Akses Lokasi GPS Presisi');
      }

      const riskLevel: SpywareRiskEntry['riskLevel'] =
        riskScore >= 50 || (accessibility && installerCategory === 'sideloaded')
          ? 'high'
          : riskScore >= 25
          ? 'medium'
          : 'low';

      entries.push({
        packageId: pkgId,
        installerPackage,
        installerCategory,
        installerLabel,
        riskLevel,
        riskScore: Math.min(100, riskScore),
        permissions: {
          overlay,
          accessibility,
          installPackages,
          camera,
          microphone,
          location,
          readSmsOrContacts,
        },
        activeRiskFlags,
      });
    }

    return entries.sort((a, b) => b.riskScore - a.riskScore || a.packageId.localeCompare(b.packageId));
  }

  public async getNetworkSignalAndUsage(): Promise<NetworkSignalUsageInfo> {
    const raw = await this.shell(
      [
        'echo "===OP==="$(getprop gsm.operator.alpha)',
        'echo "===NETTYPE==="$(getprop gsm.network.type)',
        'echo "===TEL==="',
        'dumpsys telephony.registry 2>/dev/null | grep -m 6 -E "mServiceState|mSignalStrength|SignalStrength:|rsrp=" || true',
        'echo "===WIFI==="',
        'cmd wifi status 2>/dev/null | head -n 20 || dumpsys wifi 2>/dev/null | grep -E "mWifiInfo|SSID:|RSSI:|Link speed:|Frequency:" | head -n 15',
        'echo "===IP==="',
        'ip -4 addr show wlan0 2>/dev/null | head -n 6 || true',
        'echo "===PKGS==="',
        'pm list packages -U -3 2>/dev/null | head -n 250 || true',
        'echo "===NETSTATS==="',
        'dumpsys netstats --uid 2>/dev/null | grep -E "uid=[0-9]+|rb=|tb=|rxBytes=|txBytes=" | head -n 400 || true',
      ].join('; ')
    );

    const section = (name: string): string => {
      const re = new RegExp(`===${name}===([\\s\\S]*?)(?====[A-Z]+===|$)`);
      return (raw.match(re)?.[1] ?? '').trim();
    };

    const operatorName = section('OP') || 'Tidak terdeteksi';
    const networkType = section('NETTYPE') || '-';
    const telRaw = section('TEL');
    const wifiRaw = section('WIFI');
    const ipRaw = section('IP');
    const pkgsRaw = section('PKGS');
    const netstatsRaw = section('NETSTATS');

    let cellularDbm: number | null = null;
    const rsrpMatch = telRaw.match(/(?:rsrp|dbm|ss)[=:]\s*(-?\d+)/i);
    if (rsrpMatch) {
      const parsed = Number(rsrpMatch[1]);
      if (Number.isFinite(parsed) && parsed < 0 && parsed > -160) {
        cellularDbm = parsed;
      }
    }

    let cellularLevel: number | null = null;
    const levelMatch = telRaw.match(/level[=:]\s*(\d+)/i);
    if (levelMatch) {
      const lvl = Number(levelMatch[1]);
      if (Number.isFinite(lvl) && lvl >= 0 && lvl <= 4) {
        cellularLevel = lvl;
      }
    }

    const wifiConnected =
      /Wifi is connected/i.test(wifiRaw) ||
      (/SSID:\s*"?[^"<>\n]+/i.test(wifiRaw) && !/<unknown ssid>/i.test(wifiRaw));
    const ssidMatch =
      wifiRaw.match(/SSID:\s*"([^"\n]+)"/i) ||
      wifiRaw.match(/SSID:\s*([^,\n]+)/i);
    const wifiSsid =
      ssidMatch && !/<unknown ssid>/i.test(ssidMatch[1])
        ? ssidMatch[1].trim()
        : wifiConnected
        ? 'Wi-Fi Terhubung'
        : 'Tidak terhubung';

    const rssiMatch = wifiRaw.match(/RSSI:\s*(-?\d+)/i);
    const wifiRssi = rssiMatch ? Number(rssiMatch[1]) : null;

    const linkMatch = wifiRaw.match(/Link speed:\s*(\d+)\s*Mbps/i);
    const wifiLinkSpeedMbps = linkMatch ? Number(linkMatch[1]) : null;

    const freqMatch = wifiRaw.match(/Frequency:\s*(\d+)\s*MHz/i);
    const wifiFrequencyMhz = freqMatch ? Number(freqMatch[1]) : null;
    const wifiBandLabel =
      wifiFrequencyMhz === null
        ? '-'
        : wifiFrequencyMhz >= 4900
        ? '5 GHz'
        : wifiFrequencyMhz >= 2400
        ? '2.4 GHz'
        : `${wifiFrequencyMhz} MHz`;

    const ipMatch = ipRaw.match(/inet\s+(\d+\.\d+\.\d+\.\d+)/);
    const wifiIp = ipMatch ? ipMatch[1] : null;

    const uidToPkg = new Map<string, string>();
    pkgsRaw.split('\n').forEach((line) => {
      const m = line.match(/package:([^\s]+)\s+uid:(\d+)/);
      if (m) uidToPkg.set(m[2], m[1]);
    });

    const trafficByPkg = new Map<string, { rx: number; tx: number }>();
    let activeUid: string | null = null;
    netstatsRaw.split('\n').forEach((line) => {
      const uidMatch = line.match(/uid=(\d+)/);
      if (uidMatch) {
        activeUid = uidMatch[1];
      }
      if (!activeUid) return;
      const pkg = uidToPkg.get(activeUid);
      if (!pkg) return;

      const rbMatch = line.match(/\b(?:rb|rxBytes)=(\d+)/);
      const tbMatch = line.match(/\b(?:tb|txBytes)=(\d+)/);
      if (rbMatch || tbMatch) {
        const rx = rbMatch ? Number(rbMatch[1]) : 0;
        const tx = tbMatch ? Number(tbMatch[1]) : 0;
        if (Number.isFinite(rx) && Number.isFinite(tx)) {
          const prev = trafficByPkg.get(pkg) ?? { rx: 0, tx: 0 };
          prev.rx += rx;
          prev.tx += tx;
          trafficByPkg.set(pkg, prev);
        }
      }
    });

    const topDataApps: NetworkAppTrafficItem[] = Array.from(trafficByPkg.entries())
      .map(([packageId, v]) => ({
        packageId,
        rxBytes: v.rx,
        txBytes: v.tx,
        totalBytes: v.rx + v.tx,
      }))
      .filter((item) => item.totalBytes > 1024 * 100)
      .sort((a, b) => b.totalBytes - a.totalBytes)
      .slice(0, 18);

    const note =
      topDataApps.length === 0
        ? 'Statistik trafik per-aplikasi disembunyikan oleh pembatasan non-root di versi ROM ini; info sinyal seluler & Wi-Fi tetap terbaca.'
        : null;

    return {
      operatorName,
      networkType,
      cellularLevel,
      cellularDbm,
      wifiConnected,
      wifiSsid,
      wifiRssi,
      wifiLinkSpeedMbps,
      wifiFrequencyMhz,
      wifiBandLabel,
      wifiIp,
      topDataApps,
      note,
    };
  }

  public async resetWifiConnection(): Promise<string> {
    await this.shell('svc wifi disable && sleep 1 && svc wifi enable');
    return 'Antarmuka Wi-Fi dimuat ulang (disable → enable) tanpa menghapus sandi tersimpan.';
  }

  public async exportContactsToVcf(): Promise<ContactBackupResult> {
    const phonesRaw = await this.shell(
      'content query --uri content://com.android.contacts/data/phones --projection contact_id:display_name:data1 2>&1 || true'
    );
    const emailsRaw = await this.shell(
      'content query --uri content://com.android.contacts/data/emails --projection contact_id:display_name:data1 2>&1 || true'
    );

    if (
      /SecurityException|Permission Denial|Requires READ_CONTACTS/i.test(phonesRaw)
    ) {
      return {
        contacts: [],
        vcfContent: '',
        permissionBlocked: true,
        message:
          'Akses baca kontak melalui shell ADB dibatasi oleh kebijakan privasi MIUI/HyperOS ini. Ekspor .VCF dari aplikasi Kontak HP lalu tarik berkasnya lewat Transfer File HP.',
      };
    }

    const contactsMap = new Map<
      string,
      { id: string; name: string; phones: Set<string>; emails: Set<string> }
    >();

    const parseRows = (rawText: string, field: 'phones' | 'emails') => {
      rawText.split('\n').forEach((line) => {
        if (!line.startsWith('Row:')) return;
        const idMatch = line.match(/contact_id=([^,]+)/);
        const nameMatch = line.match(/display_name=(.*?),\s*data1=/);
        const valMatch = line.match(/data1=(.*)$/);
        const cid = (idMatch?.[1] ?? '').trim();
        const name = (nameMatch?.[1] ?? 'Tanpa Nama').trim() || 'Tanpa Nama';
        const val = (valMatch?.[1] ?? '').trim();
        if (!val || val === 'NULL') return;
        const key = cid || name;
        let entry = contactsMap.get(key);
        if (!entry) {
          entry = {
            id: key,
            name,
            phones: new Set<string>(),
            emails: new Set<string>(),
          };
          contactsMap.set(key, entry);
        }
        entry[field].add(val);
      });
    };

    parseRows(phonesRaw, 'phones');
    parseRows(emailsRaw, 'emails');

    const contacts: ContactBackupItem[] = Array.from(contactsMap.values())
      .map((item) => ({
        id: item.id,
        name: item.name,
        phones: Array.from(item.phones),
        emails: Array.from(item.emails),
      }))
      .sort((a, b) => a.name.localeCompare(b.name));

    const escapeVcard = (value: string): string =>
      value
        .replace(/[\r\n\0]/g, ' ')
        .replace(/\\/g, '\\\\')
        .replace(/;/g, '\\;')
        .replace(/,/g, '\\,')
        .trim();

    const vcfLines: string[] = [];
    contacts.forEach((c) => {
      const safeName = escapeVcard(c.name) || 'Kontak';
      vcfLines.push('BEGIN:VCARD');
      vcfLines.push('VERSION:3.0');
      vcfLines.push(`FN:${safeName}`);
      vcfLines.push(`N:;${safeName};;;`);
      c.phones.forEach((phone) => {
        const cleanPhone = phone.replace(/[\r\n\0]/g, '').trim();
        if (cleanPhone) vcfLines.push(`TEL;TYPE=CELL:${cleanPhone}`);
      });
      c.emails.forEach((email) => {
        const cleanEmail = email.replace(/[\r\n\0]/g, '').trim();
        if (cleanEmail) vcfLines.push(`EMAIL;TYPE=INTERNET:${cleanEmail}`);
      });
      vcfLines.push('END:VCARD');
    });

    const vcfContent = vcfLines.length > 0 ? `${vcfLines.join('\r\n')}\r\n` : '';
    const message =
      contacts.length === 0
        ? 'Tidak ada data kontak telepon yang ditemukan di akun lokal perangkat.'
        : `Berhasil membaca ${contacts.length} kontak siap unduh sebagai file .VCF offline.`;

    return {
      contacts,
      vcfContent,
      permissionBlocked: false,
      message,
    };
  }

  public async getAudioAndBluetoothState(): Promise<AudioBluetoothState> {
    const raw = await this.shell(
      [
        'echo "===VOL==="',
        'dumpsys audio 2>/dev/null | grep -A 6 -E "^- STREAM_(MUSIC|RING|ALARM|NOTIFICATION|VOICE_CALL):" | head -n 60 || true',
        'echo "===BT_ON==="$(settings get global bluetooth_on)',
        'echo "===BT_INFO==="',
        'dumpsys bluetooth_manager 2>/dev/null | grep -E "Active device|mName:|ConnectionState:|Codec|a2dp" | head -n 30 || true',
        'echo "===TOUCH==="$(settings get system sound_effects_enabled)',
        'echo "===LOCK==="$(settings get system lockscreen_sounds_enabled)',
        'echo "===HAPTIC==="$(settings get system haptic_feedback_enabled)',
        'echo "===CHARGE==="$(settings get global charging_sounds_enabled)',
        'echo "===DIAL==="$(settings get system dtmf_tone)',
      ].join('; ')
    );

    const section = (name: string): string => {
      const re = new RegExp(`===${name}===([\\s\\S]*?)(?====[A-Z_]+===|$)`);
      return (raw.match(re)?.[1] ?? '').trim();
    };

    const volRaw = section('VOL');
    const btOn = section('BT_ON').trim() === '1';
    const btInfo = section('BT_INFO');

    const streamMeta: Array<{
      block: string;
      streamId: number;
      key: AudioStreamLevel['key'];
      label: string;
      defaultMax: number;
    }> = [
      { block: 'STREAM_MUSIC', streamId: 3, key: 'music', label: 'Media & Musik', defaultMax: 15 },
      { block: 'STREAM_RING', streamId: 2, key: 'ring', label: 'Nada Dering', defaultMax: 15 },
      { block: 'STREAM_ALARM', streamId: 4, key: 'alarm', label: 'Alarm', defaultMax: 15 },
      { block: 'STREAM_NOTIFICATION', streamId: 5, key: 'notification', label: 'Notifikasi', defaultMax: 15 },
      { block: 'STREAM_VOICE_CALL', streamId: 0, key: 'call', label: 'Panggilan Suara', defaultMax: 10 },
    ];

    const streams: AudioStreamLevel[] = streamMeta.map((meta) => {
      const blockMatch = volRaw.match(
        new RegExp(`- ${meta.block}:[\\s\\S]*?(?=- STREAM_|$)`)
      );
      const blockText = blockMatch?.[0] ?? '';
      const maxMatch = blockText.match(/Max:\s*(\d+)/);
      const speakerMatch =
        blockText.match(/Current:.*?\(speaker\):\s*(\d+)/i) ||
        blockText.match(/Current:.*?:\s*(\d+)/i);
      const max = maxMatch ? Number(maxMatch[1]) : meta.defaultMax;
      const current = speakerMatch ? Number(speakerMatch[1]) : Math.round(max * 0.5);
      return {
        streamId: meta.streamId,
        key: meta.key,
        label: meta.label,
        current: Math.max(0, Math.min(max, current)),
        max: Math.max(1, max),
      };
    });

    const devNameMatch =
      btInfo.match(/Active device:\s*([^\n(]+)/i) ||
      btInfo.match(/mName:\s*([^\n]+)/i);
    const connectedDeviceName =
      btOn && devNameMatch && !/null|none/i.test(devNameMatch[1])
        ? devNameMatch[1].trim()
        : null;

    const codecMatch = btInfo.match(/\b(LDAC|aptX HD|aptX|AAC|SBC|LHDC)\b/i);
    const activeCodec = codecMatch ? codecMatch[1] : null;

    const flagIsOn = (name: string, fallback = true): boolean => {
      const val = section(name).trim();
      if (val === '0') return false;
      if (val === '1') return true;
      return fallback;
    };

    return {
      streams,
      bluetoothEnabled: btOn,
      connectedDeviceName,
      activeCodec,
      touchSounds: flagIsOn('TOUCH', true),
      lockSounds: flagIsOn('LOCK', true),
      hapticFeedback: flagIsOn('HAPTIC', true),
      chargingSounds: flagIsOn('CHARGE', true),
      dialTone: flagIsOn('DIAL', true),
    };
  }

  public async setAudioStreamVolume(
    streamId: number,
    level: number
  ): Promise<string> {
    if (![0, 2, 3, 4, 5].includes(streamId)) {
      throw new Error('ID stream audio tidak dikenali.');
    }
    const safeLevel = Math.max(0, Math.min(30, Math.round(level)));
    await this.shell(
      `cmd media_session volume --stream ${streamId} --set ${safeLevel} 2>/dev/null || media volume --stream ${streamId} --set ${safeLevel}`
    );
    return `Volume stream #${streamId} diatur ke level ${safeLevel}.`;
  }

  public async setSoundFeedbackSetting(
    key:
      | 'sound_effects_enabled'
      | 'lockscreen_sounds_enabled'
      | 'haptic_feedback_enabled'
      | 'charging_sounds_enabled'
      | 'dtmf_tone',
    enabled: boolean
  ): Promise<string> {
    const allowed = new Set([
      'sound_effects_enabled',
      'lockscreen_sounds_enabled',
      'haptic_feedback_enabled',
      'charging_sounds_enabled',
      'dtmf_tone',
    ]);
    if (!allowed.has(key)) {
      throw new Error('Pengaturan audio tidak valid.');
    }
    const ns = key === 'charging_sounds_enabled' ? 'global' : 'system';
    const val = enabled ? '1' : '0';
    await this.shell(`settings put ${ns} ${key} ${val}`);
    return `Pengaturan ${key} diubah menjadi ${enabled ? 'Aktif' : 'Nonaktif'}.`;
  }

  public async getNavAndLockScreenState(): Promise<NavAndLockScreenState> {
    const raw = await this.shell(
      [
        'echo "===FSG==="$(settings get global force_fsg_nav_bar)',
        'echo "===NAVMODE==="$(settings get secure navigation_mode)',
        'echo "===OWNON==="$(settings get secure lock_screen_owner_info_enabled)',
        'echo "===OWNTXT==="$(settings get secure lock_screen_owner_info)',
        'echo "===DT2W==="$(settings get system double_tap_to_wake)',
        'echo "===LOCKMS==="$(settings get secure lock_screen_lock_after_timeout)',
        'echo "===LOCKNOTIF==="$(settings get secure lock_screen_show_notifications)',
      ].join('; ')
    );

    const readVal = (key: string): string => {
      const m = raw.match(new RegExp(`===${key}===([^\\r\\n]*)`));
      const v = (m?.[1] ?? '').trim();
      return v === 'null' ? '' : v;
    };

    const fsg = readVal('FSG');
    const nav = readVal('NAVMODE');
    let navMode: NavAndLockScreenState['navMode'] = 'unknown';
    if (fsg === '1' || nav === '2') {
      navMode = 'gesture';
    } else if (fsg === '0' || nav === '0') {
      navMode = 'buttons';
    }

    const ownerInfoEnabled = readVal('OWNON') === '1';
    const ownerInfoText = readVal('OWNTXT');
    const doubleTapToWake = readVal('DT2W') !== '0';
    const lockMsParsed = Number(readVal('LOCKMS'));
    const lockAfterTimeoutMs =
      Number.isFinite(lockMsParsed) && lockMsParsed >= 0 ? lockMsParsed : 5000;
    const showLockNotifications = readVal('LOCKNOTIF') !== '0';

    return {
      navMode,
      ownerInfoEnabled,
      ownerInfoText,
      doubleTapToWake,
      lockAfterTimeoutMs,
      showLockNotifications,
    };
  }

  public async setNavigationMode(
    mode: 'gesture' | 'buttons'
  ): Promise<string> {
    if (mode === 'gesture') {
      await this.shell(
        'settings put global force_fsg_nav_bar 1; settings put secure navigation_mode 2; cmd overlay enable com.android.internal.systemui.navbar.gestural >/dev/null 2>&1 || true'
      );
      return 'Navigasi layar diubah ke Mode Gestur Layar Penuh.';
    }
    await this.shell(
      'settings put global force_fsg_nav_bar 0; settings put secure navigation_mode 0; cmd overlay enable com.android.internal.systemui.navbar.threebutton >/dev/null 2>&1 || true'
    );
    return 'Navigasi layar diubah ke Mode 3-Tombol Klasik.';
  }

  public async setLockScreenOwnerInfo(text: string): Promise<string> {
    const cleaned = text
      .replace(/['"`$\\;\r\n<>|&]/g, '')
      .trim()
      .slice(0, 80);

    if (!cleaned) {
      await this.shell(
        'settings put secure lock_screen_owner_info_enabled 0; settings put secure lock_screen_owner_info ""'
      );
      return 'Teks pesan pemilik di Layar Kunci dihapus.';
    }

    await this.shell(
      `settings put secure lock_screen_owner_info_enabled 1; settings put secure lock_screen_owner_info '${cleaned}'`
    );
    return `Teks Layar Kunci diperbarui: "${cleaned}"`;
  }

  public async getShizukuStatus(): Promise<ShizukuStatusInfo> {
    const raw = await this.shell(
      [
        'echo "===PATH==="$(pm path moe.shizuku.privileged.api 2>/dev/null || true)',
        'echo "===PKG==="',
        'dumpsys package moe.shizuku.privileged.api 2>/dev/null | grep -E "versionName=|legacyNativeLibraryDir=" | head -n 5 || true',
        'echo "===PID==="$(pidof shizuku_server 2>/dev/null || ps -A 2>/dev/null | grep -m 1 shizuku_server || true)',
        'echo "===STARTSH==="',
        '[ -f /sdcard/Android/data/moe.shizuku.privileged.api/start.sh ] && echo "OK" || echo "NO"',
      ].join('; ')
    );

    const section = (name: string): string => {
      const re = new RegExp(`===${name}===([\\s\\S]*?)(?====[A-Z]+===|$)`);
      return (raw.match(re)?.[1] ?? '').trim();
    };

    const pkgPath = section('PATH');
    const installed = /package:/i.test(pkgPath);
    const pkgDump = section('PKG');
    const verMatch = pkgDump.match(/versionName=([^\s]+)/);
    const libMatch = pkgDump.match(/legacyNativeLibraryDir=([^\s]+)/);
    const pidRaw = section('PID');
    const running = Boolean(pidRaw && /\d+/.test(pidRaw));
    const startScriptExists = section('STARTSH').includes('OK');

    return {
      installed,
      versionName: verMatch ? verMatch[1] : null,
      running,
      pid: running ? pidRaw.split(/\s+/)[0] : null,
      startScriptExists,
      nativeBinaryPath: libMatch ? `${libMatch[1]}/arm64/libshizuku.so` : null,
    };
  }

  public async startShizukuService(): Promise<string> {
    const status = await this.getShizukuStatus();
    if (!status.installed) {
      throw new Error(
        'Aplikasi Shizuku (moe.shizuku.privileged.api) belum terpasang di perangkat Android.'
      );
    }

    const out = await this.shell(
      [
        'if [ -f /sdcard/Android/data/moe.shizuku.privileged.api/start.sh ]; then',
        '  sh /sdcard/Android/data/moe.shizuku.privileged.api/start.sh 2>&1',
        'else',
        '  echo "START_SH_MISSING"',
        'fi',
      ].join(' ')
    );

    if (out.includes('START_SH_MISSING') && status.nativeBinaryPath) {
      const fallbackPath = status.nativeBinaryPath.replace(/['"`$\\;\r\n|&<>]/g, '');
      await this.shell(`${fallbackPath} >/dev/null 2>&1 &`);
    }

    const after = await this.getShizukuStatus();
    if (after.running) {
      return `Layanan Shizuku aktif berjalan (PID: ${after.pid || 'OK'}).`;
    }
    return `Perintah mulai Shizuku dikirim (${out.slice(0, 120) || 'selesai'}). Buka aplikasi Shizuku di HP untuk memastikan status aktif.`;
  }

  public async getWarrantyImeiInfo(): Promise<WarrantyImeiInfo> {
    const raw = await this.shell(
      [
        'echo "===SUB1==="; service call iphonesubinfo 1 s16 com.android.shell 2>&1 || true',
        'echo "===SUB3_0==="; service call iphonesubinfo 3 i32 0 s16 com.android.shell 2>&1 || true',
        'echo "===SUB3_1==="; service call iphonesubinfo 3 i32 1 s16 com.android.shell 2>&1 || true',
        'echo "===SUB4_0==="; service call iphonesubinfo 4 i32 0 s16 com.android.shell 2>&1 || true',
        'echo "===SUB4_1==="; service call iphonesubinfo 4 i32 1 s16 com.android.shell 2>&1 || true',
        'echo "===PROPS==="',
        'getprop ro.ril.oem.imei1 2>/dev/null; getprop ro.ril.oem.imei2 2>/dev/null; getprop ro.ril.miui.imei0 2>/dev/null; getprop ro.ril.miui.imei1 2>/dev/null; getprop persist.radio.imei1 2>/dev/null; getprop persist.radio.imei2 2>/dev/null; getprop persist.vendor.radio.imei 2>/dev/null',
        'echo "===META==="',
        'echo "SER=$(getprop ro.serialno)"',
        'echo "BSER=$(getprop ro.boot.serialno)"',
        'echo "MOD=$(getprop ro.product.model)"',
        'echo "MKT=$(getprop ro.product.marketname)"',
        'echo "DEV=$(getprop ro.product.device)"',
        'echo "MDEV=$(getprop ro.product.mod_device)"',
        'echo "REG=$(getprop ro.miui.region)"',
        'echo "HWC=$(getprop ro.boot.hwc)"',
        'echo "LOCK=$(getprop ro.boot.flash.locked)"',
        'echo "VBOOT=$(getprop ro.boot.verifiedbootstate)"',
        'echo "BDATE=$(getprop ro.build.date.utc)"',
      ].join('; ')
    );

    const section = (name: string): string => {
      const re = new RegExp(`===${name}===([\\s\\S]*?)(?====[A-Z0-9_]+===|$)`);
      return (raw.match(re)?.[1] ?? '').trim();
    };

    const foundImeis: string[] = [];
    const pushIfValid = (candidate: string | null) => {
      if (!candidate) return;
      const digits = candidate.replace(/\D/g, '');
      if (digits.length === 15 && verifyImeiLuhn(digits) && !foundImeis.includes(digits)) {
        foundImeis.push(digits);
      }
    };

    ['SUB1', 'SUB3_0', 'SUB3_1', 'SUB4_0', 'SUB4_1'].forEach((sec) => {
      const text = section(sec);
      pushIfValid(decodeIphonesubinfoParcel(text));
    });

    const propsRaw = section('PROPS');
    const directMatches = propsRaw.match(/\b\d{15}\b/g) ?? [];
    directMatches.forEach((m) => pushIfValid(m));

    const metaRaw = section('META');
    const readMeta = (key: string): string => {
      const m = metaRaw.match(new RegExp(`^${key}=(.*)$`, 'm'));
      return m && m[1].trim() ? m[1].trim() : '-';
    };

    const ser = readMeta('SER');
    const bser = readMeta('BSER');
    const serialNumber = ser !== '-' ? ser : bser;
    const modelCode = readMeta('MOD');
    const marketName = readMeta('MKT') !== '-' ? readMeta('MKT') : modelCode;
    const codename = readMeta('DEV');
    const modDevice = readMeta('MDEV');
    const miuiRegion = readMeta('REG');
    const hwCountry = readMeta('HWC');
    const lockRaw = readMeta('LOCK');
    const verifiedBootState = readMeta('VBOOT');
    const buildUtc = Number(readMeta('BDATE'));
    const buildDateText =
      Number.isFinite(buildUtc) && buildUtc > 1000000000
        ? new Date(buildUtc * 1000).toLocaleDateString('id-ID', {
            day: '2-digit',
            month: 'short',
            year: 'numeric',
          })
        : '-';

    const isOfficialIndonesiaSku =
      modDevice.toLowerCase().includes('_id') ||
      miuiRegion.toUpperCase() === 'ID' ||
      hwCountry.toUpperCase() === 'ID';

    const bootloaderUnlocked =
      lockRaw === '0' ? true : lockRaw === '1' ? false : null;

    const readMethodNote =
      foundImeis.length > 0
        ? `Berhasil membaca ${foundImeis.length} nomor IMEI langsung melalui WebUSB ADB (terverifikasi checksum GSMA Luhn).`
        : 'Pembacaan IMEI otomatis via shell ADB dibatasi izin READ_PRIVILEGED_PHONE_STATE pada ROM ini. Gunakan tombol Buka *#06# di Layar HP lalu masukkan 15 digit IMEI secara manual di bawah.';

    return {
      imei1: foundImeis[0] ?? null,
      imei2: foundImeis[1] ?? null,
      serialNumber,
      modelCode,
      marketName,
      codename,
      modDevice,
      miuiRegion,
      hwCountry,
      isOfficialIndonesiaSku,
      warrantyDurationLabel: isOfficialIndonesiaSku
        ? '15 Bulan (Garansi Resmi Xiaomi Indonesia)'
        : '12 Bulan (Garansi Regional Non-Indonesia)',
      bootloaderUnlocked,
      verifiedBootState,
      buildDateText,
      readMethodNote,
    };
  }

  public async rebootDevice(
    target: 'system' | 'recovery' | 'bootloader'
  ): Promise<void> {
    if (!this.connected || !this.device) {
      throw new Error('Perangkat belum terhubung.');
    }
    const localId = this.nextLocalId++;
    const destStr =
      target === 'system' ? 'reboot:\0' : `reboot:${target}\0`;
    await this.writePacket(
      CMD_OPEN,
      localId,
      0,
      new TextEncoder().encode(destStr)
    );
    await this.disconnect();
  }

  public async disconnect(): Promise<void> {
    this.connected = false;
    if (this.device) {
      try {
        if (this.interfaceNumber !== -1) {
          await this.device.releaseInterface(this.interfaceNumber);
        }
      } catch {
        // Ignore release errors
      }
      try {
        await this.device.close();
      } catch {
        // Ignore close errors
      }
    }
    this.device = null;
    this.interfaceNumber = -1;
  }
}

export interface DozeWhitelistEntry {
  packageId: string;
  type: 'user' | 'system' | 'system-excidle';
  removable: boolean;
}

export interface IdleDozeAuditData {
  deepDozeState: string;
  whitelist: DozeWhitelistEntry[];
  topWakeups: Array<{ packageId: string; wakeups: number }>;
}

export interface HardwareDeepInfo {
  miuiVersion: string;
  securityPatch: string;
  boardPlatform: string;
  hardwareName: string;
  bootloaderStatus: string;
  verifiedBoot: string;
  operatorName: string;
  sdkLevel: string;
  ramTotalGb: number | null;
  zramTotalMb: number;
  zramUsedMb: number;
  uptimeText: string;
}

export interface FocusReadabilityState {
  headsUpEnabled: boolean;
  dndActive: boolean;
  autoBrightness: boolean;
  fontScale: number;
  darkMode: 'yes' | 'no' | 'auto';
}

export interface CustomRomReadinessInfo {
  codename: string;
  marketName: string;
  variantDetected: '4g_fleur' | '5g_evergreen' | 'other';
  boardPlatform: string;
  androidVersion: string;
  sdkLevel: string;
  miuiVersion: string;
  bootloaderUnlocked: boolean | null;
  bootloaderLabel: string;
  verifiedBootState: string;
  activeSlot: string;
  dynamicPartitions: boolean;
  abUpdateSupport: boolean;
  antiRollbackIndex: string;
  trebleEnabled: boolean;
  vndkVersion: string;
}

export interface MonetThemeState {
  seedHex: string | null;
  themeStyle: string | null;
  rawJson: string;
  darkMode: 'yes' | 'no' | 'auto';
}

export interface ArtDexoptEntry {
  packageId: string;
  abi: string;
  status: string;
  reason: string;
  isPriorityUi: boolean;
}

export interface BackgroundWakelockEntry {
  packageId: string;
  standbyBucket:
    | 'exempted'
    | 'active'
    | 'working_set'
    | 'frequent'
    | 'rare'
    | 'restricted'
    | 'unknown';
  standbyBucketCode: number | null;
  wakeLockMode: 'allow' | 'ignore' | 'deny' | 'default';
  runAnyBgMode: 'allow' | 'ignore' | 'deny' | 'default';
  startFgMode: 'allow' | 'ignore' | 'deny' | 'default';
}

export interface GameOverlayStateEntry {
  packageId: string;
  rawSpec: string;
  downscaleFactor: number | null;
  fpsCap: number | null;
}

export interface DeviceSensorEntry {
  name: string;
  vendor: string;
  sensorType: string;
  rawLine: string;
}

const ALLOWED_MONET_STYLES = new Set<string>([
  'TONAL_SPOT',
  'VIBRANT',
  'EXPRESSIVE',
  'SPRITZ',
  'RAINBOW',
  'FRUIT_SALAD',
]);

export interface NetworkAppTrafficItem {
  packageId: string;
  rxBytes: number;
  txBytes: number;
  totalBytes: number;
}

export interface NetworkSignalUsageInfo {
  operatorName: string;
  networkType: string;
  cellularLevel: number | null;
  cellularDbm: number | null;
  wifiConnected: boolean;
  wifiSsid: string;
  wifiRssi: number | null;
  wifiLinkSpeedMbps: number | null;
  wifiFrequencyMhz: number | null;
  wifiBandLabel: string;
  wifiIp: string | null;
  topDataApps: NetworkAppTrafficItem[];
  note: string | null;
}

export interface ContactBackupItem {
  id: string;
  name: string;
  phones: string[];
  emails: string[];
}

export interface ContactBackupResult {
  contacts: ContactBackupItem[];
  vcfContent: string;
  permissionBlocked: boolean;
  message: string;
}

export interface AudioStreamLevel {
  streamId: number;
  key: 'music' | 'ring' | 'alarm' | 'notification' | 'call';
  label: string;
  current: number;
  max: number;
}

export interface AudioBluetoothState {
  streams: AudioStreamLevel[];
  bluetoothEnabled: boolean;
  connectedDeviceName: string | null;
  activeCodec: string | null;
  touchSounds: boolean;
  lockSounds: boolean;
  hapticFeedback: boolean;
  chargingSounds: boolean;
  dialTone: boolean;
}

export interface NavAndLockScreenState {
  navMode: 'gesture' | 'buttons' | 'unknown';
  ownerInfoEnabled: boolean;
  ownerInfoText: string;
  doubleTapToWake: boolean;
  lockAfterTimeoutMs: number;
  showLockNotifications: boolean;
}

export interface ShizukuStatusInfo {
  installed: boolean;
  versionName: string | null;
  running: boolean;
  pid: string | null;
  startScriptExists: boolean;
  nativeBinaryPath: string | null;
}

export interface WarrantyImeiInfo {
  imei1: string | null;
  imei2: string | null;
  serialNumber: string;
  modelCode: string;
  marketName: string;
  codename: string;
  modDevice: string;
  miuiRegion: string;
  hwCountry: string;
  isOfficialIndonesiaSku: boolean;
  warrantyDurationLabel: string;
  bootloaderUnlocked: boolean | null;
  verifiedBootState: string;
  buildDateText: string;
  readMethodNote: string;
}

export function verifyImeiLuhn(imeiInput: string): boolean {
  const digits = imeiInput.replace(/\D/g, '');
  if (!/^\d{15}$/.test(digits)) return false;
  let sum = 0;
  for (let i = 0; i < 15; i++) {
    let val = Number(digits[i]);
    if (i % 2 === 1) {
      val *= 2;
      if (val > 9) val -= 9;
    }
    sum += val;
  }
  return sum % 10 === 0;
}

function decodeIphonesubinfoParcel(raw: string): string | null {
  if (!raw || /SecurityException|Permission Denial|error/i.test(raw)) {
    return null;
  }
  const words: string[] = [];
  raw.split('\n').forEach((line) => {
    const lineMatch = line.match(/0x[0-9a-fA-F]+:\s+([0-9a-fA-F\s]+)/);
    if (!lineMatch) return;
    const hexPart = lineMatch[1].trim().split(/\s+/);
    hexPart.forEach((token) => {
      if (/^[0-9a-fA-F]{8}$/.test(token)) {
        words.push(token);
      }
    });
  });

  if (words.length < 3) return null;
  let decoded = '';
  for (let i = 2; i < words.length; i++) {
    const w = words[i];
    const low = parseInt(w.slice(4, 8), 16);
    const high = parseInt(w.slice(0, 4), 16);
    if (low >= 0x30 && low <= 0x39) decoded += String.fromCharCode(low);
    if (high >= 0x30 && high <= 0x39) decoded += String.fromCharCode(high);
  }
  const match = decoded.match(/\d{15}/);
  return match && verifyImeiLuhn(match[0]) ? match[0] : null;
}

export interface PackageInstallSourceInfo {
  packageId: string;
  installerPackage: string;
  installerLabel: string;
  sourceCategory: 'play_store' | 'getapps' | 'sideload' | 'other_store';
}

export interface DeviceUserProfile {
  userId: number;
  name: string;
  flagsHex: string;
  isDualAppProfile: boolean;
  packages: string[];
}

export interface DefaultRoleInfo {
  role:
    | 'android.app.role.BROWSER'
    | 'android.app.role.HOME'
    | 'android.app.role.DIALER'
    | 'android.app.role.SMS'
    | 'android.app.role.ASSISTANT';
  label: string;
  description: string;
  currentPackage: string | null;
}

export interface QuickDisplayDemoState {
  screenOffTimeoutMs: number | null;
  brightness: number | null;
  autoBrightness: boolean;
  autoRotate: boolean;
  demoModeEnabled: boolean;
}

const ALLOWED_ANDROID_ROLES = new Set<string>([
  'android.app.role.BROWSER',
  'android.app.role.HOME',
  'android.app.role.DIALER',
  'android.app.role.SMS',
  'android.app.role.ASSISTANT',
]);

export interface ForegroundActivityInfo {
  packageId: string | null;
  activityName: string | null;
  rawFocusLine: string;
  overlayMode: 'allow' | 'ignore' | 'deny' | 'default' | 'foreground' | null;
  timestamp: string;
}

export interface ThermalFpsSnapshot {
  estimatedFps: number | null;
  targetRefreshHz: number | null;
  jankFramesCount: number;
  batteryTempC: number | null;
  socTempC: number | null;
  cpuLittleMhz: number | null;
  cpuBigMhz: number | null;
  memTotalMb?: number | null;
  memAvailableMb?: number | null;
  memUsedMb?: number | null;
  memUsedPct?: number | null;
  thermalZones: Array<{ name: string; tempC: number }>;
  capturedAtMs?: number;
  timestamp: string;
}

export type DebloatTelemetryEventKind =
  | 'baseline'
  | 'debloat'
  | 'disable'
  | 'restore'
  | 'tweak'
  | 'sample';

export interface DebloatSessionTelemetryPoint {
  id: string;
  capturedAtMs: number;
  timestamp: string;
  memTotalMb: number | null;
  memUsedMb: number | null;
  memAvailableMb: number | null;
  memUsedPct: number | null;
  socTempC: number | null;
  batteryTempC: number | null;
  cpuBigMhz: number | null;
  eventKind?: DebloatTelemetryEventKind;
  eventLabel?: string;
  packagesAffected?: number;
}

export interface SurfaceFlingerFloatingSample {
  fps: number | null;
  onePercentLowFps: number | null;
  frameTimeMs: number | null;
  worstFrameTimeMs: number | null;
  jankFramesCount: number;
  sampleFrameCount: number;
  targetRefreshHz: number | null;
  activePackage: string | null;
  activeLayer: string | null;
  layerKind: 'SurfaceView (Game Engine)' | 'Window Surface' | 'Display VSync';
  batteryTempC: number | null;
  socTempC: number | null;
  cpuLittleMhz: number | null;
  cpuBigMhz: number | null;
  refreshOverlayOnPhone: boolean;
  capturedAtMs: number;
  timestamp: string;
}

export interface LargeSdcardFile {
  path: string;
  name: string;
  folderGroup: string;
  sizeBytes: number;
  modifiedEpoch: number | null;
}

export interface SpecialAccessEntry {
  kind: 'accessibility' | 'notification' | 'device_admin';
  component: string;
  packageId: string;
}

export interface LogcatEntry {
  id: string;
  timestamp: string;
  pid: string;
  tid: string;
  level: 'V' | 'D' | 'I' | 'W' | 'E' | 'F';
  tag: string;
  message: string;
  isCrash: boolean;
  raw: string;
}

export interface BatteryDrainAppItem {
  uid: string;
  packageId: string;
  mah: number;
  pctOfTotal: number | null;
}

export interface BatteryDiagnosticsData {
  level: number | null;
  temperatureC: number | null;
  voltageMv: number | null;
  currentMa: number | null;
  wattageW: number | null;
  chargeCounterMah: number | null;
  chargeFullMah: number | null;
  designCapacityMah: number;
  estimatedFullMah: number | null;
  healthPercent: number | null;
  cycleCount: number | null;
  technology: string;
  statusText: string;
  healthText: string;
  topDrainApps: BatteryDrainAppItem[];
  capacitySource?: 'kernel_sysfs' | 'batterystats_learned' | 'charge_counter';
  degradationMah?: number | null;
  degradationPct?: number | null;
  maxNegotiatedWattW?: number | null;
  chargeProtocol?: string;
  isFastCharging?: boolean;
}

export interface AppOpEntry {
  op: string;
  label: string;
  mode: 'allow' | 'ignore' | 'deny' | 'default' | 'foreground';
  rawLine: string;
}

const INSPECTED_APP_OPS: Array<{ op: string; label: string }> = [
  { op: 'POST_NOTIFICATION', label: 'Kirim Notifikasi' },
  { op: 'RUN_IN_BACKGROUND', label: 'Jalan di Latar Belakang' },
  { op: 'RUN_ANY_IN_BACKGROUND', label: 'Latar Belakang Bebas' },
  { op: 'WAKE_LOCK', label: 'Cegah HP Tidur (Wake Lock)' },
  { op: 'COARSE_LOCATION', label: 'Lokasi Perkiraan (Jaringan)' },
  { op: 'FINE_LOCATION', label: 'Lokasi Presisi (GPS)' },
  { op: 'CAMERA', label: 'Akses Kamera' },
  { op: 'RECORD_AUDIO', label: 'Rekam Mikrofon' },
  { op: 'READ_CONTACTS', label: 'Baca Kontak' },
  { op: 'READ_PHONE_STATE', label: 'Status Telepon & ID Perangkat' },
  { op: 'READ_CLIPBOARD', label: 'Baca Clipboard' },
  { op: 'SYSTEM_ALERT_WINDOW', label: 'Tampil di Atas Aplikasi Lain' },
  { op: 'REQUEST_INSTALL_PACKAGES', label: 'Pasang APK Eksternal' },
];

const ALLOWED_APP_OPS_SET = new Set(INSPECTED_APP_OPS.map((item) => item.op));

export interface ChargingTelemetrySample {
  level: number | null;
  batteryTempC: number | null;
  voltageMv: number | null;
  currentMa: number | null;
  wattageW: number | null;
  isCharging: boolean;
  statusText: string;
  chargeProtocol: string;
  usbTypeRaw: string;
  estimatedFullMah: number | null;
  designCapacityMah: number;
  healthPercent: number | null;
  cycleCount: number | null;
  maxNegotiatedWattW?: number | null;
  isFastCharging?: boolean;
  capturedAtMs: number;
  timestamp: string;
}

export interface SystemSettingsSnapshot {
  id: string;
  label: string;
  capturedAtMs: number;
  capturedAtLabel: string;
  physicalDensity: number | null;
  overrideDensity: number | null;
  physicalSize: string | null;
  overrideSize: string | null;
  windowAnimationScale: number | null;
  transitionAnimationScale: number | null;
  animatorDurationScale: number | null;
  userRefreshRate: number | null;
  minRefreshRate: number | null;
  peakRefreshRate: number | null;
  speedMode: number | null;
  privateDnsMode: 'off' | 'opportunistic' | 'hostname' | null;
  privateDnsSpecifier: string | null;
  wifiScanAlwaysEnabled: number | null;
  bleScanAlwaysEnabled: number | null;
  headsUpEnabled: number | null;
  screenBrightnessMode: number | null;
  cachedAppsFreezer: 'enabled' | 'disabled' | 'default' | null;
  miuiExtmEnable: number | null;
}

export function buildRestoreCommandsFromSnapshot(
  snap: SystemSettingsSnapshot
): string[] {
  const cmds: string[] = [];

  if (
    snap.overrideDensity !== null &&
    Number.isInteger(snap.overrideDensity) &&
    snap.overrideDensity >= 200 &&
    snap.overrideDensity <= 640
  ) {
    cmds.push(`wm density ${snap.overrideDensity}`);
  } else {
    cmds.push('wm density reset');
  }

  if (snap.overrideSize && /^\d{3,4}x\d{3,4}$/.test(snap.overrideSize.trim())) {
    cmds.push(`wm size ${snap.overrideSize.trim()}`);
  } else {
    cmds.push('wm size reset');
  }

  const safeScale = (val: number | null): number | null =>
    typeof val === 'number' && Number.isFinite(val) && val >= 0 && val <= 10
      ? Math.round(val * 100) / 100
      : null;

  const winAnim = safeScale(snap.windowAnimationScale);
  const transAnim = safeScale(snap.transitionAnimationScale);
  const animDur = safeScale(snap.animatorDurationScale);
  if (winAnim !== null) cmds.push(`settings put global window_animation_scale ${winAnim}`);
  if (transAnim !== null) cmds.push(`settings put global transition_animation_scale ${transAnim}`);
  if (animDur !== null) cmds.push(`settings put global animator_duration_scale ${animDur}`);

  const safeRr = (val: number | null): number | null =>
    typeof val === 'number' && Number.isFinite(val) && val >= 30 && val <= 144
      ? Math.round(val)
      : null;

  const userRr = safeRr(snap.userRefreshRate);
  const minRr = safeRr(snap.minRefreshRate);
  const peakRr = safeRr(snap.peakRefreshRate);
  if (userRr !== null) {
    cmds.push(`settings put system user_refresh_rate ${userRr}`);
  } else {
    cmds.push('settings delete system user_refresh_rate');
  }
  if (minRr !== null) {
    cmds.push(`settings put system min_refresh_rate ${minRr}`);
  } else {
    cmds.push('settings delete system min_refresh_rate');
  }
  if (peakRr !== null) {
    cmds.push(`settings put system peak_refresh_rate ${peakRr}`);
  } else {
    cmds.push('settings delete system peak_refresh_rate');
  }

  if (snap.speedMode === 0 || snap.speedMode === 1) {
    cmds.push(`settings put system speed_mode ${snap.speedMode}`);
  }

  if (snap.privateDnsMode === 'off' || snap.privateDnsMode === 'opportunistic') {
    cmds.push(`settings put global private_dns_mode ${snap.privateDnsMode}`);
  } else if (
    snap.privateDnsMode === 'hostname' &&
    snap.privateDnsSpecifier &&
    isValidDnsHostname(snap.privateDnsSpecifier)
  ) {
    cmds.push('settings put global private_dns_mode hostname');
    cmds.push(
      `settings put global private_dns_specifier ${snap.privateDnsSpecifier.trim()}`
    );
  }

  if (snap.wifiScanAlwaysEnabled === 0 || snap.wifiScanAlwaysEnabled === 1) {
    cmds.push(`settings put global wifi_scan_always_enabled ${snap.wifiScanAlwaysEnabled}`);
  }
  if (snap.bleScanAlwaysEnabled === 0 || snap.bleScanAlwaysEnabled === 1) {
    cmds.push(`settings put global ble_scan_always_enabled ${snap.bleScanAlwaysEnabled}`);
  }
  if (snap.headsUpEnabled === 0 || snap.headsUpEnabled === 1) {
    cmds.push(
      `settings put global heads_up_notifications_enabled ${snap.headsUpEnabled}`
    );
  }
  if (snap.screenBrightnessMode === 0 || snap.screenBrightnessMode === 1) {
    cmds.push(`settings put system screen_brightness_mode ${snap.screenBrightnessMode}`);
  }
  if (
    snap.cachedAppsFreezer === 'enabled' ||
    snap.cachedAppsFreezer === 'disabled' ||
    snap.cachedAppsFreezer === 'default'
  ) {
    cmds.push(`settings put global cached_apps_freezer ${snap.cachedAppsFreezer}`);
  } else {
    cmds.push('settings delete global cached_apps_freezer');
  }
  if (snap.miuiExtmEnable === 0 || snap.miuiExtmEnable === 1) {
    cmds.push(`settings put global persist.sys.miui.extm.enable ${snap.miuiExtmEnable}`);
  }

  // Always reset fixed performance mode & schedutil governor when rolling back
  cmds.push(
    'cmd power set-fixed-performance-mode-enabled false',
    'cmd notification set_dnd off',
    'for g in /sys/devices/system/cpu/cpufreq/policy*/scaling_governor; do echo schedutil > "$g" 2>/dev/null || true; done'
  );

  return cmds;
}

export interface SpywareRiskEntry {
  packageId: string;
  installerPackage: string | null;
  installerCategory: 'play_store' | 'oem_store' | 'sideloaded' | 'system_or_unknown';
  installerLabel: string;
  riskLevel: 'high' | 'medium' | 'low';
  riskScore: number;
  permissions: {
    overlay: boolean;
    accessibility: boolean;
    installPackages: boolean;
    camera: boolean;
    microphone: boolean;
    location: boolean;
    readSmsOrContacts: boolean;
  };
  activeRiskFlags: string[];
}

export interface SpywareAuditMethodMixin {
  scanInstalledAppPermissionsAudit(): Promise<SpywareRiskEntry[]>;
}

