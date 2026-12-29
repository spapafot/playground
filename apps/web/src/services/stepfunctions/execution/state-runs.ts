import type { ExecutionEvent } from '../stepfunctions-types';

export type StateRunStatus = 'IN_PROGRESS' | 'SUCCEEDED' | 'CAUGHT_ERROR' | 'FAILED' | 'CANCELED';

/** One turn of a state: a Map or a loop enters the same state several times. */
export interface StateRun {
  /** The ID of the event that entered the state. */
  id: number;
  name: string;
  /** For example "Task". */
  type: string;
  status: StateRunStatus;
  enteredAt: string | null;
  exitedAt: string | null;
  input: string | null;
  output: string | null;
  error: string | null;
  cause: string | null;
  /** What the state assigned with "Assign", as JSON texts by the name of the variable. */
  variables: Record<string, unknown> | null;
  /** The details of the last call that a task made, with its `resource` and `parameters`. */
  call: Record<string, unknown> | null;
  events: ExecutionEvent[];
}

/** How far a state is. A retry takes a failed one back to "called". */
type Progress = 'entered' | 'called' | 'started' | 'failed' | 'succeeded' | 'aborted' | 'exited';

interface OpenRun extends StateRun {
  progress: Progress;
  /** The Map or Parallel state around this run went on without it, so nothing takes it up again. */
  isClosed: boolean;
}

const ENTERED_PATTERN = /^([A-Z][a-z]+)StateEntered$/;
const EXITED_PATTERN = /^[A-Z][a-z]+StateExited$/;
const ABORTED_PATTERN = /^([A-Z][a-z]+)StateAborted$/;
const CONTAINER_PATTERN = /^(Map|Parallel)State(Started|Succeeded|Failed)$/;
const CALL_PATTERN = /^(?:Task|LambdaFunction|Activity)(\w+)$/;
const ITERATION_END_PATTERN = /^MapIteration(?:Succeeded|Failed|Aborted)$/;
const TASK_FAILURES = new Set([
  'Failed',
  'TimedOut',
  'ScheduleFailed',
  'StartFailed',
  'SubmitFailed',
]);

/** What a task has to have reached before each of its events. */
const PROGRESS_BEFORE_CALL_EVENT: Record<string, readonly Progress[]> = {
  Scheduled: ['entered', 'failed'],
  ScheduleFailed: ['entered', 'called', 'failed'],
  Started: ['called'],
  StartFailed: ['called'],
  Submitted: ['started'],
  SubmitFailed: ['started'],
  Succeeded: ['started', 'called'],
  Failed: ['started', 'called'],
  TimedOut: ['started', 'called'],
};

function textOf(details: Record<string, unknown>, member: string): string | null {
  const value = details[member];
  return typeof value === 'string' ? value : null;
}

function recordOf(value: unknown): Record<string, unknown> | null {
  return typeof value === 'object' && value !== null ? (value as Record<string, unknown>) : null;
}

// The language level of the project, ES2022, does not have Array.prototype.findLast
function findLast<Item>(
  items: readonly Item[],
  matches: (item: Item) => boolean,
): Item | undefined {
  return [...items].reverse().find(matches);
}

function isOpen({ progress, isClosed }: OpenRun): boolean {
  return !isClosed && progress !== 'exited' && progress !== 'aborted';
}

/** The state holds other states, which have rows of their own. */
export function isContainer({ type }: StateRun): boolean {
  return type === 'Map' || type === 'Parallel';
}

function lastEventId({ events, id }: OpenRun): number {
  return events.at(-1)?.id ?? id;
}

/** Forgets the error of the try before. */
function tryAgain(run: OpenRun, progress: Progress): void {
  run.progress = progress;
  run.error = null;
  run.cause = null;
}

function fail(run: OpenRun, details: Record<string, unknown>): void {
  run.progress = 'failed';
  run.error = textOf(details, 'error');
  run.cause = textOf(details, 'cause');
}

/**
 * Follows the events of an execution, in the order of their IDs and from the first one on.
 *
 * Most events of a task do not name its state, and `previousEventId` does not help: the emulator
 * writes the ID of the event before, also between the branches of a Parallel state. So an event
 * goes to the state that waits for such an event, and the one that waits longest when there are
 * several. The emulator writes the events of simultaneous states in the same order.
 *
 * A retry, a catch and a redrive of a Map or Parallel state leave the states in it behind without
 * an exit. Only a redrive outside of them takes a state up again.
 */
class RunCollector {
  readonly runs: OpenRun[] = [];
  readonly runByEventId = new Map<number, OpenRun>();
  private readonly events: readonly ExecutionEvent[];
  /** The last redrive so far, and when the execution had ended before it. */
  private redrive: { id: number; endedAt: string | null } = { id: 0, endedAt: null };

