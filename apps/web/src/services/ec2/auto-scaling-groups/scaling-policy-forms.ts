import {
  ALB_REQUEST_COUNT_METRIC,
  createTargetTrackingDraft,
  optionalSecondsError,
  parseWholeNumber,
  policyNameError,
  WHOLE_NUMBER_ERROR,
  type TargetTrackingDraft,
} from './asg-forms';
import { alarmFiresBelow, roundBound } from './asg-format';
import type {
  AdjustmentType,
  MetricAggregationType,
  ScalingAlarmOption,
  ScalingPolicySummary,
  SimplePolicyChanges,
  SimplePolicyInput,
  StepPolicyChanges,
  StepPolicyInput,
  TargetGroupOption,
  TargetTrackingMetricType,
} from './auto-scaling-groups-types';

const DEFAULT_WAIT_SECONDS = '300';
const DEFAULT_ADJUSTMENT = '1';
const DEFAULT_METRIC_AGGREGATION: MetricAggregationType = 'Average';
export const MAX_STEP_COUNT = 20;

const POSITIVE_NUMBER_ERROR = 'Enter a whole number of 1 or more.';
const BOUND_NUMBER_ERROR = 'Enter a number, or leave the bound empty.';

export type ScalingAction = 'add' | 'remove' | 'set';
export type CapacityUnit = 'capacity-units' | 'percent';

/** A step starts where the one before it ends, so the steps never leave a gap. */
export interface StepDraft {
  key: number;
  /** A value of the metric; empty for no upper bound. */
  upperBound: string;
  adjustment: string;
}

/** Simple and step scaling: an alarm runs the policy. */
export interface AlarmPolicyDraft {
  policyName: string;
  alarmName: string | null;
  /** The threshold of the alarm: the API takes bounds as distances from it. */
  threshold: number;
  action: ScalingAction;
  unit: CapacityUnit;
  /** Simple scaling only. */
  adjustment: string;
  /** With percent: add or remove at least this many instances; empty for no minimum. */
  minAdjustmentMagnitude: string;
  cooldown: string;
  /** Lower bound of the first step; empty for none. */
  lowestBound: string;
  steps: StepDraft[];
  instanceWarmup: string;
  /** Not in the form: only a new policy sends it. */
  metricAggregationType: MetricAggregationType;
}

export interface AlarmPolicyErrors {
  policyName?: string;
  alarmName?: string;
  adjustment?: string;
  minAdjustmentMagnitude?: string;
  cooldown?: string;
  instanceWarmup?: string;
  /** One entry per step. */
  steps: Array<string | undefined>;
}

export type AlarmPolicyType = 'SimpleScaling' | 'StepScaling';

function parseNumber(text: string): number | null {
  const value = Number(text.trim());
  return text.trim() !== '' && Number.isFinite(value) ? value : null;
}

function defaultBounds(
  alarm: ScalingAlarmOption,
  adjustment: string,
): Pick<AlarmPolicyDraft, 'lowestBound' | 'steps'> {
  const threshold = String(alarm.threshold ?? 0);
  const isBelow = alarmFiresBelow(alarm);
  return {
    lowestBound: isBelow ? '' : threshold,
    steps: [{ key: 0, upperBound: isBelow ? threshold : '', adjustment }],
  };
}

export function createAlarmPolicyDraft(): AlarmPolicyDraft {
  return {
    policyName: '',
    alarmName: null,
    threshold: 0,
    action: 'add',
    unit: 'capacity-units',
    adjustment: DEFAULT_ADJUSTMENT,
    minAdjustmentMagnitude: '',
    cooldown: DEFAULT_WAIT_SECONDS,
    lowestBound: '',
    steps: [{ key: 0, upperBound: '', adjustment: DEFAULT_ADJUSTMENT }],
    instanceWarmup: DEFAULT_WAIT_SECONDS,
    metricAggregationType: DEFAULT_METRIC_AGGREGATION,
  };
}

function shiftBound(text: string, distance: number): string {
  const value = parseNumber(text);
  return value === null ? text : String(roundBound(value + distance));
}

/** Turns the steps around the threshold: "10 above it" becomes "10 below it". */
function withMirroredSteps(draft: AlarmPolicyDraft): AlarmPolicyDraft {
  const mirror = (text: string) => {
    const value = parseNumber(text);
    return value === null ? text : String(roundBound(2 * draft.threshold - value));
  };
  const lowerBounds = [draft.lowestBound, ...draft.steps.map((step) => step.upperBound)];
  return {
    ...draft,
    lowestBound: mirror(draft.steps.at(-1)?.upperBound ?? ''),
    steps: draft.steps
      .map((step, index) => ({ ...step, upperBound: mirror(lowerBounds[index] ?? '') }))
      .reverse(),
  };
}

