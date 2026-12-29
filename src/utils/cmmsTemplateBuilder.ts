/**
 * Specialized CMMS (Computerized Maintenance Management System) Software Template Builder
 *
 * Generates a complete, self-contained, single-file HTML5 CMMS application with
 * tightly interconnected Equipment Tracking, Preventive Maintenance (PM) Scheduling,
 * Work Order Management (Table + Status Board), Spare Parts Inventory, and
 * Technician Workload modules — featuring full Add/Edit/Delete CRUD, asset detail
 * drawers, meter-hour logging, PM checklist verification, one-click PM -> Work Order
 * dispatch, auto-advancing next PM due dates, spare part issuance, activity log,
 * dual light/dark themes, CSV/JSON export, and localStorage persistence.
 */

export type CmmsFrequency =
  | 'Daily'
  | 'Weekly'
  | 'Bi-Weekly'
  | 'Monthly'
  | 'Quarterly'
  | 'Annual';

export interface CmmsAssetRecord {
  id: string;
  name: string;
  category: string;
  location: string;
  manufacturer: string;
  model: string;
  serialNumber: string;
  criticality: 'Critical' | 'High' | 'Standard';
  health: 'Operational' | 'Needs Service' | 'Down';
  runtimeHours: number;
  installDate: string;
  lastServiced: string;
  notes: string;
}

export interface CmmsPmScheduleRecord {
  id: string;
  task: string;
  assetId: string;
  frequency: CmmsFrequency;
  assignee: string;
  estimatedHours: number;
  nextDue: string;
  lastCompleted: string;
  checklist: string[];
}

export interface CmmsIssuedPart {
  partId: string;
  name: string;
  qty: number;
  unitCost: number;
}

export interface CmmsWorkOrderRecord {
  id: string;
  title: string;
  type: 'Corrective' | 'Preventive' | 'Emergency' | 'Inspection';
  assetId: string;
  priority: 'Critical' | 'High' | 'Medium' | 'Low';
  status: 'Open' | 'In Progress' | 'On Hold' | 'Completed';
  assignee: string;
  dueDate: string;
  estimatedHours: number;
  actualHours: number;
  description: string;
  completionNotes: string;
  sourcePmId?: string;
  issuedParts: CmmsIssuedPart[];
  createdAt: string;
}

export interface CmmsPartRecord {
  id: string;
  name: string;
  category: string;
  qty: number;
  minStock: number;
  bin: string;
  unitCost: number;
}

export interface CmmsTechnicianRecord {
  id: string;
  name: string;
  specialty: string;
  shift: string;
  availability: 'Available' | 'On Job' | 'Off Shift';
}

export interface CmmsActivityEntry {
  id: string;
  timestamp: string;
  category: 'asset' | 'pm' | 'work_order' | 'part';
  message: string;
}

export interface CmmsSeedData {
  assets: CmmsAssetRecord[];
  pmSchedules: CmmsPmScheduleRecord[];
  workOrders: CmmsWorkOrderRecord[];
  parts: CmmsPartRecord[];
  technicians: CmmsTechnicianRecord[];
  activityLog: CmmsActivityEntry[];
}

/**
 * Pure date helper shared between tests and documentation; advances an ISO YYYY-MM-DD
 * date by the specified preventive maintenance recurrence frequency with safe month-end clamping.
 */
