import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ChevronDown,
  ChevronUp,
  Palmtree,
  Search,
  Trash2,
  UserPlus,
  X
} from 'lucide-react';
import {
  Department,
  MonthBucket,
  PersonCapacity,
  ResourceType,
  ResourceTypeFilter,
  getPersonResourceType
} from '../../types/portfolio';
import { getPersonNetCapacity, round1 } from '../../utils/capacityEngine';
import { formatDateShortDE } from '../../utils/dateUtils';
import { formatPt } from '../../utils/formatters';
import { PersonAssignedProjectInfo, TeamDraftItem } from './types';

interface PeopleTabProps {
  draftPeople: PersonCapacity[];
  draftDepartments: Department[];
  draftTeams: TeamDraftItem[];
  availableTeamNames: string[];
  months: MonthBucket[];
  skillsTextMap: Record<string, string>;
  assignedPersonSet: Set<string>;
  assignedProjectsByPersonId?: Record<string, PersonAssignedProjectInfo[]>;
  newPersonName: string;
  newPersonType: ResourceType;
  newPersonStartDate: string;
  newPersonVendor: string;
  newPersonContractEnd: string;
  newPersonDayRate: string;
  newPersonTeam: string;
  newPersonSkills: string;
  newPersonGross: number;
  onChangeNewPersonName: (value: string) => void;
  onChangeNewPersonType: (value: ResourceType) => void;
  onChangeNewPersonStartDate: (value: string) => void;
  onChangeNewPersonVendor: (value: string) => void;
  onChangeNewPersonContractEnd: (value: string) => void;
  onChangeNewPersonDayRate: (value: string) => void;
  onChangeNewPersonTeam: (value: string) => void;
  onChangeNewPersonSkills: (value: string) => void;
  onChangeNewPersonGross: (value: number) => void;
  onUpdatePerson: (personId: string, patch: Partial<PersonCapacity>) => void;
  onSkillsChange: (personId: string, rawSkills: string) => void;
  onDeletePerson: (personId: string) => void;
  onAddPerson: () => void;
  onOpenPersonVacations: (personId: string) => void;
}

