// Browser smoke test for the AgentCore runtime area: Overview, Agents (empty state and list),
// "Create runtime" with an image pushed to ECR and a new service role, the agent details
// (versions, endpoints: add, edit, delete), "Update agent", and deleting agents from the details
// page (with the "delete the endpoints first" path) and from the list, with an agent from an
// uploaded .zip file whose user pool the form creates. Needs the API, the web dev
// server and the emulator running. Everything it creates is deleted at the end.
// Usage: node scripts/smoke/agentcore-runtime.mjs [screenshot directory]
// Env: PLAYGROUND_WEB_URL (default http://localhost:5173), PLAYGROUND_API_URL (default
// http://127.0.0.1:8787/api).
import { Buffer } from 'node:buffer';
import { createHash } from 'node:crypto';
import { mkdirSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { strToU8, zipSync } from 'fflate';
import { chromium } from 'playwright-core';

import { expectTitle } from './lib/expect-title.mjs';
import { PAGE_OPTIONS } from './lib/page-options.mjs';
import { takePagePicture } from './lib/page-picture.mjs';
import { watchConsole } from './lib/watch-console.mjs';

const BASE_URL = process.env.PLAYGROUND_WEB_URL ?? 'http://localhost:5173';
const API_URL = process.env.PLAYGROUND_API_URL ?? 'http://127.0.0.1:8787/api';
const STEP_TIMEOUT_MS = 20_000;
const SETTLE_TIMEOUT_MS = 20_000;
const POLL_INTERVAL_MS = 500;
const SETTLE_MS = 1500;
const TRANSIENT_DEV_SERVER_ERROR =
  /Outdated Optimize Dep|Failed to fetch dynamically imported module|error loading dynamically imported module/;
const AGENT_ID_IN_URL = /\/bedrock-agentcore\/agents\/([^/?]+)$/;
const TAR_BLOCK_SIZE = 512;
const OCTAL_RADIX = 8;
const POOL_ID_IN_URL = /amazonaws\.com\/([^/]+)\/\.well-known/;
const AGENT_CODE = `from bedrock_agentcore.runtime import BedrockAgentCoreApp

app = BedrockAgentCoreApp()


@app.entrypoint
def invoke(payload):
    return {"answer": "Hello from the smoke test"}


if __name__ == "__main__":
    app.run()
`;

const screenshotDirectory =
  process.argv[2] ?? path.join(os.tmpdir(), 'playground-smoke', 'agentcore-runtime');
mkdirSync(screenshotDirectory, { recursive: true });

// Runtime and endpoint names allow only letters, digits and "_"; roles and repositories "-"
const suffix = `${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
const agentName = `lc_agentcore_runtime_smoke_${suffix}`;
const listAgentName = `lc_agentcore_runtime_smoke_list_${suffix}`;
const pinnedEndpointName = `lc_agentcore_runtime_ep_${suffix}`;
const extraEndpointName = `lc_agentcore_runtime_extra_${suffix}`;
const hyphenSuffix = suffix.replace('_', '-');
const roleName = `lc-agentcore-runtime-smoke-role-${hyphenSuffix}`;
const repositoryName = `lc-agentcore-runtime-smoke-${hyphenSuffix}`;
const bucketName = `lc-agentcore-runtime-${hyphenSuffix}`;

const problems = [];
const transientProblems = [];
let isWarmingUp = false;
let expectedConflictUrl = null;
let transientErrorCount = 0;
let screenshotIndex = 0;
let repositoryCreated = false;
let poolId = null;

function log(message) {
  console.log(`[agentcore-runtime smoke] ${message}`);
}

function recordProblem(problem) {
  if (TRANSIENT_DEV_SERVER_ERROR.test(problem)) {
    transientErrorCount += 1;
    if (!isWarmingUp) transientProblems.push(problem);
    return;
  }
  if (!isWarmingUp) problems.push(problem);
}

async function api(apiPath, init) {
  const response = await fetch(`${API_URL}${apiPath}`, init);
  if (!response.ok) {
    throw new Error(`${apiPath} answered ${response.status}: ${await response.text()}`);
  }
  return response.status === 204 ? null : response.json();
}

function jsonInit(method, body) {
  return { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) };
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function waitUntil(description, read, isDone) {
  const deadline = Date.now() + SETTLE_TIMEOUT_MS;
  for (;;) {
    const value = await read();
    if (isDone(value)) return value;
    if (Date.now() > deadline) throw new Error(`Timed out waiting for ${description}`);
    await sleep(POLL_INTERVAL_MS);
  }
}

function escapeRegExp(text) {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

// A one-layer OCI image layout, as `docker save` writes it, for the ECR import route
function tarHeader(name, size, type) {
  const block = Buffer.alloc(TAR_BLOCK_SIZE, 0);
  block.write(name.slice(0, 100), 0);
  block.write('0000644\0', 100);
  block.write('0000000\0', 108);
  block.write('0000000\0', 116);
  block.write(`${size.toString(OCTAL_RADIX).padStart(11, '0')}\0`, 124);
  block.write(`${'0'.repeat(11)}\0`, 136);
  block.write(' '.repeat(8), 148);
  block.write(type, 156);
  block.write('ustar\0', 257);
  block.write('00', 263);
  let checksum = 0;
  for (const byte of block) checksum += byte;
  block.write(`${checksum.toString(OCTAL_RADIX).padStart(6, '0')}\0 `, 148);
  return block;
}

function tarArchive(entries) {
  const parts = [];
  for (const entry of entries) {
    const content = Buffer.from(entry.content);
    parts.push(tarHeader(entry.name, content.length, entry.type ?? '0'), content);
    parts.push(Buffer.alloc((TAR_BLOCK_SIZE - (content.length % TAR_BLOCK_SIZE)) % TAR_BLOCK_SIZE));
  }
  parts.push(Buffer.alloc(TAR_BLOCK_SIZE * 2));
  return Buffer.concat(parts);
}

function digestOf(content) {
  return `sha256:${createHash('sha256').update(content).digest('hex')}`;
}

function blobName(digest) {
  return `blobs/sha256/${digest.slice('sha256:'.length)}`;
}

function tinyImageArchive() {
  const layer = Buffer.from('Playground AgentCore runtime smoke test');
  const config = Buffer.from(JSON.stringify({ architecture: 'amd64', os: 'linux' }));
  const manifest = JSON.stringify({
    schemaVersion: 2,
    mediaType: 'application/vnd.oci.image.manifest.v1+json',
    config: {
      mediaType: 'application/vnd.oci.image.config.v1+json',
      digest: digestOf(config),
      size: config.length,
    },
    layers: [
      {
        mediaType: 'application/vnd.oci.image.layer.v1.tar',
        digest: digestOf(layer),
        size: layer.length,
      },
    ],
  });
  const index = JSON.stringify({
    schemaVersion: 2,
    mediaType: 'application/vnd.oci.image.index.v1+json',
    manifests: [
      {
        mediaType: 'application/vnd.oci.image.manifest.v1+json',
        digest: digestOf(manifest),
        size: manifest.length,
      },
    ],
  });
  return tarArchive([
    { name: 'blobs/', content: '', type: '5' },
    { name: blobName(digestOf(manifest)), content: manifest },
    { name: blobName(digestOf(config)), content: config },
    { name: blobName(digestOf(layer)), content: layer },
    { name: 'index.json', content: index },
    { name: 'oci-layout', content: '{"imageLayoutVersion":"1.0.0"}' },
  ]);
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
    if (!url.includes('/api/') || response.status() < 400) return;
    // The tested agent has a container image, which the emulator does not start
    if (response.status() === 400 && url.endsWith('/invocations')) return;
    // The emulator refuses to delete an agent with endpoints; the dialog handles that 409
    const method = response.request().method();
    if (response.status() === 409 && method === 'DELETE' && url === expectedConflictUrl) return;
    recordProblem(`API ${method} ${url} -> ${response.status()}`);
  });
  page.on('requestfailed', (request) => {
    const reason = request.failure()?.errorText ?? 'unknown';
    if (request.url().includes('/api/') && reason !== 'net::ERR_ABORTED') {
      recordProblem(`API request failed: ${request.method()} ${request.url()} (${reason})`);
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
    for (const warmUpPath of [
      '/bedrock-agentcore/overview',
      '/bedrock-agentcore/agents',
      '/bedrock-agentcore/agents/create',
    ]) {
      await page.goto(`${BASE_URL}${warmUpPath}`);
      await page.waitForLoadState('networkidle').catch(() => {});
    }
  } finally {
    await page.waitForTimeout(SETTLE_MS);
    isWarmingUp = false;
  }
}

async function expectFlash(page, text) {
  await page.getByText(text).first().waitFor({ timeout: STEP_TIMEOUT_MS });
}

function runtimeApiPath(id, suffixPath = '') {
  return `/bedrock-agentcore/agent-runtimes/${encodeURIComponent(id)}${suffixPath}`;
}

async function readRuntime(id) {
  return (await api(runtimeApiPath(id))).agentRuntime;
}

async function readEndpoint(id, name) {
  return (await api(runtimeApiPath(id, `/endpoints/${name}`))).endpoint;
}

async function waitUntilGone(id) {
  await waitUntil(
    `agent ${id} to be deleted`,
    async () => (await fetch(`${API_URL}${runtimeApiPath(id)}`)).status,
    (status) => status === 404,
  );
}

async function pushImage() {
  log(`Pushing a tiny image to ECR repository ${repositoryName}`);
  await api(
    '/ecr/repositories',
    jsonInit('POST', { name: repositoryName, tagMutability: 'MUTABLE' }),
  );
  repositoryCreated = true;
  const imported = await fetch(
    `${API_URL}/ecr/repositories/${encodeURIComponent(repositoryName)}/images/import?tag=v1`,
    { method: 'POST', headers: { 'Content-Type': 'application/x-tar' }, body: tinyImageArchive() },
  );
  if (!imported.ok)
    throw new Error(`Image import answered ${imported.status}: ${await imported.text()}`);
  const { images } = await api('/bedrock-agentcore/container-images');
  const image = images.find((candidate) => candidate.repositoryName === repositoryName);
  if (!image) throw new Error(`The pushed image is not offered: ${JSON.stringify(images)}`);
  return image.uri;
}

async function overview(page) {
  log('Overview');
  await openPage(
    page,
    `${BASE_URL}/bedrock-agentcore/overview`,
    page.getByRole('heading', { name: 'Welcome to AgentCore' }),
  );
  await expectTitle(page, 'Overview | Amazon Bedrock AgentCore');
  await page.getByRole('heading', { name: 'Evaluate your agents' }).waitFor();
  if ((await page.getByText('Observe your agents').count()) > 0) {
    throw new Error('The overview links to Observability, which is not built.');
  }
  await screenshot(page, 'overview');
  await page.getByRole('link', { name: 'Create agent' }).click();
  await page.getByRole('heading', { level: 1, name: 'Agents' }).waitFor();
}

async function addFileSystem(page) {
  await page.getByRole('button', { name: 'Add filesystem' }).click();
  const dialog = page.getByRole('dialog', { name: 'Add filesystem' });
  await dialog.getByRole('textbox', { name: 'Mount path' }).fill('/mnt/session');
  await screenshot(page, 'add-filesystem');
  await dialog.getByRole('button', { name: 'Add filesystem' }).click();
  await page.getByRole('row', { name: /Session storage \/mnt\/session/ }).waitFor();
}

async function deployAgent(page, imageUri) {
  log('Agents page');
  await openPage(
    page,
    `${BASE_URL}/bedrock-agentcore/agents`,
    page.getByRole('heading', { level: 1, name: 'Agents' }),
  );
  await expectTitle(page, 'Agents | Amazon Bedrock AgentCore');
  const empty = page.getByText("You don't have any agents yet");
  const table = page.getByRole('heading', { name: /Agent runtimes/ });
  await empty.or(table).first().waitFor();
  await screenshot(page, 'agents');

  log('Create runtime');
  await page
    .getByRole('link', { name: 'Deploy your code' })
    .or(page.getByRole('button', { name: 'Deploy your code' }))
    .first()
    .click();
  await page.getByRole('heading', { level: 1, name: 'Create runtime' }).waitFor();
  await expectTitle(page, 'Create runtime | Amazon Bedrock AgentCore');
  await page.getByPlaceholder('Enter agent name').fill(agentName);
  await screenshot(page, 'create-runtime');
  await page.getByPlaceholder('Enter agent description').fill('Playground smoke test');
  await page.getByRole('radio', { name: 'Use JSON Web Tokens (JWT)' }).check();
  await page.getByRole('button', { name: 'Additional configurations' }).click();
  await page.getByRole('radio', { name: 'VPC (Virtual Private Cloud)' }).check();
  await screenshot(page, 'create-runtime-open');
  await page.getByRole('radio', { name: 'Use IAM permissions' }).check();
  await page.getByRole('radio', { name: 'Public', exact: true }).check();
  await page.getByRole('radio', { name: 'ECR Container' }).check();
  await page.getByPlaceholder('Enter or choose an image URI').click();
  await page.getByRole('option', { name: new RegExp(escapeRegExp(imageUri)) }).click();
  await page.getByRole('textbox', { name: 'Role name' }).fill(roleName);
  await page.getByRole('radio', { name: /^MCP/ }).check();
  await page.getByRole('textbox', { name: 'Port', exact: true }).fill('8090');
  await addFileSystem(page);
  await page.getByRole('button', { name: 'Add new variable' }).click();
  await page.getByPlaceholder('Enter key').fill('MODEL');
  await page.getByPlaceholder('Enter value').fill('haiku');
  await screenshot(page, 'deploy');
  await page.getByRole('button', { name: 'Create runtime', exact: true }).click();
  await page.waitForURL((url) => {
    const id = AGENT_ID_IN_URL.exec(url.pathname)?.[1];
    return id !== undefined && id !== 'create';
  });
  const agentId = decodeURIComponent(AGENT_ID_IN_URL.exec(new URL(page.url()).pathname)[1]);
  await expectFlash(page, `Agent ${agentName} created.`);
  await page.getByRole('heading', { level: 1, name: agentName }).waitFor();
  const ready = await waitUntil(
    'the agent to be ready',
    () => readRuntime(agentId),
    (runtime) => runtime.status === 'READY',
  );
  if (
    ready.containerUri !== imageUri ||
    ready.serverProtocol !== 'MCP' ||
    ready.serverPort !== 8090 ||
    ready.fileSystems[0]?.mountPath !== '/mnt/session' ||
    ready.environmentVariables.MODEL !== 'haiku' ||
    !ready.roleArn?.endsWith(`/${roleName}`)
  ) {
    throw new Error(`Unexpected agent: ${JSON.stringify(ready)}`);
  }
  await page.getByText('Ready', { exact: true }).first().waitFor();
  await screenshot(page, 'agent-details');
  return { agentId };
}

async function updateAgent(page, agentId, imageUri) {
  log('Update agent');
  const nextImage = imageUri.replace(/:v1$/, ':v2');
  await page.getByRole('button', { name: 'Update agent' }).click();
  await page.getByRole('heading', { level: 1, name: `Update ${agentName}` }).waitFor();
  await expectTitle(page, 'Update agent | Amazon Bedrock AgentCore');
  const image = page.getByPlaceholder('Enter or choose an image URI');
  await image.fill(nextImage);
  await page.keyboard.press('Escape');
  await screenshot(page, 'update');
  await page.getByRole('button', { name: 'Update agent', exact: true }).click();
  await expectFlash(page, `Agent ${agentName} updated to version 2.`);
  await page.getByRole('heading', { level: 1, name: agentName }).waitFor();
  const updated = await waitUntil(
    'version 2 to be ready',
    () => readRuntime(agentId),
    (runtime) => runtime.status === 'READY',
  );
  if (
    updated.version !== '2' ||
    updated.containerUri !== nextImage ||
    updated.serverProtocol !== 'MCP'
  ) {
    throw new Error(`Unexpected update: ${JSON.stringify(updated)}`);
  }

  log('View version 1');
  await page.getByRole('button', { name: /Version 2 \(latest\)/ }).click();
  await page.getByRole('option', { name: /^Version 1 / }).click();
  await page.getByText('You are viewing version 1. Version 2 is the latest version.').waitFor();
  await page.getByText(imageUri, { exact: true }).waitFor();
  await screenshot(page, 'version-1');
  await page.getByRole('button', { name: 'View latest version' }).click();
  await page.getByText(nextImage, { exact: true }).waitFor();
}

async function tagsAndTest(page) {
  log('Manage tags');
  await page.getByRole('button', { name: 'Manage tags' }).click();
  const dialog = page.getByRole('dialog', { name: 'Manage tags' });
  await dialog.getByRole('button', { name: 'Add new tag' }).click();
  await dialog.getByPlaceholder('Enter key').fill('team');
  await dialog.getByPlaceholder('Enter value').fill('support');
  await screenshot(page, 'tags');
  await dialog.getByRole('button', { name: 'Save changes' }).click();
  await expectFlash(page, 'Tags updated.');
  await page.getByRole('row', { name: /team support/ }).waitFor();

  log('Test agent');
  await page.getByRole('button', { name: 'Test agent' }).click();
  await page.getByRole('heading', { level: 1, name: 'Test agent' }).waitFor();
  await expectTitle(page, 'Test agent | Amazon Bedrock AgentCore');
  await page.getByRole('button', { name: 'Send' }).click();
  // The emulator starts no container, so the agent's image cannot answer
  await page.getByText('The agent did not answer').waitFor();
  await screenshot(page, 'test');
  await page.getByRole('link', { name: agentName }).click();
  await page.getByRole('heading', { level: 1, name: agentName }).waitFor();
}

async function endpoints(page, agentId) {
  log('Add an endpoint on version 1');
  await page.getByRole('button', { name: 'Add endpoint' }).click();
  let dialog = page.getByRole('dialog', { name: 'Add endpoint' });
  await dialog.getByPlaceholder('Enter endpoint name').fill(pinnedEndpointName);
  await dialog.getByPlaceholder('Enter description').fill('Pinned by the smoke test');
  await dialog.getByRole('button', { name: /Version 2/ }).click();
  await dialog.getByRole('option', { name: /^Version 1 / }).click();
  await dialog.getByRole('button', { name: 'Add endpoint' }).click();
  await expectFlash(page, `Endpoint ${pinnedEndpointName} added.`);
  await waitUntil(
    'the endpoint to be ready',
    () => readEndpoint(agentId, pinnedEndpointName),
    (endpoint) => endpoint.status === 'READY' && endpoint.liveVersion === '1',
  );
  const pinnedRow = page.getByRole('row', { name: new RegExp(pinnedEndpointName) });
  await pinnedRow.getByText('Ready').waitFor();

  log('Move the endpoint to version 2');
  await page.getByRole('radio', { name: `Select ${pinnedEndpointName}` }).check();
  await page.getByRole('button', { name: 'Edit endpoint' }).click();
  dialog = page.getByRole('dialog', { name: `Edit endpoint ${pinnedEndpointName}` });
  await dialog.getByRole('button', { name: /Version 1/ }).click();
  await dialog.getByRole('option', { name: /^Version 2 \(latest\)/ }).click();
  await dialog.getByRole('button', { name: 'Save changes' }).click();
  await expectFlash(page, `Endpoint ${pinnedEndpointName} updated.`);
  await waitUntil(
    'the endpoint to serve version 2',
    () => readEndpoint(agentId, pinnedEndpointName),
    (endpoint) => endpoint.status === 'READY' && endpoint.liveVersion === '2',
  );
  await screenshot(page, 'endpoints');

  log('Add a second endpoint, then delete the first');
  await page.getByRole('button', { name: 'Add endpoint' }).click();
  dialog = page.getByRole('dialog', { name: 'Add endpoint' });
  await dialog.getByPlaceholder('Enter endpoint name').fill(extraEndpointName);
  await dialog.getByRole('button', { name: 'Add endpoint' }).click();
  await expectFlash(page, `Endpoint ${extraEndpointName} added.`);
  await waitUntil(
    'the second endpoint to be ready',
    () => readEndpoint(agentId, extraEndpointName),
    (endpoint) => endpoint.status === 'READY',
  );
  await page
    .getByRole('row', { name: new RegExp(pinnedEndpointName) })
    .getByText('Ready')
    .waitFor();
  await page.getByRole('radio', { name: `Select ${pinnedEndpointName}` }).check();
  await page.getByRole('button', { name: 'Delete endpoint' }).click();
  dialog = page.getByRole('dialog', { name: `Delete endpoint ${pinnedEndpointName}?` });
  await dialog.getByRole('button', { name: 'Delete', exact: true }).click();
  await expectFlash(page, `Endpoint ${pinnedEndpointName} deleted.`);
  await page
    .getByRole('radio', { name: `Select ${pinnedEndpointName}` })
    .waitFor({ state: 'detached' });
  const missing = await fetch(
    `${API_URL}${runtimeApiPath(agentId, `/endpoints/${pinnedEndpointName}`)}`,
  );
  if (missing.status !== 404) throw new Error(`The endpoint still answers ${missing.status}.`);
}

async function deleteFromDetails(page, agentId) {
  log('Delete the agent: the emulator asks for its endpoints to go first');
  expectedConflictUrl = `${new URL(page.url()).origin}/api${runtimeApiPath(agentId)}`;
  await page.getByRole('button', { name: 'Delete', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: `Delete ${agentName}?` });
  await dialog.getByRole('textbox').fill('delete');
  await dialog.getByRole('button', { name: 'Delete', exact: true }).click();
  await dialog
    .getByText('This agent has endpoints that must be deleted before the agent can be removed.')
    .waitFor();
  await dialog.getByText(extraEndpointName, { exact: false }).waitFor();
  await screenshot(page, 'delete-conflict');
  await dialog.getByRole('button', { name: 'Delete endpoints and agent' }).click();
  await expectFlash(page, `Agent ${agentName} deleted.`);
  await page.getByRole('heading', { level: 1, name: 'Agents' }).waitFor();
  expectedConflictUrl = null;
  await waitUntilGone(agentId);
  await page.getByRole('link', { name: agentName, exact: true }).waitFor({ state: 'detached' });
}

async function uploadAgent(page) {
  log('Create runtime with an uploaded file and a new user pool');
  await api('/s3/buckets', jsonInit('POST', { name: bucketName }));
  await openPage(
    page,
    `${BASE_URL}/bedrock-agentcore/agents/create`,
    page.getByRole('heading', { level: 1, name: 'Create runtime' }),
  );
  await page.getByPlaceholder('Enter agent name').fill(listAgentName);
  await page.getByRole('radio', { name: 'Upload to S3' }).check();
  await page.locator('input[type="file"]').setInputFiles({
    name: 'agent.zip',
    mimeType: 'application/zip',
    buffer: Buffer.from(zipSync({ 'main.py': strToU8(AGENT_CODE) })),
  });
  await page.getByRole('button', { name: /^S3 bucket/ }).click();
  await page.getByRole('option', { name: bucketName }).click();
  await page.getByRole('textbox', { name: 'Agent entry point' }).fill('main.py');
  await page.getByRole('radio', { name: 'Use another role' }).check();
  await page.getByRole('button', { name: /Service role/ }).click();
  await page.getByRole('option', { name: roleName }).click();
  await page.getByRole('radio', { name: 'Use JSON Web Tokens (JWT)' }).check();
  await page.getByRole('radio', { name: /^Quick create configurations/ }).check();
  await screenshot(page, 'create-runtime-upload');
  await page.getByRole('button', { name: 'Create runtime', exact: true }).click();
  await expectFlash(page, `Agent ${listAgentName} created.`);
  await page.getByRole('heading', { level: 1, name: listAgentName }).waitFor();
  const agentId = decodeURIComponent(AGENT_ID_IN_URL.exec(new URL(page.url()).pathname)[1]);
  const agent = await waitUntil(
    'the uploaded agent to be ready',
    () => readRuntime(agentId),
    (runtime) => runtime.status === 'READY',
  );
  poolId = POOL_ID_IN_URL.exec(agent.jwt.discoveryUrl)[1];
  const { appClients } = await api(`/cognito/user-pools/${poolId}/app-clients`);
  if (agent.jwt.allowedClients[0] !== appClients[0]?.clientId) {
    throw new Error(`Unexpected authorizer: ${JSON.stringify(agent.jwt)}`);
  }
  await screenshot(page, 'uploaded-agent-details');

  log('The uploaded code answers');
  await page.getByRole('button', { name: 'Test agent' }).click();
  await page.getByRole('button', { name: 'Send' }).click();
  await page.getByText('Hello from the smoke test').waitFor();
  return agentId;
}

async function deleteFromList(page, agentId) {
  log('Delete an agent from the list');
  await openPage(
    page,
    `${BASE_URL}/bedrock-agentcore/agents`,
    page.getByRole('link', { name: listAgentName, exact: true }),
  );
  await page.getByRole('radio', { name: `Select ${listAgentName}` }).check();
  await screenshot(page, 'agents-list');
  await page.getByRole('button', { name: 'Delete agent' }).click();
  const dialog = page.getByRole('dialog', { name: `Delete ${listAgentName}?` });
  await dialog.getByRole('textbox').fill('delete');
  await dialog.getByRole('button', { name: 'Delete', exact: true }).click();
  await expectFlash(page, `Agent ${listAgentName} deleted.`);
  await waitUntilGone(agentId);
  await page.getByRole('link', { name: listAgentName, exact: true }).waitFor({ state: 'detached' });
  await screenshot(page, 'agents-after');
}

async function cleanUp() {
  const listed = await fetch(`${API_URL}/bedrock-agentcore/agent-runtimes`).then((response) =>
    response.json(),
  );
  for (const runtime of listed.agentRuntimes ?? []) {
    if (![agentName, listAgentName].includes(runtime.name) || runtime.status === 'DELETING')
      continue;
    const { endpoints: found = [] } = await fetch(
      `${API_URL}${runtimeApiPath(runtime.id, '/endpoints')}`,
    ).then((response) => response.json());
    for (const endpoint of found.filter((candidate) => candidate.name !== 'DEFAULT')) {
      await fetch(`${API_URL}${runtimeApiPath(runtime.id, `/endpoints/${endpoint.name}`)}`, {
        method: 'DELETE',
      });
    }
    const deleted = await fetch(`${API_URL}${runtimeApiPath(runtime.id)}`, { method: 'DELETE' });
    log(`Cleaned up agent ${runtime.name} (${deleted.status})`);
  }
  if (repositoryCreated) {
    const deleted = await fetch(
      `${API_URL}/ecr/repositories/${encodeURIComponent(repositoryName)}`,
      { method: 'DELETE' },
    );
    log(`Cleaned up repository ${repositoryName} (${deleted.status})`);
  }
  if (poolId) {
    const { userPool } = await api(`/cognito/user-pools/${poolId}`);
    await api(`/cognito/user-pools/${poolId}?domain=${userPool.domain}`, { method: 'DELETE' });
    log(`Cleaned up user pool ${userPool.name}`);
  }
  await fetch(`${API_URL}/s3/buckets/${bucketName}/empty`, { method: 'POST' });
  await fetch(`${API_URL}/s3/buckets/${bucketName}`, { method: 'DELETE' });
  // The form creates the role; it may exist even when a later step failed
  const role = await fetch(`${API_URL}/iam/roles/${roleName}`, { method: 'DELETE' });
  if (role.ok) log(`Cleaned up role ${roleName}`);
}

async function run() {
  const health = await fetch(`${API_URL}/health`).catch(() => null);
  if (!health?.ok) throw new Error(`The API at ${API_URL} is not answering.`);
  const imageUri = await pushImage();
  const browser = await chromium.launch({ channel: 'msedge', headless: true });
  const page = await browser.newPage({ ...PAGE_OPTIONS });
  page.setDefaultTimeout(STEP_TIMEOUT_MS);
  watchForProblems(page);
  try {
    await warmUp(page);
    await overview(page);
    const { agentId } = await deployAgent(page, imageUri);
    await updateAgent(page, agentId, imageUri);
    await tagsAndTest(page);
    await endpoints(page, agentId);
    await deleteFromDetails(page, agentId);
    await deleteFromList(page, await uploadAgent(page));
  } catch (error) {
    await screenshot(page, 'failure').catch(() => {});
    throw error;
  } finally {
    await browser.close();
  }
}

try {
  await run();
} catch (error) {
  problems.push(`step failed: ${error instanceof Error ? error.message : String(error)}`);
  problems.push(...transientProblems);
} finally {
  await cleanUp().catch((error) => problems.push(`clean-up failed: ${error.message}`));
}

if (problems.length > 0) {
  console.error(`[agentcore-runtime smoke] FAILED with ${problems.length} problem(s):`);
  for (const problem of problems) console.error(`  - ${problem}`);
  process.exit(1);
}
if (transientProblems.length > 0) {
  log(`Ignored ${transientProblems.length} dev server reload error(s) the run recovered from.`);
}
log(`PASSED. Screenshots in ${screenshotDirectory}`);
