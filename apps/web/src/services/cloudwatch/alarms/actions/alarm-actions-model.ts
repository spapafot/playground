import { DEFAULT_ACCOUNT_ID, DEFAULT_REGION } from '../../../../config';
import { ALARM_STATE_DISPLAY, ALARM_STATES } from '../alarm-format';
import type { AlarmState, AlarmSummary } from '../alarms-types';

/** PutMetricAlarm and PutCompositeAlarm take at most five actions for each alarm state. */
export const MAX_ACTIONS_PER_STATE = 5;
const ARN_SEPARATOR = ':';
const ARN_SERVICE_INDEX = 2;
/** EC2 action ARNs have no account: "ec2:stop" follows the Region. */
const AUTOMATE_ACTION_INDEX = 4;
const OPS_ITEM_CATEGORY_MARKER = '#CATEGORY=';
const EC2_ACTION_PREFIX = 'ec2:';
/** The older EC2 action ARN form, arn:aws:swf:<region>:<account>:action/actions/AWS_EC2... */
const SWF_EC2_ACTION_PATTERN = /AWS_EC2\.InstanceId\.(\w+)\//;
export const INSTANCE_ID_DIMENSION = 'InstanceId';

export type AlarmActionKind = 'notification' | 'lambda' | 'autoScaling' | 'ec2' | 'opsItem';
export type Ec2ActionType = 'recover' | 'stop' | 'terminate' | 'reboot';
export type OpsItemSeverity = '1' | '2' | '3' | '4';

/** One action row of the wizard. */
export interface AlarmActionDraft {
  kind: AlarmActionKind;
  state: AlarmState;
  /** The topic, function or scaling policy; a typed function name for Lambda. */
  target: string;
  ec2Action: Ec2ActionType;
  opsItemSeverity: OpsItemSeverity;
  /** Empty for none. */
  opsItemCategory: string;
}

export interface ActionKindDisplay {
  /** The section header and the Type column of the alarm's Actions tab. */
  title: string;
  description: string;
  addButtonText: string;
  empty: string;
}

/** Section names from the console's "Configure actions" step (built without a capture). */
export const ACTION_KIND_DISPLAY: Readonly<Record<AlarmActionKind, ActionKindDisplay>> = {
  notification: {
    title: 'Notification',
    description: 'Send a notification to an SNS topic when the alarm changes state.',
    addButtonText: 'Add notification',
    empty: 'No notifications.',
  },
  lambda: {
    title: 'Lambda action',
    description:
      'Invoke a Lambda function when the alarm changes state. Playground lets the alarm invoke the function by adding a statement to its resource-based policy.',
    addButtonText: 'Add Lambda action',
    empty: 'No Lambda actions.',
  },
  autoScaling: {
    title: 'Auto Scaling action',
    description: 'Run an EC2 Auto Scaling policy when the alarm changes state.',
    addButtonText: 'Add Auto Scaling action',
    empty: 'No Auto Scaling actions.',
  },
  ec2: {
    title: 'EC2 action',
    description: 'Stop, terminate, reboot or recover the instance this alarm watches.',
    addButtonText: 'Add EC2 action',
    empty: 'No EC2 actions.',
  },
  opsItem: {
    title: 'Systems Manager action',
    description: 'Create an OpsItem in Systems Manager OpsCenter when the alarm changes state.',
    addButtonText: 'Add Systems Manager action',
    empty: 'No Systems Manager actions.',
  },
};

export const METRIC_ALARM_ACTION_KINDS: readonly AlarmActionKind[] = [
  'notification',
  'lambda',
  'autoScaling',
  'ec2',
  'opsItem',
];
/** Composite alarms can't scale or act on an instance: they watch no metric. */
export const COMPOSITE_ALARM_ACTION_KINDS: readonly AlarmActionKind[] = [
  'notification',
  'lambda',
  'opsItem',
];

/** Log alarms take notifications, Lambda functions and OpsItems, as PutLogAlarm lists them. */
export const LOG_ALARM_ACTION_KINDS: readonly AlarmActionKind[] = COMPOSITE_ALARM_ACTION_KINDS;

export const EC2_ACTION_OPTIONS: readonly { value: Ec2ActionType; label: string }[] = [
  { value: 'recover', label: 'Recover this instance' },
  { value: 'stop', label: 'Stop this instance' },
  { value: 'terminate', label: 'Terminate this instance' },
  { value: 'reboot', label: 'Reboot this instance' },
];

export const OPS_ITEM_SEVERITY_OPTIONS: readonly { value: OpsItemSeverity; label: string }[] = [
  { value: '1', label: '1 - Critical' },
  { value: '2', label: '2 - High' },
  { value: '3', label: '3 - Medium' },
  { value: '4', label: '4 - Low' },
];

export const OPS_ITEM_CATEGORIES = [
  'Availability',
  'Cost',
  'Performance',
  'Recovery',
  'Security',
] as const;

