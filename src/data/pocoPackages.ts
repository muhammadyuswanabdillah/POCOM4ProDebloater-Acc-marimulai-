import {
  ANDROID_BRAND_FILTERS,
  AndroidBrandId,
  UNIVERSAL_OEM_PACKAGES,
  UNIVERSAL_REFRESH_RATES,
} from './universalPackages';

export type { AndroidBrandId };
export {
  ANDROID_BRAND_FILTERS,
  UNIVERSAL_OEM_PACKAGES,
  UNIVERSAL_REFRESH_RATES,
};

export type DeviceModel = '4g' | '5g' | 'universal';

export type PackageCategory = 'ads' | 'miui' | 'google' | 'vendor' | 'critical';

export type SafetyLevel = 'safe' | 'caution' | 'critical';

export type PresetId =
  | 'ads-only'
  | 'recommended'
  | 'gaming-background'
  | 'gaming-fps-disable'
  | 'gaming'
  | 'gaming-extreme'
  | 'battery-max';

export interface PocoPackage {
  id: string;
  name: string;
  category: PackageCategory;
  safety: SafetyLevel;
  models: 'both' | '4g' | '5g' | 'universal';
  brand?: Exclude<AndroidBrandId, 'all'>;
  ramImpactMb: number;
  description: string;
  sideEffect?: string;
  presets: PresetId[];
}

export interface AdSettingStep {
  id: string;
  app: string;
  title: string;
  path: string;
  detail: string;
}

export interface PerformanceTweak {
  id: string;
  title: string;
  category: 'Iklan DNS' | 'Animasi & UI' | 'Baterai & RAM';
  impact: string;
  description: string;
  commands: string[];
  revertCommands: string[];
  models: 'both' | '4g' | '5g' | 'universal';
}

export const DEVICE_SPECS: Record<
  DeviceModel,
  {
    name: string;
    codename: string;
    soc: string;
    os: string;
    notes: string;
  }
> = {
  '4g': {
    name: 'POCO M4 Pro (4G)',
    codename: 'fleur / miel',
    soc: 'MediaTek Helio G96 · AMOLED 90Hz',
    os: 'MIUI 13 / 14 / HyperOS',
    notes: 'Memiliki fitur Radio FM & IR Blaster. Penghapusan iklan dan layanan MediaTek logger sangat terasa meringankan RAM 6GB/8GB.',
  },
  '5g': {
    name: 'POCO M4 Pro 5G',
    codename: 'evergreen',
    soc: 'MediaTek Dimensity 810 5G · IPS 90Hz',
    os: 'MIUI 12.5 / 13 / 14 / HyperOS',
    notes: 'Versi 5G dengan manajemen modem Dimensity. Mematikan layanan latar belakang & Digital Wellbeing membantu menjaga suhu dan daya tahan baterai.',
  },
  universal: {
    name: 'Semua HP Android (Universal)',
    codename: 'multi-oem (ADB standar)',
    soc: 'Snapdragon / MediaTek / Exynos / Tensor',
    os: 'One UI / ColorOS / Funtouch / XOS / HyperOS / AOSP',
    notes: 'Mode lintas merek untuk Samsung, OPPO, Realme, vivo, iQOO, Infinix, Tecno, Pixel, dan seluruh seri Xiaomi/Redmi/POCO lainnya via protokol ADB universal.',
  },
};

export const CATEGORY_LABELS: Record<PackageCategory, string> = {
  ads: 'Iklan & Pelacak',
  miui: 'Bloatware Xiaomi/POCO',
  google: 'Aplikasi Google Opsional',
  vendor: 'MediaTek & Sistem Tambahan',
  critical: 'Sistem Kritis (Jangan Hapus)',
};

export const SAFETY_LABELS: Record<SafetyLevel, string> = {
  safe: 'Aman Dihapus',
  caution: 'Hati-hati',
  critical: 'Kritis (Risiko Bootloop)',
};

