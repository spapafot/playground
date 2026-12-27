import {
  BedrockDataAutomationClient,
  CreateDataAutomationLibraryCommand,
  DeleteDataAutomationLibraryCommand,
  GetDataAutomationLibraryCommand,
  GetDataAutomationLibraryEntityCommand,
  GetDataAutomationLibraryIngestionJobCommand,
  GetDataAutomationProjectCommand,
  InvokeDataAutomationLibraryIngestionJobCommand,
  type LibraryIngestionJobStatus,
  ListDataAutomationLibrariesCommand,
  ListDataAutomationLibraryEntitiesCommand,
  ListDataAutomationLibraryIngestionJobsCommand,
  ResourceNotFoundException,
  UpdateDataAutomationLibraryCommand,
  UpdateDataAutomationProjectCommand,
} from '@aws-sdk/client-bedrock-data-automation';
import { HeadBucketCommand, NotFound, S3Client } from '@aws-sdk/client-s3';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import { callRoute, createTestBedrockContext, withApiErrors } from '../bedrock-test-context.js';
import { createLibraryRoutes } from './library-routes.js';

const dataAutomationMock = mockClient(BedrockDataAutomationClient);
const s3Mock = mockClient(S3Client);
const routes = withApiErrors(createLibraryRoutes(createTestBedrockContext()));

const ARN_PREFIX = 'arn:aws:bedrock:us-east-1:000000000000';
const LIBRARY_ID = '3035d6e0-000000000000006b';
const LIBRARY_ARN = `${ARN_PREFIX}:data-automation-library/${LIBRARY_ID}`;
const OTHER_LIBRARY_ARN = `${ARN_PREFIX}:data-automation-library/3035d6e0-0000000000000099`;
const PROJECT_ARN = `${ARN_PREFIX}:data-automation-project/249ce47f-0000000000000009`;
const JOB_ID = '324a4c1a-000000000000006c';
const JOB_ARN = `${ARN_PREFIX}:data-automation-library-ingestion-job/${JOB_ID}`;
const OLD_JOB_ARN = `${ARN_PREFIX}:data-automation-library-ingestion-job/324a4c1a-0000000000000001`;
const CREATED_AT = new Date('2026-12-20T10:00:00.000Z');
const ENDED_AT = new Date('2026-12-20T10:00:03.000Z');
const OUTPUT_URI = 's3://lc-results/vocabulary/';
const LIBRARY_PATH = `/data-automation/libraries/${encodeURIComponent(LIBRARY_ARN)}`;
const VOCABULARIES_PATH = `${LIBRARY_PATH}/vocabularies`;
const PHRASES = [{ text: 'ibuprofen' }, { text: 'sheesha', displayAsText: 'Shisha' }];
const STORED_CONTENT = {
  description: 'Medication terms',
  language: 'EN',
  phrases: [
    { text: 'ibuprofen', displayAsText: null },
    { text: 'sheesha', displayAsText: 'Shisha' },
  ],
};

function jobSummary(
  jobStatus: LibraryIngestionJobStatus,
  jobArn = JOB_ARN,
  creationTime = ENDED_AT,
) {
  return {
    jobArn,
    jobStatus,
    entityType: 'VOCABULARY' as const,
    operationType: 'UPSERT' as const,
    creationTime,
  };
}

function mockVocabulary(): void {
  dataAutomationMock.on(GetDataAutomationLibraryEntityCommand).resolves({
    entity: {
      vocabulary: {
        entityId: 'medical-en',
        description: 'Medication terms',
        language: 'EN',
        phrases: PHRASES,
        lastModifiedTime: ENDED_AT,
      },
    },
  });
}

function mockMissingVocabulary(): void {
  dataAutomationMock.on(GetDataAutomationLibraryEntityCommand).rejects(
    new ResourceNotFoundException({
      message: 'The specified entity was not found.',
      $metadata: { httpStatusCode: 404 },
    }),
  );
}

function sentJobs() {
  return dataAutomationMock
    .commandCalls(InvokeDataAutomationLibraryIngestionJobCommand)
    .map((call) => call.args[0].input);
}

