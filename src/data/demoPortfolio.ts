import { Project, TeamCapacity } from '../types/portfolio';
import {
  addMonthsISO,
  daysInMonth,
  getCurrentMonthStart,
  toIsoDate
} from '../utils/dateUtils';

export const DEMO_TEAMS: TeamCapacity[] = [
  {
    teamName: 'Security Engineering',
    grossCapacityPerMonth: 65,
    runCompliancePct: 25,
    techDebtPct: 15
  },
  {
    teamName: 'Cloud & Platform',
    grossCapacityPerMonth: 85,
    runCompliancePct: 25,
    techDebtPct: 15
  },
  {
    teamName: 'Core ERP & Integration',
    grossCapacityPerMonth: 75,
    runCompliancePct: 25,
    techDebtPct: 15
  },
  {
    teamName: 'Data & AI Engineering',
    grossCapacityPerMonth: 60,
    runCompliancePct: 25,
    techDebtPct: 15
  }
];

function monthRange(
  baseYear: number,
  baseMonth: number,
  startOffset: number,
  endOffset: number
): { start: string; end: string } {
  const baseFirst = toIsoDate(baseYear, baseMonth, 1);
  const start = addMonthsISO(baseFirst, startOffset);
  const endMonthFirst = addMonthsISO(baseFirst, endOffset);
  const [ey, em] = endMonthFirst.split('-').map(Number);
  const end = toIsoDate(ey, em, daysInMonth(ey, em));
  return { start, end };
}

/**
 * Generates 15 realistic IT & Security projects anchored to the current month
 * so the demo portfolio immediately displays realistic overload peaks,
 * multi-team initiatives, dependency chains, and 2 unscheduled backlog items.
 */
export function createDemoPortfolio(): {
  projects: Project[];
  teams: TeamCapacity[];
} {
  const { year, month } = getCurrentMonthStart();

  const makeScheduled = (
    id: string,
    key: string,
    title: string,
    issueType: string,
    layer: Project['layer'],
    teams: string[],
    startOffset: number,
    endOffset: number,
    effortDays: number,
    score: number,
    dependencies: string[] = []
  ): Project => {
    const { start, end } = monthRange(year, month, startOffset, endOffset);
    return {
      id,
      key,
      title,
      issueType,
      layer,
      teams,
      multiTeamMode: 'split',
      originalStartDate: start,
      originalEndDate: end,
      startDate: start,
      endDate: end,
      effortDays,
      score,
      dependencies,
      originalStatus: 'active',
      status: 'active',
      shiftMonths: 0,
      wasUnscheduled: false
    };
  };

  const makeUnscheduled = (
    id: string,
    key: string,
    title: string,
    issueType: string,
    layer: Project['layer'],
    teams: string[],
    effortDays: number,
    score: number,
    dependencies: string[] = []
  ): Project => ({
    id,
    key,
    title,
    issueType,
    layer,
    teams,
    multiTeamMode: 'split',
    originalStartDate: null,
    originalEndDate: null,
    startDate: null,
    endDate: null,
    effortDays,
    score,
    dependencies,
    originalStatus: 'active',
    status: 'active',
    shiftMonths: 0,
    wasUnscheduled: true
  });

  const projects: Project[] = [
    makeScheduled(
      'demo-1',
      'SEC-101',
      'NIS2 Compliance & KRITIS Meldewesen',
      'Initiative',
      'Mandatory/Compliance',
      ['Security Engineering'],
      0,
      3,
      115,
      98
    ),
    makeScheduled(
      'demo-2',
      'CLD-201',
      'Zero-Trust Identity & SSO Konsolidierung',
      'Initiative',
      'Mandatory/Compliance',
      ['Security Engineering', 'Cloud & Platform'],
      0,
      4,
      210,
      94
    ),
    makeScheduled(
      'demo-3',
      'SEC-102',
      'SOC SIEM Detection & SOAR Playbooks',
      'Epic',
      'Mandatory/Compliance',
      ['Security Engineering'],
      1,
      4,
      92,
      89,
      ['SEC-101']
    ),
    makeScheduled(
      'demo-4',
      'CLD-202',
      'Kubernetes Multi-Region Landing Zone',
      'Initiative',
      'Transform',
      ['Cloud & Platform'],
      1,
      5,
      210,
      86,
      ['CLD-201']
    ),
    makeScheduled(
      'demo-5',
      'ERP-301',
      'SAP S/4HANA Schnittstellen-Modernisierung',
      'Initiative',
      'Transform',
      ['Core ERP & Integration'],
      0,
      5,
      245,
      91
    ),
    makeScheduled(
      'demo-6',
      'ERP-302',
      'Legacy Middleware ESB Dekommissionierung',
      'Epic',
      'TechDebt',
      ['Core ERP & Integration'],
      1,
      4,
      125,
      73
    ),
    makeScheduled(
      'demo-7',
      'DAT-401',
      'Enterprise Data Mesh & Governance Hub',
      'Initiative',
      'Transform',
      ['Data & AI Engineering', 'Cloud & Platform'],
      2,
      7,
      230,
      85,
      ['CLD-202']
    ),
    makeScheduled(
      'demo-8',
      'ERP-303',
      'B2B Kundenportal & Self-Service Checkout',
      'Initiative',
      'Grow',
      ['Core ERP & Integration', 'Cloud & Platform'],
      2,
      6,
      195,
      88,
      ['ERP-301']
    ),
    makeScheduled(
      'demo-9',
      'DAT-402',
      'GenAI Service-Desk & Incident Copilot',
      'Epic',
      'Grow',
      ['Data & AI Engineering'],
      1,
      4,
      135,
      82
    ),
    makeScheduled(
      'demo-10',
      'CLD-203',
      'FinOps Tagging & Cloud Cost Guardrails',
      'Epic',
      'TechDebt',
      ['Cloud & Platform'],
      4,
      7,
      80,
      68
    ),
    makeScheduled(
      'demo-11',
      'SEC-103',
      'Automated Secrets & Vault Key Rotation',
      'Epic',
      'TechDebt',
      ['Security Engineering'],
      5,
      8,
      78,
      76,
      ['CLD-201']
    ),
    makeScheduled(
      'demo-12',
      'ERP-304',
      'E-Rechnung & B2G Compliance Gateway',
      'Epic',
      'Mandatory/Compliance',
      ['Core ERP & Integration'],
      6,
      9,
      95,
      90
    ),
    makeScheduled(
      'demo-13',
      'DAT-404',
      'Real-Time Fraud & Anomaly Scoring Pipeline',
      'Initiative',
      'Grow',
      ['Data & AI Engineering', 'Security Engineering'],
      6,
      10,
      175,
      84,
      ['DAT-401']
    ),
    makeUnscheduled(
      'demo-14',
      'DAT-403',
      'Predictive Capacity & Churn Analytics',
      'Epic',
      'Grow',
      ['Data & AI Engineering'],
      95,
      74,
      ['DAT-401']
    ),
    makeUnscheduled(
      'demo-15',
      'SEC-105',
      'Post-Quantum Cryptography Readiness Study',
      'Initiative',
      'TechDebt',
      ['Security Engineering', 'Cloud & Platform'],
      85,
      63
    )
  ];

  return {
    projects,
    teams: DEMO_TEAMS.map((t) => ({ ...t }))
  };
}
