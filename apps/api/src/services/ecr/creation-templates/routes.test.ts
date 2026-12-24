import {
  CreateRepositoryCreationTemplateCommand,
  DescribeRepositoryCreationTemplatesCommand,
  ECRClient,
  UpdateRepositoryCreationTemplateCommand,
} from '@aws-sdk/client-ecr';
import { mockClient } from 'aws-sdk-client-mock';
import { Hono } from 'hono';
import { beforeEach, describe, expect, it } from 'vitest';
import { toApiError } from '../../../emulator/errors.js';
import { createTemplatesRoutes } from './routes.js';
import { createTemplatesService } from './templates-service.js';

const TEMPLATES_PATH = '/registry/creation-templates';
const KEY_ARN = 'arn:aws:kms:us-east-1:000000000000:key/1f6c51e7-9a55-403f-b9cc-9967aa281c33';
const POLICY = '{"Version":"2012-10-17","Statement":[]}';
const UPDATED_AT = new Date('2026-12-23T10:00:00.000Z');

const ecrMock = mockClient(ECRClient);
const routes = new Hono()
  .route(
    '/',
    createTemplatesRoutes(createTemplatesService(() => new ECRClient({ region: 'us-east-1' }))),
  )
  .onError((error, context) => {
    const { status, code, message } = toApiError(error);
    return context.json({ error: { code, message } }, status);
  });

