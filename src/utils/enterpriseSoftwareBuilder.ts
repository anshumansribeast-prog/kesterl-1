/**
 * Zero-Error Interactive Enterprise & Business Software App Builder
 *
 * Generates complete, self-contained, single-file HTML5 web applications for
 * CMMS, CRM, HRMS, ERP, School/Hospital/Clinic/Fleet/Inventory Management,
 * Helpdesk/Ticketing, Kanban/Task Manager, Billing/POS, and custom operational
 * software — with working CRUD, search/filter, status toggles, inline SVG KPI
 * charts, CSV export, dark/light theme, XSS-safe rendering, and sandbox-safe
 * localStorage persistence.
 */

import { buildCmmsSoftwareHtml } from './cmmsTemplateBuilder.ts';

export type EnterpriseAppKind =
  | 'cmms'
  | 'crm'
  | 'hrms'
  | 'school'
  | 'hospital'
  | 'inventory'
  | 'helpdesk'
  | 'kanban'
  | 'billing'
  | 'erp'
  | 'custom_software';

interface ModuleColumn {
  key: string;
  label: string;
  type?: 'text' | 'badge' | 'number' | 'date';
}

interface ModuleField {
  key: string;
  label: string;
  type: 'text' | 'number' | 'date' | 'select';
  required?: boolean;
  options?: string[];
  placeholder?: string;
}

interface SoftwareModuleSpec {
  id: string;
  label: string;
  singular: string;
  description: string;
  columns: ModuleColumn[];
  fields: ModuleField[];
  filterKey?: string;
  filterOptions?: string[];
  statusToggleKey?: string;
  statusCycle?: string[];
  numericAdjustKey?: string;
  lowStockKey?: string;
  lowStockThresholdKey?: string;
  seedRows: Array<Record<string, string | number>>;
}

interface EnterpriseAppBlueprint {
  kind: EnterpriseAppKind;
  brandSubtitle: string;
  appTagline: string;
  defaultTitle: string;
  accent: string;
  accentHover: string;
  accentSoft: string;
  primaryModuleId: string;
  modules: SoftwareModuleSpec[];
}

export const ENTERPRISE_SOFTWARE_PATTERN =
  /\b(cmms|computerized maintenance|preventive maintenance|maintenance management|maintenance software|work orders?|asset management|equipment tracker|spare parts|erp|enterprise resource|crm|customer relationship|sales pipeline|hrms|human resource|payroll system|employee management|school management|student management|college management|hospital management|clinic management|patient management|pharmacy management|hotel management|fleet management|warehouse management|wms|inventory management|inventory system|inventory tracker|inventory software|stock management|pos system|point of sale|billing system|billing software|invoicing system|accounting software|helpdesk|help desk|ticketing system|ticket tracker|issue tracker|bug tracker|kanban|task manager|task management|project management|project tracker|management system|tracking system|operations software|enterprise software|business software|admin dashboard|admin panel|portal software)\b|प्रबंधन\s*प्रणाली|सॉफ्टवेयर/i;

export function detectEnterpriseAppKind(prompt: string): EnterpriseAppKind {
  const q = prompt.toLowerCase();
  if (/\b(cmms|computerized maintenance|preventive maintenance|maintenance management|maintenance software|work orders?|spare parts|equipment maintenance|asset maintenance)\b/i.test(q)) {
    return 'cmms';
  }
  if (/\b(crm|customer relationship|sales pipeline|lead management|deal tracker)\b/i.test(q)) {
    return 'crm';
  }
  if (/\b(hrms|hr software|human resource|employee management|payroll|attendance system|leave management)\b/i.test(q)) {
    return 'hrms';
  }
  if (/\b(school management|student management|college management|university management|lms|campus management)\b/i.test(q)) {
    return 'school';
  }
  if (/\b(hospital management|clinic management|patient management|pharmacy management|emr|ehr|medical record)\b/i.test(q)) {
    return 'hospital';
  }
  if (/\b(inventory|warehouse|wms|stock management|stock tracker|asset management)\b/i.test(q)) {
    return 'inventory';
  }
  if (/\b(helpdesk|help desk|ticketing|support ticket|issue tracker|bug tracker)\b/i.test(q)) {
    return 'helpdesk';
  }
  if (/\b(kanban|task manager|task management|todo app|project tracker|project management|sprint board)\b/i.test(q)) {
    return 'kanban';
  }
  if (/\b(pos|point of sale|billing|invoicing|invoice|accounting|expense tracker)\b/i.test(q)) {
    return 'billing';
  }
  if (/\b(erp|enterprise resource)\b/i.test(q)) {
    return 'erp';
  }
  return 'custom_software';
}

