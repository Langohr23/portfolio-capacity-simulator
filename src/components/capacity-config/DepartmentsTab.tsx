import React from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { Department, PersonCapacity } from '../../types/portfolio';
import {
  getDepartmentNetCapacity,
  getEffectivePersonDepartmentId
} from '../../utils/capacityEngine';
import { TeamDraftItem } from './types';

interface DepartmentsTabProps {
  draftDepartments: Department[];
  draftTeams: TeamDraftItem[];
  draftPeople: PersonCapacity[];
  newDeptName: string;
  newDeptColor: string;
  onChangeNewDeptName: (value: string) => void;
  onChangeNewDeptColor: (value: string) => void;
  onUpdateDepartment: (deptId: string, patch: Partial<Department>) => void;
  onDeleteDepartment: (deptId: string) => void;
  onAddDepartment: () => void;
}

export const DepartmentsTab: React.FC<DepartmentsTabProps> = ({
  draftDepartments,
  draftTeams,
  draftPeople,
  newDeptName,
  newDeptColor,
  onChangeNewDeptName,
  onChangeNewDeptColor,
  onUpdateDepartment,
  onDeleteDepartment,
  onAddDepartment
}) => {
  return (
    <>
      <div className="overflow-x-auto border border-slate-200 rounded-xl">
        <table className="w-full text-left border-collapse text-xs">
          <thead>
            <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              <th className="py-2.5 px-4 min-w-[240px]">Abteilung</th>
              <th className="py-2.5 px-3 w-28">Farbe</th>
              <th className="py-2.5 px-3 w-28 text-right">Teams</th>
              <th className="py-2.5 px-3 w-28 text-right">Personen</th>
              <th className="py-2.5 px-4 w-40 text-right">
                Projekt (PT/Mon.)
              </th>
              <th className="py-2.5 px-3 w-12"></th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {draftDepartments.length === 0 ? (
              <tr>
                <td
                  colSpan={6}
                  className="py-8 text-center text-slate-500 text-xs"
                >
                  Noch keine Abteilungen angelegt. Ergänzen Sie unten eine Abteilung.
                </td>
              </tr>
            ) : (
              draftDepartments.map((dept) => {
                const teamsInDept = draftTeams.filter(
                  (t) => t.departmentId === dept.id
                ).length;
                const peopleInDept = draftPeople.filter(
                  (p) =>
                    getEffectivePersonDepartmentId(p, draftTeams) ===
                    dept.id
                ).length;
                const netPt = getDepartmentNetCapacity(
                  dept.id,
                  draftTeams,
                  draftPeople
                );
                const isLocked = teamsInDept > 0 || peopleInDept > 0;
                return (
                  <tr key={dept.id} className="hover:bg-slate-50/60">
                    <td className="py-3 px-4">
                      <input
                        type="text"
                        value={dept.name}
                        onChange={(e) =>
                          onUpdateDepartment(dept.id, {
                            name: e.target.value
                          })
                        }
                        className="w-full max-w-[260px] px-2.5 py-1 rounded-lg border border-slate-300 text-xs font-semibold text-slate-900 focus:outline-none focus:border-blue-500"
                      />
                    </td>
                    <td className="py-3 px-3">
                      <input
                        type="color"
                        value={dept.color}
                        onChange={(e) =>
                          onUpdateDepartment(dept.id, {
                            color: e.target.value
                          })
                        }
                        className="w-9 h-7 rounded border border-slate-300 cursor-pointer bg-white p-0.5"
                        title="Abteilungsfarbe wählen"
                      />
                    </td>
                    <td className="py-3 px-3 text-right tabular-nums text-slate-700 font-medium">
                      {teamsInDept}
                    </td>
                    <td className="py-3 px-3 text-right tabular-nums text-slate-700 font-medium">
                      {peopleInDept}
                    </td>
                    <td className="py-3 px-4 text-right tabular-nums">
                      <span className="inline-flex items-center px-2.5 py-1 rounded-lg bg-violet-50 text-violet-700 font-bold text-xs">
                        {netPt} PT
                      </span>
                    </td>
                    <td className="py-3 px-3 text-right">
                      <button
                        type="button"
                        disabled={isLocked}
                        onClick={() => onDeleteDepartment(dept.id)}
                        className={`p-1.5 rounded-lg ${
                          isLocked
                            ? 'text-slate-300 cursor-not-allowed'
                            : 'text-slate-400 hover:text-red-600 hover:bg-red-50'
                        }`}
                        title={
                          isLocked
                            ? 'Abteilung enthält noch Teams oder Personen'
                            : 'Abteilung entfernen'
                        }
                        aria-label={`Abteilung ${dept.name} entfernen`}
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

      <div className="flex flex-wrap items-center gap-2 pt-2">
        <input
          type="color"
          value={newDeptColor}
          onChange={(e) => onChangeNewDeptColor(e.target.value)}
          className="w-9 h-8 rounded-lg border border-slate-300 cursor-pointer bg-white p-0.5"
          title="Farbe für neue Abteilung"
        />
        <input
          type="text"
          value={newDeptName}
          onChange={(e) => onChangeNewDeptName(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') onAddDepartment();
          }}
          placeholder="Neue Abteilung hinzufügen (z. B. Security & Risk)..."
          className="flex-1 min-w-[240px] px-3 py-2 rounded-lg border border-slate-300 text-xs text-slate-800 focus:outline-none focus:border-blue-500"
        />
        <button
          type="button"
          onClick={onAddDepartment}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold"
        >
          <Plus className="w-3.5 h-3.5" />
          Abteilung ergänzen
        </button>
      </div>
    </>
  );
};
