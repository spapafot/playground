import {
  BedrockClient,
  CancelAutomatedReasoningPolicyBuildWorkflowCommand,
  ConflictException,
  CreateAutomatedReasoningPolicyCommand,
  CreateAutomatedReasoningPolicyVersionCommand,
  CreateGuardrailCommand,
  CreateGuardrailVersionCommand,
  DeleteAutomatedReasoningPolicyCommand,
  DeleteGuardrailCommand,
  ExportAutomatedReasoningPolicyVersionCommand,
  GetAutomatedReasoningPolicyBuildWorkflowCommand,
  GetAutomatedReasoningPolicyCommand,
  GetGuardrailCommand,
  type GetGuardrailResponse,
  ListAutomatedReasoningPoliciesCommand,
  ListAutomatedReasoningPolicyBuildWorkflowsCommand,
  ListGuardrailsCommand,
  ListTagsForResourceCommand,
  ResourceInUseException,
  ResourceNotFoundException,
  ServiceQuotaExceededException,
  StartAutomatedReasoningPolicyBuildWorkflowCommand,
  TagResourceCommand,
  UntagResourceCommand,
  UpdateAutomatedReasoningPolicyCommand,
  UpdateGuardrailCommand,
} from '@aws-sdk/client-bedrock';
import { ApplyGuardrailCommand, BedrockRuntimeClient } from '@aws-sdk/client-bedrock-runtime';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import { callRoute, createTestBedrockContext, withApiErrors } from '../bedrock-test-context.js';
import { createSafeguardsRoutes } from './routes.js';

const bedrockMock = mockClient(BedrockClient);
const runtimeMock = mockClient(BedrockRuntimeClient);
const routes = withApiErrors(createSafeguardsRoutes(createTestBedrockContext()));

const GUARDRAIL_ID = 'abc123def456';
const GUARDRAIL_ARN = `arn:aws:bedrock:us-east-1:000000000000:guardrail/${GUARDRAIL_ID}`;
const POLICY_ID = 'pol123abc456';
const POLICY_ARN = `arn:aws:bedrock:us-east-1:000000000000:automated-reasoning-policy/${POLICY_ID}`;
const DEFINITION_HASH = 'a1'.repeat(64);
const CREATED_AT = new Date('2026-11-20T10:00:00.000Z');
const UPDATED_AT = new Date('2026-11-20T10:05:00.000Z');
const WORKFLOW_ID = '4836b8ea-0820-4100-ab6d-7de63f517149';

function guardrail(overrides: Record<string, unknown> = {}) {
  return {
    name: 'lc-guardrail',
    guardrailId: GUARDRAIL_ID,
    guardrailArn: GUARDRAIL_ARN,
    version: 'DRAFT',
    status: 'READY' as const,
    createdAt: CREATED_AT,
    updatedAt: UPDATED_AT,
    blockedInputMessaging: 'Blocked prompt.',
    blockedOutputsMessaging: 'Blocked response.',
    statusReasons: [],
    failureRecommendations: [],
    ...overrides,
  };
}

function guardrailSummary(version: string, overrides: Record<string, unknown> = {}) {
  return {
    id: GUARDRAIL_ID,
    arn: GUARDRAIL_ARN,
    status: 'READY' as const,
    name: 'lc-guardrail',
    version,
    createdAt: CREATED_AT,
    updatedAt: UPDATED_AT,
    ...overrides,
  };
}

function policySummary(overrides: Record<string, unknown> = {}) {
  return {
    policyArn: POLICY_ARN,
    name: 'lc-policy',
    version: 'DRAFT',
    policyId: POLICY_ID,
    createdAt: CREATED_AT,
    updatedAt: UPDATED_AT,
    ...overrides,
  };
}

function policy(overrides: Record<string, unknown> = {}) {
  return { ...policySummary(), definitionHash: DEFINITION_HASH, ...overrides };
}

const GUARDRAIL_DTO_BASE = {
  id: GUARDRAIL_ID,
  arn: GUARDRAIL_ARN,
  name: 'lc-guardrail',
  description: null,
  status: 'READY',
  version: 'DRAFT',
  createdAt: '2026-11-20T10:00:00.000Z',
  updatedAt: '2026-11-20T10:05:00.000Z',
  blockedInputMessaging: 'Blocked prompt.',
  blockedOutputsMessaging: 'Blocked response.',
  contentFilters: [],
  deniedTopics: [],
  words: [],
  profanityFilter: false,
  piiEntities: [],
  regexes: [],
  contextualGrounding: null,
  automatedReasoning: null,
  tiers: {
    guardrailProfileId: null,
    contentFilters: 'CLASSIC',
    deniedTopics: 'CLASSIC',
    contextualGrounding: 'CLASSIC',
  },
  kmsKeyArn: null,
  limitedChecks: [],
  statusReasons: [],
  failureRecommendations: [],
};

const POLICY_DTO = {
  id: POLICY_ID,
  arn: POLICY_ARN,
  name: 'lc-policy',
  description: null,
  version: 'DRAFT',
  createdAt: '2026-11-20T10:00:00.000Z',
  updatedAt: '2026-11-20T10:05:00.000Z',
  definitionHash: DEFINITION_HASH,
  kmsKeyArn: null,
};

const KMS_KEY_ARN = 'arn:aws:kms:us-east-1:000000000000:key/00000000-0000-0000-0000-000000000000';

const STANDARD_TIERS = {
  guardrailProfileId: 'us.guardrail.v1:0',
  contentFilters: 'STANDARD',
  deniedTopics: 'STANDARD',
  contextualGrounding: 'STANDARD',
};

const VALID_GUARDRAIL_BODY = {
  name: 'lc-guardrail',
  blockedInputMessaging: 'Blocked prompt.',
  blockedOutputsMessaging: 'Blocked response.',
};

function notFound(message: string) {
  return new ResourceNotFoundException({ message, $metadata: { httpStatusCode: 404 } });
}

function conflict(message: string) {
  return new ConflictException({ message, $metadata: { httpStatusCode: 400 } });
}

function inUse(message: string) {
  return new ResourceInUseException({ message, $metadata: { httpStatusCode: 400 } });
}

beforeEach(() => {
  bedrockMock.reset();
  runtimeMock.reset();
});

