import React from 'react';
import { Palmtree, Trash2, UserPlus } from 'lucide-react';
import {
  Department,
  MonthBucket,
  PersonCapacity,
  ResourceType,
  getPersonResourceType
} from '../../types/portfolio';
import { getPersonNetCapacity, round1 } from '../../utils/capacityEngine';
import { TeamDraftItem } from './types';

interface PeopleTabProps {
  draftPeople: PersonCapacity[];
  draftDepartments: Department[];
  draftTeams: TeamDraftItem[];
  availableTeamNames: string[];
  months: MonthBucket[];
  skillsTextMap: Record<string, string>;
  assignedPersonSet: Set<string>;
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
  return (
    <>
      <div className="overflow-x-auto border border-slate-200 rounded-xl">
        <table className="w-full text-left border-collapse text-xs">
          <thead>
            <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              <th className="py-2.5 px-3 min-w-[160px]">Name</th>
              <th className="py-2.5 px-2 min-w-[175px]">
                Typ / Zeitraum / Satz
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
            ) : (
              draftPeople.map((person) => {
                const net = getPersonNetCapacity(person);
                const effectiveRunPct = Math.min(
                  100,
                  Math.max(0, person.runPct)
                );
                const projectPct = Math.max(0, 100 - effectiveRunPct);
                const isAssigned = assignedPersonSet.has(person.id);
                const isExt = getPersonResourceType(person) === 'external';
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
                          }}
                          className={`w-full px-2 py-1 rounded-lg border text-[11px] font-semibold ${
                            isExt
                              ? 'border-amber-300 bg-amber-50 text-amber-900'
                              : 'border-slate-300 bg-white text-slate-700'
                          }`}
                        >
                          <option value="internal">Intern</option>
                          <option value="external">Extern</option>
                        </select>
                        <label className="block space-y-0.5">
                          <span className="block text-[9px] font-semibold uppercase tracking-wide text-slate-400">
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
                            className="w-full px-2 py-1 rounded border border-slate-200 bg-slate-50 text-[10px] text-slate-700"
                          />
                        </label>
                        {isExt && (
                          <div className="space-y-1.5 pt-0.5">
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
                        disabled={isAssigned}
                        onClick={() => onDeletePerson(person.id)}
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
    </>
  );
};
