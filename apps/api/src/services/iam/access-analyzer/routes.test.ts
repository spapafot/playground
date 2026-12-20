import {
  AccessAnalyzerClient,
  ApplyArchiveRuleCommand,
  CreateAnalyzerCommand,
  CreateArchiveRuleCommand,
  DeleteArchiveRuleCommand,
  GetAnalyzerCommand,
  GetArchiveRuleCommand,
  ListAnalyzersCommand,
  ListFindingsCommand,
  TagResourceCommand,
  UntagResourceCommand,
} from '@aws-sdk/client-accessanalyzer';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import { callRoute, createTestIamContext, iamError, withApiErrors } from '../iam-test-context.js';
import { createAccessAnalyzerRoutes } from './routes.js';

const analyzerMock = mockClient(AccessAnalyzerClient);
const ANALYZER_NAME = 'external';
const ANALYZER_ARN = `arn:aws:access-analyzer:us-east-1:000000000000:analyzer/${ANALYZER_NAME}`;
const CREATED = new Date('2026-12-20T07:00:00Z');
const RULES_PATH = `/access-analyzer/analyzers/${ANALYZER_NAME}/archive-rules`;

function routes() {
  return withApiErrors(createAccessAnalyzerRoutes(createTestIamContext()));
}

function mockAnalyzer(tags: Record<string, string> = {}) {
  analyzerMock.on(GetAnalyzerCommand).resolves({
    analyzer: {
      name: ANALYZER_NAME,
      arn: ANALYZER_ARN,
      type: 'ACCOUNT',
      status: 'ACTIVE',
      createdAt: CREATED,
      tags,
    },
  });
}

beforeEach(() => {
  analyzerMock.reset();
});