beforeEach(() => {
  s3Mock.reset();
  s3Mock.on(HeadBucketCommand).resolves({});
  dataAutomationMock.reset();
  dataAutomationMock.on(GetDataAutomationLibraryCommand).resolves({
    library: {
      libraryArn: LIBRARY_ARN,
      libraryName: 'lc-library',
      libraryDescription: 'Clinic',
      status: 'ACTIVE',
      creationTime: CREATED_AT,
      kmsKeyId: 'lc-key',
    },
  });
  dataAutomationMock.on(ListDataAutomationLibraryIngestionJobsCommand).resolves({ jobs: [] });
  dataAutomationMock.on(ListDataAutomationLibraryEntitiesCommand).resolves({ entities: [] });
  dataAutomationMock
    .on(InvokeDataAutomationLibraryIngestionJobCommand)
    .resolves({ jobArn: JOB_ARN });
  dataAutomationMock.on(GetDataAutomationLibraryIngestionJobCommand).resolves({
    job: {
      ...jobSummary('IN_PROGRESS'),
      outputConfiguration: { s3Uri: OUTPUT_URI },
    },
  });
});

describe('Data Automation library routes', () => {
  describe('libraries', () => {
    it('should list every page and read each library for its description and status', async () => {
      // Arrange
      dataAutomationMock
        .on(ListDataAutomationLibrariesCommand)
        .resolvesOnce({
          libraries: [{ libraryArn: LIBRARY_ARN, creationTime: CREATED_AT }],
          nextToken: 'page-2',
        })
        .resolvesOnce({ libraries: [] });

      // Act
      const response = await callRoute(routes, '/data-automation/libraries');

      // Assert
      expect(response).toEqual({
        status: 200,
        body: {
          libraries: [
            {
              arn: LIBRARY_ARN,
              id: LIBRARY_ID,
              name: 'lc-library',
              description: 'Clinic',
              status: 'ACTIVE',
              createdAt: CREATED_AT.toISOString(),
            },
          ],
        },
      });
    });

    it('should get a library with its lists and its jobs, newest first', async () => {
      // Arrange
      dataAutomationMock.on(ListDataAutomationLibraryIngestionJobsCommand).resolves({
        jobs: [jobSummary('FAILED', OLD_JOB_ARN, CREATED_AT), jobSummary('COMPLETED')],
      });
      dataAutomationMock
        .on(GetDataAutomationLibraryIngestionJobCommand, { jobArn: OLD_JOB_ARN })
        .resolves({
          job: {
            ...jobSummary('FAILED', OLD_JOB_ARN, CREATED_AT),
            outputConfiguration: { s3Uri: OUTPUT_URI },
            errorMessage: 'The manifest could not be read.',
          },
        })
        .on(GetDataAutomationLibraryIngestionJobCommand, { jobArn: JOB_ARN })
        .resolves({
          job: {
            ...jobSummary('COMPLETED'),
            completionTime: ENDED_AT,
            outputConfiguration: { s3Uri: OUTPUT_URI },
          },
        });
      dataAutomationMock.on(ListDataAutomationLibraryEntitiesCommand).resolves({
        entities: [
          {
            vocabulary: {
              entityId: 'medical-en',
              language: 'EN',
              numOfPhrases: 2,
              lastModifiedTime: ENDED_AT,
            },
          },
        ],
      });

      // Act
      const response = await callRoute(routes, LIBRARY_PATH);

      // Assert
      expect(response.body).toMatchObject({
        library: {
          name: 'lc-library',
          kmsKeyId: 'lc-key',
          vocabularies: [{ id: 'medical-en', description: null, language: 'EN', phraseCount: 2 }],
          ingestionJobs: [
            { id: JOB_ID, status: 'COMPLETED', outputUri: OUTPUT_URI, errorMessage: null },
            { arn: OLD_JOB_ARN, errorMessage: 'The manifest could not be read.' },
          ],
        },
      });
    });

    it('should create a library with a KMS key and tags', async () => {
      // Arrange
      const kmsKeyArn =
        'arn:aws:kms:us-east-1:000000000000:key/00000000-0000-0000-0000-000000000001';
      dataAutomationMock
        .on(CreateDataAutomationLibraryCommand)
        .resolves({ libraryArn: LIBRARY_ARN, status: 'ACTIVE' });

      // Act
      const response = await callRoute(routes, '/data-automation/libraries', 'POST', {
        name: 'lc-library',
        description: 'Clinic',
        kmsKeyArn,
        tags: { team: 'lc' },
      });

      // Assert
      expect(response.status).toBe(201);
      expect(response.body).toMatchObject({ library: { arn: LIBRARY_ARN } });
      expect(
        dataAutomationMock.commandCalls(CreateDataAutomationLibraryCommand)[0]?.args[0].input,
      ).toEqual({
        libraryName: 'lc-library',
        libraryDescription: 'Clinic',
        encryptionConfiguration: { kmsKeyId: kmsKeyArn },
        tags: [{ key: 'team', value: 'lc' }],
      });
    });

    it('should update the description, also to none', async () => {
      // Arrange
      dataAutomationMock.on(UpdateDataAutomationLibraryCommand).resolves({});

      // Act
      const response = await callRoute(routes, LIBRARY_PATH, 'PUT', { description: '' });

      // Assert
      expect(response.status).toBe(200);
      expect(
        dataAutomationMock.commandCalls(UpdateDataAutomationLibraryCommand)[0]?.args[0].input,
      ).toEqual({ libraryArn: LIBRARY_ARN });
    });

    it('should delete a library, but not while a job of it runs', async () => {
      // Arrange
      dataAutomationMock
        .on(ListDataAutomationLibraryIngestionJobsCommand)
        .resolvesOnce({ jobs: [jobSummary('IN_PROGRESS')] })
        .resolves({ jobs: [jobSummary('COMPLETED')] });
      dataAutomationMock
        .on(DeleteDataAutomationLibraryCommand)
        .resolves({ libraryArn: LIBRARY_ARN, status: 'DELETING' });

      // Act
      const whileRunning = await callRoute(routes, LIBRARY_PATH, 'DELETE');
      const afterwards = await callRoute(routes, LIBRARY_PATH, 'DELETE');

      // Assert
      expect(whileRunning.status).toBe(409);
      expect(afterwards.status).toBe(204);
      expect(dataAutomationMock.commandCalls(DeleteDataAutomationLibraryCommand)).toHaveLength(1);
    });
  });

  describe('custom vocabulary lists', () => {
    const INPUT = { language: 'EN', phrases: PHRASES, outputUri: OUTPUT_URI };

    it('should get a list with its phrases', async () => {
      // Arrange
      mockVocabulary();

      // Act
      const response = await callRoute(routes, `${VOCABULARIES_PATH}/medical-en`);

      // Assert
      expect(response).toEqual({
        status: 200,
        body: {
          vocabulary: {
            id: 'medical-en',
            ...STORED_CONTENT,
            lastModifiedAt: ENDED_AT.toISOString(),
          },
        },
      });
    });

    it('should add a list with an ingestion job', async () => {
      // Arrange
      mockMissingVocabulary();

      // Act
      const response = await callRoute(routes, VOCABULARIES_PATH, 'POST', {
        id: 'medical-en',
        description: '',
        ...INPUT,
        phrases: [{ text: 'ibuprofen', displayAsText: '' }, PHRASES[1]],
      });

      // Assert
      expect(response.status).toBe(201);
      expect(response.body).toMatchObject({ job: { arn: JOB_ARN, status: 'IN_PROGRESS' } });
      expect(sentJobs()).toEqual([
        {
          libraryArn: LIBRARY_ARN,
          entityType: 'VOCABULARY',
          operationType: 'UPSERT',
          inputConfiguration: {
            inlinePayload: {
              upsertEntitiesInfo: [
                { vocabulary: { entityId: 'medical-en', language: 'EN', phrases: PHRASES } },
              ],
            },
          },
          outputConfiguration: { s3Uri: OUTPUT_URI },
        },
      ]);
    });

    it('should refuse to add a list with an ID that is taken, which would replace it', async () => {
      // Arrange
      mockVocabulary();

      // Act
      const response = await callRoute(routes, VOCABULARIES_PATH, 'POST', {
        id: 'medical-en',
        ...INPUT,
      });

      // Assert
      expect(response.status).toBe(409);
      expect(response.body).toMatchObject({
        error: { message: expect.stringContaining('already has a custom vocabulary list') },
      });
      expect(sentJobs()).toHaveLength(0);
    });

    it.each<[Record<string, unknown>, string]>([
      [{ phrases: [] }, 'no phrases'],
      [{ phrases: [{ text: '' }] }, 'an empty phrase'],
      [{ phrases: [{ text: 'a'.repeat(257) }] }, 'a phrase that is too long'],
      [{ language: 'EL' }, 'a language without custom vocabulary'],
      [{ outputUri: 'lc-results' }, 'a location that is no S3 URI'],
    ])('should refuse %j (%s)', async (changes) => {
      // Act
      const response = await callRoute(routes, VOCABULARIES_PATH, 'POST', {
        id: 'medical-en',
        ...INPUT,
        ...changes,
      });

      // Assert
      expect(response.status).toBe(400);
      expect(sentJobs()).toHaveLength(0);
    });

    it.each<[string, string, 'POST' | 'PUT', Record<string, unknown>]>([
      ['add', VOCABULARIES_PATH, 'POST', { id: 'medical-de', ...INPUT }],
      ['edit', `${VOCABULARIES_PATH}/medical-en`, 'PUT', INPUT],
      ['delete', `${VOCABULARIES_PATH}/medical-en/delete`, 'POST', { outputUri: OUTPUT_URI }],
    ])(
      'should name the output bucket that does not exist (%s)',
      async (kind, path, method, body) => {
        // Arrange
        if (kind === 'add') mockMissingVocabulary();
        else mockVocabulary();
        s3Mock
          .on(HeadBucketCommand, { Bucket: 'lc-results' })
          .rejects(new NotFound({ message: 'NotFound', $metadata: { httpStatusCode: 404 } }));

        // Act
        const response = await callRoute(routes, path, method, body);

        // Assert
        expect(response).toMatchObject({
          status: 400,
          body: {
            error: {
              code: 'NoSuchLocationBucket',
              message: 'The bucket lc-results does not exist.',
            },
          },
        });
        expect(sentJobs()).toHaveLength(0);
      },
    );

    it('should replace the list that the form was opened with', async () => {
      // Arrange
      mockVocabulary();

      // Act
      const response = await callRoute(routes, `${VOCABULARIES_PATH}/medical-en`, 'PUT', {
        description: 'Medication terms',
        ...INPUT,
        phrases: [...PHRASES, { text: 'naproxen' }],
        loaded: STORED_CONTENT,
      });

      // Assert
      expect(response.status).toBe(200);
      expect(sentJobs()[0]?.inputConfiguration?.inlinePayload?.upsertEntitiesInfo).toEqual([
        {
          vocabulary: {
            entityId: 'medical-en',
            description: 'Medication terms',
            language: 'EN',
            phrases: [...PHRASES, { text: 'naproxen' }],
          },
        },
      ]);
    });

    it('should refuse an edit of an older list, and of one that was deleted', async () => {
      // Arrange
      mockVocabulary();
      const input = {
        ...INPUT,
        loaded: { ...STORED_CONTENT, phrases: STORED_CONTENT.phrases.slice(1) },
      };

      // Act
      const stale = await callRoute(routes, `${VOCABULARIES_PATH}/medical-en`, 'PUT', input);
      mockMissingVocabulary();
      const deleted = await callRoute(routes, `${VOCABULARIES_PATH}/medical-en`, 'PUT', input);

      // Assert
      expect(stale.status).toBe(409);
      expect(stale.body).toMatchObject({ error: { code: 'ChangedSinceOpened' } });
      expect(deleted.status).toBe(404);
      expect(sentJobs()).toHaveLength(0);
    });

    it('should delete a list with an ingestion job', async () => {
      // Arrange
      mockVocabulary();

      // Act
      const response = await callRoute(routes, `${VOCABULARIES_PATH}/medical-en/delete`, 'POST', {
        outputUri: OUTPUT_URI,
      });

      // Assert
      expect(response.status).toBe(200);
      expect(sentJobs()).toEqual([
        {
          libraryArn: LIBRARY_ARN,
          entityType: 'VOCABULARY',
          operationType: 'DELETE',
          inputConfiguration: {
            inlinePayload: { deleteEntitiesInfo: { entityIds: ['medical-en'] } },
          },
          outputConfiguration: { s3Uri: OUTPUT_URI },
        },
      ]);
    });

    it('should start no job while another one runs', async () => {
      // Arrange
      mockVocabulary();
      dataAutomationMock
        .on(ListDataAutomationLibraryIngestionJobsCommand)
        .resolves({ jobs: [jobSummary('IN_PROGRESS')] });

      // Act
      const responses = await Promise.all([
        callRoute(routes, VOCABULARIES_PATH, 'POST', { id: 'other', ...INPUT }),
        callRoute(routes, `${VOCABULARIES_PATH}/medical-en`, 'PUT', INPUT),
        callRoute(routes, `${VOCABULARIES_PATH}/medical-en/delete`, 'POST', {
          outputUri: OUTPUT_URI,
        }),
      ]);

      // Assert
      expect(responses.map((response) => response.status)).toEqual([409, 409, 409]);
      expect(sentJobs()).toHaveLength(0);
    });
  });

  describe('library of a project', () => {
    const PROJECT_LIBRARY_PATH = `/data-automation/projects/${encodeURIComponent(PROJECT_ARN)}/library`;

    function mockProject(libraryArn?: string): void {
      dataAutomationMock.on(UpdateDataAutomationProjectCommand).resolves({});
      dataAutomationMock.on(GetDataAutomationProjectCommand).resolves({
        project: {
          projectArn: PROJECT_ARN,
          projectName: 'lc-project',
          projectDescription: 'Calls',
          status: 'COMPLETED',
          creationTime: CREATED_AT,
          lastModifiedTime: CREATED_AT,
          standardOutputConfiguration: { audio: {} },
          kmsKeyId: 'lc-key',
          dataAutomationLibraryConfiguration: libraryArn
            ? { libraries: [{ libraryArn }] }
            : undefined,
        },
      });
    }

    it.each([
      [
        'associate',
        undefined,
        { libraryArn: LIBRARY_ARN, loaded: null },
        [{ libraryArn: LIBRARY_ARN }],
      ],
      ['dissociate', LIBRARY_ARN, { libraryArn: null, loaded: LIBRARY_ARN }, []],
    ])(
      'should %s the library and keep the rest of the project',
      async (_name, stored, input, libraries) => {
        // Arrange
        mockProject(stored);

        // Act
        const response = await callRoute(routes, PROJECT_LIBRARY_PATH, 'PUT', input);

        // Assert
        expect(response.status).toBe(200);
        expect(
          dataAutomationMock.commandCalls(UpdateDataAutomationProjectCommand)[0]?.args[0].input,
        ).toEqual({
          projectArn: PROJECT_ARN,
          projectDescription: 'Calls',
          standardOutputConfiguration: { audio: {} },
          encryptionConfiguration: { kmsKeyId: 'lc-key' },
          dataAutomationLibraryConfiguration: { libraries },
        });
      },
    );

    it('should not replace a library that the page did not show', async () => {
      // Arrange
      mockProject(OTHER_LIBRARY_ARN);

      // Act
      const response = await callRoute(routes, PROJECT_LIBRARY_PATH, 'PUT', {
        libraryArn: LIBRARY_ARN,
        loaded: null,
      });

      // Assert
      expect(response.status).toBe(409);
      expect(response.body).toMatchObject({ error: { code: 'ChangedSinceOpened' } });
      expect(dataAutomationMock.commandCalls(UpdateDataAutomationProjectCommand)).toHaveLength(0);
    });
  });
});
