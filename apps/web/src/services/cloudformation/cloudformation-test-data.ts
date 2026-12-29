import type {
  ChangeSetDetail,
  StackDetail,
  StackEvent,
  StackSummary,
  TemplateParameter,
  TemplateSummary,
} from './cloudformation-types';

const ARN_PREFIX = 'arn:aws:cloudformation:us-east-1:000000000000';

export function stackIdOf(name: string): string {
  return `${ARN_PREFIX}:stack/${name}/11111111-2222-3333-4444-555555555555`;
}

export function changeSetIdOf(name: string): string {
  return `${ARN_PREFIX}:changeSet/${name}/99999999-8888-7777-6666-555555555555`;
}

/** The path of the API for a stack, with its ID as one encoded segment. */
export function stackApi(name: string, suffix = ''): string {
  return `/api/cloudformation/stacks/${encodeURIComponent(stackIdOf(name))}${suffix}`;
}

export function changeSetApi(stackName: string, name: string, suffix = ''): string {
  return stackApi(stackName, `/change-sets/${encodeURIComponent(changeSetIdOf(name))}${suffix}`);
}

export function stackSummary(name: string, change: Partial<StackSummary> = {}): StackSummary {
  return {
    id: stackIdOf(name),
    name,
    status: 'CREATE_COMPLETE',
    description: null,
    createdTime: '2026-12-01T10:00:00.000Z',
    updatedTime: null,
    deletedTime: null,
    parentId: null,
    rootId: null,
    driftStatus: 'NOT_CHECKED',
    ...change,
  };
}

export function stackDetail(name: string, change: Partial<StackDetail> = {}): StackDetail {
  return {
    ...stackSummary(name),
    statusReason: null,
    detailedStatus: null,
    lastDriftCheckTime: null,
    terminationProtection: false,
    roleArn: null,
    disableRollback: false,
    retainExceptOnCreate: false,
    timeoutInMinutes: null,
    notificationArns: [],
    rollbackConfiguration: { monitoringTimeInMinutes: null, triggers: [] },
    parameters: [],
    outputs: [],
    tags: {},
    latestOperations: [],
    ...change,
  };
}

export function stackEvent(id: string, change: Partial<StackEvent> = {}): StackEvent {
  return {
    id,
    operationId: 'operation-1',
    operationType: 'CREATE_STACK',
    timestamp: '2026-12-01T10:00:00.000Z',
    logicalId: id,
    physicalId: null,
    resourceType: 'AWS::SQS::Queue',
    status: 'CREATE_COMPLETE',
    statusReason: null,
    detailedStatus: null,
    validation: null,
    ...change,
  };
}

export function templateParameter(
  key: string,
  change: Partial<TemplateParameter> = {},
): TemplateParameter {
  return {
    key,
    type: 'String',
    description: null,
    noEcho: false,
    hasDefault: false,
    defaultValue: null,
    allowedValues: [],
    label: null,
    ...change,
  };
}

export function templateSummary(change: Partial<TemplateSummary> = {}): TemplateSummary {
  return {
    description: null,
    parameters: [],
    parameterGroups: [],
    capabilities: [],
    capabilitiesReason: null,
    resourceTypes: ['AWS::SQS::Queue'],
    transforms: [],
    ...change,
  };
}

export function changeSetDetail(
  stackName: string,
  name: string,
  change: Partial<ChangeSetDetail> = {},
): ChangeSetDetail {
  return {
    id: changeSetIdOf(name),
    name,
    status: 'CREATE_COMPLETE',
    statusReason: null,
    executionStatus: 'AVAILABLE',
    createdTime: '2026-12-02T10:00:00.000Z',
    description: null,
    rootChangeSetId: null,
    stackId: stackIdOf(stackName),
    stackName,
    parentChangeSetId: null,
    isEmpty: false,
    disableRollback: false,
    includeNestedStacks: false,
    parameters: [],
    tags: {},
    capabilities: [],
    notificationArns: [],
    rollbackConfiguration: { monitoringTimeInMinutes: null, triggers: [] },
    changes: [],
    validationFailures: [],
    ...change,
  };
}
