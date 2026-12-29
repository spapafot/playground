import {
  CloudFormationClient,
  CreateChangeSetCommand,
  DescribeChangeSetCommand,
  DescribeEventsCommand,
  ExecuteChangeSetCommand,
  type ResourceChangeDetail,
  type Stack,
} from '@aws-sdk/client-cloudformation';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createChangeSetsService } from './change-sets-service.js';
import {
  CHANGE_SET_ID,
  CREATED,
  LATER,
  SETTINGS,
  STACK_ID,
  UPDATED,
} from './cloudformation-test-data.js';

const TEMPLATE = `Resources:
  Limit:
    Type: AWS::SSM::Parameter
    Properties:
      Name: limit
      Value: !Ref Password
`;
const STACK: Stack = {
  StackId: STACK_ID,
  StackName: 'shop',
  StackStatus: 'CREATE_COMPLETE',
  CreationTime: CREATED,
  Parameters: [{ ParameterKey: 'Password', ParameterValue: '****' }],
};
const CHANGE_SET = {
  ChangeSetId: CHANGE_SET_ID,
  ChangeSetName: 'bigger',
  StackId: STACK_ID,
  StackName: 'shop',
  Status: 'CREATE_COMPLETE' as const,
  ExecutionStatus: 'AVAILABLE' as const,
  CreationTime: UPDATED,
  Parameters: [{ ParameterKey: 'Password', ParameterValue: '****' }],
};
const LOADED = { status: 'CREATE_COMPLETE', updatedTime: null };

const cloudFormation = mockClient(CloudFormationClient);
const describeStack = vi.fn(async (): Promise<Stack> => STACK);
const getTemplate = vi.fn(async () => ({ body: TEMPLATE, stages: [] }));
const service = createChangeSetsService({
  getClient: () => new CloudFormationClient({}),
  stacks: { describeStack },
  templates: { getTemplate },
});

beforeEach(() => {
  cloudFormation.reset();
  describeStack.mockReset().mockResolvedValue(STACK);
  getTemplate.mockReset().mockResolvedValue({ body: TEMPLATE, stages: [] });
});

function detail(name: string, before: string, after: string, causingEntity?: string) {
  return {
    Target: {
      Attribute: 'Properties' as const,
      Name: name,
      Path: `/Properties/${name}`,
      BeforeValue: before,
      AfterValue: after,
    },
    CausingEntity: causingEntity,
  };
}

