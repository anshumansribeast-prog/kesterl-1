export type CmmsTemplateId =
  | 'manufacturing'
  | 'healthcare'
  | 'facilities'
  | 'fleet'
  | 'datacenter';

export interface CmmsAssetSeed {
  id: string;
  name: string;
  location: string;
  manufacturer: string;
  criticality: 'Critical' | 'High' | 'Medium';
  status: 'Operational' | 'Degraded' | 'Down';
  health: number;
  uptime: number;
  meterLabel: string;
  meterValue: number;
  meterUnit: string;
  lastPmOffsetDays: number;
}

export interface CmmsPmSeed {
  id: string;
  name: string;
  assetId: string;
  frequency: 'Weekly' | 'Monthly' | 'Quarterly' | 'Meter-Based';
  assignee: string;
  nextDueOffsetDays: number;
  estHours: number;
  meterTrigger?: number;
  tasks: string;
}

export interface CmmsWorkOrderSeed {
  id: string;
  title: string;
  assetId: string;
  type: 'Breakdown' | 'Preventive' | 'Inspection' | 'Calibration';
  priority: 'Critical' | 'High' | 'Medium' | 'Low';
  status: 'Open' | 'In Progress' | 'Awaiting Parts' | 'Completed';
  assignee: string;
  dueOffsetDays: number;
  estHours: number;
  loggedHours: number;
  downtimeHrs: number;
  failureCode: string;
  description: string;
  checklist: Array<{ text: string; done: boolean }>;
  partsUsed: Array<{ code: string; name: string; qty: number; unitCost: number }>;
  notes: Array<{ ts: string; author: string; text: string }>;
}

export interface CmmsPartSeed {
  code: string;
  name: string;
  qty: number;
  reorderAt: number;
  unitCost: number;
  bin: string;
}

export interface CmmsTemplate {
  id: CmmsTemplateId;
  label: string;
  shortLabel: string;
  tagline: string;
  accent: string;
  accentHover: string;
  accentSoft: string;
  laborRate: number;
  technicians: string[];
  failureCodes: string[];
  assets: CmmsAssetSeed[];
  pmSchedules: CmmsPmSeed[];
  workOrders: CmmsWorkOrderSeed[];
  parts: CmmsPartSeed[];
  auditLog: Array<{ ts: string; text: string }>;
}

