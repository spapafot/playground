import {
  CloudFormationClient,
  DescribeStackDriftDetectionStatusCommand,
  DescribeStackResourceDriftsCommand,
  ListExportsCommand,
  ListImportsCommand,
} from '@aws-sdk/client-cloudformation';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import { awsError, CREATED, STACK_ID } from './cloudformation-test-data.js';
import { createDriftService } from './drift-service.js';
import { createExportsService } from './exports-service.js';

const TEMPLATE = `Resources:
  Limit:
    Properties:
      Value: !Ref Password
  Copy:
    Properties:
      Value: !Sub '\${Limit.Value}/a'
  Around:
    Properties:
      Fn::If: [IsLarge, {Value: !Ref Password}, {}]
`;

const cloudFormation = mockClient(CloudFormationClient);
const getClient = () => new CloudFormationClient({});

beforeEach(() => {
  cloudFormation.reset();
});

describe('exports', () => {
  const service = createExportsService(getClient);

  it('should list the exports', async () => {
    cloudFormation.on(ListExportsCommand).resolves({
      Exports: [{ Name: 'shop-url', Value: 'https://example.com', ExportingStackId: STACK_ID }],
    });

    expect(await service.listExports()).toEqual([
      { name: 'shop-url', value: 'https://example.com', stackId: STACK_ID },
    ]);
  });

  it('should list the stacks that import one', async () => {
    cloudFormation
      .on(ListImportsCommand)
      .resolvesOnce({ Imports: ['a'], NextToken: 'next' })
      .resolvesOnce({ Imports: ['b'] });

    expect(await service.listImports('shop-url')).toEqual(['a', 'b']);
  });

  it.each(["Export 'x' is not imported by any stack.", "Export 'x' does not exist."])(
    'should answer no stack when CloudFormation says "%s"',
    async (message) => {
      cloudFormation.on(ListImportsCommand).rejects(awsError('ValidationError', message));

      expect(await service.listImports('x')).toEqual([]);
    },
  );

  it('should pass another refusal on', async () => {
    cloudFormation
      .on(ListImportsCommand)
      .rejects(awsError('ValidationError', 'The export name is not valid.'));

    await expect(service.listImports('x')).rejects.toThrow('not valid');
  });
});

describe('drift', () => {
  const service = createDriftService({
    getClient,
    stacks: {
      describeStack: async () => ({
        StackName: 'shop',
        CreationTime: CREATED,
        StackStatus: 'CREATE_COMPLETE',
        Parameters: [{ ParameterKey: 'Password', ParameterValue: '****' }],
      }),
    },
    templates: { getTemplate: async () => ({ body: TEMPLATE, stages: [] }) },
  });

  it('should mask a difference in a property that a NoEcho parameter feeds', async () => {
    const difference = (PropertyPath: string, ExpectedValue: string, ActualValue: string) => ({
      PropertyPath,
      ExpectedValue,
      ActualValue,
      DifferenceType: 'NOT_EQUAL' as const,
    });
    cloudFormation.on(DescribeStackResourceDriftsCommand).resolves({
      StackResourceDrifts: [
        {
          StackId: STACK_ID,
          LogicalResourceId: 'Limit',
          ResourceType: 'AWS::SSM::Parameter',
          StackResourceDriftStatus: 'MODIFIED',
          Timestamp: CREATED,
          PropertyDifferences: [
            difference('/Value', 'clear-old', 'clear-new'),
            difference('/Tier', 'Standard', 'Advanced'),
          ],
        },
      ],
    });

    const [drift] = await service.listResourceDrifts(STACK_ID);

    expect(drift?.differences).toEqual([
      { path: '/Value', expected: '****', actual: '****', type: 'NOT_EQUAL' },
      { path: '/Tier', expected: 'Standard', actual: 'Advanced', type: 'NOT_EQUAL' },
    ]);
  });

  it.each(['Copy', 'Around'])('should mask the value that reaches %s', async (id) => {
    cloudFormation.on(DescribeStackResourceDriftsCommand).resolves({
      StackResourceDrifts: [
        {
          StackId: STACK_ID,
          LogicalResourceId: id,
          ResourceType: 'AWS::SSM::Parameter',
          StackResourceDriftStatus: 'MODIFIED',
          Timestamp: CREATED,
          PropertyDifferences: [
            {
              PropertyPath: '/Value',
              ExpectedValue: 'clear-old',
              ActualValue: 'clear-new',
              DifferenceType: 'NOT_EQUAL',
            },
          ],
        },
      ],
    });

    const [drift] = await service.listResourceDrifts(STACK_ID);

    expect(drift?.differences).toMatchObject([{ expected: '****', actual: '****' }]);
  });

  it('should mask a secret that the template only refers to', async () => {
    const reference = '{{resolve:secretsmanager:shop:SecretString:password}}';
    cloudFormation.on(DescribeStackResourceDriftsCommand).resolves({
      StackResourceDrifts: [
        {
          StackId: STACK_ID,
          LogicalResourceId: 'Other',
          ResourceType: 'AWS::SSM::Parameter',
          StackResourceDriftStatus: 'MODIFIED',
          Timestamp: CREATED,
          PropertyDifferences: [
            {
              PropertyPath: '/Value',
              ExpectedValue: reference,
              ActualValue: 'clear-secret',
              DifferenceType: 'NOT_EQUAL',
            },
          ],
        },
      ],
    });

    const [drift] = await service.listResourceDrifts(STACK_ID);

    expect(drift?.differences).toEqual([
      { path: '/Value', expected: reference, actual: '****', type: 'NOT_EQUAL' },
    ]);
  });

  it('should answer 404 for an unknown detection', async () => {
    cloudFormation
      .on(DescribeStackDriftDetectionStatusCommand)
      .rejects(awsError('ValidationError', 'Stack drift detection result [x] does not exist'));

    await expect(service.getDriftDetection('x')).rejects.toMatchObject({
      name: 'ResourceNotFoundException',
    });
  });
});
