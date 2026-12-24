import type { StatusIndicatorProps } from '@cloudscape-design/components/status-indicator';

import type { InstanceStateAction, InstanceStatusChecks, InstanceSummary } from './instances-types';

/** The emulator completes a transition in about half a second, so a second keeps up with it. */
export const TRANSITION_POLL_INTERVAL_MS = 1000;

const TRANSITIONAL_STATES = new Set(['pending', 'stopping', 'shutting-down']);
const INITIALIZING_STATUS = 'initializing';
const PASSED_STATUS = 'ok';
/** System and instance reachability; the emulator has no attached EBS check. */
const STATUS_CHECK_COUNT = 2;

type StateRule = (instance: InstanceSummary) => boolean;

const STATE_RULES: Readonly<Record<InstanceStateAction, StateRule>> = {
  stop: (instance) => instance.state === 'pending' || instance.state === 'running',
  start: (instance) => instance.state === 'stopped',
  reboot: (instance) => instance.state === 'running',
  hibernate: (instance) => instance.state === 'running' && instance.hibernationConfigured,
  terminate: (instance) => instance.state !== 'shutting-down' && instance.state !== 'terminated',
};

const STATE_NEEDS: Readonly<Record<InstanceStateAction, string>> = {
  stop: 'running',
  start: 'stopped',
  reboot: 'running',
  hibernate: 'running and was launched with hibernation on',
  terminate: 'not terminated',
};

/** Whether every selected instance allows the Instance state item. */
export function canChangeState(
  action: InstanceStateAction,
  instances: readonly InstanceSummary[],
): boolean {
  return instances.length > 0 && instances.every(STATE_RULES[action]);
}

/** Why the Instance state item is off; undefined when it is on or nothing is selected. */
export function stateChangeBlocker(
  action: InstanceStateAction,
  instances: readonly InstanceSummary[],
): string | undefined {
  if (instances.length === 0 || canChangeState(action, instances)) return undefined;
  const subject = instances.length === 1 ? 'the instance' : 'every selected instance';
  return `This action is available when ${subject} is ${STATE_NEEDS[action]}.`;
}

/** States and status checks that settle on their own, so the page keeps polling. */
export function isSettling(instance: InstanceSummary): boolean {
  if (instance.state && TRANSITIONAL_STATES.has(instance.state)) return true;
  if (instance.state !== 'running') return false;
  return (
    instance.statusChecks?.systemStatus === INITIALIZING_STATUS ||
    instance.statusChecks?.instanceStatus === INITIALIZING_STATUS
  );
}

export interface StatusCheckSummary {
  type: StatusIndicatorProps.Type;
  text: string;
}

/** The Status check column: "2/2 checks passed", "Initializing", or null when not running. */
export function summarizeStatusChecks(
  state: string | null,
  checks: InstanceStatusChecks | null,
): StatusCheckSummary | null {
  if (state !== 'running' || !checks) return null;
  const statuses = [checks.systemStatus, checks.instanceStatus];
  if (statuses.includes(INITIALIZING_STATUS)) return { type: 'pending', text: 'Initializing' };
  const passed = statuses.filter((status) => status === PASSED_STATUS).length;
  return {
    type: passed === STATUS_CHECK_COUNT ? 'success' : 'error',
    text: `${passed}/${STATUS_CHECK_COUNT} checks passed`,
  };
}

/** "<id> (<name>)" as in the split panel and detail headers, or the ID alone. */
export function instanceLabel(instance: Pick<InstanceSummary, 'instanceId' | 'name'>): string {
  return instance.name ? `${instance.instanceId} (${instance.name})` : instance.instanceId;
}
