import {
  type CmmsTemplateId,
  generateCmmsFullStackScaffold,
  getCmmsTemplate,
} from './cmmsTemplates.ts';
import type { DomainVisualIdentity } from './websiteEngine.ts';

function esc(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function safeJsonForScript(value: unknown): string {
  return JSON.stringify(value)
    .replace(/</g, '\\u003c')
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029');
}

function monogramForTemplate(id: CmmsTemplateId): string {
  switch (id) {
    case 'healthcare':
      return 'BM';
    case 'facilities':
      return 'FC';
    case 'fleet':
      return 'FL';
    case 'datacenter':
      return 'DC';
    default:
      return 'PL';
  }
}

export function buildCmmsProHtml(
  title: string,
  v: DomainVisualIdentity,
  templateId: CmmsTemplateId = 'manufacturing',
): string {
  const tpl = getCmmsTemplate(templateId);
  const resolvedTitle = title?.trim() || tpl.label;
  const safeTitle = esc(resolvedTitle);
  const scaffold = generateCmmsFullStackScaffold(tpl.id, resolvedTitle);
  const storageKey = `kestrel_cmms_pro_v4_${tpl.id}_${resolvedTitle
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .slice(0, 22)}`;

  const isDark = v.themeMode === 'dark';
  const bg = isDark ? '#090d10' : '#f3f5f6';
  const surface = isDark ? '#11181c' : '#ffffff';
  const surfaceAlt = isDark ? '#172026' : '#f7f9fa';
  const border = isDark ? '#243138' : '#dde3e6';
  const text = isDark ? '#f1f5f9' : '#0f172a';
  const muted = isDark ? '#94a3b8' : '#475569';
  const accent = tpl.id === 'fleet' ? '#b45309' : tpl.accent;
  const accentHover = tpl.id === 'fleet' ? '#92400e' : tpl.accentHover;
  const accentSoft =
    tpl.id === 'fleet' ? 'rgba(180, 83, 9, 0.13)' : tpl.accentSoft;

  const clientSeed = {
    templateId: tpl.id,
    label: tpl.label,
    shortLabel: tpl.shortLabel,
    tagline: tpl.tagline,
    laborRate: tpl.laborRate,
    technicians: tpl.technicians,
    failureCodes: tpl.failureCodes,
    assets: tpl.assets,
    pmSchedules: tpl.pmSchedules,
    workOrders: tpl.workOrders,
    parts: tpl.parts,
    auditLog: tpl.auditLog,
  };

  const clientScaffold = {
    sqlSchema: scaffold.sqlSchema,
    tsTypes: scaffold.tsTypes,
    apiSpecJson: JSON.stringify(scaffold.apiSpec, null, 2),
  };

  const monogram = monogramForTemplate(tpl.id);

  return `<!DOCTYPE html>
<html lang="en" data-kestrel-artifact="cmms-pro" data-cmms-template="${tpl.id}">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${safeTitle} — Multi-Site ${esc(tpl.label)}</title>
  <style>
    :root {
      --bg: ${bg};
      --surface: ${surface};
      --surface-alt: ${surfaceAlt};
      --border: ${border};
      --text: ${text};
      --muted: ${muted};
      --accent: ${accent};
      --accent-hover: ${accentHover};
      --accent-soft: ${accentSoft};
      --danger: #dc2626;
      --danger-soft: rgba(220, 38, 38, 0.12);
      --warn: #b45309;
      --warn-soft: rgba(217, 119, 6, 0.13);
      --ok: #047857;
      --ok-soft: rgba(5, 150, 105, 0.12);
      --blue: #0369a1;
    }
    *, *::before, *::after { box-sizing: border-box; margin: 0; padding: 0; }
    body {
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      background: var(--bg); color: var(--text); line-height: 1.45; min-height: 100vh;
    }
    a { color: var(--accent); text-decoration: none; }
    a:hover { text-decoration: underline; }
    .shell { display: grid; grid-template-columns: 252px 1fr; min-height: 100vh; }
    .sidebar {
      background: var(--surface); border-right: 1px solid var(--border);
      padding: 16px 12px; display: flex; flex-direction: column; gap: 12px;
      position: sticky; top: 0; height: 100vh; overflow-y: auto;
    }
    .brand { display: flex; align-items: center; gap: 10px; padding: 0 4px; }
    .brand-mark {
      width: 34px; height: 34px; border-radius: 9px; background: var(--accent);
      color: #fff; font-weight: 800; display: grid; place-items: center; font-size: 12.5px; flex-shrink: 0;
    }
    .brand-title { font-weight: 700; font-size: 13.5px; line-height: 1.2; }
    .brand-sub { font-size: 11px; color: var(--muted); }
    .site-scope {
      padding: 9px 10px; border: 1px solid var(--border); border-radius: 9px;
      background: var(--surface-alt); display: flex; flex-direction: column; gap: 5px;
    }
    .site-scope-label {
      font-size: 10px; font-weight: 800; text-transform: uppercase; letter-spacing: 0.05em; color: var(--accent);
      display: flex; justify-content: space-between;
    }
    .site-scope select { width: 100%; background: var(--surface); font-weight: 600; font-size: 12px; padding: 6px 8px; }
    nav.nav { display: flex; flex-direction: column; gap: 2px; }
    .nav-btn {
      width: 100%; border: 0; background: transparent; color: var(--muted);
      display: flex; align-items: center; justify-content: space-between; gap: 8px;
      padding: 8px 10px; border-radius: 8px; font-size: 13px; font-weight: 600;
      cursor: pointer; text-align: left; transition: background 0.15s, color 0.15s;
    }
    .nav-btn:hover { background: var(--surface-alt); color: var(--text); }
    .nav-btn.active { background: var(--accent-soft); color: var(--accent); }
    .nav-count { font-family: ui-monospace, monospace; font-size: 11px; opacity: 0.85; }
    .tab-strip {
      display: none; gap: 6px; overflow-x: auto; padding: 8px 14px;
      background: var(--surface); border-bottom: 1px solid var(--border);
    }
    .tab-strip button {
      border: 1px solid var(--border); background: var(--surface-alt); color: var(--muted);
      padding: 6px 11px; border-radius: 8px; font-size: 12px; font-weight: 600;
      cursor: pointer; white-space: nowrap; flex-shrink: 0;
    }
    .tab-strip button.active { background: var(--accent); border-color: var(--accent); color: #fff; }
    .side-foot {
      margin-top: auto; padding: 10px 4px 0; border-top: 1px solid var(--border);
      font-size: 11px; color: var(--muted); display: flex; flex-direction: column; gap: 3px;
    }
    .main { display: flex; flex-direction: column; min-width: 0; }
    header.topbar {
      background: var(--surface); border-bottom: 1px solid var(--border);
      padding: 12px 20px; display: flex; align-items: center; justify-content: space-between;
      gap: 10px; flex-wrap: wrap;
    }
    .topbar-title { font-size: 17px; font-weight: 800; letter-spacing: -0.01em; }
    .topbar-sub { font-size: 12px; color: var(--muted); }
    .scope-tag {
      display: inline-block; font-size: 11px; font-weight: 700; color: var(--accent);
      background: var(--accent-soft); padding: 2px 8px; border-radius: 6px; margin-left: 6px;
    }
    .actions { display: flex; align-items: center; gap: 7px; flex-wrap: wrap; }
    .btn {
      border: 1px solid var(--border); background: var(--surface); color: var(--text);
      padding: 6px 11px; border-radius: 8px; font-size: 12px; font-weight: 600;
      cursor: pointer; white-space: nowrap; transition: background 0.15s, border-color 0.15s;
    }
    .btn:hover { background: var(--surface-alt); }
    .btn-primary { background: var(--accent); border-color: var(--accent); color: #fff; }
    .btn-primary:hover { background: var(--accent-hover); }
    .btn-danger { color: var(--danger); border-color: rgba(220,38,38,0.35); background: var(--danger-soft); }
    .btn-sm { padding: 4px 8px; font-size: 11px; }
    .btn.active-filter { background: var(--accent-soft); border-color: var(--accent); color: var(--accent); }
    .content { padding: 18px 20px 36px; display: flex; flex-direction: column; gap: 15px; max-width: 1480px; width: 100%; }
    .kpi-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(165px, 1fr)); gap: 11px; }
    .card { background: var(--surface); border: 1px solid var(--border); border-radius: 12px; padding: 14px; }
    .card-clickable { cursor: pointer; transition: border-color 0.15s, box-shadow 0.15s; }
    .card-clickable:hover { border-color: var(--accent); box-shadow: 0 2px 10px rgba(0,0,0,0.06); }
    .kpi-label { font-size: 10.5px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.04em; color: var(--muted); }
    .kpi-val { font-size: 23px; font-weight: 800; margin-top: 3px; font-variant-numeric: tabular-nums; }
    .kpi-foot { font-size: 11px; color: var(--muted); margin-top: 2px; }
    .kpi-val.ok { color: var(--ok); }
    .kpi-val.warn { color: var(--warn); }
    .kpi-val.crit { color: var(--danger); }
    .split-2 { display: grid; grid-template-columns: 1.45fr 1fr; gap: 14px; }
    .grid-cards { display: grid; grid-template-columns: repeat(auto-fill, minmax(275px, 1fr)); gap: 12px; }
    .section-head { display: flex; align-items: center; justify-content: space-between; gap: 10px; margin-bottom: 11px; flex-wrap: wrap; }
    .section-title { font-size: 14px; font-weight: 700; }
    .toolbar { display: flex; gap: 7px; flex-wrap: wrap; align-items: center; }
    input, select, textarea {
      background: var(--surface-alt); color: var(--text);
      border: 1px solid var(--border); border-radius: 8px;
      padding: 6px 9px; font-size: 12px; font-family: inherit;
    }
    input:focus, select:focus, textarea:focus { outline: 2px solid var(--accent-soft); border-color: var(--accent); }
    .table-wrap { overflow-x: auto; }
    table { width: 100%; border-collapse: collapse; font-size: 12.2px; }
    th, td { text-align: left; padding: 9px 8px; border-bottom: 1px solid var(--border); vertical-align: middle; }
    th { font-size: 10.5px; text-transform: uppercase; letter-spacing: 0.05em; color: var(--muted); font-weight: 700; white-space: nowrap; }
    tr.clickable:hover { background: var(--surface-alt); cursor: pointer; }
    tr:last-child td { border-bottom: 0; }
    .mono { font-family: ui-monospace, SFMono-Regular, monospace; font-size: 11.2px; white-space: nowrap; }
    .muted { color: var(--muted); font-size: 11.3px; }
    .badge { font-weight: 700; font-size: 11px; white-space: nowrap; }
    .st-ok { color: var(--ok); }
    .st-warn { color: var(--warn); }
    .st-crit { color: var(--danger); }
    .st-blue { color: var(--blue); }
    .alert-line {
      font-size: 11px; font-weight: 700; color: var(--danger);
      background: var(--danger-soft); border: 1px solid rgba(220,38,38,0.28);
      padding: 4px 8px; border-radius: 6px; display: inline-flex; align-items: center; gap: 4px;
    }
    .bar-row { display: grid; grid-template-columns: 145px 1fr 48px; align-items: center; gap: 8px; margin-bottom: 9px; font-size: 12px; }
    .bar-row span:first-child { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .bar-track { height: 9px; border-radius: 99px; background: var(--surface-alt); overflow: hidden; }
    .bar-fill { height: 100%; border-radius: 99px; background: var(--accent); }
    .bar-fill.warn { background: var(--warn); }
    .bar-fill.crit { background: var(--danger); }
    .bar-fill.ok { background: var(--ok); }
    .kanban-hint { font-size: 11.5px; color: var(--muted); margin-bottom: 8px; }
    .kanban { display: grid; grid-template-columns: repeat(4, minmax(225px, 1fr)); gap: 11px; overflow-x: auto; padding-bottom: 6px; }
    .k-col {
      background: var(--surface-alt); border: 1px solid var(--border); border-radius: 10px;
      padding: 10px; display: flex; flex-direction: column; gap: 8px; min-height: 220px;
      transition: border-color 0.15s, background 0.15s;
    }
    .k-col.drop-over { border-color: var(--accent); border-style: dashed; background: var(--accent-soft); }
    .k-head { display: flex; align-items: center; justify-content: space-between; font-size: 12px; font-weight: 700; padding-bottom: 6px; border-bottom: 1px solid var(--border); }
    .k-card {
      background: var(--surface); border: 1px solid var(--border); border-radius: 8px;
      padding: 10px; display: flex; flex-direction: column; gap: 5px; cursor: grab;
    }
    .k-card:hover { border-color: var(--accent); }
    .k-card.dragging { opacity: 0.45; border-style: dashed; }
    .k-card-title { font-size: 12.5px; font-weight: 700; line-height: 1.3; }
    .k-meta { display: flex; justify-content: space-between; align-items: center; font-size: 11px; color: var(--muted); gap: 6px; }
    .k-code { font-family: ui-monospace, monospace; font-size: 10.5px; color: var(--muted); }
    .cal-strip { display: grid; grid-template-columns: repeat(7, minmax(125px, 1fr)); gap: 8px; overflow-x: auto; padding-bottom: 4px; }
    .cal-day {
      background: var(--surface-alt); border: 1px solid var(--border); border-radius: 9px;
      padding: 9px; min-height: 118px; display: flex; flex-direction: column; gap: 6px;
    }
    .cal-day.today { border-color: var(--accent); box-shadow: inset 0 2px 0 var(--accent); }
    .cal-day-head { display: flex; justify-content: space-between; align-items: baseline; font-size: 11px; font-weight: 700; border-bottom: 1px solid var(--border); padding-bottom: 4px; }
    .cal-item {
      background: var(--surface); border: 1px solid var(--border); border-left: 3px solid var(--accent);
      border-radius: 6px; padding: 6px 7px; font-size: 11px; display: flex; flex-direction: column; gap: 4px;
    }
    .cal-item.overdue { border-left-color: var(--danger); }
    .cal-item.meter-due { border-left-color: var(--warn); }
    .overdue-tray {
      background: var(--danger-soft); border: 1px solid rgba(220,38,38,0.28);
      border-radius: 9px; padding: 10px 12px; margin-bottom: 12px;
      display: flex; flex-direction: column; gap: 8px;
    }
    .overdue-tray .cal-item .btn { align-self: flex-start; }
    .qr-panel {
      display: flex; gap: 14px; align-items: center; padding: 12px;
      border: 1px solid var(--border); border-radius: 10px; background: var(--surface-alt);
    }
    .qr-box { background: #ffffff; padding: 7px; border-radius: 8px; border: 1px solid #cbd5e1; flex-shrink: 0; line-height: 0; }
    .code-pane {
      background: ${isDark ? '#070a0d' : '#0f172a'}; color: #e2e8f0;
      border-radius: 9px; padding: 12px; font-family: ui-monospace, SFMono-Regular, monospace;
      font-size: 11.3px; line-height: 1.5; overflow: auto; max-height: 290px; white-space: pre;
    }
    .drawer-backdrop, .modal-backdrop {
      position: fixed; inset: 0; background: rgba(0, 0, 0, 0.54); display: none; z-index: 40;
    }
    .drawer-backdrop.open { display: flex; justify-content: flex-end; }
    .modal-backdrop.open { display: flex; align-items: center; justify-content: center; padding: 16px; }
    .drawer {
      background: var(--surface); width: 100%; max-width: 600px; height: 100%;
      overflow-y: auto; border-left: 1px solid var(--border); padding: 20px;
      display: flex; flex-direction: column; gap: 14px;
    }
    .modal {
      background: var(--surface); border: 1px solid var(--border); border-radius: 14px;
      padding: 20px; width: 100%; max-width: 640px; max-height: 92vh; overflow-y: auto;
      display: flex; flex-direction: column; gap: 13px;
    }
    .form-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }
    .field { display: flex; flex-direction: column; gap: 4px; font-size: 11.5px; font-weight: 600; }
    .field.full { grid-column: 1 / -1; }
    .check-item {
      display: flex; align-items: center; gap: 8px; padding: 7px 10px;
      border: 1px solid var(--border); border-radius: 8px; background: var(--surface-alt); font-size: 12px;
    }
    .check-item.done { opacity: 0.7; text-decoration: line-through; }
    .audit-item { border-left: 2px solid var(--accent); padding: 4px 0 4px 10px; font-size: 12px; }
    .toast { font-size: 12px; color: var(--ok); font-weight: 700; }
    .health-bar { height: 7px; width: 100%; background: var(--surface-alt); border-radius: 99px; overflow: hidden; margin-top: 5px; }
    .health-fill { height: 100%; border-radius: 99px; }
    .seg { display: inline-flex; border: 1px solid var(--border); border-radius: 8px; overflow: hidden; }
    .seg button { border: 0; background: var(--surface); color: var(--muted); padding: 6px 10px; font-size: 11.5px; font-weight: 600; cursor: pointer; white-space: nowrap; }
    .seg button.active { background: var(--accent); color: #fff; }
    .watch-row { cursor: pointer; padding: 6px; margin: -6px -6px 6px; border-radius: 8px; transition: background 0.15s; }
    .watch-row:hover { background: var(--surface-alt); }
    .asset-kpi-row { display: grid; grid-template-columns: repeat(4, 1fr); gap: 8px; }
    .mini-kpi { background: var(--surface-alt); border: 1px solid var(--border); border-radius: 8px; padding: 8px 10px; }
    .mini-kpi-lbl { font-size: 10px; text-transform: uppercase; letter-spacing: 0.04em; color: var(--muted); font-weight: 700; }
    .mini-kpi-val { font-size: 15px; font-weight: 800; margin-top: 2px; font-variant-numeric: tabular-nums; }
    @media (max-width: 860px) {
      .shell { grid-template-columns: 1fr; }
      .sidebar { display: none; }
      .tab-strip { display: flex; }
      .split-2 { grid-template-columns: 1fr; }
      .form-grid { grid-template-columns: 1fr; }
      .asset-kpi-row { grid-template-columns: repeat(2, 1fr); }
    }
    @media (max-width: 720px) {
      nav.nav { display: none; }
      header.topbar { padding: 11px 14px; }
      .content { padding: 14px; }
    }
    @media print {
      .sidebar, .tab-strip, header.topbar, .drawer-backdrop { display: none !important; }
      body { background: #fff; color: #000; }
    }
  </style>
</head>
<body>
  <div class="shell">
    <aside class="sidebar" aria-label="CMMS modules">
      <div class="brand">
        <div class="brand-mark">${monogram}</div>
        <div>
          <div class="brand-title">${safeTitle}</div>
          <div class="brand-sub">${esc(tpl.shortLabel)} · Multi-Site</div>
        </div>
      </div>

      <div class="site-scope">
        <div class="site-scope-label"><span>Active Location</span><span id="site-count-lbl">0 Sites</span></div>
        <select id="global-site-select" aria-label="Select site location"></select>
      </div>

      <nav class="nav" id="sidebar-nav"></nav>

      <div class="side-foot">
        <div><strong>Labor Rate:</strong> <span id="foot-rate">$${tpl.laborRate}</span> / hr</div>
        <div><strong>Failure Codes:</strong> ${tpl.failureCodes.length} active</div>
        <div>Auto-saved in browser storage.</div>
      </div>
    </aside>

    <div class="main">
      <div class="tab-strip" id="mobile-tabs" aria-label="Quick module switch"></div>
      <header class="topbar">
        <div>
          <h1 class="topbar-title" id="page-title">Command Dashboard</h1>
          <div class="topbar-sub" id="page-sub">${esc(tpl.tagline)}</div>
        </div>
        <div class="actions">
          <span class="toast" id="toast" aria-live="polite"></span>
          <button type="button" class="btn" id="import-data-top">Import Data</button>
          <button type="button" class="btn" id="report-breakdown-top">+ Breakdown</button>
          <button type="button" class="btn btn-primary" id="new-wo-top">+ Work Order</button>
        </div>
      </header>
      <main class="content" id="view-root"></main>
    </div>
  </div>

  <div class="drawer-backdrop" id="wo-drawer-backdrop">
    <div class="drawer" id="wo-drawer" role="dialog" aria-modal="true" aria-label="Detail drawer"></div>
  </div>

  <div class="modal-backdrop" id="modal-backdrop">
    <div class="modal" id="modal-body" role="dialog" aria-modal="true"></div>
  </div>

  <script>
    (function() {
      var STORAGE_KEY = ${JSON.stringify(storageKey)};
      var SEED = ${safeJsonForScript(clientSeed)};
      var SCAFFOLD = ${safeJsonForScript(clientScaffold)};
      var STATUSES = ['Open', 'In Progress', 'Awaiting Parts', 'Completed'];
      var PRIORITIES = ['Critical', 'High', 'Medium', 'Low'];
      var WO_TYPES = ['Breakdown', 'Preventive', 'Inspection', 'Calibration'];
      var PM_FREQS = ['All', 'Weekly', 'Monthly', 'Quarterly', 'Meter-Based'];
      var TECHS = SEED.technicians;
      var FAILURE_CODES = SEED.failureCodes;
      var REGIONS = ['North', 'South', 'East', 'West', 'Central'];
      var CITIES = ['Mumbai', 'Delhi', 'Bengaluru', 'Pune', 'Hyderabad', 'Chennai', 'Kolkata', 'Ahmedabad', 'Jaipur', 'Kochi', 'Noida', 'Surat', 'Indore', 'Nagpur', 'Lucknow', 'Chandigarh', 'Vadodara', 'Coimbatore', 'Vizag', 'Bhopal'];

      function escHtml(s) {
        return String(s == null ? '' : s)
          .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
      }
      function todayOffset(days) {
        return new Date(Date.now() + days * 86400000).toISOString().slice(0, 10);
      }
      function shortDayLabel(iso) {
        var d = new Date(iso + 'T12:00:00');
        return ['Sun','Mon','Tue','Wed','Thu','Fri','Sat'][d.getDay()] + ' ' + iso.slice(5);
      }
      function makeSiteList(count) {
        var out = [];
        for (var i = 1; i <= count; i++) {
          var code = 'SITE-' + String(i).padStart(3, '0');
          var city = CITIES[(i - 1) % CITIES.length];
          var region = REGIONS[(i - 1) % REGIONS.length];
          out.push({
            id: code,
            code: code,
            name: city + ' ' + SEED.shortLabel.replace(' CMMS', '') + ' Hub #' + i,
            region: region,
            city: city,
            manager: TECHS[(i - 1) % TECHS.length],
            laborRate: SEED.laborRate + ((i % 4) * 5 - 5)
          });
        }
        return out;
      }

      function defaultState() {
        var sites = makeSiteList(12);
        var primary = sites[0].id;
        var assets = SEED.assets.map(function(a, idx) {
          var siteId = idx < 3 ? primary : sites[idx % 4].id;
          return {
            id: a.id, siteId: siteId, name: a.name, location: a.location, manufacturer: a.manufacturer,
            criticality: a.criticality, status: a.status, health: a.health, uptime: a.uptime,
            meterLabel: a.meterLabel, meterValue: a.meterValue, meterUnit: a.meterUnit,
            lastPm: todayOffset(a.lastPmOffsetDays),
            meterHistory: [{ ts: 'Baseline', value: a.meterValue, by: 'Telemetry' }]
          };
        });
        function assetSite(assetId) {
          var f = assets.find(function(x) { return x.id === assetId; });
          return f ? f.siteId : primary;
        }
        var workOrders = SEED.workOrders.map(function(w) {
          return {
            id: w.id, siteId: assetSite(w.assetId), title: w.title, assetId: w.assetId, type: w.type,
            priority: w.priority, status: w.status, assignee: w.assignee,
            dueDate: todayOffset(w.dueOffsetDays), estHours: w.estHours,
            loggedHours: w.loggedHours, downtimeHrs: w.downtimeHrs,
            failureCode: w.failureCode || FAILURE_CODES[0] || 'GEN-00',
            description: w.description,
            checklist: (w.checklist || []).map(function(c) { return { text: c.text, done: c.done }; }),
            partsUsed: (w.partsUsed || []).map(function(p) { return Object.assign({}, p); }),
            notes: (w.notes || []).map(function(n) { return Object.assign({}, n); })
          };
        });
        var pmSchedules = SEED.pmSchedules.map(function(p) {
          return {
            id: p.id, siteId: assetSite(p.assetId), name: p.name, assetId: p.assetId, frequency: p.frequency,
            assignee: p.assignee, nextDue: todayOffset(p.nextDueOffsetDays),
            estHours: p.estHours, meterTrigger: p.meterTrigger || null, tasks: p.tasks
          };
        });
        var parts = SEED.parts.map(function(p, idx) {
          return Object.assign({ siteId: idx < 3 ? primary : sites[idx % 4].id }, p);
        });
        return {
          sites: sites,
          assets: assets,
          pmSchedules: pmSchedules,
          workOrders: workOrders,
          parts: parts,
          auditLog: SEED.auditLog.map(function(e) { return { ts: e.ts, text: e.text, siteId: primary }; })
        };
      }

      var state;
      try {
        var raw = localStorage.getItem(STORAGE_KEY);
        state = raw ? JSON.parse(raw) : defaultState();
        if (!state || !Array.isArray(state.sites) || !Array.isArray(state.workOrders)) state = defaultState();
      } catch (e) {
        state = defaultState();
      }

      var activeSiteId = 'ALL';
      var activeTab = 'dashboard';
      var woViewMode = 'list';
      var pmViewMode = 'table';
      var pmFreqFilter = 'All';
      var scaffoldTab = 'sql';
      var siteSearch = '';
      var siteRegion = 'All';
      var filters = { q: '', status: 'All', priority: 'All', type: 'All' };
      var draggedWoId = null;

      function save() {
        try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); } catch (e) {}
      }
      function siteById(id) {
        return state.sites.find(function(s) { return s.id === id; });
      }
      function siteName(id) {
        var s = siteById(id);
        return s ? (s.code + ' · ' + s.city) : (id || 'Unassigned');
      }
      function activeLaborRate(siteId) {
        var s = siteById(siteId || activeSiteId);
        return (s && s.laborRate) ? Number(s.laborRate) : SEED.laborRate;
      }
      function scoped(arr) {
        if (activeSiteId === 'ALL') return arr;
        return arr.filter(function(item) { return item.siteId === activeSiteId; });
      }
      function logEvent(msg, siteId) {
        var d = new Date();
        var stamp = String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');
        state.auditLog.unshift({ ts: 'Today ' + stamp, text: msg, siteId: siteId || (activeSiteId === 'ALL' ? (state.sites[0] && state.sites[0].id) : activeSiteId) });
        state.auditLog = state.auditLog.slice(0, 40);
      }
      function toast(msg) {
        var el = document.getElementById('toast');
        el.textContent = msg;
        clearTimeout(window.__cmmsToast);
        window.__cmmsToast = setTimeout(function() { el.textContent = ''; }, 3000);
      }
      function statusCls(st) {
        if (st === 'Completed' || st === 'Operational' || st === 'On Track') return 'st-ok';
        if (st === 'Awaiting Parts' || st === 'Due Soon' || st === 'Degraded' || st === 'Meter Due') return 'st-warn';
        if (st === 'Overdue' || st === 'Down' || st === 'Critical') return 'st-crit';
        return 'st-blue';
      }
      function woCost(wo) {
        var labor = (Number(wo.loggedHours) || 0) * activeLaborRate(wo.siteId);
        var parts = (wo.partsUsed || []).reduce(function(s, p) { return s + (Number(p.qty) * Number(p.unitCost)); }, 0);
        return labor + parts;
      }
      function assetById(id) { return state.assets.find(function(a) { return a.id === id; }); }
      function isMeterPmDue(pm) {
        if (!pm || !pm.meterTrigger) return false;
        var a = assetById(pm.assetId);
        return !!(a && Number(a.meterValue) >= Number(pm.meterTrigger));
      }
      function populate100Sites() {
        var fullSites = makeSiteList(100);
        var existingMap = {};
        state.sites.forEach(function(s) { existingMap[s.id] = s; });
        fullSites.forEach(function(s) { if (!existingMap[s.id]) state.sites.push(s); });
        // Ensure every new site up to 100 has sample assets, PM, WO & part so every location is populated immediately
        var assetIds = {}; var siteHasAsset = {};
        state.assets.forEach(function(a) { assetIds[a.id] = true; if (a.siteId) siteHasAsset[a.siteId] = true; });
        var baseAsset = SEED.assets[0];
        var basePm = SEED.pmSchedules[0];
        var basePart = SEED.parts[0];
        for (var i = 2; i <= 100; i++) {
          var sid = 'SITE-' + String(i).padStart(3, '0');
          var aid = 'AST-S' + String(i).padStart(3, '0') + '-01';
          if (!siteHasAsset[sid] && !assetIds[aid]) {
            state.assets.push({
              id: aid, siteId: sid, name: baseAsset.name + ' (S' + i + ')',
              location: 'Zone A · ' + CITIES[(i - 1) % CITIES.length], manufacturer: baseAsset.manufacturer,
              criticality: i % 3 === 0 ? 'Critical' : 'High', status: i % 9 === 0 ? 'Degraded' : 'Operational',
              health: 70 + (i % 28), uptime: Number((95 + (i % 49) * 0.1).toFixed(1)),
              meterLabel: baseAsset.meterLabel, meterValue: 1200 + i * 35, meterUnit: baseAsset.meterUnit,
              lastPm: todayOffset(-(i % 25)), meterHistory: [{ ts: 'Baseline', value: 1200 + i * 35, by: 'Telemetry' }]
            });
            state.pmSchedules.push({
              id: 'PM-S' + String(i).padStart(3, '0'), siteId: sid, name: basePm.name + ' (S' + i + ')',
              assetId: aid, frequency: i % 2 === 0 ? 'Monthly' : 'Quarterly', assignee: TECHS[i % TECHS.length],
              nextDue: todayOffset((i % 16) - 2), estHours: basePm.estHours, meterTrigger: null, tasks: basePm.tasks
            });
            state.workOrders.push({
              id: 'WO-S' + String(i).padStart(3, '0'), siteId: sid, title: 'Scheduled Inspection · ' + CITIES[(i - 1) % CITIES.length],
              assetId: aid, type: i % 5 === 0 ? 'Breakdown' : 'Preventive', priority: i % 5 === 0 ? 'High' : 'Medium',
              status: STATUSES[i % 4], assignee: TECHS[i % TECHS.length], dueDate: todayOffset((i % 10) - 1),
              estHours: 2.0, loggedHours: i % 2 === 0 ? 1.5 : 0, downtimeHrs: i % 5 === 0 ? 1.2 : 0,
              failureCode: FAILURE_CODES[i % FAILURE_CODES.length], description: 'Multi-site routine maintenance ticket for ' + sid,
              checklist: [{ text: 'Verify safety isolation', done: i % 4 === 3 }, { text: 'Log inspection reading', done: i % 4 === 3 }],
              partsUsed: [], notes: []
            });
            state.parts.push({
              code: 'SKU-S' + String(i).padStart(3, '0'), siteId: sid, name: basePart.name,
              qty: 3 + (i % 12), reorderAt: 5, unitCost: basePart.unitCost, bin: 'B-' + (1 + (i % 20))
            });
          }
        }
        logEvent('Generated full 100-site multi-location network with assets, PMs, WOs & MRO stock.', 'SITE-001');
        save(); toast('100 Sites Loaded & Populated!'); render();
      }

      function buildQrSvg(code, size) {
        var n = 17, sz = size || 84, cell = sz / n, seed = 2166136261;
        for (var i = 0; i < code.length; i++) { seed ^= code.charCodeAt(i); seed = Math.imul(seed, 16777619) >>> 0; }
        function isFinder(r, c) {
          var tl = r < 6 && c < 6, tr = r < 6 && c >= n - 6, bl = r >= n - 6 && c < 6;
          if (!tl && !tr && !bl) return null;
          var lr = r >= n - 6 ? r - (n - 6) : r, lc = c >= n - 6 ? c - (n - 6) : c;
          if (lr === 5 || lc === 5) return false;
          if (lr === 0 || lr === 4 || lc === 0 || lc === 4) return true;
          return lr === 2 && lc === 2;
        }
        var rects = '';
        for (var r = 0; r < n; r++) {
          for (var c = 0; c < n; c++) {
            var f = isFinder(r, c);
            var on = f !== null ? f : (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0, ((seed >>> 28) & 1) === 1);
            if (on) rects += '<rect x="' + (c * cell).toFixed(2) + '" y="' + (r * cell).toFixed(2) + '" width="' + (cell + 0.15).toFixed(2) + '" height="' + (cell + 0.15).toFixed(2) + '" fill="#0f172a"/>';
          }
        }
        return '<svg xmlns="http://www.w3.org/2000/svg" width="' + sz + '" height="' + sz + '" viewBox="0 0 ' + sz + ' ' + sz + '"><rect width="' + sz + '" height="' + sz + '" fill="#fff"/>' + rects + '</svg>';
      }
      function downloadFile(filename, content, mime) {
        var blob = new Blob([content], { type: mime || 'text/plain;charset=utf-8;' });
        var url = URL.createObjectURL(blob), a = document.createElement('a');
        a.href = url; a.download = filename; a.click();
        setTimeout(function() { URL.revokeObjectURL(url); }, 2000);
        toast('Downloaded ' + filename);
      }
      function exportCsv(filename, headers, rows) {
        var lines = [headers.join(',')].concat(rows.map(function(r) {
          return r.map(function(v) { return '"' + String(v == null ? '' : v).replace(/"/g, '""') + '"'; }).join(',');
        }));
        downloadFile(filename, lines.join('\\n'), 'text/csv;charset=utf-8;');
      }
      function copyText(text, label) {
        if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(text).then(function() { toast('Copied ' + label); }).catch(function() { toast('Use Download button'); });
        } else toast('Use Download button');
      }

      // Robust CSV parser supporting quoted commas
      function parseCsv(text) {
        var lines = String(text || '').replace(/\\r/g, '').split('\\n').filter(function(l) { return l.trim().length > 0; });
        if (lines.length < 2) return [];
        function splitRow(line) {
          var cols = [], cur = '', inQ = false;
          for (var i = 0; i < line.length; i++) {
            var ch = line[i];
            if (ch === '"') { if (inQ && line[i + 1] === '"') { cur += '"'; i++; } else inQ = !inQ; }
            else if (ch === ',' && !inQ) { cols.push(cur.trim()); cur = ''; }
            else cur += ch;
          }
          cols.push(cur.trim());
          return cols;
        }
        var headers = splitRow(lines[0]).map(function(h) { return h.trim(); });
        return lines.slice(1).map(function(ln) {
          var vals = splitRow(ln), obj = {};
          headers.forEach(function(h, idx) { obj[h] = vals[idx] != null ? vals[idx] : ''; });
          return obj;
        });
      }

      function generateWoFromPm(pm) {
        var id = 'WO-' + Math.floor(1100 + Math.random() * 8800);
        state.workOrders.unshift({
          id: id, siteId: pm.siteId, title: pm.name, assetId: pm.assetId, type: 'Preventive',
          priority: isMeterPmDue(pm) ? 'High' : 'Medium', status: 'Open', assignee: pm.assignee,
          dueDate: pm.nextDue, estHours: pm.estHours, loggedHours: 0, downtimeHrs: 0,
          failureCode: FAILURE_CODES[0] || 'GEN-00',
          description: 'Generated from PM schedule ' + pm.id + (pm.meterTrigger ? ' (meter trigger ' + pm.meterTrigger + ')' : ''),
          checklist: String(pm.tasks || 'Inspect equipment|Complete checklist').split('|').map(function(t) { return { text: t.trim(), done: false }; }),
          partsUsed: [], notes: [{ ts: 'Now', author: 'Scheduler', text: 'Created from ' + pm.id }]
        });
        pm.nextDue = todayOffset(pm.frequency === 'Weekly' ? 7 : pm.frequency === 'Monthly' ? 30 : pm.frequency === 'Quarterly' ? 90 : 30);
        logEvent('Generated ' + id + ' from ' + pm.id, pm.siteId);
        save(); toast('Created ' + id); activeTab = 'workorders'; render();
      }

      function metrics() {
        var wos = scoped(state.workOrders);
        var assets = scoped(state.assets);
        var parts = scoped(state.parts);
        var pms = scoped(state.pmSchedules);
        var open = wos.filter(function(w) { return w.status !== 'Completed'; }).length;
        var critical = wos.filter(function(w) { return w.priority === 'Critical' && w.status !== 'Completed'; }).length;
        var pmWos = wos.filter(function(w) { return w.type === 'Preventive'; });
        var pmDone = pmWos.filter(function(w) { return w.status === 'Completed'; }).length;
        var pmCompliance = pmWos.length ? Math.round((pmDone / pmWos.length) * 100) : 100;
        var mttrPool = wos.filter(function(w) { return w.downtimeHrs > 0; });
        var mttr = mttrPool.length ? (mttrPool.reduce(function(a, b) { return a + Number(b.downtimeHrs); }, 0) / mttrPool.length) : 0;
        var breakdowns = Math.max(1, wos.filter(function(w) { return w.type === 'Breakdown'; }).length);
        var mtbf = Math.round((Math.max(1, assets.length) * 168) / breakdowns);
        var totalCost = wos.reduce(function(a, b) { return a + woCost(b); }, 0);
        var lowStock = parts.filter(function(p) { return Number(p.qty) <= Number(p.reorderAt); }).length;
        var overduePm = pms.filter(function(p) { return p.nextDue < todayOffset(0) || isMeterPmDue(p); }).length;
        return { open: open, total: wos.length, critical: critical, pmCompliance: pmCompliance, mttr: mttr, mtbf: mtbf, totalCost: totalCost, lowStock: lowStock, overduePm: overduePm, assetCount: assets.length };
      }

      var MODULES = [
        { id: 'dashboard', label: 'Dashboard' },
        { id: 'sites', label: 'Sites (Locations)' },
        { id: 'workorders', label: 'Work Orders' },
        { id: 'pm', label: 'PM Schedules' },
        { id: 'assets', label: 'Assets' },
        { id: 'parts', label: 'Spare Parts' },
        { id: 'reports', label: 'Reports & Import' }
      ];
      function modCount(id) {
        if (id === 'sites') return state.sites.length;
        if (id === 'workorders') return scoped(state.workOrders).filter(function(w) { return w.status !== 'Completed'; }).length;
        if (id === 'pm') return scoped(state.pmSchedules).length;
        if (id === 'assets') return scoped(state.assets).length;
        if (id === 'parts') return scoped(state.parts).filter(function(p) { return Number(p.qty) <= Number(p.reorderAt); }).length;
        return '';
      }

      function renderGlobalSiteSelector() {
        var sel = document.getElementById('global-site-select');
        document.getElementById('site-count-lbl').textContent = state.sites.length + ' Sites';
        document.getElementById('foot-rate').textContent = '$' + activeLaborRate();
        sel.innerHTML = '<option value="ALL"' + (activeSiteId === 'ALL' ? ' selected' : '') + '>All Sites (' + state.sites.length + ' Locations)</option>' +
          state.sites.map(function(s) {
            return '<option value="' + escHtml(s.id) + '"' + (activeSiteId === s.id ? ' selected' : '') + '>' + escHtml(s.code + ' · ' + s.city + ' (' + s.region + ')') + '</option>';
          }).join('');
        sel.onchange = function() {
          activeSiteId = sel.value;
          toast(activeSiteId === 'ALL' ? 'Showing all ' + state.sites.length + ' sites' : 'Scoped to ' + siteName(activeSiteId));
          render();
        };
      }

      function renderNavs() {
        renderGlobalSiteSelector();
        document.getElementById('sidebar-nav').innerHTML = MODULES.map(function(m) {
          var c = modCount(m.id);
          return '<button type="button" class="nav-btn ' + (activeTab === m.id ? 'active' : '') + '" data-tab="' + m.id + '"><span>' + m.label + '</span>' + (c !== '' ? '<span class="nav-count">' + c + '</span>' : '') + '</button>';
        }).join('');
        document.getElementById('mobile-tabs').innerHTML = MODULES.map(function(m) {
          var c = modCount(m.id);
          return '<button type="button" class="' + (activeTab === m.id ? 'active' : '') + '" data-tab="' + m.id + '">' + m.label + (c !== '' ? ' (' + c + ')' : '') + '</button>';
        }).join('');
        document.querySelectorAll('[data-tab]').forEach(function(btn) {
          btn.addEventListener('click', function() { activeTab = btn.getAttribute('data-tab'); render(); });
        });
      }

      function renderDashboard(root) {
        var m = metrics();
        var wos = scoped(state.workOrders);
        var assets = scoped(state.assets);
        var logs = activeSiteId === 'ALL' ? state.auditLog : state.auditLog.filter(function(l) { return l.siteId === activeSiteId; });

        var statusBars = STATUSES.map(function(st) {
          var c = wos.filter(function(w) { return w.status === st; }).length;
          var pct = m.total ? Math.round((c / m.total) * 100) : 0;
          var cls = st === 'Completed' ? 'ok' : st === 'Awaiting Parts' ? 'warn' : '';
          return '<div class="bar-row"><span>' + st + '</span><div class="bar-track"><div class="bar-fill ' + cls + '" style="width:' + pct + '%"></div></div><span class="mono">' + c + '</span></div>';
        }).join('');

        var critAssets = assets.slice().sort(function(a, b) { return a.health - b.health; }).slice(0, 5).map(function(a) {
          var color = a.health < 65 ? 'var(--danger)' : a.health < 85 ? 'var(--warn)' : 'var(--ok)';
          return '<div class="watch-row" data-open-asset="' + escHtml(a.id) + '">' +
            '<div style="display:flex;justify-content:space-between;font-size:12px;"><strong>' + escHtml(a.name) + '</strong><span class="mono" style="color:' + color + ';">' + a.health + '%</span></div>' +
            '<div class="muted">' + escHtml(a.id) + ' · ' + escHtml(siteName(a.siteId)) + ' · ' + Number(a.meterValue).toLocaleString() + ' ' + escHtml(a.meterUnit) + '</div>' +
            '<div class="health-bar"><div class="health-fill" style="width:' + a.health + '%;background:' + color + ';"></div></div></div>';
        }).join('');

        var openRows = wos.filter(function(w) { return w.status !== 'Completed'; }).slice(0, 6).map(function(w) {
          return '<tr class="clickable" data-open-wo="' + escHtml(w.id) + '"><td class="mono">' + escHtml(w.id) + '</td>' +
            '<td><strong>' + escHtml(w.title) + '</strong><div class="muted">' + escHtml(siteName(w.siteId)) + ' · ' + escHtml(w.assignee) + '</div></td>' +
            '<td class="badge ' + statusCls(w.priority) + '">' + escHtml(w.priority) + '</td>' +
            '<td class="badge ' + statusCls(w.status) + '">' + escHtml(w.status) + '</td>' +
            '<td class="mono">' + escHtml(w.dueDate) + '</td></tr>';
        }).join('');

        var auditHtml = logs.slice(0, 5).map(function(a) {
          return '<div class="audit-item"><div>' + escHtml(a.text) + '</div><div class="muted">' + escHtml(a.ts) + '</div></div>';
        }).join('');

        root.innerHTML =
          '<section class="kpi-grid">' +
            '<div class="card"><div class="kpi-label">Active Sites</div><div class="kpi-val">' + (activeSiteId === 'ALL' ? state.sites.length : 1) + '</div><div class="kpi-foot">' + (activeSiteId === 'ALL' ? 'Across ' + REGIONS.length + ' regions' : escHtml(siteName(activeSiteId))) + '</div></div>' +
            '<div class="card"><div class="kpi-label">Open Work Orders</div><div class="kpi-val">' + m.open + '</div><div class="kpi-foot">' + m.critical + ' critical active</div></div>' +
            '<div class="card"><div class="kpi-label">PM Compliance</div><div class="kpi-val ' + (m.pmCompliance >= 80 ? 'ok' : 'warn') + '">' + m.pmCompliance + '%</div><div class="kpi-foot">' + m.overduePm + ' overdue / meter due</div></div>' +
            '<div class="card"><div class="kpi-label">MTTR / MTBF</div><div class="kpi-val">' + m.mttr.toFixed(1) + 'h</div><div class="kpi-foot">MTBF ' + m.mtbf + 'h reliability</div></div>' +
            '<div class="card"><div class="kpi-label">Maint. Spend</div><div class="kpi-val">$' + Math.round(m.totalCost).toLocaleString() + '</div><div class="kpi-foot">' + m.assetCount + ' tracked assets</div></div>' +
            '<div class="card"><div class="kpi-label">Low Stock SKUs</div><div class="kpi-val ' + (m.lowStock > 0 ? 'crit' : 'ok') + '">' + m.lowStock + '</div><div class="kpi-foot">At or below reorder</div></div>' +
          '</section>' +
          '<section class="split-2">' +
            '<div class="card"><div class="section-head"><h2 class="section-title">Active Work Orders Queue</h2><button type="button" class="btn btn-sm" id="jump-wos">Open Kanban Board</button></div>' +
              '<div class="table-wrap"><table><thead><tr><th>ID</th><th>Work Order</th><th>Priority</th><th>Status</th><th>Due</th></tr></thead><tbody>' + (openRows || '<tr><td colspan="5" class="muted">No active work orders at this site.</td></tr>') + '</tbody></table></div></div>' +
            '<div class="card"><div class="section-head"><h2 class="section-title">Asset Health Watchlist</h2><button type="button" class="btn btn-sm" id="jump-sites">Manage Sites (' + state.sites.length + ')</button></div>' + (critAssets || '<div class="muted">No assets at this site.</div>') + '</div>' +
          '</section>' +
          '<section class="split-2">' +
            '<div class="card"><div class="section-head"><h2 class="section-title">Work Order Status Breakdown</h2></div>' + statusBars + '</div>' +
            '<div class="card"><div class="section-head"><h2 class="section-title">Live Activity &amp; Audit Trail</h2></div><div style="display:flex;flex-direction:column;gap:8px;">' + (auditHtml || '<div class="muted">No activity logged for this site yet.</div>') + '</div></div>' +
          '</section>';

        document.getElementById('jump-wos').addEventListener('click', function() { activeTab = 'workorders'; woViewMode = 'board'; render(); });
        document.getElementById('jump-sites').addEventListener('click', function() { activeTab = 'sites'; render(); });
        root.querySelectorAll('[data-open-wo]').forEach(function(el) { el.addEventListener('click', function() { openWoDrawer(el.getAttribute('data-open-wo')); }); });
        root.querySelectorAll('[data-open-asset]').forEach(function(el) { el.addEventListener('click', function() { openAssetDrawer(el.getAttribute('data-open-asset')); }); });
      }

      function renderSites(root) {
        var list = state.sites.filter(function(s) {
          var mr = siteRegion === 'All' || s.region === siteRegion;
          var mq = !siteSearch || (s.code + ' ' + s.name + ' ' + s.city + ' ' + s.manager).toLowerCase().indexOf(siteSearch.toLowerCase()) !== -1;
          return mr && mq;
        });

        var rows = list.map(function(s) {
          var aCnt = state.assets.filter(function(a) { return a.siteId === s.id; }).length;
          var oCnt = state.workOrders.filter(function(w) { return w.siteId === s.id && w.status !== 'Completed'; }).length;
          var pCnt = state.pmSchedules.filter(function(p) { return p.siteId === s.id; }).length;
          var stCnt = state.parts.filter(function(p) { return p.siteId === s.id && Number(p.qty) <= Number(p.reorderAt); }).length;
          var isCur = activeSiteId === s.id;
          return '<tr style="' + (isCur ? 'background:var(--accent-soft);' : '') + '">' +
            '<td class="mono">' + escHtml(s.code) + '</td>' +
            '<td><strong>' + escHtml(s.name) + '</strong><div class="muted">' + escHtml(s.city) + ' · ' + escHtml(s.region) + ' Region</div></td>' +
            '<td>' + escHtml(s.manager) + '</td>' +
            '<td class="mono">$' + s.laborRate + '/hr</td>' +
            '<td class="mono">' + aCnt + '</td><td class="mono">' + oCnt + '</td><td class="mono">' + pCnt + '</td>' +
            '<td class="mono ' + (stCnt > 0 ? 'st-crit' : '') + '">' + stCnt + '</td>' +
            '<td><div class="toolbar">' +
              '<button type="button" class="btn btn-primary btn-sm scope-site" data-site="' + escHtml(s.id) + '">' + (isCur ? 'Active' : 'Open Site') + '</button>' +
              '<button type="button" class="btn btn-sm edit-site" data-site="' + escHtml(s.id) + '">Edit</button>' +
            '</div></td></tr>';
        }).join('');

        root.innerHTML =
          '<section class="card">' +
            '<div class="section-head"><div><h2 class="section-title">Multi-Site / Location Directory (' + state.sites.length + ' Sites)</h2><div class="muted">Every module (Work Orders, PM, Assets, Parts, Reports) automatically scopes to the selected site</div></div>' +
            '<div class="toolbar">' +
              (state.sites.length < 100 ? '<button type="button" class="btn btn-sm" id="gen-100-sites">Load 100 Sites Network</button>' : '') +
              '<button type="button" class="btn btn-sm" id="imp-sites-btn">Import Sites CSV/JSON</button>' +
              '<button type="button" class="btn btn-sm" id="exp-sites-btn">Export CSV</button>' +
              '<button type="button" class="btn btn-primary btn-sm" id="add-site-btn">+ Add Site</button>' +
            '</div></div>' +
            '<div class="toolbar" style="margin-bottom:10px;">' +
              '<input id="site-q" placeholder="Search site code, city, manager..." value="' + escHtml(siteSearch) + '" style="min-width:220px;" />' +
              '<select id="site-reg"><option value="All">All Regions</option>' + REGIONS.map(function(r) { return '<option' + (siteRegion === r ? ' selected' : '') + '>' + r + '</option>'; }).join('') + '</select>' +
              (activeSiteId !== 'ALL' ? '<button type="button" class="btn btn-sm" id="clear-site-scope">Show All Sites</button>' : '') +
            '</div>' +
            '<div class="table-wrap"><table><thead><tr><th>Code</th><th>Site / Location</th><th>Manager</th><th>Rate</th><th>Assets</th><th>Open WOs</th><th>PMs</th><th>Low Stock</th><th>Actions</th></tr></thead><tbody>' +
            (rows || '<tr><td colspan="9" class="muted">No matching sites.</td></tr>') + '</tbody></table></div></section>';

        document.getElementById('site-q').addEventListener('input', function(e) { siteSearch = e.target.value; renderSites(root); document.getElementById('site-q').focus(); });
        document.getElementById('site-reg').addEventListener('change', function(e) { siteRegion = e.target.value; renderSites(root); });
        if (document.getElementById('clear-site-scope')) document.getElementById('clear-site-scope').addEventListener('click', function() { activeSiteId = 'ALL'; render(); });
        if (document.getElementById('gen-100-sites')) document.getElementById('gen-100-sites').addEventListener('click', populate100Sites);
        document.getElementById('imp-sites-btn').addEventListener('click', function() { openImportModal('sites'); });
        document.getElementById('exp-sites-btn').addEventListener('click', function() {
          exportCsv('cmms-sites.csv', ['id','code','name','region','city','manager','laborRate'], state.sites.map(function(s) { return [s.id, s.code, s.name, s.region, s.city, s.manager, s.laborRate]; }));
        });
        document.getElementById('add-site-btn').addEventListener('click', function() { openSiteModal(null); });
        root.querySelectorAll('.scope-site').forEach(function(btn) {
          btn.addEventListener('click', function() {
            activeSiteId = btn.getAttribute('data-site'); activeTab = 'dashboard'; toast('Switched to ' + siteName(activeSiteId)); render();
          });
        });
        root.querySelectorAll('.edit-site').forEach(function(btn) {
          btn.addEventListener('click', function() { openSiteModal(btn.getAttribute('data-site')); });
        });
      }

      function renderWorkOrders(root) {
        var list = scoped(state.workOrders).filter(function(w) {
          var mq = !filters.q || (w.id + ' ' + w.title + ' ' + w.assetId + ' ' + w.assignee + ' ' + (w.failureCode || '') + ' ' + (w.siteId || '')).toLowerCase().indexOf(filters.q.toLowerCase()) !== -1;
          var ms = filters.status === 'All' || w.status === filters.status;
          var mp = filters.priority === 'All' || w.priority === filters.priority;
          var mt = filters.type === 'All' || w.type === filters.type;
          return mq && ms && mp && mt;
        });

        var bodyHtml = '';
        if (woViewMode === 'list') {
          var rows = list.slice(0, 120).map(function(w) {
            return '<tr class="clickable" data-open-wo="' + escHtml(w.id) + '">' +
              '<td class="mono">' + escHtml(w.id) + '</td>' +
              '<td><strong>' + escHtml(w.title) + '</strong><div class="muted">' + escHtml(siteName(w.siteId)) + ' · ' + escHtml(w.assetId) + ' · ' + escHtml(w.failureCode || '') + '</div></td>' +
              '<td class="badge ' + statusCls(w.priority) + '">' + escHtml(w.priority) + '</td>' +
              '<td><select class="inline-st" data-wo="' + escHtml(w.id) + '" onclick="event.stopPropagation()">' + STATUSES.map(function(s) { return '<option' + (s === w.status ? ' selected' : '') + '>' + s + '</option>'; }).join('') + '</select></td>' +
              '<td>' + escHtml(w.assignee) + '</td><td class="mono">$' + Math.round(woCost(w)) + '</td><td class="mono">' + escHtml(w.dueDate) + '</td></tr>';
          }).join('');
          bodyHtml = '<div class="table-wrap"><table><thead><tr><th>WO #</th><th>Work Order</th><th>Priority</th><th>Status</th><th>Tech</th><th>Cost</th><th>Due</th></tr></thead><tbody>' + (rows || '<tr><td colspan="7" class="muted">No matching work orders.</td></tr>') + '</tbody></table></div>';
        } else {
          bodyHtml = '<div class="kanban-hint">Drag cards across columns to change stage, or click any card to edit details, checklists, labor &amp; parts.</div>' +
            '<div class="kanban">' + STATUSES.map(function(st) {
            var colItems = list.filter(function(w) { return w.status === st; }).slice(0, 35);
            var cards = colItems.map(function(w) {
              var nextIdx = (STATUSES.indexOf(st) + 1) % STATUSES.length;
              return '<div class="k-card" draggable="true" data-wo-drag="' + escHtml(w.id) + '" data-open-wo="' + escHtml(w.id) + '">' +
                '<div class="k-meta"><span class="mono">' + escHtml(w.id) + '</span><span class="badge ' + statusCls(w.priority) + '">' + escHtml(w.priority) + '</span></div>' +
                '<div class="k-card-title">' + escHtml(w.title) + '</div>' +
                '<div class="muted">' + escHtml(w.siteId) + ' · ' + escHtml(w.assetId) + '</div>' +
                '<div class="k-code">' + escHtml(w.failureCode || '') + '</div>' +
                '<div style="display:flex;justify-content:space-between;align-items:center;margin-top:4px;gap:6px;">' +
                '<span class="mono muted">$' + Math.round(woCost(w)) + '</span>' +
                (st !== 'Completed' ? '<button type="button" class="btn btn-sm k-advance" data-wo="' + escHtml(w.id) + '" data-next="' + STATUSES[nextIdx] + '">→ ' + STATUSES[nextIdx] + '</button>' : '<span class="st-ok badge">Done</span>') +
                '</div></div>';
            }).join('');
            return '<div class="k-col" data-drop-status="' + st + '"><div class="k-head"><span>' + st + '</span><span class="mono">' + list.filter(function(w) { return w.status === st; }).length + '</span></div>' + (cards || '<div class="muted" style="padding:10px 4px;">Drop ticket here</div>') + '</div>';
          }).join('') + '</div>';
        }

        root.innerHTML =
          '<section class="card"><div class="section-head">' +
            '<div class="toolbar">' +
              '<input id="wo-q" placeholder="Search WO #, site, asset..." value="' + escHtml(filters.q) + '" style="min-width:190px;" />' +
              '<select id="wo-st"><option value="All">All Statuses</option>' + STATUSES.map(function(s) { return '<option' + (filters.status === s ? ' selected' : '') + '>' + s + '</option>'; }).join('') + '</select>' +
              '<select id="wo-pr"><option value="All">All Priorities</option>' + PRIORITIES.map(function(p) { return '<option' + (filters.priority === p ? ' selected' : '') + '>' + p + '</option>'; }).join('') + '</select>' +
              '<select id="wo-tp"><option value="All">All Types</option>' + WO_TYPES.map(function(t) { return '<option' + (filters.type === t ? ' selected' : '') + '>' + t + '</option>'; }).join('') + '</select>' +
            '</div>' +
            '<div class="toolbar">' +
              '<div class="seg"><button type="button" id="mode-list" class="' + (woViewMode === 'list' ? 'active' : '') + '">List</button><button type="button" id="mode-board" class="' + (woViewMode === 'board' ? 'active' : '') + '">Kanban</button></div>' +
              '<button type="button" class="btn btn-sm" id="imp-wo">Import</button>' +
              '<button type="button" class="btn btn-sm" id="exp-wo">Export CSV</button>' +
            '</div></div>' + bodyHtml + '</section>';

        document.getElementById('wo-q').addEventListener('input', function(e) { filters.q = e.target.value; renderWorkOrders(root); document.getElementById('wo-q').focus(); });
        document.getElementById('wo-st').addEventListener('change', function(e) { filters.status = e.target.value; renderWorkOrders(root); });
        document.getElementById('wo-pr').addEventListener('change', function(e) { filters.priority = e.target.value; renderWorkOrders(root); });
        document.getElementById('wo-tp').addEventListener('change', function(e) { filters.type = e.target.value; renderWorkOrders(root); });
        document.getElementById('mode-list').addEventListener('click', function() { woViewMode = 'list'; renderWorkOrders(root); });
        document.getElementById('mode-board').addEventListener('click', function() { woViewMode = 'board'; renderWorkOrders(root); });
        document.getElementById('imp-wo').addEventListener('click', function() { openImportModal('workOrders'); });
        document.getElementById('exp-wo').addEventListener('click', function() {
          exportCsv('cmms-work-orders.csv', ['id','siteId','title','assetId','type','failureCode','priority','status','assignee','dueDate','estHours','loggedHours','downtimeHrs','description'], list.map(function(w) { return [w.id, w.siteId, w.title, w.assetId, w.type, w.failureCode || '', w.priority, w.status, w.assignee, w.dueDate, w.estHours, w.loggedHours, w.downtimeHrs, w.description]; }));
        });
        root.querySelectorAll('.inline-st').forEach(function(sel) {
          sel.addEventListener('change', function(e) {
            e.stopPropagation();
            var wo = state.workOrders.find(function(x) { return x.id === sel.getAttribute('data-wo'); });
            if (wo) { wo.status = sel.value; logEvent('Updated ' + wo.id + ' → ' + sel.value, wo.siteId); save(); toast(wo.id + ' → ' + sel.value); render(); }
          });
        });
        root.querySelectorAll('.k-advance').forEach(function(btn) {
          btn.addEventListener('click', function(e) {
            e.stopPropagation();
            var wo = state.workOrders.find(function(x) { return x.id === btn.getAttribute('data-wo'); });
            if (wo) { wo.status = btn.getAttribute('data-next'); logEvent('Moved ' + wo.id + ' → ' + wo.status, wo.siteId); save(); toast(wo.id + ' → ' + wo.status); render(); }
          });
        });
        root.querySelectorAll('.k-card[draggable="true"]').forEach(function(card) {
          card.addEventListener('dragstart', function(e) {
            draggedWoId = card.getAttribute('data-wo-drag'); card.classList.add('dragging');
            if (e.dataTransfer) { e.dataTransfer.setData('text/plain', draggedWoId); e.dataTransfer.effectAllowed = 'move'; }
          });
          card.addEventListener('dragend', function() {
            draggedWoId = null; card.classList.remove('dragging');
            root.querySelectorAll('.k-col').forEach(function(c) { c.classList.remove('drop-over'); });
          });
        });
        root.querySelectorAll('.k-col[data-drop-status]').forEach(function(col) {
          col.addEventListener('dragover', function(e) { e.preventDefault(); col.classList.add('drop-over'); });
          col.addEventListener('dragleave', function() { col.classList.remove('drop-over'); });
          col.addEventListener('drop', function(e) {
            e.preventDefault(); col.classList.remove('drop-over');
            var id = draggedWoId || (e.dataTransfer && e.dataTransfer.getData('text/plain'));
            var target = col.getAttribute('data-drop-status');
            var wo = state.workOrders.find(function(x) { return x.id === id; });
            if (wo && target && wo.status !== target) { wo.status = target; logEvent('Dragged ' + id + ' → ' + target, wo.siteId); save(); toast(id + ' → ' + target); render(); }
          });
        });
        root.querySelectorAll('[data-open-wo]').forEach(function(el) { el.addEventListener('click', function() { openWoDrawer(el.getAttribute('data-open-wo')); }); });
      }

      function renderPM(root) {
        var filtered = scoped(state.pmSchedules).filter(function(pm) { return pmFreqFilter === 'All' || pm.frequency === pmFreqFilter; });
        var freqBar = '<div class="toolbar">' + PM_FREQS.map(function(fr) {
          return '<button type="button" class="btn btn-sm pm-freq ' + (pmFreqFilter === fr ? 'active-filter' : '') + '" data-freq="' + fr + '">' + fr + '</button>';
        }).join('') + '</div>';

        var bodyHtml = '';
        if (pmViewMode === 'table') {
          var rows = filtered.slice(0, 120).map(function(pm) {
            var meterDue = isMeterPmDue(pm);
            var st = pm.nextDue < todayOffset(0) ? 'Overdue' : meterDue ? 'Meter Due' : pm.nextDue <= todayOffset(3) ? 'Due Soon' : 'On Track';
            var a = assetById(pm.assetId);
            var mCell = '<span class="muted">Calendar</span>';
            if (pm.meterTrigger && a) {
              var pct = Math.min(100, Math.round((Number(a.meterValue) / Number(pm.meterTrigger)) * 100));
              mCell = '<div class="mono">' + Number(a.meterValue).toLocaleString() + ' / ' + Number(pm.meterTrigger).toLocaleString() + ' ' + escHtml(a.meterUnit) + (meterDue ? ' <span class="st-crit">DUE</span>' : '') + '</div>' +
                '<div class="bar-track" style="margin-top:4px;max-width:140px;"><div class="bar-fill ' + (pct >= 100 ? 'crit' : pct >= 85 ? 'warn' : 'ok') + '" style="width:' + pct + '%"></div></div>';
            }
            return '<tr><td class="mono">' + escHtml(pm.id) + '</td><td><strong>' + escHtml(pm.name) + '</strong><div class="muted">' + escHtml(siteName(pm.siteId)) + ' · ' + escHtml(pm.assetId) + '</div></td>' +
              '<td>' + escHtml(pm.frequency) + '</td><td>' + mCell + '</td><td>' + escHtml(pm.assignee) + '</td><td class="mono">' + escHtml(pm.nextDue) + '</td>' +
              '<td class="badge ' + statusCls(st) + '">' + st + '</td>' +
              '<td><div class="toolbar"><button type="button" class="btn btn-sm edit-pm" data-pm="' + escHtml(pm.id) + '">Edit</button><button type="button" class="btn btn-primary btn-sm gen-pm" data-pm="' + escHtml(pm.id) + '">Generate WO</button></div></td></tr>';
          }).join('');
          bodyHtml = '<div class="table-wrap"><table><thead><tr><th>PM #</th><th>Schedule Name</th><th>Cadence</th><th>Meter Trigger</th><th>Tech</th><th>Next Due</th><th>Status</th><th>Actions</th></tr></thead><tbody>' + (rows || '<tr><td colspan="8" class="muted">No PM schedules for this site/filter.</td></tr>') + '</tbody></table></div>';
        } else {
          var todayIso = todayOffset(0);
          var overdue = filtered.filter(function(pm) { return pm.nextDue < todayIso || isMeterPmDue(pm); });
          var overdueHtml = overdue.length ? '<div class="overdue-tray"><strong style="font-size:12px;color:var(--danger);">Overdue &amp; Meter-Triggered (' + overdue.length + ')</strong><div class="toolbar">' +
            overdue.slice(0, 12).map(function(pm) {
              return '<div class="cal-item overdue" style="min-width:210px;"><strong>' + escHtml(pm.name) + '</strong><div class="muted">' + escHtml(pm.siteId) + ' · ' + escHtml(pm.nextDue) + '</div><div class="toolbar"><button type="button" class="btn btn-primary btn-sm gen-pm" data-pm="' + escHtml(pm.id) + '">Generate WO</button><button type="button" class="btn btn-sm edit-pm" data-pm="' + escHtml(pm.id) + '">Edit</button></div></div>';
            }).join('') + '</div></div>' : '';
          var dayCells = '';
          for (var d = 0; d < 14; d++) {
            var iso = todayOffset(d);
            var items = filtered.filter(function(pm) { return pm.nextDue === iso; });
            var cards = items.slice(0, 4).map(function(pm) {
              return '<div class="cal-item ' + (isMeterPmDue(pm) ? 'meter-due' : '') + '"><div style="font-weight:700;line-height:1.25;">' + escHtml(pm.name) + '</div><div class="muted">' + escHtml(pm.siteId) + ' · ' + escHtml(pm.estHours) + 'h</div><button type="button" class="btn btn-sm gen-pm" data-pm="' + escHtml(pm.id) + '">Generate WO</button></div>';
            }).join('') + (items.length > 4 ? '<div class="muted">+' + (items.length - 4) + ' more</div>' : '');
            dayCells += '<div class="cal-day ' + (d === 0 ? 'today' : '') + '"><div class="cal-day-head"><span>' + shortDayLabel(iso) + '</span>' + (d === 0 ? '<span style="color:var(--accent);">Today</span>' : '') + '</div>' + (cards || '<div class="muted" style="font-size:10.5px;">Clear</div>') + '</div>';
          }
          bodyHtml = overdueHtml + '<div class="cal-strip">' + dayCells + '</div>';
        }

        root.innerHTML =
          '<section class="card"><div class="section-head"><div><h2 class="section-title">Preventive Maintenance (PM) Schedules</h2><div class="muted">Location-scoped 14-day calendar, meter thresholds &amp; editable PM plans</div></div>' +
          '<div class="toolbar">' +
            '<div class="seg"><button type="button" id="pm-mode-table" class="' + (pmViewMode === 'table' ? 'active' : '') + '">Table</button><button type="button" id="pm-mode-cal" class="' + (pmViewMode === 'calendar' ? 'active' : '') + '">14-Day Calendar</button></div>' +
            '<button type="button" class="btn btn-sm" id="imp-pm">Import</button>' +
            '<button type="button" class="btn btn-primary btn-sm" id="add-pm-btn">+ New PM</button></div></div>' +
          '<div style="margin-bottom:12px;">' + freqBar + '</div>' + bodyHtml + '</section>';

        document.getElementById('pm-mode-table').addEventListener('click', function() { pmViewMode = 'table'; renderPM(root); });
        document.getElementById('pm-mode-cal').addEventListener('click', function() { pmViewMode = 'calendar'; renderPM(root); });
        document.getElementById('imp-pm').addEventListener('click', function() { openImportModal('pmSchedules'); });
        document.getElementById('add-pm-btn').addEventListener('click', function() { openPmModal(null, null); });
        root.querySelectorAll('.pm-freq').forEach(function(b) { b.addEventListener('click', function() { pmFreqFilter = b.getAttribute('data-freq'); renderPM(root); }); });
        root.querySelectorAll('.gen-pm').forEach(function(b) { b.addEventListener('click', function() { var pm = state.pmSchedules.find(function(x) { return x.id === b.getAttribute('data-pm'); }); if (pm) generateWoFromPm(pm); }); });
        root.querySelectorAll('.edit-pm').forEach(function(b) { b.addEventListener('click', function() { openPmModal(null, b.getAttribute('data-pm')); }); });
      }

      function renderAssets(root) {
        var list = scoped(state.assets);
        var cards = list.slice(0, 60).map(function(a) {
          var openCnt = state.workOrders.filter(function(w) { return w.assetId === a.id && w.status !== 'Completed'; }).length;
          var meterDueCnt = state.pmSchedules.filter(function(p) { return p.assetId === a.id && isMeterPmDue(p); }).length;
          var color = a.health < 65 ? 'var(--danger)' : a.health < 85 ? 'var(--warn)' : 'var(--ok)';
          return '<div class="card card-clickable" data-open-asset="' + escHtml(a.id) + '" style="display:flex;flex-direction:column;gap:7px;">' +
            '<div style="display:flex;justify-content:space-between;align-items:flex-start;gap:8px;">' +
              '<div><div class="mono muted">' + escHtml(a.id) + ' · ' + escHtml(a.siteId) + '</div><div style="font-weight:700;font-size:13.5px;">' + escHtml(a.name) + '</div></div>' +
              '<span class="badge ' + statusCls(a.status) + '">' + escHtml(a.status) + '</span></div>' +
            '<div class="muted">' + escHtml(a.manufacturer) + ' · ' + escHtml(a.location) + '</div>' +
            '<div style="display:flex;justify-content:space-between;font-size:11.5px;background:var(--surface-alt);padding:5px 8px;border-radius:7px;border:1px solid var(--border);"><span class="muted">' + escHtml(a.meterLabel) + '</span><strong class="mono">' + Number(a.meterValue).toLocaleString() + ' ' + escHtml(a.meterUnit) + '</strong></div>' +
            (meterDueCnt > 0 ? '<div class="alert-line">PM Meter Threshold Reached</div>' : '') +
            '<div><div style="display:flex;justify-content:space-between;font-size:11px;"><span>Health</span><strong class="mono">' + a.health + '%</strong></div><div class="health-bar"><div class="health-fill" style="width:' + a.health + '%;background:' + color + ';"></div></div></div>' +
            '<div style="display:flex;justify-content:space-between;font-size:11px;" class="muted"><span>Uptime: <strong style="color:var(--text);">' + a.uptime + '%</strong></span><span>Open WOs: <strong style="color:var(--text);">' + openCnt + '</strong></span></div>' +
            '<div style="display:flex;gap:6px;"><button type="button" class="btn btn-sm" style="flex:1;" data-open-asset-btn="' + escHtml(a.id) + '">QR / Edit / Meter</button><button type="button" class="btn btn-danger btn-sm report-bd" data-asset="' + escHtml(a.id) + '">Breakdown</button></div></div>';
        }).join('');
        root.innerHTML =
          '<div class="section-head"><div><h2 class="section-title">Asset Registry &amp; QR Tracking (' + list.length + ')</h2><div class="muted">' + (list.length > 60 ? 'Showing first 60 assets — filter by site selector to inspect any location.' : 'Click any asset card for QR tag, live meter log & full record editing.') + '</div></div>' +
          '<div class="toolbar"><button type="button" class="btn btn-sm" id="imp-assets">Import</button><button type="button" class="btn btn-sm" id="exp-assets">Export CSV</button><button type="button" class="btn btn-primary btn-sm" id="add-asset-btn">+ Add Asset</button></div></div>' +
          '<section class="grid-cards">' + (cards || '<div class="card muted">No assets in this site yet. Add or import assets above.</div>') + '</section>';
        document.getElementById('imp-assets').addEventListener('click', function() { openImportModal('assets'); });
        document.getElementById('add-asset-btn').addEventListener('click', function() { openAssetModal(); });
        document.getElementById('exp-assets').addEventListener('click', function() {
          exportCsv('cmms-assets.csv', ['id','siteId','name','location','manufacturer','criticality','status','health','uptime','meterLabel','meterValue','meterUnit'], list.map(function(a) { return [a.id, a.siteId, a.name, a.location, a.manufacturer, a.criticality, a.status, a.health, a.uptime, a.meterLabel, a.meterValue, a.meterUnit]; }));
        });
        root.querySelectorAll('.report-bd').forEach(function(b) { b.addEventListener('click', function(e) { e.stopPropagation(); openWoModal(b.getAttribute('data-asset'), 'Breakdown', 'Critical'); }); });
        root.querySelectorAll('[data-open-asset-btn]').forEach(function(b) { b.addEventListener('click', function(e) { e.stopPropagation(); openAssetDrawer(b.getAttribute('data-open-asset-btn')); }); });
        root.querySelectorAll('[data-open-asset]').forEach(function(el) { el.addEventListener('click', function() { openAssetDrawer(el.getAttribute('data-open-asset')); }); });
      }

      function renderParts(root) {
        var list = scoped(state.parts);
        var totalVal = list.reduce(function(s, p) { return s + Number(p.qty) * Number(p.unitCost); }, 0);
        var rows = list.slice(0, 120).map(function(p) {
          var st = Number(p.qty) === 0 ? 'Critical' : Number(p.qty) <= Number(p.reorderAt) ? 'Due Soon' : 'Operational';
          var label = Number(p.qty) === 0 ? 'OUT OF STOCK' : Number(p.qty) <= Number(p.reorderAt) ? 'LOW STOCK' : 'In Stock';
          return '<tr><td class="mono">' + escHtml(p.code) + '</td><td><strong>' + escHtml(p.name) + '</strong><div class="muted">' + escHtml(siteName(p.siteId)) + ' · Bin ' + escHtml(p.bin) + '</div></td>' +
            '<td class="mono">' + p.qty + '</td><td class="mono">' + p.reorderAt + '</td><td class="mono">$' + p.unitCost + '</td>' +
            '<td class="mono">$' + (Number(p.qty) * Number(p.unitCost)).toLocaleString() + '</td><td class="badge ' + statusCls(st) + '">' + label + '</td>' +
            '<td><div class="toolbar"><button type="button" class="btn btn-sm p-adj" data-code="' + escHtml(p.code) + '" data-delta="-1">-1</button><button type="button" class="btn btn-primary btn-sm p-adj" data-code="' + escHtml(p.code) + '" data-delta="5">+5</button><button type="button" class="btn btn-sm edit-part" data-code="' + escHtml(p.code) + '">Edit</button></div></td></tr>';
        }).join('');
        root.innerHTML =
          '<section class="card"><div class="section-head"><div><h2 class="section-title">Spare Parts &amp; MRO Inventory</h2><div class="muted">Valuation: <strong>$' + totalVal.toLocaleString() + '</strong> across ' + list.length + ' SKUs</div></div>' +
          '<div class="toolbar"><button type="button" class="btn btn-sm" id="imp-parts">Import</button><button type="button" class="btn btn-sm" id="exp-parts">Export CSV</button><button type="button" class="btn btn-primary btn-sm" id="add-part-btn">+ Add Part</button></div></div>' +
          '<div class="table-wrap"><table><thead><tr><th>SKU</th><th>Part Name</th><th>Qty</th><th>Reorder</th><th>Unit</th><th>Value</th><th>Status</th><th>Actions</th></tr></thead><tbody>' + (rows || '<tr><td colspan="8" class="muted">No spare parts at this site.</td></tr>') + '</tbody></table></div></section>';
        document.getElementById('imp-parts').addEventListener('click', function() { openImportModal('parts'); });
        document.getElementById('add-part-btn').addEventListener('click', function() { openPartModal(null); });
        document.getElementById('exp-parts').addEventListener('click', function() {
          exportCsv('cmms-parts.csv', ['code','siteId','name','bin','qty','reorderAt','unitCost'], list.map(function(p) { return [p.code, p.siteId, p.name, p.bin, p.qty, p.reorderAt, p.unitCost]; }));
        });
        root.querySelectorAll('.p-adj').forEach(function(b) {
          b.addEventListener('click', function() {
            var p = state.parts.find(function(x) { return x.code === b.getAttribute('data-code'); });
            if (p) { p.qty = Math.max(0, Number(p.qty) + Number(b.getAttribute('data-delta'))); logEvent('Adjusted ' + p.code + ' → ' + p.qty, p.siteId); save(); toast(p.code + ' qty → ' + p.qty); render(); }
          });
        });
        root.querySelectorAll('.edit-part').forEach(function(b) { b.addEventListener('click', function() { openPartModal(b.getAttribute('data-code')); }); });
      }

      function renderReports(root) {
        var m = metrics();
        var wos = scoped(state.workOrders);
        var laborTotal = wos.reduce(function(s, w) { return s + (Number(w.loggedHours) || 0) * activeLaborRate(w.siteId); }, 0);
        var partsTotal = wos.reduce(function(s, w) { return s + (w.partsUsed || []).reduce(function(a, b) { return a + b.qty * b.unitCost; }, 0); }, 0);
        var fcBars = FAILURE_CODES.map(function(fc) {
          var c = wos.filter(function(w) { return w.failureCode === fc; }).length;
          var pct = m.total ? Math.round((c / m.total) * 100) : 0;
          return '<div class="bar-row"><span title="' + escHtml(fc) + '">' + escHtml(fc) + '</span><div class="bar-track"><div class="bar-fill warn" style="width:' + pct + '%"></div></div><span class="mono">' + c + '</span></div>';
        }).join('');
        var scMeta = scaffoldTab === 'sql'
          ? { file: 'cmms-schema.sql', mime: 'text/sql;charset=utf-8;', code: SCAFFOLD.sqlSchema, label: 'SQL Schema' }
          : scaffoldTab === 'ts'
            ? { file: 'cmms-types.ts', mime: 'text/typescript;charset=utf-8;', code: SCAFFOLD.tsTypes, label: 'TypeScript Types' }
            : { file: 'cmms-api-spec.json', mime: 'application/json;charset=utf-8;', code: SCAFFOLD.apiSpecJson, label: 'REST API Spec' };

        root.innerHTML =
          '<section class="kpi-grid">' +
            '<div class="card"><div class="kpi-label">MTTR</div><div class="kpi-val">' + m.mttr.toFixed(1) + ' hrs</div></div>' +
            '<div class="card"><div class="kpi-label">MTBF</div><div class="kpi-val ok">' + m.mtbf + ' hrs</div></div>' +
            '<div class="card"><div class="kpi-label">Labor Spend</div><div class="kpi-val">$' + Math.round(laborTotal).toLocaleString() + '</div></div>' +
            '<div class="card"><div class="kpi-label">Parts Spend</div><div class="kpi-val">$' + Math.round(partsTotal).toLocaleString() + '</div></div>' +
          '</section>' +
          '<section class="split-2">' +
            '<div class="card"><div class="section-head"><h2 class="section-title">Failure Code Distribution</h2></div>' + fcBars + '</div>' +
            '<div class="card" style="display:flex;flex-direction:column;gap:8px;"><h2 class="section-title">Import, Export &amp; Maintenance</h2>' +
              '<button type="button" class="btn btn-primary" id="r-imp-any">Import &amp; Update CSV / JSON Data</button>' +
              '<button type="button" class="btn" id="r-exp-all">Export Full Backup JSON (All ' + state.sites.length + ' Sites)</button>' +
              '<button type="button" class="btn" id="r-exp-wo">Export Scoped Work Orders CSV</button>' +
              '<button type="button" class="btn" id="r-gen-100">Load 100 Sites Network</button>' +
              '<button type="button" class="btn btn-danger" id="r-reset">Reset Template Demo Data</button></div>' +
          '</section>' +
          '<section class="card"><div class="section-head"><div><h2 class="section-title">Full-Stack Scaffolding Exports</h2><div class="muted">Multi-site PostgreSQL schema (with sites table), TypeScript types &amp; REST API spec</div></div>' +
            '<div class="toolbar"><div class="seg">' +
              '<button type="button" class="sc-tab ' + (scaffoldTab === 'sql' ? 'active' : '') + '" data-sc="sql">SQL Schema</button>' +
              '<button type="button" class="sc-tab ' + (scaffoldTab === 'ts' ? 'active' : '') + '" data-sc="ts">TypeScript</button>' +
              '<button type="button" class="sc-tab ' + (scaffoldTab === 'api' ? 'active' : '') + '" data-sc="api">REST API</button>' +
            '</div><button type="button" class="btn btn-sm" id="sc-copy">Copy</button><button type="button" class="btn btn-primary btn-sm" id="sc-dl">Download ' + scMeta.file + '</button></div></div>' +
            '<pre class="code-pane">' + escHtml(scMeta.code) + '</pre></section>';

        document.getElementById('r-imp-any').addEventListener('click', function() { openImportModal('assets'); });
        document.getElementById('r-exp-all').addEventListener('click', function() { downloadFile('cmms-full-backup.json', JSON.stringify(state, null, 2), 'application/json'); });
        document.getElementById('r-exp-wo').addEventListener('click', function() { exportCsv('cmms-work-orders.csv', ['id','siteId','title','assetId','type','failureCode','priority','status','assignee','dueDate'], wos.map(function(w) { return [w.id, w.siteId, w.title, w.assetId, w.type, w.failureCode || '', w.priority, w.status, w.assignee, w.dueDate]; })); });
        document.getElementById('r-gen-100').addEventListener('click', populate100Sites);
        document.getElementById('r-reset').addEventListener('click', function() { state = defaultState(); activeSiteId = 'ALL'; save(); toast('Demo data restored'); render(); });
        root.querySelectorAll('.sc-tab').forEach(function(b) { b.addEventListener('click', function() { scaffoldTab = b.getAttribute('data-sc'); renderReports(root); }); });
        document.getElementById('sc-copy').addEventListener('click', function() { copyText(scMeta.code, scMeta.label); });
        document.getElementById('sc-dl').addEventListener('click', function() { downloadFile(scMeta.file, scMeta.code, scMeta.mime); });
      }

      function openSiteModal(editId) {
        var existing = editId ? siteById(editId) : null;
        showModal(
          '<h2 style="font-size:16px;font-weight:800;">' + (existing ? 'Edit Site ' + escHtml(existing.code) : 'Add New Site / Location') + '</h2>' +
          '<form id="m-site" class="form-grid">' +
            '<label class="field">Site Code<input id="ms-code" required value="' + escHtml(existing ? existing.code : ('SITE-' + String(state.sites.length + 1).padStart(3, '0'))) + '" /></label>' +
            '<label class="field">Region<select id="ms-reg">' + REGIONS.map(function(r) { return '<option' + (existing && existing.region === r ? ' selected' : '') + '>' + r + '</option>'; }).join('') + '</select></label>' +
            '<label class="field full">Site Name<input id="ms-name" required value="' + escHtml(existing ? existing.name : '') + '" placeholder="e.g. Pune Plant East" /></label>' +
            '<label class="field">City<input id="ms-city" required value="' + escHtml(existing ? existing.city : '') + '" placeholder="Pune" /></label>' +
            '<label class="field">Site Manager<input id="ms-mgr" value="' + escHtml(existing ? existing.manager : TECHS[0]) + '" /></label>' +
            '<label class="field full">Labor Rate ($/hr)<input id="ms-rate" type="number" min="1" value="' + (existing ? existing.laborRate : SEED.laborRate) + '" /></label>' +
            '<div class="field full" style="flex-direction:row;justify-content:space-between;gap:8px;">' +
              (existing ? '<button type="button" class="btn btn-danger" id="ms-del">Delete Site</button>' : '<span></span>') +
              '<div class="toolbar"><button type="button" class="btn" id="ms-cancel">Cancel</button><button type="submit" class="btn btn-primary">' + (existing ? 'Save Changes' : 'Create Site') + '</button></div></div>' +
          '</form>',
          function(close) {
            document.getElementById('ms-cancel').addEventListener('click', close);
            if (existing) document.getElementById('ms-del').addEventListener('click', function() {
              state.sites = state.sites.filter(function(s) { return s.id !== existing.id; });
              if (activeSiteId === existing.id) activeSiteId = 'ALL';
              save(); close(); toast('Deleted ' + existing.code); render();
            });
            document.getElementById('m-site').addEventListener('submit', function(e) {
              e.preventDefault();
              var code = document.getElementById('ms-code').value.trim();
              var payload = {
                id: existing ? existing.id : code, code: code,
                name: document.getElementById('ms-name').value.trim(),
                region: document.getElementById('ms-reg').value,
                city: document.getElementById('ms-city').value.trim(),
                manager: document.getElementById('ms-mgr').value.trim() || TECHS[0],
                laborRate: Number(document.getElementById('ms-rate').value) || SEED.laborRate
              };
              if (existing) Object.assign(existing, payload); else state.sites.push(payload);
              logEvent((existing ? 'Updated site ' : 'Added site ') + payload.code, payload.id);
              save(); close(); toast('Saved ' + payload.code); render();
            });
          }
        );
      }

      function openImportModal(defaultTarget) {
        var target = defaultTarget || 'assets';
        var parsedRows = [];
        var samples = {
          sites: 'id,code,name,region,city,manager,laborRate\\nSITE-101,SITE-101,Nagpur Hub #101,Central,Nagpur,A. Sharma,70',
          assets: 'id,siteId,name,location,manufacturer,criticality,status,health,uptime,meterLabel,meterValue,meterUnit\\nAST-IMP-01,SITE-001,Imported Chiller #1,Roof South,Carrier,Critical,Operational,96,99.5,Run Hours,1200,hrs',
          workOrders: 'id,siteId,title,assetId,type,failureCode,priority,status,assignee,dueDate,estHours,loggedHours,downtimeHrs,description\\nWO-IMP-01,SITE-001,Imported Calibration Task,AST-IMP-01,Preventive,CAL-04 Drift,High,Open,A. Sharma,' + todayOffset(3) + ',2,0,0,Check gauges',
          pmSchedules: 'id,siteId,name,assetId,frequency,assignee,nextDue,estHours,meterTrigger,tasks\\nPM-IMP-01,SITE-001,Monthly Pump Check,AST-IMP-01,Monthly,R. Patel,' + todayOffset(5) + ',1.5,2000,Inspect seals|Log pressure',
          parts: 'code,siteId,name,bin,qty,reorderAt,unitCost\\nIMP-SKU-1,SITE-001,Imported Bearing Kit,A-09,15,5,42'
        };
        function renderModal() {
          showModal(
            '<h2 style="font-size:16px;font-weight:800;">Import &amp; Update CMMS Data (CSV or JSON)</h2>' +
            '<div class="form-grid">' +
              '<label class="field">Target Table<select id="imp-target">' +
                '<option value="sites"' + (target === 'sites' ? ' selected' : '') + '>Sites (Locations)</option>' +
                '<option value="assets"' + (target === 'assets' ? ' selected' : '') + '>Assets</option>' +
                '<option value="workOrders"' + (target === 'workOrders' ? ' selected' : '') + '>Work Orders</option>' +
                '<option value="pmSchedules"' + (target === 'pmSchedules' ? ' selected' : '') + '>PM Schedules</option>' +
                '<option value="parts"' + (target === 'parts' ? ' selected' : '') + '>Spare Parts</option>' +
              '</select></label>' +
              '<label class="field">Import Mode<select id="imp-mode">' +
                '<option value="merge">Merge &amp; Update Existing (by ID/SKU)</option>' +
                '<option value="append">Append All Rows</option>' +
                '<option value="replace">Replace Selected Site Data</option>' +
              '</select></label>' +
              '<label class="field full">Upload .csv or .json File<input id="imp-file" type="file" accept=".csv,.json,text/csv,application/json" /></label>' +
              '<label class="field full">Or Paste CSV / JSON Text<textarea id="imp-text" rows="5" placeholder="Paste CSV or JSON rows here...">' + escHtml(samples[target]) + '</textarea></label>' +
            '</div>' +
            '<div class="toolbar" style="justify-content:space-between;">' +
              '<div class="toolbar"><button type="button" class="btn btn-sm" id="imp-sample">Download Sample CSV</button><button type="button" class="btn btn-sm" id="imp-parse">Preview Parsed Rows</button></div>' +
              '<span class="mono muted" id="imp-status">Ready to preview</span>' +
            '</div>' +
            '<div id="imp-preview" style="max-height:150px;overflow:auto;"></div>' +
            '<div style="display:flex;justify-content:flex-end;gap:8px;"><button type="button" class="btn" id="imp-cancel">Cancel</button><button type="button" class="btn btn-primary" id="imp-apply">Apply Import</button></div>',
            function(close) {
              function doParse() {
                var rawText = document.getElementById('imp-text').value.trim();
                try {
                  if (rawText.startsWith('[') || rawText.startsWith('{')) {
                    var j = JSON.parse(rawText);
                    parsedRows = Array.isArray(j) ? j : (Array.isArray(j[target]) ? j[target] : [j]);
                  } else {
                    parsedRows = parseCsv(rawText);
                  }
                } catch (err) { parsedRows = []; }
                document.getElementById('imp-status').textContent = parsedRows.length + ' row(s) parsed';
                var pv = document.getElementById('imp-preview');
                if (!parsedRows.length) { pv.innerHTML = '<div class="muted">No valid rows found. Check headers or JSON syntax.</div>'; return; }
                var cols = Object.keys(parsedRows[0]).slice(0, 5);
                pv.innerHTML = '<table><thead><tr>' + cols.map(function(c) { return '<th>' + escHtml(c) + '</th>'; }).join('') + '</tr></thead><tbody>' +
                  parsedRows.slice(0, 5).map(function(r) { return '<tr>' + cols.map(function(c) { return '<td>' + escHtml(r[c]) + '</td>'; }).join('') + '</tr>'; }).join('') + '</tbody></table>';
              }
              document.getElementById('imp-target').addEventListener('change', function(e) { target = e.target.value; renderModal(); });
              document.getElementById('imp-cancel').addEventListener('click', close);
              document.getElementById('imp-sample').addEventListener('click', function() { downloadFile('sample-' + target + '.csv', samples[target], 'text/csv'); });
              document.getElementById('imp-parse').addEventListener('click', doParse);
              document.getElementById('imp-file').addEventListener('change', function(e) {
                var f = e.target.files && e.target.files[0]; if (!f) return;
                var reader = new FileReader();
                reader.onload = function() { document.getElementById('imp-text').value = String(reader.result || ''); doParse(); };
                reader.readAsText(f);
              });
              document.getElementById('imp-apply').addEventListener('click', function() {
                doParse();
                if (!parsedRows.length) { toast('Nothing valid to import'); return; }
                var mode = document.getElementById('imp-mode').value;
                var keyField = target === 'parts' ? 'code' : 'id';
                var fallbackSite = activeSiteId === 'ALL' ? (state.sites[0] && state.sites[0].id || 'SITE-001') : activeSiteId;
                var arr = state[target];
                if (mode === 'replace' && target !== 'sites') {
                  state[target] = activeSiteId === 'ALL' ? [] : arr.filter(function(x) { return x.siteId !== activeSiteId; });
                  arr = state[target];
                }
                var inserted = 0, updated = 0;
                parsedRows.forEach(function(row, idx) {
                  var norm = Object.assign({}, row);
                  if (target !== 'sites' && !norm.siteId) norm.siteId = fallbackSite;
                  if (!norm[keyField]) norm[keyField] = (target.slice(0, 2).toUpperCase() + '-IMP-' + Date.now().toString().slice(-3) + idx);
                  // Normalize numbers & defaults
                  if (target === 'assets') { norm.health = Number(norm.health) || 90; norm.uptime = Number(norm.uptime) || 98; norm.meterValue = Number(norm.meterValue) || 0; norm.meterLabel = norm.meterLabel || 'Run Hours'; norm.meterUnit = norm.meterUnit || 'hrs'; norm.meterHistory = norm.meterHistory || [{ ts: 'Import', value: norm.meterValue, by: 'CSV/JSON' }]; }
                  if (target === 'parts') { norm.qty = Number(norm.qty) || 0; norm.reorderAt = Number(norm.reorderAt) || 5; norm.unitCost = Number(norm.unitCost) || 10; }
                  if (target === 'pmSchedules') { norm.estHours = Number(norm.estHours) || 1.5; norm.meterTrigger = norm.meterTrigger ? Number(norm.meterTrigger) : null; norm.tasks = norm.tasks || 'Inspect equipment|Log reading'; }
                  if (target === 'workOrders') { norm.estHours = Number(norm.estHours) || 2; norm.loggedHours = Number(norm.loggedHours) || 0; norm.downtimeHrs = Number(norm.downtimeHrs) || 0; norm.checklist = norm.checklist || [{ text: 'Safety check', done: false }]; norm.partsUsed = norm.partsUsed || []; norm.notes = norm.notes || []; }
                  if (target === 'sites') { norm.code = norm.code || norm.id; norm.laborRate = Number(norm.laborRate) || SEED.laborRate; }

                  var existing = mode === 'merge' ? arr.find(function(x) { return x[keyField] === norm[keyField]; }) : null;
                  if (existing) { Object.assign(existing, norm); updated++; }
                  else { arr.unshift(norm); inserted++; }
                });
                logEvent('Imported ' + inserted + ' new / ' + updated + ' updated into ' + target);
                save(); close(); toast('Imported ' + inserted + ' new, updated ' + updated);
                activeTab = target === 'workOrders' ? 'workorders' : target === 'pmSchedules' ? 'pm' : target;
                render();
              });
              doParse();
            }
          );
        }
        renderModal();
      }

      function openAssetDrawer(assetId) {
        var asset = assetById(assetId);
        if (!asset) return;
        var bd = document.getElementById('wo-drawer-backdrop'), dr = document.getElementById('wo-drawer');
        var linkedWos = state.workOrders.filter(function(w) { return w.assetId === asset.id; });
        var linkedPms = state.pmSchedules.filter(function(p) { return p.assetId === asset.id; });
        var totalCost = linkedWos.reduce(function(s, w) { return s + woCost(w); }, 0);
        var histHtml = (asset.meterHistory || []).slice(0, 5).map(function(h) {
          return '<div style="display:flex;justify-content:space-between;font-size:11.5px;padding:4px 0;border-bottom:1px solid var(--border);"><span class="mono">' + Number(h.value).toLocaleString() + ' ' + escHtml(asset.meterUnit) + '</span><span class="muted">' + escHtml(h.by) + ' · ' + escHtml(h.ts) + '</span></div>';
        }).join('');
        var pmHtml = linkedPms.map(function(pm) {
          var due = isMeterPmDue(pm);
          return '<div class="check-item" style="justify-content:space-between;"><div><strong>' + escHtml(pm.name) + '</strong><div class="muted">' + escHtml(pm.frequency) + (pm.meterTrigger ? ' · Trigger ' + pm.meterTrigger + (due ? ' · <strong class="st-crit">DUE NOW</strong>' : '') : '') + '</div></div><button type="button" class="btn btn-primary btn-sm a-gen-pm" data-pm="' + escHtml(pm.id) + '">WO</button></div>';
        }).join('');

        dr.innerHTML =
          '<div style="display:flex;justify-content:space-between;align-items:flex-start;gap:10px;"><div><div class="mono muted">' + escHtml(asset.id) + ' · ' + escHtml(siteName(asset.siteId)) + '</div><h2 style="font-size:17px;font-weight:800;">' + escHtml(asset.name) + '</h2></div><button type="button" class="btn btn-sm" id="close-drawer">Close</button></div>' +
          '<div class="qr-panel"><div class="qr-box">' + buildQrSvg(asset.id, 82) + '</div><div style="display:flex;flex-direction:column;gap:4px;font-size:12px;"><strong>QR Asset Tag</strong><span class="mono">' + escHtml(asset.id) + '</span><div class="toolbar"><button type="button" class="btn btn-sm" id="print-tag-btn">Print Tag</button><button type="button" class="btn btn-sm" id="copy-tag-btn">Copy ID</button></div></div></div>' +
          '<div class="card" style="padding:12px;background:var(--surface-alt);"><div class="section-head" style="margin-bottom:8px;"><h3 class="section-title">Edit Asset Details</h3><span class="mono muted">Cost $' + Math.round(totalCost).toLocaleString() + '</span></div>' +
            '<div class="form-grid">' +
              '<label class="field full">Name<input id="ea-name" value="' + escHtml(asset.name) + '" /></label>' +
              '<label class="field">Site / Location<select id="ea-site">' + state.sites.map(function(s) { return '<option value="' + escHtml(s.id) + '"' + (s.id === asset.siteId ? ' selected' : '') + '>' + escHtml(s.code + ' · ' + s.city) + '</option>'; }).join('') + '</select></label>' +
              '<label class="field">Area / Sub-Location<input id="ea-loc" value="' + escHtml(asset.location) + '" /></label>' +
              '<label class="field">Status<select id="ea-st"><option' + (asset.status === 'Operational' ? ' selected' : '') + '>Operational</option><option' + (asset.status === 'Degraded' ? ' selected' : '') + '>Degraded</option><option' + (asset.status === 'Down' ? ' selected' : '') + '>Down</option></select></label>' +
              '<label class="field">Health %<input id="ea-hp" type="number" min="0" max="100" value="' + asset.health + '" /></label>' +
            '</div><div style="display:flex;justify-content:flex-end;margin-top:8px;"><button type="button" class="btn btn-primary btn-sm" id="ea-save">Save Changes</button></div></div>' +
          '<div class="card" style="padding:12px;background:var(--surface-alt);"><div class="section-head" style="margin-bottom:8px;"><h3 class="section-title">Log ' + escHtml(asset.meterLabel) + '</h3><strong class="mono">' + Number(asset.meterValue).toLocaleString() + ' ' + escHtml(asset.meterUnit) + '</strong></div>' +
            '<div class="toolbar"><input id="meter-input" type="number" value="' + Number(asset.meterValue) + '" style="flex:1;" /><button type="button" class="btn btn-primary btn-sm" id="log-meter-btn">Log Reading</button></div><div style="margin-top:6px;">' + histHtml + '</div></div>' +
          '<div><h3 class="section-title" style="margin-bottom:6px;">Linked PM Schedules (' + linkedPms.length + ')</h3><div style="display:flex;flex-direction:column;gap:6px;">' + (pmHtml || '<div class="muted">None assigned.</div>') + '</div></div>' +
          '<div style="display:flex;justify-content:space-between;border-top:1px solid var(--border);padding-top:12px;"><button type="button" class="btn btn-danger btn-sm" id="ea-del">Delete Asset</button><button type="button" class="btn btn-danger btn-sm" id="a-report-bd">+ Report Breakdown</button></div>';

        bd.classList.add('open');
        document.getElementById('close-drawer').addEventListener('click', function() { bd.classList.remove('open'); });
        document.getElementById('print-tag-btn').addEventListener('click', function() { window.print(); });
        document.getElementById('copy-tag-btn').addEventListener('click', function() { copyText(asset.id, asset.id); });
        document.getElementById('ea-save').addEventListener('click', function() {
          asset.name = document.getElementById('ea-name').value.trim() || asset.name;
          asset.siteId = document.getElementById('ea-site').value;
          asset.location = document.getElementById('ea-loc').value.trim();
          asset.status = document.getElementById('ea-st').value;
          asset.health = Math.max(0, Math.min(100, Number(document.getElementById('ea-hp').value) || 0));
          logEvent('Edited asset ' + asset.id, asset.siteId); save(); toast('Updated ' + asset.id); render(); openAssetDrawer(asset.id);
        });
        document.getElementById('ea-del').addEventListener('click', function() {
          state.assets = state.assets.filter(function(x) { return x.id !== asset.id; });
          bd.classList.remove('open'); logEvent('Deleted asset ' + asset.id, asset.siteId); save(); toast('Deleted ' + asset.id); render();
        });
        document.getElementById('log-meter-btn').addEventListener('click', function() {
          var nv = Number(document.getElementById('meter-input').value);
          if (!Number.isFinite(nv) || nv < 0) return;
          asset.meterValue = nv;
          asset.meterHistory = (asset.meterHistory || []); asset.meterHistory.unshift({ ts: 'Now', value: nv, by: 'Field Tech' });
          var trig = state.pmSchedules.filter(function(p) { return p.assetId === asset.id && isMeterPmDue(p); });
          logEvent('Logged ' + nv + ' ' + asset.meterUnit + ' on ' + asset.id + (trig.length ? ' — PM DUE NOW!' : ''), asset.siteId);
          save(); toast(trig.length ? 'PM DUE NOW!' : 'Meter updated'); render(); openAssetDrawer(asset.id);
        });
        dr.querySelectorAll('.a-gen-pm').forEach(function(b) { b.addEventListener('click', function() { var pm = state.pmSchedules.find(function(x) { return x.id === b.getAttribute('data-pm'); }); if (pm) { bd.classList.remove('open'); generateWoFromPm(pm); } }); });
        document.getElementById('a-report-bd').addEventListener('click', function() { bd.classList.remove('open'); openWoModal(asset.id, 'Breakdown', 'Critical'); });
      }

      function openWoDrawer(id) {
        var wo = state.workOrders.find(function(x) { return x.id === id; });
        if (!wo) return;
        var bd = document.getElementById('wo-drawer-backdrop'), dr = document.getElementById('wo-drawer');
        var checks = (wo.checklist || []).map(function(c, idx) {
          return '<label class="check-item ' + (c.done ? 'done' : '') + '"><input type="checkbox" class="ck-box" data-idx="' + idx + '"' + (c.done ? ' checked' : '') + ' /><span>' + escHtml(c.text) + '</span></label>';
        }).join('');
        var partsHtml = (wo.partsUsed || []).map(function(p) { return '<tr><td class="mono">' + escHtml(p.code) + '</td><td>' + escHtml(p.name) + '</td><td class="mono">' + p.qty + '</td><td class="mono">$' + (p.qty * p.unitCost) + '</td></tr>'; }).join('');
        dr.innerHTML =
          '<div style="display:flex;justify-content:space-between;align-items:flex-start;gap:10px;"><div><div class="mono muted">' + escHtml(wo.id) + ' · <a href="#" id="open-linked-asset">' + escHtml(wo.assetId) + '</a></div><h2 style="font-size:16px;font-weight:800;">Edit Work Order</h2></div><button type="button" class="btn btn-sm" id="close-drawer">Close</button></div>' +
          '<div class="form-grid">' +
            '<label class="field full">Title<input id="d-title" value="' + escHtml(wo.title) + '" /></label>' +
            '<label class="field">Site / Location<select id="d-site">' + state.sites.map(function(s) { return '<option value="' + escHtml(s.id) + '"' + (s.id === wo.siteId ? ' selected' : '') + '>' + escHtml(s.code + ' · ' + s.city) + '</option>'; }).join('') + '</select></label>' +
            '<label class="field">Status<select id="d-status">' + STATUSES.map(function(s) { return '<option' + (s === wo.status ? ' selected' : '') + '>' + s + '</option>'; }).join('') + '</select></label>' +
            '<label class="field">Priority<select id="d-prio">' + PRIORITIES.map(function(p) { return '<option' + (p === wo.priority ? ' selected' : '') + '>' + p + '</option>'; }).join('') + '</select></label>' +
            '<label class="field">Technician<select id="d-tech">' + TECHS.map(function(t) { return '<option' + (t === wo.assignee ? ' selected' : '') + '>' + escHtml(t) + '</option>'; }).join('') + '</select></label>' +
            '<label class="field">Failure Code<select id="d-fc">' + FAILURE_CODES.map(function(fc) { return '<option' + (fc === wo.failureCode ? ' selected' : '') + '>' + escHtml(fc) + '</option>'; }).join('') + '</select></label>' +
            '<label class="field">Due Date<input id="d-due" type="date" value="' + escHtml(wo.dueDate) + '" /></label>' +
            '<label class="field">Logged Hrs ($' + activeLaborRate(wo.siteId) + '/hr)<input id="d-hrs" type="number" step="0.5" value="' + (wo.loggedHours || 0) + '" /></label>' +
            '<label class="field">Downtime Hrs<input id="d-dt" type="number" step="0.5" value="' + (wo.downtimeHrs || 0) + '" /></label>' +
            '<label class="field full">Description<textarea id="d-desc" rows="2">' + escHtml(wo.description) + '</textarea></label>' +
          '</div>' +
          '<div class="card" style="padding:10px;background:var(--surface-alt);display:flex;justify-content:space-between;align-items:center;"><span class="mono">Total Cost: <strong>$' + Math.round(woCost(wo)).toLocaleString() + '</strong></span><button type="button" class="btn btn-primary btn-sm" id="d-save">Save Edits</button></div>' +
          '<div><h3 class="section-title" style="margin-bottom:6px;">Checklist</h3><div style="display:flex;flex-direction:column;gap:5px;">' + checks + '</div></div>' +
          '<div><h3 class="section-title" style="margin-bottom:6px;">Spare Parts Issued</h3>' + (partsHtml ? '<table><tbody>' + partsHtml + '</tbody></table>' : '<div class="muted">No parts issued yet.</div>') +
            '<div class="toolbar" style="margin-top:6px;"><select id="issue-part-sel" style="flex:1;">' + state.parts.map(function(p) { return '<option value="' + escHtml(p.code) + '">' + escHtml(p.code + ' — ' + p.name + ' (' + p.qty + ')') + '</option>'; }).join('') + '</select><input id="issue-part-qty" type="number" min="1" value="1" style="width:60px;" /><button type="button" class="btn btn-primary btn-sm" id="issue-part-btn">Issue Part</button></div></div>' +
          '<div style="display:flex;justify-content:space-between;border-top:1px solid var(--border);padding-top:10px;"><button type="button" class="btn btn-danger btn-sm" id="del-wo-btn">Delete Ticket</button><button type="button" class="btn btn-sm" id="print-wo-btn">Print</button></div>';

        bd.classList.add('open');
        document.getElementById('close-drawer').addEventListener('click', function() { bd.classList.remove('open'); });
        document.getElementById('open-linked-asset').addEventListener('click', function(e) { e.preventDefault(); openAssetDrawer(wo.assetId); });
        document.getElementById('print-wo-btn').addEventListener('click', function() { window.print(); });
        document.getElementById('d-save').addEventListener('click', function() {
          wo.title = document.getElementById('d-title').value.trim() || wo.title;
          wo.siteId = document.getElementById('d-site').value;
          wo.status = document.getElementById('d-status').value;
          wo.priority = document.getElementById('d-prio').value;
          wo.assignee = document.getElementById('d-tech').value;
          wo.failureCode = document.getElementById('d-fc').value;
          wo.dueDate = document.getElementById('d-due').value;
          wo.loggedHours = Number(document.getElementById('d-hrs').value) || 0;
          wo.downtimeHrs = Number(document.getElementById('d-dt').value) || 0;
          wo.description = document.getElementById('d-desc').value.trim();
          logEvent('Updated work order ' + wo.id, wo.siteId); save(); toast('Saved ' + wo.id); render(); openWoDrawer(id);
        });
        dr.querySelectorAll('.ck-box').forEach(function(box) { box.addEventListener('change', function() { wo.checklist[Number(box.getAttribute('data-idx'))].done = box.checked; save(); openWoDrawer(id); }); });
        document.getElementById('issue-part-btn').addEventListener('click', function() {
          var part = state.parts.find(function(p) { return p.code === document.getElementById('issue-part-sel').value; });
          var qty = Math.max(1, Number(document.getElementById('issue-part-qty').value) || 1);
          if (!part || part.qty < qty) { toast('Insufficient stock'); return; }
          part.qty -= qty; wo.partsUsed.push({ code: part.code, name: part.name, qty: qty, unitCost: part.unitCost });
          logEvent('Issued ' + qty + ' × ' + part.code + ' to ' + wo.id, wo.siteId); save(); toast('Issued part'); render(); openWoDrawer(id);
        });
        document.getElementById('del-wo-btn').addEventListener('click', function() { state.workOrders = state.workOrders.filter(function(x) { return x.id !== id; }); bd.classList.remove('open'); save(); toast('Deleted ' + id); render(); });
      }

      function showModal(html, onBind) {
        var bd = document.getElementById('modal-backdrop');
        document.getElementById('modal-body').innerHTML = html;
        bd.classList.add('open');
        onBind(function() { bd.classList.remove('open'); });
      }

      function openWoModal(defaultAsset, defaultType, defaultPrio) {
        var defSite = activeSiteId === 'ALL' ? (state.sites[0] && state.sites[0].id || 'SITE-001') : activeSiteId;
        showModal(
          '<h2 style="font-size:16px;font-weight:800;">' + (defaultType === 'Breakdown' ? 'Report Breakdown' : 'Create Work Order') + '</h2>' +
          '<form id="m-wo" class="form-grid">' +
            '<label class="field full">Title<input id="mw-title" required placeholder="Describe issue..." /></label>' +
            '<label class="field">Site / Location<select id="mw-site">' + state.sites.map(function(s) { return '<option value="' + escHtml(s.id) + '"' + (s.id === defSite ? ' selected' : '') + '>' + escHtml(s.code + ' · ' + s.city) + '</option>'; }).join('') + '</select></label>' +
            '<label class="field">Asset<select id="mw-asset">' + state.assets.slice(0, 120).map(function(a) { return '<option value="' + escHtml(a.id) + '"' + (a.id === defaultAsset ? ' selected' : '') + '>' + escHtml(a.id + ' — ' + a.name) + '</option>'; }).join('') + '</select></label>' +
            '<label class="field">Type<select id="mw-type">' + WO_TYPES.map(function(t) { return '<option' + (t === defaultType ? ' selected' : '') + '>' + t + '</option>'; }).join('') + '</select></label>' +
            '<label class="field">Priority<select id="mw-prio">' + PRIORITIES.map(function(p) { return '<option' + (p === defaultPrio ? ' selected' : '') + '>' + p + '</option>'; }).join('') + '</select></label>' +
            '<label class="field">Technician<select id="mw-tech">' + TECHS.map(function(t) { return '<option>' + escHtml(t) + '</option>'; }).join('') + '</select></label>' +
            '<label class="field">Due Date<input id="mw-due" type="date" value="' + todayOffset(1) + '" /></label>' +
            '<div class="field full" style="flex-direction:row;justify-content:flex-end;gap:8px;"><button type="button" class="btn" id="mw-cancel">Cancel</button><button type="submit" class="btn btn-primary">Create Ticket</button></div>' +
          '</form>',
          function(close) {
            document.getElementById('mw-cancel').addEventListener('click', close);
            document.getElementById('m-wo').addEventListener('submit', function(e) {
              e.preventDefault();
              var id = 'WO-' + Math.floor(1100 + Math.random() * 8800);
              var sid = document.getElementById('mw-site').value;
              state.workOrders.unshift({
                id: id, siteId: sid, title: document.getElementById('mw-title').value.trim(),
                assetId: document.getElementById('mw-asset').value, type: document.getElementById('mw-type').value,
                priority: document.getElementById('mw-prio').value, status: 'Open',
                assignee: document.getElementById('mw-tech').value, dueDate: document.getElementById('mw-due').value,
                failureCode: FAILURE_CODES[0] || 'GEN-00', estHours: 2, loggedHours: 0, downtimeHrs: 0,
                description: 'Created from console.', checklist: [{ text: 'Verify safety isolation', done: false }], partsUsed: [], notes: []
              });
              logEvent('Created ' + id + ' at ' + sid, sid); save(); close(); activeTab = 'workorders'; toast('Created ' + id); render();
            });
          }
        );
      }

      function openPmModal(defaultAsset, editId) {
        var ex = editId ? state.pmSchedules.find(function(x) { return x.id === editId; }) : null;
        var defSite = ex ? ex.siteId : (activeSiteId === 'ALL' ? (state.sites[0] && state.sites[0].id || 'SITE-001') : activeSiteId);
        showModal(
          '<h2 style="font-size:16px;font-weight:800;">' + (ex ? 'Edit PM ' + escHtml(ex.id) : 'New PM Schedule') + '</h2>' +
          '<form id="m-pm" class="form-grid">' +
            '<label class="field full">Schedule Name<input id="mp-name" required value="' + escHtml(ex ? ex.name : '') + '" /></label>' +
            '<label class="field">Site<select id="mp-site">' + state.sites.map(function(s) { return '<option value="' + escHtml(s.id) + '"' + (s.id === defSite ? ' selected' : '') + '>' + escHtml(s.code + ' · ' + s.city) + '</option>'; }).join('') + '</select></label>' +
            '<label class="field">Asset<select id="mp-asset">' + state.assets.slice(0, 120).map(function(a) { return '<option value="' + escHtml(a.id) + '"' + (a.id === (ex ? ex.assetId : defaultAsset) ? ' selected' : '') + '>' + escHtml(a.id) + '</option>'; }).join('') + '</select></label>' +
            '<label class="field">Cadence<select id="mp-freq">' + ['Weekly','Monthly','Quarterly','Meter-Based'].map(function(f) { return '<option' + ((ex ? ex.frequency : 'Monthly') === f ? ' selected' : '') + '>' + f + '</option>'; }).join('') + '</select></label>' +
            '<label class="field">Next Due<input id="mp-due" type="date" value="' + escHtml(ex ? ex.nextDue : todayOffset(5)) + '" /></label>' +
            '<label class="field">Meter Trigger<input id="mp-trig" type="number" value="' + (ex && ex.meterTrigger ? ex.meterTrigger : '') + '" placeholder="optional" /></label>' +
            '<label class="field">Est. Hours<input id="mp-hrs" type="number" step="0.5" value="' + (ex ? ex.estHours : 1.5) + '" /></label>' +
            '<div class="field full" style="flex-direction:row;justify-content:space-between;gap:8px;">' + (ex ? '<button type="button" class="btn btn-danger" id="mp-del">Delete PM</button>' : '<span></span>') +
            '<div class="toolbar"><button type="button" class="btn" id="mp-cancel">Cancel</button><button type="submit" class="btn btn-primary">' + (ex ? 'Save Changes' : 'Save Schedule') + '</button></div></div>' +
          '</form>',
          function(close) {
            document.getElementById('mp-cancel').addEventListener('click', close);
            if (ex) document.getElementById('mp-del').addEventListener('click', function() { state.pmSchedules = state.pmSchedules.filter(function(p) { return p.id !== ex.id; }); save(); close(); toast('Deleted ' + ex.id); render(); });
            document.getElementById('m-pm').addEventListener('submit', function(e) {
              e.preventDefault();
              var payload = {
                id: ex ? ex.id : ('PM-' + Math.floor(300 + Math.random() * 699)),
                siteId: document.getElementById('mp-site').value, name: document.getElementById('mp-name').value.trim(),
                assetId: document.getElementById('mp-asset').value, frequency: document.getElementById('mp-freq').value,
                assignee: ex ? ex.assignee : TECHS[0], nextDue: document.getElementById('mp-due').value,
                meterTrigger: Number(document.getElementById('mp-trig').value) || null,
                estHours: Number(document.getElementById('mp-hrs').value) || 1.5, tasks: ex ? ex.tasks : 'Inspect equipment|Complete checklist'
              };
              if (ex) Object.assign(ex, payload); else state.pmSchedules.push(payload);
              save(); close(); toast('Saved ' + payload.id); render();
            });
          }
        );
      }

      function openAssetModal() {
        var defSite = activeSiteId === 'ALL' ? (state.sites[0] && state.sites[0].id || 'SITE-001') : activeSiteId;
        showModal(
          '<h2 style="font-size:16px;font-weight:800;">Add Equipment Asset</h2>' +
          '<form id="m-as" class="form-grid">' +
            '<label class="field">Asset Tag<input id="ma-id" required placeholder="AST-NEW-01" /></label>' +
            '<label class="field">Site<select id="ma-site">' + state.sites.map(function(s) { return '<option value="' + escHtml(s.id) + '"' + (s.id === defSite ? ' selected' : '') + '>' + escHtml(s.code + ' · ' + s.city) + '</option>'; }).join('') + '</select></label>' +
            '<label class="field full">Asset Name<input id="ma-name" required placeholder="Primary Unit #1" /></label>' +
            '<label class="field">Sub-Location<input id="ma-loc" required value="Zone A" /></label>' +
            '<label class="field">Manufacturer<input id="ma-mfg" value="Industrial OEM" /></label>' +
            '<div class="field full" style="flex-direction:row;justify-content:flex-end;gap:8px;"><button type="button" class="btn" id="ma-cancel">Cancel</button><button type="submit" class="btn btn-primary">Add Asset</button></div>' +
          '</form>',
          function(close) {
            document.getElementById('ma-cancel').addEventListener('click', close);
            document.getElementById('m-as').addEventListener('submit', function(e) {
              e.preventDefault();
              var a = { id: document.getElementById('ma-id').value.trim(), siteId: document.getElementById('ma-site').value, name: document.getElementById('ma-name').value.trim(), location: document.getElementById('ma-loc').value.trim(), manufacturer: document.getElementById('ma-mfg').value.trim(), criticality: 'High', status: 'Operational', health: 95, uptime: 99.1, meterLabel: 'Run Hours', meterValue: 0, meterUnit: 'hrs', lastPm: todayOffset(0), meterHistory: [{ ts: 'Setup', value: 0, by: 'User' }] };
              state.assets.unshift(a); save(); close(); toast('Added ' + a.id); render();
            });
          }
        );
      }

      function openPartModal(editCode) {
        var ex = editCode ? state.parts.find(function(x) { return x.code === editCode; }) : null;
        var defSite = ex ? ex.siteId : (activeSiteId === 'ALL' ? (state.sites[0] && state.sites[0].id || 'SITE-001') : activeSiteId);
        showModal(
          '<h2 style="font-size:16px;font-weight:800;">' + (ex ? 'Edit Part ' + escHtml(ex.code) : 'Add Spare Part') + '</h2>' +
          '<form id="m-pt" class="form-grid">' +
            '<label class="field">SKU Code<input id="mpt-code" required value="' + escHtml(ex ? ex.code : '') + '" /></label>' +
            '<label class="field">Site<select id="mpt-site">' + state.sites.map(function(s) { return '<option value="' + escHtml(s.id) + '"' + (s.id === defSite ? ' selected' : '') + '>' + escHtml(s.code + ' · ' + s.city) + '</option>'; }).join('') + '</select></label>' +
            '<label class="field full">Part Name<input id="mpt-name" required value="' + escHtml(ex ? ex.name : '') + '" /></label>' +
            '<label class="field">Bin<input id="mpt-bin" value="' + escHtml(ex ? ex.bin : 'A-01') + '" /></label>' +
            '<label class="field">Qty<input id="mpt-qty" type="number" min="0" value="' + (ex ? ex.qty : 10) + '" /></label>' +
            '<label class="field">Reorder At<input id="mpt-ro" type="number" min="0" value="' + (ex ? ex.reorderAt : 5) + '" /></label>' +
            '<label class="field">Unit Cost ($)<input id="mpt-cost" type="number" min="1" value="' + (ex ? ex.unitCost : 35) + '" /></label>' +
            '<div class="field full" style="flex-direction:row;justify-content:space-between;gap:8px;">' + (ex ? '<button type="button" class="btn btn-danger" id="mpt-del">Delete SKU</button>' : '<span></span>') +
            '<div class="toolbar"><button type="button" class="btn" id="mpt-cancel">Cancel</button><button type="submit" class="btn btn-primary">' + (ex ? 'Save Changes' : 'Save Part') + '</button></div></div>' +
          '</form>',
          function(close) {
            document.getElementById('mpt-cancel').addEventListener('click', close);
            if (ex) document.getElementById('mpt-del').addEventListener('click', function() { state.parts = state.parts.filter(function(x) { return x.code !== ex.code; }); save(); close(); toast('Deleted ' + ex.code); render(); });
            document.getElementById('m-pt').addEventListener('submit', function(e) {
              e.preventDefault();
              var p = { code: document.getElementById('mpt-code').value.trim(), siteId: document.getElementById('mpt-site').value, name: document.getElementById('mpt-name').value.trim(), bin: document.getElementById('mpt-bin').value.trim(), qty: Number(document.getElementById('mpt-qty').value) || 0, reorderAt: Number(document.getElementById('mpt-ro').value) || 5, unitCost: Number(document.getElementById('mpt-cost').value) || 1 };
              if (ex) Object.assign(ex, p); else state.parts.unshift(p);
              save(); close(); toast('Saved ' + p.code); render();
            });
          }
        );
      }

      function render() {
        renderNavs();
        var root = document.getElementById('view-root');
        var scopeLabel = activeSiteId === 'ALL' ? 'All ' + state.sites.length + ' Sites' : siteName(activeSiteId);
        var titles = {
          dashboard: ['Command Dashboard', SEED.tagline],
          sites: ['Sites & Locations Network', 'Manage up to 100+ sites — every module scopes dynamically to your selected location'],
          workorders: ['Work Orders & Kanban Board', 'Drag-and-drop stages, inline editing, failure codes, checklists & parts'],
          pm: ['Preventive Maintenance Schedules', '14-day calendar, meter triggers, editing & one-click work order creation'],
          assets: ['Asset Registry & QR Tracking', 'Equipment hierarchy, QR asset tags, meter logging & inline editing'],
          parts: ['Spare Parts & MRO Inventory', 'Site-wise stock levels, reorder alerts & inline SKU editing'],
          reports: ['Reports, Data Import & Scaffolding', 'MTTR/MTBF analytics, CSV/JSON import, full backup & SQL/TS/API exports']
        };
        var t = titles[activeTab] || titles.dashboard;
        document.getElementById('page-title').innerHTML = t[0] + '<span class="scope-tag">' + escHtml(scopeLabel) + '</span>';
        document.getElementById('page-sub').textContent = t[1];

        if (activeTab === 'dashboard') renderDashboard(root);
        else if (activeTab === 'sites') renderSites(root);
        else if (activeTab === 'workorders') renderWorkOrders(root);
        else if (activeTab === 'pm') renderPM(root);
        else if (activeTab === 'assets') renderAssets(root);
        else if (activeTab === 'parts') renderParts(root);
        else renderReports(root);
      }

      document.getElementById('import-data-top').addEventListener('click', function() { openImportModal(activeTab === 'sites' ? 'sites' : activeTab === 'workorders' ? 'workOrders' : activeTab === 'pm' ? 'pmSchedules' : activeTab === 'parts' ? 'parts' : 'assets'); });
      document.getElementById('new-wo-top').addEventListener('click', function() { var a = scoped(state.assets)[0] || state.assets[0]; openWoModal(a ? a.id : '', 'Preventive', 'Medium'); });
      document.getElementById('report-breakdown-top').addEventListener('click', function() { var a = scoped(state.assets)[0] || state.assets[0]; openWoModal(a ? a.id : '', 'Breakdown', 'Critical'); });
      document.getElementById('wo-drawer-backdrop').addEventListener('click', function(e) { if (e.target.id === 'wo-drawer-backdrop') e.target.classList.remove('open'); });
      document.getElementById('modal-backdrop').addEventListener('click', function(e) { if (e.target.id === 'modal-backdrop') e.target.classList.remove('open'); });

      render();
    })();
  </script>
</body>
</html>`;
}