describe('Access Analyzer routes', () => {
  describe('analyzers', () => {
    it('should list analyzers of every type', async () => {
      // Arrange
      analyzerMock.on(ListAnalyzersCommand).resolves({
        analyzers: [
          {
            name: 'external',
            arn: ANALYZER_ARN,
            type: 'ACCOUNT',
            status: 'ACTIVE',
            createdAt: CREATED,
          },
          {
            name: 'unused',
            arn: 'arn:unused',
            type: 'ACCOUNT_UNUSED_ACCESS',
            status: 'ACTIVE',
            createdAt: CREATED,
          },
        ],
      });

      // Act
      const response = await callRoute(routes(), '/access-analyzer/analyzers');

      // Assert
      const analyzers = (response.body?.analyzers ?? []) as { name: string; type: string }[];
      expect(analyzers.map(({ name, type }) => [name, type])).toEqual([
        ['external', 'ACCOUNT'],
        ['unused', 'ACCOUNT_UNUSED_ACCESS'],
      ]);
    });

    it('should create an external access analyzer with tags', async () => {
      // Arrange
      analyzerMock.on(CreateAnalyzerCommand).resolves({ arn: ANALYZER_ARN });
      mockAnalyzer({ team: 'security' });

      // Act
      const response = await callRoute(routes(), '/access-analyzer/analyzers', 'POST', {
        name: ANALYZER_NAME,
        type: 'ACCOUNT',
        tags: { team: 'security' },
      });

      // Assert
      expect(response.status).toBe(201);
      expect(analyzerMock.commandCalls(CreateAnalyzerCommand)[0]?.args[0].input).toEqual({
        analyzerName: ANALYZER_NAME,
        type: 'ACCOUNT',
        tags: { team: 'security' },
      });
    });

    it('should refuse an unused access analyzer, whose findings cannot be shown', async () => {
      // Act
      const response = await callRoute(routes(), '/access-analyzer/analyzers', 'POST', {
        name: 'unused',
        type: 'ACCOUNT_UNUSED_ACCESS',
      });

      // Assert
      expect(response.status).toBe(400);
      expect(analyzerMock.calls()).toHaveLength(0);
    });

    it('should replace the tags with the ones sent', async () => {
      // Arrange
      mockAnalyzer({ team: 'security', env: 'dev' });

      // Act
      const response = await callRoute(
        routes(),
        `/access-analyzer/analyzers/${ANALYZER_NAME}/tags`,
        'PUT',
        { tags: { team: 'platform' } },
      );

      // Assert
      expect(response.status).toBe(204);
      expect(analyzerMock.commandCalls(UntagResourceCommand)[0]?.args[0].input).toEqual({
        resourceArn: ANALYZER_ARN,
        tagKeys: ['env'],
      });
      expect(analyzerMock.commandCalls(TagResourceCommand)[0]?.args[0].input).toEqual({
        resourceArn: ANALYZER_ARN,
        tags: { team: 'platform' },
      });
    });
  });

  describe('findings', () => {
    it('should list the findings of one status', async () => {
      // Arrange
      mockAnalyzer();
      analyzerMock.on(ListFindingsCommand).resolves({
        findings: [
          {
            id: 'finding-1',
            resource: 'arn:aws:iam::000000000000:role/shared',
            resourceType: 'AWS::IAM::Role',
            resourceOwnerAccount: '000000000000',
            principal: { AWS: '111122223333' },
            action: ['sts:AssumeRole'],
            condition: {},
            isPublic: false,
            status: 'ACTIVE',
            createdAt: CREATED,
            analyzedAt: CREATED,
            updatedAt: CREATED,
          },
        ],
      });

      // Act
      const response = await callRoute(
        routes(),
        `/access-analyzer/analyzers/${ANALYZER_NAME}/findings?status=ACTIVE`,
      );

      // Assert
      expect(response.body).toEqual({
        findings: [
          {
            id: 'finding-1',
            resource: 'arn:aws:iam::000000000000:role/shared',
            resourceType: 'AWS::IAM::Role',
            resourceOwnerAccount: '000000000000',
            principal: { AWS: '111122223333' },
            actions: ['sts:AssumeRole'],
            condition: {},
            isPublic: false,
            sources: [],
            status: 'ACTIVE',
            error: null,
            createdAt: CREATED.toISOString(),
            analyzedAt: CREATED.toISOString(),
            updatedAt: CREATED.toISOString(),
          },
        ],
      });
      expect(analyzerMock.commandCalls(ListFindingsCommand)[0]?.args[0].input).toMatchObject({
        analyzerArn: ANALYZER_ARN,
        filter: { status: { eq: ['ACTIVE'] } },
      });
    });
  });

  describe('archive rules', () => {
    it('should create a rule from criteria and archive the active findings it matches', async () => {
      // Arrange
      mockAnalyzer();
      analyzerMock.on(CreateArchiveRuleCommand).resolves({});
      analyzerMock.on(ApplyArchiveRuleCommand).resolves({});
      analyzerMock.on(GetArchiveRuleCommand).resolves({
        archiveRule: {
          ruleName: 'trusted-accounts',
          filter: {
            'principal.AWS': { eq: ['111122223333'] },
            isPublic: { exists: false },
          },
          createdAt: CREATED,
          updatedAt: CREATED,
        },
      });

      // Act
      const response = await callRoute(routes(), RULES_PATH, 'POST', {
        ruleName: 'trusted-accounts',
        criteria: [
          { key: 'principal.AWS', operator: 'eq', values: ['111122223333'] },
          { key: 'isPublic', operator: 'exists', values: ['false'] },
        ],
        archiveActiveFindings: true,
      });

      // Assert
      expect(response.status).toBe(201);
      expect(analyzerMock.commandCalls(CreateArchiveRuleCommand)[0]?.args[0].input).toEqual({
        analyzerName: ANALYZER_NAME,
        ruleName: 'trusted-accounts',
        filter: { 'principal.AWS': { eq: ['111122223333'] }, isPublic: { exists: false } },
      });
      expect(analyzerMock.commandCalls(ApplyArchiveRuleCommand)[0]?.args[0].input).toEqual({
        analyzerArn: ANALYZER_ARN,
        ruleName: 'trusted-accounts',
      });
      expect(response.body?.archiveRule).toMatchObject({
        criteria: [
          { key: 'principal.AWS', operator: 'eq', values: ['111122223333'] },
          { key: 'isPublic', operator: 'exists', values: ['false'] },
        ],
      });
    });

    it('should delete the new rule when archiving the findings fails', async () => {
      // Arrange
      mockAnalyzer();
      analyzerMock.on(CreateArchiveRuleCommand).resolves({});
      analyzerMock
        .on(ApplyArchiveRuleCommand)
        .rejects(iamError('ValidationException', 400, 'Invalid filter'));
      analyzerMock.on(DeleteArchiveRuleCommand).resolves({});

      // Act
      const response = await callRoute(routes(), RULES_PATH, 'POST', {
        ruleName: 'trusted-accounts',
        criteria: [{ key: 'resourceType', operator: 'eq', values: ['AWS::IAM::Role'] }],
        archiveActiveFindings: true,
      });

      // Assert
      expect(response.status).toBe(400);
      expect(analyzerMock.commandCalls(DeleteArchiveRuleCommand)).toHaveLength(1);
    });

    it('should refuse a property that findings do not have', async () => {
      // Act
      const response = await callRoute(routes(), RULES_PATH, 'POST', {
        ruleName: 'typo',
        criteria: [{ key: 'resourcetype', operator: 'eq', values: ['AWS::IAM::Role'] }],
      });

      // Assert
      expect(response.status).toBe(400);
      expect(analyzerMock.calls()).toHaveLength(0);
    });
  });
});
