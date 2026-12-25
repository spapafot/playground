import {
  BatchDeleteEvaluationJobCommand,
  BedrockClient,
  CreateEvaluationJobCommand,
  GetEvaluationJobCommand,
  ListEvaluationJobsCommand,
  StopEvaluationJobCommand,
  ValidationException,
} from '@aws-sdk/client-bedrock';
import {
  BedrockDataAutomationClient,
  ConflictException,
  CreateBlueprintCommand,
  CreateBlueprintVersionCommand,
  CreateDataAutomationProjectCommand,
  DeleteBlueprintCommand,
  DeleteDataAutomationProjectCommand,
  GetBlueprintCommand,
  GetDataAutomationProjectCommand,
  ListBlueprintsCommand,
  ListDataAutomationProjectsCommand,
  ResourceNotFoundException,
  UpdateBlueprintCommand,
  UpdateDataAutomationProjectCommand,
} from '@aws-sdk/client-bedrock-data-automation';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import { callRoute, createTestBedrockContext, withApiErrors } from '../bedrock-test-context.js';
import { createBuildAssessRoutes } from './routes.js';
import type { StandardOutputSettings } from './standard-output.js';

const dataAutomationMock = mockClient(BedrockDataAutomationClient);
const bedrockMock = mockClient(BedrockClient);
const routes = withApiErrors(createBuildAssessRoutes(createTestBedrockContext()));

const ACCOUNT = '000000000000';
const PROJECT_ID = '249ce47f-0000000000000009';
const PROJECT_ARN = `arn:aws:bedrock:us-east-1:${ACCOUNT}:data-automation-project/${PROJECT_ID}`;
const BLUEPRINT_ID = '20225f9a-0000000000000007';
const BLUEPRINT_ARN = `arn:aws:bedrock:us-east-1:${ACCOUNT}:blueprint/${BLUEPRINT_ID}`;
const OTHER_BLUEPRINT_ARN = `arn:aws:bedrock:us-east-1:${ACCOUNT}:blueprint/20980823-0000000000000008`;
const JOB_ID = '00000cecjnnh';
const JOB_ARN = `arn:aws:bedrock:us-east-1:${ACCOUNT}:evaluation-job/${JOB_ID}`;
const ROLE_ARN = `arn:aws:iam::${ACCOUNT}:role/lc-bedrock-build-role`;
const NOVA_PRO_ID = 'amazon.nova-pro-v1:0';
const CREATED_AT = new Date('2026-11-20T19:49:20.614Z');
const MODIFIED_AT = new Date('2026-11-20T19:49:22.614Z');
const SCHEMA = JSON.stringify({
  $schema: 'http://json-schema.org/draft-07/schema#',
  description: 'Simple invoice',
  class: 'Invoice',
  type: 'object',
  properties: { total: { type: 'number', inferenceType: 'explicit', instruction: 'The total' } },
});
const OVERRIDES = { document: { splitter: { state: 'DISABLED' as const } } };

const STANDARD_OUTPUT: StandardOutputSettings = {
  document: {
    granularity: ['DOCUMENT'],
    boundingBox: false,
    generativeSummary: true,
    textFormats: ['PLAIN_TEXT'],
    additionalFileFormat: false,
  },
  image: { extractionCategories: ['TEXT_DETECTION'], boundingBox: true, generativeFields: [] },
  video: { extractionCategories: [], boundingBox: false, generativeFields: ['VIDEO_SUMMARY'] },
  audio: {
    extractionCategories: ['TRANSCRIPT'],
    speakerLabeling: false,
    channelLabeling: false,
    generativeFields: [],
  },
};

function notFound(message: string): ResourceNotFoundException {
  return new ResourceNotFoundException({ message, $metadata: { httpStatusCode: 404 } });
}

function project(overrides: Record<string, unknown> = {}) {
  return {
    projectArn: PROJECT_ARN,
    projectName: 'lc-bedrock-build-project',
    projectDescription: 'Invoices',
    projectStage: 'DEVELOPMENT' as const,
    projectType: 'ASYNC' as const,
    status: 'COMPLETED' as const,
    creationTime: CREATED_AT,
    lastModifiedTime: MODIFIED_AT,
    standardOutputConfiguration: {
      document: {
        extraction: {
          granularity: { types: ['PAGE' as const] },
          boundingBox: { state: 'ENABLED' as const },
        },
        generativeField: { state: 'DISABLED' as const },
        outputFormat: {
          textFormat: { types: ['MARKDOWN' as const] },
          additionalFileFormat: { state: 'DISABLED' as const },
        },
      },
    },
    customOutputConfiguration: {
      blueprints: [{ blueprintArn: BLUEPRINT_ARN, blueprintStage: 'LIVE' as const }],
    },
    overrideConfiguration: OVERRIDES,
    ...overrides,
  };
}

