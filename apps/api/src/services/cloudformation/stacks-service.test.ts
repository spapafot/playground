import {
  CloudFormationClient,
  CreateStackCommand,
  DeleteStackCommand,
  DescribeEventsCommand,
  DescribeStacksCommand,
  GetStackPolicyCommand,
  ListStackResourcesCommand,
  ListStacksCommand,
  type Stack,
  UpdateStackCommand,
} from '@aws-sdk/client-cloudformation';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import {
  awsError,
  CREATED,
  LATER,
  SETTINGS,
  STACK_ID,
  UPDATED,
} from './cloudformation-test-data.js';
import { createStacksService } from './stacks-service.js';

const STACK: Stack = {
  StackId: STACK_ID,
  StackName: 'shop',
  StackStatus: 'UPDATE_COMPLETE',
  CreationTime: CREATED,
  LastUpdatedTime: UPDATED,
  Parameters: [
    { ParameterKey: 'Password', ParameterValue: '****' },
    { ParameterKey: 'Image', ParameterValue: '/shop/image', ResolvedValue: 'shop:7' },
  ],
  Outputs: [{ OutputKey: 'Url', OutputValue: 'https://example.com', ExportName: 'shop-url' }],
  Tags: [{ Key: 'team', Value: 'web' }],
  RollbackConfiguration: {},
};
const LOADED = { status: 'UPDATE_COMPLETE', updatedTime: UPDATED.toISOString() };
const EVENTS_PER_PAGE = 1500;

const cloudFormation = mockClient(CloudFormationClient);
const service = createStacksService(() => new CloudFormationClient({}));

beforeEach(() => {
  cloudFormation.reset();
  cloudFormation.on(DescribeStacksCommand).resolves({ Stacks: [STACK] });
});

