export type UpdateCategory =
  | 'WebUSB & Inti'
  | 'Backup & File'
  | 'Optimasi & Layar'
  | 'Privasi & Iklan'
  | 'Kontrol & Utilitas'
  | 'UI & Keamanan';

export interface UpdateLogItem {
  id: string;
  version: string;
  batchTitle: string;
  category: UpdateCategory;
  title: string;
  description: string;
  highlights: string[];
}

export const UPDATE_CATEGORIES: Array<'Semua' | UpdateCategory> = [
  'Semua',
  'Kontrol & Utilitas',
  'Optimasi & Layar',
  'Backup & File',
  'Privasi & Iklan',
  'UI & Keamanan',
  'WebUSB & Inti',
];

export const UPDATE_LOGS: UpdateLogItem[] = [
  // === v2.30 ===
  {
    id: 'v2.30-android-debloater-pro-universal-rebrand',
    version: 'v2.30',
    batchTitle: 'Rebrand Android Debloater Pro & Kompatibilitas Bawaan Semua HP Android',
    category: 'UI & Keamanan',
    title: 'Identitas Baru Android Debloater Pro & Mode Universal Multi-Merek sebagai Default',
    description:
      'Menyesuaikan nama dan seluruh antarmuka aplikasi menjadi Android Debloater Pro serta menjadikan mode Universal Multi-Merek sebagai bawaan awal agar langsung siap dipakai di semua HP Android (Samsung, OPPO, Realme, OnePlus, vivo, iQOO, Infinix, Tecno, Xiaomi/POCO/Redmi, hingga Pixel/AOSP) dengan opsi profil khusus M4 Pro 4G/5G tetap tersedia.',
    highlights: [
      'Identitas & branding baru Android Debloater Pro pada header, footer, manifest PWA, meta halaman HTML, layar kunci PIN, skrip .BAT/.SH, dan Tema Studio',
      'Mode awal otomatis Universal (Semua Android) lengkap dengan urutan tab profil utama dan panduan USB Debugging multi-merek (One UI, ColorOS, Funtouch OS, XOS, MIUI/HyperOS, Pixel/AOSP)',
      'Badge notifikasi interaktif di PackageManager yang menampilkan dukungan penuh Samsung, OPPO, vivo, Infinix, Xiaomi & Pixel lengkap dengan tombol filter cepat per merek',
      'Netralisasi seluruh pesan dialog, ekspor inventaris, tangkapan layar, monitor baterai/RAM/thermal, dan pemblokir iklan Private DNS agar akurat di semua merek dan tipe HP Android',
    ],
  },
  // === v2.29 ===
  {
    id: 'v2.29-package-manager-gaming-fps-auto-disable',
    version: 'v2.29',
    batchTitle: 'Preset Optimasi FPS Gaming (Auto-Disable Background)',
    category: 'Optimasi & Layar',
    title: 'Preset PackageManager Khusus Menonaktifkan Aplikasi Background Tidak Penting untuk FPS Game Maksimal',
    description:
      'Menambahkan profil kurasi baru di tab PackageManager yang secara otomatis menargetkan layanan background berat, toko OEM, pelacak iklan, serta pembatas performa seperti Joyose dan Samsung GOS dalam Mode Disable yang aman dan reversibel.',
    highlights: [
      'Kartu preset Optimasi FPS Gaming (Auto-Disable Background) otomatis memilih paket background non-esensial lintas POCO M4 Pro maupun mode Universal Android dan mengatur antrean ke Mode Disable (pm disable-user --user 0)',
      'Eksekusi 1-klik langsung via WebUSB (force-stop + pm disable-user) untuk aplikasi background yang terpasang di HP beserta tombol Aktifkan Ulang (pm enable) setelah selesai bermain game',
      'Tetap melindungi komponen sistem kritis dan aplikasi harian inti agar perangkat bebas risiko bootloop dan mudah dipulihkan kapan saja',
    ],
  },
  // === v2.28 ===
  {
    id: 'v2.28-universal-android-multi-brand-spyware-audit',
    version: 'v2.28',
    batchTitle: 'Mode Android Universal Multi-Merek, Audit Spyware & Optimizer 60–144Hz',
    category: 'WebUSB & Inti',
    title: 'Kompatibel Semua HP Android (Samsung, OPPO/Realme, vivo, Infinix) + Pemindai APK Berbahaya & Izin Tersembunyi',
    description:
      'Memperluas aplikasi dari khusus POCO M4 Pro menjadi utilitas Android Universal Multi-Merek dengan deteksi merek/chipset otomatis via WebUSB, katalog bloatware 6 OEM, pemindai Spyware & Izin Tersembunyi AppOps, serta pengatur Refresh Rate 60–144Hz lintas merek.',
    highlights: [
      'Mode Universal Multi-Merek + Deteksi Otomatis WebUSB: otomatis mengenali HP Samsung (One UI), OPPO/Realme/OnePlus (ColorOS), vivo/iQOO (Funtouch OS), Infinix/Tecno/Itel (XOS/HiOS), Xiaomi/POCO/Redmi, hingga Android Stock beserta chipset (Snapdragon/MediaTek/Exynos/Tensor)',
      'Audit Spyware & Izin Tersembunyi (Optimasi → Audit Spyware & Izin): mendeteksi APK sideload dari luar Play Store, layanan Accessibility aktif, dan izin berisiko (Kamera, Mikrofon, GPS, Overlay, SMS, Install APK) lengkap dengan grafik Recharts dan cabut izin 1-klik',
      'Pengatur Refresh Rate Universal 60 / 90 / 120 / 144Hz & Diagnostik Lintas Merek: ubah refresh rate, animasi 0.5x, AdGuard DNS, kode rahasia *#*#4636#*#* & *#0*# (Samsung), dan lindungi perintah khusus MIUI agar aman dijalankan di HP non-Xiaomi',
    ],
  },
  // === v2.27 ===
  {
    id: 'v2.27-game-overlay-hardware-test-all-in-one-bundle',
    version: 'v2.27',
    batchTitle: 'Per-Game GPU Downscale Studio, Uji Layar AMOLED/Sensor & Bundel Konfigurasi Total',
    category: 'Kontrol & Utilitas',
    title: 'Studio Downscale GPU & Batas FPS Per-Game, Diagnostik Hardware Lengkap & Bundel Re-Setup v2',
    description:
      'Menghadirkan tiga modul besar sekaligus: Studio Per-Game GPU Downscale & FPS Cap (Android 12+), Diagnostik Layar AMOLED/Touch/Audio Stereo/Sensor HP di tab Garansi & Uji Hardware, serta Bundel Konfigurasi Total v2 beserta skrip Re-Setup otomatis pasca reset pabrik atau ganti ROM.',
    highlights: [
      'Per-Game GPU Downscale & FPS Cap Studio (Optimasi → Performa, 90Hz & DPI): atur skala resolusi GPU 0.65x–1.0x dan target FPS (30/45/60/90) per game lewat cmd device_config put game_overlay tanpa root serta pindai status aktif via USB',
      'Diagnostik Layar AMOLED, Audio Stereo & Sensor HP (Optimasi → Garansi & Uji Hardware): uji fullscreen RGB/Putih/Abu-Abu/Hitam anti burn-in & dead pixel, grid multi-sentuh 32 zona, uji speaker kiri/kanan & sweep frekuensi, pemicu menu CIT Xiaomi, dan pembacaan sensor real-time dumpsys sensorservice',
      'Pusat Backup & Pulihkan Konfigurasi Total (Backup & Restore → Profil .JSON): ekspor/impor bundel v2 berisi daftar debloat, tema/interface kustom, snapshot sistem, laporan sesi gaming, dan ambang suhu, plus generator skrip Re-Setup 1-klik (.BAT/.SH/USB)',
    ],
  },
  // === v2.26 ===
  {
    id: 'v2.26-extreme-gaming-governor-script',
    version: 'v2.26',
    batchTitle: 'Skrip Preset Gaming Ekstrem (Kill Background & Lock CPU Governor)',
    category: 'Optimasi & Layar',
    title: 'Preset Gaming Ekstrem Overdrive dengan Pembatas Proses & Kunci Governor Performance',
    description:
      'Menambahkan skrip preset gaming ekstrem baru di Panel PerformanceTweaks (POCO M4 Pro Gaming Booster Presets & Profil 1-Klik) yang otomatis mematikan background service berlebih, membatasi proses latar belakang, serta mengunci CPU governor ke mode performa tinggi via ADB.',
    highlights: [
      'Mematikan paksa (force-stop), memblokir RUN_ANY_IN_BACKGROUND & WAKE_LOCK pada 17 layanan berat serta menetapkan background_process_limit = 2 dan App Freezer',
      'Mengunci CPU governor ke performance (scaling_governor=performance), mendorong scaling_min_freq, mengaktifkan Fixed Performance Mode + MIUI Speed Mode 1, dan mengunci 90Hz',
      'Dilengkapi tombol ekspor langsung ke skrip .BAT (Windows) dan .SH (Linux/macOS), salin perintah ADB, serta pemulihan penuh ke governor schedutil di Mode Harian',
    ],
  },
  // === v2.25 ===
  {
    id: 'v2.25-wakelock-standby-bucket-guard',
    version: 'v2.25',
    batchTitle: 'Audit Wake-Lock & Penjaga Standby Bucket (Deep Sleep Guard)',
    category: 'Optimasi & Layar',
    title: 'Inspeksi Real-Time WAKE_LOCK & Standby Bucket + Blokir Medsos/MIUI Boros',
    description:
      'Memperbarui sub-tab Pembatas Background menjadi Audit Wake-Lock & Deep Sleep Guard yang memindai langsung status Standby Bucket (Active/Working Set/Restricted) serta izin WAKE_LOCK aplikasi via WebUSB ADB lengkap dengan grafik Recharts.',
    highlights: [
      'Memindai status Standby Bucket (am get-standby-bucket) serta izin WAKE_LOCK dan RUN_ANY_IN_BACKGROUND secara real-time di perangkat',
      'Profil target cepat 1-klik untuk Medsos & E-Commerce boros baterai (TikTok, Instagram, Facebook, Shopee, Tokopedia, Lazada — WhatsApp tetap aman) serta layanan telemetri MIUI',
      'Mendukung opsi blokir WAKE_LOCK, START_FOREGROUND, am force-stop seketika, tombol Pulihkan Normal per aplikasi, salin ADB, dan ekspor skrip .BAT / .SH',
    ],
  },
  // === v2.24 ===
  {
    id: 'v2.24-art-compiler-dexopt-studio',
    version: 'v2.24',
    batchTitle: 'Studio Akselerasi ART & Kompilasi Aplikasi (Dexopt Speed Studio)',
    category: 'Optimasi & Layar',
    title: 'Inspeksi Status ART (dumpsys dexopt), Grafik Recharts & Kompilasi Speed/Speed-Profile',
    description:
      'Menghadirkan sub-tab baru "Akselerasi ART" di menu Optimasi untuk memindai status kompilasi bytecode Android Runtime (speed, speed-profile, verify, quicken) secara real-time dan mengompilasi ulang MIUI Launcher, SystemUI, serta game agar lebih responsif tanpa root.',
    highlights: [
      'Memindai status kompilasi ART asli dari perangkat via WebUSB ADB lengkap dengan grafik distribusi Recharts dan metrik paket yang belum optimal',
      'Preset cepat 1-klik: Antarmuka MIUI & Sistem Inti (speed-profile), Game Populer & Launcher (speed AOT penuh), serta pilih otomatis semua aplikasi yang masih berstatus verify/quicken',
      'Mendukung eksekusi langsung via USB (termasuk cmd package bg-dexopt-job), salin perintah ADB satuan/batch, dan ekspor skrip .BAT / .SH untuk dijalankan offline',
    ],
  },
  // === v2.23 ===
  {
    id: 'v2.23-debloat-ram-soc-recharts-and-motion',
    version: 'v2.23',
    batchTitle: 'Grafik Histori RAM & Suhu SoC, Preset Baru & Kustomisasi Antarmuka Tema Studio',
    category: 'Optimasi & Layar',
    title: 'Visualisasi RAM & Suhu SoC, Preset Ekstrem/Baterai & Custom Interface Builder (.MTZ + ADB)',
    description:
      'Menambahkan grafik interaktif Recharts beserta kartu selisih % penurunan suhu SoC dan penghematan RAM sebelum vs sesudah debloat, preset "Gaming Ekstrem" dan "Hemat Baterai Maksimal", serta Langkah 5 Custom Interface di Tema Studio untuk mengatur gaya Control Center, Lockscreen, Dock Launcher, dan Status Bar.',
    highlights: [
      'Kartu ringkasan selisih % penurunan suhu SoC dan % penghematan RAM otomatis membandingkan titik Pra-Debloat dan Pasca-Debloat tepat di atas grafik Recharts',
      'Preset baru "Hemat Baterai Maksimal" dan "Gaming Ekstrem" di Daftar Paket untuk memilih paket bloatware spesifik sesuai target efisiensi atau frame rate',
      'Tema Generator Studio kini mendukung Custom Interface: pilih preset HyperOS Glass / Minimal Pure OLED / Gaming Clean HUD / MIUI Klasik, atur bentuk tile QS, gaya jam Lockscreen, Dock & Grid Launcher, lalu ekspor ke .MTZ atau terapkan langsung via WebUSB ADB tanpa root',
    ],
  },
  // === v2.22 ===
  {
    id: 'v2.22-gaming-pipeline-throttling-charging-snapshot',
    version: 'v2.22',
    batchTitle: 'Pipeline Pra-Gaming 1-Klik, Laporan Throttling, Grafik Charging 33W & Snapshot Sistem',
    category: 'Optimasi & Layar',
    title: 'Alur Otomatis Pra-Gaming, Analisis Throttling Gaming, Monitor 33W & Rollback Snapshot',
    description:
      'Menghadirkan empat peningkatan besar berbasis ADB WebUSB: Pipeline Pra-Gaming 1-Klik, Laporan Sesi Gaming beserta Deteksi Throttling CPU & perbandingan Sebelum-vs-Sesudah, Grafik Kecepatan Pengisian Daya 33W Turbo Charge (Recharts), serta Snapshot & Restore Pengaturan Sistem.',
    highlights: [
      'Pipeline Pra-Gaming 1-Klik menjalankan nonaktif sementara background MIUI aman, menerapkan Gaming Booster preset pilihan, opsional ambil snapshot sistem, dan otomatis membuka Floating FPS Gaming HUD',
      'Laporan Sesi Gaming merekam durasi main, Avg/Min/1% Low FPS, kenaikan suhu SoC/baterai, penurunan clock CPU, mendeteksi Thermal Throttling otomatis, serta mendukung ekspor CSV & komparasi dua sesi',
      'Monitor Pengisian Daya 33W menampilkan kurva Watt, mA, Volt, level baterai, dan suhu secara real-time dengan penanda target 33W Turbo / 18W Fast',
      'Snapshot & Restore Sistem mencadangkan DPI, resolusi, refresh rate, animasi, Speed Mode, dan Private DNS untuk pemulihan instan via USB maupun skrip .bat/.sh',
    ],
  },
  // === v2.21 ===
  {
    id: 'v2.21-gaming-background-miui-debloat-preset',
    version: 'v2.21',
    batchTitle: 'Preset Debloat Khusus Gaming: Background MIUI Aman (Mode Nonaktifkan)',
    category: 'Optimasi & Layar',
    title: 'Preset Otomatis Pilih Aplikasi Background MIUI Aman untuk Stabilitas Frame Rate',
    description:
      'Menambahkan profil pembersihan cepat baru "Gaming Background MIUI (Aman)" di Manajer Paket yang secara otomatis memilih 31 layanan latar belakang MIUI, telemetri, iklan sistem, dan logger MediaTek berstatus Aman serta langsung mengatur mode eksekusi ke Nonaktifkan (pm disable-user --user 0) untuk mendongkrak stabilitas FPS POCO M4 Pro.',
    highlights: [
      'Menonaktifkan layanan background berat seperti MIUI Daemon, Analytics, MSA, App Vault, GetApps, CatchLog, MTK Logger, dan Meta Stub tanpa menghapus aplikasi harian maupun Joyose/Game Turbo',
      'Menggunakan mode Nonaktifkan (Disable) yang 100% aman dan mudah dipulihkan kembali kapan saja sambil menghemat ~800+ MB tekanan RAM latar belakang',
    ],
  },
  // === v2.20 ===
  {
    id: 'v2.20-pulse-glow-threshold-settings-panel',
    version: 'v2.20',
    batchTitle: 'Panel Pengaturan Ambang Batas Denyut Merah (Pulse Glow)',
    category: 'UI & Keamanan',
    title: 'Pengaturan Batas Suhu Kustom, Kecepatan Denyut & Pratinjau Pulse Glow',
    description:
      'Menambahkan panel pengaturan khusus untuk mengatur batas ambang suhu kustom pemicu animasi denyut (pulse glow) merah lengkap dengan sakelar aktif/nonaktif, pilihan kecepatan denyut (Halus/Normal/Cepat), pemilih sensor pemicu (CPU atau CPU/Baterai), dan kartu pratinjau simulasi langsung yang tersinkron di semua kartu indikator suhu.',
    highlights: [
      'Menyediakan tombol preset cepat (36°C–47°C), slider presisi 0,5°C, input angka langsung beserta tombol +/- serta simulasi pratinjau denyut merah sebelum HP mencapai suhu tinggi',
      'Menyinkronkan batas ambang kustom secara otomatis ke kartu indikator suhu di Grafik Suhu 30 Menit, Monitor Perangkat, Puncak Suhu FPS Analyzer, dan Floating FPS Gaming HUD',
    ],
  },
  // === v2.19 ===
  {
    id: 'v2.19-thermal-30m-battery-cpu-chart',
    version: 'v2.19',
    batchTitle: 'Grafik Interaktif Kenaikan Suhu Baterai & CPU 30 Menit Terakhir',
    category: 'Optimasi & Layar',
    title: 'Riwayat Kenaikan Temperatur Baterai & CPU/SoC 30 Menit (Recharts)',
    description:
      'Memperluas retensi telemetri thermal hingga 30 menit terakhir (termasuk penyimpanan lokal aman antar-sesi) serta menghadirkan grafik interaktif Recharts lengkap di panel Performa maupun Monitor Perangkat dengan mode kurva kenaikan Δ°C, filter 5m/15m/30m, toggle seri Baterai/CPU, dan scrubber Brush.',
    highlights: [
      'Menampilkan kenaikan temperatur (Δ°C) baterai dan CPU/SoC MediaTek Helio G96 / Dimensity 810 relatif terhadap awal rentang waktu 30 menit terakhir secara real-time',
      'Dilengkapi tombol toggle seri CPU & Baterai, tooltip detail per detik beserta delta kenaikan suhu, scrubber zoom Recharts Brush, serta integrasi penuh di sub-tab Monitor Perangkat',
    ],
  },
  // === v2.18 ===
  {
    id: 'v2.18-poco-gaming-booster-presets',
    version: 'v2.18',
    batchTitle: 'Preset Optimasi Khusus Gaming POCO M4 Pro (Helio G96 / Dimensity 810)',
    category: 'Optimasi & Layar',
    title: 'POCO M4 Pro Gaming Booster Presets & Skenario POCO Max Gaming Pro',
    description:
      'Menambahkan panel Preset Optimasi Khusus Gaming di tab Optimasi dengan 4 profil gaming terkurasi (Kompetitif MOBA/FPS 90Hz, Game Berat/Open-World GPU 720p, Gaming & Rekam Layar FHD+, serta Reset Harian) lengkap dengan pemilih game prioritas Android Game Mode API serta skenario 1-klik POCO Max Gaming Pro.',
    highlights: [
      'Menggabungkan kunci 90Hz, Fixed Performance Mode, MIUI Speed Mode, penghentian Memory Extension UFS, DND anti-lag, pemblokiran scan Wi-Fi/BLE, sm fstrim, serta Android Game Mode API (cmd game mode performance) untuk game populer',
      'Memungkinkan kustomisasi modul optimasi sebelum diterapkan 1-klik via WebUSB ADB maupun disalin menjadi skrip ADB siap pakai',
    ],
  },
  // === v2.17 ===
  {
    id: 'v2.17-custom-icon-and-wallpaper-upload',
    version: 'v2.17',
    batchTitle: 'Upload Ikon Menu Custom & Wallpaper Lengkap di Tema Generator',
    category: 'Optimasi & Layar',
    title: 'Upload Ikon Menu Custom & Gambar Wallpaper (Homescreen / Lockscreen)',
    description:
      'Menambahkan dukungan upload gambar wallpaper penuh (Homescreen dan Lockscreen terpisah) dengan mode Foto Asli 100% atau Blend AMOLED, serta pengunggah ikon menu kustom (satuan maupun banyak file sekaligus) yang otomatis diproses ke 192×192 PNG dan dibundel ke dalam paket tema .MTZ.',
    highlights: [
      'Menyediakan 10 slot ikon menu MIUI/HyperOS siap unggah (Telepon, Pesan, Browser, Kamera, Setelan, Galeri, File Saya, Tema, Keamanan, Musik) plus penambahan slot paket aplikasi kustom serta pilihan bentuk Squircle, Rounded, Lingkaran, atau Asli',
      'Menambahkan tab pratinjau Homescreen langsung di mockup ponsel agar pengguna dapat melihat susunan ikon kustom di atas gambar wallpaper yang diunggah sebelum memasang via USB atau mengekspor .MTZ',
    ],
  },
  // === v2.16 ===
  {
    id: 'v2.16-tema-generator-pro',
    version: 'v2.16',
    batchTitle: 'Peningkatan Tema Generator Studio Pro (HyperOS / MIUI)',
    category: 'Optimasi & Layar',
    title: 'Tema Generator Studio Pro: Preset 1-Klik, Ekstrak Foto, Pratinjau Control Center & .MTZ',
    description:
      'Meningkatkan Tema Generator Studio dengan 6 paket tema AMOLED siap pakai, generator harmoni acak, penyimpanan preset kustom lokal, ekstraksi palet warna otomatis dari foto pengguna, sakelar Dark/Light Mode via ADB, pratinjau interaktif Lockscreen & Control Center, serta arsip .MTZ yang kini menyertakan SystemUI dan Launcher XML.',
    highlights: [
      'Menambah 2 pola AMOLED baru (Cyber Hexagon Matrix & Horizon Prism), pemilihan warna dasar Pure OLED/Obsidian/Slate/Plum, slider intensitas glow, posisi monogram fleksibel, dan bingkai Edge AMOLED',
      'Menampilkan pratinjau ponsel ganda (Lockscreen & Control Center HyperOS) secara langsung serta inspeksi kode XML di dalam paket .MTZ sebelum ekspor',
    ],
  },
  // === v2.15 ===
  {
    id: 'v2.15-thermal-red-pulse-glow',
    version: 'v2.15',
    batchTitle: 'Indikator Denyut Merah (Pulse Glow) Suhu Tinggi',
    category: 'UI & Keamanan',
    title: 'Animasi Denyut Merah Otomatis pada Kartu Suhu SoC',
    description:
      'Menambahkan efek animasi denyut cahaya merah (pulse glow) pada kartu indikator suhu SoC dan banner peringatan di panel Performance Tweaks saat suhu melewati ambang batas kustom yang dipilih pengguna.',
    highlights: [
      'Mengubah bingkai dan cahaya kartu indikator suhu menjadi denyut merah berdenyut halus tiap 1,6 detik ketika ambang batas terlampaui',
      'Menghormati pengaturan prefers-reduced-motion sistem agar animasi otomatis dinonaktifkan bagi pengguna yang sensitif terhadap gerakan',
    ],
  },
  // === v2.14 ===
  {
    id: 'v2.14-custom-thermal-alert-threshold',
    version: 'v2.14',
    batchTitle: 'Ambang Batas Peringatan Suhu SoC Kustom',
    category: 'Optimasi & Layar',
    title: 'Pengaturan Ambang Batas Suhu Kustom Pemicu Peringatan Getar & Suara',
    description:
      'Menambahkan pengaturan ambang batas suhu kustom (36°C hingga 50°C per 0,5°C serta tombol cepat 38°C, 40°C, 42°C, 44°C, 45°C, dan 47°C) di panel Performance Tweaks agar pengguna dapat menentukan sendiri suhu pemicu alarm suara maupun getaran POCO M4 Pro.',
    highlights: [
      'Menyimpan preferensi batas suhu kustom secara otomatis dan menyinkronkannya ke sensor pemicu real-time, banner peringatan, serta garis referensi Recharts',
      'Menyesuaikan label posisi garis peringatan secara otomatis agar tetap terbaca jelas terhadap batas throttle 45°C',
    ],
  },
  // === v2.13 ===
  {
    id: 'v2.13-soc-thermal-42c-alert',
    version: 'v2.13',
    batchTitle: 'Peringatan Suara & Getar Otomatis Batas Suhu SoC 42°C',
    category: 'Optimasi & Layar',
    title: 'Alarm Suara & Getar Otomatis Saat Suhu SoC Melewati 42°C',
    description:
      'Menambahkan sistem peringatan dini otomatis di panel Grafik Histori Suhu SoC yang akan membunyikan nada Web Audio serta memicu getaran perangkat maupun motor haptic POCO M4 Pro via ADB ketika suhu SoC melewati batas 42,0°C selama pemantauan real-time.',
    highlights: [
      'Menyediakan pilihan mode peringatan fleksibel (Suara + Getar, Suara Saja, Getar Saja, atau Nonaktif) beserta tombol Tes Peringatan instan dan jeda anti-spam 12 detik',
      'Menampilkan garis referensi batas peringatan 42°C pada grafik Recharts serta banner peringatan suhu tinggi agar preset Thermal Throttle Guard dapat segera diaktifkan',
    ],
  },
  // === v2.12 ===
  {
    id: 'v2.12-soc-thermal-history-chart',
    version: 'v2.12',
    batchTitle: 'Grafik Histori Suhu SoC MediaTek Real-Time (Recharts)',
    category: 'Optimasi & Layar',
    title: 'Grafik Histori Pemantauan Suhu SoC Helio G96 / Dimensity 810 di Performance Tweaks',
    description:
      'Menambahkan grafik histori suhu SoC MediaTek Helio G96 (4G) dan Dimensity 810 (5G) secara real-time menggunakan Recharts langsung di panel Optimasi & Tweak Performa tepat di bawah profil preset gaming & Thermal Throttle Guard.',
    highlights: [
      'Menyajikan mode grafik ganda: Suhu SoC vs Baterai (°C) dengan ambang batas throttle 45°C serta perbandingan Suhu SoC terhadap Clock CPU Big/Little (MHz)',
      'Mendukung pemantauan live tiap 2 detik via sensor kernel /sys/class/thermal/thermal_zone*, filter rentang sampel, zoom Brush, sinkronisasi lintas tab, serta ekspor CSV',
    ],
  },
  // === v2.11 ===
  {
    id: 'v2.11-thermal-throttle-guard',
    version: 'v2.11',
    batchTitle: 'Preset 1-Klik Thermal Throttle Guard (Helio G96 / Dimensity 810)',
    category: 'Optimasi & Layar',
    title: 'Preset Satu-Klik Thermal Throttle Guard untuk Kontrol Suhu SoC MediaTek',
    description:
      'Menambahkan skenario satu-klik baru bernama Thermal Throttle Guard di tab Optimasi untuk menjaga kestabilan suhu SoC MediaTek Helio G96 dan Dimensity 810 pada POCO M4 Pro agar terhindar dari panas berlebih dan thermal throttling mendadak selama sesi gaming panjang.',
    highlights: [
      'Menonaktifkan boost CPU paksa (Fixed Performance Off & Speed Mode 0), memulihkan governor schedutil, Android Thermal Service, sensor thermal_zone MediaTek, serta pengawal thermal Xiaomi Joyose',
      'Membatasi layar ke 60Hz, mematikan RAM Extension UFS, Wi-Fi/BLE scan, dan proses latar belakang pemicu panas',
    ],
  },
  // === v2.10 ===
  {
    id: 'v2.10-custom-target-fps-limit',
    version: 'v2.10',
    batchTitle: 'Target FPS Kustom (60Hz / 90Hz / 120Hz) pada Floating HUD',
    category: 'Optimasi & Layar',
    title: 'Pengaturan Batas Target FPS Kustom (60Hz / 90Hz / 120Hz / Auto)',
    description:
      'Menambahkan pemilih batas target FPS kustom (Auto, 60Hz, 90Hz, 120Hz) langsung di Floating SurfaceFlinger FPS HUD yang tersinkronisasi otomatis dengan grafik Recharts, persentase pencapaian target, anggaran frame time (16.7ms / 11.1ms / 8.3ms), dan skor stabilitas sesi.',
    highlights: [
      'Menghitung otomatis persentase pencapaian target, selisih FPS terhadap target, dan persentase frame stabil (>=88% dari target terpilih)',
      'Menyesuaikan garis referensi, skala grafik sparkline, serta anggaran frame time Recharts secara real-time',
    ],
  },
  // === v2.9 ===
  {
    id: 'v2.9-extreme-gaming-optimization',
    version: 'v2.9',
    batchTitle: 'Preset 1-Klik Extreme Gaming Optimization POCO M4 Pro',
    category: 'Optimasi & Layar',
    title: 'Preset Satu-Klik Extreme Gaming Optimization & Pemulihan Lengkap',
    description:
      'Menambahkan skenario satu-klik baru bernama Extreme Gaming Optimization di tab Optimasi untuk otomatis menghentikan layanan latar belakang berat, membekukan app ter-cache, mengunci refresh rate 90Hz konsisten, dan mengaktifkan mode performa CPU/GPU (Fixed Performance Mode, MIUI Speed Mode & governor scaling) khusus POCO M4 Pro.',
    highlights: [
      'Menutup & membatasi aplikasi latar belakang berat (sosmed, marketplace, analitik MIUI & Joyose) sekaligus mengaktifkan cached_apps_freezer',
      'Mengunci refresh rate 90Hz, mengaktifkan Fixed Performance Mode + Speed Mode, serta mendukung pemulihan total 1-klik lewat Rollback Pabrik',
    ],
  },
  // === v2.8 ===
  {
    id: 'v2.8-recharts-fps-stability-chart',
    version: 'v2.8',
    batchTitle: 'Grafik Histori FPS Interaktif (Recharts Gaming Analyzer)',
    category: 'Optimasi & Layar',
    title: 'Grafik Recharts Interaktif untuk Analisis Stabilitas FPS, Frame Time & Thermal',
    description:
      'Menambahkan grafik histori FPS interaktif berbasis Recharts di panel Monitor Kesehatan dengan 3 mode tampilan (FPS & 1% Low, Frame Time & Jank, Korelasi FPS vs Suhu SoC), filter rentang sampel, slider zoom Brush, garis referensi 60/90 FPS, dan ringkasan persentase stabilitas gaming.',
    highlights: [
      'Menghitung otomatis persentase Stabilitas FPS, rata-rata FPS, 1% Low terendah, Frame Time rata-rata (ms), total Jank, dan puncak suhu SoC',
      'Mendukung zoom rentang waktu interaktif (Brush), tooltip detail tiap sampel, serta ekspor CSV langsung dari grafik',
    ],
  },
  // === v2.7 ===
  {
    id: 'v2.7-floating-surfaceflinger-fps',
    version: 'v2.7',
    batchTitle: 'Floating FPS Counter Real-Time (SurfaceFlinger Gaming)',
    category: 'Optimasi & Layar',
    title: 'Floating FPS Counter Real-Time & 1% Low via SurfaceFlinger ADB',
    description:
      'Menghadirkan HUD FPS melayang yang dapat digeser bebas di seluruh tab aplikasi dengan pembacaan frame SurfaceView/Window SurfaceFlinger langsung dari POCO M4 Pro, lengkap dengan metrik 1% Low FPS, Frame Time (ms), jank detector, ekspor laporan CSV, dan sakelar overlay refresh rate di layar HP.',
    highlights: [
      'Membaca layer game SurfaceView aktif secara otomatis via dumpsys SurfaceFlinger --list & --latency untuk akurasi FPS gaming & 1% Low',
      'Dilengkapi mode ringkas/detail, grafik batang 24 sampel real-time, rekam statistik sesi (Min/Avg/Maks), dan tombol Overlay Hz langsung di HP',
    ],
  },
  // === v2.6 ===
  {
    id: 'v2.6-warranty-imei-checker',
    version: 'v2.6',
    batchTitle: 'Cek Garansi Resmi & Validator IMEI POCO M4 Pro',
    category: 'Kontrol & Utilitas',
    title: 'Panel Cek Status Garansi Resmi, Audit SKU & Lookup IMEI Online',
    description:
      'Memeriksa IMEI 1/2 dan Serial Number perangkat langsung via WebUSB ADB (beserta tombol pintas *#06# ke HP), mengaudit SKU Indonesia (_id_global / garansi resmi 15 bulan) dan status kunci bootloader, serta memvalidasi checksum GSMA Luhn sebelum membuka portal verifikasi resmi Xiaomi Global dan Kemenperin RI.',
    highlights: [
      'Membaca IMEI1/IMEI2, Serial Number, SKU wilayah Indonesia, dan status bootloader Unlock/Locked langsung via ADB',
      'Dilengkapi validator 15 digit GSMA Luhn (TAC/SNR), tombol salin aman, dan tautan langsung ke portal verifikasi resmi Xiaomi, Kemenperin & IMEI.info',
    ],
  },
  // === v2.5 ===
  {
    id: 'v2.5-network-signal-guard',
    version: 'v2.5',
    batchTitle: 'Sinyal & Kuota, Backup Kontak .VCF, Audio/BT, Navigasi & Bundel Skrip',
    category: 'Kontrol & Utilitas',
    title: 'Inspektor Sinyal Seluler, Pita Wi-Fi & Kuota Data Per-Aplikasi',
    description:
      'Memantau kekuatan sinyal operator seluler (dBm & bar), pita Wi-Fi (2.4 GHz vs 5 GHz), kecepatan link Mbps, serta daftar aplikasi dengan trafik data tertinggi beserta tombol segarkan Wi-Fi 1-klik.',
    highlights: [
      'Membaca operator, tipe jaringan 4G/5G, SSID, RSSI, dan IP lokal perangkat secara langsung',
      'Menampilkan rincian unduh/unggah aplikasi terpasang untuk melacak pemakaian data berlebih',
    ],
  },
  {
    id: 'v2.5-contacts-vcf-backup',
    version: 'v2.5',
    batchTitle: 'Sinyal & Kuota, Backup Kontak .VCF, Audio/BT, Navigasi & Bundel Skrip',
    category: 'Backup & File',
    title: 'Ekspor Cadangan Kontak Telepon ke File .VCF (100% Offline)',
    description:
      'Menarik daftar nama, nomor telepon, dan email kontak dari perangkat via ADB menjadi satu file vCard standar (.vcf) siap impor ulang sebelum pindah Custom ROM atau reset pabrik.',
    highlights: [
      'Pratinjau daftar kontak lengkap langsung di tab Cadangan & File -> Kontak (.VCF)',
      'Format vCard 3.0 UTF-8 kompatibel dengan seluruh HP Android, MIUI & HyperOS',
    ],
  },
  {
    id: 'v2.5-audio-bt-tuner',
    version: 'v2.5',
    batchTitle: 'Sinyal & Kuota, Backup Kontak .VCF, Audio/BT, Navigasi & Bundel Skrip',
    category: 'Optimasi & Layar',
    title: 'Penyetel Audio, Volume Stream, Codec Bluetooth & Suara Sistem',
    description:
      'Mengatur level volume Media, Nada Dering, Alarm, Notifikasi, dan Panggilan langsung dari PC, memeriksa perangkat & codec Bluetooth (SBC/AAC/aptX/LDAC), serta sakelar suara sentuh/kunci layar.',
    highlights: [
      'Slider volume presisi per-stream tanpa perlu menyentuh tombol fisik HP',
      'Sakelar cepat suara sentuh menu, suara kunci layar, getar ketik, suara charger & dial tone',
    ],
  },
  {
    id: 'v2.5-nav-lock-shizuku-bundle',
    version: 'v2.5',
    batchTitle: 'Sinyal & Kuota, Backup Kontak .VCF, Audio/BT, Navigasi & Bundel Skrip',
    category: 'Kontrol & Utilitas',
    title: 'Kontrol Gestur & Layar Kunci, Asisten Shizuku & Skrip All-in-One',
    description:
      'Beralih mode navigasi Gestur vs 3-Tombol, pasang teks pesan pemilik di Layar Kunci, jalankan layanan Shizuku via WebUSB, serta unduh bundel skrip pemeliharaan All-in-One (.BAT / .SH).',
    highlights: [
      'Tombol cek status & aktivasi instan Shizuku (start.sh) tanpa repot mengetik perintah manual',
      'Bundel skrip All-in-One menggabungkan debloat, 90Hz, animasi 0.5x, Private DNS, Mode Gelap & TRIM',
    ],
  },

  // === v2.4 ===
  {
    id: 'v2.4-custom-rom-assistant',
    version: 'v2.4',
    batchTitle: 'Asisten Custom ROM & Tema Generator Studio',
    category: 'Kontrol & Utilitas',
    title: 'Asisten Kesiapan Custom ROM & Generator Skrip Flash (4G fleur / 5G evergreen)',
    description:
      'Memeriksa kesiapan instalasi Custom ROM secara langsung via ADB (codename, status Unlock Bootloader, Verified Boot, slot A/B, Dynamic Partitions & Anti-Rollback) serta menghasilkan skrip instalasi Fastboot & ADB Sideload (.BAT / .SH) siap pakai.',
    highlights: [
      'Mendukung metode ADB Sideload (AOSP/PixelOS/LineageOS), TWRP/OrangeFox ZIP, dan Fastboot Xiaomi.eu',
      'Tombol reboot cepat ke mode Fastboot/Bootloader & Recovery tanpa memodifikasi partisi berisiko langsung dari browser',
    ],
  },
  {
    id: 'v2.4-theme-generator-studio',
    version: 'v2.4',
    batchTitle: 'Asisten Custom ROM & Tema Generator Studio',
    category: 'Optimasi & Layar',
    title: 'Tema Generator Studio: Material You Monet, Wallpaper AMOLED & Paket .MTZ',
    description:
      'Mengkustomisasi palet warna sistem Material You (Monet) secara langsung lewat ADB, mendesain wallpaper AMOLED FHD+ 1080×2400 beresolusi penuh dengan pratinjau kanvas langsung, serta merakit arsip tema MIUI/HyperOS (.MTZ) siap impor.',
    highlights: [
      '6 preset warna aksen + pemilih hex kustom & 5 gaya kontras Monet langsung ke sistem Android/HyperOS',
      'Generator paket tema .MTZ (description.xml, theme_values.xml, wallpaper & pratinjau) dengan opsi unduh ke PC atau kirim langsung ke /sdcard/MIUI/theme/',
    ],
  },

  // === v2.3 ===
  {
    id: 'v2.3-idle-doze-guard',
    version: 'v2.3',
    batchTitle: 'Audit Doze Standby, Sapu Cache Global, Hardware Inspector, Mode Fokus & Locale',
    category: 'Privasi & Iklan',
    title: 'Audit Doze Whitelist & Penyedot Baterai Standby (Idle & Wakelock Guard)',
    description:
      'Memeriksa status Deep Doze sistem, daftar aplikasi yang bebas dari penghematan tidur, dan pemicu alarm wakeup terbanyak agar baterai HP tidak boros saat layar mati.',
    highlights: [
      'Hapus pengecualian Doze aplikasi pihak ketiga langsung via dumpsys deviceidle whitelist',
      'Tombol paksa masuk mode tidur Deep Doze secara instan maupun kembalikan ke normal',
    ],
  },
  {
    id: 'v2.3-global-cache-empty-sweeper',
    version: 'v2.3',
    batchTitle: 'Audit Doze Standby, Sapu Cache Global, Hardware Inspector, Mode Fokus & Locale',
    category: 'Backup & File',
    title: 'Sapu Bersih Cache Global & Folder Kosong (/sdcard)',
    description:
      'Memangkas seluruh berkas cache sementara di HP dalam sekali klik memakai pm trim-caches sambil menghitung selisih ruang kosong /data sebelum & sesudah pembersihan.',
    highlights: [
      'Memindai folder yatim piatu kosong di /sdcard tanpa menyentuh direktori berisi data',
      'Menghapus folder kosong secara aman dengan perintah rmdir tervalidasi',
    ],
  },
  {
    id: 'v2.3-hardware-deep-inspector',
    version: 'v2.3',
    batchTitle: 'Audit Doze Standby, Sapu Cache Global, Hardware Inspector, Mode Fokus & Locale',
    category: 'Kontrol & Utilitas',
    title: 'Inspektor Hardware Mendalam, Status Bootloader, zRAM & Tes Getar',
    description:
      'Membaca informasi sistem inti meliputi versi MIUI/HyperOS, Security Patch, chipset, status kunci Bootloader, Verified Boot, swap zRAM aktif, serta uptime perangkat.',
    highlights: [
      'Tombol Tes Motor Getar (350 ms) langsung lewat ADB untuk memeriksa fungsi haptic perangkat',
      'Menampilkan status Locked/Unlocked bootloader serta rincian pemakaian zRAM',
    ],
  },
  {
    id: 'v2.3-game-focus-mode',
    version: 'v2.3',
    batchTitle: 'Audit Doze Standby, Sapu Cache Global, Hardware Inspector, Mode Fokus & Locale',
    category: 'Optimasi & Layar',
    title: 'Mode Fokus Game & Anti-Gangguan (DND, Heads-Up Off & Brightness Lock)',
    description:
      'Profil konsentrasi 1-klik untuk mematikan banner notifikasi mengambang (heads-up), mengaktifkan Mode Jangan Ganggu (DND), dan mengunci kecerahan manual saat bermain game.',
    highlights: [
      'Membaca status langsung banner heads-up, DND, serta mode sensor kecerahan otomatis',
      'Dilengkapi tombol Kembalikan Normal dan tombol salin perintah ADB offline',
    ],
  },
  {
    id: 'v2.3-readability-and-locale',
    version: 'v2.3',
    batchTitle: 'Audit Doze Standby, Sapu Cache Global, Hardware Inspector, Mode Fokus & Locale',
    category: 'Optimasi & Layar',
    title: 'Penyetel Ukuran Font, Tema Gelap AMOLED & Bahasa Per-Aplikasi',
    description:
      'Mengatur skala font sistem (0.85x hingga 1.30x), memaksa Mode Gelap AMOLED di seluruh antarmuka, dan mengatur bahasa khusus untuk aplikasi tertentu (Android 13 / HyperOS).',
    highlights: [
      'Pintasan aplikasi populer untuk mengatur bahasa per-aplikasi seperti WhatsApp, Instagram, YouTube, TikTok & Shopee',
      'Opsi Mode Gelap / Terang / Otomatis lewat cmd uimode night tanpa perlu restart',
    ],
  },

  // === v2.2 ===
  {
    id: 'v2.2-install-source-guard',
    version: 'v2.2',
    batchTitle: 'Audit Sumber APK, Dual Apps Cleaner, Default Role, Demo Mode & Peluncur Intent',
    category: 'UI & Keamanan',
    title: 'Audit Sumber Instalasi & Sideload Asing (Package Installer Guard)',
    description:
      'Memindai asal sumber instalasi seluruh aplikasi pihak ketiga di POCO M4 Pro untuk membedakan aplikasi resmi Play Store, Xiaomi GetApps, dan sideload APK manual.',
    highlights: [
      'Filter cepat Semua, Sideload/Manual, GetApps, dan Google Play Store',
      'Tombol langsung Audit Izin AppOps dan + Debloat pada aplikasi mencurigakan',
    ],
  },
  {
    id: 'v2.2-dual-apps-cleaner',
    version: 'v2.2',
    batchTitle: 'Audit Sumber APK, Dual Apps Cleaner, Default Role, Demo Mode & Peluncur Intent',
    category: 'Optimasi & Layar',
    title: 'Pembersih Sisa Dual Apps & Multi-User Tersembunyi (--user 999)',
    description:
      'Mendeteksi profil user tersembunyi di MIUI/HyperOS seperti user 999 (XSpace / Dual Apps) beserta daftar paket yang masih tersimpan di dalamnya.',
    highlights: [
      'Hapus paket tertentu di profil Dual Apps (--user 999) atau hapus seluruh profil sekunder',
      'Melindungi profil User 0 utama agar tidak terhapus secara tidak sengaja',
    ],
  },
  {
    id: 'v2.2-default-role-manager',
    version: 'v2.2',
    batchTitle: 'Audit Sumber APK, Dual Apps Cleaner, Default Role, Demo Mode & Peluncur Intent',
    category: 'Kontrol & Utilitas',
    title: 'Manajer Aplikasi Default (Browser, Launcher, Telepon, SMS & Asisten)',
    description:
      'Memeriksa pemegang role aplikasi default aktif dan menggantinya langsung lewat ADB setelah menghapus browser atau aplikasi bawaan Xiaomi.',
    highlights: [
      'Pintasan cepat ke Chrome, Firefox, Brave, POCO Launcher, Nova, dan Google Phone/Messages',
      'Menjalankan cmd role add-role-holder dengan validasi Package ID ketat',
    ],
  },
  {
    id: 'v2.2-quick-display-demo',
    version: 'v2.2',
    batchTitle: 'Audit Sumber APK, Dual Apps Cleaner, Default Role, Demo Mode & Peluncur Intent',
    category: 'Optimasi & Layar',
    title: 'Kontrol Layar Cepat, Timeout, Rotasi & Demo Mode Status Bar Bersih',
    description:
      'Mengatur Screen Timeout (15 detik–30 menit), kecerahan layar manual, kunci rotasi otomatis, dan Mode Demo Status Bar (jam 12:00, baterai 100%, sinyal penuh).',
    highlights: [
      'Status bar langsung bersih tanpa ikon notifikasi berantakan saat screenshot atau rekam layar',
      'Pembacaan status layar & kecerahan perangkat secara langsung via settings get',
    ],
  },
  {
    id: 'v2.2-app-intent-launcher',
    version: 'v2.2',
    batchTitle: 'Audit Sumber APK, Dual Apps Cleaner, Default Role, Demo Mode & Peluncur Intent',
    category: 'Kontrol & Utilitas',
    title: 'Peluncur Aplikasi, Tautan Web & Dial Nomor dari PC',
    description:
      'Membuka aplikasi apa pun di layar HP, mengirim tautan https:// ke browser HP, atau membuka dialer kode cek IMEI (*#06#) langsung dari komputer.',
    highlights: [
      'Mendukung peluncuran package aplikasi, tautan web tervalidasi, dan kode dial',
      'Sangat praktis dipadukan dengan Mini Screen Mirroring & Keyboard PC → HP',
    ],
  },

  // === v2.1 ===
  {
    id: 'v2.1-popup-detective',
    version: 'v2.1',
    batchTitle: 'Detektif Pop-up, Monitor FPS/Thermal, File Jumbo, Audit Izin Spesial & Rekam MP4',
    category: 'Privasi & Iklan',
    title: 'Detektif Pop-up Iklan & Pelacak Aplikasi Aktif (Foreground Detective)',
    description:
      'Melacak secara langsung aplikasi apa yang sedang tampil di layar POCO M4 Pro beserta status izin overlay (tampil di atas aplikasi lain) untuk membongkar pelaku pop-up iklan misterius.',
    highlights: [
      'Mode Lacak Pop-up berkala tiap 2 detik untuk menangkap aplikasi nakal yang muncul mendadak',
      'Tombol 1-klik Force Stop, Cabut Overlay (SYSTEM_ALERT_WINDOW), Blokir Notif, dan + Debloat',
    ],
  },
  {
    id: 'v2.1-fps-thermal-monitor',
    version: 'v2.1',
    batchTitle: 'Detektif Pop-up, Monitor FPS/Thermal, File Jumbo, Audit Izin Spesial & Rekam MP4',
    category: 'Optimasi & Layar',
    title: 'Monitor FPS Game, Jank Frame & Suhu Thermal Real-Time',
    description:
      'Membaca estimasi FPS dan frame jank dari SurfaceFlinger bersamaan dengan suhu SoC, suhu baterai, target refresh rate layar, serta frekuensi clock CPU Little/Big secara langsung.',
    highlights: [
      'Mode pantau Live tiap 2,2 detik lengkap dengan grafik batang riwayat 14 sampel FPS terakhir',
      'Menampilkan hingga 8 zona sensor suhu thermal_zone perangkat untuk deteksi throttling',
    ],
  },
  {
    id: 'v2.1-large-file-hunter',
    version: 'v2.1',
    batchTitle: 'Detektif Pop-up, Monitor FPS/Thermal, File Jumbo, Audit Izin Spesial & Rekam MP4',
    category: 'Backup & File',
    title: 'Pemburu File Jumbo & Pemakan Memori Internal (/sdcard)',
    description:
      'Memindai seluruh penyimpanan internal /sdcard untuk menemukan 45 file berukuran terbesar melewati ambang >20, >50, >100, atau >250 MB secara instan.',
    highlights: [
      'Menampilkan folder asal dan ukuran tiap file dengan opsi Unduh ke PC sebelum menghapus',
      'Penghapusan file permanen langsung via USB ADB dilengkapi dialog konfirmasi keamanan',
    ],
  },
  {
    id: 'v2.1-special-access-audit',
    version: 'v2.1',
    batchTitle: 'Detektif Pop-up, Monitor FPS/Thermal, File Jumbo, Audit Izin Spesial & Rekam MP4',
    category: 'UI & Keamanan',
    title: 'Audit Izin Spesial: Aksesibilitas, Pembaca Notifikasi & Device Admin',
    description:
      'Mengaudit seluruh aplikasi yang memegang akses sensitif tingkat tinggi (Accessibility Services, Notification Listeners, dan Active Device Admin) langsung di tab Pembersih Izin.',
    highlights: [
      'Mendeteksi layanan yang membaca isi layar, menyadap OTP notifikasi, atau mengunci uninstall',
      'Tombol 1-klik Cabut Izin aman langsung melalui cmd notification, settings secure, dan dpm',
    ],
  },
  {
    id: 'v2.1-usb-screen-recorder',
    version: 'v2.1',
    batchTitle: 'Detektif Pop-up, Monitor FPS/Thermal, File Jumbo, Audit Izin Spesial & Rekam MP4',
    category: 'Kontrol & Utilitas',
    title: 'Perekam Layar USB Tanpa Aplikasi Tambahan (.MP4)',
    description:
      'Merekam aktivitas layar POCO M4 Pro langsung menggunakan perintah native screenrecord ADB dengan pilihan durasi, bitrate, dan resolusi lalu memutarnya di browser.',
    highlights: [
      'Pilihan durasi 10–60 detik, bitrate 4/8/12 Mbps, dan resolusi 720p atau asli FHD+',
      'Pratinjau pemutar video HTML5 langsung di browser beserta unduh otomatis file .MP4 ke PC',
    ],
  },

  // === v2.0 ===
  {
    id: 'v2.0-hidden-settings',
    version: 'v2.0',
    batchTitle: 'Menu Tersembunyi MIUI, App Diff, Mirror Touch & Wireless ADB',
    category: 'Kontrol & Utilitas',
    title: 'Peluncur Menu Tersembunyi MIUI & Android (Hidden Settings Launcher)',
    description:
      'Membuka menu sistem tersembunyi di MIUI/HyperOS langsung dari PC, termasuk Info Radio (*#*#4636#*#*) untuk kunci sinyal 4G/LTE Only dan penghemat baterai PowerKeeper.',
    highlights: [
      'Pintasan langsung ke Riwayat Notifikasi, Akses Penggunaan, Opsi Pengembang, dan Pengaturan Aplikasi AOSP',
      'Mendukung eksekusi 1-klik via WebUSB maupun salin perintah ADB shell',
    ],
  },
  {
    id: 'v2.0-app-diff-tracker',
    version: 'v2.0',
    batchTitle: 'Menu Tersembunyi MIUI, App Diff, Mirror Touch & Wireless ADB',
    category: 'Backup & File',
    title: 'Pemantau Perubahan Aplikasi Pasca-Update (App Diff Tracker)',
    description:
      'Merekam snapshot daftar aplikasi POCO M4 Pro dan membandingkannya dengan kondisi terbaru untuk melacak bloatware yang muncul kembali setelah pembaruan MIUI/HyperOS.',
    highlights: [
      'Menampilkan daftar aplikasi baru/muncul kembali (+ Debloat 1 klik) dan aplikasi yang terhapus (Pulihkan 1 klik)',
      'Menyimpan hingga 15 titik snapshot pembanding di penyimpanan lokal browser',
    ],
  },
  {
    id: 'v2.0-mini-screen-mirror',
    version: 'v2.0',
    batchTitle: 'Menu Tersembunyi MIUI, App Diff, Mirror Touch & Wireless ADB',
    category: 'Kontrol & Utilitas',
    title: 'Kontrol Layar & Sentuh dari PC (Mini Screen Mirroring)',
    description:
      'Menayangkan pratinjau layar POCO M4 Pro secara langsung di panel Kontrol & Terminal lengkap dengan interaksi klik untuk tap dan seret mouse untuk swipe.',
    highlights: [
      'Mode Live Mirror berkala tiap 1,8 detik serta 4 tombol geser cepat (Scroll Atas/Bawah, Geser Kiri/Kanan)',
      'Koordinat sentuh dipetakan otomatis menyesuaikan resolusi fisik maupun mode 720p',
    ],
  },
  {
    id: 'v2.0-wireless-adb',
    version: 'v2.0',
    batchTitle: 'Menu Tersembunyi MIUI, App Diff, Mirror Touch & Wireless ADB',
    category: 'WebUSB & Inti',
    title: 'Pengaktif Wireless ADB via Wi-Fi (adb tcpip)',
    description:
      'Mengaktifkan port debugging TCP/IP langsung melalui WebUSB saat kabel tersambung beserta deteksi otomatis IP Wi-Fi (wlan0) dan perintah adb connect siap salin.',
    highlights: [
      'Mendukung kustomisasi port TCP/IP (default 5555) dengan satu klik',
      'Otomatis membaca alamat IP Wi-Fi HP dan menyiapkan perintah adb connect <IP>:<port>',
    ],
  },
  {
    id: 'v2.0-system-fixer-ping',
    version: 'v2.0',
    batchTitle: 'Menu Tersembunyi MIUI, App Diff, Mirror Touch & Wireless ADB',
    category: 'Optimasi & Layar',
    title: 'Perbaikan Cepat Play Store, Galeri, MIUI Core & Tes Latensi Ping',
    description:
      'Kumpulan aksi perbaikan cepat untuk mengatasi unduhan Play Store macet, file media belum terbaca di Galeri, sinkronisasi jam NTP, serta tes ping langsung dari HP.',
    highlights: [
      'Pemulihan darurat komponen inti MIUI (anti-bootloop) tanpa menghapus data',
      'Alat tes latensi ping & resolusi DNS langsung dari antarmuka jaringan ponsel',
    ],
  },

  // === v1.9.1 ===
  {
    id: 'v1.9.1-usb-steps-popup',
    version: 'v1.9.1',
    batchTitle: 'Panduan Pop-up Langkah Koneksi USB',
    category: 'WebUSB & Inti',
    title: 'Pop-up Step-by-Step Otomatis Saat HP Terhubung USB',
    description:
      'Menampilkan jendela pop-up berisi tahapan koneksi WebUSB ADB secara langsung (pilih perangkat, otorisasi RSA layar HP, pindai paket & sensor) hingga panduan langkah lanjutan setelah terhubung.',
    highlights: [
      'Deteksi otomatis saat kabel USB perangkat dicolokkan ke browser yang mendukung WebUSB',
      'Pintasan langsung ke Backup APK, Hapus Bloatware, Blokir Iklan, dan Optimasi setelah terhubung',
    ],
  },

  // === v1.9 ===
  {
    id: 'v1.9-live-logcat',
    version: 'v1.9',
    batchTitle: 'Diagnostik Lanjutan, Skenario & Mode Offline PWA',
    category: 'Kontrol & Utilitas',
    title: 'Live Logcat & Pelacak Crash / ANR Real-Time',
    description:
      'Memantau log sistem Android langsung via WebUSB dengan filter level Error/Fatal/Crash, pencarian paket, pembersihan buffer, serta ekspor log ke .TXT.',
    highlights: [
      'Deteksi otomatis indikasi FATAL EXCEPTION, ANR, dan proses force close',
      'Mode Live Auto-Refresh setiap 2,5 detik atau pengambilan snapshot manual',
    ],
  },
  {
    id: 'v1.9-battery-diagnostics',
    version: 'v1.9',
    batchTitle: 'Diagnostik Lanjutan, Skenario & Mode Offline PWA',
    category: 'Kontrol & Utilitas',
    title: 'Audit Kesehatan Baterai, Siklus Pengisian & Top Drain Apps',
    description:
      'Membaca estimasi kapasitas baterai asli (mAh vs 5.000 mAh desain), siklus cas, arus mA/Watt, dan daftar aplikasi paling banyak mengonsumsi daya.',
    highlights: [
      'Pembacaan charge_counter, cycle_count, dan arus cas secara langsung',
      'Aksi 1-klik Batasi Background untuk aplikasi yang paling boros baterai',
    ],
  },
  {
    id: 'v1.9-scenarios-appops',
    version: 'v1.9',
    batchTitle: 'Diagnostik Lanjutan, Skenario & Mode Offline PWA',
    category: 'Optimasi & Layar',
    title: 'Profil Skenario 1-Klik, Rollback Total & Audit AppOps Per Aplikasi',
    description:
      'Menambahkan paket profil Gaming Turnamen, Hemat Baterai Ekstrem, Harian Ringkas, Rollback Pabrik, serta pemeriksa langsung 13 izin AppOps per aplikasi.',
    highlights: [
      'Pemulihan 1-klik untuk mengembalikan layar, DPI, animasi, Doze & DNS ke default',
      'Tambahan aturan AppOps untuk Wake Lock, Background, Clipboard, dan Overlay',
    ],
  },
  {
    id: 'v1.9-pwa-offline',
    version: 'v1.9',
    batchTitle: 'Diagnostik Lanjutan, Skenario & Mode Offline PWA',
    category: 'UI & Keamanan',
    title: 'Dukungan Aplikasi Offline (PWA Standalone Installable)',
    description:
      'POCO M4 Pro Debloater kini dapat dipasang sebagai aplikasi standalone di desktop maupun perangkat mobile serta tetap berfungsi saat offline.',
    highlights: [
      'Service Worker precache untuk seluruh aset UI dan ikon POCO Debloat',
      'Tombol Pasang App terintegrasi di header beserta indikator mode offline',
    ],
  },

  // === v1.8 ===
  {
    id: 'v1.8-app-lock-pin',
    version: 'v1.8',
    batchTitle: 'Keamanan & Perlindungan Aplikasi',
    category: 'UI & Keamanan',
    title: 'Kunci PIN Aplikasi & Auto-Lock Kriptografis (PBKDF2-SHA256)',
    description:
      'Melindungi akses WebUSB ADB, terminal shell, dan gudang cadangan lokal dengan layar kunci PIN yang di-hash PBKDF2-SHA256 dan penguncian otomatis saat browser diam.',
    highlights: [
      'Hash PIN menggunakan 120.000 iterasi PBKDF2-SHA256 dengan salt acak 16-byte',
      'Jeda tunggu otomatis anti-brute-force serta opsi Auto-Lock 3, 5, atau 15 menit',
    ],
  },
  {
    id: 'v1.8-rsa-strict-guard',
    version: 'v1.8',
    batchTitle: 'Keamanan & Perlindungan Aplikasi',
    category: 'UI & Keamanan',
    title: 'Manajemen Kunci RSA WebUSB & Mode Ketat Terminal ADB',
    description:
      'Menampilkan sidik jari SHA-256 kunci RSA WebUSB serta fitur putar/reset kunci dan pemblokir perintah destruktif di Terminal ADB Shell.',
    highlights: [
      'Putar atau hapus kunci RSA WebUSB agar sesi komputer bersama mudah dicabut',
      'Mode Ketat memblokir perintah berisiko seperti dd, mkfs, wipe, reboot EDL, dan su',
    ],
  },
  {
    id: 'v1.8-input-sanitization',
    version: 'v1.8',
    batchTitle: 'Keamanan & Perlindungan Aplikasi',
    category: 'UI & Keamanan',
    title: 'Validasi Ketat Skrip, Impor JSON, CSV & Pembersihan Darurat',
    description:
      'Memperketat validasi Package ID, path APK, DNS hostname, netralisasi formula CSV, sanitasi impor profil JSON, serta tombol hapus seluruh data lokal darurat.',
    highlights: [
      'Menyaring skema profil JSON dan mencegah injeksi perintah pada skrip .bat / .sh',
      'Tombol pembersihan darurat untuk menghapus cadangan IndexedDB, kunci RSA, dan log lokal',
    ],
  },

  // === v1.7 ===
  {
    id: 'v1.7-ram-audit',
    version: 'v1.7',
    batchTitle: 'Audit Proses, Kontrol HP & DNS Lanjutan',
    category: 'Kontrol & Utilitas',
    title: 'Audit Proses Aktif & Konsumsi RAM (Live Top Processes)',
    description:
      'Memindai 25 proses teratas yang paling banyak memakan memori lewat dumpsys meminfo langsung dari Monitor HP & Daya.',
    highlights: [
      'Menampilkan nama aplikasi, package ID, PID, dan pemakaian RAM (MB)',
      'Aksi cepat Force Stop, Batasi Background, dan Tambah ke Debloat',
    ],
  },
  {
    id: 'v1.7-gaming-res',
    version: 'v1.7',
    batchTitle: 'Audit Proses, Kontrol HP & DNS Lanjutan',
    category: 'Optimasi & Layar',
    title: 'Mode Resolusi Layar Gaming (HD+ 720×1600 vs FHD+)',
    description:
      'Menurunkan resolusi layar sementara ke HD+ untuk meringankan beban GPU saat bermain game berat dan menghemat baterai.',
    highlights: [
      'Deteksi resolusi fisik & override aktif via wm size',
      'Satu klik beralih ke 720p atau Reset FHD+ bawaan',
    ],
  },
  {
    id: 'v1.7-system-tweaks',
    version: 'v1.7',
    batchTitle: 'Audit Proses, Kontrol HP & DNS Lanjutan',
    category: 'Optimasi & Layar',
    title: 'UFS 2.2 Trim, Kompilasi ART, Wi-Fi/BLE Scan Off & Stay Awake',
    description:
      'Empat tweak sistem tambahan untuk menjaga kecepatan penyimpanan internal, respons aplikasi setelah update, dan efisiensi daya.',
    highlights: [
      'sm fstrim & cmd package bg-dexopt-job non-root',
      'Nonaktifkan pemindaian Wi-Fi & Bluetooth latar belakang',
    ],
  },
  {
    id: 'v1.7-remote-input',
    version: 'v1.7',
    batchTitle: 'Audit Proses, Kontrol HP & DNS Lanjutan',
    category: 'Kontrol & Utilitas',
    title: 'Keyboard PC → HP & Tombol Navigasi Virtual',
    description:
      'Mengirim teks atau kata sandi panjang dari keyboard komputer langsung ke kolom input aktif di layar POCO M4 Pro.',
    highlights: [
      'Tombol virtual Home, Back, Recent Apps, Power, Volume, Play/Pause, dan Notifikasi',
      'Mendukung mode langsung WebUSB maupun salin perintah offline',
    ],
  },
  {
    id: 'v1.7-adb-terminal',
    version: 'v1.7',
    batchTitle: 'Audit Proses, Kontrol HP & DNS Lanjutan',
    category: 'Kontrol & Utilitas',
    title: 'Terminal ADB Shell Interaktif di Browser',
    description:
      'Menjalankan perintah adb shell kustom langsung dari browser tanpa perlu membuka terminal atau Command Prompt terpisah.',
    highlights: [
      'Tombol contoh perintah cepat (getprop, wm size, dumpsys battery, IP Wi-Fi)',
      'Riwayat output monospace lengkap dengan konfirmasi perintah berbahaya',
    ],
  },
  {
    id: 'v1.7-export-inventory',
    version: 'v1.7',
    batchTitle: 'Audit Proses, Kontrol HP & DNS Lanjutan',
    category: 'Backup & File',
    title: 'Ekspor Daftar Aplikasi Terpasang (.CSV & .TXT)',
    description:
      'Mengekspor seluruh daftar aplikasi pengguna dan sistem di POCO M4 Pro lengkap dengan nama, tipe, status kurasi, dan lokasi path APK.',
    highlights: [
      'Mendukung format spreadsheet .CSV dan laporan teks .TXT',
      'Mengambil path file APK secara otomatis melalui pm list packages -f',
    ],
  },
  {
    id: 'v1.7-dns-network',
    version: 'v1.7',
    batchTitle: 'Audit Proses, Kontrol HP & DNS Lanjutan',
    category: 'Privasi & Iklan',
    title: 'Pilihan Penyedia Private DNS & Cek Status Jaringan HP',
    description:
      'Memilih penyedia Private DNS pemblokir iklan/malware dan mengecek IP Wi-Fi serta konfigurasi DNS aktif di ponsel.',
    highlights: [
      'Pilihan AdGuard DNS, Cloudflare Security, Quad9, AdGuard Family, dan NextDNS kustom',
      'Opsi mematikan DNS Pribadi dan cek status jaringan langsung via USB',
    ],
  },

  // === v1.6 ===
  {
    id: 'v1.6-confirm-modal',
    version: 'v1.6',
    batchTitle: 'Keamanan Tindakan & Umpan Balik Proses',
    category: 'UI & Keamanan',
    title: 'Popup Konfirmasi Global Sebelum Setiap Tindakan',
    description:
      'Mencegah kesalahan klik dengan dialog konfirmasi khusus sebelum menjalankan eksekusi debloat, transfer file, backup, atau perintah sistem.',
    highlights: [
      'Ringkasan target paket, file, atau perintah ADB ditampilkan sebelum disetujui',
      'Mode peringatan merah untuk tindakan berisiko seperti hapus permanen atau reboot',
    ],
  },
  {
    id: 'v1.6-process-notif',
    version: 'v1.6',
    batchTitle: 'Keamanan Tindakan & Umpan Balik Proses',
    category: 'UI & Keamanan',
    title: 'Notifikasi Proses Real-Time (Mulai, Dalam Proses, Selesai)',
    description:
      'Memberikan informasi status langsung dalam tiga tahap untuk setiap aksi yang sedang berlangsung maupun yang telah selesai.',
    highlights: [
      'Progress bar dinamis dengan persentase dan keterangan langkah aktif',
      'Status akhir berhasil atau gagal yang jelas tanpa mengganggu area kerja',
    ],
  },

  // === v1.5 ===
  {
    id: 'v1.5-file-browser',
    version: 'v1.5',
    batchTitle: 'Transfer File HP ↔ Komputer',
    category: 'Backup & File',
    title: 'Penjelajah Memori Internal HP (/sdcard) & Folder Cepat',
    description:
      'Menelusuri folder media dan dokumen di POCO M4 Pro langsung dari browser sebelum memindahkan data ke komputer.',
    highlights: [
      'Akses pintasan DCIM, Pictures, Download, WhatsApp, Movies, dan Documents',
      'Pemindaian kapasitas masing-masing folder utama dalam satuan MB/GB',
    ],
  },
  {
    id: 'v1.5-file-transfer',
    version: 'v1.5',
    batchTitle: 'Transfer File HP ↔ Komputer',
    category: 'Backup & File',
    title: 'Transfer File Dua Arah & Arsip Folder .TAR (HP ↔ PC)',
    description:
      'Menyalin file satuan atau banyak item sekaligus antara penyimpanan internal HP dan komputer via kabel USB ADB.',
    highlights: [
      'Unduh file terpilih ke PC atau arsipkan banyak folder menjadi satu file .tar',
      'Kirim file dari PC ke folder target HP dan ekstrak arsip .tar kembali ke /sdcard',
    ],
  },

  // === v1.4 ===
  {
    id: 'v1.4-device-monitor',
    version: 'v1.4',
    batchTitle: 'Monitor Kesehatan, Pembersih Log & Sideloader',
    category: 'Kontrol & Utilitas',
    title: 'Monitor Kesehatan Perangkat, Kontrol Daya & Screenshot USB',
    description:
      'Membaca metrik sensor perangkat keras POCO M4 Pro secara langsung serta menangkap layar tanpa menekan tombol fisik.',
    highlights: [
      'Pantau persentase baterai, suhu (°C), voltase, RAM bebas, dan penyimpanan /data',
      'Tombol reboot Normal/Recovery/Fastboot dan tangkapan layar PNG instan',
    ],
  },
  {
    id: 'v1.4-junk-cleaner',
    version: 'v1.4',
    batchTitle: 'Monitor Kesehatan, Pembersih Log & Sideloader',
    category: 'Optimasi & Layar',
    title: 'Pembersih Log Debug MIUI/MediaTek & Folder Sisa Aplikasi',
    description:
      'Menemukan folder log tersembunyi dan folder data yatim yang membebani ruang penyimpanan setelah aplikasi dihapus.',
    highlights: [
      'Memindai MIUI/debug_log, mtklog, debuglogger, ramdump, dan /sdcard/Android/data',
      'Tersedia juga generator skrip pembersih log offline (.bat / .sh)',
    ],
  },
  {
    id: 'v1.4-batch-sideloader',
    version: 'v1.4',
    batchTitle: 'Monitor Kesehatan, Pembersih Log & Sideloader',
    category: 'Kontrol & Utilitas',
    title: 'Batch APK Sideloader & Daftar Pengganti Aplikasi Bersih',
    description:
      'Menginstal banyak file .apk dari komputer ke HP secara berurutan serta rekomendasi alternatif aplikasi tanpa iklan.',
    highlights: [
      'Instal banyak APK sekaligus dengan laporan sukses/gagal per file',
      'Kurasi pengganti Mi Browser, Mi Video, Mi Music, Cleaner, dan Mi Notes',
    ],
  },

  // === v1.3 ===
  {
    id: 'v1.3-live-inspector',
    version: 'v1.3',
    batchTitle: 'Inspeksi Aplikasi Langsung, DPI & Izin',
    category: 'Kontrol & Utilitas',
    title: 'Pemindai Semua Aplikasi HP (Live App Inspector)',
    description:
      'Menampilkan seluruh aplikasi pengguna dan sistem yang terpasang di perangkat dengan kontrol proses per aplikasi.',
    highlights: [
      'Filter Aplikasi Pengguna, Aplikasi Sistem, atau Semua Paket',
      'Aksi cepat Force Stop, Hapus Cache Aman, Batasi Background, dan Backup APK',
    ],
  },
  {
    id: 'v1.3-dpi-90hz',
    version: 'v1.3',
    batchTitle: 'Inspeksi Aplikasi Langsung, DPI & Izin',
    category: 'Optimasi & Layar',
    title: 'Penyesuaian DPI Layar & Kunci Refresh Rate 90Hz',
    description:
      'Mengatur kerapatan piksel layar (360–480 DPI) sesuai kenyamanan mata serta mengunci layar POCO M4 Pro di 90Hz.',
    highlights: [
      'Preset DPI populer (360, 392, 440 bawaan, 480) dan slider presisi',
      'Perintah konsisten user_refresh_rate, min_refresh_rate, dan peak_refresh_rate 90Hz',
    ],
  },
  {
    id: 'v1.3-bg-appops',
    version: 'v1.3',
    batchTitle: 'Inspeksi Aplikasi Langsung, DPI & Izin',
    category: 'Privasi & Iklan',
    title: 'Pembatas Background & Pembersih Izin Massal (AppOps Guard)',
    description:
      'Membatasi aplikasi boros baterai di latar belakang dan mencabut izin sensitif secara massal tanpa root.',
    highlights: [
      'Pindahkan aplikasi ke standby-bucket restricted & matikan RUN_IN_BACKGROUND',
      'Cabut izin notifikasi promo, lokasi latar belakang, kamera/mikrofon, dan kontak',
    ],
  },

  // === v1.2 ===
  {
    id: 'v1.2-apk-vault',
    version: 'v1.2',
    batchTitle: 'Gudang Cadangan Lokal & Pemulihan',
    category: 'Backup & File',
    title: 'Backup & Restore APK Lokal Otomatis (IndexedDB Browser)',
    description:
      'Menarik file APK (termasuk split APK) sebelum aplikasi dihapus agar dapat dipulihkan kembali kapan saja meski offline.',
    highlights: [
      'Opsi auto-backup APK sebelum menjalankan Uninstall Debloat',
      'Mendukung impor file .apk dari PC dan penginstalan ulang via WebUSB atau skrip',
    ],
  },
  {
    id: 'v1.2-data-profile',
    version: 'v1.2',
    batchTitle: 'Gudang Cadangan Lokal & Pemulihan',
    category: 'Backup & File',
    title: 'Backup Data Aplikasi (.TAR) & Ekspor/Impor Profil (.JSON)',
    description:
      'Mengarsipkan folder eksternal aplikasi serta menyimpan konfigurasi debloat Anda ke file profil JSON yang portabel.',
    highlights: [
      'Arsipkan Android/data, media, dan obb menjadi satu file .tar lokal',
      'Simpan dan pulihkan daftar paket pilihan, paket kustom, dan progres checklist iklan',
    ],
  },

  // === v1.1 ===
  {
    id: 'v1.1-ad-checklist',
    version: 'v1.1',
    batchTitle: 'Pembersihan Iklan & Optimasi Dasar',
    category: 'Privasi & Iklan',
    title: 'Checklist Hapus Total Iklan MIUI & HyperOS',
    description:
      'Panduan terstruktur mematikan sakelar rekomendasi dan pelacakan iklan di aplikasi sistem Xiaomi.',
    highlights: [
      'Mencakup pencabutan MSA, System Daemon, Security, File Manager, Themes, dan Launcher',
      'Progres checklist tersimpan otomatis di penyimpanan lokal browser',
    ],
  },
  {
    id: 'v1.1-anim-extm',
    version: 'v1.1',
    batchTitle: 'Pembersihan Iklan & Optimasi Dasar',
    category: 'Optimasi & Layar',
    title: 'Skala Animasi 0.5x, Matikan Memory Extension & Trim Cache',
    description:
      'Kumpulan tweak utama agar navigasi MIUI/HyperOS lebih responsif dan bebas micro-stutter akibat swap RAM virtual.',
    highlights: [
      'Mempercepat animasi jendela/transisi menjadi 0.5x dan membersihkan cache sistem',
      'Menghentikan pengumpulan log upload diagnostik MIUI',
    ],
  },

  // === v1.0 ===
  {
    id: 'v1.0-webusb-script',
    version: 'v1.0',
    batchTitle: 'Rilis Awal POCO M4 Pro Debloater',
    category: 'WebUSB & Inti',
    title: 'Koneksi WebUSB ADB Langsung & Generator Skrip (.BAT / .SH)',
    description:
      'Menjalankan perintah ADB langsung dari browser Chrome/Edge atau mengunduh skrip siap pakai untuk Windows, macOS, dan Linux.',
    highlights: [
      'Handshake WebUSB ADB lengkap dengan otorisasi RSA di browser',
      'Mendukung mode Uninstall (User 0), Disable, dan Restore paket sistem',
    ],
  },
  {
    id: 'v1.0-curated-db',
    version: 'v1.0',
    batchTitle: 'Rilis Awal POCO M4 Pro Debloater',
    category: 'WebUSB & Inti',
    title: 'Kurasi Paket POCO M4 Pro 4G & 5G Anti-Bootloop',
    description:
      'Katalog paket teruji khusus chipset Helio G96 (fleur/miel) dan Dimensity 810 (evergreen) dengan pengunci Zona Kritis.',
    highlights: [
      'Profil cepat Hapus Iklan & Pelacak, Ringan Harian, dan Performa Gaming',
      'Perkiraan penghematan RAM otomatis, tambah paket manual, dan log konsol eksekusi',
    ],
  },
];
