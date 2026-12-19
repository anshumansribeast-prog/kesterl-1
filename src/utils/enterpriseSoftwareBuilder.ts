import { buildCmmsProHtml } from './cmmsProBuilder.ts';
import { detectCmmsTemplateId } from './cmmsTemplates.ts';
import type {
  DomainVisualIdentity,
  WebsiteArchitecturePlan,
  WebsiteIntentAnalysis,
} from './websiteEngine.ts';

export type EnterpriseSoftwareType =
  | 'cmms'
  | 'erp'
  | 'crm'
  | 'hrms'
  | 'kanban'
  | 'pos'
  | 'hms';

interface SoftwareBlueprint {
  type: EnterpriseSoftwareType;
  label: string;
  tagline: string;
  storageKeySuffix: string;
  accent: string;
  accentSoft: string;
  accentHover: string;
  modules: Array<{ id: string; label: string }>;
  primaryEntityName: string;
  primaryEntitySingular: string;
  statuses: string[];
  priorities: string[];
  categories: string[];
  assignees: string[];
  seedRecords: Array<{
    id: string;
    title: string;
    assetOrRef: string;
    category: string;
    priority: string;
    status: string;
    assignee: string;
    dueDate: string;
    metricValue: number;
    notes: string;
  }>;
  secondaryTabTitle: string;
  secondaryItems: Array<{
    code: string;
    name: string;
    group: string;
    health: number;
    meta: string;
    state: string;
  }>;
  tertiaryTabTitle: string;
  tertiaryItems: Array<{
    code: string;
    name: string;
    qty: number;
    reorderAt: number;
    unitCost: number;
    location: string;
  }>;
  metricLabel: string;
  metricUnit: string;
}

export function detectEnterpriseSoftwareType(
  prompt: string,
): EnterpriseSoftwareType | null {
  const q = prompt.toLowerCase();
  if (
    /\b(cmms|computerized maintenance|maintenance management|work orders?|preventive maintenance|asset maintenance|facility maintenance|equipment maintenance|plant maintenance|mttr|mtbf)\b/i.test(
      q,
    )
  ) {
    return 'cmms';
  }
  if (
    /\b(erp|inventory management|warehouse management|supply chain|stock management|purchase orders?|wms|mrp)\b/i.test(
      q,
    )
  ) {
    return 'erp';
  }
  if (
    /\b(crm|sales pipeline|customer relationship|lead management|deal tracker|sales software)\b/i.test(
      q,
    )
  ) {
    return 'crm';
  }
  if (
    /\b(hrms|hr software|human resource|payroll|employee management|attendance system|leave management|hr portal)\b/i.test(
      q,
    )
  ) {
    return 'hrms';
  }
  if (
    /\b(kanban|project management software|jira clone|task tracker|sprint board|issue tracker|ticketing system|helpdesk software)\b/i.test(
      q,
    )
  ) {
    return 'kanban';
  }
  if (
    /\b(pos|point of sale|billing software|invoicing software|invoice system|retail checkout software|gst billing)\b/i.test(
      q,
    )
  ) {
    return 'pos';
  }
  if (
    /\b(hms|hospital management|clinic management|patient management software|emr|ehr|pharmacy management)\b/i.test(
      q,
    )
  ) {
    return 'hms';
  }
  return null;
}

