import type {
  OperationEvent,
  RollbackConfiguration,
  Stack,
  StackResourceSummary,
  StackSummary,
  Tag,
} from '@aws-sdk/client-cloudformation';

export interface StackSummaryDto {
  id: string;
  name: string;
  status: string;
  description: string | null;
  createdTime: string | null;
  updatedTime: string | null;
  deletedTime: string | null;
  /** Null for a stack that no other stack made. */
  parentId: string | null;
  rootId: string | null;
  driftStatus: string | null;
}

export interface StackParameterDto {
  key: string;
  /** CloudFormation answers "****" for a parameter with NoEcho. */
  value: string | null;
  /** What Parameter Store has under the value, for the types that read it from there. */
  resolvedValue: string | null;
}

export interface StackOutputDto {
  key: string;
  value: string | null;
  description: string | null;
  exportName: string | null;
}

export interface RollbackTriggerDto {
  arn: string;
  type: string;
}

export interface RollbackConfigurationDto {
  monitoringTimeInMinutes: number | null;
  triggers: RollbackTriggerDto[];
}

export interface StackOperationDto {
  id: string;
  type: string | null;
}

export interface StackDto extends StackSummaryDto {
  statusReason: string | null;
  detailedStatus: string | null;
  lastDriftCheckTime: string | null;
  terminationProtection: boolean;
  roleArn: string | null;
  disableRollback: boolean;
  retainExceptOnCreate: boolean;
  timeoutInMinutes: number | null;
  notificationArns: string[];
  rollbackConfiguration: RollbackConfigurationDto;
  parameters: StackParameterDto[];
  outputs: StackOutputDto[];
  tags: Record<string, string>;
  /** Newest first. */
  latestOperations: StackOperationDto[];
}

export interface ValidationFailureDto {
  logicalId: string | null;
  resourceType: string | null;
  /** The check that failed, for example PROPERTY_VALIDATION. */
  name: string | null;
  /** Where in the template, for example /Resources/Queue/Properties. */
  path: string | null;
  reason: string | null;
}

export interface StackEventDto {
  id: string;
  operationId: string | null;
  operationType: string | null;
  timestamp: string | null;
  logicalId: string | null;
  physicalId: string | null;
  resourceType: string | null;
  status: string | null;
  statusReason: string | null;
  detailedStatus: string | null;
  /** Set for the result of a check of the template, which has no status of its own. */
  validation: ValidationFailureDto | null;
}

export interface StackResourceDto {
  logicalId: string;
  physicalId: string | null;
  type: string;
  status: string;
  statusReason: string | null;
  driftStatus: string | null;
  updatedTime: string | null;
}

const VALIDATION_EVENT = 'VALIDATION_ERROR';

export function toTime(date: Date | undefined): string | null {
  return date?.toISOString() ?? null;
}

export function toTagMap(tags: readonly Tag[] | undefined): Record<string, string> {
  return Object.fromEntries((tags ?? []).map(({ Key = '', Value = '' }) => [Key, Value]));
}

export function toRollbackConfiguration(
  configuration: RollbackConfiguration | undefined,
): RollbackConfigurationDto {
  return {
    monitoringTimeInMinutes: configuration?.MonitoringTimeInMinutes ?? null,
    triggers: (configuration?.RollbackTriggers ?? []).map(({ Arn = '', Type = '' }) => ({
      arn: Arn,
      type: Type,
    })),
  };
}

export function toStackSummary(stack: StackSummary): StackSummaryDto {
  return {
    id: stack.StackId ?? '',
    name: stack.StackName ?? '',
    status: stack.StackStatus ?? '',
    description: stack.TemplateDescription ?? null,
    createdTime: toTime(stack.CreationTime),
    updatedTime: toTime(stack.LastUpdatedTime),
    deletedTime: toTime(stack.DeletionTime),
    parentId: stack.ParentId ?? null,
    rootId: stack.RootId ?? null,
    driftStatus: stack.DriftInformation?.StackDriftStatus ?? null,
  };
}

