import {
  type AutomatedReasoningPolicyAnnotation,
  BedrockClient,
  GetAutomatedReasoningPolicyAnnotationsCommand,
  ListAutomatedReasoningPoliciesCommand,
  UpdateAutomatedReasoningPolicyAnnotationsCommand,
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
const ANNOTATIONS_PATH = `/automated-reasoning-policies/${POLICY_ID}/build-workflows/${WORKFLOW_ID}/annotations`;
const HASH = 'a1'.repeat(64);
const STORED: AutomatedReasoningPolicyAnnotation[] = [
  { deleteVariable: { name: 'monthsOfService' } },
  { addRuleFromNaturalLanguage: { naturalLanguage: 'Contractors get no leave.' } },
];

function savedSets() {
  return bedrockMock
    .commandCalls(UpdateAutomatedReasoningPolicyAnnotationsCommand)
    .map((call) => call.args[0].input);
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
        createdAt: new Date(0),
        updatedAt: new Date(0),
      },
    ],
  });
  bedrockMock.on(GetAutomatedReasoningPolicyAnnotationsCommand).resolves({
    policyArn: POLICY_ARN,
    name: 'lc-policy',
    buildWorkflowId: WORKFLOW_ID,
    annotations: STORED,
    annotationSetHash: HASH,
    updatedAt: new Date(0),
  });
  bedrockMock.on(UpdateAutomatedReasoningPolicyAnnotationsCommand).resolves({});
});

describe('Automated Reasoning annotations', () => {
  it('should answer every kind of annotation with the hash of the set', async () => {
    // Act
    const response = await callRoute(routes, ANNOTATIONS_PATH);

    // Assert
    expect(response.body).toEqual({
      annotationSet: {
        hash: HASH,
        annotations: [
          { type: 'deleteVariable', details: { name: 'monthsOfService' } },
          {
            type: 'addRuleFromNaturalLanguage',
            details: { naturalLanguage: 'Contractors get no leave.' },
          },
        ],
      },
    });
  });

  it('should add an annotation to the stored ones', async () => {
    // Act
    const response = await callRoute(routes, ANNOTATIONS_PATH, 'POST', {
      type: 'updateFromRulesFeedback',
      feedback: 'Twelve months, not three.',
      ruleIds: ['A00000000001'],
    });

    // Assert
    expect(response.status).toBe(204);
    expect(savedSets()).toEqual([
      {
        policyArn: POLICY_ARN,
        buildWorkflowId: WORKFLOW_ID,
        annotations: [
          ...STORED,
          {
            updateFromRulesFeedback: {
              feedback: 'Twelve months, not three.',
              ruleIds: ['A00000000001'],
            },
          },
        ],
        lastUpdatedAnnotationSetHash: HASH,
      },
    ]);
  });

  it('should delete the annotation at a position of the set that the page shows', async () => {
    // Act
    const response = await callRoute(routes, `${ANNOTATIONS_PATH}/0?hash=${HASH}`, 'DELETE');

    // Assert
    expect(response.status).toBe(204);
    expect(savedSets().map((set) => set.annotations)).toEqual([[STORED[1]]]);
  });

  it('should delete nothing once the set has changed', async () => {
    // Act
    const response = await callRoute(routes, `${ANNOTATIONS_PATH}/0?hash=older`, 'DELETE');

    // Assert
    expect(response).toMatchObject({
      status: 409,
      body: { error: { code: 'ChangedSinceOpened' } },
    });
    expect(savedSets()).toHaveLength(0);
  });

  it.each([
    ['an empty text', { type: 'addRuleFromNaturalLanguage', naturalLanguage: '' }],
    [
      'a text over 1,024 characters',
      { type: 'updateFromRulesFeedback', feedback: 'x'.repeat(1025), ruleIds: [] },
    ],
    ['another kind', { type: 'deleteVariable', name: 'monthsOfService' }],
  ])('should refuse %s', async (_case, body) => {
    // Act
    const response = await callRoute(routes, ANNOTATIONS_PATH, 'POST', body);

    // Assert
    expect(response.status).toBe(400);
  });
});
