import { describe, expect, it } from 'vitest';
import { toPolicyDefinitionDto } from './automated-reasoning-service.js';
import {
  toGuardrailContent,
  toGuardrailFindings,
  toGuardrailPolicyConfig,
} from './guardrails-service.js';
import { diffTags } from './safeguards-format.js';

const MESSAGING = {
  name: 'lc-guardrail',
  blockedInputMessaging: 'Blocked.',
  blockedOutputsMessaging: 'Blocked.',
};

describe('safeguards service mappers', () => {
  describe('toGuardrailPolicyConfig', () => {
    it('should configure no policy for a guardrail with only its messages', () => {
      expect(toGuardrailPolicyConfig(MESSAGING)).toEqual({
        contentPolicyConfig: undefined,
        topicPolicyConfig: undefined,
        wordPolicyConfig: undefined,
        sensitiveInformationPolicyConfig: undefined,
        contextualGroundingPolicyConfig: undefined,
        automatedReasoningPolicyConfig: undefined,
      });
    });

    it('should configure the profanity list without custom words', () => {
      expect(
        toGuardrailPolicyConfig({ ...MESSAGING, profanityFilter: true }).wordPolicyConfig,
      ).toEqual({
        wordsConfig: undefined,
        managedWordListsConfig: [{ type: 'PROFANITY' }],
      });
    });

    it('should configure regexes without PII types', () => {
      expect(
        toGuardrailPolicyConfig({
          ...MESSAGING,
          regexes: [
            { name: 'order', pattern: 'ORD-[0-9]+', action: 'ANONYMIZE', description: 'Orders' },
          ],
        }).sensitiveInformationPolicyConfig,
      ).toEqual({
        piiEntitiesConfig: undefined,
        regexesConfig: [
          { name: 'order', pattern: 'ORD-[0-9]+', action: 'ANONYMIZE', description: 'Orders' },
        ],
      });
    });

    it('should keep a grounding threshold of 0', () => {
      expect(
        toGuardrailPolicyConfig({ ...MESSAGING, contextualGrounding: { groundingThreshold: 0 } })
          .contextualGroundingPolicyConfig,
      ).toEqual({ filtersConfig: [{ type: 'GROUNDING', threshold: 0 }] });
    });

    it('should leave out an Automated Reasoning check without policies', () => {
      expect(
        toGuardrailPolicyConfig({ ...MESSAGING, automatedReasoning: { policyArns: [] } })
          .automatedReasoningPolicyConfig,
      ).toBeUndefined();
    });
  });

  describe('toGuardrailContent', () => {
    it('should send plain text as one unqualified block', () => {
      expect(toGuardrailContent({ source: 'INPUT', version: 'DRAFT', text: 'Hello' })).toEqual([
        { text: { text: 'Hello' } },
      ]);
    });

    it('should qualify the guarded text once a query is given', () => {
      expect(
        toGuardrailContent({
          source: 'OUTPUT',
          version: 'DRAFT',
          text: 'Answer',
          query: 'Question',
        }),
      ).toEqual([
        { text: { text: 'Question', qualifiers: ['query'] } },
        { text: { text: 'Answer', qualifiers: ['guard_content'] } },
      ]);
    });
  });

  describe('toGuardrailFindings', () => {
    it('should flatten every policy of an assessment in step order', () => {
      // Arrange
      const assessment = {
        sensitiveInformationPolicy: {
          piiEntities: [
            {
              match: 'jane@example.com',
              type: 'EMAIL' as const,
              action: 'ANONYMIZED' as const,
              detected: true,
            },
          ],
          regexes: [
            {
              name: 'order',
              match: 'ORD-1',
              regex: 'ORD-[0-9]',
              action: 'ANONYMIZED' as const,
              detected: true,
            },
          ],
        },
        wordPolicy: {
          customWords: [{ match: 'zanzibar', action: 'BLOCKED' as const, detected: true }],
          managedWordLists: [
            {
              match: 'darn',
              type: 'PROFANITY' as const,
              action: 'BLOCKED' as const,
              detected: true,
            },
          ],
        },
        topicPolicy: {
          topics: [
            {
              name: 'Investment advice',
              type: 'DENY' as const,
              action: 'BLOCKED' as const,
              detected: true,
            },
          ],
        },
        contentPolicy: {
          filters: [
            {
              type: 'VIOLENCE' as const,
              confidence: 'HIGH' as const,
              filterStrength: 'MEDIUM' as const,
              action: 'BLOCKED' as const,
              detected: true,
            },
          ],
        },
      };

      // Act
      const findings = toGuardrailFindings(assessment);

      // Assert
      expect(
        findings.map(({ policy, type, name, match }) => ({ policy, type, name, match })),
      ).toEqual([
        { policy: 'CONTENT', type: 'VIOLENCE', name: null, match: null },
        { policy: 'TOPIC', type: 'DENY', name: 'Investment advice', match: null },
        { policy: 'WORD', type: 'CUSTOM_WORD', name: null, match: 'zanzibar' },
        { policy: 'WORD', type: 'PROFANITY', name: null, match: 'darn' },
        { policy: 'SENSITIVE_INFORMATION', type: 'EMAIL', name: null, match: 'jane@example.com' },
        { policy: 'SENSITIVE_INFORMATION', type: 'REGEX', name: 'order', match: 'ORD-1' },
      ]);
      expect(findings[0]).toMatchObject({ confidence: 'HIGH', filterStrength: 'MEDIUM' });
    });

    it('should name an Automated Reasoning finding by its kind', () => {
      expect(
        toGuardrailFindings({ automatedReasoningPolicy: { findings: [{ tooComplex: {} }] } }),
      ).toEqual([expect.objectContaining({ policy: 'AUTOMATED_REASONING', type: 'TOOCOMPLEX' })]);
    });
  });

  describe('toPolicyDefinitionDto', () => {
    it('should give empty lists for a policy without a definition', () => {
      expect(toPolicyDefinitionDto(undefined)).toEqual({
        version: null,
        types: [],
        variables: [],
        rules: [],
      });
    });
  });

  describe('diffTags', () => {
    it('should untag removed keys and rewrite only new or changed values', () => {
      expect(
        diffTags({ keep: '1', drop: '2', change: '3' }, { keep: '1', change: '4', add: '5' }),
      ).toEqual({
        removedKeys: ['drop'],
        changedTags: [
          { key: 'change', value: '4' },
          { key: 'add', value: '5' },
        ],
      });
    });
  });
});
