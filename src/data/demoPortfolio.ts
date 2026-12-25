import {
  DEFAULT_DEPARTMENTS,
  DEFAULT_LAYERS,
  Department,
  LayerConfig,
  PersonCapacity,
  Project,
  ProjectAssignment,
  TeamCapacity
} from '../types/portfolio';
import {
  addMonthsISO,
  daysInMonth,
  getCurrentMonthStart,
  toIsoDate
} from '../utils/dateUtils';

export const DEMO_DEPARTMENTS: Department[] = DEFAULT_DEPARTMENTS.map((d) => ({
  ...d
}));

export const DEMO_TEAMS: TeamCapacity[] = [
  {
    teamName: 'Security Engineering',
    departmentId: 'dept-portfolio-pm',
    grossCapacityPerMonth: 58,
    runPct: 40
  },
  {
    teamName: 'Cloud & Platform',
    departmentId: 'dept-netzwerk',
    grossCapacityPerMonth: 58,
    runPct: 40
  },
  {
    teamName: 'Core ERP & Integration',
    departmentId: 'dept-applications',
    grossCapacityPerMonth: 40,
    runPct: 40
  },
  {
    teamName: 'Data & AI Engineering',
    departmentId: 'dept-service-lizenzen',
    grossCapacityPerMonth: 38,
    runPct: 40
  }
];

function createDemoPeople(baseYear: number, baseMonth: number): PersonCapacity[] {
  const baseFirst = toIsoDate(baseYear, baseMonth, 1);
  const monthKey = (offsetMonths: number): string =>
    addMonthsISO(baseFirst, offsetMonths).slice(0, 7);
  const contractEnd = (offsetMonths: number): string => {
    const shifted = addMonthsISO(baseFirst, offsetMonths);
    const [ey, em] = shifted.split('-').map(Number);
    return toIsoDate(ey, em, daysInMonth(ey, em));
  };

  return [
    {
      id: 'p-anna-weber',
      name: 'Anna Weber',
      teamName: 'Security Engineering',
      skills: ['NIS2', 'KRITIS', 'Compliance'],
      grossCapacityPerMonth: 20,
      runPct: 40,
      resourceType: 'internal',
      vacations: {
        [monthKey(3)]: 10,
        [monthKey(7)]: 5
      }
    },
    {
      id: 'p-lukas-klein',
      name: 'Lukas Klein',
      teamName: 'Security Engineering',
      skills: ['IAM', 'Zero-Trust', 'Vault'],
      grossCapacityPerMonth: 20,
      runPct: 40,
      resourceType: 'internal',
      vacations: {
        [monthKey(4)]: 8,
        [monthKey(8)]: 4
      }
    },
    {
      id: 'p-miriam-koch',
      name: 'Miriam Koch',
      teamName: 'Security Engineering',
      skills: ['SIEM', 'SOC', 'SOAR'],
      grossCapacityPerMonth: 18,
      runPct: 40,
      resourceType: 'internal',
      vacations: {}
    },
    {
      id: 'p-jonas-becker',
      name: 'Jonas Becker',
      teamName: 'Cloud & Platform',
      skills: ['Kubernetes', 'AWS', 'Landing Zone'],
      grossCapacityPerMonth: 20,
      runPct: 40,
      resourceType: 'internal',
      vacations: {
        [monthKey(2)]: 10
      }
    },
    {
      id: 'p-elena-wagner',
      name: 'Elena Wagner',
      teamName: 'Cloud & Platform',
      skills: ['Terraform', 'FinOps', 'CI/CD'],
      grossCapacityPerMonth: 20,
      runPct: 40,
      resourceType: 'internal',
      vacations: {}
    },
    {
      id: 'p-timo-schulz',
      name: 'Timo Schulz',
      teamName: 'Cloud & Platform',
      skills: ['Identity', 'Networking', 'SSO'],
      grossCapacityPerMonth: 18,
      runPct: 10,
      resourceType: 'external',
      vendor: 'SecConsult GmbH',
      dayRate: 1150,
      contractEndDate: contractEnd(3),
      vacations: {}
    },
    {
      id: 'p-stefan-hoffmann',
      name: 'Stefan Hoffmann',
      teamName: 'Core ERP & Integration',
      skills: ['SAP S/4HANA', 'ABAP', 'Interfaces'],
      grossCapacityPerMonth: 20,
      runPct: 40,
      resourceType: 'internal',
      vacations: {
        [monthKey(5)]: 10,
        [monthKey(9)]: 5
      }
    },
    {
      id: 'p-katrin-bauer',
      name: 'Katrin Bauer',
      teamName: 'Core ERP & Integration',
      skills: ['Middleware', 'API Gateway', 'B2B'],
      grossCapacityPerMonth: 20,
      runPct: 10,
      resourceType: 'external',
      vendor: 'ERP Partners AG',
      dayRate: 1250,
      contractEndDate: contractEnd(5),
      vacations: {}
    },
    {
      id: 'p-markus-neumann',
      name: 'Dr. Markus Neumann',
      teamName: 'Data & AI Engineering',
      skills: ['Data Mesh', 'Governance', 'BI'],
      grossCapacityPerMonth: 20,
      runPct: 40,
      resourceType: 'internal',
      vacations: {
        [monthKey(3)]: 6
      }
    },
    {
      id: 'p-sophie-richter',
      name: 'Sophie Richter',
      teamName: 'Data & AI Engineering',
      skills: ['GenAI', 'MLOps', 'Fraud'],
      grossCapacityPerMonth: 18,
      runPct: 40,
      resourceType: 'internal',
      vacations: {}
    }
  ];
}

