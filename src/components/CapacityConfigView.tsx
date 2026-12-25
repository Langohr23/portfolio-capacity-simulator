import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  Building2,
  CalendarDays,
  Check,
  Layers,
  Palmtree,
  Plus,
  RotateCcw,
  Sliders,
  Trash2,
  UserPlus,
  Users
} from 'lucide-react';
import {
  DEFAULT_LAYERS,
  Department,
  LAYER_COLORS,
  LayerConfig,
  MonthBucket,
  PersonCapacity,
  ResourceType,
  TeamCapacity,
  getLayerBadgeStyle,
  getPersonResourceType
} from '../types/portfolio';
import {
  getDepartmentNetCapacity,
  getEffectivePersonDepartmentId,
  getNetCapacity,
  getPersonBaseNetCapacityForMonth,
  getPersonNetCapacity,
  getPersonNetCapacityForMonth,
  normalizeVacationsMap,
  round1
} from '../utils/capacityEngine';
import { distributeVacationRangeByMonth } from '../utils/dateUtils';

export type ConfigTab =
  | 'departments'
  | 'teams'
  | 'people'
  | 'vacations'
  | 'layers';

interface TeamDraftItem extends TeamCapacity {
  keyId: string;
  originalTeamName: string | null;
}

interface CapacityConfigViewProps {
  layers: LayerConfig[];
  departments: Department[];
  teams: TeamCapacity[];
  people: PersonCapacity[];
  months: MonthBucket[];
  projectCountByTeam: Record<string, number>;
  projectCountByLayer: Record<string, number>;
  assignedPersonIds: string[];
  initialTab?: ConfigTab;
  onBackToProjects: () => void;
  onSave: (
    updatedDepartments: Department[],
    updatedTeams: TeamCapacity[],
    updatedPeople: PersonCapacity[],
    teamRenames: Record<string, string>,
    updatedLayers: LayerConfig[]
  ) => void;
}

const DEPT_COLORS = [
  '#7c3aed',
  '#2563eb',
  '#0d9488',
  '#d97706',
  '#e11d48',
  '#4f46e5',
  '#0891b2',
  '#475569'
];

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

