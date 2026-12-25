import { useCallback, useState } from 'react';
import {
  PersonCapacity,
  PortfolioLayer,
  ResourceTypeFilter,
  TeamCapacity,
  UNASSIGNED_DEPARTMENT_ID,
  getPersonResourceType
} from '../types/portfolio';
import { getEffectivePersonDepartmentId } from '../utils/capacityEngine';

export interface PortfolioFilterState {
  selectedDepartmentId: string;
  selectedTeam: string;
  selectedPersonId: string;
  selectedResourceType: ResourceTypeFilter;
  selectedLayer: PortfolioLayer | 'ALL';
}

export const INITIAL_FILTER_STATE: PortfolioFilterState = {
  selectedDepartmentId: 'ALL',
  selectedTeam: 'ALL',
  selectedPersonId: 'ALL',
  selectedResourceType: 'ALL',
  selectedLayer: 'ALL'
};

export function selectDepartmentFilter(
  state: PortfolioFilterState,
  deptId: string,
  teamCapacities: TeamCapacity[],
  people: PersonCapacity[]
): PortfolioFilterState {
  let nextTeam = state.selectedTeam;
  let nextPersonId = state.selectedPersonId;

  if (deptId !== 'ALL') {
    if (nextTeam !== 'ALL') {
      const team = teamCapacities.find((t) => t.teamName === nextTeam);
      const matches =
        deptId === UNASSIGNED_DEPARTMENT_ID
          ? !team?.departmentId
          : team?.departmentId === deptId;
      if (!matches) nextTeam = 'ALL';
    }
    if (nextPersonId !== 'ALL' && nextPersonId !== 'UNASSIGNED') {
      const person = people.find((p) => p.id === nextPersonId);
      const effDept = person
        ? getEffectivePersonDepartmentId(person, teamCapacities)
        : null;
      const matches =
        deptId === UNASSIGNED_DEPARTMENT_ID
          ? effDept === null
          : effDept === deptId;
      if (!matches) nextPersonId = 'ALL';
    }
  }

  return {
    ...state,
    selectedDepartmentId: deptId,
    selectedTeam: nextTeam,
    selectedPersonId: nextPersonId
  };
}

export function selectTeamFilter(
  state: PortfolioFilterState,
  team: string,
  people: PersonCapacity[],
  teamCapacities: TeamCapacity[] = []
): PortfolioFilterState {
  let nextPersonId = state.selectedPersonId;
  let nextDepartmentId = state.selectedDepartmentId;
  if (team !== 'ALL') {
    if (nextDepartmentId !== 'ALL' && teamCapacities.length > 0) {
      const t = teamCapacities.find((item) => item.teamName === team);
      if (t) {
        const matchesDept =
          nextDepartmentId === UNASSIGNED_DEPARTMENT_ID
            ? !t.departmentId
            : t.departmentId === nextDepartmentId;
        if (!matchesDept) {
          nextDepartmentId = 'ALL';
        }
      }
    }
    if (nextPersonId !== 'ALL' && nextPersonId !== 'UNASSIGNED') {
      const p = people.find((item) => item.id === nextPersonId);
      if (p && p.teamName !== team) {
        nextPersonId = 'ALL';
      }
    }
  }
  return {
    ...state,
    selectedDepartmentId: nextDepartmentId,
    selectedTeam: team,
    selectedPersonId: nextPersonId
  };
}

export function selectPersonFilter(
  state: PortfolioFilterState,
  personId: string,
  people: PersonCapacity[],
  teamCapacities: TeamCapacity[] = []
): PortfolioFilterState {
  let nextTeam = state.selectedTeam;
  let nextDepartmentId = state.selectedDepartmentId;
  let nextResourceType = state.selectedResourceType;

  if (personId === 'UNASSIGNED') {
    if (nextResourceType === 'external') {
      nextResourceType = 'ALL';
    }
  } else if (personId !== 'ALL') {
    const p = people.find((item) => item.id === personId);
    if (p) {
      if (nextTeam !== 'ALL' && p.teamName !== nextTeam) {
        nextTeam = 'ALL';
      }
      if (nextDepartmentId !== 'ALL' && teamCapacities.length > 0) {
        const effDept = getEffectivePersonDepartmentId(p, teamCapacities);
        const matchesDept =
          nextDepartmentId === UNASSIGNED_DEPARTMENT_ID
            ? effDept === null
            : effDept === nextDepartmentId;
        if (!matchesDept) {
          nextDepartmentId = 'ALL';
        }
      }
      if (
        nextResourceType !== 'ALL' &&
        getPersonResourceType(p) !== nextResourceType
      ) {
        nextResourceType = 'ALL';
      }
    }
  }

  return {
    ...state,
    selectedDepartmentId: nextDepartmentId,
    selectedPersonId: personId,
    selectedTeam: nextTeam,
    selectedResourceType: nextResourceType
  };
}

export function selectResourceTypeFilter(
  state: PortfolioFilterState,
  nextType: ResourceTypeFilter,
  people: PersonCapacity[]
): PortfolioFilterState {
  let nextPersonId = state.selectedPersonId;
  if (nextType !== 'ALL' && nextPersonId !== 'ALL' && nextPersonId !== 'UNASSIGNED') {
    const p = people.find((item) => item.id === nextPersonId);
    if (p && getPersonResourceType(p) !== nextType) {
      nextPersonId = 'ALL';
    }
  }
  if (nextType === 'external' && nextPersonId === 'UNASSIGNED') {
    nextPersonId = 'ALL';
  }
  return {
    ...state,
    selectedResourceType: nextType,
    selectedPersonId: nextPersonId
  };
}

export function usePortfolioFilters(
  teamCapacities: TeamCapacity[],
  people: PersonCapacity[]
) {
  const [filters, setFilters] = useState<PortfolioFilterState>(INITIAL_FILTER_STATE);

  const handleSelectDepartment = useCallback(
    (deptId: string) => {
      setFilters((prev) =>
        selectDepartmentFilter(prev, deptId, teamCapacities, people)
      );
    },
    [teamCapacities, people]
  );

  const handleSelectTeam = useCallback(
    (team: string) => {
      setFilters((prev) =>
        selectTeamFilter(prev, team, people, teamCapacities)
      );
    },
    [people, teamCapacities]
  );

  const handleSelectPerson = useCallback(
    (personId: string) => {
      setFilters((prev) =>
        selectPersonFilter(prev, personId, people, teamCapacities)
      );
    },
    [people, teamCapacities]
  );

  const handleSelectResourceType = useCallback(
    (nextType: ResourceTypeFilter) => {
      setFilters((prev) => selectResourceTypeFilter(prev, nextType, people));
    },
    [people]
  );

  const setSelectedLayer = useCallback((layer: PortfolioLayer | 'ALL') => {
    setFilters((prev) => ({ ...prev, selectedLayer: layer }));
  }, []);

  const resetAllFilters = useCallback(() => {
    setFilters(INITIAL_FILTER_STATE);
  }, []);

  const applyFilterState = useCallback(
    (partial: Partial<PortfolioFilterState>) => {
      setFilters((prev) => ({ ...prev, ...partial }));
    },
    []
  );

  return {
    selectedDepartmentId: filters.selectedDepartmentId,
    selectedTeam: filters.selectedTeam,
    selectedPersonId: filters.selectedPersonId,
    selectedResourceType: filters.selectedResourceType,
    selectedLayer: filters.selectedLayer,
    handleSelectDepartment,
    handleSelectTeam,
    handleSelectPerson,
    handleSelectResourceType,
    setSelectedLayer,
    resetAllFilters,
    applyFilterState
  };
}