/** A rolled back create also has a DeletionTime, although the stack is still there. */
function deletedTimeOf(stack: Stack): string | null {
  return stack.StackStatus?.startsWith('DELETE_') ? toTime(stack.DeletionTime) : null;
}

export function toStack(stack: Stack): StackDto {
  return {
    id: stack.StackId ?? '',
    name: stack.StackName ?? '',
    status: stack.StackStatus ?? '',
    description: stack.Description ?? null,
    createdTime: toTime(stack.CreationTime),
    updatedTime: toTime(stack.LastUpdatedTime),
    deletedTime: deletedTimeOf(stack),
    parentId: stack.ParentId ?? null,
    rootId: stack.RootId ?? null,
    driftStatus: stack.DriftInformation?.StackDriftStatus ?? null,
    statusReason: stack.StackStatusReason?.trim() || null,
    detailedStatus: stack.DetailedStatus ?? null,
    lastDriftCheckTime: toTime(stack.DriftInformation?.LastCheckTimestamp),
    terminationProtection: stack.EnableTerminationProtection ?? false,
    roleArn: stack.RoleARN ?? null,
    disableRollback: stack.DisableRollback ?? false,
    retainExceptOnCreate: stack.RetainExceptOnCreate ?? false,
    timeoutInMinutes: stack.TimeoutInMinutes ?? null,
    notificationArns: stack.NotificationARNs ?? [],
    rollbackConfiguration: toRollbackConfiguration(stack.RollbackConfiguration),
    parameters: (stack.Parameters ?? []).map((parameter) => ({
      key: parameter.ParameterKey ?? '',
      value: parameter.ParameterValue ?? null,
      resolvedValue: parameter.ResolvedValue ?? null,
    })),
    outputs: (stack.Outputs ?? []).map((output) => ({
      key: output.OutputKey ?? '',
      value: output.OutputValue ?? null,
      description: output.Description ?? null,
      exportName: output.ExportName ?? null,
    })),
    tags: toTagMap(stack.Tags),
    latestOperations: (stack.LastOperations ?? []).map((operation) => ({
      id: operation.OperationId ?? '',
      type: operation.OperationType ?? null,
    })),
  };
}

export function toValidationFailure(event: OperationEvent): ValidationFailureDto {
  return {
    logicalId: event.LogicalResourceId || null,
    resourceType: event.ResourceType ?? null,
    name: event.ValidationName ?? null,
    path: event.ValidationPath ?? null,
    reason: event.ValidationStatusReason ?? null,
  };
}

export function isValidationEvent(event: OperationEvent): boolean {
  return event.EventType === VALIDATION_EVENT;
}

/**
 * Leaves the properties of the resource out: they hold the values of NoEcho parameters in clear
 * text.
 */
export function toStackEvent(event: OperationEvent): StackEventDto {
  return {
    id: event.EventId ?? '',
    operationId: event.OperationId ?? null,
    operationType: event.OperationType ?? null,
    timestamp: toTime(event.Timestamp),
    logicalId: event.LogicalResourceId || null,
    physicalId: event.PhysicalResourceId || null,
    resourceType: event.ResourceType ?? null,
    status: event.ResourceStatus ?? null,
    statusReason: event.ResourceStatusReason?.trim() || null,
    detailedStatus: event.DetailedStatus ?? null,
    validation: isValidationEvent(event) ? toValidationFailure(event) : null,
  };
}

export function toStackResource(resource: StackResourceSummary): StackResourceDto {
  return {
    logicalId: resource.LogicalResourceId ?? '',
    physicalId: resource.PhysicalResourceId || null,
    type: resource.ResourceType ?? '',
    status: resource.ResourceStatus ?? '',
    statusReason: resource.ResourceStatusReason?.trim() || null,
    driftStatus: resource.DriftInformation?.StackResourceDriftStatus ?? null,
    updatedTime: toTime(resource.LastUpdatedTimestamp),
  };
}