export const POCO_PACKAGES: PocoPackage[] = [
  // === IKLAN & PELACAK (ADS & TELEMETRY) ===
  {
    id: 'com.miui.msa.global',
    name: 'MSA (MIUI System Ads)',
    category: 'ads',
    safety: 'safe',
    models: 'both',
    ramImpactMb: 48,
    description: 'Mesin utama penampil iklan di aplikasi bawaan POCO/Xiaomi seperti File Manager, Music, Cleaner, dan folder aplikasi.',
    presets: ['ads-only', 'recommended', 'gaming-background', 'gaming-fps-disable', 'gaming', 'gaming-extreme', 'battery-max'],
  },
  {
    id: 'com.miui.analytics',
    name: 'MIUI Analytics',
    category: 'ads',
    safety: 'safe',
    models: 'both',
    ramImpactMb: 36,
    description: 'Layanan pelacakan aktivitas pengguna di latar belakang untuk keperluan analitik dan penargetan iklan.',
    presets: ['ads-only', 'recommended', 'gaming-background', 'gaming-fps-disable', 'gaming', 'gaming-extreme', 'battery-max'],
  },
  {
    id: 'com.miui.daemon',
    name: 'MIUI Daemon',
    category: 'ads',
    safety: 'safe',
    models: 'both',
    ramImpactMb: 42,
    description: 'Proses sistem yang terus mengumpulkan data diagnostik dan mengirim log secara berkala, memakan RAM dan baterai.',
    presets: ['ads-only', 'recommended', 'gaming-background', 'gaming-fps-disable', 'gaming', 'gaming-extreme', 'battery-max'],
  },
  {
    id: 'com.miui.hybrid',
    name: 'Quick Apps Service Framework',
    category: 'ads',
    safety: 'safe',
    models: 'both',
    ramImpactMb: 34,
    description: 'Layanan aplikasi instan tanpa instalasi yang sering memicu pop-up iklan dari browser atau GetApps.',
    presets: ['ads-only', 'recommended', 'gaming-background', 'gaming-fps-disable', 'gaming', 'gaming-extreme', 'battery-max'],
  },
  {
    id: 'com.miui.hybrid.accessory',
    name: 'Quick Apps Accessory',
    category: 'ads',
    safety: 'safe',
    models: 'both',
    ramImpactMb: 18,
    description: 'Komponen pendukung untuk layanan Quick Apps.',
    presets: ['ads-only', 'recommended', 'gaming-background', 'gaming-fps-disable', 'gaming', 'gaming-extreme', 'battery-max'],
  },
  {
    id: 'com.xiaomi.mipicks',
    name: 'GetApps (Mi App Store)',
    category: 'ads',
    safety: 'safe',
    models: 'both',
    ramImpactMb: 55,
    description: 'Toko aplikasi bawaan Xiaomi yang sering menampilkan notifikasi promo dan memperbarui aplikasi secara diam-diam.',
    sideEffect: 'Gunakan Google Play Store untuk semua pembaruan aplikasi.',
    presets: ['ads-only', 'recommended', 'gaming-background', 'gaming-fps-disable', 'gaming', 'gaming-extreme', 'battery-max'],
  },
  {
    id: 'com.mi.globalminusscreen',
    name: 'App Vault (Layar -1)',
    category: 'ads',
    safety: 'safe',
    models: 'both',
    ramImpactMb: 52,
    description: 'Halaman paling kiri di layar utama POCO Launcher yang memuat berita, widget belanja, dan rekomendasi aplikasi.',
    sideEffect: 'Anda bisa mengaktifkan Google Discover atau menonaktifkan Layar -1 di setelan POCO Launcher.',
    presets: ['ads-only', 'recommended', 'gaming-background', 'gaming-fps-disable', 'gaming', 'gaming-extreme', 'battery-max'],
  },
  {
    id: 'com.miui.android.fashiongallery',
    name: 'Wallpaper Carousel (Glance)',
    category: 'ads',
    safety: 'safe',
    models: 'both',
    ramImpactMb: 40,
    description: 'Menampilkan berita bersponsor dan iklan artikel di layar kunci setiap kali layar dinyalakan.',
    presets: ['ads-only', 'recommended', 'gaming-background', 'gaming-fps-disable', 'gaming', 'gaming-extreme', 'battery-max'],
  },
  {
    id: 'com.mfashiongallery.emag',
    name: 'Wallpaper Carousel (Varian Global)',
    category: 'ads',
    safety: 'safe',
    models: 'both',
    ramImpactMb: 35,
    description: 'Paket varian lain dari layanan iklan layar kunci Wallpaper Carousel pada ROM Global/Indonesia.',
    presets: ['ads-only', 'recommended', 'gaming-background', 'gaming-fps-disable', 'gaming', 'gaming-extreme', 'battery-max'],
  },
  {
    id: 'com.xiaomi.glgm',
    name: 'Game Center (Xiaomi Games)',
    category: 'ads',
    safety: 'safe',
    models: 'both',
    ramImpactMb: 45,
    description: 'Portal game bawaan yang sering mengirim notifikasi iklan dan promosi game kasual.',
    presets: ['ads-only', 'recommended', 'gaming-background', 'gaming-fps-disable', 'gaming', 'gaming-extreme', 'battery-max'],
  },
  {
    id: 'com.miui.miservice',
    name: 'Services & Feedback',
    category: 'ads',
    safety: 'safe',
    models: 'both',
    ramImpactMb: 22,
    description: 'Aplikasi umpan balik dan pelaporan isu MIUI yang jarang digunakan pengguna harian.',
    presets: ['ads-only', 'recommended', 'gaming-background', 'gaming-fps-disable', 'gaming', 'gaming-extreme', 'battery-max'],
  },
  {
    id: 'com.miui.bugreport',
    name: 'MIUI Bug Report',
    category: 'ads',
    safety: 'safe',
    models: 'both',
    ramImpactMb: 20,
    description: 'Layanan pengirim log crash ke server Xiaomi.',
    presets: ['ads-only', 'recommended', 'gaming-background', 'gaming-fps-disable', 'gaming', 'gaming-extreme', 'battery-max'],
  },
  {
    id: 'com.miui.yellowpage',
    name: 'Yellow Pages',
    category: 'ads',
    safety: 'safe',
    models: 'both',
    ramImpactMb: 24,
    description: 'Direktori nomor layanan komersial yang terintegrasi dengan aplikasi telepon lama MIUI.',
    presets: ['ads-only', 'recommended', 'gaming-background', 'gaming-fps-disable', 'gaming', 'gaming-extreme', 'battery-max'],
  },
  {
    id: 'com.xiaomi.ab',
    name: 'Xiaomi A/B Telemetry',
    category: 'ads',
    safety: 'safe',
    models: 'both',
    ramImpactMb: 14,
    description: 'Layanan eksperimen dan pengumpulan metrik penggunaan fitur oleh Xiaomi.',
    presets: ['ads-only', 'recommended', 'gaming-background', 'gaming-fps-disable', 'gaming', 'gaming-extreme', 'battery-max'],
  },
  {
    id: 'com.miui.systemAdSolution',
    name: 'System Ad Solution',
    category: 'ads',
    safety: 'safe',
    models: 'both',
    ramImpactMb: 28,
    description: 'Komponen iklan sistem tambahan yang hadir pada beberapa build MIUI 13/14.',
    presets: ['ads-only', 'recommended', 'gaming-background', 'gaming-fps-disable', 'gaming', 'gaming-extreme', 'battery-max'],
  },
  {
    id: 'com.facebook.services',
    name: 'Facebook Services (Stub)',
    category: 'ads',
    safety: 'safe',
    models: 'both',
    ramImpactMb: 32,
    description: 'Layanan latar belakang Facebook bawaan pabrik yang tetap aktif meski aplikasi Facebook tidak terpasang.',
    presets: ['ads-only', 'recommended', 'gaming-background', 'gaming-fps-disable', 'gaming', 'gaming-extreme', 'battery-max'],
  },
  {
    id: 'com.facebook.system',
    name: 'Facebook App Installer',
    category: 'ads',
    safety: 'safe',
    models: 'both',
    ramImpactMb: 18,
    description: 'Layanan pembaru otomatis aplikasi keluarga Meta di latar belakang.',
    presets: ['ads-only', 'recommended', 'gaming-background', 'gaming-fps-disable', 'gaming', 'gaming-extreme', 'battery-max'],
  },
  {
    id: 'com.facebook.appmanager',
    name: 'Facebook App Manager',
    category: 'ads',
    safety: 'safe',
    models: 'both',
    ramImpactMb: 24,
    description: 'Manajer pembaruan latar belakang milik Facebook bawaan ROM.',
    presets: ['ads-only', 'recommended', 'gaming-background', 'gaming-fps-disable', 'gaming', 'gaming-extreme', 'battery-max'],
  },
  {
    id: 'com.xiaomi.joyose',
    name: 'Xiaomi Joyose',
    category: 'ads',
    safety: 'caution',
    models: 'both',
    ramImpactMb: 44,
    description: 'Layanan sinkronisasi & manajemen profil Game Turbo serta komponen promosi bawaan.',
    sideEffect: 'Menghapus Joyose dapat menghilangkan pembatasan termal ringan (throttling) di game, namun beberapa fitur overlay Game Turbo bisa ikut nonaktif.',
    presets: ['gaming-fps-disable', 'gaming', 'gaming-extreme'],
  },

  // === BLOATWARE XIAOMI / POCO ===
  {
    id: 'com.mi.globalbrowser',
    name: 'Mi Browser',
    category: 'miui',
    safety: 'safe',
    models: 'both',
    ramImpactMb: 68,
    description: 'Browser bawaan Xiaomi yang penuh tab berita dan notifikasi iklan. Ganti dengan Chrome, Brave, atau Firefox.',
    presets: ['recommended', 'gaming-fps-disable', 'gaming', 'gaming-extreme', 'battery-max'],
  },
  {
    id: 'com.miui.videoplayer',
    name: 'Mi Video',
    category: 'miui',
    safety: 'safe',
    models: 'both',
    ramImpactMb: 54,
    description: 'Pemutar video bawaan dengan tab streaming dan iklan pop-up. Disarankan ganti ke VLC atau MX Player.',
    presets: ['recommended', 'gaming-fps-disable', 'gaming', 'gaming-extreme', 'battery-max'],
  },
  {
    id: 'com.miui.player',
    name: 'Mi Music',
    category: 'miui',
    safety: 'safe',
    models: 'both',
    ramImpactMb: 46,
    description: 'Pemutar musik bawaan dengan banyak banner iklan. Gunakan Musicolet atau Poweramp sebagai pengganti ringan.',
    presets: ['recommended', 'gaming-fps-disable', 'gaming', 'gaming-extreme', 'battery-max'],
  },
  {
    id: 'com.miui.cleanmaster',
    name: 'Cleaner (Pembersih MIUI)',
    category: 'miui',
    safety: 'safe',
    models: 'both',
    ramImpactMb: 38,
    description: 'Pembersih file sampah yang sering menampilkan iklan setelah selesai memindai.',
    sideEffect: 'Tombol "Pembersih" di aplikasi Keamanan tidak akan berfungsi; gunakan Files by Google untuk membersihkan sampah.',
    presets: ['recommended', 'gaming-background', 'gaming-fps-disable', 'gaming', 'gaming-extreme', 'battery-max'],
  },
  {
    id: 'com.xiaomi.midrop',
    name: 'ShareMe (Mi Drop)',
    category: 'miui',
    safety: 'safe',
    models: 'both',
    ramImpactMb: 28,
    description: 'Aplikasi transfer file lokal Xiaomi. Aman dihapus jika Anda menggunakan Quick Share bawaan Android.',
    presets: ['recommended', 'gaming-fps-disable', 'gaming', 'gaming-extreme'],
  },
  {
    id: 'com.mi.health',
    name: 'Mi Fitness / Mi Health',
    category: 'miui',
    safety: 'safe',
    models: 'both',
    ramImpactMb: 34,
    description: 'Penghitung langkah dan kebugaran bawaan Xiaomi.',
    sideEffect: 'Jangan hapus jika Anda menghubungkan Mi Band / Redmi Watch ke aplikasi ini.',
    presets: ['recommended', 'gaming-fps-disable', 'gaming', 'gaming-extreme', 'battery-max'],
  },
  {
    id: 'com.miui.notes',
    name: 'Mi Notes (Catatan)',
    category: 'miui',
    safety: 'safe',
    models: 'both',
    ramImpactMb: 26,
    description: 'Aplikasi catatan bawaan. Aman dihapus jika Anda menyimpan catatan di Google Keep atau Notion.',
    presets: ['gaming', 'gaming-extreme'],
  },
  {
    id: 'com.miui.compass',
    name: 'Kompas',
    category: 'miui',
    safety: 'safe',
    models: 'both',
    ramImpactMb: 12,
    description: 'Aplikasi kompas standar bawaan MIUI.',
    presets: ['gaming', 'gaming-extreme'],
  },
  {
    id: 'com.miui.fm',
    name: 'Radio FM',
    category: 'miui',
    safety: 'safe',
    models: '4g',
    ramImpactMb: 16,
    description: 'Aplikasi Radio FM bawaan pada POCO M4 Pro 4G (butuh headset kabel sebagai antena).',
    presets: ['gaming', 'gaming-extreme'],
  },
  {
    id: 'com.miui.fmservice',
    name: 'Layanan Radio FM',
    category: 'miui',
    safety: 'safe',
    models: '4g',
    ramImpactMb: 12,
    description: 'Layanan latar belakang untuk Radio FM di POCO M4 Pro 4G.',
    presets: ['gaming', 'gaming-extreme'],
  },
  {
    id: 'com.xiaomi.payment',
    name: 'Mi Coin / Xiaomi Payment',
    category: 'miui',
    safety: 'safe',
    models: 'both',
    ramImpactMb: 22,
    description: 'Sistem pembayaran virtual Xiaomi untuk layanan tema/konten berbayar di region tertentu.',
    presets: ['recommended', 'gaming-background', 'gaming-fps-disable', 'gaming', 'gaming-extreme', 'battery-max'],
  },
  {
    id: 'com.mipay.wallet.in',
    name: 'Mi Pay (Varian Regional)',
    category: 'miui',
    safety: 'safe',
    models: 'both',
    ramImpactMb: 20,
    description: 'Dompet digital Xiaomi yang tidak aktif digunakan di Indonesia.',
    presets: ['recommended', 'gaming-background', 'gaming-fps-disable', 'gaming', 'gaming-extreme', 'battery-max'],
  },
  {
    id: 'com.miui.phrase',
    name: 'Frequent Phrases',
    category: 'miui',
    safety: 'safe',
    models: 'both',
    ramImpactMb: 12,
    description: 'Fitur frasa teks cepat yang jarang dipakai pada keyboard.',
    presets: ['recommended', 'gaming-background', 'gaming-fps-disable', 'gaming', 'gaming-extreme', 'battery-max'],
  },
  {
    id: 'com.miui.translation.kingsoft',
    name: 'Kingsoft Translation',
    category: 'miui',
    safety: 'safe',
    models: 'both',
    ramImpactMb: 15,
    description: 'Mesin terjemahan pihak ketiga bawaan Mi Browser dan Galeri.',
    presets: ['recommended', 'gaming-background', 'gaming-fps-disable', 'gaming', 'gaming-extreme', 'battery-max'],
  },
  {
    id: 'com.miui.translation.youdao',
    name: 'Youdao Translation',
    category: 'miui',
    safety: 'safe',
    models: 'both',
    ramImpactMb: 15,
    description: 'Layanan kamus/terjemahan Cina bawaan sistem MIUI.',
    presets: ['recommended', 'gaming-background', 'gaming-fps-disable', 'gaming', 'gaming-extreme', 'battery-max'],
  },
  {
    id: 'com.miui.translationservice',
    name: 'MIUI Translation Service',
    category: 'miui',
    safety: 'safe',
    models: 'both',
    ramImpactMb: 14,
    description: 'Layanan perantara terjemahan teks bawaan MIUI.',
    presets: ['recommended', 'gaming-background', 'gaming-fps-disable', 'gaming', 'gaming-extreme', 'battery-max'],
  },
  {
    id: 'com.miui.touchassistant',
    name: 'Quick Ball (Bola Pintas)',
    category: 'miui',
    safety: 'safe',
    models: 'both',
    ramImpactMb: 18,
    description: 'Tombol navigasi melayang di tepi layar.',
    sideEffect: 'Jangan hapus jika Anda terbiasa memakai fitur Bola Pintas MIUI.',
    presets: ['gaming', 'gaming-extreme'],
  },
  {
    id: 'com.miui.userguide',
    name: 'User Guide',
    category: 'miui',
    safety: 'safe',
    models: 'both',
    ramImpactMb: 10,
    description: 'Pintasan buku panduan pengguna bawaan.',
    presets: ['recommended', 'gaming-fps-disable', 'gaming', 'gaming-extreme', 'battery-max'],
  },
  {
    id: 'com.mi.globalTrendNews',
    name: 'Global Trend News',
    category: 'miui',
    safety: 'safe',
    models: 'both',
    ramImpactMb: 28,
    description: 'Layanan umpan berita harian yang muncul di browser dan App Vault.',
    presets: ['ads-only', 'recommended', 'gaming-background', 'gaming-fps-disable', 'gaming', 'gaming-extreme', 'battery-max'],
  },
  {
    id: 'com.xiaomi.scanner',
    name: 'Mi Scanner',
    category: 'miui',
    safety: 'safe',
    models: 'both',
    ramImpactMb: 22,
    description: 'Pemindai kode QR dan dokumen bawaan.',
    sideEffect: 'Pemindai QR di Control Center tidak berfungsi jika dihapus; gunakan kamera Google Lens.',
    presets: ['gaming-extreme'],
  },
  {
    id: 'com.miui.weather2',
    name: 'Cuaca MIUI (Weather)',
    category: 'miui',
    safety: 'safe',
    models: 'both',
    ramImpactMb: 28,
    description: 'Aplikasi dan widget cuaca bawaan yang melakukan sinkronisasi lokasi berkala.',
    sideEffect: 'Widget cuaca bawaan di homescreen akan hilang.',
    presets: ['gaming-fps-disable', 'gaming', 'gaming-extreme', 'battery-max'],
  },
  {
    id: 'com.amazon.appmanager',
    name: 'Amazon App Manager',
    category: 'miui',
    safety: 'safe',
    models: 'both',
    ramImpactMb: 16,
    description: 'Layanan partner Amazon bawaan pabrik.',
    presets: ['recommended', 'gaming-fps-disable', 'gaming', 'gaming-extreme', 'battery-max'],
  },
  {
    id: 'com.netflix.partner.activation',
    name: 'Netflix Partner Activation',
    category: 'miui',
    safety: 'safe',
    models: 'both',
    ramImpactMb: 12,
    description: 'Modul aktivasi bawaan untuk promosi pra-instal Netflix.',
    sideEffect: 'Aplikasi Netflix yang diunduh dari Play Store tetap berjalan normal tanpa paket ini.',
    presets: ['recommended', 'gaming-fps-disable', 'gaming', 'gaming-extreme', 'battery-max'],
  },
  {
    id: 'com.xiaomi.discover',
    name: 'System Apps Updater',
    category: 'miui',
    safety: 'caution',
    models: 'both',
    ramImpactMb: 26,
    description: 'Memperbarui aplikasi sistem Xiaomi (Kamera, Galeri, Launcher) melalui Setelan.',
    sideEffect: 'Jika dihapus, menu "Pembaru Aplikasi Sistem" di Pengaturan tidak bisa mengecek update aplikasi bawaan Xiaomi.',
    presets: ['gaming-extreme'],
  },
  {
    id: 'com.miui.miwallpaper',
    name: 'MIUI Wallpaper',
    category: 'miui',
    safety: 'caution',
    models: 'both',
    ramImpactMb: 30,
    description: 'Pengelola wallpaper statis dan dinamis bawaan MIUI.',
    sideEffect: 'Pada beberapa versi MIUI 14/HyperOS, menghapus paket ini membuat wallpaper layar kunci tidak bisa diganti.',
    presets: ['gaming-extreme'],
  },

  // === APLIKASI GOOGLE OPSIONAL ===
  {
    id: 'com.google.android.apps.wellbeing',
    name: 'Digital Wellbeing',
    category: 'google',
    safety: 'safe',
    models: 'both',
    ramImpactMb: 44,
    description: 'Mencatat statistik penggunaan aplikasi dan durasi layar secara terus-menerus di latar belakang.',
    sideEffect: 'Menu "Kesehatan Digital & Kontrol Orang Tua" di Pengaturan akan kosong/tidak aktif.',
    presets: ['recommended', 'gaming-fps-disable', 'gaming', 'gaming-extreme', 'battery-max'],
  },
  {
    id: 'com.google.android.apps.tachyon',
    name: 'Google Meet (Duo)',
    category: 'google',
    safety: 'safe',
    models: 'both',
    ramImpactMb: 42,
    description: 'Aplikasi panggilan video bawaan Google.',
    presets: ['recommended', 'gaming-fps-disable', 'gaming', 'gaming-extreme'],
  },
  {
    id: 'com.google.android.videos',
    name: 'Google TV',
    category: 'google',
    safety: 'safe',
    models: 'both',
    ramImpactMb: 34,
    description: 'Aplikasi sewa/nonton film Google Play Movies & TV.',
    presets: ['recommended', 'gaming-fps-disable', 'gaming', 'gaming-extreme'],
  },
  {
    id: 'com.google.android.apps.youtube.music',
    name: 'YouTube Music',
    category: 'google',
    safety: 'safe',
    models: 'both',
    ramImpactMb: 48,
    description: 'Aplikasi streaming musik bawaan Google.',
    sideEffect: 'Lewati paket ini jika Anda pelanggan aktif YouTube Music.',
    presets: ['gaming', 'gaming-extreme'],
  },
  {
    id: 'com.google.android.apps.magazines',
    name: 'Google News',
    category: 'google',
    safety: 'safe',
    models: 'both',
    ramImpactMb: 32,
    description: 'Agregasi berita Google bawaan.',
    presets: ['recommended', 'gaming-fps-disable', 'gaming', 'gaming-extreme', 'battery-max'],
  },
  {
    id: 'com.google.android.apps.podcasts',
    name: 'Google Podcasts',
    category: 'google',
    safety: 'safe',
    models: 'both',
    ramImpactMb: 24,
    description: 'Aplikasi podcast Google yang sudah dihentikan layanannya.',
    presets: ['recommended', 'gaming-fps-disable', 'gaming', 'gaming-extreme', 'battery-max'],
  },
  {
    id: 'com.google.android.apps.subscriptions.red',
    name: 'Google One',
    category: 'google',
    safety: 'safe',
    models: 'both',
    ramImpactMb: 24,
    description: 'Aplikasi manajemen langganan penyimpanan Google Cloud.',
    presets: ['gaming-fps-disable', 'gaming', 'gaming-extreme'],
  },
  {
    id: 'com.google.android.projection.gearhead',
    name: 'Android Auto',
    category: 'google',
    safety: 'safe',
    models: 'both',
    ramImpactMb: 46,
    description: 'Layanan integrasi HP ke layar head unit mobil.',
    sideEffect: 'Jangan hapus jika Anda menggunakan Android Auto di mobil.',
    presets: ['gaming-fps-disable', 'gaming', 'gaming-extreme'],
  },
  {
    id: 'com.google.android.feedback',
    name: 'Market Feedback Agent',
    category: 'google',
    safety: 'safe',
    models: 'both',
    ramImpactMb: 14,
    description: 'Mengirim laporan crash aplikasi ke Google Play.',
    presets: ['recommended', 'gaming-fps-disable', 'gaming', 'gaming-extreme', 'battery-max'],
  },
  {
    id: 'com.google.android.printservice.recommendation',
    name: 'Print Service Recommendation',
    category: 'google',
    safety: 'safe',
    models: 'both',
    ramImpactMb: 12,
    description: 'Mencari plugin printer nirkabel secara otomatis.',
    presets: ['gaming-fps-disable', 'gaming', 'gaming-extreme', 'battery-max'],
  },
  {
    id: 'com.android.bips',
    name: 'Built-in Print Service',
    category: 'google',
    safety: 'safe',
    models: 'both',
    ramImpactMb: 14,
    description: 'Layanan cetak dokumen Wi-Fi bawaan Android.',
    sideEffect: 'Jangan hapus jika sering mencetak dokumen langsung dari HP ke printer Wi-Fi.',
    presets: ['gaming', 'gaming-extreme'],
  },
  {
    id: 'com.google.mainline.telemetry',
    name: 'Google Mainline Telemetry',
    category: 'google',
    safety: 'safe',
    models: 'both',
    ramImpactMb: 16,
    description: 'Telemetri pembaruan komponen sistem Google Project Mainline.',
    presets: ['recommended', 'gaming-fps-disable', 'gaming', 'gaming-extreme', 'battery-max'],
  },

  // === MEDIATEK & SISTEM TAMBAHAN ===
  {
    id: 'com.mediatek.gnssdebugreport',
    name: 'MediaTek GNSS Debug Report',
    category: 'vendor',
    safety: 'safe',
    models: 'both',
    ramImpactMb: 16,
    description: 'Alat pencatat debug GPS khusus chipset MediaTek (Helio G96 & Dimensity 810).',
    presets: ['recommended', 'gaming-background', 'gaming-fps-disable', 'gaming', 'gaming-extreme', 'battery-max'],
  },
  {
    id: 'com.debug.loggerui',
    name: 'MTK Debug Logger UI',
    category: 'vendor',
    safety: 'safe',
    models: 'both',
    ramImpactMb: 20,
    description: 'Utilitas logging teknisi MediaTek yang tidak diperlukan pengguna umum.',
    presets: ['recommended', 'gaming-background', 'gaming-fps-disable', 'gaming', 'gaming-extreme', 'battery-max'],
  },
  {
    id: 'com.bsp.catchlog',
    name: 'Xiaomi CatchLog',
    category: 'vendor',
    safety: 'safe',
    models: 'both',
    ramImpactMb: 18,
    description: 'Penangkap log kernel & hardware di latar belakang.',
    presets: ['recommended', 'gaming-background', 'gaming-fps-disable', 'gaming', 'gaming-extreme', 'battery-max'],
  },
  {
    id: 'com.tencent.soter.soterserver',
    name: 'Tencent Soter Server',
    category: 'vendor',
    safety: 'safe',
    models: 'both',
    ramImpactMb: 22,
    description: 'Layanan autentikasi sidik jari khusus WeChat Pay / Alipay di Tiongkok.',
    presets: ['recommended', 'gaming-background', 'gaming-fps-disable', 'gaming', 'gaming-extreme', 'battery-max'],
  },
  {
    id: 'com.miui.wmsvc',
    name: 'MIUI WMService',
    category: 'vendor',
    safety: 'safe',
    models: 'both',
    ramImpactMb: 12,
    description: 'Layanan verifikasi aktivasi latar belakang Xiaomi.',
    presets: ['gaming-background', 'gaming-fps-disable', 'gaming', 'gaming-extreme', 'battery-max'],
  },
  {
    id: 'com.xiaomi.simactivate.service',
    name: 'Xiaomi SIM Activate Service',
    category: 'vendor',
    safety: 'caution',
    models: 'both',
    ramImpactMb: 20,
    description: 'Mengaktifkan kartu SIM untuk sinkronisasi SMS dan Riwayat Panggilan ke Mi Cloud.',
    sideEffect: 'Jika Anda tidak memakai sinkronisasi SMS Mi Cloud, menghapus ini justru menghentikan pesan pop-up "Aktifkan Kartu SIM" yang mengganggu.',
    presets: ['gaming-extreme'],
  },
  {
    id: 'com.xiaomi.xmsf',
    name: 'Xiaomi Service Framework',
    category: 'vendor',
    safety: 'caution',
    models: 'both',
    ramImpactMb: 38,
    description: 'Layanan push notification & otentikasi untuk Mi Account dan Mi Cloud.',
    sideEffect: 'Jangan hapus jika Anda memakai Akun Mi, Mi Cloud, atau Find Device aktif.',
    presets: [],
  },

  // === SISTEM KRITIS (ZONA MERAH - JANGAN HAPUS) ===
  {
    id: 'com.miui.securitycenter',
    name: 'MIUI Security Center',
    category: 'critical',
    safety: 'critical',
    models: 'both',
    ramImpactMb: 0,
    description: 'Pusat Keamanan inti MIUI/HyperOS yang mengatur izin aplikasi, baterai, dan Game Turbo.',
    sideEffect: 'DILARANG DIHAPUS. Menghapus paket ini menyebabkan bootloop permanen sampai Reset Pabrik.',
    presets: [],
  },
  {
    id: 'com.xiaomi.finddevice',
    name: 'Find Device (Cari Perangkat Xiaomi)',
    category: 'critical',
    safety: 'critical',
    models: 'both',
    ramImpactMb: 0,
    description: 'Modul keamanan anti-maling tingkat sistem Xiaomi.',
    sideEffect: 'DILARANG DIHAPUS. Menghapus paket ini menyebabkan error "Find Device closed unexpectedly" dan bootloop.',
    presets: [],
  },
  {
    id: 'com.mi.android.globallauncher',
    name: 'POCO Launcher',
    category: 'critical',
    safety: 'critical',
    models: 'both',
    ramImpactMb: 0,
    description: 'Layar utama (Home Screen) dan pengelola Recent Apps bawaan POCO M4 Pro.',
    sideEffect: 'JANGAN HAPUS kecuali Anda sudah memasang & menetapkan launcher lain (misal Lawnchair/Nova) sebagai default. Recent Apps gestur bisa rusak.',
    presets: [],
  },
  {
    id: 'com.miui.powerkeeper',
    name: 'Battery & Performance (Powerkeeper)',
    category: 'critical',
    safety: 'critical',
    models: 'both',
    ramImpactMb: 0,
    description: 'Mengelola efisiensi baterai MediaTek Helio G96 / Dimensity 810 dan refresh rate 90Hz.',
    sideEffect: 'Berisiko tinggi merusak manajemen baterai, refresh rate layar, atau menyebabkan bootloop pada HyperOS/MIUI 14.',
    presets: [],
  },
  {
    id: 'com.android.updater',
    name: 'MIUI / HyperOS Updater',
    category: 'critical',
    safety: 'critical',
    models: 'both',
    ramImpactMb: 0,
    description: 'Aplikasi pembaruan OTA resmi sistem POCO M4 Pro.',
    sideEffect: 'Jika dihapus, ponsel tidak akan menerima pembaruan keamanan maupun sistem.',
    presets: [],
  },
];