  constructor(events: readonly ExecutionEvent[]) {
    this.events = events;
    events.forEach((event, index) => {
      const run = this.follow(event, index);
      if (!run) return;
      run.events.push(event);
      this.runByEventId.set(event.id, run);
    });
  }

  private follow(event: ExecutionEvent, index: number): OpenRun | undefined {
    const { type, details } = event;
    if (type === 'ExecutionRedriven') {
      this.redrive = { id: event.id, endedAt: this.events[index - 1]?.timestamp ?? null };
      return undefined;
    }
    const enteredType = ENTERED_PATTERN.exec(type)?.[1];
    if (enteredType) return this.enter(event, enteredType);
    if (EXITED_PATTERN.test(type)) return this.exit(event);
    const abortedType = ABORTED_PATTERN.exec(type)?.[1];
    if (abortedType) return this.abort(abortedType);
    if (ITERATION_END_PATTERN.test(type)) return this.endIteration(details);
    if (type === 'EvaluationFailed') return this.failNamed(textOf(details, 'state'), details);
    const container = CONTAINER_PATTERN.exec(type);
    if (container)
      return this.followContainer(container[1] ?? '', container[2] ?? '', event, index);
    const step = CALL_PATTERN.exec(type)?.[1];
    if (step && step in PROGRESS_BEFORE_CALL_EVENT) return this.followCall(step, event, index);
    if (type === 'MapIterationStarted') return this.mapOf(details);
    return type.startsWith('MapRun') ? this.lastOpen('Map') : undefined;
  }

  private openRuns(type: string): OpenRun[] {
    return this.runs.filter((run) => run.type === type && isOpen(run));
  }

  private lastOpen(type: string): OpenRun | undefined {
    return this.openRuns(type).at(-1);
  }

  private mapOf(details: Record<string, unknown>): OpenRun | undefined {
    return this.openByName(textOf(details, 'name')) ?? this.lastOpen('Map');
  }

  private openByName(name: string | null): OpenRun | undefined {
    return findLast(this.runs, (run) => run.name === name && isOpen(run));
  }

  private enter({ id, timestamp, details }: ExecutionEvent, type: string): OpenRun {
    const name = textOf(details, 'name') ?? '';
    const redriven = findLast(
      this.runs,
      (run) => run.name === name && !run.isClosed && this.isLeftByRedrive(run),
    );
    if (redriven) {
      tryAgain(redriven, 'entered');
      return redriven;
    }
    const run: OpenRun = {
      id,
      name,
      type,
      status: 'IN_PROGRESS',
      progress: 'entered',
      isClosed: false,
      enteredAt: timestamp,
      exitedAt: null,
      input: textOf(details, 'input'),
      output: null,
      error: null,
      cause: null,
      variables: null,
      call: null,
      events: [],
    };
    this.runs.push(run);
    return run;
  }

  /** The execution ended while the state was open, and the redrive has not reached it yet. */
  private isLeftByRedrive(run: OpenRun): boolean {
    return run.progress !== 'exited' && lastEventId(run) < this.redrive.id;
  }

  /** The states in a Map or Parallel state that starts again or that left with a caught error. */
  private closeInside(container: OpenRun): void {
    for (const run of this.runs) {
      if (run.id <= container.id || run.isClosed) continue;
      const hasStopped = run.progress === 'failed' || run.progress === 'aborted';
      if (!hasStopped && !this.isLeftByRedrive(run)) continue;
      run.isClosed = true;
      if (hasStopped) continue;
      run.progress = 'aborted';
      run.exitedAt = this.redrive.endedAt;
    }
  }

  private exit({ timestamp, details }: ExecutionEvent): OpenRun | undefined {
    const run = this.openByName(textOf(details, 'name'));
    if (!run) return undefined;
    run.status = run.progress === 'failed' ? 'CAUGHT_ERROR' : 'SUCCEEDED';
    if (run.status === 'CAUGHT_ERROR' && isContainer(run)) this.closeInside(run);
    run.progress = 'exited';
    run.exitedAt = timestamp;
    run.output = textOf(details, 'output');
    run.variables = recordOf(details.assignedVariables);
    return run;
  }

  /** The event does not name the state. A state that failed on its own was not aborted. */
  private abort(type: string): OpenRun | undefined {
    const open = this.openRuns(type);
    const run = open.find(({ progress }) => progress !== 'failed') ?? open[0];
    if (run && run.progress !== 'failed') run.progress = 'aborted';
    return run;
  }

  private endIteration(details: Record<string, unknown>): OpenRun | undefined {
    const map = this.mapOf(details);
    if (!map) return undefined;
    for (const run of this.runs) {
      if (run.id > map.id && run.progress === 'failed') run.isClosed = true;
    }
    return map;
  }

  private failNamed(name: string | null, details: Record<string, unknown>): OpenRun | undefined {
    const run = this.openByName(name);
    if (run) fail(run, details);
    return run;
  }

