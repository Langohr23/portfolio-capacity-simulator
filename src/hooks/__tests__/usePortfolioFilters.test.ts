import { describe, expect, it } from 'vitest';
import {
  PersonCapacity,
  TeamCapacity,
  UNASSIGNED_DEPARTMENT_ID
} from '../../types/portfolio';
import {
  INITIAL_FILTER_STATE,
  selectDepartmentFilter,
  selectPersonFilter,
  selectResourceTypeFilter,
  selectTeamFilter
} from '../usePortfolioFilters';

describe('usePortfolioFilters helpers', () => {
  const teams: TeamCapacity[] = [
    {
      teamName: 'Team A',
      departmentId: 'dept-1',
      grossCapacityPerMonth: 20,
      runPct: 40
    },
    {
      teamName: 'Team B',
      departmentId: 'dept-2',
      grossCapacityPerMonth: 20,
      runPct: 40
    },
    {
      teamName: 'Team Unassigned',
      departmentId: null,
      grossCapacityPerMonth: 20,
      runPct: 40
    }
  ];

  const people: PersonCapacity[] = [
    {
      id: 'alice',
      name: 'Alice',
      teamName: 'Team A',
      skills: [],
      grossCapacityPerMonth: 20,
      runPct: 40,
      resourceType: 'internal'
    },
    {
      id: 'bob',
      name: 'Bob',
      teamName: 'Team B',
      skills: [],
      grossCapacityPerMonth: 20,
      runPct: 40,
      resourceType: 'external'
    },
    {
      id: 'charlie',
      name: 'Charlie',
      teamName: 'Team Unassigned',
      skills: [],
      grossCapacityPerMonth: 20,
      runPct: 40,
      resourceType: 'internal'
    }
  ];

  it('clears incompatible team and person when switching department', () => {
    const start = {
      ...INITIAL_FILTER_STATE,
      selectedDepartmentId: 'dept-1',
      selectedTeam: 'Team A',
      selectedPersonId: 'alice'
    };

    const switched = selectDepartmentFilter(start, 'dept-2', teams, people);
    expect(switched.selectedDepartmentId).toBe('dept-2');
    expect(switched.selectedTeam).toBe('ALL');
    expect(switched.selectedPersonId).toBe('ALL');

    const unassigned = selectDepartmentFilter(
      { ...INITIAL_FILTER_STATE, selectedTeam: 'Team Unassigned', selectedPersonId: 'charlie' },
      UNASSIGNED_DEPARTMENT_ID,
      teams,
      people
    );
    expect(unassigned.selectedTeam).toBe('Team Unassigned');
    expect(unassigned.selectedPersonId).toBe('charlie');
  });

  it('clears incompatible person when switching team', () => {
    const start = {
      ...INITIAL_FILTER_STATE,
      selectedTeam: 'Team A',
      selectedPersonId: 'alice'
    };
    const next = selectTeamFilter(start, 'Team B', people);
    expect(next.selectedTeam).toBe('Team B');
    expect(next.selectedPersonId).toBe('ALL');
  });

  it('clears incompatible team when selecting a person from another team', () => {
    const start = {
      ...INITIAL_FILTER_STATE,
      selectedTeam: 'Team A'
    };
    const next = selectPersonFilter(start, 'bob', people);
    expect(next.selectedPersonId).toBe('bob');
    expect(next.selectedTeam).toBe('ALL');
  });

  it('clears incompatible person or UNASSIGNED when switching resource type', () => {
    const internalSelected = {
      ...INITIAL_FILTER_STATE,
      selectedPersonId: 'alice'
    };
    expect(
      selectResourceTypeFilter(internalSelected, 'external', people).selectedPersonId
    ).toBe('ALL');

    const unassignedSelected = {
      ...INITIAL_FILTER_STATE,
      selectedPersonId: 'UNASSIGNED'
    };
    expect(
      selectResourceTypeFilter(unassignedSelected, 'external', people).selectedPersonId
    ).toBe('ALL');
  });

  it('clears incompatible department and resource type when selecting team or person', () => {
    const teamStart = {
      ...INITIAL_FILTER_STATE,
      selectedDepartmentId: 'dept-1',
      selectedTeam: 'Team A'
    };
    const switchedTeam = selectTeamFilter(teamStart, 'Team B', people, teams);
    expect(switchedTeam.selectedDepartmentId).toBe('ALL');
    expect(switchedTeam.selectedTeam).toBe('Team B');

    const personStart = {
      ...INITIAL_FILTER_STATE,
      selectedDepartmentId: 'dept-1',
      selectedTeam: 'Team A',
      selectedResourceType: 'internal' as const
    };
    const switchedPerson = selectPersonFilter(personStart, 'bob', people, teams);
    expect(switchedPerson.selectedPersonId).toBe('bob');
    expect(switchedPerson.selectedTeam).toBe('ALL');
    expect(switchedPerson.selectedDepartmentId).toBe('ALL');
    expect(switchedPerson.selectedResourceType).toBe('ALL');
  });
});
