import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Calendar, Copy, Plus, Sparkles, X } from 'lucide-react';
import {
  LayerConfig,
  MonthBucket,
  PersonCapacity,
  PortfolioLayer,
  Project,
  ProjectAssignment,
  TeamCapacity,
  getLayerBadgeStyle
} from '../types/portfolio';
import { cloneAssignment } from '../utils/capacityEngine';
import { addMonthsISO, daysInMonth } from '../utils/dateUtils';

interface CreateProjectModalProps {
  isOpen: boolean;
  existingProjects: Project[];
  layers: LayerConfig[];
  teamCapacities: TeamCapacity[];
  people: PersonCapacity[];
  months: MonthBucket[];
  duplicateFrom?: Project | null;
  onClose: () => void;
  onCreate: (project: Project) => void;
}

function generateNextWhatIfKey(existingProjects: Project[]): string {
  const used = new Set(existingProjects.map((p) => p.key.trim().toUpperCase()));
  let idx = 1;
  while (used.has(`WHATIF-${idx}`)) {
    idx += 1;
  }
  return `WHATIF-${idx}`;
}

export const CreateProjectModal: React.FC<CreateProjectModalProps> = ({
  isOpen,
  existingProjects,
  layers,
  teamCapacities,
  people,
  months,
  duplicateFrom,
  onClose,
  onCreate
}) => {
  const [key, setKey] = useState('');
  const [title, setTitle] = useState('');
  const [layer, setLayer] = useState<PortfolioLayer>('');
  const [selectedTeams, setSelectedTeams] = useState<string[]>([]);
  const [effortDays, setEffortDays] = useState<number>(40);
  const [scheduleMode, setScheduleMode] = useState<'scheduled' | 'backlog'>(
    'scheduled'
  );
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [score, setScore] = useState<string>('70');
  const [hardDeadline, setHardDeadline] = useState('');
  const [deadlineLabel, setDeadlineLabel] = useState('');
  const [error, setError] = useState<string | null>(null);
  const titleInputRef = useRef<HTMLInputElement | null>(null);

  const availableTeams = useMemo(() => {
    const names = new Set<string>();
    teamCapacities.forEach((t) => names.add(t.teamName));
    people.forEach((p) => names.add(p.teamName));
    duplicateFrom?.teams.forEach((t) => names.add(t));
    if (names.size === 0) names.add('Allgemein');
    return Array.from(names).sort((a, b) => a.localeCompare(b, 'de'));
  }, [teamCapacities, people, duplicateFrom]);

  useEffect(() => {
    if (!isOpen) return;
    setError(null);
    const nextKey = generateNextWhatIfKey(existingProjects);
    setKey(nextKey);

    const defaultStart =
      months[Math.min(1, months.length - 1)]?.startIso ||
      new Date().toISOString().slice(0, 10);
    const endMonthBase = addMonthsISO(defaultStart, 2);
    const [ey, em] = endMonthBase.split('-').map(Number);
    const defaultEnd = `${String(ey).padStart(4, '0')}-${String(em).padStart(
      2,
      '0'
    )}-${String(daysInMonth(ey, em)).padStart(2, '0')}`;

    if (duplicateFrom) {
      setTitle(`${duplicateFrom.title} (Kopie)`);
      setLayer(duplicateFrom.layer || layers[0]?.id || 'Grow');
      setSelectedTeams(
        duplicateFrom.teams.length > 0
          ? [...duplicateFrom.teams]
          : [availableTeams[0]]
      );
      setEffortDays(duplicateFrom.effortDays);
      if (duplicateFrom.startDate && duplicateFrom.endDate) {
        setScheduleMode('scheduled');
        setStartDate(duplicateFrom.startDate);
        setEndDate(duplicateFrom.endDate);
      } else {
        setScheduleMode('backlog');
        setStartDate(defaultStart);
        setEndDate(defaultEnd);
      }
      setScore(duplicateFrom.score !== null ? String(duplicateFrom.score) : '');
      setHardDeadline(duplicateFrom.hardDeadline || '');
      setDeadlineLabel(duplicateFrom.deadlineLabel || '');
    } else {
      setTitle('');
      setLayer(layers[0]?.id || 'Grow');
      setSelectedTeams([availableTeams[0]]);
      setEffortDays(40);
      setScheduleMode('scheduled');
      setStartDate(defaultStart);
      setEndDate(defaultEnd);
      setScore('70');
      setHardDeadline('');
      setDeadlineLabel('');
    }

    const raf = window.requestAnimationFrame(() => {
      titleInputRef.current?.focus();
      if (duplicateFrom) {
        titleInputRef.current?.select();
      }
    });
    return () => window.cancelAnimationFrame(raf);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, duplicateFrom]);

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

  if (!isOpen) return null;

  const toggleTeam = (teamName: string) => {
    setSelectedTeams((prev) => {
      if (prev.includes(teamName)) {
        if (prev.length === 1) return prev;
        return prev.filter((t) => t !== teamName);
      }
      return [...prev, teamName];
    });
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedKey = key.trim().toUpperCase();
    const trimmedTitle = title.trim();

    if (!trimmedTitle) {
      setError('Bitte einen Projekttitel eingeben.');
      titleInputRef.current?.focus();
      return;
    }
    if (!trimmedKey) {
      setError('Bitte einen eindeutigen Ticket-Key eingeben.');
      return;
    }
    if (
      existingProjects.some((p) => p.key.trim().toUpperCase() === trimmedKey)
    ) {
      setError(`Der Key „${trimmedKey}“ wird bereits verwendet.`);
      return;
    }
    if (!Number.isFinite(effortDays) || effortDays <= 0) {
      setError('Bitte einen gültigen Aufwand größer als 0 PT eingeben.');
      return;
    }
    if (scheduleMode === 'scheduled') {
      if (!startDate || !endDate) {
        setError('Bitte Start- und Enddatum angeben oder „Ins Backlog“ wählen.');
        return;
      }
      if (endDate < startDate) {
        setError('Das Enddatum darf nicht vor dem Startdatum liegen.');
        return;
      }
    }

    const parsedScore = score.trim() === '' ? null : Number(score);
    const normalizedScore =
      parsedScore !== null && Number.isFinite(parsedScore)
        ? Math.min(100, Math.max(1, Math.round(parsedScore)))
        : null;

    const teams = selectedTeams.length > 0 ? selectedTeams : ['Allgemein'];
    const copiedAssignments: ProjectAssignment[] = duplicateFrom
      ? (duplicateFrom.assignments || []).map(cloneAssignment)
      : [];

    const finalStart = scheduleMode === 'scheduled' ? startDate : null;
    const finalEnd = scheduleMode === 'scheduled' ? endDate : null;
    const roundedEffort = Math.round(effortDays * 10) / 10;

    const newProject: Project = {
      id: `whatif-${trimmedKey.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${Date.now().toString(36)}`,
      key: trimmedKey,
      title: trimmedTitle,
      issueType: duplicateFrom?.issueType || 'Initiative',
      originalLayer: layer,
      layer,
      originalTeams: [...teams],
      teams: [...teams],
      multiTeamMode: 'split',
      originalAssignments: copiedAssignments.map(cloneAssignment),
      assignments: copiedAssignments,
      originalProjectLeadId: duplicateFrom?.projectLeadId ?? null,
      projectLeadId: duplicateFrom?.projectLeadId ?? null,
      originalStartDate: finalStart,
      originalEndDate: finalEnd,
      startDate: finalStart,
      endDate: finalEnd,
      originalEffortDays: roundedEffort,
      effortDays: roundedEffort,
      effortProfile: duplicateFrom?.effortProfile ?? 'linear',
      requiredSkills: duplicateFrom?.requiredSkills
        ? [...duplicateFrom.requiredSkills]
        : undefined,
      score: normalizedScore,
      dependencies: duplicateFrom ? [...duplicateFrom.dependencies] : [],
      originalStatus: 'active',
      status: 'active',
      shiftMonths: 0,
      wasUnscheduled: scheduleMode === 'backlog',
      isMandatoryOverride: duplicateFrom?.isMandatoryOverride ?? null,
      hardDeadline: hardDeadline.trim() || null,
      deadlineLabel: deadlineLabel.trim(),
      exclusiveGroup: null,
      cabDecisionReason: '',
      isOverrideDecision: false,
      isWhatIf: true
    };

    onCreate(newProject);
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-[1px] flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="create-project-modal-title"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-xl max-h-[92vh] flex flex-col overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex items-start justify-between gap-3">
          <div className="flex items-start gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-fuchsia-50 text-fuchsia-700 flex items-center justify-center shrink-0">
              {duplicateFrom ? (
                <Copy className="w-4 h-4" />
              ) : (
                <Sparkles className="w-4 h-4" />
              )}
            </div>
            <div>
              <h2
                id="create-project-modal-title"
                className="text-sm font-bold text-slate-900"
              >
                {duplicateFrom
                  ? `Als What-If-Projekt duplizieren (${duplicateFrom.key})`
                  : 'Neues What-If-Projekt simulieren'}
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Gilt nur in der aktiven Szenario-Variante — Original-CSV und andere Varianten bleiben unberührt.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100"
            aria-label="Dialog schließen"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form
          onSubmit={handleSubmit}
          className="p-5 overflow-y-auto space-y-4 text-xs"
        >
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label
                htmlFor="whatif-key"
                className="block font-semibold text-slate-700 mb-1"
              >
                Ticket-Key <span className="text-rose-500">*</span>
              </label>
              <input
                id="whatif-key"
                type="text"
                value={key}
                onChange={(e) => {
                  setKey(e.target.value.toUpperCase());
                  if (error) setError(null);
                }}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 font-mono font-semibold text-slate-900 focus:outline-none focus:border-blue-500"
              />
            </div>
            <div className="sm:col-span-2">
              <label
                htmlFor="whatif-title"
                className="block font-semibold text-slate-700 mb-1"
              >
                Projekttitel <span className="text-rose-500">*</span>
              </label>
              <input
                ref={titleInputRef}
                id="whatif-title"
                type="text"
                value={title}
                onChange={(e) => {
                  setTitle(e.target.value);
                  if (error) setError(null);
                }}
                placeholder="z. B. KI-Assistenz Pilot Service Desk"
                className="w-full px-3 py-2 rounded-lg border border-slate-300 font-semibold text-slate-900 focus:outline-none focus:border-blue-500"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="whatif-layer"
                className="block font-semibold text-slate-700 mb-1"
              >
                Portfolio-Layer
              </label>
              <select
                id="whatif-layer"
                value={layer}
                onChange={(e) => setLayer(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white font-medium text-slate-900 focus:outline-none focus:border-blue-500"
              >
                {layers.map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.label}
                  </option>
                ))}
              </select>
              {layer && (
                <div className="mt-1.5">
                  {(() => {
                    const cfg = layers.find((l) => l.id === layer);
                    if (!cfg) return null;
                    return (
                      <span
                        className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold border"
                        style={getLayerBadgeStyle(cfg.color)}
                      >
                        {cfg.shortLabel}
                      </span>
                    );
                  })()}
                </div>
              )}
            </div>

            <div>
              <label
                htmlFor="whatif-effort"
                className="block font-semibold text-slate-700 mb-1"
              >
                Aufwand (PT) <span className="text-rose-500">*</span>
              </label>
              <input
                id="whatif-effort"
                type="number"
                min={0.5}
                step={0.5}
                value={effortDays}
                onChange={(e) => setEffortDays(Number(e.target.value))}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 font-semibold text-slate-900 tabular-nums focus:outline-none focus:border-blue-500"
              />
            </div>
          </div>

          <div>
            <span className="block font-semibold text-slate-700 mb-1.5">
              Beteiligte Teams ({selectedTeams.length})
            </span>
            <div className="flex flex-wrap gap-1.5">
              {availableTeams.map((tName) => {
                const active = selectedTeams.includes(tName);
                return (
                  <button
                    key={tName}
                    type="button"
                    onClick={() => toggleTeam(tName)}
                    className={`px-2.5 py-1 rounded-full border text-[11px] font-semibold transition-colors ${
                      active
                        ? 'bg-slate-900 border-slate-900 text-white'
                        : 'bg-white border-slate-300 text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    {tName}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 space-y-3">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <span className="inline-flex items-center gap-1.5 font-semibold text-slate-800">
                <Calendar className="w-3.5 h-3.5 text-blue-600" />
                Einplanung
              </span>
              <div className="inline-flex rounded-lg border border-slate-200 bg-white p-0.5 text-[11px]">
                <button
                  type="button"
                  onClick={() => setScheduleMode('scheduled')}
                  className={`px-2.5 py-1 rounded-md font-semibold transition-colors ${
                    scheduleMode === 'scheduled'
                      ? 'bg-blue-600 text-white'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Direkt einplanen
                </button>
                <button
                  type="button"
                  onClick={() => setScheduleMode('backlog')}
                  className={`px-2.5 py-1 rounded-md font-semibold transition-colors ${
                    scheduleMode === 'backlog'
                      ? 'bg-amber-500 text-white'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Ins Backlog
                </button>
              </div>
            </div>

            {scheduleMode === 'scheduled' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label
                    htmlFor="whatif-start"
                    className="block text-[11px] font-semibold text-slate-600 mb-1"
                  >
                    Startdatum
                  </label>
                  <input
                    id="whatif-start"
                    type="date"
                    value={startDate}
                    onChange={(e) => setStartDate(e.target.value)}
                    className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-slate-900"
                  />
                </div>
                <div>
                  <label
                    htmlFor="whatif-end"
                    className="block text-[11px] font-semibold text-slate-600 mb-1"
                  >
                    Enddatum
                  </label>
                  <input
                    id="whatif-end"
                    type="date"
                    value={endDate}
                    onChange={(e) => setEndDate(e.target.value)}
                    className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-slate-900"
                  />
                </div>
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label
                htmlFor="whatif-score"
                className="block font-semibold text-slate-700 mb-1"
              >
                Priorität / Score (1–100)
              </label>
              <input
                id="whatif-score"
                type="number"
                min={1}
                max={100}
                value={score}
                onChange={(e) => setScore(e.target.value)}
                placeholder="opt."
                className="w-full px-3 py-1.5 rounded-lg border border-slate-300 tabular-nums"
              />
              <div className="mt-1 flex flex-wrap gap-1">
                {[
                  { label: 'Höchste', val: '95' },
                  { label: 'Hoch', val: '80' },
                  { label: 'Mittel', val: '55' },
                  { label: 'Niedrig', val: '30' }
                ].map((q) => (
                  <button
                    key={q.val}
                    type="button"
                    onClick={() => setScore(q.val)}
                    className="px-1.5 py-0.5 rounded bg-slate-100 hover:bg-slate-200 text-[10px] font-semibold text-slate-600"
                  >
                    {q.label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label
                htmlFor="whatif-deadline"
                className="block font-semibold text-slate-700 mb-1"
              >
                Harte Frist (optional)
              </label>
              <input
                id="whatif-deadline"
                type="date"
                value={hardDeadline}
                onChange={(e) => setHardDeadline(e.target.value)}
                className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white"
              />
            </div>

            <div>
              <label
                htmlFor="whatif-deadline-label"
                className="block font-semibold text-slate-700 mb-1"
              >
                Frist-Label (opt.)
              </label>
              <input
                id="whatif-deadline-label"
                type="text"
                value={deadlineLabel}
                onChange={(e) => setDeadlineLabel(e.target.value)}
                placeholder="z. B. Audit Q3"
                className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300"
              />
            </div>
          </div>

          {duplicateFrom && (
            <p className="text-[11px] text-slate-600 bg-blue-50 border border-blue-200 rounded-lg px-3 py-2">
              Hinweis: Beim Duplizieren werden{' '}
              {(duplicateFrom.assignments?.length ?? 0) > 0
                ? `${duplicateFrom.assignments.length} Personenzuweisung(en), `
                : ''}
              Projektleitung, Aufwandsprofil, Skills und Abhängigkeiten übernommen; eine eventuelle Entweder-oder-Gruppe wird zur Konfliktvermeidung geleert.
            </p>
          )}

          {error && (
            <p className="font-medium text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2">
              {error}
            </p>
          )}

          <div className="pt-2 border-t border-slate-100 flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-3.5 py-2 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 font-semibold text-slate-700"
            >
              Abbrechen
            </button>
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-fuchsia-700 hover:bg-fuchsia-800 text-white font-semibold shadow-sm"
            >
              <Plus className="w-3.5 h-3.5" />
              What-If-Projekt anlegen
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
