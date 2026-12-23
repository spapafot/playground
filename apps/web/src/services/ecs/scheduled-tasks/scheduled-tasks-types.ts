import type { ContainerOverrideInput, NetworkSettings } from '../clusters/clusters-types';

/** An EventBridge schedule that runs tasks on one cluster. */
export interface ScheduledTask {
  ruleName: string;
  ruleArn: string;
  description: string | null;
  state: 'ENABLED' | 'DISABLED';
  scheduleExpression: string;
  /** "family:revision", or a family when the rule follows its latest revision. */
  taskDefinition: string;
  taskCount: number;
  launchType: string | null;
  network: NetworkSettings | null;
  roleArn: string | null;
  containerOverrides: ContainerOverrideInput[];
  /** The rule's targets besides these tasks. */
  otherTargetCount: number;
}

export interface ScheduledTaskInput {
  description?: string;
  scheduleExpression: string;
  taskDefinition: string;
  taskCount: number;
  network?: NetworkSettings;
  containerOverrides: ContainerOverrideInput[];
  /** Without one the API uses ecsEventsRole, and makes it when the account has none. */
  roleArn?: string;
}

export interface CreateScheduledTaskInput extends ScheduledTaskInput {
  ruleName: string;
}
