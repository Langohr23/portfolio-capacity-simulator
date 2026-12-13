import { DependencyConflict, Project } from '../types/portfolio';
import { getEffectiveTeams, isProjectModified } from './capacityEngine';
import { formatDateDE } from './dateUtils';

function escapeCsvCell(value: string | number): string {
  const str = String(value ?? '');
  if (str.includes(';') || str.includes('"') || str.includes('\n')) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function buildDecisionAction(project: Project): string {
  if (project.status === 'paused') {
    return 'Pausieren / Zurückstellen';
  }
  if (project.wasUnscheduled && project.startDate && project.endDate) {
    return 'Neu einplanen (Startdatum setzen)';
  }
  if (project.shiftMonths > 0) {
    return `Verschieben (+${project.shiftMonths} Mon.)`;
  }
  if (project.shiftMonths < 0) {
    return `Vorziehen (${project.shiftMonths} Mon.)`;
  }
  if (project.multiTeamMode === 'single' && project.pinnedTeam) {
    return `Team fokussieren (${project.pinnedTeam})`;
  }
  return 'Unverändert fortführen';
}

export function generateDecisionListCsvContent(
  projects: Project[],
  conflictsMap: Map<string, DependencyConflict[]>
): string {
  const headers = [
    'Key',
    'Titel',
    'Layer',
    'Teams',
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
      p.layer,
      effectiveTeams,
      String(p.effortDays).replace('.', ','),
      p.score ?? '',
      p.originalStatus === 'active' ? 'Aktiv' : 'Pausiert',
      p.status === 'active' ? 'Aktiv' : 'Pausiert',
      formatDateDE(p.originalStartDate),
      formatDateDE(p.originalEndDate),
      formatDateDE(p.startDate),
      formatDateDE(p.endDate),
      p.shiftMonths,
      buildDecisionAction(p),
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
  conflictsMap: Map<string, DependencyConflict[]>
): void {
  const csv = generateDecisionListCsvContent(projects, conflictsMap);
  const today = new Date().toISOString().slice(0, 10);
  triggerTextDownload(csv, `portfolio-entscheidungsliste-${today}.csv`);
}
