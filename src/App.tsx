import React, { useEffect, useMemo, useState } from 'react';
import { AlertCircle, CheckCircle2, X } from 'lucide-react';
import { CapacityChart } from './components/CapacityChart';
import { CsvImportModal } from './components/CsvImportModal';
import { EmptyStateLanding } from './components/EmptyStateLanding';
import { KpiCards } from './components/KpiCards';
import { ProjectTable } from './components/ProjectTable';
import { TeamCapacityModal } from './components/TeamCapacityModal';
import { TopControlBar } from './components/TopControlBar';
import { UnscheduledBacklog } from './components/UnscheduledBacklog';
import { createDemoPortfolio } from './data/demoPortfolio';
import {
  PortfolioLayer,
  Project,
  ScenarioView,
  TeamCapacity
} from './types/portfolio';
import {
  calculateMonthlySeries,
  computeKpis,
  detectDependencyConflicts,
  getEffectiveTeams,
  isProjectModified
} from './utils/capacityEngine';
import { exportDecisionListCsv } from './utils/csvExporter';
import { exportScenarioJson, readScenarioFile } from './utils/scenarioIO';
import {
  addMonthsISO,
  generateMonthHorizon,
  getCurrentMonthStart
} from './utils/dateUtils';
import { loadPersistedState, savePersistedState } from './utils/storage';

