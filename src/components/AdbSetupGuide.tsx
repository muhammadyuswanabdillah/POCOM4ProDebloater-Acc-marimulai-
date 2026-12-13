import React from 'react';
import { Usb, Terminal, Smartphone, ShieldCheck } from 'lucide-react';

export const AdbSetupGuide: React.FC = () => {
  return (
    <div className="space-y-6">
      <div className="bg-[#12161F] border border-slate-800/90 rounded-xl p-6 space-y-6">
        <div className="pb-5 border-b border-slate-800/80">
          <h1 className="text-xl sm:text-2xl font-display font-bold text-slate-50">
            Panduan Koneksi ADB (Semua HP Android)
          </h1>
          <p className="text-sm text-slate-300 mt-1 max-w-2xl">
            Ikuti langkah berikut untuk menyiapkan HP Android Anda (Samsung, OPPO/Realme, vivo/iQOO, Infinix/Tecno, Xiaomi/POCO/Redmi, hingga Google Pixel) sebelum menjalankan pembersihan via WebUSB atau skrip komputer.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {/* Step 1 */}
          <div className="border border-slate-800 bg-[#0D1018] rounded-xl p-5 space-y-3">
            <div className="flex items-center gap-2.5 text-slate-100 font-semibold text-sm">
              <Smartphone className="w-4 h-4 text-amber-400 shrink-0" />
              <span>01. Aktifkan Opsi Pengembang (Sesuai Merek)</span>
            </div>
            <ol className="text-xs text-slate-300 space-y-2 list-decimal list-inside leading-relaxed">
              <li>
                Buka <span className="font-medium text-slate-100">Setelan → Tentang ponsel</span> (di Samsung: <span className="font-medium text-slate-100">Informasi perangkat lunak</span>).
              </li>
              <li>
                Ketuk 7 kali pada: <span className="font-medium text-slate-100">Nomor build / Build number</span> (Samsung/Pixel/AOSP), <span className="font-medium text-slate-100">Versi / Nomor kompilasi</span> (OPPO/Realme/vivo/Infinix), atau <span className="font-medium text-slate-100">Versi MIUI / HyperOS</span> (Xiaomi/POCO/Redmi).
              </li>
              <li>
                Masuk ke <span className="font-medium text-slate-100">Setelan → Sistem / Setelan tambahan → Opsi pengembang</span>.
              </li>
            </ol>
          </div>

          {/* Step 2 */}
          <div className="border border-slate-800 bg-[#0D1018] rounded-xl p-5 space-y-3">
            <div className="flex items-center gap-2.5 text-slate-100 font-semibold text-sm">
              <Usb className="w-4 h-4 text-amber-400 shrink-0" />
              <span>02. Nyalakan USB Debugging</span>
            </div>
            <ol className="text-xs text-slate-300 space-y-2 list-decimal list-inside leading-relaxed">
              <li>
                Di dalam <span className="font-medium text-slate-100">Opsi pengembang</span>, aktifkan sakelar <span className="font-medium text-slate-100">USB Debugging</span>.
              </li>
              <li>
                Khusus <span className="font-medium text-slate-100">Xiaomi/POCO</span>: aktifkan juga <span className="font-medium text-slate-100">Debugging USB (Setelan keamanan)</span>. Khusus <span className="font-medium text-slate-100">OPPO/Realme</span>: aktifkan <span className="font-medium text-slate-100">Nonaktifkan pemantauan izin</span> bila muncul error izin.
              </li>
              <li>
                Sambungkan kabel USB ke komputer (mode <span className="font-medium text-slate-100">Transfer File / MTP</span>), lalu ketuk <span className="font-medium text-slate-100">Izinkan</span> saat pop-up RSA muncul di layar HP.
              </li>
            </ol>
          </div>

          {/* Step 3 */}
          <div className="border border-slate-800 bg-[#0D1018] rounded-xl p-5 space-y-3">
            <div className="flex items-center gap-2.5 text-slate-100 font-semibold text-sm">
              <Terminal className="w-4 h-4 text-amber-400 shrink-0" />
              <span>03. Cara Pakai WebUSB vs Skrip .BAT/.SH</span>
            </div>
            <div className="text-xs text-slate-300 space-y-2 leading-relaxed">
              <p>
                <span className="font-semibold text-slate-100">Metode WebUSB (Tanpa Instalasi):</span> Klik tombol <span className="font-medium text-amber-300">Hubungkan USB</span> di pojok kanan atas menggunakan browser Chrome atau Edge. Jika muncul error &ldquo;Port USB sedang dipakai&rdquo;, jalankan <code className="font-mono bg-[#07090D] border border-slate-800 px-1.5 py-0.5 rounded text-amber-300">adb kill-server</code> di terminal komputer Anda terlebih dahulu.
              </p>
              <p>
                <span className="font-semibold text-slate-100">Metode Skrip Offline:</span> Unduh file <code className="font-mono bg-[#07090D] border border-slate-800 px-1.5 py-0.5 rounded text-amber-300">.bat</code> (Windows) atau <code className="font-mono bg-[#07090D] border border-slate-800 px-1.5 py-0.5 rounded text-amber-300">.sh</code> (Mac/Linux), letakkan di folder <em>Android Platform-Tools</em>, lalu jalankan langsung dengan klik dua kali.
              </p>
            </div>
          </div>

          {/* Step 4 */}
          <div className="border border-slate-800 bg-[#0D1018] rounded-xl p-5 space-y-3">
            <div className="flex items-center gap-2.5 text-slate-100 font-semibold text-sm">
              <ShieldCheck className="w-4 h-4 text-amber-400 shrink-0" />
              <span>04. Debloat Tanpa PC (Via LADB / Wireless Debugging)</span>
            </div>
            <ol className="text-xs text-slate-300 space-y-2 list-decimal list-inside leading-relaxed">
              <li>
                Hubungkan HP Android ke Wi-Fi, buka <span className="font-medium text-slate-100">Opsi pengembang → Wireless debugging</span> (Android 11+).
              </li>
              <li>
                Gunakan aplikasi terminal lokal seperti <span className="font-medium text-slate-100">LADB</span> atau <span className="font-medium text-slate-100">Shizuku + Termux</span> untuk melakukan pairing lewat kode 6 digit di layar split-screen.
              </li>
              <li>
                Klik tombol <span className="font-medium text-amber-300">Salin LADB (Tanpa PC)</span> pada panel eksekusi, lalu tempel dan jalankan langsung dari HP Anda.
              </li>
            </ol>
          </div>
        </div>
      </div>
    </div>
  );
};