export const AD_SETTINGS_CHECKLIST: AdSettingStep[] = [
  {
    id: 'msa-revoke',
    app: 'Sistem Utama (MSA)',
    title: 'Cabut Otorisasi MSA & System Daemon',
    path: 'Setelan → Sandi & keamanan → Otorisasi & pencabutan',
    detail: 'Matikan sakelar "msa" dan "System Daemon". Tunggu 10 detik lalu ketuk "Cabut". Jika gagal pertama kali, ulangi sekali lagi.',
  },
  {
    id: 'personalized-ads',
    app: 'Privasi Sistem',
    title: 'Matikan Layanan Iklan yang Dipersonalisasi',
    path: 'Setelan → Sandi & keamanan → Privasi → Layanan iklan',
    detail: 'Nonaktifkan "Rekomendasi iklan yang dipersonalisasi".',
  },
  {
    id: 'security-app',
    app: 'Aplikasi Keamanan (Security)',
    title: 'Matikan Rekomendasi di Security & Cleaner',
    path: 'Buka aplikasi Keamanan → Ikon Roda Gigi (Setelan) → Terima rekomendasi',
    detail: 'Matikan "Terima rekomendasi". Masuk juga ke menu "Pembersih" → Setelan → Matikan "Terima rekomendasi".',
  },
  {
    id: 'file-manager',
    app: 'File Manager (Pengelola File)',
    title: 'Matikan Rekomendasi File Manager',
    path: 'Buka File Manager → Menu 3 Garis → Setelan → Tentang',
    detail: 'Matikan opsi "Rekomendasi" agar tidak ada iklan saat membuka folder atau file baru.',
  },
  {
    id: 'downloads-app',
    app: 'Unduhan (Downloads)',
    title: 'Matikan Konten yang Disarankan',
    path: 'Buka aplikasi Unduhan → Titik 3 di kanan atas → Setelan',
    detail: 'Matikan "Tampilkan konten yang disarankan".',
  },
  {
    id: 'themes-app',
    app: 'Tema (Themes)',
    title: 'Matikan Iklan & Personalisasi Tema',
    path: 'Buka Tema → Profil Saya → Setelan (Ikon Roda Gigi)',
    detail: 'Matikan "Tampilkan iklan" dan "Rekomendasi yang dipersonalisasi".',
  },
  {
    id: 'poco-launcher',
    app: 'POCO Launcher',
    title: 'Matikan Layar -1 (App Vault) & Saran Aplikasi',
    path: 'Tekan tahan layar kosong → Setelan → Lainnya',
    detail: 'Ubah "Layar -1" menjadi "Tidak Ada", dan matikan "Tampilkan saran" di laci aplikasi.',
  },
  {
    id: 'private-dns',
    app: 'DNS Pribadi (Blokir Iklan In-App)',
    title: 'Aktifkan AdGuard Private DNS',
    path: 'Setelan → Koneksi & berbagi → DNS Pribadi → Nama host penyedia DNS pribadi',
    detail: 'Ketik: dns.adguard-dns.com lalu Simpan. Ini memblokir banner iklan di hampir semua game dan aplikasi gratis tanpa aplikasi tambahan.',
  },
];

