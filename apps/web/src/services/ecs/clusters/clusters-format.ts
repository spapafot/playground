import type { StatusIndicatorProps } from '@cloudscape-design/components/status-indicator';

import { EMPTY_VALUE } from '../../../config';
import { formatCpuUnits, formatMemoryMib } from '../task-definitions/task-definitions-format';
import type { CapacityProviderStrategyItem, ServiceSummary, TaskSummary } from './clusters-types';

const GENERATED_SUFFIX_LENGTH = 6;
const GENERATED_SUFFIX_CHARACTERS = 'abcdefghijklmnopqrstuvwxyz0123456789';
// Convention: the console's word lists were not captured, only the shape of the names
const NAME_ADJECTIVES = [
  'amazing',
  'bright',
  'calm',
  'clever',
  'flowery',
  'gentle',
  'happy',
  'lively',
  'quiet',
  'shiny',
  'sunny',
  'wild',
];
const NAME_ANIMALS = [
  'badger',
  'bee',
  'crab',
  'eagle',
  'fox',
  'heron',
  'koala',
  'otter',
  'panda',
  'seal',
  'tiger',
  'wolf',
];

const STABLE_TASK_STATUSES = new Set(['RUNNING', 'STOPPED']);
const DRAINING_STATUS = 'DRAINING';
const IN_PROGRESS = 'IN_PROGRESS';

function pickRandom<Item>(items: readonly Item[]): Item {
  return items[Math.floor(Math.random() * items.length)] as Item;
}

/** A name in the shape the console generates: "flowery-wolf-qmm8im". */
export function generateResourceName(): string {
  const suffix = Array.from({ length: GENERATED_SUFFIX_LENGTH }, () =>
    pickRandom([...GENERATED_SUFFIX_CHARACTERS]),
  ).join('');
  return `${pickRandom(NAME_ADJECTIVES)}-${pickRandom(NAME_ANIMALS)}-${suffix}`;
}

/** "ACTIVE" as "Active", "IN_PROGRESS" as "In progress", as the console shows statuses. */
export function formatEcsStatus(status: string | null | undefined): string {
  if (!status) return EMPTY_VALUE;
  const words = status.toLowerCase().replaceAll('_', ' ');
  return words.charAt(0).toUpperCase() + words.slice(1);
}

export function statusIndicatorType(status: string | null | undefined): StatusIndicatorProps.Type {
  switch (status) {
    case 'ACTIVE':
    case 'RUNNING':
    case 'COMPLETED':
    case 'PRIMARY':
    case 'HEALTHY':
      return 'success';
    case 'PROVISIONING':
    case 'PENDING':
    case 'ACTIVATING':
      return 'pending';
    case 'DEACTIVATING':
    case 'STOPPING':
    case 'DEPROVISIONING':
    case 'DRAINING':
    case IN_PROGRESS:
      return 'in-progress';
    case 'FAILED':
    case 'UNHEALTHY':
      return 'error';
    case 'STOPPED':
    case 'INACTIVE':
      return 'stopped';
    default:
      return 'info';
  }
}

/** The list's "CloudWatch monitoring" column and the overview's value. */
export function formatContainerInsights(setting: string | null): string {
  if (setting === 'enhanced') return 'Container Insights with enhanced observability';
  if (setting === 'enabled') return 'Container Insights';
  return 'Default';
}

/** Whether Container Insights, with or without enhanced observability, publishes metrics. */
export function isInsightsOn(setting: string | null): boolean {
  return setting === 'enabled' || setting === 'enhanced';
}

export function formatDefaultStrategy(strategy: readonly CapacityProviderStrategyItem[]): string {
  if (strategy.length === 0) return 'No default found';
  return strategy.map((item) => item.capacityProvider).join(', ');
}

/** "No tasks running", or "<n> Pending | <n> Running". */
export function formatTaskCounts(pendingCount: number, runningCount: number): string {
  if (pendingCount === 0 && runningCount === 0) return 'No tasks running';
  return `${pendingCount} Pending | ${runningCount} Running`;
}

/** The launch type, or the capacity providers of the strategy. */
export function formatCompute(
  launchType: string | null,
  strategy: readonly CapacityProviderStrategyItem[],
): string {
  if (strategy.length > 0) return strategy.map((item) => item.capacityProvider).join(', ');
  return launchType ?? EMPTY_VALUE;
}

/** "CPU | Memory" in the task definition pages' style: ".25 vCPU | .5 GB". */
export function formatCpuMemory(cpu: string | null, memory: string | null): string {
  return `${formatTaskCpu(cpu)} | ${formatTaskMemory(memory)}`;
}

export function formatTaskCpu(cpu: string | null): string {
  return formatCpuUnits(cpu ?? undefined);
}

export function formatTaskMemory(memory: string | null): string {
  return formatMemoryMib(memory ?? undefined);
}

/** "family:revision" split in two; null when it does not have that shape. */
export function splitTaskDefinition(
  taskDefinition: string | null,
): { family: string; revision: number } | null {
  const match = taskDefinition?.match(/^(.+):(\d+)$/);
  if (!match?.[1] || !match[2]) return null;
  return { family: match[1], revision: Number(match[2]) };
}

/** A task still on its way to RUNNING or STOPPED. */
export function isTaskMoving(task: Pick<TaskSummary, 'lastStatus' | 'desiredStatus'>): boolean {
  return !STABLE_TASK_STATUSES.has(task.lastStatus) || task.lastStatus !== task.desiredStatus;
}

/** A service that is deploying, placing tasks or draining. */
export function isServiceMoving(
  service: Pick<
    ServiceSummary,
    'status' | 'pendingCount' | 'runningCount' | 'desiredCount' | 'rolloutState'
  >,
): boolean {
  return (
    service.status === DRAINING_STATUS ||
    service.rolloutState === IN_PROGRESS ||
    service.pendingCount > 0 ||
    service.runningCount !== service.desiredCount
  );
}
