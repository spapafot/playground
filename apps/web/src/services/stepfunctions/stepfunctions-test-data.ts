import type {
  Alias,
  DefinitionValidation,
  ExecutionDetail,
  ExecutionEvent,
  ExecutionSummary,
  StateMachineDetail,
  StateMachineSummary,
  Version,
} from './stepfunctions-types';

export const STATES_ARN_PREFIX = 'arn:aws:states:us-east-1:000000000000';
export const ROLE_ARN = 'arn:aws:iam::000000000000:role/orders-role';

/** With a layout and an order of keys that a parser would not give back. */
export const DEFINITION = `{
  "StartAt": "Check",
  "States": {
    "Check": {"Next": "Send", "Type": "Pass"},
    "Send": {
      "Type": "Task",
      "Resource": "arn:aws:states:::sqs:sendMessage",
      "End": true
    }
  }
}`;

export const VALID: DefinitionValidation = { isValid: true, diagnostics: [], isTruncated: false };

export function stateMachineSummary(
  name: string,
  changes: Partial<StateMachineSummary> = {},
): StateMachineSummary {
  return {
    name,
    arn: `${STATES_ARN_PREFIX}:stateMachine:${name}`,
    type: 'STANDARD',
    status: 'ACTIVE',
    createdAt: '2026-12-01T08:00:00.000Z',
    ...changes,
  };
}

export function stateMachineDetail(
  name: string,
  changes: Partial<StateMachineDetail> = {},
): StateMachineDetail {
  return {
    ...stateMachineSummary(name),
    definition: DEFINITION,
    roleArn: ROLE_ARN,
    logging: { level: 'OFF', includesExecutionData: false, logGroupName: null },
    isTracingEnabled: false,
    kmsKeyId: null,
    tags: {},
    ...changes,
  };
}

export function executionSummary(
  stateMachineName: string,
  name: string,
  changes: Partial<ExecutionSummary> = {},
): ExecutionSummary {
  return {
    name,
    arn: `${STATES_ARN_PREFIX}:execution:${stateMachineName}:${name}`,
    status: 'SUCCEEDED',
    startedAt: '2026-12-01T09:00:00.250Z',
    stoppedAt: '2026-12-01T09:00:01.750Z',
    redriveCount: 0,
    version: null,
    alias: null,
    ...changes,
  };
}

export function executionDetail(
  stateMachineName: string,
  name: string,
  changes: Partial<ExecutionDetail> = {},
): ExecutionDetail {
  return {
    ...executionSummary(stateMachineName, name),
    redrivenAt: null,
    input: '{"order":17}',
    output: '{"sent":true}',
    error: null,
    cause: null,
    redriveStatus: 'NOT_REDRIVABLE',
    redriveStatusReason: 'Execution is SUCCEEDED and cannot be redriven',
    ...changes,
  };
}

export function version(number: string, changes: Partial<Version> = {}): Version {
  return {
    version: number,
    arn: `${STATES_ARN_PREFIX}:stateMachine:orders:${number}`,
    description: '',
    createdAt: '2026-12-01T10:00:00.000Z',
    lastExecutedAt: null,
    ...changes,
  };
}

export function alias(name: string, changes: Partial<Alias> = {}): Alias {
  return {
    name,
    arn: `${STATES_ARN_PREFIX}:stateMachine:orders:${name}`,
    description: '',
    routes: [{ version: '1', weight: 100 }],
    createdAt: '2026-12-01T10:10:00.000Z',
    updatedAt: '2026-12-01T10:10:00.000Z',
    ...changes,
  };
}

/** Events with the IDs and the times that follow from their order, 100 ms apart. */
export function executionEvents(
  ...events: Array<[type: string, details?: Record<string, unknown>]>
): ExecutionEvent[] {
  const start = Date.parse('2026-12-01T09:00:00.250Z');
  return events.map(([type, details = {}], index) => ({
    id: index + 1,
    previousEventId: index,
    type,
    timestamp: new Date(start + index * 100).toISOString(),
    details,
  }));
}
