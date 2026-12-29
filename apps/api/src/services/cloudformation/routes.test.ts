import { beforeEach, describe, expect, it, vi } from 'vitest';
import { CHANGE_SET_ID, SETTINGS, STACK_ID } from './cloudformation-test-data.js';
import { type CloudFormationServices, createCloudFormationRoutes } from './routes.js';

const STACK_PATH = `/stacks/${encodeURIComponent(STACK_ID)}`;
const CHANGE_SET_PATH = `${STACK_PATH}/change-sets/${encodeURIComponent(CHANGE_SET_ID)}`;
const LOADED = { status: 'CREATE_COMPLETE', updatedTime: null };
const TOKEN = { clientRequestToken: 'token-1' };
const LONGEST_BODY = 51_200;

function createStubs() {
  return {
    stacks: {
      listStacks: vi.fn(async () => []),
      listStacksWith: vi.fn(async () => []),
      getStack: vi.fn(async () => ({ id: STACK_ID })),
      createStack: vi.fn(async () => ({ id: STACK_ID })),
      updateStack: vi.fn(async () => ({ id: STACK_ID })),
      deleteStack: vi.fn(async () => undefined),
      getStackPolicy: vi.fn(async () => null),
      listEvents: vi.fn(async () => ({ events: [], hasOlderEvents: false })),
      listResources: vi.fn(async () => []),
      setTerminationProtection: vi.fn(async () => undefined),
      cancelUpdate: vi.fn(async () => undefined),
      continueUpdateRollback: vi.fn(async () => undefined),
      rollbackStack: vi.fn(async () => undefined),
    },
    changeSets: {
      listChangeSets: vi.fn(async () => []),
      getChangeSet: vi.fn(async () => ({ id: CHANGE_SET_ID })),
      createChangeSet: vi.fn(async () => ({ id: CHANGE_SET_ID, stackId: STACK_ID })),
      executeChangeSet: vi.fn(async () => undefined),
      deleteChangeSet: vi.fn(async () => undefined),
    },
    templates: {
      getTemplate: vi.fn(async () => ({ body: '', stages: [] })),
      summarizeTemplate: vi.fn(async () => ({ parameters: [] })),
    },
    templateStore: { storeTemplate: vi.fn(async () => ({ url: 'https://example.com' })) },
    exports: { listExports: vi.fn(async () => []), listImports: vi.fn(async () => ['shop']) },
    drift: {
      detectDrift: vi.fn(async () => ({ id: 'detection-1' })),
      getDriftDetection: vi.fn(async () => ({ id: 'detection-1' })),
      listResourceDrifts: vi.fn(async () => []),
    },
    listServiceRoles: vi.fn(async () => []),
  };
}

let stubs: ReturnType<typeof createStubs>;
let routes: ReturnType<typeof createCloudFormationRoutes>;

function json(method: string, body: unknown): RequestInit {
  return { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) };
}

beforeEach(() => {
  stubs = createStubs();
  routes = createCloudFormationRoutes(stubs as unknown as CloudFormationServices);
});

