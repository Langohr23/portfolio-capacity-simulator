import React from 'react';
import {
  ArrowLeftRight,
  BarChart3,
  Building2,
  Copy,
  Layers,
  ListChecks,
  Presentation,
  RotateCcw,
  Sliders,
  User,
  Users
} from 'lucide-react';
import {
  AppView,
  Department,
  LayerConfig,
  PersonCapacity,
  PortfolioLayer,
  ResourceTypeFilter,
  ScenarioVariant,
  ScenarioView,
  TeamCapacity,
  UNASSIGNED_DEPARTMENT_ID,
  getPersonResourceType
} from '../types/portfolio';
import { MAX_SCENARIOS } from '../utils/scenarioHelpers';
import {
  getDepartmentNetCapacity,
  getEffectivePersonDepartmentId,
  getEffectiveTeamNetCapacity,
  getPersonNetCapacity
} from '../utils/capacityEngine';

interface TopControlBarProps {
  activeView: AppView;
  onChangeView: (view: AppView) => void;
  datasetName: string;
  isDemo: boolean;
  departments: Department[];
  layers: LayerConfig[];
  teamCapacities: TeamCapacity[];
  people: PersonCapacity[];
  selectedDepartmentId: string;
  onSelectDepartment: (departmentId: string) => void;
  selectedTeam: string;
  onSelectTeam: (team: string) => void;
  selectedPersonId: string;
  onSelectPerson: (personId: string) => void;
  selectedResourceType: ResourceTypeFilter;
  onSelectResourceType: (filter: ResourceTypeFilter) => void;
  selectedLayer: PortfolioLayer | 'ALL';
  onSelectLayer: (layer: PortfolioLayer | 'ALL') => void;
  horizonMonths: 12 | 15 | 18;
  onChangeHorizon: (months: 12 | 15 | 18) => void;
  scenarioView: ScenarioView;
  onChangeScenarioView: (view: ScenarioView) => void;
  scenarios?: ScenarioVariant[];
  activeScenarioId?: string;
  onSelectScenario?: (scenarioId: string) => void;
  onCloneScenario?: (sourceScenarioId: string) => void;
  compareScenarioId?: string | null;
  onSelectCompareScenario?: (scenarioId: string | null) => void;
  hasChanges: boolean;
  modifiedCount: number;
  openChangesCount: number;
  onResetSimulation: () => void;
  onOpenDataTab: () => void;
}

