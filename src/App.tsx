import React, { useEffect, useMemo, useState } from 'react';
import { AlertCircle, CheckCircle2, X } from 'lucide-react';
import { CabDecisionModal } from './components/CabDecisionModal';
import { CapacityChart } from './components/CapacityChart';
import { CapacityConfigView, ConfigTab } from './components/CapacityConfigView';
import { ChangesChecklistView } from './components/ChangesChecklistView';
import { CsvImportModal } from './components/CsvImportModal';
import { DataManagementView } from './components/DataManagementView';
import { DepartmentWorkloadOverview } from './components/DepartmentWorkloadOverview';
import { EmptyStateLanding } from './components/EmptyStateLanding';
import { KpiCards } from './components/KpiCards';
import { PersonWorkloadOverview } from './components/PersonWorkloadOverview';
import { PresentationView } from './components/PresentationView';
import { ProjectAssignmentModal } from './components/ProjectAssignmentModal';
import {
  ProjectDetailsModal,
  ProjectDetailsPatch
} from './components/ProjectDetailsModal';
import { ProjectTable } from './components/ProjectTable';
import { TopControlBar } from './components/TopControlBar';
import { UnscheduledBacklog } from './components/UnscheduledBacklog';
import { createDemoPortfolio } from './data/demoPortfolio';
import {
  AppView,
  DEFAULT_DEPARTMENTS,
  DEFAULT_LAYERS,
  Department,
  LayerConfig,
  PersonCapacity,
  PortfolioLayer,
  Project,
  ProjectAssignment,
  ProjectStatus,
  ResourceTypeFilter,
  ScenarioView,
  TeamCapacity,
  UNASSIGNED_DEPARTMENT_ID,
  getPersonResourceType
} from './types/portfolio';
import {
  calculateDepartmentLoadSummaries,
  calculateLayerMix,
  calculateMonthlySeries,
  calculatePersonLoadSummaries,
  computeKpis,
  detectDependencyConflicts,
  detectGovernanceWarnings,
  getEffectivePersonDepartmentId,
  getEffectiveTeams,
  getProjectAssignmentsForMode,
  getProjectEffortForFilter,
  getProjectLayerForMode,
  getProjectLeadIdForMode,
  getUnassignedProjectEffort,
  isProjectMandatory,
  isProjectModified
} from './utils/capacityEngine';
import { exportDecisionListCsv } from './utils/csvExporter';
import {
  CapacityImportMode,
  exportCapacitiesJson,
  mergeImportedCapacities
} from './utils/capacityIO';
import { exportScenarioJson, readScenarioFile } from './utils/scenarioIO';
import {
  addMonthsISO,
  computeExactMonthShift,
  formatDateDE,
  generateMonthHorizon,
  getCurrentMonthStart,
  parseIsoParts
} from './utils/dateUtils';
import {
  clearPersistedState,
  loadPersistedState,
  savePersistedState
} from './utils/storage';

