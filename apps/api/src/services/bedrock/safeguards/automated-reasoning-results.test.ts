import {
  type AutomatedReasoningPolicyBuildResultAssets,
  type AutomatedReasoningPolicyBuildResultAssetType,
  BedrockClient,
  ConflictException,
  DeleteAutomatedReasoningPolicyBuildWorkflowCommand,
  GetAutomatedReasoningPolicyBuildWorkflowResultAssetsCommand,
  ListAutomatedReasoningPoliciesCommand,
  ResourceNotFoundException,
} from '@aws-sdk/client-bedrock';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import { callRoute, createTestBedrockContext, withApiErrors } from '../bedrock-test-context.js';
import { createSafeguardsRoutes } from './routes.js';

const bedrockMock = mockClient(BedrockClient);
const routes = withApiErrors(createSafeguardsRoutes(createTestBedrockContext()));

const POLICY_ID = 'pol123abc456';
const POLICY_ARN = `arn:aws:bedrock:us-east-1:000000000000:automated-reasoning-policy/${POLICY_ID}`;
const WORKFLOW_ID = '7f6b0f0e-0820-4100-ab6d-7de63f517149';
const ASSET_ID = '528dc32a-8119-48f5-a823-888f0cf7d9e6';
const UPDATED_AT = '2026-12-20T10:05:00.250Z';
const BUILD_PATH = `/automated-reasoning-policies/${POLICY_ID}/build-workflows/${WORKFLOW_ID}`;

function mockAsset(
  assetType: AutomatedReasoningPolicyBuildResultAssetType,
  buildWorkflowAssets: AutomatedReasoningPolicyBuildResultAssets,
): void {
  bedrockMock
    .on(GetAutomatedReasoningPolicyBuildWorkflowResultAssetsCommand, { assetType })
    .resolves({ policyArn: POLICY_ARN, buildWorkflowId: WORKFLOW_ID, buildWorkflowAssets });
}

beforeEach(() => {
  bedrockMock.reset();
  bedrockMock.on(ListAutomatedReasoningPoliciesCommand).resolves({
    automatedReasoningPolicySummaries: [
      {
        policyArn: POLICY_ARN,
        policyId: POLICY_ID,
        name: 'lc-policy',
        version: 'DRAFT',
        createdAt: new Date(UPDATED_AT),
        updatedAt: new Date(UPDATED_AT),
      },
    ],
  });
});

