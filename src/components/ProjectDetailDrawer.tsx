import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  ArrowDownToLine,
  Calendar,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Flag,
  GitBranch,
  Info,
  Layers,
  Lock,
  MessageSquare,
  Plus,
  RotateCcw,
  Search,
  Shield,
  SlidersHorizontal,
  UserCheck,
  UserPlus,
  Users,
  X
} from 'lucide-react';
import {
  DependencyConflict,
  EffortProfile,
  GovernanceWarning,
  LayerConfig,
  PersonCapacity,
  PersonLoadSummary,
  PortfolioLayer,
  Project,
  ProjectAssignment,
  ProjectStatus,
  ResourceType,
  TeamCapacity,
  getLayerBadgeStyle,
  getPersonResourceType,
  resolveLayerConfig
} from '../types/portfolio';
import {
  computeAssignmentMonthlyShares,
  getPersonNetCapacity,
  isProjectModified,
  normalizeMonthlyEffortMap,
  round1
} from '../utils/capacityEngine';
import {
  diffDaysInclusive,
  formatDateDE,
  getMonthsBetweenIso
} from '../utils/dateUtils';
import { formatPeakPct, formatPt } from '../utils/formatters';

interface DraftAssignmentDetail {
  effortProfile: '' | EffortProfile;
  startDate: string;
  endDate: string;
  useManualMonths: boolean;
  monthlyEffort: Record<string, number>;
}

const EMPTY_DETAIL: DraftAssignmentDetail = {
  effortProfile: '',
  startDate: '',
  endDate: '',
  useManualMonths: false,
  monthlyEffort: {}
};

function formatProfileShort(profile: EffortProfile): string {
  if (profile === 'frontloaded') return 'Frontloaded';
  if (profile === 'backloaded') return 'Backloaded';
  if (profile === 'bell') return 'Glocke';
  return 'Linear';
}

export type ProjectDrawerTab = 'resources' | 'governance' | 'schedule';

export interface ProjectDrawerSavePayload {
  assignments: ProjectAssignment[];
  updatedEffortDays?: number;
  updatedTeams: string[];
  updatedProjectLeadId: string | null;
  layer: PortfolioLayer;
  isMandatoryOverride: boolean | null;
  hardDeadline: string | null;
  deadlineLabel: string;
  exclusiveGroup: string | null;
  cabDecisionReason: string;
  effortProfile: EffortProfile;
  requiredSkills: string[];
}

interface ProjectDetailDrawerProps {
  isOpen: boolean;
  project: Project | null;
  initialTab: ProjectDrawerTab;
  layers: LayerConfig[];
  people: PersonCapacity[];
  teams: TeamCapacity[];
  personSummaries: PersonLoadSummary[];
  existingExclusiveGroups?: string[];
  conflicts: DependencyConflict[];
  governanceWarnings: GovernanceWarning[];
  readOnly?: boolean;
  onClose: () => void;
  onSave: (projectId: string, payload: ProjectDrawerSavePayload) => void;
  onQuickAddPerson: (person: PersonCapacity) => void;
  onChangeStatus: (projectId: string, status: ProjectStatus) => void;
  onShiftMonths: (projectId: string, delta: number) => void;
  onUpdateDates: (projectId: string, startIso: string, endIso: string) => void;
  onMoveToBacklog: (projectId: string) => void;
  onRevertProject: (projectId: string) => void;
  onResolveDependencyConflicts?: (projectId: string) => void;
  onPauseExclusivePeers?: (project: Project) => void;
}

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