const TEMPLATES: Record<CmmsTemplateId, CmmsTemplate> = {
  manufacturing: {
    id: 'manufacturing',
    label: 'Manufacturing Plant CMMS',
    shortLabel: 'Plant CMMS',
    tagline: 'CNC Lines, Hydraulic Presses, LOTO Checklists, MRO Parts & OEE Reliability',
    accent: '#0f766e',
    accentHover: '#115e59',
    accentSoft: 'rgba(15, 118, 110, 0.12)',
    laborRate: 65,
    technicians: ['A. Sharma', 'R. Patel', 'K. Verma', 'M. Khan', 'S. Nair'],
    failureCodes: ['VIB-01 Bearing Wear', 'HYD-02 Seal Leak', 'ELC-03 Overheat', 'CAL-04 Drift', 'LUB-05 Starvation'],
    assets: [
      { id: 'AST-CNC-04', name: '5-Axis CNC Machining Center #4', location: 'Bay A · Line 1', manufacturer: 'Haas UMC-750', criticality: 'Critical', status: 'Degraded', health: 68, uptime: 91.4, meterLabel: 'Spindle Hours', meterValue: 4820, meterUnit: 'hrs', lastPmOffsetDays: -28 },
      { id: 'AST-HYD-07', name: 'Hydraulic Stamping Press 120T', location: 'Bay B · Line 2', manufacturer: 'Schuler HP-120', criticality: 'Critical', status: 'Down', health: 54, uptime: 86.2, meterLabel: 'Stroke Count', meterValue: 184200, meterUnit: 'cycles', lastPmOffsetDays: -34 },
      { id: 'AST-HVAC-02', name: 'Industrial Process Chiller #2', location: 'Roof Deck North', manufacturer: 'Trane RTAC-185', criticality: 'High', status: 'Operational', health: 91, uptime: 98.7, meterLabel: 'Run Hours', meterValue: 6150, meterUnit: 'hrs', lastPmOffsetDays: -84 },
      { id: 'AST-ELC-01', name: 'Main 415V Distribution Switchgear', location: 'Substation A', manufacturer: 'ABB UniGear', criticality: 'Critical', status: 'Operational', health: 96, uptime: 99.8, meterLabel: 'Load Hours', meterValue: 14200, meterUnit: 'hrs', lastPmOffsetDays: -25 },
      { id: 'AST-CMP-03', name: 'Rotary Screw Compressor #3', location: 'Utility Room West', manufacturer: 'Atlas Copco GA37', criticality: 'High', status: 'Operational', health: 93, uptime: 97.9, meterLabel: 'Run Hours', meterValue: 3980, meterUnit: 'hrs', lastPmOffsetDays: -4 },
      { id: 'AST-CNV-11', name: 'Overhead Packaging Conveyor #11', location: 'Packing Hall', manufacturer: 'Interroll Modular', criticality: 'Medium', status: 'Operational', health: 88, uptime: 96.5, meterLabel: 'Belt Hours', meterValue: 5110, meterUnit: 'hrs', lastPmOffsetDays: -2 },
    ],
    pmSchedules: [
      { id: 'PM-201', name: 'Quarterly Chiller Coil Service', assetId: 'AST-HVAC-02', frequency: 'Quarterly', assignee: 'R. Patel', nextDueOffsetDays: 2, estHours: 3.0, tasks: 'Inspect fan belts|Clean condenser coils|Log pressure delta' },
      { id: 'PM-202', name: 'Monthly Switchgear Thermography', assetId: 'AST-ELC-01', frequency: 'Monthly', assignee: 'K. Verma', nextDueOffsetDays: 4, estHours: 2.0, tasks: 'Arc-flash PPE check|Scan feeders F1-F8|Export thermal CSV' },
      { id: 'PM-203', name: 'Weekly CNC Coolant & Way-Lube Audit', assetId: 'AST-CNC-04', frequency: 'Weekly', assignee: 'A. Sharma', nextDueOffsetDays: -1, estHours: 1.0, tasks: 'Test refractometer Brix|Refill way-lube reservoir|Clean chip auger' },
      { id: 'PM-204', name: '5,000h Spindle Bearing Inspection', assetId: 'AST-CNC-04', frequency: 'Meter-Based', assignee: 'A. Sharma', nextDueOffsetDays: 6, estHours: 2.5, meterTrigger: 5000, tasks: 'Log RMS vibration spectrum|Inspect grease purge|Verify runout' },
      { id: 'PM-205', name: '190k Stroke Hydraulic Oil Particle Test', assetId: 'AST-HYD-07', frequency: 'Meter-Based', assignee: 'M. Khan', nextDueOffsetDays: 9, estHours: 1.5, meterTrigger: 190000, tasks: 'Pull clean sample bottle|Check breather filter|Verify oil temp' },
    ],
    workOrders: [
      {
        id: 'WO-1041', title: 'CNC Spindle Bearing Vibration Over Threshold', assetId: 'AST-CNC-04',
        type: 'Breakdown', priority: 'Critical', status: 'In Progress', assignee: 'A. Sharma',
        dueOffsetDays: 0, estHours: 4.5, loggedHours: 2.5, downtimeHrs: 3.2, failureCode: 'VIB-01 Bearing Wear',
        description: 'Accelerometer triggered 6.8 mm/s RMS alarm on Bay A main spindle. Replace front angular contact bearings and re-balance.',
        checklist: [
          { text: 'Lockout / Tagout (LOTO) main 415V disconnect', done: true },
          { text: 'Drain spindle coolant & verify zero pressure', done: true },
          { text: 'Pull bearing housing & inspect inner race', done: false },
          { text: 'Install SKF-6204 kit & run 15-min vibration check', done: false },
        ],
        partsUsed: [{ code: 'SKF-6204', name: 'Deep Groove Bearing 6204-2RS', qty: 1, unitCost: 24 }],
        notes: [{ ts: '09:15', author: 'A. Sharma', text: 'Isolated power and logged initial baseline reading at 6.8 mm/s.' }],
      },
      {
        id: 'WO-1042', title: 'Chiller #2 Condenser Coil Cleaning & Flush', assetId: 'AST-HVAC-02',
        type: 'Preventive', priority: 'High', status: 'Open', assignee: 'R. Patel',
        dueOffsetDays: 2, estHours: 3.0, loggedHours: 0, downtimeHrs: 0, failureCode: 'CAL-04 Drift',
        description: 'Quarterly PM coil descaling and refrigerant sub-cooling check prior to peak load cycle.',
        checklist: [
          { text: 'Inspect fan belts & tension deflection', done: false },
          { text: 'Wash condenser fins with non-corrosive coil cleaner', done: false },
          { text: 'Record suction/discharge pressures', done: false },
        ],
        partsUsed: [],
        notes: [{ ts: '08:00', author: 'System', text: 'Auto-generated from PM-201 Quarterly HVAC Schedule.' }],
      },
      {
        id: 'WO-1043', title: 'Hydraulic Press Main Cylinder Seal Replacement', assetId: 'AST-HYD-07',
        type: 'Breakdown', priority: 'High', status: 'Awaiting Parts', assignee: 'M. Khan',
        dueOffsetDays: 1, estHours: 5.0, loggedHours: 1.5, downtimeHrs: 4.5, failureCode: 'HYD-02 Seal Leak',
        description: 'Minor oil weep detected at piston rod seal during 120-ton stamping stroke.',
        checklist: [
          { text: 'Depressurize hydraulic accumulator bank', done: true },
          { text: 'Drain reservoir below manifold port', done: true },
          { text: 'Install Viton wiper & U-cup seal kit', done: false },
          { text: 'Pressure-test at 210 bar for 20 minutes', done: false },
        ],
        partsUsed: [{ code: 'HYD-SL9', name: 'Viton Seal Kit (63mm)', qty: 1, unitCost: 89 }],
        notes: [{ ts: '11:40', author: 'M. Khan', text: 'Waiting on additional backup seal kit from Bin C-08.' }],
      },
      {
        id: 'WO-1044', title: 'Main Switchgear IR Thermography Scan', assetId: 'AST-ELC-01',
        type: 'Inspection', priority: 'Medium', status: 'Open', assignee: 'K. Verma',
        dueOffsetDays: 4, estHours: 2.0, loggedHours: 0, downtimeHrs: 0, failureCode: 'ELC-03 Overheat',
        description: 'Monthly infrared thermal inspection across breaker lugs, busbars, and starter contacts.',
        checklist: [
          { text: 'Wear arc-flash PPE category 2', done: false },
          { text: 'Capture IR images of Feeders F1-F8', done: false },
          { text: 'Log any delta-T above 15°C', done: false },
        ],
        partsUsed: [],
        notes: [],
      },
      {
        id: 'WO-1045', title: 'Conveyor Belt Tension & Alignment Calibration', assetId: 'AST-CNV-11',
        type: 'Calibration', priority: 'Low', status: 'Completed', assignee: 'S. Nair',
        dueOffsetDays: -2, estHours: 1.5, loggedHours: 1.5, downtimeHrs: 0.4, failureCode: 'CAL-04 Drift',
        description: 'Resolved slight tracking drift toward east tail pulley.',
        checklist: [
          { text: 'Inspect lacing seam & rollers', done: true },
          { text: 'Adjust take-up screws & verify tracking', done: true },
        ],
        partsUsed: [{ code: 'BLT-V42', name: 'V-Belt A42 Drive Belt', qty: 1, unitCost: 19 }],
        notes: [{ ts: '16:20', author: 'S. Nair', text: 'Belt tracking centered under full packaging load.' }],
      },
      {
        id: 'WO-1046', title: 'Air Compressor Oil & Separator Filter Swap', assetId: 'AST-CMP-03',
        type: 'Preventive', priority: 'Medium', status: 'Completed', assignee: 'R. Patel',
        dueOffsetDays: -4, estHours: 2.0, loggedHours: 1.8, downtimeHrs: 0.6, failureCode: 'LUB-05 Starvation',
        description: '4,000-hour rotary screw compressor preventive service.',
        checklist: [
          { text: 'Replace synthetic ISO-46 compressor oil', done: true },
          { text: 'Swap air-oil separator element', done: true },
          { text: 'Verify relief valve & auto-drain', done: true },
        ],
        partsUsed: [{ code: 'FLT-OIL3', name: 'Oil Filter Element #3', qty: 2, unitCost: 16 }],
        notes: [{ ts: '14:10', author: 'R. Patel', text: 'Zero leaks; pressure steady at 7.4 bar.' }],
      },
    ],
    parts: [
      { code: 'SKF-6204', name: 'Deep Groove Bearing 6204-2RS', qty: 4, reorderAt: 10, unitCost: 24, bin: 'A-14' },
      { code: 'HYD-SL9', name: 'Viton Seal Kit (63mm)', qty: 2, reorderAt: 5, unitCost: 89, bin: 'C-08' },
      { code: 'BLT-V42', name: 'V-Belt A42 Drive Belt', qty: 14, reorderAt: 6, unitCost: 19, bin: 'B-02' },
      { code: 'FLT-OIL3', name: 'Oil Filter Element #3', qty: 3, reorderAt: 8, unitCost: 16, bin: 'D-01' },
      { code: 'SNS-PRX2', name: 'Inductive Proximity Sensor M12', qty: 11, reorderAt: 4, unitCost: 42, bin: 'E-06' },
      { code: 'LUB-ISO46', name: 'Synthetic ISO-46 Oil (5L)', qty: 9, reorderAt: 5, unitCost: 54, bin: 'W-03' },
    ],
    auditLog: [
      { ts: 'Today 11:40', text: 'M. Khan marked WO-1043 as Awaiting Parts (HYD-SL9).' },
      { ts: 'Today 09:15', text: 'A. Sharma started LOTO on AST-CNC-04 (WO-1041).' },
      { ts: 'Today 08:00', text: 'PM-201 generated preventive ticket WO-1042.' },
    ],
  },

  healthcare: {
    id: 'healthcare',
    label: 'Hospital & Biomedical CMMS',
    shortLabel: 'Biomed CMMS',
    tagline: 'MRI, Ventilators, Sterilizers, Calibration Compliance & Cleanroom HVAC',
    accent: '#0284c7',
    accentHover: '#0369a1',
    accentSoft: 'rgba(2, 132, 199, 0.12)',
    laborRate: 95,
    technicians: ['Dr. N. Rao (BME)', 'P. Menon', 'S. Kulkarni', 'T. Das', 'V. Iyer'],
    failureCodes: ['CAL-10 Drift', 'CRY-11 Helium Pressure', 'BAT-12 Cell Degradation', 'STR-13 Seal Temp', 'AIR-14 HEPA Delta'],
    assets: [
      { id: 'MED-MRI-01', name: '3T MRI Scanner Magnet Unit', location: 'Radiology · Wing B', manufacturer: 'Siemens MAGNETOM', criticality: 'Critical', status: 'Operational', health: 92, uptime: 99.1, meterLabel: 'Scan Hours', meterValue: 3240, meterUnit: 'hrs', lastPmOffsetDays: -14 },
      { id: 'MED-VNT-09', name: 'ICU Mechanical Ventilator #9', location: 'ICU Floor 3 · Bed 4', manufacturer: 'Dräger Evita V800', criticality: 'Critical', status: 'Degraded', health: 71, uptime: 94.6, meterLabel: 'Patient Hours', meterValue: 1890, meterUnit: 'hrs', lastPmOffsetDays: -42 },
      { id: 'MED-AUT-02', name: 'Steam Autoclave Sterilizer #2', location: 'CSSD Sterile Core', manufacturer: 'Getinge HS66', criticality: 'Critical', status: 'Down', health: 58, uptime: 88.3, meterLabel: 'Sterile Cycles', meterValue: 2410, meterUnit: 'cycles', lastPmOffsetDays: -30 },
      { id: 'MED-AHU-04', name: 'OR Cleanroom HEPA Air Handler #4', location: 'OT Block Roof', manufacturer: 'Camfil / Daikin', criticality: 'High', status: 'Operational', health: 95, uptime: 99.7, meterLabel: 'Run Hours', meterValue: 7420, meterUnit: 'hrs', lastPmOffsetDays: -18 },
      { id: 'MED-INF-18', name: 'Smart Infusion Pump Fleet #18', location: 'Ward 2A', manufacturer: 'B. Braun Space', criticality: 'Medium', status: 'Operational', health: 89, uptime: 97.4, meterLabel: 'Active Hours', meterValue: 1410, meterUnit: 'hrs', lastPmOffsetDays: -9 },
    ],
    pmSchedules: [
      { id: 'PM-H01', name: 'Weekly MRI Helium Level & Coldhead Audit', assetId: 'MED-MRI-01', frequency: 'Weekly', assignee: 'Dr. N. Rao (BME)', nextDueOffsetDays: 1, estHours: 1.5, tasks: 'Check helium pressure (>4.2 psi)|Log chill-water delta-T|Verify quench pipe cap' },
      { id: 'PM-H02', name: '2,000h Ventilator O2 Sensor Calibration', assetId: 'MED-VNT-09', frequency: 'Meter-Based', assignee: 'P. Menon', nextDueOffsetDays: -1, estHours: 2.0, meterTrigger: 2000, tasks: 'Replace galvanic O2 cell|Leak test breathing circuit|Sign biomedical sticker' },
      { id: 'PM-H03', name: 'Monthly OR HEPA Differential Pressure Check', assetId: 'MED-AHU-04', frequency: 'Monthly', assignee: 'S. Kulkarni', nextDueOffsetDays: 5, estHours: 2.5, tasks: 'Verify positive pressure >= 15 Pa|Particle count sample|Inspect dampers' },
    ],
    workOrders: [
      {
        id: 'WO-H401', title: 'Autoclave Door Gasket Steam Leak Remediation', assetId: 'MED-AUT-02',
        type: 'Breakdown', priority: 'Critical', status: 'In Progress', assignee: 'T. Das',
        dueOffsetDays: 0, estHours: 3.5, loggedHours: 2.0, downtimeHrs: 2.8, failureCode: 'STR-13 Seal Temp',
        description: 'Chamber failed Bowie-Dick vacuum leak test at 134°C. Replace silicone perimeter door gasket.',
        checklist: [
          { text: 'Cool chamber & lock out steam header', done: true },
          { text: 'Strip old silicone gasket & clean groove', done: true },
          { text: 'Fit replacement Getinge gasket kit', done: false },
          { text: 'Pass 3 consecutive biological indicator runs', done: false },
        ],
        partsUsed: [{ code: 'BIO-GSK2', name: 'Autoclave Silicone Door Gasket', qty: 1, unitCost: 145 }],
        notes: [{ ts: '10:15', author: 'T. Das', text: 'Chamber vented safely; awaiting torque check.' }],
      },
      {
        id: 'WO-H402', title: 'Ventilator O2 Cell Drift Calibration', assetId: 'MED-VNT-09',
        type: 'Calibration', priority: 'High', status: 'Awaiting Parts', assignee: 'P. Menon',
        dueOffsetDays: 1, estHours: 2.0, loggedHours: 0.5, downtimeHrs: 1.5, failureCode: 'CAL-10 Drift',
        description: 'Self-test flagged FiO2 sensor reading 4% off certified gas span.',
        checklist: [
          { text: 'Quarantine unit & tag Out-of-Service', done: true },
          { text: 'Install fresh O2 fuel cell sensor', done: false },
          { text: 'Run ISO 80601 flow verification', done: false },
        ],
        partsUsed: [],
        notes: [],
      },
      {
        id: 'WO-H403', title: 'MRI Cryocooler Coldhead Weekly Check', assetId: 'MED-MRI-01',
        type: 'Preventive', priority: 'Medium', status: 'Open', assignee: 'Dr. N. Rao (BME)',
        dueOffsetDays: 2, estHours: 1.5, loggedHours: 0, downtimeHrs: 0, failureCode: 'CRY-11 Helium Pressure',
        description: 'Routine magnet cryogen telemetry audit.',
        checklist: [
          { text: 'Verify cryogen fill >= 78%', done: false },
          { text: 'Check RF room door fingerstock', done: false },
        ],
        partsUsed: [],
        notes: [],
      },
      {
        id: 'WO-H404', title: 'OR Cleanroom Pre-Filter Swap', assetId: 'MED-AHU-04',
        type: 'Preventive', priority: 'Low', status: 'Completed', assignee: 'S. Kulkarni',
        dueOffsetDays: -3, estHours: 2.0, loggedHours: 1.8, downtimeHrs: 0.3, failureCode: 'AIR-14 HEPA Delta',
        description: 'Replaced MERV-13 pre-filter bank serving Operating Room 4.',
        checklist: [
          { text: 'Swap 6 pleated pre-filters', done: true },
          { text: 'Confirm airflow CFM balance', done: true },
        ],
        partsUsed: [{ code: 'FLT-HEPA4', name: 'MERV-13 Pre-Filter 24x24', qty: 6, unitCost: 22 }],
        notes: [],
      },
    ],
    parts: [
      { code: 'BIO-O2C', name: 'Galvanic O2 Ventilator Sensor', qty: 2, reorderAt: 5, unitCost: 118, bin: 'BME-03' },
      { code: 'BIO-GSK2', name: 'Autoclave Silicone Door Gasket', qty: 1, reorderAt: 3, unitCost: 145, bin: 'CSSD-01' },
      { code: 'FLT-HEPA4', name: 'MERV-13 Pre-Filter 24x24', qty: 18, reorderAt: 8, unitCost: 22, bin: 'HVAC-02' },
      { code: 'BAT-LI12', name: 'Defibrillator / Pump Li-Ion Pack', qty: 6, reorderAt: 4, unitCost: 92, bin: 'BME-08' },
    ],
    auditLog: [
      { ts: 'Today 10:15', text: 'T. Das isolated MED-AUT-02 steam header for WO-H401.' },
      { ts: 'Today 08:20', text: 'PM-H02 flagged overdue O2 calibration on MED-VNT-09.' },
    ],
  },

  facilities: {
    id: 'facilities',
    label: 'Commercial Facilities CMMS',
    shortLabel: 'Facilities CMMS',
    tagline: 'Elevators, Rooftop HVAC, Fire Safety, Tenant SLAs & Building Automation',
    accent: '#4f46e5',
    accentHover: '#4338ca',
    accentSoft: 'rgba(79, 70, 229, 0.12)',
    laborRate: 72,
    technicians: ['J. Carter', 'L. Fernandez', 'D. Patel', 'E. Kim', 'M. Brooks'],
    failureCodes: ['ELV-01 Door Sensor', 'HVC-02 Refrigerant', 'FIR-03 Zone Fault', 'PLM-04 Valve Leak', 'ELC-05 Breaker Trip'],
    assets: [
      { id: 'FAC-ELV-01', name: 'Tower A Passenger Elevator #1', location: 'Lobby Core A', manufacturer: 'Otis Gen2', criticality: 'Critical', status: 'Degraded', health: 74, uptime: 95.8, meterLabel: 'Trips', meterValue: 94200, meterUnit: 'trips', lastPmOffsetDays: -22 },
      { id: 'FAC-RTU-03', name: 'Rooftop HVAC Chiller Plant #3', location: 'Roof Mechanical', manufacturer: 'Carrier AquaForce', criticality: 'Critical', status: 'Operational', health: 90, uptime: 98.4, meterLabel: 'Run Hours', meterValue: 5410, meterUnit: 'hrs', lastPmOffsetDays: -38 },
      { id: 'FAC-FIR-01', name: 'Addressable Fire Alarm Panel', location: 'Security Desk L1', manufacturer: 'Honeywell Notifier', criticality: 'Critical', status: 'Operational', health: 98, uptime: 99.9, meterLabel: 'Days Active', meterValue: 412, meterUnit: 'days', lastPmOffsetDays: -12 },
      { id: 'FAC-PMP-02', name: 'Domestic Booster Pump Skid', location: 'Basement B2', manufacturer: 'Grundfos Hydro MPC', criticality: 'High', status: 'Operational', health: 87, uptime: 97.6, meterLabel: 'Pump Hours', meterValue: 4230, meterUnit: 'hrs', lastPmOffsetDays: -19 },
    ],
    pmSchedules: [
      { id: 'PM-F01', name: 'Monthly Elevator Door Optical Safety Check', assetId: 'FAC-ELV-01', frequency: 'Monthly', assignee: 'J. Carter', nextDueOffsetDays: -1, estHours: 1.5, tasks: 'Test light curtain interrupt|Inspect sill tracks|Verify emergency phone' },
      { id: 'PM-F02', name: 'Quarterly Fire Panel Horn/Strobe Test', assetId: 'FAC-FIR-01', frequency: 'Quarterly', assignee: 'M. Brooks', nextDueOffsetDays: 4, estHours: 3.0, tasks: 'Notify central monitoring|Cycle zones 1-12|Confirm backup battery load' },
      { id: 'PM-F03', name: '6,000h RTU Economizer Damper Calibration', assetId: 'FAC-RTU-03', frequency: 'Meter-Based', assignee: 'L. Fernandez', nextDueOffsetDays: 8, estHours: 2.0, meterTrigger: 6000, tasks: 'Lubricate actuator linkage|Check CO2 sensor ppm|Verify damper seal' },
    ],
    workOrders: [
      {
        id: 'WO-F201', title: 'Elevator #1 Floor 6 Door Re-Open Delay', assetId: 'FAC-ELV-01',
        type: 'Breakdown', priority: 'High', status: 'In Progress', assignee: 'J. Carter',
        dueOffsetDays: 0, estHours: 2.5, loggedHours: 1.0, downtimeHrs: 1.2, failureCode: 'ELV-01 Door Sensor',
        description: 'Tenant SLA logged intermittent door dwell on Floor 6 lobby.',
        checklist: [
          { text: 'Place elevator in Inspection Mode', done: true },
          { text: 'Clean infrared optical curtain', done: false },
          { text: 'Verify door close torque limit', done: false },
        ],
        partsUsed: [],
        notes: [{ ts: '09:40', author: 'J. Carter', text: 'Dust buildup found on emitter strip.' }],
      },
      {
        id: 'WO-F202', title: 'Quarterly Fire Suppression & Horn Test', assetId: 'FAC-FIR-01',
        type: 'Preventive', priority: 'Critical', status: 'Open', assignee: 'M. Brooks',
        dueOffsetDays: 4, estHours: 3.0, loggedHours: 0, downtimeHrs: 0, failureCode: 'FIR-03 Zone Fault',
        description: 'Statutory building code quarterly life-safety inspection.',
        checklist: [
          { text: 'Place monitoring account on Test Mode', done: false },
          { text: 'Verify all pull stations & strobes', done: false },
        ],
        partsUsed: [],
        notes: [],
      },
      {
        id: 'WO-F203', title: 'Basement Booster Pump Pressure Valve Tune', assetId: 'FAC-PMP-02',
        type: 'Calibration', priority: 'Low', status: 'Completed', assignee: 'D. Patel',
        dueOffsetDays: -2, estHours: 1.5, loggedHours: 1.5, downtimeHrs: 0.2, failureCode: 'PLM-04 Valve Leak',
        description: 'Calibrated PRV setpoint to 5.4 bar for upper tenant floors.',
        checklist: [{ text: 'Check suction gauge', done: true }, { text: 'Set VFD PID ramp', done: true }],
        partsUsed: [{ code: 'PLM-PRV', name: 'Brass PRV Diaphragm Kit', qty: 1, unitCost: 68 }],
        notes: [],
      },
    ],
    parts: [
      { code: 'ELV-OPT', name: 'Elevator Infrared Door Curtain', qty: 2, reorderAt: 3, unitCost: 260, bin: 'CORE-A1' },
      { code: 'FIR-SMK', name: 'Addressable Photoelectric Detector', qty: 12, reorderAt: 5, unitCost: 48, bin: 'SEC-04' },
      { code: 'PLM-PRV', name: 'Brass PRV Diaphragm Kit', qty: 3, reorderAt: 4, unitCost: 68, bin: 'B2-07' },
      { code: 'LED-DRV', name: '0-10V Commercial LED Driver 40W', qty: 24, reorderAt: 10, unitCost: 29, bin: 'ELC-12' },
    ],
    auditLog: [
      { ts: 'Today 09:40', text: 'J. Carter placed FAC-ELV-01 in Inspection Mode (WO-F201).' },
      { ts: 'Today 07:55', text: 'Completed statutory check on FAC-PMP-02.' },
    ],
  },

  fleet: {
    id: 'fleet',
    label: 'Fleet & Logistics CMMS',
    shortLabel: 'Fleet CMMS',
    tagline: 'Trucks, Forklifts, Odometer PMs, DOT Inspections & Depot Tire Bays',
    accent: '#d97706',
    accentHover: '#b45309',
    accentSoft: 'rgba(217, 119, 6, 0.12)',
    laborRate: 78,
    technicians: ['C. Diaz', 'B. Singh', 'H. Morales', 'G. Novak', 'A. Okafor'],
    failureCodes: ['BRK-01 Pad Wear', 'TIR-02 Sidewall', 'ENG-03 DPF Regen', 'HYD-04 Mast Leak', 'BAT-05 Dead Cell'],
    assets: [
      { id: 'FLT-TRK-14', name: 'Class 8 Semi Tractor #14', location: 'Depot Bay 2', manufacturer: 'Freightliner Cascadia', criticality: 'Critical', status: 'Degraded', health: 72, uptime: 93.2, meterLabel: 'Odometer', meterValue: 248400, meterUnit: 'km', lastPmOffsetDays: -26 },
      { id: 'FLT-FRK-06', name: 'Electric Reach Forklift #6', location: 'Cold Dock A', manufacturer: 'Toyota 8FBCU25', criticality: 'High', status: 'Operational', health: 89, uptime: 97.1, meterLabel: 'Engine Hours', meterValue: 3120, meterUnit: 'hrs', lastPmOffsetDays: -14 },
      { id: 'FLT-VAN-22', name: 'Last-Mile Sprinter Van #22', location: 'Route North', manufacturer: 'Mercedes eSprinter', criticality: 'High', status: 'Down', health: 61, uptime: 87.9, meterLabel: 'Odometer', meterValue: 82900, meterUnit: 'km', lastPmOffsetDays: -45 },
      { id: 'FLT-TRL-08', name: '53ft Refrigerated Trailer #8', location: 'Yard Lane 4', manufacturer: 'Thermo King / Utility', criticality: 'Critical', status: 'Operational', health: 94, uptime: 98.8, meterLabel: 'Reefer Hours', meterValue: 4180, meterUnit: 'hrs', lastPmOffsetDays: -10 },
    ],
    pmSchedules: [
      { id: 'PM-L01', name: '250k km Full Tractor PM-B Service', assetId: 'FLT-TRK-14', frequency: 'Meter-Based', assignee: 'C. Diaz', nextDueOffsetDays: 3, estHours: 4.0, meterTrigger: 250000, tasks: 'Drain 15W-40 oil & swap filters|Measure steer brake linings|Inspect kingpins & fifth wheel' },
      { id: 'PM-L02', name: 'Weekly Forklift Mast & Battery Water Check', assetId: 'FLT-FRK-06', frequency: 'Weekly', assignee: 'B. Singh', nextDueOffsetDays: -1, estHours: 1.0, tasks: 'Check chain slack|Test horn & blue spot light|Top off distilled battery cells' },
      { id: 'PM-L03', name: 'Quarterly DOT Brake & Lighting Safety Audit', assetId: 'FLT-TRL-08', frequency: 'Quarterly', assignee: 'H. Morales', nextDueOffsetDays: 7, estHours: 2.0, tasks: 'Measure tread depth|Check ABS fault lamp|Inspect reefer door seals' },
    ],
    workOrders: [
      {
        id: 'WO-L301', title: 'Sprinter #22 Rear Brake Rotor & Pad Replacement', assetId: 'FLT-VAN-22',
        type: 'Breakdown', priority: 'Critical', status: 'In Progress', assignee: 'C. Diaz',
        dueOffsetDays: 0, estHours: 3.0, loggedHours: 1.5, downtimeHrs: 2.5, failureCode: 'BRK-01 Pad Wear',
        description: 'Driver pre-trip inspection flagged rear wear indicator under 3mm.',
        checklist: [
          { text: 'Chock front wheels & lift rear axle', done: true },
          { text: 'Replace rear ceramic pads & rotors', done: false },
          { text: 'Bleed calipers & road-test ABS', done: false },
        ],
        partsUsed: [{ code: 'BRK-KIT22', name: 'Heavy Duty Brake Pad Set', qty: 1, unitCost: 138 }],
        notes: [{ ts: '08:50', author: 'C. Diaz', text: 'Calipers clear; installing fresh rotor pair.' }],
      },
      {
        id: 'WO-L302', title: 'Tractor #14 DPF Differential Pressure Fault', assetId: 'FLT-TRK-14',
        type: 'Inspection', priority: 'High', status: 'Open', assignee: 'G. Novak',
        dueOffsetDays: 1, estHours: 2.0, loggedHours: 0, downtimeHrs: 0, failureCode: 'ENG-03 DPF Regen',
        description: 'Telematics logged SPN 3251 soot load warning.',
        checklist: [{ text: 'Connect OBD diagnostics & read soot %', done: false }, { text: 'Perform parked forced regen', done: false }],
        partsUsed: [],
        notes: [],
      },
      {
        id: 'WO-L303', title: 'Reefer Trailer #8 Compressor Belt Swap', assetId: 'FLT-TRL-08',
        type: 'Preventive', priority: 'Low', status: 'Completed', assignee: 'H. Morales',
        dueOffsetDays: -3, estHours: 1.5, loggedHours: 1.5, downtimeHrs: 0.4, failureCode: 'BRK-01 Pad Wear',
        description: 'Replaced cracked drive belt during yard PM.',
        checklist: [{ text: 'Replace belt & tension pulley', done: true }],
        partsUsed: [{ code: 'BLT-TK8', name: 'Thermo King Drive Belt', qty: 1, unitCost: 42 }],
        notes: [],
      },
    ],
    parts: [
      { code: 'BRK-KIT22', name: 'Heavy Duty Brake Pad Set', qty: 2, reorderAt: 4, unitCost: 138, bin: 'BAY-2A' },
      { code: 'OIL-15W40', name: 'Diesel 15W-40 Drum (20L)', qty: 6, reorderAt: 4, unitCost: 112, bin: 'LUB-01' },
      { code: 'BLT-TK8', name: 'Thermo King Drive Belt', qty: 5, reorderAt: 3, unitCost: 42, bin: 'RFR-02' },
      { code: 'TIR-295R', name: 'Steer Tire 295/75R22.5', qty: 3, reorderAt: 6, unitCost: 420, bin: 'TIRE-1' },
    ],
    auditLog: [
      { ts: 'Today 08:50', text: 'C. Diaz opened WO-L301 brake repair on FLT-VAN-22.' },
      { ts: 'Today 07:30', text: 'Telematics pushed odometer 248,400 km for FLT-TRK-14.' },
    ],
  },

  datacenter: {
    id: 'datacenter',
    label: 'Data Center Infrastructure CMMS',
    shortLabel: 'DCIM CMMS',
    tagline: 'UPS Banks, CRAC Cooling, Diesel Generators & Tier-IV Redundancy SLAs',
    accent: '#0d9488',
    accentHover: '#0f766e',
    accentSoft: 'rgba(13, 148, 136, 0.12)',
    laborRate: 110,
    technicians: ['S. Reddy', 'E. Chen', 'K. Bhatt', 'R. Wilson', 'N. Joshi'],
    failureCodes: ['UPS-01 Battery Impedance', 'CRC-02 Glycol Flow', 'GEN-03 Starter Voltage', 'PDU-04 Breaker Load', 'HUM-05 Sensor Drift'],
    assets: [
      { id: 'DC-UPS-01A', name: '1.2MW UPS Module A + Li-Ion Bank', location: 'Power Hall 1', manufacturer: 'Schneider Galaxy VX', criticality: 'Critical', status: 'Operational', health: 94, uptime: 99.99, meterLabel: 'Runtime Hrs', meterValue: 18420, meterUnit: 'hrs', lastPmOffsetDays: -16 },
      { id: 'DC-GEN-02', name: '2.5MW Standby Diesel Generator #2', location: 'Gen Yard East', manufacturer: 'Caterpillar C175-16', criticality: 'Critical', status: 'Degraded', health: 76, uptime: 98.2, meterLabel: 'Test Hours', meterValue: 642, meterUnit: 'hrs', lastPmOffsetDays: -32 },
      { id: 'DC-CRC-07', name: 'Precision CRAC Downflow Unit #7', location: 'White Space Row C', manufacturer: 'Vertiv Liebert PDX', criticality: 'Critical', status: 'Operational', health: 91, uptime: 99.95, meterLabel: 'Run Hours', meterValue: 11200, meterUnit: 'hrs', lastPmOffsetDays: -20 },
      { id: 'DC-PDU-12', name: 'Smart Rack PDU Busway #12', location: 'Cage 4 · Row B', manufacturer: 'Eaton ePDU G3', criticality: 'High', status: 'Operational', health: 97, uptime: 99.98, meterLabel: 'Load Days', meterValue: 590, meterUnit: 'days', lastPmOffsetDays: -8 },
    ],
    pmSchedules: [
      { id: 'PM-D01', name: 'Monthly Diesel Generator Load-Bank Test', assetId: 'DC-GEN-02', frequency: 'Monthly', assignee: 'S. Reddy', nextDueOffsetDays: -1, estHours: 3.0, tasks: 'Check coolant heater & oil sump|Run 60-min transfer load at 70%|Test fuel polishing flow' },
      { id: 'PM-D02', name: 'Quarterly UPS Battery String Impedance Scan', assetId: 'DC-UPS-01A', frequency: 'Quarterly', assignee: 'E. Chen', nextDueOffsetDays: 3, estHours: 4.0, tasks: 'Measure cell internal resistance|IR scan DC breaker lugs|Verify BMS alarm relay' },
      { id: 'PM-D03', name: 'Weekly CRAC Humidifier & Condensate Inspection', assetId: 'DC-CRC-07', frequency: 'Weekly', assignee: 'K. Bhatt', nextDueOffsetDays: 2, estHours: 1.0, tasks: 'Check drain pan float switch|Confirm supply air 18.5°C|Verify EC fan RPM' },
    ],
    workOrders: [
      {
        id: 'WO-D501', title: 'Generator #2 Crank Battery Bank Low Voltage', assetId: 'DC-GEN-02',
        type: 'Breakdown', priority: 'Critical', status: 'In Progress', assignee: 'S. Reddy',
        dueOffsetDays: 0, estHours: 2.5, loggedHours: 1.0, downtimeHrs: 0.8, failureCode: 'GEN-03 Starter Voltage',
        description: 'BMS flagged starter bank B resting at 23.1V (threshold 24.4V). Replace AGM cranking pair.',
        checklist: [
          { text: 'Verify Generator #1 online for N+1 failover', done: true },
          { text: 'Isolate charger DC breaker', done: true },
          { text: 'Install matched AGM 12V pair', done: false },
          { text: 'Execute 5-min no-load crank test', done: false },
        ],
        partsUsed: [{ code: 'BAT-AGM24', name: 'AGM Starter Battery 12V 200Ah', qty: 2, unitCost: 340 }],
        notes: [{ ts: '09:05', author: 'S. Reddy', text: 'Redundant unit DC-GEN-01 confirmed standby-ready.' }],
      },
      {
        id: 'WO-D502', title: 'UPS Module A Quarterly Thermal & Impedance Audit', assetId: 'DC-UPS-01A',
        type: 'Preventive', priority: 'High', status: 'Open', assignee: 'E. Chen',
        dueOffsetDays: 3, estHours: 4.0, loggedHours: 0, downtimeHrs: 0, failureCode: 'UPS-01 Battery Impedance',
        description: 'Full MOP-approved preventive inspection under dual-bus load.',
        checklist: [{ text: 'Approve Method of Procedure (MOP)', done: false }, { text: 'Log string ohm values', done: false }],
        partsUsed: [],
        notes: [],
      },
      {
        id: 'WO-D503', title: 'CRAC #7 Supply Temp Sensor Calibration', assetId: 'DC-CRC-07',
        type: 'Calibration', priority: 'Low', status: 'Completed', assignee: 'K. Bhatt',
        dueOffsetDays: -2, estHours: 1.0, loggedHours: 1.0, downtimeHrs: 0, failureCode: 'HUM-05 Sensor Drift',
        description: 'Re-calibrated NTC return thermistor against NIST reference.',
        checklist: [{ text: 'Verify offset < 0.2°C', done: true }],
        partsUsed: [],
        notes: [],
      },
    ],
    parts: [
      { code: 'BAT-AGM24', name: 'AGM Starter Battery 12V 200Ah', qty: 2, reorderAt: 4, unitCost: 340, bin: 'PWR-G2' },
      { code: 'CAP-DC40', name: 'UPS DC Bus Filter Capacitor', qty: 6, reorderAt: 4, unitCost: 190, bin: 'PWR-U1' },
      { code: 'FLT-CRAC', name: 'CRAC Pleated Filter 20x25', qty: 16, reorderAt: 8, unitCost: 31, bin: 'COOL-3' },
      { code: 'GLY-25L', name: 'Inhibited Glycol Loop Mix (25L)', qty: 3, reorderAt: 5, unitCost: 148, bin: 'COOL-8' },
    ],
    auditLog: [
      { ts: 'Today 09:05', text: 'S. Reddy verified N+1 failover before starting WO-D501.' },
      { ts: 'Today 07:00', text: 'CRAC #7 calibration passed NIST tolerance.' },
    ],
  },
};

