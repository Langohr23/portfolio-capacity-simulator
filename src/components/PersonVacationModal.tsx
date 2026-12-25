import React, { useEffect, useMemo, useState } from 'react';
import { CalendarDays, Check, Palmtree, RotateCcw, X } from 'lucide-react';
import { MonthBucket, PersonCapacity } from '../types/portfolio';
import {
  getPersonBaseNetCapacityForMonth,
  getPersonNetCapacity,
  getPersonNetCapacityForMonth,
  normalizeVacationsMap,
  round1
} from '../utils/capacityEngine';
import { distributeVacationRangeByMonth } from '../utils/dateUtils';

interface PersonVacationModalProps {
  isOpen: boolean;
  person: PersonCapacity | null;
  months: MonthBucket[];
  onClose: () => void;
  onSave: (personId: string, vacations: Record<string, number>) => void;
}

export const PersonVacationModal: React.FC<PersonVacationModalProps> = ({
  isOpen,
  person,
  months,
  onClose,
  onSave
}) => {
  const [draftVacations, setDraftVacations] = useState<Record<string, number>>(
    {}
  );
  const [rangeStart, setRangeStart] = useState('');
  const [rangeEnd, setRangeEnd] = useState('');

  useEffect(() => {
    if (!isOpen || !person) return;
    setDraftVacations(normalizeVacationsMap(person.vacations));
    setRangeStart('');
    setRangeEnd('');
  }, [isOpen, person]);

  const monthLabelByKey = useMemo(() => {
    const map = new Map<string, string>();
    months.forEach((m) => map.set(m.key, m.label));
    return map;
  }, [months]);

  const rangePreview = useMemo(() => {
    if (!rangeStart || !rangeEnd || rangeEnd < rangeStart) return {};
    return distributeVacationRangeByMonth(rangeStart, rangeEnd);
  }, [rangeStart, rangeEnd]);

  const rangeEntries = useMemo(
    () => Object.entries(rangePreview).sort(([a], [b]) => a.localeCompare(b)),
    [rangePreview]
  );

  const rangeTotalPt = useMemo(
    () => round1(rangeEntries.reduce((sum, [, pt]) => sum + pt, 0)),
    [rangeEntries]
  );

  const horizonTotalVacationPt = useMemo(
    () =>
      round1(
        months.reduce((sum, m) => sum + (draftVacations[m.key] ?? 0), 0)
      ),
    [months, draftVacations]
  );

  if (!isOpen || !person) return null;

  const baseMonthlyNet = getPersonNetCapacity(person);

  const setMonthVacation = (monthKey: string, rawVal: string) => {
    const parsed = parseFloat(rawVal);
    setDraftVacations((prev) => {
      const next = { ...prev };
      if (!rawVal.trim() || !isFinite(parsed) || parsed <= 0) {
        delete next[monthKey];
      } else {
        next[monthKey] = round1(Math.min(31, parsed));
      }
      return next;
    });
  };

  const applyRange = (mode: 'add' | 'set') => {
    if (rangeEntries.length === 0) return;
    setDraftVacations((prev) => {
      const next = { ...prev };
      rangeEntries.forEach(([mk, pt]) => {
        const nextVal =
          mode === 'add' ? round1((next[mk] ?? 0) + pt) : round1(pt);
        if (nextVal > 0) {
          next[mk] = Math.min(31, nextVal);
        } else {
          delete next[mk];
        }
      });
      return next;
    });
    setRangeStart('');
    setRangeEnd('');
  };

  const handleClearAll = () => {
    setDraftVacations({});
  };

  const handleConfirmSave = () => {
    onSave(person.id, normalizeVacationsMap(draftVacations));
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4"
      onClick={onClose}
    >
      <div
        className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-3xl max-h-[90vh] flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-200 flex items-start justify-between gap-3 bg-slate-50/70">
          <div className="flex items-start gap-2.5">
            <div className="w-9 h-9 rounded-lg bg-sky-100 text-sky-700 flex items-center justify-center shrink-0">
              <Palmtree className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-base font-bold text-slate-900">
                Urlaube &amp; Abwesenheiten — {person.name}
              </h3>
              <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
                {person.teamName} · Reguläre Project-Kapazität:{' '}
                <span className="font-semibold text-slate-700">
                  {baseMonthlyNet} PT/Mon.
                </span>
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-200/70"
            title="Schließen"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 overflow-y-auto space-y-5">
          {/* Date-range helper */}
          <div className="rounded-xl border border-sky-200 bg-sky-50/60 p-4 space-y-3">
            <div className="flex items-center gap-2 text-xs font-bold text-sky-900">
              <CalendarDays className="w-4 h-4 text-sky-600" />
              Zeitraum eintragen (Mo–Fr automatisch auf Monate verteilt)
            </div>
            <div className="flex flex-wrap items-end gap-2.5 text-xs">
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                  Startdatum
                </label>
                <input
                  type="date"
                  value={rangeStart}
                  onChange={(e) => setRangeStart(e.target.value)}
                  className="px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-xs text-slate-800"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                  Enddatum
                </label>
                <input
                  type="date"
                  value={rangeEnd}
                  onChange={(e) => setRangeEnd(e.target.value)}
                  className="px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-xs text-slate-800"
                />
              </div>
              <button
                type="button"
                disabled={rangeEntries.length === 0}
                onClick={() => applyRange('add')}
                className="px-3 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-700 disabled:opacity-40 disabled:cursor-not-allowed text-white font-semibold"
              >
                Addieren
              </button>
              <button
                type="button"
                disabled={rangeEntries.length === 0}
                onClick={() => applyRange('set')}
                className="px-3 py-1.5 rounded-lg border border-sky-300 bg-white hover:bg-sky-100 disabled:opacity-40 disabled:cursor-not-allowed text-sky-800 font-semibold"
              >
                Setzen
              </button>
            </div>
            {rangeEntries.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-sky-900">
                <span className="font-semibold">Vorschau ({rangeTotalPt} PT):</span>
                {rangeEntries.map(([mk, pt]) => (
                  <span
                    key={mk}
                    className="inline-flex items-center px-2 py-0.5 rounded-full bg-white border border-sky-200 text-sky-800 font-semibold tabular-nums"
                  >
                    {monthLabelByKey.get(mk) || mk}: {pt} PT
                  </span>
                ))}
              </div>
            )}
            {rangeStart && rangeEnd && rangeEnd < rangeStart && (
              <p className="text-[11px] text-rose-700 font-medium">
                Das Enddatum muss nach oder am Startdatum liegen.
              </p>
            )}
          </div>

          {/* Monthly grid */}
          <div>
            <div className="flex items-center justify-between mb-2.5">
              <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                Monatliche Urlaubs-PT im Planungshorizont
              </h4>
              <span className="text-[11px] text-slate-500">
                Verfügbare Kapazität wird auf min. 0 PT begrenzt
              </span>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-2.5">
              {months.map((m) => {
                const vacPt = draftVacations[m.key] ?? 0;
                const draftPerson: PersonCapacity = {
                  ...person,
                  vacations: draftVacations
                };
                const baseNet = getPersonBaseNetCapacityForMonth(draftPerson, m);
                const availNet = getPersonNetCapacityForMonth(draftPerson, m);
                const hasVac = vacPt > 0;
                const contractEnded = baseNet <= 0;

                return (
                  <div
                    key={m.key}
                    className={`rounded-xl border p-2.5 transition-colors ${
                      hasVac
                        ? 'border-sky-300 bg-sky-50/70'
                        : contractEnded
                        ? 'border-slate-200 bg-slate-100/70'
                        : 'border-slate-200 bg-white'
                    }`}
                  >
                    <div className="flex items-center justify-between text-[11px] font-semibold text-slate-700 mb-1.5">
                      <span>{m.label}</span>
                      {hasVac && <Palmtree className="w-3 h-3 text-sky-600" />}
                    </div>
                    <div className="flex items-center gap-1">
                      <input
                        type="number"
                        min={0}
                        max={31}
                        step={0.5}
                        disabled={contractEnded}
                        value={hasVac ? vacPt : ''}
                        placeholder="0"
                        onChange={(e) => setMonthVacation(m.key, e.target.value)}
                        className={`w-full px-2 py-1 rounded-lg border text-xs font-semibold tabular-nums text-right focus:outline-none focus:ring-1 focus:ring-sky-500 ${
                          hasVac
                            ? 'border-sky-300 bg-white text-sky-900'
                            : 'border-slate-300 bg-white text-slate-700'
                        } disabled:bg-slate-100 disabled:text-slate-400`}
                      />
                      <span className="text-[10px] text-slate-500 shrink-0">
                        PT
                      </span>
                    </div>
                    <div
                      className={`mt-1 text-[10px] tabular-nums ${
                        contractEnded
                          ? 'text-slate-400'
                          : hasVac && availNet <= 0
                          ? 'text-sky-800 font-semibold'
                          : hasVac
                          ? 'text-sky-700 font-medium'
                          : 'text-slate-500'
                      }`}
                    >
                      {contractEnded
                        ? 'Vertragsende'
                        : `→ ${availNet} PT frei`}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="px-5 py-3.5 border-t border-slate-200 bg-slate-50/70 flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-3">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-sky-100 text-sky-800 font-semibold tabular-nums">
              <Palmtree className="w-3.5 h-3.5" />
              Summe im Horizont: {horizonTotalVacationPt} PT
            </span>
            <button
              type="button"
              onClick={handleClearAll}
              className="inline-flex items-center gap-1 text-slate-500 hover:text-rose-700 font-medium"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Alle leeren
            </button>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-3.5 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-slate-700 font-semibold"
            >
              Abbrechen
            </button>
            <button
              type="button"
              onClick={handleConfirmSave}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white font-semibold shadow-sm"
            >
              <Check className="w-3.5 h-3.5" />
              Speichern
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
