import React, { useMemo, useState } from 'react';
import { motion } from 'motion/react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  AlertTriangle,
  Check,
  Download,
  ExternalLink,
  Plus,
  RefreshCw,
  Search,
  ShieldAlert,
  ShieldCheck,
  ShieldOff,
  Square,
  Usb,
} from 'lucide-react';
import { ALL_CURATED_PACKAGES } from '../data/pocoPackages';
import { downloadTextFile } from '../utils/scriptGenerator';
import { SpywareRiskEntry } from '../utils/webAdb';
import { useProcessNotification } from './ProcessNotificationContext';

type SpywareFilterMode = 'all' | 'high' | 'sideloaded' | 'overlay_access';

interface SpywareAuditPanelProps {
  isUsbConnected: boolean;
  isExecuting: boolean;
  entries: SpywareRiskEntry[] | null;
  selectedIds: string[];
  onConnectUsb: () => void;
  onScanSpywareAudit: () => Promise<void> | void;
  onRunCommands: (title: string, commands: string[]) => Promise<void> | void;
  onAddToQueue: (pkgId: string) => void;
}

interface SpywareTooltipProps {
  active?: boolean;
  payload?: Array<{
    payload?: { name: string; count: number; fill: string; hint: string };
  }>;
  totalApps: number;
}

