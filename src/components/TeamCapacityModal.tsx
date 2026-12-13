import React, { useEffect, useState } from 'react';
import { Plus, Sliders, Trash2, UserPlus, Users, X } from 'lucide-react';
import { PersonCapacity, TeamCapacity } from '../types/portfolio';
import {
  getNetCapacity,
  getPersonNetCapacity,
  round1
} from '../utils/capacityEngine';

interface TeamCapacityModalProps {
  isOpen: boolean;
  teams: TeamCapacity[];
  people: PersonCapacity[];
  referencedTeamNames: string[];
  assignedPersonIds: string[];
  initialTab?: 'people' | 'teams';
  onClose: () => void;
  onSave: (
    updatedTeams: TeamCapacity[],
    updatedPeople: PersonCapacity[]
  ) => void;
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

export const TeamCapacityModal: React.FC<TeamCapacityModalProps> = ({
  isOpen,
  teams,
  people,
  referencedTeamNames,
  assignedPersonIds,
  initialTab = 'people',
  onClose,
  onSave
}) => {
  const [activeTab, setActiveTab] = useState<'people' | 'teams'>(initialTab);
  const [draftTeams, setDraftTeams] = useState<TeamCapacity[]>([]);
  const [draftPeople, setDraftPeople] = useState<PersonCapacity[]>([]);
  const [skillsTextMap, setSkillsTextMap] = useState<Record<string, string>>(
    {}
  );

  // Add Team inputs
  const [newTeamName, setNewTeamName] = useState('');

  // Add Person inputs
  const [newPersonName, setNewPersonName] = useState('');
  const [newPersonTeam, setNewPersonTeam] = useState('');
  const [newPersonSkills, setNewPersonSkills] = useState('');
  const [newPersonGross, setNewPersonGross] = useState(20);

  useEffect(() => {
    if (isOpen) {
      setActiveTab(initialTab);
      const copiedTeams = teams.map((t) => ({ ...t }));
      const copiedPeople = people.map((p) => ({
        ...p,
        skills: [...p.skills]
      }));
      setDraftTeams(copiedTeams);
      setDraftPeople(copiedPeople);

      const sMap: Record<string, string> = {};
      copiedPeople.forEach((p) => {
        sMap[p.id] = p.skills.join(', ');
      });
      setSkillsTextMap(sMap);

      setNewTeamName('');
      setNewPersonName('');
      setNewPersonTeam(copiedTeams[0]?.teamName || 'Allgemein');
      setNewPersonSkills('');
      setNewPersonGross(20);
    }
  }, [isOpen, teams, people, initialTab]);

  if (!isOpen) return null;

  const updateTeam = (idx: number, patch: Partial<TeamCapacity>) => {
    setDraftTeams((prev) =>
      prev.map((item, i) => (i === idx ? { ...item, ...patch } : item))
    );
  };

  const handleAddTeam = () => {
    const trimmed = newTeamName.trim();
    if (!trimmed) return;
    if (
      draftTeams.some((t) => t.teamName.toLowerCase() === trimmed.toLowerCase())
    ) {
      return;
    }
    setDraftTeams((prev) => [
      ...prev,
      {
        teamName: trimmed,
        grossCapacityPerMonth: 60,
        runCompliancePct: 25,
        techDebtPct: 15
      }
    ]);
    if (!newPersonTeam) {
      setNewPersonTeam(trimmed);
    }
    setNewTeamName('');
  };

  const handleDeleteTeam = (idx: number) => {
    setDraftTeams((prev) => prev.filter((_, i) => i !== idx));
  };

  const updatePerson = (id: string, patch: Partial<PersonCapacity>) => {
    setDraftPeople((prev) =>
      prev.map((item) => (item.id === id ? { ...item, ...patch } : item))
    );
  };

  const handleSkillsChange = (id: string, text: string) => {
    setSkillsTextMap((prev) => ({ ...prev, [id]: text }));
    const parsedSkills = text
      .split(/[,;]+/)
      .map((s) => s.trim())
      .filter(Boolean);
    updatePerson(id, { skills: parsedSkills });
  };

  const handleAddPerson = () => {
    const trimmedName = newPersonName.trim();
    if (!trimmedName) return;
    const teamName =
      newPersonTeam.trim() || draftTeams[0]?.teamName || 'Allgemein';
    const skills = newPersonSkills
      .split(/[,;]+/)
      .map((s) => s.trim())
      .filter(Boolean);
    const id = makeUniquePersonId(trimmedName, draftPeople);

    const newPerson: PersonCapacity = {
      id,
      name: trimmedName,
      teamName,
      skills,
      grossCapacityPerMonth: Math.max(0, newPersonGross),
      runCompliancePct: 25,
      techDebtPct: 15
    };

    setDraftPeople((prev) => [...prev, newPerson]);
    setSkillsTextMap((prev) => ({ ...prev, [id]: skills.join(', ') }));

    // Ensure team exists in draftTeams
    if (
      !draftTeams.some(
        (t) => t.teamName.toLowerCase() === teamName.toLowerCase()
      )
    ) {
      setDraftTeams((prev) => [
        ...prev,
        {
          teamName,
          grossCapacityPerMonth: newPersonGross,
          runCompliancePct: 25,
          techDebtPct: 15
        }
      ]);
    }

    setNewPersonName('');
    setNewPersonSkills('');
  };

  const handleDeletePerson = (id: string) => {
    setDraftPeople((prev) => prev.filter((p) => p.id !== id));
  };

  const handleSaveAll = () => {
    // Sync team grossCapacityPerMonth when a team has members so stored team baselines stay accurate
    const teamNamesSet = new Set(draftTeams.map((t) => t.teamName));
    const syncedTeams = draftTeams.map((team) => {
      const members = draftPeople.filter((p) => p.teamName === team.teamName);
      if (members.length === 0) return team;
      const grossSum = round1(
        members.reduce((s, p) => s + p.grossCapacityPerMonth, 0)
      );
      return {
        ...team,
        grossCapacityPerMonth: grossSum
      };
    });

    // Also ensure any person's teamName exists in syncedTeams
    draftPeople.forEach((p) => {
      if (!teamNamesSet.has(p.teamName)) {
        teamNamesSet.add(p.teamName);
        syncedTeams.push({
          teamName: p.teamName,
          grossCapacityPerMonth: p.grossCapacityPerMonth,
          runCompliancePct: p.runCompliancePct,
          techDebtPct: p.techDebtPct
        });
      }
    });

    onSave(syncedTeams, draftPeople);
    onClose();
  };

  const referencedTeamSet = new Set(
    referencedTeamNames.map((n) => n.toLowerCase())
  );
  const assignedPersonSet = new Set(assignedPersonIds);

  const availableTeamNames = Array.from(
    new Set([
      ...draftTeams.map((t) => t.teamName),
      ...draftPeople.map((p) => p.teamName)
    ])
  ).filter(Boolean);

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 max-w-5xl w-full max-h-[90vh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-slate-100 text-slate-700 flex items-center justify-center">
              <Sliders className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900">
                Personen &amp; Team-Kapazitäten konfigurieren
              </h2>
              <p className="text-xs text-slate-500">
                Netto-Kapazität = Brutto-PT × (1 − Run &amp; Compliance % − TechDebt %)
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 self-end sm:self-auto">
            <div className="inline-flex rounded-lg border border-slate-200 bg-slate-100 p-0.5 text-xs">
              <button
                type="button"
                onClick={() => setActiveTab('people')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md font-semibold transition-all ${
                  activeTab === 'people'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Users className="w-3.5 h-3.5" />
                Personen ({draftPeople.length})
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('teams')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md font-semibold transition-all ${
                  activeTab === 'teams'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Sliders className="w-3.5 h-3.5" />
                Teams ({draftTeams.length})
              </button>
            </div>

            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="p-6 overflow-y-auto space-y-4">
          {activeTab === 'people' ? (
            <>
              <div className="overflow-x-auto border border-slate-200 rounded-xl">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                      <th className="py-2.5 px-3 min-w-[160px]">Name</th>
                      <th className="py-2.5 px-3 min-w-[155px]">Team</th>
                      <th className="py-2.5 px-3 min-w-[180px]">
                        Spezialthemen / Skills
                      </th>
                      <th className="py-2.5 px-2 w-24">Brutto PT</th>
                      <th className="py-2.5 px-2 w-24">Run %</th>
                      <th className="py-2.5 px-2 w-24">TechDebt %</th>
                      <th className="py-2.5 px-3 w-28 text-right">
                        Netto / Mon.
                      </th>
                      <th className="py-2.5 px-2 w-10"></th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {draftPeople.length === 0 ? (
                      <tr>
                        <td
                          colSpan={8}
                          className="py-8 text-center text-slate-500 text-xs"
                        >
                          Noch keine Einzelpersonen angelegt. Fügen Sie unten eine Person hinzu (z.B. 20 Brutto-PT für Vollzeit).
                        </td>
                      </tr>
                    ) : (
                      draftPeople.map((person) => {
                        const net = getPersonNetCapacity(person);
                        const isAssigned = assignedPersonSet.has(person.id);

                        return (
                          <tr key={person.id} className="hover:bg-slate-50/60">
                            <td className="py-2.5 px-3">
                              <input
                                type="text"
                                value={person.name}
                                onChange={(e) =>
                                  updatePerson(person.id, {
                                    name: e.target.value
                                  })
                                }
                                className="w-full px-2 py-1.5 rounded-lg border border-slate-300 text-xs font-semibold text-slate-900"
                              />
                            </td>
                            <td className="py-2.5 px-3">
                              <select
                                value={person.teamName}
                                onChange={(e) =>
                                  updatePerson(person.id, {
                                    teamName: e.target.value
                                  })
                                }
                                className="w-full px-2 py-1.5 rounded-lg border border-slate-300 bg-white text-xs text-slate-800"
                              >
                                {availableTeamNames.map((tName) => (
                                  <option key={tName} value={tName}>
                                    {tName}
                                  </option>
                                ))}
                              </select>
                            </td>
                            <td className="py-2.5 px-3">
                              <input
                                type="text"
                                value={
                                  skillsTextMap[person.id] ??
                                  person.skills.join(', ')
                                }
                                onChange={(e) =>
                                  handleSkillsChange(person.id, e.target.value)
                                }
                                placeholder="z.B. Thema X, NIS2"
                                className="w-full px-2 py-1.5 rounded-lg border border-slate-300 text-xs text-slate-700"
                              />
                            </td>
                            <td className="py-2.5 px-2">
                              <input
                                type="number"
                                min={0}
                                max={40}
                                step={1}
                                value={person.grossCapacityPerMonth}
                                onChange={(e) =>
                                  updatePerson(person.id, {
                                    grossCapacityPerMonth: Math.max(
                                      0,
                                      Number(e.target.value) || 0
                                    )
                                  })
                                }
                                className="w-20 px-2 py-1.5 rounded-lg border border-slate-300 text-xs font-semibold text-slate-900 tabular-nums"
                              />
                            </td>
                            <td className="py-2.5 px-2">
                              <input
                                type="number"
                                min={0}
                                max={100}
                                step={5}
                                value={person.runCompliancePct}
                                onChange={(e) =>
                                  updatePerson(person.id, {
                                    runCompliancePct: Math.min(
                                      100,
                                      Math.max(0, Number(e.target.value) || 0)
                                    )
                                  })
                                }
                                className="w-18 px-2 py-1.5 rounded-lg border border-slate-300 text-xs font-semibold text-slate-900 tabular-nums"
                              />
                            </td>
                            <td className="py-2.5 px-2">
                              <input
                                type="number"
                                min={0}
                                max={100}
                                step={5}
                                value={person.techDebtPct}
                                onChange={(e) =>
                                  updatePerson(person.id, {
                                    techDebtPct: Math.min(
                                      100,
                                      Math.max(0, Number(e.target.value) || 0)
                                    )
                                  })
                                }
                                className="w-18 px-2 py-1.5 rounded-lg border border-slate-300 text-xs font-semibold text-slate-900 tabular-nums"
                              />
                            </td>
                            <td className="py-2.5 px-3 text-right tabular-nums">
                              <span className="inline-flex items-center px-2.5 py-1 rounded-lg bg-blue-50 text-blue-700 font-bold text-xs">
                                {net} PT
                              </span>
                            </td>
                            <td className="py-2.5 px-2 text-right">
                              <button
                                type="button"
                                disabled={isAssigned}
                                onClick={() => handleDeletePerson(person.id)}
                                className={`p-1.5 rounded-lg ${
                                  isAssigned
                                    ? 'text-slate-300 cursor-not-allowed'
                                    : 'text-slate-400 hover:text-red-600 hover:bg-red-50'
                                }`}
                                title={
                                  isAssigned
                                    ? 'Person ist noch Projekten zugewiesen'
                                    : 'Person entfernen'
                                }
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>

              {/* Add Person Form */}
              <div className="bg-slate-50 border border-slate-200 rounded-xl p-3.5 flex flex-wrap items-end gap-2.5 text-xs">
                <div className="flex-1 min-w-[150px]">
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    Neue Person (Name)
                  </label>
                  <input
                    type="text"
                    value={newPersonName}
                    onChange={(e) => setNewPersonName(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') handleAddPerson();
                    }}
                    placeholder="z.B. Max Mustermann"
                    className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-xs text-slate-800 focus:outline-none focus:border-blue-500"
                  />
                </div>
                <div className="min-w-[160px]">
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    Team
                  </label>
                  <select
                    value={newPersonTeam}
                    onChange={(e) => setNewPersonTeam(e.target.value)}
                    className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-xs text-slate-800"
                  >
                    {availableTeamNames.map((tName) => (
                      <option key={tName} value={tName}>
                        {tName}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="flex-1 min-w-[180px]">
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    Spezialthemen (kommagetrennt)
                  </label>
                  <input
                    type="text"
                    value={newPersonSkills}
                    onChange={(e) => setNewPersonSkills(e.target.value)}
                    placeholder="z.B. Thema X, SAP, IAM"
                    className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-xs text-slate-800 focus:outline-none focus:border-blue-500"
                  />
                </div>
                <div className="w-24">
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    Brutto (PT)
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={40}
                    step={1}
                    value={newPersonGross}
                    onChange={(e) =>
                      setNewPersonGross(Math.max(0, Number(e.target.value) || 0))
                    }
                    className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-semibold tabular-nums"
                  />
                </div>
                <button
                  type="button"
                  onClick={handleAddPerson}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold"
                >
                  <UserPlus className="w-3.5 h-3.5" />
                  Person ergänzen
                </button>
              </div>
            </>
          ) : (
            <>
              <div className="overflow-x-auto border border-slate-200 rounded-xl">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                      <th className="py-2.5 px-4">Team / Engpass-Rolle</th>
                      <th className="py-2.5 px-3 w-32">Brutto (PT/Mon.)</th>
                      <th className="py-2.5 px-3 w-32">
                        Run &amp; Compliance %
                      </th>
                      <th className="py-2.5 px-3 w-28">TechDebt %</th>
                      <th className="py-2.5 px-4 w-36 text-right">
                        Netto (PT/Mon.)
                      </th>
                      <th className="py-2.5 px-3 w-12"></th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {draftTeams.map((team, idx) => {
                      const members = draftPeople.filter(
                        (p) => p.teamName === team.teamName
                      );
                      const hasMembers = members.length > 0;
                      const derivedGross = round1(
                        members.reduce((s, p) => s + p.grossCapacityPerMonth, 0)
                      );
                      const derivedNet = round1(
                        members.reduce((s, p) => s + getPersonNetCapacity(p), 0)
                      );
                      const net = hasMembers ? derivedNet : getNetCapacity(team);
                      const displayGross = hasMembers
                        ? derivedGross
                        : team.grossCapacityPerMonth;
                      const totalDedPct = hasMembers
                        ? displayGross > 0
                          ? Math.round((1 - net / displayGross) * 100)
                          : 0
                        : Math.min(100, team.runCompliancePct + team.techDebtPct);
                      const isReferenced =
                        hasMembers ||
                        referencedTeamSet.has(team.teamName.toLowerCase());

                      return (
                        <tr
                          key={team.teamName}
                          className="hover:bg-slate-50/60"
                        >
                          <td className="py-3 px-4">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="font-semibold text-slate-900">
                                {team.teamName}
                              </span>
                              {hasMembers && (
                                <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-700 border border-indigo-200 text-[10px] font-semibold">
                                  Aus {members.length}{' '}
                                  {members.length === 1 ? 'Person' : 'Personen'}{' '}
                                  berechnet
                                </span>
                              )}
                            </div>
                            <div className="mt-1.5 h-1.5 w-44 rounded-full bg-slate-100 overflow-hidden flex">
                              <div
                                className="bg-blue-600"
                                style={{
                                  width: `${Math.max(0, 100 - totalDedPct)}%`
                                }}
                                title="Verfügbare Netto-Kapazität"
                              />
                              {!hasMembers ? (
                                <>
                                  <div
                                    className="bg-slate-400"
                                    style={{
                                      width: `${team.runCompliancePct}%`
                                    }}
                                    title="Run & Compliance"
                                  />
                                  <div
                                    className="bg-teal-500"
                                    style={{ width: `${team.techDebtPct}%` }}
                                    title="TechDebt"
                                  />
                                </>
                              ) : (
                                <div
                                  className="bg-slate-400"
                                  style={{ width: `${totalDedPct}%` }}
                                  title="Abzüge gesamt"
                                />
                              )}
                            </div>
                          </td>
                          <td className="py-3 px-3">
                            <input
                              type="number"
                              min={0}
                              max={2000}
                              step={5}
                              disabled={hasMembers}
                              value={displayGross}
                              onChange={(e) =>
                                updateTeam(idx, {
                                  grossCapacityPerMonth: Math.max(
                                    0,
                                    Number(e.target.value) || 0
                                  )
                                })
                              }
                              title={
                                hasMembers
                                  ? 'Wird automatisch aus den zugeordneten Personen summiert'
                                  : undefined
                              }
                              className={`w-24 px-2.5 py-1.5 rounded-lg border text-xs font-semibold tabular-nums ${
                                hasMembers
                                  ? 'border-slate-200 bg-slate-100 text-slate-500 cursor-not-allowed'
                                  : 'border-slate-300 text-slate-900'
                              }`}
                            />
                          </td>
                          <td className="py-3 px-3">
                            {hasMembers ? (
                              <span className="text-[11px] text-slate-400">
                                je Person
                              </span>
                            ) : (
                              <input
                                type="number"
                                min={0}
                                max={100}
                                step={5}
                                value={team.runCompliancePct}
                                onChange={(e) =>
                                  updateTeam(idx, {
                                    runCompliancePct: Math.min(
                                      100,
                                      Math.max(0, Number(e.target.value) || 0)
                                    )
                                  })
                                }
                                className="w-20 px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs font-semibold text-slate-900 tabular-nums"
                              />
                            )}
                          </td>
                          <td className="py-3 px-3">
                            {hasMembers ? (
                              <span className="text-[11px] text-slate-400">
                                je Person
                              </span>
                            ) : (
                              <input
                                type="number"
                                min={0}
                                max={100}
                                step={5}
                                value={team.techDebtPct}
                                onChange={(e) =>
                                  updateTeam(idx, {
                                    techDebtPct: Math.min(
                                      100,
                                      Math.max(0, Number(e.target.value) || 0)
                                    )
                                  })
                                }
                                className="w-20 px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs font-semibold text-slate-900 tabular-nums"
                              />
                            )}
                          </td>
                          <td className="py-3 px-4 text-right tabular-nums">
                            <span className="inline-flex items-center px-2.5 py-1 rounded-lg bg-blue-50 text-blue-700 font-bold text-xs">
                              {net} PT
                            </span>
                            {!hasMembers &&
                              team.runCompliancePct + team.techDebtPct > 100 && (
                                <div className="text-[10px] text-red-600 mt-0.5">
                                  Abzüge &gt; 100 %
                                </div>
                              )}
                          </td>
                          <td className="py-3 px-3 text-right">
                            <button
                              type="button"
                              disabled={isReferenced}
                              onClick={() => handleDeleteTeam(idx)}
                              className={`p-1.5 rounded-lg ${
                                isReferenced
                                  ? 'text-slate-300 cursor-not-allowed'
                                  : 'text-slate-400 hover:text-red-600 hover:bg-red-50'
                              }`}
                              title={
                                isReferenced
                                  ? 'Team wird noch von Projekten oder Personen verwendet'
                                  : 'Team entfernen'
                              }
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {/* Add Custom Team */}
              <div className="flex flex-wrap items-center gap-2 pt-2">
                <input
                  type="text"
                  value={newTeamName}
                  onChange={(e) => setNewTeamName(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') handleAddTeam();
                  }}
                  placeholder="Neues Team oder Engpass-Rolle hinzufügen (z.B. Mobile Apps)..."
                  className="flex-1 min-w-[240px] px-3 py-2 rounded-lg border border-slate-300 text-xs text-slate-800 focus:outline-none focus:border-blue-500"
                />
                <button
                  type="button"
                  onClick={handleAddTeam}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Team ergänzen
                </button>
              </div>
            </>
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
            onClick={handleSaveAll}
            className="px-5 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold shadow-sm"
          >
            Kapazitäten speichern
          </button>
        </div>
      </div>
    </div>
  );
};
