// What the CloudFormation smoke scripts share: stacks that a step needs beside those that the pages
// make, waiting for a stack, and a clean-up that also deletes what a failed step left.
import { randomUUID } from 'node:crypto';
import { setTimeout as sleep } from 'node:timers/promises';

import { api } from './smoke-run.mjs';

const POLL_ATTEMPTS = 240;
const POLL_INTERVAL_MS = 250;
const NO_SETTINGS = {
  parameters: [],
  tags: {},
  capabilities: [],
  notificationArns: [],
  rollbackConfiguration: { monitoringTimeInMinutes: null, triggers: [] },
  disableRollback: false,
  retainExceptOnCreate: false,
};

function stackPath(stackId, suffix = '') {
  return `/cloudformation/stacks/${encodeURIComponent(stackId)}${suffix}`;
}

/** The page of a stack. Its ID is an ARN with slashes. */
export function stackPage(stackId, tab = 'info') {
  return `${stackPath(stackId)}?tab=${tab}`;
}

export function isMoving({ status }) {
  return status.endsWith('_IN_PROGRESS') && status !== 'REVIEW_IN_PROGRESS';
}

export async function readStack(stackId) {
  const response = await api('GET', stackPath(stackId));
  return response.status === 404 ? null : (await response.json()).stack;
}

/** Waits for the end of the operation that runs and returns the stack, null when it is gone. */
export async function settleStack(stackId) {
  for (let attempt = 0; attempt < POLL_ATTEMPTS; attempt += 1) {
    const stack = await readStack(stackId);
    if (!stack || !isMoving(stack)) return stack;
    await sleep(POLL_INTERVAL_MS);
  }
  throw new Error(`${stackId} did not settle in time`);
}

/** Waits until the operation that runs has finished with one resource. */
export async function waitForResource(stackId, logicalId, status) {
  for (let attempt = 0; attempt < POLL_ATTEMPTS; attempt += 1) {
    const { resources } = await (await api('GET', stackPath(stackId, '/resources'))).json();
    if (resources.find((resource) => resource.logicalId === logicalId)?.status === status) return;
    await sleep(POLL_INTERVAL_MS);
  }
  throw new Error(`${logicalId} did not reach ${status} in time`);
}

export async function createStack(name, body) {
  const response = await api('POST', '/cloudformation/stacks', {
    ...NO_SETTINGS,
    name,
    template: { kind: 'body', body },
    terminationProtection: false,
    clientRequestToken: randomUUID(),
  });
  const { stack } = await response.json();
  return settleStack(stack.id);
}

/** Starts an update and returns at once, for a step that needs the stack while it changes. */
export async function startUpdate(stackId, body) {
  const { status, updatedTime } = await readStack(stackId);
  await api('PUT', stackPath(stackId), {
    ...NO_SETTINGS,
    template: { kind: 'body', body },
    loaded: { status, updatedTime },
    clientRequestToken: randomUUID(),
  });
}

async function deleteStack(stackId) {
  const stack = await settleStack(stackId);
  if (!stack || stack.status === 'DELETE_COMPLETE') return;
  if (stack.terminationProtection) {
    await api('PUT', stackPath(stackId, '/termination-protection'), { enabled: false });
  }
  await api('POST', stackPath(stackId, '/delete'), {
    clientRequestToken: randomUUID(),
    ...(stack.status === 'DELETE_FAILED' ? { force: true } : {}),
  });
  const left = await settleStack(stackId);
  if (left && left.status !== 'DELETE_COMPLETE') {
    throw new Error(`${left.name} is still there: ${left.status} ${left.statusReason ?? ''}`);
  }
}

/**
 * Deletes every stack with the suffix in its name, the newest first: a stack that imports an output
 * is younger than the one that exports it. Each one gets its try, whatever fails.
 */
export async function deleteStacks(suffix) {
  const { stacks } = await (await api('GET', '/cloudformation/stacks')).json();
  const left = stacks
    .filter(({ name, status }) => name.includes(suffix) && status !== 'DELETE_COMPLETE')
    .sort((one, other) => other.createdTime.localeCompare(one.createdTime));
  for (const { id } of left) {
    await deleteStack(id).catch((error) => console.warn(`Clean-up: ${error.message}`));
  }
}
