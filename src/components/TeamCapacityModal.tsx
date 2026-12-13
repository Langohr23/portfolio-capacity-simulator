import React, { useEffect, useState } from 'react';
import { Plus, Sliders, Trash2, X } from 'lucide-react';
import { TeamCapacity } from '../types/portfolio';
import { getNetCapacity } from '../utils/capacityEngine';

interface TeamCapacityModalProps {
  isOpen: boolean;
  teams: TeamCapacity[];
  referencedTeamNames: string[];
  onClose: () => void;
  onSave: (updatedTeams: TeamCapacity[]) => void;
}

export const TeamCapacityModal: React.FC<TeamCapacityModalProps> = ({
  isOpen,
  teams,
  referencedTeamNames,
  onClose,
  onSave
}) => {
  const [draft, setDraft] = useState<TeamCapacity[]>([]);
  const [newTeamName, setNewTeamName] = useState('');

  useEffect(() => {
    if (isOpen) {
      setDraft(teams.map((t) => ({ ...t })));
      setNewTeamName('');
    }
  }, [isOpen, teams]);

  if (!isOpen) return null;

  const updateTeam = (
    idx: number,
    patch: Partial<TeamCapacity>
  ) => {
    setDraft((prev) =>
      prev.map((item, i) => (i === idx ? { ...item, ...patch } : item))
    );
  };

  const handleAddTeam = () => {
    const trimmed = newTeamName.trim();
    if (!trimmed) return;
    if (
      draft.some((t) => t.teamName.toLowerCase() === trimmed.toLowerCase())
    ) {
      return;
    }
    setDraft((prev) => [
      ...prev,
      {
        teamName: trimmed,
        grossCapacityPerMonth: 60,
        runCompliancePct: 25,
        techDebtPct: 15
      }
    ]);
    setNewTeamName('');
  };

  const handleDeleteTeam = (idx: number) => {
    setDraft((prev) => prev.filter((_, i) => i !== idx));
  };

  const referencedSet = new Set(referencedTeamNames.map((n) => n.toLowerCase()));

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 max-w-4xl w-full max-h-[90vh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-slate-100 text-slate-700 flex items-center justify-center">
              <Sliders className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900">
                Team-Kapazitäten konfigurieren
              </h2>
              <p className="text-xs text-slate-500">
                Netto-Kapazität = Brutto-PT × (1 − Run &amp; Compliance % − TechDebt %)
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

        {/* Body */}
        <div className="p-6 overflow-y-auto space-y-4">
          <div className="overflow-x-auto border border-slate-200 rounded-xl">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                  <th className="py-2.5 px-4">Team / Engpass-Rolle</th>
                  <th className="py-2.5 px-3 w-32">Brutto (PT/Mon.)</th>
                  <th className="py-2.5 px-3 w-32">Run &amp; Compliance %</th>
                  <th className="py-2.5 px-3 w-28">TechDebt %</th>
                  <th className="py-2.5 px-4 w-36 text-right">
                    Netto (PT/Mon.)
                  </th>
                  <th className="py-2.5 px-3 w-12"></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {draft.map((team, idx) => {
                  const net = getNetCapacity(team);
                  const totalDedPct = Math.min(
                    100,
                    team.runCompliancePct + team.techDebtPct
                  );
                  const isReferenced = referencedSet.has(
                    team.teamName.toLowerCase()
                  );

                  return (
                    <tr key={team.teamName} className="hover:bg-slate-50/60">
                      <td className="py-3 px-4">
                        <div className="font-semibold text-slate-900">
                          {team.teamName}
                        </div>
                        <div className="mt-1.5 h-1.5 w-44 rounded-full bg-slate-100 overflow-hidden flex">
                          <div
                            className="bg-blue-600"
                            style={{
                              width: `${Math.max(0, 100 - totalDedPct)}%`
                            }}
                            title="Verfügbare Netto-Kapazität"
                          />
                          <div
                            className="bg-slate-400"
                            style={{ width: `${team.runCompliancePct}%` }}
                            title="Run & Compliance"
                          />
                          <div
                            className="bg-teal-500"
                            style={{ width: `${team.techDebtPct}%` }}
                            title="TechDebt"
                          />
                        </div>
                      </td>
                      <td className="py-3 px-3">
                        <input
                          type="number"
                          min={0}
                          max={2000}
                          step={5}
                          value={team.grossCapacityPerMonth}
                          onChange={(e) =>
                            updateTeam(idx, {
                              grossCapacityPerMonth: Math.max(
                                0,
                                Number(e.target.value) || 0
                              )
                            })
                          }
                          className="w-24 px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs font-semibold text-slate-900 tabular-nums"
                        />
                      </td>
                      <td className="py-3 px-3">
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
                      </td>
                      <td className="py-3 px-3">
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
                      </td>
                      <td className="py-3 px-4 text-right tabular-nums">
                        <span className="inline-flex items-center px-2.5 py-1 rounded-lg bg-blue-50 text-blue-700 font-bold text-xs">
                          {net} PT
                        </span>
                        {team.runCompliancePct + team.techDebtPct > 100 && (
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
                              ? 'Team wird noch von Projekten verwendet'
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
            onClick={() => {
              onSave(draft);
              onClose();
            }}
            className="px-5 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold shadow-sm"
          >
            Kapazitäten speichern
          </button>
        </div>
      </div>
    </div>
  );
};