describe('stacks', () => {
  it('should list the stacks of every page', async () => {
    cloudFormation
      .on(ListStacksCommand)
      .resolvesOnce({
        StackSummaries: [
          {
            StackId: STACK_ID,
            StackName: 'shop',
            StackStatus: 'CREATE_COMPLETE',
            CreationTime: CREATED,
            TemplateDescription: 'The shop',
          },
        ],
        NextToken: 'next',
      })
      .resolvesOnce({
        StackSummaries: [
          {
            StackName: 'old',
            StackStatus: 'DELETE_COMPLETE',
            CreationTime: CREATED,
            DeletionTime: UPDATED,
          },
        ],
      });

    const stacks = await service.listStacks();

    expect(stacks).toHaveLength(2);
    expect(stacks[0]).toMatchObject({ id: STACK_ID, name: 'shop', description: 'The shop' });
    expect(stacks[1]?.deletedTime).toBe(UPDATED.toISOString());
  });

  it('should leave only the stacks that hold a resource of a type', async () => {
    const functionResource = { LogicalResourceId: 'Fn', ResourceType: 'AWS::Lambda::Function' };
    const summary = { StackStatus: 'CREATE_COMPLETE', CreationTime: CREATED } as const;
    cloudFormation.on(ListStacksCommand).resolves({
      StackSummaries: [
        { ...summary, StackId: 'queue-only', StackName: 'queue-only' },
        { ...summary, StackId: 'resize', StackName: 'resize' },
        { ...summary, StackId: 'emptied', StackName: 'emptied' },
        { ...summary, StackId: 'failed', StackName: 'failed', StackStatus: 'CREATE_FAILED' },
        { ...summary, StackId: 'gone', StackName: 'gone', StackStatus: 'DELETE_COMPLETE' },
      ],
    });
    cloudFormation
      .on(ListStackResourcesCommand)
      .resolves({
        StackResourceSummaries: [
          { ...functionResource, ResourceStatus: 'CREATE_COMPLETE', LastUpdatedTimestamp: CREATED },
        ],
      })
      .on(ListStackResourcesCommand, { StackName: 'queue-only' })
      .resolves({
        StackResourceSummaries: [
          {
            LogicalResourceId: 'Queue',
            ResourceType: 'AWS::SQS::Queue',
            ResourceStatus: 'CREATE_COMPLETE',
            LastUpdatedTimestamp: CREATED,
          },
        ],
      })
      .on(ListStackResourcesCommand, { StackName: 'emptied' })
      .resolves({
        StackResourceSummaries: [
          { ...functionResource, ResourceStatus: 'DELETE_COMPLETE', LastUpdatedTimestamp: CREATED },
        ],
      })
      .on(ListStackResourcesCommand, { StackName: 'failed' })
      .resolves({
        StackResourceSummaries: [
          { ...functionResource, ResourceStatus: 'CREATE_FAILED', LastUpdatedTimestamp: CREATED },
        ],
      });

    const stacks = await service.listStacksWith('AWS::Lambda::Function');

    expect(stacks.map(({ name }) => name)).toEqual(['resize']);
  });

  it('should count neither deleted nor nested stacks', async () => {
    cloudFormation.on(ListStacksCommand).resolves({
      StackSummaries: [
        { StackName: 'shop', StackStatus: 'ROLLBACK_COMPLETE', CreationTime: CREATED },
        { StackName: 'old', StackStatus: 'DELETE_COMPLETE', CreationTime: CREATED },
        {
          StackName: 'shop-child',
          StackStatus: 'CREATE_COMPLETE',
          CreationTime: CREATED,
          ParentId: STACK_ID,
        },
      ],
    });

    expect(await service.countStacks()).toBe(1);
  });

  it('should answer a stack with its parameters, outputs and tags', async () => {
    const stack = await service.getStack(STACK_ID);

    expect(stack).toMatchObject({
      id: STACK_ID,
      status: 'UPDATE_COMPLETE',
      parameters: [
        { key: 'Password', value: '****', resolvedValue: null },
        { key: 'Image', value: '/shop/image', resolvedValue: 'shop:7' },
      ],
      outputs: [{ key: 'Url', value: 'https://example.com', exportName: 'shop-url' }],
      tags: { team: 'web' },
      rollbackConfiguration: { monitoringTimeInMinutes: null, triggers: [] },
    });
  });

  it('should not call a rolled back stack deleted', async () => {
    cloudFormation.on(DescribeStacksCommand).resolves({
      Stacks: [{ ...STACK, StackStatus: 'ROLLBACK_COMPLETE', DeletionTime: UPDATED }],
    });

    expect((await service.getStack(STACK_ID)).deletedTime).toBeNull();
  });

  it.each([
    'Stack with id shop does not exist',
    'Stack [shop] does not exist',
    'Stack: shop does not exist',
  ])('should answer 404 for "%s"', async (message) => {
    cloudFormation.on(DescribeStacksCommand).rejects(awsError('ValidationError', message));

    await expect(service.getStack('shop')).rejects.toMatchObject({
      name: 'ResourceNotFoundException',
      $metadata: { httpStatusCode: 404 },
    });
  });

  it('should pass any other refusal on', async () => {
    cloudFormation
      .on(DescribeStacksCommand)
      .rejects(awsError('ValidationError', 'The stack name is not valid'));

    await expect(service.getStack('shop')).rejects.toMatchObject({ name: 'ValidationError' });
  });
});