describe('getChangeSet', () => {
  it('should answer the changes of every page in camel case', async () => {
    const change = (LogicalResourceId: string) => ({
      Type: 'Resource' as const,
      ResourceChange: { Action: 'Add' as const, LogicalResourceId },
    });
    cloudFormation
      .on(DescribeChangeSetCommand)
      .resolvesOnce({ ...CHANGE_SET, Changes: [change('Queue')], NextToken: 'next' })
      .resolvesOnce({ ...CHANGE_SET, Changes: [change('Topic')] });

    const changeSet = await service.getChangeSet(STACK_ID, CHANGE_SET_ID);

    expect(changeSet.changes).toEqual([
      { type: 'Resource', resourceChange: { action: 'Add', logicalResourceId: 'Queue' } },
      { type: 'Resource', resourceChange: { action: 'Add', logicalResourceId: 'Topic' } },
    ]);
    expect(cloudFormation.commandCalls(DescribeChangeSetCommand)[0]?.args[0].input).toMatchObject({
      IncludePropertyValues: true,
    });
  });

  it('should mask what a NoEcho parameter feeds and keep the other values', async () => {
    cloudFormation.on(DescribeChangeSetCommand).resolves({
      ...CHANGE_SET,
      Changes: [
        {
          Type: 'Resource',
          ResourceChange: {
            LogicalResourceId: 'Limit',
            Details: [
              detail('Value', 'clear-old', 'clear-new'),
              detail('Name', 'limit', 'limit-2'),
              detail('Other', 'clear-old', 'clear-new', 'Password'),
            ],
            BeforeContext: '{"Properties":{"Name":"limit","Value":"clear-old"}}',
            AfterContext: '{"Properties":{"Name":"limit-2","Value":"clear-new"}}',
          },
        },
      ],
    });

    const changeSet = await service.getChangeSet(STACK_ID, CHANGE_SET_ID);

    const text = JSON.stringify(changeSet);
    expect(text).not.toContain('clear-old');
    expect(text).not.toContain('clear-new');
    expect(changeSet.changes[0]).toMatchObject({
      resourceChange: {
        details: [
          { target: { name: 'Value', beforeValue: '****', afterValue: '****' } },
          { target: { name: 'Name', beforeValue: 'limit', afterValue: 'limit-2' } },
          { target: { name: 'Other', beforeValue: '****', afterValue: '****' } },
        ],
        beforeContext: '{"Properties":{"Name":"limit","Value":"****"}}',
        afterContext: '{"Properties":{"Name":"limit-2","Value":"****"}}',
      },
    });
  });

  it('should mask the values that reach another resource through the template', async () => {
    getTemplate.mockResolvedValue({
      body: `${TEMPLATE}  Copy:
    Type: AWS::SSM::Parameter
    Properties:
      Name: copy
      Value: !GetAtt Limit.Value
  Around:
    Type: AWS::SSM::Parameter
    Properties:
      Fn::If:
        - IsLarge
        - {Name: around, Value: !Ref Password}
        - {Name: around, Value: small}
`,
      stages: [],
    });
    const change = (LogicalResourceId: string, Details: ResourceChangeDetail[]) => ({
      Type: 'Resource' as const,
      ResourceChange: {
        LogicalResourceId,
        Details,
        BeforeContext: '{"Properties":{"Name":"same","Value":"clear-old"}}',
        AfterContext: '{"Properties":{"Name":"same","Value":"clear-new"}}',
      },
    });
    cloudFormation.on(DescribeChangeSetCommand).resolves({
      ...CHANGE_SET,
      Changes: [
        change('Copy', [detail('Value', 'clear-old', 'clear-new')]),
        change('Around', [detail('Fn::If', '["IsLarge","clear-old"]', '["IsLarge","clear-new"]')]),
      ],
    });

    const changeSet = await service.getChangeSet(STACK_ID, CHANGE_SET_ID);

    const text = JSON.stringify(changeSet);
    expect(text).not.toContain('clear-old');
    expect(text).not.toContain('clear-new');
    expect(changeSet.changes).toMatchObject([
      { resourceChange: { beforeContext: '{"Properties":{"Name":"same","Value":"****"}}' } },
      { resourceChange: { beforeContext: '{"Properties":{"Name":"****","Value":"****"}}' } },
    ]);
  });

  it.each(['CREATE_PENDING', 'CREATE_IN_PROGRESS'] as const)(
    'should answer no changes and read no template in the status %s',
    async (Status) => {
      getTemplate.mockRejectedValue(new Error('The Processed template is not available'));
      cloudFormation.on(DescribeChangeSetCommand).resolves({
        ...CHANGE_SET,
        Status,
        ExecutionStatus: 'UNAVAILABLE',
        Changes: [{ Type: 'Resource', ResourceChange: { LogicalResourceId: 'Limit' } }],
      });

      const changeSet = await service.getChangeSet(STACK_ID, CHANGE_SET_ID);

      expect(changeSet).toMatchObject({ status: Status, changes: [] });
      expect(getTemplate).not.toHaveBeenCalled();
    },
  );

  it('should not ask for the template of a stack that does not exist yet', async () => {
    describeStack.mockResolvedValue({ ...STACK, StackStatus: 'REVIEW_IN_PROGRESS' });
    cloudFormation.on(DescribeChangeSetCommand).resolves({
      ...CHANGE_SET,
      Changes: [{ Type: 'Resource', ResourceChange: { LogicalResourceId: 'Limit' } }],
    });

    await service.getChangeSet(STACK_ID, CHANGE_SET_ID);

    expect(getTemplate).toHaveBeenCalledTimes(1);
    expect(getTemplate).toHaveBeenCalledWith(
      { stackId: STACK_ID, changeSetId: CHANGE_SET_ID },
      'Processed',
    );
  });

  it('should tell an empty change set from one that failed', async () => {
    cloudFormation.on(DescribeChangeSetCommand).resolves({
      ...CHANGE_SET,
      Status: 'FAILED',
      StatusReason:
        "The submitted information didn't contain changes. Submit different information to create a change set.",
    });

    const changeSet = await service.getChangeSet(STACK_ID, CHANGE_SET_ID);

    expect(changeSet.isEmpty).toBe(true);
    expect(cloudFormation.commandCalls(DescribeEventsCommand)).toHaveLength(0);
  });

  it('should answer why the check of the template failed', async () => {
    cloudFormation.on(DescribeChangeSetCommand).resolves({
      ...CHANGE_SET,
      Status: 'FAILED',
      StatusReason: 'Validation failed with 1 error(s).',
    });
    cloudFormation.on(DescribeEventsCommand).resolves({
      OperationEvents: [
        { EventId: 'a', EventType: 'STACK_EVENT' },
        {
          EventId: 'b',
          EventType: 'VALIDATION_ERROR',
          LogicalResourceId: 'Limit',
          ValidationStatusReason: 'Type must be one of [String]',
        },
      ],
    });

    const changeSet = await service.getChangeSet(STACK_ID, CHANGE_SET_ID);

    expect(changeSet.isEmpty).toBe(false);
    expect(changeSet.validationFailures).toMatchObject([
      { logicalId: 'Limit', reason: 'Type must be one of [String]' },
    ]);
  });
});

