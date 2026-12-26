import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  Building2,
  CalendarRange,
  CheckCircle2,
  GitCompare,
  Inbox,
  Layers,
  Sparkles,
  Undo2,
  Users,
  X
} from 'lucide-react';
import { AutoLevelPreviewModal } from './components/AutoLevelPreviewModal';
import { CabDecisionModal } from './components/CabDecisionModal';
import { CapacityChart } from './components/CapacityChart';
import { CapacityConfigView, ConfigTab } from './components/CapacityConfigView';
import { PersonAssignedProjectInfo } from './components/capacity-config/types';
import { CascadePreviewModal } from './components/CascadePreviewModal';
import { ChangesChecklistView } from './components/ChangesChecklistView';
import { CreateProjectModal } from './components/CreateProjectModal';
import { CsvImportModal } from './components/CsvImportModal';
import { DataManagementView } from './components/DataManagementView';
import { DepartmentWorkloadOverview } from './components/DepartmentWorkloadOverview';
import { EmptyStateLanding } from './components/EmptyStateLanding';
import { KpiCards } from './components/KpiCards';
import { MonthBottleneckModal } from './components/MonthBottleneckModal';
import { PersonVacationModal } from './components/PersonVacationModal';
import { PersonWorkloadOverview } from './components/PersonWorkloadOverview';
import { PresentationView } from './components/PresentationView';
import {
  ProjectDetailDrawer,
  ProjectDrawerSavePayload,
  ProjectDrawerTab
} from './components/ProjectDetailDrawer';
import { ProjectTable, TableQuickFilter } from './components/ProjectTable';
import { QuickHelpModal } from './components/QuickHelpModal';
import {
  ScenarioComparisonPanel,
  ScenarioComparisonRow
} from './components/ScenarioComparisonPanel';
import { ScenarioMetaModal } from './components/ScenarioMetaModal';
import { SkillGapOverview } from './components/SkillGapOverview';
import { TeamWorkloadOverview } from './components/TeamWorkloadOverview';
import { TopControlBar } from './components/TopControlBar';
import { UnscheduledBacklog } from './components/UnscheduledBacklog';
import { createDemoPortfolio } from './data/demoPortfolio';
import { usePortfolioFilters } from './hooks/usePortfolioFilters';
import { useScenarioHistory } from './hooks/useScenarioHistory';
import {
  AppView,
  DEFAULT_DEPARTMENTS,
  DEFAULT_LAYERS,
  Department,
  LayerConfig,
  PersonCapacity,
  PersonMonthlyCapacityOverride,
  PortfolioLayer,
  Project,
  ProjectAssignment,
  ProjectStatus,
  SCENARIO_COLORS,
  ScenarioVariant,
  ScenarioView,
  TeamCapacity,
  UNASSIGNED_DEPARTMENT_ID
} from './types/portfolio';
import {
  EffortCalcOptions,
  calculateDepartmentLoadSummaries,
  calculateExternalBudgetSummary,
  calculateLayerMix,
  calculateMonthProjectBreakdown,
  calculateMonthlySeries,
  calculatePersonLoadSummaries,
  calculateSkillGapSummaries,
  calculateTeamLoadSummaries,
  cloneAssignment,
  computeKpis,
  detectDependencyConflicts,
  detectGovernanceWarnings,
  getEffectiveTeams,
  getProjectAssignmentsForMode,
  getProjectDatesForMode,
  getProjectEffortForFilter,
  getProjectLayerForMode,
  getProjectLeadIdForMode,
  getUnassignedProjectEffort,
  isProjectMandatory,
  isProjectModified,
  normalizeCapacityOverridesMap,
  normalizeHolidaysList,
  normalizeVacationsMap,
  shiftAssignmentsWithProject
} from './utils/capacityEngine';
import {
  ValidatedAiPatchItem,
  applyAiPatchItems
} from './utils/aiPatchImporter';
import {
  LevelingProposal,
  applyLevelingProposals
} from './utils/levelingEngine';
import {
  AnonymizedExportOptions,
  buildAnonymizedPlanExport
} from './utils/anonymizedExporter';
import { exportDecisionListCsv } from './utils/csvExporter';
import { CsvMergeResult } from './utils/csvMerger';
import {
  CapacityImportMode,
  exportCapacitiesJson,
  mergeImportedCapacities
} from './utils/capacityIO';
import { exportScenarioJson, readScenarioFile } from './utils/scenarioIO';
import {
  DEFAULT_SCENARIO_ID,
  MAX_SCENARIOS,
  buildInitialScenarioState,
  computeOverridesFromProjects,
  createScenarioId,
  materializeProjectsForScenario,
  remapScenarioOverridesOnConfigSave
} from './utils/scenarioHelpers';
import {
  CascadeShiftMode,
  previewCascadeForShift,
  previewResolveAllConflicts
} from './utils/dependencyEngine';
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
  const initialScenarioState = useMemo(() => {
    if (!initialPersisted) {
      return {
        baseProjects: [] as Project[],
        scenarios: [
          {
            id: DEFAULT_SCENARIO_ID,
            name: 'Base Case',
            color: SCENARIO_COLORS[0],
            overrides: {},
            appliedChangeIds: []
          }
        ] as ScenarioVariant[],
        activeScenarioId: DEFAULT_SCENARIO_ID,
        compareScenarioId: null as string | null
      };
    }
    return buildInitialScenarioState(
      initialPersisted.projects,
      initialPersisted.scenarios,
      initialPersisted.activeScenarioId,
      initialPersisted.compareScenarioId
    );
  }, [initialPersisted]);

  const [baseProjects, setBaseProjects] = useState<Project[]>(
    () => initialScenarioState.baseProjects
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
  const [horizonStartMonth, setHorizonStartMonth] = useState<string>(
    () => initialPersisted?.horizonStartMonth ?? ''
  );
  const [holidays, setHolidays] = useState<string[]>(() =>
    normalizeHolidaysList(initialPersisted?.holidays ?? [])
  );
  const [jiraBaseUrl, setJiraBaseUrl] = useState<string>(
    () => initialPersisted?.jiraBaseUrl ?? ''
  );

  const {
    selectedDepartmentId,
    selectedTeam,
    selectedPersonId,
    selectedResourceType,
    selectedLayer,
    handleSelectDepartment,
    handleSelectTeam,
    handleSelectPerson,
    handleSelectResourceType,
    setSelectedLayer,
    resetAllFilters,
    applyFilterState
  } = usePortfolioFilters(teamCapacities, people);

  const [scenarioView, setScenarioView] = useState<ScenarioView>('simulated');

  const [csvModalOpen, setCsvModalOpen] = useState(false);
  const [pendingCsvFile, setPendingCsvFile] = useState<File | null>(null);
  const [activeView, setActiveView] = useState<AppView>('projects');
  const [projectPanelTab, setProjectPanelTab] = useState<'scheduled' | 'backlog'>(
    'scheduled'
  );
  const [analysisTab, setAnalysisTab] = useState<
    'departments' | 'teams' | 'people' | 'skills' | 'scenarios'
  >('departments');
  const [analysisTimeScale, setAnalysisTimeScale] = useState<
    'months' | 'quarters'
  >('months');
  const [isPresentationFocus, setIsPresentationFocus] = useState(false);
  const [capacityConfigTab, setCapacityConfigTab] =
    useState<ConfigTab>('people');
  const [capacityConfigDirty, setCapacityConfigDirty] = useState(false);
  const [helpModalOpen, setHelpModalOpen] = useState(false);
  const [tableQuickFilter, setTableQuickFilter] =
    useState<TableQuickFilter>('all');
  const [tableSearchQuery, setTableSearchQuery] = useState('');
  const [vacationModalPersonId, setVacationModalPersonId] = useState<
    string | null
  >(null);
  const [createProjectModal, setCreateProjectModal] = useState<{
    open: boolean;
    duplicateFrom?: Project | null;
  }>({ open: false, duplicateFrom: null });
  const [bottleneckDrilldown, setBottleneckDrilldown] = useState<{
    kind: 'all' | 'department' | 'team' | 'person' | 'unassigned';
    id?: string;
    teamFilter?: string;
    departmentFilter?: string;
    label: string;
    monthKey: string;
  } | null>(null);
  const [projectDrawer, setProjectDrawer] = useState<{
    projectId: string;
    initialTab: ProjectDrawerTab;
  } | null>(null);
  const [pendingCabGuard, setPendingCabGuard] = useState<{
    projectId: string;
    actionSummary: string;
    warningText: string | null;
    requireReason: boolean;
    onApply: (reason: string) => void;
  } | null>(null);
  const [pendingCascade, setPendingCascade] = useState<{
    rootProjectId: string | null;
    nextRootStart?: string;
    nextRootEnd?: string;
    nextRootShift?: number;
    rootActionLabel: string;
    rootRequiresOverride: boolean;
    rootWarningText: string | null;
    targetProjectId?: string;
  } | null>(null);
  const [cascadeMode, setCascadeMode] = useState<CascadeShiftMode>('months');
  const [autoLevelModalOpen, setAutoLevelModalOpen] = useState(false);
  const [scenarioModal, setScenarioModal] = useState<
    | { mode: 'create'; sourceScenarioId: string }
    | { mode: 'edit'; scenarioId: string }
    | null
  >(null);
  const [notification, setNotification] = useState<{
    type: 'success' | 'error';
    message: string;
    undoAction?: () => void;
  } | null>(null);

  const historyKeyboardEnabled =
    baseProjects.length > 0 &&
    (activeView === 'projects' ||
      activeView === 'presentation' ||
      activeView === 'changes') &&
    !csvModalOpen &&
    !projectDrawer &&
    !pendingCabGuard &&
    !pendingCascade &&
    !vacationModalPersonId &&
    !scenarioModal &&
    !createProjectModal.open &&
    !autoLevelModalOpen &&
    !bottleneckDrilldown &&
    !helpModalOpen;

  const {
    scenarios,
    activeScenarioId,
    compareScenarioId,
    canUndo,
    canRedo,
    undoLabel,
    redoLabel,
    commit: commitHistory,
    replacePresent: replaceHistoryPresent,
    resetHistory,
    undo,
    redo
  } = useScenarioHistory(
    {
      scenarios: initialScenarioState.scenarios,
      activeScenarioId: initialScenarioState.activeScenarioId,
      compareScenarioId: initialScenarioState.compareScenarioId
    },
    {
      keyboardEnabled: historyKeyboardEnabled,
      onUndoOrRedo: () => setScenarioView('simulated')
    }
  );

  const activeScenario = useMemo(
    () => scenarios.find((s) => s.id === activeScenarioId) || scenarios[0],
    [scenarios, activeScenarioId]
  );

  const compareScenario = useMemo(
    () =>
      compareScenarioId &&
        (scenarioView === 'original' || compareScenarioId !== activeScenario?.id)
        ? scenarios.find((s) => s.id === compareScenarioId) || null
        : null,
    [scenarios, compareScenarioId, activeScenario?.id, scenarioView]
  );

  const projects = useMemo(
    () => materializeProjectsForScenario(baseProjects, activeScenario),
    [baseProjects, activeScenario]
  );

  const appliedChangeIds = activeScenario?.appliedChangeIds ?? [];

  const handleSelectCompareScenario = (scenarioId: string | null) => {
    replaceHistoryPresent((prev) => ({
      ...prev,
      compareScenarioId: scenarioId
    }));
  };

  const commitProjectChange = (
    label: string,
    updater: (prev: Project[]) => Project[],
    unmarkIds?: string[] | 'ALL'
  ) => {
    const targetId = activeScenario?.id ?? activeScenarioId;
    const baseIds = new Set(baseProjects.map((p) => p.id));
    commitHistory(label, (prev) => ({
      ...prev,
      scenarios: prev.scenarios.map((sc) => {
        if (sc.id !== targetId) return sc;
        const curr = materializeProjectsForScenario(baseProjects, sc);
        const next = updater(curr);
        const nextBaseSlice = next.filter((p) => baseIds.has(p.id));
        const nextAdded = next
          .filter((p) => !baseIds.has(p.id) && p.isWhatIf)
          .map((p) => ({ ...p, isWhatIf: true }));
        let nextApplied = sc.appliedChangeIds;
        if (unmarkIds === 'ALL') {
          nextApplied = [];
        } else if (Array.isArray(unmarkIds) && unmarkIds.length > 0) {
          const removeSet = new Set(unmarkIds);
          nextApplied = sc.appliedChangeIds.filter((id) => !removeSet.has(id));
        }
        return {
          ...sc,
          overrides: computeOverridesFromProjects(baseProjects, nextBaseSlice),
          ...(nextAdded.length > 0
            ? { addedProjects: nextAdded }
            : { addedProjects: undefined }),
          appliedChangeIds: nextApplied
        };
      })
    }));
  };

  const setAppliedChangeIds = (
    updater: string[] | ((prev: string[]) => string[])
  ) => {
    const targetId = activeScenario?.id ?? activeScenarioId;
    replaceHistoryPresent((prev) => ({
      ...prev,
      scenarios: prev.scenarios.map((sc) => {
        if (sc.id !== targetId) return sc;
        const next =
          typeof updater === 'function' ? updater(sc.appliedChangeIds) : updater;
        return {
          ...sc,
          appliedChangeIds: next
        };
      })
    }));
  };

  useEffect(() => {
    if (!notification || notification.type !== 'success') return;
    const delay = notification.undoAction ? 10000 : 5000;
    const timer = window.setTimeout(() => {
      setNotification(null);
    }, delay);
    return () => window.clearTimeout(timer);
  }, [notification]);

  // Persist to LocalStorage whenever portfolio state changes
  useEffect(() => {
    if (baseProjects.length > 0) {
      savePersistedState({
        version: 7,
        datasetName,
        isDemo,
        horizonMonths,
        horizonStartMonth: horizonStartMonth || undefined,
        holidays,
        projects: baseProjects,
        layers,
        departments,
        teamCapacities,
        people,
        jiraBaseUrl,
        scenarios,
        activeScenarioId: activeScenario?.id ?? activeScenarioId,
        compareScenarioId
      });
    }
  }, [
    baseProjects,
    layers,
    departments,
    teamCapacities,
    people,
    datasetName,
    isDemo,
    horizonMonths,
    horizonStartMonth,
    holidays,
    jiraBaseUrl,
    scenarios,
    activeScenario?.id,
    activeScenarioId,
    compareScenarioId
  ]);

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

  // Horizon starting from configured start month or current month
  const months = useMemo(() => {
    const match = /^(\d{4})-(\d{2})$/.exec((horizonStartMonth || '').trim());
    if (match) {
      const y = Number(match[1]);
      const m = Number(match[2]);
      if (isFinite(y) && y >= 2000 && y <= 2100 && m >= 1 && m <= 12) {
        return generateMonthHorizon(y, m, horizonMonths);
      }
    }
    const { year, month } = getCurrentMonthStart();
    return generateMonthHorizon(year, month, horizonMonths);
  }, [horizonMonths, horizonStartMonth]);

  const calcOptions = useMemo<EffortCalcOptions>(
    () => ({
      holidays
    }),
    [holidays]
  );

  const handleLoadDemo = () => {
    const demo = createDemoPortfolio();
    const init = buildInitialScenarioState(demo.projects);
    setBaseProjects(init.baseProjects);
    resetHistory({
      scenarios: init.scenarios,
      activeScenarioId: init.activeScenarioId,
      compareScenarioId: null
    });
    setLayers(demo.layers);
    setDepartments(demo.departments);
    setTeamCapacities(demo.teams);
    setPeople(demo.people);
    setDatasetName('Beispiel-Portfolio (15 IT- & Security-Projekte)');
    setIsDemo(true);
    resetAllFilters();
    setScenarioView('simulated');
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
    setBaseProjects([]);
    resetHistory({
      scenarios: [
        {
          id: DEFAULT_SCENARIO_ID,
          name: 'Base Case',
          color: SCENARIO_COLORS[0],
          overrides: {},
          appliedChangeIds: []
        }
      ],
      activeScenarioId: DEFAULT_SCENARIO_ID,
      compareScenarioId: null
    });
    setLayers(DEFAULT_LAYERS.map((l) => ({ ...l })));
    setDepartments(DEFAULT_DEPARTMENTS);
    setTeamCapacities([]);
    setPeople([]);
    setDatasetName('');
    setIsDemo(false);
    setHorizonStartMonth('');
    setHolidays([]);
    setJiraBaseUrl('');
    resetAllFilters();
    setScenarioView('simulated');
    setActiveView('projects');
    setProjectDrawer(null);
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
    merged?: {
      baseProjects: Project[];
      scenarios: ScenarioVariant[];
      summary: CsvMergeResult['summary'];
    };
  }) => {
    if (res.merged) {
      setBaseProjects(res.merged.baseProjects);
      resetHistory({
        scenarios: res.merged.scenarios,
        activeScenarioId: activeScenario?.id ?? activeScenarioId,
        compareScenarioId
      });
      setLayers(res.layers);
      setDepartments(res.departments);
      setTeamCapacities(res.teams);
      setPeople(res.people);
      setDatasetName(res.fileName);
      setIsDemo(false);
      setCsvModalOpen(false);
      setPendingCsvFile(null);
      const s = res.merged.summary;
      setNotification({
        type: 'success',
        message: `Delta-Import abgeschlossen: +${s.addedCount} neu, ~${s.updatedCount} aktualisiert, ${s.unchangedCount} unverändert${s.removedCount > 0
          ? `, ${s.removedCount} entfernt`
          : s.keptCount > 0
            ? `, ${s.keptCount} beibehalten`
            : ''
          }.`
      });
      return;
    }

    const init = buildInitialScenarioState(res.projects);
    setBaseProjects(init.baseProjects);
    resetHistory({
      scenarios: init.scenarios,
      activeScenarioId: init.activeScenarioId,
      compareScenarioId: null
    });
    setLayers(res.layers);
    setDepartments(res.departments);
    setTeamCapacities(res.teams);
    setPeople(res.people);
    setDatasetName(res.fileName);
    setIsDemo(false);
    resetAllFilters();
    setScenarioView('simulated');
    setCsvModalOpen(false);
    setPendingCsvFile(null);
  };

  // Multi-Scenario actions
  const handleSelectScenario = (scenarioId: string) => {
    if (!scenarios.some((s) => s.id === scenarioId)) return;
    replaceHistoryPresent((prev) => ({
      ...prev,
      activeScenarioId: scenarioId,
      compareScenarioId:
        prev.compareScenarioId === scenarioId ? null : prev.compareScenarioId
    }));
    setScenarioView('simulated');
  };

  const handleOpenCreateScenarioModal = (sourceScenarioId: string) => {
    if (scenarios.length >= MAX_SCENARIOS) return;
    const fallbackSource = scenarios.some((s) => s.id === sourceScenarioId)
      ? sourceScenarioId
      : activeScenario?.id || scenarios[0]?.id;
    if (!fallbackSource) return;
    setScenarioModal({ mode: 'create', sourceScenarioId: fallbackSource });
  };

  const handleCreateScenarioVariant = (
    sourceScenarioId: string,
    rawName: string,
    rawDescription: string
  ) => {
    if (scenarios.length >= MAX_SCENARIOS) return;
    const source =
      scenarios.find((s) => s.id === sourceScenarioId) || activeScenario;
    const trimmedName = rawName.trim();
    if (!source || !trimmedName) return;
    const trimmedDescription = rawDescription.trim();
    const id = createScenarioId(trimmedName, scenarios);
    const color = SCENARIO_COLORS[scenarios.length % SCENARIO_COLORS.length];
    const clonedAdded = Array.isArray(source.addedProjects)
      ? (JSON.parse(JSON.stringify(source.addedProjects)) as Project[])
      : undefined;
    const cloned: ScenarioVariant = {
      id,
      name: trimmedName,
      ...(trimmedDescription ? { description: trimmedDescription } : {}),
      color,
      overrides: JSON.parse(JSON.stringify(source.overrides)),
      ...(clonedAdded && clonedAdded.length > 0
        ? { addedProjects: clonedAdded }
        : {}),
      appliedChangeIds: []
    };
    commitHistory(`Variante „${trimmedName}“ angelegt`, (prev) => ({
      scenarios: [...prev.scenarios, cloned],
      activeScenarioId: id,
      compareScenarioId: source.id
    }));
    setScenarioModal(null);
    setScenarioView('simulated');
    setNotification({
      type: 'success',
      message: `Neue Variante „${trimmedName}“ aus „${source.name}“ angelegt.`
    });
  };

  const createScenarioVariantWithProjects = (
    rawName: string,
    description: string,
    nextProjects: Project[]
  ) => {
    if (scenarios.length >= MAX_SCENARIOS) return;
    const source = activeScenario;
    const trimmedName = rawName.trim() || 'Neue Variante';
    if (!source) return;
    const baseIds = new Set(baseProjects.map((p) => p.id));
    const nextBaseSlice = nextProjects.filter((p) => baseIds.has(p.id));
    const nextAdded = nextProjects
      .filter((p) => !baseIds.has(p.id) && p.isWhatIf)
      .map((p) => ({ ...p, isWhatIf: true }));
    const id = createScenarioId(trimmedName, scenarios);
    const color = SCENARIO_COLORS[scenarios.length % SCENARIO_COLORS.length];
    const variant: ScenarioVariant = {
      id,
      name: trimmedName,
      description,
      color,
      overrides: computeOverridesFromProjects(baseProjects, nextBaseSlice),
      ...(nextAdded.length > 0 ? { addedProjects: nextAdded } : {}),
      appliedChangeIds: []
    };
    commitHistory(`Variante „${trimmedName}“ angelegt`, (prev) => ({
      scenarios: [...prev.scenarios, variant],
      activeScenarioId: id,
      compareScenarioId: source.id
    }));
    setScenarioView('simulated');
    setActiveView('projects');
    setNotification({
      type: 'success',
      message: `Neue Variante „${trimmedName}“ angelegt und mit „${source.name}“ verglichen.`
    });
  };

  const handleApplyLevelingProposals = (
    proposals: LevelingProposal[],
    target: 'active' | 'new-variant',
    variantName?: string
  ) => {
    if (proposals.length === 0) return;
    const nextProjects = applyLevelingProposals(projects, proposals);
    const touchedIds = new Set<string>();
    proposals.forEach((p) => {
      touchedIds.add(p.projectId);
      p.cascadedChanges.forEach((c) => touchedIds.add(c.projectId));
    });
    setAutoLevelModalOpen(false);
    if (target === 'new-variant') {
      createScenarioVariantWithProjects(
        variantName || 'Entzerrung',
        `Auto-Entzerrung (${proposals.length} Maßnahmen)`,
        nextProjects
      );
      return;
    }
    commitProjectChange(
      `Auto-Entzerrung (${proposals.length} Maßnahmen)`,
      () => nextProjects,
      Array.from(touchedIds)
    );
    setNotification({
      type: 'success',
      message: `${proposals.length} Entlastungsvorschläge in „${
        activeScenario?.name || 'Simuliert'
      }“ übernommen.`,
      undoAction: () => {
        undo();
        setNotification(null);
      }
    });
  };

  const handleApplyAiPatch = (
    items: ValidatedAiPatchItem[],
    target: 'active' | 'new-variant',
    variantName?: string
  ) => {
    if (items.length === 0) return;
    const nextProjects = applyAiPatchItems(projects, items);
    const touchedIds = items.map((i) => i.projectId);
    if (target === 'new-variant') {
      createScenarioVariantWithProjects(
        variantName || 'KI-Vorschlag',
        `KI-Round-Trip (${items.length} Änderungen)`,
        nextProjects
      );
      return;
    }
    commitProjectChange(
      `KI-Vorschlag (${items.length} Änderungen)`,
      () => nextProjects,
      touchedIds
    );
    setActiveView('projects');
    setNotification({
      type: 'success',
      message: `${items.length} KI-Änderungen in „${
        activeScenario?.name || 'Simuliert'
      }“ übernommen.`,
      undoAction: () => {
        undo();
        setNotification(null);
      }
    });
  };

  const handleOpenEditScenarioModal = (scenarioId: string) => {
    if (!scenarios.some((s) => s.id === scenarioId)) return;
    setScenarioModal({ mode: 'edit', scenarioId });
  };

  const handleUpdateScenarioMeta = (
    scenarioId: string,
    rawName: string,
    rawDescription: string
  ) => {
    const trimmedName = rawName.trim();
    if (!trimmedName) return;
    const trimmedDescription = rawDescription.trim();
    commitHistory(`Variante „${trimmedName}“ bearbeitet`, (prev) => ({
      ...prev,
      scenarios: prev.scenarios.map((s) =>
        s.id === scenarioId
          ? {
            ...s,
            name: trimmedName,
            description: trimmedDescription || undefined
          }
          : s
      )
    }));
    setScenarioModal(null);
    setNotification({
      type: 'success',
      message: `Variante „${trimmedName}“ wurde aktualisiert.`
    });
  };

  const handleNavigateView = (
    nextView: AppView,
    afterSwitch?: () => void
  ) => {
    if (
      activeView === 'capacity-config' &&
      nextView !== 'capacity-config' &&
      capacityConfigDirty
    ) {
      if (
        !window.confirm(
          'Es liegen ungespeicherte Änderungen in „Organisation & Kapazitäten“ vor. Wirklich ohne Speichern wechseln?'
        )
      ) {
        return;
      }
      setCapacityConfigDirty(false);
    }
    setActiveView(nextView);
    if (nextView !== 'presentation') {
      setIsPresentationFocus(false);
    }
    afterSwitch?.();
  };

  const scrollToSection = (sectionId: string) => {
    window.setTimeout(() => {
      const el = document.getElementById(sectionId);
      el?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 30);
  };

  const handleDeleteScenario = (scenarioId: string) => {
    if (scenarios.length <= 1) return;
    const deleted = scenarios.find((s) => s.id === scenarioId);
    commitHistory(
      deleted ? `Variante „${deleted.name}“ gelöscht` : 'Variante gelöscht',
      (prev) => {
        const next = prev.scenarios.filter((s) => s.id !== scenarioId);
        if (next.length === 0) return prev;
        return {
          scenarios: next,
          activeScenarioId:
            prev.activeScenarioId === scenarioId
              ? next[0].id
              : prev.activeScenarioId,
          compareScenarioId:
            prev.compareScenarioId === scenarioId ? null : prev.compareScenarioId
        };
      }
    );
    setNotification({
      type: 'success',
      message: deleted
        ? `Variante „${deleted.name}“ wurde gelöscht.`
        : 'Variante wurde gelöscht.',
      undoAction: () => {
        undo();
        setNotification(null);
      }
    });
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
        )}) überschreitet die harte Frist${project.deadlineLabel ? ` „${project.deadlineLabel}“` : ''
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

  const handleOpenProjectDrawer = (
    project: Project,
    tab: ProjectDrawerTab = 'resources'
  ) => {
    setProjectDrawer({ projectId: project.id, initialTab: tab });
  };

  const handleOpenCabNote = (project: Project) => {
    setProjectDrawer({ projectId: project.id, initialTab: 'governance' });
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
        commitProjectChange(
          `${project.key} Status: ${label}`,
          (prev) =>
            prev.map((p) =>
              p.id === projectId
                ? {
                  ...p,
                  status: nextStatus,
                  ...applyCabReasonPatch(p, overrideReason)
                }
                : p
            ),
          [projectId]
        );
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
        commitProjectChange(
          `${project.key} ins Backlog`,
          (prev) =>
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
            ),
          [projectId]
        );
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
          commitProjectChange(
            `Entweder-oder-Gruppe „${project.exclusiveGroup}“ bereinigt`,
            (prev) =>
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
              ),
            peers.map((p) => p.id)
          );
        }
      });
      return;
    }
    const peerIds = new Set(peers.map((p) => p.id));
    commitProjectChange(
      `Entweder-oder-Gruppe „${project.exclusiveGroup}“ bereinigt`,
      (prev) =>
        prev.map((p) => (peerIds.has(p.id) ? { ...p, status: 'paused' } : p)),
      peers.map((p) => p.id)
    );
    setNotification({
      type: 'success',
      message: `${peers.map((p) => p.key).join(', ')} pausiert (Entweder-oder-Gruppe „${project.exclusiveGroup
        }“).`
    });
  };

  const buildRootGuardInfo = (
    project: Project,
    nextEnd: string,
    isDelayed: boolean
  ): { requiresOverride: boolean; warningText: string | null } => {
    const mandatory = isProjectMandatory(project, layers, 'simulated');
    const newlyExceedsDeadline =
      Boolean(project.hardDeadline) &&
      nextEnd > project.hardDeadline! &&
      !(project.endDate && project.endDate > project.hardDeadline!);
    const alreadyOverridden =
      Boolean(project.isOverrideDecision) &&
      Boolean(project.cabDecisionReason?.trim());
    const requiresOverride =
      newlyExceedsDeadline || (mandatory && isDelayed && !alreadyOverridden);
    const warnings: string[] = [];
    if (mandatory && isDelayed) {
      warnings.push(
        'Dieses Vorhaben ist als Pflichtprojekt (Mandatory) geschützt.'
      );
    }
    if (newlyExceedsDeadline && project.hardDeadline) {
      warnings.push(
        `Das neue Enddatum (${formatDateDE(
          nextEnd
        )}) überschreitet die harte Frist${project.deadlineLabel ? ` „${project.deadlineLabel}“` : ''
        } (${formatDateDE(project.hardDeadline)}).`
      );
    }
    return {
      requiresOverride,
      warningText: warnings.length > 0 ? warnings.join(' ') : null
    };
  };

  const handleOpenResolveConflicts = (targetProjectId?: string) => {
    const preview = previewResolveAllConflicts(
      projects,
      layers,
      cascadeMode,
      targetProjectId
    );
    if (preview.changes.length === 0 && preview.cycles.length === 0) {
      setNotification({
        type: 'success',
        message: 'Keine automatisch auflösbaren Terminkonflikte gefunden.'
      });
      return;
    }
    const targetProject = targetProjectId
      ? projects.find((p) => p.id === targetProjectId)
      : undefined;
    setPendingCascade({
      rootProjectId: null,
      rootActionLabel: targetProject
        ? `Terminkonflikt für ${targetProject.key} und Nachfolger auflösen`
        : 'Alle Terminkonflikte im Portfolio auflösen',
      rootRequiresOverride: false,
      rootWarningText: null,
      targetProjectId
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

    if (delta > 0) {
      const cascade = previewCascadeForShift(
        projects,
        projectId,
        nextStart,
        nextEnd,
        layers,
        cascadeMode
      );
      if (cascade.changes.length > 0) {
        const guard = buildRootGuardInfo(project, nextEnd, true);
        setPendingCascade({
          rootProjectId: projectId,
          nextRootStart: nextStart,
          nextRootEnd: nextEnd,
          nextRootShift: nextShift,
          rootActionLabel: `${project.key} um +${delta} Mon. verschieben (${formatDateDE(
            nextStart
          )} – ${formatDateDE(nextEnd)})`,
          rootRequiresOverride: guard.requiresOverride,
          rootWarningText: guard.warningText
        });
        return;
      }
    }

    runWithCabGuard(
      project,
      `Projekt um ${delta > 0 ? `+${delta}` : delta} Monat(e) verschieben (${formatDateDE(
        nextStart
      )} – ${formatDateDE(nextEnd)})`,
      nextEnd,
      delta > 0,
      (overrideReason) => {
        commitProjectChange(
          `${project.key} ${delta > 0 ? `+${delta}` : delta} Mon.`,
          (prev) =>
            prev.map((p) =>
              p.id === projectId
                ? {
                  ...p,
                  startDate: nextStart,
                  endDate: nextEnd,
                  shiftMonths: nextShift,
                  assignments: shiftAssignmentsWithProject(
                    p.assignments,
                    p.startDate,
                    p.endDate,
                    nextStart,
                    nextEnd
                  ),
                  ...applyCabReasonPatch(p, overrideReason)
                }
                : p
            ),
          [projectId]
        );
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
    const exactShift = !project.wasUnscheduled
      ? computeExactMonthShift(
        project.originalStartDate,
        project.originalEndDate,
        startIso,
        endIso
      ) ?? 0
      : 0;

    if (isDelayed) {
      const cascade = previewCascadeForShift(
        projects,
        projectId,
        startIso,
        endIso,
        layers,
        cascadeMode
      );
      if (cascade.changes.length > 0) {
        const guard = buildRootGuardInfo(project, endIso, true);
        setPendingCascade({
          rootProjectId: projectId,
          nextRootStart: startIso,
          nextRootEnd: endIso,
          nextRootShift: exactShift,
          rootActionLabel: `${project.key} auf ${formatDateDE(
            startIso
          )} – ${formatDateDE(endIso)} ändern`,
          rootRequiresOverride: guard.requiresOverride,
          rootWarningText: guard.warningText
        });
        return;
      }
    }

    runWithCabGuard(
      project,
      `Zeitraum ändern auf ${formatDateDE(startIso)} – ${formatDateDE(endIso)}`,
      endIso,
      isDelayed,
      (overrideReason) => {
        commitProjectChange(
          `${project.key} Zeitraum geändert`,
          (prev) =>
            prev.map((p) => {
              if (p.id !== projectId || p.status === 'completed') return p;
              return {
                ...p,
                startDate: startIso,
                endDate: endIso,
                shiftMonths: exactShift,
                assignments: shiftAssignmentsWithProject(
                  p.assignments,
                  p.startDate,
                  p.endDate,
                  startIso,
                  endIso
                ),
                ...applyCabReasonPatch(p, overrideReason)
              };
            }),
          [projectId]
        );
      }
    );
  };

  const handleScheduleFromBacklog = (
    projectId: string,
    startIso: string,
    endIso: string
  ) => {
    const target = projects.find((p) => p.id === projectId);
    commitProjectChange(
      `${target?.key || 'Projekt'} eingeplant`,
      (prev) =>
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
        ),
      [projectId]
    );
  };

  const handleRevertProject = (projectId: string) => {
    const baseProject = baseProjects.find((p) => p.id === projectId);
    if (!baseProject) return;
    commitProjectChange(
      `${baseProject.key} zurückgesetzt`,
      (prev) =>
        prev.map((p) =>
          p.id === projectId
            ? {
                ...baseProject,
                teams: [...baseProject.teams],
                originalTeams: baseProject.originalTeams
                  ? [...baseProject.originalTeams]
                  : [...baseProject.teams],
                assignments: (baseProject.assignments || []).map(cloneAssignment),
                originalAssignments: (baseProject.originalAssignments || []).map(
                  cloneAssignment
                ),
                dependencies: [...baseProject.dependencies],
                requiredSkills: baseProject.requiredSkills
                  ? [...baseProject.requiredSkills]
                  : undefined
              }
            : p
        ),
      [projectId]
    );
  };

  const handleSetMultiTeamPin = (
    projectId: string,
    pinnedTeam: string | null
  ) => {
    const target = projects.find((p) => p.id === projectId);
    commitProjectChange(
      pinnedTeam
        ? `${target?.key || 'Projekt'} Fokus: ${pinnedTeam}`
        : `${target?.key || 'Projekt'} Team-Aufteilung`,
      (prev) =>
        prev.map((p) =>
          p.id === projectId
            ? {
              ...p,
              multiTeamMode: pinnedTeam ? 'single' : 'split',
              pinnedTeam: pinnedTeam || undefined
            }
            : p
        ),
      [projectId]
    );
  };

  const handleCreateWhatIfProject = (newProject: Project) => {
    commitProjectChange(
      `${newProject.key} (What-If) angelegt`,
      (prev) => [...prev, { ...newProject, isWhatIf: true }],
      [newProject.id]
    );
    setCreateProjectModal({ open: false, duplicateFrom: null });
    setScenarioView('simulated');
    setNotification({
      type: 'success',
      message: `What-If-Projekt ${newProject.key} („${newProject.title}“) wurde in „${activeScenario?.name || 'Simuliert'
        }“ angelegt.`
    });
  };

  const handleDeleteWhatIfProject = (projectId: string) => {
    const target = projects.find((p) => p.id === projectId && p.isWhatIf);
    if (!target) return;
    commitProjectChange(
      `${target.key} (What-If) gelöscht`,
      (prev) => prev.filter((p) => p.id !== projectId),
      [projectId]
    );
    if (projectDrawer?.projectId === projectId) {
      setProjectDrawer(null);
    }
    setNotification({
      type: 'success',
      message: `What-If-Projekt ${target.key} wurde entfernt.`,
      undoAction: () => {
        undo();
        setNotification(null);
      }
    });
  };

  const handleResetSimulation = () => {
    const targetId = activeScenario?.id ?? activeScenarioId;
    const scenarioLabel = activeScenario?.name || 'Simuliert';
    commitHistory('Simulation zurückgesetzt', (prev) => ({
      ...prev,
      scenarios: prev.scenarios.map((sc) =>
        sc.id === targetId
          ? {
              ...sc,
              overrides: {},
              addedProjects: undefined,
              appliedChangeIds: []
            }
          : sc
      )
    }));
    setScenarioView('simulated');
    setNotification({
      type: 'success',
      message: `Alle Änderungen in „${scenarioLabel}“ wurden auf den CSV-Ausgangsstand zurückgesetzt.`,
      undoAction: () => {
        undo();
        setNotification(null);
      }
    });
  };

  const handleSaveProjectDrawer = (
    projectId: string,
    payload: ProjectDrawerSavePayload
  ) => {
    const target = projects.find((p) => p.id === projectId);
    commitProjectChange(
      `${target?.key || 'Projekt'} Details gespeichert`,
      (prev) =>
        prev.map((p) => {
          if (p.id !== projectId) return p;
          const nextTeams =
            payload.updatedTeams.length > 0 ? payload.updatedTeams : p.teams;
          const keepPin =
            p.pinnedTeam && nextTeams.includes(p.pinnedTeam)
              ? p.pinnedTeam
              : undefined;
          return {
            ...p,
            teams: nextTeams,
            multiTeamMode: keepPin ? p.multiTeamMode : 'split',
            pinnedTeam: keepPin,
            assignments: payload.assignments.map(cloneAssignment),
            projectLeadId: payload.updatedProjectLeadId,
            effortDays:
              payload.updatedEffortDays !== undefined
                ? payload.updatedEffortDays
                : p.effortDays,
            layer: payload.layer,
            isMandatoryOverride: payload.isMandatoryOverride,
            hardDeadline: payload.hardDeadline,
            deadlineLabel: payload.deadlineLabel,
            exclusiveGroup: payload.exclusiveGroup,
            cabDecisionReason: payload.cabDecisionReason,
            effortProfile: payload.effortProfile,
            requiredSkills: payload.requiredSkills
          };
        }),
      [projectId]
    );
  };

  const handleChangeProjectLayer = (
    projectId: string,
    nextLayer: PortfolioLayer
  ) => {
    const target = projects.find((p) => p.id === projectId);
    commitProjectChange(
      `${target?.key || 'Projekt'} Layer geändert`,
      (prev) =>
        prev.map((p) =>
          p.id === projectId && p.layer !== nextLayer
            ? { ...p, layer: nextLayer }
            : p
        ),
      [projectId]
    );
  };

  const handleQuickAddPerson = (newPerson: PersonCapacity) => {
    const normalizedPerson: PersonCapacity = {
      ...newPerson,
      vacations: normalizeVacationsMap(newPerson.vacations)
    };
    setPeople((prev) => [...prev, normalizedPerson]);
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

  const handleSavePersonVacations = (
    personId: string,
    vacations: Record<string, number>,
    capacityOverrides?: Record<string, PersonMonthlyCapacityOverride>
  ) => {
    const normalized = normalizeVacationsMap(vacations);
    const normalizedOverrides =
      capacityOverrides !== undefined
        ? normalizeCapacityOverridesMap(capacityOverrides)
        : undefined;
    let targetName = '';
    setPeople((prev) =>
      prev.map((p) => {
        if (p.id !== personId) return p;
        targetName = p.name;
        return {
          ...p,
          vacations: normalized,
          ...(normalizedOverrides !== undefined
            ? { capacityOverrides: normalizedOverrides }
            : {})
        };
      })
    );
    setVacationModalPersonId(null);
    setNotification({
      type: 'success',
      message: targetName
        ? `Urlaube / Kapazitäts-Overrides für ${targetName} gespeichert.`
        : 'Urlaube / Abwesenheiten gespeichert.'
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
      handleSelectDepartment('ALL');
    }

    const validPersonIds = new Set(updatedPeople.map((p) => p.id));
    const removedPersonIds = new Set(
      people.filter((p) => !validPersonIds.has(p.id)).map((p) => p.id)
    );
    const hasRemovedPeople = removedPersonIds.size > 0;

    const hasTeamRenames = Object.keys(teamRenames).length > 0;
    const remapProject = (p: Project): Project => {
      const nextTeams: string[] = [];
      p.teams.forEach((t) => {
        const renamed = hasTeamRenames ? teamRenames[t] ?? t : t;
        if (!nextTeams.includes(renamed)) {
          nextTeams.push(renamed);
        }
      });
      const nextOrigTeams: string[] | undefined = p.originalTeams
        ? Array.from(
          new Set(
            p.originalTeams.map((t) =>
              hasTeamRenames ? teamRenames[t] ?? t : t
            )
          )
        )
        : undefined;
      const nextPinned =
        hasTeamRenames && p.pinnedTeam
          ? teamRenames[p.pinnedTeam] ?? p.pinnedTeam
          : p.pinnedTeam;
      const nextLayer = validLayerIds.has(p.layer) ? p.layer : fallbackLayerId;
      const nextOrigLayer = validLayerIds.has(p.originalLayer)
        ? p.originalLayer
        : fallbackLayerId;
      const nextAssignments = hasRemovedPeople
        ? (p.assignments || []).filter((a) => !removedPersonIds.has(a.personId))
        : p.assignments;
      const nextOrigAssignments = hasRemovedPeople
        ? (p.originalAssignments || []).filter(
            (a) => !removedPersonIds.has(a.personId)
          )
        : p.originalAssignments;
      const nextLeadId =
        hasRemovedPeople && p.projectLeadId && removedPersonIds.has(p.projectLeadId)
          ? null
          : p.projectLeadId;
      const nextOrigLeadId =
        hasRemovedPeople &&
        p.originalProjectLeadId &&
        removedPersonIds.has(p.originalProjectLeadId)
          ? null
          : p.originalProjectLeadId;
      const assignmentsChanged =
        hasRemovedPeople &&
        ((nextAssignments?.length ?? 0) !== (p.assignments?.length ?? 0) ||
          (nextOrigAssignments?.length ?? 0) !==
            (p.originalAssignments?.length ?? 0));
      const leadChanged =
        nextLeadId !== p.projectLeadId ||
        nextOrigLeadId !== p.originalProjectLeadId;
      if (
        !hasTeamRenames &&
        nextLayer === p.layer &&
        nextOrigLayer === p.originalLayer &&
        !assignmentsChanged &&
        !leadChanged
      ) {
        return p;
      }
      return {
        ...p,
        teams: nextTeams,
        originalTeams: nextOrigTeams,
        pinnedTeam: nextPinned,
        layer: nextLayer,
        originalLayer: nextOrigLayer,
        assignments: nextAssignments,
        originalAssignments: nextOrigAssignments,
        projectLeadId: nextLeadId,
        originalProjectLeadId: nextOrigLeadId
      };
    };

    setBaseProjects((prev) => prev.map(remapProject));
    replaceHistoryPresent((prev) => ({
      ...prev,
      scenarios: remapScenarioOverridesOnConfigSave(
        prev.scenarios,
        teamRenames,
        validLayerIds,
        fallbackLayerId,
        hasRemovedPeople ? removedPersonIds : undefined
      )
    }));

    if (selectedTeam !== 'ALL') {
      const renamedSelected = teamRenames[selectedTeam] ?? selectedTeam;
      if (updatedTeams.some((t) => t.teamName === renamedSelected)) {
        if (renamedSelected !== selectedTeam) {
          handleSelectTeam(renamedSelected);
        }
      } else {
        handleSelectTeam('ALL');
      }
    }

    if (
      selectedPersonId !== 'ALL' &&
      selectedPersonId !== 'UNASSIGNED' &&
      !updatedPeople.some((p) => p.id === selectedPersonId)
    ) {
      handleSelectPerson('ALL');
    }

    setNotification({
      type: 'success',
      message: hasRemovedPeople
        ? `Einstellungen gespeichert (${updatedLayers.length} Layer, ${updatedTeams.length} Teams, ${updatedPeople.length} Personen). Projektzuweisungen von ${removedPersonIds.size} entfernte${
            removedPersonIds.size === 1 ? 'r Person' : 'n Personen'
          } wurden bereinigt.`
        : `Einstellungen gespeichert (${updatedLayers.length} Layer, ${updatedTeams.length} Teams, ${updatedPeople.length} Personen).`
    });
  };

  const handleExportCapacities = () => {
    const filename = exportCapacitiesJson(
      departments,
      teamCapacities,
      people,
      layers,
      holidays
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
    importedHolidays: string[] | undefined,
    mode: CapacityImportMode,
    fileName: string
  ) => {
    const referencedTeamSet = new Set<string>();
    const referencedLayerSet = new Set<string>();
    const collectRefs = (p: Project) => {
      p.teams.forEach((t) => referencedTeamSet.add(t));
      (p.originalTeams || []).forEach((t) => referencedTeamSet.add(t));
      referencedLayerSet.add(p.layer);
      referencedLayerSet.add(p.originalLayer);
    };
    baseProjects.forEach(collectRefs);
    scenarios.forEach((sc) => {
      Object.values(sc.overrides).forEach((patch) => {
        if (patch.teams) patch.teams.forEach((t) => referencedTeamSet.add(t));
        if (patch.pinnedTeam) referencedTeamSet.add(patch.pinnedTeam);
        if (patch.layer) referencedLayerSet.add(patch.layer);
      });
      (sc.addedProjects || []).forEach(collectRefs);
    });
    const referencedTeamNames = Array.from(referencedTeamSet);
    const referencedLayerIds = Array.from(referencedLayerSet);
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
    if (importedHolidays !== undefined) {
      setHolidays(normalizeHolidaysList(importedHolidays));
    }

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
      handleSelectDepartment('ALL');
    }

    if (
      selectedTeam !== 'ALL' &&
      !merged.teams.some((t) => t.teamName === selectedTeam)
    ) {
      handleSelectTeam('ALL');
    }
    if (
      selectedPersonId !== 'ALL' &&
      selectedPersonId !== 'UNASSIGNED' &&
      !merged.people.some((p) => p.id === selectedPersonId)
    ) {
      handleSelectPerson('ALL');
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
      horizonStartMonth: horizonStartMonth || undefined,
      holidays,
      projects: baseProjects,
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
      scenarios,
      activeScenarioId: activeScenario?.id ?? activeScenarioId,
      compareScenarioId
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
    const init = buildInitialScenarioState(
      loaded.projects,
      loaded.scenarios,
      loaded.activeScenarioId,
      loaded.compareScenarioId
    );
    setBaseProjects(init.baseProjects);
    resetHistory({
      scenarios: init.scenarios,
      activeScenarioId: init.activeScenarioId,
      compareScenarioId: init.compareScenarioId
    });
    setLayers(loaded.layers ?? DEFAULT_LAYERS.map((l) => ({ ...l })));
    setDepartments(loaded.departments ?? DEFAULT_DEPARTMENTS);
    setTeamCapacities(loaded.teamCapacities);
    setPeople(loaded.people ?? []);
    setDatasetName(loaded.datasetName);
    setIsDemo(loaded.isDemo);
    setHorizonMonths(loaded.horizonMonths);
    setHorizonStartMonth(loaded.horizonStartMonth ?? '');
    setHolidays(normalizeHolidaysList(loaded.holidays ?? []));
    applyFilterState({
      selectedDepartmentId: loaded.selectedDepartmentId ?? 'ALL',
      selectedTeam: loaded.selectedTeam ?? 'ALL',
      selectedPersonId: loaded.selectedPersonId ?? 'ALL',
      selectedResourceType: loaded.selectedResourceType ?? 'ALL',
      selectedLayer: loaded.selectedLayer ?? 'ALL'
    });
    setScenarioView(loaded.scenarioView ?? 'simulated');
    setJiraBaseUrl(loaded.jiraBaseUrl ?? '');
    setCsvModalOpen(false);
    setPendingCsvFile(null);
    setActiveView('projects');
    setProjectDrawer(null);
    setNotification({
      type: 'success',
      message: `Szenario geladen: ${loaded.datasetName} (${loaded.projects.length} Projekte, ${init.scenarios.length} Variante(n))`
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

  const filterProjectsForScope = useCallback(
    (sourceProjects: Project[], mode: ScenarioView) =>
      sourceProjects.filter((p) => {
        if (
          selectedLayer !== 'ALL' &&
          getProjectLayerForMode(p, mode) !== selectedLayer
        ) {
          return false;
        }

        if (selectedPersonId !== 'ALL' && selectedPersonId !== 'UNASSIGNED') {
          const isAssigned = getProjectAssignmentsForMode(p, mode).some(
            (a) => a.personId === selectedPersonId && a.effortDays > 0
          );
          const isLead = getProjectLeadIdForMode(p, mode) === selectedPersonId;
          return isAssigned || isLead;
        }

        if (selectedPersonId === 'UNASSIGNED') {
          if (selectedResourceType === 'external') return false;
          const unassigned = getUnassignedProjectEffort(p, mode);
          if (unassigned <= 0.1) return false;
          if (selectedTeam !== 'ALL') {
            return getEffectiveTeams(p, mode).includes(selectedTeam);
          }
          if (selectedDepartmentId !== 'ALL') {
            return (
              getProjectEffortForFilter(
                p,
                people,
                'ALL',
                'UNASSIGNED',
                mode,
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
              mode,
              selectedResourceType,
              selectedDepartmentId,
              teamCapacities
            ) > 0 ||
            (selectedResourceType === 'ALL' &&
              selectedDepartmentId === 'ALL' &&
              getEffectiveTeams(p, mode).includes(selectedTeam));
          return matchesTeam;
        }

        if (selectedResourceType !== 'ALL' || selectedDepartmentId !== 'ALL') {
          return (
            getProjectEffortForFilter(
              p,
              people,
              'ALL',
              'ALL',
              mode,
              selectedResourceType,
              selectedDepartmentId,
              teamCapacities
            ) > 0
          );
        }
        return true;
      }),
    [
      teamCapacities,
      people,
      selectedDepartmentId,
      selectedTeam,
      selectedPersonId,
      selectedResourceType,
      selectedLayer
    ]
  );

  // Filter projects for table & backlog according to selected Team, Person and Layer
  const filteredProjects = useMemo(
    () => filterProjectsForScope(projects, scenarioView),
    [filterProjectsForScope, projects, scenarioView]
  );

  const unscheduledProjects = useMemo(() => {
    return filteredProjects.filter((p) => {
      if (scenarioView === 'original' && p.isWhatIf) return false;
      const dates = getProjectDatesForMode(p, scenarioView);
      const status = scenarioView === 'original' ? p.originalStatus : p.status;
      return (!dates.startDate || !dates.endDate) && status !== 'completed';
    });
  }, [filteredProjects, scenarioView]);

  const scheduledProjects = useMemo(() => {
    return filteredProjects.filter((p) => {
      if (scenarioView === 'original' && p.isWhatIf) return false;
      const dates = getProjectDatesForMode(p, scenarioView);
      return Boolean(dates.startDate && dates.endDate);
    });
  }, [filteredProjects, scenarioView]);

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
        layers,
        calcOptions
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
      selectedResourceType,
      calcOptions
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
        layers,
        calcOptions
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
      selectedResourceType,
      calcOptions
    ]
  );

  const compareSeries = useMemo(() => {
    if (!compareScenario) return null;
    const compProjects = materializeProjectsForScenario(
      baseProjects,
      compareScenario
    );
    return calculateMonthlySeries(
      compProjects,
      teamCapacities,
      months,
      selectedTeam,
      selectedLayer,
      'simulated',
      people,
      selectedPersonId,
      selectedResourceType,
      selectedDepartmentId,
      layers,
      calcOptions
    );
  }, [
    compareScenario,
    baseProjects,
    teamCapacities,
    months,
    selectedTeam,
    selectedLayer,
    people,
    selectedPersonId,
    selectedResourceType,
    selectedDepartmentId,
    layers,
    calcOptions
  ]);

  const chartSeries = useMemo(() => {
    const activeSeries =
      scenarioView === 'original' ? originalSeries : simulatedSeries;
    return activeSeries.map((pt, i) => ({
      ...pt,
      originalTotalDemand: originalSeries[i]?.totalDemand ?? 0,
      compareTotalDemand: compareSeries ? compareSeries[i]?.totalDemand : undefined
    }));
  }, [scenarioView, originalSeries, simulatedSeries, compareSeries]);

  const conflictsMap = useMemo(
    () => detectDependencyConflicts(projects, scenarioView),
    [projects, scenarioView]
  );

  const simulatedConflictsMap = useMemo(
    () => detectDependencyConflicts(projects, 'simulated'),
    [projects]
  );

  const handleBuildAnonymizedExport = useCallback(
    (options: AnonymizedExportOptions) =>
      buildAnonymizedPlanExport({
        projects,
        departments,
        teamCapacities,
        people,
        layers,
        months,
        horizonMonths,
        options,
        conflictsMap:
          options.mode === 'simulated'
            ? simulatedConflictsMap
            : detectDependencyConflicts(projects, 'original'),
        calcOptions
      }),
    [
      projects,
      departments,
      teamCapacities,
      people,
      layers,
      months,
      horizonMonths,
      simulatedConflictsMap,
      calcOptions
    ]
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

  const simulatedExternalBudget = useMemo(
    () =>
      calculateExternalBudgetSummary({
        projects: filteredProjects,
        people,
        months,
        mode: 'simulated',
        layerFilter: selectedLayer,
        teamFilter: selectedTeam,
        personFilter: selectedPersonId,
        resourceTypeFilter: selectedResourceType,
        departmentFilter: selectedDepartmentId,
        teamCapacities,
        calcOptions
      }),
    [
      filteredProjects,
      people,
      months,
      selectedLayer,
      selectedTeam,
      selectedPersonId,
      selectedResourceType,
      selectedDepartmentId,
      teamCapacities,
      calcOptions
    ]
  );

  const originalExternalBudget = useMemo(
    () =>
      calculateExternalBudgetSummary({
        projects: filteredProjects,
        people,
        months,
        mode: 'original',
        layerFilter: selectedLayer,
        teamFilter: selectedTeam,
        personFilter: selectedPersonId,
        resourceTypeFilter: selectedResourceType,
        departmentFilter: selectedDepartmentId,
        teamCapacities,
        calcOptions
      }),
    [
      filteredProjects,
      people,
      months,
      selectedLayer,
      selectedTeam,
      selectedPersonId,
      selectedResourceType,
      selectedDepartmentId,
      teamCapacities,
      calcOptions
    ]
  );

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
        governanceWarningsMap,
        {
          externalCostEur: simulatedExternalBudget.totalCostEur,
          originalExternalCostEur: originalExternalBudget.totalCostEur,
          hasExternalDayRates:
            simulatedExternalBudget.hasExternalDayRates ||
            originalExternalBudget.hasExternalDayRates
        }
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
      governanceWarningsMap,
      simulatedExternalBudget,
      originalExternalBudget
    ]
  );

  const simulatedAllSeries = useMemo(
    () =>
      calculateMonthlySeries(
        projects,
        teamCapacities,
        months,
        'ALL',
        'ALL',
        'simulated',
        people,
        'ALL',
        'ALL',
        'ALL',
        layers,
        calcOptions
      ),
    [projects, teamCapacities, months, people, layers, calcOptions]
  );

  const originalAllSeries = useMemo(
    () =>
      calculateMonthlySeries(
        projects,
        teamCapacities,
        months,
        'ALL',
        'ALL',
        'original',
        people,
        'ALL',
        'ALL',
        'ALL',
        layers,
        calcOptions
      ),
    [projects, teamCapacities, months, people, layers, calcOptions]
  );

  const simulatedAllKpis = useMemo(
    () =>
      computeKpis(
        simulatedAllSeries,
        originalAllSeries,
        projects,
        simulatedConflictsMap,
        months,
        people,
        'ALL',
        'ALL',
        'ALL',
        'ALL',
        teamCapacities,
        simulatedGovernanceWarningsMap
      ),
    [
      simulatedAllSeries,
      originalAllSeries,
      projects,
      simulatedConflictsMap,
      months,
      people,
      teamCapacities,
      simulatedGovernanceWarningsMap
    ]
  );

  const scenarioComparisonRows = useMemo<ScenarioComparisonRow[]>(() => {
    const filteredBase = filterProjectsForScope(baseProjects, 'original');
    const originalConflicts = detectDependencyConflicts(baseProjects, 'original');
    const originalGov = detectGovernanceWarnings(baseProjects, 'original');
    const baseOrigBudget = calculateExternalBudgetSummary({
      projects: filteredBase,
      people,
      months,
      mode: 'original',
      layerFilter: selectedLayer,
      teamFilter: selectedTeam,
      personFilter: selectedPersonId,
      resourceTypeFilter: selectedResourceType,
      departmentFilter: selectedDepartmentId,
      teamCapacities,
      calcOptions
    });
    const originalRow: ScenarioComparisonRow = {
      id: '__ORIGINAL__',
      name: 'Original (CSV-Stand)',
      description: 'Unveränderter Ausgangsstand aus CSV/Demo',
      color: '#64748b',
      isOriginal: true,
      isActive: scenarioView === 'original',
      isCompared: false,
      kpis: computeKpis(
        originalSeries,
        originalSeries,
        filteredBase,
        originalConflicts,
        months,
        people,
        selectedTeam,
        selectedPersonId,
        selectedResourceType,
        selectedDepartmentId,
        teamCapacities,
        originalGov,
        {
          externalCostEur: baseOrigBudget.totalCostEur,
          originalExternalCostEur: baseOrigBudget.totalCostEur,
          hasExternalDayRates: baseOrigBudget.hasExternalDayRates
        }
      ),
      overridesCount: 0
    };

    const variantRows: ScenarioComparisonRow[] = scenarios.map((sc) => {
      const scProjects = materializeProjectsForScenario(baseProjects, sc);
      const filteredScProjects = filterProjectsForScope(scProjects, 'simulated');
      const scSeries = calculateMonthlySeries(
        scProjects,
        teamCapacities,
        months,
        selectedTeam,
        selectedLayer,
        'simulated',
        people,
        selectedPersonId,
        selectedResourceType,
        selectedDepartmentId,
        layers,
        calcOptions
      );
      const scConflicts = detectDependencyConflicts(scProjects, 'simulated');
      const scGov = detectGovernanceWarnings(scProjects, 'simulated');
      const scBudget = calculateExternalBudgetSummary({
        projects: filteredScProjects,
        people,
        months,
        mode: 'simulated',
        layerFilter: selectedLayer,
        teamFilter: selectedTeam,
        personFilter: selectedPersonId,
        resourceTypeFilter: selectedResourceType,
        departmentFilter: selectedDepartmentId,
        teamCapacities,
        calcOptions
      });
      const scKpis = computeKpis(
        scSeries,
        originalSeries,
        filteredScProjects,
        scConflicts,
        months,
        people,
        selectedTeam,
        selectedPersonId,
        selectedResourceType,
        selectedDepartmentId,
        teamCapacities,
        scGov,
        {
          externalCostEur: scBudget.totalCostEur,
          originalExternalCostEur: baseOrigBudget.totalCostEur,
          hasExternalDayRates:
            scBudget.hasExternalDayRates || baseOrigBudget.hasExternalDayRates
        }
      );
      const overridesCount = filteredScProjects.filter(
        (p) => p.isOverrideDecision
      ).length;
      return {
        id: sc.id,
        name: sc.name,
        description: sc.description,
        color: sc.color,
        isActive: scenarioView === 'simulated' && sc.id === activeScenario?.id,
        isCompared: sc.id === compareScenario?.id,
        kpis: scKpis,
        overridesCount
      };
    });

    return [originalRow, ...variantRows];
  }, [
    baseProjects,
    filterProjectsForScope,
    scenarios,
    activeScenario?.id,
    compareScenario?.id,
    scenarioView,
    originalSeries,
    months,
    people,
    teamCapacities,
    selectedDepartmentId,
    selectedTeam,
    selectedPersonId,
    selectedResourceType,
    selectedLayer,
    layers,
    calcOptions
  ]);

  const activeCascadePreview = useMemo(() => {
    if (!pendingCascade) return null;
    if (
      pendingCascade.rootProjectId &&
      pendingCascade.nextRootStart &&
      pendingCascade.nextRootEnd
    ) {
      return previewCascadeForShift(
        projects,
        pendingCascade.rootProjectId,
        pendingCascade.nextRootStart,
        pendingCascade.nextRootEnd,
        layers,
        cascadeMode
      );
    }
    return previewResolveAllConflicts(
      projects,
      layers,
      cascadeMode,
      pendingCascade.targetProjectId
    );
  }, [pendingCascade, projects, layers, cascadeMode]);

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
        selectedResourceType,
        calcOptions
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
      selectedResourceType,
      calcOptions
    ]
  );

  const teamSummaries = useMemo(
    () =>
      calculateTeamLoadSummaries(
        projects,
        departments,
        teamCapacities,
        people,
        months,
        selectedLayer,
        scenarioView,
        selectedResourceType,
        selectedDepartmentId,
        calcOptions
      ),
    [
      projects,
      departments,
      teamCapacities,
      people,
      months,
      selectedLayer,
      scenarioView,
      selectedResourceType,
      selectedDepartmentId,
      calcOptions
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
        teamCapacities,
        calcOptions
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
      teamCapacities,
      calcOptions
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
        'ALL',
        'ALL',
        'ALL',
        teamCapacities,
        calcOptions
      ),
    [projects, people, months, teamCapacities, calcOptions]
  );

  const allPersonOriginalSummaries = useMemo(
    () =>
      calculatePersonLoadSummaries(
        projects,
        people,
        months,
        'ALL',
        'original',
        'ALL',
        'ALL',
        'ALL',
        teamCapacities,
        calcOptions
      ),
    [projects, people, months, teamCapacities, calcOptions]
  );

  const skillGapSummaries = useMemo(
    () =>
      calculateSkillGapSummaries(
        projects,
        people,
        months,
        selectedLayer,
        scenarioView,
        calcOptions,
        {
          teamFilter: selectedTeam,
          personFilter: selectedPersonId,
          resourceTypeFilter: selectedResourceType,
          departmentFilter: selectedDepartmentId,
          teamCapacities
        }
      ),
    [
      projects,
      people,
      months,
      selectedLayer,
      scenarioView,
      calcOptions,
      selectedTeam,
      selectedPersonId,
      selectedResourceType,
      selectedDepartmentId,
      teamCapacities
    ]
  );

  const skillRiskCount = useMemo(
    () =>
      skillGapSummaries.filter(
        (s) =>
          s.isMissingSkill ||
          s.isSinglePointOfFailure ||
          s.overloadedMonthsCount > 0
      ).length,
    [skillGapSummaries]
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
      if (selectedTeam !== 'ALL' && !getEffectiveTeams(p, scenarioView).includes(selectedTeam)) {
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
    const seenByTeam = new Map<string, Set<string>>();
    const addProjectTeam = (team: string, projectId: string) => {
      let set = seenByTeam.get(team);
      if (!set) {
        set = new Set();
        seenByTeam.set(team, set);
      }
      set.add(projectId);
    };
    baseProjects.forEach((p) => {
      p.teams.forEach((t) => addProjectTeam(t, p.id));
      (p.originalTeams || []).forEach((t) => addProjectTeam(t, p.id));
    });
    scenarios.forEach((sc) => {
      Object.entries(sc.overrides).forEach(([pid, patch]) => {
        (patch.teams || []).forEach((t) => addProjectTeam(t, pid));
        if (patch.pinnedTeam) addProjectTeam(patch.pinnedTeam, pid);
      });
      (sc.addedProjects || []).forEach((p) => {
        p.teams.forEach((t) => addProjectTeam(t, p.id));
        (p.originalTeams || []).forEach((t) => addProjectTeam(t, p.id));
      });
    });
    seenByTeam.forEach((set, team) => {
      counts[team] = set.size;
    });
    return counts;
  }, [baseProjects, scenarios]);

  const projectCountByLayer = useMemo(() => {
    const counts: Record<string, number> = {};
    const seenByLayer = new Map<string, Set<string>>();
    const addProjectLayer = (layerId: string, projectId: string) => {
      let set = seenByLayer.get(layerId);
      if (!set) {
        set = new Set();
        seenByLayer.set(layerId, set);
      }
      set.add(projectId);
    };
    baseProjects.forEach((p) => {
      addProjectLayer(p.layer, p.id);
      addProjectLayer(p.originalLayer, p.id);
    });
    scenarios.forEach((sc) => {
      Object.entries(sc.overrides).forEach(([pid, patch]) => {
        if (patch.layer) addProjectLayer(patch.layer, pid);
      });
      (sc.addedProjects || []).forEach((p) => {
        addProjectLayer(p.layer, p.id);
        addProjectLayer(p.originalLayer, p.id);
      });
    });
    seenByLayer.forEach((set, layerId) => {
      counts[layerId] = set.size;
    });
    return counts;
  }, [baseProjects, scenarios]);

  const assignedProjectsByPersonId = useMemo(() => {
    const byPerson = new Map<
      string,
      Map<
        string,
        {
          projectId: string;
          key: string;
          title: string;
          effortDays: number;
          isAssignee: boolean;
          isProjectLead: boolean;
          isWhatIf: boolean;
          inBase: boolean;
          scenarioNames: Set<string>;
        }
      >
    >();
    const baseById = new Map<string, Project>();
    baseProjects.forEach((p) => baseById.set(p.id, p));

    const ensureEntry = (
      personId: string,
      project: { id: string; key: string; title: string; isWhatIf?: boolean },
      sourceScenarioName?: string
    ) => {
      let personMap = byPerson.get(personId);
      if (!personMap) {
        personMap = new Map();
        byPerson.set(personId, personMap);
      }
      let entry = personMap.get(project.id);
      if (!entry) {
        entry = {
          projectId: project.id,
          key: project.key,
          title: project.title,
          effortDays: 0,
          isAssignee: false,
          isProjectLead: false,
          isWhatIf: Boolean(project.isWhatIf),
          inBase: !sourceScenarioName,
          scenarioNames: new Set()
        };
        personMap.set(project.id, entry);
      }
      if (sourceScenarioName) {
        entry.scenarioNames.add(sourceScenarioName);
      } else {
        entry.inBase = true;
      }
      return entry;
    };

    const collectProject = (p: Project, sourceScenarioName?: string) => {
      (p.assignments || []).forEach((a) => {
        if (a.effortDays > 0) {
          const entry = ensureEntry(a.personId, p, sourceScenarioName);
          entry.isAssignee = true;
          entry.effortDays = Math.max(entry.effortDays, a.effortDays);
        }
      });
      (p.originalAssignments || []).forEach((a) => {
        if (a.effortDays > 0) {
          const entry = ensureEntry(a.personId, p, sourceScenarioName);
          entry.isAssignee = true;
          entry.effortDays = Math.max(entry.effortDays, a.effortDays);
        }
      });
      if (p.projectLeadId) {
        const entry = ensureEntry(p.projectLeadId, p, sourceScenarioName);
        entry.isProjectLead = true;
      }
      if (p.originalProjectLeadId) {
        const entry = ensureEntry(p.originalProjectLeadId, p, sourceScenarioName);
        entry.isProjectLead = true;
      }
    };

    baseProjects.forEach((p) => collectProject(p));
    scenarios.forEach((sc) => {
      Object.entries(sc.overrides).forEach(([projectId, patch]) => {
        const base = baseById.get(projectId);
        if (!base) return;
        (patch.assignments || []).forEach((a) => {
          if (a.effortDays > 0) {
            const entry = ensureEntry(a.personId, base, sc.name);
            entry.isAssignee = true;
            entry.effortDays = Math.max(entry.effortDays, a.effortDays);
          }
        });
        if (patch.projectLeadId) {
          const entry = ensureEntry(patch.projectLeadId, base, sc.name);
          entry.isProjectLead = true;
        }
      });
      (sc.addedProjects || []).forEach((p) => collectProject(p, sc.name));
    });

    const result: Record<string, PersonAssignedProjectInfo[]> = {};
    byPerson.forEach((projMap, personId) => {
      result[personId] = Array.from(projMap.values())
        .map((e) => ({
          projectId: e.projectId,
          key: e.key,
          title: e.title,
          ...(e.effortDays > 0 ? { effortDays: e.effortDays } : {}),
          isAssignee: e.isAssignee,
          isProjectLead: e.isProjectLead,
          ...(e.isWhatIf ? { isWhatIf: true } : {}),
          ...(!e.inBase && e.scenarioNames.size > 0
            ? { scenarioNames: Array.from(e.scenarioNames) }
            : {})
        }))
        .sort((a, b) => a.key.localeCompare(b.key, 'de'));
    });
    return result;
  }, [baseProjects, scenarios]);

  const assignedPersonIds = useMemo(
    () => Object.keys(assignedProjectsByPersonId),
    [assignedProjectsByPersonId]
  );

  const drawerProject = useMemo(
    () =>
      projectDrawer
        ? projects.find((p) => p.id === projectDrawer.projectId) || null
        : null,
    [projects, projectDrawer]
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

  const handleClearAllFilters = resetAllFilters;

  const overloadedDeptsCount = useMemo(
    () => departmentSummaries.filter((d) => d.overloadedMonthsCount > 0).length,
    [departmentSummaries]
  );

  const overloadedTeamsCount = useMemo(
    () => teamSummaries.filter((t) => t.overloadedMonthsCount > 0).length,
    [teamSummaries]
  );

  const activeMonthBreakdown = useMemo(() => {
    if (!bottleneckDrilldown) return null;
    const monthBucket = months.find(
      (m) => m.key === bottleneckDrilldown.monthKey
    );
    if (!monthBucket) return null;
    return calculateMonthProjectBreakdown({
      projects,
      teamCapacities,
      people,
      monthBucket,
      scope: {
        kind: bottleneckDrilldown.kind,
        id: bottleneckDrilldown.id,
        teamFilter: bottleneckDrilldown.teamFilter,
        departmentFilter: bottleneckDrilldown.departmentFilter,
        label: bottleneckDrilldown.label
      },
      layerFilter: selectedLayer,
      mode: scenarioView,
      resourceTypeFilter: selectedResourceType,
      calcOptions
    });
  }, [
    bottleneckDrilldown,
    months,
    projects,
    teamCapacities,
    people,
    selectedLayer,
    scenarioView,
    selectedResourceType,
    calcOptions
  ]);

  const overloadedPeopleCount = useMemo(
    () => personSummaries.filter((p) => p.overloadedMonthsCount > 0).length,
    [personSummaries]
  );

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
              onChangeView={(view) => handleNavigateView(view)}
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
              horizonStartMonth={horizonStartMonth}
              onChangeHorizonStartMonth={(m) => setHorizonStartMonth(m ?? '')}
              scenarioView={scenarioView}
              onChangeScenarioView={setScenarioView}
              scenarios={scenarios}
              activeScenarioId={activeScenario?.id}
              onSelectScenario={handleSelectScenario}
              onCloneScenario={handleOpenCreateScenarioModal}
              onEditScenario={handleOpenEditScenarioModal}
              compareScenarioId={compareScenarioId}
              onSelectCompareScenario={handleSelectCompareScenario}
              hasChanges={hasChanges}
              modifiedCount={modifiedProjects.length}
              openChangesCount={openChangesCount}
              canUndo={canUndo}
              canRedo={canRedo}
              undoLabel={undoLabel}
              redoLabel={redoLabel}
              onUndo={undo}
              onRedo={redo}
              onResetSimulation={handleResetSimulation}
              onClearAllFilters={handleClearAllFilters}
              onOpenDataTab={() => handleNavigateView('data')}
              onOpenHelp={() => setHelpModalOpen(true)}
            />
          )}

          <main
            className={`mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6 ${activeView === 'presentation' && isPresentationFocus
              ? 'max-w-[1600px]'
              : 'max-w-7xl'
              }`}
          >
            {activeView === 'projects' ? (
              <>
                {/* Zone 1: Compact KPIs */}
                <KpiCards
                  kpis={kpis}
                  scenarioView={scenarioView}
                  compact
                  onClickOverloaded={() => scrollToSection('capacity-chart-section')}
                  onClickPaused={() => {
                    setProjectPanelTab('scheduled');
                    const pausedCount =
                      scenarioView === 'original'
                        ? kpis.originalPausedProjectsCount ?? 0
                        : kpis.pausedProjectsCount;
                    const stoppedCount =
                      scenarioView === 'original'
                        ? kpis.originalStoppedProjectsCount ?? 0
                        : kpis.stoppedProjectsCount;
                    setTableQuickFilter(
                      pausedCount > 0
                        ? 'paused'
                        : stoppedCount > 0
                        ? 'stopped'
                        : 'all'
                    );
                    scrollToSection('projects-table-section');
                  }}
                  onClickChanges={() => {
                    if (
                      kpis.totalConflictsCount > 0 ||
                      kpis.governanceWarningsCount > 0
                    ) {
                      setProjectPanelTab('scheduled');
                      setTableQuickFilter('conflicts');
                      scrollToSection('projects-table-section');
                    } else if (
                      scenarioView === 'simulated' &&
                      kpis.modifiedProjectsCount > 0
                    ) {
                      handleNavigateView('changes');
                    }
                  }}
                />

                {/* Zone 2: Projects & Backlog */}
                <section
                  id="projects-table-section"
                  className="scroll-mt-32 bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden"
                >
                  <div className="px-4 py-2.5 border-b border-slate-200 bg-slate-50/70 flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setProjectPanelTab('scheduled')}
                      className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                        projectPanelTab === 'scheduled'
                          ? 'bg-white text-slate-900 shadow-sm border border-slate-200'
                          : 'text-slate-600 hover:text-slate-900 hover:bg-white/60 border border-transparent'
                      }`}
                    >
                      <CalendarRange className="w-3.5 h-3.5 text-blue-600" />
                      Geplante Projekte
                      <span className="px-1.5 py-0.5 rounded-full bg-slate-200/70 text-slate-600 text-[10px] font-semibold tabular-nums">
                        {scheduledProjects.length}
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setProjectPanelTab('backlog')}
                      className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                        projectPanelTab === 'backlog'
                          ? 'bg-white text-slate-900 shadow-sm border border-slate-200'
                          : 'text-slate-600 hover:text-slate-900 hover:bg-white/60 border border-transparent'
                      }`}
                    >
                      <Inbox className="w-3.5 h-3.5 text-amber-600" />
                      Backlog
                      <span
                        className={`px-1.5 py-0.5 rounded-full text-[10px] font-semibold tabular-nums ${
                          unscheduledProjects.length > 0
                            ? 'bg-amber-100 text-amber-800'
                            : 'bg-slate-200/70 text-slate-600'
                        }`}
                      >
                        {unscheduledProjects.length}
                      </span>
                    </button>
                  </div>

                  {projectPanelTab === 'scheduled' ? (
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
                      onOpenProjectDrawer={handleOpenProjectDrawer}
                      onPauseExclusivePeers={handlePauseExclusivePeers}
                      onResolveDependencyConflicts={handleOpenResolveConflicts}
                      onOpenCreateProject={() =>
                        setCreateProjectModal({ open: true, duplicateFrom: null })
                      }
                      onDuplicateProject={(project) =>
                        setCreateProjectModal({ open: true, duplicateFrom: project })
                      }
                      onDeleteWhatIfProject={handleDeleteWhatIfProject}
                      quickFilter={tableQuickFilter}
                      onChangeQuickFilter={setTableQuickFilter}
                      searchQuery={tableSearchQuery}
                      onChangeSearchQuery={setTableSearchQuery}
                      embedded
                    />
                  ) : (
                    <UnscheduledBacklog
                      projects={unscheduledProjects}
                      layers={layers}
                      people={people}
                      months={months}
                      readOnly={scenarioView === 'original'}
                      onScheduleProject={handleScheduleFromBacklog}
                      onOpenProjectDrawer={handleOpenProjectDrawer}
                      onChangeLayer={handleChangeProjectLayer}
                      onOpenCreateProject={() =>
                        setCreateProjectModal({
                          open: true,
                          duplicateFrom: null
                        })
                      }
                      onDeleteWhatIfProject={handleDeleteWhatIfProject}
                      embedded
                    />
                  )}
                </section>

                {/* Zone 3: Capacity Chart */}
                <div id="capacity-chart-section" className="scroll-mt-32">
                <CapacityChart
                  data={chartSeries}
                  layers={layers}
                  layerMix={layerMix}
                  scenarioView={scenarioView}
                  scopeLabel={chartScopeLabel}
                  hasChanges={hasChanges}
                  compareScenarioLabel={compareScenario?.name ?? null}
                  compareScenarioColor={compareScenario?.color}
                  collapsible
                  onOpenAutoLevel={() => setAutoLevelModalOpen(true)}
                  onSelectMonth={(monthKey) => {
                    if (selectedPersonId === 'UNASSIGNED') {
                      setBottleneckDrilldown({
                        kind: 'unassigned',
                        teamFilter: selectedTeam !== 'ALL' ? selectedTeam : undefined,
                        departmentFilter:
                          selectedDepartmentId !== 'ALL'
                            ? selectedDepartmentId
                            : undefined,
                        label: chartScopeLabel,
                        monthKey
                      });
                    } else if (
                      selectedPersonId !== 'ALL'
                    ) {
                      const p = people.find((item) => item.id === selectedPersonId);
                      setBottleneckDrilldown({
                        kind: 'person',
                        id: selectedPersonId,
                        label: p?.name || chartScopeLabel,
                        monthKey
                      });
                    } else if (selectedTeam !== 'ALL') {
                      setBottleneckDrilldown({
                        kind: 'team',
                        id: selectedTeam,
                        label: selectedTeam,
                        monthKey
                      });
                    } else if (selectedDepartmentId !== 'ALL') {
                      setBottleneckDrilldown({
                        kind: 'department',
                        id: selectedDepartmentId,
                        label: chartScopeLabel,
                        monthKey
                      });
                    } else {
                      setBottleneckDrilldown({
                        kind: 'all',
                        label: chartScopeLabel,
                        monthKey
                      });
                    }
                  }}
                />
                </div>

                {/* Zone 3: Unified Analysis Tab Container */}
                <section className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
                  <div className="px-4 py-2.5 border-b border-slate-200 bg-slate-50/70 flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setAnalysisTab('departments')}
                      className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${analysisTab === 'departments'
                        ? 'bg-white text-slate-900 shadow-sm border border-slate-200'
                        : 'text-slate-600 hover:text-slate-900 hover:bg-white/60 border border-transparent'
                        }`}
                    >
                      <Building2 className="w-3.5 h-3.5 text-violet-600" />
                      Abteilungen
                      {overloadedDeptsCount > 0 ? (
                        <span className="px-1.5 py-0.5 rounded-full bg-red-100 text-red-700 text-[10px] font-bold tabular-nums">
                          {overloadedDeptsCount} überlastet
                        </span>
                      ) : (
                        <span className="px-1.5 py-0.5 rounded-full bg-slate-200/70 text-slate-600 text-[10px] font-semibold tabular-nums">
                          {departmentSummaries.length}
                        </span>
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={() => setAnalysisTab('teams')}
                      className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${analysisTab === 'teams'
                        ? 'bg-white text-slate-900 shadow-sm border border-slate-200'
                        : 'text-slate-600 hover:text-slate-900 hover:bg-white/60 border border-transparent'
                        }`}
                    >
                      <Layers className="w-3.5 h-3.5 text-blue-600" />
                      Teams
                      {overloadedTeamsCount > 0 ? (
                        <span className="px-1.5 py-0.5 rounded-full bg-red-100 text-red-700 text-[10px] font-bold tabular-nums">
                          {overloadedTeamsCount} überlastet
                        </span>
                      ) : (
                        <span className="px-1.5 py-0.5 rounded-full bg-slate-200/70 text-slate-600 text-[10px] font-semibold tabular-nums">
                          {teamSummaries.length}
                        </span>
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={() => setAnalysisTab('people')}
                      className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${analysisTab === 'people'
                        ? 'bg-white text-slate-900 shadow-sm border border-slate-200'
                        : 'text-slate-600 hover:text-slate-900 hover:bg-white/60 border border-transparent'
                        }`}
                    >
                      <Users className="w-3.5 h-3.5 text-indigo-600" />
                      Personen
                      {overloadedPeopleCount > 0 ? (
                        <span className="px-1.5 py-0.5 rounded-full bg-red-100 text-red-700 text-[10px] font-bold tabular-nums">
                          {overloadedPeopleCount} überlastet
                        </span>
                      ) : (
                        <span className="px-1.5 py-0.5 rounded-full bg-slate-200/70 text-slate-600 text-[10px] font-semibold tabular-nums">
                          {personSummaries.length}
                        </span>
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={() => setAnalysisTab('skills')}
                      className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${analysisTab === 'skills'
                        ? 'bg-white text-slate-900 shadow-sm border border-slate-200'
                        : 'text-slate-600 hover:text-slate-900 hover:bg-white/60 border border-transparent'
                        }`}
                    >
                      <Sparkles className="w-3.5 h-3.5 text-fuchsia-600" />
                      Skills &amp; SPOF
                      {skillRiskCount > 0 ? (
                        <span className="px-1.5 py-0.5 rounded-full bg-amber-100 text-amber-800 text-[10px] font-bold tabular-nums">
                          {skillRiskCount} Risiko
                        </span>
                      ) : (
                        <span className="px-1.5 py-0.5 rounded-full bg-slate-200/70 text-slate-600 text-[10px] font-semibold tabular-nums">
                          {skillGapSummaries.length}
                        </span>
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={() => setAnalysisTab('scenarios')}
                      className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${analysisTab === 'scenarios'
                        ? 'bg-white text-slate-900 shadow-sm border border-slate-200'
                        : 'text-slate-600 hover:text-slate-900 hover:bg-white/60 border border-transparent'
                        }`}
                    >
                      <GitCompare className="w-3.5 h-3.5 text-violet-600" />
                      Szenario-Vergleich
                      <span className="px-1.5 py-0.5 rounded-full bg-slate-200/70 text-slate-600 text-[10px] font-semibold tabular-nums">
                        {scenarios.length}{' '}
                        {scenarios.length === 1 ? 'Variante' : 'Varianten'}
                      </span>
                    </button>
                  </div>

                  {analysisTab === 'departments' ? (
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
                      onClickMonthCell={(deptId, deptName, monthKey) =>
                        setBottleneckDrilldown({
                          kind: 'department',
                          id: deptId,
                          label: deptName,
                          monthKey
                        })
                      }
                      timeScale={analysisTimeScale}
                      onChangeTimeScale={setAnalysisTimeScale}
                      onScrollToTable={() => scrollToSection('projects-table-section')}
                      embedded
                    />
                  ) : analysisTab === 'teams' ? (
                    <TeamWorkloadOverview
                      summaries={teamSummaries}
                      months={months}
                      selectedTeam={selectedTeam}
                      scenarioView={scenarioView}
                      onSelectTeam={handleSelectTeam}
                      onOpenTeamsConfig={() => {
                        setCapacityConfigTab('teams');
                        setActiveView('capacity-config');
                      }}
                      onClickMonthCell={(teamName, monthKey) =>
                        setBottleneckDrilldown({
                          kind: 'team',
                          id: teamName,
                          label: teamName,
                          monthKey
                        })
                      }
                      timeScale={analysisTimeScale}
                      onChangeTimeScale={setAnalysisTimeScale}
                      onScrollToTable={() => scrollToSection('projects-table-section')}
                      embedded
                    />
                  ) : analysisTab === 'people' ? (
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
                      onEditPersonVacations={(personId) =>
                        setVacationModalPersonId(personId)
                      }
                      onOpenVacationsTab={() => {
                        setCapacityConfigTab('vacations');
                        setActiveView('capacity-config');
                      }}
                      onClickMonthCell={(personId, personName, monthKey) =>
                        setBottleneckDrilldown({
                          kind: 'person',
                          id: personId,
                          label: personName,
                          monthKey
                        })
                      }
                      timeScale={analysisTimeScale}
                      onChangeTimeScale={setAnalysisTimeScale}
                      onScrollToTable={() => scrollToSection('projects-table-section')}
                      embedded
                    />
                  ) : analysisTab === 'skills' ? (
                    <SkillGapOverview
                      summaries={skillGapSummaries}
                      months={months}
                      timeScale={analysisTimeScale}
                      onChangeTimeScale={setAnalysisTimeScale}
                      activeSkillQuery={tableSearchQuery}
                      onSelectSkill={(skill) => {
                        const isSame =
                          tableSearchQuery.trim().toLowerCase() ===
                          skill.trim().toLowerCase();
                        if (isSame) {
                          setTableSearchQuery('');
                          setNotification({
                            type: 'success',
                            message: `Skill-Filter „${skill}“ aufgehoben.`
                          });
                        } else {
                          setTableSearchQuery(skill);
                          setTableQuickFilter('all');
                          setProjectPanelTab('scheduled');
                          scrollToSection('projects-table-section');
                          setNotification({
                            type: 'success',
                            message: `Projekttabelle nach Skill „${skill}“ gefiltert.`
                          });
                        }
                      }}
                      embedded
                    />
                  ) : (
                    <ScenarioComparisonPanel
                      rows={scenarioComparisonRows}
                      scenarios={scenarios}
                      onSelectScenario={handleSelectScenario}
                      onSelectOriginal={() => setScenarioView('original')}
                      onToggleCompare={(id) =>
                        handleSelectCompareScenario(
                          compareScenarioId === id ? null : id
                        )
                      }
                      onCloneScenario={handleOpenCreateScenarioModal}
                      onEditScenario={handleOpenEditScenarioModal}
                      onDeleteScenario={handleDeleteScenario}
                      embedded
                    />
                  )}
                </section>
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
                onResolveDependencyConflicts={() => handleOpenResolveConflicts()}
                compareScenarioLabel={compareScenario?.name ?? null}
                compareScenarioColor={compareScenario?.color}
                onOpenAutoLevel={() => setAutoLevelModalOpen(true)}
                onOpenProjectDrawer={handleOpenProjectDrawer}
                onOpenBacklog={() => {
                  setIsPresentationFocus(false);
                  setProjectPanelTab('backlog');
                  setActiveView('projects');
                }}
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
                scenarioName={activeScenario?.name}
                kpis={simulatedAllKpis}
                conflictsMap={simulatedConflictsMap}
                governanceWarningsMap={simulatedGovernanceWarningsMap}
                appliedChangeIds={appliedChangeIds}
                jiraBaseUrl={jiraBaseUrl}
                onChangeJiraBaseUrl={setJiraBaseUrl}
                onToggleApplied={handleToggleApplied}
                onMarkAllApplied={handleMarkAllApplied}
                onClearApplied={handleClearApplied}
                onRevertProject={handleRevertProject}
                onDeleteWhatIfProject={handleDeleteWhatIfProject}
                onEditCabNote={handleOpenCabNote}
                onExportCsv={() =>
                  exportDecisionListCsv(
                    projects,
                    simulatedConflictsMap,
                    people,
                    layers,
                    simulatedGovernanceWarningsMap,
                    activeScenario?.name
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
                    simulatedGovernanceWarningsMap,
                    activeScenario?.name
                  )
                }
                scenarioView={scenarioView}
                horizonMonths={horizonMonths}
                onBuildAnonymizedExport={handleBuildAnonymizedExport}
                projects={projects}
                layers={layers}
                teamCapacities={teamCapacities}
                people={people}
                months={months}
                calcOptions={calcOptions}
                scenariosCount={scenarios.length}
                maxScenarios={MAX_SCENARIOS}
                onApplyAiPatch={handleApplyAiPatch}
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
                months={months}
                holidays={holidays}
                onChangeHolidays={setHolidays}
                projectCountByTeam={projectCountByTeam}
                projectCountByLayer={projectCountByLayer}
                assignedPersonIds={assignedPersonIds}
                assignedProjectsByPersonId={assignedProjectsByPersonId}
                initialTab={capacityConfigTab}
                onDirtyChange={setCapacityConfigDirty}
                onBackToProjects={() => setActiveView('projects')}
                onSave={handleSaveCapacities}
              />
            )}
          </main>
        </>
      )}

      <PersonVacationModal
        isOpen={vacationModalPersonId !== null}
        person={
          vacationModalPersonId
            ? people.find((p) => p.id === vacationModalPersonId) || null
            : null
        }
        months={months}
        holidays={holidays}
        onClose={() => setVacationModalPersonId(null)}
        onSave={handleSavePersonVacations}
      />

      <CsvImportModal
        isOpen={csvModalOpen}
        initialFile={pendingCsvFile}
        isDemo={isDemo}
        existingLayers={layers}
        existingDepartments={departments}
        existingTeamCapacities={teamCapacities}
        existingPeople={people}
        existingProjects={baseProjects}
        existingScenarios={scenarios}
        onClose={() => {
          setCsvModalOpen(false);
          setPendingCsvFile(null);
        }}
        onImportComplete={handleCsvImportComplete}
      />

      <ProjectDetailDrawer
        isOpen={drawerProject !== null && projectDrawer !== null}
        project={drawerProject}
        initialTab={projectDrawer?.initialTab ?? 'resources'}
        layers={layers}
        people={people}
        teams={teamCapacities}
        personSummaries={
          scenarioView === 'original'
            ? allPersonOriginalSummaries
            : allPersonSimulatedSummaries
        }
        existingExclusiveGroups={existingExclusiveGroups}
        conflicts={
          drawerProject ? conflictsMap.get(drawerProject.id) || [] : []
        }
        governanceWarnings={
          drawerProject ? governanceWarningsMap.get(drawerProject.id) || [] : []
        }
        readOnly={scenarioView === 'original'}
        onClose={() => setProjectDrawer(null)}
        onSave={handleSaveProjectDrawer}
        onQuickAddPerson={handleQuickAddPerson}
        onChangeStatus={handleChangeStatus}
        onShiftMonths={handleShiftMonths}
        onUpdateDates={handleUpdateProjectDates}
        onMoveToBacklog={handleMoveToBacklog}
        onRevertProject={handleRevertProject}
        onResolveDependencyConflicts={(projectId) =>
          handleOpenResolveConflicts(projectId)
        }
        onPauseExclusivePeers={handlePauseExclusivePeers}
      />

      <MonthBottleneckModal
        isOpen={bottleneckDrilldown !== null}
        breakdown={activeMonthBreakdown}
        layers={layers}
        scenarioView={scenarioView}
        onClose={() => setBottleneckDrilldown(null)}
        onShiftMonths={handleShiftMonths}
        onPauseProject={(projectId) => handleChangeStatus(projectId, 'paused')}
        onOpenProjectDrawer={handleOpenProjectDrawer}
      />

      <AutoLevelPreviewModal
        isOpen={autoLevelModalOpen}
        projects={projects}
        layers={layers}
        teamCapacities={teamCapacities}
        people={people}
        months={months}
        teamFilter={selectedTeam}
        layerFilter={selectedLayer}
        personFilter={selectedPersonId}
        resourceTypeFilter={selectedResourceType}
        departmentFilter={selectedDepartmentId}
        calcOptions={calcOptions}
        scenariosCount={scenarios.length}
        maxScenarios={MAX_SCENARIOS}
        activeScenarioName={activeScenario?.name}
        onClose={() => setAutoLevelModalOpen(false)}
        onApply={handleApplyLevelingProposals}
      />

      <CreateProjectModal
        isOpen={createProjectModal.open}
        existingProjects={projects}
        layers={layers}
        teamCapacities={teamCapacities}
        people={people}
        months={months}
        duplicateFrom={createProjectModal.duplicateFrom}
        onClose={() =>
          setCreateProjectModal({ open: false, duplicateFrom: null })
        }
        onCreate={handleCreateWhatIfProject}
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

      <CascadePreviewModal
        isOpen={pendingCascade !== null && activeCascadePreview !== null}
        rootProject={
          pendingCascade?.rootProjectId
            ? projects.find((p) => p.id === pendingCascade.rootProjectId) || null
            : null
        }
        rootActionLabel={pendingCascade?.rootActionLabel}
        rootRequiresOverride={pendingCascade?.rootRequiresOverride}
        rootWarningText={pendingCascade?.rootWarningText}
        preview={activeCascadePreview}
        mode={cascadeMode}
        onChangeMode={setCascadeMode}
        onApplyRootOnly={
          pendingCascade?.rootProjectId
            ? (overrideReason) => {
              if (
                !pendingCascade.rootProjectId ||
                !pendingCascade.nextRootStart ||
                !pendingCascade.nextRootEnd
              ) {
                setPendingCascade(null);
                return;
              }
              const rId = pendingCascade.rootProjectId;
              const rStart = pendingCascade.nextRootStart;
              const rEnd = pendingCascade.nextRootEnd;
              const rShift = pendingCascade.nextRootShift ?? 0;
              const rProject = projects.find((p) => p.id === rId);
              commitProjectChange(
                `${rProject?.key || 'Projekt'} Zeitraum geändert`,
                (prev) =>
                  prev.map((p) =>
                    p.id === rId
                      ? {
                        ...p,
                        startDate: rStart,
                        endDate: rEnd,
                        shiftMonths: rShift,
                        assignments: shiftAssignmentsWithProject(
                          p.assignments,
                          p.startDate,
                          p.endDate,
                          rStart,
                          rEnd
                        ),
                        ...(overrideReason !== undefined
                          ? {
                            cabDecisionReason: overrideReason,
                            isOverrideDecision: true
                          }
                          : {})
                      }
                      : p
                  ),
                [rId]
              );
              setPendingCascade(null);
            }
            : undefined
        }
        onApplyAll={(overrideReason) => {
          if (!pendingCascade || !activeCascadePreview) {
            setPendingCascade(null);
            return;
          }
          const changesById = new Map(
            activeCascadePreview.changes.map((c) => [c.projectId, c])
          );
          const touchedIds = new Set<string>(changesById.keys());
          if (pendingCascade.rootProjectId) {
            touchedIds.add(pendingCascade.rootProjectId);
          }

          const count = activeCascadePreview.changes.length;
          commitProjectChange(
            `Kaskade (${count} Projekt${count === 1 ? '' : 'e'})`,
            (prev) =>
              prev.map((p) => {
                if (
                  pendingCascade.rootProjectId &&
                  p.id === pendingCascade.rootProjectId &&
                  pendingCascade.nextRootStart &&
                  pendingCascade.nextRootEnd
                ) {
                  return {
                    ...p,
                    startDate: pendingCascade.nextRootStart,
                    endDate: pendingCascade.nextRootEnd,
                    shiftMonths: pendingCascade.nextRootShift ?? 0,
                    assignments: shiftAssignmentsWithProject(
                      p.assignments,
                      p.startDate,
                      p.endDate,
                      pendingCascade.nextRootStart,
                      pendingCascade.nextRootEnd
                    ),
                    ...(overrideReason !== undefined
                      ? {
                        cabDecisionReason: overrideReason,
                        isOverrideDecision: true
                      }
                      : {})
                  };
                }
                const ch = changesById.get(p.id);
                if (!ch) return p;
                return {
                  ...p,
                  startDate: ch.newStartDate,
                  endDate: ch.newEndDate,
                  shiftMonths: ch.shiftMonths,
                  assignments: shiftAssignmentsWithProject(
                    p.assignments,
                    p.startDate,
                    p.endDate,
                    ch.newStartDate,
                    ch.newEndDate
                  ),
                  ...(overrideReason !== undefined &&
                    (ch.isMandatory || ch.exceedsHardDeadline)
                    ? {
                      cabDecisionReason: overrideReason,
                      isOverrideDecision: true
                    }
                    : {})
                };
              }),
            Array.from(touchedIds)
          );

          setPendingCascade(null);
          setNotification({
            type: 'success',
            message: `${count} abhängige${count === 1 ? 's Projekt' : ' Projekte'
              } automatisch nachgezogen.`,
            undoAction: () => {
              undo();
              setNotification(null);
            }
          });
        }}
        onCancel={() => setPendingCascade(null)}
      />

      <ScenarioMetaModal
        isOpen={Boolean(scenarioModal)}
        mode={scenarioModal?.mode || 'create'}
        scenarios={scenarios}
        initialSourceScenarioId={
          scenarioModal?.mode === 'create'
            ? scenarioModal.sourceScenarioId
            : undefined
        }
        editingScenario={
          scenarioModal?.mode === 'edit'
            ? scenarios.find((s) => s.id === scenarioModal.scenarioId) || null
            : null
        }
        onClose={() => setScenarioModal(null)}
        onSubmitCreate={handleCreateScenarioVariant}
        onSubmitEdit={handleUpdateScenarioMeta}
      />

      <QuickHelpModal
        isOpen={helpModalOpen}
        onClose={() => setHelpModalOpen(false)}
      />

      {notification && (
        <div className="fixed top-4 right-4 z-50 max-w-md">
          <div
            role="status"
            className={`flex items-start gap-2.5 px-4 py-3 rounded-xl shadow-lg border text-xs font-medium ${notification.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
              : 'bg-rose-50 border-rose-200 text-rose-900'
              }`}
          >
            {notification.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
            ) : (
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
            )}
            <div className="flex-1 space-y-1.5">
              <div className="leading-relaxed">{notification.message}</div>
              {notification.undoAction && (
                <button
                  type="button"
                  onClick={notification.undoAction}
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-white border border-emerald-300 text-emerald-800 hover:bg-emerald-100 text-[11px] font-semibold transition-colors"
                >
                  <Undo2 className="w-3 h-3" />
                  Rückgängig
                </button>
              )}
            </div>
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
