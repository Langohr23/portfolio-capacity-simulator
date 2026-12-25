import {
  DEFAULT_LAYERS,
  DependencyConflict,
  GovernanceWarning,
  LayerConfig,
  PersonCapacity,
  PortfolioKpis,
  Project,
  ProjectAssignment,
  ProjectStatus,
  resolveLayerConfig
} from '../types/portfolio';
import {
  areAssignmentsEqual,
  areTeamsEqual,
  getEffectiveTeams,
  isProjectMandatory,
  isProjectModified
} from './capacityEngine';
import { formatDateDE } from './dateUtils';

function escapeCsvCell(value: string | number): string {
  const str = String(value ?? '');
  if (str.includes(';') || str.includes('"') || str.includes('\n')) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function formatAssignmentsList(
  assignments: ProjectAssignment[] | undefined,
  peopleMap: Map<string, PersonCapacity>
): string {
  if (!Array.isArray(assignments) || assignments.length === 0) {
    return 'Nicht zugewiesen';
  }
  const parts = assignments
    .filter((a) => a.effortDays > 0)
    .map((a) => {
      const name = peopleMap.get(a.personId)?.name || a.personId;
      const pt = String(Math.round(a.effortDays * 10) / 10).replace('.', ',');
      return `${name} (${pt} PT)`;
    });
  return parts.length > 0 ? parts.join(', ') : 'Nicht zugewiesen';
}

function formatStatusText(status: ProjectStatus): string {
  if (status === 'completed') return 'Abgeschlossen';
  if (status === 'stopped') return 'Gestoppt';
  if (status === 'paused') return 'Pausiert';
  return 'Aktiv';
}

export function buildDecisionAction(
  project: Project,
  peopleMap?: Map<string, PersonCapacity>,
  layers: LayerConfig[] = DEFAULT_LAYERS
): string {
  const actions: string[] = [];
  const datesChanged =
    project.startDate !== project.originalStartDate ||
    project.endDate !== project.originalEndDate;
  const movedBackToBacklog =
    project.status === 'active' &&
    !project.startDate &&
    Boolean(project.originalStartDate);

  if (project.isWhatIf) {
    actions.push('Neu anlegen (What-If)');
  }

  if (project.status === 'completed') {
    actions.push(
      project.originalStatus === 'completed'
        ? 'Bereits abgeschlossen'
        : 'Als abgeschlossen markieren'
    );
  } else if (project.status === 'stopped') {
    actions.push('Stoppen / Abbrechen');
  } else if (project.status === 'paused') {
    actions.push('Pausieren / Zurückstellen');
  } else if (movedBackToBacklog) {
    actions.push('Ins Backlog zurückstellen');
  } else {
    if (project.wasUnscheduled && project.startDate && project.endDate) {
      actions.push('Neu einplanen (Startdatum setzen)');
    }
    if (project.shiftMonths > 0) {
      actions.push(`Verschieben (+${project.shiftMonths} Mon.)`);
    } else if (project.shiftMonths < 0) {
      actions.push(`Vorziehen (${project.shiftMonths} Mon.)`);
    } else if (
      !project.wasUnscheduled &&
      datesChanged &&
      project.startDate &&
      project.endDate
    ) {
      actions.push(
        `Zeitraum anpassen (${formatDateDE(project.startDate)} – ${formatDateDE(
          project.endDate
        )})`
      );
    }
    if (project.multiTeamMode === 'single' && project.pinnedTeam) {
      actions.push(`Team fokussieren (${project.pinnedTeam})`);
    }
  }

  if (
    project.originalEffortDays !== undefined &&
    Math.abs(project.effortDays - project.originalEffortDays) > 0.05
  ) {
    actions.push(
      `Aufwand: ${project.originalEffortDays} → ${project.effortDays} PT`
    );
  }

  if (
    project.originalTeams !== undefined &&
    !areTeamsEqual(project.teams, project.originalTeams)
  ) {
    actions.push(`Teams: ${project.teams.join(', ')}`);
  }

  if (!areAssignmentsEqual(project.assignments, project.originalAssignments)) {
    const names = (project.assignments || [])
      .filter((a) => a.effortDays > 0)
      .map((a) => peopleMap?.get(a.personId)?.name || a.personId);
    actions.push(
      names.length > 0
        ? `Umbesetzen (${names.join(', ')})`
        : 'Personenzuweisung entfernen'
    );
  }

  const origLead = project.originalProjectLeadId ?? null;
  const currLead = project.projectLeadId ?? null;
  if (currLead !== origLead) {
    if (currLead) {
      const leadName = peopleMap?.get(currLead)?.name || currLead;
      actions.push(`Projektleiter: ${leadName}`);
    } else {
      actions.push('Projektleiter entfernen');
    }
  }

  if (project.layer !== project.originalLayer) {
    actions.push(`Layer: ${resolveLayerConfig(project.layer, layers).label}`);
  }

  if (project.isOverrideDecision) {
    actions.push('CAB-Override');
  }

  return actions.length > 0 ? actions.join(' · ') : 'Unverändert fortführen';
}

export function generateDecisionListCsvContent(
  projects: Project[],
  conflictsMap: Map<string, DependencyConflict[]>,
  people: PersonCapacity[] = [],
  layers: LayerConfig[] = DEFAULT_LAYERS,
  governanceWarningsMap?: Map<string, GovernanceWarning[]>
): string {
  const peopleMap = new Map<string, PersonCapacity>();
  people.forEach((p) => peopleMap.set(p.id, p));

  const headers = [
    'Key',
    'Titel',
    'Layer',
    'Pflicht (Mandatory)',
    'Harte Frist',
    'Teams',
    'Original Personen',
    'Simulierte Personen',
    'Original Projektleiter',
    'Simulierter Projektleiter',
    'Aufwand (PT)',
    'Score',
    'Original Status',
    'Simulierter Status',
    'Original Start',
    'Original Ende',
    'Neuer Start',
    'Neues Ende',
    'Verschiebung (Monate)',
    'Empfohlene Jira-Aktion',
    'CAB-Begründung / Override',
    'Abhängigkeits-Hinweise',
    'Governance-Hinweise'
  ];

  // Sort modified projects first, then by Score descending
  const sorted = [...projects].sort((a, b) => {
    const aMod = isProjectModified(a) ? 1 : 0;
    const bMod = isProjectModified(b) ? 1 : 0;
    if (aMod !== bMod) return bMod - aMod;
    return (b.score ?? 0) - (a.score ?? 0);
  });

  const rows = sorted.map((p) => {
    const conflicts = conflictsMap.get(p.id) || [];
    const conflictText = conflicts.map((c) => c.reason).join(' | ');
    const govWarnings = governanceWarningsMap?.get(p.id) || [];
    const govText = govWarnings.map((w) => w.message).join(' | ');
    const effectiveTeams = getEffectiveTeams(p).join(', ');
    const mandatory = isProjectMandatory(p, layers, 'simulated');
    const deadlineText = p.hardDeadline
      ? `${formatDateDE(p.hardDeadline)}${
          p.deadlineLabel?.trim() ? ` (${p.deadlineLabel.trim()})` : ''
        }`
      : '';
    const cabText = [
      p.isOverrideDecision ? '[OVERRIDE]' : '',
      p.cabDecisionReason?.trim() || ''
    ]
      .filter(Boolean)
      .join(' ');

    return [
      p.key,
      p.title,
      resolveLayerConfig(p.layer, layers).label,
      mandatory ? 'Ja' : 'Nein',
      deadlineText,
      effectiveTeams,
      formatAssignmentsList(p.originalAssignments, peopleMap),
      formatAssignmentsList(p.assignments, peopleMap),
      p.originalProjectLeadId
        ? peopleMap.get(p.originalProjectLeadId)?.name || p.originalProjectLeadId
        : '—',
      p.projectLeadId
        ? peopleMap.get(p.projectLeadId)?.name || p.projectLeadId
        : '—',
      String(p.effortDays).replace('.', ','),
      p.score ?? '',
      formatStatusText(p.originalStatus),
      formatStatusText(p.status),
      formatDateDE(p.originalStartDate),
      formatDateDE(p.originalEndDate),
      formatDateDE(p.startDate),
      formatDateDE(p.endDate),
      p.shiftMonths,
      buildDecisionAction(p, peopleMap, layers),
      cabText,
      conflictText,
      govText
    ]
      .map(escapeCsvCell)
      .join(';');
  });

  return '\uFEFF' + [headers.map(escapeCsvCell).join(';'), ...rows].join('\r\n');
}

export function triggerTextDownload(
  content: string,
  filename: string,
  mimeType = 'text/csv;charset=utf-8;'
): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', filename);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export function exportDecisionListCsv(
  projects: Project[],
  conflictsMap: Map<string, DependencyConflict[]>,
  people: PersonCapacity[] = [],
  layers: LayerConfig[] = DEFAULT_LAYERS,
  governanceWarningsMap?: Map<string, GovernanceWarning[]>,
  scenarioName?: string
): void {
  const csv = generateDecisionListCsvContent(
    projects,
    conflictsMap,
    people,
    layers,
    governanceWarningsMap
  );
  const today = new Date().toISOString().slice(0, 10);
  const slug = scenarioName
    ? scenarioName
        .toLowerCase()
        .replace(/ä/g, 'ae')
        .replace(/ö/g, 'oe')
        .replace(/ü/g, 'ue')
        .replace(/ß/g, 'ss')
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '')
        .slice(0, 24)
    : '';
  const filename = slug
    ? `portfolio-entscheidungsliste-${slug}-${today}.csv`
    : `portfolio-entscheidungsliste-${today}.csv`;
  triggerTextDownload(csv, filename);
}