describe('events and resources', () => {
  it('should leave out the properties of a resource, which hold secrets', async () => {
    cloudFormation.on(DescribeEventsCommand).resolves({
      OperationEvents: [
        {
          EventId: 'event-1',
          OperationId: 'operation-1',
          LogicalResourceId: 'Database',
          ResourceStatus: 'CREATE_FAILED',
          ResourceStatusReason: 'It is taken. ',
          ResourceProperties: '{"MasterUserPassword":"clear-secret"}',
          Timestamp: CREATED,
        },
      ],
    });

    const { events } = await service.listEvents(STACK_ID);

    expect(JSON.stringify(events)).not.toContain('clear-secret');
    expect(events[0]).toMatchObject({
      logicalId: 'Database',
      status: 'CREATE_FAILED',
      statusReason: 'It is taken.',
      validation: null,
    });
  });

  it('should answer what a check of the template found', async () => {
    cloudFormation.on(DescribeEventsCommand).resolves({
      OperationEvents: [
        {
          EventId: 'event-1',
          EventType: 'VALIDATION_ERROR',
          LogicalResourceId: 'Limit',
          PhysicalResourceId: '',
          ResourceType: 'AWS::SSM::Parameter',
          ValidationName: 'PROPERTY_VALIDATION',
          ValidationPath: '/Resources/Limit/Properties',
          ValidationStatusReason: 'Type must be one of [String]',
        },
      ],
    });

    const { events } = await service.listEvents(STACK_ID);

    expect(events[0]?.physicalId).toBeNull();
    expect(events[0]?.validation).toEqual({
      logicalId: 'Limit',
      resourceType: 'AWS::SSM::Parameter',
      name: 'PROPERTY_VALIDATION',
      path: '/Resources/Limit/Properties',
      reason: 'Type must be one of [String]',
    });
  });

  it('should sort the events by time, with the start of an operation as its oldest', async () => {
    const event = (EventId: string, Timestamp: Date, ResourceStatusReason?: string) => ({
      EventId,
      Timestamp,
      ResourceStatusReason,
    });
    cloudFormation.on(DescribeEventsCommand).resolves({
      OperationEvents: [
        event('stack-complete', LATER),
        event('stack-started', CREATED, 'User Initiated'),
        event('queue-complete', UPDATED),
        event('queue-started', CREATED),
      ],
    });

    const { events } = await service.listEvents(STACK_ID);

    expect(events.map(({ id }) => id)).toEqual([
      'stack-complete',
      'queue-complete',
      'queue-started',
      'stack-started',
    ]);
  });

  it('should stop at the newest events and say that there are older ones', async () => {
    const OperationEvents = Array.from({ length: EVENTS_PER_PAGE }, (_event, index) => ({
      EventId: `event-${index}`,
    }));
    cloudFormation.on(DescribeEventsCommand).resolves({ OperationEvents, NextToken: 'next' });

    const { events, hasOlderEvents } = await service.listEvents(STACK_ID);

    expect(events).toHaveLength(2000);
    expect(hasOlderEvents).toBe(true);
    expect(cloudFormation.commandCalls(DescribeEventsCommand)).toHaveLength(2);
  });

  it('should list the resources', async () => {
    cloudFormation.on(ListStackResourcesCommand).resolves({
      StackResourceSummaries: [
        {
          LogicalResourceId: 'Queue',
          PhysicalResourceId: 'https://sqs.example.com/orders',
          ResourceType: 'AWS::SQS::Queue',
          ResourceStatus: 'CREATE_COMPLETE',
          LastUpdatedTimestamp: CREATED,
        },
      ],
    });

    expect(await service.listResources(STACK_ID)).toEqual([
      {
        logicalId: 'Queue',
        physicalId: 'https://sqs.example.com/orders',
        type: 'AWS::SQS::Queue',
        status: 'CREATE_COMPLETE',
        statusReason: null,
        driftStatus: null,
        updatedTime: CREATED.toISOString(),
      },
    ]);
  });
});

describe('createStack', () => {
  it('should send every setting', async () => {
    cloudFormation.on(CreateStackCommand).resolves({ StackId: STACK_ID });

    const stack = await service.createStack({
      ...SETTINGS,
      name: 'shop',
      template: { kind: 'body', body: '# mine\nResources: {}' },
      roleArn: 'arn:aws:iam::000000000000:role/deploy',
      rollbackConfiguration: {
        monitoringTimeInMinutes: 5,
        triggers: [{ arn: 'arn:alarm', type: 'AWS::CloudWatch::Alarm' }],
      },
      retainExceptOnCreate: true,
      stackPolicy: '{}',
      timeoutInMinutes: 10,
      terminationProtection: true,
    });

    expect(stack).toEqual({ id: STACK_ID });
    expect(cloudFormation.commandCalls(CreateStackCommand)[0]?.args[0].input).toMatchObject({
      StackName: 'shop',
      TemplateBody: '# mine\nResources: {}',
      Parameters: [
        { ParameterKey: 'Size', ParameterValue: '40' },
        { ParameterKey: 'Password', UsePreviousValue: true },
      ],
      Tags: [{ Key: 'team', Value: 'web' }],
      Capabilities: ['CAPABILITY_IAM'],
      RoleARN: 'arn:aws:iam::000000000000:role/deploy',
      NotificationARNs: [],
      RollbackConfiguration: {
        MonitoringTimeInMinutes: 5,
        RollbackTriggers: [{ Arn: 'arn:alarm', Type: 'AWS::CloudWatch::Alarm' }],
      },
      DisableRollback: false,
      RetainExceptOnCreate: true,
      StackPolicyBody: '{}',
      TimeoutInMinutes: 10,
      EnableTerminationProtection: true,
      ClientRequestToken: 'token-1',
    });
  });
});

