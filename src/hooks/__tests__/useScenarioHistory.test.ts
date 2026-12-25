import { describe, expect, it } from 'vitest';
import {
  MAX_HISTORY_STEPS,
  ScenarioHistorySnapshot,
  ScenarioHistoryState,
  isEditableEventTarget,
  scenarioHistoryReducer
} from '../useScenarioHistory';

function makeSnapshot(shift: number, compareId: string | null = null): ScenarioHistorySnapshot {
  return {
    scenarios: [
      {
        id: 'base-case',
        name: 'Base Case',
        color: '#2563eb',
        overrides:
          shift === 0
            ? {}
            : {
                p1: { shiftMonths: shift }
              },
        appliedChangeIds: []
      }
    ],
    activeScenarioId: 'base-case',
    compareScenarioId: compareId
  };
}

function createInitialState(): ScenarioHistoryState {
  return {
    past: [],
    present: makeSnapshot(0),
    future: []
  };
}

describe('useScenarioHistory reducer & helpers', () => {
  it('commits, undoes, redoes and clears future on new commit', () => {
    let state = createInitialState();

    state = scenarioHistoryReducer(state, {
      type: 'COMMIT',
      label: 'PRJ-1 +1 Mon.',
      next: makeSnapshot(1)
    });
    expect(state.past).toHaveLength(1);
    expect(state.past[0].label).toBe('PRJ-1 +1 Mon.');
    expect(state.present.scenarios[0].overrides.p1?.shiftMonths).toBe(1);
    expect(state.future).toHaveLength(0);

    state = scenarioHistoryReducer(state, {
      type: 'COMMIT',
      label: 'PRJ-1 +2 Mon.',
      next: makeSnapshot(2)
    });
    expect(state.past).toHaveLength(2);

    // Undo once
    state = scenarioHistoryReducer(state, { type: 'UNDO' });
    expect(state.present.scenarios[0].overrides.p1?.shiftMonths).toBe(1);
    expect(state.past).toHaveLength(1);
    expect(state.future).toHaveLength(1);
    expect(state.future[0].label).toBe('PRJ-1 +2 Mon.');

    // Redo once
    state = scenarioHistoryReducer(state, { type: 'REDO' });
    expect(state.present.scenarios[0].overrides.p1?.shiftMonths).toBe(2);
    expect(state.past).toHaveLength(2);
    expect(state.future).toHaveLength(0);

    // Undo twice, then new commit clears future
    state = scenarioHistoryReducer(state, { type: 'UNDO' });
    state = scenarioHistoryReducer(state, { type: 'UNDO' });
    expect(state.present.scenarios[0].overrides).toEqual({});
    expect(state.future).toHaveLength(2);

    state = scenarioHistoryReducer(state, {
      type: 'COMMIT',
      label: 'PRJ-1 +5 Mon.',
      next: makeSnapshot(5)
    });
    expect(state.past).toHaveLength(1);
    expect(state.future).toHaveLength(0);
    expect(state.present.scenarios[0].overrides.p1?.shiftMonths).toBe(5);
  });

  it('treats identical snapshots as no-op commits', () => {
    const initial = createInitialState();
    const next = scenarioHistoryReducer(initial, {
      type: 'COMMIT',
      label: 'No change',
      next: makeSnapshot(0)
    });
    expect(next).toBe(initial);
  });

  it('caps past stack at MAX_HISTORY_STEPS', () => {
    let state = createInitialState();
    for (let i = 1; i <= MAX_HISTORY_STEPS + 10; i += 1) {
      state = scenarioHistoryReducer(state, {
        type: 'COMMIT',
        label: `Step ${i}`,
        next: makeSnapshot(i)
      });
    }
    expect(state.past).toHaveLength(MAX_HISTORY_STEPS);
    expect(state.past[0].label).toBe('Step 11');
    expect(state.past[state.past.length - 1].label).toBe(
      `Step ${MAX_HISTORY_STEPS + 10}`
    );
  });

  it('preserves past and future on REPLACE_PRESENT and clears them on RESET', () => {
    let state = createInitialState();
    state = scenarioHistoryReducer(state, {
      type: 'COMMIT',
      label: 'Shift 1',
      next: makeSnapshot(1)
    });
    state = scenarioHistoryReducer(state, {
      type: 'COMMIT',
      label: 'Shift 2',
      next: makeSnapshot(2)
    });
    state = scenarioHistoryReducer(state, { type: 'UNDO' });

    const replaced = scenarioHistoryReducer(state, {
      type: 'REPLACE_PRESENT',
      next: makeSnapshot(1, 'other-scenario')
    });
    expect(replaced.past).toHaveLength(1);
    expect(replaced.future).toHaveLength(1);
    expect(replaced.present.compareScenarioId).toBe('other-scenario');

    const reset = scenarioHistoryReducer(replaced, {
      type: 'RESET',
      initial: makeSnapshot(0)
    });
    expect(reset.past).toHaveLength(0);
    expect(reset.future).toHaveLength(0);
    expect(reset.present.scenarios[0].overrides).toEqual({});
  });

  it('ignores editable event targets for keyboard shortcuts', () => {
    expect(
      isEditableEventTarget({ tagName: 'INPUT' } as unknown as EventTarget)
    ).toBe(true);
    expect(
      isEditableEventTarget({ tagName: 'textarea' } as unknown as EventTarget)
    ).toBe(true);
    expect(
      isEditableEventTarget({ tagName: 'SELECT' } as unknown as EventTarget)
    ).toBe(true);
    expect(
      isEditableEventTarget({
        tagName: 'DIV',
        isContentEditable: true
      } as unknown as EventTarget)
    ).toBe(true);
    expect(
      isEditableEventTarget({ tagName: 'BUTTON' } as unknown as EventTarget)
    ).toBe(false);
    expect(isEditableEventTarget(null)).toBe(false);
  });
});
