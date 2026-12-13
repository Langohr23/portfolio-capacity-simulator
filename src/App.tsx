import React, { useEffect, useMemo, useState } from 'react';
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
    </div>
  );
}

export default App;
