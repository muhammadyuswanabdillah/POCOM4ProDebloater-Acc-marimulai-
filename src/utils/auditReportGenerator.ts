import { DeviceModel, DEVICE_SPECS } from '../data/pocoPackages';
import { DeviceHealthMetrics } from '../components/DeviceMonitorPanel';
import {
  AdbDeviceInfo,
  BatteryDiagnosticsData,
  ChargingTelemetrySample,
  SpywareRiskEntry,
  SurfaceFlingerFloatingSample,
  ThermalFpsSnapshot,
} from './webAdb';
import { ActionMode } from './scriptGenerator';
import { escapeHtml } from './security';

export interface AuditReportPayload {
  model: DeviceModel;
  deviceInfo: AdbDeviceInfo | null;
  isUsbConnected: boolean;
  healthMetrics: DeviceHealthMetrics | null;
  batteryDiagnostics: BatteryDiagnosticsData | null;
  chargingSample: ChargingTelemetrySample | null;
  thermalFps: ThermalFpsSnapshot | null;
  thermalHistory: ThermalFpsSnapshot[];
  floatingFpsHistory: SurfaceFlingerFloatingSample[];
  spywareAuditEntries: SpywareRiskEntry[] | null;
  selectedIds: string[];
  installedCount: number | null;
  actionMode: ActionMode;
  activeQuickMode: 'gaming' | 'daily_eco' | null;
  thermalThresholdC: number;
}

export interface AuditReportSummary {
  generatedAtLabel: string;
  deviceTitle: string;
  socLabel: string;
  androidLabel: string;
  batteryHealthPct: number | null;
  batteryEstMah: number | null;
  batteryDesignMah: number;
  batteryCycles: number | null;
  chargeProtocol: string;
  peakSocTempC: number | null;
  peakBatteryTempC: number | null;
  avgFps: number | null;
  highRiskAppsCount: number;
  mediumRiskAppsCount: number;
  sideloadedCount: number;
  queuedPackagesCount: number;
  overallStatus: 'Prima' | 'Perlu Perhatian' | 'Waspada';
}

export function computeAuditReportSummary(
  data: AuditReportPayload
): AuditReportSummary {
  const spec = DEVICE_SPECS[data.model];
  const deviceTitle = data.deviceInfo
    ? `${data.deviceInfo.brand} ${data.deviceInfo.modelName}`.trim()
    : spec.name;
  const socLabel = data.deviceInfo?.socDisplayName || spec.soc;
  const androidLabel = data.deviceInfo
    ? `Android ${data.deviceInfo.androidVersion} · ${data.deviceInfo.miuiVersion}`
    : data.isUsbConnected
    ? 'Android Terhubung'
    : 'Profil Offline';

  const batteryHealthPct =
    data.batteryDiagnostics?.healthPercent ??
    data.chargingSample?.healthPercent ??
    null;
  const batteryEstMah =
    data.batteryDiagnostics?.estimatedFullMah ??
    data.chargingSample?.estimatedFullMah ??
    null;
  const batteryDesignMah =
    data.batteryDiagnostics?.designCapacityMah ??
    data.chargingSample?.designCapacityMah ??
    5000;
  const batteryCycles =
    data.batteryDiagnostics?.cycleCount ??
    data.chargingSample?.cycleCount ??
    null;
  const chargeProtocol =
    data.chargingSample?.chargeProtocol ??
    data.batteryDiagnostics?.chargeProtocol ??
    'Belum disampel';

  const socTemps = [
    ...data.thermalHistory.map((t) => t.socTempC),
    data.thermalFps?.socTempC ?? null,
  ].filter((v): v is number => v !== null && Number.isFinite(v));
  const peakSocTempC = socTemps.length > 0 ? Math.max(...socTemps) : null;

  const batTemps = [
    ...data.thermalHistory.map((t) => t.batteryTempC),
    data.thermalFps?.batteryTempC ?? null,
    data.healthMetrics?.batteryTempC ?? null,
    data.batteryDiagnostics?.temperatureC ?? null,
  ].filter((v): v is number => v !== null && Number.isFinite(v));
  const peakBatteryTempC = batTemps.length > 0 ? Math.max(...batTemps) : null;

  const fpsSamples = data.floatingFpsHistory
    .map((f) => f.fps)
    .filter((v): v is number => v !== null && Number.isFinite(v));
  const avgFps =
    fpsSamples.length > 0
      ? Math.round(fpsSamples.reduce((a, b) => a + b, 0) / fpsSamples.length)
      : data.thermalFps?.estimatedFps ?? null;

  const spyEntries = data.spywareAuditEntries ?? [];
  const highRiskAppsCount = spyEntries.filter(
    (e) => e.riskLevel === 'high'
  ).length;
  const mediumRiskAppsCount = spyEntries.filter(
    (e) => e.riskLevel === 'medium'
  ).length;
  const sideloadedCount = spyEntries.filter(
    (e) => e.installerCategory === 'sideloaded'
  ).length;

  const hasOverheat =
    (peakSocTempC !== null && peakSocTempC >= data.thermalThresholdC) ||
    (peakBatteryTempC !== null && peakBatteryTempC >= data.thermalThresholdC);
  const hasLowBatteryHealth =
    batteryHealthPct !== null && batteryHealthPct < 78;

  const overallStatus: AuditReportSummary['overallStatus'] =
    highRiskAppsCount > 0 || (hasOverheat && hasLowBatteryHealth)
      ? 'Waspada'
      : hasOverheat || hasLowBatteryHealth || mediumRiskAppsCount > 2
      ? 'Perlu Perhatian'
      : 'Prima';

  return {
    generatedAtLabel: new Date().toLocaleString('id-ID', {
      dateStyle: 'medium',
      timeStyle: 'short',
    }),
    deviceTitle,
    socLabel,
    androidLabel,
    batteryHealthPct,
    batteryEstMah,
    batteryDesignMah,
    batteryCycles,
    chargeProtocol,
    peakSocTempC,
    peakBatteryTempC,
    avgFps,
    highRiskAppsCount,
    mediumRiskAppsCount,
    sideloadedCount,
    queuedPackagesCount: data.selectedIds.length,
    overallStatus,
  };
}

