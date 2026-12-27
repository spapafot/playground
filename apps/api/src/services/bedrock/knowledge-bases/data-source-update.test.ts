import {
  BedrockAgentClient,
  type DataSource,
  GetDataSourceCommand,
  ResourceNotFoundException,
  UpdateDataSourceCommand,
} from '@aws-sdk/client-bedrock-agent';
import { HeadBucketCommand, NotFound, S3Client } from '@aws-sdk/client-s3';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import { callRoute, createTestBedrockContext, withApiErrors } from '../bedrock-test-context.js';
import { createKnowledgeBasesRoutes } from './routes.js';

const agentMock = mockClient(BedrockAgentClient);
const s3Mock = mockClient(S3Client);
const routes = withApiErrors(createKnowledgeBasesRoutes(createTestBedrockContext()));

const KB_ID = 'KB12345678';
const DS_ID = 'DS12345678';
const PATH = `/knowledge-bases/${KB_ID}/data-sources/${DS_ID}`;
const MODEL_ARN = 'arn:aws:bedrock:us-east-1::foundation-model/amazon.nova-lite-v1:0';
const OTHER_MODEL_ARN = 'arn:aws:bedrock:us-east-1::foundation-model/amazon.nova-pro-v1:0';
const KEY_ARN = 'arn:aws:kms:us-east-1:000000000000:key/11111111-2222-3333-4444-555555555555';
const OWNER = '111111111111';

/** The parts that UpdateDataSource takes, with options that no form of Playground shows. */
const STORED_SETTINGS = {
  name: 'docs',
  description: 'HR documents',
  dataDeletionPolicy: 'RETAIN',
  dataSourceConfiguration: {
    type: 'S3',
    s3Configuration: {
      bucketArn: 'arn:aws:s3:::lc-docs',
      inclusionPrefixes: ['docs/'],
      bucketOwnerAccountId: OWNER,
    },
  },
  vectorIngestionConfiguration: {
    chunkingConfiguration: { chunkingStrategy: 'NONE' },
    parsingConfiguration: {
      parsingStrategy: 'BEDROCK_FOUNDATION_MODEL',
      bedrockFoundationModelConfiguration: {
        modelArn: MODEL_ARN,
        parsingPrompt: { parsingPromptText: 'Read the tables.' },
        parsingModality: 'MULTIMODAL',
      },
    },
    customTransformationConfiguration: {
      intermediateStorage: { s3Location: { uri: 's3://lc-steps/' } },
      transformations: [
        {
          stepToApply: 'POST_CHUNKING',
          transformationFunction: {
            transformationLambdaConfiguration: {
              lambdaArn: 'arn:aws:lambda:us-east-1:000000000000:function:lc-chunks',
            },
          },
        },
      ],
    },
  },
  serverSideEncryptionConfiguration: { kmsKeyArn: KEY_ARN },
} satisfies Partial<DataSource>;

const OPENED_PARSING = {
  strategy: 'BEDROCK_FOUNDATION_MODEL',
  modelArn: MODEL_ARN,
  prompt: 'Read the tables.',
};

function storedDataSource(overrides: Partial<DataSource> = {}): DataSource {
  return {
    knowledgeBaseId: KB_ID,
    dataSourceId: DS_ID,
    status: 'AVAILABLE',
    createdAt: new Date('2026-11-20T10:00:00.000Z'),
    updatedAt: new Date('2026-11-20T10:05:00.000Z'),
    ...STORED_SETTINGS,
    ...overrides,
  };
}

function store(overrides: Partial<DataSource> = {}): void {
  const dataSource = storedDataSource(overrides);
  agentMock.on(GetDataSourceCommand).resolves({ dataSource });
  agentMock.on(UpdateDataSourceCommand).resolves({ dataSource });
}

function sentUpdate() {
  return agentMock.commandCalls(UpdateDataSourceCommand)[0]?.args[0].input;
}