export function createActionDraft(kind: AlarmActionKind): AlarmActionDraft {
  return {
    kind,
    state: 'ALARM',
    target: '',
    ec2Action: 'stop',
    opsItemSeverity: '2',
    opsItemCategory: '',
  };
}

function isEc2ActionType(value: string): value is Ec2ActionType {
  return EC2_ACTION_OPTIONS.some((option) => option.value === value);
}

function isOpsItemSeverity(value: string): value is OpsItemSeverity {
  return OPS_ITEM_SEVERITY_OPTIONS.some((option) => option.value === value);
}

function ec2ActionOf(arn: string): Ec2ActionType | null {
  const parts = arn.split(ARN_SEPARATOR);
  if (parts[ARN_SERVICE_INDEX] === 'automate') {
    const verb = parts.slice(AUTOMATE_ACTION_INDEX).join(ARN_SEPARATOR);
    const action = verb.startsWith(EC2_ACTION_PREFIX) ? verb.slice(EC2_ACTION_PREFIX.length) : '';
    return isEc2ActionType(action) ? action : null;
  }
  const swfAction = SWF_EC2_ACTION_PATTERN.exec(arn)?.[1]?.toLowerCase() ?? '';
  return parts[ARN_SERVICE_INDEX] === 'swf' && isEc2ActionType(swfAction) ? swfAction : null;
}

/** The kind of an action ARN, or null for one Playground does not edit (an Incident Manager plan). */
export function actionKindOf(arn: string): AlarmActionKind | null {
  const service = arn.split(ARN_SEPARATOR)[ARN_SERVICE_INDEX];
  if (service === 'sns') return 'notification';
  if (service === 'lambda') return 'lambda';
  if (service === 'autoscaling') return 'autoScaling';
  if (ec2ActionOf(arn)) return 'ec2';
  if (service === 'ssm' && arn.includes(':opsitem:')) return 'opsItem';
  return null;
}

function opsItemParts(arn: string): { severity: string; category: string } {
  const resource = arn.slice(arn.indexOf(':opsitem:') + ':opsitem:'.length);
  const [severity = '', category = ''] = resource.split(OPS_ITEM_CATEGORY_MARKER);
  return { severity, category };
}

/** A draft for an existing action, or null for an action Playground does not edit. */
export function toActionDraft(state: AlarmState, arn: string): AlarmActionDraft | null {
  const kind = actionKindOf(arn);
  if (!kind) return null;
  const draft = { ...createActionDraft(kind), state };
  if (kind === 'ec2') return { ...draft, ec2Action: ec2ActionOf(arn) ?? 'stop' };
  if (kind === 'opsItem') {
    const { severity, category } = opsItemParts(arn);
    return {
      ...draft,
      opsItemSeverity: isOpsItemSeverity(severity) ? severity : '2',
      opsItemCategory: category,
    };
  }
  return { ...draft, target: arn };
}

export interface AlarmActionArns {
  alarmActions: string[];
  okActions: string[];
  insufficientDataActions: string[];
}

/** An action and the state that runs it. */
export interface KeptAction {
  state: AlarmState;
  arn: string;
}

export function actionsByState(alarm: AlarmActionArns): KeptAction[] {
  return [
    ...alarm.alarmActions.map((arn) => ({ state: 'ALARM' as const, arn })),
    ...alarm.okActions.map((arn) => ({ state: 'OK' as const, arn })),
    ...alarm.insufficientDataActions.map((arn) => ({ state: 'INSUFFICIENT_DATA' as const, arn })),
  ];
}

/** The drafts the wizard edits, and the actions it keeps as they are because it can't edit them. */
export function splitAlarmActions(alarm: AlarmSummary): {
  drafts: AlarmActionDraft[];
  keptActions: KeptAction[];
} {
  const drafts: AlarmActionDraft[] = [];
  const keptActions: KeptAction[] = [];
  for (const action of actionsByState(alarm)) {
    const draft = toActionDraft(action.state, action.arn);
    if (draft) drafts.push(draft);
    else keptActions.push(action);
  }
  return { drafts, keptActions };
}

export function lambdaFunctionArn(nameOrArn: string): string {
  const value = nameOrArn.trim();
  return value.startsWith('arn:')
    ? value
    : `arn:aws:lambda:${DEFAULT_REGION}:${DEFAULT_ACCOUNT_ID}:function:${value}`;
}

export function toActionArn(draft: AlarmActionDraft): string {
  if (draft.kind === 'ec2') return `arn:aws:automate:${DEFAULT_REGION}:ec2:${draft.ec2Action}`;
  if (draft.kind === 'opsItem') {
    const category = draft.opsItemCategory
      ? `${OPS_ITEM_CATEGORY_MARKER}${draft.opsItemCategory}`
      : '';
    return `arn:aws:ssm:${DEFAULT_REGION}:${DEFAULT_ACCOUNT_ID}:opsitem:${draft.opsItemSeverity}${category}`;
  }
  if (draft.kind === 'lambda') return lambdaFunctionArn(draft.target);
  return draft.target;
}

