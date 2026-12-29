import {
  CloudFormationClient,
  GetTemplateCommand,
  GetTemplateSummaryCommand,
} from '@aws-sdk/client-cloudformation';
import {
  CreateBucketCommand,
  HeadBucketCommand,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import { awsError, CHANGE_SET_ID, STACK_ID } from './cloudformation-test-data.js';
import { createTemplateStore, templateBucketName } from './template-source.js';
import { createTemplatesService } from './templates-service.js';

const BUCKET = templateBucketName('000000000000', 'us-east-1');
const TOO_LARGE = 1_048_577;

const cloudFormation = mockClient(CloudFormationClient);
const s3 = mockClient(S3Client);
const service = createTemplatesService(() => new CloudFormationClient({}));
const store = createTemplateStore({
  getS3: () => new S3Client({}),
  getAccountId: async () => '000000000000',
  region: 'us-east-1',
});

beforeEach(() => {
  cloudFormation.reset();
  s3.reset();
});

describe('summarizeTemplate', () => {
  it('should not answer the default of a NoEcho parameter', async () => {
    cloudFormation.on(GetTemplateSummaryCommand).resolves({
      Parameters: [
        {
          ParameterKey: 'Password',
          ParameterType: 'String',
          NoEcho: true,
          DefaultValue: 'clear-default',
          ParameterConstraints: { AllowedValues: ['clear-default', 'other'] },
        },
        { ParameterKey: 'Stage', DefaultValue: 'dev', NoEcho: false },
      ],
    });

    const summary = await service.summarizeTemplate({ kind: 'body', body: 'Resources: {}' });

    expect(JSON.stringify(summary)).not.toContain('clear-default');
    expect(summary.parameters).toEqual([
      {
        key: 'Password',
        type: 'String',
        description: null,
        noEcho: true,
        hasDefault: true,
        defaultValue: null,
        allowedValues: [],
        label: null,
      },
      {
        key: 'Stage',
        type: 'String',
        description: null,
        noEcho: false,
        hasDefault: true,
        defaultValue: 'dev',
        allowedValues: [],
        label: null,
      },
    ]);
  });

  it('should read the groups and labels that the template gives its parameters', async () => {
    cloudFormation.on(GetTemplateSummaryCommand).resolves({
      Parameters: [{ ParameterKey: 'Stage' }],
      Metadata: JSON.stringify({
        'AWS::CloudFormation::Interface': {
          ParameterGroups: [{ Label: { default: 'Basics' }, Parameters: ['Stage'] }],
          ParameterLabels: { Stage: { default: 'Which stage?' } },
        },
      }),
      Capabilities: ['CAPABILITY_IAM'],
      CapabilitiesReason: 'The role needs it',
      DeclaredTransforms: ['AWS::Serverless-2016-10-31'],
    });

    const summary = await service.summarizeTemplate({ kind: 'body', body: 'Resources: {}' });

    expect(summary.parameterGroups).toEqual([{ label: 'Basics', keys: ['Stage'] }]);
    expect(summary.parameters[0]?.label).toBe('Which stage?');
    expect(summary).toMatchObject({
      capabilities: ['CAPABILITY_IAM'],
      capabilitiesReason: 'The role needs it',
      transforms: ['AWS::Serverless-2016-10-31'],
    });
  });

  describe('of a stack', () => {
    const source = { kind: 'stack' as const, stackId: STACK_ID };

    function answerTemplates(original: string, processed: string) {
      cloudFormation
        .on(GetTemplateSummaryCommand, { StackName: STACK_ID })
        .resolves({ Capabilities: ['CAPABILITY_IAM'] })
        .on(GetTemplateCommand, { StackName: STACK_ID, TemplateStage: 'Original' })
        .resolves({ TemplateBody: original })
        .on(GetTemplateCommand, { StackName: STACK_ID, TemplateStage: 'Processed' })
        .resolves({ TemplateBody: processed });
    }

    it('should add the transforms and the capability that they need', async () => {
      answerTemplates('Transform: AWS::Serverless-2016-10-31\nResources: {}', '{"Resources":{}}');

      const summary = await service.summarizeTemplate(source);

      expect(summary).toMatchObject({
        capabilities: ['CAPABILITY_IAM', 'CAPABILITY_AUTO_EXPAND'],
        transforms: ['AWS::Serverless-2016-10-31'],
      });
    });

    it('should ask for the capability also when the transforms have no readable name', async () => {
      answerTemplates('{Transform: MyMacro, Resources: {}}', '{"Resources":{}}');

      const summary = await service.summarizeTemplate(source);

      expect(summary).toMatchObject({
        capabilities: ['CAPABILITY_IAM', 'CAPABILITY_AUTO_EXPAND'],
        transforms: [],
      });
    });

    it('should ask for no more without a transform', async () => {
      answerTemplates('Resources: {}', 'Resources: {}');

      const summary = await service.summarizeTemplate(source);

      expect(summary).toMatchObject({ capabilities: ['CAPABILITY_IAM'], transforms: [] });
    });
  });

  it('should ignore metadata that is no JSON', async () => {
    cloudFormation.on(GetTemplateSummaryCommand).resolves({ Metadata: '{' });

    const summary = await service.summarizeTemplate({ kind: 'url', url: 'https://example.com' });

    expect(summary.parameterGroups).toEqual([]);
  });
});

describe('getTemplate', () => {
  it('should answer the template of a change set unchanged', async () => {
    const body = '# a comment\nResources: {}\n';
    cloudFormation
      .on(GetTemplateCommand)
      .resolves({ TemplateBody: body, StagesAvailable: ['Original', 'Processed'] });

    const template = await service.getTemplate(
      { stackId: STACK_ID, changeSetId: CHANGE_SET_ID },
      'Original',
    );

    expect(template).toEqual({ body, stages: ['Original', 'Processed'] });
    expect(cloudFormation.commandCalls(GetTemplateCommand)[0]?.args[0].input).toEqual({
      StackName: STACK_ID,
      ChangeSetName: CHANGE_SET_ID,
      TemplateStage: 'Original',
    });
  });
});

describe('storeTemplate', () => {
  const input = { fileName: 'my shop.yaml', body: 'Resources: {}' };

  it('should make the bucket when it is missing', async () => {
    s3.on(HeadBucketCommand).rejects(awsError('NotFound', 'missing', 404));

    const stored = await store.storeTemplate(input);

    expect(s3.commandCalls(CreateBucketCommand)[0]?.args[0].input).toEqual({ Bucket: BUCKET });
    const object = s3.commandCalls(PutObjectCommand)[0]?.args[0].input;
    expect(object).toMatchObject({ Bucket: BUCKET, Body: 'Resources: {}', Key: stored.key });
    expect(stored.key).toMatch(/-my-shop\.yaml$/);
    expect(stored.url).toBe(`https://${BUCKET}.s3.us-east-1.amazonaws.com/${stored.key}`);
  });

  it('should use the bucket that is there', async () => {
    await store.storeTemplate(input);

    expect(s3.commandCalls(CreateBucketCommand)).toHaveLength(0);
  });

  it('should refuse a template of more than 1 MB', async () => {
    await expect(
      store.storeTemplate({ ...input, body: 'x'.repeat(TOO_LARGE) }),
    ).rejects.toMatchObject({ name: 'TemplateTooLarge' });
    expect(s3.commandCalls(PutObjectCommand)).toHaveLength(0);
  });
});