export function listCmmsTemplates(): Array<{
  id: CmmsTemplateId;
  label: string;
  shortLabel: string;
  tagline: string;
}> {
  return Object.values(TEMPLATES).map((t) => ({
    id: t.id,
    label: t.label,
    shortLabel: t.shortLabel,
    tagline: t.tagline,
  }));
}

export function detectCmmsTemplateId(prompt: string): CmmsTemplateId {
  const q = (prompt || '').toLowerCase();
  if (/\b(hospital|clinic|medical|biomed|biomedical|mri|ventilator|autoclave|healthcare|pharma|patient|cssd|cleanroom)\b/i.test(q)) {
    return 'healthcare';
  }
  if (/\b(fleet|truck|forklift|vehicle|transport|logistics|depot|bus|van|trailer|odometer|dot|telematics|reefer)\b/i.test(q)) {
    return 'fleet';
  }
  if (/\b(data\s*center|datacenter|dcim|ups|generator|crac|server\s*room|colocation|pdu|tier\s*iv|tier\s*4|noc)\b/i.test(q)) {
    return 'datacenter';
  }
  if (/\b(building|facility|facilities|hotel|campus|mall|office|real\s*estate|elevator|tenant|property|apartment|fire\s*panel)\b/i.test(q)) {
    return 'facilities';
  }
  return 'manufacturing';
}

