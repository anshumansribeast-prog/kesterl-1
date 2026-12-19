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
  const storageKey = `kestrel_cmms_pro_v3_${tpl.id}_${resolvedTitle
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .slice(0, 24)}`;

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
  <title>${safeTitle} — ${esc(tpl.label)}</title>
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
    .shell { display: grid; grid-template-columns: 244px 1fr; min-height: 100vh; }
    .sidebar {
      background: var(--surface); border-right: 1px solid var(--border);
      padding: 16px 12px; display: flex; flex-direction: column; gap: 14px;
      position: sticky; top: 0; height: 100vh; overflow-y: auto;
    }
    .brand { display: flex; align-items: center; gap: 10px; padding: 0 6px; }
    .brand-mark {
      width: 34px; height: 34px; border-radius: 9px; background: var(--accent);
      color: #fff; font-weight: 800; display: grid; place-items: center; font-size: 12.5px; flex-shrink: 0;
      letter-spacing: 0.02em;
    }
    .brand-title { font-weight: 700; font-size: 14px; line-height: 1.2; }
    .brand-sub { font-size: 11px; color: var(--muted); }
    .tpl-box {
      margin: 0 4px; padding: 9px 10px; border: 1px solid var(--border); border-radius: 8px;
      background: var(--surface-alt); font-size: 11px; display: flex; flex-direction: column; gap: 2px;
    }
    .tpl-box strong { color: var(--accent); font-size: 11px; text-transform: uppercase; letter-spacing: 0.04em; }
    nav.nav { display: flex; flex-direction: column; gap: 3px; }
    .nav-btn {
      width: 100%; border: 0; background: transparent; color: var(--muted);
      display: flex; align-items: center; justify-content: space-between; gap: 8px;
      padding: 9px 10px; border-radius: 8px; font-size: 13px; font-weight: 600;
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
      margin-top: auto; padding: 12px 6px 0; border-top: 1px solid var(--border);
      font-size: 11px; color: var(--muted); display: flex; flex-direction: column; gap: 4px;
    }
    .main { display: flex; flex-direction: column; min-width: 0; }
    header.topbar {
      background: var(--surface); border-bottom: 1px solid var(--border);
      padding: 13px 20px; display: flex; align-items: center; justify-content: space-between;
      gap: 12px; flex-wrap: wrap;
    }
    .topbar-title { font-size: 17px; font-weight: 800; letter-spacing: -0.01em; }
    .topbar-sub { font-size: 12px; color: var(--muted); }
    .actions { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
    .btn {
      border: 1px solid var(--border); background: var(--surface); color: var(--text);
      padding: 7px 12px; border-radius: 8px; font-size: 12px; font-weight: 600;
      cursor: pointer; white-space: nowrap; transition: background 0.15s, border-color 0.15s;
    }
    .btn:hover { background: var(--surface-alt); }
    .btn-primary { background: var(--accent); border-color: var(--accent); color: #fff; }
    .btn-primary:hover { background: var(--accent-hover); }
    .btn-danger { color: var(--danger); border-color: rgba(220,38,38,0.35); background: var(--danger-soft); }
    .btn-sm { padding: 4px 9px; font-size: 11px; }
    .btn.active-filter { background: var(--accent-soft); border-color: var(--accent); color: var(--accent); }
    .content { padding: 18px 20px 36px; display: flex; flex-direction: column; gap: 16px; max-width: 1460px; width: 100%; }
    .kpi-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(170px, 1fr)); gap: 12px; }
    .card { background: var(--surface); border: 1px solid var(--border); border-radius: 12px; padding: 15px; }
    .card-clickable { cursor: pointer; transition: border-color 0.15s, box-shadow 0.15s; }
    .card-clickable:hover { border-color: var(--accent); box-shadow: 0 2px 10px rgba(0,0,0,0.06); }
    .kpi-label { font-size: 11px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.04em; color: var(--muted); }
    .kpi-val { font-size: 24px; font-weight: 800; margin-top: 4px; font-variant-numeric: tabular-nums; }
    .kpi-foot { font-size: 11px; color: var(--muted); margin-top: 3px; }
    .kpi-val.ok { color: var(--ok); }
    .kpi-val.warn { color: var(--warn); }
    .kpi-val.crit { color: var(--danger); }
    .split-2 { display: grid; grid-template-columns: 1.45fr 1fr; gap: 14px; }
    .grid-cards { display: grid; grid-template-columns: repeat(auto-fill, minmax(280px, 1fr)); gap: 12px; }
    .section-head { display: flex; align-items: center; justify-content: space-between; gap: 10px; margin-bottom: 12px; flex-wrap: wrap; }
    .section-title { font-size: 14px; font-weight: 700; }
    .toolbar { display: flex; gap: 8px; flex-wrap: wrap; align-items: center; }
    input, select, textarea {
      background: var(--surface-alt); color: var(--text);
      border: 1px solid var(--border); border-radius: 8px;
      padding: 7px 10px; font-size: 12px; font-family: inherit;
    }
    input:focus, select:focus, textarea:focus { outline: 2px solid var(--accent-soft); border-color: var(--accent); }
    .table-wrap { overflow-x: auto; }
    table { width: 100%; border-collapse: collapse; font-size: 12.5px; }
    th, td { text-align: left; padding: 10px 9px; border-bottom: 1px solid var(--border); vertical-align: middle; }
    th { font-size: 10.5px; text-transform: uppercase; letter-spacing: 0.05em; color: var(--muted); font-weight: 700; white-space: nowrap; }
    tr.clickable:hover { background: var(--surface-alt); cursor: pointer; }
    tr:last-child td { border-bottom: 0; }
    .mono { font-family: ui-monospace, SFMono-Regular, monospace; font-size: 11.5px; white-space: nowrap; }
    .muted { color: var(--muted); font-size: 11.5px; }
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
    .kanban { display: grid; grid-template-columns: repeat(4, minmax(230px, 1fr)); gap: 12px; overflow-x: auto; padding-bottom: 6px; }
    .k-col {
      background: var(--surface-alt); border: 1px solid var(--border); border-radius: 10px;
      padding: 10px; display: flex; flex-direction: column; gap: 8px; min-height: 220px;
      transition: border-color 0.15s, background 0.15s;
    }
    .k-col.drop-over { border-color: var(--accent); border-style: dashed; background: var(--accent-soft); }
    .k-head { display: flex; align-items: center; justify-content: space-between; font-size: 12px; font-weight: 700; padding-bottom: 6px; border-bottom: 1px solid var(--border); }
    .k-card {
      background: var(--surface); border: 1px solid var(--border); border-radius: 8px;
      padding: 10px; display: flex; flex-direction: column; gap: 6px; cursor: grab;
      transition: border-color 0.15s, opacity 0.15s;
    }
    .k-card:hover { border-color: var(--accent); }
    .k-card:active { cursor: grabbing; }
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
    .qr-box {
      background: #ffffff; padding: 7px; border-radius: 8px; border: 1px solid #cbd5e1;
      flex-shrink: 0; line-height: 0;
    }
    .code-pane {
      background: ${isDark ? '#070a0d' : '#0f172a'}; color: #e2e8f0;
      border-radius: 9px; padding: 12px; font-family: ui-monospace, SFMono-Regular, monospace;
      font-size: 11.5px; line-height: 1.5; overflow: auto; max-height: 310px; white-space: pre;
    }
    .drawer-backdrop, .modal-backdrop {
      position: fixed; inset: 0; background: rgba(0, 0, 0, 0.52);
      display: none; z-index: 40;
    }
    .drawer-backdrop.open { display: flex; justify-content: flex-end; }
    .modal-backdrop.open { display: flex; align-items: center; justify-content: center; padding: 16px; }
    .drawer {
      background: var(--surface); width: 100%; max-width: 580px; height: 100%;
      overflow-y: auto; border-left: 1px solid var(--border); padding: 20px;
      display: flex; flex-direction: column; gap: 15px;
    }
    .modal {
      background: var(--surface); border: 1px solid var(--border); border-radius: 14px;
      padding: 20px; width: 100%; max-width: 560px; max-height: 92vh; overflow-y: auto;
      display: flex; flex-direction: column; gap: 14px;
    }
    .form-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }
    .field { display: flex; flex-direction: column; gap: 4px; font-size: 11.5px; font-weight: 600; }
    .field.full { grid-column: 1 / -1; }
    .check-item {
      display: flex; align-items: center; gap: 8px; padding: 7px 10px;
      border: 1px solid var(--border); border-radius: 8px; background: var(--surface-alt);
      font-size: 12px;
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
    @media (max-width: 960px) {
      .cal-strip { grid-template-columns: repeat(7, minmax(135px, 1fr)); }
    }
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
          <div class="brand-sub">${esc(tpl.shortLabel)}</div>
        </div>
      </div>
      <div class="tpl-box">
        <strong>Template Scaffold</strong>
        <span>${esc(tpl.label)}</span>
      </div>
      <nav class="nav" id="sidebar-nav"></nav>
      <div class="side-foot">
        <div><strong>Labor Rate:</strong> $${tpl.laborRate} / hr</div>
        <div><strong>Failure Codes:</strong> ${tpl.failureCodes.length} configured</div>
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
          <button type="button" class="btn" id="report-breakdown-top">+ Report Breakdown</button>
          <button type="button" class="btn btn-primary" id="new-wo-top">+ New Work Order</button>
        </div>
      </header>
      <main class="content" id="view-root"></main>
    </div>
  </div>

  <!-- Slide-over Detail Drawer (Work Orders & Assets) -->
  <div class="drawer-backdrop" id="wo-drawer-backdrop">
    <div class="drawer" id="wo-drawer" role="dialog" aria-modal="true" aria-label="Detail drawer"></div>
  </div>

  <!-- Dynamic Create Modal -->
  <div class="modal-backdrop" id="modal-backdrop">
    <div class="modal" id="modal-body" role="dialog" aria-modal="true"></div>
  </div>

  <script>
    (function() {
      var STORAGE_KEY = ${JSON.stringify(storageKey)};
      var SEED = ${safeJsonForScript(clientSeed)};
      var SCAFFOLD = ${safeJsonForScript(clientScaffold)};
      var LABOR_RATE = SEED.laborRate;
      var STATUSES = ['Open', 'In Progress', 'Awaiting Parts', 'Completed'];
      var PRIORITIES = ['Critical', 'High', 'Medium', 'Low'];
      var WO_TYPES = ['Breakdown', 'Preventive', 'Inspection', 'Calibration'];
      var PM_FREQS = ['All', 'Weekly', 'Monthly', 'Quarterly', 'Meter-Based'];
      var TECHS = SEED.technicians;
      var FAILURE_CODES = SEED.failureCodes;

      function escHtml(s) {
        return String(s == null ? '' : s)
          .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
      }

      function todayOffset(days) {
        return new Date(Date.now() + days * 86400000).toISOString().slice(0, 10);
      }

      function shortDayLabel(iso) {
        var d = new Date(iso + 'T12:00:00');
        var names = ['Sun','Mon','Tue','Wed','Thu','Fri','Sat'];
        return names[d.getDay()] + ' ' + iso.slice(5);
      }

      function defaultState() {
        return {
          workOrders: SEED.workOrders.map(function(w) {
            return {
              id: w.id, title: w.title, assetId: w.assetId, type: w.type,
              priority: w.priority, status: w.status, assignee: w.assignee,
              dueDate: todayOffset(w.dueOffsetDays), estHours: w.estHours,
              loggedHours: w.loggedHours, downtimeHrs: w.downtimeHrs,
              failureCode: w.failureCode || FAILURE_CODES[0] || 'GEN-00 Unclassified',
              description: w.description,
              checklist: (w.checklist || []).map(function(c) { return { text: c.text, done: c.done }; }),
              partsUsed: (w.partsUsed || []).map(function(p) { return Object.assign({}, p); }),
              notes: (w.notes || []).map(function(n) { return Object.assign({}, n); })
            };
          }),
          pmSchedules: SEED.pmSchedules.map(function(p) {
            return {
              id: p.id, name: p.name, assetId: p.assetId, frequency: p.frequency,
              assignee: p.assignee, nextDue: todayOffset(p.nextDueOffsetDays),
              estHours: p.estHours, meterTrigger: p.meterTrigger || null, tasks: p.tasks
            };
          }),
          assets: SEED.assets.map(function(a) {
            return {
              id: a.id, name: a.name, location: a.location, manufacturer: a.manufacturer,
              criticality: a.criticality, status: a.status, health: a.health, uptime: a.uptime,
              meterLabel: a.meterLabel, meterValue: a.meterValue, meterUnit: a.meterUnit,
              lastPm: todayOffset(a.lastPmOffsetDays),
              meterHistory: [{ ts: 'Baseline', value: a.meterValue, by: 'Telemetry' }]
            };
          }),
          parts: SEED.parts.map(function(p) { return Object.assign({}, p); }),
          auditLog: SEED.auditLog.map(function(e) { return Object.assign({}, e); })
        };
      }

      var state;
      try {
        var raw = localStorage.getItem(STORAGE_KEY);
        state = raw ? JSON.parse(raw) : defaultState();
        if (!state || !Array.isArray(state.workOrders) || !Array.isArray(state.assets)) state = defaultState();
      } catch (e) {
        state = defaultState();
      }

      var activeTab = 'dashboard';
      var woViewMode = 'list';
      var pmViewMode = 'table';
      var pmFreqFilter = 'All';
      var scaffoldTab = 'sql';
      var filters = { q: '', status: 'All', priority: 'All', type: 'All' };
      var draggedWoId = null;

      function save() {
        try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); } catch (e) {}
      }
      function logEvent(msg) {
        var d = new Date();
        var stamp = String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');
        state.auditLog.unshift({ ts: 'Today ' + stamp, text: msg });
        state.auditLog = state.auditLog.slice(0, 24);
      }
      function toast(msg) {
        var el = document.getElementById('toast');
        el.textContent = msg;
        clearTimeout(window.__cmmsToast);
        window.__cmmsToast = setTimeout(function() { el.textContent = ''; }, 2800);
      }
      function statusCls(st) {
        if (st === 'Completed' || st === 'Operational' || st === 'On Track') return 'st-ok';
        if (st === 'Awaiting Parts' || st === 'Due Soon' || st === 'Degraded' || st === 'Meter Due') return 'st-warn';
        if (st === 'Overdue' || st === 'Down' || st === 'Critical') return 'st-crit';
        return 'st-blue';
      }
      function woCost(wo) {
        var labor = (Number(wo.loggedHours) || 0) * LABOR_RATE;
        var parts = (wo.partsUsed || []).reduce(function(s, p) { return s + (p.qty * p.unitCost); }, 0);
        return labor + parts;
      }
      function assetById(id) {
        return state.assets.find(function(a) { return a.id === id; });
      }
      function isMeterPmDue(pm) {
        if (!pm || !pm.meterTrigger) return false;
        var asset = assetById(pm.assetId);
        return !!(asset && Number(asset.meterValue) >= Number(pm.meterTrigger));
      }
      function buildQrSvg(code, size) {
        var n = 17;
        var sz = size || 84;
        var cell = sz / n;
        var seed = 2166136261;
        for (var i = 0; i < code.length; i++) {
          seed ^= code.charCodeAt(i);
          seed = Math.imul(seed, 16777619) >>> 0;
        }
        function isFinder(r, c) {
          var inTL = r < 6 && c < 6;
          var inTR = r < 6 && c >= n - 6;
          var inBL = r >= n - 6 && c < 6;
          if (!inTL && !inTR && !inBL) return null;
          var lr = r >= n - 6 ? r - (n - 6) : r;
          var lc = c >= n - 6 ? c - (n - 6) : c;
          if (lr === 5 || lc === 5) return false;
          if (lr === 0 || lr === 4 || lc === 0 || lc === 4) return true;
          if (lr >= 2 && lr <= 2 && lc >= 2 && lc <= 2) return true;
          return (lr === 2 || lc === 2) ? (lr >= 1 && lr <= 3 && lc >= 1 && lc <= 3 && !(lr === 1 && lc === 2) && !(lr === 3 && lc === 2) && !(lr === 2 && lc === 1) && !(lr === 2 && lc === 3)) : false;
        }
        var rects = '';
        for (var r = 0; r < n; r++) {
          for (var c = 0; c < n; c++) {
            var f = isFinder(r, c);
            var on = false;
            if (f !== null) {
              on = f;
            } else {
              seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
              on = ((seed >>> 28) & 1) === 1;
            }
            if (on) {
              rects += '<rect x="' + (c * cell).toFixed(2) + '" y="' + (r * cell).toFixed(2) + '" width="' + (cell + 0.15).toFixed(2) + '" height="' + (cell + 0.15).toFixed(2) + '" fill="#0f172a"/>';
            }
          }
        }
        return '<svg xmlns="http://www.w3.org/2000/svg" width="' + sz + '" height="' + sz + '" viewBox="0 0 ' + sz + ' ' + sz + '" role="img" aria-label="QR asset tag for ' + escHtml(code) + '"><rect width="' + sz + '" height="' + sz + '" fill="#ffffff"/>' + rects + '</svg>';
      }
      function downloadFile(filename, content, mime) {
        var blob = new Blob([content], { type: mime || 'text/plain;charset=utf-8;' });
        var url = URL.createObjectURL(blob);
        var a = document.createElement('a'); a.href = url; a.download = filename; a.click();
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
          navigator.clipboard.writeText(text).then(function() { toast('Copied ' + label); }).catch(function() { toast('Copy failed — use Download'); });
        } else {
          toast('Use Download button to save ' + label);
        }
      }
      function generateWoFromPm(pm) {
        var id = 'WO-' + Math.floor(1100 + Math.random() * 8800);
        state.workOrders.unshift({
          id: id, title: pm.name, assetId: pm.assetId, type: 'Preventive', priority: isMeterPmDue(pm) ? 'High' : 'Medium',
          status: 'Open', assignee: pm.assignee, dueDate: pm.nextDue, estHours: pm.estHours,
          loggedHours: 0, downtimeHrs: 0, failureCode: FAILURE_CODES[0] || 'GEN-00',
          description: 'Scheduled preventive maintenance generated from ' + pm.id + (pm.meterTrigger ? (' (meter trigger ' + pm.meterTrigger.toLocaleString() + ')') : ''),
          checklist: pm.tasks.split('|').map(function(t) { return { text: t.trim(), done: false }; }),
          partsUsed: [], notes: [{ ts: 'Now', author: 'Scheduler', text: 'Generated from ' + pm.id }]
        });
        pm.nextDue = todayOffset(pm.frequency === 'Weekly' ? 7 : pm.frequency === 'Monthly' ? 30 : pm.frequency === 'Quarterly' ? 90 : 30);
        if (pm.meterTrigger) {
          var asset = assetById(pm.assetId);
          if (asset && Number(asset.meterValue) >= Number(pm.meterTrigger)) {
            pm.meterTrigger = Math.round(Number(asset.meterValue) + 500);
          }
        }
        logEvent('Generated ' + id + ' from ' + pm.id);
        save(); toast('Created ' + id); activeTab = 'workorders'; render();
      }
      function metrics() {
        var wos = state.workOrders;
        var open = wos.filter(function(w) { return w.status !== 'Completed'; }).length;
        var completed = wos.filter(function(w) { return w.status === 'Completed'; });
        var critical = wos.filter(function(w) { return w.priority === 'Critical' && w.status !== 'Completed'; }).length;
        var pmWos = wos.filter(function(w) { return w.type === 'Preventive'; });
        var pmDone = pmWos.filter(function(w) { return w.status === 'Completed'; }).length;
        var pmCompliance = pmWos.length ? Math.round((pmDone / pmWos.length) * 100) : 100;
        var mttrPool = wos.filter(function(w) { return w.downtimeHrs > 0; });
        var mttr = mttrPool.length ? (mttrPool.reduce(function(a, b) { return a + b.downtimeHrs; }, 0) / mttrPool.length) : 0;
        var breakdowns = Math.max(1, wos.filter(function(w) { return w.type === 'Breakdown'; }).length);
        var mtbf = Math.round((state.assets.length * 168) / breakdowns);
        var totalCost = wos.reduce(function(a, b) { return a + woCost(b); }, 0);
        var lowStock = state.parts.filter(function(p) { return p.qty <= p.reorderAt; }).length;
        var overduePm = state.pmSchedules.filter(function(p) { return p.nextDue < todayOffset(0) || isMeterPmDue(p); }).length;
        return { open: open, total: wos.length, completed: completed.length, critical: critical, pmCompliance: pmCompliance, mttr: mttr, mtbf: mtbf, totalCost: totalCost, lowStock: lowStock, overduePm: overduePm };
      }

      var MODULES = [
        { id: 'dashboard', label: 'Dashboard' },
        { id: 'workorders', label: 'Work Orders' },
        { id: 'pm', label: 'PM Schedules' },
        { id: 'assets', label: 'Assets' },
        { id: 'parts', label: 'Spare Parts' },
        { id: 'reports', label: 'Reports & CSV' }
      ];

      function modCount(id) {
        if (id === 'workorders') return state.workOrders.filter(function(w) { return w.status !== 'Completed'; }).length;
        if (id === 'pm') return state.pmSchedules.length;
        if (id === 'assets') return state.assets.length;
        if (id === 'parts') return state.parts.filter(function(p) { return p.qty <= p.reorderAt; }).length;
        return '';
      }

      function renderNavs() {
        var html = MODULES.map(function(m) {
          var c = modCount(m.id);
          return '<button type="button" class="nav-btn ' + (activeTab === m.id ? 'active' : '') + '" data-tab="' + m.id + '">' +
            '<span>' + m.label + '</span>' + (c !== '' ? '<span class="nav-count">' + c + '</span>' : '') + '</button>';
        }).join('');
        document.getElementById('sidebar-nav').innerHTML = html;
        var mHtml = MODULES.map(function(m) {
          var c = modCount(m.id);
          return '<button type="button" class="' + (activeTab === m.id ? 'active' : '') + '" data-tab="' + m.id + '">' +
            m.label + (c !== '' ? ' (' + c + ')' : '') + '</button>';
        }).join('');
        document.getElementById('mobile-tabs').innerHTML = mHtml;
        document.querySelectorAll('[data-tab]').forEach(function(btn) {
          btn.addEventListener('click', function() {
            activeTab = btn.getAttribute('data-tab');
            render();
          });
        });
      }

      function renderDashboard(root) {
        var m = metrics();
        var statusBars = STATUSES.map(function(st) {
          var c = state.workOrders.filter(function(w) { return w.status === st; }).length;
          var pct = m.total ? Math.round((c / m.total) * 100) : 0;
          var cls = st === 'Completed' ? 'ok' : st === 'Awaiting Parts' ? 'warn' : '';
          return '<div class="bar-row"><span>' + st + '</span><div class="bar-track"><div class="bar-fill ' + cls + '" style="width:' + pct + '%"></div></div><span class="mono">' + c + '</span></div>';
        }).join('');

        var prioBars = PRIORITIES.map(function(pr) {
          var c = state.workOrders.filter(function(w) { return w.priority === pr; }).length;
          var pct = m.total ? Math.round((c / m.total) * 100) : 0;
          var cls = pr === 'Critical' ? 'crit' : pr === 'High' ? 'warn' : '';
          return '<div class="bar-row"><span>' + pr + '</span><div class="bar-track"><div class="bar-fill ' + cls + '" style="width:' + pct + '%"></div></div><span class="mono">' + c + '</span></div>';
        }).join('');

        var critAssets = state.assets.slice().sort(function(a, b) { return a.health - b.health; }).slice(0, 4).map(function(a) {
          var color = a.health < 65 ? 'var(--danger)' : a.health < 85 ? 'var(--warn)' : 'var(--ok)';
          return '<div class="watch-row" data-open-asset="' + escHtml(a.id) + '">' +
            '<div style="display:flex;justify-content:space-between;font-size:12px;"><strong>' + escHtml(a.name) + '</strong><span class="mono" style="color:' + color + ';">' + a.health + '%</span></div>' +
            '<div class="muted">' + escHtml(a.id) + ' · ' + escHtml(a.meterValue.toLocaleString()) + ' ' + escHtml(a.meterUnit) + ' · ' + escHtml(a.status) + '</div>' +
            '<div class="health-bar"><div class="health-fill" style="width:' + a.health + '%;background:' + color + ';"></div></div></div>';
        }).join('');

        var openRows = state.workOrders.filter(function(w) { return w.status !== 'Completed'; }).slice(0, 5).map(function(w) {
          return '<tr class="clickable" data-open-wo="' + escHtml(w.id) + '"><td class="mono">' + escHtml(w.id) + '</td>' +
            '<td><strong>' + escHtml(w.title) + '</strong><div class="muted">' + escHtml(w.assetId) + ' · ' + escHtml(w.assignee) + '</div></td>' +
            '<td class="badge ' + statusCls(w.priority) + '">' + escHtml(w.priority) + '</td>' +
            '<td class="badge ' + statusCls(w.status) + '">' + escHtml(w.status) + '</td>' +
            '<td class="mono">' + escHtml(w.dueDate) + '</td></tr>';
        }).join('');

        var auditHtml = state.auditLog.slice(0, 5).map(function(a) {
          return '<div class="audit-item"><div>' + escHtml(a.text) + '</div><div class="muted">' + escHtml(a.ts) + '</div></div>';
        }).join('');

        root.innerHTML =
          '<section class="kpi-grid">' +
            '<div class="card"><div class="kpi-label">Open Work Orders</div><div class="kpi-val">' + m.open + '</div><div class="kpi-foot">' + m.critical + ' critical active</div></div>' +
            '<div class="card"><div class="kpi-label">PM Compliance</div><div class="kpi-val ' + (m.pmCompliance >= 80 ? 'ok' : 'warn') + '">' + m.pmCompliance + '%</div><div class="kpi-foot">' + m.overduePm + ' overdue / meter due</div></div>' +
            '<div class="card"><div class="kpi-label">MTTR (Avg Repair)</div><div class="kpi-val">' + m.mttr.toFixed(1) + 'h</div><div class="kpi-foot">Across logged downtime</div></div>' +
            '<div class="card"><div class="kpi-label">MTBF Reliability</div><div class="kpi-val ok">' + m.mtbf + 'h</div><div class="kpi-foot">Mean time between failures</div></div>' +
            '<div class="card"><div class="kpi-label">Total Maint. Cost</div><div class="kpi-val">$' + Math.round(m.totalCost).toLocaleString() + '</div><div class="kpi-foot">Labor + issued parts</div></div>' +
            '<div class="card"><div class="kpi-label">Low Stock Alerts</div><div class="kpi-val ' + (m.lowStock > 0 ? 'crit' : 'ok') + '">' + m.lowStock + '</div><div class="kpi-foot">SKU at or below reorder</div></div>' +
          '</section>' +
          '<section class="split-2">' +
            '<div class="card"><div class="section-head"><h2 class="section-title">Active Work Orders Queue</h2><button type="button" class="btn btn-sm" id="jump-wos">Open Kanban Board</button></div>' +
              '<div class="table-wrap"><table><thead><tr><th>ID</th><th>Work Order</th><th>Priority</th><th>Status</th><th>Due</th></tr></thead><tbody>' + (openRows || '<tr><td colspan="5" class="muted">No active work orders.</td></tr>') + '</tbody></table></div></div>' +
            '<div class="card"><div class="section-head"><h2 class="section-title">Asset Health Watchlist</h2><button type="button" class="btn btn-sm" id="jump-assets">View Assets</button></div>' + critAssets + '</div>' +
          '</section>' +
          '<section class="split-2">' +
            '<div class="card"><div class="section-head"><h2 class="section-title">Status &amp; Priority Distribution</h2></div>' + statusBars + '<div style="height:10px;"></div>' + prioBars + '</div>' +
            '<div class="card"><div class="section-head"><h2 class="section-title">Live Activity &amp; Audit Trail</h2></div><div style="display:flex;flex-direction:column;gap:8px;">' + auditHtml + '</div></div>' +
          '</section>';

        document.getElementById('jump-wos').addEventListener('click', function() { activeTab = 'workorders'; woViewMode = 'board'; render(); });
        document.getElementById('jump-assets').addEventListener('click', function() { activeTab = 'assets'; render(); });
        root.querySelectorAll('[data-open-wo]').forEach(function(el) {
          el.addEventListener('click', function() { openWoDrawer(el.getAttribute('data-open-wo')); });
        });
        root.querySelectorAll('[data-open-asset]').forEach(function(el) {
          el.addEventListener('click', function() { openAssetDrawer(el.getAttribute('data-open-asset')); });
        });
      }

      function renderWorkOrders(root) {
        var list = state.workOrders.filter(function(w) {
          var mq = !filters.q || (w.id + ' ' + w.title + ' ' + w.assetId + ' ' + w.assignee + ' ' + (w.failureCode || '')).toLowerCase().indexOf(filters.q.toLowerCase()) !== -1;
          var ms = filters.status === 'All' || w.status === filters.status;
          var mp = filters.priority === 'All' || w.priority === filters.priority;
          var mt = filters.type === 'All' || w.type === filters.type;
          return mq && ms && mp && mt;
        });

        var bodyHtml = '';
        if (woViewMode === 'list') {
          var rows = list.map(function(w) {
            var doneC = (w.checklist || []).filter(function(c) { return c.done; }).length;
            var totC = (w.checklist || []).length;
            return '<tr class="clickable" data-open-wo="' + escHtml(w.id) + '">' +
              '<td class="mono">' + escHtml(w.id) + '</td>' +
              '<td><strong>' + escHtml(w.title) + '</strong><div class="muted">' + escHtml(w.assetId) + ' · ' + escHtml(w.type) + ' · ' + escHtml(w.failureCode || '') + ' · Tasks ' + doneC + '/' + totC + '</div></td>' +
              '<td class="badge ' + statusCls(w.priority) + '">' + escHtml(w.priority) + '</td>' +
              '<td><select class="inline-st" data-wo="' + escHtml(w.id) + '" onclick="event.stopPropagation()">' + STATUSES.map(function(s) { return '<option' + (s === w.status ? ' selected' : '') + '>' + s + '</option>'; }).join('') + '</select></td>' +
              '<td>' + escHtml(w.assignee) + '</td>' +
              '<td class="mono">$' + Math.round(woCost(w)) + '</td>' +
              '<td class="mono">' + escHtml(w.dueDate) + '</td></tr>';
          }).join('');
          bodyHtml = '<div class="table-wrap"><table><thead><tr><th>WO #</th><th>Work Order</th><th>Priority</th><th>Status</th><th>Technician</th><th>Cost</th><th>Due</th></tr></thead><tbody>' + (rows || '<tr><td colspan="7" class="muted">No matching work orders.</td></tr>') + '</tbody></table></div>';
        } else {
          bodyHtml = '<div class="kanban-hint">Drag any work order card across columns to update its status, or use the quick arrow button. Click a card to open its full checklist &amp; parts drawer.</div>' +
            '<div class="kanban">' + STATUSES.map(function(st) {
            var colItems = list.filter(function(w) { return w.status === st; });
            var cards = colItems.map(function(w) {
              var nextIdx = (STATUSES.indexOf(st) + 1) % STATUSES.length;
              var doneC = (w.checklist || []).filter(function(c) { return c.done; }).length;
              var totC = (w.checklist || []).length;
              return '<div class="k-card" draggable="true" data-wo-drag="' + escHtml(w.id) + '" data-open-wo="' + escHtml(w.id) + '">' +
                '<div class="k-meta"><span class="mono">' + escHtml(w.id) + '</span><span class="badge ' + statusCls(w.priority) + '">' + escHtml(w.priority) + '</span></div>' +
                '<div class="k-card-title">' + escHtml(w.title) + '</div>' +
                '<div class="muted">' + escHtml(w.assetId) + ' · ' + escHtml(w.assignee) + '</div>' +
                '<div class="k-code">' + escHtml(w.failureCode || '') + (totC ? ' · Tasks ' + doneC + '/' + totC : '') + '</div>' +
                '<div style="display:flex;justify-content:space-between;align-items:center;margin-top:4px;gap:6px;">' +
                '<span class="mono muted">$' + Math.round(woCost(w)) + '</span>' +
                (st !== 'Completed' ? '<button type="button" class="btn btn-sm k-advance" data-wo="' + escHtml(w.id) + '" data-next="' + STATUSES[nextIdx] + '">→ ' + STATUSES[nextIdx] + '</button>' : '<span class="st-ok badge">Done</span>') +
                '</div></div>';
            }).join('');
            return '<div class="k-col" data-drop-status="' + st + '"><div class="k-head"><span>' + st + '</span><span class="mono">' + colItems.length + '</span></div>' + (cards || '<div class="muted" style="padding:10px 4px;">Drop work order here</div>') + '</div>';
          }).join('') + '</div>';
        }

        root.innerHTML =
          '<section class="card">' +
            '<div class="section-head">' +
              '<div class="toolbar">' +
                '<input id="wo-q" placeholder="Search WO #, title, failure code..." value="' + escHtml(filters.q) + '" style="min-width:205px;" />' +
                '<select id="wo-st"><option value="All">All Statuses</option>' + STATUSES.map(function(s) { return '<option' + (filters.status === s ? ' selected' : '') + '>' + s + '</option>'; }).join('') + '</select>' +
                '<select id="wo-pr"><option value="All">All Priorities</option>' + PRIORITIES.map(function(p) { return '<option' + (filters.priority === p ? ' selected' : '') + '>' + p + '</option>'; }).join('') + '</select>' +
                '<select id="wo-tp"><option value="All">All Types</option>' + WO_TYPES.map(function(t) { return '<option' + (filters.type === t ? ' selected' : '') + '>' + t + '</option>'; }).join('') + '</select>' +
              '</div>' +
              '<div class="toolbar">' +
                '<div class="seg"><button type="button" id="mode-list" class="' + (woViewMode === 'list' ? 'active' : '') + '">List</button><button type="button" id="mode-board" class="' + (woViewMode === 'board' ? 'active' : '') + '">Kanban</button></div>' +
                '<button type="button" class="btn btn-sm" id="exp-wo">Export CSV</button>' +
              '</div>' +
            '</div>' + bodyHtml +
          '</section>';

        document.getElementById('wo-q').addEventListener('input', function(e) { filters.q = e.target.value; renderWorkOrders(root); document.getElementById('wo-q').focus(); });
        document.getElementById('wo-st').addEventListener('change', function(e) { filters.status = e.target.value; renderWorkOrders(root); });
        document.getElementById('wo-pr').addEventListener('change', function(e) { filters.priority = e.target.value; renderWorkOrders(root); });
        document.getElementById('wo-tp').addEventListener('change', function(e) { filters.type = e.target.value; renderWorkOrders(root); });
        document.getElementById('mode-list').addEventListener('click', function() { woViewMode = 'list'; renderWorkOrders(root); });
        document.getElementById('mode-board').addEventListener('click', function() { woViewMode = 'board'; renderWorkOrders(root); });
        document.getElementById('exp-wo').addEventListener('click', function() {
          exportCsv('cmms-work-orders.csv', ['ID','Title','Asset','Type','FailureCode','Priority','Status','Assignee','EstHrs','LoggedHrs','CostUSD','DueDate'], state.workOrders.map(function(w) { return [w.id, w.title, w.assetId, w.type, w.failureCode || '', w.priority, w.status, w.assignee, w.estHours, w.loggedHours, Math.round(woCost(w)), w.dueDate]; }));
        });
        root.querySelectorAll('.inline-st').forEach(function(sel) {
          sel.addEventListener('change', function(e) {
            e.stopPropagation();
            var id = sel.getAttribute('data-wo');
            var wo = state.workOrders.find(function(x) { return x.id === id; });
            if (wo) { wo.status = sel.value; logEvent('Updated ' + id + ' status to ' + sel.value); save(); toast(id + ' → ' + sel.value); render(); }
          });
        });
        root.querySelectorAll('.k-advance').forEach(function(btn) {
          btn.addEventListener('click', function(e) {
            e.stopPropagation();
            var id = btn.getAttribute('data-wo'), nx = btn.getAttribute('data-next');
            var wo = state.workOrders.find(function(x) { return x.id === id; });
            if (wo) { wo.status = nx; logEvent('Moved ' + id + ' to ' + nx); save(); toast(id + ' → ' + nx); render(); }
          });
        });
        // HTML5 Drag & Drop for Kanban cards
        root.querySelectorAll('.k-card[draggable="true"]').forEach(function(card) {
          card.addEventListener('dragstart', function(e) {
            draggedWoId = card.getAttribute('data-wo-drag');
            card.classList.add('dragging');
            if (e.dataTransfer) { e.dataTransfer.setData('text/plain', draggedWoId); e.dataTransfer.effectAllowed = 'move'; }
          });
          card.addEventListener('dragend', function() {
            draggedWoId = null;
            card.classList.remove('dragging');
            root.querySelectorAll('.k-col').forEach(function(c) { c.classList.remove('drop-over'); });
          });
        });
        root.querySelectorAll('.k-col[data-drop-status]').forEach(function(col) {
          col.addEventListener('dragover', function(e) {
            e.preventDefault();
            col.classList.add('drop-over');
          });
          col.addEventListener('dragleave', function() {
            col.classList.remove('drop-over');
          });
          col.addEventListener('drop', function(e) {
            e.preventDefault();
            col.classList.remove('drop-over');
            var id = draggedWoId || (e.dataTransfer && e.dataTransfer.getData('text/plain'));
            var target = col.getAttribute('data-drop-status');
            if (!id || !target) return;
            var wo = state.workOrders.find(function(x) { return x.id === id; });
            if (wo && wo.status !== target) {
              wo.status = target;
              logEvent('Dragged ' + id + ' to ' + target);
              save(); toast(id + ' → ' + target); render();
            }
          });
        });
        root.querySelectorAll('[data-open-wo]').forEach(function(el) {
          el.addEventListener('click', function() { openWoDrawer(el.getAttribute('data-open-wo')); });
        });
      }

      function renderPM(root) {
        var filtered = state.pmSchedules.filter(function(pm) {
          return pmFreqFilter === 'All' || pm.frequency === pmFreqFilter;
        });

        var freqBar = '<div class="toolbar">' + PM_FREQS.map(function(fr) {
          return '<button type="button" class="btn btn-sm pm-freq ' + (pmFreqFilter === fr ? 'active-filter' : '') + '" data-freq="' + fr + '">' + fr + '</button>';
        }).join('') + '</div>';

        var bodyHtml = '';
        if (pmViewMode === 'table') {
          var rows = filtered.map(function(pm) {
            var meterDue = isMeterPmDue(pm);
            var st = pm.nextDue < todayOffset(0) ? 'Overdue' : meterDue ? 'Meter Due' : pm.nextDue <= todayOffset(3) ? 'Due Soon' : 'On Track';
            var asset = assetById(pm.assetId);
            var meterCell = '<span class="muted">Calendar</span>';
            if (pm.meterTrigger && asset) {
              var pct = Math.min(100, Math.round((Number(asset.meterValue) / Number(pm.meterTrigger)) * 100));
              var fillCls = pct >= 100 ? 'crit' : pct >= 85 ? 'warn' : 'ok';
              meterCell = '<div class="mono">' + asset.meterValue.toLocaleString() + ' / ' + pm.meterTrigger.toLocaleString() + ' ' + escHtml(asset.meterUnit) + (meterDue ? ' <span class="st-crit">DUE NOW</span>' : '') + '</div>' +
                '<div class="bar-track" style="margin-top:4px;max-width:150px;"><div class="bar-fill ' + fillCls + '" style="width:' + pct + '%"></div></div>';
            }
            return '<tr><td class="mono">' + escHtml(pm.id) + '</td><td><strong>' + escHtml(pm.name) + '</strong><div class="muted">' + escHtml(pm.assetId) + ' · ' + escHtml(pm.estHours) + 'h est.</div></td>' +
              '<td>' + escHtml(pm.frequency) + '</td><td>' + meterCell + '</td><td>' + escHtml(pm.assignee) + '</td><td class="mono">' + escHtml(pm.nextDue) + '</td>' +
              '<td class="badge ' + statusCls(st) + '">' + st + '</td>' +
              '<td><button type="button" class="btn btn-primary btn-sm gen-pm" data-pm="' + escHtml(pm.id) + '">Generate WO</button></td></tr>';
          }).join('');
          bodyHtml = '<div class="table-wrap"><table><thead><tr><th>PM #</th><th>Schedule Name</th><th>Cadence</th><th>Meter Threshold</th><th>Tech</th><th>Next Due</th><th>Compliance</th><th>Action</th></tr></thead><tbody>' + (rows || '<tr><td colspan="8" class="muted">No PM schedules match this filter.</td></tr>') + '</tbody></table></div>';
        } else {
          var todayIso = todayOffset(0);
          var overdue = filtered.filter(function(pm) { return pm.nextDue < todayIso || isMeterPmDue(pm); });
          var overdueHtml = overdue.length ? '<div class="overdue-tray"><strong style="font-size:12px;color:var(--danger);">Overdue &amp; Meter-Triggered PMs (' + overdue.length + ')</strong><div class="toolbar">' +
            overdue.map(function(pm) {
              return '<div class="cal-item overdue" style="min-width:210px;"><div><strong>' + escHtml(pm.name) + '</strong></div><div class="muted">' + escHtml(pm.assetId) + ' · Due ' + escHtml(pm.nextDue) + (isMeterPmDue(pm) ? ' · METER DUE' : '') + '</div><button type="button" class="btn btn-primary btn-sm gen-pm" data-pm="' + escHtml(pm.id) + '">Generate WO</button></div>';
            }).join('') + '</div></div>' : '';

          var dayCells = '';
          for (var d = 0; d < 14; d++) {
            var iso = todayOffset(d);
            var items = filtered.filter(function(pm) { return pm.nextDue === iso; });
            var cards = items.map(function(pm) {
              var mDue = isMeterPmDue(pm);
              return '<div class="cal-item ' + (mDue ? 'meter-due' : '') + '">' +
                '<div style="font-weight:700;line-height:1.25;">' + escHtml(pm.name) + '</div>' +
                '<div class="muted">' + escHtml(pm.assetId) + ' · ' + escHtml(pm.estHours) + 'h</div>' +
                '<button type="button" class="btn btn-sm gen-pm" data-pm="' + escHtml(pm.id) + '">Generate WO</button></div>';
            }).join('');
            dayCells += '<div class="cal-day ' + (d === 0 ? 'today' : '') + '">' +
              '<div class="cal-day-head"><span>' + shortDayLabel(iso) + '</span>' + (d === 0 ? '<span style="color:var(--accent);">Today</span>' : '') + '</div>' +
              (cards || '<div class="muted" style="font-size:10.5px;">Clear</div>') + '</div>';
          }
          bodyHtml = overdueHtml + '<div class="cal-strip">' + dayCells + '</div>';
        }

        root.innerHTML =
          '<section class="card"><div class="section-head"><div><h2 class="section-title">Preventive Maintenance (PM) Schedules</h2><div class="muted">Track calendar cadences, meter thresholds &amp; 14-day schedule forecast</div></div>' +
          '<div class="toolbar">' +
            '<div class="seg"><button type="button" id="pm-mode-table" class="' + (pmViewMode === 'table' ? 'active' : '') + '">Table</button><button type="button" id="pm-mode-cal" class="' + (pmViewMode === 'calendar' ? 'active' : '') + '">14-Day Calendar</button></div>' +
            '<button type="button" class="btn btn-primary btn-sm" id="add-pm-btn">+ New PM Schedule</button></div></div>' +
          '<div style="margin-bottom:12px;">' + freqBar + '</div>' +
          bodyHtml + '</section>';

        document.getElementById('pm-mode-table').addEventListener('click', function() { pmViewMode = 'table'; renderPM(root); });
        document.getElementById('pm-mode-cal').addEventListener('click', function() { pmViewMode = 'calendar'; renderPM(root); });
        document.getElementById('add-pm-btn').addEventListener('click', function() { openPmModal(); });
        root.querySelectorAll('.pm-freq').forEach(function(btn) {
          btn.addEventListener('click', function() { pmFreqFilter = btn.getAttribute('data-freq'); renderPM(root); });
        });
        root.querySelectorAll('.gen-pm').forEach(function(btn) {
          btn.addEventListener('click', function() {
            var pm = state.pmSchedules.find(function(x) { return x.id === btn.getAttribute('data-pm'); });
            if (pm) generateWoFromPm(pm);
          });
        });
      }

      function renderAssets(root) {
        var cards = state.assets.map(function(a) {
          var openCnt = state.workOrders.filter(function(w) { return w.assetId === a.id && w.status !== 'Completed'; }).length;
          var meterDueCnt = state.pmSchedules.filter(function(p) { return p.assetId === a.id && isMeterPmDue(p); }).length;
          var color = a.health < 65 ? 'var(--danger)' : a.health < 85 ? 'var(--warn)' : 'var(--ok)';
          return '<div class="card card-clickable" data-open-asset="' + escHtml(a.id) + '" style="display:flex;flex-direction:column;gap:8px;">' +
            '<div style="display:flex;justify-content:space-between;align-items:flex-start;gap:8px;">' +
              '<div><div class="mono muted">' + escHtml(a.id) + '</div><div style="font-weight:700;font-size:14px;">' + escHtml(a.name) + '</div></div>' +
              '<span class="badge ' + statusCls(a.status) + '">' + escHtml(a.status) + '</span>' +
            '</div>' +
            '<div class="muted">' + escHtml(a.manufacturer) + ' · ' + escHtml(a.location) + '</div>' +
            '<div style="display:flex;justify-content:space-between;align-items:center;font-size:11.5px;background:var(--surface-alt);padding:6px 9px;border-radius:7px;border:1px solid var(--border);">' +
              '<span class="muted">' + escHtml(a.meterLabel) + '</span><strong class="mono">' + Number(a.meterValue).toLocaleString() + ' ' + escHtml(a.meterUnit) + '</strong></div>' +
            (meterDueCnt > 0 ? '<div class="alert-line">PM Meter Threshold Reached (' + meterDueCnt + ')</div>' : '') +
            '<div><div style="display:flex;justify-content:space-between;font-size:11.5px;"><span>Health Score</span><strong class="mono">' + a.health + '%</strong></div>' +
            '<div class="health-bar"><div class="health-fill" style="width:' + a.health + '%;background:' + color + ';"></div></div></div>' +
            '<div style="display:flex;justify-content:space-between;font-size:11.5px;" class="muted"><span>Uptime: <strong style="color:var(--text);">' + a.uptime + '%</strong></span><span>Open WOs: <strong style="color:var(--text);">' + openCnt + '</strong></span><span>Crit: <strong>' + escHtml(a.criticality) + '</strong></span></div>' +
            '<div style="display:flex;gap:6px;margin-top:2px;">' +
              '<button type="button" class="btn btn-sm" style="flex:1;" data-open-asset-btn="' + escHtml(a.id) + '">QR Tag &amp; Meters</button>' +
              '<button type="button" class="btn btn-danger btn-sm report-bd" data-asset="' + escHtml(a.id) + '">Breakdown</button></div></div>';
        }).join('');
        root.innerHTML =
          '<div class="section-head"><div><h2 class="section-title">Equipment &amp; Asset Registry (' + state.assets.length + ')</h2><div class="muted">Click any asset card to open its QR tag, meter logger, PM triggers &amp; history drawer</div></div>' +
          '<div class="toolbar"><button type="button" class="btn btn-sm" id="exp-assets">Export CSV</button><button type="button" class="btn btn-primary btn-sm" id="add-asset-btn">+ Add Asset</button></div></div>' +
          '<section class="grid-cards">' + cards + '</section>';
        document.getElementById('add-asset-btn').addEventListener('click', openAssetModal);
        document.getElementById('exp-assets').addEventListener('click', function() {
          exportCsv('cmms-assets.csv', ['Tag','Name','Location','Manufacturer','Criticality','Status','HealthPct','UptimePct','MeterLabel','MeterValue','MeterUnit'], state.assets.map(function(a) { return [a.id, a.name, a.location, a.manufacturer, a.criticality, a.status, a.health, a.uptime, a.meterLabel, a.meterValue, a.meterUnit]; }));
        });
        root.querySelectorAll('.report-bd').forEach(function(btn) {
          btn.addEventListener('click', function(e) { e.stopPropagation(); openWoModal(btn.getAttribute('data-asset'), 'Breakdown', 'Critical'); });
        });
        root.querySelectorAll('[data-open-asset-btn]').forEach(function(btn) {
          btn.addEventListener('click', function(e) { e.stopPropagation(); openAssetDrawer(btn.getAttribute('data-open-asset-btn')); });
        });
        root.querySelectorAll('[data-open-asset]').forEach(function(el) {
          el.addEventListener('click', function() { openAssetDrawer(el.getAttribute('data-open-asset')); });
        });
      }

      function renderParts(root) {
        var totalVal = state.parts.reduce(function(s, p) { return s + p.qty * p.unitCost; }, 0);
        var rows = state.parts.map(function(p) {
          var st = p.qty === 0 ? 'Critical' : p.qty <= p.reorderAt ? 'Due Soon' : 'Operational';
          var label = p.qty === 0 ? 'OUT OF STOCK' : p.qty <= p.reorderAt ? 'LOW STOCK' : 'In Stock';
          return '<tr><td class="mono">' + escHtml(p.code) + '</td><td><strong>' + escHtml(p.name) + '</strong><div class="muted">Bin ' + escHtml(p.bin) + '</div></td>' +
            '<td class="mono">' + p.qty + '</td><td class="mono">' + p.reorderAt + '</td><td class="mono">$' + p.unitCost + '</td>' +
            '<td class="mono">$' + (p.qty * p.unitCost).toLocaleString() + '</td><td class="badge ' + statusCls(st) + '">' + label + '</td>' +
            '<td><div class="toolbar"><button type="button" class="btn btn-sm p-adj" data-code="' + escHtml(p.code) + '" data-delta="-1">-1</button><button type="button" class="btn btn-primary btn-sm p-adj" data-code="' + escHtml(p.code) + '" data-delta="5">+5</button></div></td></tr>';
        }).join('');
        root.innerHTML =
          '<section class="card"><div class="section-head"><div><h2 class="section-title">Spare Parts &amp; MRO Inventory</h2><div class="muted">Total Valuation: <strong>$' + totalVal.toLocaleString() + '</strong> across ' + state.parts.length + ' SKUs</div></div>' +
          '<div class="toolbar"><button type="button" class="btn btn-sm" id="exp-parts">Export CSV</button><button type="button" class="btn btn-primary btn-sm" id="add-part-btn">+ Add Part</button></div></div>' +
          '<div class="table-wrap"><table><thead><tr><th>SKU</th><th>Part Name</th><th>Qty</th><th>Reorder</th><th>Unit</th><th>Value</th><th>Status</th><th>Adjust</th></tr></thead><tbody>' + rows + '</tbody></table></div></section>';
        document.getElementById('add-part-btn').addEventListener('click', openPartModal);
        document.getElementById('exp-parts').addEventListener('click', function() {
          exportCsv('cmms-spare-parts.csv', ['SKU','Name','Bin','Qty','ReorderAt','UnitCostUSD','ValueUSD'], state.parts.map(function(p) { return [p.code, p.name, p.bin, p.qty, p.reorderAt, p.unitCost, p.qty * p.unitCost]; }));
        });
        root.querySelectorAll('.p-adj').forEach(function(btn) {
          btn.addEventListener('click', function() {
            var code = btn.getAttribute('data-code'), delta = Number(btn.getAttribute('data-delta'));
            var part = state.parts.find(function(x) { return x.code === code; });
            if (part) {
              part.qty = Math.max(0, part.qty + delta);
              logEvent((delta > 0 ? 'Restocked +' : 'Issued ') + Math.abs(delta) + ' × ' + code);
              save(); toast(code + ' qty → ' + part.qty); render();
            }
          });
        });
      }

      function renderReports(root) {
        var m = metrics();
        var laborTotal = state.workOrders.reduce(function(s, w) { return s + (w.loggedHours || 0) * LABOR_RATE; }, 0);
        var partsTotal = state.workOrders.reduce(function(s, w) { return s + (w.partsUsed || []).reduce(function(a, b) { return a + b.qty * b.unitCost; }, 0); }, 0);
        var pmCnt = state.workOrders.filter(function(w) { return w.type === 'Preventive'; }).length;
        var bdCnt = state.workOrders.filter(function(w) { return w.type === 'Breakdown'; }).length;
        var techBars = TECHS.map(function(t) {
          var c = state.workOrders.filter(function(w) { return w.assignee === t; }).length;
          var pct = m.total ? Math.round((c / m.total) * 100) : 0;
          return '<div class="bar-row"><span>' + escHtml(t) + '</span><div class="bar-track"><div class="bar-fill" style="width:' + pct + '%"></div></div><span class="mono">' + c + ' WOs</span></div>';
        }).join('');
        var fcBars = FAILURE_CODES.map(function(fc) {
          var c = state.workOrders.filter(function(w) { return w.failureCode === fc; }).length;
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
            '<div class="card"><div class="kpi-label">MTTR</div><div class="kpi-val">' + m.mttr.toFixed(1) + ' hrs</div><div class="kpi-foot">Mean Time to Repair</div></div>' +
            '<div class="card"><div class="kpi-label">MTBF</div><div class="kpi-val ok">' + m.mtbf + ' hrs</div><div class="kpi-foot">Mean Time Between Failures</div></div>' +
            '<div class="card"><div class="kpi-label">Labor Spend</div><div class="kpi-val">$' + Math.round(laborTotal).toLocaleString() + '</div><div class="kpi-foot">At $' + LABOR_RATE + '/hr logged</div></div>' +
            '<div class="card"><div class="kpi-label">Parts Spend</div><div class="kpi-val">$' + Math.round(partsTotal).toLocaleString() + '</div><div class="kpi-foot">Issued to work orders</div></div>' +
            '<div class="card"><div class="kpi-label">PM vs Breakdown</div><div class="kpi-val">' + pmCnt + ' : ' + bdCnt + '</div><div class="kpi-foot">Preventive to reactive</div></div>' +
          '</section>' +
          '<section class="split-2">' +
            '<div class="card"><div class="section-head"><h2 class="section-title">Technician Workload &amp; Failure Codes</h2></div>' + techBars + '<div style="height:10px;border-top:1px solid var(--border);margin:10px 0;"></div>' + fcBars + '</div>' +
            '<div class="card" style="display:flex;flex-direction:column;gap:10px;"><h2 class="section-title">CSV Exports &amp; Maintenance</h2>' +
              '<button type="button" class="btn" id="r-exp-wo">Download Work Orders CSV</button>' +
              '<button type="button" class="btn" id="r-exp-as">Download Asset Registry CSV</button>' +
              '<button type="button" class="btn" id="r-exp-pt">Download Spare Parts CSV</button>' +
              '<button type="button" class="btn btn-danger" id="r-reset">Reset Template Demo Data</button></div>' +
          '</section>' +
          '<section class="card">' +
            '<div class="section-head"><div><h2 class="section-title">Full-Stack Scaffolding Exports (' + escHtml(SEED.shortLabel) + ')</h2><div class="muted">Production-ready PostgreSQL schema, TypeScript domain types &amp; REST API specification</div></div>' +
              '<div class="toolbar">' +
                '<div class="seg">' +
                  '<button type="button" class="sc-tab ' + (scaffoldTab === 'sql' ? 'active' : '') + '" data-sc="sql">SQL Schema</button>' +
                  '<button type="button" class="sc-tab ' + (scaffoldTab === 'ts' ? 'active' : '') + '" data-sc="ts">TypeScript Types</button>' +
                  '<button type="button" class="sc-tab ' + (scaffoldTab === 'api' ? 'active' : '') + '" data-sc="api">REST API Spec</button>' +
                '</div>' +
                '<button type="button" class="btn btn-sm" id="sc-copy">Copy</button>' +
                '<button type="button" class="btn btn-primary btn-sm" id="sc-dl">Download ' + scMeta.file + '</button>' +
              '</div></div>' +
            '<pre class="code-pane">' + escHtml(scMeta.code) + '</pre>' +
          '</section>';

        document.getElementById('r-exp-wo').addEventListener('click', function() { exportCsv('cmms-work-orders.csv', ['ID','Title','Asset','Type','FailureCode','Priority','Status','Assignee','CostUSD'], state.workOrders.map(function(w) { return [w.id, w.title, w.assetId, w.type, w.failureCode || '', w.priority, w.status, w.assignee, Math.round(woCost(w))]; })); });
        document.getElementById('r-exp-as').addEventListener('click', function() { exportCsv('cmms-assets.csv', ['Tag','Name','Location','Status','Health','Uptime','MeterLabel','MeterValue','MeterUnit'], state.assets.map(function(a) { return [a.id, a.name, a.location, a.status, a.health, a.uptime, a.meterLabel, a.meterValue, a.meterUnit]; })); });
        document.getElementById('r-exp-pt').addEventListener('click', function() { exportCsv('cmms-parts.csv', ['SKU','Name','Qty','Reorder','UnitCost'], state.parts.map(function(p) { return [p.code, p.name, p.qty, p.reorderAt, p.unitCost]; })); });
        document.getElementById('r-reset').addEventListener('click', function() {
          state = defaultState(); save(); toast('Template data restored'); render();
        });
        root.querySelectorAll('.sc-tab').forEach(function(btn) {
          btn.addEventListener('click', function() { scaffoldTab = btn.getAttribute('data-sc'); renderReports(root); });
        });
        document.getElementById('sc-copy').addEventListener('click', function() { copyText(scMeta.code, scMeta.label); });
        document.getElementById('sc-dl').addEventListener('click', function() { downloadFile(scMeta.file, scMeta.code, scMeta.mime); });
      }

      function openAssetDrawer(assetId) {
        var asset = assetById(assetId);
        if (!asset) return;
        var bd = document.getElementById('wo-drawer-backdrop');
        var dr = document.getElementById('wo-drawer');
        dr.setAttribute('aria-label', 'Asset tracking details');
        var linkedWos = state.workOrders.filter(function(w) { return w.assetId === asset.id; });
        var linkedPms = state.pmSchedules.filter(function(p) { return p.assetId === asset.id; });
        var totalDowntime = linkedWos.reduce(function(s, w) { return s + (Number(w.downtimeHrs) || 0); }, 0);
        var totalCost = linkedWos.reduce(function(s, w) { return s + woCost(w); }, 0);
        var meterHistory = (asset.meterHistory || []).slice(0, 5);

        var pmHtml = linkedPms.map(function(pm) {
          var due = isMeterPmDue(pm);
          var meta = pm.meterTrigger
            ? ('Trigger: ' + pm.meterTrigger.toLocaleString() + ' ' + escHtml(asset.meterUnit) + (due ? ' · <strong class="st-crit">DUE NOW</strong>' : ''))
            : ('Next due: ' + escHtml(pm.nextDue));
          return '<div class="check-item" style="justify-content:space-between;"><div><div style="font-weight:700;">' + escHtml(pm.name) + '</div><div class="muted">' + escHtml(pm.frequency) + ' · ' + meta + '</div></div>' +
            '<button type="button" class="btn btn-primary btn-sm a-gen-pm" data-pm="' + escHtml(pm.id) + '">Generate WO</button></div>';
        }).join('');

        var woHtml = linkedWos.map(function(w) {
          return '<tr class="clickable" data-jump-wo="' + escHtml(w.id) + '"><td class="mono">' + escHtml(w.id) + '</td><td><strong>' + escHtml(w.title) + '</strong><div class="muted">' + escHtml(w.failureCode || '') + '</div></td><td class="badge ' + statusCls(w.status) + '">' + escHtml(w.status) + '</td><td class="mono">$' + Math.round(woCost(w)) + '</td></tr>';
        }).join('');

        var histHtml = meterHistory.map(function(h) {
          return '<div style="display:flex;justify-content:space-between;font-size:11.5px;padding:4px 0;border-bottom:1px solid var(--border);"><span class="mono">' + Number(h.value).toLocaleString() + ' ' + escHtml(asset.meterUnit) + '</span><span class="muted">' + escHtml(h.by) + ' · ' + escHtml(h.ts) + '</span></div>';
        }).join('');

        dr.innerHTML =
          '<div style="display:flex;justify-content:space-between;align-items:flex-start;gap:10px;">' +
            '<div><div class="mono muted">' + escHtml(asset.id) + ' · ' + escHtml(asset.criticality) + ' Criticality</div><h2 style="font-size:17px;font-weight:800;margin-top:2px;">' + escHtml(asset.name) + '</h2><div class="muted">' + escHtml(asset.manufacturer) + ' · ' + escHtml(asset.location) + '</div></div>' +
            '<button type="button" class="btn btn-sm" id="close-drawer">Close</button></div>' +
          '<div class="qr-panel">' +
            '<div class="qr-box">' + buildQrSvg(asset.id, 84) + '</div>' +
            '<div style="display:flex;flex-direction:column;gap:4px;font-size:12px;">' +
              '<strong>QR Asset Tag</strong>' +
              '<div class="mono">' + escHtml(asset.id) + '</div>' +
              '<div class="muted">Scan tag to open field meter log &amp; breakdown dispatch</div>' +
              '<div class="toolbar" style="margin-top:4px;"><button type="button" class="btn btn-sm" id="print-tag-btn">Print Tag</button><button type="button" class="btn btn-sm" id="copy-tag-btn">Copy ID</button></div>' +
            '</div></div>' +
          '<div class="asset-kpi-row">' +
            '<div class="mini-kpi"><div class="mini-kpi-lbl">Health</div><div class="mini-kpi-val ' + (asset.health < 65 ? 'st-crit' : asset.health < 85 ? 'st-warn' : 'st-ok') + '">' + asset.health + '%</div></div>' +
            '<div class="mini-kpi"><div class="mini-kpi-lbl">Uptime</div><div class="mini-kpi-val">' + asset.uptime + '%</div></div>' +
            '<div class="mini-kpi"><div class="mini-kpi-lbl">Downtime</div><div class="mini-kpi-val">' + totalDowntime.toFixed(1) + 'h</div></div>' +
            '<div class="mini-kpi"><div class="mini-kpi-lbl">Total Cost</div><div class="mini-kpi-val">$' + Math.round(totalCost).toLocaleString() + '</div></div>' +
          '</div>' +
          '<div class="card" style="padding:12px;background:var(--surface-alt);">' +
            '<div class="section-head" style="margin-bottom:8px;"><h3 class="section-title">Log ' + escHtml(asset.meterLabel) + ' Reading</h3><strong class="mono">' + Number(asset.meterValue).toLocaleString() + ' ' + escHtml(asset.meterUnit) + '</strong></div>' +
            '<div class="toolbar"><input id="meter-input" type="number" step="1" value="' + Number(asset.meterValue) + '" style="flex:1;" aria-label="New meter reading" />' +
            '<button type="button" class="btn btn-primary btn-sm" id="log-meter-btn">Log Reading</button></div>' +
            '<div style="margin-top:8px;">' + histHtml + '</div></div>' +
          '<div><h3 class="section-title" style="margin-bottom:6px;">Linked PM Schedules (' + linkedPms.length + ')</h3><div style="display:flex;flex-direction:column;gap:6px;">' + (pmHtml || '<div class="muted">No PM schedules bound to this asset.</div>') + '</div></div>' +
          '<div><h3 class="section-title" style="margin-bottom:6px;">Work Order History (' + linkedWos.length + ')</h3>' +
            (woHtml ? '<div class="table-wrap"><table><thead><tr><th>WO #</th><th>Title</th><th>Status</th><th>Cost</th></tr></thead><tbody>' + woHtml + '</tbody></table></div>' : '<div class="muted">No work orders recorded for this asset yet.</div>') + '</div>' +
          '<div style="display:flex;justify-content:space-between;gap:8px;border-top:1px solid var(--border);padding-top:12px;">' +
            '<button type="button" class="btn btn-danger btn-sm" id="a-report-bd">+ Report Breakdown</button>' +
            '<button type="button" class="btn btn-primary btn-sm" id="a-new-pm">+ New PM Schedule</button></div>';

        bd.classList.add('open');
        document.getElementById('close-drawer').addEventListener('click', function() { bd.classList.remove('open'); });
        document.getElementById('print-tag-btn').addEventListener('click', function() { window.print(); });
        document.getElementById('copy-tag-btn').addEventListener('click', function() { copyText(asset.id, asset.id); });
        document.getElementById('log-meter-btn').addEventListener('click', function() {
          var nextVal = Number(document.getElementById('meter-input').value);
          if (!Number.isFinite(nextVal) || nextVal < 0) { toast('Enter a valid meter reading'); return; }
          asset.meterValue = nextVal;
          asset.meterHistory = asset.meterHistory || [];
          var d = new Date();
          asset.meterHistory.unshift({ ts: String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0'), value: nextVal, by: 'Field Tech' });
          asset.meterHistory = asset.meterHistory.slice(0, 10);
          var triggered = state.pmSchedules.filter(function(p) { return p.assetId === asset.id && isMeterPmDue(p); });
          logEvent('Logged ' + nextVal.toLocaleString() + ' ' + asset.meterUnit + ' on ' + asset.id + (triggered.length ? ' — ' + triggered.length + ' meter PM DUE NOW' : ''));
          save();
          toast(triggered.length ? 'Reading saved — PM DUE NOW!' : 'Meter reading updated');
          render();
          openAssetDrawer(asset.id);
        });
        dr.querySelectorAll('.a-gen-pm').forEach(function(btn) {
          btn.addEventListener('click', function() {
            var pm = state.pmSchedules.find(function(x) { return x.id === btn.getAttribute('data-pm'); });
            if (pm) { bd.classList.remove('open'); generateWoFromPm(pm); }
          });
        });
        dr.querySelectorAll('[data-jump-wo]').forEach(function(row) {
          row.addEventListener('click', function() { openWoDrawer(row.getAttribute('data-jump-wo')); });
        });
        document.getElementById('a-report-bd').addEventListener('click', function() { bd.classList.remove('open'); openWoModal(asset.id, 'Breakdown', 'Critical'); });
        document.getElementById('a-new-pm').addEventListener('click', function() { bd.classList.remove('open'); openPmModal(asset.id); });
      }

      function openWoDrawer(id) {
        var wo = state.workOrders.find(function(x) { return x.id === id; });
        if (!wo) return;
        var bd = document.getElementById('wo-drawer-backdrop');
        var dr = document.getElementById('wo-drawer');
        dr.setAttribute('aria-label', 'Work order details');
        var doneC = (wo.checklist || []).filter(function(c) { return c.done; }).length;
        var totC = (wo.checklist || []).length || 1;
        var checks = (wo.checklist || []).map(function(c, idx) {
          return '<label class="check-item ' + (c.done ? 'done' : '') + '"><input type="checkbox" class="ck-box" data-idx="' + idx + '"' + (c.done ? ' checked' : '') + ' /><span>' + escHtml(c.text) + '</span></label>';
        }).join('');
        var partsIssued = (wo.partsUsed || []).map(function(p) {
          return '<tr><td class="mono">' + escHtml(p.code) + '</td><td>' + escHtml(p.name) + '</td><td class="mono">' + p.qty + '</td><td class="mono">$' + (p.qty * p.unitCost) + '</td></tr>';
        }).join('');
        var notesHtml = (wo.notes || []).map(function(n) {
          return '<div class="audit-item"><strong>' + escHtml(n.author) + ':</strong> ' + escHtml(n.text) + '<div class="muted">' + escHtml(n.ts) + '</div></div>';
        }).join('');

        dr.innerHTML =
          '<div style="display:flex;justify-content:space-between;align-items:flex-start;gap:10px;">' +
            '<div><div class="mono muted">' + escHtml(wo.id) + ' · <a href="#" id="open-linked-asset">' + escHtml(wo.assetId) + '</a> · ' + escHtml(wo.type) + '</div><h2 style="font-size:17px;font-weight:800;margin-top:2px;">' + escHtml(wo.title) + '</h2></div>' +
            '<button type="button" class="btn btn-sm" id="close-drawer">Close</button></div>' +
          '<p class="muted" style="font-size:12.5px;">' + escHtml(wo.description) + '</p>' +
          '<div class="form-grid">' +
            '<label class="field">Status<select id="d-status">' + STATUSES.map(function(s) { return '<option' + (s === wo.status ? ' selected' : '') + '>' + s + '</option>'; }).join('') + '</select></label>' +
            '<label class="field">Priority<select id="d-prio">' + PRIORITIES.map(function(p) { return '<option' + (p === wo.priority ? ' selected' : '') + '>' + p + '</option>'; }).join('') + '</select></label>' +
            '<label class="field">Technician<select id="d-tech">' + TECHS.map(function(t) { return '<option' + (t === wo.assignee ? ' selected' : '') + '>' + t + '</option>'; }).join('') + '</select></label>' +
            '<label class="field">Failure Code<select id="d-fc">' + FAILURE_CODES.map(function(fc) { return '<option' + (fc === wo.failureCode ? ' selected' : '') + '>' + escHtml(fc) + '</option>'; }).join('') + '</select></label>' +
            '<label class="field full">Logged Labor Hours ($' + LABOR_RATE + '/hr)<input id="d-hrs" type="number" step="0.5" min="0" value="' + (wo.loggedHours || 0) + '" /></label>' +
          '</div>' +
          '<div class="card" style="padding:12px;background:var(--surface-alt);display:flex;justify-content:space-between;font-size:12px;"><span>Total Ticket Cost (Labor + Parts):</span><strong class="mono">$' + Math.round(woCost(wo)).toLocaleString() + '</strong></div>' +
          '<div><div class="section-head"><h3 class="section-title">Safety &amp; Task Checklist (' + doneC + '/' + (wo.checklist || []).length + ')</h3></div>' +
            '<div class="health-bar" style="margin-bottom:8px;"><div class="health-fill" style="width:' + Math.round((doneC / totC) * 100) + '%;background:var(--ok);"></div></div>' +
            '<div style="display:flex;flex-direction:column;gap:6px;">' + checks + '</div>' +
            '<div class="toolbar" style="margin-top:8px;"><input id="new-ck" placeholder="Add checklist step..." style="flex:1;" /><button type="button" class="btn btn-sm" id="add-ck-btn">Add</button></div></div>' +
          '<div><h3 class="section-title" style="margin-bottom:6px;">Spare Parts Issued (Auto-Deducts Stock)</h3>' +
            (partsIssued ? '<table><thead><tr><th>SKU</th><th>Part</th><th>Qty</th><th>Cost</th></tr></thead><tbody>' + partsIssued + '</tbody></table>' : '<div class="muted">No parts issued yet.</div>') +
            '<div class="toolbar" style="margin-top:8px;"><select id="issue-part-sel" style="flex:1;">' + state.parts.map(function(p) { return '<option value="' + escHtml(p.code) + '">' + escHtml(p.code) + ' — ' + escHtml(p.name) + ' (' + p.qty + ' in stock)</option>'; }).join('') + '</select>' +
            '<input id="issue-part-qty" type="number" min="1" value="1" style="width:64px;" /><button type="button" class="btn btn-primary btn-sm" id="issue-part-btn">Issue Part</button></div></div>' +
          '<div><h3 class="section-title" style="margin-bottom:6px;">Technician Notes</h3><div style="display:flex;flex-direction:column;gap:6px;margin-bottom:8px;">' + (notesHtml || '<div class="muted">No notes logged.</div>') + '</div>' +
            '<div class="toolbar"><input id="new-note" placeholder="Log work note or finding..." style="flex:1;" /><button type="button" class="btn btn-sm" id="add-note-btn">Log</button></div></div>' +
          '<div style="display:flex;justify-content:space-between;border-top:1px solid var(--border);padding-top:12px;">' +
            '<button type="button" class="btn btn-danger btn-sm" id="del-wo-btn">Delete Ticket</button>' +
            '<button type="button" class="btn btn-sm" id="print-wo-btn">Print Ticket</button></div>';

        bd.classList.add('open');
        document.getElementById('close-drawer').addEventListener('click', function() { bd.classList.remove('open'); });
        document.getElementById('open-linked-asset').addEventListener('click', function(e) { e.preventDefault(); openAssetDrawer(wo.assetId); });
        document.getElementById('print-wo-btn').addEventListener('click', function() { window.print(); });
        document.getElementById('d-status').addEventListener('change', function(e) { wo.status = e.target.value; logEvent(wo.id + ' status → ' + wo.status); save(); render(); openWoDrawer(id); });
        document.getElementById('d-prio').addEventListener('change', function(e) { wo.priority = e.target.value; save(); render(); openWoDrawer(id); });
        document.getElementById('d-tech').addEventListener('change', function(e) { wo.assignee = e.target.value; save(); render(); openWoDrawer(id); });
        document.getElementById('d-fc').addEventListener('change', function(e) { wo.failureCode = e.target.value; save(); render(); openWoDrawer(id); });
        document.getElementById('d-hrs').addEventListener('change', function(e) { wo.loggedHours = Number(e.target.value) || 0; save(); render(); openWoDrawer(id); });
        dr.querySelectorAll('.ck-box').forEach(function(box) {
          box.addEventListener('change', function() {
            var idx = Number(box.getAttribute('data-idx'));
            wo.checklist[idx].done = box.checked; save(); openWoDrawer(id);
          });
        });
        document.getElementById('add-ck-btn').addEventListener('click', function() {
          var v = document.getElementById('new-ck').value.trim(); if (!v) return;
          wo.checklist.push({ text: v, done: false }); save(); openWoDrawer(id);
        });
        document.getElementById('issue-part-btn').addEventListener('click', function() {
          var code = document.getElementById('issue-part-sel').value;
          var qty = Math.max(1, Number(document.getElementById('issue-part-qty').value) || 1);
          var part = state.parts.find(function(p) { return p.code === code; });
          if (!part || part.qty < qty) { toast('Insufficient stock for ' + code); return; }
          part.qty -= qty;
          wo.partsUsed.push({ code: part.code, name: part.name, qty: qty, unitCost: part.unitCost });
          logEvent('Issued ' + qty + ' × ' + code + ' to ' + wo.id);
          save(); toast('Issued ' + qty + ' × ' + code); render(); openWoDrawer(id);
        });
        document.getElementById('add-note-btn').addEventListener('click', function() {
          var v = document.getElementById('new-note').value.trim(); if (!v) return;
          wo.notes.push({ ts: 'Just now', author: wo.assignee, text: v });
          save(); openWoDrawer(id);
        });
        document.getElementById('del-wo-btn').addEventListener('click', function() {
          state.workOrders = state.workOrders.filter(function(x) { return x.id !== id; });
          bd.classList.remove('open'); logEvent('Deleted ' + id); save(); toast('Deleted ' + id); render();
        });
      }

      function showModal(html, onBind) {
        var bd = document.getElementById('modal-backdrop');
        var body = document.getElementById('modal-body');
        body.innerHTML = html;
        bd.classList.add('open');
        onBind(function() { bd.classList.remove('open'); });
      }

      function openWoModal(defaultAsset, defaultType, defaultPrio) {
        showModal(
          '<h2 style="font-size:16px;font-weight:800;">' + (defaultType === 'Breakdown' ? 'Report Equipment Breakdown' : 'Create Work Order') + '</h2>' +
          '<form id="m-wo" style="display:flex;flex-direction:column;gap:10px;">' +
            '<div class="form-grid">' +
              '<label class="field full">Title<input id="mw-title" required placeholder="e.g. Sensor drift or seal leak" /></label>' +
              '<label class="field">Asset<select id="mw-asset">' + state.assets.map(function(a) { return '<option value="' + escHtml(a.id) + '"' + (a.id === defaultAsset ? ' selected' : '') + '>' + escHtml(a.id) + ' — ' + escHtml(a.name) + '</option>'; }).join('') + '</select></label>' +
              '<label class="field">Type<select id="mw-type">' + WO_TYPES.map(function(t) { return '<option' + (t === defaultType ? ' selected' : '') + '>' + t + '</option>'; }).join('') + '</select></label>' +
              '<label class="field">Priority<select id="mw-prio">' + PRIORITIES.map(function(p) { return '<option' + (p === defaultPrio ? ' selected' : '') + '>' + p + '</option>'; }).join('') + '</select></label>' +
              '<label class="field">Technician<select id="mw-tech">' + TECHS.map(function(t) { return '<option>' + escHtml(t) + '</option>'; }).join('') + '</select></label>' +
              '<label class="field">Failure Code<select id="mw-fc">' + FAILURE_CODES.map(function(fc) { return '<option>' + escHtml(fc) + '</option>'; }).join('') + '</select></label>' +
              '<label class="field">Est. Hours<input id="mw-hrs" type="number" step="0.5" min="0.5" value="2" /></label>' +
              '<label class="field full">Due Date<input id="mw-due" type="date" value="' + todayOffset(1) + '" /></label>' +
              '<label class="field full">Description<textarea id="mw-desc" rows="2" placeholder="Observed issue, safety instructions..."></textarea></label>' +
            '</div>' +
            '<div style="display:flex;justify-content:flex-end;gap:8px;"><button type="button" class="btn" id="mw-cancel">Cancel</button><button type="submit" class="btn btn-primary">Create Ticket</button></div>' +
          '</form>',
          function(close) {
            document.getElementById('mw-cancel').addEventListener('click', close);
            document.getElementById('m-wo').addEventListener('submit', function(e) {
              e.preventDefault();
              var id = 'WO-' + Math.floor(1100 + Math.random() * 8800);
              state.workOrders.unshift({
                id: id, title: document.getElementById('mw-title').value.trim(),
                assetId: document.getElementById('mw-asset').value, type: document.getElementById('mw-type').value,
                priority: document.getElementById('mw-prio').value, status: 'Open',
                assignee: document.getElementById('mw-tech').value, dueDate: document.getElementById('mw-due').value,
                failureCode: document.getElementById('mw-fc').value,
                estHours: Number(document.getElementById('mw-hrs').value) || 2, loggedHours: 0, downtimeHrs: 0,
                description: document.getElementById('mw-desc').value.trim() || 'Field inspection required.',
                checklist: [{ text: 'Verify safety / isolation clearance', done: false }, { text: 'Inspect fault & confirm repair', done: false }],
                partsUsed: [], notes: []
              });
              logEvent('Created ' + id + ' (' + document.getElementById('mw-type').value + ')');
              save(); close(); activeTab = 'workorders'; toast('Created ' + id); render();
            });
          }
        );
      }

      function openPmModal(defaultAsset) {
        showModal(
          '<h2 style="font-size:16px;font-weight:800;">New PM Schedule</h2>' +
          '<form id="m-pm" class="form-grid">' +
            '<label class="field full">Schedule Name<input id="mp-name" required placeholder="e.g. Monthly Calibration & Seal Check" /></label>' +
            '<label class="field">Asset<select id="mp-asset">' + state.assets.map(function(a) { return '<option value="' + escHtml(a.id) + '"' + (a.id === defaultAsset ? ' selected' : '') + '>' + escHtml(a.id) + '</option>'; }).join('') + '</select></label>' +
            '<label class="field">Cadence<select id="mp-freq"><option>Weekly</option><option selected>Monthly</option><option>Quarterly</option><option>Meter-Based</option></select></label>' +
            '<label class="field">Technician<select id="mp-tech">' + TECHS.map(function(t) { return '<option>' + escHtml(t) + '</option>'; }).join('') + '</select></label>' +
            '<label class="field">Next Due<input id="mp-due" type="date" value="' + todayOffset(5) + '" /></label>' +
            '<label class="field full">Meter Trigger (optional — for Meter-Based PMs)<input id="mp-trigger" type="number" min="1" placeholder="e.g. 5000" /></label>' +
            '<div class="field full" style="flex-direction:row;justify-content:flex-end;gap:8px;"><button type="button" class="btn" id="mp-cancel">Cancel</button><button type="submit" class="btn btn-primary">Save Schedule</button></div>' +
          '</form>',
          function(close) {
            document.getElementById('mp-cancel').addEventListener('click', close);
            document.getElementById('m-pm').addEventListener('submit', function(e) {
              e.preventDefault();
              var id = 'PM-' + Math.floor(300 + Math.random() * 699);
              var trig = Number(document.getElementById('mp-trigger').value);
              state.pmSchedules.push({
                id: id, name: document.getElementById('mp-name').value.trim(),
                assetId: document.getElementById('mp-asset').value,
                frequency: document.getElementById('mp-freq').value,
                assignee: document.getElementById('mp-tech').value,
                nextDue: document.getElementById('mp-due').value,
                meterTrigger: trig > 0 ? trig : null,
                estHours: 1.5, tasks: 'Inspect equipment|Complete service checklist|Log meter reading'
              });
              logEvent('Added PM schedule ' + id); save(); close(); toast('Added ' + id); activeTab = 'pm'; render();
            });
          }
        );
      }

      function openAssetModal() {
        showModal(
          '<h2 style="font-size:16px;font-weight:800;">Add Equipment Asset</h2>' +
          '<form id="m-as" class="form-grid">' +
            '<label class="field">Asset Tag<input id="ma-id" required placeholder="TAG-09" /></label>' +
            '<label class="field">Criticality<select id="ma-crit"><option>Critical</option><option>High</option><option>Medium</option></select></label>' +
            '<label class="field full">Asset Name<input id="ma-name" required placeholder="Primary Unit #9" /></label>' +
            '<label class="field">Location<input id="ma-loc" required placeholder="Zone C" /></label>' +
            '<label class="field">Manufacturer<input id="ma-mfg" placeholder="OEM" /></label>' +
            '<label class="field">Meter Label<input id="ma-mlbl" value="Run Hours" /></label>' +
            '<label class="field">Initial Meter / Unit<div style="display:flex;gap:6px;"><input id="ma-mval" type="number" value="0" style="width:90px;" /><input id="ma-munit" value="hrs" style="width:72px;" /></div></label>' +
            '<div class="field full" style="flex-direction:row;justify-content:flex-end;gap:8px;"><button type="button" class="btn" id="ma-cancel">Cancel</button><button type="submit" class="btn btn-primary">Add Asset</button></div>' +
          '</form>',
          function(close) {
            document.getElementById('ma-cancel').addEventListener('click', close);
            document.getElementById('m-as').addEventListener('submit', function(e) {
              e.preventDefault();
              var mv = Number(document.getElementById('ma-mval').value) || 0;
              state.assets.push({
                id: document.getElementById('ma-id').value.trim(),
                name: document.getElementById('ma-name').value.trim(),
                location: document.getElementById('ma-loc').value.trim(),
                manufacturer: document.getElementById('ma-mfg').value.trim() || 'Industrial OEM',
                criticality: document.getElementById('ma-crit').value,
                status: 'Operational', health: 95, uptime: 99.1,
                meterLabel: document.getElementById('ma-mlbl').value.trim() || 'Run Hours',
                meterValue: mv, meterUnit: document.getElementById('ma-munit').value.trim() || 'hrs',
                lastPm: todayOffset(0), meterHistory: [{ ts: 'Baseline', value: mv, by: 'Setup' }]
              });
              save(); close(); toast('Added asset'); render();
            });
          }
        );
      }

      function openPartModal() {
        showModal(
          '<h2 style="font-size:16px;font-weight:800;">Add Spare Part</h2>' +
          '<form id="m-pt" class="form-grid">' +
            '<label class="field">SKU Code<input id="mpt-code" required placeholder="PRT-8801" /></label>' +
            '<label class="field">Bin Location<input id="mpt-bin" required placeholder="B-12" /></label>' +
            '<label class="field full">Part Name<input id="mpt-name" required placeholder="Replacement Kit" /></label>' +
            '<label class="field">Initial Qty<input id="mpt-qty" type="number" min="0" value="10" /></label>' +
            '<label class="field">Unit Cost ($)<input id="mpt-cost" type="number" min="1" value="35" /></label>' +
            '<div class="field full" style="flex-direction:row;justify-content:flex-end;gap:8px;"><button type="button" class="btn" id="mpt-cancel">Cancel</button><button type="submit" class="btn btn-primary">Save Part</button></div>' +
          '</form>',
          function(close) {
            document.getElementById('mpt-cancel').addEventListener('click', close);
            document.getElementById('m-pt').addEventListener('submit', function(e) {
              e.preventDefault();
              state.parts.push({ code: document.getElementById('mpt-code').value.trim(), name: document.getElementById('mpt-name').value.trim(), bin: document.getElementById('mpt-bin').value.trim(), qty: Number(document.getElementById('mpt-qty').value) || 0, reorderAt: 5, unitCost: Number(document.getElementById('mpt-cost').value) || 1 });
              save(); close(); toast('Added spare part'); render();
            });
          }
        );
      }

      function render() {
        renderNavs();
        var root = document.getElementById('view-root');
        var titles = {
          dashboard: ['Command Dashboard', SEED.tagline],
          workorders: ['Work Orders & Kanban Board', 'Drag-and-drop stages, failure codes, checklists, labor cost & issued parts'],
          pm: ['Preventive Maintenance Schedules', '14-day calendar, meter triggers & one-click work order generation'],
          assets: ['Asset Registry & QR Tracking', 'Equipment hierarchy, QR asset tags, meter logging & breakdown history'],
          parts: ['Spare Parts & MRO Inventory', 'Stock levels, reorder alerts, valuations & live adjustments'],
          reports: ['Reliability Reports & Scaffolding', 'MTTR, MTBF, failure codes, CSV exports & SQL/TypeScript/API scaffolds']
        };
        var t = titles[activeTab] || titles.dashboard;
        document.getElementById('page-title').textContent = t[0];
        document.getElementById('page-sub').textContent = t[1];

        if (activeTab === 'dashboard') renderDashboard(root);
        else if (activeTab === 'workorders') renderWorkOrders(root);
        else if (activeTab === 'pm') renderPM(root);
        else if (activeTab === 'assets') renderAssets(root);
        else if (activeTab === 'parts') renderParts(root);
        else renderReports(root);
      }

      document.getElementById('new-wo-top').addEventListener('click', function() { openWoModal(state.assets[0].id, 'Preventive', 'Medium'); });
      document.getElementById('report-breakdown-top').addEventListener('click', function() { openWoModal(state.assets[0].id, 'Breakdown', 'Critical'); });
      document.getElementById('wo-drawer-backdrop').addEventListener('click', function(e) { if (e.target.id === 'wo-drawer-backdrop') e.target.classList.remove('open'); });
      document.getElementById('modal-backdrop').addEventListener('click', function(e) { if (e.target.id === 'modal-backdrop') e.target.classList.remove('open'); });

      render();
    })();
  </script>
</body>
</html>`;
}