function getBlueprint(kind: EnterpriseAppKind, customTitle: string): EnterpriseAppBlueprint {
  switch (kind) {
    case 'cmms':
      return {
        kind: 'cmms',
        brandSubtitle: 'CMMS Operations',
        appTagline: 'Work orders, equipment assets, preventive maintenance, spare parts & technicians',
        defaultTitle: customTitle || 'PlantPulse CMMS',
        accent: '#0f766e',
        accentHover: '#115e59',
        accentSoft: 'rgba(15, 118, 110, 0.14)',
        primaryModuleId: 'work_orders',
        modules: [
          {
            id: 'work_orders',
            label: 'Work Orders',
            singular: 'Work Order',
            description: 'Track corrective, emergency, and preventive maintenance jobs from open to closed.',
            filterKey: 'status',
            filterOptions: ['Open', 'In Progress', 'On Hold', 'Completed'],
            statusToggleKey: 'status',
            statusCycle: ['Open', 'In Progress', 'On Hold', 'Completed'],
            columns: [
              { key: 'id', label: 'WO #' },
              { key: 'title', label: 'Title' },
              { key: 'asset', label: 'Asset' },
              { key: 'priority', label: 'Priority', type: 'badge' },
              { key: 'status', label: 'Status', type: 'badge' },
              { key: 'assignee', label: 'Technician' },
              { key: 'dueDate', label: 'Due Date', type: 'date' },
            ],
            fields: [
              { key: 'title', label: 'Work Order Title', type: 'text', required: true, placeholder: 'e.g., Replace conveyor drive belt' },
              { key: 'asset', label: 'Equipment / Asset', type: 'text', required: true, placeholder: 'e.g., Line A Conveyor #02' },
              { key: 'priority', label: 'Priority', type: 'select', options: ['Critical', 'High', 'Medium', 'Low'] },
              { key: 'status', label: 'Status', type: 'select', options: ['Open', 'In Progress', 'On Hold', 'Completed'] },
              { key: 'assignee', label: 'Assigned Technician', type: 'text', required: true, placeholder: 'e.g., Rajesh Kumar' },
              { key: 'dueDate', label: 'Due Date', type: 'date', required: true },
            ],
            seedRows: [
              { id: 'WO-1041', title: 'Replace hydraulic seal on Press #3', asset: 'Hydraulic Press #3', priority: 'Critical', status: 'In Progress', assignee: 'Rajesh Kumar', dueDate: '2026-12-29' },
              { id: 'WO-1042', title: 'Quarterly HVAC filter & coil service', asset: 'AHU Rooftop Unit 2', priority: 'Medium', status: 'Open', assignee: 'Elena Morales', dueDate: '2026-12-31' },
              { id: 'WO-1043', title: 'Inspect abnormal bearing vibration', asset: 'Air Compressor B1', priority: 'High', status: 'Open', assignee: 'David Chen', dueDate: '2026-12-30' },
              { id: 'WO-1044', title: 'Calibrate temperature probe sensor', asset: 'Boiler Steam Loop #1', priority: 'Medium', status: 'Completed', assignee: 'Priya Nair', dueDate: '2026-12-27' },
              { id: 'WO-1045', title: 'Lubricate robotic arm gearbox', asset: 'Packaging Arm R4', priority: 'Low', status: 'On Hold', assignee: 'Marcus Reed', dueDate: '2027-01-03' },
            ],
          },
          {
            id: 'assets',
            label: 'Assets',
            singular: 'Asset',
            description: 'Central equipment registry with serial numbers, plant locations, and operational health.',
            filterKey: 'health',
            filterOptions: ['Operational', 'Needs Service', 'Down'],
            statusToggleKey: 'health',
            statusCycle: ['Operational', 'Needs Service', 'Down'],
            columns: [
              { key: 'id', label: 'Asset Tag' },
              { key: 'name', label: 'Equipment Name' },
              { key: 'category', label: 'Category' },
              { key: 'location', label: 'Location' },
              { key: 'health', label: 'Health', type: 'badge' },
              { key: 'nextPm', label: 'Next PM', type: 'date' },
            ],
            fields: [
              { key: 'name', label: 'Equipment Name', type: 'text', required: true, placeholder: 'e.g., CNC Milling Machine #4' },
              { key: 'category', label: 'Category', type: 'select', options: ['Production', 'HVAC', 'Electrical', 'Pneumatics', 'Utilities', 'Packaging'] },
              { key: 'location', label: 'Plant Location', type: 'text', required: true, placeholder: 'e.g., Bay 2 - Floor A' },
              { key: 'health', label: 'Condition', type: 'select', options: ['Operational', 'Needs Service', 'Down'] },
              { key: 'nextPm', label: 'Next PM Date', type: 'date', required: true },
            ],
            seedRows: [
              { id: 'AST-201', name: 'Hydraulic Press #3', category: 'Production', location: 'Bay 1 · Line A', health: 'Needs Service', nextPm: '2027-01-05' },
              { id: 'AST-202', name: 'Air Compressor B1', category: 'Pneumatics', location: 'Utility Room West', health: 'Needs Service', nextPm: '2027-01-02' },
              { id: 'AST-203', name: 'AHU Rooftop Unit 2', category: 'HVAC', location: 'Roof Sector B', health: 'Operational', nextPm: '2027-01-14' },
              { id: 'AST-204', name: 'Boiler Steam Loop #1', category: 'Utilities', location: 'Boiler House', health: 'Operational', nextPm: '2027-01-20' },
              { id: 'AST-205', name: 'Packaging Arm R4', category: 'Packaging', location: 'Bay 3 · Line C', health: 'Down', nextPm: '2026-12-30' },
            ],
          },
          {
            id: 'pm_schedules',
            label: 'PM Schedules',
            singular: 'PM Task',
            description: 'Recurring preventive maintenance checklists to reduce unplanned downtime.',
            filterKey: 'status',
            filterOptions: ['Scheduled', 'Due Soon', 'Completed'],
            statusToggleKey: 'status',
            statusCycle: ['Scheduled', 'Due Soon', 'Completed'],
            columns: [
              { key: 'id', label: 'PM #' },
              { key: 'task', label: 'Checklist Task' },
              { key: 'asset', label: 'Asset' },
              { key: 'frequency', label: 'Frequency' },
              { key: 'status', label: 'Status', type: 'badge' },
              { key: 'nextDue', label: 'Next Due', type: 'date' },
            ],
            fields: [
              { key: 'task', label: 'PM Checklist Task', type: 'text', required: true, placeholder: 'e.g., Check belt tension & alignment' },
              { key: 'asset', label: 'Target Asset', type: 'text', required: true },
              { key: 'frequency', label: 'Frequency', type: 'select', options: ['Weekly', 'Bi-Weekly', 'Monthly', 'Quarterly', 'Annual'] },
              { key: 'status', label: 'Status', type: 'select', options: ['Scheduled', 'Due Soon', 'Completed'] },
              { key: 'nextDue', label: 'Next Due Date', type: 'date', required: true },
            ],
            seedRows: [
              { id: 'PM-301', task: 'Replace intake air filters', asset: 'Air Compressor B1', frequency: 'Monthly', status: 'Due Soon', nextDue: '2026-12-30' },
              { id: 'PM-302', task: 'Hydraulic oil viscosity lab test', asset: 'Hydraulic Press #3', frequency: 'Quarterly', status: 'Scheduled', nextDue: '2027-01-12' },
              { id: 'PM-303', task: 'Infrared electrical panel scan', asset: 'Main Switchgear MCC-1', frequency: 'Annual', status: 'Scheduled', nextDue: '2027-02-15' },
              { id: 'PM-304', task: 'Emergency stop interlock test', asset: 'Packaging Arm R4', frequency: 'Weekly', status: 'Completed', nextDue: '2027-01-04' },
            ],
          },
          {
            id: 'parts',
            label: 'Spare Parts',
            singular: 'Spare Part',
            description: 'Storeroom inventory with reorder points, unit costs, and instant +/- stock adjustments.',
            filterKey: 'category',
            filterOptions: ['Seals & Bearings', 'Filters', 'Electrical', 'Sensors', 'Lubricants'],
            numericAdjustKey: 'qty',
            lowStockKey: 'qty',
            lowStockThresholdKey: 'minStock',
            columns: [
              { key: 'id', label: 'SKU' },
              { key: 'name', label: 'Part Name' },
              { key: 'category', label: 'Category' },
              { key: 'qty', label: 'In Stock', type: 'number' },
              { key: 'minStock', label: 'Reorder Pt', type: 'number' },
              { key: 'bin', label: 'Bin' },
              { key: 'unitCost', label: 'Unit $', type: 'number' },
            ],
            fields: [
              { key: 'name', label: 'Part Name', type: 'text', required: true, placeholder: 'e.g., SKF 6205 Ball Bearing' },
              { key: 'category', label: 'Category', type: 'select', options: ['Seals & Bearings', 'Filters', 'Electrical', 'Sensors', 'Lubricants'] },
              { key: 'qty', label: 'Quantity In Stock', type: 'number', required: true },
              { key: 'minStock', label: 'Reorder Threshold', type: 'number', required: true },
              { key: 'bin', label: 'Warehouse Bin', type: 'text', required: true, placeholder: 'e.g., A-14' },
              { key: 'unitCost', label: 'Unit Cost (USD)', type: 'number', required: true },
            ],
            seedRows: [
              { id: 'PRT-401', name: 'Hydraulic Piston Seal Kit 90mm', category: 'Seals & Bearings', qty: 3, minStock: 5, bin: 'B-04', unitCost: 48 },
              { id: 'PRT-402', name: 'SKF 6205-2RS Ball Bearing', category: 'Seals & Bearings', qty: 18, minStock: 10, bin: 'A-12', unitCost: 14 },
              { id: 'PRT-403', name: 'MERV-13 Pleated HVAC Filter', category: 'Filters', qty: 6, minStock: 8, bin: 'C-02', unitCost: 22 },
              { id: 'PRT-404', name: 'PT100 RTD Temperature Probe', category: 'Sensors', qty: 9, minStock: 4, bin: 'D-11', unitCost: 65 },
              { id: 'PRT-405', name: 'ISO VG 68 Gear Oil (20L)', category: 'Lubricants', qty: 4, minStock: 3, bin: 'E-01', unitCost: 92 },
            ],
          },
          {
            id: 'technicians',
            label: 'Technicians',
            singular: 'Technician',
            description: 'Maintenance crew roster, shift assignments, and active workload.',
            filterKey: 'availability',
            filterOptions: ['Available', 'On Job', 'Off Shift'],
            statusToggleKey: 'availability',
            statusCycle: ['Available', 'On Job', 'Off Shift'],
            columns: [
              { key: 'id', label: 'Tech ID' },
              { key: 'name', label: 'Full Name' },
              { key: 'specialty', label: 'Specialty' },
              { key: 'shift', label: 'Shift' },
              { key: 'availability', label: 'Status', type: 'badge' },
              { key: 'openJobs', label: 'Active WOs', type: 'number' },
            ],
            fields: [
              { key: 'name', label: 'Technician Name', type: 'text', required: true },
              { key: 'specialty', label: 'Specialty', type: 'select', options: ['Mechanical', 'Electrical', 'HVAC', 'Instrumentation', 'Robotics'] },
              { key: 'shift', label: 'Shift', type: 'select', options: ['Day (06:00-14:00)', 'Swing (14:00-22:00)', 'Night (22:00-06:00)'] },
              { key: 'availability', label: 'Status', type: 'select', options: ['Available', 'On Job', 'Off Shift'] },
              { key: 'openJobs', label: 'Active WOs', type: 'number', required: true },
            ],
            seedRows: [
              { id: 'TCH-01', name: 'Rajesh Kumar', specialty: 'Mechanical', shift: 'Day (06:00-14:00)', availability: 'On Job', openJobs: 2 },
              { id: 'TCH-02', name: 'Elena Morales', specialty: 'HVAC', shift: 'Day (06:00-14:00)', availability: 'Available', openJobs: 1 },
              { id: 'TCH-03', name: 'David Chen', specialty: 'Electrical', shift: 'Swing (14:00-22:00)', availability: 'On Job', openJobs: 2 },
              { id: 'TCH-04', name: 'Priya Nair', specialty: 'Instrumentation', shift: 'Day (06:00-14:00)', availability: 'Available', openJobs: 0 },
              { id: 'TCH-05', name: 'Marcus Reed', specialty: 'Robotics', shift: 'Night (22:00-06:00)', availability: 'Off Shift', openJobs: 1 },
            ],
          },
        ],
      };

    case 'school':
      return {
        kind: 'school',
        brandSubtitle: 'School Management',
        appTagline: 'Students, faculty, attendance logs, classes & fee records',
        defaultTitle: customTitle || 'CampusCore SMS',
        accent: '#2563eb',
        accentHover: '#1d4ed8',
        accentSoft: 'rgba(37, 99, 235, 0.14)',
        primaryModuleId: 'students',
        modules: [
          {
            id: 'students',
            label: 'Students',
            singular: 'Student',
            description: 'Student directory with grade enrollment, attendance, and fee status.',
            filterKey: 'feeStatus',
            filterOptions: ['Paid', 'Pending', 'Overdue'],
            statusToggleKey: 'feeStatus',
            statusCycle: ['Paid', 'Pending', 'Overdue'],
            columns: [
              { key: 'id', label: 'Roll #' },
              { key: 'name', label: 'Student Name' },
              { key: 'grade', label: 'Class' },
              { key: 'attendance', label: 'Attendance %', type: 'number' },
              { key: 'feeStatus', label: 'Fee Status', type: 'badge' },
            ],
            fields: [
              { key: 'name', label: 'Student Name', type: 'text', required: true },
              { key: 'grade', label: 'Class / Section', type: 'text', required: true, placeholder: 'e.g., Grade 10-A' },
              { key: 'attendance', label: 'Attendance %', type: 'number', required: true },
              { key: 'feeStatus', label: 'Fee Status', type: 'select', options: ['Paid', 'Pending', 'Overdue'] },
            ],
            seedRows: [
              { id: 'STU-101', name: 'Aarav Sharma', grade: 'Grade 10-A', attendance: 96, feeStatus: 'Paid' },
              { id: 'STU-102', name: 'Maya Patel', grade: 'Grade 10-B', attendance: 91, feeStatus: 'Pending' },
              { id: 'STU-103', name: 'Liam Brooks', grade: 'Grade 9-A', attendance: 88, feeStatus: 'Paid' },
              { id: 'STU-104', name: 'Sofia Rossi', grade: 'Grade 11-C', attendance: 94, feeStatus: 'Overdue' },
            ],
          },
          {
            id: 'teachers',
            label: 'Faculty',
            singular: 'Teacher',
            description: 'Teaching staff assignments and weekly class loads.',
            filterKey: 'status',
            filterOptions: ['Active', 'On Leave'],
            statusToggleKey: 'status',
            statusCycle: ['Active', 'On Leave'],
            columns: [
              { key: 'id', label: 'Staff ID' },
              { key: 'name', label: 'Name' },
              { key: 'subject', label: 'Subject' },
              { key: 'classes', label: 'Classes/Wk', type: 'number' },
              { key: 'status', label: 'Status', type: 'badge' },
            ],
            fields: [
              { key: 'name', label: 'Teacher Name', type: 'text', required: true },
              { key: 'subject', label: 'Primary Subject', type: 'text', required: true },
              { key: 'classes', label: 'Weekly Classes', type: 'number', required: true },
              { key: 'status', label: 'Status', type: 'select', options: ['Active', 'On Leave'] },
            ],
            seedRows: [
              { id: 'FAC-01', name: 'Dr. Kavita Rao', subject: 'Mathematics', classes: 18, status: 'Active' },
              { id: 'FAC-02', name: 'James Carter', subject: 'Physics', classes: 16, status: 'Active' },
              { id: 'FAC-03', name: 'Neha Verma', subject: 'Computer Science', classes: 14, status: 'On Leave' },
            ],
          },
        ],
      };

    case 'hospital':
      return {
        kind: 'hospital',
        brandSubtitle: 'Hospital Management',
        appTagline: 'Patients, appointments, physicians & billing overview',
        defaultTitle: customTitle || 'CareDesk HMS',
        accent: '#0284c7',
        accentHover: '#0369a1',
        accentSoft: 'rgba(2, 132, 199, 0.14)',
        primaryModuleId: 'patients',
        modules: [
          {
            id: 'patients',
            label: 'Patients',
            singular: 'Patient',
            description: 'Patient admissions, assigned departments, and care status.',
            filterKey: 'status',
            filterOptions: ['Admitted', 'Outpatient', 'Discharged'],
            statusToggleKey: 'status',
            statusCycle: ['Outpatient', 'Admitted', 'Discharged'],
            columns: [
              { key: 'id', label: 'MRN' },
              { key: 'name', label: 'Patient Name' },
              { key: 'department', label: 'Department' },
              { key: 'doctor', label: 'Physician' },
              { key: 'status', label: 'Status', type: 'badge' },
            ],
            fields: [
              { key: 'name', label: 'Patient Name', type: 'text', required: true },
              { key: 'department', label: 'Department', type: 'select', options: ['Cardiology', 'Orthopedics', 'Pediatrics', 'Neurology', 'General'] },
              { key: 'doctor', label: 'Assigned Doctor', type: 'text', required: true },
              { key: 'status', label: 'Status', type: 'select', options: ['Outpatient', 'Admitted', 'Discharged'] },
            ],
            seedRows: [
              { id: 'PT-301', name: 'Anita Desai', department: 'Cardiology', doctor: 'Dr. Vikram Mehta', status: 'Admitted' },
              { id: 'PT-302', name: 'Robert Kim', department: 'Orthopedics', doctor: 'Dr. Sara Lin', status: 'Outpatient' },
              { id: 'PT-303', name: 'Grace Obi', department: 'Pediatrics', doctor: 'Dr. Nora Ali', status: 'Discharged' },
            ],
          },
          {
            id: 'appointments',
            label: 'Appointments',
            singular: 'Appointment',
            description: 'Scheduled clinic consultations and visit statuses.',
            filterKey: 'status',
            filterOptions: ['Scheduled', 'Checked In', 'Completed'],
            statusToggleKey: 'status',
            statusCycle: ['Scheduled', 'Checked In', 'Completed'],
            columns: [
              { key: 'id', label: 'Appt #' },
              { key: 'patient', label: 'Patient' },
              { key: 'doctor', label: 'Doctor' },
              { key: 'date', label: 'Date', type: 'date' },
              { key: 'status', label: 'Status', type: 'badge' },
            ],
            fields: [
              { key: 'patient', label: 'Patient Name', type: 'text', required: true },
              { key: 'doctor', label: 'Doctor', type: 'text', required: true },
              { key: 'date', label: 'Visit Date', type: 'date', required: true },
              { key: 'status', label: 'Status', type: 'select', options: ['Scheduled', 'Checked In', 'Completed'] },
            ],
            seedRows: [
              { id: 'APT-01', patient: 'Robert Kim', doctor: 'Dr. Sara Lin', date: '2026-12-29', status: 'Scheduled' },
              { id: 'APT-02', patient: 'Meera Joshi', doctor: 'Dr. Vikram Mehta', date: '2026-12-28', status: 'Checked In' },
            ],
          },
        ],
      };

    case 'crm':
      return {
        kind: 'crm',
        brandSubtitle: 'CRM Pipeline',
        appTagline: 'Deals, accounts, revenue forecast & customer follow-ups',
        defaultTitle: customTitle || 'PipeFlow CRM',
        accent: '#7c3aed',
        accentHover: '#6d28d9',
        accentSoft: 'rgba(124, 58, 237, 0.14)',
        primaryModuleId: 'deals',
        modules: [
          {
            id: 'deals',
            label: 'Deals',
            singular: 'Deal',
            description: 'Active sales opportunities across qualification to closed-won.',
            filterKey: 'stage',
            filterOptions: ['Lead', 'Qualified', 'Proposal', 'Won'],
            statusToggleKey: 'stage',
            statusCycle: ['Lead', 'Qualified', 'Proposal', 'Won'],
            columns: [
              { key: 'id', label: 'Deal #' },
              { key: 'account', label: 'Account' },
              { key: 'contact', label: 'Contact' },
              { key: 'value', label: 'Value $', type: 'number' },
              { key: 'stage', label: 'Stage', type: 'badge' },
            ],
            fields: [
              { key: 'account', label: 'Company / Account', type: 'text', required: true },
              { key: 'contact', label: 'Primary Contact', type: 'text', required: true },
              { key: 'value', label: 'Deal Value (USD)', type: 'number', required: true },
              { key: 'stage', label: 'Stage', type: 'select', options: ['Lead', 'Qualified', 'Proposal', 'Won'] },
            ],
            seedRows: [
              { id: 'DL-101', account: 'Apex Manufacturing', contact: 'John Reyes', value: 42000, stage: 'Proposal' },
              { id: 'DL-102', account: 'Northwind Foods', contact: 'Hannah Cho', value: 18500, stage: 'Qualified' },
              { id: 'DL-103', account: 'Vertex Logistics', contact: 'Rohan Gupta', value: 64000, stage: 'Won' },
              { id: 'DL-104', account: 'Helios Energy', contact: 'Claire Martin', value: 29000, stage: 'Lead' },
            ],
          },
        ],
      };

    case 'kanban':
      return {
        kind: 'kanban',
        brandSubtitle: 'Task & Sprint Board',
        appTagline: 'Organize tasks, priorities, assignees & delivery stages',
        defaultTitle: customTitle || 'FlowBoard Tasks',
        accent: '#6366f1',
        accentHover: '#4f46e5',
        accentSoft: 'rgba(99, 102, 241, 0.14)',
        primaryModuleId: 'tasks',
        modules: [
          {
            id: 'tasks',
            label: 'Tasks',
            singular: 'Task',
            description: 'Move tasks cleanly from Backlog through Done.',
            filterKey: 'status',
            filterOptions: ['Backlog', 'In Progress', 'Review', 'Done'],
            statusToggleKey: 'status',
            statusCycle: ['Backlog', 'In Progress', 'Review', 'Done'],
            columns: [
              { key: 'id', label: 'Task #' },
              { key: 'title', label: 'Task Title' },
              { key: 'priority', label: 'Priority', type: 'badge' },
              { key: 'assignee', label: 'Assignee' },
              { key: 'status', label: 'Column', type: 'badge' },
              { key: 'dueDate', label: 'Due', type: 'date' },
            ],
            fields: [
              { key: 'title', label: 'Task Title', type: 'text', required: true },
              { key: 'priority', label: 'Priority', type: 'select', options: ['High', 'Medium', 'Low'] },
              { key: 'assignee', label: 'Assignee', type: 'text', required: true },
              { key: 'status', label: 'Status', type: 'select', options: ['Backlog', 'In Progress', 'Review', 'Done'] },
              { key: 'dueDate', label: 'Due Date', type: 'date', required: true },
            ],
            seedRows: [
              { id: 'TSK-101', title: 'Design mobile navigation drawer', priority: 'High', assignee: 'Ananya', status: 'In Progress', dueDate: '2026-12-30' },
              { id: 'TSK-102', title: 'Add CSV export validation', priority: 'Medium', assignee: 'Karan', status: 'Review', dueDate: '2026-12-29' },
              { id: 'TSK-103', title: 'Update onboarding checklist copy', priority: 'Low', assignee: 'Ben', status: 'Backlog', dueDate: '2027-01-03' },
              { id: 'TSK-104', title: 'Ship dark theme contrast audit', priority: 'High', assignee: 'Zoe', status: 'Done', dueDate: '2026-12-27' },
            ],
          },
        ],
      };

    case 'inventory':
      return {
        kind: 'inventory',
        brandSubtitle: 'Inventory & WMS',
        appTagline: 'Track SKUs, warehouse bins, stock counts & reorder alerts',
        defaultTitle: customTitle || 'StockGrid WMS',
        accent: '#059669',
        accentHover: '#047857',
        accentSoft: 'rgba(5, 150, 105, 0.14)',
        primaryModuleId: 'items',
        modules: [
          {
            id: 'items',
            label: 'Stock Items',
            singular: 'Item',
            description: 'Live inventory ledger with low-stock warnings and +/- adjustments.',
            filterKey: 'category',
            filterOptions: ['Electronics', 'Hardware', 'Packaging', 'Raw Material'],
            numericAdjustKey: 'qty',
            lowStockKey: 'qty',
            lowStockThresholdKey: 'minStock',
            columns: [
              { key: 'id', label: 'SKU' },
              { key: 'name', label: 'Item Name' },
              { key: 'category', label: 'Category' },
              { key: 'qty', label: 'On Hand', type: 'number' },
              { key: 'minStock', label: 'Min Qty', type: 'number' },
              { key: 'bin', label: 'Bin' },
            ],
            fields: [
              { key: 'name', label: 'Item Name', type: 'text', required: true },
              { key: 'category', label: 'Category', type: 'select', options: ['Electronics', 'Hardware', 'Packaging', 'Raw Material'] },
              { key: 'qty', label: 'On Hand Qty', type: 'number', required: true },
              { key: 'minStock', label: 'Reorder Threshold', type: 'number', required: true },
              { key: 'bin', label: 'Warehouse Bin', type: 'text', required: true },
            ],
            seedRows: [
              { id: 'SKU-501', name: 'USB-C Industrial Hub', category: 'Electronics', qty: 4, minStock: 10, bin: 'A-02' },
              { id: 'SKU-502', name: 'M8 Stainless Hex Bolt (Box)', category: 'Hardware', qty: 32, minStock: 15, bin: 'B-09' },
              { id: 'SKU-503', name: 'Corrugated Carton 40×30cm', category: 'Packaging', qty: 120, minStock: 60, bin: 'C-01' },
            ],
          },
        ],
      };

    default: {
      const label = customTitle || 'Operations Hub';
      return {
        kind,
        brandSubtitle: kind === 'hrms' ? 'HRMS Console' : kind === 'helpdesk' ? 'Support Desk' : kind === 'billing' ? 'Billing & Invoices' : 'Management Console',
        appTagline: `Manage ${label} records, statuses, priorities, search & CSV exports`,
        defaultTitle: label,
        accent: '#0f766e',
        accentHover: '#115e59',
        accentSoft: 'rgba(15, 118, 110, 0.14)',
        primaryModuleId: 'records',
        modules: [
          {
            id: 'records',
            label: kind === 'hrms' ? 'Employees' : kind === 'helpdesk' ? 'Tickets' : kind === 'billing' ? 'Invoices' : 'Records',
            singular: kind === 'hrms' ? 'Employee' : kind === 'helpdesk' ? 'Ticket' : kind === 'billing' ? 'Invoice' : 'Record',
            description: `Manage ${label} entries with status filters, instant search, and CSV export.`,
            filterKey: 'status',
            filterOptions: ['Active', 'In Progress', 'Pending', 'Completed'],
            statusToggleKey: 'status',
            statusCycle: ['Pending', 'Active', 'In Progress', 'Completed'],
            columns: [
              { key: 'id', label: 'ID' },
              { key: 'title', label: 'Name / Title' },
              { key: 'owner', label: 'Owner' },
              { key: 'priority', label: 'Priority', type: 'badge' },
              { key: 'status', label: 'Status', type: 'badge' },
              { key: 'dueDate', label: 'Date', type: 'date' },
            ],
            fields: [
              { key: 'title', label: 'Name / Title', type: 'text', required: true },
              { key: 'owner', label: 'Assigned Owner', type: 'text', required: true },
              { key: 'priority', label: 'Priority', type: 'select', options: ['High', 'Medium', 'Low'] },
              { key: 'status', label: 'Status', type: 'select', options: ['Pending', 'Active', 'In Progress', 'Completed'] },
              { key: 'dueDate', label: 'Target Date', type: 'date', required: true },
            ],
            seedRows: [
              { id: 'REC-101', title: `${label} Primary Setup`, owner: 'Admin Team', priority: 'High', status: 'In Progress', dueDate: '2026-12-30' },
              { id: 'REC-102', title: 'Weekly Operations Review', owner: 'Ops Lead', priority: 'Medium', status: 'Active', dueDate: '2027-01-02' },
              { id: 'REC-103', title: 'Quarterly Compliance Check', owner: 'QA Team', priority: 'Low', status: 'Pending', dueDate: '2027-01-10' },
              { id: 'REC-104', title: 'Initial Data Verification', owner: 'Data Ops', priority: 'Medium', status: 'Completed', dueDate: '2026-12-27' },
            ],
          },
        ],
      };
    }
  }
}

