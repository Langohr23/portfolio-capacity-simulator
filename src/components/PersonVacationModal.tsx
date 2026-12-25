import React, { useEffect, useMemo, useState } from 'react';
import { CalendarDays, Check, Palmtree, RotateCcw, SlidersHorizontal, X } from 'lucide-react';
import {
  MonthBucket,
  PersonCapacity,
  PersonMonthlyCapacityOverride
} from '../types/portfolio';
import {
  getPersonBaseNetCapacityForMonth,
  getPersonNetCapacity,
  getPersonNetCapacityForMonth,
  normalizeCapacityOverridesMap,
  normalizeVacationsMap,
  round1
} from '../utils/capacityEngine';
import { distributeVacationRangeByMonth } from '../utils/dateUtils';
import { formatPt } from '../utils/formatters';

interface PersonVacationModalProps {
  isOpen: boolean;
  person: PersonCapacity | null;
  months: MonthBucket[];
  holidays?: string[];
  onClose: () => void;
  onSave: (
    personId: string,
    vacations: Record<string, number>,
    capacityOverrides?: Record<string, PersonMonthlyCapacityOverride>
  ) => void;
}

export const PersonVacationModal: React.FC<PersonVacationModalProps> = ({
  isOpen,
  person,
  months,
  holidays,
  onClose,
  onSave
}) => {
  const [draftVacations, setDraftVacations] = useState<Record<string, number>>(
    {}
  );
  const [draftOverrides, setDraftOverrides] = useState<
    Record<string, PersonMonthlyCapacityOverride>
  >({});
  const [showOverrides, setShowOverrides] = useState(false);
  const [rangeStart, setRangeStart] = useState('');
  const [rangeEnd, setRangeEnd] = useState('');

  useEffect(() => {
    if (!isOpen || !person) return;
    setDraftVacations(normalizeVacationsMap(person.vacations));
    const normOverrides = normalizeCapacityOverridesMap(person.capacityOverrides);
    setDraftOverrides(normOverrides);
    setShowOverrides(Object.keys(normOverrides).length > 0);
    setRangeStart('');
    setRangeEnd('');
  }, [isOpen, person]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  const monthLabelByKey = useMemo(() => {
    const map = new Map<string, string>();
    months.forEach((m) => map.set(m.key, m.label));
    return map;
  }, [months]);

  const rangePreview = useMemo(() => {
    if (!rangeStart || !rangeEnd || rangeEnd < rangeStart) return {};
    return distributeVacationRangeByMonth(rangeStart, rangeEnd, holidays);
  }, [rangeStart, rangeEnd, holidays]);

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

  const setMonthOverride = (
    monthKey: string,
    field: 'gross' | 'runPct',
    rawVal: string
  ) => {
    const trimmed = rawVal.trim();
    const parsed = parseFloat(trimmed);
    setDraftOverrides((prev) => {
      const next = { ...prev };
      const current: PersonMonthlyCapacityOverride = { ...(next[monthKey] || {}) };
      if (!trimmed || !isFinite(parsed) || parsed < 0) {
        delete current[field];
      } else if (field === 'gross') {
        current.gross = round1(Math.min(40, parsed));
      } else {
        current.runPct = Math.round(Math.min(100, parsed));
      }
      if (current.gross === undefined && current.runPct === undefined) {
        delete next[monthKey];
      } else {
        next[monthKey] = current;
      }
      return next;
    });
  };

  const handleClearAll = () => {
    setDraftVacations({});
    setDraftOverrides({});
  };

  const handleConfirmSave = () => {
    onSave(
      person.id,
      normalizeVacationsMap(draftVacations),
      normalizeCapacityOverridesMap(draftOverrides)
    );
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-sm p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="person-vacation-modal-title"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-3xl max-h-[90vh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-200 flex items-start justify-between gap-3 bg-slate-50/70">
          <div className="flex items-start gap-2.5">
            <div className="w-9 h-9 rounded-lg bg-sky-100 text-sky-700 flex items-center justify-center shrink-0">
              <Palmtree className="w-4 h-4" />
            </div>
            <div>
              <h3
                id="person-vacation-modal-title"
                className="text-base font-bold text-slate-900"
              >
                Urlaube &amp; Kapazitäts-Overrides — {person.name}
              </h3>
              <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
                {person.teamName} · Reguläre Projekt-Kapazität:{' '}
                <span className="font-semibold text-slate-700">
                  {formatPt(baseMonthlyNet)}/Mon.
                </span>
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-200/70"
            title="Schließen"
            aria-label="Schließen"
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
              <p className="text-[11px] text-red-700 font-medium">
                Das Enddatum muss nach oder am Startdatum liegen.
              </p>
            )}
          </div>

          {/* Monthly grid */}
          <div>
            <div className="flex items-center justify-between mb-2.5 flex-wrap gap-2">
              <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                Monatliche Urlaubs-PT im Planungshorizont
              </h4>
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => setShowOverrides((v) => !v)}
                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-[11px] font-semibold transition-colors ${
                    showOverrides
                      ? 'border-indigo-300 bg-indigo-50 text-indigo-800'
                      : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  <SlidersHorizontal className="w-3 h-3" />
                  Kapazitäts-Overrides {showOverrides ? 'ausblenden' : 'anzeigen'}
                </button>
                <span className="text-[11px] text-slate-500 hidden sm:inline">
                  Min. 0 PT
                </span>
              </div>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-2.5">
              {months.map((m) => {
                const vacPt = draftVacations[m.key] ?? 0;
                const ovr = draftOverrides[m.key];
                const hasOvr =
                  ovr !== undefined &&
                  (ovr.gross !== undefined || ovr.runPct !== undefined);
                const draftPerson: PersonCapacity = {
                  ...person,
                  vacations: draftVacations,
                  capacityOverrides: draftOverrides
                };
                const baseNet = getPersonBaseNetCapacityForMonth(draftPerson, m);
                const availNet = getPersonNetCapacityForMonth(draftPerson, m);
                const hasVac = vacPt > 0;
                const contractEnded = baseNet <= 0 && !hasOvr;

                return (
                  <div
                    key={m.key}
                    className={`rounded-xl border p-2.5 transition-colors ${
                      hasOvr
                        ? 'border-indigo-300 bg-indigo-50/40'
                        : hasVac
                        ? 'border-sky-300 bg-sky-50/70'
                        : contractEnded
                        ? 'border-slate-200 bg-slate-100/70'
                        : 'border-slate-200 bg-white'
                    }`}
                  >
                    <div className="flex items-center justify-between text-[11px] font-semibold text-slate-700 mb-1.5">
                      <span>{m.label}</span>
                      <div className="flex items-center gap-1">
                        {hasOvr && (
                          <span
                            className="w-1.5 h-1.5 rounded-full bg-indigo-500"
                            title="Monats-Override aktiv"
                          />
                        )}
                        {hasVac && <Palmtree className="w-3 h-3 text-sky-600" />}
                      </div>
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
                    {showOverrides && (
                      <div className="mt-1.5 pt-1.5 border-t border-slate-200/80 grid grid-cols-2 gap-1">
                        <input
                          type="number"
                          min={0}
                          max={40}
                          step={0.5}
                          value={ovr?.gross ?? ''}
                          placeholder={`${person.grossCapacityPerMonth}`}
                          onChange={(e) =>
                            setMonthOverride(m.key, 'gross', e.target.value)
                          }
                          title="Abweichende Brutto-PT für diesen Monat"
                          aria-label={`Brutto-PT Override ${m.label}`}
                          className="w-full px-1.5 py-0.5 rounded border border-indigo-200 bg-white text-[10px] tabular-nums text-right text-slate-800 placeholder:text-slate-300"
                        />
                        <input
                          type="number"
                          min={0}
                          max={100}
                          step={5}
                          value={ovr?.runPct ?? ''}
                          placeholder={`${person.runPct}%`}
                          onChange={(e) =>
                            setMonthOverride(m.key, 'runPct', e.target.value)
                          }
                          title="Abweichender Run-% für diesen Monat"
                          aria-label={`Run-% Override ${m.label}`}
                          className="w-full px-1.5 py-0.5 rounded border border-indigo-200 bg-white text-[10px] tabular-nums text-right text-slate-800 placeholder:text-slate-300"
                        />
                      </div>
                    )}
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
                        ? 'Nicht verfügbar'
                        : `→ ${availNet} PT frei`}
                    </div>
                  </div>
                );
              })}
            </div>
            {showOverrides && (
              <p className="mt-2 text-[10px] text-indigo-700">
                Override-Felder links = Brutto-PT, rechts = Run-% (leer lassen für Standardwert der Person).
              </p>
            )}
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
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-semibold shadow-sm"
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