export const DEMO_PEOPLE: PersonCapacity[] = (() => {
  const { year, month } = getCurrentMonthStart();
  return createDemoPeople(year, month);
})();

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
 * with individual specialist assignments, key-person bottleneck peaks,
 * multi-person cross-team splits, dependency chains, and 2 backlog items.
 */
export function createDemoPortfolio(): {
  projects: Project[];
  layers: LayerConfig[];
  departments: Department[];
  teams: TeamCapacity[];
  people: PersonCapacity[];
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
    dependencies: string[] = [],
    assignments: ProjectAssignment[] = [],
    projectLeadId: string | null = null,
    extras: Partial<
      Pick<
        Project,
        | 'hardDeadline'
        | 'deadlineLabel'
        | 'exclusiveGroup'
        | 'isMandatoryOverride'
        | 'requiredSkills'
      >
    > = {}
  ): Project => {
    const { start, end } = monthRange(year, month, startOffset, endOffset);
    return {
      id,
      key,
      title,
      issueType,
      originalLayer: layer,
      layer,
      originalTeams: [...teams],
      teams,
      multiTeamMode: 'split',
      originalAssignments: assignments.map((a) => ({ ...a })),
      assignments: assignments.map((a) => ({ ...a })),
      originalProjectLeadId: projectLeadId,
      projectLeadId,
      originalStartDate: start,
      originalEndDate: end,
      startDate: start,
      endDate: end,
      originalEffortDays: effortDays,
      effortDays,
      score,
      dependencies,
      originalStatus: 'active',
      status: 'active',
      shiftMonths: 0,
      wasUnscheduled: false,
      isMandatoryOverride: extras.isMandatoryOverride ?? null,
      hardDeadline: extras.hardDeadline ?? null,
      deadlineLabel: extras.deadlineLabel ?? '',
      exclusiveGroup: extras.exclusiveGroup ?? null,
      ...(extras.requiredSkills
        ? { requiredSkills: [...extras.requiredSkills] }
        : {}),
      cabDecisionReason: '',
      isOverrideDecision: false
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
    dependencies: string[] = [],
    assignments: ProjectAssignment[] = [],
    projectLeadId: string | null = null,
    extras: Partial<
      Pick<
        Project,
        | 'hardDeadline'
        | 'deadlineLabel'
        | 'exclusiveGroup'
        | 'isMandatoryOverride'
        | 'requiredSkills'
      >
    > = {}
  ): Project => ({
    id,
    key,
    title,
    issueType,
    originalLayer: layer,
    layer,
    originalTeams: [...teams],
    teams,
    multiTeamMode: 'split',
    originalAssignments: assignments.map((a) => ({ ...a })),
    assignments: assignments.map((a) => ({ ...a })),
    originalProjectLeadId: projectLeadId,
    projectLeadId,
    originalStartDate: null,
    originalEndDate: null,
    startDate: null,
    endDate: null,
    originalEffortDays: effortDays,
    effortDays,
    score,
    dependencies,
    originalStatus: 'active',
    status: 'active',
    shiftMonths: 0,
    wasUnscheduled: true,
    isMandatoryOverride: extras.isMandatoryOverride ?? null,
    hardDeadline: extras.hardDeadline ?? null,
    deadlineLabel: extras.deadlineLabel ?? '',
    exclusiveGroup: extras.exclusiveGroup ?? null,
    ...(extras.requiredSkills
      ? { requiredSkills: [...extras.requiredSkills] }
      : {}),
    cabDecisionReason: '',
    isOverrideDecision: false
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
      95,
      98,
      [],
      [
        { personId: 'p-anna-weber', effortDays: 70 },
        { personId: 'p-miriam-koch', effortDays: 25 }
      ],
      'p-anna-weber',
      {
        hardDeadline: monthRange(year, month, 3, 3).end,
        deadlineLabel: 'NIS2-Frist',
        requiredSkills: ['NIS2', 'SIEM']
      }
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
      165,
      94,
      [],
      [
        { personId: 'p-lukas-klein', effortDays: 95 },
        { personId: 'p-timo-schulz', effortDays: 70 }
      ],
      'p-lukas-klein',
      { requiredSkills: ['IAM', 'SSO'] }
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
      72,
      89,
      ['SEC-101'],
      [{ personId: 'p-miriam-koch', effortDays: 72 }]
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
      160,
      86,
      ['CLD-201'],
      [
        { personId: 'p-jonas-becker', effortDays: 100 },
        { personId: 'p-elena-wagner', effortDays: 60 }
      ],
      'p-jonas-becker',
      { requiredSkills: ['Kubernetes', 'Terraform'] }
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
      165,
      91,
      [],
      [
        { personId: 'p-stefan-hoffmann', effortDays: 120 },
        { personId: 'p-katrin-bauer', effortDays: 45 }
      ],
      'p-stefan-hoffmann',
      { requiredSkills: ['SAP S/4HANA', 'Middleware'] }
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
      90,
      73,
      [],
      [{ personId: 'p-katrin-bauer', effortDays: 90 }],
      null,
      {
        hardDeadline: monthRange(year, month, 4, 4).end,
        deadlineLabel: 'ESB Support-Ende'
      }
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
      150,
      85,
      ['CLD-202'],
      [
        { personId: 'p-markus-neumann', effortDays: 95 },
        { personId: 'p-jonas-becker', effortDays: 55 }
      ],
      'p-markus-neumann'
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
      140,
      88,
      ['ERP-301'],
      [
        { personId: 'p-stefan-hoffmann', effortDays: 50 },
        { personId: 'p-katrin-bauer', effortDays: 50 },
        { personId: 'p-elena-wagner', effortDays: 40 }
      ],
      'p-anna-weber' // Cross-team PL example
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
      85,
      82,
      [],
      [{ personId: 'p-sophie-richter', effortDays: 85 }],
      null,
      { exclusiveGroup: 'KI-Fokus', requiredSkills: ['GenAI', 'MLOps'] }
    ),
    makeScheduled(
      'demo-10',
      'CLD-203',
      'FinOps Tagging & Cloud Cost Guardrails',
      'Epic',
      'Run',
      ['Cloud & Platform'],
      4,
      7,
      60,
      68,
      [],
      [{ personId: 'p-elena-wagner', effortDays: 60 }]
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
      64,
      76,
      ['CLD-201'],
      [{ personId: 'p-lukas-klein', effortDays: 64 }]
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
      72,
      90,
      [],
      [{ personId: 'p-stefan-hoffmann', effortDays: 72 }],
      null,
      {
        hardDeadline: monthRange(year, month, 9, 9).end,
        deadlineLabel: 'B2G E-Rechnung'
      }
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
      115,
      84,
      ['DAT-401'],
      [
        { personId: 'p-sophie-richter', effortDays: 75 },
        { personId: 'p-anna-weber', effortDays: 40 }
      ],
      'p-elena-wagner' // Cross-team PL example
    ),
    makeUnscheduled(
      'demo-14',
      'DAT-403',
      'Predictive Capacity & Churn Analytics',
      'Epic',
      'Grow',
      ['Data & AI Engineering'],
      70,
      74,
      ['DAT-401'],
      [{ personId: 'p-markus-neumann', effortDays: 70 }],
      'p-markus-neumann',
      { exclusiveGroup: 'KI-Fokus', requiredSkills: ['GenAI', 'MLOps'] }
    ),
    makeUnscheduled(
      'demo-15',
      'SEC-105',
      'Post-Quantum Cryptography Readiness Study',
      'Initiative',
      'TechDebt',
      ['Security Engineering', 'Cloud & Platform'],
      65,
      63,
      [],
      []
    )
  ];

  return {
    projects,
    layers: DEFAULT_LAYERS.map((l) => ({ ...l })),
    departments: DEMO_DEPARTMENTS.map((d) => ({ ...d })),
    teams: DEMO_TEAMS.map((t) => ({ ...t })),
    people: createDemoPeople(year, month)
  };
}