const MISSING_TARGET_MESSAGES: Readonly<Record<AlarmActionKind, string | null>> = {
  notification: 'Select an SNS topic.',
  lambda: 'Choose a Lambda function.',
  autoScaling: 'Select a scaling policy.',
  ec2: null,
  opsItem: null,
};

/**
 * One error per draft, or null when it is complete. EC2 actions need a metric with an InstanceId
 * dimension, and each state takes at most five different actions, counting the kept ones.
 */
export function validateActionDrafts(
  drafts: readonly AlarmActionDraft[],
  options: { watchesInstance: boolean; keptActions?: readonly KeptAction[] },
): Array<string | null> {
  const arnsByState = new Map<AlarmState, Set<string>>(
    ALARM_STATES.map((state) => [state, new Set<string>()]),
  );
  for (const kept of options.keptActions ?? []) {
    arnsByState.get(kept.state)?.add(kept.arn);
  }
  return drafts.map((draft) => {
    const missingTarget = MISSING_TARGET_MESSAGES[draft.kind];
    if (missingTarget && !draft.target.trim()) return missingTarget;
    if (draft.kind === 'ec2' && !options.watchesInstance) {
      return 'EC2 actions need a metric with an InstanceId dimension.';
    }
    const arns = arnsByState.get(draft.state) ?? new Set<string>();
    const arn = toActionArn(draft);
    if (!arns.has(arn) && arns.size >= MAX_ACTIONS_PER_STATE) {
      return `An alarm can have at most ${MAX_ACTIONS_PER_STATE} actions for each state.`;
    }
    arns.add(arn);
    return null;
  });
}

/** The action ARNs for each state, once each, with the kept actions first. */
export function toActionArns(
  drafts: readonly AlarmActionDraft[],
  keptActions: readonly KeptAction[] = [],
): AlarmActionArns {
  const arnsFor = (state: AlarmState) => [
    ...new Set([
      ...keptActions.filter((action) => action.state === state).map((action) => action.arn),
      ...drafts.filter((draft) => draft.state === state).map(toActionArn),
    ]),
  ];
  return {
    alarmActions: arnsFor('ALARM'),
    okActions: arnsFor('OK'),
    insufficientDataActions: arnsFor('INSUFFICIENT_DATA'),
  };
}

/** Every action in one text, to name the stored ones that a save replaces. */
export function describeActions(
  drafts: readonly AlarmActionDraft[],
  keptActions: readonly KeptAction[],
): string {
  return actionsByState(toActionArns(drafts, keptActions))
    .map(({ state, arn }) => {
      const { triggerLabel } = ALARM_STATE_DISPLAY[state];
      return `${triggerLabel} - ${actionTypeLabel(arn)}: ${describeActionTarget(arn)}`;
    })
    .join(', ');
}

function lastArnPart(arn: string, separator: string): string {
  return arn.slice(arn.lastIndexOf(separator) + 1);
}

const SCALING_POLICY_NAME_MARKER = ':policyName/';

/** "Stop this instance", a topic name and the like, for the Actions tab and the review step. */
export function describeActionTarget(
  arn: string,
  names: { topics?: ReadonlyMap<string, string> } = {},
): string {
  const kind = actionKindOf(arn);
  if (kind === 'notification') return names.topics?.get(arn) ?? lastArnPart(arn, ':');
  if (kind === 'lambda') return lastArnPart(arn.replace(/:(\$LATEST|\d+)$/, ''), ':');
  if (kind === 'autoScaling') {
    const markerIndex = arn.indexOf(SCALING_POLICY_NAME_MARKER);
    return markerIndex === -1 ? arn : arn.slice(markerIndex + SCALING_POLICY_NAME_MARKER.length);
  }
  if (kind === 'ec2') {
    const action = ec2ActionOf(arn);
    return EC2_ACTION_OPTIONS.find((option) => option.value === action)?.label ?? arn;
  }
  if (kind === 'opsItem') {
    const { severity, category } = opsItemParts(arn);
    return category
      ? `Create an OpsItem with severity ${severity} and category ${category}`
      : `Create an OpsItem with severity ${severity}`;
  }
  return arn;
}

export function actionTypeLabel(arn: string): string {
  const kind = actionKindOf(arn);
  if (kind) return ACTION_KIND_DISPLAY[kind].title;
  return arn.split(ARN_SEPARATOR)[ARN_SERVICE_INDEX] === 'ssm-incidents'
    ? 'Incident Manager action'
    : 'Other action';
}

export function watchesInstance(dimensions: readonly { name: string }[]): boolean {
  return dimensions.some((dimension) => dimension.name === INSTANCE_ID_DIMENSION);
}