function blueprint(overrides: Record<string, unknown> = {}) {
  return {
    blueprintArn: BLUEPRINT_ARN,
    blueprintName: 'lc-bedrock-build-invoice',
    type: 'DOCUMENT' as const,
    blueprintStage: 'LIVE' as const,
    schema: SCHEMA,
    creationTime: CREATED_AT,
    lastModifiedTime: MODIFIED_AT,
    ...overrides,
  };
}

beforeEach(() => {
  dataAutomationMock.reset();
  bedrockMock.reset();
});

describe('Bedrock build-assess routes', () => {
  describe('data automation projects', () => {
    it('should list every page of both stages and read each project for its details', async () => {
      // Arrange
      dataAutomationMock
        .on(ListDataAutomationProjectsCommand)
        .resolvesOnce({
          projects: [{ projectArn: PROJECT_ARN, projectName: 'lc', creationTime: CREATED_AT }],
          nextToken: 'page-2',
        })
        .resolvesOnce({ projects: [] });
      dataAutomationMock.on(GetDataAutomationProjectCommand).resolves({ project: project() });

      // Act
      const response = await callRoute(routes, '/data-automation/projects');

      // Assert
      expect(response).toEqual({
        status: 200,
        body: {
          projects: [
            {
              arn: PROJECT_ARN,
              id: PROJECT_ID,
              name: 'lc-bedrock-build-project',
              description: 'Invoices',
              stage: 'DEVELOPMENT',
              type: 'ASYNC',
              status: 'COMPLETED',
              createdAt: CREATED_AT.toISOString(),
              lastModifiedAt: MODIFIED_AT.toISOString(),
            },
          ],
        },
      });
      const calls = dataAutomationMock.commandCalls(ListDataAutomationProjectsCommand);
      expect(calls.map((call) => call.args[0].input)).toEqual([
        { projectStageFilter: 'ALL', nextToken: undefined },
        { projectStageFilter: 'ALL', nextToken: 'page-2' },
      ]);
      expect(
        dataAutomationMock.commandCalls(GetDataAutomationProjectCommand)[0]?.args[0].input,
      ).toEqual({ projectArn: PROJECT_ARN });
    });

    it('should leave out a project deleted between the list and its read', async () => {
      // Arrange
      dataAutomationMock.on(ListDataAutomationProjectsCommand).resolves({
        projects: [{ projectArn: PROJECT_ARN, creationTime: CREATED_AT }],
      });
      dataAutomationMock
        .on(GetDataAutomationProjectCommand)
        .rejects(notFound('Project Arn not found.'));

      // Act
      const response = await callRoute(routes, '/data-automation/projects');

      // Assert
      expect(response).toEqual({ status: 200, body: { projects: [] } });
    });

    it('should get a project by its URL-encoded ARN with its standard output and blueprints', async () => {
      // Arrange
      dataAutomationMock.on(GetDataAutomationProjectCommand).resolves({ project: project() });

      // Act
      const response = await callRoute(
        routes,
        `/data-automation/projects/${encodeURIComponent(PROJECT_ARN)}`,
      );

      // Assert
      expect(response.status).toBe(200);
      expect(response.body).toMatchObject({
        project: {
          id: PROJECT_ID,
          standardOutput: {
            document: {
              granularity: ['PAGE'],
              boundingBox: true,
              generativeSummary: false,
              textFormats: ['MARKDOWN'],
              additionalFileFormat: false,
            },
            image: { extractionCategories: [], boundingBox: false, generativeFields: [] },
          },
          blueprints: [{ arn: BLUEPRINT_ARN, id: BLUEPRINT_ID, stage: 'LIVE', version: null }],
        },
      });
    });

    it('should answer 404 for a project the emulator does not know', async () => {
      // Arrange
      dataAutomationMock
        .on(GetDataAutomationProjectCommand)
        .rejects(notFound('Project Arn not found.'));

      // Act
      const response = await callRoute(
        routes,
        `/data-automation/projects/${encodeURIComponent(PROJECT_ARN)}`,
      );

      // Assert
      expect(response).toEqual({
        status: 404,
        body: { error: { code: 'ResourceNotFoundException', message: 'Project Arn not found.' } },
      });
    });

    it('should create a project with its standard output and blueprints and answer 201', async () => {
      // Arrange
      dataAutomationMock
        .on(CreateDataAutomationProjectCommand)
        .resolves({ projectArn: PROJECT_ARN, projectStage: 'LIVE', status: 'IN_PROGRESS' });
      dataAutomationMock
        .on(GetDataAutomationProjectCommand)
        .resolves({ project: project({ status: 'IN_PROGRESS' }) });

      // Act
      const response = await callRoute(routes, '/data-automation/projects', 'POST', {
        name: 'lc-bedrock-build-project',
        description: '',
        standardOutput: STANDARD_OUTPUT,
        blueprintArns: [BLUEPRINT_ARN, BLUEPRINT_ARN],
      });

      // Assert
      expect(response.status).toBe(201);
      expect(response.body).toMatchObject({ project: { id: PROJECT_ID, status: 'IN_PROGRESS' } });
      const input = dataAutomationMock.commandCalls(CreateDataAutomationProjectCommand)[0]?.args[0]
        .input;
      expect(input).toEqual({
        projectName: 'lc-bedrock-build-project',
        projectDescription: undefined,
        standardOutputConfiguration: expect.objectContaining({
          video: {
            extraction: { category: { state: 'DISABLED' }, boundingBox: { state: 'DISABLED' } },
            generativeField: { state: 'ENABLED', types: ['VIDEO_SUMMARY'] },
          },
        }),
        customOutputConfiguration: { blueprints: [{ blueprintArn: BLUEPRINT_ARN }] },
      });
    });

    it.each<[Record<string, unknown>, string]>([
      [{ name: 'bad name' }, 'a name with a space'],
      [{ name: 'x'.repeat(129) }, 'a 129-character name'],
      [{ description: 'x'.repeat(301) }, 'a 301-character description'],
      [{ blueprintArns: ['not-an-arn'] }, 'a blueprint that is not an ARN'],
      [
        { standardOutput: { ...STANDARD_OUTPUT, image: { extractionCategories: ['FACES'] } } },
        'an unknown image category',
      ],
    ])('should refuse %j (%s)', async (changes) => {
      // Act
      const response = await callRoute(routes, '/data-automation/projects', 'POST', {
        name: 'lc-project',
        standardOutput: STANDARD_OUTPUT,
        ...changes,
      });

      // Assert
      expect(response.status).toBe(400);
      expect(dataAutomationMock.commandCalls(CreateDataAutomationProjectCommand)).toHaveLength(0);
    });

    it('should answer 409 for a duplicate project name', async () => {
      // Arrange
      dataAutomationMock.on(CreateDataAutomationProjectCommand).rejects(
        new ConflictException({
          message: 'Project name already exists.',
          $metadata: { httpStatusCode: 409 },
        }),
      );

      // Act
      const response = await callRoute(routes, '/data-automation/projects', 'POST', {
        name: 'lc-project',
        standardOutput: STANDARD_OUTPUT,
      });

      // Assert
      expect(response.status).toBe(409);
    });

    it('should update without a stage, keep the blueprint stages and the override settings', async () => {
      // Arrange
      dataAutomationMock.on(GetDataAutomationProjectCommand).resolves({ project: project() });
      dataAutomationMock
        .on(UpdateDataAutomationProjectCommand)
        .resolves({ projectArn: PROJECT_ARN });

      // Act
      const response = await callRoute(
        routes,
        `/data-automation/projects/${encodeURIComponent(PROJECT_ARN)}`,
        'PATCH',
        {
          description: 'Receipts',
          standardOutput: STANDARD_OUTPUT,
          blueprintArns: [BLUEPRINT_ARN, OTHER_BLUEPRINT_ARN],
        },
      );

      // Assert
      expect(response.status).toBe(200);
      const input = dataAutomationMock.commandCalls(UpdateDataAutomationProjectCommand)[0]?.args[0]
        .input;
      expect(input).toMatchObject({
        projectArn: PROJECT_ARN,
        projectDescription: 'Receipts',
        customOutputConfiguration: {
          blueprints: [
            { blueprintArn: BLUEPRINT_ARN, blueprintStage: 'LIVE' },
            { blueprintArn: OTHER_BLUEPRINT_ARN },
          ],
        },
        overrideConfiguration: OVERRIDES,
      });
      expect(input).not.toHaveProperty('projectStage');
    });

    describe('PATCH with the settings the form was opened with', () => {
      const LOADED_OUTPUT: StandardOutputSettings = {
        document: {
          granularity: ['PAGE'],
          boundingBox: true,
          generativeSummary: false,
          textFormats: ['MARKDOWN'],
          additionalFileFormat: false,
        },
        image: { extractionCategories: [], boundingBox: false, generativeFields: [] },
        video: { extractionCategories: [], boundingBox: false, generativeFields: [] },
        audio: {
          extractionCategories: [],
          speakerLabeling: false,
          channelLabeling: false,
          generativeFields: [],
        },
      };

      async function patchProject(current: ReturnType<typeof project>, body: unknown) {
        dataAutomationMock.on(GetDataAutomationProjectCommand).resolves({ project: current });
        dataAutomationMock
          .on(UpdateDataAutomationProjectCommand)
          .resolves({ projectArn: PROJECT_ARN });
        const response = await callRoute(
          routes,
          `/data-automation/projects/${encodeURIComponent(PROJECT_ARN)}`,
          'PATCH',
          body,
        );
        expect(response.status).toBe(200);
        return dataAutomationMock.commandCalls(UpdateDataAutomationProjectCommand)[0]?.args[0]
          .input;
      }

      it('should keep the stored settings and the KMS key when only the description changes', async () => {
        // Arrange
        const current = project({
          kmsKeyId: 'lc-key',
          kmsEncryptionContext: { team: 'lc' },
          dataAutomationLibraryConfiguration: { libraries: [{ libraryArn: 'lc-library' }] },
        });

        // Act
        const input = await patchProject(current, { description: 'Receipts' });

        // Assert
        expect(input).toEqual({
          projectArn: PROJECT_ARN,
          projectDescription: 'Receipts',
          standardOutputConfiguration: current.standardOutputConfiguration,
          customOutputConfiguration: current.customOutputConfiguration,
          overrideConfiguration: OVERRIDES,
          dataAutomationLibraryConfiguration: { libraries: [{ libraryArn: 'lc-library' }] },
          encryptionConfiguration: {
            kmsKeyId: 'lc-key',
            kmsEncryptionContext: { team: 'lc' },
          },
        });
      });

      it('should keep blueprints and output settings that were changed meanwhile', async () => {
        // Arrange
        const addedElsewhere = { blueprintArn: OTHER_BLUEPRINT_ARN, blueprintVersion: '2' };
        const current = project({
          customOutputConfiguration: {
            blueprints: [
              { blueprintArn: BLUEPRINT_ARN, blueprintStage: 'LIVE' as const },
              addedElsewhere,
            ],
          },
          standardOutputConfiguration: {
            document: {
              extraction: {
                granularity: { types: ['PAGE' as const, 'WORD' as const] },
                boundingBox: { state: 'ENABLED' as const },
              },
              generativeField: { state: 'DISABLED' as const },
              outputFormat: {
                textFormat: { types: ['MARKDOWN' as const] },
                additionalFileFormat: { state: 'DISABLED' as const },
              },
            },
          },
        });

        // Act
        const input = await patchProject(current, {
          standardOutput: {
            ...LOADED_OUTPUT,
            document: { ...LOADED_OUTPUT.document, generativeSummary: true },
          },
          blueprintArns: [],
          loaded: { standardOutput: LOADED_OUTPUT, blueprintArns: [BLUEPRINT_ARN] },
        });

        // Assert
        expect(input?.customOutputConfiguration).toEqual({ blueprints: [addedElsewhere] });
        expect(input?.standardOutputConfiguration).toEqual({
          document: {
            extraction: {
              granularity: { types: ['PAGE', 'WORD'] },
              boundingBox: { state: 'ENABLED' },
            },
            generativeField: { state: 'ENABLED' },
            outputFormat: {
              textFormat: { types: ['MARKDOWN'] },
              additionalFileFormat: { state: 'DISABLED' },
            },
          },
        });
      });
    });

    it('should add blueprints to a project and keep its configuration', async () => {
      // Arrange
      const current = project();
      dataAutomationMock.on(GetDataAutomationProjectCommand).resolves({ project: current });
      dataAutomationMock
        .on(UpdateDataAutomationProjectCommand)
        .resolves({ projectArn: PROJECT_ARN });

      // Act
      const response = await callRoute(
        routes,
        `/data-automation/projects/${encodeURIComponent(PROJECT_ARN)}/blueprints`,
        'POST',
        { blueprintArns: [OTHER_BLUEPRINT_ARN, BLUEPRINT_ARN] },
      );

      // Assert
      expect(response).toEqual({ status: 204, body: null });
      expect(
        dataAutomationMock.commandCalls(UpdateDataAutomationProjectCommand)[0]?.args[0].input,
      ).toEqual({
        projectArn: PROJECT_ARN,
        projectDescription: 'Invoices',
        standardOutputConfiguration: current.standardOutputConfiguration,
        customOutputConfiguration: {
          blueprints: [
            { blueprintArn: BLUEPRINT_ARN, blueprintStage: 'LIVE' },
            { blueprintArn: OTHER_BLUEPRINT_ARN },
          ],
        },
        overrideConfiguration: OVERRIDES,
        dataAutomationLibraryConfiguration: undefined,
      });
    });

    it('should delete a project and answer 204', async () => {
      // Arrange
      dataAutomationMock
        .on(DeleteDataAutomationProjectCommand)
        .resolves({ projectArn: PROJECT_ARN });

      // Act
      const response = await callRoute(
        routes,
        `/data-automation/projects/${encodeURIComponent(PROJECT_ARN)}`,
        'DELETE',
      );

      // Assert
      expect(response).toEqual({ status: 204, body: null });
      expect(
        dataAutomationMock.commandCalls(DeleteDataAutomationProjectCommand)[0]?.args[0].input,
      ).toEqual({ projectArn: PROJECT_ARN });
    });
  });

  describe('data automation blueprints', () => {
    it('should list the account blueprints and read each for its name, class and description', async () => {
      // Arrange
      dataAutomationMock.on(ListBlueprintsCommand).resolves({
        blueprints: [
          { blueprintArn: BLUEPRINT_ARN, creationTime: CREATED_AT, blueprintVersion: '2' },
        ],
      });
      dataAutomationMock.on(GetBlueprintCommand).resolves({ blueprint: blueprint() });

      // Act
      const response = await callRoute(routes, '/data-automation/blueprints');

      // Assert
      expect(response).toEqual({
        status: 200,
        body: {
          blueprints: [
            {
              arn: BLUEPRINT_ARN,
              id: BLUEPRINT_ID,
              name: 'lc-bedrock-build-invoice',
              type: 'DOCUMENT',
              stage: 'LIVE',
              latestVersion: '2',
              description: 'Simple invoice',
              className: 'Invoice',
              createdAt: CREATED_AT.toISOString(),
              lastModifiedAt: MODIFIED_AT.toISOString(),
            },
          ],
        },
      });
      expect(dataAutomationMock.commandCalls(ListBlueprintsCommand)[0]?.args[0].input).toEqual({
        blueprintArn: undefined,
        resourceOwner: 'ACCOUNT',
        blueprintStageFilter: 'ALL',
        nextToken: undefined,
      });
    });

    it('should show no class or description for a schema that is not JSON', async () => {
      // Arrange
      dataAutomationMock.on(ListBlueprintsCommand).resolves({
        blueprints: [{ blueprintArn: BLUEPRINT_ARN, creationTime: CREATED_AT }],
      });
      dataAutomationMock
        .on(GetBlueprintCommand)
        .resolves({ blueprint: blueprint({ schema: '{not json' }) });

      // Act
      const response = await callRoute(routes, '/data-automation/blueprints');

      // Assert
      expect(response.body).toMatchObject({
        blueprints: [{ description: null, className: null, latestVersion: null }],
      });
    });

    it('should get a blueprint with its schema and the latest version from the list', async () => {
      // Arrange
      dataAutomationMock.on(GetBlueprintCommand).resolves({ blueprint: blueprint() });
      dataAutomationMock.on(ListBlueprintsCommand).resolves({
        blueprints: [
          { blueprintArn: BLUEPRINT_ARN, creationTime: CREATED_AT, blueprintVersion: '3' },
        ],
      });

      // Act
      const response = await callRoute(
        routes,
        `/data-automation/blueprints/${encodeURIComponent(BLUEPRINT_ARN)}`,
      );

      // Assert
      expect(response.body).toMatchObject({ blueprint: { schema: SCHEMA, latestVersion: '3' } });
      expect(
        dataAutomationMock.commandCalls(ListBlueprintsCommand)[0]?.args[0].input,
      ).toMatchObject({
        blueprintArn: BLUEPRINT_ARN,
      });
    });

    it('should create a blueprint and answer 201', async () => {
      // Arrange
      dataAutomationMock
        .on(CreateBlueprintCommand)
        .resolves({ blueprint: blueprint({ type: 'IMAGE' }) });

      // Act
      const response = await callRoute(routes, '/data-automation/blueprints', 'POST', {
        name: 'lc-bedrock-build-invoice',
        type: 'IMAGE',
        schema: SCHEMA,
      });

      // Assert
      expect(response.status).toBe(201);
      expect(response.body).toMatchObject({ blueprint: { id: BLUEPRINT_ID, type: 'IMAGE' } });
      expect(dataAutomationMock.commandCalls(CreateBlueprintCommand)[0]?.args[0].input).toEqual({
        blueprintName: 'lc-bedrock-build-invoice',
        type: 'IMAGE',
        schema: SCHEMA,
      });
    });

    it.each<[Record<string, unknown>, string]>([
      [{ name: 'bad!' }, 'a name with "!"'],
      [{ type: 'PDF' }, 'an unknown modality'],
      [{ schema: '' }, 'an empty schema'],
    ])('should refuse %j (%s)', async (changes) => {
      // Act
      const response = await callRoute(routes, '/data-automation/blueprints', 'POST', {
        name: 'lc-blueprint',
        type: 'DOCUMENT',
        schema: SCHEMA,
        ...changes,
      });

      // Assert
      expect(response.status).toBe(400);
      expect(dataAutomationMock.commandCalls(CreateBlueprintCommand)).toHaveLength(0);
    });

    it('should update the schema and answer the blueprint', async () => {
      // Arrange
      dataAutomationMock.on(UpdateBlueprintCommand).resolves({ blueprint: blueprint() });
      dataAutomationMock.on(GetBlueprintCommand).resolves({ blueprint: blueprint() });
      dataAutomationMock.on(ListBlueprintsCommand).resolves({ blueprints: [] });

      // Act
      const response = await callRoute(
        routes,
        `/data-automation/blueprints/${encodeURIComponent(BLUEPRINT_ARN)}`,
        'PUT',
        { schema: '{"class":"Receipt"}' },
      );

      // Assert
      expect(response.status).toBe(200);
      expect(dataAutomationMock.commandCalls(UpdateBlueprintCommand)[0]?.args[0].input).toEqual({
        blueprintArn: BLUEPRINT_ARN,
        schema: '{"class":"Receipt"}',
      });
    });

    it('should keep the KMS key of a blueprint', async () => {
      // Arrange
      dataAutomationMock.on(UpdateBlueprintCommand).resolves({ blueprint: blueprint() });
      dataAutomationMock.on(GetBlueprintCommand).resolves({
        blueprint: blueprint({ kmsKeyId: 'lc-key', kmsEncryptionContext: { team: 'lc' } }),
      });
      dataAutomationMock.on(ListBlueprintsCommand).resolves({ blueprints: [] });

      // Act
      await callRoute(
        routes,
        `/data-automation/blueprints/${encodeURIComponent(BLUEPRINT_ARN)}`,
        'PUT',
        { schema: '{"class":"Receipt"}', loaded: SCHEMA },
      );

      // Assert
      expect(dataAutomationMock.commandCalls(UpdateBlueprintCommand)[0]?.args[0].input).toEqual({
        blueprintArn: BLUEPRINT_ARN,
        schema: '{"class":"Receipt"}',
        encryptionConfiguration: { kmsKeyId: 'lc-key', kmsEncryptionContext: { team: 'lc' } },
      });
    });

    it('should refuse a schema that was edited from an older one', async () => {
      // Arrange
      dataAutomationMock.on(GetBlueprintCommand).resolves({ blueprint: blueprint() });

      // Act
      const response = await callRoute(
        routes,
        `/data-automation/blueprints/${encodeURIComponent(BLUEPRINT_ARN)}`,
        'PUT',
        { schema: '{"class":"Receipt"}', loaded: '{"class":"Older"}' },
      );

      // Assert
      expect(response.status).toBe(409);
      expect(response.body).toMatchObject({ error: { code: 'ChangedSinceOpened' } });
      expect(dataAutomationMock.commandCalls(UpdateBlueprintCommand)).toHaveLength(0);
    });

    it('should list the versions newest first and skip a deleted one', async () => {
      // Arrange
      dataAutomationMock.on(ListBlueprintsCommand).resolves({
        blueprints: [
          { blueprintArn: BLUEPRINT_ARN, creationTime: CREATED_AT, blueprintVersion: '3' },
        ],
      });
      dataAutomationMock
        .on(GetBlueprintCommand, { blueprintArn: BLUEPRINT_ARN, blueprintVersion: '3' })
        .resolves({ blueprint: blueprint({ blueprintVersion: '3' }) })
        .on(GetBlueprintCommand, { blueprintArn: BLUEPRINT_ARN, blueprintVersion: '2' })
        .rejects(notFound('Incorrect Blueprint Arn or Version provided in the request.'))
        .on(GetBlueprintCommand, { blueprintArn: BLUEPRINT_ARN, blueprintVersion: '1' })
        .resolves({ blueprint: blueprint({ blueprintVersion: '1', schema: '{"class":"Old"}' }) });

      // Act
      const response = await callRoute(
        routes,
        `/data-automation/blueprints/${encodeURIComponent(BLUEPRINT_ARN)}/versions`,
      );

      // Assert
      expect(response.status).toBe(200);
      expect(response.body).toEqual({
        versions: [
          {
            version: '3',
            stage: 'LIVE',
            description: 'Simple invoice',
            className: 'Invoice',
            schema: SCHEMA,
            lastModifiedAt: MODIFIED_AT.toISOString(),
          },
          {
            version: '1',
            stage: 'LIVE',
            description: null,
            className: 'Old',
            schema: '{"class":"Old"}',
            lastModifiedAt: MODIFIED_AT.toISOString(),
          },
        ],
      });
    });

    it('should create a version and answer 201 with its number', async () => {
      // Arrange
      dataAutomationMock
        .on(CreateBlueprintVersionCommand)
        .resolves({ blueprint: blueprint({ blueprintVersion: '1' }) });

      // Act
      const response = await callRoute(
        routes,
        `/data-automation/blueprints/${encodeURIComponent(BLUEPRINT_ARN)}/versions`,
        'POST',
      );

      // Assert
      expect(response.status).toBe(201);
      expect(response.body).toMatchObject({ version: { version: '1' } });
    });

    it('should delete one version, or the whole blueprint', async () => {
      // Arrange
      dataAutomationMock.on(DeleteBlueprintCommand).resolves({});
      const path = `/data-automation/blueprints/${encodeURIComponent(BLUEPRINT_ARN)}`;

      // Act
      const versionResponse = await callRoute(routes, `${path}/versions/2`, 'DELETE');
      const blueprintResponse = await callRoute(routes, path, 'DELETE');
      const badVersion = await callRoute(routes, `${path}/versions/latest`, 'DELETE');

      // Assert
      expect(versionResponse.status).toBe(204);
      expect(blueprintResponse.status).toBe(204);
      expect(badVersion.status).toBe(400);
      expect(
        dataAutomationMock.commandCalls(DeleteBlueprintCommand).map((call) => call.args[0].input),
      ).toEqual([
        { blueprintArn: BLUEPRINT_ARN, blueprintVersion: '2' },
        { blueprintArn: BLUEPRINT_ARN },
      ]);
    });
  });

  describe('evaluation jobs', () => {
    const validJob = {
      jobName: 'lc-bedrock-build-eval',
      modelIdentifier: NOVA_PRO_ID,
      taskType: 'QuestionAndAnswer',
      datasetName: 'Builtin.BoolQ',
      metricNames: ['Builtin.Accuracy', 'Builtin.Robustness'],
      outputS3Uri: 's3://lc-bucket/out/',
      roleArn: ROLE_ARN,
    };

    it('should list every page of model evaluations, newest first', async () => {
      // Arrange
      bedrockMock
        .on(ListEvaluationJobsCommand)
        .resolvesOnce({
          jobSummaries: [
            {
              jobArn: JOB_ARN,
              jobName: 'lc-eval',
              status: 'Completed',
              creationTime: CREATED_AT,
              jobType: 'Automated',
              evaluationTaskTypes: ['QuestionAndAnswer'],
              modelIdentifiers: [NOVA_PRO_ID],
              inferenceConfigSummary: { modelConfigSummary: { bedrockModelIdentifiers: [] } },
              applicationType: 'ModelEvaluation',
            },
          ],
          nextToken: 'page-2',
        })
        .resolvesOnce({ jobSummaries: [] });

      // Act
      const response = await callRoute(routes, '/evaluation-jobs');

      // Assert
      expect(response).toEqual({
        status: 200,
        body: {
          evaluationJobs: [
            {
              arn: JOB_ARN,
              id: JOB_ID,
              name: 'lc-eval',
              status: 'Completed',
              jobType: 'Automated',
              applicationType: 'ModelEvaluation',
              taskTypes: ['QuestionAndAnswer'],
              modelIdentifiers: [NOVA_PRO_ID],
              evaluatorModelIdentifiers: [],
              createdAt: CREATED_AT.toISOString(),
            },
          ],
        },
      });
      const calls = bedrockMock.commandCalls(ListEvaluationJobsCommand);
      expect(calls.map((call) => call.args[0].input)).toEqual([
        {
          applicationTypeEquals: 'ModelEvaluation',
          sortBy: 'CreationTime',
          sortOrder: 'Descending',
          maxResults: 100,
          nextToken: undefined,
        },
        expect.objectContaining({ nextToken: 'page-2' }),
      ]);
    });

    it('should create an automatic evaluation with a built-in dataset and answer 201', async () => {
      // Arrange
      bedrockMock.on(CreateEvaluationJobCommand).resolves({ jobArn: JOB_ARN });
      bedrockMock.on(GetEvaluationJobCommand).resolves({
        jobArn: JOB_ARN,
        jobName: 'lc-bedrock-build-eval',
        status: 'InProgress',
        roleArn: ROLE_ARN,
        jobType: 'Automated',
        creationTime: CREATED_AT,
        evaluationConfig: {
          automated: {
            datasetMetricConfigs: [
              {
                taskType: 'QuestionAndAnswer',
                dataset: { name: 'Builtin.BoolQ' },
                metricNames: ['Builtin.Accuracy'],
              },
            ],
          },
        },
        inferenceConfig: { models: [{ bedrockModel: { modelIdentifier: NOVA_PRO_ID } }] },
        outputDataConfig: { s3Uri: 's3://lc-bucket/out/' },
      });

      // Act
      const response = await callRoute(routes, '/evaluation-jobs', 'POST', validJob);

      // Assert
      expect(response.status).toBe(201);
      expect(response.body).toEqual({
        evaluationJob: {
          arn: JOB_ARN,
          id: JOB_ID,
          name: 'lc-bedrock-build-eval',
          description: null,
          status: 'InProgress',
          jobType: 'Automated',
          applicationType: null,
          roleArn: ROLE_ARN,
          createdAt: CREATED_AT.toISOString(),
          lastModifiedAt: null,
          failureMessages: [],
          models: [{ modelIdentifier: NOVA_PRO_ID, inferenceParams: null }],
          datasetMetricConfigs: [
            {
              taskType: 'QuestionAndAnswer',
              datasetName: 'Builtin.BoolQ',
              datasetS3Uri: null,
              metricNames: ['Builtin.Accuracy'],
            },
          ],
          evaluatorModelIdentifiers: [],
          outputS3Uri: 's3://lc-bucket/out/',
        },
      });
      expect(bedrockMock.commandCalls(CreateEvaluationJobCommand)[0]?.args[0].input).toEqual({
        jobName: 'lc-bedrock-build-eval',
        jobDescription: undefined,
        roleArn: ROLE_ARN,
        applicationType: 'ModelEvaluation',
        evaluationConfig: {
          automated: {
            datasetMetricConfigs: [
              {
                taskType: 'QuestionAndAnswer',
                dataset: { name: 'Builtin.BoolQ', datasetLocation: undefined },
                metricNames: ['Builtin.Accuracy', 'Builtin.Robustness'],
              },
            ],
          },
        },
        inferenceConfig: { models: [{ bedrockModel: { modelIdentifier: NOVA_PRO_ID } }] },
        outputDataConfig: { s3Uri: 's3://lc-bucket/out/' },
      });
      expect(bedrockMock.commandCalls(GetEvaluationJobCommand)[0]?.args[0].input).toEqual({
        jobIdentifier: JOB_ARN,
      });
    });

    it('should send the S3 location of a prompt dataset of your own', async () => {
      // Arrange
      bedrockMock.on(CreateEvaluationJobCommand).resolves({ jobArn: JOB_ARN });
      bedrockMock.on(GetEvaluationJobCommand).resolves({ jobArn: JOB_ARN });

      // Act
      await callRoute(routes, '/evaluation-jobs', 'POST', {
        ...validJob,
        datasetName: 'my-prompts',
        datasetS3Uri: 's3://lc-bucket/prompts.jsonl',
      });

      // Assert
      const input = bedrockMock.commandCalls(CreateEvaluationJobCommand)[0]?.args[0].input;
      expect(input?.evaluationConfig?.automated?.datasetMetricConfigs?.[0]?.dataset).toEqual({
        name: 'my-prompts',
        datasetLocation: { s3Uri: 's3://lc-bucket/prompts.jsonl' },
      });
    });

    it.each<[Record<string, unknown>, string]>([
      [{ jobName: 'LC_Eval' }, 'uppercase letters and an underscore'],
      [{ jobName: 'lc-eval-' }, 'a trailing hyphen'],
      [{ jobName: 'a'.repeat(64) }, 'a 64-character name'],
      [{ taskType: 'Custom' }, 'the Custom task type'],
      [{ metricNames: [] }, 'no metric'],
      [{ datasetS3Uri: 'https://lc-bucket/prompts.jsonl' }, 'a dataset that is not an S3 URI'],
      [{ roleArn: 'lc-role' }, 'a role name instead of an ARN'],
    ])('should refuse %j (%s)', async (changes) => {
      // Act
      const response = await callRoute(routes, '/evaluation-jobs', 'POST', {
        ...validJob,
        ...changes,
      });

      // Assert
      expect(response.status).toBe(400);
      expect(bedrockMock.commandCalls(CreateEvaluationJobCommand)).toHaveLength(0);
    });

    it('should read the failure messages of a failed job by its URL-encoded ARN', async () => {
      // Arrange
      bedrockMock.on(GetEvaluationJobCommand).resolves({
        jobArn: JOB_ARN,
        jobName: 'lc-eval',
        status: 'Failed',
        failureMessages: ['The provided model identifier is invalid.'],
      });

      // Act
      const response = await callRoute(routes, `/evaluation-jobs/${encodeURIComponent(JOB_ARN)}`);

      // Assert
      expect(response.body).toMatchObject({
        evaluationJob: {
          status: 'Failed',
          failureMessages: ['The provided model identifier is invalid.'],
        },
      });
    });

    it('should stop a job and pass on the 400 for one that already finished', async () => {
      // Arrange
      bedrockMock
        .on(StopEvaluationJobCommand)
        .resolvesOnce({})
        .rejectsOnce(
          new ValidationException({
            message: `Evaluation job: ${JOB_ARN} is already in a stopped state.`,
            $metadata: { httpStatusCode: 400 },
          }),
        );
      const path = `/evaluation-jobs/${encodeURIComponent(JOB_ARN)}/stop`;

      // Act
      const first = await callRoute(routes, path, 'POST');
      const second = await callRoute(routes, path, 'POST');

      // Assert
      expect(first).toEqual({ status: 204, body: null });
      expect(second.status).toBe(400);
      expect(bedrockMock.commandCalls(StopEvaluationJobCommand)[0]?.args[0].input).toEqual({
        jobIdentifier: JOB_ARN,
      });
    });

    it('should delete finished jobs and report each one the emulator refused', async () => {
      // Arrange
      const runningArn = `arn:aws:bedrock:us-east-1:${ACCOUNT}:evaluation-job/00000running`;
      bedrockMock.on(BatchDeleteEvaluationJobCommand).resolves({
        evaluationJobs: [{ jobIdentifier: JOB_ID, jobStatus: 'Deleting' }],
        errors: [{ jobIdentifier: runningArn, code: '400', message: 'The job is in progress.' }],
      });

      // Act
      const response = await callRoute(routes, '/evaluation-jobs/batch-delete', 'POST', {
        jobArns: [JOB_ARN, runningArn],
      });

      // Assert
      expect(response).toEqual({
        status: 200,
        body: {
          deleted: [{ arn: JOB_ARN, status: 'Deleting' }],
          errors: [{ arn: runningArn, code: '400', message: 'The job is in progress.' }],
        },
      });
      expect(bedrockMock.commandCalls(BatchDeleteEvaluationJobCommand)[0]?.args[0].input).toEqual({
        jobIdentifiers: [JOB_ARN, runningArn],
      });
    });

    it('should refuse a delete without jobs', async () => {
      // Act
      const response = await callRoute(routes, '/evaluation-jobs/batch-delete', 'POST', {
        jobArns: [],
      });

      // Assert
      expect(response.status).toBe(400);
    });
  });
});
