import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  Building2,
  Check,
  Layers,
  Palmtree,
  RotateCcw,
  Sliders,
  Users,
  UsersRound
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
  getPersonResourceType
} from '../types/portfolio';
import {
  getNetCapacity,
  getPersonNetCapacity,
  normalizeCapacityOverridesMap,
  normalizeHolidaysList,
  normalizeVacationsMap,
  round1
} from '../utils/capacityEngine';
import { distributeVacationRangeByMonth } from '../utils/dateUtils';
import { formatNumberDE, formatPt } from '../utils/formatters';
import { DepartmentsTab } from './capacity-config/DepartmentsTab';
import { LayersTab } from './capacity-config/LayersTab';
import { PeopleTab } from './capacity-config/PeopleTab';
import { TeamsTab } from './capacity-config/TeamsTab';
import { VacationsTab } from './capacity-config/VacationsTab';
import {
  ConfigTab,
  DEPT_COLORS,
  PersonAssignedProjectInfo,
  TeamDraftItem,
  makeUniquePersonId
} from './capacity-config/types';

export type { ConfigTab };

interface CapacityConfigViewProps {
  layers: LayerConfig[];
  departments: Department[];
  teams: TeamCapacity[];
  people: PersonCapacity[];
  months: MonthBucket[];
  holidays?: string[];
  onChangeHolidays?: (holidays: string[]) => void;
  projectCountByTeam: Record<string, number>;
  projectCountByLayer: Record<string, number>;
  assignedPersonIds: string[];
  assignedProjectsByPersonId?: Record<string, PersonAssignedProjectInfo[]>;
  initialTab?: ConfigTab;
  onDirtyChange?: (dirty: boolean) => void;
  onBackToProjects: () => void;
  onSave: (
    updatedDepartments: Department[],
    updatedTeams: TeamCapacity[],
    updatedPeople: PersonCapacity[],
    teamRenames: Record<string, string>,
    updatedLayers: LayerConfig[]
  ) => void;
}

