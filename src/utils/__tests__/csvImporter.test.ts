import { describe, expect, it } from 'vitest';
import {
  autoMapColumns,
  buildProjectsFromCsv,
  cleanStructureTitle,
  convertEffortToDays,
  detectDelimiter,
  parseCsvRaw,
  parseLocaleNumber,
  parsePriorityScore
} from '../csvImporter';
import { parseFlexibleDate } from '../dateUtils';

describe('csvImporter & date parsing', () => {
  it('detects semicolon and comma delimiters', () => {
    expect(detectDelimiter('Key;Title;Team\nPRJ-1;Alpha;Core')).toBe(';');
    expect(detectDelimiter('Key,Title,Team\nPRJ-1,Alpha,Core')).toBe(',');
  });

  it('parses German and English locale numbers and converts effort units', () => {
    expect(parseLocaleNumber('1.200,5')).toBe(1200.5);
    expect(parseLocaleNumber('1,200.5')).toBe(1200.5);
    expect(parseLocaleNumber('45,5')).toBe(45.5);
    expect(convertEffortToDays(80, 'hours')).toBe(10);
    expect(convertEffortToDays(28800 * 3, 'seconds')).toBe(3);
  });

  it('parses German and ISO dates and rejects invalid calendar dates', () => {
    expect(parseFlexibleDate('05.03.2027')).toBe('2027-03-05');
    expect(parseFlexibleDate('2027-03-05T10:30:00Z')).toBe('2027-03-05');
    expect(parseFlexibleDate('31.02.2027')).toBeNull();
    expect(parseFlexibleDate('-')).toBeNull();
  });

  it('maps Jira priority strings and numeric scores', () => {
    expect(parsePriorityScore('Highest')).toBe(95);
    expect(parsePriorityScore('Hoch')).toBe(80);
    expect(parsePriorityScore('Medium')).toBe(55);
    expect(parsePriorityScore('Niedrig')).toBe(30);
    expect(parsePriorityScore('Lowest')).toBe(15);
    expect(parsePriorityScore('P1')).toBe(95);
    expect(parsePriorityScore('77')).toBe(77);
  });

  it('cleans Jira Structure prefixes and fuzzy-maps columns', () => {
    expect(cleanStructureTitle('  ├─ Subprojekt   Alpha')).toBe('Subprojekt Alpha');

    const mapping = autoMapColumns([
      'Vorgangsschlüssel',
      'Zusammenfassung',
      'Vorgangstyp',
      'Portfolio-Layer',
      'Team',
      'Startdatum',
      'Enddatum',
      'Aufwand',
      'Priorität',
      'Abhängigkeiten'
    ]);

    expect(mapping.key).toBe('Vorgangsschlüssel');
    expect(mapping.title).toBe('Zusammenfassung');
    expect(mapping.issueType).toBe('Vorgangstyp');
    expect(mapping.layer).toBe('Portfolio-Layer');
    expect(mapping.team).toBe('Team');
    expect(mapping.startDate).toBe('Startdatum');
    expect(mapping.endDate).toBe('Enddatum');
    expect(mapping.effort).toBe('Aufwand');
    expect(mapping.score).toBe('Priorität');
    expect(mapping.dependencies).toBe('Abhängigkeiten');
  });

  it('filters issue types and converts hours into PT when building projects', () => {
    const csv = [
      'Key;Summary;Issue Type;Layer;Team;Start;Ende;Effort;Priority',
      'P-1;Init Alpha;Initiative;Mandatory/Compliance;Security;01.01.2027;31.01.2027;160;Highest',
      'P-1-1;  ├─ Subtask;Sub-task;Mandatory/Compliance;Security;01.01.2027;15.01.2027;40;High'
    ].join('\n');

    const parsed = parseCsvRaw(csv);
    const mapping = autoMapColumns(parsed.headers);
    const built = buildProjectsFromCsv(parsed.rows, mapping, {
      effortUnit: 'hours',
      multiTeamStrategy: 'split',
      allowedIssueTypes: ['Initiative']
    });

    expect(built.projects).toHaveLength(1);
    expect(built.projects[0].key).toBe('P-1');
    expect(built.projects[0].effortDays).toBe(20);
    expect(built.projects[0].score).toBe(95);
    expect(built.projects[0].startDate).toBe('2027-01-01');
  });
});