async function send(method: string, path: string, body: unknown): Promise<Response> {
  return routes.request(path, {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
}

/** What the emulator holds, and what the edit page loaded before. */
function storedTemplate(description = '') {
  return {
    sdk: {
      prefix: 'prod',
      description,
      appliedFor: ['REPLICATION' as const],
      imageTagMutability: 'MUTABLE' as const,
      encryptionConfiguration: { encryptionType: 'AES256' as const },
      updatedAt: UPDATED_AT,
    },
    loaded: {
      prefix: 'prod',
      description,
      appliedFor: ['REPLICATION'],
      tagMutability: 'MUTABLE',
      exclusionFilters: [],
      encryptionType: 'AES256',
      kmsKey: null,
      repositoryPolicy: null,
      lifecyclePolicy: null,
      tags: {},
      createdAt: null,
      updatedAt: UPDATED_AT.toISOString(),
    },
  };
}

beforeEach(() => {
  ecrMock.reset();
  ecrMock
    .on(DescribeRepositoryCreationTemplatesCommand)
    .resolves({ repositoryCreationTemplates: [storedTemplate().sdk] });
});

describe('ECR repository creation template routes', () => {
  it('should read a template without the filters and policies it no longer uses', async () => {
    // Arrange
    ecrMock.on(DescribeRepositoryCreationTemplatesCommand).resolves({
      repositoryCreationTemplates: [
        {
          prefix: 'ROOT',
          appliedFor: ['PULL_THROUGH_CACHE'],
          imageTagMutability: 'MUTABLE',
          imageTagMutabilityExclusionFilters: [{ filterType: 'WILDCARD', filter: 'latest*' }],
          encryptionConfiguration: { encryptionType: 'KMS', kmsKey: KEY_ARN },
          repositoryPolicy: '',
          lifecyclePolicy: POLICY,
          resourceTags: [{ Key: 'team', Value: 'web' }],
          createdAt: new Date('2026-12-23T10:00:00Z'),
        },
      ],
    });

    // Act
    const response = await routes.request(TEMPLATES_PATH);

    // Assert
    expect(await response.json()).toEqual({
      creationTemplates: [
        {
          prefix: 'ROOT',
          description: '',
          appliedFor: ['PULL_THROUGH_CACHE'],
          tagMutability: 'MUTABLE',
          exclusionFilters: [],
          encryptionType: 'KMS',
          kmsKey: KEY_ARN,
          repositoryPolicy: null,
          lifecyclePolicy: POLICY,
          tags: { team: 'web' },
          createdAt: '2026-12-23T10:00:00.000Z',
          updatedAt: null,
        },
      ],
    });
  });

  it('should answer 404 for a prefix without a template', async () => {
    // Arrange
    ecrMock
      .on(DescribeRepositoryCreationTemplatesCommand)
      .resolves({ repositoryCreationTemplates: [] });

    // Act
    const response = await routes.request(`${TEMPLATES_PATH}/missing`);

    // Assert
    expect(response.status).toBe(404);
  });

  it('should create a template with tag exclusions and tags', async () => {
    // Arrange
    ecrMock.on(CreateRepositoryCreationTemplateCommand).resolves({});

    // Act
    const response = await send('POST', TEMPLATES_PATH, {
      prefix: 'prod/',
      description: 'Production',
      appliedFor: ['CREATE_ON_PUSH'],
      tagMutability: 'IMMUTABLE',
      exclusionFilters: ['latest*'],
      encryptionType: 'KMS',
      kmsKey: KEY_ARN,
      lifecyclePolicy: POLICY,
      tags: { team: 'web' },
    });

    // Assert
    expect(response.status).toBe(201);
    expect(ecrMock.commandCalls(CreateRepositoryCreationTemplateCommand)[0]?.args[0].input).toEqual(
      {
        prefix: 'prod/',
        description: 'Production',
        appliedFor: ['CREATE_ON_PUSH'],
        imageTagMutability: 'IMMUTABLE_WITH_EXCLUSION',
        imageTagMutabilityExclusionFilters: [{ filterType: 'WILDCARD', filter: 'latest*' }],
        encryptionConfiguration: { encryptionType: 'KMS', kmsKey: KEY_ARN },
        repositoryPolicy: '',
        lifecyclePolicy: POLICY,
        resourceTags: [{ Key: 'team', Value: 'web' }],
      },
    );
  });

  it.each([undefined, KEY_ARN])(
    'should update a template with dual-layer encryption and the key %s',
    async (kmsKey) => {
      // Act
      const response = await send('PUT', `${TEMPLATES_PATH}/prod`, {
        appliedFor: ['REPLICATION'],
        tagMutability: 'MUTABLE',
        encryptionType: 'KMS_DSSE',
        kmsKey,
        loaded: storedTemplate().loaded,
      });

      // Assert
      expect(response.status).toBe(204);
      expect(
        ecrMock.commandCalls(UpdateRepositoryCreationTemplateCommand)[0]?.args[0].input
          .encryptionConfiguration,
      ).toEqual({ encryptionType: 'KMS_DSSE', kmsKey });
    },
  );

  it('should clear what an update leaves out', async () => {
    // Act
    const response = await send('PUT', `${TEMPLATES_PATH}/${encodeURIComponent('team/web')}`, {
      appliedFor: ['REPLICATION'],
      tagMutability: 'MUTABLE',
      loaded: storedTemplate().loaded,
    });

    // Assert
    expect(response.status).toBe(204);
    expect(ecrMock.commandCalls(UpdateRepositoryCreationTemplateCommand)[0]?.args[0].input).toEqual(
      {
        prefix: 'team/web',
        description: '',
        appliedFor: ['REPLICATION'],
        imageTagMutability: 'MUTABLE',
        encryptionConfiguration: { encryptionType: 'AES256', kmsKey: undefined },
        repositoryPolicy: '',
        lifecyclePolicy: '',
        resourceTags: [],
      },
    );
  });

  it('should answer 409 when the template changed since the page loaded it', async () => {
    // Arrange
    ecrMock
      .on(DescribeRepositoryCreationTemplatesCommand)
      .resolves({ repositoryCreationTemplates: [storedTemplate('Changed elsewhere').sdk] });

    // Act
    const response = await send('PUT', `${TEMPLATES_PATH}/prod`, {
      appliedFor: ['REPLICATION'],
      tagMutability: 'MUTABLE',
      loaded: storedTemplate().loaded,
    });

    // Assert
    expect(response.status).toBe(409);
    expect(await response.json()).toEqual({
      error: {
        code: 'ChangedSinceOpened',
        message: expect.stringContaining(
          'The creation template changed since you opened this page.',
        ) as string,
      },
    });
    expect(ecrMock.commandCalls(UpdateRepositoryCreationTemplateCommand)).toHaveLength(0);
  });

  it.each([
    ['nothing it applies to', { appliedFor: [] }],
    ['an upper case prefix', { prefix: 'Prod' }],
    ['a key alias', { encryptionType: 'KMS', kmsKey: 'alias/web' }],
    [
      'the ARN of a key alias',
      { encryptionType: 'KMS', kmsKey: 'arn:aws:kms:us-east-1:000000000000:alias/web' },
    ],
    ['a key without the encryption type KMS', { kmsKey: KEY_ARN }],
    ['a policy that is no JSON', { repositoryPolicy: 'policy' }],
  ])('should answer 400 for %s', async (_case, changes) => {
    const body = {
      prefix: 'prod',
      appliedFor: ['REPLICATION'],
      tagMutability: 'MUTABLE',
      ...changes,
    };
    expect((await send('POST', TEMPLATES_PATH, body)).status).toBe(400);
  });
});
