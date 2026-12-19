import {
  type CmmsTemplateId,
  generateCmmsFullStackScaffold,
  getCmmsTemplate,
} from './cmmsTemplates.ts';
import {
  CMMS_STYLES,
  inferCmmsStyleId,
  listCmmsStyles,
} from './cmmsStyles.ts';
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
  rawPrompt = '',
): string {
  const tpl = getCmmsTemplate(templateId);
  const resolvedTitle = title?.trim() || tpl.label;
  const safeTitle = esc(resolvedTitle);
  const scaffold = generateCmmsFullStackScaffold(tpl.id, resolvedTitle);
  const initialStyleId = inferCmmsStyleId(rawPrompt, tpl.id, v.themeMode);
  const initialStyle = CMMS_STYLES[initialStyleId];
  const allStyles = listCmmsStyles();
  const storageKey = `kestrel_cmms_pro_v4_${tpl.id}_${resolvedTitle
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .slice(0, 22)}`;
  const styleKey = `${storageKey}_style`;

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
<html lang="en" data-kestrel-artifact="cmms-pro" data-cmms-template="${tpl.id}" data-cmms-style="${initialStyle.id}">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${safeTitle} — Multi-Site ${esc(tpl.label)}</title>
  <style>
    :root {
      --bg: ${initialStyle.bg};
      --surface: ${initialStyle.surface};
      --surface-alt: ${initialStyle.surfaceAlt};
      --border: ${initialStyle.border};
      --text: ${initialStyle.text};
      --muted: ${initialStyle.muted};
      --accent: ${initialStyle.accent};
      --accent-hover: ${initialStyle.accentHover};
      --accent-soft: ${initialStyle.accentSoft};
      --on-accent: ${initialStyle.onAccent};
      --danger: ${initialStyle.danger};
      --danger-soft: ${initialStyle.dangerSoft};
      --warn: ${initialStyle.warn};
      --warn-soft: ${initialStyle.warnSoft};
      --ok: ${initialStyle.ok};
      --ok-soft: ${initialStyle.okSoft};
      --blue: ${initialStyle.blue};
      --code-bg: ${initialStyle.codeBg};
    }
    *, *::before, *::after { box-sizing: border-box; margin: 0; padding: 0; }
    body {
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      background-color: var(--bg); color: var(--text); line-height: 1.45; min-height: 100vh;
    }
    html[data-cmms-style="blueprint_cobalt"] body {
      background-image: radial-gradient(rgba(29, 78, 216, 0.085) 1px, transparent 1px);
      background-size: 20px 20px;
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
      color: var(--on-accent); font-weight: 800; display: grid; place-items: center; font-size: 12.5px; flex-shrink: 0;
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
    .style-box {
      padding: 8px 10px; border: 1px solid var(--border); border-radius: 9px;
      background: var(--surface-alt); display: flex; flex-direction: column; gap: 6px;
    }
    .style-swatches { display: grid; grid-template-columns: repeat(6, 1fr); gap: 5px; }
    .style-swatch {
      height: 22px; border-radius: 6px; border: 2px solid transparent; cursor: pointer;
      display: grid; place-items: center; transition: transform 0.12s, border-color 0.12s;
      position: relative; overflow: hidden;
    }
    .style-swatch:hover { transform: translateY(-1px); }
    .style-swatch.active { border-color: var(--text); box-shadow: 0 0 0 1px var(--surface) inset; }
    .style-swatch-dot { width: 8px; height: 8px; border-radius: 99px; }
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
    .tab-strip button.active { background: var(--accent); border-color: var(--accent); color: var(--on-accent); }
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
    .btn-primary { background: var(--accent); border-color: var(--accent); color: var(--on-accent); }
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
      background: var(--code-bg); color: #e2e8f0;
      border-radius: 9px; padding: 12px; font-family: ui-monospace, SFMono-Regular, monospace;
      font-size: 11.3px; line-height: 1.5; overflow: auto; max-height: 290px; white-space: pre;
    }
    .drawer-backdrop, .modal-backdrop {
      position: fixed; inset: 0; background: rgba(0, 0, 0, 0.58); display: none; z-index: 40;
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
      padding: 20px; width: 100%; max-width: 660px; max-height: 92vh; overflow-y: auto;
      display: flex; flex-direction: column; gap: 13px;
    }
    .modal.modal-wide { max-width: 960px; }
    .dropzone-strip {
      border: 1.5px dashed var(--border); border-radius: 10px; background: var(--surface-alt);
      padding: 10px 14px; display: flex; align-items: center; justify-content: space-between;
      gap: 10px; flex-wrap: wrap; transition: border-color 0.15s, background 0.15s;
      cursor: pointer;
    }
    .dropzone-strip:hover, .dropzone-strip.drag-over {
      border-color: var(--accent); background: var(--accent-soft);
    }
    .dropzone-title { font-size: 12.2px; font-weight: 700; color: var(--text); }
    .dropzone-sub { font-size: 11px; color: var(--muted); }
    .wiz-steps { display: grid; grid-template-columns: repeat(3, 1fr); gap: 8px; }
    .wiz-step {
      padding: 8px 10px; border-radius: 8px; border: 1px solid var(--border);
      background: var(--surface-alt); font-size: 11.5px; font-weight: 700; color: var(--muted);
      display: flex; align-items: center; gap: 7px;
    }
    .wiz-step.active { border-color: var(--accent); background: var(--accent-soft); color: var(--accent); }
    .wiz-step.done { border-color: var(--ok); color: var(--ok); }
    .wiz-num {
      width: 19px; height: 19px; border-radius: 99px; display: grid; place-items: center;
      font-size: 10.5px; border: 1px solid currentColor; flex-shrink: 0;
    }
    .wiz-dropzone {
      border: 2px dashed var(--border); border-radius: 11px; background: var(--surface-alt);
      padding: 20px 16px; text-align: center; cursor: pointer;
      display: flex; flex-direction: column; align-items: center; gap: 6px;
      transition: border-color 0.15s, background 0.15s, transform 0.12s;
    }
    .wiz-dropzone:hover, .wiz-dropzone.drag-over {
      border-color: var(--accent); background: var(--accent-soft); transform: scale(1.005);
    }
    .wiz-kpis { display: grid; grid-template-columns: repeat(5, 1fr); gap: 8px; }
    .wiz-kpi {
      border: 1px solid var(--border); border-radius: 8px; background: var(--surface-alt);
      padding: 7px 9px;
    }
    .wiz-kpi-lbl { font-size: 10px; text-transform: uppercase; letter-spacing: 0.04em; color: var(--muted); font-weight: 700; }
    .wiz-kpi-val { font-size: 17px; font-weight: 800; font-variant-numeric: tabular-nums; margin-top: 1px; }
    .wiz-table-wrap { max-height: 290px; overflow: auto; border: 1px solid var(--border); border-radius: 9px; }
    .wiz-table th { position: sticky; top: 0; background: var(--surface-alt); z-index: 2; padding: 7px 6px; }
    .wiz-table td { padding: 5px 6px; vertical-align: top; }
    .wiz-table tr.row-error { background: var(--danger-soft); }
    .wiz-table tr.row-warn { background: var(--warn-soft); }
    .wiz-table input, .wiz-table select {
      width: 100%; min-width: 82px; padding: 4px 6px; font-size: 11.2px; border-radius: 6px;
      background: var(--surface);
    }
    .wiz-map-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
    .wiz-map-row {
      border: 1px solid var(--border); border-radius: 8px; padding: 8px 10px;
      background: var(--surface-alt); display: flex; flex-direction: column; gap: 4px;
    }
    .v-pill {
      display: inline-block; font-size: 10px; font-weight: 800; text-transform: uppercase;
      padding: 2px 6px; border-radius: 5px; letter-spacing: 0.03em; white-space: nowrap;
    }
    .v-valid { background: var(--ok-soft); color: var(--ok); }
    .v-update { background: var(--accent-soft); color: var(--accent); }
    .v-warn { background: var(--warn-soft); color: var(--warn); }
    .v-error { background: var(--danger-soft); color: var(--danger); }
    .err-note { font-size: 10.2px; color: var(--danger); margin-top: 2px; line-height: 1.25; }
    .warn-note { font-size: 10.2px; color: var(--warn); margin-top: 2px; line-height: 1.25; }
    @media (max-width: 720px) {
      .wiz-steps { grid-template-columns: 1fr; }
      .wiz-kpis { grid-template-columns: repeat(2, 1fr); }
      .wiz-map-grid { grid-template-columns: 1fr; }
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
    .seg button.active { background: var(--accent); color: var(--on-accent); }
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

      <div class="style-box">
        <div class="site-scope-label"><span>CMMS Style</span><span id="style-name-lbl">${esc(initialStyle.name)}</span></div>
        <div class="style-swatches" id="style-swatches"></div>
        <select id="cmms-style-select" aria-label="Select CMMS visual style" style="width:100%;background:var(--surface);font-size:11.5px;font-weight:600;padding:5px 7px;"></select>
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
      var STYLE_KEY = ${JSON.stringify(styleKey)};
      var STYLES = ${safeJsonForScript(allStyles)};
      var DEFAULT_STYLE_ID = ${JSON.stringify(initialStyle.id)};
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
      var assetViewMode = 'table';
      var pmFreqFilter = 'All';
      var scaffoldTab = 'sql';
      var siteSearch = '';
      var siteRegion = 'All';
      var filters = { q: '', status: 'All', priority: 'All', type: 'All' };
      var draggedWoId = null;
      var activeStyleId = DEFAULT_STYLE_ID;
      try {
        var savedSt = localStorage.getItem(STYLE_KEY);
        if (savedSt && STYLES.some(function(s) { return s.id === savedSt; })) activeStyleId = savedSt;
      } catch (e) {}

      function applyStyle(styleId, persist) {
        var st = STYLES.find(function(x) { return x.id === styleId; }) || STYLES[0];
        if (!st) return;
        activeStyleId = st.id;
        var rootEl = document.documentElement;
        rootEl.setAttribute('data-cmms-style', st.id);
        rootEl.style.setProperty('--bg', st.bg);
        rootEl.style.setProperty('--surface', st.surface);
        rootEl.style.setProperty('--surface-alt', st.surfaceAlt);
        rootEl.style.setProperty('--border', st.border);
        rootEl.style.setProperty('--text', st.text);
        rootEl.style.setProperty('--muted', st.muted);
        rootEl.style.setProperty('--accent', st.accent);
        rootEl.style.setProperty('--accent-hover', st.accentHover);
        rootEl.style.setProperty('--accent-soft', st.accentSoft);
        rootEl.style.setProperty('--on-accent', st.onAccent);
        rootEl.style.setProperty('--danger', st.danger);
        rootEl.style.setProperty('--danger-soft', st.dangerSoft);
        rootEl.style.setProperty('--warn', st.warn);
        rootEl.style.setProperty('--warn-soft', st.warnSoft);
        rootEl.style.setProperty('--ok', st.ok);
        rootEl.style.setProperty('--ok-soft', st.okSoft);
        rootEl.style.setProperty('--blue', st.blue);
        rootEl.style.setProperty('--code-bg', st.codeBg);
        var lbl = document.getElementById('style-name-lbl');
        if (lbl) lbl.textContent = st.name;
        var sel = document.getElementById('cmms-style-select');
        if (sel) sel.value = st.id;
        document.querySelectorAll('.style-swatch').forEach(function(sw) {
          sw.classList.toggle('active', sw.getAttribute('data-style') === st.id);
        });
        if (persist) {
          try { localStorage.setItem(STYLE_KEY, st.id); } catch (e) {}
          toast('Style: ' + st.name);
        }
      }

      function initStyleSwitcher() {
        var swWrap = document.getElementById('style-swatches');
        var sel = document.getElementById('cmms-style-select');
        if (swWrap) {
          swWrap.innerHTML = STYLES.map(function(st) {
            return '<button type="button" class="style-swatch' + (st.id === activeStyleId ? ' active' : '') + '" data-style="' + st.id + '" title="' + escHtml(st.name + ' — ' + st.description) + '" style="background:' + st.bg + ';box-shadow:inset 0 0 0 1px ' + st.border + ';"><span class="style-swatch-dot" style="background:' + st.accent + ';"></span></button>';
          }).join('');
          swWrap.querySelectorAll('.style-swatch').forEach(function(btn) {
            btn.addEventListener('click', function() { applyStyle(btn.getAttribute('data-style'), true); });
          });
        }
        if (sel) {
          sel.innerHTML = STYLES.map(function(st) {
            return '<option value="' + st.id + '"' + (st.id === activeStyleId ? ' selected' : '') + '>' + escHtml(st.name) + ' (' + (st.mode === 'dark' ? 'Dark' : 'Light') + ')</option>';
          }).join('');
          sel.addEventListener('change', function() { applyStyle(sel.value, true); });
        }
        applyStyle(activeStyleId, false);
      }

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

      // Robust CSV / TSV / semicolon parser supporting quoted commas & UTF-8 BOM
      function parseCsv(text) {
        var clean = String(text || '').replace(/^\\uFEFF/, '').replace(/\\r\\n/g, '\\n').replace(/\\r/g, '\\n');
        var lines = clean.split('\\n').filter(function(l) { return l.trim().length > 0; });
        if (lines.length < 2) return [];
        var sample = lines[0];
        var delim = (sample.match(/\\t/g) || []).length > (sample.match(/,/g) || []).length ? '\\t' : ((sample.match(/;/g) || []).length > (sample.match(/,/g) || []).length ? ';' : ',');
        function splitRow(line) {
          var cols = [], cur = '', inQ = false;
          for (var i = 0; i < line.length; i++) {
            var ch = line[i];
            if (ch === '"') { if (inQ && line[i + 1] === '"') { cur += '"'; i++; } else inQ = !inQ; }
            else if (ch === delim && !inQ) { cols.push(cur.trim()); cur = ''; }
            else cur += ch;
          }
          cols.push(cur.trim());
          return cols;
        }
        var headers = splitRow(lines[0]).map(function(h, idx) { return h.trim() || ('Column_' + (idx + 1)); });
        return lines.slice(1).map(function(ln) {
          var vals = splitRow(ln), obj = {};
          headers.forEach(function(h, idx) { obj[h] = vals[idx] != null ? vals[idx] : ''; });
          return obj;
        });
      }

      // Offline Excel (.xlsx) ZIP + XML parser using native DecompressionStream (zero external CDNs)
      async function inflateRawBytes(bytes) {
        if (typeof DecompressionStream === 'undefined') throw new Error('Browser does not support DecompressionStream');
        var ds = new DecompressionStream('deflate-raw');
        var writer = ds.writable.getWriter();
        writer.write(bytes);
        writer.close();
        var reader = ds.readable.getReader();
        var chunks = [], total = 0;
        while (true) {
          var res = await reader.read();
          if (res.done) break;
          chunks.push(res.value);
          total += res.value.length;
        }
        var out = new Uint8Array(total), offset = 0;
        chunks.forEach(function(c) { out.set(c, offset); offset += c.length; });
        return out;
      }

      async function unzipXlsxEntries(buffer) {
        var view = new DataView(buffer);
        var u8 = new Uint8Array(buffer);
        var eocd = -1;
        for (var i = u8.length - 22; i >= Math.max(0, u8.length - 65557); i--) {
          if (view.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
        }
        if (eocd < 0) throw new Error('Invalid .xlsx archive (ZIP directory missing)');
        var cdOffset = view.getUint32(eocd + 16, true);
        var cdCount = view.getUint16(eocd + 10, true);
        var dec = new TextDecoder('utf-8');
        var entries = {};
        var pos = cdOffset;
        for (var n = 0; n < cdCount; n++) {
          if (view.getUint32(pos, true) !== 0x02014b50) break;
          var method = view.getUint16(pos + 10, true);
          var compSize = view.getUint32(pos + 20, true);
          var nameLen = view.getUint16(pos + 28, true);
          var extraLen = view.getUint16(pos + 30, true);
          var commentLen = view.getUint16(pos + 32, true);
          var localOffset = view.getUint32(pos + 42, true);
          var name = dec.decode(u8.subarray(pos + 46, pos + 46 + nameLen));
          pos += 46 + nameLen + extraLen + commentLen;
          if (!name.startsWith('xl/')) continue;
          var lNameLen = view.getUint16(localOffset + 26, true);
          var lExtraLen = view.getUint16(localOffset + 28, true);
          var dataStart = localOffset + 30 + lNameLen + lExtraLen;
          var raw = u8.subarray(dataStart, dataStart + compSize);
          var contentBytes = method === 8 ? await inflateRawBytes(raw) : (method === 0 ? raw : null);
          if (contentBytes) entries[name] = dec.decode(contentBytes);
        }
        return entries;
      }

      function colRefToIndex(ref) {
        var letters = String(ref || '').replace(/[0-9]/g, '').toUpperCase();
        var col = 0;
        for (var i = 0; i < letters.length; i++) col = col * 26 + (letters.charCodeAt(i) - 64);
        return Math.max(0, col - 1);
      }

      async function parseXlsxWorkbook(buffer) {
        var entries = await unzipXlsxEntries(buffer);
        var dom = new DOMParser();
        var shared = [];
        if (entries['xl/sharedStrings.xml']) {
          var ssDoc = dom.parseFromString(entries['xl/sharedStrings.xml'], 'application/xml');
          Array.prototype.forEach.call(ssDoc.getElementsByTagName('si'), function(si) {
            var ts = si.getElementsByTagName('t'), txt = '';
            for (var i = 0; i < ts.length; i++) txt += ts[i].textContent || '';
            shared.push(txt);
          });
        }
        var sheetPaths = {};
        if (entries['xl/_rels/workbook.xml.rels']) {
          var rDoc = dom.parseFromString(entries['xl/_rels/workbook.xml.rels'], 'application/xml');
          Array.prototype.forEach.call(rDoc.getElementsByTagName('Relationship'), function(rel) {
            var id = rel.getAttribute('Id'), tgt = (rel.getAttribute('Target') || '').replace(/^\\//, '');
            if (id && tgt) sheetPaths[id] = tgt.startsWith('xl/') ? tgt : 'xl/' + tgt;
          });
        }
        var sheets = [];
        if (entries['xl/workbook.xml']) {
          var wbDoc = dom.parseFromString(entries['xl/workbook.xml'], 'application/xml');
          Array.prototype.forEach.call(wbDoc.getElementsByTagName('sheet'), function(sh, idx) {
            var nm = sh.getAttribute('name') || ('Sheet ' + (idx + 1));
            var rid = sh.getAttribute('r:id') || sh.getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships', 'id');
            var path = (rid && sheetPaths[rid]) || ('xl/worksheets/sheet' + (idx + 1) + '.xml');
            if (entries[path]) sheets.push({ name: nm, path: path });
          });
        }
        if (!sheets.length) {
          Object.keys(entries).filter(function(k) { return /^xl\\/worksheets\\/sheet\\d+\\.xml$/i.test(k); }).sort().forEach(function(k, idx) {
            sheets.push({ name: 'Sheet ' + (idx + 1), path: k });
          });
        }
        if (!sheets.length) throw new Error('No worksheets found inside .xlsx file');
        var result = {};
        sheets.forEach(function(sh) {
          var doc = dom.parseFromString(entries[sh.path], 'application/xml');
          var matrix = [];
          Array.prototype.forEach.call(doc.getElementsByTagName('row'), function(rowEl) {
            var rowArr = [];
            Array.prototype.forEach.call(rowEl.getElementsByTagName('c'), function(cell) {
              var cIdx = colRefToIndex(cell.getAttribute('r'));
              var cType = cell.getAttribute('t') || '';
              var val = '';
              if (cType === 'inlineStr') {
                var isT = cell.getElementsByTagName('t')[0];
                val = isT ? (isT.textContent || '') : '';
              } else {
                var vEl = cell.getElementsByTagName('v')[0];
                if (vEl) {
                  var rawVal = vEl.textContent || '';
                  val = cType === 's' ? (shared[Number(rawVal)] != null ? shared[Number(rawVal)] : '') : (cType === 'b' ? (rawVal === '1' ? 'TRUE' : 'FALSE') : rawVal);
                }
              }
              while (rowArr.length <= cIdx) rowArr.push('');
              rowArr[cIdx] = String(val).trim();
            });
            if (rowArr.some(function(x) { return x !== ''; })) matrix.push(rowArr);
          });
          if (matrix.length >= 2) {
            var hdrs = matrix[0].map(function(h, idx) { return h || ('Column_' + (idx + 1)); });
            result[sh.name] = matrix.slice(1).map(function(r) {
              var obj = {};
              hdrs.forEach(function(h, idx) { obj[h] = r[idx] != null ? r[idx] : ''; });
              return obj;
            });
          } else {
            result[sh.name] = [];
          }
        });
        return { sheetNames: sheets.map(function(s) { return s.name; }), sheets: result };
      }

      function parseSpreadsheetXml(text) {
        var dom = new DOMParser();
        var doc = dom.parseFromString(text, 'application/xml');
        var rows = doc.getElementsByTagName('Row');
        if (!rows || rows.length < 2) return [];
        var matrix = [];
        for (var i = 0; i < rows.length; i++) {
          var cells = rows[i].getElementsByTagName('Cell'), r = [], cursor = 0;
          for (var c = 0; c < cells.length; c++) {
            var idxAttr = cells[c].getAttribute('ss:Index');
            if (idxAttr) cursor = Math.max(cursor, Number(idxAttr) - 1);
            while (r.length < cursor) r.push('');
            var dEl = cells[c].getElementsByTagName('Data')[0];
            r[cursor] = dEl ? (dEl.textContent || '').trim() : '';
            cursor++;
          }
          if (r.some(Boolean)) matrix.push(r);
        }
        if (matrix.length < 2) return [];
        var hdrs = matrix[0].map(function(h, idx) { return h || ('Column_' + (idx + 1)); });
        return matrix.slice(1).map(function(r) {
          var obj = {};
          hdrs.forEach(function(h, idx) { obj[h] = r[idx] != null ? r[idx] : ''; });
          return obj;
        });
      }

      var FIELD_SPECS = {
        assets: [
          { key: 'id', label: 'Asset ID / Tag', required: true, aliases: ['id','assetid','asset_id','tag','assettag','equipmentid','code'] },
          { key: 'name', label: 'Asset Name', required: true, aliases: ['name','assetname','equipment','equipmentname','description','title'] },
          { key: 'siteId', label: 'Site ID / Location Code', required: false, aliases: ['siteid','site_id','site','sitecode','plant','facility','locationcode'] },
          { key: 'location', label: 'Area / Zone', required: false, aliases: ['location','area','zone','bay','floor','room','sublocation'] },
          { key: 'manufacturer', label: 'Manufacturer / OEM', required: false, aliases: ['manufacturer','oem','make','brand','vendor','model'] },
          { key: 'criticality', label: 'Criticality', required: false, aliases: ['criticality','priority','tier','class'] },
          { key: 'status', label: 'Status', required: false, aliases: ['status','state','condition'] },
          { key: 'health', label: 'Health % (0-100)', required: false, type: 'num', aliases: ['health','healthpct','healthscore','score','conditionscore'] },
          { key: 'uptime', label: 'Uptime % (0-100)', required: false, type: 'num', aliases: ['uptime','availability','uptimepct'] },
          { key: 'meterLabel', label: 'Meter Label', required: false, aliases: ['meterlabel','metername','meter'] },
          { key: 'meterValue', label: 'Meter Reading', required: false, type: 'num', aliases: ['metervalue','reading','hours','odometer','runtime'] },
          { key: 'meterUnit', label: 'Meter Unit', required: false, aliases: ['meterunit','unit','uom'] }
        ],
        parts: [
          { key: 'code', label: 'SKU / Part Code', required: true, aliases: ['code','sku','partcode','partno','partnumber','part_id','itemcode','id'] },
          { key: 'name', label: 'Part Name', required: true, aliases: ['name','partname','item','itemname','description','title'] },
          { key: 'siteId', label: 'Site ID', required: false, aliases: ['siteid','site_id','site','sitecode','warehouse','plant'] },
          { key: 'bin', label: 'Storage Bin', required: false, aliases: ['bin','rack','shelf','aisle','slot','location'] },
          { key: 'qty', label: 'Stock Qty', required: true, type: 'num', aliases: ['qty','quantity','stock','onhand','qtyonhand','count','balance'] },
          { key: 'reorderAt', label: 'Reorder Threshold', required: false, type: 'num', aliases: ['reorderat','reorder','min','minstock','minqty','safety','reorderpoint'] },
          { key: 'unitCost', label: 'Unit Cost ($)', required: true, type: 'num', aliases: ['unitcost','cost','price','unitprice','rate','value'] }
        ],
        sites: [
          { key: 'id', label: 'Site ID', required: true, aliases: ['id','siteid','site_id','code','sitecode'] },
          { key: 'code', label: 'Site Code', required: false, aliases: ['code','sitecode','id'] },
          { key: 'name', label: 'Site Name', required: true, aliases: ['name','sitename','facility','plant','location'] },
          { key: 'region', label: 'Region', required: false, aliases: ['region','zone','area','territory'] },
          { key: 'city', label: 'City', required: true, aliases: ['city','town','location'] },
          { key: 'manager', label: 'Site Manager', required: false, aliases: ['manager','lead','owner','supervisor'] },
          { key: 'laborRate', label: 'Labor Rate ($/hr)', required: false, type: 'num', aliases: ['laborrate','rate','hourlyrate','costperhour'] }
        ],
        workOrders: [
          { key: 'id', label: 'WO #', required: true, aliases: ['id','woid','wo','workorder','number','ticket'] },
          { key: 'title', label: 'Work Order Title', required: true, aliases: ['title','summary','subject','name','description'] },
          { key: 'siteId', label: 'Site ID', required: false, aliases: ['siteid','site','plant'] },
          { key: 'assetId', label: 'Asset ID', required: false, aliases: ['assetid','asset','equipment'] },
          { key: 'type', label: 'Type', required: false, aliases: ['type','category','wotype'] },
          { key: 'priority', label: 'Priority', required: false, aliases: ['priority','severity','urgency'] },
          { key: 'status', label: 'Status', required: false, aliases: ['status','stage','state'] },
          { key: 'assignee', label: 'Technician', required: false, aliases: ['assignee','tech','technician','owner'] },
          { key: 'dueDate', label: 'Due Date (YYYY-MM-DD)', required: false, aliases: ['duedate','due','targetdate','date'] },
          { key: 'estHours', label: 'Est Hours', required: false, type: 'num', aliases: ['esthours','estimated','hours'] }
        ],
        pmSchedules: [
          { key: 'id', label: 'PM #', required: true, aliases: ['id','pmid','scheduleid','code'] },
          { key: 'name', label: 'Schedule Name', required: true, aliases: ['name','title','pmname','task'] },
          { key: 'siteId', label: 'Site ID', required: false, aliases: ['siteid','site','plant'] },
          { key: 'assetId', label: 'Asset ID', required: false, aliases: ['assetid','asset','equipment'] },
          { key: 'frequency', label: 'Frequency', required: false, aliases: ['frequency','cadence','interval'] },
          { key: 'assignee', label: 'Technician', required: false, aliases: ['assignee','tech','technician'] },
          { key: 'nextDue', label: 'Next Due (YYYY-MM-DD)', required: false, aliases: ['nextdue','due','duedate','date'] },
          { key: 'estHours', label: 'Est Hours', required: false, type: 'num', aliases: ['esthours','hours','duration'] },
          { key: 'meterTrigger', label: 'Meter Trigger', required: false, type: 'num', aliases: ['metertrigger','trigger','threshold'] }
        ]
      };

      function normalizeKey(s) {
        return String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, '');
      }
      function autoMapColumns(sourceHeaders, target) {
        var specs = FIELD_SPECS[target] || [];
        var map = {};
        var normMap = {};
        sourceHeaders.forEach(function(h) { normMap[normalizeKey(h)] = h; });
        specs.forEach(function(sp) {
          var found = normMap[normalizeKey(sp.key)];
          if (!found) {
            for (var i = 0; i < sp.aliases.length; i++) {
              if (normMap[normalizeKey(sp.aliases[i])]) { found = normMap[normalizeKey(sp.aliases[i])]; break; }
            }
          }
          if (!found) {
            for (var j = 0; j < sourceHeaders.length; j++) {
              var nh = normalizeKey(sourceHeaders[j]);
              if (nh.indexOf(normalizeKey(sp.key)) >= 0) { found = sourceHeaders[j]; break; }
            }
          }
          map[sp.key] = found || '';
        });
        return map;
      }

      function wireDropzone(el, onFile) {
        if (!el) return;
        ['dragenter','dragover'].forEach(function(ev) {
          el.addEventListener(ev, function(e) { e.preventDefault(); e.stopPropagation(); el.classList.add('drag-over'); });
        });
        ['dragleave','drop'].forEach(function(ev) {
          el.addEventListener(ev, function(e) { e.preventDefault(); e.stopPropagation(); el.classList.remove('drag-over'); });
        });
        el.addEventListener('drop', function(e) {
          var f = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0];
          if (f) onFile(f);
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
        var bodyHtml = '';
        if (assetViewMode === 'cards') {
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
          bodyHtml = '<section class="grid-cards">' + (cards || '<div class="card muted">No assets in this site yet. Drop a CSV or Excel sheet above to import.</div>') + '</section>';
        } else {
          var tRows = list.slice(0, 120).map(function(a) {
            var openCnt = state.workOrders.filter(function(w) { return w.assetId === a.id && w.status !== 'Completed'; }).length;
            var color = a.health < 65 ? 'var(--danger)' : a.health < 85 ? 'var(--warn)' : 'var(--ok)';
            return '<tr class="clickable" data-open-asset="' + escHtml(a.id) + '">' +
              '<td class="mono">' + escHtml(a.id) + '</td>' +
              '<td><strong>' + escHtml(a.name) + '</strong><div class="muted">' + escHtml(a.manufacturer) + ' · ' + escHtml(a.location) + '</div></td>' +
              '<td class="mono">' + escHtml(a.siteId) + '</td>' +
              '<td>' + escHtml(a.criticality) + '</td>' +
              '<td class="mono">' + Number(a.meterValue).toLocaleString() + ' ' + escHtml(a.meterUnit) + '</td>' +
              '<td><div class="mono" style="color:' + color + ';font-weight:700;">' + a.health + '%</div></td>' +
              '<td class="badge ' + statusCls(a.status) + '">' + escHtml(a.status) + '</td>' +
              '<td class="mono">' + openCnt + '</td>' +
              '<td><div class="toolbar"><button type="button" class="btn btn-sm" data-open-asset-btn="' + escHtml(a.id) + '">QR / Edit / Meter</button><button type="button" class="btn btn-danger btn-sm report-bd" data-asset="' + escHtml(a.id) + '">Breakdown</button></div></td></tr>';
          }).join('');
          bodyHtml = '<section class="card"><div class="table-wrap"><table><thead><tr><th>Asset Tag</th><th>Equipment Name</th><th>Site</th><th>Criticality</th><th>Meter</th><th>Health</th><th>Status</th><th>Open WOs</th><th>Actions</th></tr></thead><tbody>' + (tRows || '<tr><td colspan="9" class="muted">No assets in this site yet. Drop a CSV or Excel sheet above to import.</td></tr>') + '</tbody></table></div></section>';
        }
        root.innerHTML =
          '<div class="section-head"><div><h2 class="section-title">Asset Registry &amp; QR Tracking (' + list.length + ')</h2><div class="muted">' + (list.length > 120 ? 'Showing first 120 assets — filter by site selector to inspect any location.' : 'Click any asset for QR tag, live meter log & full record editing.') + '</div></div>' +
          '<div class="toolbar">' +
            '<div class="seg"><button type="button" id="amode-table" class="' + (assetViewMode === 'table' ? 'active' : '') + '">Table</button><button type="button" id="amode-cards" class="' + (assetViewMode === 'cards' ? 'active' : '') + '">Cards</button></div>' +
            '<button type="button" class="btn btn-sm" id="imp-assets">Batch Import Wizard</button><button type="button" class="btn btn-sm" id="exp-assets">Export CSV</button><button type="button" class="btn btn-primary btn-sm" id="add-asset-btn">+ Add Asset</button></div></div>' +
          '<div class="dropzone-strip" id="assets-dropzone" role="button" tabindex="0">' +
            '<div><div class="dropzone-title">Drag &amp; drop CSV or Excel (.xlsx / .xls / .tsv) asset sheet here</div><div class="dropzone-sub">Auto-maps columns, validates every row live, lets you fix errors inline &amp; batch imports into Asset Registry.</div></div>' +
            '<div class="toolbar"><button type="button" class="btn btn-sm" id="assets-dz-demo">Try Demo Batch</button><button type="button" class="btn btn-primary btn-sm" id="assets-dz-open">Select File / Wizard</button></div>' +
          '</div>' +
          bodyHtml;
        document.getElementById('amode-table').addEventListener('click', function() { assetViewMode = 'table'; renderAssets(root); });
        document.getElementById('amode-cards').addEventListener('click', function() { assetViewMode = 'cards'; renderAssets(root); });
        document.getElementById('imp-assets').addEventListener('click', function() { openImportModal('assets'); });
        document.getElementById('assets-dz-open').addEventListener('click', function(e) { e.stopPropagation(); openImportModal('assets'); });
        document.getElementById('assets-dz-demo').addEventListener('click', function(e) { e.stopPropagation(); openImportModal('assets', null, true); });
        var adz = document.getElementById('assets-dropzone');
        wireDropzone(adz, function(f) { openImportModal('assets', f); });
        adz.addEventListener('click', function() { openImportModal('assets'); });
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
          '<section class="card" style="display:flex;flex-direction:column;gap:12px;">' +
            '<div class="section-head" style="margin-bottom:0;"><div><h2 class="section-title">Spare Parts &amp; MRO Inventory</h2><div class="muted">Valuation: <strong>$' + totalVal.toLocaleString() + '</strong> across ' + list.length + ' SKUs</div></div>' +
            '<div class="toolbar"><button type="button" class="btn btn-sm" id="imp-parts">Batch Import Wizard</button><button type="button" class="btn btn-sm" id="exp-parts">Export CSV</button><button type="button" class="btn btn-primary btn-sm" id="add-part-btn">+ Add Part</button></div></div>' +
            '<div class="dropzone-strip" id="parts-dropzone" role="button" tabindex="0">' +
              '<div><div class="dropzone-title">Drag &amp; drop CSV or Excel (.xlsx / .xls / .tsv) inventory sheet here</div><div class="dropzone-sub">Validates SKUs, stock quantities, negative costs &amp; reorder thresholds live before batch commit.</div></div>' +
              '<div class="toolbar"><button type="button" class="btn btn-sm" id="parts-dz-demo">Try Demo Batch</button><button type="button" class="btn btn-primary btn-sm" id="parts-dz-open">Select File / Wizard</button></div>' +
            '</div>' +
            '<div class="table-wrap"><table><thead><tr><th>SKU</th><th>Part Name</th><th>Qty</th><th>Reorder</th><th>Unit</th><th>Value</th><th>Status</th><th>Actions</th></tr></thead><tbody>' + (rows || '<tr><td colspan="8" class="muted">No spare parts at this site.</td></tr>') + '</tbody></table></div>' +
          '</section>';
        document.getElementById('imp-parts').addEventListener('click', function() { openImportModal('parts'); });
        document.getElementById('parts-dz-open').addEventListener('click', function(e) { e.stopPropagation(); openImportModal('parts'); });
        document.getElementById('parts-dz-demo').addEventListener('click', function(e) { e.stopPropagation(); openImportModal('parts', null, true); });
        var pdz = document.getElementById('parts-dropzone');
        wireDropzone(pdz, function(f) { openImportModal('parts', f); });
        pdz.addEventListener('click', function() { openImportModal('parts'); });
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

      function openImportModal(defaultTarget, initialFile, loadDemoErrors) {
        var target = defaultTarget || 'assets';
        var step = 1;
        var mode = 'merge';
        var fileLabel = '';
        var workbook = null;
        var selectedSheet = '';
        var rawText = '';
        var sourceRows = [];
        var sourceHeaders = [];
        var colMap = {};
        var mappedRows = [];
        var statusFilter = 'all';
        var skipErrors = true;
        var parseError = '';

        var templates = {
          assets: 'id,siteId,name,location,manufacturer,criticality,status,health,uptime,meterLabel,meterValue,meterUnit\\nAST-BATCH-01,SITE-001,Chiller Compressor Unit A,Roof North,Carrier,Critical,Operational,96,99.4,Run Hours,1420,hrs\\nAST-BATCH-02,SITE-002,Air Handler Unit B2,Mech Room 2,Trane,High,Degraded,81,97.2,Run Hours,3840,hrs',
          parts: 'code,siteId,name,bin,qty,reorderAt,unitCost\\nSKU-B-101,SITE-001,High-Pressure Seal Kit,A-04,24,6,38.50\\nSKU-B-102,SITE-001,HEPA Pleated Filter 24x24,B-12,5,10,64.00',
          sites: 'id,code,name,region,city,manager,laborRate\\nSITE-101,SITE-101,Nagpur Hub #101,Central,Nagpur,A. Sharma,70',
          workOrders: 'id,siteId,title,assetId,type,priority,status,assignee,dueDate,estHours\\nWO-B-01,SITE-001,Quarterly Calibration,AST-BATCH-01,Preventive,High,Open,A. Sharma,' + todayOffset(3) + ',2',
          pmSchedules: 'id,siteId,name,assetId,frequency,assignee,nextDue,estHours,meterTrigger\\nPM-B-01,SITE-001,Monthly Pump Check,AST-BATCH-01,Monthly,R. Patel,' + todayOffset(5) + ',1.5,2000'
        };
        var demoErrorBatches = {
          assets: 'Asset Tag,Equipment Name,Plant,Zone,OEM,Criticality,Status,Health %,Run Hours\\nAST-NEW-101,Rotary Screw Compressor #7,SITE-001,Utility Bay,Atlas Copco,Critical,Operational,94,1850\\nAST-NEW-102,,SITE-001,Line 3,Siemens,High,Operational,88,920\\nAST-NEW-103,Overheated Coolant Pump,SITE-999,Pump Room,Grundfos,Critical,Degraded,145,4210\\n' + (SEED.assets[0] ? SEED.assets[0].id : 'AST-001') + ',Updated Existing Primary Unit,SITE-001,Hall A,OEM,Critical,Operational,91,3100\\nAST-NEW-101,Duplicate Tag Sample,SITE-001,Bay 9,ABB,Low,Operational,85,100',
          parts: 'SKU,Part Name,Site,Bin,Stock Qty,Min Stock,Unit Cost\\nSKU-NEW-201,Precision Bearing 6205-2RS,SITE-001,A-08,32,10,24.50\\nSKU-NEW-202,Missing Qty Motor Relay,SITE-001,B-03,-5,8,45.00\\nSKU-NEW-203,,SITE-999,C-01,12,4,-15\\n' + (SEED.parts[0] ? SEED.parts[0].code : 'PRT-001') + ',Restocked Core Filter Kit,SITE-001,A-01,40,10,52.00\\nSKU-NEW-201,Duplicate SKU Entry,SITE-001,A-09,8,4,19.00'
        };

        var modalEl = document.getElementById('modal-body');
        if (modalEl) modalEl.classList.add('modal-wide');

        function existingKeySet() {
          var keyField = target === 'parts' ? 'code' : 'id';
          var map = {};
          state[target].forEach(function(item) { map[String(item[keyField] || '').toUpperCase()] = item; });
          return map;
        }
        function siteSet() {
          var map = {};
          state.sites.forEach(function(s) { map[String(s.id || '').toUpperCase()] = s; });
          return map;
        }
        function buildMappedRows() {
          var specs = FIELD_SPECS[target] || [];
          mappedRows = sourceRows.map(function(src) {
            var obj = {};
            specs.forEach(function(sp) {
              var col = colMap[sp.key];
              obj[sp.key] = (col && src[col] != null) ? String(src[col]).trim() : '';
            });
            return obj;
          });
        }
        function validateRows() {
          var keyField = target === 'parts' ? 'code' : 'id';
          var existing = existingKeySet();
          var sites = siteSet();
          var seen = {};
          var counts = { total: mappedRows.length, valid: 0, update: 0, warn: 0, error: 0 };
          var results = mappedRows.map(function(row, idx) {
            var errors = [], warnings = [];
            var keyVal = String(row[keyField] || '').trim();
            var upperKey = keyVal.toUpperCase();
            if (!keyVal) errors.push((target === 'parts' ? 'SKU' : 'ID') + ' is required');
            else if (seen[upperKey]) errors.push('Duplicate ' + keyField.toUpperCase() + ' in batch (row ' + seen[upperKey] + ')');
            else seen[upperKey] = idx + 1;

            var nameKey = target === 'workOrders' ? 'title' : 'name';
            if (!String(row[nameKey] || '').trim()) errors.push((nameKey === 'title' ? 'Title' : 'Name') + ' is required');

            if (target !== 'sites') {
              var sVal = String(row.siteId || '').trim();
              if (!sVal) warnings.push('Missing site — will assign active site');
              else if (!sites[sVal.toUpperCase()]) warnings.push('Site ' + sVal + ' not found — will default');
            }
            if (target === 'assets') {
              if (row.health !== '') {
                var h = Number(row.health);
                if (isNaN(h) || h < 0 || h > 100) errors.push('Health must be 0–100');
              }
              if (row.uptime !== '') {
                var u = Number(row.uptime);
                if (isNaN(u) || u < 0 || u > 100) errors.push('Uptime must be 0–100');
              }
              if (row.meterValue !== '' && (isNaN(Number(row.meterValue)) || Number(row.meterValue) < 0)) errors.push('Meter must be ≥ 0');
            }
            if (target === 'parts') {
              var q = Number(row.qty);
              if (row.qty === '' || isNaN(q) || q < 0) errors.push('Qty must be a number ≥ 0');
              var uc = Number(row.unitCost);
              if (row.unitCost === '' || isNaN(uc) || uc < 0) errors.push('Unit cost must be ≥ 0');
              if (row.reorderAt !== '' && (isNaN(Number(row.reorderAt)) || Number(row.reorderAt) < 0)) errors.push('Reorder must be ≥ 0');
            }
            if (target === 'sites' && !String(row.city || '').trim()) errors.push('City is required');

            var isUpdate = mode === 'merge' && !!upperKey && !!existing[upperKey];
            var status = errors.length ? 'error' : (warnings.length ? 'warn' : (isUpdate ? 'update' : 'valid'));
            counts[status]++;
            return { idx: idx, row: row, status: status, isUpdate: isUpdate, errors: errors, warnings: warnings };
          });
          return { results: results, counts: counts };
        }
        function loadRowsIntoWizard(rows, label) {
          parseError = '';
          sourceRows = rows.filter(function(r) { return r && Object.keys(r).some(function(k) { return String(r[k] || '').trim() !== ''; }); });
          sourceHeaders = sourceRows.length ? Object.keys(sourceRows[0]) : [];
          colMap = autoMapColumns(sourceHeaders, target);
          if (label) fileLabel = label;
          if (!sourceRows.length) parseError = 'No data rows detected. Check headers, delimiter, or Excel sheet.';
        }
        function parseTextInput(txt, label) {
          rawText = String(txt || '');
          var t = rawText.trim();
          if (!t) { sourceRows = []; sourceHeaders = []; parseError = ''; return; }
          try {
            if (t.startsWith('[') || t.startsWith('{')) {
              var j = JSON.parse(t);
              var arr = Array.isArray(j) ? j : (Array.isArray(j[target]) ? j[target] : [j]);
              loadRowsIntoWizard(arr, label || 'Pasted JSON');
            } else if (t.startsWith('<?xml') && t.indexOf('Workbook') >= 0) {
              loadRowsIntoWizard(parseSpreadsheetXml(t), label || 'Excel XML (.xls)');
            } else {
              loadRowsIntoWizard(parseCsv(t), label || 'CSV / TSV Text');
            }
          } catch (err) {
            sourceRows = []; sourceHeaders = []; parseError = 'Parse failed: ' + (err && err.message ? err.message : 'Invalid format');
          }
        }
        async function ingestFile(f) {
          if (!f) return;
          var name = f.name || 'upload';
          var lower = name.toLowerCase();
          try {
            if (lower.endsWith('.xlsx')) {
              var buf = await f.arrayBuffer();
              workbook = await parseXlsxWorkbook(buf);
              selectedSheet = workbook.sheetNames[0];
              loadRowsIntoWizard(workbook.sheets[selectedSheet] || [], name + ' (' + selectedSheet + ')');
              rawText = '';
            } else {
              workbook = null; selectedSheet = '';
              var txt = await f.text();
              parseTextInput(txt, name);
            }
            if (sourceRows.length) step = 2;
            renderWizard();
          } catch (err) {
            parseError = 'Could not read ' + name + ': ' + (err && err.message ? err.message : 'Unsupported file');
            renderWizard();
          }
        }
        function previewColsForTarget() {
          if (target === 'assets') return [
            { key: 'id', label: 'Asset Tag*' },
            { key: 'name', label: 'Name*' },
            { key: 'siteId', label: 'Site' },
            { key: 'location', label: 'Area' },
            { key: 'status', label: 'Status' },
            { key: 'health', label: 'Health %', type: 'number' }
          ];
          if (target === 'parts') return [
            { key: 'code', label: 'SKU*' },
            { key: 'name', label: 'Part Name*' },
            { key: 'siteId', label: 'Site' },
            { key: 'bin', label: 'Bin' },
            { key: 'qty', label: 'Qty*', type: 'number' },
            { key: 'unitCost', label: 'Unit Cost*', type: 'number' }
          ];
          if (target === 'sites') return [
            { key: 'id', label: 'Site ID*' },
            { key: 'name', label: 'Site Name*' },
            { key: 'city', label: 'City*' },
            { key: 'region', label: 'Region' },
            { key: 'laborRate', label: 'Rate', type: 'number' }
          ];
          if (target === 'workOrders') return [
            { key: 'id', label: 'WO #*' },
            { key: 'title', label: 'Title*' },
            { key: 'siteId', label: 'Site' },
            { key: 'priority', label: 'Priority' },
            { key: 'status', label: 'Status' }
          ];
          return [
            { key: 'id', label: 'PM #*' },
            { key: 'name', label: 'Name*' },
            { key: 'siteId', label: 'Site' },
            { key: 'frequency', label: 'Cadence' },
            { key: 'nextDue', label: 'Next Due' }
          ];
        }

        function renderWizard() {
          var stepHtml = '<div class="wiz-steps">' +
            '<div class="wiz-step ' + (step === 1 ? 'active' : 'done') + '"><span class="wiz-num">' + (step > 1 ? '✓' : '1') + '</span>Upload CSV / Excel</div>' +
            '<div class="wiz-step ' + (step === 2 ? 'active' : (step > 2 ? 'done' : '')) + '"><span class="wiz-num">' + (step > 2 ? '✓' : '2') + '</span>Map Columns</div>' +
            '<div class="wiz-step ' + (step === 3 ? 'active' : '') + '"><span class="wiz-num">3</span>Live Row Validation &amp; Import</div>' +
          '</div>';

          var body = '';
          if (step === 1) {
            var sheetHtml = workbook && workbook.sheetNames.length > 1
              ? '<label class="field full">Excel Worksheet Detected (' + workbook.sheetNames.length + ' sheets)<select id="wiz-sheet">' + workbook.sheetNames.map(function(sn) { return '<option value="' + escHtml(sn) + '"' + (sn === selectedSheet ? ' selected' : '') + '>' + escHtml(sn) + ' (' + ((workbook.sheets[sn] || []).length) + ' rows)</option>'; }).join('') + '</select></label>'
              : '';
            body =
              '<div class="form-grid">' +
                '<label class="field">Target CMMS Table<select id="imp-target">' +
                  '<option value="assets"' + (target === 'assets' ? ' selected' : '') + '>Assets &amp; Equipment</option>' +
                  '<option value="parts"' + (target === 'parts' ? ' selected' : '') + '>Spare Parts / Inventory</option>' +
                  '<option value="sites"' + (target === 'sites' ? ' selected' : '') + '>Sites (Locations)</option>' +
                  '<option value="workOrders"' + (target === 'workOrders' ? ' selected' : '') + '>Work Orders</option>' +
                  '<option value="pmSchedules"' + (target === 'pmSchedules' ? ' selected' : '') + '>PM Schedules</option>' +
                '</select></label>' +
                '<label class="field">Batch Import Mode<select id="imp-mode">' +
                  '<option value="merge"' + (mode === 'merge' ? ' selected' : '') + '>Merge &amp; Update Existing (by ID/SKU)</option>' +
                  '<option value="append"' + (mode === 'append' ? ' selected' : '') + '>Append All Valid Rows</option>' +
                  '<option value="replace"' + (mode === 'replace' ? ' selected' : '') + '>Replace Selected Site Data</option>' +
                '</select></label>' +
                sheetHtml +
              '</div>' +
              '<div class="wiz-dropzone" id="wiz-dropzone" tabindex="0">' +
                '<div style="font-size:14px;font-weight:800;">Drag &amp; drop CSV, Excel (.xlsx / .xls), TSV, or JSON here</div>' +
                '<div class="muted">Offline binary .xlsx workbook parsing · Multi-sheet support · Zero external upload</div>' +
                '<input id="imp-file" type="file" accept=".csv,.xlsx,.xls,.tsv,.json,text/csv,application/json,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" style="max-width:290px;margin-top:4px;" />' +
                (fileLabel ? '<div class="v-pill v-update" style="margin-top:4px;">Loaded: ' + escHtml(fileLabel) + ' · ' + sourceRows.length + ' row(s)</div>' : '') +
              '</div>' +
              '<label class="field full">Or Paste CSV / TSV / JSON Rows Directly<textarea id="imp-text" rows="4" placeholder="Paste spreadsheet rows copied from Excel, Google Sheets, or CSV...">' + escHtml(rawText) + '</textarea></label>' +
              (parseError ? '<div class="alert-line">' + escHtml(parseError) + '</div>' : '') +
              '<div class="toolbar" style="justify-content:space-between;">' +
                '<div class="toolbar">' +
                  '<button type="button" class="btn btn-sm" id="imp-sample">Download Excel CSV Template</button>' +
                  '<button type="button" class="btn btn-sm" id="wiz-load-demo">Load Demo Batch (w/ Errors)</button>' +
                '</div>' +
                '<div class="toolbar">' +
                  '<button type="button" class="btn" id="imp-cancel">Cancel</button>' +
                  '<button type="button" class="btn btn-primary" id="wiz-next-2">Next: Map Columns →</button>' +
                '</div>' +
              '</div>';
          } else if (step === 2) {
            var specs = FIELD_SPECS[target] || [];
            var mapCards = specs.map(function(sp) {
              var chosen = colMap[sp.key] || '';
              var sampleVal = (chosen && sourceRows[0] && sourceRows[0][chosen] != null) ? String(sourceRows[0][chosen]).slice(0, 38) : '';
              return '<div class="wiz-map-row">' +
                '<div style="display:flex;justify-content:space-between;align-items:center;"><span style="font-size:11.5px;font-weight:700;">' + escHtml(sp.label) + (sp.required ? ' <span style="color:var(--danger);">*</span>' : '') + '</span><span class="mono muted">' + (sampleVal ? 'e.g. ' + escHtml(sampleVal) : 'default') + '</span></div>' +
                '<select class="wiz-map-sel" data-field="' + sp.key + '">' +
                  '<option value="">— Ignore / Auto-default —</option>' +
                  sourceHeaders.map(function(h) { return '<option value="' + escHtml(h) + '"' + (h === chosen ? ' selected' : '') + '>' + escHtml(h) + '</option>'; }).join('') +
                '</select></div>';
            }).join('');
            body =
              '<div class="section-head" style="margin-bottom:0;"><div><strong>Source: ' + escHtml(fileLabel || 'Batch Data') + '</strong><div class="muted">' + sourceRows.length + ' row(s) &amp; ' + sourceHeaders.length + ' column(s) detected. Confirm or adjust column mapping below.</div></div><button type="button" class="btn btn-sm" id="wiz-automap">Auto-Map</button></div>' +
              '<div class="wiz-map-grid">' + mapCards + '</div>' +
              '<div class="toolbar" style="justify-content:space-between;">' +
                '<button type="button" class="btn" id="wiz-back-1">← Back to Upload</button>' +
                '<div class="toolbar"><button type="button" class="btn" id="imp-cancel">Cancel</button><button type="button" class="btn btn-primary" id="wiz-next-3">Next: Live Row Validation →</button></div>' +
              '</div>';
          } else {
            var val = validateRows();
            var cols = previewColsForTarget();
            var visibleRows = val.results.filter(function(r) { return statusFilter === 'all' || r.status === statusFilter; });
            var importableCount = skipErrors ? (val.counts.valid + val.counts.update + val.counts.warn) : (val.counts.error ? 0 : val.counts.total);

            var tbodyHtml = visibleRows.slice(0, 120).map(function(res) {
              var trCls = res.status === 'error' ? 'row-error' : (res.status === 'warn' ? 'row-warn' : '');
              var badgeTxt = res.status === 'error' ? 'Error' : (res.status === 'warn' ? 'Warning' : (res.status === 'update' ? 'Update' : 'Valid'));
              var msgHtml = res.errors.map(function(m) { return '<div class="err-note">• ' + escHtml(m) + '</div>'; }).join('') +
                            res.warnings.map(function(m) { return '<div class="warn-note">• ' + escHtml(m) + '</div>'; }).join('');
              var cells = cols.map(function(c) {
                return '<td><input type="' + (c.type || 'text') + '" class="wiz-cell-edit" data-ridx="' + res.idx + '" data-key="' + c.key + '" value="' + escHtml(res.row[c.key]) + '" /></td>';
              }).join('');
              return '<tr class="' + trCls + '"><td class="mono">' + (res.idx + 1) + '</td><td><span class="v-pill v-' + res.status + '">' + badgeTxt + '</span>' + msgHtml + '</td>' + cells + '</tr>';
            }).join('');

            body =
              '<div class="wiz-kpis">' +
                '<div class="wiz-kpi"><div class="wiz-kpi-lbl">Total Rows</div><div class="wiz-kpi-val">' + val.counts.total + '</div></div>' +
                '<div class="wiz-kpi"><div class="wiz-kpi-lbl">New Valid</div><div class="wiz-kpi-val" style="color:var(--ok);">' + val.counts.valid + '</div></div>' +
                '<div class="wiz-kpi"><div class="wiz-kpi-lbl">Will Update</div><div class="wiz-kpi-val" style="color:var(--accent);">' + val.counts.update + '</div></div>' +
                '<div class="wiz-kpi"><div class="wiz-kpi-lbl">Warnings</div><div class="wiz-kpi-val" style="color:var(--warn);">' + val.counts.warn + '</div></div>' +
                '<div class="wiz-kpi"><div class="wiz-kpi-lbl">Errors</div><div class="wiz-kpi-val" style="color:var(--danger);">' + val.counts.error + '</div></div>' +
              '</div>' +
              '<div class="toolbar" style="justify-content:space-between;">' +
                '<div class="toolbar">' +
                  ['all','error','warn','update','valid'].map(function(fk) {
                    var lbl = fk === 'all' ? 'All (' + val.counts.total + ')' : fk === 'error' ? 'Errors (' + val.counts.error + ')' : fk === 'warn' ? 'Warnings (' + val.counts.warn + ')' : fk === 'update' ? 'Updates (' + val.counts.update + ')' : 'Valid (' + val.counts.valid + ')';
                    return '<button type="button" class="btn btn-sm wiz-filter ' + (statusFilter === fk ? 'active-filter' : '') + '" data-vf="' + fk + '">' + lbl + '</button>';
                  }).join('') +
                '</div>' +
                '<div class="toolbar">' +
                  '<label style="font-size:11.5px;display:flex;align-items:center;gap:5px;cursor:pointer;"><input type="checkbox" id="wiz-skip-err"' + (skipErrors ? ' checked' : '') + ' /> Skip invalid rows</label>' +
                  (val.counts.error ? '<button type="button" class="btn btn-sm btn-danger" id="wiz-dl-err">Download Error Report CSV</button>' : '') +
                '</div>' +
              '</div>' +
              '<div class="wiz-table-wrap"><table class="wiz-table"><thead><tr><th>#</th><th>Validation</th>' + cols.map(function(c) { return '<th>' + escHtml(c.label) + '</th>'; }).join('') + '</tr></thead><tbody>' +
                (tbodyHtml || '<tr><td colspan="' + (cols.length + 2) + '" class="muted" style="padding:14px;text-align:center;">No rows match this filter.</td></tr>') +
              '</tbody></table></div>' +
              '<div class="muted" style="font-size:11px;">Tip: Edit any cell directly inside the table above — row validation &amp; counters update instantly.</div>' +
              '<div class="toolbar" style="justify-content:space-between;">' +
                '<button type="button" class="btn" id="wiz-back-2">← Back to Mapping</button>' +
                '<div class="toolbar"><button type="button" class="btn" id="imp-cancel">Cancel</button><button type="button" class="btn btn-primary" id="wiz-commit"' + (importableCount === 0 ? ' disabled style="opacity:0.5;cursor:not-allowed;"' : '') + '>Import ' + importableCount + ' Row(s)</button></div>' +
              '</div>';
          }

          showModal(
            '<div style="display:flex;justify-content:space-between;align-items:center;gap:8px;"><h2 style="font-size:16px;font-weight:800;">Import &amp; Update CMMS Data — Batch Wizard</h2><span class="scope-tag">' + escHtml(target === 'parts' ? 'Inventory / Parts' : target === 'workOrders' ? 'Work Orders' : target === 'pmSchedules' ? 'PM Schedules' : target.toUpperCase()) + '</span></div>' +
            stepHtml + body,
            function(close) {
              var origClose = close;
              close = function() { if (modalEl) modalEl.classList.remove('modal-wide'); origClose(); };
              var cancelBtn = document.getElementById('imp-cancel');
              if (cancelBtn) cancelBtn.addEventListener('click', close);

              if (step === 1) {
                document.getElementById('imp-target').addEventListener('change', function(e) {
                  target = e.target.value;
                  rawText = templates[target];
                  parseTextInput(rawText, 'Template (' + target + ')');
                  renderWizard();
                });
                document.getElementById('imp-mode').addEventListener('change', function(e) { mode = e.target.value; });
                var shSel = document.getElementById('wiz-sheet');
                if (shSel) shSel.addEventListener('change', function(e) {
                  selectedSheet = e.target.value;
                  loadRowsIntoWizard(workbook.sheets[selectedSheet] || [], (fileLabel.split(' (')[0] || 'Workbook.xlsx') + ' (' + selectedSheet + ')');
                  renderWizard();
                });
                document.getElementById('imp-file').addEventListener('change', function(e) { ingestFile(e.target.files && e.target.files[0]); });
                wireDropzone(document.getElementById('wiz-dropzone'), ingestFile);
                document.getElementById('imp-text').addEventListener('input', function(e) { rawText = e.target.value; });
                document.getElementById('imp-sample').addEventListener('click', function() {
                  downloadFile('cmms-' + target + '-excel-template.csv', '\\uFEFF' + templates[target], 'text/csv;charset=utf-8;');
                });
                document.getElementById('wiz-load-demo').addEventListener('click', function() {
                  workbook = null;
                  rawText = demoErrorBatches[target] || templates[target];
                  parseTextInput(rawText, 'Demo Batch (' + target + ')');
                  buildMappedRows();
                  step = 3;
                  renderWizard();
                });
                document.getElementById('wiz-next-2').addEventListener('click', function() {
                  if (!workbook || !sourceRows.length) {
                    parseTextInput(document.getElementById('imp-text').value, fileLabel || 'Batch Text');
                  }
                  if (!sourceRows.length) { renderWizard(); return; }
                  step = 2; renderWizard();
                });
              } else if (step === 2) {
                document.getElementById('wiz-back-1').addEventListener('click', function() { step = 1; renderWizard(); });
                document.getElementById('wiz-automap').addEventListener('click', function() { colMap = autoMapColumns(sourceHeaders, target); toast('Columns auto-mapped'); renderWizard(); });
                modalEl.querySelectorAll('.wiz-map-sel').forEach(function(sel) {
                  sel.addEventListener('change', function() { colMap[sel.getAttribute('data-field')] = sel.value; });
                });
                document.getElementById('wiz-next-3').addEventListener('click', function() { buildMappedRows(); step = 3; renderWizard(); });
              } else {
                document.getElementById('wiz-back-2').addEventListener('click', function() { step = 2; renderWizard(); });
                document.getElementById('wiz-skip-err').addEventListener('change', function(e) { skipErrors = e.target.checked; renderWizard(); });
                modalEl.querySelectorAll('.wiz-filter').forEach(function(b) {
                  b.addEventListener('click', function() { statusFilter = b.getAttribute('data-vf'); renderWizard(); });
                });
                modalEl.querySelectorAll('.wiz-cell-edit').forEach(function(inp) {
                  inp.addEventListener('change', function() {
                    var ridx = Number(inp.getAttribute('data-ridx'));
                    var key = inp.getAttribute('data-key');
                    if (mappedRows[ridx]) mappedRows[ridx][key] = inp.value.trim();
                    renderWizard();
                  });
                });
                var dlErr = document.getElementById('wiz-dl-err');
                if (dlErr) dlErr.addEventListener('click', function() {
                  var v = validateRows();
                  var bad = v.results.filter(function(r) { return r.status === 'error'; });
                  var cols = previewColsForTarget().map(function(c) { return c.key; });
                  exportCsv('cmms-' + target + '-errors.csv', ['row','errors'].concat(cols), bad.map(function(r) {
                    return [r.idx + 1, r.errors.join(' | ')].concat(cols.map(function(k) { return r.row[k] || ''; }));
                  }));
                });
                document.getElementById('wiz-commit').addEventListener('click', function() {
                  var v = validateRows();
                  if (!skipErrors && v.counts.error > 0) { toast('Fix all errors first'); return; }
                  var keyField = target === 'parts' ? 'code' : 'id';
                  var fallbackSite = activeSiteId === 'ALL' ? (state.sites[0] && state.sites[0].id || 'SITE-001') : activeSiteId;
                  var validSites = siteSet();
                  var arr = state[target];
                  if (mode === 'replace' && target !== 'sites') {
                    state[target] = activeSiteId === 'ALL' ? [] : arr.filter(function(x) { return x.siteId !== activeSiteId; });
                    arr = state[target];
                  }
                  var inserted = 0, updated = 0, skipped = 0;
                  v.results.forEach(function(res) {
                    if (res.status === 'error') { skipped++; return; }
                    var norm = Object.assign({}, res.row);
                    if (target !== 'sites' && (!norm.siteId || !validSites[String(norm.siteId).toUpperCase()])) norm.siteId = fallbackSite;
                    if (target === 'assets') {
                      norm.location = norm.location || 'Main Floor';
                      norm.manufacturer = norm.manufacturer || 'Standard OEM';
                      norm.criticality = norm.criticality || 'High';
                      norm.status = norm.status || 'Operational';
                      norm.health = norm.health === '' ? 92 : Math.max(0, Math.min(100, Number(norm.health) || 92));
                      norm.uptime = norm.uptime === '' ? 98.5 : Math.max(0, Math.min(100, Number(norm.uptime) || 98.5));
                      norm.meterLabel = norm.meterLabel || 'Run Hours';
                      norm.meterValue = Number(norm.meterValue) || 0;
                      norm.meterUnit = norm.meterUnit || 'hrs';
                      norm.meterHistory = [{ ts: 'Batch Import', value: norm.meterValue, by: 'Wizard' }];
                    }
                    if (target === 'parts') {
                      norm.bin = norm.bin || 'A-01';
                      norm.qty = Math.max(0, Number(norm.qty) || 0);
                      norm.reorderAt = norm.reorderAt === '' ? 5 : Math.max(0, Number(norm.reorderAt) || 5);
                      norm.unitCost = Math.max(0, Number(norm.unitCost) || 0);
                    }
                    if (target === 'pmSchedules') {
                      norm.frequency = norm.frequency || 'Monthly';
                      norm.assignee = norm.assignee || TECHS[0];
                      norm.nextDue = norm.nextDue || todayOffset(14);
                      norm.estHours = Number(norm.estHours) || 1.5;
                      norm.meterTrigger = norm.meterTrigger ? Number(norm.meterTrigger) : null;
                      norm.tasks = norm.tasks || 'Inspect equipment|Log reading';
                    }
                    if (target === 'workOrders') {
                      norm.type = norm.type || 'Preventive';
                      norm.priority = norm.priority || 'Medium';
                      norm.status = norm.status || 'Open';
                      norm.assignee = norm.assignee || TECHS[0];
                      norm.dueDate = norm.dueDate || todayOffset(3);
                      norm.estHours = Number(norm.estHours) || 2;
                      norm.loggedHours = 0; norm.downtimeHrs = 0;
                      norm.checklist = [{ text: 'Safety check', done: false }];
                      norm.partsUsed = []; norm.notes = [];
                    }
                    if (target === 'sites') {
                      norm.code = norm.code || norm.id;
                      norm.region = norm.region || REGIONS[0];
                      norm.manager = norm.manager || TECHS[0];
                      norm.laborRate = Number(norm.laborRate) || SEED.laborRate;
                    }
                    var existing = mode === 'merge' ? arr.find(function(x) { return String(x[keyField]).toUpperCase() === String(norm[keyField]).toUpperCase(); }) : null;
                    if (existing) { Object.assign(existing, norm); updated++; }
                    else { arr.unshift(norm); inserted++; }
                  });
                  logEvent('Batch imported ' + inserted + ' new, ' + updated + ' updated, ' + skipped + ' skipped into ' + target);
                  save(); close();
                  toast('Imported ' + inserted + ' new, updated ' + updated + (skipped ? ' (' + skipped + ' skipped)' : ''));
                  activeTab = target === 'workOrders' ? 'workorders' : target === 'pmSchedules' ? 'pm' : target;
                  render();
                });
              }
            }
          );
        }

        if (initialFile) {
          renderWizard();
          ingestFile(initialFile);
        } else if (loadDemoErrors) {
          rawText = demoErrorBatches[target] || templates[target];
          parseTextInput(rawText, 'Demo Batch (' + target + ')');
          buildMappedRows();
          step = 3;
          renderWizard();
        } else {
          rawText = templates[target];
          parseTextInput(rawText, 'Template (' + target + ')');
          renderWizard();
        }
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
      document.getElementById('modal-backdrop').addEventListener('click', function(e) { if (e.target.id === 'modal-backdrop') { e.target.classList.remove('open'); document.getElementById('modal-body').classList.remove('modal-wide'); } });

      initStyleSwitcher();
      render();
    })();
  </script>
</body>
</html>`;
}
