import { PersonCapacity, TeamCapacity } from '../../types/portfolio';

export type ConfigTab =
  | 'departments'
  | 'teams'
  | 'people'
  | 'vacations'
  | 'layers';

export interface TeamDraftItem extends TeamCapacity {
  keyId: string;
  originalTeamName: string | null;
}

export interface PersonAssignedProjectInfo {
  projectId: string;
  key: string;
  title: string;
  effortDays?: number;
  isAssignee: boolean;
  isProjectLead: boolean;
  isWhatIf?: boolean;
  scenarioNames?: string[];
}

export const DEPT_COLORS = [
  '#7c3aed',
  '#2563eb',
  '#0d9488',
  '#d97706',
  '#e11d48',
  '#4f46e5',
  '#0891b2',
  '#475569'
];

export function makeUniquePersonId(
  name: string,
  existing: PersonCapacity[]
): string {
  const base = name
    .toLowerCase()
    .replace(/ä/g, 'ae')
    .replace(/ö/g, 'oe')
    .replace(/ü/g, 'ue')
    .replace(/ß/g, 'ss')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 24);
  const prefix = base ? `person-${base}` : 'person';
  const used = new Set(existing.map((p) => p.id));
  if (!used.has(prefix)) return prefix;
  let idx = 2;
  while (used.has(`${prefix}-${idx}`)) {
    idx += 1;
  }
  return `${prefix}-${idx}`;
}