export const PERFORMANCE_TWEAKS: PerformanceTweak[] = [
  {
    id: 'adguard-dns',
    title: 'Aktifkan DNS Pemblokir Iklan Sistem (AdGuard DNS)',
    category: 'Iklan DNS',
    impact: 'Blokir iklan in-app & pelacak tanpa VPN',
    description: 'Mengatur DNS Pribadi Android langsung ke dns.adguard-dns.com melalui ADB sehingga banner iklan di aplikasi dan game terblokir otomatis.',
    commands: [
      'settings put global private_dns_mode hostname',
      'settings put global private_dns_specifier dns.adguard-dns.com',
    ],
    revertCommands: [
      'settings put global private_dns_mode off',
    ],
    models: 'both',
  },
  {
    id: 'anim-scale-05',
    title: 'Percepat Skala Animasi ke 0.5x',
    category: 'Animasi & UI',
    impact: 'Navigasi 2x lebih responsif di layar 90Hz',
    description: 'Mempersingkat durasi animasi buka-tutup jendela dan transisi aplikasi agar POCO M4 Pro terasa jauh lebih gesit tanpa menghilangkan kehalusan visual.',
    commands: [
      'settings put global window_animation_scale 0.5',
      'settings put global transition_animation_scale 0.5',
      'settings put global animator_duration_scale 0.5',
    ],
    revertCommands: [
      'settings put global window_animation_scale 1.0',
      'settings put global transition_animation_scale 1.0',
      'settings put global animator_duration_scale 1.0',
    ],
    models: 'both',
  },
  {
    id: 'disable-ram-extension',
    title: 'Matikan Ekstensi RAM Virtual (Memory Extension)',
    category: 'Baterai & RAM',
    impact: 'Kurangi keausan UFS 2.2 & hilangkan micro-stutter',
    description: 'Swap RAM ke penyimpanan internal UFS 2.2 sering memperlambat Helio G96/Dimensity 810 saat multitasking. Lebih baik memakai RAM fisik murni 6GB/8GB.',
    commands: [
      'settings put global persist.sys.miui.extm.enable 0',
    ],
    revertCommands: [
      'settings put global persist.sys.miui.extm.enable 1',
    ],
    models: 'both',
  },
  {
    id: 'disable-usage-stats',
    title: 'Hentikan Pengumpulan Data MIUI Upload & Diagnostik',
    category: 'Baterai & RAM',
    impact: 'Kurangi wake-lock & konsumsi data latar belakang',
    description: 'Menonaktifkan flag pengiriman laporan penggunaan sistem pada MIUI/HyperOS.',
    commands: [
      'settings put secure upload_log_pref 0',
      'settings put global send_action_app_error 0',
    ],
    revertCommands: [
      'settings put secure upload_log_pref 1',
      'settings put global send_action_app_error 1',
    ],
    models: 'both',
  },
  {
    id: 'trim-caches',
    title: 'Bersihkan Cache Aplikasi Menumpuk (Trim Cache)',
    category: 'Baterai & RAM',
    impact: 'Legakan penyimpanan internal seketika',
    description: 'Meminta sistem Android membersihkan file cache sementara yang aman dihapus hingga batas 999 GB tanpa menghapus data login aplikasi.',
    commands: [
      'pm trim-caches 999G',
    ],
    revertCommands: [],
    models: 'both',
  },
  {
    id: 'lock-90hz',
    title: 'Kunci Refresh Rate 90Hz Konsisten',
    category: 'Animasi & UI',
    impact: 'Gulir layar tetap 90Hz di lebih banyak aplikasi',
    description: 'Memaksa sistem mempertahankan refresh rate 90Hz pada layar AMOLED/IPS POCO M4 Pro alih-alih turun ke 60Hz saat berpindah aplikasi.',
    commands: [
      'settings put system user_refresh_rate 90',
      'settings put system min_refresh_rate 90',
      'settings put system peak_refresh_rate 90',
    ],
    revertCommands: [
      'settings delete system min_refresh_rate',
      'settings delete system peak_refresh_rate',
      'settings put system user_refresh_rate 90',
    ],
    models: 'both',
  },
  {
    id: 'ufs-fstrim',
    title: 'Optimalkan Memori UFS 2.2 (Trim Storage)',
    category: 'Baterai & RAM',
    impact: 'Pulihkan kecepatan baca-tulis penyimpanan internal',
    description: 'Menjalankan sm fstrim pada partisi penyimpanan agar blok kosong UFS 2.2 dibersihkan setelah banyak menghapus bloatware atau file besar.',
    commands: ['sm fstrim'],
    revertCommands: [],
    models: 'both',
  },
  {
    id: 'art-bg-dexopt',
    title: 'Kompilasi Ulang Aplikasi (ART Optimizer)',
    category: 'Animasi & UI',
    impact: 'Buka aplikasi lebih cepat setelah update MIUI/HyperOS',
    description: 'Memicu pengoptimalan bytecode ART Android (bg-dexopt-job) untuk seluruh aplikasi terpasang tanpa menghapus data.',
    commands: ['cmd package bg-dexopt-job'],
    revertCommands: [],
    models: 'both',
  },
  {
    id: 'disable-bg-scan',
    title: 'Matikan Pemindaian Wi-Fi & Bluetooth Latar Belakang',
    category: 'Baterai & RAM',
    impact: 'Hemat baterai saat Wi-Fi/Bluetooth sedang mati',
    description: 'Mencegah aplikasi diam-diam memindai sinyal Wi-Fi dan Bluetooth di latar belakang meski sakelar cepat sudah Anda matikan.',
    commands: [
      'settings put global wifi_scan_always_enabled 0',
      'settings put global ble_scan_always_enabled 0',
    ],
    revertCommands: [
      'settings put global wifi_scan_always_enabled 1',
      'settings put global ble_scan_always_enabled 1',
    ],
    models: 'both',
  },
  {
    id: 'stay-awake-usb',
    title: 'Layar Tetap Menyala Saat Terhubung USB/Charger',
    category: 'Animasi & UI',
    impact: 'Praktis saat debloat atau transfer file ukuran besar',
    description: 'Menjaga layar POCO M4 Pro tidak terkunci otomatis selama kabel USB atau charger terpasang.',
    commands: ['settings put global stay_on_while_plugged_in 3'],
    revertCommands: ['settings put global stay_on_while_plugged_in 0'],
    models: 'both',
  },
];

export interface DnsProviderOption {
  id: string;
  name: string;
  hostname: string;
  summary: string;
}

export const DNS_PROVIDERS: DnsProviderOption[] = [
  {
    id: 'adguard',
    name: 'AdGuard DNS (Rekomendasi Iklan)',
    hostname: 'dns.adguard-dns.com',
    summary: 'Memblokir banner iklan di aplikasi/game gratis serta pelacak analitik.',
  },
  {
    id: 'cloudflare-sec',
    name: 'Cloudflare Security (Malware Block)',
    hostname: 'security.cloudflare-dns.com',
    summary: 'DNS super cepat yang memblokir situs phishing dan malware.',
  },
  {
    id: 'quad9',
    name: 'Quad9 Security',
    hostname: 'dns.quad9.net',
    summary: 'Fokus privasi tinggi tanpa pencatatan log dan blokir domain berbahaya.',
  },
  {
    id: 'adguard-family',
    name: 'AdGuard Family Protection',
    hostname: 'family.adguard-dns.com',
    summary: 'Blokir iklan sekaligus menyaring konten dewasa dan pencarian aman.',
  },
];