function esc(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function buildEnterpriseSoftwareHtml(params: {
  prompt: string;
  title: string;
  themeMode?: 'dark' | 'light';
}): string {
  const kind = detectEnterpriseAppKind(params.prompt);
  if (kind === 'cmms') {
    return buildCmmsSoftwareHtml({
      title: params.title || 'PlantPulse CMMS',
      themeMode: params.themeMode || 'light',
    });
  }
  const blueprint = getBlueprint(kind, params.title);
  const appTitle = esc(blueprint.defaultTitle);
  const safeJson = JSON.stringify(blueprint).replace(/</g, '\\u003c');
  const initialDark = params.themeMode === 'dark';

  return `<!DOCTYPE html>
<html lang="en"${initialDark ? ' class="dark"' : ''}>
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${appTitle} — ${esc(blueprint.brandSubtitle)}</title>
  <script id="_kmem_shim">try{window.localStorage.getItem('__k');}catch(e){var _m={};try{Object.defineProperty(window,'localStorage',{value:{getItem:function(k){return _m[k]||null;},setItem:function(k,v){_m[k]=String(v);},removeItem:function(k){delete _m[k];},clear:function(){_m={};}},configurable:true});}catch(err){}}</script>
  <style>
    :root {
      --bg: #f3f5f8;
      --surface: #ffffff;
      --surface-alt: #f8fafc;
      --border: #dde3ec;
      --text: #0f172a;
      --muted: #526079;
      --accent: ${blueprint.accent};
      --accent-hover: ${blueprint.accentHover};
      --accent-soft: ${blueprint.accentSoft};
      --danger: #dc2626;
      --warn: #d97706;
      --ok: #059669;
      --font: -apple-system, BlinkMacSystemFont, "Segoe UI", Inter, sans-serif;
    }
    html.dark {
      --bg: #0b1120;
      --surface: #111827;
      --surface-alt: #182235;
      --border: #273248;
      --text: #f1f5f9;
      --muted: #94a3b8;
    }
    *, *::before, *::after { box-sizing: border-box; margin: 0; padding: 0; }
    html, body { max-width: 100%; overflow-x: hidden; }
    body { font-family: var(--font); background: var(--bg); color: var(--text); min-height: 100vh; display: flex; flex-direction: column; }
    button, input, select { font-family: inherit; font-size: 0.875rem; }
    .shell { display: grid; grid-template-columns: 232px minmax(0, 1fr); min-height: 100vh; width: 100%; max-width: 100%; }
    .sidebar { background: var(--surface); border-right: 1px solid var(--border); padding: 1.15rem 0.85rem; display: flex; flex-direction: column; gap: 0.9rem; min-width: 0; max-width: 100%; }
    .brand { display: flex; align-items: center; gap: 0.65rem; padding: 0.25rem 0.35rem; min-width: 0; }
    .brand-icon { width: 34px; height: 34px; border-radius: 10px; background: var(--accent); color: #fff; display: grid; place-items: center; font-weight: 800; font-size: 0.95rem; flex-shrink: 0; }
    .brand-title { font-size: 0.95rem; font-weight: 700; line-height: 1.2; overflow-wrap: anywhere; }
    .brand-sub { font-size: 0.72rem; color: var(--muted); }
    .nav { display: flex; flex-direction: column; gap: 0.3rem; min-width: 0; }
    .nav button { width: 100%; display: flex; align-items: center; justify-content: space-between; gap: 0.4rem; border: 1px solid transparent; background: transparent; color: var(--muted); padding: 0.56rem 0.7rem; border-radius: 10px; cursor: pointer; font-weight: 500; text-align: left; }
    .nav button:hover { background: var(--surface-alt); color: var(--text); }
    .nav button.active { background: var(--accent-soft); color: var(--accent); border-color: rgba(15,118,110,0.22); font-weight: 600; }
    html.dark .nav button.active { color: #5eead4; border-color: rgba(94,234,212,0.28); }
    .count-badge { font-size: 0.72rem; font-weight: 600; padding: 0.1rem 0.45rem; border-radius: 999px; background: var(--surface-alt); color: var(--muted); border: 1px solid var(--border); flex-shrink: 0; }
    .sidebar-foot { margin-top: auto; border-top: 1px solid var(--border); padding-top: 0.8rem; display: flex; flex-direction: column; align-items: flex-start; gap: 0.45rem; font-size: 0.75rem; color: var(--muted); min-width: 0; }
    .main { display: flex; flex-direction: column; min-width: 0; max-width: 100%; }
    .topbar { background: var(--surface); border-bottom: 1px solid var(--border); padding: 0.85rem 1.25rem; display: flex; align-items: center; justify-content: space-between; gap: 0.75rem; flex-wrap: wrap; min-width: 0; }
    .topbar-left { min-width: 0; }
    .topbar-left h1 { font-size: 1.18rem; font-weight: 700; overflow-wrap: anywhere; }
    .topbar-left p { font-size: 0.78rem; color: var(--muted); margin-top: 0.15rem; }
    .topbar-actions { display: flex; align-items: center; gap: 0.5rem; flex-wrap: wrap; }
    .btn { display: inline-flex; align-items: center; justify-content: center; gap: 0.4rem; border: 1px solid var(--border); background: var(--surface); color: var(--text); padding: 0.46rem 0.8rem; border-radius: 9px; font-weight: 600; cursor: pointer; white-space: nowrap; }
    .btn:hover { background: var(--surface-alt); }
    .btn-primary { background: var(--accent); border-color: var(--accent); color: #fff; }
    .btn-primary:hover { background: var(--accent-hover); }
    .btn-danger { color: var(--danger); border-color: rgba(220,38,38,0.28); background: transparent; padding: 0.3rem 0.55rem; font-size: 0.76rem; }
    .btn-mini { padding: 0.28rem 0.58rem; font-size: 0.75rem; border-radius: 7px; }
    .content { padding: 1.15rem 1.25rem; display: flex; flex-direction: column; gap: 1.05rem; min-width: 0; max-width: 100%; }
    .kpi-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(145px, 1fr)); gap: 0.8rem; min-width: 0; }
    .card { background: var(--surface); border: 1px solid var(--border); border-radius: 14px; padding: 0.95rem 1.05rem; min-width: 0; max-width: 100%; }
    .kpi-label { font-size: 0.74rem; color: var(--muted); font-weight: 500; }
    .kpi-val { font-size: 1.55rem; font-weight: 800; margin-top: 0.25rem; font-variant-numeric: tabular-nums; }
    .kpi-sub { font-size: 0.73rem; color: var(--muted); margin-top: 0.18rem; }
    .sample-banner { display: inline-flex; align-items: center; gap: 0.4rem; font-size: 0.72rem; padding: 0.22rem 0.6rem; border-radius: 999px; background: var(--accent-soft); color: var(--accent); font-weight: 600; white-space: nowrap; }
    html.dark .sample-banner { color: #5eead4; }
    .toolbar { display: flex; align-items: center; gap: 0.6rem; flex-wrap: wrap; min-width: 0; }
    .input, .select { background: var(--surface-alt); border: 1px solid var(--border); color: var(--text); border-radius: 9px; padding: 0.48rem 0.75rem; outline: none; max-width: 100%; }
    .input:focus, .select:focus { border-color: var(--accent); }
    .table-wrap { width: 100%; max-width: 100%; min-width: 0; overflow-x: auto; border: 1px solid var(--border); border-radius: 12px; background: var(--surface); }
    table { width: 100%; border-collapse: collapse; min-width: 580px; }
    th, td { text-align: left; padding: 0.68rem 0.85rem; border-bottom: 1px solid var(--border); font-size: 0.84rem; }
    th { font-size: 0.74rem; text-transform: uppercase; letter-spacing: 0.04em; color: var(--muted); background: var(--surface-alt); }
    tr:last-child td { border-bottom: none; }
    .badge { display: inline-flex; align-items: center; border: none; border-radius: 999px; padding: 0.2rem 0.58rem; font-size: 0.73rem; font-weight: 600; cursor: pointer; background: var(--accent-soft); color: var(--accent); white-space: nowrap; }
    .badge-crit { background: rgba(220,38,38,0.14); color: #dc2626; }
    .badge-warn { background: rgba(217,119,6,0.15); color: #b45309; }
    .badge-ok { background: rgba(5,150,105,0.14); color: #047857; }
    html.dark .badge-crit { color: #fca5a5; }
    html.dark .badge-warn { color: #fcd34d; }
    html.dark .badge-ok { color: #6ee7b7; }
    html.dark .badge { color: #5eead4; }
    .qty-ctrl { display: inline-flex; align-items: center; gap: 0.35rem; }
    .modal-backdrop { position: fixed; inset: 0; background: rgba(9,11,18,0.58); display: none; align-items: center; justify-content: center; padding: 1rem; z-index: 40; }
    .modal-backdrop.open { display: flex; }
    .modal { width: 100%; max-width: 460px; background: var(--surface); border: 1px solid var(--border); border-radius: 16px; padding: 1.25rem; display: flex; flex-direction: column; gap: 0.85rem; }
    .field { display: flex; flex-direction: column; gap: 0.3rem; }
    .field label { font-size: 0.78rem; font-weight: 600; color: var(--muted); }
    .modal-actions { display: flex; justify-content: flex-end; gap: 0.5rem; margin-top: 0.35rem; }
    .empty { padding: 2rem; text-align: center; color: var(--muted); font-size: 0.88rem; }
    .chart-row { display: grid; grid-template-columns: minmax(0, 1.4fr) minmax(0, 1fr); gap: 1rem; min-width: 0; }
    .toast { position: fixed; right: 1rem; bottom: 1rem; background: #0f172a; color: #f8fafc; padding: 0.65rem 0.95rem; border-radius: 10px; font-size: 0.82rem; display: none; z-index: 60; }
    .toast.show { display: block; }
    @media (max-width: 860px) {
      .shell { grid-template-columns: minmax(0, 1fr); }
      .sidebar { border-right: none; border-bottom: 1px solid var(--border); padding: 0.9rem 1rem; gap: 0.7rem; }
      .nav { flex-direction: row; flex-wrap: wrap; gap: 0.35rem; }
      .nav button { width: auto; white-space: nowrap; padding: 0.42rem 0.62rem; font-size: 0.8rem; }
      .sidebar-foot { flex-direction: row; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 0.45rem 0.75rem; margin-top: 0; padding-top: 0.65rem; }
      .content { padding: 0.95rem 1rem; }
      .topbar { padding: 0.8rem 1rem; }
      .chart-row { grid-template-columns: minmax(0, 1fr); }
    }
  </style>
</head>
<body>
  <div class="shell">
    <aside class="sidebar">
      <div class="brand">
        <div class="brand-icon" id="brandIcon"></div>
        <div>
          <div class="brand-title" id="brandTitle"></div>
          <div class="brand-sub" id="brandSub"></div>
        </div>
      </div>
      <nav class="nav" id="sidebarNav" aria-label="Application modules"></nav>
      <div class="sidebar-foot">
        <span class="sample-banner">Sample data loaded locally</span>
        <span>Changes persist in your browser via localStorage.</span>
        <button class="btn btn-mini" type="button" id="resetBtn">Reset Sample Data</button>
      </div>
    </aside>

    <main class="main">
      <header class="topbar">
        <div class="topbar-left">
          <h1 id="pageTitle">${appTitle} Overview</h1>
          <p id="pageSubtitle">${esc(blueprint.appTagline)}</p>
        </div>
        <div class="topbar-actions">
          <button class="btn" type="button" id="themeBtn">Toggle Theme</button>
          <button class="btn" type="button" id="exportBtn">Export CSV</button>
          <button class="btn btn-primary" type="button" id="addBtn">+ Add Record</button>
        </div>
      </header>

      <section class="content">
        <div class="kpi-grid" id="kpiGrid"></div>

        <div class="chart-row" id="dashboardCharts">
          <div class="card">
            <div class="kpi-label" style="margin-bottom:0.65rem;">Status Distribution (Interactive Snapshot)</div>
            <div id="statusChart"></div>
          </div>
          <div class="card">
            <div class="kpi-label" style="margin-bottom:0.65rem;">Operational Highlights</div>
            <div id="highlightsList" style="display:flex;flex-direction:column;gap:0.55rem;font-size:0.84rem;"></div>
          </div>
        </div>

        <div class="card" style="display:flex;flex-direction:column;gap:0.85rem;">
          <div class="toolbar">
            <input class="input" id="searchInput" type="search" placeholder="Search records..." style="flex:1;min-width:190px;" aria-label="Search records" />
            <select class="select" id="filterSelect" aria-label="Filter records"></select>
          </div>
          <div class="table-wrap" id="tableContainer"></div>
        </div>
      </section>
    </main>
  </div>

  <div class="modal-backdrop" id="modalBackdrop" role="dialog" aria-modal="true" aria-labelledby="modalTitle">
    <form class="modal" id="recordForm">
      <h2 id="modalTitle" style="font-size:1.08rem;font-weight:700;"></h2>
      <div id="modalFields" style="display:flex;flex-direction:column;gap:0.75rem;"></div>
      <div class="modal-actions">
        <button class="btn" type="button" id="cancelModalBtn">Cancel</button>
        <button class="btn btn-primary" type="submit">Save Record</button>
      </div>
    </form>
  </div>

  <div class="toast" id="toast" role="status" aria-live="polite"></div>

  <script>
    (function () {
      var BP = ${safeJson};
      var STORAGE_KEY = 'vesper_app_' + BP.kind + '_v1';
      var activeModId = 'overview';
      var searchTerm = '';
      var filterVal = 'ALL';

      function byId(id) { return document.getElementById(id); }
      function escHtml(v) {
        return String(v == null ? '' : v)
          .replace(/&/g, '&amp;').replace(/</g, '&lt;')
          .replace(/>/g, '&gt;').replace(/"/g, '&quot;');
      }
      function toast(msg) {
        var el = byId('toast');
        if (!el) return;
        el.textContent = msg;
        el.classList.add('show');
        clearTimeout(toast._t);
        toast._t = setTimeout(function () { el.classList.remove('show'); }, 2200);
      }

      function defaultState() {
        var out = {};
        BP.modules.forEach(function (m) {
          out[m.id] = m.seedRows.map(function (r) { return Object.assign({}, r); });
        });
        return out;
      }

      function loadState() {
        try {
          var raw = localStorage.getItem(STORAGE_KEY);
          if (!raw) return defaultState();
          var parsed = JSON.parse(raw);
          if (!parsed || typeof parsed !== 'object') return defaultState();
          BP.modules.forEach(function (m) {
            if (!Array.isArray(parsed[m.id])) {
              parsed[m.id] = m.seedRows.map(function (r) { return Object.assign({}, r); });
            }
          });
          return parsed;
        } catch (e) {
          return defaultState();
        }
      }

      var state = loadState();
      function saveState() {
        try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); } catch (e) {}
      }

      function getActiveModule() {
        if (activeModId === 'overview') return BP.modules[0];
        return BP.modules.find(function (m) { return m.id === activeModId; }) || BP.modules[0];
      }

      function badgeClass(val) {
        var s = String(val || '').toLowerCase();
        if (/critical|down|overdue|high/.test(s)) return 'badge badge-crit';
        if (/hold|needs service|due soon|pending|medium|review/.test(s)) return 'badge badge-warn';
        if (/completed|operational|paid|done|won|active|available/.test(s)) return 'badge badge-ok';
        return 'badge';
      }

      function renderNav() {
        var nav = byId('sidebarNav');
        var totalAll = BP.modules.reduce(function (sum, m) { return sum + (state[m.id] || []).length; }, 0);
        var html = '<button type="button" data-mod="overview" class="' + (activeModId === 'overview' ? 'active' : '') + '"><span>Overview</span><span class="count-badge">' + totalAll + '</span></button>';
        BP.modules.forEach(function (m) {
          var count = (state[m.id] || []).length;
          html += '<button type="button" data-mod="' + escHtml(m.id) + '" class="' + (activeModId === m.id ? 'active' : '') + '"><span>' + escHtml(m.label) + '</span><span class="count-badge">' + count + '</span></button>';
        });
        nav.innerHTML = html;
        Array.prototype.forEach.call(nav.querySelectorAll('button'), function (btn) {
          btn.addEventListener('click', function () {
            activeModId = btn.getAttribute('data-mod');
            filterVal = 'ALL';
            searchTerm = '';
            byId('searchInput').value = '';
            render();
          });
        });
      }

      function renderKpis() {
        var mod = BP.modules[0];
        var rows = state[mod.id] || [];
        var cards = [
          { label: 'Total ' + mod.label, val: rows.length, sub: 'Tracked in primary registry' }
        ];
        if (BP.kind === 'cmms') {
          var openWo = rows.filter(function (r) { return r.status !== 'Completed'; }).length;
          var critWo = rows.filter(function (r) { return r.priority === 'Critical' && r.status !== 'Completed'; }).length;
          var assets = state.assets || [];
          var healthy = assets.filter(function (a) { return a.health === 'Operational'; }).length;
          var lowParts = (state.parts || []).filter(function (p) { return Number(p.qty) <= Number(p.minStock); }).length;
          cards = [
            { label: 'Open Work Orders', val: openWo, sub: critWo + ' critical active' },
            { label: 'Assets Operational', val: healthy + '/' + assets.length, sub: 'Equipment health ratio' },
            { label: 'PM Checklists', val: (state.pm_schedules || []).length, sub: 'Preventive schedules' },
            { label: 'Low-Stock Parts', val: lowParts, sub: 'At or below reorder pt' }
          ];
        } else {
          var activeMod = getActiveModule();
          var aRows = state[activeMod.id] || [];
          var completed = aRows.filter(function (r) {
            return /completed|done|won|paid|operational/i.test(String(r.status || r.stage || r.feeStatus || ''));
          }).length;
          cards.push({ label: 'Completed / Healthy', val: completed, sub: aRows.length ? Math.round((completed / aRows.length) * 100) + '% of records' : '0%' });
          cards.push({ label: 'Active Modules', val: BP.modules.length, sub: 'Switch via left sidebar' });
        }
        byId('kpiGrid').innerHTML = cards.map(function (c) {
          return '<div class="card"><div class="kpi-label">' + escHtml(c.label) + '</div><div class="kpi-val">' + escHtml(c.val) + '</div><div class="kpi-sub">' + escHtml(c.sub) + '</div></div>';
        }).join('');
      }

      function renderCharts() {
        var box = byId('dashboardCharts');
        box.style.display = activeModId === 'overview' ? 'grid' : 'none';
        if (activeModId !== 'overview') return;
        var mod = BP.modules[0];
        var rows = state[mod.id] || [];
        var key = mod.filterKey || 'status';
        var counts = {};
        rows.forEach(function (r) {
          var k = String(r[key] || 'Other');
          counts[k] = (counts[k] || 0) + 1;
        });
        var entries = Object.keys(counts).map(function (k) { return { label: k, val: counts[k] }; });
        var max = Math.max.apply(null, entries.map(function (e) { return e.val; }).concat([1]));
        var h = 28;
        var svgRows = entries.map(function (e, i) {
          var y = 10 + i * h;
          var w = Math.round((e.val / max) * 210);
          return '<text x="0" y="' + (y + 13) + '" fill="currentColor" font-size="11" opacity="0.8">' + escHtml(e.label) + '</text>'
            + '<rect x="108" y="' + (y + 2) + '" width="210" height="14" rx="7" fill="var(--surface-alt)" stroke="var(--border)" />'
            + '<rect x="108" y="' + (y + 2) + '" width="' + Math.max(8, w) + '" height="14" rx="7" fill="var(--accent)" />'
            + '<text x="328" y="' + (y + 13) + '" fill="currentColor" font-size="11" font-weight="700">' + e.val + '</text>';
        }).join('');
        byId('statusChart').innerHTML = '<svg viewBox="0 0 360 ' + Math.max(50, entries.length * h + 16) + '" style="width:100%;height:auto;" role="img" aria-label="Status distribution chart">' + svgRows + '</svg>';

        var notes = [
          'Click any status badge in the table to cycle its workflow state.',
          'Use Export CSV anytime for offline reporting or spreadsheet backups.',
          'All edits save automatically to localStorage inside your browser.'
        ];
        if (BP.kind === 'cmms') {
          var low = (state.parts || []).filter(function (p) { return Number(p.qty) <= Number(p.minStock); });
          notes.unshift(low.length ? ('Reorder alert: ' + low.map(function (p) { return p.name; }).join(', ')) : 'All spare parts are above minimum reorder levels.');
        }
        byId('highlightsList').innerHTML = notes.map(function (n) {
          return '<div style="padding:0.5rem 0.65rem;border-radius:9px;background:var(--surface-alt);border:1px solid var(--border);">' + escHtml(n) + '</div>';
        }).join('');
      }

      function renderFilter(mod) {
        var sel = byId('filterSelect');
        if (!mod.filterOptions || !mod.filterKey) {
          sel.style.display = 'none';
          return;
        }
        sel.style.display = 'inline-block';
        sel.innerHTML = '<option value="ALL">All ' + escHtml(mod.label) + '</option>'
          + mod.filterOptions.map(function (o) {
            return '<option value="' + escHtml(o) + '"' + (filterVal === o ? ' selected' : '') + '>' + escHtml(o) + '</option>';
          }).join('');
      }

      function getFilteredRows(mod) {
        var rows = state[mod.id] || [];
        return rows.filter(function (r) {
          if (filterVal !== 'ALL' && mod.filterKey && String(r[mod.filterKey]) !== filterVal) return false;
          if (!searchTerm) return true;
          var q = searchTerm.toLowerCase();
          return Object.keys(r).some(function (k) { return String(r[k] || '').toLowerCase().includes(q); });
        });
      }

      function renderTable() {
        var mod = getActiveModule();
        renderFilter(mod);
        var rows = getFilteredRows(mod);
        var wrap = byId('tableContainer');
        if (rows.length === 0) {
          wrap.innerHTML = '<div class="empty">No matching ' + escHtml(mod.label.toLowerCase()) + ' found. Try clearing your filter or click "+ Add ' + escHtml(mod.singular) + '".</div>';
          return;
        }
        var head = '<tr>' + mod.columns.map(function (c) { return '<th>' + escHtml(c.label) + '</th>'; }).join('') + '<th>Actions</th></tr>';
        var body = rows.map(function (r) {
          var tds = mod.columns.map(function (c) {
            var val = r[c.key];
            if (c.type === 'badge') {
              var isToggle = mod.statusToggleKey === c.key;
              return '<td><button type="button" class="' + badgeClass(val) + '"' + (isToggle ? ' data-toggle="' + escHtml(r.id) + '" title="Click to cycle status"' : '') + '>' + escHtml(val) + '</button></td>';
            }
            if (mod.numericAdjustKey === c.key) {
              var low = mod.lowStockKey && Number(r[mod.lowStockKey]) <= Number(r[mod.lowStockThresholdKey] || 0);
              return '<td><div class="qty-ctrl"><button type="button" class="btn btn-mini" data-dec="' + escHtml(r.id) + '">−</button><strong style="' + (low ? 'color:#dc2626;' : '') + '">' + escHtml(val) + '</strong><button type="button" class="btn btn-mini" data-inc="' + escHtml(r.id) + '">+</button>' + (low ? '<span class="badge badge-crit">Low</span>' : '') + '</div></td>';
            }
            return '<td>' + escHtml(val) + '</td>';
          }).join('');
          return '<tr>' + tds + '<td><button type="button" class="btn btn-danger" data-del="' + escHtml(r.id) + '">Delete</button></td></tr>';
        }).join('');
        wrap.innerHTML = '<table><thead>' + head + '</thead><tbody>' + body + '</tbody></table>';

        Array.prototype.forEach.call(wrap.querySelectorAll('[data-toggle]'), function (btn) {
          btn.addEventListener('click', function () {
            var id = btn.getAttribute('data-toggle');
            var list = state[mod.id] || [];
            var item = list.find(function (x) { return x.id === id; });
            if (!item || !mod.statusCycle || !mod.statusToggleKey) return;
            var idx = mod.statusCycle.indexOf(String(item[mod.statusToggleKey]));
            item[mod.statusToggleKey] = mod.statusCycle[(idx + 1) % mod.statusCycle.length];
            saveState(); render(); toast('Updated ' + id + ' → ' + item[mod.statusToggleKey]);
          });
        });
        Array.prototype.forEach.call(wrap.querySelectorAll('[data-inc],[data-dec]'), function (btn) {
          btn.addEventListener('click', function () {
            var isInc = btn.hasAttribute('data-inc');
            var id = btn.getAttribute(isInc ? 'data-inc' : 'data-dec');
            var item = (state[mod.id] || []).find(function (x) { return x.id === id; });
            if (!item || !mod.numericAdjustKey) return;
            var next = Math.max(0, Number(item[mod.numericAdjustKey] || 0) + (isInc ? 1 : -1));
            item[mod.numericAdjustKey] = next;
            saveState(); render();
          });
        });
        Array.prototype.forEach.call(wrap.querySelectorAll('[data-del]'), function (btn) {
          btn.addEventListener('click', function () {
            var id = btn.getAttribute('data-del');
            state[mod.id] = (state[mod.id] || []).filter(function (x) { return x.id !== id; });
            saveState(); render(); toast('Removed ' + id);
          });
        });
      }

      function render() {
        var mod = getActiveModule();
        byId('brandIcon').textContent = (BP.defaultTitle || 'V').slice(0, 2).toUpperCase();
        byId('brandTitle').textContent = BP.defaultTitle;
        byId('brandSub').textContent = BP.brandSubtitle;
        byId('pageTitle').textContent = activeModId === 'overview' ? (BP.defaultTitle + ' Overview') : mod.label;
        byId('pageSubtitle').textContent = activeModId === 'overview' ? BP.appTagline : mod.description;
        byId('addBtn').textContent = '+ Add ' + mod.singular;
        renderNav();
        renderKpis();
        renderCharts();
        renderTable();
      }

      function openModal() {
        var mod = getActiveModule();
        byId('modalTitle').textContent = 'Add ' + mod.singular;
        byId('modalFields').innerHTML = mod.fields.map(function (f) {
          if (f.type === 'select') {
            var opts = (f.options || []).map(function (o) { return '<option value="' + escHtml(o) + '">' + escHtml(o) + '</option>'; }).join('');
            return '<div class="field"><label for="fld_' + f.key + '">' + escHtml(f.label) + '</label><select class="select" id="fld_' + f.key + '" name="' + f.key + '">' + opts + '</select></div>';
          }
          var valAttr = f.type === 'date' ? ' value="2027-01-05"' : f.type === 'number' ? ' value="0" min="0"' : '';
          return '<div class="field"><label for="fld_' + f.key + '">' + escHtml(f.label) + '</label><input class="input" id="fld_' + f.key + '" name="' + f.key + '" type="' + f.type + '"' + (f.required ? ' required' : '') + (f.placeholder ? ' placeholder="' + escHtml(f.placeholder) + '"' : '') + valAttr + ' /></div>';
        }).join('');
        byId('modalBackdrop').classList.add('open');
      }
      function closeModal() { byId('modalBackdrop').classList.remove('open'); }

      byId('addBtn').addEventListener('click', openModal);
      byId('cancelModalBtn').addEventListener('click', closeModal);
      byId('modalBackdrop').addEventListener('click', function (e) { if (e.target === byId('modalBackdrop')) closeModal(); });
      document.addEventListener('keydown', function (e) { if (e.key === 'Escape') closeModal(); });

      byId('recordForm').addEventListener('submit', function (e) {
        e.preventDefault();
        var mod = getActiveModule();
        var prefix = mod.id.slice(0, 3).toUpperCase();
        var nextId = prefix + '-' + (Math.floor(Math.random() * 800) + 200);
        var rec = { id: nextId };
        mod.fields.forEach(function (f) {
          var el = byId('fld_' + f.key);
          rec[f.key] = f.type === 'number' ? Number(el.value || 0) : String(el.value || '').trim();
        });
        state[mod.id] = [rec].concat(state[mod.id] || []);
        saveState();
        closeModal();
        render();
        toast('Added ' + mod.singular + ' ' + nextId);
      });

      byId('searchInput').addEventListener('input', function (e) { searchTerm = e.target.value || ''; renderTable(); });
      byId('filterSelect').addEventListener('change', function (e) { filterVal = e.target.value; renderTable(); });
      byId('themeBtn').addEventListener('click', function () { document.documentElement.classList.toggle('dark'); });
      byId('resetBtn').addEventListener('click', function () {
        state = defaultState();
        saveState();
        render();
        toast('Sample data restored');
      });
      byId('exportBtn').addEventListener('click', function () {
        var mod = getActiveModule();
        var rows = getFilteredRows(mod);
        var headers = mod.columns.map(function (c) { return c.key; });
        var csv = [headers.join(',')].concat(rows.map(function (r) {
          return headers.map(function (h) { return '"' + String(r[h] == null ? '' : r[h]).replace(/"/g, '""') + '"'; }).join(',');
        })).join('\\n');
        var blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
        var a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = mod.id + '-export.csv';
        a.click();
        setTimeout(function () { URL.revokeObjectURL(a.href); }, 500);
        toast('Exported ' + rows.length + ' rows to CSV');
      });

      render();
    })();
  </script>
</body>
</html>`;
}