describe('createChangeSet', () => {
  const input = { ...SETTINGS, name: 'bigger', includeNestedStacks: true, disableRollback: true };

  const target = { kind: 'existing' as const, stackId: STACK_ID, loaded: LOADED };

  it('should create one for a stack by its name, as the emulator builds names from it', async () => {
    cloudFormation.on(CreateChangeSetCommand).resolves({ Id: CHANGE_SET_ID, StackId: STACK_ID });

    const changeSet = await service.createChangeSet(target, input);

    expect(changeSet).toEqual({ id: CHANGE_SET_ID, stackId: STACK_ID });
    expect(cloudFormation.commandCalls(CreateChangeSetCommand)[0]?.args[0].input).toMatchObject({
      StackName: 'shop',
      ChangeSetType: 'UPDATE',
      ChangeSetName: 'bigger',
      UsePreviousTemplate: true,
      IncludeNestedStacks: true,
      DeploymentConfig: { DisableRollback: true },
      ClientToken: 'token-1',
    });
  });

  it('should refuse a deleted stack, whose name another one can have', async () => {
    describeStack.mockResolvedValue({ ...STACK, StackStatus: 'DELETE_COMPLETE' });

    await expect(
      service.createChangeSet(
        { ...target, loaded: { status: 'DELETE_COMPLETE', updatedTime: null } },
        input,
      ),
    ).rejects.toMatchObject({ name: 'ResourceNotFoundException' });
    expect(cloudFormation.commandCalls(CreateChangeSetCommand)).toHaveLength(0);
  });

  it('should refuse the options of an older state of the stack', async () => {
    describeStack.mockResolvedValue({ ...STACK, LastUpdatedTime: LATER });

    await expect(service.createChangeSet(target, input)).rejects.toMatchObject({
      name: 'ChangedSinceOpened',
    });
    expect(cloudFormation.commandCalls(CreateChangeSetCommand)).toHaveLength(0);
  });

  it('should create one for a new stack', async () => {
    cloudFormation.on(CreateChangeSetCommand).resolves({});

    await service.createChangeSet({ kind: 'new', stackName: 'shop' }, input);

    expect(cloudFormation.commandCalls(CreateChangeSetCommand)[0]?.args[0].input).toMatchObject({
      StackName: 'shop',
      ChangeSetType: 'CREATE',
    });
  });
});

describe('executeChangeSet', () => {
  const input = { retainExceptOnCreate: true, clientRequestToken: 'token-3', loaded: LOADED };

  beforeEach(() => {
    cloudFormation.on(DescribeChangeSetCommand).resolves(CHANGE_SET);
    cloudFormation.on(ExecuteChangeSetCommand).resolves({});
  });

  it('should execute it with its token', async () => {
    await service.executeChangeSet(STACK_ID, CHANGE_SET_ID, input);

    expect(cloudFormation.commandCalls(ExecuteChangeSetCommand)[0]?.args[0].input).toEqual({
      StackName: STACK_ID,
      ChangeSetName: CHANGE_SET_ID,
      RetainExceptOnCreate: true,
      ClientRequestToken: 'token-3',
    });
  });

  it('should refuse one that is older than the last update of the stack', async () => {
    describeStack.mockResolvedValue({ ...STACK, LastUpdatedTime: LATER });

    await expect(
      service.executeChangeSet(STACK_ID, CHANGE_SET_ID, {
        ...input,
        loaded: { status: 'CREATE_COMPLETE', updatedTime: LATER.toISOString() },
      }),
    ).rejects.toMatchObject({
      name: 'ChangedSinceOpened',
      message: expect.stringContaining('Create a new change set') as string,
    });
    expect(cloudFormation.commandCalls(ExecuteChangeSetCommand)).toHaveLength(0);
  });

  it('should refuse when the stack is in another state than the page showed', async () => {
    describeStack.mockResolvedValue({ ...STACK, StackStatus: 'UPDATE_IN_PROGRESS' });

    await expect(service.executeChangeSet(STACK_ID, CHANGE_SET_ID, input)).rejects.toMatchObject({
      name: 'ChangedSinceOpened',
    });
    expect(cloudFormation.commandCalls(ExecuteChangeSetCommand)).toHaveLength(0);
  });
});