export function buildAuditPlainTextSummary(data: AuditReportPayload): string {
  const s = computeAuditReportSummary(data);
  const lines = [
    '=== LAPORAN AUDIT PERANGKAT & KEAMANAN — ANDROID DEBLOATER PRO ===',
    `Waktu Cetak     : ${s.generatedAtLabel}`,
    `Perangkat       : ${s.deviceTitle}`,
    `SoC / Chipset   : ${s.socLabel}`,
    `Sistem Operasi  : ${s.androidLabel}`,
    `Status Umum     : ${s.overallStatus}`,
    '',
    '--- Kesehatan Baterai & Pengisian ---',
    `Kesehatan Sel   : ${s.batteryHealthPct !== null ? `${s.batteryHealthPct}%` : 'Belum dipindai'}`,
    `Kapasitas       : ${s.batteryEstMah !== null ? `${s.batteryEstMah} mAh` : '-'} / Desain ${s.batteryDesignMah} mAh`,
    `Siklus Cas      : ${s.batteryCycles !== null ? `${s.batteryCycles}x` : 'Tidak diekspos'}`,
    `Protokol Charger: ${s.chargeProtocol}`,
    '',
    '--- Termal & Performa FPS ---',
    `Ambang Waspada  : ${data.thermalThresholdC.toFixed(1)} °C`,
    `Puncak Suhu SoC : ${s.peakSocTempC !== null ? `${s.peakSocTempC.toFixed(1)} °C` : '-'}`,
    `Puncak Baterai  : ${s.peakBatteryTempC !== null ? `${s.peakBatteryTempC.toFixed(1)} °C` : '-'}`,
    `Rata-rata FPS   : ${s.avgFps !== null ? `${s.avgFps} FPS` : '-'}`,
    '',
    '--- Keamanan, Spyware & Optimasi ---',
    `Risiko Tinggi   : ${s.highRiskAppsCount} aplikasi`,
    `Risiko Sedang   : ${s.mediumRiskAppsCount} aplikasi`,
    `APK Sideloaded  : ${s.sideloadedCount} paket`,
    `Antrean Debloat : ${s.queuedPackagesCount} paket (Mode: ${data.actionMode})`,
  ];
  return lines.join('\n');
}

