import { parseExactJson } from '../../../utils/json';

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** The part of a workflow that has states of its own: the workflow, a branch or an iterator. */
function findIn(workflow: unknown, stateName: string): unknown {
  if (!isRecord(workflow) || !isRecord(workflow.States)) return undefined;
  if (Object.hasOwn(workflow.States, stateName)) return workflow.States[stateName];
  for (const state of Object.values(workflow.States)) {
    if (!isRecord(state)) continue;
    const branches: unknown[] = Array.isArray(state.Branches) ? state.Branches : [];
    for (const inner of [...branches, state.ItemProcessor, state.Iterator]) {
      const found = findIn(inner, stateName);
      if (found !== undefined) return found;
    }
  }
  return undefined;
}

/**
 * The definition of one state as JSON text, also of a state inside a Parallel or a Map. A name
 * can be used only once in a state machine.
 */
export function stateDefinition(definition: string, stateName: string): string | null {
  try {
    const state = findIn(parseExactJson(definition), stateName);
    return state === undefined ? null : JSON.stringify(state, null, 2);
  } catch {
    return null;
  }
}