  /** The state that the next event leaves: it tells which of several the present event is about. */
  private nextExit(index: number, candidates: readonly OpenRun[]): OpenRun | undefined {
    const next = this.events[index + 1];
    if (!next || !EXITED_PATTERN.test(next.type)) return undefined;
    const name = textOf(next.details, 'name');
    return candidates.find((run) => run.name === name);
  }

  private followContainer(
    type: string,
    step: string,
    { details }: ExecutionEvent,
    index: number,
  ): OpenRun | undefined {
    const open = this.openRuns(type);
    if (step === 'Started') {
      const run = open.find(({ progress }) => progress === 'entered') ?? open.at(-1);
      if (!run) return undefined;
      this.closeInside(run);
      tryAgain(run, 'started');
      return run;
    }
    const run = this.nextExit(index, open) ?? open.at(-1);
    if (!run) return undefined;
    if (step === 'Failed') fail(run, details);
    else run.progress = 'succeeded';
    return run;
  }

  private followCall(step: string, event: ExecutionEvent, index: number): OpenRun | undefined {
    const open = this.openRuns('Task');
    const waiting = open
      .filter(({ progress }) => PROGRESS_BEFORE_CALL_EVENT[step]?.includes(progress))
      .sort((first, second) => lastEventId(first) - lastEventId(second));
    // The first event after a redrive points at the state that it takes up
    const redriven =
      event.previousEventId < event.id - 1
        ? this.runByEventId.get(event.previousEventId)
        : undefined;
    const run =
      (redriven && open.includes(redriven) ? redriven : undefined) ??
      this.nextExit(index, waiting) ??
      waiting[0];
    if (!run) return undefined;
    if (TASK_FAILURES.has(step)) fail(run, event.details);
    else if (step === 'Scheduled') {
      tryAgain(run, 'called');
      run.call = event.details;
    } else if (step === 'Succeeded') run.progress = 'succeeded';
    else run.progress = 'started';
    return run;
  }
}

/** The last event that ended the execution, unless a redrive took it up again. */
function findEnd(events: readonly ExecutionEvent[]): ExecutionEvent | undefined {
  return findLast(events, ({ type }) =>
    /^Execution(?:Succeeded|Failed|Aborted|TimedOut|Redriven)$/.test(type),
  );
}

/** The status of the states that never left, which only the end of the execution decides. */
function settle(runs: readonly OpenRun[], end: ExecutionEvent | undefined): void {
  const hasEnded = end !== undefined && end.type !== 'ExecutionRedriven';
  const unfinished = runs.filter(({ progress }) => progress !== 'exited');
  const isFailed = end?.type === 'ExecutionFailed';
  // An error outside of a task comes only with the end. It is about the state entered last.
  const hasKnownFailure = unfinished.some(
    ({ progress, isClosed }) => progress === 'failed' && !isClosed,
  );
  if (isFailed && !hasKnownFailure) {
    const failing = findLast(
      unfinished,
      ({ progress, isClosed }) => progress !== 'aborted' && !isClosed,
    );
    if (failing) fail(failing, end.details);
  }
  for (const run of unfinished) {
    if (run.progress === 'aborted') run.status = 'CANCELED';
    else if (run.progress === 'failed' && (hasEnded || run.isClosed)) run.status = 'FAILED';
    else if (!hasEnded) run.status = 'IN_PROGRESS';
    else if (end.type === 'ExecutionSucceeded') run.status = 'SUCCEEDED';
    else run.status = isFailed && isContainer(run) ? 'FAILED' : 'CANCELED';
    if (run.status !== 'IN_PROGRESS') {
      const hasOwnEnd = run.progress === 'failed' || run.progress === 'aborted';
      run.exitedAt ??= hasOwnEnd || !end ? lastTimeOf(run) : end.timestamp;
    }
  }
}

function lastTimeOf({ events, enteredAt }: OpenRun): string | null {
  return events.at(-1)?.timestamp ?? enteredAt;
}

export interface StateRuns {
  runs: StateRun[];
  /** The state that each event belongs to. */
  runByEventId: ReadonlyMap<number, StateRun>;
}

/**
 * The states that an execution went through, from its events. The events can be the first part of
 * the history only: states that are still open in it then read "In progress".
 */
export function collectStateRuns(events: readonly ExecutionEvent[]): StateRuns {
  const { runs, runByEventId } = new RunCollector(events);
  settle(runs, findEnd(events));
  return { runs, runByEventId };
}

/** Step Functions counts the start, the end and each state that was entered. */
export function countTransitions(events: readonly ExecutionEvent[]): number {
  return events.filter(
    ({ type }) =>
      ENTERED_PATTERN.test(type) ||
      /^Execution(?:Started|Succeeded|Failed|Aborted|TimedOut)$/.test(type),
  ).length;
}