export function buildCabSummaryMarkdown(params: {
  datasetName: string;
  scenarioName?: string;
  projects: Project[];
  layers: LayerConfig[];
  people: PersonCapacity[];
  kpis?: PortfolioKpis;
  conflictsMap: Map<string, DependencyConflict[]>;
  governanceWarningsMap?: Map<string, GovernanceWarning[]>;
}): string {
  const {
    datasetName,
    scenarioName,
    projects,
    layers,
    people,
    kpis,
    conflictsMap,
    governanceWarningsMap
  } = params;
  const peopleMap = new Map<string, PersonCapacity>();
  people.forEach((p) => peopleMap.set(p.id, p));

  const todayDe = new Date().toLocaleDateString('de-DE');
  const modified = projects
    .filter(isProjectModified)
    .sort((a, b) => (b.score ?? -1) - (a.score ?? -1));

  const lines: string[] = [
    `# CAB-Protokoll — Portfolio-Kapazitätsplanung`,
    ``,
    `- **Stand:** ${todayDe}`,
    `- **Datenbasis:** ${datasetName || 'Portfolio'}`,
    ...(scenarioName ? [`- **Szenario:** ${scenarioName}`] : []),
    `- **Geänderte Vorhaben:** ${modified.length}`
  ];

  if (kpis) {
    lines.push(
      `- **Überlastete Monate:** ${kpis.overloadedMonthsCount} (Original: ${kpis.originalOverloadedMonthsCount}, Peak: ${kpis.maxUtilizationPct}%)`,
      `- **Freie Kapazität ${kpis.quarterLabel}:** ${kpis.freeQuarterCapacityPt} PT (Original: ${kpis.originalFreeQuarterCapacityPt} PT)`,
      `- **Freigesetzt durch Pause/Stop/Backlog:** ${kpis.freedEffortPt} PT (${kpis.pausedProjectsCount} pausiert, ${kpis.stoppedProjectsCount} gestoppt)`
    );
  }

  lines.push(``, `## Beschlossene Änderungen`);

  if (modified.length === 0) {
    lines.push(``, `_Keine Änderungen gegenüber dem Ausgangsstand._`);
  } else {
    lines.push(``);
    modified.forEach((p) => {
      const action = buildDecisionAction(p, peopleMap, layers);
      const overrideTag = p.isOverrideDecision ? ' **[OVERRIDE]**' : '';
      lines.push(`- **${p.key}** — ${p.title}${overrideTag}: ${action}`);
      if (p.cabDecisionReason?.trim()) {
        lines.push(`  - _Begründung:_ ${p.cabDecisionReason.trim()}`);
      }
      const deps = conflictsMap.get(p.id) || [];
      deps.forEach((c) => lines.push(`  - _Abhängigkeitskonflikt:_ ${c.reason}`));
      const govs = governanceWarningsMap?.get(p.id) || [];
      govs.forEach((w) => lines.push(`  - _Governance-Hinweis:_ ${w.message}`));
    });
  }

  const openRisks: string[] = [];
  projects.forEach((p) => {
    if (isProjectModified(p)) return;
    const deps = conflictsMap.get(p.id) || [];
    const govs = governanceWarningsMap?.get(p.id) || [];
    deps.forEach((c) => openRisks.push(`- **${p.key}** (${p.title}): ${c.reason}`));
    govs.forEach((w) => openRisks.push(`- **${p.key}** (${p.title}): ${w.message}`));
  });

  if (openRisks.length > 0) {
    lines.push(``, `## Weitere offene Risiken & Konflikte`, ``, ...openRisks);
  }

  return lines.join('\n');
}
