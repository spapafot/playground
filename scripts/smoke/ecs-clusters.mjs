// Browser smoke test for the ECS clusters area: clusters, services and tasks. Needs the API, the
// web dev server and the emulator. It registers an nginx task definition through the API, then
// drives Create cluster, the clusters list, Update cluster, Create service, the service tabs,
// Update service, Delete service, Run task (with an environment override), the task page and its
// tags, the multi-select Stop on the cluster Tasks tab and Delete cluster. Everything it makes is
// deleted again; the task definition revision is deregistered and deleted.
// Usage: node scripts/smoke/ecs-clusters.mjs [screenshot directory]
// Env: PLAYGROUND_WEB_URL (default http://localhost:5173), PLAYGROUND_API_URL (default
// http://127.0.0.1:8787/api).
import { mkdirSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { chromium } from 'playwright-core';

import { containerInsightsLogGroup } from './lib/ecs-smoke.mjs';
import { PAGE_OPTIONS } from './lib/page-options.mjs';
import { takePagePicture } from './lib/page-picture.mjs';
import { watchConsole } from './lib/watch-console.mjs';

const BASE_URL = process.env.PLAYGROUND_WEB_URL ?? 'http://localhost:5173';
const API_URL = process.env.PLAYGROUND_API_URL ?? 'http://127.0.0.1:8787/api';
const STEP_TIMEOUT_MS = 20_000;
// The first pull of an image can take a while; later tasks start in a few seconds
const TASK_START_TIMEOUT_MS = 90_000;
const CLEANUP_TIMEOUT_MS = 60_000;
const POLL_MS = 1000;
const SETTLE_MS = 1500;
const NGINX_IMAGE = 'public.ecr.aws/docker/library/nginx:latest';
const TRANSIENT_DEV_SERVER_ERROR =
  /Outdated Optimize Dep|Failed to fetch dynamically imported module|error loading dynamically imported module/;

// Screenshots stay out of the repository unless a directory is given
const screenshotDirectory =
  process.argv[2] ?? path.join(os.tmpdir(), 'playground-smoke', 'ecs-clusters');
mkdirSync(screenshotDirectory, { recursive: true });

const suffix = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
const clusterName = `lc-ecs-smoke-${suffix}`;
const serviceName = `lc-ecs-smoke-svc-${suffix}`;
const family = `lc-ecs-smoke-web-${suffix}`;
const clusterPath = `/ecs/clusters/${encodeURIComponent(clusterName)}`;
const clusterApiPath = `/ecs/clusters/${encodeURIComponent(clusterName)}`;

const problems = [];
let isWarmingUp = false;
let transientErrorCount = 0;
let screenshotIndex = 0;
let revision = null;

function log(message) {
  console.log(`[ecs-clusters smoke] ${message}`);
}

function recordProblem(problem) {
  if (TRANSIENT_DEV_SERVER_ERROR.test(problem)) {
    transientErrorCount += 1;
    return;
  }
  if (!isWarmingUp) problems.push(problem);
}

async function api(method, apiPath, body) {
  const response = await fetch(`${API_URL}${apiPath}`, {
    method,
    headers: body === undefined ? undefined : { 'content-type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  if (!response.ok && response.status !== 404) {
    throw new Error(`${method} ${apiPath} answered ${response.status}: ${await response.text()}`);
  }
  return response.status === 204 || response.status === 404 ? null : response.json();
}

async function waitUntil(check, timeoutMs, description) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (await check()) return;
    await new Promise((resolve) => setTimeout(resolve, POLL_MS));
  }
  throw new Error(`Timed out waiting for ${description}`);
}

async function screenshot(page, label) {
  screenshotIndex += 1;
  const fileName = `${String(screenshotIndex).padStart(2, '0')}-${label}.png`;
  await takePagePicture(page, path.join(screenshotDirectory, fileName));
}

function watchForProblems(page) {
  watchConsole(page, recordProblem);
  page.on('response', (response) => {
    const url = response.url();
    if (url.includes('/api/') && response.status() >= 400) {
      recordProblem(`API ${response.request().method()} ${url} -> ${response.status()}`);
    }
  });
}

async function openPage(page, url, readyLocator) {
  const transientErrorsBefore = transientErrorCount;
  await page.goto(url);
  try {
    await readyLocator.waitFor();
  } catch (error) {
    if (transientErrorCount === transientErrorsBefore) throw error;
    log(`Dev server re-bundled its dependencies; reloading ${url}`);
    await page.goto(url);
    await readyLocator.waitFor();
  }
}

async function warmUp(page) {
  log('Warming up the dev server');
  isWarmingUp = true;
  try {
    for (const warmUpPath of ['/ecs/clusters', '/ecs/clusters/create']) {
      await page.goto(`${BASE_URL}${warmUpPath}`);
      await page.waitForLoadState('networkidle').catch(() => {});
    }
  } finally {
    await page.waitForTimeout(SETTLE_MS);
    isWarmingUp = false;
  }
}

async function expectFlash(page, text) {
  await page.getByText(text, { exact: false }).first().waitFor();
}

async function registerTaskDefinition() {
  const { taskDefinition } = await api('POST', '/ecs/task-definitions', {
    family,
    networkMode: 'awsvpc',
    requiresCompatibilities: ['FARGATE'],
    cpu: '256',
    memory: '512',
    containerDefinitions: [{ name: 'web', image: NGINX_IMAGE, essential: true }],
  });
  revision = taskDefinition.revision;
  log(`Registered ${family}:${revision}`);
}

async function createClusterInForm(page) {
  await openPage(
    page,
    `${BASE_URL}/ecs/clusters/create`,
    page.getByRole('heading', { level: 1, name: 'Create cluster' }),
  );
  await page.getByRole('textbox', { name: 'Cluster name' }).fill(clusterName);
  await page.getByText('Fargate only').waitFor();
  await screenshot(page, 'create-cluster');
  await page.getByRole('button', { name: 'Create', exact: true }).click();
  await expectFlash(page, `Cluster ${clusterName} has been created successfully.`);
  await page.getByRole('heading', { level: 1, name: clusterName }).waitFor();
  await page.getByText('Cluster overview').waitFor();
  await screenshot(page, 'cluster-page');
  log('Created the cluster in the form');
}

async function checkClustersListAndUpdate(page) {
  await openPage(
    page,
    `${BASE_URL}/ecs/clusters`,
    page.getByRole('link', { name: clusterName, exact: true }),
  );
  await screenshot(page, 'clusters-list');
  await page.getByRole('link', { name: clusterName, exact: true }).click();
  await page.getByRole('button', { name: 'Update cluster' }).click();
  await page.getByRole('heading', { level: 1, name: 'Update cluster' }).waitFor();
  await page.getByRole('radio', { name: /^Container Insights$/ }).check();
  await screenshot(page, 'update-cluster');
  await page.getByRole('button', { name: 'Update', exact: true }).click();
  await expectFlash(page, `Cluster ${clusterName} has been updated.`);
  await page.getByRole('heading', { level: 1, name: clusterName }).waitFor();
  await page.getByText('Container Insights', { exact: true }).first().waitFor();
  await openPage(
    page,
    `${BASE_URL}${clusterPath}?tab=infrastructure`,
    page.getByRole('cell', { name: 'FARGATE_SPOT' }).first(),
  );
  await screenshot(page, 'infrastructure-tab');
  log('The clusters list, Update cluster and the Infrastructure tab work');
}

async function createServiceInForm(page) {
  await openPage(
    page,
    `${BASE_URL}${clusterPath}/services/create?taskDefinition=${encodeURIComponent(family)}`,
    page.getByRole('heading', { level: 1, name: 'Create service' }),
  );
  await page.getByText(`${revision} (LATEST)`).waitFor();
  await page.getByRole('textbox', { name: 'Service name' }).fill(serviceName);
  // The default VPC's subnets and its default security group are chosen for the user
  await page.getByText('default', { exact: true }).first().waitFor();
  await screenshot(page, 'create-service');
  await page.getByRole('button', { name: 'Create', exact: true }).click();
  await expectFlash(page, `Service ${serviceName} has been created successfully.`);
  await page.getByRole('heading', { level: 1, name: serviceName }).waitFor();
  // The page polls while the service deploys
  await page.getByText('0 Pending | 1 Running').waitFor({ timeout: TASK_START_TIMEOUT_MS });
  await screenshot(page, 'service-page');
  log('Created the service in the form and it reached 1 running task');
}

async function checkServiceTabs(page) {
  await page.getByRole('tab', { name: 'Deployments' }).click();
  await page
    .getByRole('cell', { name: `${family}:${revision}` })
    .first()
    .waitFor();
  await page.getByRole('tab', { name: 'Events' }).click();
  await page.getByPlaceholder('Filter events').waitFor();
  await screenshot(page, 'service-events');
  await page.getByRole('tab', { name: 'Configuration and networking' }).click();
  await page.getByText('Network configuration').waitFor();
  await page.getByText('Turned on', { exact: true }).first().waitFor();
  await screenshot(page, 'service-configuration');
  await page.getByRole('tab', { name: 'Tasks' }).click();
  await page
    .getByRole('link', { name: /^[0-9a-f]{32}$/ })
    .first()
    .waitFor();
  log('The service tabs show the deployment, events, networking and task');
}

async function updateAndDeleteService(page) {
  await page.getByRole('button', { name: 'Update service' }).click();
  await page.getByRole('heading', { level: 1, name: `Update ${serviceName}` }).waitFor();
  const desiredTasks = page.getByRole('spinbutton', { name: 'Desired tasks' });
  await desiredTasks.fill('0');
  await page.getByRole('checkbox', { name: /Force new deployment/ }).check();
  await screenshot(page, 'update-service');
  await page.getByRole('button', { name: 'Update', exact: true }).click();
  await expectFlash(page, `Service ${serviceName} has been updated.`);
  await page.getByText('Desired tasks: 0').waitFor();
  await page.getByRole('button', { name: 'Delete service' }).click();
  const dialog = page.getByRole('dialog', { name: `Delete ${serviceName}?` });
  await dialog.getByRole('checkbox', { name: 'Force delete' }).check();
  await dialog.getByRole('textbox').fill('delete');
  await dialog.getByRole('button', { name: 'Delete', exact: true }).click();
  await expectFlash(page, `Service ${serviceName} has been deleted.`);
  await page.getByRole('heading', { level: 1, name: clusterName }).waitFor();
  log('Update service and Delete service work');
}

async function runTaskInForm(page) {
  await openPage(
    page,
    `${BASE_URL}${clusterPath}/run-task?taskDefinition=${encodeURIComponent(`${family}:${revision}`)}`,
    page.getByRole('heading', { level: 1, name: 'Run task' }),
  );
  await page.getByText(`${revision} (LATEST)`).waitFor();
  await page.getByText('default', { exact: true }).first().waitFor();
  await page.getByRole('button', { name: 'Task overrides - optional' }).click();
  await page.getByRole('button', { name: 'Add environment variable' }).click();
  await page.getByRole('textbox', { name: 'Environment variable 1 key for web' }).fill('SMOKE');
  await page.getByRole('textbox', { name: 'Environment variable 1 value for web' }).fill('yes');
  await screenshot(page, 'run-task');
  await page.getByRole('button', { name: 'Create', exact: true }).click();
  await expectFlash(page, 'Created 1 task.');
  const taskLink = page.getByRole('link', { name: /^[0-9a-f]{32}$/ }).first();
  await taskLink.waitFor();
  const taskId = (await taskLink.innerText()).trim();
  await screenshot(page, 'cluster-tasks');
  log(`Ran task ${taskId} in the form`);
  return taskId;
}

async function checkTaskPage(page, taskId) {
  await openPage(
    page,
    `${BASE_URL}${clusterPath}/tasks/${taskId}`,
    page.getByRole('heading', { level: 1, name: taskId }),
  );
  await page
    .getByRole('region', { name: 'Task overview' })
    .or(page.getByText('Task overview'))
    .first()
    .waitFor();
  await page.getByText(NGINX_IMAGE).waitFor();
  // The page polls until the task and its container leave Pending ("Running" alone would also
  // match the desired status)
  await page
    .getByText('Pending', { exact: true })
    .first()
    .waitFor({ state: 'detached', timeout: TASK_START_TIMEOUT_MS });
  await page.getByRole('row').filter({ hasText: NGINX_IMAGE }).getByText('Running').waitFor();
  await screenshot(page, 'task-page');
  await page.getByRole('tab', { name: 'Tags' }).click();
  await page.getByRole('button', { name: 'Manage tags' }).click();
  const dialog = page.getByRole('dialog', { name: 'Manage tags' });
  await dialog.getByRole('button', { name: 'Add tag' }).click();
  await dialog.getByPlaceholder('Enter key').fill('team');
  await dialog.getByPlaceholder('Enter value').fill('smoke');
  await dialog.getByRole('button', { name: 'Save' }).click();
  await expectFlash(page, `Tags of ${taskId} have been updated.`);
  await page.getByRole('cell', { name: 'smoke' }).waitFor();
  log('The task page shows the running task and saves its tags');
}

async function stopTaskFromTable(page, taskId) {
  await openPage(
    page,
    `${BASE_URL}${clusterPath}?tab=tasks`,
    page.getByRole('link', { name: taskId }),
  );
  await page.getByRole('checkbox', { name: `Select ${taskId}` }).check();
  await page.getByRole('button', { name: 'Stop', exact: true }).click();
  await page.getByRole('menuitem', { name: 'Stop selected' }).click();
  const dialog = page.getByRole('dialog', { name: 'Stop task' });
  await dialog.getByText(taskId).waitFor();
  await dialog.getByRole('button', { name: 'Stop', exact: true }).click();
  await expectFlash(page, 'Stopped 1 task.');
  await screenshot(page, 'stopped-task');
  log('Stopped the task from the cluster Tasks tab');
}

async function deleteClusterInModal(page) {
  // A cluster still holding stopping tasks answers ClusterContainsTasksException
  await waitUntil(
    async () => {
      const { tasks } = await api('GET', `${clusterApiPath}/tasks?desiredStatus=ANY`);
      return tasks.every((task) => task.lastStatus === 'STOPPED');
    },
    CLEANUP_TIMEOUT_MS,
    'the tasks to stop',
  );
  await openPage(
    page,
    `${BASE_URL}${clusterPath}`,
    page.getByRole('heading', { level: 1, name: clusterName }),
  );
  await page.getByRole('button', { name: 'Delete cluster' }).click();
  const dialog = page.getByRole('dialog', { name: `Delete ${clusterName}?` });
  await dialog.getByRole('textbox').fill('delete');
  await dialog.getByRole('button', { name: 'Delete', exact: true }).click();
  await expectFlash(page, `Cluster ${clusterName} has been deleted.`);
  await page.getByRole('link', { name: clusterName, exact: true }).waitFor({ state: 'detached' });
  log('Deleted the cluster');
}

async function cleanUp() {
  try {
    const cluster = await api('GET', clusterApiPath);
    if (cluster) {
      const { services } = await api('GET', `${clusterApiPath}/services`);
      for (const service of services) {
        await api(
          'DELETE',
          `${clusterApiPath}/services/${encodeURIComponent(service.serviceName)}?force=true`,
        );
      }
      const { tasks } = await api('GET', `${clusterApiPath}/tasks?desiredStatus=RUNNING`);
      if (tasks.length > 0) {
        await api('POST', `${clusterApiPath}/tasks/stop`, {
          taskIds: tasks.map((task) => task.taskId),
        });
      }
      await waitUntil(
        async () => {
          const response = await fetch(`${API_URL}${clusterApiPath}`, { method: 'DELETE' });
          return response.status === 204 || response.status === 404;
        },
        CLEANUP_TIMEOUT_MS,
        'the cluster to delete',
      );
    }
  } catch (error) {
    problems.push(`cleanup of ${clusterName} failed: ${error.message}`);
  }
  try {
    // Update cluster turned Container Insights on
    const logGroupName = containerInsightsLogGroup(clusterName);
    await api('DELETE', `/cloudwatch/log-groups/${encodeURIComponent(logGroupName)}`);
  } catch (error) {
    problems.push(`cleanup of the log group of ${clusterName} failed: ${error.message}`);
  }
  if (revision === null) return;
  try {
    const revisionPath = `/ecs/task-definitions/${encodeURIComponent(family)}/${revision}`;
    await api('POST', `${revisionPath}/deregister`);
    await api('DELETE', revisionPath);
  } catch (error) {
    problems.push(`cleanup of ${family}:${revision} failed: ${error.message}`);
  }
}

async function main() {
  const browser = await chromium.launch({ channel: 'msedge', headless: true });
  try {
    await registerTaskDefinition();
    const page = await browser.newPage({ ...PAGE_OPTIONS });
    page.setDefaultTimeout(STEP_TIMEOUT_MS);
    watchForProblems(page);
    await warmUp(page);
    await createClusterInForm(page);
    await checkClustersListAndUpdate(page);
    await createServiceInForm(page);
    await checkServiceTabs(page);
    await updateAndDeleteService(page);
    const taskId = await runTaskInForm(page);
    await checkTaskPage(page, taskId);
    await stopTaskFromTable(page, taskId);
    await deleteClusterInModal(page);
  } catch (error) {
    problems.push(`step failed: ${error instanceof Error ? error.message : String(error)}`);
  } finally {
    await browser.close();
    await cleanUp();
  }

  log(`Screenshots: ${screenshotDirectory}`);
  if (problems.length > 0) {
    console.error(
      `[ecs-clusters smoke] ${problems.length} problem(s):\n- ${problems.join('\n- ')}`,
    );
    process.exit(1);
  }
  log('All checks passed');
}

await main();
