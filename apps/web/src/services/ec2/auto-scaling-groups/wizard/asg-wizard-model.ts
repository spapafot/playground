import { MAX_TAG_COUNT, validateTagKeys } from '../../../../utils/tags';
import {
  ALB_REQUEST_COUNT_METRIC,
  createTargetTrackingDraft,
  hasErrors,
  type HealthyPercentageErrors,
  parseWholeNumber,
  toGroupSize,
  toTargetTrackingInput,
  validateGroupSize,
  validateTargetTracking,
  WHOLE_NUMBER_ERROR,
  type GroupSizeDraft,
  type GroupSizeErrors,
  type TargetTrackingDraft,
  type TargetTrackingErrors,
} from '../asg-forms';
import { DEFAULT_VERSION } from '../asg-format';
import {
  type MaintenanceDraft,
  toMaintenanceDraft,
  toMaintenancePolicy,
  validateMaintenance,
} from '../instance-maintenance';
import {
  toNotification,
  validateNotification,
  type NotificationDraft,
  type NotificationErrors,
} from '../notification-draft';
import type { CreateAutoScalingGroupInput } from '../auto-scaling-groups-types';

const MAX_NAME_LENGTH = 255;
const MAX_TAG_KEY_LENGTH = 128;
const MAX_TAG_VALUE_LENGTH = 256;
const DEFAULT_GRACE_PERIOD_SECONDS = '300';
const DEFAULT_CAPACITY = '1';

export const STEP_INDEX = {
  launchTemplate: 0,
  launchOptions: 1,
  integrations: 2,
  groupSize: 3,
  notifications: 4,
  tags: 5,
  review: 6,
} as const;

export const STEP_TITLES = [
  'Choose launch template or configuration',
  'Choose instance launch options',
  'Integrate with other services',
  'Configure group size and scaling',
  'Add notifications',
  'Add tags',
  'Review',
] as const;

export type LoadBalancingChoice = 'none' | 'existing';
export type ScalingChoice = 'none' | 'target-tracking';

export interface WizardTag {
  key: string;
  value: string;
  propagateAtLaunch: boolean;
}

/** A notification of the wizard; the key keeps its fields apart while others are removed. */
export interface WizardNotification extends NotificationDraft {
  key: number;
}

export interface AsgWizardValues extends GroupSizeDraft {
  name: string;
  launchTemplateId: string | null;
  /** $Default, $Latest, a version number, or empty when the version of a link is gone. */
  launchTemplateVersion: string;
  vpcId: string | null;
  subnetIds: string[];
  loadBalancing: LoadBalancingChoice;
  targetGroupArns: string[];
  elbHealthCheck: boolean;
  healthCheckGracePeriod: string;
  scaling: ScalingChoice;
  policy: TargetTrackingDraft;
  maintenance: MaintenanceDraft;
  notifications: WizardNotification[];
  tags: WizardTag[];
}

export type LaunchTemplateErrors = Partial<
  Record<'name' | 'launchTemplateId' | 'launchTemplateVersion', string>
>;

export type LaunchOptionsErrors = Partial<Record<'subnetIds', string>>;

export type IntegrationsErrors = Partial<
  Record<'targetGroupArns' | 'healthCheckGracePeriod', string>
>;

export interface GroupSizeStepErrors {
  size: GroupSizeErrors;
  policy: TargetTrackingErrors;
  maintenance: HealthyPercentageErrors;
}

export interface TagErrors {
  keys: Array<string | null>;
  values: Array<string | null>;
}

export function createInitialValues(): AsgWizardValues {
  return {
    name: '',
    launchTemplateId: null,
    launchTemplateVersion: DEFAULT_VERSION,
    vpcId: null,
    subnetIds: [],
    loadBalancing: 'none',
    targetGroupArns: [],
    elbHealthCheck: false,
    healthCheckGracePeriod: DEFAULT_GRACE_PERIOD_SECONDS,
    desiredCapacity: DEFAULT_CAPACITY,
    minSize: DEFAULT_CAPACITY,
    maxSize: DEFAULT_CAPACITY,
    scaling: 'none',
    policy: createTargetTrackingDraft(),
    maintenance: toMaintenanceDraft(null),
    notifications: [],
    tags: [],
  };
}

/** The version number of a link; without a valid one the wizard takes the default version. */
const VERSION_NUMBER_PATTERN = /^[1-9]\d*$/;

/** The template that "Create Auto Scaling group" of a launch template passes in its link. */
export function templateFromLink(
  searchParams: URLSearchParams,
): Pick<AsgWizardValues, 'launchTemplateId' | 'launchTemplateVersion'> {
  const version = searchParams.get('version') ?? '';
  return {
    launchTemplateId: searchParams.get('launchTemplateId'),
    launchTemplateVersion: VERSION_NUMBER_PATTERN.test(version) ? version : DEFAULT_VERSION,
  };
}

export function validateLaunchTemplate(
  values: AsgWizardValues,
  existingNames: readonly string[],
): LaunchTemplateErrors {
  const errors: LaunchTemplateErrors = {};
  const name = values.name.trim();
  if (!name) errors.name = 'Enter a name for the Auto Scaling group.';
  else if (name.length > MAX_NAME_LENGTH) {
    errors.name = 'The name must be no more than 255 characters.';
  } else if (existingNames.includes(name)) {
    errors.name = 'An Auto Scaling group with this name already exists.';
  }
  if (!values.launchTemplateId) errors.launchTemplateId = 'Choose a launch template.';
  else if (!values.launchTemplateVersion) errors.launchTemplateVersion = 'Choose a version.';
  return errors;
}