export function getEnterpriseSoftwareBlueprint(
  type: EnterpriseSoftwareType,
): SoftwareBlueprint {
  switch (type) {
    case 'cmms':
      return {
        type: 'cmms',
        label: 'CMMS Maintenance Suite',
        tagline: 'Work Orders, Asset Registry, Preventive Maintenance & Spare Parts',
        storageKeySuffix: 'cmms',
        accent: '#0f766e',
        accentHover: '#115e59',
        accentSoft: 'rgba(15, 118, 110, 0.12)',
        modules: [
          { id: 'overview', label: 'Overview' },
          { id: 'records', label: 'Work Orders' },
          { id: 'secondary', label: 'Asset Registry' },
          { id: 'tertiary', label: 'Spare Parts' },
        ],
        primaryEntityName: 'Work Orders',
        primaryEntitySingular: 'Work Order',
        statuses: ['Open', 'In Progress', 'Awaiting Parts', 'Completed'],
        priorities: ['Critical', 'High', 'Medium', 'Low'],
        categories: ['Mechanical', 'Electrical', 'HVAC', 'Hydraulics', 'Calibration', 'Safety'],
        assignees: ['R. Verma', 'A. Patel', 'S. Nair', 'M. Khan', 'D. Sharma'],
        seedRecords: [
          {
            id: 'WO-1041',
            title: 'CNC Spindle Bearing Vibration Check',
            assetOrRef: 'AST-CNC-04 · Bay A',
            category: 'Mechanical',
            priority: 'Critical',
            status: 'In Progress',
            assignee: 'R. Verma',
            dueDate: '2026-12-20',
            metricValue: 3.5,
            notes: 'Inspect radial play and grease reservoir; threshold > 4.2 mm/s.',
          },
          {
            id: 'WO-1042',
            title: 'Chiller #2 Condenser Coil Cleaning',
            assetOrRef: 'AST-HVAC-02 · Roof',
            category: 'HVAC',
            priority: 'High',
            status: 'Open',
            assignee: 'A. Patel',
            dueDate: '2026-12-21',
            metricValue: 2.0,
            notes: 'Preventive monthly flush to restore delta-T efficiency.',
          },
          {
            id: 'WO-1043',
            title: 'Main Switchgear Thermography Scan',
            assetOrRef: 'AST-ELC-01 · Sub A',
            category: 'Electrical',
            priority: 'High',
            status: 'Open',
            assignee: 'S. Nair',
            dueDate: '2026-12-22',
            metricValue: 1.5,
            notes: 'Verify breaker lug temperatures under peak load.',
          },
          {
            id: 'WO-1044',
            title: 'Hydraulic Press Seal Replacement',
            assetOrRef: 'AST-HYD-07 · Line 2',
            category: 'Hydraulics',
            priority: 'Medium',
            status: 'Awaiting Parts',
            assignee: 'M. Khan',
            dueDate: '2026-12-23',
            metricValue: 4.0,
            notes: 'Waiting on Viton O-ring kit SKU SP-208 from Store B.',
          },
          {
            id: 'WO-1045',
            title: 'Conveyor Belt Tension Calibration',
            assetOrRef: 'AST-CNV-11 · Pack',
            category: 'Calibration',
            priority: 'Low',
            status: 'Completed',
            assignee: 'D. Sharma',
            dueDate: '2026-12-18',
            metricValue: 1.0,
            notes: 'Aligned tracking rollers and verified optical sensor gate.',
          },
          {
            id: 'WO-1046',
            title: 'Emergency Eyewash & Valve Pressure Test',
            assetOrRef: 'AST-SAF-03 · Lab',
            category: 'Safety',
            priority: 'Medium',
            status: 'Completed',
            assignee: 'S. Nair',
            dueDate: '2026-12-17',
            metricValue: 0.75,
            notes: 'Passed flow duration check and updated inspection tag.',
          },
        ],
        secondaryTabTitle: 'Asset Registry & Health Score',
        secondaryItems: [
          { code: 'AST-CNC-04', name: 'Haas VF-4 Vertical Mill', group: 'Bay A · Line 1', health: 74, meta: 'PM Every 30d', state: 'Service Due' },
          { code: 'AST-HVAC-02', name: 'Carrier 120T Chiller Unit', group: 'Utility Roof', health: 86, meta: 'PM Every 30d', state: 'Operational' },
          { code: 'AST-ELC-01', name: '415V Main LT Panel', group: 'Substation A', health: 92, meta: 'PM Every 90d', state: 'Operational' },
          { code: 'AST-HYD-07', name: '150T Hydraulic Press', group: 'Line 2', health: 61, meta: 'Leak Monitored', state: 'Maintenance' },
          { code: 'AST-CNV-11', name: 'Modular Belt Conveyor', group: 'Packaging', health: 97, meta: 'PM Every 60d', state: 'Operational' },
        ],
        tertiaryTabTitle: 'Spare Parts Inventory & Reorder Alerts',
        tertiaryItems: [
          { code: 'SP-101', name: 'SKF 6208-2RS Ball Bearing', qty: 4, reorderAt: 6, unitCost: 24, location: 'Bin A-12' },
          { code: 'SP-208', name: 'Viton Hydraulic Seal Kit', qty: 2, reorderAt: 5, unitCost: 48, location: 'Bin B-04' },
          { code: 'SP-314', name: '24V DC Proximity Sensor', qty: 14, reorderAt: 6, unitCost: 19, location: 'Bin C-07' },
          { code: 'SP-419', name: 'HVAC Pleated Filter 20×25', qty: 18, reorderAt: 10, unitCost: 12, location: 'Rack D-02' },
          { code: 'SP-502', name: '3-Phase Contactor 40A', qty: 3, reorderAt: 4, unitCost: 65, location: 'Bin E-01' },
        ],
        metricLabel: 'Est. Hours',
        metricUnit: 'h',
      };
    case 'erp':
      return {
        type: 'erp',
        label: 'ERP & Inventory Management',
        tagline: 'Purchase Orders, Warehouse Stock, Suppliers & Fulfillment',
        storageKeySuffix: 'erp',
        accent: '#0369a1',
        accentHover: '#075985',
        accentSoft: 'rgba(3, 105, 161, 0.12)',
        modules: [
          { id: 'overview', label: 'Overview' },
          { id: 'records', label: 'Purchase Orders' },
          { id: 'secondary', label: 'Warehouses' },
          { id: 'tertiary', label: 'SKU Stock' },
        ],
        primaryEntityName: 'Purchase Orders',
        primaryEntitySingular: 'Purchase Order',
        statuses: ['Draft', 'Approved', 'In Transit', 'Received'],
        priorities: ['Urgent', 'High', 'Normal', 'Low'],
        categories: ['Raw Material', 'Electronics', 'Packaging', 'Logistics', 'Consumables'],
        assignees: ['N. Gupta', 'P. Menon', 'R. Das', 'K. Joshi'],
        seedRecords: [
          { id: 'PO-4401', title: 'Aluminum Extrusion Rods Batch', assetOrRef: 'SUP-Apex Metals', category: 'Raw Material', priority: 'Urgent', status: 'In Transit', assignee: 'N. Gupta', dueDate: '2026-12-20', metricValue: 14200, notes: 'ETA warehouse bay 2 morning shift.' },
          { id: 'PO-4402', title: 'Industrial Servo Controllers', assetOrRef: 'SUP-VoltEdge', category: 'Electronics', priority: 'High', status: 'Approved', assignee: 'P. Menon', dueDate: '2026-12-23', metricValue: 8650, notes: 'Includes 2-year calibration certificate.' },
          { id: 'PO-4403', title: 'Corrugated Export Cartons', assetOrRef: 'SUP-PackRight', category: 'Packaging', priority: 'Normal', status: 'Received', assignee: 'R. Das', dueDate: '2026-12-16', metricValue: 3200, notes: 'QA verified moisture resistance.' },
          { id: 'PO-4404', title: 'Synthetic Cutting Coolant Drums', assetOrRef: 'SUP-LubriCore', category: 'Consumables', priority: 'High', status: 'Draft', assignee: 'K. Joshi', dueDate: '2026-12-26', metricValue: 2150, notes: 'Awaiting finance sign-off.' },
        ],
        secondaryTabTitle: 'Warehouse Capacity & Utilization',
        secondaryItems: [
          { code: 'WH-NORTH', name: 'North Distribution Hub', group: 'Delhi NCR', health: 82, meta: '4,120 / 5,000 pallets', state: 'Optimal' },
          { code: 'WH-WEST', name: 'West Manufacturing Store', group: 'Pune', health: 94, meta: '2,820 / 3,000 pallets', state: 'Near Full' },
          { code: 'WH-SOUTH', name: 'South Fulfillment Depot', group: 'Bengaluru', health: 68, meta: '1,360 / 2,000 pallets', state: 'Available' },
        ],
        tertiaryTabTitle: 'SKU Stock Ledger & Reorder Levels',
        tertiaryItems: [
          { code: 'SKU-101', name: '6061-T6 Aluminum Rod', qty: 180, reorderAt: 200, unitCost: 22, location: 'WH-NORTH' },
          { code: 'SKU-204', name: 'PLC Controller Module', qty: 24, reorderAt: 10, unitCost: 310, location: 'WH-WEST' },
          { code: 'SKU-309', name: 'Export Carton 24×18×12', qty: 640, reorderAt: 300, unitCost: 3.5, location: 'WH-SOUTH' },
          { code: 'SKU-412', name: 'Coolant Drum 200L', qty: 5, reorderAt: 8, unitCost: 190, location: 'WH-WEST' },
        ],
        metricLabel: 'Order Value',
        metricUnit: '$',
      };
    case 'crm':
      return {
        type: 'crm',
        label: 'CRM & Sales Pipeline',
        tagline: 'Leads, Deal Stages, Accounts & Revenue Forecasting',
        storageKeySuffix: 'crm',
        accent: '#4f46e5',
        accentHover: '#4338ca',
        accentSoft: 'rgba(79, 70, 229, 0.12)',
        modules: [
          { id: 'overview', label: 'Overview' },
          { id: 'records', label: 'Deals Pipeline' },
          { id: 'secondary', label: 'Key Accounts' },
          { id: 'tertiary', label: 'Activity Plan' },
        ],
        primaryEntityName: 'Deals Pipeline',
        primaryEntitySingular: 'Deal',
        statuses: ['Lead', 'Qualified', 'Proposal', 'Closed Won'],
        priorities: ['Hot', 'Warm', 'Standard', 'Nurture'],
        categories: ['Enterprise', 'Mid-Market', 'Renewal', 'Partner'],
        assignees: ['A. Kapoor', 'R. Iyer', 'M. Sen', 'T. Rao'],
        seedRecords: [
          { id: 'DL-301', title: 'Apex Plant CMMS Rollout', assetOrRef: 'Apex Manufacturing', category: 'Enterprise', priority: 'Hot', status: 'Proposal', assignee: 'A. Kapoor', dueDate: '2026-12-28', metricValue: 48000, notes: 'Security review passed; CFO sign-off pending.' },
          { id: 'DL-302', title: 'Horizon Logistics Annual Renewal', assetOrRef: 'Horizon Logistics', category: 'Renewal', priority: 'Warm', status: 'Closed Won', assignee: 'R. Iyer', dueDate: '2026-12-15', metricValue: 26500, notes: 'Multi-year 24-month agreement executed.' },
          { id: 'DL-303', title: 'Kiran Diagnostics Pilot', assetOrRef: 'Kiran Healthcare', category: 'Mid-Market', priority: 'Hot', status: 'Qualified', assignee: 'M. Sen', dueDate: '2026-12-30', metricValue: 18400, notes: 'Demo scheduled with biomedical operations team.' },
          { id: 'DL-304', title: 'Delta Foods Inventory Cloud', assetOrRef: 'Delta Foods Ltd', category: 'Enterprise', priority: 'Standard', status: 'Lead', assignee: 'T. Rao', dueDate: '2027-01-06', metricValue: 34000, notes: 'Inbound discovery call requested via website.' },
        ],
        secondaryTabTitle: 'Key Accounts Health',
        secondaryItems: [
          { code: 'ACC-01', name: 'Apex Manufacturing', group: 'Industrial', health: 88, meta: '$48k ARR potential', state: 'Active' },
          { code: 'ACC-02', name: 'Horizon Logistics', group: 'Supply Chain', health: 95, meta: '$26.5k ARR active', state: 'Customer' },
          { code: 'ACC-03', name: 'Kiran Healthcare', group: 'Medical', health: 72, meta: '$18.4k pilot', state: 'Evaluating' },
        ],
        tertiaryTabTitle: 'Outreach Quotas & Collateral',
        tertiaryItems: [
          { code: 'ACT-01', name: 'Executive ROI Decks', qty: 12, reorderAt: 10, unitCost: 0, location: 'Sales Enablement' },
          { code: 'ACT-02', name: 'Security Questionnaire PDFs', qty: 6, reorderAt: 5, unitCost: 0, location: 'Compliance Vault' },
          { code: 'ACT-03', name: 'Live Sandbox Environments', qty: 3, reorderAt: 4, unitCost: 120, location: 'Cloud Demo' },
        ],
        metricLabel: 'Deal Value',
        metricUnit: '$',
      };
    case 'hrms':
      return {
        type: 'hrms',
        label: 'HRMS & Workforce Portal',
        tagline: 'Employee Directory, Leave Requests, Attendance & Departments',
        storageKeySuffix: 'hrms',
        accent: '#0f766e',
        accentHover: '#115e59',
        accentSoft: 'rgba(15, 118, 110, 0.12)',
        modules: [
          { id: 'overview', label: 'Overview' },
          { id: 'records', label: 'Leave Requests' },
          { id: 'secondary', label: 'Departments' },
          { id: 'tertiary', label: 'Equipment' },
        ],
        primaryEntityName: 'Leave Requests',
        primaryEntitySingular: 'Request',
        statuses: ['Pending', 'Manager Review', 'Approved', 'Declined'],
        priorities: ['Urgent', 'High', 'Normal', 'Low'],
        categories: ['Annual Leave', 'Sick Leave', 'Remote Work', 'Comp-Off'],
        assignees: ['HR Ops', 'Eng Lead', 'Ops Manager', 'Finance Lead'],
        seedRecords: [
          { id: 'LR-801', title: 'Riya Mehta — Annual Leave', assetOrRef: 'Engineering · E-112', category: 'Annual Leave', priority: 'Normal', status: 'Approved', assignee: 'Eng Lead', dueDate: '2026-12-24', metricValue: 3, notes: 'Coverage assigned to Vikram.' },
          { id: 'LR-802', title: 'Arjun Kulkarni — Remote Work', assetOrRef: 'Product · E-084', category: 'Remote Work', priority: 'Low', status: 'Pending', assignee: 'HR Ops', dueDate: '2026-12-22', metricValue: 2, notes: 'Traveling for family function.' },
          { id: 'LR-803', title: 'Neha Singh — Sick Leave', assetOrRef: 'Operations · E-205', category: 'Sick Leave', priority: 'Urgent', status: 'Manager Review', assignee: 'Ops Manager', dueDate: '2026-12-19', metricValue: 1, notes: 'Medical rest recommended.' },
        ],
        secondaryTabTitle: 'Department Headcount & Attendance',
        secondaryItems: [
          { code: 'DEPT-ENG', name: 'Engineering & Platform', group: '42 Staff', health: 96, meta: '40 present today', state: 'Healthy' },
          { code: 'DEPT-OPS', name: 'Plant Operations', group: '68 Staff', health: 91, meta: '62 present today', state: 'Healthy' },
          { code: 'DEPT-SAL', name: 'Sales & Support', group: '24 Staff', health: 94, meta: '22 present today', state: 'Healthy' },
        ],
        tertiaryTabTitle: 'Issued IT Assets & Kits',
        tertiaryItems: [
          { code: 'IT-LAP', name: 'Developer Laptops', qty: 4, reorderAt: 5, unitCost: 1100, location: 'IT Store' },
          { code: 'IT-ID', name: 'RFID Access Badges', qty: 28, reorderAt: 15, unitCost: 8, location: 'Reception' },
        ],
        metricLabel: 'Days',
        metricUnit: 'd',
      };
    case 'kanban':
      return {
        type: 'kanban',
        label: 'Project & Issue Tracker',
        tagline: 'Sprints, Backlog, Team Assignments & Release Progress',
        storageKeySuffix: 'kanban',
        accent: '#0284c7',
        accentHover: '#0369a1',
        accentSoft: 'rgba(2, 132, 199, 0.12)',
        modules: [
          { id: 'overview', label: 'Overview' },
          { id: 'records', label: 'Sprint Issues' },
          { id: 'secondary', label: 'Milestones' },
          { id: 'tertiary', label: 'Cloud Budgets' },
        ],
        primaryEntityName: 'Sprint Issues',
        primaryEntitySingular: 'Issue',
        statuses: ['Backlog', 'In Progress', 'In Review', 'Done'],
        priorities: ['Blocker', 'High', 'Medium', 'Low'],
        categories: ['Frontend', 'Backend', 'Database', 'QA', 'DevOps'],
        assignees: ['K. Verma', 'L. Rao', 'S. Roy', 'A. Dev'],
        seedRecords: [
          { id: 'ISS-21', title: 'Add role-based permission middleware', assetOrRef: 'Sprint 14 · Auth', category: 'Backend', priority: 'Blocker', status: 'In Review', assignee: 'K. Verma', dueDate: '2026-12-20', metricValue: 5, notes: 'Unit tests cover admin & guest paths.' },
          { id: 'ISS-22', title: 'Optimize PostgreSQL asset index query', assetOrRef: 'Sprint 14 · Perf', category: 'Database', priority: 'High', status: 'In Progress', assignee: 'L. Rao', dueDate: '2026-12-21', metricValue: 3, notes: 'Target p95 under 40ms.' },
          { id: 'ISS-23', title: 'Responsive drawer navigation on mobile', assetOrRef: 'Sprint 14 · UI', category: 'Frontend', priority: 'Medium', status: 'Done', assignee: 'S. Roy', dueDate: '2026-12-18', metricValue: 2, notes: 'Verified on 390px viewport.' },
        ],
        secondaryTabTitle: 'Release Milestones',
        secondaryItems: [
          { code: 'MS-1', name: 'v1.0 Auth & Workspace', group: 'Core', health: 100, meta: 'Completed', state: 'Shipped' },
          { code: 'MS-2', name: 'v1.4 Mobile Field App', group: 'Field Ops', health: 78, meta: '4 issues left', state: 'On Track' },
          { code: 'MS-3', name: 'v2.0 Analytics Suite', group: 'Reporting', health: 45, meta: 'Planning phase', state: 'In Progress' },
        ],
        tertiaryTabTitle: 'Environment Quotas',
        tertiaryItems: [
          { code: 'ENV-STG', name: 'Staging Nodes', qty: 3, reorderAt: 2, unitCost: 45, location: 'Asia-East' },
          { code: 'ENV-PRD', name: 'Production Workers', qty: 6, reorderAt: 4, unitCost: 90, location: 'Multi-Region' },
        ],
        metricLabel: 'Points',
        metricUnit: ' pts',
      };
    case 'pos':
      return {
        type: 'pos',
        label: 'POS & Billing Console',
        tagline: 'Invoices, Tax Ledger, Daily Sales & Catalog Stock',
        storageKeySuffix: 'pos',
        accent: '#059669',
        accentHover: '#047857',
        accentSoft: 'rgba(5, 150, 105, 0.12)',
        modules: [
          { id: 'overview', label: 'Overview' },
          { id: 'records', label: 'Invoices' },
          { id: 'secondary', label: 'Registers' },
          { id: 'tertiary', label: 'Catalog Stock' },
        ],
        primaryEntityName: 'Invoices',
        primaryEntitySingular: 'Invoice',
        statuses: ['Draft', 'Sent', 'Partially Paid', 'Paid'],
        priorities: ['High', 'Medium', 'Low', 'Routine'],
        categories: ['Retail', 'Wholesale', 'Service', 'Subscription'],
        assignees: ['Cashier 1', 'Cashier 2', 'Billing Desk'],
        seedRecords: [
          { id: 'INV-901', title: 'Metro Hardware Bulk Order', assetOrRef: 'GST #07AAACM1234', category: 'Wholesale', priority: 'High', status: 'Paid', assignee: 'Billing Desk', dueDate: '2026-12-18', metricValue: 1840, notes: 'Paid via UPI instant settlement.' },
          { id: 'INV-902', title: 'Counter Walk-In #184', assetOrRef: 'POS Terminal 1', category: 'Retail', priority: 'Medium', status: 'Paid', assignee: 'Cashier 1', dueDate: '2026-12-18', metricValue: 265, notes: 'Printed tax receipt.' },
          { id: 'INV-903', title: 'Annual Service Contract #42', assetOrRef: 'Orbit Builders', category: 'Service', priority: 'High', status: 'Sent', assignee: 'Billing Desk', dueDate: '2026-12-25', metricValue: 4200, notes: 'Net 7 terms.' },
        ],
        secondaryTabTitle: 'Store Registers & Settlement',
        secondaryItems: [
          { code: 'REG-01', name: 'Main Counter Terminal', group: 'Front Desk', health: 98, meta: 'Synced 1m ago', state: 'Online' },
          { code: 'REG-02', name: 'Express Checkout Kiosk', group: 'East Wing', health: 92, meta: 'Synced 2m ago', state: 'Online' },
        ],
        tertiaryTabTitle: 'Fast-Moving Catalog Stock',
        tertiaryItems: [
          { code: 'PRD-11', name: 'Industrial Drill Kit', qty: 9, reorderAt: 5, unitCost: 89, location: 'Aisle 2' },
          { code: 'PRD-24', name: 'Safety Helmet Pack', qty: 4, reorderAt: 8, unitCost: 34, location: 'Aisle 5' },
        ],
        metricLabel: 'Total',
        metricUnit: '$',
      };
    case 'hms':
      return {
        type: 'hms',
        label: 'Clinic & Hospital System',
        tagline: 'Appointments Queue, Departments, Billing & Pharmacy Stock',
        storageKeySuffix: 'hms',
        accent: '#0f766e',
        accentHover: '#115e59',
        accentSoft: 'rgba(15, 118, 110, 0.12)',
        modules: [
          { id: 'overview', label: 'Overview' },
          { id: 'records', label: 'Appointments' },
          { id: 'secondary', label: 'Wards & Labs' },
          { id: 'tertiary', label: 'Pharmacy' },
        ],
        primaryEntityName: 'Appointments',
        primaryEntitySingular: 'Appointment',
        statuses: ['Scheduled', 'Checked In', 'In Consultation', 'Discharged'],
        priorities: ['Emergency', 'Urgent', 'Normal', 'Follow-Up'],
        categories: ['Cardiology', 'General Medicine', 'Orthopedics', 'Diagnostics'],
        assignees: ['Dr. Rao', 'Dr. Sen', 'Dr. Kapoor', 'Nurse Desk'],
        seedRecords: [
          { id: 'APT-501', title: 'R. Mishra — Cardiac Checkup', assetOrRef: 'Patient P-2091', category: 'Cardiology', priority: 'Urgent', status: 'In Consultation', assignee: 'Dr. Rao', dueDate: '2026-12-19', metricValue: 1, notes: 'ECG report uploaded.' },
          { id: 'APT-502', title: 'S. Iyer — Follow-up X-Ray', assetOrRef: 'Patient P-3104', category: 'Orthopedics', priority: 'Follow-Up', status: 'Checked In', assignee: 'Dr. Kapoor', dueDate: '2026-12-19', metricValue: 1, notes: 'Cleared triage.' },
          { id: 'APT-503', title: 'M. Verma — Annual Wellness', assetOrRef: 'Patient P-4422', category: 'General Medicine', priority: 'Normal', status: 'Scheduled', assignee: 'Dr. Sen', dueDate: '2026-12-20', metricValue: 1, notes: 'Fasting blood panel.' },
        ],
        secondaryTabTitle: 'Ward Occupancy & Lab Status',
        secondaryItems: [
          { code: 'WARD-A', name: 'General Inpatient Ward', group: 'Floor 2', health: 74, meta: '26 / 35 beds', state: 'Available' },
          { code: 'ICU-01', name: 'Intensive Care Unit', group: 'Floor 3', health: 88, meta: '7 / 8 beds', state: 'High Load' },
        ],
        tertiaryTabTitle: 'Pharmacy Stock & Alerts',
        tertiaryItems: [
          { code: 'MED-101', name: 'Saline IV 500ml', qty: 42, reorderAt: 50, unitCost: 3, location: 'Cold Room 1' },
          { code: 'MED-204', name: 'Diagnostic Test Strips', qty: 140, reorderAt: 60, unitCost: 1, location: 'Shelf B-3' },
        ],
        metricLabel: 'Visits',
        metricUnit: '',
      };
  }
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function buildEnterpriseSoftwareHtml(
  title: string,
  _navHtml: string,
  v: DomainVisualIdentity,
  _plan: WebsiteArchitecturePlan,
  intent: WebsiteIntentAnalysis,
  type: EnterpriseSoftwareType,
): string {
  if (type === 'cmms') {
    const templateId = detectCmmsTemplateId(intent.rawPrompt);
    return buildCmmsProHtml(title, v, templateId, intent.rawPrompt);
  }
  const bp = getEnterpriseSoftwareBlueprint(type);
  const safeTitle = escapeHtml(title || bp.label);
  const storageKey = `kestrel_app_${bp.storageKeySuffix}_${(title || bp.type)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .slice(0, 28)}`;

  const bg = v.themeMode === 'dark' ? '#090d10' : '#f4f6f7';
  const surface = v.themeMode === 'dark' ? '#11181c' : '#ffffff';
  const surfaceAlt = v.themeMode === 'dark' ? '#172126' : '#f8fafb';
  const border = v.themeMode === 'dark' ? '#243238' : '#e2e8ea';
  const textMain = v.themeMode === 'dark' ? '#f1f5f9' : '#0f172a';
  const textMuted = v.themeMode === 'dark' ? '#94a3b8' : '#475569';

  const serializedBlueprint = JSON.stringify(bp).replace(/</g, '\\u003c');
  const safeStorageKey = JSON.stringify(storageKey);

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${safeTitle} — ${escapeHtml(bp.label)}</title>
  <style>
    :root {
      --bg: ${bg};
      --surface: ${surface};
      --surface-alt: ${surfaceAlt};
      --border: ${border};
      --text: ${textMain};
      --muted: ${textMuted};
      --accent: ${bp.accent};
      --accent-hover: ${bp.accentHover};
      --accent-soft: ${bp.accentSoft};
      --danger: #dc2626;
      --warn: #d97706;
      --ok: #059669;
    }
    *, *::before, *::after { box-sizing: border-box; margin: 0; padding: 0; }
    body {
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      background: var(--bg);
      color: var(--text);
      line-height: 1.45;
      min-height: 100vh;
    }
    .shell { display: grid; grid-template-columns: 240px 1fr; min-height: 100vh; }
    .sidebar {
      background: var(--surface);
      border-right: 1px solid var(--border);
      padding: 20px 14px;
      display: flex;
      flex-direction: column;
      gap: 20px;
    }
    .brand { display: flex; align-items: center; gap: 10px; padding: 0 6px; }
    .brand-mark {
      width: 32px; height: 32px; border-radius: 8px;
      background: var(--accent); color: #fff; font-weight: 800;
      display: grid; place-items: center; font-size: 14px; flex-shrink: 0;
    }
    .brand-title { font-weight: 700; font-size: 15px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .brand-sub { font-size: 11px; color: var(--muted); }
    .nav { display: flex; flex-direction: column; gap: 4px; }
    .nav-btn {
      width: 100%; text-align: left; border: 0; background: transparent;
      color: var(--muted); padding: 10px 12px; border-radius: 8px;
      font-size: 13px; font-weight: 600; cursor: pointer;
      display: flex; align-items: center; justify-content: space-between;
      transition: background 0.15s, color 0.15s;
    }
    .nav-btn:hover { background: var(--surface-alt); color: var(--text); }
    .nav-btn.active { background: var(--accent-soft); color: var(--accent); }
    .nav-btn { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
    .nav-meta { font-family: ui-monospace, monospace; font-size: 11px; }
    .main { display: flex; flex-direction: column; min-width: 0; }
    .topbar {
      background: var(--surface);
      border-bottom: 1px solid var(--border);
      padding: 14px 24px;
      display: flex; align-items: center; justify-content: space-between; gap: 12px;
      flex-wrap: wrap;
    }
    .topbar-title { font-size: 18px; font-weight: 700; white-space: nowrap; }
    .topbar-actions { display: flex; align-items: center; gap: 8px; flex-shrink: 0; }
    .btn {
      border: 1px solid var(--border); background: var(--surface); color: var(--text);
      padding: 8px 14px; border-radius: 8px; font-size: 12px; font-weight: 600;
      cursor: pointer; white-space: nowrap; flex-shrink: 0;
    }
    .btn:hover { background: var(--surface-alt); }
    .btn-primary {
      background: var(--accent); border-color: var(--accent); color: #fff;
    }
    .btn-primary:hover { background: var(--accent-hover); }
    .content { padding: 24px; display: flex; flex-direction: column; gap: 20px; max-width: 1280px; width: 100%; }
    .kpi-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(190px, 1fr)); gap: 14px; }
    .card {
      background: var(--surface); border: 1px solid var(--border);
      border-radius: 12px; padding: 16px;
    }
    .kpi-label { font-size: 12px; color: var(--muted); font-weight: 500; }
    .kpi-value { font-size: 26px; font-weight: 800; margin-top: 6px; font-variant-numeric: tabular-nums; }
    .kpi-note { font-size: 11px; color: var(--muted); margin-top: 4px; }
    .split { display: grid; grid-template-columns: 1.4fr 1fr; gap: 16px; }
    .section-head { display: flex; align-items: center; justify-content: space-between; gap: 12px; margin-bottom: 14px; flex-wrap: wrap; }
    .section-title { font-size: 14px; font-weight: 700; }
    .controls { display: flex; gap: 8px; flex-wrap: wrap; }
    input, select, textarea {
      background: var(--surface-alt); color: var(--text);
      border: 1px solid var(--border); border-radius: 8px;
      padding: 8px 10px; font-size: 13px; font-family: inherit;
    }
    input:focus, select:focus, textarea:focus { outline: 2px solid var(--accent-soft); border-color: var(--accent); }
    .table-wrap { overflow-x: auto; }
    table { width: 100%; border-collapse: collapse; font-size: 13px; }
    th, td { text-align: left; padding: 11px 10px; border-bottom: 1px solid var(--border); vertical-align: middle; }
    th { font-size: 11px; text-transform: uppercase; letter-spacing: 0.04em; color: var(--muted); font-weight: 700; }
    tr:last-child td { border-bottom: 0; }
    .muted { color: var(--muted); font-size: 12px; }
    .mono { font-family: ui-monospace, SFMono-Regular, monospace; font-size: 12px; white-space: nowrap; }
    .status-text { font-weight: 700; font-size: 12px; }
    .status-done { color: var(--ok); }
    .status-warn { color: var(--warn); }
    .status-crit { color: var(--danger); }
    .bar-row { display: grid; grid-template-columns: 110px 1fr 48px; align-items: center; gap: 10px; margin-bottom: 10px; font-size: 12px; }
    .bar-track { height: 10px; border-radius: 999px; background: var(--surface-alt); overflow: hidden; }
    .bar-fill { height: 100%; background: var(--accent); border-radius: 999px; }
    .modal-backdrop {
      position: fixed; inset: 0; background: rgba(0, 0, 0, 0.55);
      display: none; align-items: center; justify-content: center; padding: 16px; z-index: 40;
    }
    .modal-backdrop.open { display: flex; }
    .modal {
      background: var(--surface); border: 1px solid var(--border);
      border-radius: 14px; padding: 20px; width: 100%; max-width: 520px;
      display: flex; flex-direction: column; gap: 14px;
    }
    .form-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; }
    .field { display: flex; flex-direction: column; gap: 5px; font-size: 12px; font-weight: 600; }
    .field-full { grid-column: 1 / -1; }
    .toast { font-size: 12px; color: var(--ok); font-weight: 600; }
    .footer-note { margin-top: auto; padding: 12px 6px 0; border-top: 1px solid var(--border); font-size: 11px; color: var(--muted); }
    header { display: flex; align-items: center; }
    a { color: var(--accent); text-decoration: none; }
    a:hover { text-decoration: underline; }
    @media (max-width: 860px) {
      .shell { grid-template-columns: 1fr; }
      .sidebar { flex-direction: row; flex-wrap: wrap; align-items: center; justify-content: space-between; border-right: 0; border-bottom: 1px solid var(--border); padding: 12px 16px; }
      .nav { flex-direction: row; flex-wrap: wrap; }
      .nav-btn { width: auto; padding: 8px 10px; }
      .footer-note { display: none; }
      .split { grid-template-columns: 1fr; }
      .form-grid { grid-template-columns: 1fr; }
    }
    .mobile-menu-btn { display: none; }
    @media (max-width: 720px) {
      .topbar { padding: 12px 16px; }
      .content { padding: 16px; }
      .topbar-actions { width: 100%; justify-content: flex-end; }
      .mobile-menu-btn { display: inline-flex; }
      nav, nav.nav { display: none; width: 100%; }
      nav.open, nav.nav.open { display: flex; flex-direction: column; width: 100%; padding-top: 8px; }
    }
  </style>
</head>
<body>
  <div class="shell">
    <aside class="sidebar" aria-label="Software modules">
      <div class="brand">
        <div class="brand-mark">${escapeHtml((title || bp.type).slice(0, 2).toUpperCase())}</div>
        <div>
          <div class="brand-title">${safeTitle}</div>
          <div class="brand-sub">${escapeHtml(bp.label)}</div>
        </div>
      </div>
      <button type="button" class="btn mobile-menu-btn" id="mobile-menu-toggle" aria-expanded="false" aria-controls="sidebar-nav">Modules</button>
      <nav class="nav" id="sidebar-nav"></nav>
      <div class="footer-note">
        Saved locally in browser storage.<br/>
        Built for: ${escapeHtml(intent.targetAudience.slice(0, 64))}
      </div>
    </aside>

    <div class="main">
      <header class="topbar">
        <div>
          <h1 class="topbar-title" id="page-title">${safeTitle}</h1>
          <div class="muted">${escapeHtml(bp.tagline)}</div>
        </div>
        <div class="topbar-actions">
          <span class="toast" id="status-toast" aria-live="polite"></span>
          <button type="button" class="btn" id="export-csv-btn">Export CSV</button>
          <button type="button" class="btn btn-primary" id="open-create-btn">+ New ${escapeHtml(bp.primaryEntitySingular)}</button>
        </div>
      </header>

      <main class="content" id="view-root"></main>
    </div>
  </div>

  <div class="modal-backdrop" id="create-modal" role="dialog" aria-modal="true" aria-labelledby="modal-heading">
    <div class="modal">
      <div class="section-head" style="margin-bottom:0">
        <h2 class="section-title" id="modal-heading">Create ${escapeHtml(bp.primaryEntitySingular)}</h2>
        <button type="button" class="btn" id="close-modal-btn">Close</button>
      </div>
      <form id="create-form" class="form-grid">
        <label class="field field-full">Title / Description
          <input type="text" id="f-title" required placeholder="e.g. Pump Seal Inspection" />
        </label>
        <label class="field">Asset / Reference
          <input type="text" id="f-ref" required placeholder="e.g. AST-PMP-09" />
        </label>
        <label class="field">Category
          <select id="f-category"></select>
        </label>
        <label class="field">Priority
          <select id="f-priority"></select>
        </label>
        <label class="field">Assigned To
          <select id="f-assignee"></select>
        </label>
        <label class="field">Due Date
          <input type="date" id="f-due" required />
        </label>
        <label class="field">${escapeHtml(bp.metricLabel)}
          <input type="number" step="0.5" min="0" id="f-metric" value="2" required />
        </label>
        <label class="field field-full">Notes
          <textarea id="f-notes" rows="2" placeholder="Checklist items or technical observations..."></textarea>
        </label>
        <div class="field-full" style="display:flex;justify-content:flex-end;gap:8px;margin-top:4px">
          <button type="button" class="btn" id="cancel-modal-btn">Cancel</button>
          <button type="submit" class="btn btn-primary">Save ${escapeHtml(bp.primaryEntitySingular)}</button>
        </div>
      </form>
    </div>
  </div>

  <script>
    (function() {
      var BP = ${serializedBlueprint};
      var STORAGE_KEY = ${safeStorageKey};
      var activeTab = 'overview';
      var searchQuery = '';
      var statusFilter = 'All';

      function loadState() {
        try {
          var raw = localStorage.getItem(STORAGE_KEY);
          if (raw) {
            var parsed = JSON.parse(raw);
            if (Array.isArray(parsed.records)) return parsed;
          }
        } catch (e) {}
        return {
          records: BP.seedRecords.slice(),
          secondary: BP.secondaryItems.slice(),
          tertiary: BP.tertiaryItems.slice()
        };
      }

      var state = loadState();
      function saveState() {
        try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); } catch (e) {}
      }

      function toast(msg) {
        var el = document.getElementById('status-toast');
        el.textContent = msg;
        setTimeout(function() { if (el.textContent === msg) el.textContent = ''; }, 2400);
      }

      function esc(v) {
        return String(v || '').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
      }

      function statusClass(s) {
        var low = String(s).toLowerCase();
        if (low.includes('complet') || low.includes('won') || low.includes('approved') || low.includes('paid') || low.includes('received') || low.includes('done') || low.includes('discharg')) return 'status-done';
        if (low.includes('crit') || low.includes('urgent') || low.includes('block') || low.includes('declin') || low.includes('emerg')) return 'status-crit';
        return 'status-warn';
      }

      function renderNav() {
        var nav = document.getElementById('sidebar-nav');
        nav.innerHTML = BP.modules.map(function(m) {
          var count = m.id === 'records' ? state.records.length : m.id === 'secondary' ? state.secondary.length : m.id === 'tertiary' ? state.tertiary.length : '';
          return '<button type="button" class="nav-btn ' + (activeTab === m.id ? 'active' : '') + '" data-tab="' + m.id + '">' +
            '<span>' + esc(m.label) + '</span>' +
            (count !== '' ? '<span class="nav-meta">' + count + '</span>' : '') +
            '</button>';
        }).join('');
        nav.querySelectorAll('.nav-btn').forEach(function(btn) {
          btn.addEventListener('click', function() {
            activeTab = btn.getAttribute('data-tab');
            nav.classList.remove('open');
            var toggle = document.getElementById('mobile-menu-toggle');
            if (toggle) toggle.setAttribute('aria-expanded', 'false');
            render();
          });
        });
      }

      var mobileToggle = document.getElementById('mobile-menu-toggle');
      if (mobileToggle) {
        mobileToggle.addEventListener('click', function() {
          var navEl = document.getElementById('sidebar-nav');
          var isOpen = navEl.classList.toggle('open');
          mobileToggle.setAttribute('aria-expanded', isOpen ? 'true' : 'false');
        });
      }

      function renderOverview(root) {
        var total = state.records.length;
        var finalStatus = BP.statuses[BP.statuses.length - 1];
        var completed = state.records.filter(function(r) { return r.status === finalStatus; }).length;
        var openCount = total - completed;
        var criticalCount = state.records.filter(function(r) { return r.priority === BP.priorities[0]; }).length;
        var sumMetric = state.records.reduce(function(a, b) { return a + (Number(b.metricValue) || 0); }, 0);
        var lowStock = state.tertiary.filter(function(i) { return i.qty <= i.reorderAt; }).length;
        var pct = total > 0 ? Math.round((completed / total) * 100) : 0;

        var statusBars = BP.statuses.map(function(st) {
          var c = state.records.filter(function(r) { return r.status === st; }).length;
          var w = total > 0 ? Math.round((c / total) * 100) : 0;
          return '<div class="bar-row"><span>' + esc(st) + '</span><div class="bar-track"><div class="bar-fill" style="width:' + w + '%"></div></div><span class="mono">' + c + '</span></div>';
        }).join('');

        var recentRows = state.records.slice(0, 5).map(function(r) {
          return '<tr><td class="mono">' + esc(r.id) + '</td><td><strong>' + esc(r.title) + '</strong><div class="muted">' + esc(r.assetOrRef) + '</div></td><td>' + esc(r.priority) + '</td><td class="status-text ' + statusClass(r.status) + '">' + esc(r.status) + '</td><td class="mono">' + esc(r.dueDate) + '</td></tr>';
        }).join('');

        root.innerHTML =
          '<section class="kpi-grid">' +
            '<div class="card"><div class="kpi-label">Active ' + esc(BP.primaryEntityName) + '</div><div class="kpi-value">' + openCount + '</div><div class="kpi-note">' + total + ' total tracked</div></div>' +
            '<div class="card"><div class="kpi-label">Completion Rate</div><div class="kpi-value">' + pct + '%</div><div class="kpi-note">' + completed + ' marked ' + esc(finalStatus) + '</div></div>' +
            '<div class="card"><div class="kpi-label">Top Priority Items</div><div class="kpi-value">' + criticalCount + '</div><div class="kpi-note">' + esc(BP.priorities[0]) + ' priority</div></div>' +
            '<div class="card"><div class="kpi-label">' + esc(BP.metricLabel) + ' Total</div><div class="kpi-value">' + (BP.metricUnit === '$' ? '$' + sumMetric.toLocaleString() : sumMetric.toFixed(1) + BP.metricUnit) + '</div><div class="kpi-note">' + lowStock + ' reorder alerts</div></div>' +
          '</section>' +
          '<section class="split">' +
            '<div class="card"><div class="section-head"><h2 class="section-title">Recent ' + esc(BP.primaryEntityName) + '</h2><button type="button" class="btn" id="jump-records">View All</button></div><div class="table-wrap"><table><thead><tr><th>ID</th><th>Title</th><th>Priority</th><th>Status</th><th>Due</th></tr></thead><tbody>' + recentRows + '</tbody></table></div></div>' +
            '<div class="card"><div class="section-head"><h2 class="section-title">Status Breakdown</h2></div>' + statusBars + '<div style="margin-top:14px;padding-top:12px;border-top:1px solid var(--border)" class="muted">Reorder alerts active: <strong>' + lowStock + '</strong> · Tracked items: <strong>' + state.secondary.length + '</strong></div></div>' +
          '</section>';

        var jump = document.getElementById('jump-records');
        if (jump) jump.addEventListener('click', function() { activeTab = 'records'; render(); });
      }

      function renderRecords(root) {
        var filtered = state.records.filter(function(r) {
          var matchStatus = statusFilter === 'All' || r.status === statusFilter;
          var q = searchQuery.toLowerCase();
          var matchText = !q || (r.id + ' ' + r.title + ' ' + r.assetOrRef + ' ' + r.category + ' ' + r.assignee).toLowerCase().includes(q);
          return matchStatus && matchText;
        });

        var options = ['All'].concat(BP.statuses).map(function(s) {
          return '<option value="' + esc(s) + '" ' + (statusFilter === s ? 'selected' : '') + '>' + esc(s) + '</option>';
        }).join('');

        var rows = filtered.map(function(r) {
          var stOpts = BP.statuses.map(function(st) {
            return '<option value="' + esc(st) + '" ' + (r.status === st ? 'selected' : '') + '>' + esc(st) + '</option>';
          }).join('');
          return '<tr>' +
            '<td class="mono">' + esc(r.id) + '</td>' +
            '<td><strong>' + esc(r.title) + '</strong><div class="muted">' + esc(r.assetOrRef) + ' · ' + esc(r.category) + '</div></td>' +
            '<td>' + esc(r.priority) + '</td>' +
            '<td>' + esc(r.assignee) + '</td>' +
            '<td class="mono">' + esc(r.dueDate) + '</td>' +
            '<td class="mono">' + (BP.metricUnit === '$' ? '$' + Number(r.metricValue).toLocaleString() : r.metricValue + BP.metricUnit) + '</td>' +
            '<td><select class="status-select" data-id="' + esc(r.id) + '" aria-label="Status for ' + esc(r.id) + '">' + stOpts + '</select></td>' +
            '<td><button type="button" class="btn delete-btn" data-id="' + esc(r.id) + '">Remove</button></td>' +
          '</tr>';
        }).join('') || '<tr><td colspan="8" class="muted">No matching records found.</td></tr>';

        root.innerHTML =
          '<section class="card">' +
            '<div class="section-head">' +
              '<h2 class="section-title">' + esc(BP.primaryEntityName) + ' (' + filtered.length + ')</h2>' +
              '<div class="controls">' +
                '<input type="search" id="record-search" placeholder="Search ID, title, asset..." value="' + esc(searchQuery) + '" />' +
                '<select id="record-status-filter" aria-label="Filter by status">' + options + '</select>' +
              '</div>' +
            '</div>' +
            '<div class="table-wrap"><table><thead><tr><th>ID</th><th>Title &amp; Reference</th><th>Priority</th><th>Assignee</th><th>Due</th><th>' + esc(BP.metricLabel) + '</th><th>Status</th><th>Action</th></tr></thead><tbody>' + rows + '</tbody></table></div>' +
          '</section>';

        document.getElementById('record-search').addEventListener('input', function(e) {
          searchQuery = e.target.value;
          renderRecords(root);
        });
        document.getElementById('record-status-filter').addEventListener('change', function(e) {
          statusFilter = e.target.value;
          renderRecords(root);
        });
        root.querySelectorAll('.status-select').forEach(function(sel) {
          sel.addEventListener('change', function() {
            var id = sel.getAttribute('data-id');
            state.records = state.records.map(function(rec) { return rec.id === id ? Object.assign({}, rec, { status: sel.value }) : rec; });
            saveState();
            toast('Updated ' + id + ' → ' + sel.value);
            render();
          });
        });
        root.querySelectorAll('.delete-btn').forEach(function(btn) {
          btn.addEventListener('click', function() {
            var id = btn.getAttribute('data-id');
            state.records = state.records.filter(function(rec) { return rec.id !== id; });
            saveState();
            toast('Removed ' + id);
            render();
          });
        });
      }

      function renderSecondary(root) {
        var rows = state.secondary.map(function(it) {
          var cls = it.health >= 80 ? 'status-done' : it.health >= 65 ? 'status-warn' : 'status-crit';
          return '<tr><td class="mono">' + esc(it.code) + '</td><td><strong>' + esc(it.name) + '</strong></td><td>' + esc(it.group) + '</td><td><div class="bar-track" style="max-width:140px"><div class="bar-fill" style="width:' + it.health + '%"></div></div><span class="mono">' + it.health + '%</span></td><td>' + esc(it.meta) + '</td><td class="status-text ' + cls + '">' + esc(it.state) + '</td></tr>';
        }).join('');
        root.innerHTML =
          '<section class="card"><div class="section-head"><h2 class="section-title">' + esc(BP.secondaryTabTitle) + '</h2></div>' +
          '<div class="table-wrap"><table><thead><tr><th>Code</th><th>Name</th><th>Location / Group</th><th>Health / Util</th><th>Schedule</th><th>State</th></tr></thead><tbody>' + rows + '</tbody></table></div></section>';
      }

      function renderTertiary(root) {
        var rows = state.tertiary.map(function(p) {
          var low = p.qty <= p.reorderAt;
          return '<tr>' +
            '<td class="mono">' + esc(p.code) + '</td>' +
            '<td><strong>' + esc(p.name) + '</strong></td>' +
            '<td>' + esc(p.location) + '</td>' +
            '<td class="mono">' + p.qty + '</td>' +
            '<td class="mono">' + p.reorderAt + '</td>' +
            '<td class="mono">$' + p.unitCost + '</td>' +
            '<td class="status-text ' + (low ? 'status-crit' : 'status-done') + '">' + (low ? 'Reorder Now' : 'In Stock') + '</td>' +
            '<td><button type="button" class="btn restock-btn" data-code="' + esc(p.code) + '">+5 Restock</button></td>' +
          '</tr>';
        }).join('');
        root.innerHTML =
          '<section class="card"><div class="section-head"><h2 class="section-title">' + esc(BP.tertiaryTabTitle) + '</h2></div>' +
          '<div class="table-wrap"><table><thead><tr><th>SKU</th><th>Item</th><th>Location</th><th>Qty</th><th>Reorder At</th><th>Unit Cost</th><th>Status</th><th>Action</th></tr></thead><tbody>' + rows + '</tbody></table></div></section>';
        root.querySelectorAll('.restock-btn').forEach(function(btn) {
          btn.addEventListener('click', function() {
            var code = btn.getAttribute('data-code');
            state.tertiary = state.tertiary.map(function(x) { return x.code === code ? Object.assign({}, x, { qty: x.qty + 5 }) : x; });
            saveState();
            toast('Restocked ' + code + ' (+5)');
            render();
          });
        });
      }

      function render() {
        renderNav();
        var root = document.getElementById('view-root');
        var mod = BP.modules.find(function(m) { return m.id === activeTab; });
        document.getElementById('page-title').textContent = mod ? mod.label : BP.label;
        if (activeTab === 'overview') renderOverview(root);
        else if (activeTab === 'records') renderRecords(root);
        else if (activeTab === 'secondary') renderSecondary(root);
        else renderTertiary(root);
      }

      // Populate create modal selects
      function fillSelect(id, items) {
        document.getElementById(id).innerHTML = items.map(function(i) { return '<option value="' + esc(i) + '">' + esc(i) + '</option>'; }).join('');
      }
      fillSelect('f-category', BP.categories);
      fillSelect('f-priority', BP.priorities);
      fillSelect('f-assignee', BP.assignees);
      document.getElementById('f-due').value = new Date(Date.now() + 3 * 86400000).toISOString().slice(0, 10);

      var modal = document.getElementById('create-modal');
      function openModal() { modal.classList.add('open'); }
      function closeModal() { modal.classList.remove('open'); }
      document.getElementById('open-create-btn').addEventListener('click', openModal);
      document.getElementById('close-modal-btn').addEventListener('click', closeModal);
      document.getElementById('cancel-modal-btn').addEventListener('click', closeModal);

      document.getElementById('create-form').addEventListener('submit', function(e) {
        e.preventDefault();
        var nextNum = Math.floor(1000 + Math.random() * 8999);
        var prefix = BP.seedRecords[0] ? BP.seedRecords[0].id.split('-')[0] : 'REC';
        var item = {
          id: prefix + '-' + nextNum,
          title: document.getElementById('f-title').value.trim(),
          assetOrRef: document.getElementById('f-ref').value.trim(),
          category: document.getElementById('f-category').value,
          priority: document.getElementById('f-priority').value,
          status: BP.statuses[0],
          assignee: document.getElementById('f-assignee').value,
          dueDate: document.getElementById('f-due').value,
          metricValue: Number(document.getElementById('f-metric').value) || 0,
          notes: document.getElementById('f-notes').value.trim()
        };
        state.records.unshift(item);
        saveState();
        e.target.reset();
        document.getElementById('f-due').value = new Date(Date.now() + 3 * 86400000).toISOString().slice(0, 10);
        closeModal();
        activeTab = 'records';
        toast('Created ' + item.id);
        render();
      });

      document.getElementById('export-csv-btn').addEventListener('click', function() {
        var headers = ['ID', 'Title', 'Reference', 'Category', 'Priority', 'Status', 'Assignee', 'DueDate', 'MetricValue'];
        var lines = [headers.join(',')].concat(state.records.map(function(r) {
          return [r.id, r.title, r.assetOrRef, r.category, r.priority, r.status, r.assignee, r.dueDate, r.metricValue]
            .map(function(v) { return '"' + String(v || '').replace(/"/g, '""') + '"'; }).join(',');
        }));
        var blob = new Blob([lines.join('\\n')], { type: 'text/csv;charset=utf-8;' });
        var url = URL.createObjectURL(blob);
        var a = document.createElement('a');
        a.href = url;
        a.download = BP.storageKeySuffix + '-export.csv';
        a.click();
        URL.revokeObjectURL(url);
        toast('CSV exported');
      });

      render();
    })();
  </script>
</body>
</html>`;
}
