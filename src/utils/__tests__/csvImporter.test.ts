import { describe, expect, it } from 'vitest';
import {
  autoMapColumns,
  buildProjectsFromCsv,
  cleanStructureTitle,
  convertEffortToDays,
  detectDelimiter,
  extractDistinctStatuses,
  parseCsvRaw,
  parseLocaleNumber,
  parsePersonNames,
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
    expect(built.report.totalRows).toBe(2);
    expect(built.report.importedCount).toBe(1);
    expect(built.report.filteredCount).toBe(1);
    expect(built.report.reasonCounts.issue_type_filtered).toBe(1);
  });

  it('preserves "Nachname, Vorname" as a single person in quoted comma CSV and semicolon CSV', () => {
    expect(parsePersonNames('Müller, Hans')).toEqual({
      names: ['Müller, Hans'],
      lastFirstCount: 1
    });
    expect(parsePersonNames('Lukas Klein, Timo Schulz')).toEqual({
      names: ['Lukas Klein', 'Timo Schulz'],
      lastFirstCount: 0
    });
    expect(parsePersonNames('Müller, Hans; Schmidt, Anna')).toEqual({
      names: ['Müller, Hans', 'Schmidt, Anna'],
      lastFirstCount: 2
    });

    const commaCsv = [
      'Key,Summary,Bearbeiter,Projektleiter,Zielstartdatum,Zielenddatum,Aufwand',
      'P-10,Projekt Alpha,"Müller, Hans","Schmidt, Anna",01.03.2027,30.06.2027,40',
      'P-11,Projekt Beta,"Klein, Lukas",Elena Wagner,2027-04-01 09:00,2027-05-15T17:00:00Z,25'
    ].join('\n');

    const parsed = parseCsvRaw(commaCsv);
    expect(parsed.detectedDelimiter).toBe(',');
    const mapping = autoMapColumns(parsed.headers);
    expect(mapping.startDate).toBe('Zielstartdatum');
    expect(mapping.endDate).toBe('Zielenddatum');

    const built = buildProjectsFromCsv(parsed.rows, mapping, {
      effortUnit: 'days',
      multiTeamStrategy: 'split',
      allowedIssueTypes: null
    });

    expect(built.projects).toHaveLength(2);
    expect(built.people.map((p) => p.name)).toEqual([
      'Elena Wagner',
      'Klein, Lukas',
      'Müller, Hans',
      'Schmidt, Anna'
    ]);
    expect(built.projects[0].assignments).toHaveLength(1);
    expect(built.projects[0].assignments[0].effortDays).toBe(40);
    expect(built.report.lastFirstNamesCount).toBe(3);
  });

  it('parses extended Jira date formats and reports status/date/effort anomalies', () => {
    expect(parseFlexibleDate('05.03.27')).toBe('2027-03-05');
    expect(parseFlexibleDate('05.03.2027, 14:30')).toBe('2027-03-05');
    expect(parseFlexibleDate('15/Jan/2027')).toBe('2027-01-15');
    expect(parseFlexibleDate('15.Mär.27')).toBe('2027-03-15');

    const csv = [
      'Vorgangsschlüssel;Zusammenfassung;Status;Zielstartdatum;Zielenddatum;Aufwand',
      'P-1;Aktiv mit Startdatum ohne Ende;In Bearbeitung;01.04.2027;;50',
      'P-2;Erledigtes Projekt;Fertig;01.01.2027;31.01.2027;30',
      'P-3;Ungültiges Datum & 0 Aufwand;Offen;99.99.2027;15.05.2027;0'
    ].join('\n');

    const parsed = parseCsvRaw(csv);
    const mapping = autoMapColumns(parsed.headers);
    const statuses = extractDistinctStatuses(parsed.rows, mapping.status);
    expect(statuses.find((s) => s.rawStatus === 'Fertig')?.normalized).toBe(
      'completed'
    );

    const built = buildProjectsFromCsv(parsed.rows, mapping, {
      effortUnit: 'days',
      multiTeamStrategy: 'split',
      allowedIssueTypes: null,
      allowedRawStatuses: ['In Bearbeitung', 'Offen']
    });

    expect(built.projects).toHaveLength(2);
    expect(built.projects[0].startDate).toBe('2027-04-01');
    expect(built.projects[0].endDate).toBeNull();
    expect(built.report.filteredCount).toBe(1);
    expect(built.report.reasonCounts.status_filtered).toBe(1);
    expect(built.report.reasonCounts.incomplete_dates).toBe(1);
    expect(built.report.reasonCounts.invalid_date).toBe(1);
    expect(built.report.reasonCounts.zero_effort).toBe(1);
  });
});
