import {
  CreatePullThroughCacheRuleCommand,
  DescribePullThroughCacheRulesCommand,
  ECRClient,
  UpdatePullThroughCacheRuleCommand,
  ValidatePullThroughCacheRuleCommand,
} from '@aws-sdk/client-ecr';
import { mockClient } from 'aws-sdk-client-mock';
import { Hono } from 'hono';
import { beforeEach, describe, expect, it } from 'vitest';
import { toApiError } from '../../../emulator/errors.js';
import { createCacheRulesService } from './cache-rules-service.js';
import { createCacheRulesRoutes } from './routes.js';

const RULES_PATH = '/registry/cache-rules';
const SECRET_ARN =
  'arn:aws:secretsmanager:us-east-1:000000000000:secret:ecr-pullthroughcache/hub-AbCdEf';

const ecrMock = mockClient(ECRClient);
const routes = new Hono()
  .route(
    '/',
    createCacheRulesRoutes(createCacheRulesService(() => new ECRClient({ region: 'us-east-1' }))),
  )
  .onError((error, context) => {
    const { status, code, message } = toApiError(error);
    return context.json({ error: { code, message } }, status);
  });

async function send(method: string, path: string, body?: unknown): Promise<Response> {
  return routes.request(path, {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
}

beforeEach(() => ecrMock.reset());

describe('ECR pull through cache routes', () => {
  it('should list the rules of every page, with ROOT for a rule without an upstream prefix', async () => {
    // Arrange
    ecrMock
      .on(DescribePullThroughCacheRulesCommand, { nextToken: undefined })
      .resolves({
        pullThroughCacheRules: [
          {
            ecrRepositoryPrefix: 'ecr-public',
            upstreamRegistryUrl: 'public.ecr.aws',
            createdAt: new Date('2026-12-23T10:00:00Z'),
          },
        ],
        nextToken: 'more',
      })
      .on(DescribePullThroughCacheRulesCommand, { nextToken: 'more' })
      .resolves({
        pullThroughCacheRules: [
          {
            ecrRepositoryPrefix: 'hub',
            upstreamRegistryUrl: 'registry-1.docker.io',
            upstreamRepositoryPrefix: 'library',
            credentialArn: SECRET_ARN,
          },
        ],
      });

    // Act
    const response = await routes.request(RULES_PATH);

    // Assert
    expect(await response.json()).toEqual({
      cacheRules: [
        {
          cachePrefix: 'ecr-public',
          upstreamUrl: 'public.ecr.aws',
          upstreamPrefix: 'ROOT',
          credentialArn: null,
          createdAt: '2026-12-23T10:00:00.000Z',
        },
        {
          cachePrefix: 'hub',
          upstreamUrl: 'registry-1.docker.io',
          upstreamPrefix: 'library',
          credentialArn: SECRET_ARN,
          createdAt: null,
        },
      ],
    });
  });

  it('should create a rule for every upstream namespace by default', async () => {
    // Arrange
    ecrMock.on(CreatePullThroughCacheRuleCommand).resolves({
      ecrRepositoryPrefix: 'quay',
      upstreamRegistryUrl: 'quay.io',
      upstreamRepositoryPrefix: 'ROOT',
    });

    // Act
    const response = await send('POST', RULES_PATH, {
      cachePrefix: 'quay',
      upstreamUrl: 'quay.io',
    });

    // Assert
    expect(response.status).toBe(201);
    expect(ecrMock.commandCalls(CreatePullThroughCacheRuleCommand)[0]?.args[0].input).toEqual({
      ecrRepositoryPrefix: 'quay',
      upstreamRegistryUrl: 'quay.io',
      upstreamRepositoryPrefix: 'ROOT',
      credentialArn: undefined,
    });
  });

  it('should answer 409 when the cache prefix is taken', async () => {
    // Arrange
    ecrMock.on(CreatePullThroughCacheRuleCommand).rejects(
      Object.assign(new Error('exists'), {
        name: 'PullThroughCacheRuleAlreadyExistsException',
        $metadata: { httpStatusCode: 400 },
      }),
    );

    // Act
    const response = await send('POST', RULES_PATH, {
      cachePrefix: 'quay',
      upstreamUrl: 'quay.io',
    });

    // Assert
    expect(response.status).toBe(409);
  });

  it.each([
    ['an upper case prefix', { cachePrefix: 'Quay', upstreamUrl: 'quay.io' }],
    ['a prefix over 30 characters', { cachePrefix: 'a'.repeat(31), upstreamUrl: 'quay.io' }],
    ['a URL with a scheme', { cachePrefix: 'quay', upstreamUrl: 'https://quay.io' }],
    [
      'a secret with another name',
      {
        cachePrefix: 'hub',
        upstreamUrl: 'registry-1.docker.io',
        credentialArn: 'arn:aws:secretsmanager:us-east-1:000000000000:secret:hub-AbCdEf',
      },
    ],
  ])('should answer 400 for %s', async (_case, body) => {
    expect((await send('POST', RULES_PATH, body)).status).toBe(400);
  });

  it('should change the credentials of a rule whose prefix holds a slash', async () => {
    // Act
    const response = await send('PATCH', `${RULES_PATH}/${encodeURIComponent('team/hub')}`, {
      credentialArn: SECRET_ARN,
    });

    // Assert
    expect(response.status).toBe(204);
    expect(ecrMock.commandCalls(UpdatePullThroughCacheRuleCommand)[0]?.args[0].input).toEqual({
      ecrRepositoryPrefix: 'team/hub',
      credentialArn: SECRET_ARN,
    });
  });

  it.each([
    ['', true, null],
    ['{"failureCode":"UPSTREAM_REGISTRY_ACCESS_DENIED","failureReason":"denied"}', false, 'denied'],
    ['unreachable', false, 'unreachable'],
  ])('should answer the reason of the failure "%s"', async (failure, isValid, failureReason) => {
    // Arrange
    ecrMock.on(ValidatePullThroughCacheRuleCommand).resolves({ isValid, failure });

    // Act
    const response = await send('POST', `${RULES_PATH}/hub/validate`);

    // Assert
    expect(await response.json()).toEqual({ validation: { isValid, failureReason } });
  });
});