export interface DpiPreset {
  dpi: number;
  label: string;
  note: string;
}

export const DPI_PRESETS: DpiPreset[] = [
  { dpi: 360, label: '360 DPI (Padat Ekstra)', note: 'Tampilan lebih kecil, ruang kerja maksimal' },
  { dpi: 392, label: '392 DPI (Ringkas Nyaman)', note: 'Populer di pengguna POCO, teks tetap jelas' },
  { dpi: 440, label: '440 DPI (Bawaan Pabrik)', note: 'Ukuran standar bawaan POCO M4 Pro' },
  { dpi: 480, label: '480 DPI (Lebih Besar)', note: 'Teks dan ikon lebih besar, mudah dibaca' },
];

export interface PermissionRule {
  id: string;
  label: string;
  description: string;
  revokeCmds: (pkg: string) => string[];
  restoreCmds: (pkg: string) => string[];
}

export const PERMISSION_RULES: PermissionRule[] = [
  {
    id: 'notifications',
    label: 'Blokir Notifikasi Promo / Gangguan',
    description: 'Mencegah aplikasi mengirim notifikasi iklan atau pengingat latar belakang.',
    revokeCmds: (pkg) => [`cmd appops set ${pkg} POST_NOTIFICATION ignore`],
    restoreCmds: (pkg) => [`cmd appops set ${pkg} POST_NOTIFICATION allow`],
  },
  {
    id: 'location',
    label: 'Cabut Akses Lokasi & Lokasi Latar Belakang',
    description: 'Menutup pelacakan GPS di latar belakang untuk menghemat baterai dan privasi.',
    revokeCmds: (pkg) => [
      `cmd appops set ${pkg} COARSE_LOCATION ignore`,
      `cmd appops set ${pkg} FINE_LOCATION ignore`,
      `pm revoke ${pkg} android.permission.ACCESS_BACKGROUND_LOCATION 2>/dev/null || true`,
    ],
    restoreCmds: (pkg) => [
      `cmd appops set ${pkg} COARSE_LOCATION allow`,
      `cmd appops set ${pkg} FINE_LOCATION allow`,
    ],
  },
  {
    id: 'camera-mic',
    label: 'Blokir Akses Kamera & Mikrofon',
    description: 'Mencegah aplikasi yang tidak membutuhkannya mengakses kamera atau mikrofon.',
    revokeCmds: (pkg) => [
      `cmd appops set ${pkg} CAMERA ignore`,
      `cmd appops set ${pkg} RECORD_AUDIO ignore`,
    ],
    restoreCmds: (pkg) => [
      `cmd appops set ${pkg} CAMERA allow`,
      `cmd appops set ${pkg} RECORD_AUDIO allow`,
    ],
  },
  {
    id: 'contacts-phone',
    label: 'Blokir Baca Kontak & Status Telepon',
    description: 'Mencegah aplikasi membaca daftar kontak atau ID perangkat/IMEI status.',
    revokeCmds: (pkg) => [
      `cmd appops set ${pkg} READ_CONTACTS ignore`,
      `cmd appops set ${pkg} READ_PHONE_STATE ignore`,
    ],
    restoreCmds: (pkg) => [
      `cmd appops set ${pkg} READ_CONTACTS allow`,
      `cmd appops set ${pkg} READ_PHONE_STATE allow`,
    ],
  },
  {
    id: 'background-wakelock',
    label: 'Blokir Jalan Latar Belakang & Wake Lock',
    description: 'Mencegah aplikasi diam-diam membangunkan CPU dan menyedot baterai saat layar mati.',
    revokeCmds: (pkg) => [
      `cmd appops set ${pkg} RUN_IN_BACKGROUND ignore`,
      `cmd appops set ${pkg} RUN_ANY_IN_BACKGROUND ignore`,
      `cmd appops set ${pkg} WAKE_LOCK ignore`,
    ],
    restoreCmds: (pkg) => [
      `cmd appops set ${pkg} RUN_IN_BACKGROUND allow`,
      `cmd appops set ${pkg} RUN_ANY_IN_BACKGROUND allow`,
      `cmd appops set ${pkg} WAKE_LOCK allow`,
    ],
  },
  {
    id: 'clipboard-activity',
    label: 'Blokir Pembacaan Clipboard & Sensor Aktivitas',
    description: 'Mencegah aplikasi mengintip teks yang Anda salin (OTP/password) serta pelacakan gerak.',
    revokeCmds: (pkg) => [
      `cmd appops set ${pkg} READ_CLIPBOARD ignore`,
      `cmd appops set ${pkg} ACTIVITY_RECOGNITION ignore`,
    ],
    restoreCmds: (pkg) => [
      `cmd appops set ${pkg} READ_CLIPBOARD allow`,
      `cmd appops set ${pkg} ACTIVITY_RECOGNITION allow`,
    ],
  },
  {
    id: 'overlay-install',
    label: 'Blokir Pop-up Mengambang & Pasang APK Diam-Diam',
    description: 'Menghalangi iklan overlay di atas layar serta instalasi aplikasi eksternal tanpa izin.',
    revokeCmds: (pkg) => [
      `cmd appops set ${pkg} SYSTEM_ALERT_WINDOW ignore`,
      `cmd appops set ${pkg} REQUEST_INSTALL_PACKAGES ignore`,
    ],
    restoreCmds: (pkg) => [
      `cmd appops set ${pkg} SYSTEM_ALERT_WINDOW allow`,
      `cmd appops set ${pkg} REQUEST_INSTALL_PACKAGES allow`,
    ],
  },
];

export interface OneClickScenario {
  id:
    | 'poco-max-gaming-pro'
    | 'gaming-extreme-governor-script'
    | 'extreme-gaming-optimization'
    | 'thermal-throttle-guard'
    | 'gaming-tournament'
    | 'extreme-battery'
    | 'aggressive-battery-location-sync'
    | 'daily-balanced'
    | 'factory-rollback';
  title: string;
  badge: string;
  summary: string;
  impact: string;
  tone: 'amber' | 'emerald' | 'sky' | 'danger';
  highlights: string[];
  commands: string[];
}

export interface PopularPocoGame {
  id: string;
  name: string;
  genre: string;
}

export const POPULAR_POCO_GAMES: PopularPocoGame[] = [
  { id: 'com.mobile.legends', name: 'Mobile Legends: Bang Bang', genre: 'MOBA' },
  { id: 'com.tencent.ig', name: 'PUBG Mobile', genre: 'Battle Royale' },
  { id: 'com.dts.freefireth', name: 'Free Fire', genre: 'Battle Royale' },
  { id: 'com.garena.game.codm', name: 'Call of Duty Mobile', genre: 'FPS' },
  { id: 'com.miHoYo.GenshinImpact', name: 'Genshin Impact', genre: 'Open-World RPG' },
  { id: 'com.HoYoverse.hkrpgoversea', name: 'Honkai: Star Rail', genre: 'Turn-Based RPG' },
  { id: 'com.levelinfinite.sgameGlobal', name: 'Honor of Kings', genre: 'MOBA' },
  { id: 'jp.konami.pesam', name: 'eFootball', genre: 'Sports' },
];

export interface GamingOptimizationProfile {
  id:
    | 'esport-90hz-ping'
    | 'heavy-rpg-gpu'
    | 'stream-record-fhd'
    | 'extreme-governor-overdrive'
    | 'gaming-reset-daily';
  title: string;
  badge: string;
  recommendedFor: string;
  summary: string;
  tone: 'amber' | 'sky' | 'emerald' | 'danger';
  defaults: {
    lock90Hz: boolean;
    perfCpuMode: boolean;
    focusAntiLag: boolean;
    ramAndUfsBoost: boolean;
    use720pGpuBoost: boolean;
    gameModeApi: boolean;
    extremeBgAndGovernorLock: boolean;
  };
  highlights: string[];
}

export const GAMING_OPTIMIZATION_PROFILES: GamingOptimizationProfile[] = [
  {
    id: 'esport-90hz-ping',
    title: 'Kompetitif MOBA / FPS (90Hz & Ping Stabil)',
    badge: 'Rekomendasi Rank · Helio G96 / D810',
    recommendedFor: 'Mobile Legends, PUBG Mobile, CODM, Free Fire, Honor of Kings',
    summary:
      'Mengunci layar 90Hz konsisten, mematikan pemindaian Wi-Fi/BLE pemicu ping spike, memaksimalkan governor & Speed Mode, menonaktifkan heads-up notifikasi, serta membersihkan RAM latar belakang.',
    tone: 'amber',
    defaults: {
      lock90Hz: true,
      perfCpuMode: true,
      focusAntiLag: true,
      ramAndUfsBoost: true,
      use720pGpuBoost: false,
      gameModeApi: true,
      extremeBgAndGovernorLock: false,
    },
    highlights: [
      '90Hz konsisten + Animasi 0.5x + Wi-Fi/BLE Scan OFF',
      'Fixed Performance + MIUI Speed Mode + Matikan RAM Swap UFS',
      'Mode DND Prioritas + Heads-Up Off + Game Mode Performance',
    ],
  },
  {
    id: 'heavy-rpg-gpu',
    title: 'Game Berat / Open-World (GPU Mali 720p Booster)',
    badge: 'Maksimal GPU · Anti-Stutter',
    recommendedFor: 'Genshin Impact, Honkai: Star Rail, Wuthering Waves, CarX Street',
    summary:
      'Menurunkan beban GPU Mali-G57 MC2 dengan resolusi 720×1600, memangkas UFS swap Memory Extension penyebab patah-patah, menjalankan sm fstrim, serta mengaktifkan Fixed Performance + App Freezer.',
    tone: 'sky',
    defaults: {
      lock90Hz: true,
      perfCpuMode: true,
      focusAntiLag: true,
      ramAndUfsBoost: true,
      use720pGpuBoost: true,
      gameModeApi: true,
      extremeBgAndGovernorLock: false,
    },
    highlights: [
      'Resolusi 720×1600 (beban piksel GPU turun ~55%) + 90Hz',
      'Nonaktifkan Ekstensi RAM Virtual + sm fstrim UFS 2.2',
      'App Freezer aktif + Game Mode API Performance',
    ],
  },
  {
    id: 'stream-record-fhd',
    title: 'Gaming & Rekam Layar (FHD+ Halus Tanpa Gangguan)',
    badge: 'FHD+ Tajam · Content Creator',
    recommendedFor: 'Rekam gameplay HD/FHD, Live TikTok/YouTube, Turnamen',
    summary:
      'Mempertahankan resolusi tajam 1080×2400 FHD+ agar hasil rekaman jernih sambil mengunci 90Hz, mematikan notifikasi pop-up chat pribadi, menonaktifkan log diagnostik, dan membersihkan RAM sebelum bermain.',
    tone: 'emerald',
    defaults: {
      lock90Hz: true,
      perfCpuMode: true,
      focusAntiLag: true,
      ramAndUfsBoost: true,
      use720pGpuBoost: false,
      gameModeApi: true,
      extremeBgAndGovernorLock: false,
    },
    highlights: [
      'Resolusi native 1080×2400 FHD+ tetap tajam + Kunci 90Hz',
      'Blokir pop-up Heads-Up + DND Prioritas + Kecerahan terkunci',
      'Bersihkan RAM & cache agar screen recorder tidak frame drop',
    ],
  },
  {
    id: 'extreme-governor-overdrive',
    title: 'Gaming Ekstrem (Kill Background & Kunci CPU Governor)',
    badge: 'Ekstrem · Agresif Background + Lock Governor',
    recommendedFor: 'Push rank turnamen, Genshin/MLBB/PUBG berat, anti-drop FPS maksimal',
    summary:
      'Mematikan paksa layanan background berlebih (sosmed, e-commerce, telemetri MIUI, WAKE_LOCK, batas proses background = 2) serta mengunci CPU governor ke performance & frekuensi minimum tinggi via ADB.',
    tone: 'amber',
    defaults: {
      lock90Hz: true,
      perfCpuMode: true,
      focusAntiLag: true,
      ramAndUfsBoost: true,
      use720pGpuBoost: false,
      gameModeApi: true,
      extremeBgAndGovernorLock: true,
    },
    highlights: [
      'Kill paksa 17+ background service berlebih + batasi background_process_limit = 2',
      'Kunci CPU governor ke performance & dorong scaling_min_freq + Fixed Performance Mode',
      'Blokir WAKE_LOCK/RUN_ANY_IN_BACKGROUND + Kunci 90Hz + Game Mode Performance',
    ],
  },
  {
    id: 'gaming-reset-daily',
    title: 'Pulihkan Mode Harian (Selesai Gaming)',
    badge: 'Reset Aman Pasca Main',
    recommendedFor: 'Mengembalikan layar, notifikasi, governor, dan scan sensor ke setelan normal',
    summary:
      'Mengembalikan resolusi FHD+ bawaan, mematikan Fixed Performance/Speed Mode, memulihkan governor schedutil & batas proses normal, serta menyalakan kembali notifikasi & kecerahan otomatis.',
    tone: 'danger',
    defaults: {
      lock90Hz: false,
      perfCpuMode: false,
      focusAntiLag: false,
      ramAndUfsBoost: false,
      use720pGpuBoost: false,
      gameModeApi: false,
      extremeBgAndGovernorLock: false,
    },
    highlights: [
      'Reset resolusi FHD+ & pulihkan refresh rate adaptif',
      'Matikan Fixed Performance, Speed Mode & pulihkan governor schedutil',
      'Pulihkan batas proses background, notifikasi normal & kecerahan otomatis',
    ],
  },
];

