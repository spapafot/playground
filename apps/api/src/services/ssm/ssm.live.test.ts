import { paginateDescribeParameters, SSMClient } from '@aws-sdk/client-ssm';
import { NodeHttpHandler } from '@smithy/node-http-handler';
import { afterAll, describe, expect, it } from 'vitest';
import { loadConfig } from '../../config.js';
import { EmulatorConnection } from '../../emulator/connection.js';
import { describeLive, liveApp, uniqueName } from '../../test/live-emulator.js';
import type {
  ParameterDetail,
  ParameterSummary,
  ParameterValueDto,
  ParameterVersionDto,
} from './parameter-mappers.js';
import { PUBLIC_PARAMETER_SERVICES } from './parameter-names.js';
import type { ParameterStoreSettings } from './settings-service.js';
import type { DeletedParameters, SavedParameter } from './ssm-service.js';

const BASE = '/api/ssm';
const ROOT = `/f3-ssm/${uniqueName('live')}`;
const PLAIN_SECRET = 'live-plain-secret';
const PAGE_SIZE = 50;
const POLL_INTERVAL_MS = 500;
const POLL_ATTEMPTS = 40;
const EXPIRES_IN_MS = 3000;

const app = liveApp();
const config = loadConfig();
// Read lazily: the session files are missing when the emulator is down and the tests skip
const connection = new EmulatorConnection(config);
const createdNames = new Set<string>();

function parameterPath(name: string, suffix = ''): string {
  return `${BASE}/parameters/${encodeURIComponent(name)}${suffix}`;
}

function sendJson(method: string, path: string, body: unknown): Promise<Response> {
  return Promise.resolve(
    app.request(path, {
      method,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    }),
  );
}

async function create(name: string, extra: object = {}): Promise<Response> {
  createdNames.add(name);
  return sendJson('POST', `${BASE}/parameters`, { name, type: 'String', value: 'v1', ...extra });
}

async function getParameter(name: string): Promise<ParameterDetail> {
  const response = await app.request(parameterPath(name));
  expect(response.status).toBe(200);
  return ((await response.json()) as { parameter: ParameterDetail }).parameter;
}

function loadedStateOf({ version, lastModifiedDate }: ParameterDetail) {
  return { version, lastModifiedDate };
}

async function listNames(filters: object[]): Promise<string[]> {
  const query = encodeURIComponent(JSON.stringify(filters));
  const response = await app.request(`${BASE}/parameters?filters=${query}`);
  expect(response.status).toBe(200);
  const { parameters } = (await response.json()) as { parameters: ParameterSummary[] };
  return parameters.map((parameter) => parameter.name);
}

async function getVersions(name: string): Promise<ParameterVersionDto[]> {
  const response = await app.request(parameterPath(name, '/history'));
  return ((await response.json()) as { versions: ParameterVersionDto[] }).versions;
}

async function errorOf(response: Response): Promise<{ code: string; message: string }> {
  return ((await response.json()) as { error: { code: string; message: string } }).error;
}

afterAll(async () => {
  if (createdNames.size > 0) {
    await sendJson('POST', `${BASE}/parameters/delete`, { names: [...createdNames] });
  }
});