export function App() {
  const initialPersisted = useMemo(() => loadPersistedState(), []);

  const [projects, setProjects] = useState<Project[]>(
    () => initialPersisted?.projects ?? []
  );
  const [layers, setLayers] = useState<LayerConfig[]>(
    () => initialPersisted?.layers ?? DEFAULT_LAYERS.map((l) => ({ ...l }))
  );
  const [departments, setDepartments] = useState<Department[]>(
    () => initialPersisted?.departments ?? DEFAULT_DEPARTMENTS
  );
  const [teamCapacities, setTeamCapacities] = useState<TeamCapacity[]>(
    () => initialPersisted?.teamCapacities ?? []
  );
  const [people, setPeople] = useState<PersonCapacity[]>(
    () => initialPersisted?.people ?? []
  );
  const [datasetName, setDatasetName] = useState<string>(
    () => initialPersisted?.datasetName ?? ''
  );
  const [isDemo, setIsDemo] = useState<boolean>(
    () => initialPersisted?.isDemo ?? false
  );
  const [horizonMonths, setHorizonMonths] = useState<12 | 15 | 18>(
    () => initialPersisted?.horizonMonths ?? 15
  );
  const [jiraBaseUrl, setJiraBaseUrl] = useState<string>(
    () => initialPersisted?.jiraBaseUrl ?? ''
  );
  const [appliedChangeIds, setAppliedChangeIds] = useState<string[]>(
    () => initialPersisted?.appliedChangeIds ?? []
  );

  const [selectedDepartmentId, setSelectedDepartmentId] =
    useState<string>('ALL');
  const [selectedTeam, setSelectedTeam] = useState<string>('ALL');
  const [selectedPersonId, setSelectedPersonId] = useState<string>('ALL');
  const [selectedResourceType, setSelectedResourceType] =
    useState<ResourceTypeFilter>('ALL');
  const [selectedLayer, setSelectedLayer] = useState<PortfolioLayer | 'ALL'>(
    'ALL'
  );
  const [scenarioView, setScenarioView] = useState<ScenarioView>('simulated');

  const [csvModalOpen, setCsvModalOpen] = useState(false);
  const [pendingCsvFile, setPendingCsvFile] = useState<File | null>(null);
  const [activeView, setActiveView] = useState<AppView>('projects');
  const [isPresentationFocus, setIsPresentationFocus] = useState(false);
  const [capacityConfigTab, setCapacityConfigTab] =
    useState<ConfigTab>('people');
  const [assigningProjectId, setAssigningProjectId] = useState<string | null>(
    null
  );
  const [detailsProjectId, setDetailsProjectId] = useState<string | null>(null);
  const [pendingCabGuard, setPendingCabGuard] = useState<{
    projectId: string;
    actionSummary: string;
    warningText: string | null;
    requireReason: boolean;
    onApply: (reason: string) => void;
  } | null>(null);
  const [notification, setNotification] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);

  useEffect(() => {
    if (!notification || notification.type !== 'success') return;
    const timer = window.setTimeout(() => {
      setNotification(null);
    }, 5000);
    return () => window.clearTimeout(timer);
  }, [notification]);

  // Persist to LocalStorage whenever portfolio state changes
  useEffect(() => {
    if (projects.length > 0) {
      savePersistedState({
        version: 5,
        datasetName,
        isDemo,
        horizonMonths,
        projects,
        layers,
        departments,
        teamCapacities,
        people,
        jiraBaseUrl,
        appliedChangeIds
      });
    }
  }, [
    projects,
    layers,
    departments,
    teamCapacities,
    people,
    datasetName,
    isDemo,
    horizonMonths,
    jiraBaseUrl,
    appliedChangeIds
  ]);

  const unmarkApplied = (projectId: string) => {
    setAppliedChangeIds((prev) =>
      prev.includes(projectId) ? prev.filter((id) => id !== projectId) : prev
    );
  };

  const handleToggleApplied = (projectId: string) => {
    setAppliedChangeIds((prev) =>
      prev.includes(projectId)
        ? prev.filter((id) => id !== projectId)
        : [...prev, projectId]
    );
  };

  const handleMarkAllApplied = (projectIds: string[]) => {
    setAppliedChangeIds((prev) => {
      const set = new Set(prev);
      projectIds.forEach((id) => set.add(id));
      return Array.from(set);
    });
  };

  const handleClearApplied = () => {
    setAppliedChangeIds([]);
  };

  // Horizon starting from current month
  const months = useMemo(() => {
    const { year, month } = getCurrentMonthStart();
    return generateMonthHorizon(year, month, horizonMonths);
  }, [horizonMonths]);

  const handleLoadDemo = () => {
    const demo = createDemoPortfolio();
    setProjects(demo.projects);
    setLayers(demo.layers);
    setDepartments(demo.departments);
    setTeamCapacities(demo.teams);
    setPeople(demo.people);
    setDatasetName('Beispiel-Portfolio (15 IT- & Security-Projekte)');
    setIsDemo(true);
    setSelectedDepartmentId('ALL');
    setSelectedTeam('ALL');
    setSelectedPersonId('ALL');
    setSelectedResourceType('ALL');
    setSelectedLayer('ALL');
    setScenarioView('simulated');
    setAppliedChangeIds([]);
  };

  const handleLandingFileSelected = (file: File) => {
    setPendingCsvFile(file);
    setCsvModalOpen(true);
  };

  const handleOpenCsvModal = () => {
    setPendingCsvFile(null);
    setCsvModalOpen(true);
  };

  const handleClearLocalData = () => {
    clearPersistedState();
    setProjects([]);
    setLayers(DEFAULT_LAYERS.map((l) => ({ ...l })));
    setDepartments(DEFAULT_DEPARTMENTS);
    setTeamCapacities([]);
    setPeople([]);
    setDatasetName('');
    setIsDemo(false);
    setAppliedChangeIds([]);
    setSelectedDepartmentId('ALL');
    setSelectedTeam('ALL');
    setSelectedPersonId('ALL');
    setSelectedResourceType('ALL');
    setSelectedLayer('ALL');
    setScenarioView('simulated');
    setActiveView('projects');
    setAssigningProjectId(null);
    setNotification({
      type: 'success',
      message: 'Alle lokalen Browser-Daten wurden entfernt.'
    });
  };

  const handleCsvImportComplete = (res: {
    projects: Project[];
    layers: LayerConfig[];
    departments: Department[];
    teams: TeamCapacity[];
    people: PersonCapacity[];
    fileName: string;
  }) => {
    setProjects(res.projects);
    setLayers(res.layers);
    setDepartments(res.departments);
    setTeamCapacities(res.teams);
    setPeople(res.people);
    setDatasetName(res.fileName);
    setIsDemo(false);
    setSelectedDepartmentId('ALL');
    setSelectedTeam('ALL');
    setSelectedPersonId('ALL');
    setSelectedResourceType('ALL');
    setSelectedLayer('ALL');
    setScenarioView('simulated');
    setAppliedChangeIds([]);
    setCsvModalOpen(false);
    setPendingCsvFile(null);
  };

  const handleSelectDepartment = (deptId: string) => {
    setSelectedDepartmentId(deptId);
    if (deptId !== 'ALL') {
      if (selectedTeam !== 'ALL') {
        const team = teamCapacities.find((t) => t.teamName === selectedTeam);
        const matches =
          deptId === UNASSIGNED_DEPARTMENT_ID
            ? !team?.departmentId
            : team?.departmentId === deptId;
        if (!matches) setSelectedTeam('ALL');
      }
      if (selectedPersonId !== 'ALL' && selectedPersonId !== 'UNASSIGNED') {
        const person = people.find((p) => p.id === selectedPersonId);
        const effDept = person
          ? getEffectivePersonDepartmentId(person, teamCapacities)
          : null;
        const matches =
          deptId === UNASSIGNED_DEPARTMENT_ID
            ? effDept === null
            : effDept === deptId;
        if (!matches) setSelectedPersonId('ALL');
      }
    }
  };

  const handleSelectTeam = (team: string) => {
    setSelectedTeam(team);
    if (
      team !== 'ALL' &&
      selectedPersonId !== 'ALL' &&
      selectedPersonId !== 'UNASSIGNED'
    ) {
      const p = people.find((item) => item.id === selectedPersonId);
      if (p && p.teamName !== team) {
        setSelectedPersonId('ALL');
      }
    }
  };

  const handleSelectPerson = (personId: string) => {
    setSelectedPersonId(personId);
    if (personId !== 'ALL' && personId !== 'UNASSIGNED' && selectedTeam !== 'ALL') {
      const p = people.find((item) => item.id === personId);
      if (p && p.teamName !== selectedTeam) {
        setSelectedTeam('ALL');
      }
    }
  };

  const handleSelectResourceType = (nextType: ResourceTypeFilter) => {
    setSelectedResourceType(nextType);
    if (
      nextType !== 'ALL' &&
      selectedPersonId !== 'ALL' &&
      selectedPersonId !== 'UNASSIGNED'
    ) {
      const p = people.find((item) => item.id === selectedPersonId);
      if (p && getPersonResourceType(p) !== nextType) {
        setSelectedPersonId('ALL');
      }
    }
    if (nextType === 'external' && selectedPersonId === 'UNASSIGNED') {
      setSelectedPersonId('ALL');
    }
  };

  const runWithCabGuard = (
    project: Project,
    actionSummary: string,
    nextEndDate: string | null,
    isRestrictiveAction: boolean,
    applyUpdate: (overrideReason?: string) => void
  ) => {
    const mandatory = isProjectMandatory(project, layers, 'simulated');
    const newlyExceedsDeadline =
      Boolean(project.hardDeadline) &&
      Boolean(nextEndDate) &&
      nextEndDate! > project.hardDeadline! &&
      !(project.endDate && project.endDate > project.hardDeadline!);

    const alreadyOverriddenWithReason =
      Boolean(project.isOverrideDecision) &&
      Boolean(project.cabDecisionReason?.trim());

    const needsOverridePrompt =
      newlyExceedsDeadline ||
      (mandatory && isRestrictiveAction && !alreadyOverriddenWithReason);

    if (!needsOverridePrompt) {
      applyUpdate();
      return;
    }

    const warnings: string[] = [];
    if (mandatory && isRestrictiveAction) {
      warnings.push(
        'Dieses Vorhaben ist als Pflichtprojekt (Mandatory) geschützt.'
      );
    }
    if (newlyExceedsDeadline && project.hardDeadline) {
      warnings.push(
        `Das neue Enddatum (${formatDateDE(
          nextEndDate
        )}) überschreitet die harte Frist${
          project.deadlineLabel ? ` „${project.deadlineLabel}“` : ''
        } (${formatDateDE(project.hardDeadline)}).`
      );
    }

    setPendingCabGuard({
      projectId: project.id,
      actionSummary,
      warningText: warnings.join(' '),
      requireReason: true,
      onApply: (reason: string) => applyUpdate(reason)
    });
  };

  const applyCabReasonPatch = (
    _p: Project,
    overrideReason?: string
  ): Partial<Project> => {
    if (overrideReason === undefined) return {};
    return {
      cabDecisionReason: overrideReason,
      isOverrideDecision: true
    };
  };

  const handleOpenCabNote = (project: Project) => {
    setPendingCabGuard({
      projectId: project.id,
      actionSummary: 'CAB-Begründung / Notiz pflegen',
      warningText: project.isOverrideDecision
        ? 'Für dieses Vorhaben ist ein CAB-Override markiert.'
        : null,
      requireReason: false,
      onApply: (reason: string) => {
        setProjects((prev) =>
          prev.map((p) =>
            p.id === project.id ? { ...p, cabDecisionReason: reason } : p
          )
        );
        unmarkApplied(project.id);
      }
    });
  };

  const handleChangeStatus = (projectId: string, nextStatus: ProjectStatus) => {
    const project = projects.find((p) => p.id === projectId);
    if (!project || project.status === nextStatus) return;
    const isRestrictive = nextStatus === 'paused' || nextStatus === 'stopped';
    const label =
      nextStatus === 'paused'
        ? 'Pausieren'
        : nextStatus === 'stopped'
        ? 'Stoppen / Abbrechen'
        : nextStatus === 'completed'
        ? 'Als abgeschlossen markieren'
        : 'Reaktivieren';

    runWithCabGuard(
      project,
      `Status ändern auf „${label}“`,
      nextStatus === 'active' ? project.endDate : null,
      isRestrictive,
      (overrideReason) => {
        setProjects((prev) =>
          prev.map((p) =>
            p.id === projectId
              ? {
                  ...p,
                  status: nextStatus,
                  ...applyCabReasonPatch(p, overrideReason)
                }
              : p
          )
        );
        unmarkApplied(projectId);
      }
    );
  };

  const handleToggleStatus = (projectId: string) => {
    const project = projects.find((p) => p.id === projectId);
    if (!project || project.status === 'completed') return;
    const nextStatus: ProjectStatus =
      project.status === 'active' ? 'paused' : 'active';
    handleChangeStatus(projectId, nextStatus);
  };

  const handleMoveToBacklog = (projectId: string) => {
    const project = projects.find((p) => p.id === projectId);
    if (!project || project.status === 'completed') return;
    runWithCabGuard(
      project,
      'Projekt zurück ins Backlog stellen (Termin entfernen)',
      null,
      true,
      (overrideReason) => {
        setProjects((prev) =>
          prev.map((p) =>
            p.id === projectId
              ? {
                  ...p,
                  startDate: null,
                  endDate: null,
                  shiftMonths: 0,
                  status: 'active',
                  ...applyCabReasonPatch(p, overrideReason)
                }
              : p
          )
        );
        unmarkApplied(projectId);
      }
    );
  };

  const handlePauseExclusivePeers = (project: Project) => {
    const groupKey = project.exclusiveGroup?.trim().toLowerCase();
    if (!groupKey) return;
    const peers = projects.filter(
      (p) =>
        p.id !== project.id &&
        p.status === 'active' &&
        p.exclusiveGroup?.trim().toLowerCase() === groupKey
    );
    if (peers.length === 0) return;
    const mandatoryPeer = peers.find((p) =>
      isProjectMandatory(p, layers, 'simulated')
    );
    if (mandatoryPeer) {
      setPendingCabGuard({
        projectId: mandatoryPeer.id,
        actionSummary: `Andere Option pausieren (Entweder-oder-Gruppe „${project.exclusiveGroup}“, zugunsten von ${project.key})`,
        warningText: `${mandatoryPeer.key} ist als Pflichtprojekt (Mandatory) geschützt.`,
        requireReason: true,
        onApply: (reason: string) => {
          const peerIds = new Set(peers.map((p) => p.id));
          setProjects((prev) =>
            prev.map((p) =>
              peerIds.has(p.id)
                ? {
                    ...p,
                    status: 'paused',
                    cabDecisionReason: reason,
                    isOverrideDecision:
                      p.id === mandatoryPeer.id ? true : p.isOverrideDecision
                  }
                : p
            )
          );
          peers.forEach((p) => unmarkApplied(p.id));
        }
      });
      return;
    }
    const peerIds = new Set(peers.map((p) => p.id));
    setProjects((prev) =>
      prev.map((p) => (peerIds.has(p.id) ? { ...p, status: 'paused' } : p))
    );
    peers.forEach((p) => unmarkApplied(p.id));
    setNotification({
      type: 'success',
      message: `${peers.map((p) => p.key).join(', ')} pausiert (Entweder-oder-Gruppe „${
        project.exclusiveGroup
      }“).`
    });
  };

  const handleShiftMonths = (projectId: string, delta: number) => {
    const project = projects.find((p) => p.id === projectId);
    if (
      !project ||
      project.status === 'completed' ||
      !project.startDate ||
      !project.endDate
    ) {
      return;
    }

    const isPureShift =
      !project.wasUnscheduled &&
      project.originalStartDate &&
      project.originalEndDate &&
      project.startDate ===
        addMonthsISO(project.originalStartDate, project.shiftMonths) &&
      project.endDate ===
        addMonthsISO(project.originalEndDate, project.shiftMonths);

    const nextStart =
      isPureShift && project.originalStartDate
        ? addMonthsISO(project.originalStartDate, project.shiftMonths + delta)
        : addMonthsISO(project.startDate, delta);
    const nextEnd =
      isPureShift && project.originalEndDate
        ? addMonthsISO(project.originalEndDate, project.shiftMonths + delta)
        : addMonthsISO(project.endDate, delta);
    const nextShift =
      isPureShift && project.originalStartDate && project.originalEndDate
        ? project.shiftMonths + delta
        : !project.wasUnscheduled
        ? computeExactMonthShift(
            project.originalStartDate,
            project.originalEndDate,
            nextStart,
            nextEnd
          ) ?? 0
        : 0;

    runWithCabGuard(
      project,
      `Projekt um ${delta > 0 ? `+${delta}` : delta} Monat(e) verschieben (${formatDateDE(
        nextStart
      )} – ${formatDateDE(nextEnd)})`,
      nextEnd,
      delta > 0,
      (overrideReason) => {
        setProjects((prev) =>
          prev.map((p) =>
            p.id === projectId
              ? {
                  ...p,
                  startDate: nextStart,
                  endDate: nextEnd,
                  shiftMonths: nextShift,
                  ...applyCabReasonPatch(p, overrideReason)
                }
              : p
          )
        );
        unmarkApplied(projectId);
      }
    );
  };

  const handleUpdateProjectDates = (
    projectId: string,
    startIso: string,
    endIso: string
  ) => {
    if (!parseIsoParts(startIso) || !parseIsoParts(endIso) || endIso < startIso) {
      return;
    }
    const project = projects.find((p) => p.id === projectId);
    if (!project || project.status === 'completed') return;
    const isDelayed = Boolean(project.endDate && endIso > project.endDate);
    runWithCabGuard(
      project,
      `Zeitraum ändern auf ${formatDateDE(startIso)} – ${formatDateDE(endIso)}`,
      endIso,
      isDelayed,
      (overrideReason) => {
        setProjects((prev) =>
          prev.map((p) => {
            if (p.id !== projectId || p.status === 'completed') return p;
            const exactShift = !p.wasUnscheduled
              ? computeExactMonthShift(
                  p.originalStartDate,
                  p.originalEndDate,
                  startIso,
                  endIso
                )
              : 0;
            return {
              ...p,
              startDate: startIso,
              endDate: endIso,
              shiftMonths: exactShift ?? 0,
              ...applyCabReasonPatch(p, overrideReason)
            };
          })
        );
        unmarkApplied(projectId);
      }
    );
  };

  const handleScheduleFromBacklog = (
    projectId: string,
    startIso: string,
    endIso: string
  ) => {
    setProjects((prev) =>
      prev.map((p) =>
        p.id === projectId
          ? {
              ...p,
              startDate: startIso,
              endDate: endIso,
              status: 'active',
              shiftMonths: 0
            }
          : p
      )
    );
    unmarkApplied(projectId);
  };

  const handleRevertProject = (projectId: string) => {
    setProjects((prev) =>
      prev.map((p) =>
        p.id === projectId
          ? {
              ...p,
              startDate: p.originalStartDate,
              endDate: p.originalEndDate,
              status: p.originalStatus,
              layer: p.originalLayer,
              teams: p.originalTeams ? [...p.originalTeams] : p.teams,
              effortDays:
                p.originalEffortDays !== undefined
                  ? p.originalEffortDays
                  : p.effortDays,
              shiftMonths: 0,
              multiTeamMode: 'split',
              pinnedTeam: undefined,
              assignments: (p.originalAssignments || []).map((a) => ({ ...a })),
              projectLeadId: p.originalProjectLeadId ?? null,
              cabDecisionReason: '',
              isOverrideDecision: false
            }
          : p
      )
    );
    unmarkApplied(projectId);
  };

  const handleSetMultiTeamPin = (
    projectId: string,
    pinnedTeam: string | null
  ) => {
    setProjects((prev) =>
      prev.map((p) =>
        p.id === projectId
          ? {
              ...p,
              multiTeamMode: pinnedTeam ? 'single' : 'split',
              pinnedTeam: pinnedTeam || undefined
            }
          : p
      )
    );
    unmarkApplied(projectId);
  };

  const handleResetSimulation = () => {
    setProjects((prev) =>
      prev.map((p) => ({
        ...p,
        startDate: p.originalStartDate,
        endDate: p.originalEndDate,
        status: p.originalStatus,
        layer: p.originalLayer,
        teams: p.originalTeams ? [...p.originalTeams] : p.teams,
        effortDays:
          p.originalEffortDays !== undefined
            ? p.originalEffortDays
            : p.effortDays,
        shiftMonths: 0,
        multiTeamMode: 'split',
        pinnedTeam: undefined,
        assignments: (p.originalAssignments || []).map((a) => ({ ...a })),
        projectLeadId: p.originalProjectLeadId ?? null,
        cabDecisionReason: '',
        isOverrideDecision: false
      }))
    );
    setAppliedChangeIds([]);
    setScenarioView('simulated');
  };

  const handleSaveProjectAssignments = (
    projectId: string,
    assignments: ProjectAssignment[],
    updatedEffortDays?: number,
    updatedTeams?: string[],
    updatedProjectLeadId?: string | null
  ) => {
    setProjects((prev) =>
      prev.map((p) => {
        if (p.id !== projectId) return p;
        const nextTeams =
          updatedTeams && updatedTeams.length > 0 ? updatedTeams : p.teams;
        const keepPin =
          p.pinnedTeam && nextTeams.includes(p.pinnedTeam)
            ? p.pinnedTeam
            : undefined;
        return {
          ...p,
          teams: nextTeams,
          multiTeamMode: keepPin ? p.multiTeamMode : 'split',
          pinnedTeam: keepPin,
          assignments: assignments.map((a) => ({ ...a })),
          projectLeadId:
            updatedProjectLeadId !== undefined
              ? updatedProjectLeadId
              : p.projectLeadId ?? null,
          effortDays:
            updatedEffortDays !== undefined ? updatedEffortDays : p.effortDays
        };
      })
    );
    unmarkApplied(projectId);
  };

  const handleChangeProjectLayer = (
    projectId: string,
    nextLayer: PortfolioLayer
  ) => {
    setProjects((prev) =>
      prev.map((p) =>
        p.id === projectId && p.layer !== nextLayer
          ? { ...p, layer: nextLayer }
          : p
      )
    );
    unmarkApplied(projectId);
  };

  const handleSaveProjectDetails = (
    projectId: string,
    patch: ProjectDetailsPatch
  ) => {
    setProjects((prev) =>
      prev.map((p) =>
        p.id === projectId
          ? {
              ...p,
              layer: patch.layer,
              isMandatoryOverride: patch.isMandatoryOverride,
              hardDeadline: patch.hardDeadline,
              deadlineLabel: patch.deadlineLabel,
              exclusiveGroup: patch.exclusiveGroup,
              cabDecisionReason: patch.cabDecisionReason
            }
          : p
      )
    );
    unmarkApplied(projectId);
  };

  const handleQuickAddPerson = (newPerson: PersonCapacity) => {
    setPeople((prev) => [...prev, newPerson]);
    setTeamCapacities((prev) => {
      if (
        prev.some(
          (t) => t.teamName.toLowerCase() === newPerson.teamName.toLowerCase()
        )
      ) {
        return prev;
      }
      return [
        ...prev,
        {
          teamName: newPerson.teamName,
          departmentId: null,
          grossCapacityPerMonth: newPerson.grossCapacityPerMonth,
          runPct: newPerson.runPct
        }
      ];
    });
  };

  const handleSaveCapacities = (
    updatedDepartments: Department[],
    updatedTeams: TeamCapacity[],
    updatedPeople: PersonCapacity[],
    teamRenames: Record<string, string>,
    updatedLayers: LayerConfig[]
  ) => {
    setLayers(updatedLayers);
    setDepartments(updatedDepartments);
    setTeamCapacities(updatedTeams);
    setPeople(updatedPeople);

    const validLayerIds = new Set(updatedLayers.map((l) => l.id));
    const fallbackLayerId = updatedLayers[0]?.id || 'Grow';

    if (selectedLayer !== 'ALL' && !validLayerIds.has(selectedLayer)) {
      setSelectedLayer('ALL');
    }

    if (
      selectedDepartmentId !== 'ALL' &&
      selectedDepartmentId !== UNASSIGNED_DEPARTMENT_ID &&
      !updatedDepartments.some((d) => d.id === selectedDepartmentId)
    ) {
      setSelectedDepartmentId('ALL');
    }

    const hasTeamRenames = Object.keys(teamRenames).length > 0;
    setProjects((prev) =>
      prev.map((p) => {
        const nextTeams: string[] = [];
        p.teams.forEach((t) => {
          const renamed = hasTeamRenames ? teamRenames[t] ?? t : t;
          if (!nextTeams.includes(renamed)) {
            nextTeams.push(renamed);
          }
        });
        const nextPinned =
          hasTeamRenames && p.pinnedTeam
            ? teamRenames[p.pinnedTeam] ?? p.pinnedTeam
            : p.pinnedTeam;
        const nextLayer = validLayerIds.has(p.layer)
          ? p.layer
          : fallbackLayerId;
        const nextOrigLayer = validLayerIds.has(p.originalLayer)
          ? p.originalLayer
          : fallbackLayerId;
        if (
          !hasTeamRenames &&
          nextLayer === p.layer &&
          nextOrigLayer === p.originalLayer
        ) {
          return p;
        }
        return {
          ...p,
          teams: nextTeams,
          pinnedTeam: nextPinned,
          layer: nextLayer,
          originalLayer: nextOrigLayer
        };
      })
    );

    if (selectedTeam !== 'ALL') {
      const renamedSelected = teamRenames[selectedTeam] ?? selectedTeam;
      if (updatedTeams.some((t) => t.teamName === renamedSelected)) {
        if (renamedSelected !== selectedTeam) {
          setSelectedTeam(renamedSelected);
        }
      } else {
        setSelectedTeam('ALL');
      }
    }

    if (
      selectedPersonId !== 'ALL' &&
      selectedPersonId !== 'UNASSIGNED' &&
      !updatedPeople.some((p) => p.id === selectedPersonId)
    ) {
      setSelectedPersonId('ALL');
    }

    setNotification({
      type: 'success',
      message: `Einstellungen gespeichert (${updatedLayers.length} Layer, ${updatedTeams.length} Teams, ${updatedPeople.length} Personen).`
    });
  };

  const handleExportCapacities = () => {
    const filename = exportCapacitiesJson(
      departments,
      teamCapacities,
      people,
      layers
    );
    setNotification({
      type: 'success',
      message: `Kapazitäten exportiert: ${filename} (${departments.length} Abt., ${teamCapacities.length} Teams, ${people.length} Personen, ${layers.length} Layer)`
    });
  };

  const handleImportCapacities = (
    importedDepartments: Department[],
    importedTeams: TeamCapacity[],
    importedPeople: PersonCapacity[],
    importedLayers: LayerConfig[] | undefined,
    mode: CapacityImportMode,
    fileName: string
  ) => {
    const referencedTeamNames = Array.from(
      new Set(projects.flatMap((p) => p.teams))
    );
    const referencedLayerIds = Array.from(
      new Set(projects.flatMap((p) => [p.layer, p.originalLayer]))
    );
    const merged = mergeImportedCapacities({
      currentLayers: layers,
      referencedLayerIds,
      importedLayers,
      currentDepartments: departments,
      currentTeams: teamCapacities,
      currentPeople: people,
      assignedPersonIds,
      referencedTeamNames,
      importedDepartments,
      importedTeams,
      importedPeople,
      mode
    });

    setLayers(merged.layers);
    setDepartments(merged.departments);
    setTeamCapacities(merged.teams);
    setPeople(merged.people);

    if (
      selectedLayer !== 'ALL' &&
      !merged.layers.some((l) => l.id === selectedLayer)
    ) {
      setSelectedLayer('ALL');
    }

    if (
      selectedDepartmentId !== 'ALL' &&
      selectedDepartmentId !== UNASSIGNED_DEPARTMENT_ID &&
      !merged.departments.some((d) => d.id === selectedDepartmentId)
    ) {
      setSelectedDepartmentId('ALL');
    }

    if (
      selectedTeam !== 'ALL' &&
      !merged.teams.some((t) => t.teamName === selectedTeam)
    ) {
      setSelectedTeam('ALL');
    }
    if (
      selectedPersonId !== 'ALL' &&
      selectedPersonId !== 'UNASSIGNED' &&
      !merged.people.some((p) => p.id === selectedPersonId)
    ) {
      setSelectedPersonId('ALL');
    }

    const modeNote =
      merged.preservedReferencedCount > 0
        ? ` (${merged.preservedReferencedCount} referenzierte Einträge beibehalten)`
        : '';
    setNotification({
      type: 'success',
      message: `Kapazitäten aus „${fileName}“ importiert: ${merged.updatedPeopleCount} Pers. aktualisiert, ${merged.addedPeopleCount} Pers. ergänzt, ${merged.updatedTeamsCount} Teams aktualisiert, ${merged.addedTeamsCount} Teams ergänzt${modeNote}.`
    });
  };

  const handleExportScenario = () => {
    const filename = exportScenarioJson({
      datasetName,
      isDemo,
      horizonMonths,
      projects,
      layers,
      departments,
      teamCapacities,
      people,
      selectedDepartmentId,
      selectedTeam,
      selectedPersonId,
      selectedResourceType,
      selectedLayer,
      scenarioView,
      jiraBaseUrl,
      appliedChangeIds
    });
    setNotification({
      type: 'success',
      message: `Szenario gespeichert: ${filename}`
    });
  };

  const handleImportScenarioFile = async (file: File) => {
    const result = await readScenarioFile(file);
    if (!result.ok) {
      setNotification({
        type: 'error',
        message: result.error
      });
      return;
    }

    const loaded = result.data;
    setProjects(loaded.projects);
    setLayers(loaded.layers ?? DEFAULT_LAYERS.map((l) => ({ ...l })));
    setDepartments(loaded.departments ?? DEFAULT_DEPARTMENTS);
    setTeamCapacities(loaded.teamCapacities);
    setPeople(loaded.people ?? []);
    setDatasetName(loaded.datasetName);
    setIsDemo(loaded.isDemo);
    setHorizonMonths(loaded.horizonMonths);
    setSelectedDepartmentId(loaded.selectedDepartmentId ?? 'ALL');
    setSelectedTeam(loaded.selectedTeam ?? 'ALL');
    setSelectedPersonId(loaded.selectedPersonId ?? 'ALL');
    setSelectedResourceType(loaded.selectedResourceType ?? 'ALL');
    setSelectedLayer(loaded.selectedLayer ?? 'ALL');
    setScenarioView(loaded.scenarioView ?? 'simulated');
    if (loaded.jiraBaseUrl) {
      setJiraBaseUrl(loaded.jiraBaseUrl);
    }
    setAppliedChangeIds(loaded.appliedChangeIds ?? []);
    setCsvModalOpen(false);
    setPendingCsvFile(null);
    setActiveView('projects');
    setAssigningProjectId(null);
    setNotification({
      type: 'success',
      message: `Szenario geladen: ${loaded.datasetName} (${loaded.projects.length} Projekte)`
    });
  };

  const modifiedProjects = useMemo(
    () => projects.filter(isProjectModified),
    [projects]
  );

  const hasChanges = modifiedProjects.length > 0;

  const openChangesCount = useMemo(() => {
    const appliedSet = new Set(appliedChangeIds);
    return modifiedProjects.filter((p) => !appliedSet.has(p.id)).length;
  }, [modifiedProjects, appliedChangeIds]);

  // Filter projects for table & backlog according to selected Team, Person and Layer
  const filteredProjects = useMemo(() => {
    return projects.filter((p) => {
      if (
        selectedLayer !== 'ALL' &&
        getProjectLayerForMode(p, scenarioView) !== selectedLayer
      ) {
        return false;
      }

      if (selectedPersonId !== 'ALL' && selectedPersonId !== 'UNASSIGNED') {
        const isAssigned = getProjectAssignmentsForMode(p, scenarioView).some(
          (a) => a.personId === selectedPersonId && a.effortDays > 0
        );
        const isLead =
          getProjectLeadIdForMode(p, scenarioView) === selectedPersonId;
        return isAssigned || isLead;
      }

      if (selectedPersonId === 'UNASSIGNED') {
        if (selectedResourceType === 'external') return false;
        const unassigned = getUnassignedProjectEffort(p, scenarioView);
        if (unassigned <= 0.1) return false;
        if (selectedTeam !== 'ALL') {
          return getEffectiveTeams(p).includes(selectedTeam);
        }
        if (selectedDepartmentId !== 'ALL') {
          return (
            getProjectEffortForFilter(
              p,
              people,
              'ALL',
              'UNASSIGNED',
              scenarioView,
              selectedResourceType,
              selectedDepartmentId,
              teamCapacities
            ) > 0.1
          );
        }
        return true;
      }

      if (selectedTeam !== 'ALL') {
        const matchesTeam =
          getProjectEffortForFilter(
            p,
            people,
            selectedTeam,
            'ALL',
            scenarioView,
            selectedResourceType,
            selectedDepartmentId,
            teamCapacities
          ) > 0 ||
          (selectedResourceType === 'ALL' &&
            selectedDepartmentId === 'ALL' &&
            getEffectiveTeams(p).includes(selectedTeam));
        return matchesTeam;
      }

      if (selectedResourceType !== 'ALL' || selectedDepartmentId !== 'ALL') {
        return (
          getProjectEffortForFilter(
            p,
            people,
            'ALL',
            'ALL',
            scenarioView,
            selectedResourceType,
            selectedDepartmentId,
            teamCapacities
          ) > 0
        );
      }
      return true;
    });
  }, [
    projects,
    teamCapacities,
    people,
    selectedDepartmentId,
    selectedTeam,
    selectedPersonId,
    selectedResourceType,
    selectedLayer,
    scenarioView
  ]);

  const unscheduledProjects = useMemo(() => {
    return filteredProjects.filter(
      (p) => (!p.startDate || !p.endDate) && p.status !== 'completed'
    );
  }, [filteredProjects]);

  const scheduledProjects = useMemo(() => {
    return filteredProjects.filter((p) => Boolean(p.startDate && p.endDate));
  }, [filteredProjects]);

  const simulatedSeries = useMemo(
    () =>
      calculateMonthlySeries(
        projects,
        teamCapacities,
        months,
        selectedTeam,
        selectedLayer,
        'simulated',
        people,
        selectedPersonId,
        selectedResourceType,
        selectedDepartmentId,
        layers
      ),
    [
      projects,
      layers,
      teamCapacities,
      months,
      selectedDepartmentId,
      selectedTeam,
      selectedLayer,
      people,
      selectedPersonId,
      selectedResourceType
    ]
  );

  const originalSeries = useMemo(
    () =>
      calculateMonthlySeries(
        projects,
        teamCapacities,
        months,
        selectedTeam,
        selectedLayer,
        'original',
        people,
        selectedPersonId,
        selectedResourceType,
        selectedDepartmentId,
        layers
      ),
    [
      projects,
      layers,
      teamCapacities,
      months,
      selectedDepartmentId,
      selectedTeam,
      selectedLayer,
      people,
      selectedPersonId,
      selectedResourceType
    ]
  );

  const chartSeries = useMemo(() => {
    const activeSeries =
      scenarioView === 'original' ? originalSeries : simulatedSeries;
    return activeSeries.map((pt, i) => ({
      ...pt,
      originalTotalDemand: originalSeries[i]?.totalDemand ?? 0
    }));
  }, [scenarioView, originalSeries, simulatedSeries]);

  const conflictsMap = useMemo(
    () => detectDependencyConflicts(projects, scenarioView),
    [projects, scenarioView]
  );

  const simulatedConflictsMap = useMemo(
    () => detectDependencyConflicts(projects, 'simulated'),
    [projects]
  );

  const governanceWarningsMap = useMemo(
    () => detectGovernanceWarnings(projects, scenarioView),
    [projects, scenarioView]
  );

  const simulatedGovernanceWarningsMap = useMemo(
    () => detectGovernanceWarnings(projects, 'simulated'),
    [projects]
  );

  const layerMix = useMemo(
    () =>
      calculateLayerMix(
        projects,
        layers,
        scenarioView,
        people,
        selectedTeam,
        selectedPersonId,
        selectedResourceType,
        selectedDepartmentId,
        teamCapacities
      ),
    [
      projects,
      layers,
      scenarioView,
      people,
      selectedTeam,
      selectedPersonId,
      selectedResourceType,
      selectedDepartmentId,
      teamCapacities
    ]
  );

  const existingExclusiveGroups = useMemo(() => {
    const set = new Set<string>();
    projects.forEach((p) => {
      const g = p.exclusiveGroup?.trim();
      if (g) set.add(g);
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'de'));
  }, [projects]);

  const kpis = useMemo(
    () =>
      computeKpis(
        simulatedSeries,
        originalSeries,
        filteredProjects,
        conflictsMap,
        months,
        people,
        selectedTeam,
        selectedPersonId,
        selectedResourceType,
        selectedDepartmentId,
        teamCapacities,
        governanceWarningsMap
      ),
    [
      simulatedSeries,
      originalSeries,
      filteredProjects,
      conflictsMap,
      months,
      people,
      selectedTeam,
      selectedPersonId,
      selectedResourceType,
      selectedDepartmentId,
      teamCapacities,
      governanceWarningsMap
    ]
  );

  const departmentSummaries = useMemo(
    () =>
      calculateDepartmentLoadSummaries(
        projects,
        departments,
        teamCapacities,
        people,
        months,
        selectedLayer,
        scenarioView,
        selectedResourceType
      ),
    [
      projects,
      layers,
      departments,
      teamCapacities,
      people,
      months,
      selectedLayer,
      scenarioView,
      selectedResourceType
    ]
  );

  const personSummaries = useMemo(
    () =>
      calculatePersonLoadSummaries(
        projects,
        people,
        months,
        selectedLayer,
        scenarioView,
        selectedTeam,
        selectedResourceType,
        selectedDepartmentId,
        teamCapacities
      ),
    [
      projects,
      people,
      months,
      selectedLayer,
      scenarioView,
      selectedTeam,
      selectedResourceType,
      selectedDepartmentId,
      teamCapacities
    ]
  );

  const allPersonSimulatedSummaries = useMemo(
    () =>
      calculatePersonLoadSummaries(
        projects,
        people,
        months,
        'ALL',
        'simulated',
        'ALL'
      ),
    [projects, people, months]
  );

  const unassignedProjectsCount = useMemo(() => {
    if (selectedResourceType === 'external') return 0;
    return projects.filter((p) => {
      if (
        selectedLayer !== 'ALL' &&
        getProjectLayerForMode(p, scenarioView) !== selectedLayer
      ) {
        return false;
      }
      if (selectedTeam !== 'ALL' && !getEffectiveTeams(p).includes(selectedTeam)) {
        return false;
      }
      if (selectedDepartmentId !== 'ALL') {
        return (
          getProjectEffortForFilter(
            p,
            people,
            selectedTeam,
            'UNASSIGNED',
            scenarioView,
            selectedResourceType,
            selectedDepartmentId,
            teamCapacities
          ) > 0.1
        );
      }
      return getUnassignedProjectEffort(p, scenarioView) > 0.1;
    }).length;
  }, [
    projects,
    people,
    teamCapacities,
    selectedDepartmentId,
    selectedResourceType,
    selectedLayer,
    selectedTeam,
    scenarioView
  ]);

  const projectCountByTeam = useMemo(() => {
    const counts: Record<string, number> = {};
    projects.forEach((p) => {
      p.teams.forEach((t) => {
        counts[t] = (counts[t] || 0) + 1;
      });
    });
    return counts;
  }, [projects]);

  const projectCountByLayer = useMemo(() => {
    const counts: Record<string, number> = {};
    projects.forEach((p) => {
      counts[p.layer] = (counts[p.layer] || 0) + 1;
    });
    return counts;
  }, [projects]);

  const assignedPersonIds = useMemo(() => {
    const set = new Set<string>();
    projects.forEach((p) => {
      (p.assignments || []).forEach((a) => {
        if (a.effortDays > 0) set.add(a.personId);
      });
      (p.originalAssignments || []).forEach((a) => {
        if (a.effortDays > 0) set.add(a.personId);
      });
      if (p.projectLeadId) set.add(p.projectLeadId);
      if (p.originalProjectLeadId) set.add(p.originalProjectLeadId);
    });
    return Array.from(set);
  }, [projects]);

  const assigningProject = useMemo(
    () => projects.find((p) => p.id === assigningProjectId) || null,
    [projects, assigningProjectId]
  );

  const detailsProject = useMemo(
    () => projects.find((p) => p.id === detailsProjectId) || null,
    [projects, detailsProjectId]
  );

  const chartScopeLabel = useMemo(() => {
    if (selectedPersonId === 'UNASSIGNED') {
      return selectedTeam === 'ALL'
        ? 'Nicht zugewiesener Aufwand'
        : `${selectedTeam} · Nicht zugewiesen`;
    }
    if (selectedPersonId !== 'ALL') {
      const person = people.find((p) => p.id === selectedPersonId);
      if (person) return `${person.name} (${person.teamName})`;
    }
    let base = selectedTeam === 'ALL' ? 'Alle Teams' : selectedTeam;
    if (selectedTeam === 'ALL' && selectedDepartmentId !== 'ALL') {
      base =
        selectedDepartmentId === UNASSIGNED_DEPARTMENT_ID
          ? 'Ohne Abteilung'
          : departments.find((d) => d.id === selectedDepartmentId)?.name ||
            'Abteilung';
    }
    if (selectedResourceType === 'internal') return `${base} · Intern`;
    if (selectedResourceType === 'external') return `${base} · Extern`;
    return base;
  }, [
    selectedPersonId,
    selectedDepartmentId,
    selectedTeam,
    selectedResourceType,
    departments,
    people
  ]);

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      {projects.length === 0 ? (
        <EmptyStateLanding
          onFileSelected={handleLandingFileSelected}
          onScenarioFileSelected={handleImportScenarioFile}
          onLoadDemo={handleLoadDemo}
        />
      ) : (
        <>
          {!(activeView === 'presentation' && isPresentationFocus) && (
            <TopControlBar
              activeView={activeView}
              onChangeView={(view) => {
                setActiveView(view);
                if (view !== 'presentation') {
                  setIsPresentationFocus(false);
                }
              }}
              datasetName={datasetName}
              isDemo={isDemo}
              departments={departments}
              layers={layers}
              teamCapacities={teamCapacities}
              people={people}
              selectedDepartmentId={selectedDepartmentId}
              onSelectDepartment={handleSelectDepartment}
              selectedTeam={selectedTeam}
              onSelectTeam={handleSelectTeam}
              selectedPersonId={selectedPersonId}
              onSelectPerson={handleSelectPerson}
              selectedResourceType={selectedResourceType}
              onSelectResourceType={handleSelectResourceType}
              selectedLayer={selectedLayer}
              onSelectLayer={setSelectedLayer}
              horizonMonths={horizonMonths}
              onChangeHorizon={setHorizonMonths}
              scenarioView={scenarioView}
              onChangeScenarioView={setScenarioView}
              hasChanges={hasChanges}
              modifiedCount={modifiedProjects.length}
              openChangesCount={openChangesCount}
              onResetSimulation={handleResetSimulation}
              onOpenDataTab={() => {
                setIsPresentationFocus(false);
                setActiveView('data');
              }}
            />
          )}

          <main
            className={`mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6 ${
              activeView === 'presentation' && isPresentationFocus
                ? 'max-w-[1600px]'
                : 'max-w-7xl'
            }`}
          >
            {activeView === 'projects' ? (
              <>
                <ProjectTable
                  projects={scheduledProjects}
                  layers={layers}
                  people={people}
                  teamCapacities={teamCapacities}
                  months={months}
                  selectedDepartmentId={selectedDepartmentId}
                  selectedTeam={selectedTeam}
                  selectedPersonId={selectedPersonId}
                  selectedResourceType={selectedResourceType}
                  scenarioView={scenarioView}
                  conflictsMap={conflictsMap}
                  governanceWarningsMap={governanceWarningsMap}
                  onChangeStatus={handleChangeStatus}
                  onChangeLayer={handleChangeProjectLayer}
                  onMoveToBacklog={handleMoveToBacklog}
                  onShiftMonths={handleShiftMonths}
                  onUpdateDates={handleUpdateProjectDates}
                  onRevertProject={handleRevertProject}
                  onSetMultiTeamPin={handleSetMultiTeamPin}
                  onOpenAssignModal={(project) => setAssigningProjectId(project.id)}
                  onOpenDetailsModal={(project) => setDetailsProjectId(project.id)}
                  onOpenCabNote={handleOpenCabNote}
                  onPauseExclusivePeers={handlePauseExclusivePeers}
                />

                <KpiCards kpis={kpis} scenarioView={scenarioView} />

                <CapacityChart
                  data={chartSeries}
                  layers={layers}
                  layerMix={layerMix}
                  scenarioView={scenarioView}
                  scopeLabel={chartScopeLabel}
                  hasChanges={hasChanges}
                />

                <DepartmentWorkloadOverview
                  summaries={departmentSummaries}
                  months={months}
                  selectedDepartmentId={selectedDepartmentId}
                  scenarioView={scenarioView}
                  onSelectDepartment={handleSelectDepartment}
                  onOpenDepartmentsConfig={() => {
                    setCapacityConfigTab('departments');
                    setActiveView('capacity-config');
                  }}
                />

                <PersonWorkloadOverview
                  summaries={personSummaries}
                  months={months}
                  selectedPersonId={selectedPersonId}
                  unassignedProjectsCount={unassignedProjectsCount}
                  scenarioView={scenarioView}
                  onSelectPerson={handleSelectPerson}
                  onOpenPeopleModal={() => {
                    setCapacityConfigTab('people');
                    setActiveView('capacity-config');
                  }}
                />

                {scenarioView === 'simulated' && (
                  <UnscheduledBacklog
                    projects={unscheduledProjects}
                    layers={layers}
                    people={people}
                    months={months}
                    onScheduleProject={handleScheduleFromBacklog}
                    onOpenAssignModal={(project) => setAssigningProjectId(project.id)}
                    onChangeLayer={handleChangeProjectLayer}
                    onOpenDetailsModal={(project) => setDetailsProjectId(project.id)}
                  />
                )}
              </>
            ) : activeView === 'presentation' ? (
              <PresentationView
                projects={filteredProjects}
                layers={layers}
                layerMix={layerMix}
                unscheduledCount={unscheduledProjects.length}
                departments={departments}
                teamCapacities={teamCapacities}
                people={people}
                months={months}
                chartSeries={chartSeries}
                kpis={kpis}
                scopeLabel={chartScopeLabel}
                datasetName={datasetName}
                scenarioView={scenarioView}
                hasChanges={hasChanges}
                conflictsMap={conflictsMap}
                governanceWarningsMap={governanceWarningsMap}
                isFocusMode={isPresentationFocus}
                onToggleFocusMode={() => setIsPresentationFocus((v) => !v)}
                onChangeScenarioView={setScenarioView}
                onToggleStatus={handleToggleStatus}
                onShiftMonths={handleShiftMonths}
                onUpdateDates={handleUpdateProjectDates}
                onOpenPlanningView={() => {
                  setIsPresentationFocus(false);
                  setActiveView('projects');
                }}
              />
            ) : activeView === 'changes' ? (
              <ChangesChecklistView
                projects={projects}
                layers={layers}
                people={people}
                datasetName={datasetName}
                kpis={kpis}
                conflictsMap={simulatedConflictsMap}
                governanceWarningsMap={simulatedGovernanceWarningsMap}
                appliedChangeIds={appliedChangeIds}
                jiraBaseUrl={jiraBaseUrl}
                onChangeJiraBaseUrl={setJiraBaseUrl}
                onToggleApplied={handleToggleApplied}
                onMarkAllApplied={handleMarkAllApplied}
                onClearApplied={handleClearApplied}
                onRevertProject={handleRevertProject}
                onEditCabNote={handleOpenCabNote}
                onExportCsv={() =>
                  exportDecisionListCsv(
                    projects,
                    simulatedConflictsMap,
                    people,
                    layers,
                    simulatedGovernanceWarningsMap
                  )
                }
                onBackToProjects={() => setActiveView('projects')}
              />
            ) : activeView === 'data' ? (
              <DataManagementView
                datasetName={datasetName}
                isDemo={isDemo}
                projectsCount={projects.length}
                departmentsCount={departments.length}
                teamsCount={teamCapacities.length}
                peopleCount={people.length}
                layersCount={layers.length}
                hasChanges={hasChanges}
                modifiedCount={modifiedProjects.length}
                jiraBaseUrl={jiraBaseUrl}
                onChangeJiraBaseUrl={setJiraBaseUrl}
                onOpenCsvImport={handleOpenCsvModal}
                onLoadDemo={handleLoadDemo}
                onExportScenario={handleExportScenario}
                onImportScenarioFile={handleImportScenarioFile}
                onExportCapacities={handleExportCapacities}
                onImportCapacities={handleImportCapacities}
                onExportCsv={() =>
                  exportDecisionListCsv(
                    projects,
                    simulatedConflictsMap,
                    people,
                    layers,
                    simulatedGovernanceWarningsMap
                  )
                }
                onResetSimulation={handleResetSimulation}
                onClearLocalData={handleClearLocalData}
                onBackToProjects={() => setActiveView('projects')}
              />
            ) : (
              <CapacityConfigView
                layers={layers}
                departments={departments}
                teams={teamCapacities}
                people={people}
                projectCountByTeam={projectCountByTeam}
                projectCountByLayer={projectCountByLayer}
                assignedPersonIds={assignedPersonIds}
                initialTab={capacityConfigTab}
                onBackToProjects={() => setActiveView('projects')}
                onSave={handleSaveCapacities}
              />
            )}
          </main>
        </>
      )}

      <CsvImportModal
        isOpen={csvModalOpen}
        initialFile={pendingCsvFile}
        isDemo={isDemo}
        existingLayers={layers}
        existingDepartments={departments}
        existingTeamCapacities={teamCapacities}
        existingPeople={people}
        onClose={() => {
          setCsvModalOpen(false);
          setPendingCsvFile(null);
        }}
        onImportComplete={handleCsvImportComplete}
      />

      <ProjectAssignmentModal
        isOpen={assigningProject !== null}
        project={assigningProject}
        layers={layers}
        people={people}
        teams={teamCapacities}
        personSummaries={allPersonSimulatedSummaries}
        onClose={() => setAssigningProjectId(null)}
        onSave={handleSaveProjectAssignments}
        onQuickAddPerson={handleQuickAddPerson}
      />

      <ProjectDetailsModal
        isOpen={detailsProject !== null}
        project={detailsProject}
        layers={layers}
        existingExclusiveGroups={existingExclusiveGroups}
        onClose={() => setDetailsProjectId(null)}
        onSave={handleSaveProjectDetails}
      />

      <CabDecisionModal
        isOpen={pendingCabGuard !== null}
        project={
          pendingCabGuard
            ? projects.find((p) => p.id === pendingCabGuard.projectId) || null
            : null
        }
        actionSummary={pendingCabGuard?.actionSummary || ''}
        warningText={pendingCabGuard?.warningText || null}
        requireReason={pendingCabGuard?.requireReason ?? false}
        initialReason={
          pendingCabGuard
            ? projects.find((p) => p.id === pendingCabGuard.projectId)
                ?.cabDecisionReason || ''
            : ''
        }
        onConfirm={(reason) => {
          pendingCabGuard?.onApply(reason);
          setPendingCabGuard(null);
        }}
        onCancel={() => setPendingCabGuard(null)}
      />

      {notification && (
        <div className="fixed top-4 right-4 z-50 max-w-md">
          <div
            role="status"
            className={`flex items-start gap-2.5 px-4 py-3 rounded-xl shadow-lg border text-xs font-medium ${
              notification.type === 'success'
                ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                : 'bg-rose-50 border-rose-200 text-rose-900'
            }`}
          >
            {notification.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
            ) : (
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
            )}
            <span className="flex-1 leading-relaxed">{notification.message}</span>
            <button
              type="button"
              onClick={() => setNotification(null)}
              className="text-slate-400 hover:text-slate-700 transition-colors"
              aria-label="Meldung schließen"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

export default App;
