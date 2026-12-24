import {
  DEFAULT_LAYERS,
  DependencyConflict,
  LayerConfig,
  PersonCapacity,
  Project,
  ProjectAssignment,
  resolveLayerConfig
} from '../types/portfolio';
import {
  areAssignmentsEqual,
  getEffectiveTeams,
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

export function buildDecisionAction(
  project: Project,
  peopleMap?: Map<string, PersonCapacity>,
  layers: LayerConfig[] = DEFAULT_LAYERS
): string {
  const actions: string[] = [];
  const datesChanged =
    project.startDate !== project.originalStartDate ||
    project.endDate !== project.originalEndDate;
  if (project.status === 'completed') {
    actions.push('Bereits abgeschlossen');
  } else if (project.status === 'paused') {
    actions.push('Pausieren / Zurückstellen');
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

  return actions.length > 0 ? actions.join(' · ') : 'Unverändert fortführen';
}

export function generateDecisionListCsvContent(
  projects: Project[],
  conflictsMap: Map<string, DependencyConflict[]>,
  people: PersonCapacity[] = [],
  layers: LayerConfig[] = DEFAULT_LAYERS
): string {
  const peopleMap = new Map<string, PersonCapacity>();
  people.forEach((p) => peopleMap.set(p.id, p));

  const headers = [
    'Key',
    'Titel',
    'Layer',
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
    'Abhängigkeits-Hinweise'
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
    const effectiveTeams = getEffectiveTeams(p).join(', ');

    return [
      p.key,
      p.title,
      resolveLayerConfig(p.layer, layers).label,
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
      p.originalStatus === 'completed'
        ? 'Abgeschlossen'
        : p.originalStatus === 'active'
        ? 'Aktiv'
        : 'Pausiert',
      p.status === 'completed'
        ? 'Abgeschlossen'
        : p.status === 'active'
        ? 'Aktiv'
        : 'Pausiert',
      formatDateDE(p.originalStartDate),
      formatDateDE(p.originalEndDate),
      formatDateDE(p.startDate),
      formatDateDE(p.endDate),
      p.shiftMonths,
      buildDecisionAction(p, peopleMap, layers),
      conflictText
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
  layers: LayerConfig[] = DEFAULT_LAYERS
): void {
  const csv = generateDecisionListCsvContent(
    projects,
    conflictsMap,
    people,
    layers
  );
  const today = new Date().toISOString().slice(0, 10);
  triggerTextDownload(csv, `portfolio-entscheidungsliste-${today}.csv`);
}
