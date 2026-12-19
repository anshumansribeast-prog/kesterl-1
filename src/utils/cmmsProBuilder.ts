import type { DomainVisualIdentity } from './websiteEngine.ts';

function esc(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function buildCmmsProHtml(
  title: string,
  v: DomainVisualIdentity,
): string {
  const safeTitle = esc(title || 'Apex Plant CMMS');
  const storageKey = `kestrel_cmms_pro_v2_${(title || 'plant')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .slice(0, 28)}`;

  const isDark = v.themeMode === 'dark';
  const bg = isDark ? '#090d10' : '#f3f5f6';
  const surface = isDark ? '#11181c' : '#ffffff';
  const surfaceAlt = isDark ? '#172026' : '#f7f9fa';
  const border = isDark ? '#243138' : '#dde3e6';
  const text = isDark ? '#f1f5f9' : '#0f172a';
  const muted = isDark ? '#94a3b8' : '#475569';

  return `<!DOCTYPE html>
<html lang="en" data-kestrel-artifact="cmms-pro">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${safeTitle} — Enterprise CMMS Suite</title>
  <style>
    :root {
      --bg: ${bg};
      --surface: ${surface};
      --surface-alt: ${surfaceAlt};
      --border: ${border};
      --text: ${text};
      --muted: ${muted};
      --accent: #0f766e;
      --accent-hover: #115e59;
      --accent-soft: rgba(15, 118, 110, 0.12);
      --danger: #dc2626;
      --danger-soft: rgba(220, 38, 38, 0.12);
      --warn: #d97706;
      --warn-soft: rgba(217, 119, 6, 0.12);
      --ok: #059669;
      --ok-soft: rgba(5, 150, 105, 0.12);
      --blue: #0284c7;
    }
    *, *::before, *::after { box-sizing: border-box; margin: 0; padding: 0; }
    body {
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      background: var(--bg); color: var(--text); line-height: 1.45; min-height: 100vh;
    }
    a { color: var(--accent); text-decoration: none; }
    a:hover { text-decoration: underline; }
    .shell { display: grid; grid-template-columns: 238px 1fr; min-height: 100vh; }
    .sidebar {
      background: var(--surface); border-right: 1px solid var(--border);
      padding: 18px 12px; display: flex; flex-direction: column; gap: 16px;
    }
    .brand { display: flex; align-items: center; gap: 10px; padding: 0 6px; }
    .brand-mark {
      width: 34px; height: 34px; border-radius: 9px; background: var(--accent);
      color: #fff; font-weight: 800; display: grid; place-items: center; font-size: 13px; flex-shrink: 0;
    }
    .brand-title { font-weight: 700; font-size: 14px; line-height: 1.2; }
    .brand-sub { font-size: 11px; color: var(--muted); }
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
      cursor: pointer; white-space: nowrap; transition: background 0.15s;
    }
    .btn:hover { background: var(--surface-alt); }
    .btn-primary { background: var(--accent); border-color: var(--accent); color: #fff; }
    .btn-primary:hover { background: var(--accent-hover); }
    .btn-danger { color: var(--danger); border-color: rgba(220,38,38,0.35); background: var(--danger-soft); }
    .btn-sm { padding: 4px 8px; font-size: 11px; }
    .content { padding: 18px 20px 36px; display: flex; flex-direction: column; gap: 16px; max-width: 1420px; width: 100%; }
    .kpi-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(170px, 1fr)); gap: 12px; }
    .card { background: var(--surface); border: 1px solid var(--border); border-radius: 12px; padding: 15px; }
    .kpi-label { font-size: 11px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.04em; color: var(--muted); }
    .kpi-val { font-size: 24px; font-weight: 800; margin-top: 4px; font-variant-numeric: tabular-nums; }
    .kpi-foot { font-size: 11px; color: var(--muted); margin-top: 3px; }
    .kpi-val.ok { color: var(--ok); }
    .kpi-val.warn { color: var(--warn); }
    .kpi-val.crit { color: var(--danger); }
    .split-2 { display: grid; grid-template-columns: 1.45fr 1fr; gap: 14px; }
    .grid-cards { display: grid; grid-template-columns: repeat(auto-fill, minmax(260px, 1fr)); gap: 12px; }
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
    .bar-row { display: grid; grid-template-columns: 115px 1fr 42px; align-items: center; gap: 8px; margin-bottom: 9px; font-size: 12px; }
    .bar-track { height: 9px; border-radius: 99px; background: var(--surface-alt); overflow: hidden; }
    .bar-fill { height: 100%; border-radius: 99px; background: var(--accent); }
    .bar-fill.warn { background: var(--warn); }
    .bar-fill.crit { background: var(--danger); }
    .bar-fill.ok { background: var(--ok); }
    .kanban { display: grid; grid-template-columns: repeat(4, minmax(220px, 1fr)); gap: 12px; overflow-x: auto; padding-bottom: 4px; }
    .k-col { background: var(--surface-alt); border: 1px solid var(--border); border-radius: 10px; padding: 10px; display: flex; flex-direction: column; gap: 8px; }
    .k-head { display: flex; align-items: center; justify-content: space-between; font-size: 12px; font-weight: 700; padding-bottom: 4px; border-bottom: 1px solid var(--border); }
    .k-card { background: var(--surface); border: 1px solid var(--border); border-radius: 8px; padding: 10px; display: flex; flex-direction: column; gap: 6px; cursor: pointer; }
    .k-card:hover { border-color: var(--accent); }
    .k-card-title { font-size: 12.5px; font-weight: 700; line-height: 1.3; }
    .k-meta { display: flex; justify-content: space-between; font-size: 11px; color: var(--muted); }
    .drawer-backdrop, .modal-backdrop {
      position: fixed; inset: 0; background: rgba(0, 0, 0, 0.5);
      display: none; z-index: 40;
    }
    .drawer-backdrop.open { display: flex; justify-content: flex-end; }
    .modal-backdrop.open { display: flex; align-items: center; justify-content: center; padding: 16px; }
    .drawer {
      background: var(--surface); width: 100%; max-width: 560px; height: 100%;
      overflow-y: auto; border-left: 1px solid var(--border); padding: 20px;
      display: flex; flex-direction: column; gap: 16px;
    }
    .modal {
      background: var(--surface); border: 1px solid var(--border); border-radius: 14px;
      padding: 20px; width: 100%; max-width: 540px; max-height: 92vh; overflow-y: auto;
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
    .toast { font-size: 12px; color: var(--ok); font-weight: 600; }
    .health-bar { height: 7px; width: 100%; background: var(--surface-alt); border-radius: 99px; overflow: hidden; margin-top: 5px; }
    .health-fill { height: 100%; border-radius: 99px; }
    .seg { display: inline-flex; border: 1px solid var(--border); border-radius: 8px; overflow: hidden; }
    .seg button { border: 0; background: var(--surface); color: var(--muted); padding: 6px 10px; font-size: 11.5px; font-weight: 600; cursor: pointer; }
    .seg button.active { background: var(--accent); color: #fff; }
    @media (max-width: 860px) {
      .shell { grid-template-columns: 1fr; }
      .sidebar { display: none; }
      .tab-strip { display: flex; }
      .split-2 { grid-template-columns: 1fr; }
      .form-grid { grid-template-columns: 1fr; }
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
        <div class="brand-mark">CM</div>
        <div>
          <div class="brand-title">${safeTitle}</div>
          <div class="brand-sub">Industrial CMMS Suite</div>
        </div>
      </div>
      <nav class="nav" id="sidebar-nav"></nav>
      <div class="side-foot">
        <div><strong>Labor Rate:</strong> $65 / hr</div>
        <div>Saved automatically in local browser storage.</div>
      </div>
    </aside>

    <div class="main">
      <div class="tab-strip" id="mobile-tabs" aria-label="Quick module switch"></div>
      <header class="topbar">
        <div>
          <h1 class="topbar-title" id="page-title">Command Dashboard</h1>
          <div class="topbar-sub" id="page-sub">Live Work Orders, Preventive Maintenance, Assets &amp; MRO Inventory</div>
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

  <!-- Work Order Detail Drawer -->
  <div class="drawer-backdrop" id="wo-drawer-backdrop">
    <div class="drawer" id="wo-drawer" role="dialog" aria-modal="true" aria-label="Work order details"></div>
  </div>

  <!-- Dynamic Create Modal -->
  <div class="modal-backdrop" id="modal-backdrop">
    <div class="modal" id="modal-body" role="dialog" aria-modal="true"></div>
  </div>

  <script>
    (function() {
      var STORAGE_KEY = ${JSON.stringify(storageKey)};
      var LABOR_RATE = 65;
      var STATUSES = ['Open', 'In Progress', 'Awaiting Parts', 'Completed'];
      var PRIORITIES = ['Critical', 'High', 'Medium', 'Low'];
      var WO_TYPES = ['Breakdown', 'Preventive', 'Inspection', 'Calibration'];
      var TECHS = ['A. Sharma', 'R. Patel', 'K. Verma', 'M. Khan', 'S. Nair'];

      function escHtml(s) {
        return String(s == null ? '' : s)
          .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
      }

      function todayOffset(days) {
        return new Date(Date.now() + days * 86400000).toISOString().slice(0, 10);
      }

      function defaultState() {
        return {
          workOrders: [
            {
              id: 'WO-1041', title: 'CNC Spindle Bearing Vibration Over Threshold', assetId: 'AST-CNC-04',
              type: 'Breakdown', priority: 'Critical', status: 'In Progress', assignee: 'A. Sharma',
              dueDate: todayOffset(0), estHours: 4.5, loggedHours: 2.5, downtimeHrs: 3.2,
              description: 'Accelerometer triggered 6.8 mm/s RMS alarm on Bay A main spindle. Replace front angular contact bearings and re-balance.',
              checklist: [
                { text: 'Lockout / Tagout (LOTO) main 415V disconnect', done: true },
                { text: 'Drain spindle coolant & verify zero pressure', done: true },
                { text: 'Pull bearing housing & inspect inner race', done: false },
                { text: 'Install SKF-6204 kit & run 15-min vibration check', done: false }
              ],
              partsUsed: [{ code: 'SKF-6204', name: 'Deep Groove Bearing 6204-2RS', qty: 1, unitCost: 24 }],
              notes: [{ ts: '09:15', author: 'A. Sharma', text: 'Isolated power and logged initial baseline reading at 6.8 mm/s.' }]
            },
            {
              id: 'WO-1042', title: 'Chiller #2 Condenser Coil Cleaning & Flush', assetId: 'AST-HVAC-02',
              type: 'Preventive', priority: 'High', status: 'Open', assignee: 'R. Patel',
              dueDate: todayOffset(2), estHours: 3.0, loggedHours: 0, downtimeHrs: 0,
              description: 'Quarterly PM coil descaling and refrigerant sub-cooling check prior to peak load cycle.',
              checklist: [
                { text: 'Inspect fan belts & tension deflection', done: false },
                { text: 'Wash condenser fins with non-corrosive coil cleaner', done: false },
                { text: 'Record suction/discharge pressures', done: false }
              ],
              partsUsed: [],
              notes: [{ ts: '08:00', author: 'System', text: 'Auto-generated from PM-201 Quarterly HVAC Schedule.' }]
            },
            {
              id: 'WO-1043', title: 'Hydraulic Press Main Cylinder Seal Replacement', assetId: 'AST-HYD-07',
              type: 'Breakdown', priority: 'High', status: 'Awaiting Parts', assignee: 'M. Khan',
              dueDate: todayOffset(1), estHours: 5.0, loggedHours: 1.5, downtimeHrs: 4.5,
              description: 'Minor oil weep detected at piston rod seal during 120-ton stamping stroke.',
              checklist: [
                { text: 'Depressurize hydraulic accumulator bank', done: true },
                { text: 'Drain reservoir below manifold port', done: true },
                { text: 'Install Viton wiper & U-cup seal kit', done: false },
                { text: 'Pressure-test at 210 bar for 20 minutes', done: false }
              ],
              partsUsed: [{ code: 'HYD-SL9', name: 'Viton Seal Kit (63mm)', qty: 1, unitCost: 89 }],
              notes: [{ ts: '11:40', author: 'M. Khan', text: 'Waiting on additional backup seal kit from Bin C-08.' }]
            },
            {
              id: 'WO-1044', title: 'Main Switchgear IR Thermography Scan', assetId: 'AST-ELC-01',
              type: 'Inspection', priority: 'Medium', status: 'Open', assignee: 'K. Verma',
              dueDate: todayOffset(4), estHours: 2.0, loggedHours: 0, downtimeHrs: 0,
              description: 'Monthly infrared thermal inspection across breaker lugs, busbars, and starter contacts.',
              checklist: [
                { text: 'Wear arc-flash PPE category 2', done: false },
                { text: 'Capture IR images of Feeders F1-F8', done: false },
                { text: 'Log any delta-T above 15°C', done: false }
              ],
              partsUsed: [],
              notes: []
            },
            {
              id: 'WO-1045', title: 'Conveyor Belt Tension & Alignment Calibration', assetId: 'AST-CNV-11',
              type: 'Calibration', priority: 'Low', status: 'Completed', assignee: 'S. Nair',
              dueDate: todayOffset(-2), estHours: 1.5, loggedHours: 1.5, downtimeHrs: 0.4,
              description: 'Resolved slight tracking drift toward east tail pulley.',
              checklist: [
                { text: 'Inspect lacing seam & rollers', done: true },
                { text: 'Adjust take-up screws & verify tracking', done: true }
              ],
              partsUsed: [{ code: 'BLT-V42', name: 'V-Belt A42 Drive Belt', qty: 1, unitCost: 19 }],
              notes: [{ ts: '16:20', author: 'S. Nair', text: 'Belt tracking centered under full packaging load.' }]
            },
            {
              id: 'WO-1046', title: 'Air Compressor Oil & Separator Filter Swap', assetId: 'AST-CMP-03',
              type: 'Preventive', priority: 'Medium', status: 'Completed', assignee: 'R. Patel',
              dueDate: todayOffset(-4), estHours: 2.0, loggedHours: 1.8, downtimeHrs: 0.6,
              description: '4,000-hour rotary screw compressor preventive service.',
              checklist: [
                { text: 'Replace synthetic ISO-46 compressor oil', done: true },
                { text: 'Swap air-oil separator element', done: true },
                { text: 'Verify relief valve & auto-drain', done: true }
              ],
              partsUsed: [{ code: 'FLT-OIL3', name: 'Oil Filter Element #3', qty: 2, unitCost: 16 }],
              notes: [{ ts: '14:10', author: 'R. Patel', text: 'Zero leaks; pressure steady at 7.4 bar.' }]
            }
          ],
          pmSchedules: [
            { id: 'PM-201', name: 'Quarterly Chiller Coil Service', assetId: 'AST-HVAC-02', frequency: 'Quarterly', assignee: 'R. Patel', nextDue: todayOffset(2), estHours: 3.0, tasks: 'Inspect belts|Clean condenser coils|Log pressure delta' },
            { id: 'PM-202', name: 'Monthly Switchgear Thermography', assetId: 'AST-ELC-01', frequency: 'Monthly', assignee: 'K. Verma', nextDue: todayOffset(4), estHours: 2.0, tasks: 'Arc-flash PPE check|Scan feeders F1-F8|Export thermal CSV' },
            { id: 'PM-203', name: 'Weekly CNC Coolant & Way-Lube Audit', assetId: 'AST-CNC-04', frequency: 'Weekly', assignee: 'A. Sharma', nextDue: todayOffset(-1), estHours: 1.0, tasks: 'Test refractometer Brix|Refill way-lube reservoir|Clean chip auger' },
            { id: 'PM-204', name: '500h Hydraulic Oil Particle Test', assetId: 'AST-HYD-07', frequency: 'Meter-Based', assignee: 'M. Khan', nextDue: todayOffset(9), estHours: 1.5, tasks: 'Pull clean sample bottle|Check breather filter|Verify oil temp' }
          ],
          assets: [
            { id: 'AST-CNC-04', name: '5-Axis CNC Machining Center #4', location: 'Bay A · Line 1', manufacturer: 'Haas UMC-750', criticality: 'Critical', status: 'Degraded', health: 68, uptime: 91.4, lastPm: todayOffset(-28) },
            { id: 'AST-HYD-07', name: 'Hydraulic Stamping Press 120T', location: 'Bay B · Line 2', manufacturer: 'Schuler HP-120', criticality: 'Critical', status: 'Down', health: 54, uptime: 86.2, lastPm: todayOffset(-34) },
            { id: 'AST-HVAC-02', name: 'Industrial Process Chiller #2', location: 'Roof Deck North', manufacturer: 'Trane RTAC-185', criticality: 'High', status: 'Operational', health: 91, uptime: 98.7, lastPm: todayOffset(-84) },
            { id: 'AST-ELC-01', name: 'Main 415V Distribution Switchgear', location: 'Substation A', manufacturer: 'ABB UniGear', criticality: 'Critical', status: 'Operational', health: 96, uptime: 99.8, lastPm: todayOffset(-25) },
            { id: 'AST-CMP-03', name: 'Rotary Screw Compressor #3', location: 'Utility Room West', manufacturer: 'Atlas Copco GA37', criticality: 'High', status: 'Operational', health: 93, uptime: 97.9, lastPm: todayOffset(-4) },
            { id: 'AST-CNV-11', name: 'Overhead Packaging Conveyor #11', location: 'Packing Hall', manufacturer: 'Interroll Modular', criticality: 'Medium', status: 'Operational', health: 88, uptime: 96.5, lastPm: todayOffset(-2) }
          ],
          parts: [
            { code: 'SKF-6204', name: 'Deep Groove Bearing 6204-2RS', qty: 4, reorderAt: 10, unitCost: 24, bin: 'A-14' },
            { code: 'HYD-SL9', name: 'Viton Seal Kit (63mm)', qty: 2, reorderAt: 5, unitCost: 89, bin: 'C-08' },
            { code: 'BLT-V42', name: 'V-Belt A42 Drive Belt', qty: 14, reorderAt: 6, unitCost: 19, bin: 'B-02' },
            { code: 'FLT-OIL3', name: 'Oil Filter Element #3', qty: 3, reorderAt: 8, unitCost: 16, bin: 'D-01' },
            { code: 'SNS-PRX2', name: 'Inductive Proximity Sensor M12', qty: 11, reorderAt: 4, unitCost: 42, bin: 'E-06' },
            { code: 'LUB-ISO46', name: 'Synthetic ISO-46 Oil (5L)', qty: 9, reorderAt: 5, unitCost: 54, bin: 'W-03' }
          ],
          auditLog: [
            { ts: 'Today 11:40', text: 'M. Khan marked WO-1043 as Awaiting Parts (HYD-SL9).' },
            { ts: 'Today 09:15', text: 'A. Sharma started LOTO on AST-CNC-04 (WO-1041).' },
            { ts: 'Today 08:00', text: 'PM-201 generated preventive ticket WO-1042.' }
          ]
        };
      }

      var state;
      try {
        var raw = localStorage.getItem(STORAGE_KEY);
        state = raw ? JSON.parse(raw) : defaultState();
        if (!state || !Array.isArray(state.workOrders)) state = defaultState();
      } catch (e) {
        state = defaultState();
      }

      var activeTab = 'dashboard';
      var woViewMode = 'list';
      var filters = { q: '', status: 'All', priority: 'All', type: 'All', tech: 'All' };
      var openWoId = null;

      function save() {
        try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); } catch (e) {}
      }
      function logEvent(msg) {
        var d = new Date();
        var stamp = String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');
        state.auditLog.unshift({ ts: 'Today ' + stamp, text: msg });
        state.auditLog = state.auditLog.slice(0, 20);
      }
      function toast(msg) {
        var el = document.getElementById('toast');
        el.textContent = msg;
        clearTimeout(window.__cmmsToast);
        window.__cmmsToast = setTimeout(function() { el.textContent = ''; }, 2800);
      }
      function statusCls(st) {
        if (st === 'Completed' || st === 'Operational' || st === 'On Track') return 'st-ok';
        if (st === 'Awaiting Parts' || st === 'Due Soon' || st === 'Degraded') return 'st-warn';
        if (st === 'Overdue' || st === 'Down' || st === 'Critical') return 'st-crit';
        return 'st-blue';
      }
      function woCost(wo) {
        var labor = (Number(wo.loggedHours) || 0) * LABOR_RATE;
        var parts = (wo.partsUsed || []).reduce(function(s, p) { return s + (p.qty * p.unitCost); }, 0);
        return labor + parts;
      }
      function exportCsv(filename, headers, rows) {
        var lines = [headers.join(',')].concat(rows.map(function(r) {
          return r.map(function(v) { return '"' + String(v == null ? '' : v).replace(/"/g, '""') + '"'; }).join(',');
        }));
        var blob = new Blob([lines.join('\\n')], { type: 'text/csv;charset=utf-8;' });
        var url = URL.createObjectURL(blob);
        var a = document.createElement('a'); a.href = url; a.download = filename; a.click();
        setTimeout(function() { URL.revokeObjectURL(url); }, 2000);
        toast('Exported ' + filename);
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
        var overduePm = state.pmSchedules.filter(function(p) { return p.nextDue < todayOffset(0); }).length;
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
          return '<div style="margin-bottom:10px;">' +
            '<div style="display:flex;justify-content:space-between;font-size:12px;"><strong>' + escHtml(a.name) + '</strong><span class="mono" style="color:' + color + ';">' + a.health + '%</span></div>' +
            '<div class="muted">' + escHtml(a.id) + ' · ' + escHtml(a.location) + ' · ' + escHtml(a.status) + '</div>' +
            '<div class="health-bar"><div class="health-fill" style="width:' + a.health + '%;background:' + color + ';"></div></div></div>';
        }).join('');

        var openRows = state.workOrders.filter(function(w) { return w.status !== 'Completed'; }).slice(0, 5).map(function(w) {
          return '<tr class="clickable" data-open-wo="' + w.id + '"><td class="mono">' + escHtml(w.id) + '</td>' +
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
            '<div class="card"><div class="kpi-label">PM Compliance</div><div class="kpi-val ' + (m.pmCompliance >= 80 ? 'ok' : 'warn') + '">' + m.pmCompliance + '%</div><div class="kpi-foot">' + m.overduePm + ' overdue schedule(s)</div></div>' +
            '<div class="card"><div class="kpi-label">MTTR (Avg Repair)</div><div class="kpi-val">' + m.mttr.toFixed(1) + 'h</div><div class="kpi-foot">Across logged downtime</div></div>' +
            '<div class="card"><div class="kpi-label">MTBF Reliability</div><div class="kpi-val ok">' + m.mtbf + 'h</div><div class="kpi-foot">Mean time between failures</div></div>' +
            '<div class="card"><div class="kpi-label">Total Maint. Cost</div><div class="kpi-val">$' + Math.round(m.totalCost).toLocaleString() + '</div><div class="kpi-foot">Labor + issued parts</div></div>' +
            '<div class="card"><div class="kpi-label">Low Stock Alerts</div><div class="kpi-val ' + (m.lowStock > 0 ? 'crit' : 'ok') + '">' + m.lowStock + '</div><div class="kpi-foot">SKU at or below reorder</div></div>' +
          '</section>' +
          '<section class="split-2">' +
            '<div class="card"><div class="section-head"><h2 class="section-title">Active Work Orders Queue</h2><button type="button" class="btn btn-sm" id="jump-wos">Open Full Board</button></div>' +
              '<div class="table-wrap"><table><thead><tr><th>ID</th><th>Work Order</th><th>Priority</th><th>Status</th><th>Due</th></tr></thead><tbody>' + (openRows || '<tr><td colspan="5" class="muted">No active work orders.</td></tr>') + '</tbody></table></div></div>' +
            '<div class="card"><div class="section-head"><h2 class="section-title">Asset Health Watchlist</h2><button type="button" class="btn btn-sm" id="jump-assets">View Assets</button></div>' + critAssets + '</div>' +
          '</section>' +
          '<section class="split-2">' +
            '<div class="card"><div class="section-head"><h2 class="section-title">Status &amp; Priority Distribution</h2></div>' + statusBars + '<div style="height:10px;"></div>' + prioBars + '</div>' +
            '<div class="card"><div class="section-head"><h2 class="section-title">Live Activity &amp; Audit Trail</h2></div><div style="display:flex;flex-direction:column;gap:8px;">' + auditHtml + '</div></div>' +
          '</section>';

        document.getElementById('jump-wos').addEventListener('click', function() { activeTab = 'workorders'; render(); });
        document.getElementById('jump-assets').addEventListener('click', function() { activeTab = 'assets'; render(); });
        root.querySelectorAll('[data-open-wo]').forEach(function(el) {
          el.addEventListener('click', function() { openWoDrawer(el.getAttribute('data-open-wo')); });
        });
      }

      function renderWorkOrders(root) {
        var list = state.workOrders.filter(function(w) {
          var mq = !filters.q || (w.id + ' ' + w.title + ' ' + w.assetId + ' ' + w.assignee).toLowerCase().indexOf(filters.q.toLowerCase()) !== -1;
          var ms = filters.status === 'All' || w.status === filters.status;
          var mp = filters.priority === 'All' || w.priority === filters.priority;
          var mt = filters.type === 'All' || w.type === filters.type;
          var ma = filters.tech === 'All' || w.assignee === filters.tech;
          return mq && ms && mp && mt && ma;
        });

        var bodyHtml = '';
        if (woViewMode === 'list') {
          var rows = list.map(function(w) {
            var doneC = (w.checklist || []).filter(function(c) { return c.done; }).length;
            var totC = (w.checklist || []).length;
            return '<tr class="clickable" data-open-wo="' + w.id + '">' +
              '<td class="mono">' + escHtml(w.id) + '</td>' +
              '<td><strong>' + escHtml(w.title) + '</strong><div class="muted">' + escHtml(w.assetId) + ' · ' + escHtml(w.type) + ' · Tasks ' + doneC + '/' + totC + '</div></td>' +
              '<td class="badge ' + statusCls(w.priority) + '">' + escHtml(w.priority) + '</td>' +
              '<td><select class="inline-st" data-wo="' + w.id + '" onclick="event.stopPropagation()">' + STATUSES.map(function(s) { return '<option' + (s === w.status ? ' selected' : '') + '>' + s + '</option>'; }).join('') + '</select></td>' +
              '<td>' + escHtml(w.assignee) + '</td>' +
              '<td class="mono">$' + Math.round(woCost(w)) + '</td>' +
              '<td class="mono">' + escHtml(w.dueDate) + '</td></tr>';
          }).join('');
          bodyHtml = '<div class="table-wrap"><table><thead><tr><th>WO #</th><th>Work Order</th><th>Priority</th><th>Status</th><th>Technician</th><th>Cost</th><th>Due</th></tr></thead><tbody>' + (rows || '<tr><td colspan="7" class="muted">No matching work orders.</td></tr>') + '</tbody></table></div>';
        } else {
          bodyHtml = '<div class="kanban">' + STATUSES.map(function(st) {
            var cards = list.filter(function(w) { return w.status === st; }).map(function(w) {
              var nextIdx = (STATUSES.indexOf(st) + 1) % STATUSES.length;
              return '<div class="k-card" data-open-wo="' + w.id + '">' +
                '<div class="k-meta"><span class="mono">' + escHtml(w.id) + '</span><span class="badge ' + statusCls(w.priority) + '">' + escHtml(w.priority) + '</span></div>' +
                '<div class="k-card-title">' + escHtml(w.title) + '</div>' +
                '<div class="muted">' + escHtml(w.assetId) + ' · ' + escHtml(w.assignee) + '</div>' +
                '<div style="display:flex;justify-content:space-between;align-items:center;margin-top:4px;">' +
                '<span class="mono muted">$' + Math.round(woCost(w)) + '</span>' +
                (st !== 'Completed' ? '<button type="button" class="btn btn-sm k-advance" data-wo="' + w.id + '" data-next="' + STATUSES[nextIdx] + '">→ ' + STATUSES[nextIdx] + '</button>' : '<span class="st-ok badge">Done</span>') +
                '</div></div>';
            }).join('');
            return '<div class="k-col"><div class="k-head"><span>' + st + '</span><span class="mono">' + list.filter(function(w) { return w.status === st; }).length + '</span></div>' + (cards || '<div class="muted">Empty</div>') + '</div>';
          }).join('') + '</div>';
        }

        root.innerHTML =
          '<section class="card">' +
            '<div class="section-head">' +
              '<div class="toolbar">' +
                '<input id="wo-q" placeholder="Search WO #, title, asset..." value="' + escHtml(filters.q) + '" style="min-width:190px;" />' +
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
          exportCsv('cmms-work-orders.csv', ['ID','Title','Asset','Type','Priority','Status','Assignee','EstHrs','LoggedHrs','CostUSD','DueDate'], state.workOrders.map(function(w) { return [w.id, w.title, w.assetId, w.type, w.priority, w.status, w.assignee, w.estHours, w.loggedHours, Math.round(woCost(w)), w.dueDate]; }));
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
            if (wo) { wo.status = nx; logEvent('Advanced ' + id + ' to ' + nx); save(); toast(id + ' → ' + nx); render(); }
          });
        });
        root.querySelectorAll('[data-open-wo]').forEach(function(el) {
          el.addEventListener('click', function() { openWoDrawer(el.getAttribute('data-open-wo')); });
        });
      }

      function renderPM(root) {
        var rows = state.pmSchedules.map(function(pm) {
          var st = pm.nextDue < todayOffset(0) ? 'Overdue' : pm.nextDue <= todayOffset(3) ? 'Due Soon' : 'On Track';
          return '<tr><td class="mono">' + escHtml(pm.id) + '</td><td><strong>' + escHtml(pm.name) + '</strong><div class="muted">' + escHtml(pm.assetId) + ' · ' + escHtml(pm.estHours) + 'h est.</div></td>' +
            '<td>' + escHtml(pm.frequency) + '</td><td>' + escHtml(pm.assignee) + '</td><td class="mono">' + escHtml(pm.nextDue) + '</td>' +
            '<td class="badge ' + statusCls(st) + '">' + st + '</td>' +
            '<td><button type="button" class="btn btn-primary btn-sm gen-pm" data-pm="' + pm.id + '">Generate WO</button></td></tr>';
        }).join('');
        root.innerHTML =
          '<section class="card"><div class="section-head"><h2 class="section-title">Preventive Maintenance (PM) Schedules</h2>' +
          '<button type="button" class="btn btn-primary btn-sm" id="add-pm-btn">+ New PM Schedule</button></div>' +
          '<div class="table-wrap"><table><thead><tr><th>PM #</th><th>Schedule Name</th><th>Cadence</th><th>Tech</th><th>Next Due</th><th>Compliance</th><th>Action</th></tr></thead><tbody>' + rows + '</tbody></table></div></section>';
        document.getElementById('add-pm-btn').addEventListener('click', openPmModal);
        root.querySelectorAll('.gen-pm').forEach(function(btn) {
          btn.addEventListener('click', function() {
            var pm = state.pmSchedules.find(function(x) { return x.id === btn.getAttribute('data-pm'); });
            if (!pm) return;
            var id = 'WO-' + Math.floor(1100 + Math.random() * 8800);
            state.workOrders.unshift({
              id: id, title: pm.name, assetId: pm.assetId, type: 'Preventive', priority: 'Medium',
              status: 'Open', assignee: pm.assignee, dueDate: pm.nextDue, estHours: pm.estHours,
              loggedHours: 0, downtimeHrs: 0, description: 'Scheduled preventive maintenance from ' + pm.id,
              checklist: pm.tasks.split('|').map(function(t) { return { text: t.trim(), done: false }; }),
              partsUsed: [], notes: [{ ts: 'Now', author: 'Scheduler', text: 'Generated from ' + pm.id }]
            });
            pm.nextDue = todayOffset(pm.frequency === 'Weekly' ? 7 : pm.frequency === 'Monthly' ? 30 : 90);
            logEvent('Generated ' + id + ' from ' + pm.id);
            save(); toast('Created ' + id); activeTab = 'workorders'; render();
          });
        });
      }

      function renderAssets(root) {
        var cards = state.assets.map(function(a) {
          var openCnt = state.workOrders.filter(function(w) { return w.assetId === a.id && w.status !== 'Completed'; }).length;
          var color = a.health < 65 ? 'var(--danger)' : a.health < 85 ? 'var(--warn)' : 'var(--ok)';
          return '<div class="card" style="display:flex;flex-direction:column;gap:8px;">' +
            '<div style="display:flex;justify-content:space-between;align-items:flex-start;gap:8px;">' +
              '<div><div class="mono muted">' + escHtml(a.id) + '</div><div style="font-weight:700;font-size:14px;">' + escHtml(a.name) + '</div></div>' +
              '<span class="badge ' + statusCls(a.status) + '">' + escHtml(a.status) + '</span>' +
            '</div>' +
            '<div class="muted">' + escHtml(a.manufacturer) + ' · ' + escHtml(a.location) + '</div>' +
            '<div><div style="display:flex;justify-content:space-between;font-size:11.5px;"><span>Health Score</span><strong class="mono">' + a.health + '%</strong></div>' +
            '<div class="health-bar"><div class="health-fill" style="width:' + a.health + '%;background:' + color + ';"></div></div></div>' +
            '<div style="display:flex;justify-content:space-between;font-size:11.5px;" class="muted"><span>Uptime: <strong style="color:var(--text);">' + a.uptime + '%</strong></span><span>Open WOs: <strong style="color:var(--text);">' + openCnt + '</strong></span><span>Crit: <strong>' + escHtml(a.criticality) + '</strong></span></div>' +
            '<button type="button" class="btn btn-danger btn-sm report-bd" data-asset="' + a.id + '">+ Report Breakdown</button></div>';
        }).join('');
        root.innerHTML =
          '<div class="section-head"><h2 class="section-title">Equipment &amp; Asset Registry (' + state.assets.length + ')</h2>' +
          '<div class="toolbar"><button type="button" class="btn btn-sm" id="exp-assets">Export CSV</button><button type="button" class="btn btn-primary btn-sm" id="add-asset-btn">+ Add Asset</button></div></div>' +
          '<section class="grid-cards">' + cards + '</section>';
        document.getElementById('add-asset-btn').addEventListener('click', openAssetModal);
        document.getElementById('exp-assets').addEventListener('click', function() {
          exportCsv('cmms-assets.csv', ['Tag','Name','Location','Manufacturer','Criticality','Status','HealthPct','UptimePct'], state.assets.map(function(a) { return [a.id, a.name, a.location, a.manufacturer, a.criticality, a.status, a.health, a.uptime]; }));
        });
        root.querySelectorAll('.report-bd').forEach(function(btn) {
          btn.addEventListener('click', function() { openWoModal(btn.getAttribute('data-asset'), 'Breakdown', 'Critical'); });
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
            '<td><div class="toolbar"><button type="button" class="btn btn-sm p-adj" data-code="' + p.code + '" data-delta="-1">-1</button><button type="button" class="btn btn-primary btn-sm p-adj" data-code="' + p.code + '" data-delta="5">+5</button></div></td></tr>';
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
          return '<div class="bar-row"><span>' + t + '</span><div class="bar-track"><div class="bar-fill" style="width:' + pct + '%"></div></div><span class="mono">' + c + ' WOs</span></div>';
        }).join('');
        root.innerHTML =
          '<section class="kpi-grid">' +
            '<div class="card"><div class="kpi-label">MTTR</div><div class="kpi-val">' + m.mttr.toFixed(1) + ' hrs</div><div class="kpi-foot">Mean Time to Repair</div></div>' +
            '<div class="card"><div class="kpi-label">MTBF</div><div class="kpi-val ok">' + m.mtbf + ' hrs</div><div class="kpi-foot">Mean Time Between Failures</div></div>' +
            '<div class="card"><div class="kpi-label">Labor Spend</div><div class="kpi-val">$' + Math.round(laborTotal).toLocaleString() + '</div><div class="kpi-foot">At $' + LABOR_RATE + '/hr logged</div></div>' +
            '<div class="card"><div class="kpi-label">Parts Spend</div><div class="kpi-val">$' + Math.round(partsTotal).toLocaleString() + '</div><div class="kpi-foot">Issued to work orders</div></div>' +
            '<div class="card"><div class="kpi-label">PM vs Breakdown</div><div class="kpi-val">' + pmCnt + ' : ' + bdCnt + '</div><div class="kpi-foot">Preventive to reactive</div></div>' +
          '</section>' +
          '<section class="split-2">' +
            '<div class="card"><div class="section-head"><h2 class="section-title">Technician Workload Distribution</h2></div>' + techBars + '</div>' +
            '<div class="card" style="display:flex;flex-direction:column;gap:10px;"><h2 class="section-title">Data Exports &amp; Maintenance</h2>' +
              '<button type="button" class="btn" id="r-exp-wo">Download Work Orders CSV</button>' +
              '<button type="button" class="btn" id="r-exp-as">Download Asset Registry CSV</button>' +
              '<button type="button" class="btn" id="r-exp-pt">Download Spare Parts CSV</button>' +
              '<button type="button" class="btn btn-danger" id="r-reset">Reset Demo Data</button></div>' +
          '</section>';
        document.getElementById('r-exp-wo').addEventListener('click', function() { exportCsv('cmms-work-orders.csv', ['ID','Title','Asset','Type','Priority','Status','Assignee','CostUSD'], state.workOrders.map(function(w) { return [w.id, w.title, w.assetId, w.type, w.priority, w.status, w.assignee, Math.round(woCost(w))]; })); });
        document.getElementById('r-exp-as').addEventListener('click', function() { exportCsv('cmms-assets.csv', ['Tag','Name','Location','Status','Health','Uptime'], state.assets.map(function(a) { return [a.id, a.name, a.location, a.status, a.health, a.uptime]; })); });
        document.getElementById('r-exp-pt').addEventListener('click', function() { exportCsv('cmms-parts.csv', ['SKU','Name','Qty','Reorder','UnitCost'], state.parts.map(function(p) { return [p.code, p.name, p.qty, p.reorderAt, p.unitCost]; })); });
        document.getElementById('r-reset').addEventListener('click', function() {
          state = defaultState(); save(); toast('Demo data restored'); render();
        });
      }

      function openWoDrawer(id) {
        openWoId = id;
        var wo = state.workOrders.find(function(x) { return x.id === id; });
        if (!wo) return;
        var bd = document.getElementById('wo-drawer-backdrop');
        var dr = document.getElementById('wo-drawer');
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
            '<div><div class="mono muted">' + escHtml(wo.id) + ' · ' + escHtml(wo.assetId) + ' · ' + escHtml(wo.type) + '</div><h2 style="font-size:17px;font-weight:800;margin-top:2px;">' + escHtml(wo.title) + '</h2></div>' +
            '<button type="button" class="btn btn-sm" id="close-drawer">Close</button></div>' +
          '<p class="muted" style="font-size:12.5px;">' + escHtml(wo.description) + '</p>' +
          '<div class="form-grid">' +
            '<label class="field">Status<select id="d-status">' + STATUSES.map(function(s) { return '<option' + (s === wo.status ? ' selected' : '') + '>' + s + '</option>'; }).join('') + '</select></label>' +
            '<label class="field">Priority<select id="d-prio">' + PRIORITIES.map(function(p) { return '<option' + (p === wo.priority ? ' selected' : '') + '>' + p + '</option>'; }).join('') + '</select></label>' +
            '<label class="field">Technician<select id="d-tech">' + TECHS.map(function(t) { return '<option' + (t === wo.assignee ? ' selected' : '') + '>' + t + '</option>'; }).join('') + '</select></label>' +
            '<label class="field">Logged Labor Hours ($' + LABOR_RATE + '/hr)<input id="d-hrs" type="number" step="0.5" min="0" value="' + (wo.loggedHours || 0) + '" /></label>' +
          '</div>' +
          '<div class="card" style="padding:12px;background:var(--surface-alt);display:flex;justify-content:space-between;font-size:12px;"><span>Total Ticket Cost (Labor + Parts):</span><strong class="mono">$' + Math.round(woCost(wo)).toLocaleString() + '</strong></div>' +
          '<div><div class="section-head"><h3 class="section-title">Safety &amp; Task Checklist (' + doneC + '/' + (wo.checklist || []).length + ')</h3></div>' +
            '<div class="health-bar" style="margin-bottom:8px;"><div class="health-fill" style="width:' + Math.round((doneC / totC) * 100) + '%;background:var(--ok);"></div></div>' +
            '<div style="display:flex;flex-direction:column;gap:6px;">' + checks + '</div>' +
            '<div class="toolbar" style="margin-top:8px;"><input id="new-ck" placeholder="Add checklist step..." style="flex:1;" /><button type="button" class="btn btn-sm" id="add-ck-btn">Add</button></div></div>' +
          '<div><h3 class="section-title" style="margin-bottom:6px;">Spare Parts Issued (Auto-Deducts Stock)</h3>' +
            (partsIssued ? '<table><thead><tr><th>SKU</th><th>Part</th><th>Qty</th><th>Cost</th></tr></thead><tbody>' + partsIssued + '</tbody></table>' : '<div class="muted">No parts issued yet.</div>') +
            '<div class="toolbar" style="margin-top:8px;"><select id="issue-part-sel" style="flex:1;">' + state.parts.map(function(p) { return '<option value="' + p.code + '">' + p.code + ' — ' + p.name + ' (' + p.qty + ' in stock)</option>'; }).join('') + '</select>' +
            '<input id="issue-part-qty" type="number" min="1" value="1" style="width:64px;" /><button type="button" class="btn btn-primary btn-sm" id="issue-part-btn">Issue Part</button></div></div>' +
          '<div><h3 class="section-title" style="margin-bottom:6px;">Technician Notes</h3><div style="display:flex;flex-direction:column;gap:6px;margin-bottom:8px;">' + (notesHtml || '<div class="muted">No notes logged.</div>') + '</div>' +
            '<div class="toolbar"><input id="new-note" placeholder="Log work note or finding..." style="flex:1;" /><button type="button" class="btn btn-sm" id="add-note-btn">Log</button></div></div>' +
          '<div style="display:flex;justify-content:space-between;border-top:1px solid var(--border);padding-top:12px;">' +
            '<button type="button" class="btn btn-danger btn-sm" id="del-wo-btn">Delete Ticket</button>' +
            '<button type="button" class="btn btn-sm" id="print-wo-btn">Print Ticket</button></div>';

        bd.classList.add('open');
        document.getElementById('close-drawer').addEventListener('click', function() { bd.classList.remove('open'); });
        document.getElementById('print-wo-btn').addEventListener('click', function() { window.print(); });
        document.getElementById('d-status').addEventListener('change', function(e) { wo.status = e.target.value; logEvent(wo.id + ' status → ' + wo.status); save(); render(); openWoDrawer(id); });
        document.getElementById('d-prio').addEventListener('change', function(e) { wo.priority = e.target.value; save(); render(); openWoDrawer(id); });
        document.getElementById('d-tech').addEventListener('change', function(e) { wo.assignee = e.target.value; save(); render(); openWoDrawer(id); });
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
              '<label class="field full">Title<input id="mw-title" required placeholder="e.g. Hydraulic leak on main valve" /></label>' +
              '<label class="field">Asset<select id="mw-asset">' + state.assets.map(function(a) { return '<option value="' + a.id + '"' + (a.id === defaultAsset ? ' selected' : '') + '>' + a.id + ' — ' + escHtml(a.name) + '</option>'; }).join('') + '</select></label>' +
              '<label class="field">Type<select id="mw-type">' + WO_TYPES.map(function(t) { return '<option' + (t === defaultType ? ' selected' : '') + '>' + t + '</option>'; }).join('') + '</select></label>' +
              '<label class="field">Priority<select id="mw-prio">' + PRIORITIES.map(function(p) { return '<option' + (p === defaultPrio ? ' selected' : '') + '>' + p + '</option>'; }).join('') + '</select></label>' +
              '<label class="field">Technician<select id="mw-tech">' + TECHS.map(function(t) { return '<option>' + t + '</option>'; }).join('') + '</select></label>' +
              '<label class="field">Est. Hours<input id="mw-hrs" type="number" step="0.5" min="0.5" value="2" /></label>' +
              '<label class="field">Due Date<input id="mw-due" type="date" value="' + todayOffset(1) + '" /></label>' +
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
                estHours: Number(document.getElementById('mw-hrs').value) || 2, loggedHours: 0, downtimeHrs: 0,
                description: document.getElementById('mw-desc').value.trim() || 'Field inspection required.',
                checklist: [{ text: 'Verify safety / LOTO clearance', done: false }, { text: 'Inspect fault & confirm repair', done: false }],
                partsUsed: [], notes: []
              });
              logEvent('Created ' + id + ' (' + document.getElementById('mw-type').value + ')');
              save(); close(); activeTab = 'workorders'; toast('Created ' + id); render();
            });
          }
        );
      }

      function openPmModal() {
        showModal(
          '<h2 style="font-size:16px;font-weight:800;">New PM Schedule</h2>' +
          '<form id="m-pm" class="form-grid">' +
            '<label class="field full">Schedule Name<input id="mp-name" required placeholder="e.g. Monthly Bearing Lubrication" /></label>' +
            '<label class="field">Asset<select id="mp-asset">' + state.assets.map(function(a) { return '<option value="' + a.id + '">' + a.id + '</option>'; }).join('') + '</select></label>' +
            '<label class="field">Cadence<select id="mp-freq"><option>Weekly</option><option selected>Monthly</option><option>Quarterly</option><option>Meter-Based</option></select></label>' +
            '<label class="field">Technician<select id="mp-tech">' + TECHS.map(function(t) { return '<option>' + t + '</option>'; }).join('') + '</select></label>' +
            '<label class="field">Next Due<input id="mp-due" type="date" value="' + todayOffset(7) + '" /></label>' +
            '<div class="field full" style="flex-direction:row;justify-content:flex-end;gap:8px;"><button type="button" class="btn" id="mp-cancel">Cancel</button><button type="submit" class="btn btn-primary">Save Schedule</button></div>' +
          '</form>',
          function(close) {
            document.getElementById('mp-cancel').addEventListener('click', close);
            document.getElementById('m-pm').addEventListener('submit', function(e) {
              e.preventDefault();
              var id = 'PM-' + Math.floor(300 + Math.random() * 699);
              state.pmSchedules.push({ id: id, name: document.getElementById('mp-name').value.trim(), assetId: document.getElementById('mp-asset').value, frequency: document.getElementById('mp-freq').value, assignee: document.getElementById('mp-tech').value, nextDue: document.getElementById('mp-due').value, estHours: 1.5, tasks: 'Inspect equipment|Complete service checklist|Log readings' });
              logEvent('Added PM schedule ' + id); save(); close(); toast('Added ' + id); render();
            });
          }
        );
      }

      function openAssetModal() {
        showModal(
          '<h2 style="font-size:16px;font-weight:800;">Add Equipment Asset</h2>' +
          '<form id="m-as" class="form-grid">' +
            '<label class="field">Asset Tag<input id="ma-id" required placeholder="AST-PMP-09" /></label>' +
            '<label class="field">Criticality<select id="ma-crit"><option>Critical</option><option>High</option><option>Medium</option></select></label>' +
            '<label class="field full">Asset Name<input id="ma-name" required placeholder="Coolant Circulation Pump #9" /></label>' +
            '<label class="field">Location<input id="ma-loc" required placeholder="Bay C" /></label>' +
            '<label class="field">Manufacturer<input id="ma-mfg" placeholder="Grundfos" /></label>' +
            '<div class="field full" style="flex-direction:row;justify-content:flex-end;gap:8px;"><button type="button" class="btn" id="ma-cancel">Cancel</button><button type="submit" class="btn btn-primary">Add Asset</button></div>' +
          '</form>',
          function(close) {
            document.getElementById('ma-cancel').addEventListener('click', close);
            document.getElementById('m-as').addEventListener('submit', function(e) {
              e.preventDefault();
              state.assets.push({ id: document.getElementById('ma-id').value.trim(), name: document.getElementById('ma-name').value.trim(), location: document.getElementById('ma-loc').value.trim(), manufacturer: document.getElementById('ma-mfg').value.trim() || 'Industrial OEM', criticality: document.getElementById('ma-crit').value, status: 'Operational', health: 95, uptime: 99.1, lastPm: todayOffset(0) });
              save(); close(); toast('Added asset'); render();
            });
          }
        );
      }

      function openPartModal() {
        showModal(
          '<h2 style="font-size:16px;font-weight:800;">Add Spare Part</h2>' +
          '<form id="m-pt" class="form-grid">' +
            '<label class="field">SKU Code<input id="mpt-code" required placeholder="BRG-8801" /></label>' +
            '<label class="field">Bin Location<input id="mpt-bin" required placeholder="B-12" /></label>' +
            '<label class="field full">Part Name<input id="mpt-name" required placeholder="Roller Bearing Assembly" /></label>' +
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
          dashboard: ['Command Dashboard', 'Executive reliability KPIs, active queue & asset health'],
          workorders: ['Work Orders & Kanban Board', 'Track breakdowns, checklists, labor cost & issued parts'],
          pm: ['Preventive Maintenance Schedules', 'Recurring PM plans with one-click work order generation'],
          assets: ['Asset Registry & Health Monitor', 'Equipment hierarchy, uptime telemetry & instant breakdown reporting'],
          parts: ['Spare Parts & MRO Inventory', 'Stock levels, reorder alerts, valuations & live adjustments'],
          reports: ['Reliability Reports & CSV Exports', 'MTTR, MTBF, labor/parts spend & technician workload']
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