export const ONE_CLICK_SCENARIOS: OneClickScenario[] = [
  {
    id: 'poco-max-gaming-pro',
    title: 'POCO Max Gaming Pro (All-In Performance)',
    badge: 'Paket Puncak · Gaming POCO M4 Pro',
    summary:
      'Preset optimasi gaming terlengkap untuk memaksimalkan performa POCO M4 Pro: mengaktifkan Game Mode Performance, mengunci 90Hz, memaksimalkan CPU/GPU, mematikan Memory Extension UFS, mengaktifkan DND Anti-Gangguan, serta membersihkan RAM & storage trim dalam satu klik.',
    impact: 'Frame pacing lebih mulus, input cepat & nol gangguan notifikasi',
    tone: 'amber',
    highlights: [
      'Fixed Performance Mode + MIUI Speed Mode + Governor Performance + Matikan Swap RAM UFS 2.2',
      'Kunci 90Hz + Animasi 0.5x + Anti-Ping Spike (Wi-Fi/BLE Scan Off) + Game Mode Performance API',
      'Mode Fokus Anti-Lag (Heads-Up Off, DND Prioritas, Kecerahan Manual) + App Freezer + UFS fstrim',
    ],
    commands: [
      'am kill-all',
      'for p in com.zhiliaoapp.musically com.ss.android.ugc.trill com.instagram.android com.facebook.katana com.shopee.id com.tokopedia.tkpd com.miui.analytics com.miui.daemon com.xiaomi.joyose; do am force-stop "$p" 2>/dev/null; cmd appops set "$p" RUN_ANY_IN_BACKGROUND ignore 2>/dev/null; am set-standby-bucket "$p" restricted 2>/dev/null; done; true',
      'settings put global cached_apps_freezer enabled',
      'settings put global wifi_scan_always_enabled 0',
      'settings put global ble_scan_always_enabled 0',
      'settings put system user_refresh_rate 90',
      'settings put system min_refresh_rate 90',
      'settings put system peak_refresh_rate 90',
      'settings put global window_animation_scale 0.5',
      'settings put global transition_animation_scale 0.5',
      'settings put global animator_duration_scale 0.5',
      'cmd power set-fixed-performance-mode-enabled true',
      'settings put system speed_mode 1',
      'settings put global persist.sys.miui.extm.enable 0',
      'settings put global heads_up_notifications_enabled 0',
      'cmd notification set_dnd priority',
      'settings put system screen_brightness_mode 0',
      'settings put secure upload_log_pref 0',
      'settings put global send_action_app_error 0',
      'for g in /sys/devices/system/cpu/cpufreq/policy*/scaling_governor; do echo performance > "$g" 2>/dev/null || true; done',
      'for gm in com.mobile.legends com.tencent.ig com.dts.freefireth com.garena.game.codm com.miHoYo.GenshinImpact com.HoYoverse.hkrpgoversea com.levelinfinite.sgameGlobal jp.konami.pesam; do cmd game mode performance "$gm" 2>/dev/null || true; done',
      'pm trim-caches 999G',
      'sm fstrim',
    ],
  },
  {
    id: 'gaming-extreme-governor-script',
    title: 'Gaming Ekstrem: Kill Background + Kunci CPU Governor',
    badge: 'Skrip Agresif · CPU Performance Lock',
    summary:
      'Skrip ADB khusus untuk mematikan paksa background service berlebih (sosmed, marketplace, layanan & analitik MIUI), membatasi proses latar belakang maksimal 2, serta mengunci CPU governor ke mode performance untuk stabilitas FPS tinggi.',
    impact: 'RAM background bersih maksimal & CPU tetap di clock performa tinggi',
    tone: 'amber',
    highlights: [
      'Force-stop, blokir RUN_ANY_IN_BACKGROUND & WAKE_LOCK pada 17 layanan berat + background_process_limit 2',
      'Kunci CPU governor (scaling_governor=performance) + scaling_min_freq maksimal + Fixed Performance Mode',
      'Aktifkan MIUI Speed Mode 1, App Freezer, 90Hz Lock & nonaktifkan Memory Extension UFS',
    ],
    commands: [
      'am kill-all',
      'for p in com.zhiliaoapp.musically com.ss.android.ugc.trill com.instagram.android com.facebook.katana com.facebook.orca com.shopee.id com.tokopedia.tkpd com.lazada.android com.miui.analytics com.miui.daemon com.miui.msa.global com.xiaomi.mipicks com.xiaomi.joyose com.miui.gallery com.miui.player com.miui.videoplayer com.miui.weather2; do am force-stop "$p" 2>/dev/null; cmd appops set "$p" RUN_IN_BACKGROUND ignore 2>/dev/null; cmd appops set "$p" RUN_ANY_IN_BACKGROUND ignore 2>/dev/null; cmd appops set "$p" WAKE_LOCK ignore 2>/dev/null; am set-standby-bucket "$p" restricted 2>/dev/null; done; true',
      'settings put global background_process_limit 2',
      'settings put global cached_apps_freezer enabled',
      'settings put global wifi_scan_always_enabled 0',
      'settings put global ble_scan_always_enabled 0',
      'settings put system user_refresh_rate 90',
      'settings put system min_refresh_rate 90',
      'settings put system peak_refresh_rate 90',
      'settings put global window_animation_scale 0.25',
      'settings put global transition_animation_scale 0.25',
      'settings put global animator_duration_scale 0.25',
      'cmd power set-fixed-performance-mode-enabled true',
      'settings put system speed_mode 1',
      'settings put global persist.sys.miui.extm.enable 0',
      'for g in /sys/devices/system/cpu/cpufreq/policy*/scaling_governor; do echo performance > "$g" 2>/dev/null || true; done',
      'for p in /sys/devices/system/cpu/cpufreq/policy*; do max=$(cat "$p/cpuinfo_max_freq" 2>/dev/null); [ -n "$max" ] && echo "$max" > "$p/scaling_min_freq" 2>/dev/null || true; done; true',
      'pm trim-caches 999G',
      'sm fstrim',
    ],
  },
  {
    id: 'extreme-gaming-optimization',
    title: 'Extreme Gaming Optimization',
    badge: 'Gaming Ekstrem · POCO M4 Pro',
    summary:
      'Preset satu-klik agresif khusus POCO M4 Pro: menghentikan layanan latar belakang berat, membekukan aplikasi ter-cache, mengunci refresh rate tinggi 90Hz, serta mengaktifkan Fixed Performance Mode & Speed Mode untuk respons governor CPU/GPU maksimal.',
    impact: 'Minim gangguan background, clock CPU agresif & 90Hz konsisten',
    tone: 'amber',
    highlights: [
      'Matikan paksa & batasi layanan latar belakang berat (sosmed, marketplace, analitik MIUI & Joyose) + aktifkan App Freezer',
      'Kunci Refresh Rate Tinggi 90Hz (user/min/peak) + Skala Animasi 0.5x + Matikan Wi-Fi/BLE Scan',
      'Optimalkan Governor & Performa CPU/GPU (Fixed Performance Mode, MIUI Speed Mode, nonaktifkan RAM Extension & Trim Cache)',
    ],
    commands: [
      'am kill-all',
      'for p in com.zhiliaoapp.musically com.ss.android.ugc.trill com.instagram.android com.facebook.katana com.shopee.id com.tokopedia.tkpd com.miui.analytics com.miui.daemon com.xiaomi.joyose; do am force-stop "$p" 2>/dev/null; cmd appops set "$p" RUN_ANY_IN_BACKGROUND ignore 2>/dev/null; am set-standby-bucket "$p" restricted 2>/dev/null; done; true',
      'settings put global cached_apps_freezer enabled',
      'settings put global wifi_scan_always_enabled 0',
      'settings put global ble_scan_always_enabled 0',
      'settings put system user_refresh_rate 90',
      'settings put system min_refresh_rate 90',
      'settings put system peak_refresh_rate 90',
      'settings put global window_animation_scale 0.5',
      'settings put global transition_animation_scale 0.5',
      'settings put global animator_duration_scale 0.5',
      'cmd power set-fixed-performance-mode-enabled true',
      'settings put system speed_mode 1',
      'settings put global persist.sys.miui.extm.enable 0',
      'for g in /sys/devices/system/cpu/cpufreq/policy*/scaling_governor; do echo performance > "$g" 2>/dev/null || true; done',
      'pm trim-caches 999G',
    ],
  },
  {
    id: 'thermal-throttle-guard',
    title: 'Thermal Throttle Guard',
    badge: 'Pelindung Suhu · Helio G96 / D810',
    summary:
      'Menjaga batas suhu aman SoC MediaTek Helio G96 / Dimensity 810 saat gaming panjang: menonaktifkan boost CPU paksa, mengaktifkan penuh Android Thermal Service & pengawal thermal Joyose, membatasi GPU layar di 60Hz, serta menghentikan layanan latar belakang pemicu panas.',
    impact: 'Suhu SoC MediaTek lebih adem & minim thermal throttling mendadak',
    tone: 'sky',
    highlights: [
      'Nonaktifkan boost CPU paksa (Fixed Performance Off & Speed Mode 0) + pulihkan governor schedutil & sensor thermal_zone MediaTek',
      'Aktifkan penuh Android Thermal Service (thermalservice reset) & pengawal thermal Xiaomi Joyose',
      'Kunci layar ke 60Hz agar GPU Mali tidak overheat, matikan RAM Extension UFS & bersihkan background pemicu panas',
    ],
    commands: [
      'cmd power set-fixed-performance-mode-enabled false',
      'settings put system speed_mode 0',
      'cmd thermalservice reset',
      'settings put system user_refresh_rate 60',
      'settings put system peak_refresh_rate 60',
      'settings delete system min_refresh_rate',
      'settings put global persist.sys.miui.extm.enable 0',
      'settings put global cached_apps_freezer enabled',
      'settings put global wifi_scan_always_enabled 0',
      'settings put global ble_scan_always_enabled 0',
      'am kill-all',
      'for p in com.zhiliaoapp.musically com.ss.android.ugc.trill com.instagram.android com.facebook.katana com.shopee.id com.tokopedia.tkpd com.miui.analytics com.miui.daemon; do am force-stop "$p" 2>/dev/null; cmd appops set "$p" RUN_ANY_IN_BACKGROUND ignore 2>/dev/null; done; true',
      'pm enable com.xiaomi.joyose 2>/dev/null || true',
      'am set-standby-bucket com.xiaomi.joyose active 2>/dev/null; cmd appops set com.xiaomi.joyose RUN_ANY_IN_BACKGROUND allow 2>/dev/null; true',
      'for g in /sys/devices/system/cpu/cpufreq/policy*/scaling_governor; do echo schedutil > "$g" 2>/dev/null || true; done',
      'for z in /sys/class/thermal/thermal_zone*; do t=$(cat "$z/type" 2>/dev/null); case "$t" in *cpu*|*soc*|*mtkts*|*ap*) echo enabled > "$z/mode" 2>/dev/null || true;; esac; done',
    ],
  },
  {
    id: 'gaming-tournament',
    title: 'Mode Gaming Turnamen',
    badge: 'Performa Maksimal',
    summary:
      'Menggabungkan resolusi 720p, kunci 90Hz, percepatan animasi 0.5x, pemangkasan cache UFS, dan pemblokiran scan Wi-Fi/BLE latar belakang sekaligus.',
    impact: 'FPS lebih stabil & ping minim gangguan',
    tone: 'amber',
    highlights: [
      'Resolusi layar sementara 720×1600 (ringankan GPU)',
      'Kunci 90Hz + Skala Animasi 0.5x',
      'Matikan Wi-Fi/BLE Scan & bersihkan cache/UFS Trim',
    ],
    commands: [
      'wm size 720x1600',
      'settings put system user_refresh_rate 90',
      'settings put system min_refresh_rate 90',
      'settings put system peak_refresh_rate 90',
      'settings put global window_animation_scale 0.5',
      'settings put global transition_animation_scale 0.5',
      'settings put global animator_duration_scale 0.5',
      'settings put global wifi_scan_always_enabled 0',
      'settings put global ble_scan_always_enabled 0',
      'pm trim-caches 999G',
      'sm fstrim',
    ],
  },
  {
    id: 'extreme-battery',
    title: 'Mode Hemat Baterai Ekstrem',
    badge: 'Daya Tahan Lama',
    summary:
      'Mengaktifkan Doze agresif saat layar mati, mematikan upload log diagnostik Xiaomi, menonaktifkan pemindaian lokasi Wi-Fi/BLE, serta mereset 90Hz paksa ke adaptif.',
    impact: 'Hemat daya siaga signifikan tanpa root',
    tone: 'emerald',
    highlights: [
      'Aktifkan Aggressive Doze (idle cepat saat layar mati)',
      'Matikan Wi-Fi/BLE Scan & Log Diagnostik MIUI',
      'Resolusi FHD+ & Refresh Rate adaptif bawaan',
    ],
    commands: [
      'wm size reset',
      'settings delete system min_refresh_rate',
      'settings delete system peak_refresh_rate',
      'settings put global window_animation_scale 0.5',
      'settings put global transition_animation_scale 0.5',
      'settings put global animator_duration_scale 0.5',
      'settings put global wifi_scan_always_enabled 0',
      'settings put global ble_scan_always_enabled 0',
      'settings put secure upload_log_pref 0',
      'settings put global send_action_app_error 0',
      'dumpsys deviceidle enable all',
      'settings put global device_idle_constants inactive_to=30000,sensing_to=0,locating_to=0,motion_inactive_to=0,idle_after_inactive_to=30000',
    ],
  },
  {
    id: 'aggressive-battery-location-sync',
    title: 'Hemat Baterai Agresif (Matikan Lokasi & Sinkronisasi Background)',
    badge: 'Penghematan Maksimal · Lokasi & Sync Off',
    summary:
      'Mematikan layanan lokasi sistem (GPS/Wi-Fi/BLE scan), mengaktifkan Data Saver & Doze agresif, serta memblokir sinkronisasi latar belakang, wake-lock, dan lokasi pada aplikasi non-esensial (sosmed, e-commerce, telemetri MIUI) tanpa mengganggu WhatsApp/telepon.',
    impact: 'Pangkas drastis konsumsi daya GPS & background sync',
    tone: 'emerald',
    highlights: [
      'Matikan Location Services (location_mode 0), Wi-Fi/BLE Scan & Assisted GPS',
      'Aktifkan Data Saver (restrict-background), Battery Saver, App Freezer & Deep Doze 60Hz',
      'Blokir lokasi, background sync, WAKE_LOCK & bucket restricted pada 20+ aplikasi non-esensial',
    ],
    commands: [
      'settings put secure location_mode 0',
      'settings put global wifi_scan_always_enabled 0',
      'settings put global ble_scan_always_enabled 0',
      'settings put global assisted_gps_enabled 0',
      'cmd netpolicy set restrict-background true',
      'settings put global low_power 1',
      'cmd power set-fixed-performance-mode-enabled false',
      'settings put system speed_mode 0',
      'settings put system user_refresh_rate 60',
      'settings put system peak_refresh_rate 60',
      'settings delete system min_refresh_rate',
      'settings put global cached_apps_freezer enabled',
      'settings put secure upload_log_pref 0',
      'settings put global send_action_app_error 0',
      'dumpsys deviceidle enable all',
      'settings put global device_idle_constants inactive_to=15000,sensing_to=0,locating_to=0,motion_inactive_to=0,idle_after_inactive_to=15000',
      'for p in com.zhiliaoapp.musically com.ss.android.ugc.trill com.instagram.android com.facebook.katana com.facebook.orca com.twitter.android com.shopee.id com.tokopedia.tkpd com.lazada.android com.bukalapak.android com.miui.analytics com.miui.daemon com.miui.msa.global com.xiaomi.mipicks com.xiaomi.joyose com.miui.gallery com.miui.player com.miui.videoplayer com.miui.weather2 com.miui.yellowpage; do am force-stop "$p" 2>/dev/null; cmd appops set "$p" COARSE_LOCATION ignore 2>/dev/null; cmd appops set "$p" FINE_LOCATION ignore 2>/dev/null; pm revoke "$p" android.permission.ACCESS_BACKGROUND_LOCATION 2>/dev/null || true; cmd appops set "$p" RUN_IN_BACKGROUND ignore 2>/dev/null; cmd appops set "$p" RUN_ANY_IN_BACKGROUND ignore 2>/dev/null; cmd appops set "$p" WAKE_LOCK ignore 2>/dev/null; am set-standby-bucket "$p" restricted 2>/dev/null; done; true',
    ],
  },
  {
    id: 'daily-balanced',
    title: 'Mode Normal Harian Ringkas',
    badge: 'Seimbang & Bebas Iklan',
    summary:
      'Preset harian nyaman dengan skala layar 392 DPI, animasi 0.5x responsif, resolusi FHD+ tajam, DNS AdGuard pemblokir iklan, dan penghentian telemetri MIUI.',
    impact: 'Ringan, tajam & nyaman dipakai seharian',
    tone: 'sky',
    highlights: [
      'FHD+ Tajam (reset size) + 392 DPI Ringkas',
      'Private DNS AdGuard (dns.adguard-dns.com) aktif',
      'Animasi 0.5x & Telemetri MIUI nonaktif',
    ],
    commands: [
      'wm size reset',
      'wm density 392',
      'settings put global window_animation_scale 0.5',
      'settings put global transition_animation_scale 0.5',
      'settings put global animator_duration_scale 0.5',
      'settings put global private_dns_mode hostname',
      'settings put global private_dns_specifier dns.adguard-dns.com',
      'settings put secure upload_log_pref 0',
      'settings put global send_action_app_error 0',
    ],
  },
  {
    id: 'factory-rollback',
    title: 'Rollback Semua Tweak ke Pengaturan Pabrik',
    badge: 'Pemulihan Total',
    summary:
      'Mengembalikan resolusi layar, DPI, animasi sistem, refresh rate, governor/Fixed Performance Mode, layanan lokasi & Data Saver, thermal, notifikasi & DND, izin latar belakang aplikasi, Doze, scan Wi-Fi/BLE, Stay Awake, dan Private DNS ke setelan awal pabrik MIUI/HyperOS.',
    impact: '100% aman untuk mengembalikan kondisi standar',
    tone: 'danger',
    highlights: [
      'Reset ukuran layar FHD+, DPI bawaan & Refresh Rate standar',
      'Pulihkan Lokasi (location_mode 3), Data Saver Off & izin background/lokasi aplikasi',
      'Matikan Fixed Performance Mode, Speed Mode & pulihkan governor schedutil + animasi 1.0x + Private DNS',
    ],
    commands: [
      'wm size reset',
      'wm density reset',
      'settings delete system min_refresh_rate',
      'settings delete system peak_refresh_rate',
      'settings put system user_refresh_rate 90',
      'cmd power set-fixed-performance-mode-enabled false',
      'settings put system speed_mode 0',
      'settings put global low_power 0',
      'cmd netpolicy set restrict-background false',
      'settings put secure location_mode 3',
      'settings put global assisted_gps_enabled 1',
      'cmd thermalservice reset',
      'for g in /sys/devices/system/cpu/cpufreq/policy*/scaling_governor; do echo schedutil > "$g" 2>/dev/null || true; done',
      'for p in com.zhiliaoapp.musically com.ss.android.ugc.trill com.instagram.android com.facebook.katana com.facebook.orca com.twitter.android com.shopee.id com.tokopedia.tkpd com.lazada.android com.bukalapak.android com.miui.analytics com.miui.daemon com.miui.msa.global com.xiaomi.mipicks com.xiaomi.joyose com.miui.gallery com.miui.player com.miui.videoplayer com.miui.weather2 com.miui.yellowpage; do cmd appops set "$p" COARSE_LOCATION allow 2>/dev/null; cmd appops set "$p" FINE_LOCATION allow 2>/dev/null; cmd appops set "$p" RUN_IN_BACKGROUND allow 2>/dev/null; cmd appops set "$p" RUN_ANY_IN_BACKGROUND allow 2>/dev/null; cmd appops set "$p" WAKE_LOCK allow 2>/dev/null; am set-standby-bucket "$p" active 2>/dev/null; done; true',
      'settings put global heads_up_notifications_enabled 1',
      'cmd notification set_dnd off',
      'settings put system screen_brightness_mode 1',
      'settings put global window_animation_scale 1.0',
      'settings put global transition_animation_scale 1.0',
      'settings put global animator_duration_scale 1.0',
      'settings put global wifi_scan_always_enabled 1',
      'settings put global ble_scan_always_enabled 1',
      'settings put global stay_on_while_plugged_in 0',
      'settings delete global device_idle_constants',
      'settings put secure upload_log_pref 1',
      'settings put global send_action_app_error 1',
      'settings put global private_dns_mode opportunistic',
    ],
  },
];