describe('Bedrock safeguards routes', () => {
  describe('GET /guardrails', () => {
    it('should list every page of working drafts', async () => {
      // Arrange
      bedrockMock
        .on(ListGuardrailsCommand)
        .resolvesOnce({
          guardrails: [guardrailSummary('DRAFT', { description: 'First' })],
          nextToken: 'page-2',
        })
        .resolvesOnce({ guardrails: [guardrailSummary('DRAFT', { id: 'zzz123zzz456' })] });

      // Act
      const response = await callRoute(routes, '/guardrails');

      // Assert
      expect(response.status).toBe(200);
      expect(response.body).toEqual({
        guardrails: [
          {
            id: GUARDRAIL_ID,
            arn: GUARDRAIL_ARN,
            name: 'lc-guardrail',
            description: 'First',
            status: 'READY',
            version: 'DRAFT',
            createdAt: '2026-11-20T10:00:00.000Z',
            updatedAt: '2026-11-20T10:05:00.000Z',
          },
          expect.objectContaining({ id: 'zzz123zzz456' }),
        ],
      });
      expect(bedrockMock.commandCalls(ListGuardrailsCommand)[1]?.args[0].input).toEqual({
        nextToken: 'page-2',
      });
    });
  });

  describe('POST /guardrails', () => {
    it('should send every configured policy with the tags and answer the new guardrail', async () => {
      // Arrange
      bedrockMock.on(CreateGuardrailCommand).resolves({ guardrailId: GUARDRAIL_ID });
      bedrockMock.on(GetGuardrailCommand).resolves(
        guardrail({
          wordPolicy: { words: [{ text: 'zanzibar' }], managedWordLists: [{ type: 'PROFANITY' }] },
          contextualGroundingPolicy: { filters: [{ type: 'RELEVANCE', threshold: 0.5 }] },
        }),
      );

      // Act
      const response = await callRoute(routes, '/guardrails', 'POST', {
        ...VALID_GUARDRAIL_BODY,
        description: '',
        contentFilters: [{ type: 'HATE', inputStrength: 'HIGH', outputStrength: 'LOW' }],
        deniedTopics: [{ name: 'Investment advice', definition: 'Stocks.', examples: [] }],
        words: ['zanzibar'],
        profanityFilter: true,
        piiEntities: [{ type: 'EMAIL', action: 'ANONYMIZE' }],
        regexes: [{ name: 'order', pattern: 'ORD-[0-9]+', action: 'BLOCK', description: '' }],
        contextualGrounding: { relevanceThreshold: 0.5 },
        automatedReasoning: { policyArns: [`${POLICY_ARN}:1`] },
        tags: { team: 'lc' },
      });

      // Assert
      expect(response.status).toBe(201);
      expect(response.body).toEqual({
        guardrail: {
          ...GUARDRAIL_DTO_BASE,
          words: ['zanzibar'],
          profanityFilter: true,
          contextualGrounding: { groundingThreshold: null, relevanceThreshold: 0.5 },
        },
      });
      expect(bedrockMock.commandCalls(CreateGuardrailCommand)[0]?.args[0].input).toEqual({
        name: 'lc-guardrail',
        description: undefined,
        blockedInputMessaging: 'Blocked prompt.',
        blockedOutputsMessaging: 'Blocked response.',
        contentPolicyConfig: {
          filtersConfig: [{ type: 'HATE', inputStrength: 'HIGH', outputStrength: 'LOW' }],
        },
        topicPolicyConfig: {
          topicsConfig: [
            { name: 'Investment advice', definition: 'Stocks.', examples: undefined, type: 'DENY' },
          ],
        },
        wordPolicyConfig: {
          wordsConfig: [{ text: 'zanzibar' }],
          managedWordListsConfig: [{ type: 'PROFANITY' }],
        },
        sensitiveInformationPolicyConfig: {
          piiEntitiesConfig: [{ type: 'EMAIL', action: 'ANONYMIZE' }],
          regexesConfig: [
            { name: 'order', pattern: 'ORD-[0-9]+', action: 'BLOCK', description: undefined },
          ],
        },
        contextualGroundingPolicyConfig: {
          filtersConfig: [{ type: 'RELEVANCE', threshold: 0.5 }],
        },
        automatedReasoningPolicyConfig: {
          policies: [`${POLICY_ARN}:1`],
          confidenceThreshold: undefined,
        },
        tags: [{ key: 'team', value: 'lc' }],
      });
    });

    it('should send the tiers with the guardrail profile, and the KMS key', async () => {
      // Arrange
      bedrockMock.on(CreateGuardrailCommand).resolves({ guardrailId: GUARDRAIL_ID });
      bedrockMock.on(GetGuardrailCommand).resolves(guardrail());

      // Act
      const response = await callRoute(routes, '/guardrails', 'POST', {
        ...VALID_GUARDRAIL_BODY,
        contentFilters: [{ type: 'HATE', inputStrength: 'HIGH', outputStrength: 'LOW' }],
        deniedTopics: [{ name: 'Investment advice', definition: 'Stocks.', examples: [] }],
        contextualGrounding: { relevanceThreshold: 0.5 },
        tiers: { ...STANDARD_TIERS, deniedTopics: 'CLASSIC' },
        kmsKeyArn: KMS_KEY_ARN,
      });

      // Assert
      expect(response.status).toBe(201);
      expect(bedrockMock.commandCalls(CreateGuardrailCommand)[0]?.args[0].input).toMatchObject({
        contentPolicyConfig: { tierConfig: { tierName: 'STANDARD' } },
        topicPolicyConfig: { tierConfig: { tierName: 'CLASSIC' } },
        contextualGroundingPolicyConfig: { tierConfig: { tierName: 'STANDARD' } },
        crossRegionConfig: { guardrailProfileIdentifier: 'us.guardrail.v1:0' },
        kmsKeyId: KMS_KEY_ARN,
      });
    });

    it.each([
      [
        'the Standard tier without a guardrail profile',
        { ...VALID_GUARDRAIL_BODY, tiers: { ...STANDARD_TIERS, guardrailProfileId: null } },
      ],
      ['an invalid name', { ...VALID_GUARDRAIL_BODY, name: 'bad name' }],
      ['a name over 50 characters', { ...VALID_GUARDRAIL_BODY, name: 'a'.repeat(51) }],
      ['no blocked response message', { ...VALID_GUARDRAIL_BODY, blockedOutputsMessaging: '' }],
      [
        'a prompt attack filter on responses',
        {
          ...VALID_GUARDRAIL_BODY,
          contentFilters: [
            { type: 'PROMPT_ATTACK', inputStrength: 'HIGH', outputStrength: 'HIGH' },
          ],
        },
      ],
      [
        'a grounding threshold of 1',
        { ...VALID_GUARDRAIL_BODY, contextualGrounding: { groundingThreshold: 1 } },
      ],
      [
        'a policy ARN that is not an Automated Reasoning policy',
        { ...VALID_GUARDRAIL_BODY, automatedReasoning: { policyArns: [GUARDRAIL_ARN] } },
      ],
    ])('should refuse %s without calling Bedrock', async (_case, body) => {
      // Act
      const response = await callRoute(routes, '/guardrails', 'POST', body);

      // Assert
      expect(response.status).toBe(400);
      expect(bedrockMock.commandCalls(CreateGuardrailCommand)).toHaveLength(0);
    });

    it('should answer 409 for a duplicate name', async () => {
      // Arrange
      bedrockMock
        .on(CreateGuardrailCommand)
        .rejects(conflict('a guardrail named lc-guardrail already exists in this account'));

      // Act
      const response = await callRoute(routes, '/guardrails', 'POST', VALID_GUARDRAIL_BODY);

      // Assert
      expect(response.status).toBe(409);
      expect(response.body).toMatchObject({ error: { code: 'ConflictException' } });
    });
  });

  describe('GET /guardrails/:id', () => {
    it('should read the version the query names', async () => {
      // Arrange
      bedrockMock.on(GetGuardrailCommand).resolves(guardrail({ version: '2' }));

      // Act
      const response = await callRoute(routes, `/guardrails/${GUARDRAIL_ID}?version=2`);

      // Assert
      expect(response.status).toBe(200);
      expect(response.body).toMatchObject({ guardrail: { version: '2' } });
      expect(bedrockMock.commandCalls(GetGuardrailCommand)[0]?.args[0].input).toEqual({
        guardrailIdentifier: GUARDRAIL_ID,
        guardrailVersion: '2',
      });
    });

    it('should answer 404 for a missing guardrail', async () => {
      // Arrange
      bedrockMock.on(GetGuardrailCommand).rejects(notFound('This guardrail does not exist.'));

      // Act
      const response = await callRoute(routes, '/guardrails/missing00000');

      // Assert
      expect(response.status).toBe(404);
    });
  });

  describe('PATCH /guardrails/:id', () => {
    const PROFILE_ARN =
      'arn:aws:bedrock:us-east-1:000000000000:guardrail-profile/us.guardrail.v1:0';
    /** A draft with every setting that no form shows. */
    const FULL_DRAFT = {
      description: 'Live',
      contentPolicy: {
        filters: [
          {
            type: 'VIOLENCE',
            inputStrength: 'HIGH',
            outputStrength: 'HIGH',
            inputModalities: ['TEXT', 'IMAGE'],
            outputModalities: ['TEXT'],
            inputAction: 'NONE',
            outputAction: 'BLOCK',
            inputEnabled: true,
            outputEnabled: false,
          },
        ],
        tier: { tierName: 'STANDARD' },
      },
      topicPolicy: {
        topics: [
          {
            name: 'Investing',
            definition: 'Advice about money.',
            examples: ['Buy gold?'],
            type: 'DENY',
            inputAction: 'NONE',
            outputAction: 'BLOCK',
            inputEnabled: true,
            outputEnabled: true,
          },
        ],
        tier: { tierName: 'STANDARD' },
      },
      wordPolicy: {
        words: [{ text: 'zanzibar', inputAction: 'NONE', inputEnabled: true }],
        managedWordLists: [{ type: 'PROFANITY', outputAction: 'NONE', outputEnabled: true }],
      },
      sensitiveInformationPolicy: {
        piiEntities: [
          { type: 'EMAIL', action: 'ANONYMIZE', inputAction: 'BLOCK', outputAction: 'ANONYMIZE' },
        ],
        regexes: [
          {
            name: 'order',
            pattern: 'ORD',
            action: 'BLOCK',
            inputAction: 'NONE',
            inputEnabled: true,
          },
        ],
      },
      contextualGroundingPolicy: {
        filters: [
          { type: 'GROUNDING', threshold: 0.7, action: 'NONE', enabled: false },
          { type: 'RELEVANCE', threshold: 0.5, action: 'BLOCK', enabled: true },
        ],
        tier: { tierName: 'STANDARD' },
      },
      crossRegionDetails: {
        guardrailProfileId: 'us.guardrail.v1:0',
        guardrailProfileArn: PROFILE_ARN,
      },
      kmsKeyArn: KMS_KEY_ARN,
    } satisfies Partial<GetGuardrailResponse>;
    const STORED_CONFIG = {
      guardrailIdentifier: GUARDRAIL_ID,
      name: 'lc-guardrail',
      description: 'Live',
      blockedInputMessaging: 'Blocked prompt.',
      blockedOutputsMessaging: 'Blocked response.',
      contentPolicyConfig: {
        filtersConfig: FULL_DRAFT.contentPolicy.filters,
        tierConfig: { tierName: 'STANDARD' },
      },
      topicPolicyConfig: {
        topicsConfig: FULL_DRAFT.topicPolicy.topics,
        tierConfig: { tierName: 'STANDARD' },
      },
      wordPolicyConfig: {
        wordsConfig: FULL_DRAFT.wordPolicy.words,
        managedWordListsConfig: FULL_DRAFT.wordPolicy.managedWordLists,
      },
      sensitiveInformationPolicyConfig: {
        piiEntitiesConfig: FULL_DRAFT.sensitiveInformationPolicy.piiEntities,
        regexesConfig: FULL_DRAFT.sensitiveInformationPolicy.regexes,
      },
      contextualGroundingPolicyConfig: {
        filtersConfig: FULL_DRAFT.contextualGroundingPolicy.filters,
        tierConfig: { tierName: 'STANDARD' },
      },
      automatedReasoningPolicyConfig: undefined,
      crossRegionConfig: { guardrailProfileIdentifier: PROFILE_ARN },
      kmsKeyId: KMS_KEY_ARN,
    };

    async function patchGuardrail(body: Record<string, unknown>) {
      bedrockMock.on(UpdateGuardrailCommand).resolves({ guardrailId: GUARDRAIL_ID });
      bedrockMock.on(GetGuardrailCommand).resolves(guardrail(FULL_DRAFT));
      const response = await callRoute(routes, `/guardrails/${GUARDRAIL_ID}`, 'PATCH', body);
      return {
        response,
        input: bedrockMock.commandCalls(UpdateGuardrailCommand)[0]?.args[0].input,
      };
    }

    it('should send everything else as it is stored, with the settings no form shows', async () => {
      // Act
      const { response, input } = await patchGuardrail({ name: 'renamed' });

      // Assert
      expect(response.status).toBe(200);
      expect(input).toEqual({ ...STORED_CONFIG, name: 'renamed' });
    });

    it('should keep the tier, the modalities and the actions of a filter with a new strength', async () => {
      // Act
      const { input } = await patchGuardrail({
        contentFilters: [{ type: 'VIOLENCE', inputStrength: 'LOW', outputStrength: 'HIGH' }],
        loaded: {
          contentFilters: [{ type: 'VIOLENCE', inputStrength: 'HIGH', outputStrength: 'HIGH' }],
        },
      });

      // Assert
      expect(input).toEqual({
        ...STORED_CONFIG,
        contentPolicyConfig: {
          filtersConfig: [{ ...FULL_DRAFT.contentPolicy.filters[0], inputStrength: 'LOW' }],
          tierConfig: { tierName: 'STANDARD' },
        },
      });
    });

    it('should keep the settings of a renamed topic', async () => {
      // Act
      const { input } = await patchGuardrail({
        deniedTopics: [
          { name: 'Money', storedName: 'Investing', definition: 'About money.', examples: [] },
        ],
      });

      // Assert
      expect(input?.topicPolicyConfig?.topicsConfig).toEqual([
        {
          ...FULL_DRAFT.topicPolicy.topics[0],
          name: 'Money',
          definition: 'About money.',
          examples: undefined,
        },
      ]);
    });

    it('should change the action for responses that followed the old one and keep the other', async () => {
      // Act
      const { input } = await patchGuardrail({ piiEntities: [{ type: 'EMAIL', action: 'NONE' }] });

      // Assert
      expect(input?.sensitiveInformationPolicyConfig?.piiEntitiesConfig).toEqual([
        { type: 'EMAIL', action: 'NONE', inputAction: 'BLOCK', outputAction: 'NONE' },
      ]);
    });

    it('should remove what the input empties', async () => {
      // Act
      const { input } = await patchGuardrail({
        description: '',
        contentFilters: [],
        deniedTopics: [],
        words: [],
        profanityFilter: false,
        piiEntities: [],
        regexes: [],
        contextualGrounding: null,
      });

      // Assert
      expect(input).toEqual({
        ...STORED_CONFIG,
        description: undefined,
        contentPolicyConfig: undefined,
        topicPolicyConfig: undefined,
        wordPolicyConfig: undefined,
        sensitiveInformationPolicyConfig: undefined,
        contextualGroundingPolicyConfig: undefined,
      });
    });

    it('should keep the tier of the grounding check with a new threshold', async () => {
      // Act
      const { input } = await patchGuardrail({
        contextualGrounding: { groundingThreshold: 0.9, relevanceThreshold: 0.5 },
      });

      // Assert
      const [grounding, relevance] = FULL_DRAFT.contextualGroundingPolicy.filters;
      expect(input).toEqual({
        ...STORED_CONFIG,
        contextualGroundingPolicyConfig: {
          filtersConfig: [{ ...grounding, threshold: 0.9 }, relevance],
          tierConfig: { tierName: 'STANDARD' },
        },
      });
    });

    it('should change the tiers and remove the guardrail profile and the KMS key', async () => {
      // Act
      const { input } = await patchGuardrail({
        tiers: {
          guardrailProfileId: null,
          contentFilters: 'CLASSIC',
          deniedTopics: 'CLASSIC',
          contextualGrounding: 'CLASSIC',
        },
        kmsKeyArn: null,
        loaded: { tiers: STANDARD_TIERS, kmsKeyArn: KMS_KEY_ARN },
      });

      // Assert
      const tierConfig = { tierName: 'CLASSIC' };
      expect(input).toEqual({
        ...STORED_CONFIG,
        contentPolicyConfig: { ...STORED_CONFIG.contentPolicyConfig, tierConfig },
        topicPolicyConfig: { ...STORED_CONFIG.topicPolicyConfig, tierConfig },
        contextualGroundingPolicyConfig: {
          ...STORED_CONFIG.contextualGroundingPolicyConfig,
          tierConfig,
        },
        crossRegionConfig: undefined,
        kmsKeyId: undefined,
      });
    });

    it.each([
      [
        'the tiers',
        {
          tiers: STANDARD_TIERS,
          loaded: { tiers: { ...STANDARD_TIERS, guardrailProfileId: null } },
        },
      ],
      ['the KMS key', { kmsKeyArn: null, loaded: { kmsKeyArn: null } }],
    ])('should refuse a save when %s changed since the form was opened', async (_case, body) => {
      // Act
      const { response, input } = await patchGuardrail(body);

      // Assert
      expect(response.status).toBe(409);
      expect(response.body).toMatchObject({ error: { code: 'ChangedSinceOpened' } });
      expect(input).toBeUndefined();
    });

    it('should refuse a list that changed since the form was opened', async () => {
      // Act
      const { response, input } = await patchGuardrail({
        words: ['zanzibar', 'new'],
        loaded: { words: ['zanzibar', 'removed elsewhere'] },
      });

      // Assert
      expect(response.status).toBe(409);
      expect(response.body).toMatchObject({ error: { code: 'ChangedSinceOpened' } });
      expect(input).toBeUndefined();
    });
  });

  describe('DELETE /guardrails/:id', () => {
    it('should delete the guardrail with its versions', async () => {
      // Arrange
      bedrockMock.on(DeleteGuardrailCommand).resolves({});

      // Act
      const response = await callRoute(routes, `/guardrails/${GUARDRAIL_ID}`, 'DELETE');

      // Assert
      expect(response.status).toBe(204);
      expect(bedrockMock.commandCalls(DeleteGuardrailCommand)[0]?.args[0].input).toEqual({
        guardrailIdentifier: GUARDRAIL_ID,
      });
    });
  });

  describe('versions', () => {
    it('should list the numbered versions newest first without the draft', async () => {
      // Arrange
      bedrockMock.on(ListGuardrailsCommand).resolves({
        guardrails: [guardrailSummary('DRAFT'), guardrailSummary('2'), guardrailSummary('10')],
      });

      // Act
      const response = await callRoute(routes, `/guardrails/${GUARDRAIL_ID}/versions`);

      // Assert
      expect(response.status).toBe(200);
      expect(
        (response.body?.versions as Array<{ version: string }>).map((item) => item.version),
      ).toEqual(['10', '2']);
      expect(bedrockMock.commandCalls(ListGuardrailsCommand)[0]?.args[0].input).toEqual({
        guardrailIdentifier: GUARDRAIL_ID,
        nextToken: undefined,
      });
    });

    it('should create a version with its description and answer it', async () => {
      // Arrange
      bedrockMock
        .on(CreateGuardrailVersionCommand)
        .resolves({ guardrailId: GUARDRAIL_ID, version: '1' });
      bedrockMock
        .on(GetGuardrailCommand)
        .resolves(guardrail({ version: '1', description: 'First version' }));

      // Act
      const response = await callRoute(routes, `/guardrails/${GUARDRAIL_ID}/versions`, 'POST', {
        description: 'First version',
      });

      // Assert
      expect(response.status).toBe(201);
      expect(response.body).toEqual({
        version: {
          id: GUARDRAIL_ID,
          arn: GUARDRAIL_ARN,
          name: 'lc-guardrail',
          description: 'First version',
          status: 'READY',
          version: '1',
          createdAt: '2026-11-20T10:00:00.000Z',
          updatedAt: '2026-11-20T10:05:00.000Z',
        },
      });
      expect(bedrockMock.commandCalls(GetGuardrailCommand)[0]?.args[0].input).toEqual({
        guardrailIdentifier: GUARDRAIL_ID,
        guardrailVersion: '1',
      });
    });

    it('should delete one numbered version', async () => {
      // Arrange
      bedrockMock.on(DeleteGuardrailCommand).resolves({});

      // Act
      const response = await callRoute(routes, `/guardrails/${GUARDRAIL_ID}/versions/2`, 'DELETE');

      // Assert
      expect(response.status).toBe(204);
      expect(bedrockMock.commandCalls(DeleteGuardrailCommand)[0]?.args[0].input).toEqual({
        guardrailIdentifier: GUARDRAIL_ID,
        guardrailVersion: '2',
      });
    });

    it('should refuse to delete the draft as a version', async () => {
      // Act
      const response = await callRoute(
        routes,
        `/guardrails/${GUARDRAIL_ID}/versions/DRAFT`,
        'DELETE',
      );

      // Assert
      expect(response.status).toBe(400);
      expect(bedrockMock.commandCalls(DeleteGuardrailCommand)).toHaveLength(0);
    });
  });

  describe('tags', () => {
    it('should read the tags by the guardrail ARN', async () => {
      // Arrange
      bedrockMock.on(GetGuardrailCommand).resolves(guardrail());
      bedrockMock.on(ListTagsForResourceCommand).resolves({ tags: [{ key: 'team', value: 'lc' }] });

      // Act
      const response = await callRoute(routes, `/guardrails/${GUARDRAIL_ID}/tags`);

      // Assert
      expect(response.body).toEqual({ tags: { team: 'lc' } });
      expect(bedrockMock.commandCalls(ListTagsForResourceCommand)[0]?.args[0].input).toEqual({
        resourceARN: GUARDRAIL_ARN,
      });
    });

    it('should untag removed keys and tag new or changed ones', async () => {
      // Arrange
      bedrockMock.on(GetGuardrailCommand).resolves(guardrail());
      bedrockMock.on(ListTagsForResourceCommand).resolves({
        tags: [
          { key: 'keep', value: 'same' },
          { key: 'drop', value: 'x' },
          { key: 'change', value: 'old' },
        ],
      });
      bedrockMock.on(UntagResourceCommand).resolves({});
      bedrockMock.on(TagResourceCommand).resolves({});

      // Act
      const response = await callRoute(routes, `/guardrails/${GUARDRAIL_ID}/tags`, 'PUT', {
        tags: { keep: 'same', change: 'new', add: 'yes' },
      });

      // Assert
      expect(response.status).toBe(204);
      expect(bedrockMock.commandCalls(UntagResourceCommand)[0]?.args[0].input).toEqual({
        resourceARN: GUARDRAIL_ARN,
        tagKeys: ['drop'],
      });
      expect(bedrockMock.commandCalls(TagResourceCommand)[0]?.args[0].input).toEqual({
        resourceARN: GUARDRAIL_ARN,
        tags: [
          { key: 'change', value: 'new' },
          { key: 'add', value: 'yes' },
        ],
      });
    });
  });

  describe('POST /guardrails/:id/apply', () => {
    it('should send the grounding source and query as qualified blocks and map the findings', async () => {
      // Arrange
      runtimeMock.on(ApplyGuardrailCommand).resolves({
        action: 'GUARDRAIL_INTERVENED',
        actionReason: 'Guardrail blocked.',
        outputs: [{ text: 'Blocked response.' }],
        assessments: [
          {
            contextualGroundingPolicy: {
              filters: [
                {
                  type: 'GROUNDING',
                  threshold: 0.7,
                  score: 0.5,
                  action: 'BLOCKED',
                  detected: true,
                },
              ],
            },
          },
        ],
        usage: undefined,
      });

      // Act
      const response = await callRoute(routes, `/guardrails/${GUARDRAIL_ID}/apply`, 'POST', {
        source: 'OUTPUT',
        version: '1',
        text: 'The sky is green.',
        groundingSource: 'The sky is blue.',
        query: 'What colour is the sky?',
      });

      // Assert
      expect(response.status).toBe(200);
      expect(response.body).toEqual({
        result: {
          action: 'GUARDRAIL_INTERVENED',
          actionReason: 'Guardrail blocked.',
          outputs: ['Blocked response.'],
          findings: [
            {
              policy: 'CONTEXTUAL_GROUNDING',
              type: 'GROUNDING',
              name: null,
              match: null,
              action: 'BLOCKED',
              detected: true,
              confidence: null,
              filterStrength: null,
              score: 0.5,
              threshold: 0.7,
            },
          ],
        },
      });
      expect(runtimeMock.commandCalls(ApplyGuardrailCommand)[0]?.args[0].input).toEqual({
        guardrailIdentifier: GUARDRAIL_ID,
        guardrailVersion: '1',
        source: 'OUTPUT',
        content: [
          { text: { text: 'The sky is blue.', qualifiers: ['grounding_source'] } },
          { text: { text: 'What colour is the sky?', qualifiers: ['query'] } },
          { text: { text: 'The sky is green.', qualifiers: ['guard_content'] } },
        ],
      });
    });

    it('should refuse a version that is neither DRAFT nor a number', async () => {
      // Act
      const response = await callRoute(routes, `/guardrails/${GUARDRAIL_ID}/apply`, 'POST', {
        source: 'INPUT',
        version: 'latest',
        text: 'Hello',
      });

      // Assert
      expect(response.status).toBe(400);
      expect(runtimeMock.commandCalls(ApplyGuardrailCommand)).toHaveLength(0);
    });
  });

  describe('GET /automated-reasoning-policies', () => {
    it('should list the policies without their versions', async () => {
      // Arrange
      bedrockMock.on(ListAutomatedReasoningPoliciesCommand).resolves({
        automatedReasoningPolicySummaries: [
          policySummary({ description: 'HR rules' }),
          policySummary({ policyArn: `${POLICY_ARN}:1`, version: '1' }),
        ],
      });

      // Act
      const response = await callRoute(routes, '/automated-reasoning-policies');

      // Assert
      expect(response.body).toEqual({
        policies: [
          {
            id: POLICY_ID,
            arn: POLICY_ARN,
            name: 'lc-policy',
            description: 'HR rules',
            version: 'DRAFT',
            createdAt: '2026-11-20T10:00:00.000Z',
            updatedAt: '2026-11-20T10:05:00.000Z',
          },
        ],
      });
    });
  });

  describe('GET /automated-reasoning-policies/:id', () => {
    it('should look up the ARN of the policy id', async () => {
      // Arrange
      bedrockMock
        .on(ListAutomatedReasoningPoliciesCommand)
        .resolves({ automatedReasoningPolicySummaries: [policySummary()] });
      bedrockMock.on(GetAutomatedReasoningPolicyCommand).resolves(policy());

      // Act
      const response = await callRoute(routes, `/automated-reasoning-policies/${POLICY_ID}`);

      // Assert
      expect(response.status).toBe(200);
      expect(response.body).toEqual({ policy: POLICY_DTO });
      expect(
        bedrockMock.commandCalls(GetAutomatedReasoningPolicyCommand)[0]?.args[0].input,
      ).toEqual({ policyArn: POLICY_ARN });
    });

    it('should answer 404 for an id no policy has', async () => {
      // Arrange
      bedrockMock
        .on(ListAutomatedReasoningPoliciesCommand)
        .resolves({ automatedReasoningPolicySummaries: [policySummary()] });

      // Act
      const response = await callRoute(routes, '/automated-reasoning-policies/missing00000');

      // Assert
      expect(response.status).toBe(404);
      expect(bedrockMock.commandCalls(GetAutomatedReasoningPolicyCommand)).toHaveLength(0);
    });
  });

  describe('POST /automated-reasoning-policies', () => {
    it('should create the policy from an imported definition with its tags', async () => {
      // Arrange
      const definition = {
        version: '1.0',
        rules: [{ id: 'A00000000001', expression: '(= x 1)' }],
      };
      bedrockMock.on(CreateAutomatedReasoningPolicyCommand).resolves({
        policyArn: POLICY_ARN,
        name: 'lc-policy',
        version: 'DRAFT',
        createdAt: CREATED_AT,
        updatedAt: UPDATED_AT,
      });
      bedrockMock.on(GetAutomatedReasoningPolicyCommand).resolves(policy());

      // Act
      const response = await callRoute(routes, '/automated-reasoning-policies', 'POST', {
        name: 'lc-policy',
        description: 'HR rules',
        policyDefinition: definition,
        kmsKeyArn: KMS_KEY_ARN,
        tags: { team: 'lc' },
      });

      // Assert
      expect(response.status).toBe(201);
      expect(response.body).toEqual({ policy: POLICY_DTO });
      expect(
        bedrockMock.commandCalls(CreateAutomatedReasoningPolicyCommand)[0]?.args[0].input,
      ).toEqual({
        name: 'lc-policy',
        description: 'HR rules',
        policyDefinition: definition,
        kmsKeyId: KMS_KEY_ARN,
        tags: [{ key: 'team', value: 'lc' }],
      });
    });

    it('should refuse a definition whose rule id is not 12 characters', async () => {
      // Act
      const response = await callRoute(routes, '/automated-reasoning-policies', 'POST', {
        name: 'lc-policy',
        policyDefinition: { rules: [{ id: 'R1', expression: '(= x 1)' }] },
      });

      // Assert
      expect(response.status).toBe(400);
      expect(bedrockMock.commandCalls(CreateAutomatedReasoningPolicyCommand)).toHaveLength(0);
    });

    it('should name an unknown key of an imported definition and create nothing', async () => {
      // Act
      const response = await callRoute(routes, '/automated-reasoning-policies', 'POST', {
        name: 'lc-policy',
        policyDefinition: {
          types: [{ name: 'Kind', values: [{ value: 'A', descripton: 'First' }] }],
        },
      });

      // Assert
      expect(response).toEqual({
        status: 400,
        body: {
          error: {
            code: 'VALIDATION_ERROR',
            message: 'policyDefinition.types.0.values.0: Unrecognized key: "descripton"',
          },
        },
      });
      expect(bedrockMock.commandCalls(CreateAutomatedReasoningPolicyCommand)).toHaveLength(0);
    });
  });

  describe('PATCH /automated-reasoning-policies/:id', () => {
    it('should send the DRAFT definition back with the new name', async () => {
      // Arrange
      const definition = { version: '1', types: [], rules: [], variables: [] };
      bedrockMock
        .on(ListAutomatedReasoningPoliciesCommand)
        .resolves({ automatedReasoningPolicySummaries: [policySummary()] });
      bedrockMock
        .on(ExportAutomatedReasoningPolicyVersionCommand)
        .resolves({ policyDefinition: definition });
      bedrockMock.on(UpdateAutomatedReasoningPolicyCommand).resolves({ policyArn: POLICY_ARN });
      bedrockMock.on(GetAutomatedReasoningPolicyCommand).resolves(policy({ name: 'renamed' }));

      // Act
      const response = await callRoute(
        routes,
        `/automated-reasoning-policies/${POLICY_ID}`,
        'PATCH',
        { name: 'renamed' },
      );

      // Assert
      expect(response.status).toBe(200);
      expect(response.body).toMatchObject({ policy: { name: 'renamed' } });
      expect(
        bedrockMock.commandCalls(UpdateAutomatedReasoningPolicyCommand)[0]?.args[0].input,
      ).toEqual({
        policyArn: POLICY_ARN,
        policyDefinition: definition,
        name: 'renamed',
        description: undefined,
      });
    });
  });

  describe('DELETE /automated-reasoning-policies/:id', () => {
    it.each([
      ['?force=true', true],
      ['', false],
    ])('should delete with force from the query %s', async (query, force) => {
      // Arrange
      bedrockMock
        .on(ListAutomatedReasoningPoliciesCommand)
        .resolves({ automatedReasoningPolicySummaries: [policySummary()] });
      bedrockMock.on(ListGuardrailsCommand).resolves({ guardrails: [] });
      bedrockMock.on(DeleteAutomatedReasoningPolicyCommand).resolves({});

      // Act
      const response = await callRoute(
        routes,
        `/automated-reasoning-policies/${POLICY_ID}${query}`,
        'DELETE',
      );

      // Assert
      expect(response.status).toBe(204);
      expect(
        bedrockMock.commandCalls(DeleteAutomatedReasoningPolicyCommand)[0]?.args[0].input,
      ).toEqual({ policyArn: POLICY_ARN, force });
    });

    it('should name the guardrails that use the policy, and delete nothing', async () => {
      // Arrange
      const uses = (...policies: string[]) => ({
        automatedReasoningPolicy: { policies, confidenceThreshold: 0.8 },
      });
      bedrockMock
        .on(ListAutomatedReasoningPoliciesCommand)
        .resolves({ automatedReasoningPolicySummaries: [policySummary()] });
      bedrockMock
        .on(ListGuardrailsCommand)
        .resolves({
          guardrails: [
            guardrailSummary('DRAFT', { id: 'both' }),
            guardrailSummary('DRAFT', { id: 'version' }),
            guardrailSummary('DRAFT', { id: 'other' }),
            guardrailSummary('DRAFT', { id: 'gone' }),
          ],
        })
        .on(ListGuardrailsCommand, { guardrailIdentifier: 'both' })
        .resolves({ guardrails: [guardrailSummary('DRAFT'), guardrailSummary('1')] })
        .on(ListGuardrailsCommand, { guardrailIdentifier: 'version' })
        .resolves({ guardrails: [guardrailSummary('DRAFT'), guardrailSummary('2')] })
        .on(ListGuardrailsCommand, { guardrailIdentifier: 'other' })
        .resolves({ guardrails: [guardrailSummary('DRAFT')] })
        .on(ListGuardrailsCommand, { guardrailIdentifier: 'gone' })
        .rejects(notFound('This guardrail does not exist.'));
      bedrockMock
        .on(GetGuardrailCommand, { guardrailIdentifier: 'both' })
        .resolves(guardrail({ name: 'lc-both', ...uses(`${POLICY_ARN}:1`) }))
        .on(GetGuardrailCommand, { guardrailIdentifier: 'both', guardrailVersion: '1' })
        .resolves(guardrail({ name: 'lc-both', version: '1', ...uses(POLICY_ARN) }))
        .on(GetGuardrailCommand, { guardrailIdentifier: 'version' })
        .resolves(guardrail({ name: 'lc-version' }))
        .on(GetGuardrailCommand, { guardrailIdentifier: 'version', guardrailVersion: '2' })
        .resolves(guardrail({ name: 'lc-version', version: '2', ...uses(`${POLICY_ARN}:3`) }))
        .on(GetGuardrailCommand, { guardrailIdentifier: 'other' })
        .resolves(guardrail({ name: 'lc-other', ...uses(`${POLICY_ARN.slice(0, -1)}9`) }));

      // Act
      const response = await callRoute(
        routes,
        `/automated-reasoning-policies/${POLICY_ID}?force=true`,
        'DELETE',
      );

      // Assert
      expect(response).toEqual({
        status: 409,
        body: {
          error: {
            code: 'PolicyInUse',
            message:
              'Nothing was deleted, because guardrails use the policy: lc-both (working draft, version 1); lc-version (version 2). Take the policy out of each working draft, and delete each version that uses it.',
          },
        },
      });
      expect(bedrockMock.commandCalls(DeleteAutomatedReasoningPolicyCommand)).toHaveLength(0);
    });
  });

  describe('PUT /automated-reasoning-policies/:id/definition', () => {
    const DEFINITION_PATH = `/automated-reasoning-policies/${POLICY_ID}/definition`;
    const stored = { version: '1', rules: [{ id: 'A00000000001', expression: '(= x 1)' }] };
    const loaded = {
      version: '1',
      types: [],
      variables: [],
      rules: [{ id: 'A00000000001', expression: '(= x 1)', alternateExpression: null }],
    };
    const definition = { version: '1', rules: [{ id: 'A00000000002', expression: '(= x 2)' }] };

    beforeEach(() => {
      bedrockMock
        .on(ListAutomatedReasoningPoliciesCommand)
        .resolves({ automatedReasoningPolicySummaries: [policySummary()] });
      bedrockMock
        .on(ExportAutomatedReasoningPolicyVersionCommand)
        .resolves({ policyDefinition: stored });
      bedrockMock.on(UpdateAutomatedReasoningPolicyCommand).resolves({});
    });

    it('should replace the definition that the page was opened with', async () => {
      // Act
      const response = await callRoute(routes, DEFINITION_PATH, 'PUT', { definition, loaded });

      // Assert
      expect(response.status).toBe(204);
      const [update] = bedrockMock.commandCalls(UpdateAutomatedReasoningPolicyCommand);
      expect(update?.args[0].input).toEqual({
        policyArn: POLICY_ARN,
        policyDefinition: definition,
      });
    });

    it('should name a misspelled key and save nothing', async () => {
      // Arrange
      const [rule] = definition.rules;

      // Act
      const response = await callRoute(routes, DEFINITION_PATH, 'PUT', {
        definition: { rules: [{ ...rule, alternateExpresion: 'x is 2.' }] },
        loaded,
      });

      // Assert
      expect(response).toEqual({
        status: 400,
        body: {
          error: {
            code: 'VALIDATION_ERROR',
            message: 'definition.rules.0: Unrecognized key: "alternateExpresion"',
          },
        },
      });
      expect(bedrockMock.commandCalls(UpdateAutomatedReasoningPolicyCommand)).toHaveLength(0);
    });

    it('should save nothing when the definition was changed elsewhere', async () => {
      // Act
      const response = await callRoute(routes, DEFINITION_PATH, 'PUT', {
        definition,
        loaded: { ...loaded, rules: [] },
      });

      // Assert
      expect(response).toMatchObject({
        status: 409,
        body: { error: { code: 'ChangedSinceOpened' } },
      });
      expect(bedrockMock.commandCalls(UpdateAutomatedReasoningPolicyCommand)).toHaveLength(0);
    });
  });

  describe('GET /automated-reasoning-policies/:id/definition', () => {
    it('should map the exported DRAFT definition', async () => {
      // Arrange
      bedrockMock
        .on(ListAutomatedReasoningPoliciesCommand)
        .resolves({ automatedReasoningPolicySummaries: [policySummary()] });
      bedrockMock.on(ExportAutomatedReasoningPolicyVersionCommand).resolves({
        policyDefinition: {
          version: '1',
          types: [{ name: 'Kind', values: [{ value: 'FULL_TIME', description: 'ft' }] }],
          variables: [{ name: 'kind', type: 'Kind', description: 'The kind' }],
          rules: [
            {
              id: 'A00000000001',
              expression: '(= kind FULL_TIME)',
              alternateExpression: 'Full time',
            },
          ],
        },
      });

      // Act
      const response = await callRoute(
        routes,
        `/automated-reasoning-policies/${POLICY_ID}/definition`,
      );

      // Assert
      expect(response.body).toEqual({
        definition: {
          version: '1',
          types: [
            {
              name: 'Kind',
              description: null,
              values: [{ value: 'FULL_TIME', description: 'ft' }],
            },
          ],
          variables: [{ name: 'kind', type: 'Kind', description: 'The kind' }],
          rules: [
            {
              id: 'A00000000001',
              expression: '(= kind FULL_TIME)',
              alternateExpression: 'Full time',
            },
          ],
        },
      });
      expect(
        bedrockMock.commandCalls(ExportAutomatedReasoningPolicyVersionCommand)[0]?.args[0].input,
      ).toEqual({ policyArn: POLICY_ARN });
    });
  });

  describe('build workflows', () => {
    beforeEach(() => {
      bedrockMock
        .on(ExportAutomatedReasoningPolicyVersionCommand)
        .resolves({ policyDefinition: { rules: [] } });
      bedrockMock
        .on(ListAutomatedReasoningPoliciesCommand)
        .resolves({ automatedReasoningPolicySummaries: [policySummary()] });
    });

    it('should read each build for its document and list the newest first', async () => {
      // Arrange
      const older = 'aaaaaaaa-0820-4100-ab6d-7de63f517149';
      bedrockMock.on(ListAutomatedReasoningPolicyBuildWorkflowsCommand).resolves({
        automatedReasoningPolicyBuildWorkflowSummaries: [
          {
            policyArn: POLICY_ARN,
            buildWorkflowId: older,
            status: 'COMPLETED',
            buildWorkflowType: 'INGEST_CONTENT',
            createdAt: CREATED_AT,
            updatedAt: UPDATED_AT,
          },
          {
            policyArn: POLICY_ARN,
            buildWorkflowId: WORKFLOW_ID,
            status: 'BUILDING',
            buildWorkflowType: 'INGEST_CONTENT',
            createdAt: UPDATED_AT,
            updatedAt: UPDATED_AT,
          },
        ],
      });
      bedrockMock
        .on(GetAutomatedReasoningPolicyBuildWorkflowCommand, { buildWorkflowId: older })
        .resolves({
          policyArn: POLICY_ARN,
          buildWorkflowId: older,
          status: 'COMPLETED',
          buildWorkflowType: 'INGEST_CONTENT',
          documentName: 'old.txt',
          documentContentType: 'txt',
          createdAt: CREATED_AT,
          updatedAt: UPDATED_AT,
        });
      bedrockMock
        .on(GetAutomatedReasoningPolicyBuildWorkflowCommand, { buildWorkflowId: WORKFLOW_ID })
        .resolves({
          policyArn: POLICY_ARN,
          buildWorkflowId: WORKFLOW_ID,
          status: 'BUILDING',
          buildWorkflowType: 'INGEST_CONTENT',
          documentName: 'new.pdf',
          documentContentType: 'pdf',
          createdAt: UPDATED_AT,
          updatedAt: UPDATED_AT,
        });

      // Act
      const response = await callRoute(
        routes,
        `/automated-reasoning-policies/${POLICY_ID}/build-workflows`,
      );

      // Assert
      expect(response.body).toEqual({
        buildWorkflows: [
          {
            id: WORKFLOW_ID,
            type: 'INGEST_CONTENT',
            status: 'BUILDING',
            documentName: 'new.pdf',
            documentContentType: 'pdf',
            documentDescription: null,
            createdAt: '2026-11-20T10:05:00.000Z',
            updatedAt: '2026-11-20T10:05:00.000Z',
          },
          expect.objectContaining({ id: older, documentName: 'old.txt' }),
        ],
      });
    });

    it('should start an ingest build with the decoded document bytes', async () => {
      // Arrange
      bedrockMock
        .on(StartAutomatedReasoningPolicyBuildWorkflowCommand)
        .resolves({ policyArn: POLICY_ARN, buildWorkflowId: WORKFLOW_ID });
      bedrockMock.on(GetAutomatedReasoningPolicyBuildWorkflowCommand).resolves({
        policyArn: POLICY_ARN,
        buildWorkflowId: WORKFLOW_ID,
        status: 'SCHEDULED',
        buildWorkflowType: 'INGEST_CONTENT',
        documentName: 'leave.txt',
        createdAt: CREATED_AT,
        updatedAt: CREATED_AT,
      });

      // Act
      const response = await callRoute(
        routes,
        `/automated-reasoning-policies/${POLICY_ID}/build-workflows`,
        'POST',
        {
          type: 'INGEST_CONTENT',
          document: {
            name: 'leave.txt',
            contentType: 'txt',
            contentBase64: Buffer.from('Part-timers accrue nothing.').toString('base64'),
            description: 'HR rules',
          },
        },
      );

      // Assert
      expect(response.status).toBe(201);
      expect(response.body).toMatchObject({
        buildWorkflow: { id: WORKFLOW_ID, status: 'SCHEDULED' },
      });
      const input = bedrockMock.commandCalls(StartAutomatedReasoningPolicyBuildWorkflowCommand)[0]
        ?.args[0].input;
      expect(input).toMatchObject({ policyArn: POLICY_ARN, buildWorkflowType: 'INGEST_CONTENT' });
      const [document] =
        (input?.sourceContent?.workflowContent as { documents?: Array<Record<string, unknown>> })
          ?.documents ?? [];
      expect(Buffer.from(document?.document as Uint8Array).toString('utf8')).toBe(
        'Part-timers accrue nothing.',
      );
      expect(document).toMatchObject({
        documentContentType: 'txt',
        documentName: 'leave.txt',
        documentDescription: 'HR rules',
      });
    });

    it.each(['IMPORT_POLICY', 'GENERATE_POLICY_SCENARIOS'])(
      'should start a build of the type %s from the working draft',
      async (type) => {
        // Arrange
        const policyDefinition = { rules: [{ id: 'A00000000001', expression: '(= x 1)' }] };
        bedrockMock.on(ExportAutomatedReasoningPolicyVersionCommand).resolves({ policyDefinition });
        bedrockMock
          .on(StartAutomatedReasoningPolicyBuildWorkflowCommand)
          .resolves({ policyArn: POLICY_ARN, buildWorkflowId: WORKFLOW_ID });
        bedrockMock.on(GetAutomatedReasoningPolicyBuildWorkflowCommand).resolves({
          policyArn: POLICY_ARN,
          buildWorkflowId: WORKFLOW_ID,
          status: 'SCHEDULED',
          buildWorkflowType: 'IMPORT_POLICY',
          createdAt: CREATED_AT,
          updatedAt: CREATED_AT,
        });

        // Act
        const response = await callRoute(
          routes,
          `/automated-reasoning-policies/${POLICY_ID}/build-workflows`,
          'POST',
          { type },
        );

        // Assert
        expect(response.status).toBe(201);
        const [start] = bedrockMock.commandCalls(StartAutomatedReasoningPolicyBuildWorkflowCommand);
        expect(start?.args[0].input).toEqual({
          policyArn: POLICY_ARN,
          buildWorkflowType: type,
          sourceContent: { policyDefinition, workflowContent: undefined },
        });
      },
    );

    it('should send the working draft along with a document, so that AWS extends it', async () => {
      // Arrange
      const policyDefinition = { rules: [{ id: 'A00000000001', expression: '(= x 1)' }] };
      bedrockMock.on(ExportAutomatedReasoningPolicyVersionCommand).resolves({ policyDefinition });
      bedrockMock
        .on(StartAutomatedReasoningPolicyBuildWorkflowCommand)
        .resolves({ policyArn: POLICY_ARN, buildWorkflowId: WORKFLOW_ID });
      bedrockMock
        .on(GetAutomatedReasoningPolicyBuildWorkflowCommand)
        .resolves({ buildWorkflowId: WORKFLOW_ID, status: 'SCHEDULED' });

      // Act
      await callRoute(
        routes,
        `/automated-reasoning-policies/${POLICY_ID}/build-workflows`,
        'POST',
        {
          type: 'INGEST_CONTENT',
          document: { name: 'a.txt', contentType: 'txt', contentBase64: 'aGVsbG8=' },
        },
      );

      // Assert
      const [start] = bedrockMock.commandCalls(StartAutomatedReasoningPolicyBuildWorkflowCommand);
      expect(start?.args[0].input.sourceContent?.policyDefinition).toEqual(policyDefinition);
    });

    it('should refuse an ingest build without a document', async () => {
      // Act
      const response = await callRoute(
        routes,
        `/automated-reasoning-policies/${POLICY_ID}/build-workflows`,
        'POST',
        { type: 'INGEST_CONTENT' },
      );

      // Assert
      expect(response.status).toBe(400);
      expect(
        bedrockMock.commandCalls(StartAutomatedReasoningPolicyBuildWorkflowCommand),
      ).toHaveLength(0);
    });

    it('should answer 409 while another build runs', async () => {
      // Arrange
      bedrockMock
        .on(StartAutomatedReasoningPolicyBuildWorkflowCommand)
        .rejects(inUse('build workflow is SCHEDULED, so another build workflow cannot start'));

      // Act
      const response = await callRoute(
        routes,
        `/automated-reasoning-policies/${POLICY_ID}/build-workflows`,
        'POST',
        {
          type: 'INGEST_CONTENT',
          document: { name: 'a.txt', contentType: 'txt', contentBase64: 'aGVsbG8=' },
        },
      );

      // Assert
      expect(response.status).toBe(409);
    });

    it('should say what to do when the policy has as many builds as it can have', async () => {
      // Arrange
      bedrockMock.on(StartAutomatedReasoningPolicyBuildWorkflowCommand).rejects(
        new ServiceQuotaExceededException({
          message: `automated reasoning policy ${POLICY_ARN} already holds the maximum of 2 build workflows; delete one or request a quota increase`,
          $metadata: { httpStatusCode: 400 },
        }),
      );

      // Act
      const response = await callRoute(
        routes,
        `/automated-reasoning-policies/${POLICY_ID}/build-workflows`,
        'POST',
        { type: 'IMPORT_POLICY' },
      );

      // Assert
      expect(response).toEqual({
        status: 409,
        body: {
          error: {
            code: 'TooManyBuilds',
            message:
              'The policy has as many builds as Bedrock allows. Completed, failed and cancelled ones count too. Delete a build of the policy, then try again.',
          },
        },
      });
    });

    it('should refuse a document that Bedrock finds too large', async () => {
      // Arrange
      const contentBase64 = Buffer.alloc(5_000_001, 'a').toString('base64');

      // Act
      const response = await callRoute(
        routes,
        `/automated-reasoning-policies/${POLICY_ID}/build-workflows`,
        'POST',
        { type: 'INGEST_CONTENT', document: { name: 'a.txt', contentType: 'txt', contentBase64 } },
      );

      // Assert
      expect(response.status).toBe(400);
      expect(
        bedrockMock.commandCalls(StartAutomatedReasoningPolicyBuildWorkflowCommand),
      ).toHaveLength(0);
    });

    it('should refuse a document type other than pdf or txt', async () => {
      // Act
      const response = await callRoute(
        routes,
        `/automated-reasoning-policies/${POLICY_ID}/build-workflows`,
        'POST',
        {
          type: 'INGEST_CONTENT',
          document: { name: 'a.docx', contentType: 'docx', contentBase64: 'aGVsbG8=' },
        },
      );

      // Assert
      expect(response.status).toBe(400);
      expect(
        bedrockMock.commandCalls(StartAutomatedReasoningPolicyBuildWorkflowCommand),
      ).toHaveLength(0);
    });

    it('should cancel a build', async () => {
      // Arrange
      bedrockMock.on(CancelAutomatedReasoningPolicyBuildWorkflowCommand).resolves({});

      // Act
      const response = await callRoute(
        routes,
        `/automated-reasoning-policies/${POLICY_ID}/build-workflows/${WORKFLOW_ID}/cancel`,
        'POST',
      );

      // Assert
      expect(response.status).toBe(204);
      expect(
        bedrockMock.commandCalls(CancelAutomatedReasoningPolicyBuildWorkflowCommand)[0]?.args[0]
          .input,
      ).toEqual({ policyArn: POLICY_ARN, buildWorkflowId: WORKFLOW_ID });
    });
  });

  describe('policy versions', () => {
    beforeEach(() => {
      bedrockMock
        .on(ListAutomatedReasoningPoliciesCommand, { policyArn: undefined })
        .resolves({ automatedReasoningPolicySummaries: [policySummary()] });
    });

    it('should list the numbered versions newest first with their hash', async () => {
      // Arrange
      bedrockMock.on(ListAutomatedReasoningPoliciesCommand, { policyArn: POLICY_ARN }).resolves({
        automatedReasoningPolicySummaries: [
          policySummary(),
          policySummary({ policyArn: `${POLICY_ARN}:1`, version: '1' }),
          policySummary({ policyArn: `${POLICY_ARN}:2`, version: '2' }),
        ],
      });
      bedrockMock
        .on(GetAutomatedReasoningPolicyCommand, { policyArn: `${POLICY_ARN}:1` })
        .resolves(policy({ policyArn: `${POLICY_ARN}:1`, version: '1' }));
      bedrockMock
        .on(GetAutomatedReasoningPolicyCommand, { policyArn: `${POLICY_ARN}:2` })
        .resolves(policy({ policyArn: `${POLICY_ARN}:2`, version: '2' }));

      // Act
      const response = await callRoute(
        routes,
        `/automated-reasoning-policies/${POLICY_ID}/versions`,
      );

      // Assert
      expect(response.body).toEqual({
        versions: [
          { ...POLICY_DTO, arn: `${POLICY_ARN}:2`, version: '2' },
          { ...POLICY_DTO, arn: `${POLICY_ARN}:1`, version: '1' },
        ],
      });
    });

    it('should create a version from the definition hash', async () => {
      // Arrange
      bedrockMock.on(CreateAutomatedReasoningPolicyVersionCommand).resolves({
        policyArn: `${POLICY_ARN}:1`,
        version: '1',
        name: 'lc-policy',
        definitionHash: DEFINITION_HASH,
        createdAt: CREATED_AT,
      });
      bedrockMock
        .on(GetAutomatedReasoningPolicyCommand)
        .resolves(policy({ policyArn: `${POLICY_ARN}:1`, version: '1' }));

      // Act
      const response = await callRoute(
        routes,
        `/automated-reasoning-policies/${POLICY_ID}/versions`,
        'POST',
        { definitionHash: DEFINITION_HASH },
      );

      // Assert
      expect(response.status).toBe(201);
      expect(response.body).toMatchObject({ version: { version: '1', arn: `${POLICY_ARN}:1` } });
      expect(
        bedrockMock.commandCalls(CreateAutomatedReasoningPolicyVersionCommand)[0]?.args[0].input,
      ).toEqual({ policyArn: POLICY_ARN, lastUpdatedDefinitionHash: DEFINITION_HASH });
    });

    it('should answer 409 for an outdated definition hash', async () => {
      // Arrange
      bedrockMock
        .on(CreateAutomatedReasoningPolicyVersionCommand)
        .rejects(
          conflict('Provided definition hash does not match the DRAFT policy definition hash.'),
        );

      // Act
      const response = await callRoute(
        routes,
        `/automated-reasoning-policies/${POLICY_ID}/versions`,
        'POST',
        { definitionHash: DEFINITION_HASH },
      );

      // Assert
      expect(response.status).toBe(409);
      expect(response.body).toMatchObject({
        error: {
          code: 'ChangedSinceOpened',
          message: expect.stringContaining('No version was created.') as string,
        },
      });
    });

    it('should refuse a value that is not a definition hash', async () => {
      // Act
      const response = await callRoute(
        routes,
        `/automated-reasoning-policies/${POLICY_ID}/versions`,
        'POST',
        { definitionHash: 'deadbeef' },
      );

      // Assert
      expect(response.status).toBe(400);
    });
  });

  describe('policy tags', () => {
    it('should replace the tags by the policy ARN', async () => {
      // Arrange
      bedrockMock
        .on(ListAutomatedReasoningPoliciesCommand)
        .resolves({ automatedReasoningPolicySummaries: [policySummary()] });
      bedrockMock.on(ListTagsForResourceCommand).resolves({ tags: [{ key: 'old', value: 'x' }] });
      bedrockMock.on(UntagResourceCommand).resolves({});
      bedrockMock.on(TagResourceCommand).resolves({});

      // Act
      const response = await callRoute(
        routes,
        `/automated-reasoning-policies/${POLICY_ID}/tags`,
        'PUT',
        { tags: { team: 'lc' } },
      );

      // Assert
      expect(response.status).toBe(204);
      expect(bedrockMock.commandCalls(UntagResourceCommand)[0]?.args[0].input).toEqual({
        resourceARN: POLICY_ARN,
        tagKeys: ['old'],
      });
      expect(bedrockMock.commandCalls(TagResourceCommand)[0]?.args[0].input).toEqual({
        resourceARN: POLICY_ARN,
        tags: [{ key: 'team', value: 'lc' }],
      });
    });
  });
});
