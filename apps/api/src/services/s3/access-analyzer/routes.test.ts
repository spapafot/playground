import {
  AccessAnalyzerClient,
  CreateAnalyzerCommand,
  ListAnalyzersCommand,
  ListFindingsCommand,
} from '@aws-sdk/client-accessanalyzer';
import {
  GetPublicAccessBlockCommand,
  PutPublicAccessBlockCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import {
  GetPublicAccessBlockCommand as GetAccountPublicAccessBlockCommand,
  S3ControlClient,
} from '@aws-sdk/client-s3-control';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import {
  awsError,
  callRoute,
  createTestAreaContext,
  withApiErrors,
} from '../shared/area-test-context.js';
import { createAccessAnalyzerRoutes } from './routes.js';

const analyzerMock = mockClient(AccessAnalyzerClient);
const s3Mock = mockClient(S3Client);
const controlMock = mockClient(S3ControlClient);
const CREATED_AT = new Date('2026-12-01T10:00:00Z');
const ANALYZER = {
  name: 'account',
  arn: 'arn:aws:access-analyzer:us-east-1:000000000000:analyzer/account',
  type: 'ACCOUNT' as const,
  status: 'ACTIVE' as const,
  createdAt: CREATED_AT,
};
const ALL_BLOCKED = {
  BlockPublicAcls: true,
  IgnorePublicAcls: true,
  BlockPublicPolicy: true,
  RestrictPublicBuckets: true,
};

function finding(bucket: string, isPublic: boolean) {
  return {
    id: `finding-${bucket}`,
    resource: `arn:aws:s3:::${bucket}`,
    resourceType: 'AWS::S3::Bucket' as const,
    resourceOwnerAccount: '000000000000',
    isPublic,
    status: 'ACTIVE' as const,
    principal: { AWS: isPublic ? '*' : '111122223333' },
    action: ['s3:GetObject'],
    condition: {},
    sources: [{ type: 'POLICY' as const }],
    createdAt: CREATED_AT,
    analyzedAt: CREATED_AT,
    updatedAt: CREATED_AT,
  };
}

function routes() {
  return withApiErrors(createAccessAnalyzerRoutes(createTestAreaContext()));
}

async function listFindings() {
  const { body } = await callRoute(routes(), '/access-analyzer/findings');
  return body?.findings as { bucketName: string; isPublicAccessBlocked: boolean | null }[];
}

describe('IAM Access Analyzer for S3 routes', () => {
  beforeEach(() => {
    analyzerMock.reset();
    s3Mock.reset();
    controlMock.reset();
    analyzerMock.on(ListAnalyzersCommand).resolves({ analyzers: [ANALYZER] });
    controlMock
      .on(GetAccountPublicAccessBlockCommand)
      .rejects(awsError('NoSuchPublicAccessBlockConfiguration', 404));
    s3Mock
      .on(GetPublicAccessBlockCommand)
      .rejects(awsError('NoSuchPublicAccessBlockConfiguration', 404));
  });

  it('should answer null while the account has no analyzer', async () => {
    analyzerMock.on(ListAnalyzersCommand).resolves({ analyzers: [] });

    expect(await callRoute(routes(), '/access-analyzer')).toEqual({
      status: 200,
      body: { analyzer: null },
    });
    expect((await callRoute(routes(), '/access-analyzer/findings')).status).toBe(404);
  });

  it('should create an analyzer with the account as zone of trust', async () => {
    analyzerMock.on(CreateAnalyzerCommand).resolves({ arn: ANALYZER.arn });

    const created = await callRoute(routes(), '/access-analyzer', 'POST', { name: 'account' });
    const refused = await callRoute(routes(), '/access-analyzer', 'POST', { name: '1 bad' });

    expect(created.status).toBe(201);
    expect(refused.status).toBe(400);
    expect(analyzerMock.commandCalls(CreateAnalyzerCommand)[0]?.args[0].input).toEqual({
      analyzerName: 'account',
      type: 'ACCOUNT',
    });
  });

  it('should describe a shared bucket with access levels', async () => {
    analyzerMock
      .on(ListFindingsCommand)
      .resolves({ findings: [{ ...finding('shared', false), action: ['s3:Put*'] }] });

    expect(await listFindings()).toEqual([
      {
        id: 'finding-shared',
        bucketName: 'shared',
        isPublic: false,
        status: 'ACTIVE',
        accessLevels: ['Write', 'Permissions', 'Tagging'],
        actions: ['s3:Put*'],
        principals: ['111122223333'],
        condition: {},
        sources: ['POLICY'],
        updatedAt: '2026-12-01T10:00:00.000Z',
        isPublicAccessBlocked: null,
      },
    ]);
    expect(s3Mock.commandCalls(GetPublicAccessBlockCommand)).toHaveLength(0);
  });

  it('should say which public buckets block all public access', async () => {
    analyzerMock
      .on(ListFindingsCommand)
      .resolves({ findings: [finding('open', true), finding('blocked', true)] });
    s3Mock
      .on(GetPublicAccessBlockCommand, { Bucket: 'blocked' })
      .resolves({ PublicAccessBlockConfiguration: ALL_BLOCKED });

    const findings = await listFindings();

    expect(findings.map((item) => [item.bucketName, item.isPublicAccessBlocked])).toEqual([
      ['open', false],
      ['blocked', true],
    ]);
  });

  it('should count the settings of the account for every bucket', async () => {
    analyzerMock.on(ListFindingsCommand).resolves({ findings: [finding('open', true)] });
    controlMock
      .on(GetAccountPublicAccessBlockCommand)
      .resolves({ PublicAccessBlockConfiguration: ALL_BLOCKED });

    expect((await listFindings())[0]?.isPublicAccessBlocked).toBe(true);
  });

  it('should turn all four settings on to block public access', async () => {
    s3Mock.on(PutPublicAccessBlockCommand).resolves({});

    const response = await callRoute(
      routes(),
      '/access-analyzer/buckets/open/block-public-access',
      'POST',
    );

    expect(response.status).toBe(204);
    expect(s3Mock.commandCalls(PutPublicAccessBlockCommand)[0]?.args[0].input).toEqual({
      Bucket: 'open',
      PublicAccessBlockConfiguration: ALL_BLOCKED,
    });
  });
});