export const COMMON_BACKGROUND_TARGETS: Array<{ id: string; name: string }> = [
  { id: 'com.zhiliaoapp.musically', name: 'TikTok' },
  { id: 'com.ss.android.ugc.trill', name: 'TikTok (Varian Global)' },
  { id: 'com.instagram.android', name: 'Instagram' },
  { id: 'com.facebook.katana', name: 'Facebook' },
  { id: 'com.shopee.id', name: 'Shopee Indonesia' },
  { id: 'com.tokopedia.tkpd', name: 'Tokopedia' },
  { id: 'com.miui.gallery', name: 'Galeri MIUI' },
  { id: 'com.android.fileexplorer', name: 'File Manager MIUI' },
  { id: 'com.android.thememanager', name: 'MIUI Themes' },
  { id: 'com.miui.securitycenter', name: 'MIUI Security (Hanya izin notifikasi)' },
];

export interface CleanReplacementApp {
  replaces: string;
  name: string;
  packageId: string;
  category: string;
  note: string;
  playStoreUrl: string;
}

export const CLEAN_REPLACEMENT_APPS: CleanReplacementApp[] = [
  {
    replaces: 'Mi Browser',
    name: 'Brave Browser / Firefox Focus',
    packageId: 'com.brave.browser',
    category: 'Browser',
    note: 'Pemblokir iklan dan pelacak bawaan tanpa tab berita spam.',
    playStoreUrl: 'https://play.google.com/store/apps/details?id=com.brave.browser',
  },
  {
    replaces: 'Mi Video',
    name: 'VLC for Android',
    packageId: 'org.videolan.vlc',
    category: 'Pemutar Video',
    note: 'Gratis, sumber terbuka, mendukung hampir semua format video tanpa iklan.',
    playStoreUrl: 'https://play.google.com/store/apps/details?id=org.videolan.vlc',
  },
  {
    replaces: 'Mi Music',
    name: 'Musicolet Music Player',
    packageId: 'in.krosbits.musicolet',
    category: 'Pemutar Musik Offline',
    note: 'Sangat ringan, tanpa izin internet, dan nol iklan selamanya.',
    playStoreUrl: 'https://play.google.com/store/apps/details?id=in.krosbits.musicolet',
  },
  {
    replaces: 'Cleaner MIUI',
    name: 'Files by Google',
    packageId: 'com.google.android.apps.nbu.files',
    category: 'Pengelola File',
    note: 'Membersihkan cache dan file duplikat tanpa iklan pop-up.',
    playStoreUrl: 'https://play.google.com/store/apps/details?id=com.google.android.apps.nbu.files',
  },
  {
    replaces: 'MIUI Gallery',
    name: 'Fossify Gallery',
    packageId: 'org.fossify.gallery',
    category: 'Galeri Foto',
    note: 'Galeri offline cepat, mendukung editor dasar, tanpa pelacakan cloud.',
    playStoreUrl: 'https://play.google.com/store/apps/details?id=org.fossify.gallery',
  },
  {
    replaces: 'Mi Notes',
    name: 'Google Keep',
    packageId: 'com.google.android.keep',
    category: 'Catatan',
    note: 'Sinkronisasi ringan antar perangkat dengan pencarian cepat.',
    playStoreUrl: 'https://play.google.com/store/apps/details?id=com.google.android.keep',
  },
];