/** Whether the steps cover only values on the side of the threshold where the alarm is silent. */
function isOnSilentSide(draft: AlarmPolicyDraft, alarm: ScalingAlarmOption): boolean {
  if (alarmFiresBelow(alarm)) {
    const lowest = parseNumber(draft.lowestBound);
    return lowest !== null && lowest >= draft.threshold;
  }
  const highest = parseNumber(draft.steps.at(-1)?.upperBound ?? '');
  return highest !== null && highest <= draft.threshold;
}

/**
 * Moves the steps with the threshold, and to the other side of it for an alarm that fires there.
 * Without any bound there are no steps yet, so they start at the threshold.
 */
export function withAlarm(draft: AlarmPolicyDraft, alarm: ScalingAlarmOption): AlarmPolicyDraft {
  const threshold = alarm.threshold ?? 0;
  const { steps, lowestBound } = isOnSilentSide(draft, alarm) ? withMirroredSteps(draft) : draft;
  const base = { ...draft, alarmName: alarm.alarmName, threshold };
  if (lowestBound === '' && steps.length === 1 && steps[0]?.upperBound === '') {
    return { ...base, ...defaultBounds(alarm, steps[0].adjustment) };
  }
  const distance = threshold - draft.threshold;
  return {
    ...base,
    lowestBound: shiftBound(lowestBound, distance),
    steps: steps.map((step) => ({ ...step, upperBound: shiftBound(step.upperBound, distance) })),
  };
}

/** Adds the step on the open side: below the others for an alarm that fires on low values. */
export function withAddedStep(draft: AlarmPolicyDraft): AlarmPolicyDraft {
  const step: StepDraft = {
    key: Math.max(...draft.steps.map(({ key }) => key)) + 1,
    upperBound: '',
    adjustment: DEFAULT_ADJUSTMENT,
  };
  const isOpenBelow = draft.lowestBound === '' && draft.steps.at(-1)?.upperBound !== '';
  return { ...draft, steps: isOpenBelow ? [step, ...draft.steps] : [...draft.steps, step] };
}

/** The neighbour takes over the values of the removed step. */
export function withoutStep(draft: AlarmPolicyDraft, key: number): AlarmPolicyDraft {
  const index = draft.steps.findIndex((step) => step.key === key);
  const removed = draft.steps[index];
  const isLast = index === draft.steps.length - 1;
  return {
    ...draft,
    steps: draft.steps
      .map((step, position) =>
        removed && isLast && position === index - 1
          ? { ...step, upperBound: removed.upperBound }
          : step,
      )
      .filter((step) => step.key !== key),
  };
}

function stepError(draft: AlarmPolicyDraft, index: number): string | undefined {
  const step = draft.steps[index];
  if (!step) return undefined;
  const lowerText = index === 0 ? draft.lowestBound : (draft.steps[index - 1]?.upperBound ?? '');
  const lower = parseNumber(lowerText);
  const upper = parseNumber(step.upperBound);
  const isFirst = index === 0;
  const isLast = index === draft.steps.length - 1;
  const hasNoLower = lowerText.trim() === '';
  const hasNoUpper = step.upperBound.trim() === '';

  if (parseWholeNumber(step.adjustment) === null) return WHOLE_NUMBER_ERROR;
  if ((isFirst && lower === null && !hasNoLower) || (upper === null && !hasNoUpper)) {
    return BOUND_NUMBER_ERROR;
  }
  if (hasNoUpper && !isLast) {
    return 'Enter an upper bound. Only the last step can be without one.';
  }
  if (isFirst && isLast && hasNoLower && hasNoUpper) return 'Enter a lower or an upper bound.';
  if (lower !== null && upper !== null && upper <= lower) {
    return 'The upper bound must be greater than the lower bound.';
  }
  // Amazon EC2 Auto Scaling asks for an open step on each side of the threshold that is covered
  if (isFirst && lower !== null && lower < draft.threshold) {
    return `Leave the lower bound empty, or enter ${draft.threshold} or more.`;
  }
  if (isLast && upper !== null && upper > draft.threshold) {
    return `Leave the upper bound empty, or enter ${draft.threshold} or less.`;
  }
  return undefined;
}