describe('Automated Reasoning build results', () => {
  it('should read the assets that the manifest names', async () => {
    // Arrange
    mockAsset('ASSET_MANIFEST', {
      assetManifest: {
        entries: [
          { assetType: 'QUALITY_REPORT' },
          { assetType: 'POLICY_DEFINITION' },
          { assetType: 'POLICY_SCENARIOS' },
          { assetType: 'SOURCE_DOCUMENT', assetName: 'leave.txt', assetId: ASSET_ID },
        ],
      },
    });
    mockAsset('POLICY_DEFINITION', {
      policyDefinition: {
        version: '1',
        types: [],
        variables: [{ name: 'a', type: 'BOOL', description: 'A' }],
        rules: [{ id: 'A00000000001', expression: '(= a true)' }],
      },
    });
    const qualityReport = {
      typeCount: 1,
      variableCount: 2,
      ruleCount: 3,
      unusedTypes: ['Kind'],
      unusedTypeValues: [{ typeName: 'Kind', valueName: 'FULL' }],
      unusedVariables: ['b'],
      conflictingRules: ['A00000000001'],
      disjointRuleSets: [{ variables: ['a'], rules: ['A00000000001'] }],
    };
    mockAsset('QUALITY_REPORT', { qualityReport });
    const scenario = {
      expression: '(= a true)',
      alternateExpression: 'a is true',
      expectedResult: 'VALID' as const,
      ruleIds: ['A00000000001'],
    };
    mockAsset('POLICY_SCENARIOS', { policyScenarios: { policyScenarios: [scenario] } });

    // Act
    const response = await callRoute(routes, `${BUILD_PATH}/results`);

    // Assert
    expect(response).toEqual({
      status: 200,
      body: {
        results: {
          definition: {
            version: '1',
            types: [],
            variables: [{ name: 'a', type: 'BOOL', description: 'A' }],
            rules: [{ id: 'A00000000001', expression: '(= a true)', alternateExpression: null }],
          },
          qualityReport,
          scenarios: [scenario],
          sourceDocuments: [{ assetId: ASSET_ID, name: 'leave.txt' }],
        },
      },
    });
  });

  it('should answer null for what the build did not make, without asking for it', async () => {
    // Arrange
    mockAsset('ASSET_MANIFEST', { assetManifest: { entries: [] } });

    // Act
    const response = await callRoute(routes, `${BUILD_PATH}/results`);

    // Assert
    expect(response.body).toEqual({
      results: { definition: null, qualityReport: null, scenarios: null, sourceDocuments: [] },
    });
    expect(
      bedrockMock.commandCalls(GetAutomatedReasoningPolicyBuildWorkflowResultAssetsCommand),
    ).toHaveLength(1);
  });

  it('should answer 404 while the build has no results', async () => {
    // Arrange
    bedrockMock.on(GetAutomatedReasoningPolicyBuildWorkflowResultAssetsCommand).rejects(
      new ResourceNotFoundException({
        message: 'No assets found',
        $metadata: { httpStatusCode: 404 },
      }),
    );

    // Act
    const response = await callRoute(routes, `${BUILD_PATH}/results`);

    // Assert
    expect(response.status).toBe(404);
  });

  it('should answer the bytes of a source document', async () => {
    // Arrange
    mockAsset('SOURCE_DOCUMENT', {
      document: {
        document: new Uint8Array([0, 255, 16]),
        documentContentType: 'pdf',
        documentName: 'leave.pdf',
        documentHash: 'hash',
      },
    });

    // Act
    const response = await callRoute(routes, `${BUILD_PATH}/source-documents/${ASSET_ID}`);

    // Assert
    expect(response.body).toEqual({
      document: { name: 'leave.pdf', contentType: 'pdf', contentBase64: 'AP8Q' },
    });
    const [read] = bedrockMock.commandCalls(
      GetAutomatedReasoningPolicyBuildWorkflowResultAssetsCommand,
    );
    expect(read?.args[0].input).toEqual({
      policyArn: POLICY_ARN,
      buildWorkflowId: WORKFLOW_ID,
      assetType: 'SOURCE_DOCUMENT',
      assetId: ASSET_ID,
    });
  });

  it('should delete a build in the state that the page shows', async () => {
    // Arrange
    bedrockMock.on(DeleteAutomatedReasoningPolicyBuildWorkflowCommand).resolves({});

    // Act
    const response = await callRoute(routes, `${BUILD_PATH}?updatedAt=${UPDATED_AT}`, 'DELETE');

    // Assert
    expect(response.status).toBe(204);
    const [deletion] = bedrockMock.commandCalls(DeleteAutomatedReasoningPolicyBuildWorkflowCommand);
    expect(deletion?.args[0].input).toEqual({
      policyArn: POLICY_ARN,
      buildWorkflowId: WORKFLOW_ID,
      lastUpdatedAt: new Date(UPDATED_AT),
    });
  });

  it('should answer 409 for a build that changed meanwhile, and 400 without its date', async () => {
    // Arrange
    bedrockMock.on(DeleteAutomatedReasoningPolicyBuildWorkflowCommand).rejects(
      new ConflictException({
        message: 'Conflict with updating workflow status',
        $metadata: { httpStatusCode: 400 },
      }),
    );

    // Act
    const changed = await callRoute(routes, `${BUILD_PATH}?updatedAt=${UPDATED_AT}`, 'DELETE');
    const undated = await callRoute(routes, BUILD_PATH, 'DELETE');

    // Assert
    expect([changed.status, undated.status]).toEqual([409, 400]);
    expect(changed.body).toMatchObject({
      error: {
        code: 'ChangedSinceOpened',
        message: expect.stringContaining('Nothing was deleted.') as string,
      },
    });
  });
});