export const CapacityConfigView: React.FC<CapacityConfigViewProps> = ({
  layers,
  departments,
  teams,
  people,
  months,
  holidays = [],
  onChangeHolidays,
  projectCountByTeam,
  projectCountByLayer,
  assignedPersonIds,
  assignedProjectsByPersonId = {},
  initialTab = 'people',
  onDirtyChange,
  onBackToProjects,
  onSave
}) => {
  const [activeTab, setActiveTab] = useState<ConfigTab>(initialTab);
  const [draftLayers, setDraftLayers] = useState<LayerConfig[]>([]);
  const [draftDepartments, setDraftDepartments] = useState<Department[]>([]);
  const [draftTeams, setDraftTeams] = useState<TeamDraftItem[]>([]);
  const [draftPeople, setDraftPeople] = useState<PersonCapacity[]>([]);
  const [draftHolidays, setDraftHolidays] = useState<string[]>(() =>
    normalizeHolidaysList(holidays)
  );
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
  const [newPersonStartDate, setNewPersonStartDate] = useState('');
  const [newPersonVendor, setNewPersonVendor] = useState('');
  const [newPersonContractEnd, setNewPersonContractEnd] = useState('');
  const [newPersonDayRate, setNewPersonDayRate] = useState('');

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
      vacations: normalizeVacationsMap(p.vacations),
      capacityOverrides: normalizeCapacityOverridesMap(p.capacityOverrides)
    }));
    setDraftLayers(copiedLayers);
    setDraftDepartments(copiedDepts);
    setDraftTeams(copiedTeams);
    setDraftPeople(copiedPeople);
    setDraftHolidays(normalizeHolidaysList(holidays));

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
    setNewPersonStartDate('');
    setNewPersonVendor('');
    setNewPersonContractEnd('');
    setNewPersonDayRate('');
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
  }, [layers, departments, teams, people, holidays]);

  useEffect(() => {
    onDirtyChange?.(isDirty);
  }, [isDirty, onDirtyChange]);

  useEffect(() => {
    return () => {
      onDirtyChange?.(false);
    };
  }, [onDirtyChange]);

  useEffect(() => {
    if (!isDirty) return;
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [isDirty]);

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
    const remainingDepts = draftDepartments.filter((d) => d.id !== id);
    setDraftDepartments(remainingDepts);
    if (newTeamDepartmentId === id) {
      setNewTeamDepartmentId(remainingDepts[0]?.id || '');
    }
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
    const target = draftTeams.find((t) => t.keyId === keyId);
    const remaining = draftTeams.filter((t) => t.keyId !== keyId);
    setDraftTeams(remaining);
    if (target && newPersonTeam === target.teamName) {
      setNewPersonTeam(remaining[0]?.teamName || '');
    }
  };

  const updatePerson = (id: string, patch: Partial<PersonCapacity>) => {
    setValidationError(null);
    setIsDirty(true);
    setDraftPeople((prev) =>
      prev.map((item) => (item.id === id ? { ...item, ...patch } : item))
    );
  };

  const handleSkillsChange = (id: string, text: string) => {
    setValidationError(null);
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
    const parsedRate = newPersonDayRate.trim() ? Number(newPersonDayRate) : NaN;
    const newPerson: PersonCapacity = {
      id,
      name: trimmedName,
      teamName,
      skills,
      grossCapacityPerMonth: Math.max(0, newPersonGross),
      runPct: isExternal ? 10 : 40,
      resourceType: newPersonType,
      startDate: newPersonStartDate.trim() || null,
      vendor: isExternal ? newPersonVendor.trim() : '',
      contractEndDate: isExternal && newPersonContractEnd ? newPersonContractEnd : null,
      dayRate:
        isExternal && isFinite(parsedRate) && parsedRate >= 0
          ? Math.round(parsedRate)
          : undefined,
      vacations: {}
    };

    setValidationError(null);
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
    setNewPersonStartDate('');
    setNewPersonVendor('');
    setNewPersonContractEnd('');
    setNewPersonDayRate('');
  };

  const handleDeletePerson = (id: string) => {
    setValidationError(null);
    setIsDirty(true);
    const remaining = draftPeople.filter((p) => p.id !== id);
    setDraftPeople(remaining);
    if (vacPersonId === id) {
      setVacPersonId(remaining[0]?.id || '');
    }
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
      startDate: p.startDate ? p.startDate.trim() || null : null,
      dayRate:
        typeof p.dayRate === 'number' && isFinite(p.dayRate) && p.dayRate >= 0
          ? Math.round(p.dayRate)
          : undefined,
      vacations: normalizeVacationsMap(p.vacations),
      capacityOverrides: normalizeCapacityOverridesMap(p.capacityOverrides)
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

    const seenPersonNames = new Set<string>();
    for (const p of draftPeople) {
      const trimmed = p.name.trim();
      if (!trimmed) {
        setValidationError('Personennamen dürfen nicht leer sein.');
        setActiveTab('people');
        return;
      }
      const low = trimmed.toLowerCase();
      if (seenPersonNames.has(low)) {
        setValidationError(`Doppelter Personenname: „${trimmed}“`);
        setActiveTab('people');
        return;
      }
      seenPersonNames.add(low);
    }

    const { syncedLayers, syncedDepts, syncedTeams, syncedPeople } =
      buildSyncedDraft();
    setValidationError(null);
    setIsDirty(false);
    if (onChangeHolidays) {
      onChangeHolidays(normalizeHolidaysList(draftHolidays));
    }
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
    return distributeVacationRangeByMonth(vacRangeStart, vacRangeEnd, draftHolidays);
  }, [vacRangeStart, vacRangeEnd, draftHolidays]);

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
    setValidationError(null);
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
    setValidationError(null);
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
    <section className="bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden">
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
                Gesamt: {formatPt(draftCapacitySplit.total)} Projekt/Mon.
                {draftCapacitySplit.externalCount > 0 && (
                  <span className="ml-1.5 font-normal text-blue-800/80">
                    ({formatNumberDE(draftCapacitySplit.internalPt)} Intern ·{' '}
                    {formatNumberDE(draftCapacitySplit.externalPt)} Extern)
                  </span>
                )}
              </span>
              {isDirty && (
                <>
                  <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-amber-50 text-amber-800 border border-amber-200 text-xs font-semibold">
                    Ungespeicherte Änderungen
                  </span>
                  <button
                    type="button"
                    onClick={handleSaveAll}
                    className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold shadow-sm transition-colors"
                  >
                    <Check className="w-3 h-3" />
                    Speichern
                  </button>
                </>
              )}
            </div>
            <p className="text-xs text-slate-500 mt-0.5">
              Abteilungen, Teams, Personen, Urlaube &amp; Projekt-Layer · Projekt-Kapazität = Brutto-PT × Projekt %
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
              <UsersRound className="w-3.5 h-3.5" />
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
            onClick={() => {
              if (
                isDirty &&
                !window.confirm(
                  'Es liegen ungespeicherte Änderungen vor. Wirklich ohne Speichern zurück zu Projekten wechseln?'
                )
              ) {
                return;
              }
              onBackToProjects();
            }}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5 text-slate-500" />
            Zurück zu Projekten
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
          <LayersTab
            draftLayers={draftLayers}
            projectCountByLayer={projectCountByLayer}
            newLayerLabel={newLayerLabel}
            newLayerShortLabel={newLayerShortLabel}
            newLayerColor={newLayerColor}
            onChangeNewLayerLabel={setNewLayerLabel}
            onChangeNewLayerShortLabel={setNewLayerShortLabel}
            onChangeNewLayerColor={setNewLayerColor}
            onMoveLayer={handleMoveLayer}
            onUpdateLayer={handleUpdateLayer}
            onDeleteLayer={handleDeleteLayer}
            onAddLayer={handleAddLayer}
            onRestoreDefaultLayers={handleRestoreDefaultLayers}
          />
        ) : activeTab === 'departments' ? (
          <DepartmentsTab
            draftDepartments={draftDepartments}
            draftTeams={draftTeams}
            draftPeople={draftPeople}
            newDeptName={newDeptName}
            newDeptColor={newDeptColor}
            onChangeNewDeptName={setNewDeptName}
            onChangeNewDeptColor={setNewDeptColor}
            onUpdateDepartment={handleUpdateDepartment}
            onDeleteDepartment={handleDeleteDepartment}
            onAddDepartment={handleAddDepartment}
          />
        ) : activeTab === 'vacations' ? (
          <VacationsTab
            draftPeople={draftPeople}
            months={months}
            holidays={draftHolidays}
            onChangeHolidays={
              onChangeHolidays
                ? (nextHolidays) => {
                    setValidationError(null);
                    setIsDirty(true);
                    setDraftHolidays(normalizeHolidaysList(nextHolidays));
                  }
                : undefined
            }
            vacPersonId={vacPersonId}
            vacRangeStart={vacRangeStart}
            vacRangeEnd={vacRangeEnd}
            vacRangeEntries={vacRangeEntries}
            vacRangeTotalPt={vacRangeTotalPt}
            monthLabelByKey={monthLabelByKey}
            totalDraftVacationPt={totalDraftVacationPt}
            onChangeVacPersonId={setVacPersonId}
            onChangeVacRangeStart={setVacRangeStart}
            onChangeVacRangeEnd={setVacRangeEnd}
            onApplyVacRange={handleApplyVacRange}
            onSetPersonMonthVacation={handleSetPersonMonthVacation}
          />
        ) : activeTab === 'people' ? (
          <PeopleTab
            draftPeople={draftPeople}
            draftDepartments={draftDepartments}
            draftTeams={draftTeams}
            availableTeamNames={availableTeamNames}
            months={months}
            skillsTextMap={skillsTextMap}
            assignedPersonSet={assignedPersonSet}
            assignedProjectsByPersonId={assignedProjectsByPersonId}
            newPersonName={newPersonName}
            newPersonType={newPersonType}
            newPersonStartDate={newPersonStartDate}
            newPersonVendor={newPersonVendor}
            newPersonContractEnd={newPersonContractEnd}
            newPersonDayRate={newPersonDayRate}
            newPersonTeam={newPersonTeam}
            newPersonSkills={newPersonSkills}
            newPersonGross={newPersonGross}
            onChangeNewPersonName={setNewPersonName}
            onChangeNewPersonType={setNewPersonType}
            onChangeNewPersonStartDate={setNewPersonStartDate}
            onChangeNewPersonVendor={setNewPersonVendor}
            onChangeNewPersonContractEnd={setNewPersonContractEnd}
            onChangeNewPersonDayRate={setNewPersonDayRate}
            onChangeNewPersonTeam={setNewPersonTeam}
            onChangeNewPersonSkills={setNewPersonSkills}
            onChangeNewPersonGross={setNewPersonGross}
            onUpdatePerson={updatePerson}
            onSkillsChange={handleSkillsChange}
            onDeletePerson={handleDeletePerson}
            onAddPerson={handleAddPerson}
            onOpenPersonVacations={(personId) => {
              setVacPersonId(personId);
              setActiveTab('vacations');
            }}
          />
        ) : (
          <TeamsTab
            draftTeams={draftTeams}
            draftDepartments={draftDepartments}
            draftPeople={draftPeople}
            projectCountByTeam={projectCountByTeam}
            newTeamName={newTeamName}
            newTeamDepartmentId={newTeamDepartmentId}
            onChangeNewTeamName={setNewTeamName}
            onChangeNewTeamDepartmentId={setNewTeamDepartmentId}
            onUpdateTeam={updateTeam}
            onRenameTeam={handleRenameTeam}
            onDeleteTeam={handleDeleteTeam}
            onAddTeam={handleAddTeam}
          />
        )}
      </div>

      {/* Footer (sticky when dirty so Save/Discard remain reachable in long tables) */}
      <div
        className={`px-6 py-3.5 border-t flex flex-wrap items-center justify-between gap-2.5 transition-colors ${
          isDirty
            ? 'sticky bottom-0 z-20 bg-amber-50/95 backdrop-blur-sm border-amber-200 shadow-[0_-4px_12px_rgba(15,23,42,0.06)]'
            : 'bg-slate-50 border-slate-200'
        }`}
      >
        <span
          className={`text-xs ${
            isDirty ? 'text-amber-900 font-medium' : 'text-slate-500'
          }`}
        >
          {isDirty
            ? 'Ungespeicherte Änderungen — wirken nach dem Speichern auf alle Charts und Analysen.'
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
            disabled={!isDirty}
            onClick={handleSaveAll}
            className="inline-flex items-center gap-1.5 px-5 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 disabled:bg-slate-300 disabled:cursor-not-allowed text-white text-xs font-semibold shadow-sm transition-colors"
          >
            <Check className="w-3.5 h-3.5" />
            Änderungen speichern
          </button>
        </div>
      </div>
    </section>
  );
};