/** A new policy needs an alarm. One that lost its alarm can be saved without another. */
export function validateAlarmPolicy(
  type: AlarmPolicyType,
  draft: AlarmPolicyDraft,
  { isNew, takenNames }: { isNew: boolean; takenNames: readonly string[] },
): AlarmPolicyErrors {
  const errors: AlarmPolicyErrors = { steps: [] };
  errors.policyName = policyNameError(draft.policyName, takenNames);
  if (isNew && !draft.alarmName) errors.alarmName = 'Choose a CloudWatch alarm.';
  if (
    draft.unit === 'percent' &&
    draft.action !== 'set' &&
    draft.minAdjustmentMagnitude.trim() !== '' &&
    !parseWholeNumber(draft.minAdjustmentMagnitude)
  ) {
    errors.minAdjustmentMagnitude = POSITIVE_NUMBER_ERROR;
  }
  if (type === 'SimpleScaling') {
    const adjustment = parseWholeNumber(draft.adjustment);
    if (adjustment === null) errors.adjustment = WHOLE_NUMBER_ERROR;
    // Setting the group to 0 instances is a change, adding 0 is not
    else if (adjustment === 0 && draft.action !== 'set') errors.adjustment = POSITIVE_NUMBER_ERROR;
    errors.cooldown = optionalSecondsError(draft.cooldown);
    return errors;
  }
  errors.instanceWarmup = optionalSecondsError(draft.instanceWarmup);
  // Without an alarm there is no threshold to compare the bounds with
  if (draft.alarmName) errors.steps = draft.steps.map((_step, index) => stepError(draft, index));
  return errors;
}

export function hasAlarmPolicyErrors({ steps, ...fields }: AlarmPolicyErrors): boolean {
  return Object.values(fields).some(Boolean) || steps.some(Boolean);
}

function adjustmentTypeOf(draft: AlarmPolicyDraft): AdjustmentType {
  if (draft.action === 'set') return 'ExactCapacity';
  return draft.unit === 'percent' ? 'PercentChangeInCapacity' : 'ChangeInCapacity';
}

function signedAdjustment(draft: AlarmPolicyDraft, text: string): number {
  const amount = parseWholeNumber(text) ?? 0;
  // -0 would reach the API as 0 anyway, but it is not equal to 0 in comparisons
  return draft.action === 'remove' && amount !== 0 ? -amount : amount;
}

function toRelativeBound(draft: AlarmPolicyDraft, text: string): number | undefined {
  const value = parseNumber(text);
  return value === null ? undefined : roundBound(value - draft.threshold);
}

/** Call after validateAlarmPolicy found no errors. */
export function toAlarmPolicyInput(
  type: AlarmPolicyType,
  draft: AlarmPolicyDraft,
): SimplePolicyInput | StepPolicyInput {
  const adjustmentType = adjustmentTypeOf(draft);
  const common = {
    policyName: draft.policyName.trim(),
    alarmName: draft.alarmName ?? undefined,
    adjustmentType,
    minAdjustmentMagnitude:
      adjustmentType === 'PercentChangeInCapacity'
        ? (parseWholeNumber(draft.minAdjustmentMagnitude) ?? undefined)
        : undefined,
  };
  if (type === 'SimpleScaling') {
    return {
      ...common,
      policyType: 'SimpleScaling',
      scalingAdjustment: signedAdjustment(draft, draft.adjustment),
      cooldown: parseWholeNumber(draft.cooldown) ?? undefined,
    };
  }
  return {
    ...common,
    policyType: 'StepScaling',
    metricAggregationType: draft.metricAggregationType,
    instanceWarmup: parseWholeNumber(draft.instanceWarmup) ?? undefined,
    steps: draft.steps.map((step, index) => ({
      lowerBound: toRelativeBound(
        draft,
        index === 0 ? draft.lowestBound : (draft.steps[index - 1]?.upperBound ?? ''),
      ),
      upperBound: toRelativeBound(draft, step.upperBound),
      adjustment: signedAdjustment(draft, step.adjustment),
    })),
  };
}

function actionPartsOf(input: SimplePolicyInput | StepPolicyInput): unknown {
  const amounts = input.policyType === 'SimpleScaling' ? input.scalingAdjustment : input.steps;
  return [input.adjustmentType, input.minAdjustmentMagnitude, amounts];
}

/**
 * Only the settings that differ from the loaded ones. The action is one statement, "add 10 percent,
 * but at least 2 units", so its parts go together.
 */