export function App() {
  const initialPersisted = useMemo(() => loadPersistedState(), []);

  const [projects, setProjects] = useState<Project[]>(
    () => initialPersisted?.projects ?? []
  );
  const [teamCapacities, setTeamCapacities] = useState<TeamCapacity[]>(
    () => initialPersisted?.teamCapacities ?? []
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

  const [selectedTeam, setSelectedTeam] = useState<string>('ALL');
  const [selectedLayer, setSelectedLayer] = useState<PortfolioLayer | 'ALL'>(
    'ALL'
  );
  const [scenarioView, setScenarioView] = useState<ScenarioView>('simulated');

  const [csvModalOpen, setCsvModalOpen] = useState(false);
  const [pendingCsvFile, setPendingCsvFile] = useState<File | null>(null);
  const [teamModalOpen, setTeamModalOpen] = useState(false);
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
        version: 1,
        datasetName,
        isDemo,
        horizonMonths,
        projects,
        teamCapacities
      });
    }
  }, [projects, teamCapacities, datasetName, isDemo, horizonMonths]);

  // Horizon starting from current month
  const months = useMemo(() => {
    const { year, month } = getCurrentMonthStart();
    return generateMonthHorizon(year, month, horizonMonths);
  }, [horizonMonths]);

  const handleLoadDemo = () => {
    const demo = createDemoPortfolio();
    setProjects(demo.projects);
    setTeamCapacities(demo.teams);
    setDatasetName('Beispiel-Portfolio (15 IT- & Security-Projekte)');
    setIsDemo(true);
    setSelectedTeam('ALL');
    setSelectedLayer('ALL');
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

  const handleCsvImportComplete = (res: {
    projects: Project[];
    teams: TeamCapacity[];
    fileName: string;
  }) => {
    setProjects(res.projects);
    setTeamCapacities(res.teams);
    setDatasetName(res.fileName);
    setIsDemo(false);
    setSelectedTeam('ALL');
    setSelectedLayer('ALL');
    setScenarioView('simulated');
    setCsvModalOpen(false);
    setPendingCsvFile(null);
  };

  const handleToggleStatus = (projectId: string) => {
    setProjects((prev) =>
      prev.map((p) =>
        p.id === projectId
          ? { ...p, status: p.status === 'active' ? 'paused' : 'active' }
          : p
      )
    );
  };

  const handleShiftMonths = (projectId: string, delta: number) => {
    setProjects((prev) =>
      prev.map((p) => {
        if (p.id !== projectId || !p.startDate || !p.endDate) return p;
        return {
          ...p,
          startDate: addMonthsISO(p.startDate, delta),
          endDate: addMonthsISO(p.endDate, delta),
          shiftMonths: p.shiftMonths + delta
        };
      })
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
              shiftMonths: 0,
              multiTeamMode: 'split',
              pinnedTeam: undefined
            }
          : p
      )
    );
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
  };

  const handleResetSimulation = () => {
    setProjects((prev) =>
      prev.map((p) => ({
        ...p,
        startDate: p.originalStartDate,
        endDate: p.originalEndDate,
        status: p.originalStatus,
        shiftMonths: 0,
        multiTeamMode: 'split',
        pinnedTeam: undefined
      }))
    );
    setScenarioView('simulated');
  };

  const handleExportScenario = () => {
    const filename = exportScenarioJson({
      datasetName,
      isDemo,
      horizonMonths,
      projects,
      teamCapacities,
      selectedTeam,
      selectedLayer,
      scenarioView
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
    setTeamCapacities(loaded.teamCapacities);
    setDatasetName(loaded.datasetName);
    setIsDemo(loaded.isDemo);
    setHorizonMonths(loaded.horizonMonths);
    setSelectedTeam(loaded.selectedTeam ?? 'ALL');
    setSelectedLayer(loaded.selectedLayer ?? 'ALL');
    setScenarioView(loaded.scenarioView ?? 'simulated');
    setCsvModalOpen(false);
    setPendingCsvFile(null);
    setTeamModalOpen(false);
    setNotification({
      type: 'success',
      message: `Szenario geladen: ${loaded.datasetName} (${loaded.projects.length} Projekte)`
    });
  };

  const hasChanges = useMemo(
    () => projects.some(isProjectModified),
    [projects]
  );

  // Filter projects for table & backlog according to selected Team and Layer
  const filteredProjects = useMemo(() => {
    return projects.filter((p) => {
      if (selectedLayer !== 'ALL' && p.layer !== selectedLayer) return false;
      if (selectedTeam !== 'ALL') {
        const effTeams = getEffectiveTeams(p);
        if (!effTeams.includes(selectedTeam)) return false;
      }
      return true;
    });
  }, [projects, selectedTeam, selectedLayer]);

  const unscheduledProjects = useMemo(() => {
    return filteredProjects.filter((p) => !p.startDate || !p.endDate);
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
        'simulated'
      ),
    [projects, teamCapacities, months, selectedTeam, selectedLayer]
  );

  const originalSeries = useMemo(
    () =>
      calculateMonthlySeries(
        projects,
        teamCapacities,
        months,
        selectedTeam,
        selectedLayer,
        'original'
      ),
    [projects, teamCapacities, months, selectedTeam, selectedLayer]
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

  const kpis = useMemo(
    () =>
      computeKpis(
        simulatedSeries,
        originalSeries,
        filteredProjects,
        conflictsMap,
        months
      ),
    [simulatedSeries, originalSeries, filteredProjects, conflictsMap, months]
  );

  const referencedTeamNames = useMemo(() => {
    const set = new Set<string>();
    projects.forEach((p) => p.teams.forEach((t) => set.add(t)));
    return Array.from(set);
  }, [projects]);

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
          <TopControlBar
            datasetName={datasetName}
            isDemo={isDemo}
            teamCapacities={teamCapacities}
            selectedTeam={selectedTeam}
            onSelectTeam={setSelectedTeam}
            selectedLayer={selectedLayer}
            onSelectLayer={setSelectedLayer}
            horizonMonths={horizonMonths}
            onChangeHorizon={setHorizonMonths}
            scenarioView={scenarioView}
            onChangeScenarioView={setScenarioView}
            hasChanges={hasChanges}
            onResetSimulation={handleResetSimulation}
            onOpenCsvImport={handleOpenCsvModal}
            onOpenTeamModal={() => setTeamModalOpen(true)}
            onExportCsv={() => exportDecisionListCsv(projects, conflictsMap)}
            onExportScenario={handleExportScenario}
            onImportScenarioFile={handleImportScenarioFile}
            onLoadDemo={handleLoadDemo}
          />

          <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6">
            <KpiCards kpis={kpis} scenarioView={scenarioView} />

            <CapacityChart
              data={chartSeries}
              scenarioView={scenarioView}
              selectedTeam={selectedTeam}
              hasChanges={hasChanges}
            />

            {scenarioView === 'simulated' && (
              <UnscheduledBacklog
                projects={unscheduledProjects}
                months={months}
                onScheduleProject={handleScheduleFromBacklog}
              />
            )}

            <ProjectTable
              projects={scheduledProjects}
              months={months}
              selectedTeam={selectedTeam}
              scenarioView={scenarioView}
              conflictsMap={conflictsMap}
              onToggleStatus={handleToggleStatus}
              onShiftMonths={handleShiftMonths}
              onRevertProject={handleRevertProject}
              onSetMultiTeamPin={handleSetMultiTeamPin}
            />
          </main>
        </>
      )}

      <CsvImportModal
        isOpen={csvModalOpen}
        initialFile={pendingCsvFile}
        existingTeamCapacities={teamCapacities}
        onClose={() => {
          setCsvModalOpen(false);
          setPendingCsvFile(null);
        }}
        onImportComplete={handleCsvImportComplete}
      />

      <TeamCapacityModal
        isOpen={teamModalOpen}
        teams={teamCapacities}
        referencedTeamNames={referencedTeamNames}
        onClose={() => setTeamModalOpen(false)}
        onSave={setTeamCapacities}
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