describe('PATCH /knowledge-bases/:id/data-sources/:dataSourceId', () => {
  beforeEach(() => {
    agentMock.reset();
    s3Mock.reset();
    s3Mock.on(HeadBucketCommand).resolves({});
  });

  it('should send everything that is stored back with a new name', async () => {
    // Arrange
    store();

    // Act
    const response = await callRoute(routes, PATH, 'PATCH', { name: 'hr-docs' });

    // Assert
    expect(response.status).toBe(200);
    expect(response.body?.dataSource).toMatchObject({ id: DS_ID, bucketOwnerAccountId: OWNER });
    expect(sentUpdate()).toEqual({
      knowledgeBaseId: KB_ID,
      dataSourceId: DS_ID,
      ...STORED_SETTINGS,
      name: 'hr-docs',
    });
  });

  it('should remove the description and the key, and set the deletion policy', async () => {
    // Arrange
    store();

    // Act
    await callRoute(routes, PATH, 'PATCH', {
      description: '',
      kmsKeyArn: null,
      dataDeletionPolicy: 'DELETE',
    });

    // Assert
    expect(sentUpdate()).toEqual({
      knowledgeBaseId: KB_ID,
      dataSourceId: DS_ID,
      ...STORED_SETTINGS,
      description: undefined,
      serverSideEncryptionConfiguration: undefined,
      dataDeletionPolicy: 'DELETE',
    });
  });

  it('should keep the owner of the bucket with a new prefix only', async () => {
    // Arrange
    store();

    // Act
    await callRoute(routes, PATH, 'PATCH', { s3Uri: 's3://lc-docs/policies/' });
    await callRoute(routes, PATH, 'PATCH', { s3Uri: 's3://lc-other' });

    // Assert
    const locations = agentMock
      .commandCalls(UpdateDataSourceCommand)
      .map(({ args: [{ input }] }) => input.dataSourceConfiguration?.s3Configuration);
    expect(locations).toEqual([
      {
        bucketArn: 'arn:aws:s3:::lc-docs',
        inclusionPrefixes: ['policies/'],
        bucketOwnerAccountId: OWNER,
      },
      { bucketArn: 'arn:aws:s3:::lc-other' },
    ]);
  });

  it('should keep the options of the parser that a request does not know', async () => {
    // Arrange
    store();

    // Act
    await callRoute(routes, PATH, 'PATCH', {
      parsing: { strategy: 'BEDROCK_FOUNDATION_MODEL', modelArn: OTHER_MODEL_ARN },
      loaded: { parsing: OPENED_PARSING },
    });

    // Assert
    expect(sentUpdate()?.vectorIngestionConfiguration).toEqual({
      ...STORED_SETTINGS.vectorIngestionConfiguration,
      parsingConfiguration: {
        parsingStrategy: 'BEDROCK_FOUNDATION_MODEL',
        bedrockFoundationModelConfiguration: {
          modelArn: OTHER_MODEL_ARN,
          parsingModality: 'MULTIMODAL',
        },
      },
    });
  });

  it.each([
    [{ strategy: 'BEDROCK_DATA_AUTOMATION' }, { parsingStrategy: 'BEDROCK_DATA_AUTOMATION' }],
    [null, undefined],
  ])('should change the parser to %j and keep the rest', async (parsing, parsingConfiguration) => {
    // Arrange
    store();

    // Act
    await callRoute(routes, PATH, 'PATCH', { parsing, loaded: { parsing: OPENED_PARSING } });

    // Assert
    expect(sentUpdate()?.vectorIngestionConfiguration).toEqual({
      ...STORED_SETTINGS.vectorIngestionConfiguration,
      parsingConfiguration,
    });
  });

  it.each([
    [
      'the prompt',
      { parsing: { ...OPENED_PARSING, prompt: 'Read the pictures.' } },
      { parsing: { ...OPENED_PARSING, modelArn: OTHER_MODEL_ARN } },
    ],
    ['the prefix', { s3Uri: 's3://lc-docs/policies/' }, { s3Uri: 's3://lc-old/docs/' }],
  ])(
    'should refuse %s when another part of the setting was changed since then',
    async (_part, change, loaded) => {
      // Arrange
      store();

      // Act
      const response = await callRoute(routes, PATH, 'PATCH', { ...change, loaded });

      // Assert
      expect(response.status).toBe(409);
      expect(response.body?.error).toMatchObject({ code: 'ChangedSinceOpened' });
      expect(sentUpdate()).toBeUndefined();
    },
  );

  it('should change the name although the location was changed since then', async () => {
    // Arrange
    store();

    // Act
    const response = await callRoute(routes, PATH, 'PATCH', {
      name: 'hr-docs',
      loaded: { s3Uri: 's3://lc-old/docs/' },
    });

    // Assert
    expect(response.status).toBe(200);
    expect(sentUpdate()?.dataSourceConfiguration).toEqual(STORED_SETTINGS.dataSourceConfiguration);
  });

  it('should refuse a bucket that does not exist', async () => {
    // Arrange
    store();
    s3Mock
      .on(HeadBucketCommand, { Bucket: 'lc-dosc' })
      .rejects(new NotFound({ message: 'NotFound', $metadata: { httpStatusCode: 404 } }));

    // Act
    const response = await callRoute(routes, PATH, 'PATCH', { s3Uri: 's3://lc-dosc/docs/' });

    // Assert
    expect(response).toMatchObject({
      status: 400,
      body: {
        error: { code: 'NoSuchLocationBucket', message: 'The bucket lc-dosc does not exist.' },
      },
    });
    expect(sentUpdate()).toBeUndefined();
  });

  it('should save another field although the stored bucket is gone', async () => {
    // Arrange
    store();
    s3Mock
      .on(HeadBucketCommand)
      .rejects(new NotFound({ message: 'NotFound', $metadata: { httpStatusCode: 404 } }));

    // Act
    const response = await callRoute(routes, PATH, 'PATCH', { name: 'hr-docs' });

    // Assert
    expect(response.status).toBe(200);
    expect(sentUpdate()?.name).toBe('hr-docs');
  });

  it('should refuse an S3 URI for a data source of another type', async () => {
    // Arrange
    store({ dataSourceConfiguration: { type: 'CUSTOM' } });

    // Act
    const response = await callRoute(routes, PATH, 'PATCH', { s3Uri: 's3://lc-docs/' });

    // Assert
    expect(response.status).toBe(400);
    expect(sentUpdate()).toBeUndefined();
  });

  it('should answer 404 for a data source that was deleted', async () => {
    // Arrange
    agentMock.on(GetDataSourceCommand).rejects(
      new ResourceNotFoundException({
        message: `DataSource with id ${DS_ID} is not found.`,
        $metadata: { httpStatusCode: 404 },
      }),
    );

    // Act
    const response = await callRoute(routes, PATH, 'PATCH', { name: 'hr-docs' });

    // Assert
    expect(response.status).toBe(404);
  });
});