export const PeopleTab: React.FC<PeopleTabProps> = ({
  draftPeople,
  draftDepartments,
  draftTeams,
  availableTeamNames,
  months,
  skillsTextMap,
  assignedPersonSet,
  assignedProjectsByPersonId = {},
  newPersonName,
  newPersonType,
  newPersonStartDate,
  newPersonVendor,
  newPersonContractEnd,
  newPersonDayRate,
  newPersonTeam,
  newPersonSkills,
  newPersonGross,
  onChangeNewPersonName,
  onChangeNewPersonType,
  onChangeNewPersonStartDate,
  onChangeNewPersonVendor,
  onChangeNewPersonContractEnd,
  onChangeNewPersonDayRate,
  onChangeNewPersonTeam,
  onChangeNewPersonSkills,
  onChangeNewPersonGross,
  onUpdatePerson,
  onSkillsChange,
  onDeletePerson,
  onAddPerson,
  onOpenPersonVacations
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [teamFilter, setTeamFilter] = useState('ALL');
  const [typeFilter, setTypeFilter] = useState<ResourceTypeFilter>('ALL');
  const [expandedDetailIds, setExpandedDetailIds] = useState<Set<string>>(
    new Set()
  );
  const [pendingDeletePerson, setPendingDeletePerson] =
    useState<PersonCapacity | null>(null);

  useEffect(() => {
    if (!pendingDeletePerson) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        setPendingDeletePerson(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [pendingDeletePerson]);

  const togglePersonDetails = (personId: string) => {
    setExpandedDetailIds((prev) => {
      const next = new Set(prev);
      if (next.has(personId)) next.delete(personId);
      else next.add(personId);
      return next;
    });
  };

  const filteredPeople = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return draftPeople.filter((p) => {
      if (teamFilter !== 'ALL' && p.teamName !== teamFilter) return false;
      if (typeFilter !== 'ALL' && getPersonResourceType(p) !== typeFilter) {
        return false;
      }
      if (q) {
        const hay = `${p.name} ${p.teamName} ${p.skills.join(' ')} ${
          p.vendor || ''
        }`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [draftPeople, searchQuery, teamFilter, typeFilter]);

  const hasActiveFilter =
    searchQuery.trim().length > 0 ||
    teamFilter !== 'ALL' ||
    typeFilter !== 'ALL';

  return (
    <>
      {/* Compact local display filter */}
      {draftPeople.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Name, Skill, Dienstleister..."
                className="pl-8 pr-7 py-1.5 rounded-lg border border-slate-200 bg-white text-xs text-slate-800 placeholder:text-slate-400 focus:outline-none focus:border-blue-400 w-56"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  aria-label="Suche leeren"
                  className="absolute right-1.5 top-1/2 -translate-y-1/2 p-0.5 rounded text-slate-400 hover:text-slate-700"
                >
                  <X className="w-3 h-3" />
                </button>
              )}
            </div>

            <select
              value={teamFilter}
              onChange={(e) => setTeamFilter(e.target.value)}
              aria-label="Personen nach Team filtern"
              className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-xs text-slate-800 focus:outline-none focus:border-blue-400"
            >
              <option value="ALL">Alle Teams</option>
              {availableTeamNames.map((tName) => (
                <option key={tName} value={tName}>
                  {tName}
                </option>
              ))}
            </select>

            <div className="inline-flex items-center rounded-lg border border-slate-200 bg-slate-100 p-0.5">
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
                  onClick={() => setTypeFilter(item.id)}
                  className={`px-2.5 py-1 rounded-md font-semibold transition-colors ${
                    typeFilter === item.id
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>

            {hasActiveFilter && (
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setTeamFilter('ALL');
                  setTypeFilter('ALL');
                }}
                className="text-[11px] font-semibold text-blue-600 hover:text-blue-800 px-1"
              >
                Filter zurücksetzen
              </button>
            )}
          </div>

          <span className="text-[11px] text-slate-500 tabular-nums">
            {filteredPeople.length} von {draftPeople.length} Personen
          </span>
        </div>
      )}

      <div className="overflow-x-auto border border-slate-200 rounded-xl">
        <table className="w-full text-left border-collapse text-xs">
          <thead>
            <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              <th className="py-2.5 px-3 min-w-[160px]">Name</th>
              <th className="py-2.5 px-2 min-w-[185px]">
                Typ &amp; Vertragsdetails
              </th>
              <th className="py-2.5 px-3 min-w-[155px]">Team</th>
              <th className="py-2.5 px-3 min-w-[180px]">
                Spezialthemen / Skills
              </th>
              <th className="py-2.5 px-2 w-24">Brutto PT</th>
              <th className="py-2.5 px-2 w-24">Run %</th>
              <th className="py-2.5 px-2 w-24">Projekt %</th>
              <th className="py-2.5 px-3 w-28 text-right">
                Projekt / Mon.
              </th>
              <th className="py-2.5 px-2 w-10"></th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {draftPeople.length === 0 ? (
              <tr>
                <td
                  colSpan={9}
                  className="py-8 text-center text-slate-500 text-xs"
                >
                  Noch keine Einzelpersonen angelegt. Fügen Sie unten eine Person hinzu (z. B. 20 Brutto-PT für Vollzeit).
                </td>
              </tr>
            ) : filteredPeople.length === 0 ? (
              <tr>
                <td
                  colSpan={9}
                  className="py-8 text-center text-slate-500 text-xs"
                >
                  Keine Personen passen zum aktuellen Anzeige-Filter.
                </td>
              </tr>
            ) : (
              filteredPeople.map((person) => {
                const net = getPersonNetCapacity(person);
                const effectiveRunPct = Math.min(
                  100,
                  Math.max(0, person.runPct)
                );
                const projectPct = Math.max(0, 100 - effectiveRunPct);
                const isAssigned = assignedPersonSet.has(person.id);
                const assignedProjects =
                  assignedProjectsByPersonId[person.id] || [];
                const hasAssignedWarning =
                  assignedProjects.length > 0 || isAssigned;
                const isExt = getPersonResourceType(person) === 'external';
                const detailsExpanded = expandedDetailIds.has(person.id);
                const hasOptionalMeta =
                  Boolean(person.startDate) ||
                  (isExt &&
                    (Boolean(person.vendor?.trim()) ||
                      Boolean(person.contractEndDate) ||
                      (typeof person.dayRate === 'number' &&
                        person.dayRate > 0)));
                const pVacSum = round1(
                  months.reduce(
                    (s, m) => s + (person.vacations?.[m.key] ?? 0),
                    0
                  )
                );

                return (
                  <tr key={person.id} className="hover:bg-slate-50/60">
                    <td className="py-2.5 px-3">
                      <input
                        type="text"
                        value={person.name}
                        onChange={(e) =>
                          onUpdatePerson(person.id, {
                            name: e.target.value
                          })
                        }
                        className="w-full px-2 py-1.5 rounded-lg border border-slate-300 text-xs font-semibold text-slate-900"
                      />
                    </td>
                    <td className="py-2.5 px-2 align-top">
                      <div className="space-y-1.5">
                        <div className="flex items-center gap-1.5">
                          <select
                            value={isExt ? 'external' : 'internal'}
                            onChange={(e) => {
                              const nextType = e.target.value as ResourceType;
                              onUpdatePerson(person.id, {
                                resourceType: nextType,
                                ...(nextType === 'internal'
                                  ? {
                                      vendor: '',
                                      contractEndDate: null,
                                      dayRate: undefined
                                    }
                                  : {})
                              });
                              if (nextType === 'external') {
                                setExpandedDetailIds((prev) => {
                                  const next = new Set(prev);
                                  next.add(person.id);
                                  return next;
                                });
                              }
                            }}
                            className={`flex-1 min-w-0 px-2 py-1 rounded-lg border text-[11px] font-semibold ${
                              isExt
                                ? 'border-amber-300 bg-amber-50 text-amber-900'
                                : 'border-slate-300 bg-white text-slate-700'
                            }`}
                          >
                            <option value="internal">Intern</option>
                            <option value="external">Extern</option>
                          </select>
                          <button
                            type="button"
                            onClick={() => togglePersonDetails(person.id)}
                            className={`inline-flex items-center gap-0.5 px-1.5 py-1 rounded-lg border text-[10px] font-semibold shrink-0 transition-colors ${
                              detailsExpanded
                                ? 'border-blue-300 bg-blue-50 text-blue-700'
                                : 'border-slate-200 bg-white hover:bg-slate-100 text-slate-600'
                            }`}
                            title="Eintritt / Vertragsdetails ein- oder ausklappen"
                          >
                            Details
                            {detailsExpanded ? (
                              <ChevronUp className="w-3 h-3" />
                            ) : (
                              <ChevronDown className="w-3 h-3" />
                            )}
                          </button>
                        </div>

                        {!detailsExpanded && hasOptionalMeta && (
                          <div className="flex flex-wrap gap-1 text-[10px] text-slate-600 tabular-nums">
                            {person.startDate && (
                              <span className="px-1.5 py-0.5 rounded bg-slate-100 border border-slate-200">
                                ab {formatDateShortDE(person.startDate)}
                              </span>
                            )}
                            {isExt && person.vendor?.trim() && (
                              <span className="px-1.5 py-0.5 rounded bg-amber-50 border border-amber-200 text-amber-900 truncate max-w-[140px]">
                                {person.vendor.trim()}
                              </span>
                            )}
                            {isExt && person.contractEndDate && (
                              <span className="px-1.5 py-0.5 rounded bg-amber-50 border border-amber-200 text-amber-900">
                                bis {formatDateShortDE(person.contractEndDate)}
                              </span>
                            )}
                            {isExt &&
                              typeof person.dayRate === 'number' &&
                              person.dayRate > 0 && (
                                <span className="px-1.5 py-0.5 rounded bg-amber-50 border border-amber-200 text-amber-900 font-semibold">
                                  {person.dayRate} €/PT
                                </span>
                              )}
                          </div>
                        )}

                        {detailsExpanded && (
                          <div className="rounded-lg border border-slate-200 bg-slate-50/80 p-2 space-y-1.5">
                            <label className="block space-y-0.5">
                              <span className="block text-[9px] font-semibold uppercase tracking-wide text-slate-500">
                                Eintritt (opt.)
                              </span>
                              <input
                                type="date"
                                value={person.startDate || ''}
                                onChange={(e) =>
                                  onUpdatePerson(person.id, {
                                    startDate: e.target.value || null
                                  })
                                }
                                title="Eintrittsdatum / verfügbar ab (optional)"
                                aria-label={`Eintrittsdatum für ${person.name}`}
                                className="w-full px-2 py-1 rounded border border-slate-200 bg-white text-[10px] text-slate-700"
                              />
                            </label>
                            {isExt && (
                              <>
                                <input
                                  type="text"
                                  value={person.vendor || ''}
                                  onChange={(e) =>
                                    onUpdatePerson(person.id, {
                                      vendor: e.target.value
                                    })
                                  }
                                  placeholder="Dienstleister (opt.)"
                                  className="w-full px-2 py-1 rounded border border-slate-300 bg-white text-[11px] text-slate-800"
                                />
                                <label className="block space-y-0.5">
                                  <span className="block text-[9px] font-semibold uppercase tracking-wide text-amber-700/80">
                                    Vertragsende (opt.)
                                  </span>
                                  <input
                                    type="date"
                                    value={person.contractEndDate || ''}
                                    onChange={(e) =>
                                      onUpdatePerson(person.id, {
                                        contractEndDate: e.target.value || null
                                      })
                                    }
                                    title="Vertragsende (optional)"
                                    aria-label={`Vertragsende für ${person.name}`}
                                    className="w-full px-2 py-1 rounded border border-slate-300 bg-white text-[11px] text-slate-800"
                                  />
                                </label>
                                <label className="block space-y-0.5">
                                  <span className="block text-[9px] font-semibold uppercase tracking-wide text-amber-700/80">
                                    Tagessatz (lokal)
                                  </span>
                                  <div className="flex items-center gap-1">
                                    <input
                                      type="number"
                                      min={0}
                                      max={10000}
                                      step={10}
                                      value={person.dayRate ?? ''}
                                      onChange={(e) => {
                                        const raw = e.target.value.trim();
                                        const num = Number(raw);
                                        onUpdatePerson(person.id, {
                                          dayRate:
                                            raw && isFinite(num) && num >= 0
                                              ? Math.round(num)
                                              : undefined
                                        });
                                      }}
                                      placeholder="z.B. 1100"
                                      title="Optionaler Tagessatz in €/PT (nur lokal, nie im KI-Export)"
                                      className="w-full px-2 py-1 rounded border border-amber-200 bg-amber-50/40 text-[11px] text-slate-800 tabular-nums"
                                    />
                                    <span className="text-[10px] font-semibold text-amber-800 shrink-0">
                                      €/PT
                                    </span>
                                  </div>
                                </label>
                              </>
                            )}
                          </div>
                        )}
                      </div>
                    </td>
                    <td className="py-2.5 px-3">
                      <div className="space-y-1">
                        <select
                          value={person.teamName}
                          onChange={(e) =>
                            onUpdatePerson(person.id, {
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
                        <select
                          value={person.departmentId || ''}
                          onChange={(e) =>
                            onUpdatePerson(person.id, {
                              departmentId: e.target.value || null
                            })
                          }
                          className="w-full px-2 py-1 rounded border border-slate-200 bg-slate-50 text-[10px] text-slate-600"
                          title="Optionale direkte Abteilungszuordnung (überschreibt die Abteilung des Teams)"
                        >
                          <option value="">
                            Abt.: wie Team (
                            {draftDepartments.find(
                              (d) =>
                                d.id ===
                                draftTeams.find(
                                  (t) => t.teamName === person.teamName
                                )?.departmentId
                            )?.name || 'keine'}
                            )
                          </option>
                          {draftDepartments.map((d) => (
                            <option key={d.id} value={d.id}>
                              Abt.-Override: {d.name}
                            </option>
                          ))}
                        </select>
                      </div>
                    </td>
                    <td className="py-2.5 px-3">
                      <input
                        type="text"
                        value={
                          skillsTextMap[person.id] ??
                          person.skills.join(', ')
                        }
                        onChange={(e) =>
                          onSkillsChange(person.id, e.target.value)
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
                          onUpdatePerson(person.id, {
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
                        value={effectiveRunPct}
                        onChange={(e) => {
                          const runPct = Math.min(
                            100,
                            Math.max(0, Number(e.target.value) || 0)
                          );
                          onUpdatePerson(person.id, {
                            runPct
                          });
                        }}
                        className="w-[72px] px-2 py-1.5 rounded-lg border border-slate-300 text-xs font-semibold text-slate-900 tabular-nums"
                        title="Run-Anteil in % (ergänzt sich mit Project % auf 100 %)"
                      />
                    </td>
                    <td className="py-2.5 px-2">
                      <input
                        type="number"
                        min={0}
                        max={100}
                        step={5}
                        value={projectPct}
                        onChange={(e) => {
                          const nextProjectPct = Math.min(
                            100,
                            Math.max(0, Number(e.target.value) || 0)
                          );
                          onUpdatePerson(person.id, {
                            runPct: Math.max(0, 100 - nextProjectPct)
                          });
                        }}
                        className="w-[72px] px-2 py-1.5 rounded-lg border border-blue-300 bg-blue-50/40 text-xs font-semibold text-blue-900 tabular-nums"
                        title="Project-Anteil in % (ergänzt sich mit Run % auf 100 %)"
                      />
                    </td>
                    <td className="py-2.5 px-3 text-right tabular-nums">
                      <div className="flex flex-col items-end gap-1">
                        <span className="inline-flex items-center px-2.5 py-1 rounded-lg bg-blue-50 text-blue-700 font-bold text-xs">
                          {net} PT
                        </span>
                        <button
                          type="button"
                          onClick={() => onOpenPersonVacations(person.id)}
                          className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-semibold transition-colors ${
                            pVacSum > 0
                              ? 'bg-sky-100 text-sky-800 hover:bg-sky-200'
                              : 'bg-slate-100 text-slate-500 hover:bg-sky-50 hover:text-sky-700'
                          }`}
                          title="Urlaube / Abwesenheiten im Tab „Urlaube“ pflegen"
                        >
                          <Palmtree className="w-2.5 h-2.5" />
                          {pVacSum > 0 ? `${pVacSum} PT` : 'Urlaub'}
                        </button>
                      </div>
                    </td>
                    <td className="py-2.5 px-2 text-right">
                      <button
                        type="button"
                        onClick={() => {
                          if (hasAssignedWarning) {
                            setPendingDeletePerson(person);
                          } else {
                            onDeletePerson(person.id);
                          }
                        }}
                        className="p-1.5 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 transition-colors"
                        title={
                          assignedProjects.length > 0
                            ? `Person entfernen (${assignedProjects.length} zugewiesene${
                                assignedProjects.length === 1 ? 's Projekt' : ' Projekte'
                              } — Warnung mit Projektliste)`
                            : isAssigned
                            ? 'Person entfernen (noch Projekten zugewiesen — Warnung anzeigen)'
                            : 'Person entfernen'
                        }
                        aria-label={`Person ${person.name} entfernen`}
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
            onChange={(e) => onChangeNewPersonName(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') onAddPerson();
            }}
            placeholder="z.B. Max Mustermann"
            className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-xs text-slate-800 focus:outline-none focus:border-blue-500"
          />
        </div>
        <div className="w-28">
          <label className="block text-[11px] font-semibold text-slate-600 mb-1">
            Typ
          </label>
          <select
            value={newPersonType}
            onChange={(e) =>
              onChangeNewPersonType(e.target.value as ResourceType)
            }
            className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-800"
          >
            <option value="internal">Intern</option>
            <option value="external">Extern</option>
          </select>
        </div>
        <div className="w-36">
          <label className="block text-[11px] font-semibold text-slate-600 mb-1">
            Eintritt (opt.)
          </label>
          <input
            type="date"
            value={newPersonStartDate}
            onChange={(e) => onChangeNewPersonStartDate(e.target.value)}
            className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-xs text-slate-800"
          />
        </div>
        {newPersonType === 'external' && (
          <>
            <div className="min-w-[140px]">
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                Dienstleister (opt.)
              </label>
              <input
                type="text"
                value={newPersonVendor}
                onChange={(e) => onChangeNewPersonVendor(e.target.value)}
                placeholder="z.B. SecConsult GmbH"
                className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-xs text-slate-800"
              />
            </div>
            <div className="w-36">
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                Vertragsende (opt.)
              </label>
              <input
                type="date"
                value={newPersonContractEnd}
                onChange={(e) => onChangeNewPersonContractEnd(e.target.value)}
                className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-xs text-slate-800"
              />
            </div>
            <div className="w-28">
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                Tagessatz (€/PT)
              </label>
              <input
                type="number"
                min={0}
                max={10000}
                step={10}
                value={newPersonDayRate}
                onChange={(e) => onChangeNewPersonDayRate(e.target.value)}
                placeholder="opt."
                className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-xs text-slate-800 tabular-nums"
              />
            </div>
          </>
        )}
        <div className="min-w-[160px]">
          <label className="block text-[11px] font-semibold text-slate-600 mb-1">
            Team
          </label>
          <select
            value={newPersonTeam}
            onChange={(e) => onChangeNewPersonTeam(e.target.value)}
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
            onChange={(e) => onChangeNewPersonSkills(e.target.value)}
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
              onChangeNewPersonGross(Math.max(0, Number(e.target.value) || 0))
            }
            className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-semibold tabular-nums"
          />
        </div>
        <button
          type="button"
          onClick={onAddPerson}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold"
        >
          <UserPlus className="w-3.5 h-3.5" />
          Person ergänzen
        </button>
      </div>

      {/* Warning Modal for Deleting Assigned Team Member */}
      {pendingDeletePerson && (() => {
        const affectedProjects =
          assignedProjectsByPersonId[pendingDeletePerson.id] || [];
        return (
          <div
            className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-[1px] flex items-center justify-center p-4"
            role="dialog"
            aria-modal="true"
            aria-labelledby="delete-person-modal-title"
            onMouseDown={(e) => {
              if (e.target === e.currentTarget) {
                setPendingDeletePerson(null);
              }
            }}
          >
            <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-lg overflow-hidden">
              <div className="px-5 py-4 border-b border-slate-200 flex items-start justify-between gap-3 bg-amber-50/60">
                <div className="flex items-start gap-3">
                  <div className="w-9 h-9 rounded-lg bg-amber-100 text-amber-700 flex items-center justify-center shrink-0 mt-0.5">
                    <AlertTriangle className="w-5 h-5" />
                  </div>
                  <div>
                    <h3
                      id="delete-person-modal-title"
                      className="text-sm sm:text-base font-bold text-slate-900"
                    >
                      „{pendingDeletePerson.name}“ wirklich entfernen?
                    </h3>
                    <p className="text-xs text-slate-600 mt-0.5">
                      {pendingDeletePerson.teamName} ·{' '}
                      {affectedProjects.length > 0
                        ? `${affectedProjects.length} zugewiesene${
                            affectedProjects.length === 1
                              ? 's Projekt'
                              : ' Projekte'
                          }`
                        : 'Noch Projekten zugewiesen'}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setPendingDeletePerson(null)}
                  className="p-1 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-amber-100/70"
                  aria-label="Warnung schließen"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="p-5 space-y-3.5 text-xs">
                <div className="rounded-lg border border-amber-200 bg-amber-50/70 px-3.5 py-2.5 text-amber-950 leading-relaxed">
                  Beim Speichern werden alle Zuweisungen (<strong>Bearbeiter</strong> und{' '}
                  <strong>Projektleiter</strong>) von{' '}
                  <strong>{pendingDeletePerson.name}</strong> aus den folgenden
                  Projekten (inkl. aller Szenario-Varianten) entfernt. Der gesamte
                  Projektaufwand bleibt erhalten und geht als offener Aufwand zurück
                  an den Team-Pool.
                </div>

                {affectedProjects.length > 0 && (
                  <div className="border border-slate-200 rounded-xl divide-y divide-slate-100 max-h-60 overflow-y-auto">
                    {affectedProjects.map((proj) => (
                      <div
                        key={proj.projectId}
                        className="px-3.5 py-2.5 flex items-start justify-between gap-3"
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="font-mono text-[10px] font-bold px-1.5 py-0.5 rounded bg-slate-100 text-slate-700 shrink-0">
                              {proj.key}
                            </span>
                            {proj.isWhatIf && (
                              <span className="px-1.5 py-0.5 rounded bg-fuchsia-100 text-fuchsia-800 border border-fuchsia-200 text-[10px] font-bold shrink-0">
                                What-If
                              </span>
                            )}
                            <span className="font-semibold text-slate-900 truncate">
                              {proj.title}
                            </span>
                          </div>
                          {proj.scenarioNames && proj.scenarioNames.length > 0 && (
                            <div className="text-[10px] text-slate-500 mt-0.5">
                              Szenarien: {proj.scenarioNames.join(', ')}
                            </div>
                          )}
                        </div>
                        <div className="flex flex-col items-end gap-1 shrink-0">
                          {proj.isAssignee && (
                            <span className="px-1.5 py-0.5 rounded bg-indigo-50 text-indigo-800 border border-indigo-200 text-[10px] font-semibold tabular-nums">
                              Bearbeiter
                              {typeof proj.effortDays === 'number' &&
                              proj.effortDays > 0
                                ? ` (${formatPt(proj.effortDays)})`
                                : ''}
                            </span>
                          )}
                          {proj.isProjectLead && (
                            <span className="px-1.5 py-0.5 rounded bg-sky-50 text-sky-800 border border-sky-200 text-[10px] font-semibold">
                              Projektleiter (PL)
                            </span>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="px-5 py-3.5 border-t border-slate-200 bg-slate-50 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setPendingDeletePerson(null)}
                  className="px-3.5 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 text-xs font-semibold text-slate-700"
                >
                  Abbrechen
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const targetId = pendingDeletePerson.id;
                    setPendingDeletePerson(null);
                    onDeletePerson(targetId);
                  }}
                  className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold shadow-sm"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  Trotzdem entfernen
                </button>
              </div>
            </div>
          </div>
        );
      })()}
    </>
  );
};
