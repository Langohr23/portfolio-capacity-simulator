import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowLeftRight,
  BarChart3,
  Building2,
  ChevronDown,
  Copy,
  HelpCircle,
  Layers,
  ListChecks,
  Lock,
  Pencil,
  Presentation,
  Redo2,
  RotateCcw,
  Sliders,
  SlidersHorizontal,
  Undo2,
  User,
  Users,
  X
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
  getNetCapacity,
  getPersonNetCapacity
} from '../utils/capacityEngine';
import { makeMonthBucket } from '../utils/dateUtils';
import { formatPt } from '../utils/formatters';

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
  horizonStartMonth?: string | null;
  onChangeHorizonStartMonth?: (month: string | null) => void;
  scenarioView: ScenarioView;
  onChangeScenarioView: (view: ScenarioView) => void;
  scenarios?: ScenarioVariant[];
  activeScenarioId?: string;
  onSelectScenario?: (scenarioId: string) => void;
  onCloneScenario?: (sourceScenarioId: string) => void;
  onEditScenario?: (scenarioId: string) => void;
  compareScenarioId?: string | null;
  onSelectCompareScenario?: (scenarioId: string | null) => void;
  hasChanges: boolean;
  modifiedCount: number;
  openChangesCount: number;
  canUndo?: boolean;
  canRedo?: boolean;
  undoLabel?: string | null;
  redoLabel?: string | null;
  onUndo?: () => void;
  onRedo?: () => void;
  onResetSimulation: () => void;
  onOpenDataTab: () => void;
  onOpenHelp?: () => void;
  onClearAllFilters?: () => void;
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
  horizonStartMonth = null,
  onChangeHorizonStartMonth,
  scenarioView,
  onChangeScenarioView,
  scenarios = [],
  activeScenarioId,
  onSelectScenario,
  onCloneScenario,
  onEditScenario,
  compareScenarioId,
  onSelectCompareScenario,
  hasChanges,
  modifiedCount,
  openChangesCount,
  canUndo = false,
  canRedo = false,
  undoLabel = null,
  redoLabel = null,
  onUndo,
  onRedo,
  onResetSimulation,
  onOpenDataTab,
  onOpenHelp,
  onClearAllFilters
}) => {
  const [filterOpen, setFilterOpen] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);
  const filterPopoverRef = useRef<HTMLDivElement | null>(null);
  const resetConfirmRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!confirmReset) return;
    const handlePointerDown = (e: MouseEvent) => {
      if (
        resetConfirmRef.current &&
        !resetConfirmRef.current.contains(e.target as Node)
      ) {
        setConfirmReset(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setConfirmReset(false);
    };
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [confirmReset]);

  useEffect(() => {
    if (!hasChanges && confirmReset) {
      setConfirmReset(false);
    }
  }, [hasChanges, confirmReset]);

  useEffect(() => {
    if (!filterOpen) return;
    const handlePointerDown = (e: MouseEvent) => {
      if (
        filterPopoverRef.current &&
        !filterPopoverRef.current.contains(e.target as Node)
      ) {
        setFilterOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setFilterOpen(false);
      }
    };
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [filterOpen]);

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

  const activeFilterChips: Array<{
    key: string;
    label: string;
    onRemove: () => void;
  }> = [];

  if (selectedDepartmentId !== 'ALL') {
    const deptName =
      selectedDepartmentId === UNASSIGNED_DEPARTMENT_ID
        ? 'Ohne Abteilung'
        : departments.find((d) => d.id === selectedDepartmentId)?.name ||
          'Abteilung';
    activeFilterChips.push({
      key: 'dept',
      label: `Abt.: ${deptName}`,
      onRemove: () => onSelectDepartment('ALL')
    });
  }
  if (selectedTeam !== 'ALL') {
    activeFilterChips.push({
      key: 'team',
      label: `Team: ${selectedTeam}`,
      onRemove: () => onSelectTeam('ALL')
    });
  }
  if (selectedPersonId !== 'ALL') {
    const personLabel =
      selectedPersonId === 'UNASSIGNED'
        ? 'Offen / Teilweise'
        : people.find((p) => p.id === selectedPersonId)?.name || 'Person';
    activeFilterChips.push({
      key: 'person',
      label: `Person: ${personLabel}`,
      onRemove: () => onSelectPerson('ALL')
    });
  }
  if (selectedLayer !== 'ALL') {
    const layerLabel =
      layers.find((l) => l.id === selectedLayer)?.shortLabel || selectedLayer;
    activeFilterChips.push({
      key: 'layer',
      label: `Layer: ${layerLabel}`,
      onRemove: () => onSelectLayer('ALL')
    });
  }
  if (selectedResourceType !== 'ALL') {
    activeFilterChips.push({
      key: 'resType',
      label: selectedResourceType === 'internal' ? 'Intern' : 'Extern',
      onRemove: () => onSelectResourceType('ALL')
    });
  }
  if (horizonStartMonth && onChangeHorizonStartMonth) {
    const match = /^(\d{4})-(\d{2})$/.exec(horizonStartMonth.trim());
    const startLabel = match
      ? makeMonthBucket(Number(match[1]), Number(match[2])).label
      : horizonStartMonth;
    activeFilterChips.push({
      key: 'startMonth',
      label: `Start: ${startLabel}`,
      onRemove: () => onChangeHorizonStartMonth(null)
    });
  }

  const handleResetFilters = () => {
    if (onClearAllFilters) {
      onClearAllFilters();
    } else {
      onSelectDepartment('ALL');
      onSelectTeam('ALL');
      onSelectPerson('ALL');
      onSelectLayer('ALL');
      onSelectResourceType('ALL');
    }
    onChangeHorizonStartMonth?.(null);
  };

  return (
    <header className="no-print bg-white border-b border-slate-200 sticky top-0 z-30 shadow-sm">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        {/* Row 1: Compact Single App Bar (Brand + Main Navigation + Import/Export) */}
        <div className="py-2.5 flex flex-wrap lg:flex-nowrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0 shrink-0">
            <div className="w-8 h-8 rounded-lg bg-slate-900 text-white flex items-center justify-center font-bold text-xs tracking-tight shrink-0">
              PCS
            </div>
            <div className="flex items-center gap-2 min-w-0">
              <h1 className="text-sm sm:text-base font-bold text-slate-900 tracking-tight whitespace-nowrap">
                Portfolio Capacity Simulator
              </h1>
              <span
                title={datasetName}
                className={`hidden sm:inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-medium border max-w-[190px] truncate ${
                  isDemo
                    ? 'bg-violet-50 text-violet-700 border-violet-200'
                    : 'bg-emerald-50 text-emerald-700 border-emerald-200'
                }`}
              >
                {datasetName}
              </span>
            </div>
          </div>

          <nav
            aria-label="Ansichten"
            className="order-3 lg:order-2 w-full lg:w-auto overflow-x-auto inline-flex items-center rounded-xl border border-slate-200 bg-slate-100 p-0.5 gap-0.5"
          >
            <button
              type="button"
              onClick={() => onChangeView('projects')}
              title="Projekte, Backlog & Kapazitätsanalyse"
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-all ${
                activeView === 'projects'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <BarChart3 className="w-3.5 h-3.5 text-blue-600 shrink-0" />
              Projekte
            </button>
            <button
              type="button"
              onClick={() => onChangeView('presentation')}
              title="Präsentation (Executive-Gantt)"
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-all ${
                activeView === 'presentation'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Presentation className="w-3.5 h-3.5 text-violet-600 shrink-0" />
              Präsentation
            </button>
            <button
              type="button"
              onClick={() => onChangeView('changes')}
              title="Änderungen & Jira-Checkliste"
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-all ${
                activeView === 'changes'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <ListChecks className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
              Änderungen
              <span
                className={`inline-flex items-center px-1.5 py-0.5 rounded-md text-[10px] font-semibold tabular-nums ${
                  modifiedCount === 0
                    ? 'bg-slate-200/70 text-slate-600'
                    : openChangesCount === 0
                    ? 'bg-emerald-100 text-emerald-800'
                    : 'bg-amber-100 text-amber-800'
                }`}
              >
                {modifiedCount === 0
                  ? '0'
                  : openChangesCount === 0
                  ? `✓ ${modifiedCount}`
                  : `${openChangesCount}`}
              </span>
            </button>
            <button
              type="button"
              onClick={() => onChangeView('capacity-config')}
              title={`${departments.length} Abteilungen · ${teamCapacities.length} Teams · ${people.length} Personen · ${layers.length} Layer`}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-all ${
                activeView === 'capacity-config'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Sliders className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
              Organisation &amp; Kapazitäten
            </button>
          </nav>

          <div className="order-2 lg:order-3 flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onOpenDataTab}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-semibold whitespace-nowrap transition-colors ${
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
            {onOpenHelp && (
              <button
                type="button"
                onClick={onOpenHelp}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold whitespace-nowrap transition-colors"
                aria-label="Kurzhilfe & Legende öffnen"
                title="Kurzhilfe, Workflow, Tastenkürzel & Symbol-Legende"
              >
                <HelpCircle className="w-3.5 h-3.5 text-slate-500" />
                <span className="hidden sm:inline">Hilfe</span>
              </button>
            )}
          </div>
        </div>

        {/* Row 2: Compact Filter Popover + Active Chips & Scenario Switch */}
        {(activeView === 'projects' ||
          activeView === 'presentation' ||
          activeView === 'changes') && (
          <div className="py-2 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2">
            {/* Left: Filter Button + Active Filter Chips (hidden in Changes view) */}
            {activeView === 'changes' ? (
              <div className="text-xs text-slate-500 flex items-center gap-1.5">
                <span className="font-medium text-slate-700">
                  Ungefilterte Gesamtübersicht
                </span>
                <span className="hidden sm:inline">
                  für die Jira-Übergabe · Variante hier direkt umschaltbar
                </span>
              </div>
            ) : (
            <div className="flex flex-wrap items-center gap-2 relative" ref={filterPopoverRef}>
              <button
                type="button"
                onClick={() => setFilterOpen((v) => !v)}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-xs font-semibold transition-colors ${
                  filterOpen || activeFilterChips.length > 0
                    ? 'bg-blue-50 border-blue-200 text-blue-800'
                    : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
                }`}
                aria-expanded={filterOpen}
              >
                <SlidersHorizontal className="w-3.5 h-3.5" />
                Filter
                {activeFilterChips.length > 0 && (
                  <span className="inline-flex items-center justify-center min-w-[18px] h-[18px] px-1 rounded-full bg-blue-600 text-white text-[10px] font-bold tabular-nums">
                    {activeFilterChips.length}
                  </span>
                )}
                <ChevronDown
                  className={`w-3.5 h-3.5 transition-transform ${
                    filterOpen ? 'rotate-180' : ''
                  }`}
                />
              </button>

              {activeFilterChips.length === 0 ? (
                <button
                  type="button"
                  onClick={() => setFilterOpen(true)}
                  className="text-xs text-slate-500 hover:text-slate-700 px-1.5 py-1 rounded hover:bg-slate-50 transition-colors tabular-nums"
                  title="Filter & Planungshorizont anpassen"
                >
                  Alle Bereiche · {horizonMonths} Mon.
                </button>
              ) : (
                <>
                  {activeFilterChips.map((chip) => (
                    <span
                      key={chip.key}
                      className="inline-flex items-center gap-1 px-2 py-1 rounded-full bg-slate-100 border border-slate-200 text-[11px] font-semibold text-slate-700"
                    >
                      {chip.label}
                      <button
                        type="button"
                        onClick={chip.onRemove}
                        className="p-0.5 rounded-full hover:bg-slate-200 text-slate-500 hover:text-slate-800"
                        aria-label={`Filter entfernen: ${chip.label}`}
                      >
                        <X className="w-2.5 h-2.5" />
                      </button>
                    </span>
                  ))}
                  <span className="text-[11px] text-slate-400 tabular-nums hidden sm:inline">
                    · {horizonMonths} Mon.
                  </span>
                  <button
                    type="button"
                    onClick={handleResetFilters}
                    className="text-[11px] font-semibold text-blue-600 hover:text-blue-800 px-1"
                  >
                    Zurücksetzen
                  </button>
                </>
              )}

              {/* Filter Popover Panel */}
              {filterOpen && (
                <div className="absolute left-0 top-full mt-2 w-[min(560px,calc(100vw-2rem))] rounded-xl border border-slate-200 bg-white shadow-xl p-4 z-40">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                    <div>
                      <label
                        htmlFor="department-filter"
                        className="flex items-center gap-1.5 font-semibold text-slate-600 mb-1"
                      >
                        <Building2 className="w-3.5 h-3.5 text-violet-600" />
                        Abteilung
                      </label>
                      <select
                        id="department-filter"
                        value={selectedDepartmentId}
                        onChange={(e) => onSelectDepartment(e.target.value)}
                        className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-medium text-slate-900 focus:outline-none focus:border-blue-500"
                      >
                        <option value="ALL">Alle Abteilungen</option>
                        {departments.map((dept) => (
                          <option key={dept.id} value={dept.id}>
                            {dept.name} (
                            {formatPt(
                              getDepartmentNetCapacity(
                                dept.id,
                                teamCapacities,
                                people,
                                selectedResourceType
                              )
                            )}
                            /Mon.)
                          </option>
                        ))}
                        {hasUnassignedDept && (
                          <option value={UNASSIGNED_DEPARTMENT_ID}>
                            Ohne Abteilung
                          </option>
                        )}
                      </select>
                    </div>

                    <div>
                      <label
                        htmlFor="team-filter"
                        className="flex items-center gap-1.5 font-semibold text-slate-600 mb-1"
                      >
                        <Users className="w-3.5 h-3.5 text-slate-500" />
                        Team
                      </label>
                      <select
                        id="team-filter"
                        value={selectedTeam}
                        onChange={(e) => onSelectTeam(e.target.value)}
                        className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-medium text-slate-900 focus:outline-none focus:border-blue-500"
                      >
                        <option value="ALL">Alle Teams</option>
                        {visibleTeams.map((team) => {
                          const members = people.filter(
                            (p) => p.teamName === team.teamName
                          );
                          const teamNet =
                            members.length > 0
                              ? members
                                  .filter(
                                    (p) =>
                                      selectedResourceType === 'ALL' ||
                                      getPersonResourceType(p) ===
                                        selectedResourceType
                                  )
                                  .reduce(
                                    (sum, p) => sum + getPersonNetCapacity(p),
                                    0
                                  )
                              : selectedResourceType === 'external'
                              ? 0
                              : getNetCapacity(team);
                          return (
                            <option key={team.teamName} value={team.teamName}>
                              {team.teamName} ({formatPt(teamNet)}/Mon.)
                            </option>
                          );
                        })}
                      </select>
                    </div>

                    <div>
                      <label
                        htmlFor="person-filter"
                        className="flex items-center gap-1.5 font-semibold text-slate-600 mb-1"
                      >
                        <User className="w-3.5 h-3.5 text-slate-500" />
                        Person
                      </label>
                      <select
                        id="person-filter"
                        value={selectedPersonId}
                        onChange={(e) => onSelectPerson(e.target.value)}
                        className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-medium text-slate-900 focus:outline-none focus:border-blue-500"
                      >
                        <option value="ALL">Alle Personen</option>
                        <option value="UNASSIGNED">Nicht / teilweise zugewiesen</option>
                        {visiblePeople.map((person) => (
                          <option key={person.id} value={person.id}>
                            {person.name}
                            {getPersonResourceType(person) === 'external'
                              ? ' [Extern]'
                              : ''}{' '}
                            — {person.teamName} ({formatPt(getPersonNetCapacity(person))}/Mon.)
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label
                        htmlFor="layer-filter"
                        className="flex items-center gap-1.5 font-semibold text-slate-600 mb-1"
                      >
                        <Layers className="w-3.5 h-3.5 text-slate-500" />
                        Portfolio-Layer
                      </label>
                      <select
                        id="layer-filter"
                        value={selectedLayer}
                        onChange={(e) =>
                          onSelectLayer(e.target.value as PortfolioLayer | 'ALL')
                        }
                        className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-medium text-slate-900 focus:outline-none focus:border-blue-500"
                      >
                        <option value="ALL">Alle Portfolio-Layer</option>
                        {layers.map((layer) => (
                          <option key={layer.id} value={layer.id}>
                            {layer.label}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <span className="block font-semibold text-slate-600 mb-1">
                        Ressourcentyp
                      </span>
                      <div className="inline-flex w-full items-center rounded-lg border border-slate-200 bg-slate-50 p-0.5 text-xs">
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
                            className={`flex-1 px-2.5 py-1 rounded-md font-medium transition-colors ${
                              selectedResourceType === item.id
                                ? item.id === 'external'
                                  ? 'bg-amber-100 text-amber-900 shadow-sm font-semibold'
                                  : 'bg-white text-slate-900 shadow-sm font-semibold'
                                : 'text-slate-600 hover:text-slate-900'
                            }`}
                          >
                            {item.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div>
                      <span className="block font-semibold text-slate-600 mb-1">
                        Planungshorizont
                      </span>
                      <div className="inline-flex w-full items-center rounded-lg border border-slate-200 bg-slate-50 p-0.5 text-xs">
                        {([12, 15, 18] as const).map((m) => (
                          <button
                            key={m}
                            type="button"
                            onClick={() => onChangeHorizon(m)}
                            className={`flex-1 px-2.5 py-1 rounded-md font-medium transition-colors ${
                              horizonMonths === m
                                ? 'bg-white text-slate-900 shadow-sm font-semibold'
                                : 'text-slate-600 hover:text-slate-900'
                            }`}
                          >
                            {m} Mon.
                          </button>
                        ))}
                      </div>
                    </div>

                    {onChangeHorizonStartMonth && (
                      <div>
                        <label
                          htmlFor="horizon-start-month"
                          className="block font-semibold text-slate-600 mb-1"
                        >
                          Startmonat
                        </label>
                        <div className="flex items-center gap-1.5">
                          <input
                            id="horizon-start-month"
                            type="month"
                            value={horizonStartMonth || ''}
                            onChange={(e) =>
                              onChangeHorizonStartMonth(e.target.value || null)
                            }
                            className="flex-1 px-2 py-1 rounded-lg border border-slate-300 bg-white text-xs text-slate-900 focus:outline-none focus:border-blue-500"
                          />
                          {horizonStartMonth && (
                            <button
                              type="button"
                              onClick={() => onChangeHorizonStartMonth(null)}
                              className="px-2 py-1 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-[11px] font-semibold text-slate-700 shrink-0"
                              title="Startmonat auf aktuellen Monat zurücksetzen"
                            >
                              Ab heute
                            </button>
                          )}
                        </div>
                      </div>
                    )}
                  </div>

                  <div className="mt-3.5 pt-3 border-t border-slate-100 flex items-center justify-between gap-2 text-xs">
                    <button
                      type="button"
                      disabled={activeFilterChips.length === 0}
                      onClick={handleResetFilters}
                      className="font-semibold text-slate-600 hover:text-slate-900 disabled:opacity-40 disabled:cursor-not-allowed"
                    >
                      Alle Filter zurücksetzen
                    </button>
                    <button
                      type="button"
                      onClick={() => setFilterOpen(false)}
                      className="px-3 py-1 rounded-lg bg-slate-900 hover:bg-slate-800 text-white font-semibold"
                    >
                      Schließen
                    </button>
                  </div>
                </div>
              )}
            </div>
            )}

            {/* Right: Compact Scenario Comparison & Reset */}
            <div className="flex flex-wrap items-center gap-1.5">
              <div className="inline-flex items-center rounded-lg border border-slate-200 bg-slate-100 p-0.5">
                {activeView !== 'changes' && (
                  <button
                    type="button"
                    onClick={() => onChangeScenarioView('original')}
                    className={`px-2.5 py-1 rounded-md text-xs font-semibold transition-all ${
                      scenarioView === 'original'
                        ? 'bg-white text-slate-900 shadow-sm'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    Original
                  </button>
                )}
                {scenarios.length > 1 && onSelectScenario ? (
                  <select
                    aria-label="Aktives Szenario wählen"
                    value={activeScenarioId || scenarios[0].id}
                    title={
                      scenarios.find((s) => s.id === activeScenarioId)
                        ?.description || undefined
                    }
                    onChange={(e) => {
                      onSelectScenario(e.target.value);
                      onChangeScenarioView('simulated');
                    }}
                    className={`px-2.5 py-1 rounded-md text-xs font-semibold focus:outline-none cursor-pointer ${
                      activeView === 'changes' || scenarioView === 'simulated'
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
                    title={scenarios[0]?.description || undefined}
                    onClick={() => onChangeScenarioView('simulated')}
                    className={`px-2.5 py-1 rounded-md text-xs font-semibold transition-all ${
                      activeView === 'changes' || scenarioView === 'simulated'
                        ? 'bg-blue-600 text-white shadow-sm'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {scenarios[0]?.name || 'Simuliert'}
                  </button>
                )}
              </div>

              {onEditScenario &&
                (activeView === 'changes' || scenarioView === 'simulated') &&
                scenarios.length > 0 && (() => {
                  const currentSc =
                    scenarios.find((s) => s.id === activeScenarioId) ||
                    scenarios[0];
                  return (
                    <button
                      type="button"
                      onClick={() => onEditScenario(currentSc.id)}
                      className="inline-flex items-center justify-center p-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 text-slate-600 hover:text-slate-900 transition-colors"
                      aria-label="Variante bearbeiten"
                      title={
                        currentSc.description
                          ? `${currentSc.name}: ${currentSc.description} — Klicken zum Bearbeiten`
                          : 'Name & Beschreibung der aktiven Variante bearbeiten'
                      }
                    >
                      <Pencil className="w-3 h-3" />
                    </button>
                  );
                })()}

              {onCloneScenario && scenarios.length > 0 && (
                <button
                  type="button"
                  disabled={scenarios.length >= MAX_SCENARIOS}
                  onClick={() =>
                    onCloneScenario(activeScenarioId || scenarios[0].id)
                  }
                  className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-blue-50 hover:text-blue-700 disabled:opacity-40 text-xs font-semibold text-slate-700 transition-colors"
                  title="Aktives Szenario als neue What-If-Variante klonen"
                >
                  <Copy className="w-3 h-3" />
                  <span className="hidden sm:inline">+ Variante</span>
                </button>
              )}

              {activeView !== 'changes' &&
                scenarios.length > 1 &&
                onSelectCompareScenario && (
                <select
                  aria-label="Vergleichsszenario im Chart"
                  value={compareScenarioId || ''}
                  onChange={(e) =>
                    onSelectCompareScenario(e.target.value || null)
                  }
                  className="px-2 py-1.5 rounded-lg border border-violet-200 bg-violet-50 text-xs font-semibold text-violet-900 focus:outline-none max-w-[165px]"
                  title="Zweite Bedarfslinie als Vergleich im Chart einblenden"
                >
                  <option value="">Vergleich: Aus</option>
                  {scenarios
                    .filter((s) => s.id !== activeScenarioId)
                    .map((s) => (
                      <option key={s.id} value={s.id}>
                        Vgl.: {s.name}
                      </option>
                    ))}
                </select>
              )}

              {(onUndo || onRedo) && (
                <div className="inline-flex items-center rounded-lg border border-slate-200 bg-white overflow-hidden">
                  <button
                    type="button"
                    disabled={!canUndo}
                    onClick={onUndo}
                    className={`inline-flex items-center justify-center p-1.5 transition-colors border-r border-slate-200 ${
                      canUndo
                        ? 'text-slate-700 hover:bg-slate-100 hover:text-slate-900'
                        : 'text-slate-300 cursor-not-allowed'
                    }`}
                    aria-label="Rückgängig"
                    title={
                      canUndo && undoLabel
                        ? `Rückgängig: ${undoLabel} (Strg+Z)`
                        : 'Rückgängig (Strg+Z)'
                    }
                  >
                    <Undo2 className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    disabled={!canRedo}
                    onClick={onRedo}
                    className={`inline-flex items-center justify-center p-1.5 transition-colors ${
                      canRedo
                        ? 'text-slate-700 hover:bg-slate-100 hover:text-slate-900'
                        : 'text-slate-300 cursor-not-allowed'
                    }`}
                    aria-label="Wiederholen"
                    title={
                      canRedo && redoLabel
                        ? `Wiederholen: ${redoLabel} (Strg+Y)`
                        : 'Wiederholen (Strg+Y)'
                    }
                  >
                    <Redo2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}

              <div className="relative" ref={resetConfirmRef}>
                {!confirmReset ? (
                  <button
                    type="button"
                    disabled={!hasChanges}
                    onClick={() => setConfirmReset(true)}
                    className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border text-xs font-semibold transition-colors ${
                      hasChanges
                        ? 'border-amber-200 bg-amber-50 text-amber-800 hover:bg-amber-100'
                        : 'border-slate-200 bg-slate-50 text-slate-400 cursor-not-allowed'
                    }`}
                    title="Alle Änderungen im aktiven Szenario auf den CSV-Ausgangsstand zurücksetzen"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span className="hidden md:inline">Reset</span>
                  </button>
                ) : (
                  <div className="inline-flex items-center gap-1 px-2 py-1 rounded-lg border border-amber-300 bg-amber-50 text-[11px] shadow-sm">
                    <span className="font-semibold text-amber-900">
                      Reset?
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setConfirmReset(false);
                        onResetSimulation();
                      }}
                      className="px-1.5 py-0.5 rounded bg-amber-600 hover:bg-amber-700 text-white font-semibold"
                    >
                      Ja
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmReset(false)}
                      aria-label="Reset abbrechen"
                      className="p-0.5 rounded hover:bg-amber-200 text-amber-800"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {/* Read-only banner in Original mode */}
        {scenarioView === 'original' &&
          (activeView === 'projects' || activeView === 'presentation') && (
            <div className="no-print -mx-4 sm:-mx-6 lg:-mx-8 px-4 sm:px-6 lg:px-8 py-1.5 bg-amber-50 border-t border-amber-200 text-amber-900 text-xs flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Lock className="w-3.5 h-3.5 text-amber-700 shrink-0" />
                <span>
                  <strong>Ansicht: Original</strong> (CSV-Ausgangsstand · schreibgeschützt) — Änderungen sind in dieser Ansicht deaktiviert.
                </span>
              </div>
              <button
                type="button"
                onClick={() => onChangeScenarioView('simulated')}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-white hover:bg-amber-100 border border-amber-300 text-amber-900 font-semibold transition-colors"
              >
                Zu „
                {(
                  scenarios.find((s) => s.id === activeScenarioId) ||
                  scenarios[0]
                )?.name || 'Simuliert'}
                “ wechseln
              </button>
            </div>
          )}
      </div>
    </header>
  );
};