const SpywareDistributionTooltip: React.FC<SpywareTooltipProps> = ({
  active,
  payload,
  totalApps,
}) => {
  if (!active || !payload || payload.length === 0) return null;
  const item = payload[0]?.payload;
  if (!item) return null;

  const pct = totalApps > 0 ? (item.count / totalApps) * 100 : 0;

  return (
    <motion.div
      key={item.name}
      initial={{ opacity: 0, y: 5, scale: 0.97 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
      className="rounded-xl border border-slate-700/90 border-t-amber-400/50 bg-[#080A0F]/95 backdrop-blur-md p-3 text-xs shadow-2xl space-y-2 min-w-[225px]"
    >
      <div className="flex items-center justify-between gap-3 border-b border-slate-800/90 pb-1.5">
        <span className="inline-flex items-center gap-2 font-semibold text-slate-100">
          <span
            className="w-2.5 h-2.5 rounded-[2px] inline-block shrink-0"
            style={{ backgroundColor: item.fill }}
          />
          <span>{item.name}</span>
        </span>
        <span className="font-mono font-bold text-amber-300 tabular-nums">
          {item.count} apk
        </span>
      </div>
      <p className="text-[11px] text-slate-400 leading-snug">{item.hint}</p>
      <div className="space-y-1">
        <div className="flex items-center justify-between text-[11px] font-mono tabular-nums text-slate-400">
          <span>Porsi Aplikasi User</span>
          <span className="text-slate-200 font-semibold">{pct.toFixed(1)}%</span>
        </div>
        <div className="h-1.5 w-full rounded-full bg-slate-800 overflow-hidden">
          <div
            className="h-full rounded-full transition-[width] duration-200 ease-out"
            style={{
              width: `${Math.max(4, Math.min(100, pct))}%`,
              backgroundColor: item.fill,
            }}
          />
        </div>
      </div>
    </motion.div>
  );
};

export const SpywareAuditPanel: React.FC<SpywareAuditPanelProps> = ({
  isUsbConnected,
  isExecuting,
  entries,
  selectedIds,
  onConnectUsb,
  onScanSpywareAudit,
  onRunCommands,
  onAddToQueue,
}) => {
  const { confirmAction, notifyQuickProcess } = useProcessNotification();
  const [filterMode, setFilterMode] = useState<SpywareFilterMode>('all');
  const [searchQuery, setSearchQuery] = useState('');

  const selectedSet = useMemo(() => new Set(selectedIds), [selectedIds]);
  const nameLookup = useMemo(() => {
    const map = new Map<string, string>();
    ALL_CURATED_PACKAGES.forEach((p) => map.set(p.id, p.name));
    return map;
  }, []);

  const stats = useMemo(() => {
    const list = entries ?? [];
    const highRisk = list.filter((e) => e.riskLevel === 'high').length;
    const mediumRisk = list.filter((e) => e.riskLevel === 'medium').length;
    const sideloaded = list.filter(
      (e) => e.installerCategory === 'sideloaded'
    ).length;
    const overlayOrAccess = list.filter(
      (e) =>
        e.permissions.overlay ||
        e.permissions.accessibility ||
        e.permissions.installPackages
    ).length;
    return {
      total: list.length,
      highRisk,
      mediumRisk,
      lowRisk: Math.max(0, list.length - highRisk - mediumRisk),
      sideloaded,
      overlayOrAccess,
    };
  }, [entries]);

  const chartData = useMemo(
    () => [
      {
        name: 'Risiko Tinggi',
        count: stats.highRisk,
        fill: '#FB7185',
        hint: 'Aksesibilitas aktif / sideload dengan izin sensitif',
      },
      {
        name: 'Sideload APK',
        count: stats.sideloaded,
        fill: '#F59E0B',
        hint: 'Diinstal di luar Play Store (WA / Browser / APK lokal)',
      },
      {
        name: 'Overlay / Pasang APK',
        count: stats.overlayOrAccess,
        fill: '#38BDF8',
        hint: 'Memiliki izin overlay layar, aksesibilitas, atau install APK',
      },
      {
        name: 'Aman (Play Store)',
        count: stats.lowRisk,
        fill: '#34D399',
        hint: 'Sumber resmi Play Store tanpa kombinasi izin mencurigakan',
      },
    ],
    [stats]
  );

  const filteredEntries = useMemo(() => {
    const list = entries ?? [];
    const q = searchQuery.trim().toLowerCase();
    return list.filter((entry) => {
      if (filterMode === 'high' && entry.riskLevel !== 'high') return false;
      if (
        filterMode === 'sideloaded' &&
        entry.installerCategory !== 'sideloaded'
      ) {
        return false;
      }
      if (
        filterMode === 'overlay_access' &&
        !entry.permissions.overlay &&
        !entry.permissions.accessibility &&
        !entry.permissions.installPackages
      ) {
        return false;
      }
      if (!q) return true;
      const friendly = nameLookup.get(entry.packageId)?.toLowerCase() ?? '';
      return (
        entry.packageId.toLowerCase().includes(q) ||
        friendly.includes(q) ||
        entry.installerLabel.toLowerCase().includes(q)
      );
    });
  }, [entries, filterMode, searchQuery, nameLookup]);

  const buildHardeningCommands = (entry: SpywareRiskEntry): string[] => {
    const pkg = entry.packageId;
    const cmds: string[] = [];
    if (entry.permissions.overlay) {
      cmds.push(`cmd appops set ${pkg} SYSTEM_ALERT_WINDOW ignore`);
    }
    if (entry.permissions.installPackages) {
      cmds.push(`cmd appops set ${pkg} REQUEST_INSTALL_PACKAGES ignore`);
    }
    if (entry.permissions.camera) {
      cmds.push(`cmd appops set ${pkg} CAMERA ignore`);
    }
    if (entry.permissions.microphone) {
      cmds.push(`cmd appops set ${pkg} RECORD_AUDIO ignore`);
    }
    if (entry.permissions.location) {
      cmds.push(`cmd appops set ${pkg} FINE_LOCATION ignore`);
      cmds.push(`cmd appops set ${pkg} COARSE_LOCATION ignore`);
    }
    if (entry.permissions.readSmsOrContacts) {
      cmds.push(`cmd appops set ${pkg} READ_SMS ignore`);
      cmds.push(`cmd appops set ${pkg} READ_CONTACTS ignore`);
    }
    if (cmds.length === 0) {
      cmds.push(
        `cmd appops set ${pkg} SYSTEM_ALERT_WINDOW ignore`,
        `cmd appops set ${pkg} REQUEST_INSTALL_PACKAGES ignore`
      );
    }
    cmds.push(`am force-stop ${pkg}`);
    return cmds;
  };

  const handleRevokeDangerousPermissions = async (entry: SpywareRiskEntry) => {
    const cmds = buildHardeningCommands(entry);
    const confirmed = await confirmAction({
      title: `Cabut Izin Berisiko pada ${entry.packageId}?`,
      message:
        'Izin sensitif aktif (Overlay, Pasang APK, Kamera, Mikrofon, Lokasi, SMS/Kontak) akan disetel ke mode ignore dan aplikasi dihentikan paksa tanpa menghapus data loginnya.',
      details: cmds.join('\n'),
      confirmLabel: 'Cabut Izin Sekarang',
      tone: 'danger',
    });
    if (!confirmed) return;
    await onRunCommands(`Hardening Privasi ${entry.packageId}`, cmds);
    await onScanSpywareAudit();
  };

  const handleHardenAllHighRisk = async () => {
    const targets = (entries ?? []).filter((e) => e.riskLevel === 'high');
    if (targets.length === 0) return;
    const cmds = targets.flatMap((t) => buildHardeningCommands(t));
    const confirmed = await confirmAction({
      title: `Amankan ${targets.length} Aplikasi Risiko Tinggi Sekaligus?`,
      message:
        'Seluruh izin overlay, instalasi APK, kamera/mikrofon, SMS/kontak, dan proses latar belakang pada aplikasi berisiko tinggi akan diblokir serentak via AppOps.',
      details: targets.map((t) => `• ${t.packageId} (${t.installerLabel})`).join('\n'),
      confirmLabel: 'Amankan Semua',
      tone: 'danger',
    });
    if (!confirmed) return;
    await onRunCommands(
      `Hardening ${targets.length} Aplikasi Berisiko Tinggi`,
      cmds
    );
    await onScanSpywareAudit();
  };

  const handleExportAuditReport = async () => {
    if (!entries || entries.length === 0) return;
    const filename = `audit-spyware-izin-android-${new Date()
      .toISOString()
      .slice(0, 10)}.csv`;
    const confirmed = await confirmAction({
      title: 'Ekspor Laporan Audit Keamanan (.CSV)?',
      message: `Hasil pemindaian ${entries.length} aplikasi pihak ketiga beserta skor risiko dan sumber instalasinya akan disimpan ke komputer Anda.`,
      details: `File: ${filename}`,
      confirmLabel: 'Unduh CSV',
    });
    if (!confirmed) return;

    const header =
      'package_id,risiko,skor,sumber_instalasi,overlay,aksesibilitas,install_apk,kamera,mikrofon,lokasi,sms_kontak';
    const rows = entries.map((e) =>
      [
        e.packageId,
        e.riskLevel,
        e.riskScore,
        `"${e.installerLabel.replace(/"/g, '""')}"`,
        e.permissions.overlay ? 'YA' : 'TIDAK',
        e.permissions.accessibility ? 'YA' : 'TIDAK',
        e.permissions.installPackages ? 'YA' : 'TIDAK',
        e.permissions.camera ? 'YA' : 'TIDAK',
        e.permissions.microphone ? 'YA' : 'TIDAK',
        e.permissions.location ? 'YA' : 'TIDAK',
        e.permissions.readSmsOrContacts ? 'YA' : 'TIDAK',
      ].join(',')
    );
    downloadTextFile(filename, [header, ...rows].join('\n'));
    notifyQuickProcess(
      'Ekspor Laporan Audit Spyware',
      'Menyusun tabel CSV hasil audit izin...',
      `Menyimpan ${filename}...`,
      'Laporan CSV berhasil diunduh.'
    );
  };

  return (
    <div className="pt-5 space-y-5">
      {/* Header Card */}
      <div className="border border-slate-800 bg-[#0D1018] rounded-xl p-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-start lg:justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-x-2 text-xs text-slate-400">
              <span className="font-medium text-rose-400">
                Audit Keamanan &amp; Privasi Universal
              </span>
              <span aria-hidden="true">·</span>
              <span>Semua Merek Android</span>
              <span aria-hidden="true">·</span>
              <span>Deteksi APK Sideloaded &amp; Izin Tersembunyi</span>
            </div>
            <h2 className="text-base sm:text-lg font-semibold text-slate-100 flex items-center gap-2">
              <ShieldAlert className="w-4 h-4 text-rose-400 shrink-0" />
              <span>Pemindai APK Berbahaya &amp; Izin Tersembunyi (Spyware Guard)</span>
            </h2>
            <p className="text-xs text-slate-400 max-w-3xl leading-relaxed">
              Memindai seluruh aplikasi pihak ketiga untuk mendeteksi APK yang diinstal dari luar Play Store (WhatsApp/Telegram/Browser), layanan Aksesibilitas aktif (potensi sadap layar/auto-click pinjol atau malware APK), izin Overlay pop-up, kamera/mikrofon, SMS, dan izin memasang APK diam-diam.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {isUsbConnected ? (
              <>
                <button
                  type="button"
                  disabled={isExecuting}
                  onClick={() => void onScanSpywareAudit()}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg bg-amber-400 text-slate-950 hover:bg-amber-300 transition-colors disabled:opacity-45 cursor-pointer whitespace-nowrap"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>{entries ? 'Pindai Ulang Keamanan' : 'Pindai Aplikasi & Izin'}</span>
                </button>
                {stats.highRisk > 0 && (
                  <button
                    type="button"
                    disabled={isExecuting}
                    onClick={() => void handleHardenAllHighRisk()}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg bg-rose-500 text-white hover:bg-rose-400 transition-colors disabled:opacity-45 cursor-pointer whitespace-nowrap"
                  >
                    <ShieldOff className="w-3.5 h-3.5" />
                    <span>Amankan {stats.highRisk} Risiko Tinggi</span>
                  </button>
                )}
                {entries && entries.length > 0 && (
                  <button
                    type="button"
                    onClick={() => void handleExportAuditReport()}
                    className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-slate-700 bg-[#0B0E15] text-slate-200 hover:border-amber-400/70 transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <Download className="w-3.5 h-3.5 text-amber-400" />
                    <span>Ekspor CSV</span>
                  </button>
                )}
              </>
            ) : (
              <button
                type="button"
                onClick={onConnectUsb}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg bg-amber-400 text-slate-950 hover:bg-amber-300 transition-colors cursor-pointer whitespace-nowrap"
              >
                <Usb className="w-3.5 h-3.5" />
                <span>Hubungkan USB untuk Memindai</span>
              </button>
            )}
          </div>
        </div>

        {/* KPI Metrics Strip */}
        {entries && (
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 pt-1">
            <div className="p-3.5 rounded-lg border border-slate-800 bg-[#090B10]">
              <div className="text-[11px] text-slate-400">Aplikasi Pihak Ketiga</div>
              <div className="text-xl font-display font-bold text-slate-100 font-mono tabular-nums mt-0.5">
                {stats.total}
              </div>
              <div className="text-[11px] text-slate-500 mt-0.5">
                Terpasang di ruang pengguna
              </div>
            </div>

            <div className="p-3.5 rounded-lg border border-slate-800 bg-[#090B10]">
              <div className="text-[11px] text-slate-400">Sideloaded (Non-Play Store)</div>
              <div
                className={`text-xl font-display font-bold font-mono tabular-nums mt-0.5 ${
                  stats.sideloaded > 0 ? 'text-amber-400' : 'text-emerald-400'
                }`}
              >
                {stats.sideloaded}
              </div>
              <div className="text-[11px] text-slate-500 mt-0.5">
                APK via WA / Browser / File lokal
              </div>
            </div>

            <div className="p-3.5 rounded-lg border border-slate-800 bg-[#090B10]">
              <div className="text-[11px] text-slate-400">Overlay &amp; Aksesibilitas</div>
              <div
                className={`text-xl font-display font-bold font-mono tabular-nums mt-0.5 ${
                  stats.overlayOrAccess > 0 ? 'text-sky-400' : 'text-emerald-400'
                }`}
              >
                {stats.overlayOrAccess}
              </div>
              <div className="text-[11px] text-slate-500 mt-0.5">
                Izin baca layar / tampil di atas app
              </div>
            </div>

            <div className="p-3.5 rounded-lg border border-slate-800 bg-[#090B10]">
              <div className="text-[11px] text-slate-400">Aplikasi Risiko Tinggi</div>
              <div
                className={`text-xl font-display font-bold font-mono tabular-nums mt-0.5 ${
                  stats.highRisk > 0 ? 'text-rose-400' : 'text-emerald-400'
                }`}
              >
                {stats.highRisk}
              </div>
              <div className="text-[11px] text-slate-500 mt-0.5">
                {stats.highRisk > 0
                  ? 'Perlu pencabutan izin atau hapus'
                  : 'Tidak ditemukan indikasi berbahaya'}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Distribution Recharts Card */}
      {entries && entries.length > 0 && (
        <div className="border border-slate-800 bg-[#0D1018] rounded-xl p-5 space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
            <div>
              <h3 className="text-sm font-semibold text-slate-100">
                Peta Sebaran Risiko &amp; Sumber Instalasi APK
              </h3>
              <p className="text-xs text-slate-400 mt-0.5">
                Arahkan kursor pada batang grafik untuk melihat rincian porsi aplikasi berisiko dan asal instalasinya.
              </p>
            </div>
            <button
              type="button"
              disabled={!isUsbConnected || isExecuting}
              onClick={() =>
                void onRunCommands('Buka Pengaturan Aksesibilitas HP', [
                  'am start -a android.settings.ACCESSIBILITY_SETTINGS',
                ])
              }
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-700 bg-[#0B0E15] text-slate-200 hover:border-amber-400/70 transition-colors cursor-pointer disabled:opacity-45 self-start whitespace-nowrap"
            >
              <ExternalLink className="w-3.5 h-3.5 text-amber-400" />
              <span>Cek Menu Aksesibilitas HP</span>
            </button>
          </div>

          <div className="h-52 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={chartData}
                margin={{ top: 10, right: 16, left: -12, bottom: 4 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#1E293B" vertical={false} />
                <XAxis
                  dataKey="name"
                  tick={{ fill: '#94A3B8', fontSize: 11 }}
                  axisLine={{ stroke: '#334155' }}
                  tickLine={false}
                />
                <YAxis
                  allowDecimals={false}
                  tick={{ fill: '#94A3B8', fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  cursor={{ fill: 'rgba(245, 158, 11, 0.08)' }}
                  wrapperStyle={{
                    transition: 'transform 160ms cubic-bezier(0.16, 1, 0.3, 1)',
                    zIndex: 30,
                    outline: 'none',
                  }}
                  content={<SpywareDistributionTooltip totalApps={stats.total} />}
                />
                <Bar
                  dataKey="count"
                  radius={[6, 6, 0, 0]}
                  maxBarSize={54}
                  isAnimationActive={true}
                  animationDuration={450}
                >
                  {chartData.map((item) => (
                    <Cell key={item.name} fill={item.fill} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}

      {/* Results List */}
      <div className="border border-slate-800 bg-[#0D1018] rounded-xl overflow-hidden">
        <div className="p-4 sm:p-5 border-b border-slate-800 space-y-3 bg-[#0B0E15]">
          <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
            <div className="flex flex-wrap gap-1.5">
              {(
                [
                  { id: 'all', label: `Semua (${stats.total})` },
                  { id: 'high', label: `Risiko Tinggi (${stats.highRisk})` },
                  { id: 'sideloaded', label: `Sideloaded (${stats.sideloaded})` },
                  {
                    id: 'overlay_access',
                    label: `Overlay / Aksesibilitas (${stats.overlayOrAccess})`,
                  },
                ] as const
              ).map((tab) => {
                const active = filterMode === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setFilterMode(tab.id)}
                    className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                      active
                        ? 'bg-amber-400 text-slate-950'
                        : 'bg-[#0D1018] text-slate-400 hover:text-slate-100 border border-slate-800'
                    }`}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>

            <div className="relative w-full lg:w-72">
              <Search className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Cari package ID atau sumber APK..."
                aria-label="Cari aplikasi di audit spyware"
                className="w-full pl-8 pr-3 py-1.5 text-xs bg-[#090B10] border border-slate-800 rounded-lg text-slate-100 placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-amber-400"
              />
            </div>
          </div>
        </div>

        {!entries ? (
          <div className="p-10 text-center space-y-2">
            <ShieldCheck className="w-8 h-8 text-amber-400/80 mx-auto" />
            <p className="text-sm font-semibold text-slate-100">
              Siap Memindai APK Sideloaded &amp; Izin Tersembunyi
            </p>
            <p className="text-xs text-slate-400 max-w-lg mx-auto leading-relaxed">
              Klik tombol &ldquo;Pindai Aplikasi &amp; Izin&rdquo; setelah menghubungkan HP Android merek apa saja via USB untuk memeriksa asal APK dan izin berbahaya tanpa aplikasi antivirus tambahan.
            </p>
          </div>
        ) : filteredEntries.length === 0 ? (
          <div className="p-10 text-center text-xs text-slate-400">
            Tidak ada aplikasi yang cocok dengan filter kategori atau kata kunci pencarian saat ini.
          </div>
        ) : (
          <div className="divide-y divide-slate-800/80 max-h-[560px] overflow-y-auto">
            {filteredEntries.map((entry) => {
              const friendly = nameLookup.get(entry.packageId);
              const inQueue = selectedSet.has(entry.packageId);
              const riskTextClass =
                entry.riskLevel === 'high'
                  ? 'text-rose-400 font-semibold'
                  : entry.riskLevel === 'medium'
                  ? 'text-amber-300 font-semibold'
                  : 'text-emerald-400 font-medium';
              const riskLabel =
                entry.riskLevel === 'high'
                  ? 'Risiko Tinggi'
                  : entry.riskLevel === 'medium'
                  ? 'Perlu Dicek'
                  : 'Aman';

              return (
                <div
                  key={entry.packageId}
                  className={`p-4 sm:px-5 space-y-2.5 transition-colors ${
                    entry.riskLevel === 'high'
                      ? 'bg-rose-950/15 hover:bg-rose-950/25'
                      : 'hover:bg-slate-800/30'
                  }`}
                >
                  <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-2.5">
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                        {entry.riskLevel === 'high' && (
                          <AlertTriangle className="w-3.5 h-3.5 text-rose-400 shrink-0" />
                        )}
                        <span className="text-sm font-semibold text-slate-100 break-all">
                          {friendly ?? entry.packageId}
                        </span>
                        {friendly && (
                          <code className="text-xs font-mono text-slate-400 break-all">
                            {entry.packageId}
                          </code>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-400">
                        <span className={riskTextClass}>
                          {riskLabel} (Skor {entry.riskScore}/100)
                        </span>
                        <span aria-hidden="true">·</span>
                        <span
                          className={
                            entry.installerCategory === 'sideloaded'
                              ? 'text-amber-300 font-medium'
                              : 'text-slate-300'
                          }
                        >
                          {entry.installerLabel}
                        </span>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <button
                        type="button"
                        disabled={isExecuting}
                        onClick={() => void handleRevokeDangerousPermissions(entry)}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold rounded-md border border-rose-500/40 bg-rose-500/10 text-rose-300 hover:bg-rose-500/20 transition-colors cursor-pointer disabled:opacity-45 whitespace-nowrap"
                      >
                        <ShieldOff className="w-3.5 h-3.5" />
                        <span>Cabut Izin Berisiko</span>
                      </button>
                      <button
                        type="button"
                        disabled={isExecuting}
                        onClick={() =>
                          void onRunCommands(`Force Stop ${entry.packageId}`, [
                            `am force-stop ${entry.packageId}`,
                          ])
                        }
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-md border border-slate-700 bg-[#0B0E15] text-slate-200 hover:border-slate-500 transition-colors cursor-pointer disabled:opacity-45 whitespace-nowrap"
                      >
                        <Square className="w-3 h-3 text-amber-400" />
                        <span>Force Stop</span>
                      </button>
                      <button
                        type="button"
                        disabled={inQueue}
                        onClick={() => onAddToQueue(entry.packageId)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-md border border-slate-700 bg-[#0B0E15] text-slate-200 hover:border-amber-400/70 transition-colors cursor-pointer disabled:opacity-45 whitespace-nowrap"
                      >
                        {inQueue ? (
                          <>
                            <Check className="w-3 h-3 text-emerald-400" />
                            <span>Di Antrean</span>
                          </>
                        ) : (
                          <>
                            <Plus className="w-3 h-3 text-amber-400" />
                            <span>Antre Hapus</span>
                          </>
                        )}
                      </button>
                    </div>
                  </div>

                  {entry.activeRiskFlags.length > 0 && (
                    <div className="text-[11px] text-slate-300 font-mono leading-relaxed">
                      Izin aktif: {entry.activeRiskFlags.join(' · ')}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
