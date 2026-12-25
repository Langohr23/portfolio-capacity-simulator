import React from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { Department, PersonCapacity } from '../../types/portfolio';
import {
  getNetCapacity,
  getPersonNetCapacity,
  round1
} from '../../utils/capacityEngine';
import { TeamDraftItem } from './types';

interface TeamsTabProps {
  draftTeams: TeamDraftItem[];
  draftDepartments: Department[];
  draftPeople: PersonCapacity[];
  projectCountByTeam: Record<string, number>;
  newTeamName: string;
  newTeamDepartmentId: string;
  onChangeNewTeamName: (value: string) => void;
  onChangeNewTeamDepartmentId: (value: string) => void;
  onUpdateTeam: (keyId: string, patch: Partial<TeamDraftItem>) => void;
  onRenameTeam: (keyId: string, oldName: string, newName: string) => void;
  onDeleteTeam: (keyId: string) => void;
  onAddTeam: () => void;
}

export const TeamsTab: React.FC<TeamsTabProps> = ({
  draftTeams,
  draftDepartments,
  draftPeople,
  projectCountByTeam,
  newTeamName,
  newTeamDepartmentId,
  onChangeNewTeamName,
  onChangeNewTeamDepartmentId,
  onUpdateTeam,
  onRenameTeam,
  onDeleteTeam,
  onAddTeam
}) => {
  return (
    <>
      <div className="overflow-x-auto border border-slate-200 rounded-xl">
        <table className="w-full text-left border-collapse text-xs">
          <thead>
            <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              <th className="py-2.5 px-4 min-w-[210px]">
                Team / Engpass-Rolle
              </th>
              <th className="py-2.5 px-3 min-w-[165px]">Abteilung</th>
              <th className="py-2.5 px-3 w-32">Brutto (PT/Mon.)</th>
              <th className="py-2.5 px-3 w-28">Run %</th>
              <th className="py-2.5 px-3 w-28">Projekt %</th>
              <th className="py-2.5 px-4 w-36 text-right">
                Projekt (PT/Mon.)
              </th>
              <th className="py-2.5 px-3 w-12"></th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {draftTeams.length === 0 ? (
              <tr>
                <td
                  colSpan={7}
                  className="py-8 text-center text-slate-500 text-xs"
                >
                  Noch keine Teams angelegt. Ergänzen Sie unten ein Team.
                </td>
              </tr>
            ) : (
            draftTeams.map((team) => {
              const members = draftPeople.filter(
                (p) => p.teamName === team.teamName
              );
              const hasMembers = members.length > 0;
              const projectCount = team.originalTeamName
                ? projectCountByTeam[team.originalTeamName] || 0
                : 0;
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
                  ? Math.min(100, Math.max(0, Math.round((1 - net / displayGross) * 100)))
                  : 0
                : Math.min(100, Math.max(0, team.runPct));
              const projectPct = Math.max(0, 100 - totalDedPct);
              const isLocked = hasMembers || projectCount > 0;

              const deleteTitle =
                hasMembers && projectCount > 0
                  ? 'Team hat noch zugeordnete Personen und Projekte'
                  : hasMembers
                  ? 'Team hat noch zugeordnete Personen (erst im Tab „Personen“ umhängen oder entfernen)'
                  : projectCount > 0
                  ? 'Team wird noch von Projekten verwendet (Projekte erst umhängen oder Team umbenennen)'
                  : 'Team entfernen';

              return (
                <tr key={team.keyId} className="hover:bg-slate-50/60">
                  <td className="py-3 px-4">
                    <input
                      type="text"
                      value={team.teamName}
                      onChange={(e) =>
                        onRenameTeam(
                          team.keyId,
                          team.teamName,
                          e.target.value
                        )
                      }
                      className="w-full max-w-[260px] px-2.5 py-1 rounded-lg border border-slate-300 text-xs font-semibold text-slate-900 focus:outline-none focus:border-blue-500"
                      title="Team-Namen bearbeiten (aktualisiert zugeordnete Projekte & Personen beim Speichern)"
                    />
                    <div className="mt-1.5 flex items-center gap-1.5 flex-wrap">
                      {projectCount > 0 && (
                        <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 text-[10px] font-medium">
                          {projectCount}{' '}
                          {projectCount === 1 ? 'Projekt' : 'Projekte'}
                        </span>
                      )}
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
                          width: `${projectPct}%`
                        }}
                        title={`Projekt: ${projectPct}%`}
                      />
                      <div
                        className="bg-slate-400"
                        style={{ width: `${totalDedPct}%` }}
                        title={`Run: ${totalDedPct}%`}
                      />
                    </div>
                  </td>
                  <td className="py-3 px-3">
                    <select
                      value={team.departmentId || ''}
                      onChange={(e) =>
                        onUpdateTeam(team.keyId, {
                          departmentId: e.target.value || null
                        })
                      }
                      className="w-full px-2 py-1.5 rounded-lg border border-slate-300 bg-white text-xs text-slate-800 focus:outline-none focus:border-blue-500"
                    >
                      <option value="">Ohne Abteilung</option>
                      {draftDepartments.map((d) => (
                        <option key={d.id} value={d.id}>
                          {d.name}
                        </option>
                      ))}
                    </select>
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
                        onUpdateTeam(team.keyId, {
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
                      <span className="text-xs font-semibold text-slate-600 tabular-nums">
                        {totalDedPct}%{' '}
                        <span className="text-[10px] font-normal text-slate-400">
                          (Ø)
                        </span>
                      </span>
                    ) : (
                      <input
                        type="number"
                        min={0}
                        max={100}
                        step={5}
                        value={totalDedPct}
                        onChange={(e) => {
                          const runPct = Math.min(
                            100,
                            Math.max(0, Number(e.target.value) || 0)
                          );
                          onUpdateTeam(team.keyId, {
                            runPct
                          });
                        }}
                        className="w-20 px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs font-semibold text-slate-900 tabular-nums focus:outline-none focus:border-blue-500"
                        title="Run-Anteil in % (ergänzt sich mit Projekt % auf 100%)"
                      />
                    )}
                  </td>
                  <td className="py-3 px-3">
                    {hasMembers ? (
                      <span className="text-xs font-semibold text-blue-700 tabular-nums">
                        {projectPct}%{' '}
                        <span className="text-[10px] font-normal text-slate-400">
                          (Ø)
                        </span>
                      </span>
                    ) : (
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
                          onUpdateTeam(team.keyId, {
                            runPct: Math.max(0, 100 - nextProjectPct)
                          });
                        }}
                        className="w-20 px-2.5 py-1.5 rounded-lg border border-blue-300 bg-blue-50/40 text-xs font-semibold text-blue-900 tabular-nums focus:outline-none focus:border-blue-500"
                        title="Projekt-Anteil in % (ergänzt sich mit Run % auf 100%)"
                      />
                    )}
                  </td>
                  <td className="py-3 px-4 text-right tabular-nums">
                    <span className="inline-flex items-center px-2.5 py-1 rounded-lg bg-blue-50 text-blue-700 font-bold text-xs">
                      {net} PT
                    </span>
                  </td>
                  <td className="py-3 px-3 text-right">
                    <button
                      type="button"
                      disabled={isLocked}
                      onClick={() => onDeleteTeam(team.keyId)}
                      className={`p-1.5 rounded-lg ${
                        isLocked
                          ? 'text-slate-300 cursor-not-allowed'
                          : 'text-slate-400 hover:text-red-600 hover:bg-red-50'
                      }`}
                      title={deleteTitle}
                      aria-label={`Team ${team.teamName} entfernen`}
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

      {/* Add Custom Team */}
      <div className="flex flex-wrap items-center gap-2 pt-2">
        <input
          type="text"
          value={newTeamName}
          onChange={(e) => onChangeNewTeamName(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') onAddTeam();
          }}
          placeholder="Neues Team oder Engpass-Rolle hinzufügen (z. B. Mobile Apps)..."
          className="flex-1 min-w-[220px] px-3 py-2 rounded-lg border border-slate-300 text-xs text-slate-800 focus:outline-none focus:border-blue-500"
        />
        <select
          value={newTeamDepartmentId}
          onChange={(e) => onChangeNewTeamDepartmentId(e.target.value)}
          className="px-2.5 py-2 rounded-lg border border-slate-300 bg-white text-xs text-slate-800"
        >
          <option value="">Ohne Abteilung</option>
          {draftDepartments.map((d) => (
            <option key={d.id} value={d.id}>
              {d.name}
            </option>
          ))}
        </select>
        <button
          type="button"
          onClick={onAddTeam}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold"
        >
          <Plus className="w-3.5 h-3.5" />
          Team ergänzen
        </button>
      </div>
    </>
  );
};
