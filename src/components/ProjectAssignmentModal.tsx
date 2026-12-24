import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Plus,
  RotateCcw,
  Search,
  UserCheck,
  UserPlus,
  Users,
  X
} from 'lucide-react';
import {
  LayerConfig,
  PersonCapacity,
  PersonLoadSummary,
  PortfolioLayer,
  Project,
  ProjectAssignment,
  ResourceType,
  TeamCapacity,
  getLayerBadgeStyle,
  getPersonResourceType,
  resolveLayerConfig
} from '../types/portfolio';
import { getPersonNetCapacity, round1 } from '../utils/capacityEngine';
import { formatDateDE } from '../utils/dateUtils';

interface ProjectAssignmentModalProps {
  isOpen: boolean;
  project: Project | null;
  layers: LayerConfig[];
  people: PersonCapacity[];
  teams: TeamCapacity[];
  personSummaries: PersonLoadSummary[];
  onClose: () => void;
  onSave: (
    projectId: string,
    assignments: ProjectAssignment[],
    updatedEffortDays?: number,
    updatedTeams?: string[],
    updatedProjectLeadId?: string | null,
    updatedLayer?: PortfolioLayer
  ) => void;
  onQuickAddPerson: (person: PersonCapacity) => void;
}

function makeUniquePersonId(name: string, existing: PersonCapacity[]): string {
  const base = name
    .toLowerCase()
    .replace(/ä/g, 'ae')
    .replace(/ö/g, 'oe')
    .replace(/ü/g, 'ue')
    .replace(/ß/g, 'ss')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 24);
  const prefix = base ? `person-${base}` : 'person';
  const used = new Set(existing.map((p) => p.id));
  if (!used.has(prefix)) return prefix;
  let idx = 2;
  while (used.has(`${prefix}-${idx}`)) {
    idx += 1;
  }
  return `${prefix}-${idx}`;
}

