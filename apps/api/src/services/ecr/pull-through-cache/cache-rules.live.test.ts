import { afterAll, expect, it } from 'vitest';
import { describeLive, liveApp, uniqueName } from '../../../test/live-emulator.js';
import type { CacheRule } from './cache-rules-service.js';

// A cache prefix has at most 30 characters
const NAME_PREFIX = 'lc-ecr';
const RULES_PATH = '/api/ecr/registry/cache-rules';
const SECRETS_PATH = '/api/secretsmanager/secrets';

const app = liveApp();
const createdPrefixes: string[] = [];
const createdSecrets: string[] = [];

function send(path: string, method: string, body?: unknown): Promise<Response> {
  return Promise.resolve(
    app.request(path, {
      method,
      headers: { 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
    }),
  );
}

function createRule(body: { cachePrefix: string; [field: string]: string }): Promise<Response> {
  createdPrefixes.push(body.cachePrefix);
  return send(RULES_PATH, 'POST', body);
}

async function createSecret(): Promise<string> {
  const response = await send(SECRETS_PATH, 'POST', {
    name: `ecr-pullthroughcache/${uniqueName(NAME_PREFIX)}`,
    secretString: '{"username":"nobody","accessToken":"none"}',
  });
  expect(response.status).toBe(201);
  const { secret } = (await response.json()) as { secret: { arn: string } };
  createdSecrets.push(secret.arn);
  return secret.arn;
}

async function findRule(cachePrefix: string): Promise<CacheRule | undefined> {
  const { cacheRules } = (await (await send(RULES_PATH, 'GET')).json()) as {
    cacheRules: CacheRule[];
  };
  return cacheRules.find((rule) => rule.cachePrefix === cachePrefix);
}

afterAll(async () => {
  for (const prefix of createdPrefixes) await send(`${RULES_PATH}/${prefix}`, 'DELETE');
  for (const arn of createdSecrets) {
    await send(`${SECRETS_PATH}/${encodeURIComponent(arn)}?force=true`, 'DELETE');
  }
});

describeLive('ECR pull through cache rules against the emulator', () => {
  it('should create, validate and delete a rule for ECR Public', async () => {
    // Arrange
    const cachePrefix = uniqueName(NAME_PREFIX);
    const rule = { cachePrefix, upstreamUrl: 'public.ecr.aws', upstreamPrefix: 'docker' };

    // Act
    const created = await createRule(rule);
    const again = await createRule(rule);
    const stored = await findRule(cachePrefix);
    const validated = await send(`${RULES_PATH}/${cachePrefix}/validate`, 'POST');
    const deleted = await send(`${RULES_PATH}/${cachePrefix}`, 'DELETE');

    // Assert
    expect(created.status).toBe(201);
    expect(again.status).toBe(409);
    expect(stored).toMatchObject({ ...rule, credentialArn: null });
    expect(await validated.json()).toEqual({ validation: { isValid: true, failureReason: null } });
    expect(deleted.status).toBe(204);
    expect(await findRule(cachePrefix)).toBeUndefined();
  });

  it('should need a secret for Docker Hub, and say when its credentials are refused', async () => {
    // Arrange
    const cachePrefix = uniqueName(NAME_PREFIX);
    const rule = { cachePrefix, upstreamUrl: 'registry-1.docker.io' };
    const [firstSecret, secondSecret] = [await createSecret(), await createSecret()];

    // Act
    const withoutSecret = await createRule(rule);
    const created = await createRule({ ...rule, credentialArn: firstSecret });
    const updated = await send(`${RULES_PATH}/${cachePrefix}`, 'PATCH', {
      credentialArn: secondSecret,
    });
    const validated = await send(`${RULES_PATH}/${cachePrefix}/validate`, 'POST');

    // Assert
    expect(withoutSecret.status).toBe(400);
    expect(created.status).toBe(201);
    expect(updated.status).toBe(204);
    expect((await findRule(cachePrefix))?.credentialArn).toBe(secondSecret);
    expect(await validated.json()).toEqual({
      validation: {
        isValid: false,
        failureReason: expect.stringContaining('was not successful') as string,
      },
    });
  });
});