export const ProjectDetailDrawer: React.FC<ProjectDetailDrawerProps> = ({
  isOpen,
  project,
  initialTab,
  layers,
  people,
  teams,
  personSummaries,
  existingExclusiveGroups = [],
  conflicts,
  governanceWarnings,
  readOnly = false,
  onClose,
  onSave,
  onQuickAddPerson,
  onChangeStatus,
  onShiftMonths,
  onUpdateDates,
  onMoveToBacklog,
  onRevertProject,
  onResolveDependencyConflicts,
  onPauseExclusivePeers
}) => {
  const [activeTab, setActiveTab] = useState<ProjectDrawerTab>(initialTab);

  // Resources draft state
  const [draftMap, setDraftMap] = useState<Record<string, number>>({});
  const [draftDetails, setDraftDetails] = useState<
    Record<string, DraftAssignmentDetail>
  >({});
  const [expandedFineIds, setExpandedFineIds] = useState<Set<string>>(
    new Set()
  );
  const [draftTeams, setDraftTeams] = useState<string[]>([]);
  const [draftProjectLeadId, setDraftProjectLeadId] = useState<string | null>(
    null
  );
  const [searchQuery, setSearchQuery] = useState('');
  const [draftEffortDays, setDraftEffortDays] = useState<number>(0);

  // Quick-add person state
  const [showAddForm, setShowAddForm] = useState(false);
  const [newName, setNewName] = useState('');
  const [newTeam, setNewTeam] = useState('');
  const [newSkills, setNewSkills] = useState('');
  const [newGross, setNewGross] = useState(20);
  const [newType, setNewType] = useState<ResourceType>('internal');
  const [newVendor, setNewVendor] = useState('');
  const [newContractEnd, setNewContractEnd] = useState('');

  // Governance / CAB draft state
  const [draftLayer, setDraftLayer] = useState<PortfolioLayer>('');
  const [draftMandatoryOverride, setDraftMandatoryOverride] = useState<
    'inherit' | 'mandatory' | 'free'
  >('inherit');
  const [draftHardDeadline, setDraftHardDeadline] = useState('');
  const [draftDeadlineLabel, setDraftDeadlineLabel] = useState('');
  const [draftExclusiveGroup, setDraftExclusiveGroup] = useState('');
  const [draftCabReason, setDraftCabReason] = useState('');

  // Schedule tab live-action state
  const [schedStart, setSchedStart] = useState('');
  const [schedEnd, setSchedEnd] = useState('');
  const [draftEffortProfile, setDraftEffortProfile] =
    useState<EffortProfile>('linear');
  const [draftRequiredSkills, setDraftRequiredSkills] = useState<string[]>([]);
  const [skillInput, setSkillInput] = useState('');

  // Track revert/reset changes so local drafts never stay stale after reverting
  const [draftResetTick, setDraftResetTick] = useState(0);
  const [confirmDiscardOpen, setConfirmDiscardOpen] = useState(false);
  const [initialResourcesSig, setInitialResourcesSig] = useState('');
  const [initialGovernanceSig, setInitialGovernanceSig] = useState('');
  const [initialScheduleSig, setInitialScheduleSig] = useState('');

  const buildResourcesSig = (params: {
    map: Record<string, number>;
    details: Record<string, DraftAssignmentDetail>;
    teamsList: string[];
    leadId: string | null;
    requiredSkills: string[];
    effortDays: number;
  }) => {
    const mapEntries = Object.keys(params.map)
      .sort()
      .map((k) => [k, round1(params.map[k])]);
    const detailEntries = Object.keys(params.details)
      .sort()
      .map((k) => {
        const d = params.details[k];
        const mEntries = Object.keys(d.monthlyEffort || {})
          .sort()
          .map((mk) => [mk, round1(d.monthlyEffort[mk])]);
        return [
          k,
          d.effortProfile || '',
          d.startDate || '',
          d.endDate || '',
          d.useManualMonths ? 1 : 0,
          mEntries
        ];
      });
    return JSON.stringify({
      mapEntries,
      detailEntries,
      teams: [...params.teamsList].sort(),
      leadId: params.leadId ?? null,
      skills: [...params.requiredSkills].map((s) => s.trim()).filter(Boolean),
      effortDays: round1(params.effortDays)
    });
  };

  const buildGovernanceSig = (params: {
    layer: PortfolioLayer;
    mandatoryOverride: 'inherit' | 'mandatory' | 'free';
    hardDeadline: string;
    deadlineLabel: string;
    exclusiveGroup: string;
    cabReason: string;
  }) =>
    JSON.stringify({
      layer: params.layer,
      mandatoryOverride: params.mandatoryOverride,
      hardDeadline: params.hardDeadline.trim(),
      deadlineLabel: params.deadlineLabel.trim(),
      exclusiveGroup: params.exclusiveGroup.trim(),
      cabReason: params.cabReason.trim()
    });

  const buildScheduleSig = (params: {
    start: string;
    end: string;
    profile: EffortProfile;
  }) =>
    JSON.stringify({
      start: params.start,
      end: params.end,
      profile: params.profile
    });

  // Reset full draft when opening a project or switching Read-Only/Original vs Simulated
  useEffect(() => {
    if (isOpen && project) {
      setActiveTab(initialTab);
      setConfirmDiscardOpen(false);

      const srcAssignments = readOnly
        ? project.originalAssignments || []
        : project.assignments || [];
      const srcTeams = readOnly
        ? project.originalTeams && project.originalTeams.length > 0
          ? project.originalTeams
          : project.teams
        : project.teams;
      const srcLeadId = readOnly
        ? project.originalProjectLeadId ?? null
        : project.projectLeadId ?? null;
      const srcLayer = readOnly ? project.originalLayer : project.layer;
      const srcStart = readOnly
        ? project.originalStartDate || ''
        : project.startDate || '';
      const srcEnd = readOnly
        ? project.originalEndDate || ''
        : project.endDate || '';

      const next: Record<string, number> = {};
      const nextDetails: Record<string, DraftAssignmentDetail> = {};
      srcAssignments.forEach((a) => {
        const monthly = normalizeMonthlyEffortMap(a.monthlyEffort);
        const hasManual = Object.keys(monthly).length > 0;
        const manualSum = hasManual
          ? round1(Object.values(monthly).reduce((s, v) => s + v, 0))
          : 0;
        const eff = hasManual ? manualSum : a.effortDays;
        if (eff > 0) {
          next[a.personId] = round1((next[a.personId] || 0) + eff);
          nextDetails[a.personId] = {
            effortProfile: a.effortProfile ?? '',
            startDate: a.startDate ?? '',
            endDate: a.endDate ?? '',
            useManualMonths: hasManual,
            monthlyEffort: monthly
          };
        }
      });
      const initTeams = srcTeams.length > 0 ? [...srcTeams] : ['Allgemein'];
      const initMandatory: 'inherit' | 'mandatory' | 'free' =
        project.isMandatoryOverride === true
          ? 'mandatory'
          : project.isMandatoryOverride === false
          ? 'free'
          : 'inherit';
      const initDeadline = project.hardDeadline || '';
      const initDeadlineLabel = project.deadlineLabel || '';
      const initExclusiveGroup = project.exclusiveGroup || '';
      const initCabReason = readOnly ? '' : project.cabDecisionReason || '';
      const initProfile: EffortProfile = readOnly
        ? 'linear'
        : project.effortProfile ?? 'linear';
      const initSkills = [...(project.requiredSkills ?? [])];

      const initEffort = readOnly
        ? project.originalEffortDays ?? project.effortDays
        : project.effortDays;
      setDraftMap(next);
      setDraftDetails(nextDetails);
      setExpandedFineIds(new Set());
      setDraftTeams(initTeams);
      setDraftProjectLeadId(srcLeadId);
      setSearchQuery('');
      setDraftEffortDays(initEffort);
      setShowAddForm(false);
      setNewName('');
      setNewTeam(srcTeams[0] || teams[0]?.teamName || 'Allgemein');
      setNewSkills('');
      setNewGross(20);
      setNewType('internal');
      setNewVendor('');
      setNewContractEnd('');

      setDraftLayer(srcLayer);
      setDraftMandatoryOverride(initMandatory);
      setDraftHardDeadline(initDeadline);
      setDraftDeadlineLabel(initDeadlineLabel);
      setDraftExclusiveGroup(initExclusiveGroup);
      setDraftCabReason(initCabReason);
      setDraftEffortProfile(initProfile);
      setDraftRequiredSkills(initSkills);
      setSkillInput('');

      setSchedStart(srcStart);
      setSchedEnd(srcEnd);

      setInitialResourcesSig(
        buildResourcesSig({
          map: next,
          details: nextDetails,
          teamsList: initTeams,
          leadId: srcLeadId,
          requiredSkills: initSkills,
          effortDays: initEffort
        })
      );
      setInitialGovernanceSig(
        buildGovernanceSig({
          layer: srcLayer,
          mandatoryOverride: initMandatory,
          hardDeadline: initDeadline,
          deadlineLabel: initDeadlineLabel,
          exclusiveGroup: initExclusiveGroup,
          cabReason: initCabReason
        })
      );
      setInitialScheduleSig(
        buildScheduleSig({
          start: srcStart,
          end: srcEnd,
          profile: initProfile
        })
      );
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, project?.id, initialTab, readOnly, draftResetTick]);

  // Keep schedule inputs in sync when live actions update dates (e.g. -1M / +1M / revert)
  useEffect(() => {
    if (isOpen && project) {
      const nextStart =
        (readOnly ? project.originalStartDate : project.startDate) || '';
      const nextEnd =
        (readOnly ? project.originalEndDate : project.endDate) || '';
      setSchedStart(nextStart);
      setSchedEnd(nextEnd);
      setInitialScheduleSig((prev) => {
        try {
          const parsed = JSON.parse(prev || '{}') as { profile?: EffortProfile };
          return buildScheduleSig({
            start: nextStart,
            end: nextEnd,
            profile: parsed.profile ?? (readOnly ? 'linear' : project.effortProfile ?? 'linear')
          });
        } catch {
          return buildScheduleSig({
            start: nextStart,
            end: nextEnd,
            profile: readOnly ? 'linear' : project.effortProfile ?? 'linear'
          });
        }
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    isOpen,
    readOnly,
    project?.startDate,
    project?.endDate,
    project?.originalStartDate,
    project?.originalEndDate
  ]);

  const resourcesDirty = useMemo(
    () =>
      !readOnly &&
      initialResourcesSig !== '' &&
      buildResourcesSig({
        map: draftMap,
        details: draftDetails,
        teamsList: draftTeams,
        leadId: draftProjectLeadId,
        requiredSkills: draftRequiredSkills,
        effortDays: draftEffortDays
      }) !== initialResourcesSig,
    [
      readOnly,
      initialResourcesSig,
      draftMap,
      draftDetails,
      draftTeams,
      draftProjectLeadId,
      draftRequiredSkills,
      draftEffortDays
    ]
  );

  const governanceDirty = useMemo(
    () =>
      !readOnly &&
      initialGovernanceSig !== '' &&
      buildGovernanceSig({
        layer: draftLayer,
        mandatoryOverride: draftMandatoryOverride,
        hardDeadline: draftHardDeadline,
        deadlineLabel: draftDeadlineLabel,
        exclusiveGroup: draftExclusiveGroup,
        cabReason: draftCabReason
      }) !== initialGovernanceSig,
    [
      readOnly,
      initialGovernanceSig,
      draftLayer,
      draftMandatoryOverride,
      draftHardDeadline,
      draftDeadlineLabel,
      draftExclusiveGroup,
      draftCabReason
    ]
  );

  const scheduleDirty = useMemo(
    () =>
      !readOnly &&
      initialScheduleSig !== '' &&
      buildScheduleSig({
        start: schedStart,
        end: schedEnd,
        profile: draftEffortProfile
      }) !== initialScheduleSig,
    [readOnly, initialScheduleSig, schedStart, schedEnd, draftEffortProfile]
  );

  const isDraftDirty = resourcesDirty || governanceDirty || scheduleDirty;

  const isDraftDirtyRef = useRef(false);
  isDraftDirtyRef.current = isDraftDirty;
  const confirmDiscardRef = useRef(false);
  confirmDiscardRef.current = confirmDiscardOpen;

  const requestClose = () => {
    if (!readOnly && isDraftDirtyRef.current) {
      setConfirmDiscardOpen(true);
      return;
    }
    setConfirmDiscardOpen(false);
    onClose();
  };

  // Close on Escape (respecting dirty guard)
  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        if (confirmDiscardRef.current) {
          setConfirmDiscardOpen(false);
        } else {
          requestClose();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, readOnly, onClose]);

  const summaryByPersonId = useMemo(() => {
    const map = new Map<string, PersonLoadSummary>();
    personSummaries.forEach((s) => map.set(s.person.id, s));
    return map;
  }, [personSummaries]);

  const projectMonths = useMemo(
    () =>
      project?.startDate && project?.endDate
        ? getMonthsBetweenIso(project.startDate, project.endDate)
        : [],
    [project?.startDate, project?.endDate]
  );

  const selectedIds = useMemo(
    () => Object.keys(draftMap).filter((id) => draftMap[id] >= 0),
    [draftMap]
  );

  const assignedTotal = useMemo(
    () =>
      round1(
        Object.values(draftMap).reduce((sum, v) => sum + (v > 0 ? v : 0), 0)
      ),
    [draftMap]
  );

  const allKnownSkills = useMemo(() => {
    const set = new Set<string>();
    people.forEach((p) =>
      p.skills.forEach((s) => {
        const t = s.trim();
        if (t) set.add(t);
      })
    );
    draftRequiredSkills.forEach((s) => {
      const t = s.trim();
      if (t) set.add(t);
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'de'));
  }, [people, draftRequiredSkills]);

  const requiredSkillKeys = useMemo(
    () =>
      new Set(
        draftRequiredSkills.map((s) => s.trim().toLowerCase()).filter(Boolean)
      ),
    [draftRequiredSkills]
  );

  const filteredPeople = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const projectTeams = new Set(draftTeams);

    return people
      .filter((person) => {
        if (!q) return true;
        const hay = `${person.name} ${person.teamName} ${person.skills.join(
          ' '
        )} ${person.vendor || ''} ${
          getPersonResourceType(person) === 'external' ? 'extern external' : 'intern internal'
        }`.toLowerCase();
        return hay.includes(q);
      })
      .sort((a, b) => {
        const aSel = a.id in draftMap ? 1 : 0;
        const bSel = b.id in draftMap ? 1 : 0;
        if (aSel !== bSel) return bSel - aSel;
        if (requiredSkillKeys.size > 0) {
          const aSkill = a.skills.filter((s) =>
            requiredSkillKeys.has(s.trim().toLowerCase())
          ).length;
          const bSkill = b.skills.filter((s) =>
            requiredSkillKeys.has(s.trim().toLowerCase())
          ).length;
          if (aSkill !== bSkill) return bSkill - aSkill;
        }
        const aMatch = projectTeams.has(a.teamName) ? 1 : 0;
        const bMatch = projectTeams.has(b.teamName) ? 1 : 0;
        if (aMatch !== bMatch) return bMatch - aMatch;
        return a.name.localeCompare(b.name, 'de');
      });
  }, [people, searchQuery, draftMap, draftTeams, requiredSkillKeys]);

  const peopleGroupedByTeam = useMemo(() => {
    const map = new Map<string, PersonCapacity[]>();
    people.forEach((person) => {
      const t = person.teamName || 'Allgemein';
      const arr = map.get(t) || [];
      arr.push(person);
      map.set(t, arr);
    });
    return Array.from(map.entries())
      .sort(([a], [b]) => a.localeCompare(b, 'de'))
      .map(([teamName, members]) => ({
        teamName,
        members: [...members].sort((a, b) => a.name.localeCompare(b.name, 'de'))
      }));
  }, [people]);

  if (!isOpen || !project) return null;

  const displayLayerId = readOnly ? project.originalLayer : project.layer;
  const displayEffortDays = readOnly
    ? project.originalEffortDays ?? project.effortDays
    : draftEffortDays;
  const displayStatus = readOnly ? project.originalStatus : project.status;
  const displayStartDate = readOnly ? project.originalStartDate : project.startDate;
  const displayEndDate = readOnly ? project.originalEndDate : project.endDate;

  const activeLayerCfg = resolveLayerConfig(draftLayer || displayLayerId, layers);
  const origLayerCfg = resolveLayerConfig(project.originalLayer, layers);
  const layerDiffers = (draftLayer || displayLayerId) !== project.originalLayer;
  const diffPt = round1(displayEffortDays - assignedTotal);
  const isBalanced = Math.abs(diffPt) <= 0.1;
  const modified = !readOnly && isProjectModified(project);
  const isCompleted = displayStatus === 'completed';
  const isScheduled = Boolean(displayStartDate && displayEndDate);
  const schedValid = Boolean(schedStart && schedEnd && schedEnd >= schedStart);
  const schedChanged =
    schedStart !== (displayStartDate || '') ||
    schedEnd !== (displayEndDate || '');

  const availableTeams = Array.from(
    new Set([...teams.map((t) => t.teamName), ...draftTeams])
  ).filter(Boolean);

  const togglePerson = (personId: string) => {
    if (readOnly) return;
    setDraftMap((prev) => {
      if (personId in prev) {
        const copy = { ...prev };
        delete copy[personId];
        setDraftDetails((dPrev) => {
          const dCopy = { ...dPrev };
          delete dCopy[personId];
          return dCopy;
        });
        setExpandedFineIds((ePrev) => {
          const eNext = new Set(ePrev);
          eNext.delete(personId);
          return eNext;
        });
        return copy;
      }
      const existingSelectedCount = Object.keys(prev).length;
      const currentSum = round1(
        Object.values(prev).reduce((s, v) => s + Math.max(0, v || 0), 0)
      );
      const remaining = Math.max(0, round1(draftEffortDays - currentSum));
      const initialShare =
        existingSelectedCount === 0
          ? draftEffortDays
          : remaining > 0
          ? remaining
          : 10;
      return {
        ...prev,
        [personId]: initialShare
      };
    });
  };

  const toggleFineExpanded = (personId: string) => {
    setExpandedFineIds((prev) => {
      const next = new Set(prev);
      if (next.has(personId)) next.delete(personId);
      else next.add(personId);
      return next;
    });
  };

  const updateDetail = (
    personId: string,
    patch: Partial<DraftAssignmentDetail>
  ) => {
    setDraftDetails((prev) => ({
      ...prev,
      [personId]: {
        ...(prev[personId] ?? EMPTY_DETAIL),
        ...patch
      }
    }));
  };

  const prefillManualMonthsFromProfile = (
    personId: string,
    overrideDetail?: DraftAssignmentDetail
  ) => {
    if (projectMonths.length === 0) return;
    const det = overrideDetail ?? draftDetails[personId] ?? EMPTY_DETAIL;
    const total = draftMap[personId] ?? 0;
    const shares = computeAssignmentMonthlyShares({
      assignment: {
        personId,
        effortDays: total,
        effortProfile: det.effortProfile || undefined,
        startDate: det.startDate || null,
        endDate: det.endDate || null
      },
      projectStartDate: project.startDate,
      projectEndDate: project.endDate,
      projectEffortProfile: draftEffortProfile,
      months: projectMonths
    });
    const nextMonthly: Record<string, number> = {};
    let sum = 0;
    for (let i = 0; i < projectMonths.length; i += 1) {
      const rounded = round1(shares[i]);
      if (rounded > 0) {
        nextMonthly[projectMonths[i].key] = rounded;
        sum += rounded;
      }
    }
    updateDetail(personId, {
      useManualMonths: true,
      monthlyEffort: nextMonthly
    });
    if (sum > 0) {
      setDraftMap((prev) => ({ ...prev, [personId]: round1(sum) }));
    }
  };

  const updateManualMonthPt = (
    personId: string,
    monthKey: string,
    rawVal: string
  ) => {
    const det = draftDetails[personId] ?? EMPTY_DETAIL;
    const nextMonthly = { ...det.monthlyEffort };
    const parsed = parseFloat(rawVal);
    if (!rawVal.trim() || !isFinite(parsed) || parsed <= 0) {
      delete nextMonthly[monthKey];
    } else {
      nextMonthly[monthKey] = round1(Math.min(200, parsed));
    }
    const newSum = round1(
      Object.values(nextMonthly).reduce((s, v) => s + v, 0)
    );
    updateDetail(personId, {
      useManualMonths: true,
      monthlyEffort: nextMonthly
    });
    setDraftMap((prev) => ({ ...prev, [personId]: newSum }));
  };

  const updatePersonEffort = (personId: string, val: number) => {
    if (readOnly) return;
    setDraftMap((prev) => ({
      ...prev,
      [personId]: Math.max(0, round1(val))
    }));
  };

  const handleSplitEvenly = () => {
    if (selectedIds.length === 0) return;
    const count = selectedIds.length;
    const targetEffort = Math.max(0, round1(draftEffortDays));
    const base = round1(targetEffort / count);
    const remainder = round1(targetEffort - base * count);
    const next: Record<string, number> = {};
    selectedIds.forEach((id, idx) => {
      next[id] = idx === 0 ? Math.max(0, round1(base + remainder)) : base;
    });
    setDraftMap(next);
    setDraftDetails((prev) => {
      const nextDet = { ...prev };
      selectedIds.forEach((id) => {
        if (nextDet[id]?.useManualMonths) {
          nextDet[id] = {
            ...nextDet[id],
            useManualMonths: false,
            monthlyEffort: {}
          };
        }
      });
      return nextDet;
    });
  };

  const handleScalePeopleToEffort = () => {
    if (selectedIds.length === 0) return;
    if (assignedTotal <= 0) {
      handleSplitEvenly();
      return;
    }
    const targetEffort = Math.max(0, round1(draftEffortDays));
    const next: Record<string, number> = {};
    let runningSum = 0;
    selectedIds.forEach((id, idx) => {
      if (idx === selectedIds.length - 1) {
        next[id] = Math.max(0, round1(targetEffort - runningSum));
      } else {
        const share = Math.max(
          0,
          round1(((draftMap[id] || 0) / assignedTotal) * targetEffort)
        );
        next[id] = share;
        runningSum = round1(runningSum + share);
      }
    });
    setDraftMap(next);
    setDraftDetails((prev) => {
      const nextDet = { ...prev };
      selectedIds.forEach((id) => {
        if (nextDet[id]?.useManualMonths) {
          nextDet[id] = {
            ...nextDet[id],
            useManualMonths: false,
            monthlyEffort: {}
          };
        }
      });
      return nextDet;
    });
  };

  const handleClearPeople = () => {
    setDraftMap({});
    setDraftDetails({});
    setExpandedFineIds(new Set());
  };

  const handleRestoreOriginalResources = () => {
    const next: Record<string, number> = {};
    const nextDetails: Record<string, DraftAssignmentDetail> = {};
    (project.originalAssignments || []).forEach((a) => {
      const monthly = normalizeMonthlyEffortMap(a.monthlyEffort);
      const hasManual = Object.keys(monthly).length > 0;
      const eff = hasManual
        ? round1(Object.values(monthly).reduce((s, v) => s + v, 0))
        : a.effortDays;
      if (eff > 0) {
        next[a.personId] = round1((next[a.personId] || 0) + eff);
        nextDetails[a.personId] = {
          effortProfile: a.effortProfile ?? '',
          startDate: a.startDate ?? '',
          endDate: a.endDate ?? '',
          useManualMonths: hasManual,
          monthlyEffort: monthly
        };
      }
    });
    setDraftMap(next);
    setDraftDetails(nextDetails);
    setExpandedFineIds(new Set());
    setDraftProjectLeadId(project.originalProjectLeadId ?? null);
    setDraftEffortDays(project.originalEffortDays ?? project.effortDays);
  };

  const handleCreateQuickPerson = () => {
    const trimmed = newName.trim();
    if (!trimmed) return;
    const skills = newSkills
      .split(/[,;]+/)
      .map((s) => s.trim())
      .filter(Boolean);
    const isExternal = newType === 'external';
    const newPerson: PersonCapacity = {
      id: makeUniquePersonId(trimmed, people),
      name: trimmed,
      teamName: newTeam.trim() || project.teams[0] || 'Allgemein',
      skills,
      grossCapacityPerMonth: Math.max(0, newGross),
      runPct: isExternal ? 10 : 50,
      resourceType: newType,
      vendor: isExternal ? newVendor.trim() : '',
      contractEndDate: isExternal && newContractEnd ? newContractEnd : null
    };
    onQuickAddPerson(newPerson);

    const currentSum = round1(
      Object.values(draftMap).reduce((s, v) => s + Math.max(0, v || 0), 0)
    );
    const remaining = Math.max(0, round1(draftEffortDays - currentSum));
    setDraftMap((prev) => ({
      ...prev,
      [newPerson.id]:
        Object.keys(prev).length === 0
          ? draftEffortDays
          : remaining > 0
          ? remaining
          : 10
    }));
    setNewName('');
    setNewSkills('');
    setNewType('internal');
    setNewVendor('');
    setNewContractEnd('');
    setShowAddForm(false);
  };

  const toggleProjectTeam = (teamName: string) => {
    if (readOnly) return;
    setDraftTeams((prev) => {
      if (prev.includes(teamName)) {
        if (prev.length <= 1) return prev;
        return prev.filter((t) => t !== teamName);
      }
      return [...prev, teamName];
    });
  };

  const applyTeamsFromSelectedPeople = () => {
    const selectedTeamSet = new Set<string>();
    people.forEach((p) => {
      if (p.id in draftMap && p.teamName) {
        selectedTeamSet.add(p.teamName);
      }
    });
    if (selectedTeamSet.size > 0) {
      setDraftTeams(Array.from(selectedTeamSet));
    }
  };

  const handleSave = () => {
    const assignments: ProjectAssignment[] = [];
    for (const [personId, effortDays] of Object.entries(draftMap)) {
      const det = draftDetails[personId];
      const monthly =
        det?.useManualMonths && det.monthlyEffort
          ? normalizeMonthlyEffortMap(det.monthlyEffort)
          : {};
      const hasMonthly = Object.keys(monthly).length > 0;
      const finalEffort = hasMonthly
        ? round1(Object.values(monthly).reduce((s, v) => s + v, 0))
        : round1(effortDays);
      if (finalEffort <= 0) continue;

      const entry: ProjectAssignment = {
        personId,
        effortDays: finalEffort
      };
      if (det?.effortProfile) {
        entry.effortProfile = det.effortProfile;
      }
      if (det?.startDate) {
        entry.startDate = det.startDate;
      }
      if (det?.endDate) {
        entry.endDate = det.endDate;
      }
      if (hasMonthly) {
        entry.monthlyEffort = monthly;
      }
      assignments.push(entry);
    }

    onSave(project.id, {
      assignments,
      updatedEffortDays:
        round1(draftEffortDays) !== round1(project.effortDays)
          ? Math.max(0, round1(draftEffortDays))
          : undefined,
      updatedTeams: draftTeams,
      updatedProjectLeadId: draftProjectLeadId,
      layer: draftLayer || project.layer,
      isMandatoryOverride:
        draftMandatoryOverride === 'mandatory'
          ? true
          : draftMandatoryOverride === 'free'
          ? false
          : null,
      hardDeadline: draftHardDeadline.trim() || null,
      deadlineLabel: draftDeadlineLabel.trim(),
      exclusiveGroup: draftExclusiveGroup.trim() || null,
      cabDecisionReason: draftCabReason.trim(),
      effortProfile: draftEffortProfile,
      requiredSkills: draftRequiredSkills
        .map((s) => s.trim())
        .filter(Boolean)
    });
    if (!readOnly && !isCompleted && schedChanged && schedValid) {
      onUpdateDates(project.id, schedStart, schedEnd);
    }
    onClose();
  };

  const assignedActiveCount = Object.values(draftMap).filter((v) => v > 0).length;
  const hasGovIndicator =
    Boolean(draftCabReason.trim()) || governanceWarnings.length > 0;
  const hasScheduleIndicator = conflicts.length > 0;

  return (
    <div
      className="fixed inset-0 z-40 bg-slate-900/25 backdrop-blur-[1px] flex justify-end"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) {
          requestClose();
        }
      }}
    >
      <aside
        role="dialog"
        aria-modal="true"
        aria-label={`Projektdetails ${project.key}`}
        className="w-full max-w-2xl bg-white h-full shadow-2xl border-l border-slate-200 flex flex-col overflow-hidden"
      >
        {/* Header */}
        <div className="px-6 pt-4 pb-0 border-b border-slate-200 bg-white shrink-0">
          <div className="flex items-start justify-between gap-3 pb-3">
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="font-mono text-xs font-bold px-2 py-0.5 rounded bg-slate-100 text-slate-800">
                  {project.key}
                </span>
                <span
                  className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold border"
                  style={getLayerBadgeStyle(activeLayerCfg.color)}
                >
                  {activeLayerCfg.shortLabel}
                </span>
                <span className="text-xs font-semibold text-slate-600 tabular-nums">
                  {formatPt(displayEffortDays)}
                </span>
                {readOnly && (
                  <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-slate-100 text-slate-600 border border-slate-200">
                    Original (schreibgeschützt)
                  </span>
                )}
              </div>
              <h2 className="text-base font-bold text-slate-900 mt-1.5 leading-snug">
                {project.title}
              </h2>
            </div>

            <button
              type="button"
              onClick={requestClose}
              className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 shrink-0"
              aria-label="Detail-Panel schließen"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* 3 Tabs */}
          <div role="tablist" aria-label="Projekt-Bereiche" className="flex items-center gap-1 -mb-px">
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'resources'}
              onClick={() => setActiveTab('resources')}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold border-b-2 transition-colors ${
                activeTab === 'resources'
                  ? 'border-blue-600 text-blue-700'
                  : 'border-transparent text-slate-600 hover:text-slate-900'
              }`}
            >
              <Users className="w-3.5 h-3.5" />
              Ressourcen
              <span
                className={`px-1.5 py-0.5 rounded-full text-[10px] font-bold tabular-nums ${
                  assignedActiveCount > 0
                    ? 'bg-indigo-100 text-indigo-800'
                    : 'bg-amber-100 text-amber-800'
                }`}
              >
                {assignedActiveCount > 0 ? assignedActiveCount : 'Offen'}
              </span>
              {resourcesDirty && (
                <span
                  className="w-2 h-2 rounded-full bg-amber-500"
                  title="Ungespeicherte Änderungen"
                />
              )}
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'governance'}
              onClick={() => setActiveTab('governance')}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold border-b-2 transition-colors ${
                activeTab === 'governance'
                  ? 'border-blue-600 text-blue-700'
                  : 'border-transparent text-slate-600 hover:text-slate-900'
              }`}
            >
              <Shield className="w-3.5 h-3.5" />
              Governance &amp; CAB
              {governanceDirty ? (
                <span
                  className="w-2 h-2 rounded-full bg-amber-500"
                  title="Ungespeicherte Änderungen"
                />
              ) : hasGovIndicator ? (
                <span
                  className={`w-2 h-2 rounded-full ${
                    governanceWarnings.length > 0
                      ? 'bg-red-500'
                      : 'bg-blue-500'
                  }`}
                />
              ) : null}
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'schedule'}
              onClick={() => setActiveTab('schedule')}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold border-b-2 transition-colors ${
                activeTab === 'schedule'
                  ? 'border-blue-600 text-blue-700'
                  : 'border-transparent text-slate-600 hover:text-slate-900'
              }`}
            >
              <Calendar className="w-3.5 h-3.5" />
              Termine &amp; Status
              {(scheduleDirty || hasScheduleIndicator) && (
                <span
                  className="w-2 h-2 rounded-full bg-amber-500"
                  title={
                    scheduleDirty
                      ? 'Ungespeicherte Änderungen'
                      : 'Abhängigkeitskonflikt'
                  }
                />
              )}
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-4 text-xs">
          {activeTab === 'resources' ? (
            <>
              {/* Allocation Summary & Quick Actions */}
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5">
                <div className="flex items-center gap-2 flex-wrap">
                  {!readOnly && (
                    <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-slate-200 bg-white text-xs">
                      <span className="font-semibold text-slate-600">
                        Gesamtaufwand:
                      </span>
                      <input
                        type="number"
                        min={0}
                        step={0.5}
                        value={draftEffortDays}
                        onChange={(e) => {
                          const v = Number(e.target.value);
                          setDraftEffortDays(
                            Number.isFinite(v) ? Math.max(0, round1(v)) : 0
                          );
                        }}
                        aria-label="Gesamtaufwand in PT"
                        className="w-20 px-2 py-0.5 rounded border border-slate-300 text-xs font-bold text-slate-900 tabular-nums focus:outline-none focus:border-blue-500"
                      />
                      <span className="text-slate-500 font-medium">PT</span>
                      {project.originalEffortDays !== undefined &&
                        round1(draftEffortDays) !== round1(project.originalEffortDays) && (
                          <span className="text-[11px] text-slate-400 tabular-nums">
                            (Orig: {project.originalEffortDays})
                          </span>
                        )}
                    </div>
                  )}

                  <span
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg font-semibold tabular-nums border ${
                      isBalanced
                        ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                        : diffPt > 0
                        ? 'bg-amber-50 border-amber-200 text-amber-800'
                        : 'bg-blue-50 border-blue-200 text-blue-800'
                    }`}
                  >
                    {isBalanced ? (
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                    ) : (
                      <AlertCircle className="w-3.5 h-3.5" />
                    )}
                    Zugewiesen: {formatPt(assignedTotal, { unit: false })} / {formatPt(displayEffortDays)}
                    {!isBalanced && (
                      <span>
                        ({diffPt > 0 ? `${diffPt} PT offen` : `+${Math.abs(diffPt)} PT mehr`})
                      </span>
                    )}
                  </span>

                  {!readOnly && assignedTotal > 0 && !isBalanced && (
                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => setDraftEffortDays(assignedTotal)}
                        className="px-2 py-1 rounded-lg border border-blue-200 bg-blue-50 hover:bg-blue-100 text-[11px] font-semibold text-blue-800 transition-colors"
                        title="Übernimmt die Summe der Personen-Aufwände als neuen Projekt-Gesamtaufwand"
                      >
                        Gesamtaufwand = {assignedTotal} PT
                      </button>
                      <button
                        type="button"
                        onClick={handleScalePeopleToEffort}
                        className="px-2 py-1 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 text-[11px] font-semibold text-slate-700 transition-colors"
                        title="Skaliert die Personen-Aufwände proportional auf den Gesamtaufwand"
                      >
                        Personen auf {draftEffortDays} PT skalieren
                      </button>
                    </div>
                  )}
                </div>

                {!readOnly && (
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      disabled={selectedIds.length === 0}
                      onClick={handleSplitEvenly}
                      className="px-2.5 py-1 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 disabled:opacity-40 text-xs font-medium text-slate-700"
                    >
                      Gleichmäßig
                    </button>
                    <button
                      type="button"
                      onClick={handleRestoreOriginalResources}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 text-xs font-medium text-slate-700"
                    >
                      <RotateCcw className="w-3 h-3" />
                      Original
                    </button>
                    <button
                      type="button"
                      disabled={selectedIds.length === 0}
                      onClick={handleClearPeople}
                      className="px-2.5 py-1 rounded-lg border border-slate-200 bg-white hover:bg-rose-50 hover:text-rose-700 disabled:opacity-40 text-xs font-medium text-slate-600"
                    >
                      Leeren
                    </button>
                  </div>
                )}
              </div>

              {/* Project Lead */}
              <div className="p-3 rounded-xl border border-sky-200 bg-sky-50/50 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5">
                <div className="flex items-center gap-2">
                  <div className="w-7 h-7 rounded-lg bg-sky-100 text-sky-700 flex items-center justify-center shrink-0">
                    <UserCheck className="w-4 h-4" />
                  </div>
                  <div>
                    <label
                      htmlFor="drawer-project-lead"
                      className="block text-[11px] font-bold uppercase tracking-wider text-sky-900"
                    >
                      Projektleiter
                    </label>
                    <p className="text-[10px] text-sky-700/80">
                      Teamübergreifend, ohne PT-Doppelzählung
                    </p>
                  </div>
                </div>
                <select
                  id="drawer-project-lead"
                  disabled={readOnly}
                  value={draftProjectLeadId ?? ''}
                  onChange={(e) => setDraftProjectLeadId(e.target.value || null)}
                  className="px-2.5 py-1.5 rounded-lg border border-sky-300 bg-white text-xs font-semibold text-slate-800 focus:outline-none focus:border-sky-500 min-w-[210px] disabled:opacity-60"
                >
                  <option value="">— Kein Projektleiter —</option>
                  {peopleGroupedByTeam.map((group) => (
                    <optgroup key={group.teamName} label={group.teamName}>
                      {group.members.map((person) => (
                        <option key={person.id} value={person.id}>
                          {person.name} ({person.teamName})
                        </option>
                      ))}
                    </optgroup>
                  ))}
                </select>
              </div>

              {/* Assigned Teams */}
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-slate-600">
                    Zugeordnete Teams ({draftTeams.length})
                  </span>
                  {!readOnly && selectedIds.length > 0 && (
                    <button
                      type="button"
                      onClick={applyTeamsFromSelectedPeople}
                      className="text-[11px] font-semibold text-blue-600 hover:text-blue-700"
                    >
                      Teams aus Personen übernehmen
                    </button>
                  )}
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {availableTeams.map((tName) => {
                    const active = draftTeams.includes(tName);
                    return (
                      <button
                        key={tName}
                        type="button"
                        disabled={readOnly}
                        onClick={() => toggleProjectTeam(tName)}
                        className={`px-2.5 py-1 rounded-full text-[11px] font-semibold border transition-colors ${
                          active
                            ? 'bg-slate-900 border-slate-900 text-white'
                            : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-100'
                        } disabled:opacity-60`}
                      >
                        {tName}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Required Skills */}
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-slate-600">
                    Skill-Bedarf ({draftRequiredSkills.length})
                  </span>
                  {draftRequiredSkills.length > 0 && (
                    <span className="text-[10px] text-emerald-700 font-medium">
                      Passende Personen werden oben als „Skill-Match“ markiert
                    </span>
                  )}
                </div>
                <div className="flex flex-wrap gap-1.5 items-center">
                  {draftRequiredSkills.map((skill) => (
                    <span
                      key={skill}
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-indigo-50 border border-indigo-200 text-indigo-800 text-[11px] font-semibold"
                    >
                      {skill}
                      {!readOnly && (
                        <button
                          type="button"
                          onClick={() =>
                            setDraftRequiredSkills((prev) =>
                              prev.filter((s) => s !== skill)
                            )
                          }
                          className="text-indigo-400 hover:text-indigo-700"
                          aria-label={`Skill ${skill} entfernen`}
                        >
                          <X className="w-3 h-3" />
                        </button>
                      )}
                    </span>
                  ))}
                  {!readOnly && (
                    <div className="flex items-center gap-1">
                      <input
                        type="text"
                        list="drawer-known-skills-list"
                        value={skillInput}
                        onChange={(e) => setSkillInput(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            const trimmed = skillInput.trim();
                            if (
                              trimmed &&
                              !draftRequiredSkills.some(
                                (s) => s.toLowerCase() === trimmed.toLowerCase()
                              )
                            ) {
                              setDraftRequiredSkills((prev) => [
                                ...prev,
                                trimmed
                              ]);
                            }
                            setSkillInput('');
                          }
                        }}
                        placeholder="Skill ergänzen..."
                        className="px-2.5 py-1 rounded-lg border border-slate-300 bg-white text-[11px] text-slate-800 w-36 focus:outline-none focus:border-indigo-500"
                      />
                      <datalist id="drawer-known-skills-list">
                        {allKnownSkills
                          .filter(
                            (sk) =>
                              !draftRequiredSkills.some(
                                (s) => s.toLowerCase() === sk.toLowerCase()
                              )
                          )
                          .map((sk) => (
                            <option key={sk} value={sk} />
                          ))}
                      </datalist>
                      <button
                        type="button"
                        aria-label="Skill hinzufügen"
                        title="Skill hinzufügen"
                        onClick={() => {
                          const trimmed = skillInput.trim();
                          if (
                            trimmed &&
                            !draftRequiredSkills.some(
                              (s) => s.toLowerCase() === trimmed.toLowerCase()
                            )
                          ) {
                            setDraftRequiredSkills((prev) => [...prev, trimmed]);
                          }
                          setSkillInput('');
                        }}
                        className="px-2 py-1 rounded-lg border border-indigo-200 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 text-[11px] font-semibold"
                      >
                        <Plus className="w-3 h-3" />
                      </button>
                    </div>
                  )}
                </div>
                {!readOnly && allKnownSkills.length > 0 && (
                  <div className="flex flex-wrap gap-1">
                    {allKnownSkills
                      .filter(
                        (sk) =>
                          !draftRequiredSkills.some(
                            (s) => s.toLowerCase() === sk.toLowerCase()
                          )
                      )
                      .slice(0, 8)
                      .map((sk) => (
                        <button
                          key={sk}
                          type="button"
                          onClick={() =>
                            setDraftRequiredSkills((prev) => [...prev, sk])
                          }
                          className="px-1.5 py-0.5 rounded bg-slate-100 hover:bg-indigo-50 hover:text-indigo-700 text-slate-600 text-[10px] font-medium transition-colors"
                        >
                          + {sk}
                        </button>
                      ))}
                  </div>
                )}
              </div>

              {/* Search & Quick Add */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pt-1">
                <div className="relative flex-1">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Person, Team oder Skill suchen..."
                    className="w-full pl-8 pr-3 py-2 rounded-lg border border-slate-300 text-xs text-slate-800 focus:outline-none focus:border-blue-500"
                  />
                </div>
                {!readOnly && (
                  <button
                    type="button"
                    onClick={() => setShowAddForm((v) => !v)}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs font-semibold text-slate-700 shrink-0"
                  >
                    <UserPlus className="w-3.5 h-3.5 text-slate-500" />
                    Neue Person
                  </button>
                )}
              </div>

              {showAddForm && !readOnly && (
                <div className="p-3 rounded-xl border border-blue-200 bg-blue-50/60 flex flex-wrap items-end gap-2 text-xs">
                  <div className="flex-1 min-w-[140px]">
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                      Name
                    </label>
                    <input
                      type="text"
                      value={newName}
                      onChange={(e) => setNewName(e.target.value)}
                      placeholder="z.B. Max Mustermann"
                      className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-xs"
                    />
                  </div>
                  <div className="w-24">
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                      Typ
                    </label>
                    <select
                      value={newType}
                      onChange={(e) => setNewType(e.target.value as ResourceType)}
                      className="w-full px-2 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-semibold"
                    >
                      <option value="internal">Intern</option>
                      <option value="external">Extern</option>
                    </select>
                  </div>
                  {newType === 'external' && (
                    <>
                      <div className="min-w-[120px]">
                        <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                          Dienstleister
                        </label>
                        <input
                          type="text"
                          value={newVendor}
                          onChange={(e) => setNewVendor(e.target.value)}
                          placeholder="GmbH / AG"
                          className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-xs"
                        />
                      </div>
                      <div className="w-36">
                        <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                          Vertragsende
                        </label>
                        <input
                          type="date"
                          value={newContractEnd}
                          onChange={(e) => setNewContractEnd(e.target.value)}
                          className="w-full px-2 py-1.5 rounded-lg border border-slate-300 bg-white text-xs"
                        />
                      </div>
                    </>
                  )}
                  <div className="min-w-[140px]">
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                      Team
                    </label>
                    <select
                      value={newTeam}
                      onChange={(e) => setNewTeam(e.target.value)}
                      className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-xs"
                    >
                      {availableTeams.map((t) => (
                        <option key={t} value={t}>
                          {t}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="flex-1 min-w-[140px]">
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                      Skills
                    </label>
                    <input
                      type="text"
                      value={newSkills}
                      onChange={(e) => setNewSkills(e.target.value)}
                      placeholder="SAP, NIS2..."
                      className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-xs"
                    />
                  </div>
                  <div className="w-20">
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                      Brutto PT
                    </label>
                    <input
                      type="number"
                      min={0}
                      max={40}
                      step={1}
                      value={newGross}
                      onChange={(e) =>
                        setNewGross(Math.max(0, Number(e.target.value) || 0))
                      }
                      className="w-full px-2 py-1.5 rounded-lg border border-slate-300 bg-white text-xs tabular-nums"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={handleCreateQuickPerson}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-semibold"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Anlegen
                  </button>
                </div>
              )}

              {/* People List */}
              <div className="space-y-2">
                {filteredPeople.length === 0 ? (
                  <div className="py-8 text-center text-xs text-slate-500 border border-dashed border-slate-200 rounded-xl">
                    {people.length === 0
                      ? 'Noch keine Personen angelegt.'
                      : 'Keine passenden Personen für die Suche gefunden.'}
                  </div>
                ) : (
                  filteredPeople.map((person) => {
                    const isSelected = person.id in draftMap;
                    const effortVal = draftMap[person.id] ?? 0;
                    const det = draftDetails[person.id] ?? EMPTY_DETAIL;
                    const isFineExpanded = isSelected && expandedFineIds.has(person.id);
                    const hasCustomProfile = Boolean(
                      det.effortProfile && det.effortProfile !== 'linear'
                    );
                    const hasSubRange = Boolean(det.startDate || det.endDate);
                    const hasManualMonths =
                      det.useManualMonths &&
                      Object.keys(det.monthlyEffort).length > 0;
                    const hasAnyFine =
                      hasCustomProfile || hasSubRange || hasManualMonths;
                    const summary = summaryByPersonId.get(person.id);
                    const netCap = getPersonNetCapacity(person);
                    const peak = summary?.maxUtilizationPct ?? 0;
                    const matchedSkills =
                      requiredSkillKeys.size > 0
                        ? person.skills.filter((s) =>
                            requiredSkillKeys.has(s.trim().toLowerCase())
                          )
                        : [];

                    return (
                      <div
                        key={person.id}
                        className={`rounded-xl border transition-colors ${
                          isSelected
                            ? 'border-blue-300 bg-blue-50/40'
                            : 'border-slate-200 bg-white hover:bg-slate-50/70'
                        }`}
                      >
                        <div className="p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                        <label className="flex items-start gap-2.5 cursor-pointer flex-1 min-w-0">
                          <input
                            type="checkbox"
                            disabled={readOnly}
                            checked={isSelected}
                            onChange={() => togglePerson(person.id)}
                            className="mt-1 rounded border-slate-300 text-blue-600"
                          />
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span className="text-xs font-bold text-slate-900">
                                {person.name}
                              </span>
                              {getPersonResourceType(person) === 'external' ? (
                                <span className="px-1.5 py-0.5 rounded bg-amber-50 border border-amber-200 text-amber-800 text-[10px] font-bold">
                                  Extern
                                  {person.vendor ? ` · ${person.vendor}` : ''}
                                  {person.contractEndDate
                                    ? ` (bis ${formatDateDE(person.contractEndDate)})`
                                    : ''}
                                </span>
                              ) : (
                                <span className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 text-[10px] font-medium">
                                  Intern
                                </span>
                              )}
                              <span className="text-[11px] text-slate-500">
                                {person.teamName} ·{' '}
                                <span className="tabular-nums">{netCap} PT/Mon.</span>
                              </span>
                              {summary && (
                                <span
                                  className={`px-1.5 py-0.5 rounded-full text-[10px] font-bold tabular-nums ${
                                    peak > 100
                                      ? 'bg-red-100 text-red-700'
                                      : peak >= 80
                                      ? 'bg-amber-100 text-amber-800'
                                      : 'bg-emerald-50 text-emerald-700'
                                  }`}
                                >
                                  Peak {formatPeakPct(peak)}
                                </span>
                              )}
                              {matchedSkills.length > 0 && (
                                <span
                                  className="px-1.5 py-0.5 rounded-full bg-emerald-100 border border-emerald-200 text-emerald-800 text-[10px] font-bold"
                                  title={`Passende Skills: ${matchedSkills.join(', ')}`}
                                >
                                  Skill-Match ({matchedSkills.length}/{requiredSkillKeys.size})
                                </span>
                              )}
                              {isSelected && hasCustomProfile && det.effortProfile && (
                                <span className="px-1.5 py-0.5 rounded bg-indigo-100 text-indigo-800 text-[10px] font-semibold">
                                  {formatProfileShort(det.effortProfile)}
                                </span>
                              )}
                              {isSelected && hasSubRange && (
                                <span className="px-1.5 py-0.5 rounded bg-violet-100 text-violet-800 text-[10px] font-semibold">
                                  Teilzeitraum
                                </span>
                              )}
                              {isSelected && hasManualMonths && (
                                <span className="px-1.5 py-0.5 rounded bg-sky-100 text-sky-800 text-[10px] font-semibold">
                                  Manuell
                                </span>
                              )}
                            </div>
                            {person.skills.length > 0 && (
                              <div className="mt-1 flex flex-wrap gap-1">
                                {person.skills.map((skill) => {
                                  const isHit = requiredSkillKeys.has(
                                    skill.trim().toLowerCase()
                                  );
                                  return (
                                    <span
                                      key={skill}
                                      className={`px-1.5 py-0.5 rounded text-[10px] font-medium ${
                                        isHit
                                          ? 'bg-emerald-100 text-emerald-800 border border-emerald-200 font-semibold'
                                          : 'bg-indigo-50 text-indigo-700'
                                      }`}
                                    >
                                      {skill}
                                    </span>
                                  );
                                })}
                              </div>
                            )}
                          </div>
                        </label>

                        {isSelected && (
                          <div className="flex items-center gap-1.5 shrink-0 pl-6 sm:pl-0">
                            <button
                              type="button"
                              onClick={() => toggleFineExpanded(person.id)}
                              className={`inline-flex items-center gap-1 px-2 py-1.5 rounded-lg border text-[11px] font-semibold transition-colors ${
                                isFineExpanded || hasAnyFine
                                  ? 'border-indigo-300 bg-indigo-50 text-indigo-800'
                                  : 'border-slate-200 bg-white hover:bg-slate-50 text-slate-600'
                              }`}
                              title="Feinplanung: Profil, Teilzeitraum oder manuelle Monats-PT"
                            >
                              <SlidersHorizontal className="w-3 h-3" />
                              <span className="hidden sm:inline">Fein</span>
                            </button>
                            <input
                              type="number"
                              disabled={readOnly || det.useManualMonths}
                              min={0}
                              max={2000}
                              step={0.5}
                              value={effortVal}
                              onChange={(e) =>
                                updatePersonEffort(
                                  person.id,
                                  Number(e.target.value) || 0
                                )
                              }
                              title={
                                det.useManualMonths
                                  ? 'Summe der manuell gepflegten Monats-PT'
                                  : 'Gesamtaufwand dieser Person (PT)'
                              }
                              className="w-20 px-2.5 py-1.5 rounded-lg border border-blue-300 bg-white text-xs font-bold text-slate-900 tabular-nums text-right focus:outline-none focus:border-blue-500 disabled:bg-slate-100 disabled:text-slate-600 disabled:opacity-80"
                            />
                            <span className="text-xs font-semibold text-slate-600">
                              PT
                            </span>
                          </div>
                        )}
                        </div>

                        {isFineExpanded && (
                          <div className="px-3 pb-3 pt-2.5 border-t border-blue-200/70 bg-white/80 rounded-b-xl space-y-3 text-xs">
                            {/* Stage 1: Profile & Sub-range */}
                            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                              <div>
                                <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-1">
                                  Profil (Person)
                                </label>
                                <select
                                  disabled={readOnly || det.useManualMonths}
                                  value={det.effortProfile}
                                  onChange={(e) =>
                                    updateDetail(person.id, {
                                      effortProfile: e.target.value as
                                        | ''
                                        | EffortProfile
                                    })
                                  }
                                  className="w-full px-2 py-1.5 rounded-lg border border-slate-300 bg-white text-[11px] font-medium text-slate-800 disabled:opacity-60"
                                >
                                  <option value="">
                                    Wie Projekt ({formatProfileShort(draftEffortProfile)})
                                  </option>
                                  <option value="linear">Linear</option>
                                  <option value="frontloaded">Frontloaded</option>
                                  <option value="backloaded">Backloaded</option>
                                  <option value="bell">Glockenkurve</option>
                                </select>
                              </div>
                              <div>
                                <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-1">
                                  Einsatz von (opt.)
                                </label>
                                <input
                                  type="date"
                                  disabled={readOnly || det.useManualMonths}
                                  value={det.startDate}
                                  min={project.startDate || undefined}
                                  max={det.endDate || project.endDate || undefined}
                                  onChange={(e) =>
                                    updateDetail(person.id, {
                                      startDate: e.target.value
                                    })
                                  }
                                  className="w-full px-2 py-1.5 rounded-lg border border-slate-300 bg-white text-[11px] text-slate-800 disabled:opacity-60"
                                />
                              </div>
                              <div>
                                <div className="flex items-center justify-between mb-1">
                                  <label className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                                    Einsatz bis (opt.)
                                  </label>
                                  {!readOnly && (det.startDate || det.endDate) && (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        updateDetail(person.id, {
                                          startDate: '',
                                          endDate: ''
                                        })
                                      }
                                      className="text-[10px] font-semibold text-blue-600 hover:underline"
                                    >
                                      Leeren
                                    </button>
                                  )}
                                </div>
                                <input
                                  type="date"
                                  disabled={readOnly || det.useManualMonths}
                                  value={det.endDate}
                                  min={det.startDate || project.startDate || undefined}
                                  max={project.endDate || undefined}
                                  onChange={(e) =>
                                    updateDetail(person.id, {
                                      endDate: e.target.value
                                    })
                                  }
                                  className="w-full px-2 py-1.5 rounded-lg border border-slate-300 bg-white text-[11px] text-slate-800 disabled:opacity-60"
                                />
                              </div>
                            </div>

                            {/* Stage 2: Manual Monthly PT */}
                            <div className="pt-2 border-t border-slate-200/80 space-y-2">
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <label className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-slate-700 cursor-pointer select-none">
                                  <input
                                    type="checkbox"
                                    disabled={readOnly || projectMonths.length === 0}
                                    checked={det.useManualMonths}
                                    onChange={(e) => {
                                      if (e.target.checked) {
                                        if (Object.keys(det.monthlyEffort).length === 0) {
                                          prefillManualMonthsFromProfile(person.id);
                                        } else {
                                          updateDetail(person.id, {
                                            useManualMonths: true
                                          });
                                        }
                                      } else {
                                        updateDetail(person.id, {
                                          useManualMonths: false,
                                          monthlyEffort: {}
                                        });
                                      }
                                    }}
                                    className="rounded border-slate-300 text-indigo-600"
                                  />
                                  Monate manuell verteilen (Stufe 2)
                                </label>
                                {det.useManualMonths && !readOnly && (
                                  <div className="flex items-center gap-2">
                                    <button
                                      type="button"
                                      onClick={() =>
                                        prefillManualMonthsFromProfile(person.id)
                                      }
                                      className="text-[11px] font-semibold text-indigo-700 hover:underline"
                                    >
                                      Aus Profil vorbelegen
                                    </button>
                                    <span className="text-slate-300">|</span>
                                    <button
                                      type="button"
                                      onClick={() => {
                                        updateDetail(person.id, {
                                          monthlyEffort: {}
                                        });
                                        setDraftMap((prev) => ({
                                          ...prev,
                                          [person.id]: 0
                                        }));
                                      }}
                                      className="text-[11px] font-semibold text-slate-500 hover:text-rose-700"
                                    >
                                      Alle 0
                                    </button>
                                  </div>
                                )}
                              </div>

                              {projectMonths.length === 0 && (
                                <p className="text-[10px] text-amber-700">
                                  Bitte planen Sie das Projekt zuerst mit Start- und Enddatum ein, um einzelne Monate manuell zu belegen.
                                </p>
                              )}

                              {det.useManualMonths && projectMonths.length > 0 && (
                                <div className="grid grid-cols-3 sm:grid-cols-6 gap-1.5">
                                  {projectMonths.map((m) => {
                                    const val = det.monthlyEffort[m.key];
                                    return (
                                      <label
                                        key={m.key}
                                        className={`rounded-lg border p-1.5 text-center ${
                                          val && val > 0
                                            ? 'border-sky-300 bg-sky-50/70'
                                            : 'border-slate-200 bg-white'
                                        }`}
                                      >
                                        <span className="block text-[9px] font-semibold text-slate-500 mb-0.5">
                                          {m.label}
                                        </span>
                                        <input
                                          type="number"
                                          disabled={readOnly}
                                          min={0}
                                          max={200}
                                          step={0.5}
                                          value={val && val > 0 ? val : ''}
                                          placeholder="0"
                                          onChange={(e) =>
                                            updateManualMonthPt(
                                              person.id,
                                              m.key,
                                              e.target.value
                                            )
                                          }
                                          className="w-full px-1 py-0.5 rounded border border-slate-200 bg-white text-[11px] font-semibold text-slate-900 tabular-nums text-center focus:outline-none focus:border-sky-500"
                                        />
                                      </label>
                                    );
                                  })}
                                </div>
                              )}
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })
                )}
              </div>
            </>
          ) : activeTab === 'governance' ? (
            <div className="space-y-5">
              {/* Layer & Mandatory Protection */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <label
                      htmlFor="drawer-layer-select"
                      className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-600"
                    >
                      <Layers className="w-3.5 h-3.5 text-slate-500" />
                      Portfolio-Layer
                    </label>
                    {!readOnly && layerDiffers && (
                      <button
                        type="button"
                        onClick={() => setDraftLayer(project.originalLayer)}
                        className="inline-flex items-center gap-1 text-[10px] font-semibold text-blue-600 hover:text-blue-700"
                      >
                        <RotateCcw className="w-2.5 h-2.5" />
                        Original ({origLayerCfg.shortLabel})
                      </button>
                    )}
                  </div>
                  <select
                    id="drawer-layer-select"
                    disabled={readOnly}
                    value={draftLayer}
                    onChange={(e) => setDraftLayer(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-800 focus:outline-none focus:border-blue-500 disabled:opacity-60"
                  >
                    {layers.map((l) => (
                      <option key={l.id} value={l.id}>
                        {l.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor="drawer-mandatory-select"
                    className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-600"
                  >
                    <Lock className="w-3.5 h-3.5 text-slate-500" />
                    Pflicht-Schutz (CAB)
                  </label>
                  <select
                    id="drawer-mandatory-select"
                    disabled={readOnly}
                    value={draftMandatoryOverride}
                    onChange={(e) =>
                      setDraftMandatoryOverride(
                        e.target.value as 'inherit' | 'mandatory' | 'free'
                      )
                    }
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-800 focus:outline-none focus:border-blue-500 disabled:opacity-60"
                  >
                    <option value="inherit">
                      Vom Layer erben ({activeLayerCfg.isMandatory ? 'Pflicht' : 'Frei'})
                    </option>
                    <option value="mandatory">Immer Pflicht (geschützt)</option>
                    <option value="free">Nicht geschützt (frei)</option>
                  </select>
                </div>
              </div>

              {/* Hard Deadline & Exclusive Group */}
              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-3">
                <div className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-600">
                  <Flag className="w-3.5 h-3.5 text-slate-500" />
                  Harte Frist &amp; Entweder-oder-Gruppe
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label
                      htmlFor="drawer-deadline-date"
                      className="block text-[11px] font-semibold text-slate-600 mb-1"
                    >
                      Harte Frist (optional)
                    </label>
                    <input
                      id="drawer-deadline-date"
                      type="date"
                      disabled={readOnly}
                      value={draftHardDeadline}
                      onChange={(e) => setDraftHardDeadline(e.target.value)}
                      className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-xs text-slate-800 focus:outline-none focus:border-blue-500 disabled:opacity-60"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="drawer-deadline-label"
                      className="block text-[11px] font-semibold text-slate-600 mb-1"
                    >
                      Frist-Label
                    </label>
                    <input
                      id="drawer-deadline-label"
                      type="text"
                      disabled={readOnly}
                      value={draftDeadlineLabel}
                      onChange={(e) => setDraftDeadlineLabel(e.target.value)}
                      placeholder="z.B. NIS2-Frist, EOS"
                      className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-xs text-slate-800 focus:outline-none focus:border-blue-500 disabled:opacity-60"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label
                      htmlFor="drawer-exclusive-group"
                      className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-600 mb-1"
                      title="Mutually Exclusive: Nur 1 Projekt je Gruppe sollte gleichzeitig aktiv sein (z. B. Make vs. Buy)."
                    >
                      Entweder-oder-Gruppe
                      <Info className="w-3.5 h-3.5 text-slate-400 cursor-help" />
                    </label>
                    <input
                      id="drawer-exclusive-group"
                      type="text"
                      disabled={readOnly}
                      list="drawer-exclusive-groups-datalist"
                      value={draftExclusiveGroup}
                      onChange={(e) => setDraftExclusiveGroup(e.target.value)}
                      placeholder="z.B. KI-Fokus (nur 1 Projekt je Gruppe aktiv)"
                      className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-xs text-slate-800 focus:outline-none focus:border-blue-500 disabled:opacity-60"
                    />
                    <datalist id="drawer-exclusive-groups-datalist">
                      {existingExclusiveGroups.map((g) => (
                        <option key={g} value={g} />
                      ))}
                    </datalist>
                  </div>
                </div>
              </div>

              {/* CAB Reason / Note */}
              <div className="space-y-1.5">
                <label
                  htmlFor="drawer-cab-reason"
                  className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-600"
                >
                  <MessageSquare className="w-3.5 h-3.5 text-slate-500" />
                  CAB-Begründung / Notiz
                </label>
                <textarea
                  id="drawer-cab-reason"
                  rows={4}
                  disabled={readOnly}
                  value={draftCabReason}
                  onChange={(e) => setDraftCabReason(e.target.value)}
                  placeholder="Optionale Begründung für CAB-Protokoll & Jira-Übergabe..."
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-xs text-slate-800 focus:outline-none focus:border-blue-500 disabled:opacity-60"
                />
              </div>

              {governanceWarnings.length > 0 && (
                <div className="space-y-1.5">
                  <span className="block text-[11px] font-bold uppercase tracking-wider text-slate-600">
                    Aktive Governance-Hinweise
                  </span>
                  {governanceWarnings.map((w, idx) => (
                    <div
                      key={idx}
                      className={`p-2.5 rounded-lg border flex flex-wrap items-center justify-between gap-2 ${
                        w.severity === 'error'
                          ? 'bg-red-50 text-red-700 border-red-200'
                          : 'bg-violet-50 text-violet-800 border-violet-200'
                      }`}
                    >
                      <span className="inline-flex items-center gap-1.5 font-medium">
                        {w.kind === 'deadline' ? (
                          <Flag className="w-3.5 h-3.5 shrink-0" />
                        ) : (
                          <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                        )}
                        {w.message}
                      </span>
                      {!readOnly && w.kind === 'exclusive' && onPauseExclusivePeers && (
                        <button
                          type="button"
                          onClick={() => onPauseExclusivePeers(project)}
                          className="px-2 py-1 rounded bg-white border border-violet-300 text-violet-800 hover:bg-violet-100 text-[11px] font-semibold"
                        >
                          Andere Option pausieren
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          ) : (
            <div className="space-y-5">
              {/* Status Switcher */}
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <span className="block text-[11px] font-bold uppercase tracking-wider text-slate-600">
                    Sofort-Aktionen · Status
                  </span>
                  <span className="text-[10px] font-medium text-emerald-700 bg-emerald-50 border border-emerald-200 px-1.5 py-0.5 rounded">
                    Wirkt sofort · mit Strg+Z rückgängig
                  </span>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {(
                    [
                      { id: 'active', label: 'Aktiv', activeCls: 'bg-emerald-600 text-white border-emerald-600' },
                      { id: 'paused', label: 'Pausiert', activeCls: 'bg-amber-500 text-white border-amber-500' },
                      { id: 'stopped', label: 'Gestoppt', activeCls: 'bg-rose-600 text-white border-rose-600' },
                      { id: 'completed', label: 'Abgeschlossen', activeCls: 'bg-slate-700 text-white border-slate-700' }
                    ] as const
                  ).map((item) => {
                    const isCurrent = displayStatus === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        disabled={readOnly || isCurrent}
                        onClick={() => onChangeStatus(project.id, item.id)}
                        className={`px-3 py-2 rounded-lg border text-xs font-semibold transition-colors ${
                          isCurrent
                            ? item.activeCls
                            : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                        } disabled:cursor-default`}
                      >
                        {item.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Dates & Shift */}
              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-3">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-600">
                    <Calendar className="w-3.5 h-3.5 text-slate-500" />
                    Zeitraum
                  </span>
                  {project.originalStartDate && project.originalEndDate && (
                    <span className="text-[11px] text-slate-500 tabular-nums">
                      Original: {formatDateDE(project.originalStartDate)} –{' '}
                      {formatDateDE(project.originalEndDate)}
                    </span>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <label className="block text-[11px] font-semibold text-slate-600">
                    Startdatum
                    <input
                      type="date"
                      disabled={readOnly || isCompleted}
                      value={schedStart}
                      onChange={(e) => setSchedStart(e.target.value)}
                      className="mt-1 w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-xs text-slate-800 disabled:opacity-60"
                    />
                  </label>
                  <label className="block text-[11px] font-semibold text-slate-600">
                    Enddatum
                    <input
                      type="date"
                      disabled={readOnly || isCompleted}
                      value={schedEnd}
                      onChange={(e) => setSchedEnd(e.target.value)}
                      className="mt-1 w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-xs text-slate-800 disabled:opacity-60"
                    />
                  </label>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  <span className="text-[11px] text-slate-600 tabular-nums">
                    {schedStart && schedEnd && !schedValid ? (
                      <span className="text-red-600 font-semibold">
                        Enddatum muss ≥ Startdatum sein
                      </span>
                    ) : schedValid ? (
                      `${diffDaysInclusive(schedStart, schedEnd)} Tage`
                    ) : (
                      'Ungeplant (im Backlog)'
                    )}
                  </span>

                  {!readOnly && !isCompleted && (
                    <div className="flex flex-wrap items-center gap-1.5">
                      {isScheduled && (
                        <>
                          <button
                            type="button"
                            onClick={() => onShiftMonths(project.id, -1)}
                            title="Sofort 1 Monat vorziehen"
                            className="inline-flex items-center px-2 py-1 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 text-slate-700 font-semibold text-[11px]"
                          >
                            <ChevronLeft className="w-3 h-3" />
                            1M (sofort)
                          </button>
                          <button
                            type="button"
                            onClick={() => onShiftMonths(project.id, 1)}
                            title="Sofort 1 Monat nach hinten schieben"
                            className="inline-flex items-center px-2 py-1 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 text-slate-700 font-semibold text-[11px]"
                          >
                            1M (sofort)
                            <ChevronRight className="w-3 h-3" />
                          </button>
                        </>
                      )}
                      {schedChanged && schedValid && (
                        <span className="text-[10px] font-semibold text-amber-800 bg-amber-50 border border-amber-200 px-2 py-1 rounded-md">
                          Über „Änderungen speichern“ übernehmen
                        </span>
                      )}
                    </div>
                  )}
                </div>
              </div>

              {/* Effort Profile */}
              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-2.5">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-slate-600">
                    Aufwandsprofil
                  </span>
                  <span className="text-[10px] text-slate-500">
                    Wird beim Speichern übernommen (Fußleiste)
                  </span>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {(
                    [
                      { id: 'linear', label: 'Linear', desc: 'Gleichmäßig verteilt' },
                      { id: 'frontloaded', label: 'Frontloaded', desc: 'Schwerpunkt Anfang' },
                      { id: 'backloaded', label: 'Backloaded', desc: 'Schwerpunkt Ende' },
                      { id: 'bell', label: 'Glockenkurve', desc: 'Spitze in der Mitte' }
                    ] as const
                  ).map((prof) => {
                    const active = draftEffortProfile === prof.id;
                    return (
                      <button
                        key={prof.id}
                        type="button"
                        disabled={readOnly}
                        onClick={() => setDraftEffortProfile(prof.id)}
                        className={`p-2 rounded-lg border text-left transition-colors ${
                          active
                            ? 'bg-blue-50 border-blue-400 text-blue-900'
                            : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                        } disabled:opacity-60`}
                      >
                        <div className="text-xs font-bold">{prof.label}</div>
                        <div className="text-[10px] text-slate-500 mt-0.5">
                          {prof.desc}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Dependencies & Conflicts */}
              <div className="space-y-2">
                <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-600">
                  <GitBranch className="w-3.5 h-3.5 text-slate-500" />
                  Abhängigkeiten ({project.dependencies.length})
                </span>
                {project.dependencies.length === 0 ? (
                  <p className="text-slate-500">Keine Blocker-Abhängigkeiten hinterlegt.</p>
                ) : (
                  <div className="flex flex-wrap gap-1.5">
                    {project.dependencies.map((dep) => (
                      <span
                        key={dep}
                        className="font-mono text-[11px] px-2 py-0.5 rounded bg-slate-100 border border-slate-200 text-slate-700"
                      >
                        {dep}
                      </span>
                    ))}
                  </div>
                )}

                {conflicts.length > 0 && (
                  <div className="space-y-1.5 pt-1">
                    {conflicts.map((c, idx) => (
                      <div
                        key={idx}
                        className={`p-2.5 rounded-lg border flex flex-wrap items-center justify-between gap-2 ${
                          c.severity === 'error'
                            ? 'bg-red-50 text-red-700 border-red-200'
                            : 'bg-amber-50 text-amber-800 border-amber-200'
                        }`}
                      >
                        <span className="inline-flex items-center gap-1.5 font-medium">
                          <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                          {c.reason}
                        </span>
                        {!readOnly &&
                          onResolveDependencyConflicts &&
                          c.reason.startsWith('Startet vor Ende') && (
                            <button
                              type="button"
                              onClick={() => onResolveDependencyConflicts(project.id)}
                              className="px-2 py-1 rounded bg-white border border-red-300 text-red-700 hover:bg-red-100 text-[11px] font-semibold"
                            >
                              Nachziehen
                            </button>
                          )}
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Move to Backlog & Revert */}
              {!readOnly && (isScheduled && !isCompleted || modified) && (
                <div className="pt-3 border-t border-slate-200 flex flex-wrap items-center gap-2">
                  {isScheduled && !isCompleted && (
                    <button
                      type="button"
                      onClick={() => {
                        onMoveToBacklog(project.id);
                      }}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-amber-50 hover:border-amber-200 hover:text-amber-800 text-slate-700 font-semibold"
                    >
                      <ArrowDownToLine className="w-3.5 h-3.5" />
                      Ins Backlog verschieben
                    </button>
                  )}
                  {modified && !project.isWhatIf && (
                    <button
                      type="button"
                      onClick={() => {
                        onRevertProject(project.id);
                        setDraftResetTick((t) => t + 1);
                      }}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-amber-50 hover:border-amber-200 hover:text-amber-800 text-slate-700 font-semibold"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      Auf Original zurücksetzen
                    </button>
                  )}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Footer */}
        <div
          className={`px-6 py-3.5 border-t shrink-0 transition-colors ${
            confirmDiscardOpen
              ? 'bg-amber-50 border-amber-300'
              : isDraftDirty
              ? 'bg-amber-50/70 border-amber-200'
              : 'bg-slate-50 border-slate-200'
          }`}
        >
          {confirmDiscardOpen ? (
            <div className="flex flex-wrap items-center justify-between gap-2.5 text-xs">
              <span className="font-semibold text-amber-900 inline-flex items-center gap-1.5">
                <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
                Ungespeicherte Änderungen verwerfen?
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setConfirmDiscardOpen(false)}
                  className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-xs font-semibold text-slate-700"
                >
                  Weiter bearbeiten
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setConfirmDiscardOpen(false);
                    onClose();
                  }}
                  className="px-3.5 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold shadow-sm"
                >
                  Verwerfen &amp; schließen
                </button>
              </div>
            </div>
          ) : (
            <div className="flex items-center justify-between gap-2.5">
              <span
                className={`text-[11px] ${
                  isDraftDirty ? 'text-amber-900 font-medium' : 'text-slate-500'
                }`}
              >
                {readOnly
                  ? 'Original-Ausgangsstand (schreibgeschützt)'
                  : schedChanged && !schedValid
                  ? 'Bitte gültigen Zeitraum wählen (Enddatum ≥ Startdatum).'
                  : isDraftDirty
                  ? 'Ungespeicherte Änderungen in diesem Panel — werden gemeinsam gespeichert.'
                  : 'Keine ungespeicherten Änderungen.'}
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={requestClose}
                  className="px-3.5 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 text-xs font-semibold text-slate-700"
                >
                  {readOnly ? 'Schließen' : 'Abbrechen'}
                </button>
                {!readOnly && (
                  <button
                    type="button"
                    disabled={!isDraftDirty || (schedChanged && !schedValid)}
                    onClick={handleSave}
                    className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 disabled:bg-slate-300 disabled:cursor-not-allowed text-white text-xs font-semibold shadow-sm"
                  >
                    {isDraftDirty && (
                      <span
                        className="w-1.5 h-1.5 rounded-full bg-amber-300"
                        title="Ungespeicherte Änderungen"
                      />
                    )}
                    Änderungen speichern
                  </button>
                )}
              </div>
            </div>
          )}
        </div>
      </aside>
    </div>
  );
};
