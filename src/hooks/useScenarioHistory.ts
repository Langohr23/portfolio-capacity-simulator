import { useCallback, useEffect, useReducer, useRef } from 'react';
import { ScenarioVariant } from '../types/portfolio';

export const MAX_HISTORY_STEPS = 30;

export interface ScenarioHistorySnapshot {
  scenarios: ScenarioVariant[];
  activeScenarioId: string;
  compareScenarioId: string | null;
}

export interface ScenarioHistoryEntry {
  label: string;
  snapshot: ScenarioHistorySnapshot;
}

export interface ScenarioHistoryState {
  past: ScenarioHistoryEntry[];
  present: ScenarioHistorySnapshot;
  future: ScenarioHistoryEntry[];
}

export type ScenarioHistoryAction =
  | {
      type: 'COMMIT';
      label: string;
      next:
        | ScenarioHistorySnapshot
        | ((prev: ScenarioHistorySnapshot) => ScenarioHistorySnapshot);
    }
  | {
      type: 'REPLACE_PRESENT';
      next:
        | ScenarioHistorySnapshot
        | ((prev: ScenarioHistorySnapshot) => ScenarioHistorySnapshot);
    }
  | { type: 'RESET'; initial: ScenarioHistorySnapshot }
  | { type: 'UNDO' }
  | { type: 'REDO' };

function snapshotsEqual(
  a: ScenarioHistorySnapshot,
  b: ScenarioHistorySnapshot
): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}

export function scenarioHistoryReducer(
  state: ScenarioHistoryState,
  action: ScenarioHistoryAction
): ScenarioHistoryState {
  switch (action.type) {
    case 'COMMIT': {
      const next =
        typeof action.next === 'function'
          ? action.next(state.present)
          : action.next;
      if (snapshotsEqual(state.present, next)) {
        return state;
      }
      const nextPast = [
        ...state.past,
        { label: action.label, snapshot: state.present }
      ];
      if (nextPast.length > MAX_HISTORY_STEPS) {
        nextPast.splice(0, nextPast.length - MAX_HISTORY_STEPS);
      }
      return {
        past: nextPast,
        present: next,
        future: []
      };
    }

    case 'REPLACE_PRESENT': {
      const next =
        typeof action.next === 'function'
          ? action.next(state.present)
          : action.next;
      if (snapshotsEqual(state.present, next)) {
        return state;
      }
      return {
        ...state,
        present: next
      };
    }

    case 'RESET': {
      return {
        past: [],
        present: action.initial,
        future: []
      };
    }

    case 'UNDO': {
      if (state.past.length === 0) return state;
      const previous = state.past[state.past.length - 1];
      const nextPast = state.past.slice(0, -1);
      return {
        past: nextPast,
        present: previous.snapshot,
        future: [
          { label: previous.label, snapshot: state.present },
          ...state.future
        ]
      };
    }

    case 'REDO': {
      if (state.future.length === 0) return state;
      const nextEntry = state.future[0];
      const nextFuture = state.future.slice(1);
      return {
        past: [
          ...state.past,
          { label: nextEntry.label, snapshot: state.present }
        ],
        present: nextEntry.snapshot,
        future: nextFuture
      };
    }

    default:
      return state;
  }
}

export function isEditableEventTarget(target: EventTarget | null): boolean {
  if (!target || typeof target !== 'object') return false;
  const el = target as {
    tagName?: unknown;
    isContentEditable?: unknown;
  };
  if (el.isContentEditable === true) return true;
  if (typeof el.tagName === 'string') {
    const tag = el.tagName.toUpperCase();
    return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';
  }
  return false;
}

export interface UseScenarioHistoryOptions {
  keyboardEnabled?: boolean;
  onUndoOrRedo?: () => void;
}

export function useScenarioHistory(
  initialSnapshot: ScenarioHistorySnapshot,
  options?: UseScenarioHistoryOptions
) {
  const [state, dispatch] = useReducer(
    scenarioHistoryReducer,
    initialSnapshot,
    (init): ScenarioHistoryState => ({
      past: [],
      present: init,
      future: []
    })
  );

  const onUndoOrRedoRef = useRef(options?.onUndoOrRedo);
  onUndoOrRedoRef.current = options?.onUndoOrRedo;

  const canUndo = state.past.length > 0;
  const canRedo = state.future.length > 0;
  const undoLabel = canUndo ? state.past[state.past.length - 1].label : null;
  const redoLabel = canRedo ? state.future[0].label : null;

  const commit = useCallback(
    (
      label: string,
      next:
        | ScenarioHistorySnapshot
        | ((prev: ScenarioHistorySnapshot) => ScenarioHistorySnapshot)
    ) => {
      dispatch({ type: 'COMMIT', label, next });
    },
    []
  );

  const replacePresent = useCallback(
    (
      next:
        | ScenarioHistorySnapshot
        | ((prev: ScenarioHistorySnapshot) => ScenarioHistorySnapshot)
    ) => {
      dispatch({ type: 'REPLACE_PRESENT', next });
    },
    []
  );

  const resetHistory = useCallback((initial: ScenarioHistorySnapshot) => {
    dispatch({ type: 'RESET', initial });
  }, []);

  const undo = useCallback(() => {
    dispatch({ type: 'UNDO' });
    onUndoOrRedoRef.current?.();
  }, []);

  const redo = useCallback(() => {
    dispatch({ type: 'REDO' });
    onUndoOrRedoRef.current?.();
  }, []);

  const keyboardEnabled = options?.keyboardEnabled !== false;

  useEffect(() => {
    if (!keyboardEnabled || typeof window === 'undefined') return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (isEditableEventTarget(e.target)) return;
      if (!(e.ctrlKey || e.metaKey) || e.altKey) return;
      const key = e.key.toLowerCase();
      if (key === 'z' && !e.shiftKey) {
        if (state.past.length === 0) return;
        e.preventDefault();
        undo();
      } else if (key === 'y' || (key === 'z' && e.shiftKey)) {
        if (state.future.length === 0) return;
        e.preventDefault();
        redo();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [keyboardEnabled, state.past.length, state.future.length, undo, redo]);

  return {
    scenarios: state.present.scenarios,
    activeScenarioId: state.present.activeScenarioId,
    compareScenarioId: state.present.compareScenarioId,
    canUndo,
    canRedo,
    undoLabel,
    redoLabel,
    commit,
    replacePresent,
    resetHistory,
    undo,
    redo
  };
}