export const CapacityConfigView: React.FC<CapacityConfigViewProps> = ({
  layers,
  departments,
  teams,
  people,
  months,
  projectCountByTeam,
  projectCountByLayer,
  assignedPersonIds,
  initialTab = 'people',
  onBackToProjects,
  onSave
}) => {
  const [activeTab, setActiveTab] = useState<ConfigTab>(initialTab);
  const [draftLayers, setDraftLayers] = useState<LayerConfig[]>([]);
  const [draftDepartments, setDraftDepartments] = useState<Department[]>([]);
  const [draftTeams, setDraftTeams] = useState<TeamDraftItem[]>([]);
  const [draftPeople, setDraftPeople] = useState<PersonCapacity[]>([]);
  const [skillsTextMap, setSkillsTextMap] = useState<Record<string, string>>(
    {}
  );
  const [validationError, setValidationError] = useState<string | null>(null);
  const [isDirty, setIsDirty] = useState(false);

  // Add Layer inputs
  const [newLayerLabel, setNewLayerLabel] = useState('');
  const [newLayerShortLabel, setNewLayerShortLabel] = useState('');
  const [newLayerColor, setNewLayerColor] = useState(LAYER_COLORS[5]);

  // Add Department inputs
  const [newDeptName, setNewDeptName] = useState('');
  const [newDeptColor, setNewDeptColor] = useState(DEPT_COLORS[0]);

  // Add Team inputs
  const [newTeamName, setNewTeamName] = useState('');
  const [newTeamDepartmentId, setNewTeamDepartmentId] = useState('');

  // Add Person inputs
  const [newPersonName, setNewPersonName] = useState('');
  const [newPersonTeam, setNewPersonTeam] = useState('');
  const [newPersonSkills, setNewPersonSkills] = useState('');
  const [newPersonGross, setNewPersonGross] = useState(20);
  const [newPersonType, setNewPersonType] = useState<ResourceType>('internal');
  const [newPersonVendor, setNewPersonVendor] = useState('');
  const [newPersonContractEnd, setNewPersonContractEnd] = useState('');

  // Vacation date-range assistant state
  const [vacPersonId, setVacPersonId] = useState('');
  const [vacRangeStart, setVacRangeStart] = useState('');
  const [vacRangeEnd, setVacRangeEnd] = useState('');

  const resetDraftFromProps = () => {
    const copiedLayers: LayerConfig[] = (
      layers.length > 0 ? layers : DEFAULT_LAYERS
    ).map((l) => ({ ...l }));
    const copiedDepts: Department[] = departments.map((d) => ({ ...d }));
    const copiedTeams: TeamDraftItem[] = teams.map((t, idx) => ({
      ...t,
      keyId: `team-${idx}-${t.teamName}`,
      originalTeamName: t.teamName
    }));
    const copiedPeople = people.map((p) => ({
      ...p,
      skills: [...p.skills],
      vacations: normalizeVacationsMap(p.vacations)
    }));
    setDraftLayers(copiedLayers);
    setDraftDepartments(copiedDepts);
    setDraftTeams(copiedTeams);
    setDraftPeople(copiedPeople);

    const sMap: Record<string, string> = {};
    copiedPeople.forEach((p) => {
      sMap[p.id] = p.skills.join(', ');
    });
    setSkillsTextMap(sMap);
    setValidationError(null);
    setIsDirty(false);

    setNewLayerLabel('');
    setNewLayerShortLabel('');
    setNewLayerColor(LAYER_COLORS[copiedLayers.length % LAYER_COLORS.length]);
    setNewDeptName('');
    setNewDeptColor(DEPT_COLORS[copiedDepts.length % DEPT_COLORS.length]);
    setNewTeamName('');
    setNewTeamDepartmentId(copiedDepts[0]?.id || '');
    setNewPersonName('');
    setNewPersonTeam(copiedTeams[0]?.teamName || 'Allgemein');
    setNewPersonSkills('');
    setNewPersonGross(20);
    setNewPersonType('internal');
    setNewPersonVendor('');
    setNewPersonContractEnd('');
    setVacPersonId(copiedPeople[0]?.id || '');
    setVacRangeStart('');
    setVacRangeEnd('');
  };

  useEffect(() => {
    setActiveTab(initialTab);
  }, [initialTab]);

  useEffect(() => {
    resetDraftFromProps();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [layers, departments, teams, people]);

  const draftCapacitySplit = useMemo(() => {
    let internalPt = 0;
    let externalPt = 0;
    let externalCount = 0;
    draftTeams.forEach((team) => {
      const members = draftPeople.filter((p) => p.teamName === team.teamName);
      if (members.length > 0) {
        members.forEach((p) => {
          const cap = getPersonNetCapacity(p);
          if (getPersonResourceType(p) === 'external') {
            externalPt += cap;
            externalCount += 1;
          } else {
            internalPt += cap;
          }
        });
      } else {
        internalPt += getNetCapacity(team);
      }
    });
    return {
      total: round1(internalPt + externalPt),
      internalPt: round1(internalPt),
      externalPt: round1(externalPt),
      externalCount
    };
  }, [draftTeams, draftPeople]);

  const updateTeam = (keyId: string, patch: Partial<TeamDraftItem>) => {
    setValidationError(null);
    setIsDirty(true);
    setDraftTeams((prev) =>
      prev.map((item) => (item.keyId === keyId ? { ...item, ...patch } : item))
    );
  };

  const handleRenameTeam = (keyId: string, oldName: string, newName: string) => {
    setValidationError(null);
    setIsDirty(true);
    setDraftTeams((prev) =>
      prev.map((item) =>
        item.keyId === keyId ? { ...item, teamName: newName } : item
      )
    );
    if (oldName !== newName) {
      setDraftPeople((prev) =>
        prev.map((p) =>
          p.teamName === oldName ? { ...p, teamName: newName } : p
        )
      );
      if (newPersonTeam === oldName) {
        setNewPersonTeam(newName);
      }
    }
  };

  const handleAddLayer = () => {
    const trimmedLabel = newLayerLabel.trim();
    if (!trimmedLabel) return;
    if (
      draftLayers.some(
        (l) => l.label.toLowerCase() === trimmedLabel.toLowerCase()
      )
    ) {
      setValidationError(`Der Projekt-Layer „${trimmedLabel}“ existiert bereits.`);
      return;
    }
    const baseId = trimmedLabel
      .replace(/ä/g, 'ae')
      .replace(/ö/g, 'oe')
      .replace(/ü/g, 'ue')
      .replace(/ß/g, 'ss')
      .replace(/\s*\/\s*/g, '/')
      .replace(/[^a-zA-Z0-9/_-]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 32);
    const used = new Set(draftLayers.map((l) => l.id));
    let id = baseId || `layer-${draftLayers.length + 1}`;
    let idx = 2;
    while (used.has(id)) {
      id = `${baseId || 'layer'}-${idx}`;
      idx += 1;
    }
    const shortLabel = newLayerShortLabel.trim() || trimmedLabel;
    setValidationError(null);
    setIsDirty(true);
    setDraftLayers((prev) => [
      ...prev,
      {
        id,
        label: trimmedLabel,
        shortLabel,
        color: newLayerColor,
        isMandatory: false
      }
    ]);
    setNewLayerLabel('');
    setNewLayerShortLabel('');
    setNewLayerColor(
      LAYER_COLORS[(draftLayers.length + 1) % LAYER_COLORS.length]
    );
  };

  const handleUpdateLayer = (id: string, patch: Partial<LayerConfig>) => {
    setValidationError(null);
    setIsDirty(true);
    setDraftLayers((prev) =>
      prev.map((l) => (l.id === id ? { ...l, ...patch } : l))
    );
  };

  const handleMoveLayer = (index: number, direction: -1 | 1) => {
    const targetIdx = index + direction;
    if (targetIdx < 0 || targetIdx >= draftLayers.length) return;
    setValidationError(null);
    setIsDirty(true);
    setDraftLayers((prev) => {
      const next = [...prev];
      const [item] = next.splice(index, 1);
      next.splice(targetIdx, 0, item);
      return next;
    });
  };

  const handleDeleteLayer = (id: string) => {
    if (draftLayers.length <= 1) return;
    setValidationError(null);
    setIsDirty(true);
    setDraftLayers((prev) => prev.filter((l) => l.id !== id));
  };

  const handleRestoreDefaultLayers = () => {
    setValidationError(null);
    setIsDirty(true);
    setDraftLayers(DEFAULT_LAYERS.map((l) => ({ ...l })));
  };

  const handleAddDepartment = () => {
    const trimmed = newDeptName.trim();
    if (!trimmed) return;
    if (
      draftDepartments.some((d) => d.name.toLowerCase() === trimmed.toLowerCase())
    ) {
      setValidationError(`Die Abteilung „${trimmed}“ existiert bereits.`);
      return;
    }
    const baseId = `dept-${trimmed
      .toLowerCase()
      .replace(/ä/g, 'ae')
      .replace(/ö/g, 'oe')
      .replace(/ü/g, 'ue')
      .replace(/ß/g, 'ss')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 24)}`;
    const used = new Set(draftDepartments.map((d) => d.id));
    let id = baseId || 'dept';
    let idx = 2;
    while (used.has(id)) {
      id = `${baseId}-${idx}`;
      idx += 1;
    }
    setValidationError(null);
    setIsDirty(true);
    setDraftDepartments((prev) => [
      ...prev,
      { id, name: trimmed, color: newDeptColor }
    ]);
    setNewDeptName('');
    setNewDeptColor(DEPT_COLORS[(draftDepartments.length + 1) % DEPT_COLORS.length]);
  };

  const handleUpdateDepartment = (id: string, patch: Partial<Department>) => {
    setValidationError(null);
    setIsDirty(true);
    setDraftDepartments((prev) =>
      prev.map((d) => (d.id === id ? { ...d, ...patch } : d))
    );
  };

  const handleDeleteDepartment = (id: string) => {
    setValidationError(null);
    setIsDirty(true);
    setDraftDepartments((prev) => prev.filter((d) => d.id !== id));
    setDraftTeams((prev) =>
      prev.map((t) => (t.departmentId === id ? { ...t, departmentId: null } : t))
    );
    setDraftPeople((prev) =>
      prev.map((p) => (p.departmentId === id ? { ...p, departmentId: null } : p))
    );
  };

  const handleAddTeam = () => {
    const trimmed = newTeamName.trim();
    if (!trimmed) return;
    if (
      draftTeams.some((t) => t.teamName.toLowerCase() === trimmed.toLowerCase())
    ) {
      setValidationError(`Das Team „${trimmed}“ existiert bereits.`);
      return;
    }
    setValidationError(null);
    setIsDirty(true);
    const keyId = `team-new-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    setDraftTeams((prev) => [
      ...prev,
      {
        keyId,
        originalTeamName: null,
        teamName: trimmed,
        departmentId: newTeamDepartmentId || null,
        grossCapacityPerMonth: 60,
        runPct: 40
      }
    ]);
    if (!newPersonTeam) {
      setNewPersonTeam(trimmed);
    }
    setNewTeamName('');
  };

  const handleDeleteTeam = (keyId: string) => {
    setValidationError(null);
    setIsDirty(true);
    setDraftTeams((prev) => prev.filter((t) => t.keyId !== keyId));
  };

  const updatePerson = (id: string, patch: Partial<PersonCapacity>) => {
    setIsDirty(true);
    setDraftPeople((prev) =>
      prev.map((item) => (item.id === id ? { ...item, ...patch } : item))
    );
  };

  const handleSkillsChange = (id: string, text: string) => {
    setIsDirty(true);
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

    const isExternal = newPersonType === 'external';
    const newPerson: PersonCapacity = {
      id,
      name: trimmedName,
      teamName,
      skills,
      grossCapacityPerMonth: Math.max(0, newPersonGross),
      runPct: isExternal ? 10 : 40,
      resourceType: newPersonType,
      vendor: isExternal ? newPersonVendor.trim() : '',
      contractEndDate: isExternal && newPersonContractEnd ? newPersonContractEnd : null,
      vacations: {}
    };

    setIsDirty(true);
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
          keyId: `team-auto-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          originalTeamName: null,
          teamName,
          departmentId: draftDepartments[0]?.id || null,
          grossCapacityPerMonth: newPersonGross,
          runPct: 40
        }
      ]);
    }

    setNewPersonName('');
    setNewPersonSkills('');
    setNewPersonType('internal');
    setNewPersonVendor('');
    setNewPersonContractEnd('');
  };

  const handleDeletePerson = (id: string) => {
    setIsDirty(true);
    setDraftPeople((prev) => prev.filter((p) => p.id !== id));
  };

  const buildSyncedDraft = () => {
    const syncedLayers: LayerConfig[] = draftLayers.map((l) => {
      const label = l.label.trim() || l.id;
      return {
        id: l.id,
        label,
        shortLabel: l.shortLabel.trim() || label,
        color: l.color || '#64748b',
        isMandatory: Boolean(l.isMandatory)
      };
    });
    const syncedDepts: Department[] = draftDepartments.map((d) => ({
      id: d.id,
      name: d.name.trim() || 'Abteilung',
      color: d.color
    }));
    const validDeptIds = new Set(syncedDepts.map((d) => d.id));

    const syncedPeople: PersonCapacity[] = draftPeople.map((p) => ({
      ...p,
      name: p.name.trim() || 'Unbenannt',
      teamName: p.teamName.trim() || 'Allgemein',
      departmentId:
        p.departmentId && validDeptIds.has(p.departmentId)
          ? p.departmentId
          : null,
      vacations: normalizeVacationsMap(p.vacations)
    }));

    const teamNamesSet = new Set<string>();
    const syncedTeams: TeamCapacity[] = draftTeams.map((team) => {
      const trimmedName = team.teamName.trim();
      teamNamesSet.add(trimmedName);
      const deptId =
        team.departmentId && validDeptIds.has(team.departmentId)
          ? team.departmentId
          : null;
      const members = syncedPeople.filter((p) => p.teamName === trimmedName);
      if (members.length === 0) {
        return {
          teamName: trimmedName,
          departmentId: deptId,
          grossCapacityPerMonth: team.grossCapacityPerMonth,
          runPct: team.runPct
        };
      }
      const grossSum = round1(
        members.reduce((s, p) => s + p.grossCapacityPerMonth, 0)
      );
      return {
        teamName: trimmedName,
        departmentId: deptId,
        grossCapacityPerMonth: grossSum,
        runPct: team.runPct
      };
    });

    syncedPeople.forEach((p) => {
      if (!teamNamesSet.has(p.teamName)) {
        teamNamesSet.add(p.teamName);
        syncedTeams.push({
          teamName: p.teamName,
          departmentId: null,
          grossCapacityPerMonth: p.grossCapacityPerMonth,
          runPct: p.runPct
        });
      }
    });

    return { syncedLayers, syncedDepts, syncedTeams, syncedPeople };
  };

  const handleSaveAll = () => {
    if (draftLayers.length === 0) {
      setValidationError('Es muss mindestens ein Projekt-Layer vorhanden sein.');
      setActiveTab('layers');
      return;
    }
    const seenLayerLabels = new Set<string>();
    for (const l of draftLayers) {
      const trimmed = l.label.trim();
      if (!trimmed) {
        setValidationError('Layer-Namen dürfen nicht leer sein.');
        setActiveTab('layers');
        return;
      }
      const low = trimmed.toLowerCase();
      if (seenLayerLabels.has(low)) {
        setValidationError(`Doppelter Layer-Name: „${trimmed}“`);
        setActiveTab('layers');
        return;
      }
      seenLayerLabels.add(low);
    }

    const seenDeptNames = new Set<string>();
    for (const d of draftDepartments) {
      const trimmed = d.name.trim();
      if (!trimmed) {
        setValidationError('Abteilungsnamen dürfen nicht leer sein.');
        setActiveTab('departments');
        return;
      }
      const low = trimmed.toLowerCase();
      if (seenDeptNames.has(low)) {
        setValidationError(`Doppelter Abteilungsname: „${trimmed}“`);
        setActiveTab('departments');
        return;
      }
      seenDeptNames.add(low);
    }

    const seenNames = new Set<string>();
    const teamRenames: Record<string, string> = {};

    for (const t of draftTeams) {
      const trimmed = t.teamName.trim();
      if (!trimmed) {
        setValidationError('Team-Namen dürfen nicht leer sein.');
        setActiveTab('teams');
        return;
      }
      const low = trimmed.toLowerCase();
      if (seenNames.has(low)) {
        setValidationError(`Doppelter Team-Name: „${trimmed}“`);
        setActiveTab('teams');
        return;
      }
      seenNames.add(low);
      if (t.originalTeamName && t.originalTeamName !== trimmed) {
        teamRenames[t.originalTeamName] = trimmed;
      }
    }

    const { syncedLayers, syncedDepts, syncedTeams, syncedPeople } =
      buildSyncedDraft();
    setIsDirty(false);
    onSave(syncedDepts, syncedTeams, syncedPeople, teamRenames, syncedLayers);
  };

  const assignedPersonSet = new Set(assignedPersonIds);

  const monthLabelByKey = useMemo(() => {
    const map = new Map<string, string>();
    months.forEach((m) => map.set(m.key, m.label));
    return map;
  }, [months]);

  const totalDraftVacationPt = useMemo(
    () =>
      round1(
        draftPeople.reduce(
          (sum, p) =>
            sum +
            months.reduce((mSum, m) => mSum + (p.vacations?.[m.key] ?? 0), 0),
          0
        )
      ),
    [draftPeople, months]
  );

  const vacRangePreview = useMemo(() => {
    if (!vacRangeStart || !vacRangeEnd || vacRangeEnd < vacRangeStart) return {};
    return distributeVacationRangeByMonth(vacRangeStart, vacRangeEnd);
  }, [vacRangeStart, vacRangeEnd]);

  const vacRangeEntries = useMemo(
    () => Object.entries(vacRangePreview).sort(([a], [b]) => a.localeCompare(b)),
    [vacRangePreview]
  );

  const vacRangeTotalPt = useMemo(
    () => round1(vacRangeEntries.reduce((sum, [, pt]) => sum + pt, 0)),
    [vacRangeEntries]
  );

  const handleSetPersonMonthVacation = (
    personId: string,
    monthKey: string,
    rawVal: string
  ) => {
    const parsed = parseFloat(rawVal);
    setIsDirty(true);
    setDraftPeople((prev) =>
      prev.map((p) => {
        if (p.id !== personId) return p;
        const nextVac = normalizeVacationsMap(p.vacations);
        if (!rawVal.trim() || !isFinite(parsed) || parsed <= 0) {
          delete nextVac[monthKey];
        } else {
          nextVac[monthKey] = round1(Math.min(31, parsed));
        }
        return { ...p, vacations: nextVac };
      })
    );
  };

  const handleApplyVacRange = (mode: 'add' | 'set') => {
    const targetId = vacPersonId || draftPeople[0]?.id;
    if (!targetId || vacRangeEntries.length === 0) return;
    setIsDirty(true);
    setDraftPeople((prev) =>
      prev.map((p) => {
        if (p.id !== targetId) return p;
        const nextVac = normalizeVacationsMap(p.vacations);
        vacRangeEntries.forEach(([mk, pt]) => {
          const val =
            mode === 'add' ? round1((nextVac[mk] ?? 0) + pt) : round1(pt);
          if (val > 0) {
            nextVac[mk] = Math.min(31, val);
          } else {
            delete nextVac[mk];
          }
        });
        return { ...p, vacations: nextVac };
      })
    );
    setVacRangeStart('');
    setVacRangeEnd('');
  };

  const availableTeamNames = Array.from(
    new Set([
      ...draftTeams.map((t) => t.teamName),
      ...draftPeople.map((p) => p.teamName)
    ])
  ).filter((name) => name.trim().length > 0);

  return (
    <section className="bg-white rounded-2xl shadow-xs border border-slate-200 overflow-hidden">
      {/* Header */}
      <div className="px-6 py-4 border-b border-slate-200 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-lg bg-slate-100 text-slate-700 flex items-center justify-center shrink-0">
            <Sliders className="w-4 h-4" />
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="text-base font-bold text-slate-900">
                Organisation &amp; Kapazitäten
              </h2>
              <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-blue-50 text-blue-700 border border-blue-200 text-xs font-semibold tabular-nums">
                Gesamt: {draftCapacitySplit.total} PT Project/Mon.
                {draftCapacitySplit.externalCount > 0 && (
                  <span className="ml-1.5 font-normal text-blue-800/80">
                    ({draftCapacitySplit.internalPt} Intern ·{' '}
                    {draftCapacitySplit.externalPt} Extern)
                  </span>
                )}
              </span>
              {isDirty && (
                <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-amber-50 text-amber-800 border border-amber-200 text-xs font-semibold">
                  Ungespeicherte Änderungen
                </span>
              )}
            </div>
            <p className="text-xs text-slate-500 mt-0.5">
              Abteilungen, Teams, Personen &amp; Projekt-Layer · Project-Kapazität = Brutto-PT × Project %
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2.5 flex-wrap self-end lg:self-auto">
          <div className="inline-flex rounded-lg border border-slate-200 bg-slate-100 p-0.5 text-xs">
            <button
              type="button"
              onClick={() => setActiveTab('departments')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md font-semibold transition-all ${
                activeTab === 'departments'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Building2 className="w-3.5 h-3.5" />
              Abteilungen ({draftDepartments.length})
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
              onClick={() => setActiveTab('vacations')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md font-semibold transition-all ${
                activeTab === 'vacations'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Palmtree className="w-3.5 h-3.5 text-sky-600" />
              Urlaube
              {totalDraftVacationPt > 0 && (
                <span className="px-1.5 py-0.5 rounded-full bg-sky-100 text-sky-800 text-[10px] font-bold tabular-nums">
                  {totalDraftVacationPt} PT
                </span>
              )}
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('layers')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md font-semibold transition-all ${
                activeTab === 'layers'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Layers className="w-3.5 h-3.5" />
              Projekt-Layer ({draftLayers.length})
            </button>
          </div>

          <button
            type="button"
            onClick={onBackToProjects}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5 text-slate-500" />
            Zur Projektansicht
          </button>
        </div>
      </div>

      {/* Body */}
      <div className="p-6 space-y-4">
        {validationError && (
          <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-red-700 text-xs flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{validationError}</span>
          </div>
        )}

        {activeTab === 'layers' ? (
          <>
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5 px-4 py-3 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-600">
              <span>
                Die Reihenfolge steuert die <strong className="text-slate-800">Stapelreihenfolge im Kapazitäts-Chart</strong>, die Filter-Auswahl und die Gruppierung in der Präsentations-Gantt-Ansicht.
              </span>
              <button
                type="button"
                onClick={handleRestoreDefaultLayers}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 text-slate-700 font-semibold shrink-0 transition-colors"
                title="Setzt Mandatory / Compliance, TechDebt, Grow, Transform und Run als Standard-Layer"
              >
                <RotateCcw className="w-3.5 h-3.5 text-slate-500" />
                Standard-Layer wiederherstellen
              </button>
            </div>

            <div className="overflow-x-auto border border-slate-200 rounded-xl">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                    <th className="py-2.5 px-3 w-20">Reihenf.</th>
                    <th className="py-2.5 px-3 min-w-[200px]">Layer-Name</th>
                    <th className="py-2.5 px-3 min-w-[140px]">Kurzname</th>
                    <th className="py-2.5 px-3 min-w-[175px]">Farbe</th>
                    <th className="py-2.5 px-3 min-w-[140px]">Vorschau</th>
                    <th className="py-2.5 px-3 w-28 text-center">Pflicht / Schutz</th>
                    <th className="py-2.5 px-3 w-24 text-right">Projekte</th>
                    <th className="py-2.5 px-3 w-12"></th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {draftLayers.map((layer, idx) => {
                    const count = projectCountByLayer[layer.id] || 0;
                    const disableDelete = draftLayers.length <= 1;
                    return (
                      <tr key={layer.id} className="hover:bg-slate-50/60">
                        <td className="py-2.5 px-3">
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              disabled={idx === 0}
                              onClick={() => handleMoveLayer(idx, -1)}
                              className="p-1 rounded border border-slate-200 bg-white hover:bg-slate-100 disabled:opacity-30 text-slate-600"
                              title="Nach oben verschieben"
                            >
                              <ArrowUp className="w-3 h-3" />
                            </button>
                            <button
                              type="button"
                              disabled={idx === draftLayers.length - 1}
                              onClick={() => handleMoveLayer(idx, 1)}
                              className="p-1 rounded border border-slate-200 bg-white hover:bg-slate-100 disabled:opacity-30 text-slate-600"
                              title="Nach unten verschieben"
                            >
                              <ArrowDown className="w-3 h-3" />
                            </button>
                          </div>
                        </td>
                        <td className="py-2.5 px-3">
                          <input
                            type="text"
                            value={layer.label}
                            onChange={(e) =>
                              handleUpdateLayer(layer.id, {
                                label: e.target.value
                              })
                            }
                            className="w-full max-w-[240px] px-2.5 py-1 rounded-lg border border-slate-300 text-xs font-semibold text-slate-900 focus:outline-none focus:border-blue-500"
                          />
                        </td>
                        <td className="py-2.5 px-3">
                          <input
                            type="text"
                            value={layer.shortLabel}
                            onChange={(e) =>
                              handleUpdateLayer(layer.id, {
                                shortLabel: e.target.value
                              })
                            }
                            placeholder={layer.label}
                            className="w-full max-w-[160px] px-2.5 py-1 rounded-lg border border-slate-300 text-xs text-slate-800 focus:outline-none focus:border-blue-500"
                          />
                        </td>
                        <td className="py-2.5 px-3">
                          <div className="flex items-center gap-2">
                            <input
                              type="color"
                              value={layer.color}
                              onChange={(e) =>
                                handleUpdateLayer(layer.id, {
                                  color: e.target.value
                                })
                              }
                              className="w-8 h-7 rounded border border-slate-300 cursor-pointer bg-white p-0.5 shrink-0"
                              title="Layer-Farbe wählen"
                            />
                            <div className="flex flex-wrap gap-1">
                              {LAYER_COLORS.slice(0, 6).map((hex) => (
                                <button
                                  key={hex}
                                  type="button"
                                  onClick={() =>
                                    handleUpdateLayer(layer.id, { color: hex })
                                  }
                                  className={`w-4 h-4 rounded-full border transition-transform ${
                                    layer.color.toLowerCase() ===
                                    hex.toLowerCase()
                                      ? 'border-slate-900 scale-110'
                                      : 'border-white shadow-xs'
                                  }`}
                                  style={{ backgroundColor: hex }}
                                  title={hex}
                                />
                              ))}
                            </div>
                          </div>
                        </td>
                        <td className="py-2.5 px-3">
                          <span
                            className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[11px] font-semibold border"
                            style={getLayerBadgeStyle(layer.color)}
                          >
                            <span
                              className="w-2 h-2 rounded-full"
                              style={{ backgroundColor: layer.color }}
                            />
                            {layer.shortLabel || layer.label || 'Layer'}
                          </span>
                        </td>
                        <td className="py-2.5 px-3 text-center">
                          <label
                            className="inline-flex items-center gap-1.5 cursor-pointer select-none"
                            title="Schützt Projekte dieses Layers vor versehentlichem Pausieren, Stoppen oder Verschieben (CAB-Override-Begründung erforderlich)"
                          >
                            <input
                              type="checkbox"
                              checked={Boolean(layer.isMandatory)}
                              onChange={(e) =>
                                handleUpdateLayer(layer.id, {
                                  isMandatory: e.target.checked
                                })
                              }
                              className="rounded border-slate-300 text-slate-900 focus:ring-slate-500"
                            />
                            <span
                              className={`text-[10px] font-semibold ${
                                layer.isMandatory
                                  ? 'text-slate-900'
                                  : 'text-slate-400'
                              }`}
                            >
                              {layer.isMandatory ? 'Pflicht' : 'Frei'}
                            </span>
                          </label>
                        </td>
                        <td className="py-2.5 px-3 text-right tabular-nums font-medium text-slate-700">
                          {count}
                        </td>
                        <td className="py-2.5 px-3 text-right">
                          <button
                            type="button"
                            disabled={disableDelete}
                            onClick={() => handleDeleteLayer(layer.id)}
                            className={`p-1.5 rounded-lg ${
                              disableDelete
                                ? 'text-slate-300 cursor-not-allowed'
                                : 'text-slate-400 hover:text-red-600 hover:bg-red-50'
                            }`}
                            title={
                              disableDelete
                                ? 'Mindestens ein Projekt-Layer muss erhalten bleiben'
                                : count > 0
                                ? `Layer entfernen (${count} Projekt(e) werden beim Speichern dem ersten verbleibenden Layer zugeordnet)`
                                : 'Layer entfernen'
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

            {/* Add Custom Layer */}
            <div className="flex flex-wrap items-center gap-2 pt-2">
              <input
                type="text"
                value={newLayerLabel}
                onChange={(e) => setNewLayerLabel(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') handleAddLayer();
                }}
                placeholder="Neuen Projekt-Layer hinzufügen (z.B. Innovation)..."
                className="flex-1 min-w-[220px] px-3 py-2 rounded-lg border border-slate-300 text-xs text-slate-800 focus:outline-none focus:border-blue-500"
              />
              <input
                type="text"
                value={newLayerShortLabel}
                onChange={(e) => setNewLayerShortLabel(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') handleAddLayer();
                }}
                placeholder="Kurzname (optional)"
                className="w-40 px-3 py-2 rounded-lg border border-slate-300 text-xs text-slate-800 focus:outline-none focus:border-blue-500"
              />
              <input
                type="color"
                value={newLayerColor}
                onChange={(e) => setNewLayerColor(e.target.value)}
                className="w-9 h-9 rounded-lg border border-slate-300 cursor-pointer bg-white p-0.5"
                title="Farbe wählen"
              />
              <button
                type="button"
                onClick={handleAddLayer}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold"
              >
                <Plus className="w-3.5 h-3.5" />
                Layer ergänzen
              </button>
            </div>
          </>
        ) : activeTab === 'departments' ? (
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
                      Project (PT/Mon.)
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
                                handleUpdateDepartment(dept.id, {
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
                                handleUpdateDepartment(dept.id, {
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
                              onClick={() => handleDeleteDepartment(dept.id)}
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
                onChange={(e) => setNewDeptColor(e.target.value)}
                className="w-9 h-8 rounded-lg border border-slate-300 cursor-pointer bg-white p-0.5"
                title="Farbe für neue Abteilung"
              />
              <input
                type="text"
                value={newDeptName}
                onChange={(e) => setNewDeptName(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') handleAddDepartment();
                }}
                placeholder="Neue Abteilung hinzufügen (z.B. Security & Risk)..."
                className="flex-1 min-w-[240px] px-3 py-2 rounded-lg border border-slate-300 text-xs text-slate-800 focus:outline-none focus:border-blue-500"
              />
              <button
                type="button"
                onClick={handleAddDepartment}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold"
              >
                <Plus className="w-3.5 h-3.5" />
                Abteilung ergänzen
              </button>
            </div>
          </>
        ) : activeTab === 'vacations' ? (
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
                    onChange={(e) => setVacPersonId(e.target.value)}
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
                    onChange={(e) => setVacRangeStart(e.target.value)}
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
                    onChange={(e) => setVacRangeEnd(e.target.value)}
                    className="px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-xs text-slate-800"
                  />
                </div>
                <button
                  type="button"
                  disabled={
                    draftPeople.length === 0 || vacRangeEntries.length === 0
                  }
                  onClick={() => handleApplyVacRange('add')}
                  className="px-3 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-700 disabled:opacity-40 disabled:cursor-not-allowed text-white font-semibold"
                >
                  Addieren
                </button>
                <button
                  type="button"
                  disabled={
                    draftPeople.length === 0 || vacRangeEntries.length === 0
                  }
                  onClick={() => handleApplyVacRange('set')}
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
                                    handleSetPersonMonthVacation(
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
        ) : activeTab === 'people' ? (
          <>
            <div className="overflow-x-auto border border-slate-200 rounded-xl">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                    <th className="py-2.5 px-3 min-w-[160px]">Name</th>
                    <th className="py-2.5 px-2 min-w-[165px]">
                      Typ / Dienstleister
                    </th>
                    <th className="py-2.5 px-3 min-w-[155px]">Team</th>
                    <th className="py-2.5 px-3 min-w-[180px]">
                      Spezialthemen / Skills
                    </th>
                    <th className="py-2.5 px-2 w-24">Brutto PT</th>
                    <th className="py-2.5 px-2 w-24">Run %</th>
                    <th className="py-2.5 px-2 w-24">Project %</th>
                    <th className="py-2.5 px-3 w-28 text-right">
                      Project / Mon.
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
                        Noch keine Einzelpersonen angelegt. Fügen Sie unten eine Person hinzu (z.B. 20 Brutto-PT für Vollzeit).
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
                          <td className="py-2.5 px-2 align-top">
                            {(() => {
                              const isExt =
                                getPersonResourceType(person) === 'external';
                              return (
                                <div className="space-y-1.5">
                                  <select
                                    value={isExt ? 'external' : 'internal'}
                                    onChange={(e) => {
                                      const nextType = e.target
                                        .value as ResourceType;
                                      updatePerson(person.id, {
                                        resourceType: nextType,
                                        ...(nextType === 'internal'
                                          ? { vendor: '', contractEndDate: null }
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
                                  {isExt && (
                                    <div className="space-y-1">
                                      <input
                                        type="text"
                                        value={person.vendor || ''}
                                        onChange={(e) =>
                                          updatePerson(person.id, {
                                            vendor: e.target.value
                                          })
                                        }
                                        placeholder="Dienstleister (opt.)"
                                        className="w-full px-2 py-1 rounded border border-slate-300 bg-white text-[11px] text-slate-800"
                                      />
                                      <input
                                        type="date"
                                        value={person.contractEndDate || ''}
                                        onChange={(e) =>
                                          updatePerson(person.id, {
                                            contractEndDate:
                                              e.target.value || null
                                          })
                                        }
                                        title="Vertragsende (optional)"
                                        className="w-full px-2 py-1 rounded border border-slate-300 bg-white text-[11px] text-slate-800"
                                      />
                                    </div>
                                  )}
                                </div>
                              );
                            })()}
                          </td>
                          <td className="py-2.5 px-3">
                            <div className="space-y-1">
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
                              <select
                                value={person.departmentId || ''}
                                onChange={(e) =>
                                  updatePerson(person.id, {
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
                              value={effectiveRunPct}
                              onChange={(e) => {
                                const runPct = Math.min(
                                  100,
                                  Math.max(0, Number(e.target.value) || 0)
                                );
                                updatePerson(person.id, {
                                  runPct
                                });
                              }}
                              className="w-18 px-2 py-1.5 rounded-lg border border-slate-300 text-xs font-semibold text-slate-900 tabular-nums"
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
                                updatePerson(person.id, {
                                  runPct: Math.max(0, 100 - nextProjectPct)
                                });
                              }}
                              className="w-18 px-2 py-1.5 rounded-lg border border-blue-300 bg-blue-50/40 text-xs font-semibold text-blue-900 tabular-nums"
                              title="Project-Anteil in % (ergänzt sich mit Run % auf 100 %)"
                            />
                          </td>
                          <td className="py-2.5 px-3 text-right tabular-nums">
                            <div className="flex flex-col items-end gap-1">
                              <span className="inline-flex items-center px-2.5 py-1 rounded-lg bg-blue-50 text-blue-700 font-bold text-xs">
                                {net} PT
                              </span>
                              {(() => {
                                const pVacSum = round1(
                                  months.reduce(
                                    (s, m) =>
                                      s + (person.vacations?.[m.key] ?? 0),
                                    0
                                  )
                                );
                                return (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setVacPersonId(person.id);
                                      setActiveTab('vacations');
                                    }}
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
                                );
                              })()}
                            </div>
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
              <div className="w-28">
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                  Typ
                </label>
                <select
                  value={newPersonType}
                  onChange={(e) =>
                    setNewPersonType(e.target.value as ResourceType)
                  }
                  className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-800"
                >
                  <option value="internal">Intern</option>
                  <option value="external">Extern</option>
                </select>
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
                      onChange={(e) => setNewPersonVendor(e.target.value)}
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
                      onChange={(e) => setNewPersonContractEnd(e.target.value)}
                      className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-xs text-slate-800"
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
                    <th className="py-2.5 px-4 min-w-[210px]">
                      Team / Engpass-Rolle
                    </th>
                    <th className="py-2.5 px-3 min-w-[165px]">Abteilung</th>
                    <th className="py-2.5 px-3 w-32">Brutto (PT/Mon.)</th>
                    <th className="py-2.5 px-3 w-28">Run %</th>
                    <th className="py-2.5 px-3 w-28">Project %</th>
                    <th className="py-2.5 px-4 w-36 text-right">
                      Project (PT/Mon.)
                    </th>
                    <th className="py-2.5 px-3 w-12"></th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {draftTeams.map((team) => {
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
                      <tr
                        key={team.keyId}
                        className="hover:bg-slate-50/60"
                      >
                        <td className="py-3 px-4">
                          <input
                            type="text"
                            value={team.teamName}
                            onChange={(e) =>
                              handleRenameTeam(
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
                              title={`Project: ${projectPct} %`}
                            />
                            <div
                              className="bg-slate-400"
                              style={{ width: `${totalDedPct}%` }}
                              title={`Run: ${totalDedPct} %`}
                            />
                          </div>
                        </td>
                        <td className="py-3 px-3">
                          <select
                            value={team.departmentId || ''}
                            onChange={(e) =>
                              updateTeam(team.keyId, {
                                departmentId: e.target.value || null
                              })
                            }
                            className="w-full px-2 py-1.5 rounded-lg border border-slate-300 bg-white text-xs text-slate-800"
                          >
                            <option value="">— Ohne Abteilung —</option>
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
                              updateTeam(team.keyId, {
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
                                (je Pers.)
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
                                updateTeam(team.keyId, {
                                  runPct
                                });
                              }}
                              className="w-20 px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs font-semibold text-slate-900 tabular-nums"
                              title="Run-Anteil in % (ergänzt sich mit Project % auf 100 %)"
                            />
                          )}
                        </td>
                        <td className="py-3 px-3">
                          {hasMembers ? (
                            <span className="text-xs font-semibold text-blue-700 tabular-nums">
                              {projectPct}%{' '}
                              <span className="text-[10px] font-normal text-slate-400">
                                (je Pers.)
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
                                updateTeam(team.keyId, {
                                  runPct: Math.max(0, 100 - nextProjectPct)
                                });
                              }}
                              className="w-20 px-2.5 py-1.5 rounded-lg border border-blue-300 bg-blue-50/40 text-xs font-semibold text-blue-900 tabular-nums"
                              title="Project-Anteil in % (ergänzt sich mit Run % auf 100 %)"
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
                            onClick={() => handleDeleteTeam(team.keyId)}
                            className={`p-1.5 rounded-lg ${
                              isLocked
                                ? 'text-slate-300 cursor-not-allowed'
                                : 'text-slate-400 hover:text-red-600 hover:bg-red-50'
                            }`}
                            title={deleteTitle}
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
                className="flex-1 min-w-[220px] px-3 py-2 rounded-lg border border-slate-300 text-xs text-slate-800 focus:outline-none focus:border-blue-500"
              />
              <select
                value={newTeamDepartmentId}
                onChange={(e) => setNewTeamDepartmentId(e.target.value)}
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
      <div className="px-6 py-4 border-t border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-2.5">
        <span className="text-xs text-slate-500">
          {isDirty
            ? 'Änderungen wirken sich nach dem Speichern auf alle Kapazitätscharts und Engpass-Analysen aus.'
            : 'Alle Kapazitäten sind auf dem aktuellen Stand.'}
        </span>
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            disabled={!isDirty}
            onClick={resetDraftFromProps}
            className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-lg border text-xs font-semibold transition-colors ${
              isDirty
                ? 'border-slate-200 bg-white hover:bg-slate-100 text-slate-700'
                : 'border-slate-200 bg-slate-100 text-slate-400 cursor-not-allowed'
            }`}
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Änderungen verwerfen
          </button>
          <button
            type="button"
            onClick={handleSaveAll}
            className="inline-flex items-center gap-1.5 px-5 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold shadow-sm transition-colors"
          >
            <Check className="w-3.5 h-3.5" />
            Änderungen speichern
          </button>
        </div>
      </div>
    </section>
  );
};