describeLive('Parameter Store against the emulator', () => {
  describe('names', () => {
    it.each([
      ['several levels', `${ROOT}/a/b/url`, `${ROOT}/a/b/url`],
      ['a dot', `${ROOT}/api.key`, `${ROOT}/api.key`],
      ['no slash', uniqueName('f3-ssm-flat'), undefined],
    ])('should create, read and delete a name with %s', async (_case, name, storedAs = name) => {
      // Act
      const created = await create(name);
      const parameter = await getParameter(name);
      const deleted = await sendJson('POST', `${BASE}/parameters/delete`, { names: [name] });

      // Assert
      expect(created.status).toBe(201);
      expect(parameter).toMatchObject({
        name: storedAs,
        value: 'v1',
        version: 1,
        dataType: 'text',
      });
      const { deletion } = (await deleted.json()) as { deletion: DeletedParameters };
      expect(deletion).toEqual({ deletedNames: [storedAs], missingNames: [], failure: null });
      const after = await app.request(parameterPath(name));
      expect(after.status).toBe(404);
      expect((await errorOf(after)).message).toBe(`The parameter ${name} does not exist.`);
    });

    it('should answer the name without the slash of a single level', async () => {
      // Arrange
      const flatName = uniqueName('f3-ssm-slash');

      // Act
      const response = await create(`/${flatName}`);

      // Assert
      const { parameter } = (await response.json()) as { parameter: SavedParameter };
      expect(parameter.name).toBe(flatName);
      expect((await getParameter(flatName)).name).toBe(flatName);
    });

    it('should answer 409 for a name that is taken', async () => {
      // Arrange
      await create(`${ROOT}/taken`);

      // Act
      const response = await create(`${ROOT}/taken`);

      // Assert
      expect(response.status).toBe(409);
      expect((await errorOf(response)).code).toBe('ParameterAlreadyExists');
    });
  });

  describe('SecureString', () => {
    it('should answer the plain value only from the value route', async () => {
      // Arrange
      const name = `${ROOT}/secret`;
      const response = await create(name, { type: 'SecureString', value: PLAIN_SECRET });
      expect(response.status).toBe(201);

      // Act
      const texts = await Promise.all(
        [parameterPath(name), parameterPath(name, '/history'), `${BASE}/parameters`].map(
          async (path) => (await app.request(path)).text(),
        ),
      );
      const valueResponse = await app.request(parameterPath(name, '/value'));

      // Assert
      for (const text of texts) expect(text).not.toContain(PLAIN_SECRET);
      const { value } = (await valueResponse.json()) as { value: ParameterValueDto };
      expect(value).toEqual({ value: PLAIN_SECRET, version: 1 });
      expect(await getParameter(name)).toMatchObject({ value: null, keyId: 'alias/aws/ssm' });
    });

    it('should keep the value and the key when only the description changes', async () => {
      // Arrange
      const name = `${ROOT}/secret-described`;
      await create(name, { type: 'SecureString', value: PLAIN_SECRET });
      const loaded = loadedStateOf(await getParameter(name));

      // Act
      const response = await sendJson('PUT', parameterPath(name), {
        description: 'changed',
        loaded,
      });

      // Assert
      expect(response.status).toBe(200);
      expect(await response.text()).not.toContain(PLAIN_SECRET);
      expect(await getParameter(name)).toMatchObject({
        description: 'changed',
        version: 2,
        keyId: 'alias/aws/ssm',
      });
      const valueResponse = await app.request(parameterPath(name, '/value'));
      const { value } = (await valueResponse.json()) as { value: ParameterValueDto };
      expect(value.value).toBe(PLAIN_SECRET);
    });
  });

  describe('new versions', () => {
    it('should keep what an edit leaves out and refuse one from an older version', async () => {
      // Arrange
      const name = `${ROOT}/edited`;
      await create(name, { description: 'first', allowedPattern: 'v.*' });
      const loaded = loadedStateOf(await getParameter(name));

      // Act
      const saved = await sendJson('PUT', parameterPath(name), {
        value: 'v2',
        loaded,
      });
      const late = await sendJson('PUT', parameterPath(name), {
        value: 'v3',
        loaded,
      });

      // Assert
      expect(saved.status).toBe(200);
      expect(late.status).toBe(409);
      expect(await getParameter(name)).toMatchObject({
        value: 'v2',
        version: 2,
        description: 'first',
        allowedPattern: 'v.*',
      });
    });

    it('should refuse an edit of a parameter that was created again meanwhile', async () => {
      // Arrange
      const name = `${ROOT}/recreated`;
      await create(name);
      const loaded = loadedStateOf(await getParameter(name));
      await sendJson('POST', `${BASE}/parameters/delete`, { names: [name] });
      await create(name, { value: 'theirs' });

      // Act
      const response = await sendJson('PUT', parameterPath(name), { value: 'mine', loaded });

      // Assert
      expect(response.status).toBe(409);
      expect(await getParameter(name)).toMatchObject({ value: 'theirs', version: 1 });
    });

    it('should clear the description and the pattern with empty texts', async () => {
      // Arrange
      const name = `${ROOT}/cleared`;
      await create(name, { description: 'first', allowedPattern: 'v.*' });
      const loaded = loadedStateOf(await getParameter(name));

      // Act
      await sendJson('PUT', parameterPath(name), { description: '', allowedPattern: '' });

      // Assert
      expect(await getParameter(name)).toMatchObject({
        value: 'v1',
        description: '',
        allowedPattern: null,
      });
    });

    it('should move a label to another version and take it away', async () => {
      // Arrange
      const name = `${ROOT}/labelled`;
      await create(name);
      await sendJson('PUT', parameterPath(name), { value: 'v2' });
      const setLabels = (version: number, labels: string[], loaded: string[]) =>
        sendJson('PUT', parameterPath(name, `/versions/${version}/labels`), { labels, loaded });

      // Act
      await setLabels(1, ['prod', 'old'], []);
      await setLabels(2, ['prod'], []);
      const moved = await getVersions(name);
      await setLabels(2, [], ['prod']);
      const removed = await getVersions(name);

      // Assert
      expect(moved.map(({ version, labels }) => [version, labels])).toEqual([
        [2, ['prod']],
        [1, ['old']],
      ]);
      expect(removed[0]?.labels).toEqual([]);
    });
  });

  describe('advanced tier', () => {
    const inOneYear = new Date(Date.now() + 365 * 24 * 60 * 60 * 1000).toISOString();
    const expiration = {
      Type: 'Expiration',
      Version: '1.0',
      Attributes: { Timestamp: inOneYear },
    };

    it('should keep the policies until an empty list takes them away', async () => {
      // Arrange
      const name = `${ROOT}/policies`;
      await create(name, { tier: 'Advanced', policies: [expiration] });

      // Act
      await sendJson('PUT', parameterPath(name), { value: 'v2' });
      const kept = await getParameter(name);
      await sendJson('PUT', parameterPath(name), { policies: [] });
      const cleared = await getParameter(name);

      // Assert
      expect(kept.policies.map((policy) => [policy.type, JSON.parse(policy.text)])).toEqual([
        ['Expiration', expiration],
      ]);
      expect(cleared).toMatchObject({ tier: 'Advanced', policies: [], version: 3 });
    });

    it('should delete the parameter at its expiration', async () => {
      // Arrange
      const name = `${ROOT}/expires`;
      const Timestamp = new Date(Date.now() + EXPIRES_IN_MS).toISOString();
      await create(name, {
        tier: 'Advanced',
        policies: [{ ...expiration, Attributes: { Timestamp } }],
      });

      // Act and Assert
      await expect
        .poll(async () => (await app.request(parameterPath(name))).status, {
          interval: POLL_INTERVAL_MS,
          timeout: POLL_INTERVAL_MS * POLL_ATTEMPTS,
        })
        .toBe(404);
    });

    it('should refuse to go back to the standard tier', async () => {
      // Arrange
      const name = `${ROOT}/advanced`;
      await create(name, { tier: 'Advanced' });

      // Act
      const response = await sendJson('PUT', parameterPath(name), { tier: 'Standard' });

      // Assert
      expect(response.status).toBe(400);
    });
  });

  it('should say so when an image parameter is not stored', async () => {
    // Act
    const response = await create(`${ROOT}/image`, {
      dataType: 'aws:ec2:image',
      value: 'ami-0123456789abcdef0',
    });

    // Assert
    expect(response.status).toBe(400);
    expect((await errorOf(response)).code).toBe('ImageNotAvailable');
  });

  it('should find parameters with every filter', async () => {
    // Arrange
    const [plain, secret, deep] = [`${ROOT}/f/plain`, `${ROOT}/f/secret`, `${ROOT}/f/x/deep`];
    await create(plain, { tags: { team: 'web' } });
    await create(secret, { type: 'SecureString' });
    await create(deep, { tier: 'Advanced', dataType: 'integer', value: '7', tags: { team: 'db' } });
    const inFolder = { key: 'Path', option: 'Recursive', values: [`${ROOT}/f`] };

    // Act and Assert
    expect(await listNames([{ ...inFolder, option: 'OneLevel' }])).toEqual([plain, secret]);
    expect((await listNames([inFolder])).sort()).toEqual([plain, secret, deep].sort());
    expect(await listNames([inFolder, { key: 'Type', values: ['SecureString'] }])).toEqual([
      secret,
    ]);
    expect(await listNames([inFolder, { key: 'Tier', values: ['Advanced'] }])).toEqual([deep]);
    expect(await listNames([inFolder, { key: 'DataType', values: ['integer'] }])).toEqual([deep]);
    expect(await listNames([inFolder, { key: 'KeyId', values: ['alias/aws/ssm'] }])).toEqual([
      secret,
    ]);
    expect((await listNames([inFolder, { key: 'tag:team' }])).sort()).toEqual([plain, deep].sort());
    expect(await listNames([inFolder, { key: 'tag:team', values: ['db'] }])).toEqual([deep]);
    expect(
      await listNames([inFolder, { key: 'Name', option: 'Contains', values: ['dee'] }]),
    ).toEqual([deep]);
    expect(
      await listNames([{ key: 'Name', option: 'BeginsWith', values: [`${ROOT}/f/s`] }]),
    ).toEqual([secret]);
  });

  it('should list more parameters than one page holds', async () => {
    // Arrange
    const names = Array.from({ length: PAGE_SIZE + 1 }, (_unused, index) => `${ROOT}/m/p${index}`);
    for (const name of names) await create(name);

    // Act
    const found = await listNames([{ key: 'Path', option: 'Recursive', values: [`${ROOT}/m`] }]);

    // Assert
    expect(found).toHaveLength(names.length);
  });

  it('should save the tags of a parameter', async () => {
    // Arrange
    const name = `${ROOT}/tagged`;
    await create(name, { tags: { team: 'web', old: '1' } });

    // Act
    const response = await sendJson('PUT', parameterPath(name, '/tags'), {
      tags: { team: 'web', stage: 'prod' },
      loaded: { team: 'web', old: '1' },
    });

    // Assert
    expect(response.status).toBe(204);
    const after = await app.request(parameterPath(name, '/tags'));
    expect(await after.json()).toEqual({ tags: { team: 'web', stage: 'prod' } });
  });

  describe('public parameters', () => {
    it('should name every service that the emulator has parameters of', async () => {
      // Arrange
      const session = connection.getSession();
      const client = new SSMClient({
        endpoint: config.emulatorEndpoint,
        region: config.region,
        credentials: session.credentials,
        requestHandler: new NodeHttpHandler({ httpsAgent: session.httpsAgent }),
      });
      const services = new Set<string>();

      // Act
      const pages = paginateDescribeParameters(
        { client, pageSize: PAGE_SIZE },
        { ParameterFilters: [{ Key: 'Path', Option: 'Recursive', Values: ['/aws/service'] }] },
      );
      for await (const page of pages) {
        for (const { Name = '' } of page.Parameters ?? []) services.add(Name.split('/')[3] ?? '');
      }

      // Assert
      expect([...services].sort()).toEqual([...PUBLIC_PARAMETER_SERVICES]);
    });

    it('should list the parameters of one service and read one', async () => {
      // Act
      const response = await app.request(`${BASE}/public-parameters?service=ecs`);

      // Assert
      const { parameters } = (await response.json()) as { parameters: ParameterSummary[] };
      expect(parameters.length).toBeGreaterThan(PAGE_SIZE);
      const first = parameters[0];
      expect((await getParameter(first?.name ?? '')).value).not.toBe('');
    });
  });

  it('should save the settings and take them back', async () => {
    // Arrange
    const readSettings = async () => {
      const response = await app.request(`${BASE}/settings`);
      return ((await response.json()) as { settings: ParameterStoreSettings }).settings;
    };
    const before = await readSettings();

    try {
      // Act
      const changed = { defaultTier: 'Advanced', highThroughput: !before.highThroughput };
      const response = await sendJson('PUT', `${BASE}/settings`, changed);

      // Assert
      expect(response.status).toBe(204);
      expect(await readSettings()).toEqual(changed);
    } finally {
      await sendJson('PUT', `${BASE}/settings`, before);
    }
    expect(await readSettings()).toEqual(before);
  });
});
