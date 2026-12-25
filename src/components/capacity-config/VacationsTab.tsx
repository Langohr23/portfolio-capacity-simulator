import React from 'react';
import { CalendarDays, Palmtree } from 'lucide-react';
import { MonthBucket, PersonCapacity } from '../../types/portfolio';
import {
  getPersonBaseNetCapacityForMonth,
  getPersonNetCapacity,
  getPersonNetCapacityForMonth,
  round1
} from '../../utils/capacityEngine';

interface VacationsTabProps {
  draftPeople: PersonCapacity[];
  months: MonthBucket[];
  vacPersonId: string;
  vacRangeStart: string;
  vacRangeEnd: string;
  vacRangeEntries: Array<[string, number]>;
  vacRangeTotalPt: number;
  monthLabelByKey: Map<string, string>;
  totalDraftVacationPt: number;
  onChangeVacPersonId: (id: string) => void;
  onChangeVacRangeStart: (iso: string) => void;
  onChangeVacRangeEnd: (iso: string) => void;
  onApplyVacRange: (mode: 'add' | 'set') => void;
  onSetPersonMonthVacation: (
    personId: string,
    monthKey: string,
    rawValue: string
  ) => void;
}

export const VacationsTab: React.FC<VacationsTabProps> = ({
  draftPeople,
  months,
  vacPersonId,
  vacRangeStart,
  vacRangeEnd,
  vacRangeEntries,
  vacRangeTotalPt,
  monthLabelByKey,
  totalDraftVacationPt,
  onChangeVacPersonId,
  onChangeVacRangeStart,
  onChangeVacRangeEnd,
  onApplyVacRange,
  onSetPersonMonthVacation
}) => {
  return (
    <>
      {/* Date-range assistant */}
      <div className="rounded-xl border border-sky-200 bg-sky-50/60 p-4 space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
          <div className="flex items-center gap-2 text-xs font-bold text-sky-900">
            <CalendarDays className="w-4 h-4 text-sky-600" />
            Urlaubszeitraum eintragen (Mo–Fr automatisch auf Monate verteilt)
          </div>
          <span className="text-[11px] text-sky-800/80">
            Reduziert die verfügbare Project-Kapazität pro Monat (Minimum 0 PT)
          </span>
        </div>

        <div className="flex flex-wrap items-end gap-2.5 text-xs">
          <div className="min-w-[180px]">
            <label className="block text-[11px] font-semibold text-slate-600 mb-1">
              Person
            </label>
            <select
              value={vacPersonId || draftPeople[0]?.id || ''}
              onChange={(e) => onChangeVacPersonId(e.target.value)}
              disabled={draftPeople.length === 0}
              className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-xs text-slate-800"
            >
              {draftPeople.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} ({p.teamName})
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-slate-600 mb-1">
              Startdatum
            </label>
            <input
              type="date"
              value={vacRangeStart}
              onChange={(e) => onChangeVacRangeStart(e.target.value)}
              className="px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-xs text-slate-800"
            />
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-slate-600 mb-1">
              Enddatum
            </label>
            <input
              type="date"
              value={vacRangeEnd}
              onChange={(e) => onChangeVacRangeEnd(e.target.value)}
              className="px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-xs text-slate-800"
            />
          </div>
          <button
            type="button"
            disabled={
              draftPeople.length === 0 || vacRangeEntries.length === 0
            }
            onClick={() => onApplyVacRange('add')}
            className="px-3 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-700 disabled:opacity-40 disabled:cursor-not-allowed text-white font-semibold"
          >
            Addieren
          </button>
          <button
            type="button"
            disabled={
              draftPeople.length === 0 || vacRangeEntries.length === 0
            }
            onClick={() => onApplyVacRange('set')}
            className="px-3 py-1.5 rounded-lg border border-sky-300 bg-white hover:bg-sky-100 disabled:opacity-40 disabled:cursor-not-allowed text-sky-800 font-semibold"
          >
            Setzen
          </button>
        </div>

        {vacRangeEntries.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-sky-900">
            <span className="font-semibold">
              Vorschau ({vacRangeTotalPt} PT):
            </span>
            {vacRangeEntries.map(([mk, pt]) => (
              <span
                key={mk}
                className="inline-flex items-center px-2 py-0.5 rounded-full bg-white border border-sky-200 text-sky-800 font-semibold tabular-nums"
              >
                {monthLabelByKey.get(mk) || mk}: {pt} PT
              </span>
            ))}
          </div>
        )}
        {vacRangeStart && vacRangeEnd && vacRangeEnd < vacRangeStart && (
          <p className="text-[11px] text-rose-700 font-medium">
            Das Enddatum muss nach oder am Startdatum liegen.
          </p>
        )}
      </div>

      {/* Person x Month Matrix */}
      <div className="overflow-x-auto border border-slate-200 rounded-xl">
        <table className="w-full text-left border-collapse text-xs">
          <thead>
            <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              <th className="py-2.5 px-3 min-w-[210px] sticky left-0 bg-slate-50 z-10 border-r border-slate-200">
                Person &amp; reguläre Kapazität
              </th>
              {months.map((m) => (
                <th
                  key={m.key}
                  className="py-2.5 px-1.5 text-center min-w-[68px]"
                  title={m.label}
                >
                  {m.label}
                </th>
              ))}
              <th className="py-2.5 px-3 text-right min-w-[78px] border-l border-slate-200">
                Summe
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {draftPeople.length === 0 ? (
              <tr>
                <td
                  colSpan={months.length + 2}
                  className="py-8 text-center text-slate-500 text-xs"
                >
                  Noch keine Personen vorhanden. Legen Sie zunächst im Tab „Personen“ Mitarbeitende an.
                </td>
              </tr>
            ) : (
              draftPeople.map((person) => {
                const regNet = getPersonNetCapacity(person);
                const personSum = round1(
                  months.reduce(
                    (s, m) => s + (person.vacations?.[m.key] ?? 0),
                    0
                  )
                );
                return (
                  <tr key={person.id} className="hover:bg-slate-50/60">
                    <td className="py-2 px-3 sticky left-0 bg-white z-10 border-r border-slate-100">
                      <div className="font-semibold text-slate-900">
                        {person.name}
                      </div>
                      <div className="text-[10px] text-slate-500 tabular-nums">
                        {person.teamName} · {regNet} PT Project/Mon.
                      </div>
                    </td>
                    {months.map((m) => {
                      const vacPt = person.vacations?.[m.key] ?? 0;
                      const baseNet = getPersonBaseNetCapacityForMonth(
                        person,
                        m
                      );
                      const availNet = getPersonNetCapacityForMonth(
                        person,
                        m
                      );
                      const contractEnded = baseNet <= 0;
                      return (
                        <td
                          key={m.key}
                          className="py-1.5 px-1 text-center align-middle"
                        >
                          <input
                            type="number"
                            min={0}
                            max={31}
                            step={0.5}
                            disabled={contractEnded}
                            value={vacPt > 0 ? vacPt : ''}
                            placeholder="0"
                            onChange={(e) =>
                              onSetPersonMonthVacation(
                                person.id,
                                m.key,
                                e.target.value
                              )
                            }
                            className={`w-14 px-1.5 py-1 rounded border text-[11px] font-semibold tabular-nums text-center focus:outline-none focus:ring-1 focus:ring-sky-500 ${
                              vacPt > 0
                                ? 'border-sky-300 bg-sky-50 text-sky-900'
                                : 'border-slate-200 bg-white text-slate-600'
                            } disabled:bg-slate-100 disabled:text-slate-400`}
                            title={`${person.name} · ${m.label}: ${vacPt} PT Urlaub → ${availNet} PT verfügbar`}
                          />
                          <div
                            className={`text-[9px] tabular-nums mt-0.5 ${
                              contractEnded
                                ? 'text-slate-400'
                                : vacPt > 0
                                ? 'text-sky-700 font-semibold'
                                : 'text-slate-400'
                            }`}
                          >
                            {contractEnded ? '—' : `→ ${availNet} PT`}
                          </div>
                        </td>
                      );
                    })}
                    <td className="py-2 px-3 text-right tabular-nums border-l border-slate-100">
                      {personSum > 0 ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-sky-100 text-sky-800 text-[11px] font-bold">
                          <Palmtree className="w-3 h-3" />
                          {personSum} PT
                        </span>
                      ) : (
                        <span className="text-slate-300 text-[11px]">
                          0 PT
                        </span>
                      )}
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
          {draftPeople.length > 0 && (
            <tfoot>
              <tr className="bg-slate-50 border-t border-slate-200 text-[11px] font-bold text-slate-700 tabular-nums">
                <td className="py-2 px-3 sticky left-0 bg-slate-50 z-10 border-r border-slate-200">
                  Summe Urlaubs-PT / Monat
                </td>
                {months.map((m) => {
                  const monthTotal = round1(
                    draftPeople.reduce(
                      (s, p) => s + (p.vacations?.[m.key] ?? 0),
                      0
                    )
                  );
                  return (
                    <td
                      key={m.key}
                      className={`py-2 px-1 text-center ${
                        monthTotal > 0 ? 'text-sky-800' : 'text-slate-400'
                      }`}
                    >
                      {monthTotal > 0 ? `${monthTotal} PT` : '—'}
                    </td>
                  );
                })}
                <td className="py-2 px-3 text-right text-sky-900 border-l border-slate-200">
                  {totalDraftVacationPt} PT
                </td>
              </tr>
            </tfoot>
          )}
        </table>
      </div>
    </>
  );
};