export function toAlarmPolicyChanges(
  type: AlarmPolicyType,
  draft: AlarmPolicyDraft,
  loadedDraft: AlarmPolicyDraft,
): SimplePolicyChanges | StepPolicyChanges {
  const next = toAlarmPolicyInput(type, draft);
  const loaded = toAlarmPolicyInput(type, loadedDraft);
  const isAlarmChanged = next.alarmName !== loaded.alarmName;
  const isActionChanged =
    JSON.stringify(actionPartsOf(next)) !== JSON.stringify(actionPartsOf(loaded));
  const common = {
    alarmName: isAlarmChanged ? next.alarmName : undefined,
    replacedAlarmName: isAlarmChanged ? loaded.alarmName : undefined,
    adjustmentType: isActionChanged ? next.adjustmentType : undefined,
    minAdjustmentMagnitude: isActionChanged ? (next.minAdjustmentMagnitude ?? null) : undefined,
  };
  // An empty time takes the value away; the group has one of its own
  const changedSeconds = (seconds: number | undefined, loadedSeconds: number | undefined) =>
    seconds === loadedSeconds ? undefined : (seconds ?? null);
  if (next.policyType === 'SimpleScaling' && loaded.policyType === 'SimpleScaling') {
    return {
      ...common,
      policyType: 'SimpleScaling',
      scalingAdjustment: isActionChanged ? next.scalingAdjustment : undefined,
      cooldown: changedSeconds(next.cooldown, loaded.cooldown),
    };
  }
  const steps = next as StepPolicyInput;
  return {
    ...common,
    policyType: 'StepScaling',
    steps: isActionChanged ? steps.steps : undefined,
    instanceWarmup: changedSeconds(
      steps.instanceWarmup,
      (loaded as StepPolicyInput).instanceWarmup,
    ),
  };
}

/** The form has one action for all steps, so it cannot show a policy that scales both ways. */
export function scalesBothWays(policy: ScalingPolicySummary): boolean {
  return (
    policy.adjustmentType !== 'ExactCapacity' &&
    policy.steps.some((step) => step.adjustment > 0) &&
    policy.steps.some((step) => step.adjustment < 0)
  );
}

function actionOf(policy: ScalingPolicySummary): ScalingAction {
  if (policy.adjustmentType === 'ExactCapacity') return 'set';
  const amounts = [policy.scalingAdjustment ?? 0, ...policy.steps.map((step) => step.adjustment)];
  return amounts.some((amount) => amount < 0) ? 'remove' : 'add';
}

/** The alarm is the one the policy lists; without it the bounds stay distances from 0. */
export function toAlarmPolicyDraft(
  policy: ScalingPolicySummary,
  alarm: ScalingAlarmOption | undefined,
): AlarmPolicyDraft {
  const threshold = alarm?.threshold ?? 0;
  const toBound = (bound: number | null) =>
    bound === null ? '' : String(roundBound(bound + threshold));
  const steps = [...policy.steps].sort(
    (first, second) => (first.lowerBound ?? -Infinity) - (second.lowerBound ?? -Infinity),
  );
  const blank = createAlarmPolicyDraft();
  return {
    ...blank,
    policyName: policy.policyName,
    alarmName: alarm?.alarmName ?? null,
    threshold,
    action: actionOf(policy),
    unit: policy.adjustmentType === 'PercentChangeInCapacity' ? 'percent' : 'capacity-units',
    adjustment: String(Math.abs(policy.scalingAdjustment ?? Number(DEFAULT_ADJUSTMENT))),
    minAdjustmentMagnitude:
      policy.minAdjustmentMagnitude === null ? '' : String(policy.minAdjustmentMagnitude),
    cooldown: String(policy.cooldown ?? ''),
    lowestBound: toBound(steps[0]?.lowerBound ?? null),
    steps:
      steps.length === 0
        ? blank.steps
        : steps.map((step, key) => ({
            key,
            upperBound: toBound(step.upperBound),
            adjustment: String(Math.abs(step.adjustment)),
          })),
    instanceWarmup: String(policy.estimatedInstanceWarmup ?? ''),
    metricAggregationType:
      (policy.metricAggregationType as MetricAggregationType | null) ?? DEFAULT_METRIC_AGGREGATION,
  };
}

/** A resource label ends with the tail of the target group ARN: targetgroup/<name>/<id>. */
export function targetGroupArnOf(
  resourceLabel: string | null,
  targetGroups: readonly TargetGroupOption[],
): string | null {
  if (!resourceLabel) return null;
  return (
    targetGroups.find(({ targetGroupArn }) =>
      resourceLabel.endsWith(targetGroupArn.split(':').at(-1) ?? targetGroupArn),
    )?.targetGroupArn ?? null
  );
}

export function toTargetTrackingDraft(
  policy: ScalingPolicySummary,
  targetGroups: readonly TargetGroupOption[],
): TargetTrackingDraft {
  const tracking = policy.targetTracking;
  const metricType = tracking?.metricType as TargetTrackingMetricType | null | undefined;
  return {
    ...createTargetTrackingDraft(),
    policyName: policy.policyName,
    ...(metricType ? { metricType } : {}),
    targetGroupArn:
      metricType === ALB_REQUEST_COUNT_METRIC
        ? targetGroupArnOf(tracking?.resourceLabel ?? null, targetGroups)
        : null,
    targetValue: String(tracking?.targetValue ?? ''),
    instanceWarmup: String(policy.estimatedInstanceWarmup ?? ''),
    disableScaleIn: tracking?.disableScaleIn ?? false,
  };
}