export function buildPrintableAuditHtml(data: AuditReportPayload): string {
  const s = computeAuditReportSummary(data);
  const spyRows = (data.spywareAuditEntries ?? []).slice(0, 20);
  const drainRows = (data.batteryDiagnostics?.topDrainApps ?? []).slice(0, 10);

  const badgeClass =
    s.overallStatus === 'Prima'
      ? 'badge-ok'
      : s.overallStatus === 'Perlu Perhatian'
      ? 'badge-warn'
      : 'badge-danger';

  return `<!DOCTYPE html>
<html lang="id">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Laporan Audit HP — ${escapeHtml(s.deviceTitle)}</title>
  <style>
    :root { color-scheme: light; }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      padding: 28px;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      color: #0f172a;
      background: #ffffff;
      line-height: 1.5;
    }
    .container { max-width: 920px; margin: 0 auto; }
    .header {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      gap: 16px;
      border-bottom: 2px solid #0f172a;
      padding-bottom: 16px;
      margin-bottom: 22px;
    }
    .brand { font-size: 12px; font-weight: 700; color: #b45309; letter-spacing: 0.04em; text-transform: uppercase; }
    h1 { margin: 4px 0 6px; font-size: 22px; line-height: 1.2; }
    .meta { font-size: 13px; color: #475569; }
    .badge {
      display: inline-block;
      padding: 6px 12px;
      border-radius: 6px;
      font-size: 12px;
      font-weight: 700;
      white-space: nowrap;
    }
    .badge-ok { background: #dcfce7; color: #166534; border: 1px solid #86efac; }
    .badge-warn { background: #fef3c7; color: #92400e; border: 1px solid #fcd34d; }
    .badge-danger { background: #fee2e2; color: #991b1b; border: 1px solid #fca5a5; }
    .kpi-grid {
      display: grid;
      grid-template-columns: repeat(4, minmax(0, 1fr));
      gap: 12px;
      margin-bottom: 24px;
    }
    .kpi {
      border: 1px solid #e2e8f0;
      border-radius: 8px;
      padding: 12px;
      background: #f8fafc;
    }
    .kpi-label { font-size: 11px; color: #64748b; font-weight: 600; }
    .kpi-val { font-size: 20px; font-weight: 700; margin-top: 4px; font-variant-numeric: tabular-nums; }
    .kpi-sub { font-size: 11px; color: #475569; margin-top: 2px; }
    h2 {
      font-size: 15px;
      margin: 22px 0 10px;
      padding-bottom: 6px;
      border-bottom: 1px solid #e2e8f0;
    }
    table { width: 100%; border-collapse: collapse; font-size: 12px; margin-bottom: 16px; }
    th, td { border-bottom: 1px solid #e2e8f0; padding: 8px 10px; text-align: left; }
    th { background: #f8fafc; color: #475569; font-weight: 600; }
    .mono { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; }
    .footer {
      margin-top: 28px;
      padding-top: 12px;
      border-top: 1px solid #e2e8f0;
      font-size: 11px;
      color: #64748b;
      display: flex;
      justify-content: space-between;
    }
    @media print {
      body { padding: 12px; }
      .no-print { display: none; }
    }
  </style>
</head>
<body>
  <div class="container">
    <div class="header">
      <div>
        <div class="brand">Android Debloater Pro · Laporan Audit Perangkat</div>
        <h1>${escapeHtml(s.deviceTitle)}</h1>
        <div class="meta">
          ${escapeHtml(s.socLabel)} &middot; ${escapeHtml(s.androidLabel)} &middot; Dibuat ${escapeHtml(s.generatedAtLabel)}
        </div>
      </div>
      <div class="badge ${badgeClass}">Status: ${escapeHtml(s.overallStatus)}</div>
    </div>

    <div class="kpi-grid">
      <div class="kpi">
        <div class="kpi-label">Kesehatan Baterai</div>
        <div class="kpi-val">${s.batteryHealthPct !== null ? `${s.batteryHealthPct}%` : '-'}</div>
        <div class="kpi-sub">${s.batteryEstMah !== null ? `${s.batteryEstMah.toLocaleString('id-ID')} / ${s.batteryDesignMah.toLocaleString('id-ID')} mAh` : `Desain ${s.batteryDesignMah.toLocaleString('id-ID')} mAh`}</div>
      </div>
      <div class="kpi">
        <div class="kpi-label">Puncak Suhu (Batas ${data.thermalThresholdC.toFixed(1)}°C)</div>
        <div class="kpi-val">${s.peakSocTempC !== null ? `${s.peakSocTempC.toFixed(1)} °C` : s.peakBatteryTempC !== null ? `${s.peakBatteryTempC.toFixed(1)} °C` : '-'}</div>
        <div class="kpi-sub">Baterai: ${s.peakBatteryTempC !== null ? `${s.peakBatteryTempC.toFixed(1)} °C` : '-'}</div>
      </div>
      <div class="kpi">
        <div class="kpi-label">Audit Spyware &amp; Izin</div>
        <div class="kpi-val">${s.highRiskAppsCount} Tinggi</div>
        <div class="kpi-sub">${s.mediumRiskAppsCount} Sedang &middot; ${s.sideloadedCount} Sideload</div>
      </div>
      <div class="kpi">
        <div class="kpi-label">Antrean Optimasi / Debloat</div>
        <div class="kpi-val">${s.queuedPackagesCount} Paket</div>
        <div class="kpi-sub">Mode: ${escapeHtml(data.actionMode)} &middot; FPS: ${s.avgFps !== null ? `${s.avgFps}` : '-'}</div>
      </div>
    </div>

    <h2>Ringkasan Hardware &amp; Pengisian Daya</h2>
    <table>
      <tbody>
        <tr><th>Siklus Pengisian (Cycle Count)</th><td class="mono">${s.batteryCycles !== null ? `${s.batteryCycles}x` : 'Tidak diekspos kernel'}</td></tr>
        <tr><th>Protokol Pengisian Terdeteksi</th><td>${escapeHtml(s.chargeProtocol)}</td></tr>
        <tr><th>RAM Tersedia / Total</th><td class="mono">${data.healthMetrics ? `${data.healthMetrics.memAvailableMb.toLocaleString('id-ID')} MB / ${data.healthMetrics.memTotalMb.toLocaleString('id-ID')} MB` : 'Belum disampel'}</td></tr>
        <tr><th>Penyimpanan Internal (/data)</th><td class="mono">${data.healthMetrics ? `${data.healthMetrics.storageFreeGb.toFixed(1)} GB bebas dari ${data.healthMetrics.storageTotalGb.toFixed(1)} GB` : 'Belum disampel'}</td></tr>
        <tr><th>Total Paket Terpasang</th><td class="mono">${data.installedCount !== null ? `${data.installedCount} paket` : 'Belum dipindai'}</td></tr>
      </tbody>
    </table>

    <h2>Hasil Audit Risiko Spyware &amp; Izin Sensitif (${spyRows.length} teratas)</h2>
    ${
      spyRows.length === 0
        ? '<p class="meta">Belum ada pemindaian spyware atau tidak ditemukan aplikasi berisiko pada sesi ini.</p>'
        : `<table>
      <thead><tr><th>Package ID</th><th>Risiko</th><th>Izin Berisiko Aktif</th><th>Sumber</th></tr></thead>
      <tbody>
        ${spyRows
          .map(
            (e) =>
              `<tr><td class="mono">${escapeHtml(e.packageId)}</td><td>${escapeHtml(e.riskLevel.toUpperCase())} (${e.riskScore})</td><td>${escapeHtml(e.activeRiskFlags.join(', ') || 'Normal')}</td><td>${escapeHtml(e.installerLabel)}</td></tr>`
          )
          .join('')}
      </tbody>
    </table>`
    }

    <h2>Aplikasi Konsumsi Baterai Tertinggi (${drainRows.length})</h2>
    ${
      drainRows.length === 0
        ? '<p class="meta">Belum ada data konsumsi baterai per-aplikasi dari dumpsys batterystats.</p>'
        : `<table>
      <thead><tr><th>Package ID</th><th>Estimasi Konsumsi</th><th>Porsi</th></tr></thead>
      <tbody>
        ${drainRows
          .map(
            (d) =>
              `<tr><td class="mono">${escapeHtml(d.packageId)}</td><td class="mono">${d.mah.toFixed(1)} mAh</td><td class="mono">${d.pctOfTotal !== null ? `${d.pctOfTotal.toFixed(1)}%` : '-'}</td></tr>`
          )
          .join('')}
      </tbody>
    </table>`
    }

    <div class="footer">
      <span>Dihasilkan secara lokal tanpa upload ke server · Android Debloater Pro</span>
      <span>Tekan Ctrl+P untuk simpan sebagai PDF</span>
    </div>
  </div>
</body>
</html>`;
}
