import React from 'react';
import { CheckCircle2, Circle, Copy, Check, Play } from 'lucide-react';
import { AD_SETTINGS_CHECKLIST } from '../data/pocoPackages';

interface AdRemovalGuideProps {
  completedSteps: string[];
  onToggleStep: (id: string) => void;
  isUsbConnected: boolean;
  onApplyAdGuardDns: () => void;
  isApplyingDns: boolean;
}

export const AdRemovalGuide: React.FC<AdRemovalGuideProps> = ({
  completedSteps,
  onToggleStep,
  isUsbConnected,
  onApplyAdGuardDns,
  isApplyingDns,
}) => {
  const [copiedDns, setCopiedDns] = React.useState(false);

  const dnsCommands = [
    'adb shell settings put global private_dns_mode hostname',
    'adb shell settings put global private_dns_specifier dns.adguard-dns.com',
  ].join('\n');

  const handleCopyDns = async () => {
    try {
      await navigator.clipboard.writeText(dnsCommands);
      setCopiedDns(true);
      setTimeout(() => setCopiedDns(false), 2000);
    } catch {
      // Ignore clipboard failure
    }
  };

  return (
    <div className="space-y-6">
      <div className="bg-[#12161F] border border-slate-800/90 rounded-xl p-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-5 border-b border-slate-800/80">
          <div>
            <h1 className="text-xl sm:text-2xl font-display font-bold text-slate-50">
              Checklist Hapus Total Iklan MIUI &amp; HyperOS
            </h1>
            <p className="text-sm text-slate-300 mt-1 max-w-2xl">
              Selain menghapus paket <span className="font-mono text-amber-300">com.miui.msa.global</span> lewat ADB, beberapa aplikasi bawaan tetap menyimpan sakelar rekomendasi di pengaturannya. Tandai langkah di bawah setelah selesai diterapkan di POCO M4 Pro Anda.
            </p>
          </div>
          <div className="text-right shrink-0">
            <div className="text-xs text-slate-400">Progres Pengaturan</div>
            <div className="text-2xl font-display font-bold text-amber-400 tabular-nums">
              {completedSteps.length} / {AD_SETTINGS_CHECKLIST.length}
            </div>
          </div>
        </div>

        {/* One-click DNS AdBlocker card */}
        <div className="my-5 bg-[#0D1018] border border-slate-800 rounded-xl p-4 sm:p-5">
          <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
            <div className="space-y-1">
              <h2 className="text-sm font-semibold text-slate-100">
                Blokir Iklan di Seluruh Aplikasi dengan AdGuard Private DNS
              </h2>
              <p className="text-xs text-slate-400 max-w-2xl leading-relaxed">
                Mengatur DNS Pribadi ke <span className="font-mono text-amber-300">dns.adguard-dns.com</span> memblokir banner iklan di browser, game gratis, dan aplikasi pihak ketiga tanpa menginstal aplikasi VPN yang boros baterai.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {isUsbConnected && (
                <button
                  type="button"
                  onClick={onApplyAdGuardDns}
                  disabled={isApplyingDns}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg bg-amber-400 text-slate-950 hover:bg-amber-300 transition-colors cursor-pointer disabled:opacity-50 whitespace-nowrap"
                >
                  <Play className="w-3.5 h-3.5 shrink-0" />
                  <span>{isApplyingDns ? 'Menerapkan...' : 'Terapkan via USB'}</span>
                </button>
              )}
              <button
                type="button"
                onClick={handleCopyDns}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg bg-slate-100 text-slate-950 hover:bg-white transition-colors cursor-pointer whitespace-nowrap"
              >
                {copiedDns ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
                    <span>Perintah Tersalin</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5 shrink-0" />
                    <span>Salin Perintah ADB DNS</span>
                  </>
                )}
              </button>
            </div>
          </div>
          <pre className="mt-3 p-3 bg-[#07090D] border border-slate-800 text-amber-300 rounded-lg text-xs font-mono overflow-x-auto">
            {dnsCommands}
          </pre>
        </div>

        {/* Checklist rows */}
        <div className="divide-y divide-slate-800/80">
          {AD_SETTINGS_CHECKLIST.map((step, index) => {
            const done = completedSteps.includes(step.id);
            return (
              <button
                key={step.id}
                type="button"
                onClick={() => onToggleStep(step.id)}
                className="w-full text-left py-4 flex items-start gap-4 hover:bg-slate-800/35 transition-colors px-3 -mx-3 rounded-lg cursor-pointer"
              >
                <div className="mt-0.5 shrink-0">
                  {done ? (
                    <CheckCircle2 className="w-5 h-5 text-emerald-400" />
                  ) : (
                    <Circle className="w-5 h-5 text-slate-600" />
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-400">
                    <span className="font-mono tabular-nums text-amber-400">
                      {String(index + 1).padStart(2, '0')}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="font-medium text-slate-300">{step.app}</span>
                    {done && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="text-emerald-400 font-medium">Selesai</span>
                      </>
                    )}
                  </div>
                  <div
                    className={`text-sm font-semibold mt-0.5 ${
                      done ? 'text-slate-500 line-through' : 'text-slate-100'
                    }`}
                  >
                    {step.title}
                  </div>
                  <div className="text-xs font-mono text-amber-300 mt-1">
                    {step.path}
                  </div>
                  <p className="text-xs text-slate-300 mt-1 leading-relaxed">
                    {step.detail}
                  </p>
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};