export interface HiddenMenuShortcut {
  id: string;
  title: string;
  category: string;
  description: string;
  command: string;
}

export const HIDDEN_MIUI_MENUS: HiddenMenuShortcut[] = [
  {
    id: 'radio-info',
    title: 'Info Telepon & Kunci 4G/LTE Only (*#*#4636#*#*)',
    category: 'Jaringan & Sinyal',
    description:
      'Membuka menu pengujian radio tersembunyi untuk mengunci sinyal LTE Only, mengecek kekuatan dBm, atau statistik ping modem.',
    command:
      'am start -n com.android.settings/.TestingSettings || am start -n com.android.phone/.settings.RadioInfo || am start -a android.settings.NETWORK_OPERATOR_SETTINGS',
  },
  {
    id: 'miui-battery-saver',
    title: 'Penghemat Baterai Per-Aplikasi MIUI (Hidden)',
    category: 'Baterai MIUI',
    description:
      'Mengakses daftar penghemat baterai tersembunyi milik MIUI PowerKeeper untuk membatasi atau membuka pembatasan tiap aplikasi.',
    command:
      'am start -n com.miui.powerkeeper/.ui.HiddenAppsConfigActivity || am start -a android.settings.IGNORE_BATTERY_OPTIMIZATION_SETTINGS',
  },
  {
    id: 'android-notif-history',
    title: 'Riwayat & Setelan Notifikasi Asli Android',
    category: 'Privasi & UI',
    description:
      'Membuka pengaturan riwayat notifikasi bawaan AOSP yang sering disembunyikan pada beberapa versi MIUI.',
    command:
      'am start -a android.settings.NOTIFICATION_HISTORY || am start -a android.settings.ALL_APPS_NOTIFICATION_SETTINGS',
  },
  {
    id: 'usage-access',
    title: 'Daftar Akses Penggunaan Data Aplikasi',
    category: 'Privasi & Izin',
    description:
      'Mengontrol aplikasi mana saja yang diizinkan membaca riwayat pemakaian aplikasi lain di latar belakang.',
    command: 'am start -a android.settings.USAGE_ACCESS_SETTINGS',
  },
  {
    id: 'dev-options',
    title: 'Opsi Pengembang (Developer Options)',
    category: 'Sistem',
    description:
      'Langsung melompat ke menu Opsi Pengembang di POCO M4 Pro tanpa perlu mengetuk versi MIUI berulang kali.',
    command: 'am start -a android.settings.APPLICATION_DEVELOPMENT_SETTINGS',
  },
  {
    id: 'manage-apps-aosp',
    title: 'Manajer Aplikasi Sistem AOSP Lengkap',
    category: 'Aplikasi',
    description:
      'Menampilkan daftar seluruh aplikasi termasuk komponen sistem inti dengan opsi hapus data atau paksa berhenti.',
    command: 'am start -a android.settings.MANAGE_ALL_APPLICATIONS_SETTINGS',
  },
];

export interface SystemFixAction {
  id: string;
  title: string;
  impact: string;
  description: string;
  tone: 'amber' | 'emerald' | 'sky';
  commands: string[];
}

export const SYSTEM_FIX_ACTIONS: SystemFixAction[] = [
  {
    id: 'fix-playstore',
    title: 'Segarkan Google Play Store & Play Services',
    impact: 'Atasi unduhan Play Store macet/pending',
    description:
      'Menghentikan sementara layanan Play Store & Download Manager lalu memangkas cache sementara agar proses unduh aplikasi kembali lancar.',
    tone: 'emerald',
    commands: [
      'am force-stop com.android.vending',
      'am force-stop com.android.providers.downloads',
      'pm trim-caches 999G',
    ],
  },
  {
    id: 'fix-media-scanner',
    title: 'Paksa Scan Ulang Galeri & Media Storage',
    impact: 'Perbaiki foto/musik baru yang tidak muncul',
    description:
      'Memicu pemindaian ulang folder DCIM, Pictures, dan Download oleh MediaProvider setelah transfer file besar via USB.',
    tone: 'sky',
    commands: [
      'am force-stop com.android.providers.media.module',
      'am broadcast -a android.intent.action.MEDIA_SCANNER_SCAN_FILE -d file:///sdcard/DCIM',
      'am broadcast -a android.intent.action.MEDIA_SCANNER_SCAN_FILE -d file:///sdcard/Download',
    ],
  },
  {
    id: 'fix-time-sync',
    title: 'Sinkronkan Jam & Zona Waktu Otomatis Jaringan',
    impact: 'Atasi error SSL browser & gagal login',
    description:
      'Mengaktifkan sinkronisasi waktu NTP otomatis dan memperbaiki gangguan notifikasi push akibat jam HP tidak akurat.',
    tone: 'amber',
    commands: [
      'settings put global auto_time 1',
      'settings put global auto_time_zone 1',
      'am force-stop com.xiaomi.xmsf',
    ],
  },
  {
    id: 'restore-miui-safety-net',
    title: 'Pulihkan Komponen Keamanan Inti MIUI (Anti-Bootloop)',
    impact: 'Kembalikan MIUI Security & Services jika terhapus',
    description:
      'Memastikan paket krusial MIUI (Security Center, LBE Permission, Xiaomi Framework, Play Services) aktif agar sistem stabil.',
    tone: 'emerald',
    commands: [
      'cmd package install-existing com.miui.securitycenter',
      'pm enable com.miui.securitycenter',
      'cmd package install-existing com.lbe.security.miui',
      'pm enable com.lbe.security.miui',
      'cmd package install-existing com.google.android.gms',
      'pm enable com.google.android.gms',
    ],
  },
];

export const ALL_CURATED_PACKAGES: PocoPackage[] = (() => {
  const seen = new Set<string>();
  const combined: PocoPackage[] = [];
  for (const pkg of [...POCO_PACKAGES, ...UNIVERSAL_OEM_PACKAGES]) {
    if (seen.has(pkg.id)) continue;
    seen.add(pkg.id);
    combined.push(pkg);
  }
  return combined;
})();

export function getPackageBrandId(
  pkg: PocoPackage
): Exclude<AndroidBrandId, 'all'> {
  if (pkg.brand) return pkg.brand;
  if (
    pkg.category === 'google' ||
    pkg.id.startsWith('com.facebook.') ||
    pkg.id.startsWith('com.amazon.') ||
    pkg.id.startsWith('com.netflix.')
  ) {
    return 'google';
  }
  if (pkg.id.startsWith('com.samsung.') || pkg.id.startsWith('com.sec.')) {
    return 'samsung';
  }
  if (
    pkg.id.startsWith('com.heytap.') ||
    pkg.id.startsWith('com.oppo.') ||
    pkg.id.startsWith('com.oplus.') ||
    pkg.id.startsWith('com.nearme.')
  ) {
    return 'oppo';
  }
  if (pkg.id.startsWith('com.vivo.') || pkg.id.startsWith('com.iqoo.')) {
    return 'vivo';
  }
  if (
    pkg.id.startsWith('com.transsion.') ||
    pkg.id.startsWith('com.afmobi.') ||
    pkg.id.startsWith('com.ahagames.') ||
    pkg.id.startsWith('com.carlcare.')
  ) {
    return 'transsion';
  }
  return 'xiaomi';
}

export function doesPackageMatchModel(
  pkg: PocoPackage,
  model: DeviceModel
): boolean {
  if (model === 'universal') {
    return pkg.models === 'universal' || pkg.models === 'both';
  }
  return pkg.models === 'both' || pkg.models === model;
}