export function validateLaunchOptions(values: AsgWizardValues): LaunchOptionsErrors {
  return values.subnetIds.length === 0
    ? { subnetIds: 'Choose at least one Availability Zone and subnet.' }
    : {};
}

export function validateIntegrations(values: AsgWizardValues): IntegrationsErrors {
  const errors: IntegrationsErrors = {};
  if (values.loadBalancing === 'existing' && values.targetGroupArns.length === 0) {
    errors.targetGroupArns = 'Choose at least one target group.';
  }
  if (parseWholeNumber(values.healthCheckGracePeriod) === null) {
    errors.healthCheckGracePeriod = WHOLE_NUMBER_ERROR;
  }
  return errors;
}

/** The target groups the group attaches: none once "No load balancer" is chosen again. */
export function attachedTargetGroupArns(values: AsgWizardValues): string[] {
  return values.loadBalancing === 'existing' ? values.targetGroupArns : [];
}

export function validateGroupSizeStep(values: AsgWizardValues): GroupSizeStepErrors {
  const size = validateGroupSize(values);
  const maintenance = validateMaintenance(values.maintenance);
  if (values.scaling !== 'target-tracking') return { size, policy: {}, maintenance };
  const policy = validateTargetTracking(values.policy);
  const target = values.policy.targetGroupArn;
  if (
    values.policy.metricType === ALB_REQUEST_COUNT_METRIC &&
    target !== null &&
    !attachedTargetGroupArns(values).includes(target)
  ) {
    policy.targetGroupArn = 'Choose a target group.';
  }
  return { size, policy, maintenance };
}

/** One set of errors per notification. A topic can be in only one of them. */
export function validateNotifications(
  notifications: readonly WizardNotification[],
): NotificationErrors[] {
  return notifications.map((notification, index) =>
    validateNotification(
      notification,
      notifications.slice(0, index).flatMap((earlier) => earlier.topicArn ?? []),
    ),
  );
}

export function validateWizardTags(tags: readonly WizardTag[]): TagErrors {
  // The wizard's own length message comes first; the shared rules add empty, repeated and aws: keys
  const sharedKeyErrors = validateTagKeys([...tags]);
  const keyErrors = tags.map((tag, index) =>
    tag.key.trim().length > MAX_TAG_KEY_LENGTH
      ? 'The key must be no more than 128 characters.'
      : (sharedKeyErrors[index] ?? null),
  );
  return {
    keys: keyErrors,
    values: tags.map((tag) =>
      tag.value.length > MAX_TAG_VALUE_LENGTH
        ? 'The value must be no more than 256 characters.'
        : null,
    ),
  };
}

export function isStepValid(
  stepIndex: number,
  values: AsgWizardValues,
  existingNames: readonly string[],
): boolean {
  switch (stepIndex) {
    case STEP_INDEX.launchTemplate:
      return !hasErrors(validateLaunchTemplate(values, existingNames));
    case STEP_INDEX.launchOptions:
      return !hasErrors(validateLaunchOptions(values));
    case STEP_INDEX.integrations:
      return !hasErrors(validateIntegrations(values));
    case STEP_INDEX.groupSize: {
      const errors = validateGroupSizeStep(values);
      return ![errors.size, errors.policy, errors.maintenance].some(hasErrors);
    }
    case STEP_INDEX.notifications:
      return !validateNotifications(values.notifications).some(hasErrors);
    case STEP_INDEX.tags: {
      const errors = validateWizardTags(values.tags);
      return [...errors.keys, ...errors.values].every((error) => error === null);
    }
    default:
      return true;
  }
}

export function canAddTag(tags: readonly WizardTag[]): boolean {
  return tags.length < MAX_TAG_COUNT;
}

/** Target groups belong to one VPC, so a new VPC clears them and the subnets. */
export function changeVpc(values: AsgWizardValues, vpcId: string): Partial<AsgWizardValues> {
  if (vpcId === values.vpcId) return {};
  return {
    vpcId,
    subnetIds: [],
    targetGroupArns: [],
    policy: { ...values.policy, targetGroupArn: null },
  };
}

/** The policy's target group must stay one of the attached ones. */
export function changeTargetGroups(
  values: AsgWizardValues,
  targetGroupArns: string[],
): Partial<AsgWizardValues> {
  const keepsPolicyTarget =
    values.policy.targetGroupArn !== null && targetGroupArns.includes(values.policy.targetGroupArn);
  return {
    targetGroupArns,
    policy: keepsPolicyTarget ? values.policy : { ...values.policy, targetGroupArn: null },
  };
}

/** Call after every step is valid. */
export function toCreateInput(values: AsgWizardValues): CreateAutoScalingGroupInput {
  return {
    name: values.name.trim(),
    launchTemplateId: values.launchTemplateId ?? '',
    launchTemplateVersion: values.launchTemplateVersion,
    subnetIds: values.subnetIds,
    targetGroupArns: attachedTargetGroupArns(values),
    healthCheckType: values.elbHealthCheck ? 'ELB' : 'EC2',
    healthCheckGracePeriod: parseWholeNumber(values.healthCheckGracePeriod) ?? 0,
    ...toGroupSize(values),
    notifications:
      values.notifications.length > 0 ? values.notifications.map(toNotification) : undefined,
    tags: values.tags.map((tag) => ({ ...tag, key: tag.key.trim() })),
    scalingPolicy:
      values.scaling === 'target-tracking' ? toTargetTrackingInput(values.policy) : undefined,
    instanceMaintenancePolicy: toMaintenancePolicy(values.maintenance) ?? undefined,
  };
}