export const TopControlBar: React.FC<TopControlBarProps> = ({
  activeView,
  onChangeView,
  datasetName,
  isDemo,
  departments,
  layers,
  teamCapacities,
  people,
  selectedDepartmentId,
  onSelectDepartment,
  selectedTeam,
  onSelectTeam,
  selectedPersonId,
  onSelectPerson,
  selectedResourceType,
  onSelectResourceType,
  selectedLayer,
  onSelectLayer,
  horizonMonths,
  onChangeHorizon,
  scenarioView,
  onChangeScenarioView,
  scenarios = [],
  activeScenarioId,
  onSelectScenario,
  onCloneScenario,
  compareScenarioId,
  onSelectCompareScenario,
  hasChanges,
  modifiedCount,
  openChangesCount,
  onResetSimulation,
  onOpenDataTab
}) => {
  const hasUnassignedDept =
    teamCapacities.some((t) => !t.departmentId) ||
    people.some((p) => !getEffectivePersonDepartmentId(p, teamCapacities));

  const visibleTeams =
    selectedDepartmentId === 'ALL'
      ? teamCapacities
      : teamCapacities.filter((t) =>
          selectedDepartmentId === UNASSIGNED_DEPARTMENT_ID
            ? !t.departmentId
            : t.departmentId === selectedDepartmentId
        );

  const visiblePeople = people.filter((p) => {
    if (selectedDepartmentId !== 'ALL') {
      const effDept = getEffectivePersonDepartmentId(p, teamCapacities);
      if (selectedDepartmentId === UNASSIGNED_DEPARTMENT_ID) {
        if (effDept !== null) return false;
      } else if (effDept !== selectedDepartmentId) {
        return false;
      }
    }
    if (selectedTeam !== 'ALL' && p.teamName !== selectedTeam) return false;
    if (
      selectedResourceType !== 'ALL' &&
      getPersonResourceType(p) !== selectedResourceType
    ) {
      return false;
    }
    return true;
  });

  return (
    <header className="no-print bg-white border-b border-slate-200 sticky top-0 z-30 shadow-xs">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-3.5">
        {/* Top Row: Brand & Primary Actions */}
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3 pb-3.5 border-b border-slate-100">
          <div className="flex items-center gap-3 flex-wrap">
            <div className="w-9 h-9 rounded-lg bg-slate-900 text-white flex items-center justify-center font-bold text-sm tracking-tight">
              PCS
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h1 className="text-lg font-bold text-slate-900 tracking-tight">
                  Portfolio Capacity Simulator
                </h1>
                <span
                  className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium border ${
                    isDemo
                      ? 'bg-violet-50 text-violet-700 border-violet-200'
                      : 'bg-emerald-50 text-emerald-700 border-emerald-200'
                  }`}
                >
                  {datasetName}
                </span>
              </div>
              <p className="text-xs text-slate-500">
                Lokale IT-Portfolio-Kapazitätsplanung · Read-Only gegenüber Jira
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={onOpenDataTab}
              className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg border text-xs font-semibold transition-colors ${
                activeView === 'data'
                  ? 'bg-slate-900 border-slate-900 text-white shadow-sm'
                  : 'border-slate-200 bg-white hover:bg-slate-50 text-slate-700'
              }`}
              title="CSV-Import, Szenario- & Kapazitäts-JSON, Entscheidungsliste und Verwaltung öffnen"
            >
              <ArrowLeftRight
                className={`w-3.5 h-3.5 ${
                  activeView === 'data' ? 'text-slate-200' : 'text-slate-500'
                }`}
              />
              Import / Export
            </button>
          </div>
        </div>

        {/* View Switcher Row */}
        <div className="pt-3 flex flex-wrap items-center justify-between gap-3">
          <nav
            aria-label="Ansichten"
            className="inline-flex items-center rounded-xl border border-slate-200 bg-slate-100 p-1 gap-1"
          >
            <button
              type="button"
              onClick={() => onChangeView('projects')}
              className={`inline-flex items-center gap-2 px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                activeView === 'projects'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <BarChart3 className="w-3.5 h-3.5 text-blue-600" />
              Projekte &amp; Kapazitäten (Gantt)
            </button>
            <button
              type="button"
              onClick={() => onChangeView('presentation')}
              className={`inline-flex items-center gap-2 px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                activeView === 'presentation'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Presentation className="w-3.5 h-3.5 text-violet-600" />
              Präsentation (Gantt)
            </button>
            <button
              type="button"
              onClick={() => onChangeView('changes')}
              className={`inline-flex items-center gap-2 px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                activeView === 'changes'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <ListChecks className="w-3.5 h-3.5 text-emerald-600" />
              Änderungen
              <span
                className={`inline-flex items-center px-1.5 py-0.5 rounded-md text-[10px] font-semibold tabular-nums ${
                  modifiedCount === 0
                    ? 'bg-slate-100 text-slate-500'
                    : openChangesCount === 0
                    ? 'bg-emerald-100 text-emerald-800'
                    : 'bg-amber-100 text-amber-800'
                }`}
              >
                {modifiedCount === 0
                  ? '0'
                  : openChangesCount === 0
                  ? `✓ ${modifiedCount}`
                  : `${openChangesCount} offen`}
              </span>
            </button>
            <button
              type="button"
              onClick={() => onChangeView('capacity-config')}
              className={`inline-flex items-center gap-2 px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                activeView === 'capacity-config'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Sliders className="w-3.5 h-3.5 text-indigo-600" />
              Organisation &amp; Kapazitäten
              <span className="inline-flex items-center px-1.5 py-0.5 rounded-md bg-slate-100 text-slate-600 text-[10px] font-medium tabular-nums">
                {departments.length} Abt. · {teamCapacities.length} Teams ·{' '}
                {people.length} Pers.
              </span>
            </button>
          </nav>
        </div>

        {/* Bottom Row: Filters & Scenario Switch (in Projects & Presentation views) */}
        {(activeView === 'projects' || activeView === 'presentation') && (
          <div className="pt-3 mt-3 border-t border-slate-100 flex flex-col xl:flex-row xl:items-center xl:justify-between gap-3">
          {/* Left: Department, Team, Person, Layer, ResourceType, Horizon */}
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="flex items-center gap-1.5 bg-violet-50/70 border border-violet-200 rounded-lg px-2.5 py-1.5">
              <Building2 className="w-3.5 h-3.5 text-violet-600 shrink-0" />
              <label
                htmlFor="department-filter"
                className="text-xs font-medium text-violet-700"
              >
                Abteilung:
              </label>
              <select
                id="department-filter"
                value={selectedDepartmentId}
                onChange={(e) => onSelectDepartment(e.target.value)}
                className="bg-transparent text-xs font-semibold text-slate-900 focus:outline-none pr-1"
              >
                <option value="ALL">Alle Abteilungen</option>
                {departments.map((dept) => (
                  <option key={dept.id} value={dept.id}>
                    {dept.name} (
                    {getDepartmentNetCapacity(
                      dept.id,
                      teamCapacities,
                      people,
                      selectedResourceType
                    )}{' '}
                    PT)
                  </option>
                ))}
                {hasUnassignedDept && (
                  <option value={UNASSIGNED_DEPARTMENT_ID}>
                    Ohne Abteilung
                  </option>
                )}
              </select>
            </div>

            <div className="flex items-center gap-1.5 bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1.5">
              <Users className="w-3.5 h-3.5 text-slate-500 shrink-0" />
              <label htmlFor="team-filter" className="text-xs font-medium text-slate-500">
                Team:
              </label>
              <select
                id="team-filter"
                value={selectedTeam}
                onChange={(e) => onSelectTeam(e.target.value)}
                className="bg-transparent text-xs font-semibold text-slate-800 focus:outline-none pr-1"
              >
                <option value="ALL">Alle Teams</option>
                {visibleTeams.map((team) => (
                  <option key={team.teamName} value={team.teamName}>
                    {team.teamName} ({getEffectiveTeamNetCapacity(team, people)} PT Project/Mon.)
                  </option>
                ))}
              </select>
            </div>

            <div className="flex items-center gap-1.5 bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1.5">
              <User className="w-3.5 h-3.5 text-slate-500 shrink-0" />
              <label htmlFor="person-filter" className="text-xs font-medium text-slate-500">
                Person:
              </label>
              <select
                id="person-filter"
                value={selectedPersonId}
                onChange={(e) => onSelectPerson(e.target.value)}
                className="bg-transparent text-xs font-semibold text-slate-800 focus:outline-none pr-1 max-w-[230px]"
              >
                <option value="ALL">Alle Personen</option>
                <option value="UNASSIGNED">Nicht / teilweise zugewiesen</option>
                {visiblePeople.map((person) => (
                  <option key={person.id} value={person.id}>
                    {person.name}
                    {getPersonResourceType(person) === 'external'
                      ? ' [Extern]'
                      : ''}{' '}
                    — {person.teamName} ({getPersonNetCapacity(person)} PT)
                  </option>
                ))}
              </select>
            </div>

            <div className="flex items-center gap-1.5 bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1.5">
              <Layers className="w-3.5 h-3.5 text-slate-500 shrink-0" />
              <label htmlFor="layer-filter" className="text-xs font-medium text-slate-500">
                Layer:
              </label>
              <select
                id="layer-filter"
                value={selectedLayer}
                onChange={(e) =>
                  onSelectLayer(e.target.value as PortfolioLayer | 'ALL')
                }
                className="bg-transparent text-xs font-semibold text-slate-800 focus:outline-none pr-1"
              >
                <option value="ALL">Alle Portfolio-Layer</option>
                {layers.map((layer) => (
                  <option key={layer.id} value={layer.id}>
                    {layer.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="inline-flex items-center rounded-lg border border-slate-200 bg-slate-50 p-0.5 text-xs">
              {(
                [
                  { id: 'ALL', label: 'Alle' },
                  { id: 'internal', label: 'Intern' },
                  { id: 'external', label: 'Extern' }
                ] as const
              ).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onSelectResourceType(item.id)}
                  className={`px-2.5 py-1 rounded-md font-medium transition-colors ${
                    selectedResourceType === item.id
                      ? item.id === 'external'
                        ? 'bg-amber-100 text-amber-900 shadow-sm font-semibold'
                        : 'bg-white text-slate-900 shadow-sm font-semibold'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                  title="Nach internen oder externen Ressourcen filtern"
                >
                  {item.label}
                </button>
              ))}
            </div>

            <div className="inline-flex items-center rounded-lg border border-slate-200 bg-slate-50 p-0.5">
              {([12, 15, 18] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => onChangeHorizon(m)}
                  className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors ${
                    horizonMonths === m
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {m} Mon.
                </button>
              ))}
            </div>
          </div>

          {/* Right: Scenario Comparison & Reset */}
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex items-center rounded-lg border border-slate-200 bg-slate-100 p-0.5">
              <button
                type="button"
                onClick={() => onChangeScenarioView('original')}
                className={`px-3 py-1 rounded-md text-xs font-semibold transition-all ${
                  scenarioView === 'original'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Original
              </button>
              {scenarios.length > 1 && onSelectScenario ? (
                <select
                  aria-label="Aktives Szenario wählen"
                  value={activeScenarioId || scenarios[0].id}
                  onChange={(e) => {
                    onSelectScenario(e.target.value);
                    onChangeScenarioView('simulated');
                  }}
                  className={`px-2.5 py-1 rounded-md text-xs font-semibold focus:outline-none cursor-pointer ${
                    scenarioView === 'simulated'
                      ? 'bg-blue-600 text-white shadow-sm'
                      : 'bg-transparent text-slate-700'
                  }`}
                >
                  {scenarios.map((s) => (
                    <option
                      key={s.id}
                      value={s.id}
                      className="bg-white text-slate-900 font-medium"
                    >
                      {s.name}
                    </option>
                  ))}
                </select>
              ) : (
                <button
                  type="button"
                  onClick={() => onChangeScenarioView('simulated')}
                  className={`px-3 py-1 rounded-md text-xs font-semibold transition-all ${
                    scenarioView === 'simulated'
                      ? 'bg-blue-600 text-white shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {scenarios[0]?.name || 'Simuliertes Szenario'}
                </button>
              )}
            </div>

            {onCloneScenario && scenarios.length > 0 && (
              <button
                type="button"
                disabled={scenarios.length >= MAX_SCENARIOS}
                onClick={() =>
                  onCloneScenario(activeScenarioId || scenarios[0].id)
                }
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-blue-50 hover:text-blue-700 disabled:opacity-40 text-xs font-semibold text-slate-700 transition-colors"
                title="Aktives Szenario als neue What-If-Variante klonen"
              >
                <Copy className="w-3 h-3" />
                + Variante
              </button>
            )}

            {scenarios.length > 1 && onSelectCompareScenario && (
              <select
                aria-label="Vergleichsszenario im Chart"
                value={compareScenarioId || ''}
                onChange={(e) =>
                  onSelectCompareScenario(e.target.value || null)
                }
                className="px-2.5 py-1.5 rounded-lg border border-violet-200 bg-violet-50 text-xs font-semibold text-violet-900 focus:outline-none"
                title="Zweite Bedarfslinie als Vergleich im Chart einblenden"
              >
                <option value="">Vergleich: Aus</option>
                {scenarios
                  .filter((s) => s.id !== activeScenarioId)
                  .map((s) => (
                    <option key={s.id} value={s.id}>
                      Vergleich: {s.name}
                    </option>
                  ))}
              </select>
            )}

            <button
              type="button"
              disabled={!hasChanges}
              onClick={onResetSimulation}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-semibold transition-colors ${
                hasChanges
                  ? 'border-amber-200 bg-amber-50 text-amber-800 hover:bg-amber-100'
                  : 'border-slate-200 bg-slate-50 text-slate-400 cursor-not-allowed'
              }`}
              title="Alle Änderungen im aktiven Szenario auf den CSV-Ausgangsstand zurücksetzen"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Zurücksetzen
            </button>
          </div>
        </div>
        )}
      </div>
    </header>
  );
};