describe('CloudFormation routes', () => {
  describe('POST /stacks', () => {
    const input = {
      ...SETTINGS,
      name: 'shop',
      template: { kind: 'body', body: '# mine\nResources: {}' },
      retainExceptOnCreate: false,
      terminationProtection: false,
    };

    it('should create and answer 201', async () => {
      const response = await routes.request('/stacks', json('POST', input));

      expect(response.status).toBe(201);
      expect(stubs.stacks.createStack).toHaveBeenCalledWith(input);
    });

    it.each([
      ['a name that begins with a number', { name: '1shop' }],
      ['a name with a dot', { name: 'my.shop' }],
      ['the previous template', { template: { kind: 'previous' } }],
      ['a reserved tag', { tags: { 'aws:team': 'web' } }],
      ['an unknown capability', { capabilities: ['CAPABILITY_ALL'] }],
      ['a timeout of 0', { timeoutInMinutes: 0 }],
      ['no token', { clientRequestToken: undefined }],
      ['a monitoring time of 181', { rollbackConfiguration: { monitoringTimeInMinutes: 181 } }],
    ])('should refuse %s', async (_case, change) => {
      const response = await routes.request('/stacks', json('POST', { ...input, ...change }));

      expect(response.status).toBe(400);
      expect(stubs.stacks.createStack).not.toHaveBeenCalled();
    });

    it('should count the bytes of the template and not its characters', async () => {
      const send = (body: string) =>
        routes.request('/stacks', json('POST', { ...input, template: { kind: 'body', body } }));

      expect((await send('x'.repeat(LONGEST_BODY))).status).toBe(201);
      expect((await send(`${'x'.repeat(LONGEST_BODY - 1)}é`)).status).toBe(400);
    });
  });

  it('should list only the stacks with a type of resource when one is given', async () => {
    await routes.request('/stacks?resourceType=AWS::Lambda::Function');

    expect(stubs.stacks.listStacksWith).toHaveBeenCalledWith('AWS::Lambda::Function');
    expect(stubs.stacks.listStacks).not.toHaveBeenCalled();
    expect((await routes.request('/stacks?resourceType=lambda')).status).toBe(400);
  });

  it('should take the ID of a stack as one segment', async () => {
    const response = await routes.request(STACK_PATH);

    expect(response.status).toBe(200);
    expect(stubs.stacks.getStack).toHaveBeenCalledWith(STACK_ID);
  });

  it('should update with the state that the page showed', async () => {
    const input = { ...SETTINGS, retainExceptOnCreate: false, loaded: LOADED };

    const response = await routes.request(STACK_PATH, json('PUT', input));

    expect(response.status).toBe(200);
    expect(stubs.stacks.updateStack).toHaveBeenCalledWith(STACK_ID, input);
  });

  it('should refuse an update without the state that the page showed', async () => {
    const response = await routes.request(
      STACK_PATH,
      json('PUT', { ...SETTINGS, retainExceptOnCreate: false }),
    );

    expect(response.status).toBe(400);
  });

  it('should delete with resources to keep or by force, but not with both', async () => {
    const send = (body: object) =>
      routes.request(`${STACK_PATH}/delete`, json('POST', { ...TOKEN, ...body }));

    expect((await send({ retainResources: ['Bucket'] })).status).toBe(204);
    expect((await send({ force: true })).status).toBe(204);
    expect((await send({ force: true, retainResources: ['Bucket'] })).status).toBe(400);
    expect(stubs.stacks.deleteStack).toHaveBeenCalledTimes(2);
  });

  it('should read the original template unless the processed one is asked for', async () => {
    await routes.request(`${STACK_PATH}/template`);
    await routes.request(`${CHANGE_SET_PATH}/template?stage=Processed`);

    expect(stubs.templates.getTemplate).toHaveBeenNthCalledWith(
      1,
      { stackId: STACK_ID },
      'Original',
    );
    expect(stubs.templates.getTemplate).toHaveBeenNthCalledWith(
      2,
      { stackId: STACK_ID, changeSetId: CHANGE_SET_ID },
      'Processed',
    );
  });

  it.each([
    ['cancel-update', TOKEN, 'cancelUpdate', [STACK_ID, 'token-1']],
    ['rollback', TOKEN, 'rollbackStack', [STACK_ID, 'token-1']],
    [
      'continue-rollback',
      { ...TOKEN, resourcesToSkip: ['Queue'] },
      'continueUpdateRollback',
      [STACK_ID, { ...TOKEN, resourcesToSkip: ['Queue'] }],
    ],
  ] as const)('should start %s', async (path, body, method, expected) => {
    const response = await routes.request(`${STACK_PATH}/${path}`, json('POST', body));

    expect(response.status).toBe(204);
    expect(stubs.stacks[method]).toHaveBeenCalledWith(...expected);
  });

  it('should change the termination protection', async () => {
    const response = await routes.request(
      `${STACK_PATH}/termination-protection`,
      json('PUT', { enabled: true }),
    );

    expect(response.status).toBe(204);
    expect(stubs.stacks.setTerminationProtection).toHaveBeenCalledWith(STACK_ID, true);
  });

  it('should create a change set for a stack and for a new one', async () => {
    const input = { ...SETTINGS, name: 'bigger', includeNestedStacks: false };
    const template = { kind: 'url', url: 'https://example.com/a.yaml' };

    const existing = await routes.request(
      `${STACK_PATH}/change-sets`,
      json('POST', { ...input, loaded: LOADED }),
    );
    const created = await routes.request(
      '/change-sets',
      json('POST', { ...input, template, stackName: 'shop' }),
    );

    expect([existing.status, created.status]).toEqual([201, 201]);
    expect(stubs.changeSets.createChangeSet).toHaveBeenNthCalledWith(
      1,
      { kind: 'existing', stackId: STACK_ID, loaded: LOADED },
      input,
    );
    expect(stubs.changeSets.createChangeSet).toHaveBeenNthCalledWith(
      2,
      { kind: 'new', stackName: 'shop' },
      { ...input, template },
    );
  });

  it('should execute and delete a change set by its ID', async () => {
    const execution = { retainExceptOnCreate: false, ...TOKEN, loaded: LOADED };

    const executed = await routes.request(`${CHANGE_SET_PATH}/execute`, json('POST', execution));
    const deleted = await routes.request(CHANGE_SET_PATH, { method: 'DELETE' });

    expect([executed.status, deleted.status]).toEqual([204, 204]);
    expect(stubs.changeSets.executeChangeSet).toHaveBeenCalledWith(
      STACK_ID,
      CHANGE_SET_ID,
      execution,
    );
    expect(stubs.changeSets.deleteChangeSet).toHaveBeenCalledWith(STACK_ID, CHANGE_SET_ID);
  });

  it('should answer the imports of an export whose name has a slash', async () => {
    const response = await routes.request(`/exports/${encodeURIComponent('shop:a/b')}/imports`);

    expect(await response.json()).toEqual({ stackNames: ['shop'] });
    expect(stubs.exports.listImports).toHaveBeenCalledWith('shop:a/b');
  });

  it('should start and follow a drift detection', async () => {
    const started = await routes.request(`${STACK_PATH}/drift-detections`, { method: 'POST' });
    const followed = await routes.request('/drift-detections/detection-1');

    expect(started.status).toBe(201);
    expect(await followed.json()).toEqual({ detection: { id: 'detection-1' } });
  });
});