export function computeNextPmDueDate(currentIso: string, frequency: CmmsFrequency): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec((currentIso || '').trim());
  const date = match
    ? new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])))
    : new Date();
  const originalDay = date.getUTCDate();

  switch (frequency) {
    case 'Daily':
      date.setUTCDate(date.getUTCDate() + 1);
      break;
    case 'Weekly':
      date.setUTCDate(date.getUTCDate() + 7);
      break;
    case 'Bi-Weekly':
      date.setUTCDate(date.getUTCDate() + 14);
      break;
    case 'Monthly': {
      date.setUTCDate(1);
      date.setUTCMonth(date.getUTCMonth() + 1);
      const lastDay = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 0)).getUTCDate();
      date.setUTCDate(Math.min(originalDay, lastDay));
      break;
    }
    case 'Quarterly': {
      date.setUTCDate(1);
      date.setUTCMonth(date.getUTCMonth() + 3);
      const lastDay = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 0)).getUTCDate();
      date.setUTCDate(Math.min(originalDay, lastDay));
      break;
    }
    case 'Annual': {
      date.setUTCDate(1);
      date.setUTCFullYear(date.getUTCFullYear() + 1);
      const lastDay = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 0)).getUTCDate();
      date.setUTCDate(Math.min(originalDay, lastDay));
      break;
    }
  }

  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, '0');
  const d = String(date.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function isoOffsetDays(baseIso: string, deltaDays: number): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(baseIso);
  const dt = match
    ? new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])))
    : new Date();
  dt.setUTCDate(dt.getUTCDate() + deltaDays);
  const y = dt.getUTCFullYear();
  const m = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const d = String(dt.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function createCmmsSeedData(referenceIso = '2026-12-29'): CmmsSeedData {
  return {
    assets: [
      {
        id: 'AST-201',
        name: 'Hydraulic Press #3',
        category: 'Production',
        location: 'Bay 1 · Line A',
        manufacturer: 'Schuler Systems',
        model: 'HP-450T',
        serialNumber: 'SCH-99142-A',
        criticality: 'Critical',
        health: 'Needs Service',
        runtimeHours: 14820,
        installDate: '2021-04-12',
        lastServiced: isoOffsetDays(referenceIso, -38),
        notes: 'Monitor main ram cylinder pressure during peak shift runs.',
      },
      {
        id: 'AST-202',
        name: 'Rotary Screw Compressor B1',
        category: 'Pneumatics',
        location: 'Utility Room West',
        manufacturer: 'Atlas Copco',
        model: 'GA-75 VSD+',
        serialNumber: 'ATC-77201-P',
        criticality: 'High',
        health: 'Needs Service',
        runtimeHours: 21340,
        installDate: '2020-08-24',
        lastServiced: isoOffsetDays(referenceIso, -26),
        notes: 'Slight harmonic increase noted on drive-end bearing last inspection.',
      },
      {
        id: 'AST-203',
        name: 'AHU Rooftop Unit 2',
        category: 'HVAC',
        location: 'Roof Sector B',
        manufacturer: 'Trane Commercial',
        model: 'IntelliPak-II',
        serialNumber: 'TRN-55410-H',
        criticality: 'Standard',
        health: 'Operational',
        runtimeHours: 9640,
        installDate: '2022-02-18',
        lastServiced: isoOffsetDays(referenceIso, -14),
        notes: 'MERV-13 pleated bank upgraded during autumn turnaround.',
      },
      {
        id: 'AST-204',
        name: 'Boiler Steam Loop #1',
        category: 'Utilities',
        location: 'Boiler House East',
        manufacturer: 'Cleaver-Brooks',
        model: 'CB-EX-250',
        serialNumber: 'CLB-31098-U',
        criticality: 'Critical',
        health: 'Operational',
        runtimeHours: 18455,
        installDate: '2019-11-05',
        lastServiced: isoOffsetDays(referenceIso, -3),
        notes: 'Annual pressure relief valve certification current.',
      },
      {
        id: 'AST-205',
        name: 'Packaging Robotic Arm R4',
        category: 'Packaging',
        location: 'Bay 3 · Line C',
        manufacturer: 'FANUC',
        model: 'M-20iD/25',
        serialNumber: 'FNC-88403-R',
        criticality: 'High',
        health: 'Down',
        runtimeHours: 11290,
        installDate: '2023-05-10',
        lastServiced: isoOffsetDays(referenceIso, -42),
        notes: 'Faulted on Axis-3 servo thermal alarm; awaiting coupling kit.',
      },
      {
        id: 'AST-206',
        name: 'Main Switchgear MCC-1',
        category: 'Electrical',
        location: 'Electrical Vault A',
        manufacturer: 'Schneider Electric',
        model: 'PowerPact-480V',
        serialNumber: 'SNE-64219-E',
        criticality: 'Critical',
        health: 'Operational',
        runtimeHours: 32100,
        installDate: '2018-06-30',
        lastServiced: isoOffsetDays(referenceIso, -90),
        notes: 'Arc-flash study completed; next thermography inspection scheduled.',
      },
    ],
    pmSchedules: [
      {
        id: 'PM-301',
        task: 'Intake Air Filter & Separator Check',
        assetId: 'AST-202',
        frequency: 'Monthly',
        assignee: 'David Chen',
        estimatedHours: 1.5,
        nextDue: isoOffsetDays(referenceIso, -2),
        lastCompleted: isoOffsetDays(referenceIso, -32),
        checklist: [
          'Lock out and depressurize compressor housing',
          'Inspect intake filter element for oil carryover or clogging',
          'Verify condensate drain valve cycles cleanly',
          'Record discharge temperature and pressure delta',
        ],
      },
      {
        id: 'PM-302',
        task: 'Hydraulic Oil Viscosity & Seal Audit',
        assetId: 'AST-201',
        frequency: 'Quarterly',
        assignee: 'Rajesh Kumar',
        estimatedHours: 2.5,
        nextDue: isoOffsetDays(referenceIso, 3),
        lastCompleted: isoOffsetDays(referenceIso, -87),
        checklist: [
          'Pull 200mL oil sample from return line port',
          'Check cylinder wipers and rod seals for weeping',
          'Torque tie-rod nuts to spec (420 Nm)',
          'Inspect pressure relief manifold gauge calibration',
        ],
      },
      {
        id: 'PM-303',
        task: 'Emergency Stop & Light Curtain Test',
        assetId: 'AST-205',
        frequency: 'Weekly',
        assignee: 'Marcus Reed',
        estimatedHours: 1.0,
        nextDue: isoOffsetDays(referenceIso, 1),
        lastCompleted: isoOffsetDays(referenceIso, -6),
        checklist: [
          'Trip each physical E-stop mushroom button under idle mode',
          'Break optical safety curtain beam and verify immediate servo drop',
          'Verify fault LED reset sequence requires dual confirmation',
        ],
      },
      {
        id: 'PM-304',
        task: 'AHU Coil Cleaning & Belt Tension',
        assetId: 'AST-203',
        frequency: 'Bi-Weekly',
        assignee: 'Elena Morales',
        estimatedHours: 2.0,
        nextDue: isoOffsetDays(referenceIso, 12),
        lastCompleted: isoOffsetDays(referenceIso, -2),
        checklist: [
          'Replace soiled MERV-13 pre-filters',
          'Measure blower drive belt deflection (target 12 mm)',
          'Flush evaporator drain pan and verify float switch',
        ],
      },
      {
        id: 'PM-305',
        task: 'Infrared Electrical Panel Thermography',
        assetId: 'AST-206',
        frequency: 'Annual',
        assignee: 'Priya Nair',
        estimatedHours: 3.0,
        nextDue: isoOffsetDays(referenceIso, 48),
        lastCompleted: isoOffsetDays(referenceIso, -317),
        checklist: [
          'Verify PPE arc-flash category compliance prior to opening cabinet',
          'Scan busbars, main breaker lugs, and feeder terminations',
          'Flag any hot spot exceeding 15 C above adjacent phase',
        ],
      },
    ],
    workOrders: [
      {
        id: 'WO-1041',
        title: 'Replace hydraulic piston seal kit',
        type: 'Emergency',
        assetId: 'AST-201',
        priority: 'Critical',
        status: 'In Progress',
        assignee: 'Rajesh Kumar',
        dueDate: referenceIso,
        estimatedHours: 4,
        actualHours: 2.5,
        description: 'Oil seepage detected on lower ram gland during Line A stamping run. Replace 90mm seal assembly and pressure-test.',
        completionNotes: '',
        issuedParts: [{ partId: 'PRT-401', name: 'Hydraulic Piston Seal Kit 90mm', qty: 1, unitCost: 48 }],
        createdAt: isoOffsetDays(referenceIso, -1),
      },
      {
        id: 'WO-1042',
        title: 'Diagnose Axis-3 servo thermal fault',
        type: 'Corrective',
        assetId: 'AST-205',
        priority: 'Critical',
        status: 'On Hold',
        assignee: 'Marcus Reed',
        dueDate: isoOffsetDays(referenceIso, -1),
        estimatedHours: 5,
        actualHours: 1.5,
        description: 'Packaging arm halted mid-palletize cycle with overheating code SRVO-065. Inspect gearbox lubrication and brake clearance.',
        completionNotes: 'Waiting for evening line window to replace coupling grease.',
        issuedParts: [],
        createdAt: isoOffsetDays(referenceIso, -2),
      },
      {
        id: 'WO-1043',
        title: 'Inspect bearing vibration spike',
        type: 'Inspection',
        assetId: 'AST-202',
        priority: 'High',
        status: 'Open',
        assignee: 'David Chen',
        dueDate: isoOffsetDays(referenceIso, 2),
        estimatedHours: 2,
        actualHours: 0,
        description: 'Vibration sensor recorded 6.4 mm/s RMS on motor drive end. Perform ultrasound check and confirm shaft alignment.',
        completionNotes: '',
        issuedParts: [],
        createdAt: referenceIso,
      },
      {
        id: 'WO-1044',
        title: 'Quarterly HVAC filter & coil service',
        type: 'Preventive',
        assetId: 'AST-203',
        priority: 'Medium',
        status: 'Open',
        assignee: 'Elena Morales',
        dueDate: isoOffsetDays(referenceIso, 5),
        estimatedHours: 2,
        actualHours: 0,
        description: 'Scheduled air-handler filter bank swap and static pressure log.',
        completionNotes: '',
        sourcePmId: 'PM-304',
        issuedParts: [],
        createdAt: referenceIso,
      },
      {
        id: 'WO-1045',
        title: 'Calibrate RTD steam loop probe',
        type: 'Preventive',
        assetId: 'AST-204',
        priority: 'Medium',
        status: 'Completed',
        assignee: 'Priya Nair',
        dueDate: isoOffsetDays(referenceIso, -3),
        estimatedHours: 1.5,
        actualHours: 1.5,
        description: 'Verify PT100 probe accuracy against reference calibrator across 80-160 C range.',
        completionNotes: 'Replaced probe and verified +/-0.2 C tolerance across all test points.',
        issuedParts: [{ partId: 'PRT-404', name: 'PT100 RTD Temperature Probe', qty: 1, unitCost: 65 }],
        createdAt: isoOffsetDays(referenceIso, -5),
      },
    ],
    parts: [
      { id: 'PRT-401', name: 'Hydraulic Piston Seal Kit 90mm', category: 'Seals & Bearings', qty: 3, minStock: 5, bin: 'B-04', unitCost: 48 },
      { id: 'PRT-402', name: 'SKF 6205-2RS Ball Bearing', category: 'Seals & Bearings', qty: 18, minStock: 10, bin: 'A-12', unitCost: 14 },
      { id: 'PRT-403', name: 'MERV-13 Pleated HVAC Filter', category: 'Filters', qty: 6, minStock: 8, bin: 'C-02', unitCost: 22 },
      { id: 'PRT-404', name: 'PT100 RTD Temperature Probe', category: 'Sensors', qty: 8, minStock: 4, bin: 'D-11', unitCost: 65 },
      { id: 'PRT-405', name: 'ISO VG 68 Gear Oil (20L)', category: 'Lubricants', qty: 4, minStock: 3, bin: 'E-01', unitCost: 92 },
    ],
    technicians: [
      { id: 'TCH-01', name: 'Rajesh Kumar', specialty: 'Mechanical', shift: 'Day (06:00-14:00)', availability: 'On Job' },
      { id: 'TCH-02', name: 'Elena Morales', specialty: 'HVAC', shift: 'Day (06:00-14:00)', availability: 'Available' },
      { id: 'TCH-03', name: 'David Chen', specialty: 'Electrical', shift: 'Swing (14:00-22:00)', availability: 'On Job' },
      { id: 'TCH-04', name: 'Priya Nair', specialty: 'Instrumentation', shift: 'Day (06:00-14:00)', availability: 'Available' },
      { id: 'TCH-05', name: 'Marcus Reed', specialty: 'Robotics', shift: 'Night (22:00-06:00)', availability: 'Off Shift' },
    ],
    activityLog: [
      { id: 'ACT-1', timestamp: `${referenceIso} 08:15`, category: 'work_order', message: 'WO-1041 updated to In Progress by Rajesh Kumar (1x Seal Kit issued).' },
      { id: 'ACT-2', timestamp: `${referenceIso} 07:40`, category: 'pm', message: 'PM-301 flagged Overdue on Rotary Screw Compressor B1.' },
      { id: 'ACT-3', timestamp: `${isoOffsetDays(referenceIso, -1)} 16:20`, category: 'asset', message: 'AST-205 marked Down after Axis-3 servo thermal alarm.' },
      { id: 'ACT-4', timestamp: `${isoOffsetDays(referenceIso, -3)} 13:05`, category: 'work_order', message: 'WO-1045 completed by Priya Nair (PT100 probe calibrated).' },
    ],
  };
}

function escapeHtmlAttr(str: string): string {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function buildCmmsSoftwareHtml(params: {
  title?: string;
  themeMode?: 'light' | 'dark' | 'auto';
  accent?: string;
  secondary?: string;
} = {}): string {
  const appTitle = (params.title || 'PlantPulse CMMS').trim() || 'PlantPulse CMMS';
  const accent = params.accent && /^#[0-9a-fA-F]{6}$/.test(params.accent) ? params.accent : '#2563EB';
  const secondary = params.secondary && /^#[0-9a-fA-F]{6}$/.test(params.secondary) ? params.secondary : '#D97706';
  const startDark = params.themeMode === 'dark';

  const seed = createCmmsSeedData();
  const safeSeedJson = JSON.stringify(seed).replace(/</g, '\\u003c');
  const safeTitle = escapeHtmlAttr(appTitle);

  return `<!DOCTYPE html>
<html lang="en"${startDark ? ' class="dark"' : ''}>
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${safeTitle} — Maintenance &amp; Asset Operations</title>
  <script id="_kmem_shim">try{window.localStorage.getItem('__k');}catch(e){var _m={};try{Object.defineProperty(window,'localStorage',{value:{getItem:function(k){return _m[k]||null;},setItem:function(k,v){_m[k]=String(v);},removeItem:function(k){delete _m[k];},clear:function(){_m={};}},configurable:true});}catch(err){}}</script>
  <style>
    :root {
      --bg: #f1f5f9;
      --surface: #ffffff;
      --surface-alt: #f8fafc;
      --surface-hover: #eef2f6;
      --border: #d8e1ec;
      --border-strong: #cbd5e1;
      --text: #0f172a;
      --text-muted: #475569;
      --accent: ${accent};
      --accent-hover: #1d4ed8;
      --accent-soft: rgba(37, 99, 235, 0.11);
      --amber: ${secondary};
      --amber-soft: rgba(217, 119, 6, 0.13);
      --danger: #dc2626;
      --danger-soft: rgba(220, 38, 38, 0.12);
      --ok: #059669;
      --ok-soft: rgba(5, 150, 105, 0.12);
      --font: -apple-system, BlinkMacSystemFont, "Segoe UI", Inter, Roboto, sans-serif;
      --mono: ui-monospace, SFMono-Regular, "JetBrains Mono", Menlo, Consolas, monospace;
    }
    html.dark {
      --bg: #0b1120;
      --surface: #111827;
      --surface-alt: #161f33;
      --surface-hover: #1d2942;
      --border: #24324a;
      --border-strong: #334563;
      --text: #f1f5f9;
      --text-muted: #94a3b8;
      --accent-soft: rgba(59, 130, 246, 0.18);
      --amber-soft: rgba(245, 158, 11, 0.18);
      --danger-soft: rgba(248, 113, 113, 0.18);
      --ok-soft: rgba(52, 211, 153, 0.18);
    }
    *, *::before, *::after { box-sizing: border-box; margin: 0; padding: 0; }
    html, body { max-width: 100%; overflow-x: hidden; }
    body { font-family: var(--font); background: var(--bg); color: var(--text); min-height: 100vh; line-height: 1.45; }
    button, input, select, textarea { font-family: inherit; font-size: 0.85rem; }
    .mono { font-family: var(--mono); font-variant-numeric: tabular-nums; }
    .nowrap { white-space: nowrap; }

    .shell { display: grid; grid-template-columns: 236px minmax(0, 1fr); min-height: 100vh; width: 100%; }
    .sidebar { background: var(--surface); border-right: 1px solid var(--border); padding: 1.1rem 0.8rem; display: flex; flex-direction: column; gap: 1rem; position: sticky; top: 0; height: 100vh; overflow-y: auto; }
    .brand { display: flex; align-items: center; gap: 0.65rem; padding: 0.15rem 0.35rem; }
    .brand-mark { width: 34px; height: 34px; border-radius: 8px; background: var(--accent); color: #fff; display: grid; place-items: center; font-weight: 800; font-size: 0.9rem; flex-shrink: 0; letter-spacing: -0.02em; }
    .brand-name { font-size: 0.94rem; font-weight: 700; line-height: 1.2; color: var(--text); }
    .brand-sub { font-size: 0.72rem; color: var(--text-muted); }

    .nav-group-label { font-size: 0.68rem; font-weight: 700; text-transform: uppercase; letter-spacing: 0.06em; color: var(--text-muted); padding: 0 0.6rem; margin-bottom: 0.25rem; }
    .nav { display: flex; flex-direction: column; gap: 0.2rem; }
    .nav button { width: 100%; display: flex; align-items: center; justify-content: space-between; gap: 0.5rem; border: 1px solid transparent; background: transparent; color: var(--text-muted); padding: 0.52rem 0.65rem; border-radius: 7px; cursor: pointer; font-weight: 500; text-align: left; transition: background 0.12s, color 0.12s; }
    .nav button:hover { background: var(--surface-alt); color: var(--text); }
    .nav button.active { background: var(--accent-soft); color: var(--accent); font-weight: 600; border-color: rgba(37, 99, 235, 0.22); }
    html.dark .nav button.active { color: #93c5fd; border-color: rgba(147, 197, 253, 0.28); }
    .nav-count { font-family: var(--mono); font-size: 0.72rem; color: var(--text-muted); font-weight: 600; }
    .nav-count.alert { color: var(--danger); }

    .sidebar-foot { margin-top: auto; border-top: 1px solid var(--border); padding-top: 0.85rem; display: flex; flex-direction: column; gap: 0.45rem; font-size: 0.73rem; color: var(--text-muted); }

    .main { display: flex; flex-direction: column; min-width: 0; }
    .topbar { background: var(--surface); border-bottom: 1px solid var(--border); padding: 0.85rem 1.35rem; display: flex; align-items: center; justify-content: space-between; gap: 0.85rem; flex-wrap: wrap; position: sticky; top: 0; z-index: 15; }
    .topbar-left h1 { font-size: 1.15rem; font-weight: 700; letter-spacing: -0.01em; }
    .topbar-left p { font-size: 0.78rem; color: var(--text-muted); margin-top: 0.1rem; }
    .topbar-actions { display: flex; align-items: center; gap: 0.5rem; flex-wrap: wrap; }

    .btn { display: inline-flex; align-items: center; justify-content: center; gap: 0.35rem; border: 1px solid var(--border-strong); background: var(--surface); color: var(--text); padding: 0.44rem 0.78rem; border-radius: 7px; font-weight: 600; font-size: 0.8rem; cursor: pointer; white-space: nowrap; flex-shrink: 0; transition: background 0.12s, border-color 0.12s; }
    .btn:hover { background: var(--surface-hover); }
    .btn-primary { background: var(--accent); border-color: var(--accent); color: #fff; }
    .btn-primary:hover { background: var(--accent-hover); }
    .btn-ok { background: var(--ok); border-color: var(--ok); color: #fff; }
    .btn-ok:hover { filter: brightness(0.94); }
    .btn-danger { color: var(--danger); border-color: rgba(220, 38, 38, 0.3); background: transparent; }
    .btn-danger:hover { background: var(--danger-soft); }
    .btn-sm { padding: 0.28rem 0.55rem; font-size: 0.74rem; border-radius: 6px; }
    .btn-ghost { border-color: transparent; background: transparent; color: var(--text-muted); }
    .btn-ghost:hover { background: var(--surface-alt); color: var(--text); }

    .content { padding: 1.2rem 1.35rem 2.2rem; display: flex; flex-direction: column; gap: 1rem; min-width: 0; }
    .panel { background: var(--surface); border: 1px solid var(--border); border-radius: 10px; padding: 1rem 1.1rem; min-width: 0; }
    .panel-head { display: flex; align-items: center; justify-content: space-between; gap: 0.75rem; margin-bottom: 0.75rem; flex-wrap: wrap; }
    .panel-title { font-size: 0.86rem; font-weight: 700; color: var(--text); }
    .panel-sub { font-size: 0.75rem; color: var(--text-muted); }

    .kpi-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(168px, 1fr)); gap: 0.8rem; }
    .kpi-card { background: var(--surface); border: 1px solid var(--border); border-radius: 10px; padding: 0.9rem 1rem; }
    .kpi-label { font-size: 0.73rem; font-weight: 600; color: var(--text-muted); text-transform: uppercase; letter-spacing: 0.04em; }
    .kpi-val { font-size: 1.65rem; font-weight: 800; font-family: var(--mono); font-variant-numeric: tabular-nums; margin-top: 0.22rem; line-height: 1.15; }
    .kpi-val.crit { color: var(--danger); }
    .kpi-val.warn { color: var(--amber); }
    .kpi-val.ok { color: var(--ok); }
    .kpi-note { font-size: 0.74rem; color: var(--text-muted); margin-top: 0.2rem; }

    .grid-2 { display: grid; grid-template-columns: minmax(0, 1.35fr) minmax(0, 1fr); gap: 0.9rem; }
    .toolbar { display: flex; align-items: center; gap: 0.55rem; flex-wrap: wrap; margin-bottom: 0.85rem; }
    .input, .select, .textarea { background: var(--surface-alt); border: 1px solid var(--border-strong); color: var(--text); border-radius: 7px; padding: 0.45rem 0.68rem; outline: none; font-size: 0.82rem; }
    .input:focus, .select:focus, .textarea:focus { border-color: var(--accent); box-shadow: 0 0 0 2px var(--accent-soft); }
    .textarea { resize: vertical; min-height: 70px; width: 100%; }

    .segmented { display: inline-flex; border: 1px solid var(--border-strong); border-radius: 7px; overflow: hidden; background: var(--surface-alt); flex-shrink: 0; }
    .segmented button { border: none; background: transparent; color: var(--text-muted); padding: 0.36rem 0.68rem; font-size: 0.76rem; font-weight: 600; cursor: pointer; white-space: nowrap; }
    .segmented button.active { background: var(--surface); color: var(--text); box-shadow: inset 0 0 0 1px var(--border); }

    .table-wrap { width: 100%; overflow-x: auto; border: 1px solid var(--border); border-radius: 8px; }
    table { width: 100%; border-collapse: collapse; min-width: 780px; }
    th, td { text-align: left; padding: 0.64rem 0.8rem; border-bottom: 1px solid var(--border); font-size: 0.81rem; vertical-align: middle; }
    th { font-size: 0.7rem; font-weight: 700; text-transform: uppercase; letter-spacing: 0.05em; color: var(--text-muted); background: var(--surface-alt); white-space: nowrap; }
    tr:last-child td { border-bottom: none; }
    tbody tr:hover td { background: var(--surface-hover); }
    .row-actions { display: inline-flex; align-items: center; gap: 0.32rem; white-space: nowrap; }

    .status-tag { display: inline-flex; align-items: center; gap: 0.3rem; border: 1px solid var(--border-strong); border-radius: 5px; padding: 0.16rem 0.48rem; font-size: 0.72rem; font-weight: 600; white-space: nowrap; background: var(--surface-alt); color: var(--text); }
    button.status-tag { cursor: pointer; }
    .status-crit { background: var(--danger-soft); color: var(--danger); border-color: rgba(220, 38, 38, 0.25); }
    .status-warn { background: var(--amber-soft); color: #b45309; border-color: rgba(217, 119, 6, 0.28); }
    .status-ok { background: var(--ok-soft); color: var(--ok); border-color: rgba(5, 150, 105, 0.25); }
    .status-info { background: var(--accent-soft); color: var(--accent); border-color: rgba(37, 99, 235, 0.25); }
    html.dark .status-warn { color: #fcd34d; }
    html.dark .status-info { color: #93c5fd; }
    html.dark .status-crit { color: #fca5a5; }
    html.dark .status-ok { color: #6ee7b7; }

    .meta-line { font-size: 0.73rem; color: var(--text-muted); }
    .overdue-text { color: var(--danger); font-weight: 700; }

    /* Work Order Kanban Board */
    .board { display: grid; grid-template-columns: repeat(4, minmax(220px, 1fr)); gap: 0.75rem; overflow-x: auto; padding-bottom: 0.25rem; }
    .board-col { background: var(--surface-alt); border: 1px solid var(--border); border-radius: 9px; padding: 0.7rem; display: flex; flex-direction: column; gap: 0.6rem; min-height: 280px; }
    .board-col-head { display: flex; align-items: center; justify-content: space-between; font-size: 0.76rem; font-weight: 700; text-transform: uppercase; letter-spacing: 0.04em; color: var(--text-muted); padding-bottom: 0.35rem; border-bottom: 1px solid var(--border); }
    .wo-card { background: var(--surface); border: 1px solid var(--border); border-radius: 8px; padding: 0.7rem; display: flex; flex-direction: column; gap: 0.45rem; }
    .wo-card-title { font-size: 0.82rem; font-weight: 600; color: var(--text); }
    .wo-card-foot { display: flex; align-items: center; justify-content: space-between; gap: 0.4rem; padding-top: 0.35rem; border-top: 1px solid var(--border); }

    /* PM Timeline View */
    .timeline-group { margin-bottom: 0.9rem; }
    .timeline-group:last-child { margin-bottom: 0; }
    .timeline-head { font-size: 0.74rem; font-weight: 700; text-transform: uppercase; letter-spacing: 0.05em; color: var(--text-muted); margin-bottom: 0.45rem; display: flex; justify-content: space-between; }
    .pm-item { border: 1px solid var(--border); background: var(--surface-alt); border-radius: 8px; padding: 0.75rem 0.85rem; display: flex; align-items: center; justify-content: space-between; gap: 0.75rem; flex-wrap: wrap; margin-bottom: 0.45rem; }

    /* Action Queue & Activity Feed */
    .list-stack { display: flex; flex-direction: column; gap: 0.5rem; }
    .list-row { display: flex; align-items: center; justify-content: space-between; gap: 0.65rem; padding: 0.6rem 0.72rem; border: 1px solid var(--border); border-radius: 7px; background: var(--surface-alt); font-size: 0.8rem; }

    /* Modal & Drawer */
    .backdrop { position: fixed; inset: 0; background: rgba(9, 11, 18, 0.56); display: none; align-items: center; justify-content: center; padding: 1rem; z-index: 60; }
    .backdrop.open { display: flex; }
    .backdrop.drawer-mode { justify-content: flex-end; padding: 0; }
    .modal { width: 100%; max-width: 580px; max-height: 92vh; overflow-y: auto; background: var(--surface); border: 1px solid var(--border-strong); border-radius: 12px; padding: 1.2rem; display: flex; flex-direction: column; gap: 0.9rem; box-shadow: 0 20px 50px rgba(0,0,0,0.28); }
    .drawer { width: min(500px, 100vw); height: 100vh; overflow-y: auto; background: var(--surface); border-left: 1px solid var(--border-strong); padding: 1.25rem; display: flex; flex-direction: column; gap: 1rem; box-shadow: -12px 0 40px rgba(0,0,0,0.22); }
    .modal-head { display: flex; align-items: flex-start; justify-content: space-between; gap: 0.75rem; border-bottom: 1px solid var(--border); padding-bottom: 0.65rem; }
    .modal-head h2 { font-size: 1.02rem; font-weight: 700; }
    .form-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 0.7rem; }
    .field { display: flex; flex-direction: column; gap: 0.25rem; }
    .field.full { grid-column: 1 / -1; }
    .field label { font-size: 0.74rem; font-weight: 600; color: var(--text-muted); }
    .modal-foot { display: flex; align-items: center; justify-content: flex-end; gap: 0.5rem; border-top: 1px solid var(--border); padding-top: 0.75rem; }

    .spec-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 0.6rem; background: var(--surface-alt); border: 1px solid var(--border); border-radius: 8px; padding: 0.75rem; font-size: 0.79rem; }
    .spec-label { font-size: 0.69rem; color: var(--text-muted); text-transform: uppercase; letter-spacing: 0.04em; font-weight: 600; }
    .checklist-item { display: flex; align-items: flex-start; gap: 0.5rem; padding: 0.45rem 0.6rem; border: 1px solid var(--border); border-radius: 6px; background: var(--surface-alt); font-size: 0.81rem; cursor: pointer; }
    .empty { padding: 2rem 1rem; text-align: center; color: var(--text-muted); font-size: 0.84rem; }
    .qty-ctrl { display: inline-flex; align-items: center; gap: 0.3rem; }

    .toast { position: fixed; right: 1rem; bottom: 1rem; background: #0f172a; color: #f8fafc; padding: 0.62rem 0.9rem; border-radius: 8px; font-size: 0.8rem; font-weight: 500; box-shadow: 0 8px 24px rgba(0,0,0,0.28); display: none; z-index: 90; }
    .toast.show { display: block; }

    @media (max-width: 960px) {
      .shell { grid-template-columns: minmax(0, 1fr); }
      .sidebar { position: static; height: auto; border-right: none; border-bottom: 1px solid var(--border); padding: 0.85rem 1rem; }
      .nav { flex-direction: row; flex-wrap: wrap; }
      .nav button { width: auto; }
      .sidebar-foot { flex-direction: row; flex-wrap: wrap; align-items: center; justify-content: space-between; margin-top: 0; }
      .grid-2 { grid-template-columns: minmax(0, 1fr); }
      .form-grid { grid-template-columns: minmax(0, 1fr); }
    }
  </style>
</head>
<body>
  <div class="shell">
    <aside class="sidebar">
      <div class="brand">
        <div class="brand-mark" id="brandMark">CM</div>
        <div>
          <div class="brand-name" id="brandName">${safeTitle}</div>
          <div class="brand-sub">Industrial CMMS Suite</div>
        </div>
      </div>
      <div>
        <div class="nav-group-label">Maintenance</div>
        <nav class="nav" id="sidebarNav" aria-label="CMMS modules"></nav>
      </div>
      <div class="sidebar-foot">
        <span>Data saved locally in browser storage.</span>
        <div style="display:flex;gap:0.4rem;flex-wrap:wrap;">
          <button type="button" class="btn btn-sm" id="exportJsonBtn">Backup JSON</button>
          <button type="button" class="btn btn-sm" id="resetBtn">Reset Demo</button>
        </div>
      </div>
    </aside>

    <main class="main">
      <header class="topbar">
        <div class="topbar-left">
          <h1 id="pageTitle">${safeTitle}</h1>
          <p id="pageSubtitle">Equipment tracking, preventive maintenance scheduling, and work orders</p>
        </div>
        <div class="topbar-actions" id="topbarActions"></div>
      </header>
      <div class="content" id="viewRoot"></div>
    </main>
  </div>

  <div class="backdrop" id="modalBackdrop" role="dialog" aria-modal="true" aria-labelledby="modalTitle">
    <div id="modalContainer"></div>
  </div>
  <div class="toast" id="toast" role="status" aria-live="polite"></div>

  <script>
    (function () {
      var SEED = ${safeSeedJson};
      var STORAGE_KEY = 'vesper_cmms_suite_v2';
      var THEME_KEY = 'vesper_cmms_theme_v2';
      var FREQUENCIES = ['Daily', 'Weekly', 'Bi-Weekly', 'Monthly', 'Quarterly', 'Annual'];
      var ASSET_CATEGORIES = ['Production', 'HVAC', 'Electrical', 'Pneumatics', 'Utilities', 'Packaging'];
      var WO_STATUSES = ['Open', 'In Progress', 'On Hold', 'Completed'];
      var WO_TYPES = ['Corrective', 'Preventive', 'Emergency', 'Inspection'];
      var WO_PRIORITIES = ['Critical', 'High', 'Medium', 'Low'];
      var PART_CATEGORIES = ['Seals & Bearings', 'Filters', 'Electrical', 'Sensors', 'Lubricants'];

      var activeView = 'overview';
      var woDisplayMode = 'table'; // 'table' | 'board'
      var pmDisplayMode = 'table'; // 'table' | 'timeline'
      var filters = {
        assets: { q: '', health: 'ALL', category: 'ALL' },
        pm: { q: '', status: 'ALL', frequency: 'ALL' },
        wo: { q: '', status: 'ALL', priority: 'ALL', type: 'ALL' },
        parts: { q: '', category: 'ALL' },
        techs: { q: '', availability: 'ALL' }
      };

      function byId(id) { return document.getElementById(id); }
      function esc(v) {
        return String(v == null ? '' : v)
          .replace(/&/g, '&amp;').replace(/</g, '&lt;')
          .replace(/>/g, '&gt;').replace(/"/g, '&quot;');
      }
      function todayIso() {
        var d = new Date();
        return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
      }
      function nowStamp() {
        var d = new Date();
        return todayIso() + ' ' + String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');
      }
      function daysBetween(fromIso, toIso) {
        var a = Date.parse(fromIso + 'T00:00:00Z');
        var b = Date.parse(toIso + 'T00:00:00Z');
        if (isNaN(a) || isNaN(b)) return 999;
        return Math.round((b - a) / 86400000);
      }
      function computeNextDue(iso, freq) {
        var m = /^(\\d{4})-(\\d{2})-(\\d{2})$/.exec(String(iso || '').trim());
        var dt = m ? new Date(Date.UTC(+m[1], +m[2] - 1, +m[3])) : new Date();
        var origDay = dt.getUTCDate();
        if (freq === 'Daily') dt.setUTCDate(dt.getUTCDate() + 1);
        else if (freq === 'Weekly') dt.setUTCDate(dt.getUTCDate() + 7);
        else if (freq === 'Bi-Weekly') dt.setUTCDate(dt.getUTCDate() + 14);
        else if (freq === 'Monthly' || freq === 'Quarterly' || freq === 'Annual') {
          dt.setUTCDate(1);
          if (freq === 'Annual') dt.setUTCFullYear(dt.getUTCFullYear() + 1);
          else dt.setUTCMonth(dt.getUTCMonth() + (freq === 'Quarterly' ? 3 : 1));
          var last = new Date(Date.UTC(dt.getUTCFullYear(), dt.getUTCMonth() + 1, 0)).getUTCDate();
          dt.setUTCDate(Math.min(origDay, last));
        }
        return dt.getUTCFullYear() + '-' + String(dt.getUTCMonth() + 1).padStart(2, '0') + '-' + String(dt.getUTCDate()).padStart(2, '0');
      }
      function clone(obj) { return JSON.parse(JSON.stringify(obj)); }

      function loadState() {
        try {
          var raw = localStorage.getItem(STORAGE_KEY);
          if (!raw) return clone(SEED);
          var parsed = JSON.parse(raw);
          if (!parsed || !Array.isArray(parsed.assets) || !Array.isArray(parsed.workOrders) || !Array.isArray(parsed.pmSchedules)) {
            return clone(SEED);
          }
          parsed.parts = Array.isArray(parsed.parts) ? parsed.parts : clone(SEED.parts);
          parsed.technicians = Array.isArray(parsed.technicians) ? parsed.technicians : clone(SEED.technicians);
          parsed.activityLog = Array.isArray(parsed.activityLog) ? parsed.activityLog : [];
          return parsed;
        } catch (e) {
          return clone(SEED);
        }
      }

      var state = loadState();
      try {
        var savedTheme = localStorage.getItem(THEME_KEY);
        if (savedTheme === 'dark') document.documentElement.classList.add('dark');
        if (savedTheme === 'light') document.documentElement.classList.remove('dark');
      } catch (e) {}

      function save() {
        try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); } catch (e) {}
      }
      function logActivity(category, message) {
        state.activityLog.unshift({ id: 'ACT-' + Date.now(), timestamp: nowStamp(), category: category, message: message });
        state.activityLog = state.activityLog.slice(0, 25);
      }
      function toast(msg) {
        var el = byId('toast');
        el.textContent = msg;
        el.classList.add('show');
        clearTimeout(toast._t);
        toast._t = setTimeout(function () { el.classList.remove('show'); }, 2400);
      }
      function findAsset(id) { return state.assets.find(function (a) { return a.id === id; }); }
      function assetName(id) { var a = findAsset(id); return a ? a.name : id; }
      function pmStatus(pm) {
        var diff = daysBetween(todayIso(), pm.nextDue);
        if (diff < 0) return 'Overdue';
        if (diff <= 7) return 'Due Soon';
        return 'Scheduled';
      }
      function isWoOverdue(wo) {
        return wo.status !== 'Completed' && daysBetween(todayIso(), wo.dueDate) < 0;
      }
      function tagClass(val) {
        var s = String(val || '').toLowerCase();
        if (/critical|down|overdue|emergency/.test(s)) return 'status-tag status-crit';
        if (/high|needs service|due soon|on hold|off shift/.test(s)) return 'status-tag status-warn';
        if (/operational|completed|available/.test(s)) return 'status-tag status-ok';
        if (/in progress|preventive|scheduled/.test(s)) return 'status-tag status-info';
        return 'status-tag';
      }
      function nextId(prefix, list) {
        var max = 100;
        list.forEach(function (item) {
          var m = /(\\d+)$/.exec(String(item.id || ''));
          if (m && +m[1] > max) max = +m[1];
        });
        return prefix + '-' + (max + 1);
      }
      function downloadFile(name, content, type) {
        var blob = new Blob([content], { type: type });
        var a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = name;
        a.click();
        setTimeout(function () { URL.revokeObjectURL(a.href); }, 500);
      }
      function exportCsv(filename, cols, rows) {
        var csv = [cols.map(function (c) { return c.label; }).join(',')].concat(rows.map(function (r) {
          return cols.map(function (c) {
            var v = c.get ? c.get(r) : r[c.key];
            return '"' + String(v == null ? '' : v).replace(/"/g, '""') + '"';
          }).join(',');
        })).join('\\n');
        downloadFile(filename, csv, 'text/csv;charset=utf-8;');
        toast('Exported ' + rows.length + ' rows to ' + filename);
      }

      /* ─── Navigation & Topbar ─── */
      function renderNav() {
        var openWos = state.workOrders.filter(function (w) { return w.status !== 'Completed'; }).length;
        var overduePms = state.pmSchedules.filter(function (p) { return pmStatus(p) === 'Overdue'; }).length;
        var lowParts = state.parts.filter(function (p) { return Number(p.qty) <= Number(p.minStock); }).length;
        var items = [
          { id: 'overview', label: 'Overview', count: '' },
          { id: 'wo', label: 'Work Orders', count: openWos, alert: state.workOrders.some(isWoOverdue) },
          { id: 'assets', label: 'Equipment', count: state.assets.length },
          { id: 'pm', label: 'PM Schedules', count: overduePms ? (overduePms + ' due') : state.pmSchedules.length, alert: overduePms > 0 },
          { id: 'parts', label: 'Spare Parts', count: lowParts ? (lowParts + ' low') : state.parts.length, alert: lowParts > 0 },
          { id: 'techs', label: 'Technicians', count: state.technicians.length }
        ];
        byId('sidebarNav').innerHTML = items.map(function (it) {
          return '<button type="button" data-nav="' + it.id + '" class="' + (activeView === it.id ? 'active' : '') + '"><span>' + it.label + '</span>'
            + (it.count !== '' ? '<span class="nav-count' + (it.alert ? ' alert' : '') + '">' + it.count + '</span>' : '')
            + '</button>';
        }).join('');
        Array.prototype.forEach.call(document.querySelectorAll('[data-nav]'), function (btn) {
          btn.addEventListener('click', function () {
            activeView = btn.getAttribute('data-nav');
            render();
          });
        });
      }

      function renderTopbar() {
        var meta = {
          overview: ['Operations Overview', 'Live maintenance health, overdue PM alerts, and recent shop floor activity'],
          wo: ['Work Orders', 'Create, edit, filter, assign, issue spare parts, and complete maintenance jobs'],
          assets: ['Equipment Tracking', 'Central asset register with specs, runtime meters, criticality, and linked history'],
          pm: ['Preventive Maintenance', 'Recurring inspection schedules with checklists, WO dispatch, and auto-rescheduling'],
          parts: ['Spare Parts Inventory', 'Storeroom stock levels, reorder thresholds, bin locations, and unit costs'],
          techs: ['Technicians', 'Crew roster, shifts, availability, and live active workload calculation']
        }[activeView];
        byId('pageTitle').textContent = meta[0];
        byId('pageSubtitle').textContent = meta[1];

        var actHtml = '<button type="button" class="btn" id="themeBtn">' + (document.documentElement.classList.contains('dark') ? 'Light Mode' : 'Dark Mode') + '</button>';
        if (activeView !== 'overview') {
          actHtml += '<button type="button" class="btn" id="csvBtn">Export CSV</button>';
        }
        if (activeView === 'wo' || activeView === 'overview') {
          actHtml += '<button type="button" class="btn btn-primary" id="primaryCta">+ New Work Order</button>';
        } else if (activeView === 'assets') {
          actHtml += '<button type="button" class="btn btn-primary" id="primaryCta">+ Add Equipment</button>';
        } else if (activeView === 'pm') {
          actHtml += '<button type="button" class="btn btn-primary" id="primaryCta">+ Schedule PM</button>';
        } else if (activeView === 'parts') {
          actHtml += '<button type="button" class="btn btn-primary" id="primaryCta">+ Add Part</button>';
        } else if (activeView === 'techs') {
          actHtml += '<button type="button" class="btn btn-primary" id="primaryCta">+ Add Technician</button>';
        }
        byId('topbarActions').innerHTML = actHtml;

        byId('themeBtn').addEventListener('click', function () {
          document.documentElement.classList.toggle('dark');
          try { localStorage.setItem(THEME_KEY, document.documentElement.classList.contains('dark') ? 'dark' : 'light'); } catch (e) {}
          renderTopbar();
        });
        var csvBtn = byId('csvBtn');
        if (csvBtn) csvBtn.addEventListener('click', handleCsvExport);
        var cta = byId('primaryCta');
        if (cta) {
          cta.addEventListener('click', function () {
            if (activeView === 'assets') openAssetModal(null);
            else if (activeView === 'pm') openPmModal(null);
            else if (activeView === 'parts') openPartModal(null);
            else if (activeView === 'techs') openTechModal(null);
            else openWoModal(null);
          });
        }
      }

      /* ─── Overview View ─── */
      function renderOverview(root) {
        var openWos = state.workOrders.filter(function (w) { return w.status !== 'Completed'; });
        var critWos = openWos.filter(function (w) { return w.priority === 'Critical'; }).length;
        var overdueWos = openWos.filter(isWoOverdue).length;
        var healthy = state.assets.filter(function (a) { return a.health === 'Operational'; }).length;
        var downCount = state.assets.filter(function (a) { return a.health === 'Down'; }).length;
        var overduePms = state.pmSchedules.filter(function (p) { return pmStatus(p) === 'Overdue'; }).length;
        var dueSoonPms = state.pmSchedules.filter(function (p) { return pmStatus(p) === 'Due Soon'; }).length;
        var lowParts = state.parts.filter(function (p) { return Number(p.qty) <= Number(p.minStock); }).length;
        var hoursLogged = state.workOrders.reduce(function (s, w) { return s + Number(w.actualHours || 0); }, 0);

        var woCounts = WO_STATUSES.map(function (st) {
          return { label: st, val: state.workOrders.filter(function (w) { return w.status === st; }).length };
        });
        var maxWo = Math.max.apply(null, woCounts.map(function (c) { return c.val; }).concat([1]));
        var woSvg = woCounts.map(function (c, i) {
          var y = 8 + i * 30;
          var barW = Math.round((c.val / maxWo) * 200);
          var fill = c.label === 'Completed' ? '#059669' : c.label === 'On Hold' ? '#d97706' : c.label === 'In Progress' ? '#2563eb' : '#64748b';
          return '<text x="0" y="' + (y + 13) + '" fill="currentColor" font-size="11.5" opacity="0.82">' + esc(c.label) + '</text>'
            + '<rect x="96" y="' + (y + 2) + '" width="200" height="14" rx="4" fill="var(--surface-alt)" stroke="var(--border)" />'
            + '<rect x="96" y="' + (y + 2) + '" width="' + (c.val ? Math.max(8, barW) : 0) + '" height="14" rx="4" fill="' + fill + '" />'
            + '<text x="308" y="' + (y + 13) + '" fill="currentColor" font-size="11.5" font-weight="700" font-family="monospace">' + c.val + '</text>';
        }).join('');

        var urgentPms = state.pmSchedules.filter(function (p) { return pmStatus(p) !== 'Scheduled'; });
        var urgentWos = openWos.filter(function (w) { return w.priority === 'Critical' || isWoOverdue(w); });

        root.innerHTML = ''
          + '<div class="kpi-grid">'
          + '  <div class="kpi-card"><div class="kpi-label">Open Work Orders</div><div class="kpi-val' + (critWos ? ' crit' : '') + '">' + openWos.length + '</div><div class="kpi-note">' + critWos + ' critical · ' + overdueWos + ' overdue</div></div>'
          + '  <div class="kpi-card"><div class="kpi-label">Assets Operational</div><div class="kpi-val' + (downCount ? ' warn' : ' ok') + '">' + healthy + '/' + state.assets.length + '</div><div class="kpi-note">' + downCount + ' down for repair</div></div>'
          + '  <div class="kpi-card"><div class="kpi-label">PM Attention Needed</div><div class="kpi-val' + (overduePms ? ' crit' : dueSoonPms ? ' warn' : ' ok') + '">' + (overduePms + dueSoonPms) + '</div><div class="kpi-note">' + overduePms + ' overdue · ' + dueSoonPms + ' due in 7d</div></div>'
          + '  <div class="kpi-card"><div class="kpi-label">Low-Stock Parts</div><div class="kpi-val' + (lowParts ? ' warn' : ' ok') + '">' + lowParts + '</div><div class="kpi-note">' + hoursLogged.toFixed(1) + ' hrs logged across WOs</div></div>'
          + '</div>'
          + '<div class="grid-2">'
          + '  <div class="panel">'
          + '    <div class="panel-head"><div><div class="panel-title">Work Order Status Breakdown</div><div class="panel-sub">Click Work Orders in the sidebar to edit or switch to Board view</div></div><button class="btn btn-sm" id="ovGoWo">Open Queue</button></div>'
          + '    <svg viewBox="0 0 340 132" style="width:100%;height:auto;" role="img" aria-label="Work order status distribution">' + woSvg + '</svg>'
          + '  </div>'
          + '  <div class="panel">'
          + '    <div class="panel-head"><div><div class="panel-title">Priority Action Queue</div><div class="panel-sub">Critical jobs &amp; PMs due within 7 days</div></div></div>'
          + '    <div class="list-stack" id="actionQueue">'
          + (urgentWos.length === 0 && urgentPms.length === 0
            ? '<div class="empty" style="padding:1rem;">All critical work orders and PM schedules are on track.</div>'
            : urgentWos.map(function (w) {
                return '<div class="list-row"><div><strong>' + esc(w.id) + ' · ' + esc(w.title) + '</strong><div class="meta-line">' + esc(assetName(w.assetId)) + ' · Due ' + esc(w.dueDate) + (isWoOverdue(w) ? ' (Overdue)' : '') + '</div></div><button class="btn btn-sm" data-open-wo="' + esc(w.id) + '">Manage</button></div>';
              }).join('')
              + urgentPms.map(function (p) {
                return '<div class="list-row"><div><strong>' + esc(p.id) + ' · ' + esc(p.task) + '</strong><div class="meta-line">' + esc(assetName(p.assetId)) + ' · ' + esc(p.frequency) + ' · Next ' + esc(p.nextDue) + '</div></div><button class="btn btn-sm btn-primary" data-dispatch-pm="' + esc(p.id) + '">Create WO</button></div>';
              }).join(''))
          + '    </div>'
          + '  </div>'
          + '</div>'
          + '<div class="panel">'
          + '  <div class="panel-head"><div><div class="panel-title">Recent Maintenance Activity</div><div class="panel-sub">Auto-logged as you update assets, schedules, work orders, and parts</div></div></div>'
          + '  <div class="list-stack">'
          + (state.activityLog.slice(0, 6).map(function (a) {
              return '<div class="list-row"><span>' + esc(a.message) + '</span><span class="meta-line mono">' + esc(a.timestamp) + '</span></div>';
            }).join('') || '<div class="empty" style="padding:1rem;">No activity logged yet.</div>')
          + '  </div>'
          + '</div>';

        byId('ovGoWo').addEventListener('click', function () { activeView = 'wo'; render(); });
        bindQuickActionButtons(root);
      }

      /* ─── Equipment Tracking View ─── */
      function getFilteredAssets() {
        var f = filters.assets;
        var q = f.q.toLowerCase();
        return state.assets.filter(function (a) {
          if (f.health !== 'ALL' && a.health !== f.health) return false;
          if (f.category !== 'ALL' && a.category !== f.category) return false;
          if (!q) return true;
          return (a.id + ' ' + a.name + ' ' + a.location + ' ' + a.manufacturer + ' ' + a.model + ' ' + a.serialNumber).toLowerCase().includes(q);
        });
      }

      function renderAssets(root) {
        var f = filters.assets;
        var rows = getFilteredAssets();
        root.innerHTML = ''
          + '<div class="panel">'
          + '  <div class="toolbar">'
          + '    <input class="input" id="assetSearch" type="search" style="flex:1;min-width:190px;" placeholder="Search equipment name, tag, serial #, or location..." value="' + esc(f.q) + '" />'
          + '    <select class="select" id="assetCat"><option value="ALL">All Categories</option>' + ASSET_CATEGORIES.map(function (c) { return '<option value="' + c + '"' + (f.category === c ? ' selected' : '') + '>' + c + '</option>'; }).join('') + '</select>'
          + '    <select class="select" id="assetHealth"><option value="ALL">All Health States</option>' + ['Operational', 'Needs Service', 'Down'].map(function (h) { return '<option value="' + h + '"' + (f.health === h ? ' selected' : '') + '>' + h + '</option>'; }).join('') + '</select>'
          + '  </div>'
          + (rows.length === 0 ? '<div class="empty">No equipment matches your filters.</div>'
            : '<div class="table-wrap"><table><thead><tr><th>Asset Tag</th><th>Equipment</th><th>Location</th><th>Criticality</th><th>Health</th><th>Meter Hrs</th><th>Linked</th><th>Last Serviced</th><th>Actions</th></tr></thead><tbody>'
              + rows.map(function (a) {
                var openWos = state.workOrders.filter(function (w) { return w.assetId === a.id && w.status !== 'Completed'; }).length;
                var pmCount = state.pmSchedules.filter(function (p) { return p.assetId === a.id; }).length;
                return '<tr>'
                  + '<td class="mono nowrap"><strong>' + esc(a.id) + '</strong></td>'
                  + '<td><strong>' + esc(a.name) + '</strong><div class="meta-line">' + esc(a.manufacturer) + ' ' + esc(a.model) + ' · ' + esc(a.category) + '</div></td>'
                  + '<td>' + esc(a.location) + '</td>'
                  + '<td><span class="' + tagClass(a.criticality) + '">' + esc(a.criticality) + '</span></td>'
                  + '<td><button type="button" class="' + tagClass(a.health) + '" data-cycle-asset="' + esc(a.id) + '" title="Click to cycle health state">' + esc(a.health) + '</button></td>'
                  + '<td class="mono nowrap">' + Number(a.runtimeHours || 0).toLocaleString() + '</td>'
                  + '<td class="mono nowrap">' + openWos + ' WO · ' + pmCount + ' PM</td>'
                  + '<td class="mono nowrap">' + esc(a.lastServiced || '—') + '</td>'
                  + '<td><div class="row-actions"><button type="button" class="btn btn-sm" data-inspect-asset="' + esc(a.id) + '">Inspect</button><button type="button" class="btn btn-sm" data-edit-asset="' + esc(a.id) + '">Edit</button><button type="button" class="btn btn-sm btn-danger" data-del-asset="' + esc(a.id) + '">Del</button></div></td>'
                  + '</tr>';
              }).join('')
              + '</tbody></table></div>')
          + '</div>';

        byId('assetSearch').addEventListener('input', function (e) { filters.assets.q = e.target.value; renderAssets(root); byId('assetSearch').focus(); byId('assetSearch').setSelectionRange(filters.assets.q.length, filters.assets.q.length); });
        byId('assetCat').addEventListener('change', function (e) { filters.assets.category = e.target.value; renderAssets(root); });
        byId('assetHealth').addEventListener('change', function (e) { filters.assets.health = e.target.value; renderAssets(root); });

        Array.prototype.forEach.call(root.querySelectorAll('[data-cycle-asset]'), function (btn) {
          btn.addEventListener('click', function () {
            var a = findAsset(btn.getAttribute('data-cycle-asset'));
            if (!a) return;
            var cycle = ['Operational', 'Needs Service', 'Down'];
            a.health = cycle[(cycle.indexOf(a.health) + 1) % cycle.length];
            logActivity('asset', a.id + ' (' + a.name + ') health set to ' + a.health + '.');
            save(); render(); toast(a.id + ' → ' + a.health);
          });
        });
        Array.prototype.forEach.call(root.querySelectorAll('[data-inspect-asset]'), function (btn) {
          btn.addEventListener('click', function () { openAssetDrawer(btn.getAttribute('data-inspect-asset')); });
        });
        Array.prototype.forEach.call(root.querySelectorAll('[data-edit-asset]'), function (btn) {
          btn.addEventListener('click', function () { openAssetModal(findAsset(btn.getAttribute('data-edit-asset'))); });
        });
        Array.prototype.forEach.call(root.querySelectorAll('[data-del-asset]'), function (btn) {
          btn.addEventListener('click', function () {
            var id = btn.getAttribute('data-del-asset');
            var a = findAsset(id);
            state.assets = state.assets.filter(function (x) { return x.id !== id; });
            if (a) logActivity('asset', 'Removed equipment ' + a.id + ' (' + a.name + ').');
            save(); render(); toast('Deleted ' + id);
          });
        });
      }

      /* ─── Preventive Maintenance Scheduling View ─── */
      function getFilteredPms() {
        var f = filters.pm;
        var q = f.q.toLowerCase();
        return state.pmSchedules.filter(function (p) {
          var st = pmStatus(p);
          if (f.status !== 'ALL' && st !== f.status) return false;
          if (f.frequency !== 'ALL' && p.frequency !== f.frequency) return false;
          if (!q) return true;
          return (p.id + ' ' + p.task + ' ' + assetName(p.assetId) + ' ' + p.assignee).toLowerCase().includes(q);
        });
      }

      function renderPm(root) {
        var f = filters.pm;
        var rows = getFilteredPms().sort(function (a, b) { return a.nextDue.localeCompare(b.nextDue); });
        var html = '<div class="panel">'
          + '  <div class="toolbar">'
          + '    <input class="input" id="pmSearch" type="search" style="flex:1;min-width:190px;" placeholder="Search PM task, equipment, or technician..." value="' + esc(f.q) + '" />'
          + '    <select class="select" id="pmFreq"><option value="ALL">All Frequencies</option>' + FREQUENCIES.map(function (fr) { return '<option value="' + fr + '"' + (f.frequency === fr ? ' selected' : '') + '>' + fr + '</option>'; }).join('') + '</select>'
          + '    <select class="select" id="pmStat"><option value="ALL">All Due States</option>' + ['Overdue', 'Due Soon', 'Scheduled'].map(function (s) { return '<option value="' + s + '"' + (f.status === s ? ' selected' : '') + '>' + s + '</option>'; }).join('') + '</select>'
          + '    <div class="segmented"><button type="button" id="pmViewTable" class="' + (pmDisplayMode === 'table' ? 'active' : '') + '">Table</button><button type="button" id="pmViewTimeline" class="' + (pmDisplayMode === 'timeline' ? 'active' : '') + '">Due Timeline</button></div>'
          + '  </div>';

        if (rows.length === 0) {
          html += '<div class="empty">No preventive schedules match your filter.</div></div>';
        } else if (pmDisplayMode === 'table') {
          html += '<div class="table-wrap"><table><thead><tr><th>PM #</th><th>Task &amp; Checklist</th><th>Equipment</th><th>Frequency</th><th>Technician</th><th>Status</th><th>Next Due</th><th>Actions</th></tr></thead><tbody>'
            + rows.map(function (p) {
              var st = pmStatus(p);
              return '<tr>'
                + '<td class="mono nowrap"><strong>' + esc(p.id) + '</strong></td>'
                + '<td><strong>' + esc(p.task) + '</strong><div class="meta-line">' + (p.checklist ? p.checklist.length : 0) + ' checklist steps · ' + esc(p.estimatedHours || 1) + 'h est.</div></td>'
                + '<td>' + esc(assetName(p.assetId)) + '</td>'
                + '<td class="nowrap">' + esc(p.frequency) + '</td>'
                + '<td class="nowrap">' + esc(p.assignee) + '</td>'
                + '<td><span class="' + tagClass(st) + '">' + esc(st) + '</span></td>'
                + '<td class="mono nowrap' + (st === 'Overdue' ? ' overdue-text' : '') + '">' + esc(p.nextDue) + '</td>'
                + '<td><div class="row-actions">'
                + '  <button type="button" class="btn btn-sm btn-ok" data-complete-pm="' + esc(p.id) + '">Complete</button>'
                + '  <button type="button" class="btn btn-sm btn-primary" data-dispatch-pm="' + esc(p.id) + '">Dispatch WO</button>'
                + '  <button type="button" class="btn btn-sm" data-edit-pm="' + esc(p.id) + '">Edit</button>'
                + '  <button type="button" class="btn btn-sm btn-danger" data-del-pm="' + esc(p.id) + '">Del</button>'
                + '</div></td></tr>';
            }).join('')
            + '</tbody></table></div></div>';
        } else {
          var groups = [
            { title: 'Overdue', items: rows.filter(function (p) { return daysBetween(todayIso(), p.nextDue) < 0; }) },
            { title: 'Due Within 7 Days', items: rows.filter(function (p) { var d = daysBetween(todayIso(), p.nextDue); return d >= 0 && d <= 7; }) },
            { title: 'Upcoming 30 Days', items: rows.filter(function (p) { var d = daysBetween(todayIso(), p.nextDue); return d > 7 && d <= 30; }) },
            { title: 'Scheduled Later', items: rows.filter(function (p) { return daysBetween(todayIso(), p.nextDue) > 30; }) }
          ];
          html += groups.map(function (g) {
            if (!g.items.length) return '';
            return '<div class="timeline-group"><div class="timeline-head"><span>' + g.title + '</span><span>' + g.items.length + ' schedule(s)</span></div>'
              + g.items.map(function (p) {
                var st = pmStatus(p);
                return '<div class="pm-item"><div><strong>' + esc(p.id) + ' · ' + esc(p.task) + '</strong><div class="meta-line">' + esc(assetName(p.assetId)) + ' · ' + esc(p.frequency) + ' · ' + esc(p.assignee) + ' · Due <span class="mono">' + esc(p.nextDue) + '</span></div></div>'
                  + '<div class="row-actions"><span class="' + tagClass(st) + '">' + esc(st) + '</span><button type="button" class="btn btn-sm btn-ok" data-complete-pm="' + esc(p.id) + '">Complete &amp; Reschedule</button><button type="button" class="btn btn-sm btn-primary" data-dispatch-pm="' + esc(p.id) + '">Dispatch WO</button><button type="button" class="btn btn-sm" data-edit-pm="' + esc(p.id) + '">Checklist</button></div></div>';
              }).join('') + '</div>';
          }).join('') + '</div>';
        }
        root.innerHTML = html;

        byId('pmSearch').addEventListener('input', function (e) { filters.pm.q = e.target.value; renderPm(root); byId('pmSearch').focus(); byId('pmSearch').setSelectionRange(filters.pm.q.length, filters.pm.q.length); });
        byId('pmFreq').addEventListener('change', function (e) { filters.pm.frequency = e.target.value; renderPm(root); });
        byId('pmStat').addEventListener('change', function (e) { filters.pm.status = e.target.value; renderPm(root); });
        byId('pmViewTable').addEventListener('click', function () { pmDisplayMode = 'table'; renderPm(root); });
        byId('pmViewTimeline').addEventListener('click', function () { pmDisplayMode = 'timeline'; renderPm(root); });

        bindQuickActionButtons(root);
        Array.prototype.forEach.call(root.querySelectorAll('[data-edit-pm]'), function (btn) {
          btn.addEventListener('click', function () { openPmModal(state.pmSchedules.find(function (x) { return x.id === btn.getAttribute('data-edit-pm'); })); });
        });
        Array.prototype.forEach.call(root.querySelectorAll('[data-del-pm]'), function (btn) {
          btn.addEventListener('click', function () {
            var id = btn.getAttribute('data-del-pm');
            state.pmSchedules = state.pmSchedules.filter(function (x) { return x.id !== id; });
            logActivity('pm', 'Deleted PM schedule ' + id + '.');
            save(); render(); toast('Removed ' + id);
          });
        });
      }

      /* ─── Work Orders View (Table + Kanban Board) ─── */
      function getFilteredWos() {
        var f = filters.wo;
        var q = f.q.toLowerCase();
        return state.workOrders.filter(function (w) {
          if (f.status !== 'ALL' && w.status !== f.status) return false;
          if (f.priority !== 'ALL' && w.priority !== f.priority) return false;
          if (f.type !== 'ALL' && w.type !== f.type) return false;
          if (!q) return true;
          return (w.id + ' ' + w.title + ' ' + assetName(w.assetId) + ' ' + w.assignee + ' ' + w.description).toLowerCase().includes(q);
        });
      }

      function renderWo(root) {
        var f = filters.wo;
        var rows = getFilteredWos();
        var html = '<div class="panel">'
          + '  <div class="toolbar">'
          + '    <input class="input" id="woSearch" type="search" style="flex:1;min-width:190px;" placeholder="Search work order #, title, equipment, or tech..." value="' + esc(f.q) + '" />'
          + '    <select class="select" id="woStat"><option value="ALL">All Statuses</option>' + WO_STATUSES.map(function (s) { return '<option value="' + s + '"' + (f.status === s ? ' selected' : '') + '>' + s + '</option>'; }).join('') + '</select>'
          + '    <select class="select" id="woPri"><option value="ALL">All Priorities</option>' + WO_PRIORITIES.map(function (p) { return '<option value="' + p + '"' + (f.priority === p ? ' selected' : '') + '>' + p + '</option>'; }).join('') + '</select>'
          + '    <select class="select" id="woType"><option value="ALL">All Types</option>' + WO_TYPES.map(function (t) { return '<option value="' + t + '"' + (f.type === t ? ' selected' : '') + '>' + t + '</option>'; }).join('') + '</select>'
          + '    <div class="segmented"><button type="button" id="woViewTable" class="' + (woDisplayMode === 'table' ? 'active' : '') + '">Table</button><button type="button" id="woViewBoard" class="' + (woDisplayMode === 'board' ? 'active' : '') + '">Board</button></div>'
          + '  </div>';

        if (woDisplayMode === 'table') {
          html += rows.length === 0 ? '<div class="empty">No work orders match your filters.</div></div>'
            : '<div class="table-wrap"><table><thead><tr><th>WO #</th><th>Title &amp; Type</th><th>Equipment</th><th>Priority</th><th>Status</th><th>Technician</th><th>Due Date</th><th>Hours / Parts</th><th>Actions</th></tr></thead><tbody>'
              + rows.map(function (w) {
                var partCost = (w.issuedParts || []).reduce(function (s, p) { return s + (Number(p.qty) * Number(p.unitCost)); }, 0);
                var overdue = isWoOverdue(w);
                return '<tr>'
                  + '<td class="mono nowrap"><strong>' + esc(w.id) + '</strong></td>'
                  + '<td><strong>' + esc(w.title) + '</strong><div class="meta-line">' + esc(w.type) + (w.sourcePmId ? ' · From ' + esc(w.sourcePmId) : '') + '</div></td>'
                  + '<td>' + esc(assetName(w.assetId)) + '</td>'
                  + '<td><span class="' + tagClass(w.priority) + '">' + esc(w.priority) + '</span></td>'
                  + '<td><button type="button" class="' + tagClass(w.status) + '" data-cycle-wo="' + esc(w.id) + '" title="Click to advance status">' + esc(w.status) + '</button></td>'
                  + '<td class="nowrap">' + esc(w.assignee) + '</td>'
                  + '<td class="mono nowrap' + (overdue ? ' overdue-text' : '') + '">' + esc(w.dueDate) + (overdue ? ' !' : '') + '</td>'
                  + '<td class="mono nowrap">' + Number(w.actualHours || 0).toFixed(1) + '/' + Number(w.estimatedHours || 0).toFixed(1) + 'h' + (partCost ? ' · $' + partCost.toFixed(0) : '') + '</td>'
                  + '<td><div class="row-actions"><button type="button" class="btn btn-sm" data-open-wo="' + esc(w.id) + '">Edit</button><button type="button" class="btn btn-sm btn-danger" data-del-wo="' + esc(w.id) + '">Del</button></div></td>'
                  + '</tr>';
              }).join('') + '</tbody></table></div></div>';
        } else {
          html += '<div class="board">' + WO_STATUSES.map(function (st) {
            var colItems = rows.filter(function (w) { return w.status === st; });
            return '<div class="board-col"><div class="board-col-head"><span>' + st + '</span><span class="mono">' + colItems.length + '</span></div>'
              + (colItems.length === 0 ? '<div class="meta-line" style="padding:0.5rem 0;">No jobs</div>'
                : colItems.map(function (w) {
                  var idx = WO_STATUSES.indexOf(w.status);
                  var nextSt = WO_STATUSES[(idx + 1) % WO_STATUSES.length];
                  return '<div class="wo-card">'
                    + '<div style="display:flex;justify-content:space-between;align-items:center;"><span class="mono meta-line"><strong>' + esc(w.id) + '</strong></span><span class="' + tagClass(w.priority) + '">' + esc(w.priority) + '</span></div>'
                    + '<div class="wo-card-title">' + esc(w.title) + '</div>'
                    + '<div class="meta-line">' + esc(assetName(w.assetId)) + ' · ' + esc(w.assignee) + '</div>'
                    + '<div class="meta-line mono' + (isWoOverdue(w) ? ' overdue-text' : '') + '">Due ' + esc(w.dueDate) + ' · ' + esc(w.type) + '</div>'
                    + '<div class="wo-card-foot"><button type="button" class="btn btn-sm" data-open-wo="' + esc(w.id) + '">Edit</button><button type="button" class="btn btn-sm" data-move-wo="' + esc(w.id) + '" data-next-st="' + esc(nextSt) + '">→ ' + esc(nextSt) + '</button></div>'
                    + '</div>';
                }).join(''))
              + '</div>';
          }).join('') + '</div></div>';
        }
        root.innerHTML = html;

        byId('woSearch').addEventListener('input', function (e) { filters.wo.q = e.target.value; renderWo(root); byId('woSearch').focus(); byId('woSearch').setSelectionRange(filters.wo.q.length, filters.wo.q.length); });
        byId('woStat').addEventListener('change', function (e) { filters.wo.status = e.target.value; renderWo(root); });
        byId('woPri').addEventListener('change', function (e) { filters.wo.priority = e.target.value; renderWo(root); });
        byId('woType').addEventListener('change', function (e) { filters.wo.type = e.target.value; renderWo(root); });
        byId('woViewTable').addEventListener('click', function () { woDisplayMode = 'table'; renderWo(root); });
        byId('woViewBoard').addEventListener('click', function () { woDisplayMode = 'board'; renderWo(root); });

        bindQuickActionButtons(root);
        Array.prototype.forEach.call(root.querySelectorAll('[data-cycle-wo]'), function (btn) {
          btn.addEventListener('click', function () {
            var w = state.workOrders.find(function (x) { return x.id === btn.getAttribute('data-cycle-wo'); });
            if (!w) return;
            updateWoStatus(w, WO_STATUSES[(WO_STATUSES.indexOf(w.status) + 1) % WO_STATUSES.length]);
          });
        });
        Array.prototype.forEach.call(root.querySelectorAll('[data-move-wo]'), function (btn) {
          btn.addEventListener('click', function () {
            var w = state.workOrders.find(function (x) { return x.id === btn.getAttribute('data-move-wo'); });
            if (!w) return;
            updateWoStatus(w, btn.getAttribute('data-next-st'));
          });
        });
        Array.prototype.forEach.call(root.querySelectorAll('[data-del-wo]'), function (btn) {
          btn.addEventListener('click', function () {
            var id = btn.getAttribute('data-del-wo');
            state.workOrders = state.workOrders.filter(function (x) { return x.id !== id; });
            logActivity('work_order', 'Deleted work order ' + id + '.');
            save(); render(); toast('Removed ' + id);
          });
        });
      }

      function updateWoStatus(wo, nextStatus) {
        wo.status = nextStatus;
        if (nextStatus === 'Completed') {
          var a = findAsset(wo.assetId);
          if (a) a.lastServiced = todayIso();
        }
        logActivity('work_order', wo.id + ' moved to ' + nextStatus + '.');
        save(); render(); toast(wo.id + ' → ' + nextStatus);
      }

      /* ─── Spare Parts View ─── */
      function renderParts(root) {
        var f = filters.parts;
        var q = f.q.toLowerCase();
        var rows = state.parts.filter(function (p) {
          if (f.category !== 'ALL' && p.category !== f.category) return false;
          if (!q) return true;
          return (p.id + ' ' + p.name + ' ' + p.bin + ' ' + p.category).toLowerCase().includes(q);
        });
        var totalValue = state.parts.reduce(function (s, p) { return s + Number(p.qty) * Number(p.unitCost); }, 0);
        root.innerHTML = ''
          + '<div class="panel">'
          + '  <div class="toolbar">'
          + '    <input class="input" id="partSearch" type="search" style="flex:1;min-width:190px;" placeholder="Search SKU, part name, or bin..." value="' + esc(f.q) + '" />'
          + '    <select class="select" id="partCat"><option value="ALL">All Categories</option>' + PART_CATEGORIES.map(function (c) { return '<option value="' + c + '"' + (f.category === c ? ' selected' : '') + '>' + c + '</option>'; }).join('') + '</select>'
          + '    <span class="meta-line mono">Total Inventory Value: <strong>$' + totalValue.toLocaleString() + '</strong></span>'
          + '  </div>'
          + (rows.length === 0 ? '<div class="empty">No spare parts match your filters.</div>'
            : '<div class="table-wrap"><table><thead><tr><th>SKU</th><th>Part Name</th><th>Category</th><th>Bin</th><th>Stock Level</th><th>Reorder Pt</th><th>Unit $</th><th>Actions</th></tr></thead><tbody>'
              + rows.map(function (p) {
                var low = Number(p.qty) <= Number(p.minStock);
                return '<tr>'
                  + '<td class="mono nowrap"><strong>' + esc(p.id) + '</strong></td>'
                  + '<td><strong>' + esc(p.name) + '</strong></td>'
                  + '<td>' + esc(p.category) + '</td>'
                  + '<td class="mono nowrap">' + esc(p.bin) + '</td>'
                  + '<td><div class="qty-ctrl"><button type="button" class="btn btn-sm" data-part-dec="' + esc(p.id) + '">−</button><strong class="mono" style="' + (low ? 'color:var(--danger);' : '') + '">' + p.qty + '</strong><button type="button" class="btn btn-sm" data-part-inc="' + esc(p.id) + '">+</button>' + (low ? '<span class="status-tag status-crit">Low</span>' : '') + '</div></td>'
                  + '<td class="mono nowrap">' + p.minStock + '</td>'
                  + '<td class="mono nowrap">$' + Number(p.unitCost).toFixed(2) + '</td>'
                  + '<td><div class="row-actions"><button type="button" class="btn btn-sm" data-edit-part="' + esc(p.id) + '">Edit</button><button type="button" class="btn btn-sm btn-danger" data-del-part="' + esc(p.id) + '">Del</button></div></td>'
                  + '</tr>';
              }).join('') + '</tbody></table></div>')
          + '</div>';

        byId('partSearch').addEventListener('input', function (e) { filters.parts.q = e.target.value; renderParts(root); byId('partSearch').focus(); byId('partSearch').setSelectionRange(filters.parts.q.length, filters.parts.q.length); });
        byId('partCat').addEventListener('change', function (e) { filters.parts.category = e.target.value; renderParts(root); });
        Array.prototype.forEach.call(root.querySelectorAll('[data-part-inc],[data-part-dec]'), function (btn) {
          btn.addEventListener('click', function () {
            var isInc = btn.hasAttribute('data-part-inc');
            var p = state.parts.find(function (x) { return x.id === btn.getAttribute(isInc ? 'data-part-inc' : 'data-part-dec'); });
            if (!p) return;
            p.qty = Math.max(0, Number(p.qty) + (isInc ? 1 : -1));
            save(); render();
          });
        });
        Array.prototype.forEach.call(root.querySelectorAll('[data-edit-part]'), function (btn) {
          btn.addEventListener('click', function () { openPartModal(state.parts.find(function (x) { return x.id === btn.getAttribute('data-edit-part'); })); });
        });
        Array.prototype.forEach.call(root.querySelectorAll('[data-del-part]'), function (btn) {
          btn.addEventListener('click', function () {
            var id = btn.getAttribute('data-del-part');
            state.parts = state.parts.filter(function (x) { return x.id !== id; });
            save(); render(); toast('Deleted ' + id);
          });
        });
      }

      /* ─── Technicians View (Live Computed Workload) ─── */
      function renderTechs(root) {
        var f = filters.techs;
        var q = f.q.toLowerCase();
        var rows = state.technicians.filter(function (t) {
          if (f.availability !== 'ALL' && t.availability !== f.availability) return false;
          if (!q) return true;
          return (t.id + ' ' + t.name + ' ' + t.specialty + ' ' + t.shift).toLowerCase().includes(q);
        });
        root.innerHTML = ''
          + '<div class="panel">'
          + '  <div class="toolbar">'
          + '    <input class="input" id="techSearch" type="search" style="flex:1;min-width:190px;" placeholder="Search technician, specialty, or shift..." value="' + esc(f.q) + '" />'
          + '    <select class="select" id="techAvail"><option value="ALL">All Availability</option>' + ['Available', 'On Job', 'Off Shift'].map(function (s) { return '<option value="' + s + '"' + (f.availability === s ? ' selected' : '') + '>' + s + '</option>'; }).join('') + '</select>'
          + '  </div>'
          + (rows.length === 0 ? '<div class="empty">No technicians match your filters.</div>'
            : '<div class="table-wrap"><table><thead><tr><th>Tech ID</th><th>Name</th><th>Specialty</th><th>Shift</th><th>Availability</th><th>Assigned WOs</th><th>PM Schedules</th><th>Actions</th></tr></thead><tbody>'
              + rows.map(function (t) {
                var activeWo = state.workOrders.filter(function (w) { return w.assignee === t.name && w.status !== 'Completed'; }).length;
                var pmCount = state.pmSchedules.filter(function (p) { return p.assignee === t.name; }).length;
                return '<tr>'
                  + '<td class="mono nowrap"><strong>' + esc(t.id) + '</strong></td>'
                  + '<td><strong>' + esc(t.name) + '</strong></td>'
                  + '<td>' + esc(t.specialty) + '</td>'
                  + '<td class="nowrap">' + esc(t.shift) + '</td>'
                  + '<td><button type="button" class="' + tagClass(t.availability) + '" data-cycle-tech="' + esc(t.id) + '">' + esc(t.availability) + '</button></td>'
                  + '<td class="mono nowrap">' + activeWo + ' open</td>'
                  + '<td class="mono nowrap">' + pmCount + '</td>'
                  + '<td><div class="row-actions"><button type="button" class="btn btn-sm" data-edit-tech="' + esc(t.id) + '">Edit</button><button type="button" class="btn btn-sm btn-danger" data-del-tech="' + esc(t.id) + '">Del</button></div></td>'
                  + '</tr>';
              }).join('') + '</tbody></table></div>')
          + '</div>';

        byId('techSearch').addEventListener('input', function (e) { filters.techs.q = e.target.value; renderTechs(root); byId('techSearch').focus(); byId('techSearch').setSelectionRange(filters.techs.q.length, filters.techs.q.length); });
        byId('techAvail').addEventListener('change', function (e) { filters.techs.availability = e.target.value; renderTechs(root); });
        Array.prototype.forEach.call(root.querySelectorAll('[data-cycle-tech]'), function (btn) {
          btn.addEventListener('click', function () {
            var t = state.technicians.find(function (x) { return x.id === btn.getAttribute('data-cycle-tech'); });
            if (!t) return;
            var cycle = ['Available', 'On Job', 'Off Shift'];
            t.availability = cycle[(cycle.indexOf(t.availability) + 1) % cycle.length];
            save(); render();
          });
        });
        Array.prototype.forEach.call(root.querySelectorAll('[data-edit-tech]'), function (btn) {
          btn.addEventListener('click', function () { openTechModal(state.technicians.find(function (x) { return x.id === btn.getAttribute('data-edit-tech'); })); });
        });
        Array.prototype.forEach.call(root.querySelectorAll('[data-del-tech]'), function (btn) {
          btn.addEventListener('click', function () {
            var id = btn.getAttribute('data-del-tech');
            state.technicians = state.technicians.filter(function (x) { return x.id !== id; });
            save(); render(); toast('Removed ' + id);
          });
        });
      }

      /* ─── Shared Quick Actions (PM Complete, PM -> WO, Open WO) ─── */
      function bindQuickActionButtons(scope) {
        Array.prototype.forEach.call(scope.querySelectorAll('[data-open-wo]'), function (btn) {
          btn.addEventListener('click', function () {
            var w = state.workOrders.find(function (x) { return x.id === btn.getAttribute('data-open-wo'); });
            if (w) openWoModal(w);
          });
        });
        Array.prototype.forEach.call(scope.querySelectorAll('[data-complete-pm]'), function (btn) {
          btn.addEventListener('click', function () {
            var pm = state.pmSchedules.find(function (x) { return x.id === btn.getAttribute('data-complete-pm'); });
            if (!pm) return;
            var prevDue = pm.nextDue;
            pm.lastCompleted = todayIso();
            pm.nextDue = computeNextDue(pm.nextDue, pm.frequency);
            var asset = findAsset(pm.assetId);
            if (asset) asset.lastServiced = todayIso();
            logActivity('pm', pm.id + ' completed on ' + assetName(pm.assetId) + ' — rescheduled ' + prevDue + ' → ' + pm.nextDue + '.');
            save(); render(); toast(pm.id + ' completed · Next due ' + pm.nextDue);
          });
        });
        Array.prototype.forEach.call(scope.querySelectorAll('[data-dispatch-pm]'), function (btn) {
          btn.addEventListener('click', function () {
            var pm = state.pmSchedules.find(function (x) { return x.id === btn.getAttribute('data-dispatch-pm'); });
            if (!pm) return;
            var id = nextId('WO', state.workOrders);
            var newWo = {
              id: id,
              title: 'PM: ' + pm.task,
              type: 'Preventive',
              assetId: pm.assetId,
              priority: pmStatus(pm) === 'Overdue' ? 'High' : 'Medium',
              status: 'Open',
              assignee: pm.assignee,
              dueDate: pm.nextDue,
              estimatedHours: Number(pm.estimatedHours || 1.5),
              actualHours: 0,
              description: (pm.checklist || []).map(function (c, i) { return (i + 1) + '. ' + c; }).join('\\n'),
              completionNotes: '',
              sourcePmId: pm.id,
              issuedParts: [],
              createdAt: todayIso()
            };
            state.workOrders.unshift(newWo);
            logActivity('work_order', 'Dispatched ' + id + ' from ' + pm.id + ' for ' + assetName(pm.assetId) + '.');
            save(); activeView = 'wo'; render(); toast('Created ' + id + ' from ' + pm.id);
          });
        });
      }

      /* ─── Modals & Asset Detail Drawer ─── */
      function showModal(innerHtml, drawerMode) {
        var bd = byId('modalBackdrop');
        bd.className = 'backdrop open' + (drawerMode ? ' drawer-mode' : '');
        byId('modalContainer').innerHTML = innerHtml;
        var closeBtn = byId('closeModalBtn');
        if (closeBtn) closeBtn.addEventListener('click', closeModal);
      }
      function closeModal() {
        byId('modalBackdrop').className = 'backdrop';
        byId('modalContainer').innerHTML = '';
      }

      function openAssetDrawer(assetId) {
        var a = findAsset(assetId);
        if (!a) return;
        var linkedWos = state.workOrders.filter(function (w) { return w.assetId === a.id; });
        var linkedPms = state.pmSchedules.filter(function (p) { return p.assetId === a.id; });
        showModal('<div class="drawer">'
          + '<div class="modal-head"><div><div class="meta-line mono">' + esc(a.id) + ' · ' + esc(a.category) + '</div><h2 id="modalTitle">' + esc(a.name) + '</h2></div><button type="button" class="btn btn-sm" id="closeModalBtn">Close</button></div>'
          + '<div style="display:flex;gap:0.45rem;flex-wrap:wrap;"><span class="' + tagClass(a.health) + '">' + esc(a.health) + '</span><span class="' + tagClass(a.criticality) + '">' + esc(a.criticality) + ' Criticality</span></div>'
          + '<div class="spec-grid">'
          + '  <div><div class="spec-label">Location</div>' + esc(a.location) + '</div>'
          + '  <div><div class="spec-label">Manufacturer</div>' + esc(a.manufacturer || '—') + '</div>'
          + '  <div><div class="spec-label">Model</div>' + esc(a.model || '—') + '</div>'
          + '  <div><div class="spec-label">Serial #</div><span class="mono">' + esc(a.serialNumber || '—') + '</span></div>'
          + '  <div><div class="spec-label">Install Date</div><span class="mono">' + esc(a.installDate || '—') + '</span></div>'
          + '  <div><div class="spec-label">Last Serviced</div><span class="mono">' + esc(a.lastServiced || '—') + '</span></div>'
          + '</div>'
          + '<div style="border:1px solid var(--border);border-radius:8px;padding:0.75rem;display:flex;align-items:center;justify-content:space-between;gap:0.5rem;flex-wrap:wrap;">'
          + '  <div><div class="spec-label">Runtime Meter Reading</div><div class="mono" style="font-size:1.2rem;font-weight:800;">' + Number(a.runtimeHours || 0).toLocaleString() + ' hrs</div></div>'
          + '  <div style="display:flex;gap:0.4rem;"><input type="number" class="input mono" id="meterInput" style="width:110px;" min="0" value="' + esc(a.runtimeHours || 0) + '" /><button type="button" class="btn btn-sm btn-primary" id="saveMeterBtn">Log Meter</button></div>'
          + '</div>'
          + (a.notes ? '<div class="meta-line" style="background:var(--surface-alt);border:1px solid var(--border);border-radius:7px;padding:0.65rem;">' + esc(a.notes) + '</div>' : '')
          + '<div style="display:flex;gap:0.5rem;flex-wrap:wrap;"><button type="button" class="btn btn-sm btn-primary" id="drawerNewWo">+ New Work Order</button><button type="button" class="btn btn-sm" id="drawerNewPm">+ Add PM Schedule</button><button type="button" class="btn btn-sm" id="drawerEditAsset">Edit Specs</button></div>'
          + '<div><div class="panel-title" style="margin-bottom:0.4rem;">Linked Work Orders (' + linkedWos.length + ')</div>'
          + (linkedWos.length === 0 ? '<div class="meta-line">No work orders recorded for this asset yet.</div>'
            : '<div class="list-stack">' + linkedWos.map(function (w) {
              return '<div class="list-row"><div><strong>' + esc(w.id) + ' · ' + esc(w.title) + '</strong><div class="meta-line">' + esc(w.status) + ' · ' + esc(w.priority) + ' · Due ' + esc(w.dueDate) + '</div></div><button type="button" class="btn btn-sm" data-open-wo="' + esc(w.id) + '">Open</button></div>';
            }).join('') + '</div>')
          + '</div>'
          + '<div><div class="panel-title" style="margin-bottom:0.4rem;">PM Schedules (' + linkedPms.length + ')</div>'
          + (linkedPms.length === 0 ? '<div class="meta-line">No preventive schedules attached.</div>'
            : '<div class="list-stack">' + linkedPms.map(function (p) {
              return '<div class="list-row"><div><strong>' + esc(p.id) + ' · ' + esc(p.task) + '</strong><div class="meta-line">' + esc(p.frequency) + ' · Next ' + esc(p.nextDue) + '</div></div><button type="button" class="btn btn-sm btn-primary" data-dispatch-pm="' + esc(p.id) + '">Create WO</button></div>';
            }).join('') + '</div>')
          + '</div>'
          + '</div>', true);

        byId('saveMeterBtn').addEventListener('click', function () {
          var next = Math.max(0, Number(byId('meterInput').value || 0));
          a.runtimeHours = next;
          logActivity('asset', 'Updated meter reading on ' + a.id + ' to ' + next.toLocaleString() + ' hrs.');
          save(); openAssetDrawer(a.id); renderNav(); toast('Meter updated for ' + a.id);
        });
        byId('drawerNewWo').addEventListener('click', function () { openWoModal(null, a.id); });
        byId('drawerNewPm').addEventListener('click', function () { openPmModal(null, a.id); });
        byId('drawerEditAsset').addEventListener('click', function () { openAssetModal(a); });
        bindQuickActionButtons(byId('modalContainer'));
      }

      function openAssetModal(existing) {
        var a = existing || { name: '', category: 'Production', location: '', manufacturer: '', model: '', serialNumber: '', criticality: 'Standard', health: 'Operational', runtimeHours: 0, installDate: todayIso(), lastServiced: todayIso(), notes: '' };
        showModal('<form class="modal" id="assetForm">'
          + '<div class="modal-head"><h2 id="modalTitle">' + (existing ? ('Edit Equipment ' + esc(existing.id)) : 'Add Equipment Asset') + '</h2><button type="button" class="btn btn-sm" id="closeModalBtn">Close</button></div>'
          + '<div class="form-grid">'
          + '  <div class="field full"><label for="af_name">Equipment Name</label><input class="input" id="af_name" required value="' + esc(a.name) + '" placeholder="e.g., CNC Milling Center #2" /></div>'
          + '  <div class="field"><label for="af_cat">Category</label><select class="select" id="af_cat">' + ASSET_CATEGORIES.map(function (c) { return '<option value="' + c + '"' + (a.category === c ? ' selected' : '') + '>' + c + '</option>'; }).join('') + '</select></div>'
          + '  <div class="field"><label for="af_loc">Plant Location</label><input class="input" id="af_loc" required value="' + esc(a.location) + '" placeholder="e.g., Bay 2 · Line B" /></div>'
          + '  <div class="field"><label for="af_mfg">Manufacturer</label><input class="input" id="af_mfg" value="' + esc(a.manufacturer) + '" placeholder="e.g., Siemens" /></div>'
          + '  <div class="field"><label for="af_mod">Model</label><input class="input" id="af_mod" value="' + esc(a.model) + '" placeholder="e.g., X500" /></div>'
          + '  <div class="field"><label for="af_sn">Serial Number</label><input class="input mono" id="af_sn" value="' + esc(a.serialNumber) + '" /></div>'
          + '  <div class="field"><label for="af_crit">Criticality</label><select class="select" id="af_crit">' + ['Critical', 'High', 'Standard'].map(function (c) { return '<option value="' + c + '"' + (a.criticality === c ? ' selected' : '') + '>' + c + '</option>'; }).join('') + '</select></div>'
          + '  <div class="field"><label for="af_health">Health State</label><select class="select" id="af_health">' + ['Operational', 'Needs Service', 'Down'].map(function (h) { return '<option value="' + h + '"' + (a.health === h ? ' selected' : '') + '>' + h + '</option>'; }).join('') + '</select></div>'
          + '  <div class="field"><label for="af_hrs">Runtime Hours</label><input class="input mono" id="af_hrs" type="number" min="0" value="' + esc(a.runtimeHours || 0) + '" /></div>'
          + '  <div class="field"><label for="af_inst">Install Date</label><input class="input" id="af_inst" type="date" value="' + esc(a.installDate || todayIso()) + '" /></div>'
          + '  <div class="field"><label for="af_last">Last Serviced</label><input class="input" id="af_last" type="date" value="' + esc(a.lastServiced || todayIso()) + '" /></div>'
          + '  <div class="field full"><label for="af_notes">Technical Notes</label><textarea class="textarea" id="af_notes">' + esc(a.notes) + '</textarea></div>'
          + '</div>'
          + '<div class="modal-foot"><button type="button" class="btn" id="cancelBtn">Cancel</button><button type="submit" class="btn btn-primary">' + (existing ? 'Save Changes' : 'Add Equipment') + '</button></div>'
          + '</form>');

        byId('cancelBtn').addEventListener('click', closeModal);
        byId('assetForm').addEventListener('submit', function (e) {
          e.preventDefault();
          var data = {
            name: byId('af_name').value.trim(),
            category: byId('af_cat').value,
            location: byId('af_loc').value.trim(),
            manufacturer: byId('af_mfg').value.trim(),
            model: byId('af_mod').value.trim(),
            serialNumber: byId('af_sn').value.trim(),
            criticality: byId('af_crit').value,
            health: byId('af_health').value,
            runtimeHours: Number(byId('af_hrs').value || 0),
            installDate: byId('af_inst').value,
            lastServiced: byId('af_last').value,
            notes: byId('af_notes').value.trim()
          };
          if (existing) {
            Object.assign(existing, data);
            logActivity('asset', 'Updated equipment ' + existing.id + ' (' + existing.name + ').');
            toast('Updated ' + existing.id);
          } else {
            var id = nextId('AST', state.assets);
            state.assets.unshift(Object.assign({ id: id }, data));
            logActivity('asset', 'Added equipment ' + id + ' (' + data.name + ').');
            toast('Added ' + id);
          }
          save(); closeModal(); render();
        });
      }

      function openPmModal(existing, presetAssetId) {
        var defaultAsset = presetAssetId || (state.assets[0] ? state.assets[0].id : '');
        var defaultTech = state.technicians[0] ? state.technicians[0].name : 'Unassigned';
        var pm = existing || { task: '', assetId: defaultAsset, frequency: 'Monthly', assignee: defaultTech, estimatedHours: 1.5, nextDue: computeNextDue(todayIso(), 'Weekly'), lastCompleted: '', checklist: ['Inspect mounting hardware & safety guards', 'Record operating temperature & pressure'] };
        var checklistText = (pm.checklist || []).join('\\n');

        showModal('<form class="modal" id="pmForm">'
          + '<div class="modal-head"><h2 id="modalTitle">' + (existing ? ('Edit PM Schedule ' + esc(existing.id)) : 'Schedule Preventive Maintenance') + '</h2><button type="button" class="btn btn-sm" id="closeModalBtn">Close</button></div>'
          + '<div class="form-grid">'
          + '  <div class="field full"><label for="pf_task">PM Task Name</label><input class="input" id="pf_task" required value="' + esc(pm.task) + '" placeholder="e.g., Monthly Gearbox Oil Check" /></div>'
          + '  <div class="field"><label for="pf_asset">Equipment / Asset</label><select class="select" id="pf_asset">' + state.assets.map(function (a) { return '<option value="' + esc(a.id) + '"' + (pm.assetId === a.id ? ' selected' : '') + '>' + esc(a.id + ' · ' + a.name) + '</option>'; }).join('') + '</select></div>'
          + '  <div class="field"><label for="pf_freq">Frequency</label><select class="select" id="pf_freq">' + FREQUENCIES.map(function (fr) { return '<option value="' + fr + '"' + (pm.frequency === fr ? ' selected' : '') + '>' + fr + '</option>'; }).join('') + '</select></div>'
          + '  <div class="field"><label for="pf_tech">Assigned Technician</label><select class="select" id="pf_tech">' + state.technicians.map(function (t) { return '<option value="' + esc(t.name) + '"' + (pm.assignee === t.name ? ' selected' : '') + '>' + esc(t.name) + '</option>'; }).join('') + '</select></div>'
          + '  <div class="field"><label for="pf_due">Next Due Date</label><input class="input" id="pf_due" type="date" required value="' + esc(pm.nextDue) + '" /></div>'
          + '  <div class="field"><label for="pf_hrs">Estimated Hours</label><input class="input mono" id="pf_hrs" type="number" step="0.5" min="0.5" value="' + esc(pm.estimatedHours || 1) + '" /></div>'
          + '  <div class="field full"><label for="pf_list">Checklist Steps (one step per line)</label><textarea class="textarea" id="pf_list" style="min-height:92px;">' + esc(checklistText) + '</textarea></div>'
          + '</div>'
          + (existing ? '<div style="border-top:1px solid var(--border);padding-top:0.6rem;"><div class="spec-label" style="margin-bottom:0.35rem;">Interactive Verification Checklist</div><div class="list-stack">' + (pm.checklist || []).map(function (step) { return '<label class="checklist-item"><input type="checkbox" /><span>' + esc(step) + '</span></label>'; }).join('') + '</div></div>' : '')
          + '<div class="modal-foot"><button type="button" class="btn" id="cancelBtn">Cancel</button>'
          + (existing ? '<button type="button" class="btn btn-ok" id="completeNowBtn">Complete &amp; Reschedule</button>' : '')
          + '<button type="submit" class="btn btn-primary">' + (existing ? 'Save Schedule' : 'Create Schedule') + '</button></div>'
          + '</form>');

        byId('cancelBtn').addEventListener('click', closeModal);
        if (existing) {
          byId('completeNowBtn').addEventListener('click', function () {
            existing.lastCompleted = todayIso();
            existing.nextDue = computeNextDue(existing.nextDue, existing.frequency);
            logActivity('pm', existing.id + ' completed & rescheduled to ' + existing.nextDue + '.');
            save(); closeModal(); render(); toast(existing.id + ' next due ' + existing.nextDue);
          });
        }
        byId('pmForm').addEventListener('submit', function (e) {
          e.preventDefault();
          var steps = byId('pf_list').value.split(/\\r?\\n/).map(function (s) { return s.trim(); }).filter(Boolean);
          var data = {
            task: byId('pf_task').value.trim(),
            assetId: byId('pf_asset').value,
            frequency: byId('pf_freq').value,
            assignee: byId('pf_tech').value,
            nextDue: byId('pf_due').value,
            estimatedHours: Number(byId('pf_hrs').value || 1),
            checklist: steps
          };
          if (existing) {
            Object.assign(existing, data);
            logActivity('pm', 'Updated PM schedule ' + existing.id + '.');
            toast('Updated ' + existing.id);
          } else {
            var id = nextId('PM', state.pmSchedules);
            state.pmSchedules.unshift(Object.assign({ id: id, lastCompleted: '' }, data));
            logActivity('pm', 'Created PM schedule ' + id + ' on ' + assetName(data.assetId) + '.');
            toast('Scheduled ' + id);
          }
          save(); closeModal(); render();
        });
      }

      function openWoModal(existing, presetAssetId) {
        var defaultAsset = presetAssetId || (state.assets[0] ? state.assets[0].id : '');
        var defaultTech = state.technicians[0] ? state.technicians[0].name : 'Unassigned';
        var w = existing || { title: '', type: 'Corrective', assetId: defaultAsset, priority: 'Medium', status: 'Open', assignee: defaultTech, dueDate: computeNextDue(todayIso(), 'Weekly'), estimatedHours: 2, actualHours: 0, description: '', completionNotes: '', issuedParts: [], createdAt: todayIso() };
        var issuedHtml = (w.issuedParts || []).length === 0 ? '<div class="meta-line">No spare parts issued to this work order yet.</div>'
          : (w.issuedParts || []).map(function (ip) { return '<div class="list-row"><span>' + esc(ip.qty) + '× ' + esc(ip.name) + '</span><span class="mono">$' + (Number(ip.qty) * Number(ip.unitCost)).toFixed(2) + '</span></div>'; }).join('');

        showModal('<form class="modal" id="woForm">'
          + '<div class="modal-head"><h2 id="modalTitle">' + (existing ? ('Manage ' + esc(existing.id)) : 'Create Work Order') + '</h2><button type="button" class="btn btn-sm" id="closeModalBtn">Close</button></div>'
          + '<div class="form-grid">'
          + '  <div class="field full"><label for="wf_title">Work Order Title</label><input class="input" id="wf_title" required value="' + esc(w.title) + '" placeholder="e.g., Replace drive belt on Line A" /></div>'
          + '  <div class="field"><label for="wf_asset">Equipment / Asset</label><select class="select" id="wf_asset">' + state.assets.map(function (a) { return '<option value="' + esc(a.id) + '"' + (w.assetId === a.id ? ' selected' : '') + '>' + esc(a.id + ' · ' + a.name) + '</option>'; }).join('') + '</select></div>'
          + '  <div class="field"><label for="wf_type">Work Type</label><select class="select" id="wf_type">' + WO_TYPES.map(function (t) { return '<option value="' + t + '"' + (w.type === t ? ' selected' : '') + '>' + t + '</option>'; }).join('') + '</select></div>'
          + '  <div class="field"><label for="wf_pri">Priority</label><select class="select" id="wf_pri">' + WO_PRIORITIES.map(function (p) { return '<option value="' + p + '"' + (w.priority === p ? ' selected' : '') + '>' + p + '</option>'; }).join('') + '</select></div>'
          + '  <div class="field"><label for="wf_stat">Status</label><select class="select" id="wf_stat">' + WO_STATUSES.map(function (s) { return '<option value="' + s + '"' + (w.status === s ? ' selected' : '') + '>' + s + '</option>'; }).join('') + '</select></div>'
          + '  <div class="field"><label for="wf_tech">Assigned Technician</label><select class="select" id="wf_tech">' + state.technicians.map(function (t) { return '<option value="' + esc(t.name) + '"' + (w.assignee === t.name ? ' selected' : '') + '>' + esc(t.name) + '</option>'; }).join('') + '</select></div>'
          + '  <div class="field"><label for="wf_due">Due Date</label><input class="input" id="wf_due" type="date" required value="' + esc(w.dueDate) + '" /></div>'
          + '  <div class="field"><label for="wf_est">Est. Hours</label><input class="input mono" id="wf_est" type="number" step="0.5" min="0" value="' + esc(w.estimatedHours || 0) + '" /></div>'
          + '  <div class="field"><label for="wf_act">Actual Hours Logged</label><input class="input mono" id="wf_act" type="number" step="0.5" min="0" value="' + esc(w.actualHours || 0) + '" /></div>'
          + '  <div class="field full"><label for="wf_desc">Scope &amp; Fault Description</label><textarea class="textarea" id="wf_desc">' + esc(w.description) + '</textarea></div>'
          + '  <div class="field full"><label for="wf_notes">Technician Completion Notes</label><textarea class="textarea" id="wf_notes" placeholder="Root cause, repair actions, and test results...">' + esc(w.completionNotes) + '</textarea></div>'
          + '</div>'
          + (existing ? '<div style="border-top:1px solid var(--border);padding-top:0.65rem;display:flex;flex-direction:column;gap:0.5rem;">'
              + '<div class="spec-label">Issue Spare Part from Storeroom</div>'
              + '<div style="display:flex;gap:0.45rem;flex-wrap:wrap;"><select class="select" id="issuePartSel" style="flex:1;min-width:160px;">' + state.parts.map(function (p) { return '<option value="' + esc(p.id) + '">' + esc(p.name + ' (' + p.qty + ' in stock)') + '</option>'; }).join('') + '</select><input class="input mono" type="number" id="issuePartQty" min="1" value="1" style="width:72px;" /><button type="button" class="btn btn-sm" id="issuePartBtn">Issue Part</button></div>'
              + '<div class="list-stack">' + issuedHtml + '</div></div>' : '')
          + '<div class="modal-foot"><button type="button" class="btn" id="cancelBtn">Cancel</button><button type="submit" class="btn btn-primary">' + (existing ? 'Save Work Order' : 'Create Work Order') + '</button></div>'
          + '</form>');

        byId('cancelBtn').addEventListener('click', closeModal);
        if (existing) {
          byId('issuePartBtn').addEventListener('click', function () {
            var p = state.parts.find(function (x) { return x.id === byId('issuePartSel').value; });
            var qty = Math.max(1, Number(byId('issuePartQty').value || 1));
            if (!p) return;
            if (p.qty < qty) { toast('Not enough stock (' + p.qty + ' left)'); return; }
            p.qty -= qty;
            existing.issuedParts = existing.issuedParts || [];
            existing.issuedParts.push({ partId: p.id, name: p.name, qty: qty, unitCost: p.unitCost });
            logActivity('part', 'Issued ' + qty + '× ' + p.name + ' to ' + existing.id + '.');
            save(); openWoModal(existing); renderNav(); toast('Issued ' + qty + '× ' + p.name);
          });
        }
        byId('woForm').addEventListener('submit', function (e) {
          e.preventDefault();
          var data = {
            title: byId('wf_title').value.trim(),
            assetId: byId('wf_asset').value,
            type: byId('wf_type').value,
            priority: byId('wf_pri').value,
            status: byId('wf_stat').value,
            assignee: byId('wf_tech').value,
            dueDate: byId('wf_due').value,
            estimatedHours: Number(byId('wf_est').value || 0),
            actualHours: Number(byId('wf_act').value || 0),
            description: byId('wf_desc').value.trim(),
            completionNotes: byId('wf_notes').value.trim()
          };
          if (existing) {
            Object.assign(existing, data);
            if (data.status === 'Completed') { var a = findAsset(data.assetId); if (a) a.lastServiced = todayIso(); }
            logActivity('work_order', 'Updated ' + existing.id + ' (' + data.status + ').');
            toast('Updated ' + existing.id);
          } else {
            var id = nextId('WO', state.workOrders);
            state.workOrders.unshift(Object.assign({ id: id, issuedParts: [], createdAt: todayIso() }, data));
            logActivity('work_order', 'Created ' + id + ' for ' + assetName(data.assetId) + '.');
            toast('Created ' + id);
          }
          save(); closeModal(); render();
        });
      }

      function openPartModal(existing) {
        var p = existing || { name: '', category: 'Seals & Bearings', qty: 10, minStock: 4, bin: 'A-01', unitCost: 20 };
        showModal('<form class="modal" id="partForm">'
          + '<div class="modal-head"><h2 id="modalTitle">' + (existing ? ('Edit Part ' + esc(existing.id)) : 'Add Spare Part') + '</h2><button type="button" class="btn btn-sm" id="closeModalBtn">Close</button></div>'
          + '<div class="form-grid">'
          + '  <div class="field full"><label for="pt_name">Part Name</label><input class="input" id="pt_name" required value="' + esc(p.name) + '" /></div>'
          + '  <div class="field"><label for="pt_cat">Category</label><select class="select" id="pt_cat">' + PART_CATEGORIES.map(function (c) { return '<option value="' + c + '"' + (p.category === c ? ' selected' : '') + '>' + c + '</option>'; }).join('') + '</select></div>'
          + '  <div class="field"><label for="pt_bin">Bin Location</label><input class="input mono" id="pt_bin" required value="' + esc(p.bin) + '" /></div>'
          + '  <div class="field"><label for="pt_qty">Qty In Stock</label><input class="input mono" id="pt_qty" type="number" min="0" value="' + esc(p.qty) + '" /></div>'
          + '  <div class="field"><label for="pt_min">Reorder Point</label><input class="input mono" id="pt_min" type="number" min="0" value="' + esc(p.minStock) + '" /></div>'
          + '  <div class="field full"><label for="pt_cost">Unit Cost (USD)</label><input class="input mono" id="pt_cost" type="number" step="0.01" min="0" value="' + esc(p.unitCost) + '" /></div>'
          + '</div>'
          + '<div class="modal-foot"><button type="button" class="btn" id="cancelBtn">Cancel</button><button type="submit" class="btn btn-primary">' + (existing ? 'Save Part' : 'Add Part') + '</button></div>'
          + '</form>');
        byId('cancelBtn').addEventListener('click', closeModal);
        byId('partForm').addEventListener('submit', function (e) {
          e.preventDefault();
          var data = { name: byId('pt_name').value.trim(), category: byId('pt_cat').value, bin: byId('pt_bin').value.trim(), qty: Number(byId('pt_qty').value || 0), minStock: Number(byId('pt_min').value || 0), unitCost: Number(byId('pt_cost').value || 0) };
          if (existing) Object.assign(existing, data);
          else state.parts.unshift(Object.assign({ id: nextId('PRT', state.parts) }, data));
          logActivity('part', (existing ? 'Updated' : 'Added') + ' spare part ' + data.name + '.');
          save(); closeModal(); render(); toast('Saved spare part');
        });
      }

      function openTechModal(existing) {
        var t = existing || { name: '', specialty: 'Mechanical', shift: 'Day (06:00-14:00)', availability: 'Available' };
        showModal('<form class="modal" id="techForm">'
          + '<div class="modal-head"><h2 id="modalTitle">' + (existing ? ('Edit Technician ' + esc(existing.id)) : 'Add Technician') + '</h2><button type="button" class="btn btn-sm" id="closeModalBtn">Close</button></div>'
          + '<div class="form-grid">'
          + '  <div class="field full"><label for="tc_name">Full Name</label><input class="input" id="tc_name" required value="' + esc(t.name) + '" /></div>'
          + '  <div class="field"><label for="tc_spec">Specialty</label><select class="select" id="tc_spec">' + ['Mechanical', 'Electrical', 'HVAC', 'Instrumentation', 'Robotics'].map(function (s) { return '<option value="' + s + '"' + (t.specialty === s ? ' selected' : '') + '>' + s + '</option>'; }).join('') + '</select></div>'
          + '  <div class="field"><label for="tc_shift">Shift</label><select class="select" id="tc_shift">' + ['Day (06:00-14:00)', 'Swing (14:00-22:00)', 'Night (22:00-06:00)'].map(function (s) { return '<option value="' + s + '"' + (t.shift === s ? ' selected' : '') + '>' + s + '</option>'; }).join('') + '</select></div>'
          + '  <div class="field full"><label for="tc_av">Availability</label><select class="select" id="tc_av">' + ['Available', 'On Job', 'Off Shift'].map(function (s) { return '<option value="' + s + '"' + (t.availability === s ? ' selected' : '') + '>' + s + '</option>'; }).join('') + '</select></div>'
          + '</div>'
          + '<div class="modal-foot"><button type="button" class="btn" id="cancelBtn">Cancel</button><button type="submit" class="btn btn-primary">' + (existing ? 'Save Technician' : 'Add Technician') + '</button></div>'
          + '</form>');
        byId('cancelBtn').addEventListener('click', closeModal);
        byId('techForm').addEventListener('submit', function (e) {
          e.preventDefault();
          var data = { name: byId('tc_name').value.trim(), specialty: byId('tc_spec').value, shift: byId('tc_shift').value, availability: byId('tc_av').value };
          if (existing) Object.assign(existing, data);
          else state.technicians.unshift(Object.assign({ id: nextId('TCH', state.technicians) }, data));
          save(); closeModal(); render(); toast('Saved technician');
        });
      }

      function handleCsvExport() {
        if (activeView === 'assets') {
          exportCsv('cmms-equipment.csv', [
            { key: 'id', label: 'Asset Tag' }, { key: 'name', label: 'Name' }, { key: 'category', label: 'Category' },
            { key: 'location', label: 'Location' }, { key: 'manufacturer', label: 'Manufacturer' }, { key: 'model', label: 'Model' },
            { key: 'serialNumber', label: 'Serial #' }, { key: 'criticality', label: 'Criticality' }, { key: 'health', label: 'Health' },
            { key: 'runtimeHours', label: 'Meter Hours' }, { key: 'lastServiced', label: 'Last Serviced' }
          ], getFilteredAssets());
        } else if (activeView === 'pm') {
          exportCsv('cmms-pm-schedules.csv', [
            { key: 'id', label: 'PM #' }, { key: 'task', label: 'Task' }, { key: 'assetId', label: 'Asset ID' },
            { label: 'Asset Name', get: function (p) { return assetName(p.assetId); } },
            { key: 'frequency', label: 'Frequency' }, { key: 'assignee', label: 'Technician' },
            { label: 'Due Status', get: pmStatus }, { key: 'nextDue', label: 'Next Due' }, { key: 'lastCompleted', label: 'Last Completed' }
          ], getFilteredPms());
        } else if (activeView === 'wo') {
          exportCsv('cmms-work-orders.csv', [
            { key: 'id', label: 'WO #' }, { key: 'title', label: 'Title' }, { key: 'type', label: 'Type' },
            { key: 'assetId', label: 'Asset ID' }, { label: 'Asset Name', get: function (w) { return assetName(w.assetId); } },
            { key: 'priority', label: 'Priority' }, { key: 'status', label: 'Status' }, { key: 'assignee', label: 'Technician' },
            { key: 'dueDate', label: 'Due Date' }, { key: 'estimatedHours', label: 'Est Hours' }, { key: 'actualHours', label: 'Actual Hours' }
          ], getFilteredWos());
        } else if (activeView === 'parts') {
          exportCsv('cmms-spare-parts.csv', [
            { key: 'id', label: 'SKU' }, { key: 'name', label: 'Name' }, { key: 'category', label: 'Category' },
            { key: 'bin', label: 'Bin' }, { key: 'qty', label: 'Qty' }, { key: 'minStock', label: 'Reorder Pt' }, { key: 'unitCost', label: 'Unit Cost' }
          ], state.parts);
        } else if (activeView === 'techs') {
          exportCsv('cmms-technicians.csv', [
            { key: 'id', label: 'Tech ID' }, { key: 'name', label: 'Name' }, { key: 'specialty', label: 'Specialty' },
            { key: 'shift', label: 'Shift' }, { key: 'availability', label: 'Availability' }
          ], state.technicians);
        }
      }

      function render() {
        renderNav();
        renderTopbar();
        var root = byId('viewRoot');
        if (activeView === 'overview') renderOverview(root);
        else if (activeView === 'assets') renderAssets(root);
        else if (activeView === 'pm') renderPm(root);
        else if (activeView === 'wo') renderWo(root);
        else if (activeView === 'parts') renderParts(root);
        else if (activeView === 'techs') renderTechs(root);
      }

      byId('modalBackdrop').addEventListener('click', function (e) { if (e.target === byId('modalBackdrop')) closeModal(); });
      document.addEventListener('keydown', function (e) { if (e.key === 'Escape') closeModal(); });
      byId('resetBtn').addEventListener('click', function () {
        state = clone(SEED);
        save(); render(); toast('Demo CMMS data restored');
      });
      byId('exportJsonBtn').addEventListener('click', function () {
        downloadFile('cmms-backup-' + todayIso() + '.json', JSON.stringify(state, null, 2), 'application/json');
        toast('Downloaded full CMMS JSON backup');
      });

      render();
    })();
  </script>
</body>
</html>`;
}