export const ProjectAssignmentModal: React.FC<ProjectAssignmentModalProps> = ({
  isOpen,
  project,
  layers,
  people,
  teams,
  personSummaries,
  onClose,
  onSave,
  onQuickAddPerson
}) => {
  const [draftMap, setDraftMap] = useState<Record<string, number>>({});
  const [draftTeams, setDraftTeams] = useState<string[]>([]);
  const [draftLayer, setDraftLayer] = useState<PortfolioLayer>('');
  const [draftProjectLeadId, setDraftProjectLeadId] = useState<string | null>(
    null
  );
  const [searchQuery, setSearchQuery] = useState('');
  const [adjustProjectEffort, setAdjustProjectEffort] = useState(false);

  // Quick-add person state
  const [showAddForm, setShowAddForm] = useState(false);
  const [newName, setNewName] = useState('');
  const [newTeam, setNewTeam] = useState('');
  const [newSkills, setNewSkills] = useState('');
  const [newGross, setNewGross] = useState(20);
  const [newType, setNewType] = useState<ResourceType>('internal');
  const [newVendor, setNewVendor] = useState('');
  const [newContractEnd, setNewContractEnd] = useState('');

  useEffect(() => {
    if (isOpen && project) {
      const next: Record<string, number> = {};
      (project.assignments || []).forEach((a) => {
        if (a.effortDays > 0) {
          next[a.personId] = round1((next[a.personId] || 0) + a.effortDays);
        }
      });
      setDraftMap(next);
      setDraftTeams(
        project.teams.length > 0 ? [...project.teams] : ['Allgemein']
      );
      setDraftLayer(project.layer);
      setDraftProjectLeadId(project.projectLeadId ?? null);
      setSearchQuery('');
      setAdjustProjectEffort(false);
      setShowAddForm(false);
      setNewName('');
      setNewTeam(project.teams[0] || teams[0]?.teamName || 'Allgemein');
      setNewSkills('');
      setNewGross(20);
      setNewType('internal');
      setNewVendor('');
      setNewContractEnd('');
    }
  }, [isOpen, project, teams]);

  const summaryByPersonId = useMemo(() => {
    const map = new Map<string, PersonLoadSummary>();
    personSummaries.forEach((s) => map.set(s.person.id, s));
    return map;
  }, [personSummaries]);

  const selectedIds = useMemo(
    () => Object.keys(draftMap).filter((id) => (draftMap[id] ?? 0) >= 0),
    [draftMap]
  );

  const assignedTotal = useMemo(
    () =>
      round1(
        Object.values(draftMap).reduce((sum, val) => sum + Math.max(0, val || 0), 0)
      ),
    [draftMap]
  );

  const filteredPeople = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = people.filter((p) => {
      if (!q) return true;
      const resLabel =
        getPersonResourceType(p) === 'external'
          ? `extern ${p.vendor || ''}`
          : 'intern';
      const hay = `${p.name} ${p.teamName} ${resLabel} ${p.skills.join(' ')}`.toLowerCase();
      return hay.includes(q);
    });
    // Sort selected people first, then project's own teams, then alphabetically
    const projectTeams = new Set(draftTeams);
    return [...list].sort((a, b) => {
      const aSel = a.id in draftMap ? 1 : 0;
      const bSel = b.id in draftMap ? 1 : 0;
      if (aSel !== bSel) return bSel - aSel;
      const aMatch = projectTeams.has(a.teamName) ? 1 : 0;
      const bMatch = projectTeams.has(b.teamName) ? 1 : 0;
      if (aMatch !== bMatch) return bMatch - aMatch;
      return a.name.localeCompare(b.name, 'de');
    });
  }, [people, searchQuery, draftMap, draftTeams]);

  if (!isOpen || !project) return null;

  const layerCfg = resolveLayerConfig(draftLayer || project.layer, layers);
  const diffPt = round1(project.effortDays - assignedTotal);
  const isBalanced = Math.abs(diffPt) <= 0.1;

  const togglePerson = (personId: string) => {
    setDraftMap((prev) => {
      if (personId in prev) {
        const copy = { ...prev };
        delete copy[personId];
        return copy;
      }
      const existingSelectedCount = Object.keys(prev).length;
      const currentSum = round1(
        Object.values(prev).reduce((s, v) => s + Math.max(0, v || 0), 0)
      );
      const remaining = Math.max(0, round1(project.effortDays - currentSum));
      const initialShare =
        existingSelectedCount === 0
          ? project.effortDays
          : remaining > 0
          ? remaining
          : 10;
      return {
        ...prev,
        [personId]: initialShare
      };
    });
  };

  const updatePersonEffort = (personId: string, val: number) => {
    setDraftMap((prev) => ({
      ...prev,
      [personId]: Math.max(0, round1(val))
    }));
  };

  const handleSplitEvenly = () => {
    if (selectedIds.length === 0) return;
    const count = selectedIds.length;
    const base = round1(project.effortDays / count);
    const remainder = round1(project.effortDays - base * count);
    const next: Record<string, number> = {};
    selectedIds.forEach((id, idx) => {
      next[id] = idx === 0 ? Math.max(0, round1(base + remainder)) : base;
    });
    setDraftMap(next);
  };

  const handleClear = () => {
    setDraftMap({});
  };

  const handleRestoreOriginal = () => {
    const next: Record<string, number> = {};
    (project.originalAssignments || []).forEach((a) => {
      if (a.effortDays > 0) {
        next[a.personId] = round1((next[a.personId] || 0) + a.effortDays);
      }
    });
    setDraftMap(next);
    setDraftLayer(project.originalLayer);
    setDraftProjectLeadId(project.originalProjectLeadId ?? null);
  };

  const handleCreateQuickPerson = () => {
    const trimmed = newName.trim();
    if (!trimmed) return;
    const skills = newSkills
      .split(/[,;]+/)
      .map((s) => s.trim())
      .filter(Boolean);
    const isExternal = newType === 'external';
    const newPerson: PersonCapacity = {
      id: makeUniquePersonId(trimmed, people),
      name: trimmed,
      teamName: newTeam.trim() || project.teams[0] || 'Allgemein',
      skills,
      grossCapacityPerMonth: Math.max(0, newGross),
      runPct: isExternal ? 10 : 40,
      resourceType: newType,
      vendor: isExternal ? newVendor.trim() : '',
      contractEndDate: isExternal && newContractEnd ? newContractEnd : null
    };
    onQuickAddPerson(newPerson);

    const currentSum = round1(
      Object.values(draftMap).reduce((s, v) => s + Math.max(0, v || 0), 0)
    );
    const remaining = Math.max(0, round1(project.effortDays - currentSum));
    setDraftMap((prev) => ({
      ...prev,
      [newPerson.id]:
        Object.keys(prev).length === 0
          ? project.effortDays
          : remaining > 0
          ? remaining
          : 10
    }));
    setNewName('');
    setNewSkills('');
    setNewType('internal');
    setNewVendor('');
    setNewContractEnd('');
    setShowAddForm(false);
  };

  const handleSave = () => {
    const assignments: ProjectAssignment[] = Object.entries(draftMap)
      .filter(([, effortDays]) => effortDays > 0)
      .map(([personId, effortDays]) => ({
        personId,
        effortDays: round1(effortDays)
      }));

    onSave(
      project.id,
      assignments,
      adjustProjectEffort && assignedTotal > 0 ? assignedTotal : undefined,
      draftTeams,
      draftProjectLeadId,
      draftLayer || project.layer
    );
    onClose();
  };

  const toggleProjectTeam = (teamName: string) => {
    setDraftTeams((prev) => {
      if (prev.includes(teamName)) {
        if (prev.length <= 1) return prev;
        return prev.filter((t) => t !== teamName);
      }
      return [...prev, teamName];
    });
  };

  const applyTeamsFromSelectedPeople = () => {
    const selectedTeamSet = new Set<string>();
    people.forEach((p) => {
      if (p.id in draftMap && p.teamName) {
        selectedTeamSet.add(p.teamName);
      }
    });
    if (selectedTeamSet.size > 0) {
      setDraftTeams(Array.from(selectedTeamSet));
    }
  };

  const availableTeams = Array.from(
    new Set([
      ...teams.map((t) => t.teamName),
      ...draftTeams
    ])
  ).filter(Boolean);

  const peopleGroupedByTeam = (() => {
    const map = new Map<string, PersonCapacity[]>();
    people.forEach((person) => {
      const t = person.teamName || 'Allgemein';
      const arr = map.get(t) || [];
      arr.push(person);
      map.set(t, arr);
    });
    return Array.from(map.entries())
      .sort(([a], [b]) => a.localeCompare(b, 'de'))
      .map(([teamName, members]) => ({
        teamName,
        members: [...members].sort((a, b) => a.name.localeCompare(b.name, 'de'))
      }));
  })();

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 max-w-3xl w-full max-h-[90vh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-200 flex items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="w-9 h-9 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center shrink-0 mt-0.5">
              <Users className="w-4 h-4" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <span className="font-mono text-xs font-semibold px-1.5 py-0.5 rounded bg-slate-100 text-slate-700">
                  {project.key}
                </span>
                <span
                  className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold border"
                  style={getLayerBadgeStyle(layerCfg.color)}
                >
                  {layerCfg.shortLabel}
                </span>
                <span className="text-xs font-bold text-slate-700 tabular-nums">
                  Projektaufwand: {project.effortDays} PT
                </span>
              </div>
              <h2 className="text-base font-bold text-slate-900 mt-1">
                {project.title}
              </h2>
              <p className="text-xs text-slate-500">
                Teams &amp; Personen inkl. individueller PT-Anteile zuweisen
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Allocation Summary & Quick Actions */}
        <div className="px-6 py-3 bg-slate-50 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5">
          <div className="flex items-center gap-2 flex-wrap text-xs">
            <span
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg font-semibold tabular-nums border ${
                isBalanced
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                  : diffPt > 0
                  ? 'bg-amber-50 border-amber-200 text-amber-800'
                  : 'bg-blue-50 border-blue-200 text-blue-800'
              }`}
            >
              {isBalanced ? (
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
              ) : (
                <AlertCircle className="w-3.5 h-3.5" />
              )}
              Zugewiesen: {assignedTotal} / {project.effortDays} PT
              {!isBalanced && (
                <span>
                  ({diffPt > 0 ? `${diffPt} PT offen` : `+${Math.abs(diffPt)} PT mehr`})
                </span>
              )}
            </span>

            {diffPt < -0.1 && (
              <label className="inline-flex items-center gap-1.5 text-xs text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={adjustProjectEffort}
                  onChange={(e) => setAdjustProjectEffort(e.target.checked)}
                  className="rounded border-slate-300 text-blue-600"
                />
                <span>Projektaufwand auf {assignedTotal} PT anpassen</span>
              </label>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              disabled={selectedIds.length === 0}
              onClick={handleSplitEvenly}
              className="px-2.5 py-1 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 disabled:opacity-40 text-xs font-medium text-slate-700"
            >
              Gleichmäßig aufteilen
            </button>
            <button
              type="button"
              onClick={handleRestoreOriginal}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 text-xs font-medium text-slate-700"
            >
              <RotateCcw className="w-3 h-3" />
              Original
            </button>
            <button
              type="button"
              disabled={selectedIds.length === 0}
              onClick={handleClear}
              className="px-2.5 py-1 rounded-lg border border-slate-200 bg-white hover:bg-rose-50 hover:text-rose-700 disabled:opacity-40 text-xs font-medium text-slate-600"
            >
              Leeren
            </button>
          </div>
        </div>

        {/* Project Lead + Project Teams + Search & Quick Add Person */}
        <div className="px-6 pt-4 pb-2 space-y-3">
          <div className="p-3 rounded-xl border border-sky-200 bg-sky-50/50 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5">
            <div className="flex items-center gap-2">
              <div className="w-7 h-7 rounded-lg bg-sky-100 text-sky-700 flex items-center justify-center shrink-0">
                <UserCheck className="w-4 h-4" />
              </div>
              <div>
                <label
                  htmlFor="project-lead-select"
                  className="block text-[11px] font-bold uppercase tracking-wider text-sky-900"
                >
                  Projektleiter (aus allen Teams)
                </label>
                <p className="text-[10px] text-sky-700/80">
                  Verantwortungsrolle — wird nicht doppelt auf PT-Kapazität angerechnet
                </p>
              </div>
            </div>
            <select
              id="project-lead-select"
              value={draftProjectLeadId ?? ''}
              onChange={(e) => setDraftProjectLeadId(e.target.value || null)}
              className="px-2.5 py-1.5 rounded-lg border border-sky-300 bg-white text-xs font-semibold text-slate-800 focus:outline-none focus:border-sky-500 min-w-[240px]"
            >
              <option value="">— Kein Projektleiter —</option>
              {peopleGroupedByTeam.map((group) => (
                <optgroup key={group.teamName} label={group.teamName}>
                  {group.members.map((person) => (
                    <option key={person.id} value={person.id}>
                      {person.name} ({person.teamName})
                    </option>
                  ))}
                </optgroup>
              ))}
            </select>
          </div>

          <div className="p-3 rounded-xl border border-slate-200 bg-slate-50/70 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-600">
                Zugeordnete Teams ({draftTeams.length})
              </span>
              {selectedIds.length > 0 && (
                <button
                  type="button"
                  onClick={applyTeamsFromSelectedPeople}
                  className="text-[11px] font-semibold text-blue-600 hover:text-blue-700"
                >
                  Teams aus Personen übernehmen
                </button>
              )}
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <label
                htmlFor="project-layer-select"
                className="text-[11px] font-bold uppercase tracking-wider text-slate-600"
              >
                Layer:
              </label>
              <select
                id="project-layer-select"
                value={draftLayer}
                onChange={(e) => setDraftLayer(e.target.value)}
                className="px-2.5 py-1 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-800 focus:outline-none focus:border-blue-500"
              >
                {layers.map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.label}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div className="flex flex-wrap gap-1.5 -mt-1.5">
            {availableTeams.map((tName) => {
              const active = draftTeams.includes(tName);
              return (
                <button
                  key={tName}
                  type="button"
                  onClick={() => toggleProjectTeam(tName)}
                  className={`px-2.5 py-1 rounded-full text-[11px] font-semibold border transition-colors ${
                    active
                      ? 'bg-slate-900 border-slate-900 text-white'
                      : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  {tName}
                </button>
              );
            })}
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div className="relative flex-1">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Person, Team oder Spezialthema suchen (z.B. NIS2, SAP, Kubernetes)..."
                className="w-full pl-8 pr-3 py-2 rounded-lg border border-slate-300 text-xs text-slate-800 focus:outline-none focus:border-blue-500"
              />
            </div>
            <button
              type="button"
              onClick={() => setShowAddForm((v) => !v)}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs font-semibold text-slate-700 shrink-0"
            >
              <UserPlus className="w-3.5 h-3.5 text-slate-500" />
              Neue Person anlegen
            </button>
          </div>

          {showAddForm && (
            <div className="p-3 rounded-xl border border-blue-200 bg-blue-50/60 flex flex-wrap items-end gap-2 text-xs">
              <div className="flex-1 min-w-[150px]">
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                  Name
                </label>
                <input
                  type="text"
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  placeholder="z.B. Max Mustermann"
                  className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-xs"
                />
              </div>
              <div className="w-28">
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                  Typ
                </label>
                <select
                  value={newType}
                  onChange={(e) => setNewType(e.target.value as ResourceType)}
                  className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-semibold"
                >
                  <option value="internal">Intern</option>
                  <option value="external">Extern</option>
                </select>
              </div>
              {newType === 'external' && (
                <>
                  <div className="min-w-[140px]">
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                      Dienstleister (opt.)
                    </label>
                    <input
                      type="text"
                      value={newVendor}
                      onChange={(e) => setNewVendor(e.target.value)}
                      placeholder="z.B. GmbH / AG"
                      className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-xs"
                    />
                  </div>
                  <div className="w-36">
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                      Vertragsende (opt.)
                    </label>
                    <input
                      type="date"
                      value={newContractEnd}
                      onChange={(e) => setNewContractEnd(e.target.value)}
                      className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-xs"
                    />
                  </div>
                </>
              )}
              <div className="min-w-[150px]">
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                  Team
                </label>
                <select
                  value={newTeam}
                  onChange={(e) => setNewTeam(e.target.value)}
                  className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-xs"
                >
                  {availableTeams.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
              </div>
              <div className="flex-1 min-w-[160px]">
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                  Spezialthemen (kommagetrennt)
                </label>
                <input
                  type="text"
                  value={newSkills}
                  onChange={(e) => setNewSkills(e.target.value)}
                  placeholder="z.B. Thema X, Firewall"
                  className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-xs"
                />
              </div>
              <div className="w-24">
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                  Brutto PT
                </label>
                <input
                  type="number"
                  min={0}
                  max={40}
                  step={1}
                  value={newGross}
                  onChange={(e) => setNewGross(Math.max(0, Number(e.target.value) || 0))}
                  className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-xs tabular-nums"
                />
              </div>
              <button
                type="button"
                onClick={handleCreateQuickPerson}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-semibold"
              >
                <Plus className="w-3.5 h-3.5" />
                Hinzufügen
              </button>
            </div>
          )}
        </div>

        {/* People List */}
        <div className="px-6 pb-4 overflow-y-auto flex-1 space-y-2">
          {filteredPeople.length === 0 ? (
            <div className="py-10 text-center text-xs text-slate-500 border border-dashed border-slate-200 rounded-xl">
              {people.length === 0
                ? 'Noch keine Personen angelegt. Klicken Sie oben auf „Neue Person anlegen“, um jemanden hinzuzufügen.'
                : 'Keine passenden Personen für die Suche gefunden.'}
            </div>
          ) : (
            filteredPeople.map((person) => {
              const isSelected = person.id in draftMap;
              const effortVal = draftMap[person.id] ?? 0;
              const summary = summaryByPersonId.get(person.id);
              const netCap = getPersonNetCapacity(person);
              const peak = summary?.maxUtilizationPct ?? 0;

              return (
                <div
                  key={person.id}
                  className={`rounded-xl border p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 transition-colors ${
                    isSelected
                      ? 'border-blue-300 bg-blue-50/40'
                      : 'border-slate-200 bg-white hover:bg-slate-50/70'
                  }`}
                >
                  <label className="flex items-start gap-3 cursor-pointer flex-1 min-w-0">
                    <input
                      type="checkbox"
                      checked={isSelected}
                      onChange={() => togglePerson(person.id)}
                      className="mt-1 rounded border-slate-300 text-blue-600"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-xs font-bold text-slate-900">
                          {person.name}
                        </span>
                        {getPersonResourceType(person) === 'external' ? (
                          <span className="px-1.5 py-0.5 rounded bg-amber-50 border border-amber-200 text-amber-800 text-[10px] font-bold">
                            Extern
                            {person.vendor ? ` · ${person.vendor}` : ''}
                            {person.contractEndDate
                              ? ` (bis ${formatDateDE(person.contractEndDate)})`
                              : ''}
                          </span>
                        ) : (
                          <span className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 text-[10px] font-medium">
                            Intern
                          </span>
                        )}
                        <span className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 text-[10px] font-medium">
                          {person.teamName}
                        </span>
                        <span className="text-[11px] text-slate-500 tabular-nums">
                          {netCap} PT Project/Mon.
                        </span>
                        {summary && (
                          <span
                            className={`px-1.5 py-0.5 rounded-full text-[10px] font-bold tabular-nums ${
                              peak > 100
                                ? 'bg-red-100 text-red-700'
                                : peak >= 80
                                ? 'bg-amber-100 text-amber-800'
                                : 'bg-emerald-50 text-emerald-700'
                            }`}
                            title={
                              summary.peakMonthLabel
                                ? `Aktuelle Peak-Auslastung im Monat ${summary.peakMonthLabel}`
                                : undefined
                            }
                          >
                            Peak {peak >= 999 ? '>999%' : `${peak}%`}
                          </span>
                        )}
                      </div>
                      {person.skills.length > 0 && (
                        <div className="mt-1 flex flex-wrap gap-1">
                          {person.skills.map((skill) => (
                            <span
                              key={skill}
                              className="inline-flex items-center px-1.5 py-0.5 rounded bg-indigo-50 text-indigo-700 text-[10px] font-medium"
                            >
                              {skill}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                  </label>

                  {isSelected && (
                    <div className="flex items-center gap-2 shrink-0 pl-7 sm:pl-0">
                      <span className="text-[11px] text-slate-500 font-medium">
                        Anteil:
                      </span>
                      <input
                        type="number"
                        min={0}
                        max={2000}
                        step={0.5}
                        value={effortVal}
                        onChange={(e) =>
                          updatePersonEffort(
                            person.id,
                            Number(e.target.value) || 0
                          )
                        }
                        className="w-20 px-2.5 py-1.5 rounded-lg border border-blue-300 bg-white text-xs font-bold text-slate-900 tabular-nums text-right focus:outline-none focus:border-blue-500"
                      />
                      <span className="text-xs font-semibold text-slate-600">
                        PT
                      </span>
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>

        {/* Footer */}
        <div className="px-6 py-4 border-t border-slate-200 bg-slate-50 flex items-center justify-end gap-2.5">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700"
          >
            Abbrechen
          </button>
          <button
            type="button"
            onClick={handleSave}
            className="px-5 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold shadow-sm"
          >
            Zuweisung speichern
          </button>
        </div>
      </div>
    </div>
  );
};