describe('updateStack', () => {
  const input = { ...SETTINGS, retainExceptOnCreate: false, loaded: LOADED };

  it('should keep the template and clear what the form left empty', async () => {
    cloudFormation.on(UpdateStackCommand).resolves({ StackId: STACK_ID });

    await service.updateStack(STACK_ID, { ...input, tags: {} });

    const sent = cloudFormation.commandCalls(UpdateStackCommand)[0]?.args[0].input;
    expect(sent).toMatchObject({
      StackName: STACK_ID,
      UsePreviousTemplate: true,
      Tags: [],
      NotificationARNs: [],
      RollbackConfiguration: { MonitoringTimeInMinutes: 0, RollbackTriggers: [] },
      ClientRequestToken: 'token-1',
    });
    expect(sent?.TemplateBody).toBeUndefined();
  });

  it.each([
    ['another update', { LastUpdatedTime: LATER }],
    ['another status', { StackStatus: 'UPDATE_IN_PROGRESS' as const }],
  ])('should refuse an update after %s', async (_case, change) => {
    cloudFormation.on(DescribeStacksCommand).resolves({ Stacks: [{ ...STACK, ...change }] });

    await expect(service.updateStack(STACK_ID, input)).rejects.toMatchObject({
      name: 'ChangedSinceOpened',
    });
    expect(cloudFormation.commandCalls(UpdateStackCommand)).toHaveLength(0);
  });

  it('should refuse to replace a stack policy that was changed since the page read it', async () => {
    const stackPolicy = '{"Statement":[]}';
    const otherPolicy = '{"Statement":[{"Effect":"Deny","Action":"Update:*","Resource":"*"}]}';
    cloudFormation.on(GetStackPolicyCommand).resolves({ StackPolicyBody: otherPolicy });
    const change = { ...input, stackPolicy };

    await expect(
      service.updateStack(STACK_ID, { ...change, loaded: { ...LOADED, stackPolicy: null } }),
    ).rejects.toMatchObject({ name: 'ChangedSinceOpened' });
    expect(cloudFormation.commandCalls(UpdateStackCommand)).toHaveLength(0);

    cloudFormation.on(UpdateStackCommand).resolves({ StackId: STACK_ID });
    await service.updateStack(STACK_ID, {
      ...change,
      loaded: { ...LOADED, stackPolicy: otherPolicy },
    });
    expect(cloudFormation.commandCalls(UpdateStackCommand)[0]?.args[0].input).toMatchObject({
      StackPolicyBody: stackPolicy,
    });
  });

  it('should take a repeated request as the one that started the update', async () => {
    cloudFormation
      .on(UpdateStackCommand)
      .rejects(awsError('TokenAlreadyExistsException', 'The token has been used'));

    expect(await service.updateStack(STACK_ID, input)).toEqual({ id: STACK_ID });
  });

  it('should pass the refusal of an update without changes on', async () => {
    cloudFormation
      .on(UpdateStackCommand)
      .rejects(awsError('ValidationError', 'No updates are to be performed.'));

    await expect(service.updateStack(STACK_ID, input)).rejects.toThrow(
      'No updates are to be performed.',
    );
  });
});

describe('deleteStack', () => {
  it.each([
    ['plainly', {}, { RetainResources: undefined, DeletionMode: undefined }],
    [
      'with resources to keep',
      { retainResources: ['Bucket'] },
      { RetainResources: ['Bucket'], DeletionMode: undefined },
    ],
    ['by force', { force: true }, { DeletionMode: 'FORCE_DELETE_STACK' }],
  ])('should delete %s', async (_case, options, expected) => {
    cloudFormation.on(DeleteStackCommand).resolves({});

    await service.deleteStack(STACK_ID, { ...options, clientRequestToken: 'token-2' });

    expect(cloudFormation.commandCalls(DeleteStackCommand)[0]?.args[0].input).toEqual({
      StackName: STACK_ID,
      ClientRequestToken: 'token-2',
      RetainResources: undefined,
      ...expected,
    });
  });
});