export function getCmmsTemplate(id: CmmsTemplateId): CmmsTemplate {
  return TEMPLATES[id] || TEMPLATES.manufacturing;
}

export function generateCmmsFullStackScaffold(
  templateId: CmmsTemplateId,
  appTitle: string,
): { sqlSchema: string; tsTypes: string; apiSpec: Record<string, unknown> } {
  const tpl = getCmmsTemplate(templateId);
  const safeName = (appTitle || tpl.label).replace(/[^\w\s-]/g, '').trim();

  const sqlSchema = `-- ${safeName} (${tpl.label}) — Multi-Site Relational Database Schema
CREATE TABLE sites (
  id VARCHAR(40) PRIMARY KEY,
  code VARCHAR(24) UNIQUE NOT NULL,
  name VARCHAR(160) NOT NULL,
  region VARCHAR(80),
  city VARCHAR(80),
  manager VARCHAR(80),
  labor_rate_usd NUMERIC(8,2) DEFAULT ${tpl.laborRate},
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE assets (
  id VARCHAR(40) PRIMARY KEY,
  site_id VARCHAR(40) REFERENCES sites(id) ON DELETE CASCADE,
  name VARCHAR(160) NOT NULL,
  location VARCHAR(120) NOT NULL,
  manufacturer VARCHAR(120),
  criticality VARCHAR(20) CHECK (criticality IN ('Critical','High','Medium')),
  status VARCHAR(24) CHECK (status IN ('Operational','Degraded','Down')),
  health_pct INT DEFAULT 100,
  uptime_pct NUMERIC(5,2) DEFAULT 99.00,
  meter_label VARCHAR(40) NOT NULL,
  meter_value NUMERIC(12,2) DEFAULT 0,
  meter_unit VARCHAR(20) NOT NULL,
  last_pm_date DATE,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE pm_schedules (
  id VARCHAR(40) PRIMARY KEY,
  site_id VARCHAR(40) REFERENCES sites(id) ON DELETE CASCADE,
  name VARCHAR(160) NOT NULL,
  asset_id VARCHAR(40) REFERENCES assets(id) ON DELETE CASCADE,
  frequency VARCHAR(24) CHECK (frequency IN ('Weekly','Monthly','Quarterly','Meter-Based')),
  assignee VARCHAR(80),
  next_due DATE NOT NULL,
  meter_trigger NUMERIC(12,2),
  est_hours NUMERIC(5,2) DEFAULT 1.5,
  task_template TEXT
);

CREATE TABLE work_orders (
  id VARCHAR(40) PRIMARY KEY,
  title VARCHAR(200) NOT NULL,
  asset_id VARCHAR(40) REFERENCES assets(id),
  wo_type VARCHAR(24) CHECK (wo_type IN ('Breakdown','Preventive','Inspection','Calibration')),
  priority VARCHAR(20) CHECK (priority IN ('Critical','High','Medium','Low')),
  status VARCHAR(24) CHECK (status IN ('Open','In Progress','Awaiting Parts','Completed')),
  assignee VARCHAR(80),
  failure_code VARCHAR(80),
  due_date DATE NOT NULL,
  est_hours NUMERIC(5,2) DEFAULT 2.0,
  logged_hours NUMERIC(5,2) DEFAULT 0,
  downtime_hrs NUMERIC(6,2) DEFAULT 0,
  description TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE spare_parts (
  code VARCHAR(40) PRIMARY KEY,
  name VARCHAR(160) NOT NULL,
  bin_location VARCHAR(40),
  qty INT NOT NULL DEFAULT 0,
  reorder_at INT NOT NULL DEFAULT 5,
  unit_cost_usd NUMERIC(10,2) NOT NULL DEFAULT 0
);

CREATE TABLE part_issuances (
  id BIGSERIAL PRIMARY KEY,
  work_order_id VARCHAR(40) REFERENCES work_orders(id) ON DELETE CASCADE,
  part_code VARCHAR(40) REFERENCES spare_parts(code),
  qty INT NOT NULL,
  unit_cost_usd NUMERIC(10,2) NOT NULL,
  issued_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE meter_readings (
  id BIGSERIAL PRIMARY KEY,
  asset_id VARCHAR(40) REFERENCES assets(id) ON DELETE CASCADE,
  reading_value NUMERIC(12,2) NOT NULL,
  recorded_by VARCHAR(80),
  recorded_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE audit_log (
  id BIGSERIAL PRIMARY KEY,
  event_text TEXT NOT NULL,
  created_at TIMESTAMPTZ DEFAULT NOW()
);
`;

  const tsTypes = `// ${safeName} (${tpl.label}) — TypeScript Domain Interfaces
export type WorkOrderStatus = 'Open' | 'In Progress' | 'Awaiting Parts' | 'Completed';
export type WorkOrderPriority = 'Critical' | 'High' | 'Medium' | 'Low';
export type WorkOrderType = 'Breakdown' | 'Preventive' | 'Inspection' | 'Calibration';

export interface CmmsAsset {
  id: string;
  name: string;
  location: string;
  manufacturer: string;
  criticality: 'Critical' | 'High' | 'Medium';
  status: 'Operational' | 'Degraded' | 'Down';
  health: number;
  uptime: number;
  meterLabel: string;
  meterValue: number;
  meterUnit: string;
  lastPm: string;
}

export interface CmmsPmSchedule {
  id: string;
  name: string;
  assetId: string;
  frequency: 'Weekly' | 'Monthly' | 'Quarterly' | 'Meter-Based';
  assignee: string;
  nextDue: string;
  estHours: number;
  meterTrigger?: number;
  tasks: string[];
}

export interface CmmsWorkOrder {
  id: string;
  title: string;
  assetId: string;
  type: WorkOrderType;
  priority: WorkOrderPriority;
  status: WorkOrderStatus;
  assignee: string;
  failureCode: string;
  dueDate: string;
  estHours: number;
  loggedHours: number;
  downtimeHrs: number;
  description: string;
  checklist: Array<{ text: string; done: boolean }>;
  partsUsed: Array<{ code: string; name: string; qty: number; unitCost: number }>;
  notes: Array<{ ts: string; author: string; text: string }>;
}
`;

  const apiSpec = {
    template: tpl.id,
    label: tpl.label,
    appTitle: safeName,
    laborRateUsd: tpl.laborRate,
    failureCodes: tpl.failureCodes,
    endpoints: [
      { method: 'GET', path: '/api/cmms/assets', description: 'List equipment hierarchy with health, uptime & meter values' },
      { method: 'POST', path: '/api/cmms/assets/:id/meters', description: 'Log new meter reading and trigger meter-based PM schedules' },
      { method: 'GET', path: '/api/cmms/pm-schedules', description: 'List recurring calendar & meter-based PM schedules' },
      { method: 'POST', path: '/api/cmms/pm-schedules/:id/generate-wo', description: 'Generate a live Work Order with checklist from a PM schedule' },
      { method: 'GET', path: '/api/cmms/work-orders', description: 'Query work orders for Table or Kanban views with filters' },
      { method: 'PATCH', path: '/api/cmms/work-orders/:id/status', description: 'Move Work Order across Kanban stages (Open -> In Progress -> Awaiting Parts -> Completed)' },
      { method: 'POST', path: '/api/cmms/work-orders/:id/issue-part', description: 'Atomically deduct spare part stock and attach cost to ticket' },
      { method: 'GET', path: '/api/cmms/reports/reliability', description: 'Calculate MTTR, MTBF, PM compliance %, labor & parts cost rollup' },
    ],
  };

  return { sqlSchema, tsTypes, apiSpec };
}
