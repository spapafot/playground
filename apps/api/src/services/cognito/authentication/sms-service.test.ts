import {
  CognitoIdentityProviderClient,
  DescribeUserPoolCommand,
  type SmsConfigurationType,
  UpdateUserPoolCommand,
  type UserPoolType,
} from '@aws-sdk/client-cognito-identity-provider';
import {
  CreateRoleCommand,
  DeleteRoleCommand,
  DeleteRolePolicyCommand,
  IAMClient,
  PutRolePolicyCommand,
} from '@aws-sdk/client-iam';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import type { CognitoContext } from '../cognito-context.js';
import { setSmsConfiguration, smsRoleTrustPolicy, toSmsConfiguration } from './sms-service.js';

const POOL_ID = 'us-east-1_abc123';
const ROLE_ARN = 'arn:aws:iam::000000000000:role/lc-cog-auth-sms';
const credentials = { accessKeyId: 'key', secretAccessKey: 'secret' };
const cognitoMock = mockClient(CognitoIdentityProviderClient);
const iamMock = mockClient(IAMClient);
const client = new CognitoIdentityProviderClient({ region: 'us-east-1', credentials });
const iamClient = new IAMClient({ region: 'us-east-1', credentials });
const context = {
  cognito: () => client,
  iam: () => iamClient,
  emulatorEndpoint: 'https://127.0.0.1:9297',
} as unknown as CognitoContext;

function mockPool(overrides: Partial<UserPoolType> = {}): void {
  cognitoMock.on(DescribeUserPoolCommand).resolves({
    UserPool: { Id: POOL_ID, Name: 'lc-cog-auth-pool', MfaConfiguration: 'OFF', ...overrides },
  });
}

function sentUpdate() {
  return cognitoMock.commandCalls(UpdateUserPoolCommand)[0]?.args[0].input;
}

beforeEach(() => {
  cognitoMock.reset();
  iamMock.reset();
});

describe('toSmsConfiguration', () => {
  const sns: SmsConfigurationType = {
    SnsCallerArn: ROLE_ARN,
    ExternalId: 'lc-ext',
    SnsRegion: 'eu-west-1',
  };
  const eums: SmsConfigurationType = {
    EumsSms: {
      CallerArn: ROLE_ARN,
      ExternalId: 'lc-ext',
      OriginationIdentity: '+12065550100',
      ConfigurationSetName: 'set',
      Region: 'us-east-1',
    },
  };

  it('should change and clear only the given settings of End User Messaging SMS', () => {
    expect(
      toSmsConfiguration({ originationIdentity: null, indiaEntityId: '123' }, eums).EumsSms,
    ).toEqual({
      CallerArn: ROLE_ARN,
      ExternalId: 'lc-ext',
      OriginationIdentity: undefined,
      ConfigurationSetName: 'set',
      InEntityId: '123',
      Region: 'us-east-1',
    });
  });

  it('should keep only the role and its external ID on a switch to End User Messaging SMS', () => {
    expect(
      toSmsConfiguration({ sendingService: 'EUMS_SMS', configurationSet: 'set' }, sns),
    ).toEqual({
      EumsSms: { CallerArn: ROLE_ARN, ExternalId: 'lc-ext', ConfigurationSetName: 'set' },
    });
  });

  it('should keep only the role and its external ID on a switch to Amazon SNS', () => {
    expect(toSmsConfiguration({ sendingService: 'SNS', snsRegion: 'us-east-1' }, eums)).toEqual({
      SnsCallerArn: ROLE_ARN,
      ExternalId: 'lc-ext',
      SnsRegion: 'us-east-1',
    });
  });

  it('should refuse a configuration without a role', () => {
    expect(() => toSmsConfiguration({ externalId: 'lc-ext' })).toThrow('needs an IAM role');
  });
});

describe('setSmsConfiguration', () => {
  it('should save an existing role with its external ID', async () => {
    mockPool();
    cognitoMock.on(UpdateUserPoolCommand).resolves({});

    await setSmsConfiguration(context, POOL_ID, {
      role: { type: 'existing', arn: ROLE_ARN },
      externalId: 'lc-ext',
      snsRegion: 'us-east-1',
    });

    expect(iamMock.commandCalls(CreateRoleCommand)).toHaveLength(0);
    expect(sentUpdate()?.SmsConfiguration).toEqual({
      SnsCallerArn: ROLE_ARN,
      ExternalId: 'lc-ext',
      SnsRegion: 'us-east-1',
    });
  });

  it('should create a role that Cognito can assume with the external ID', async () => {
    // Arrange
    mockPool();
    cognitoMock.on(UpdateUserPoolCommand).resolves({});
    iamMock.on(CreateRoleCommand).resolves({
      Role: {
        RoleName: 'lc-cog-auth-new',
        Arn: ROLE_ARN,
        Path: '/',
        RoleId: 'AROA1',
        CreateDate: new Date(),
      },
    });
    iamMock.on(PutRolePolicyCommand).resolves({});

    // Act
    await setSmsConfiguration(context, POOL_ID, {
      role: { type: 'new', name: 'lc-cog-auth-new' },
      externalId: 'lc-ext',
      snsRegion: 'us-east-1',
    });

    // Assert
    const createRole = iamMock.commandCalls(CreateRoleCommand)[0]?.args[0].input;
    expect(createRole?.RoleName).toBe('lc-cog-auth-new');
    expect(JSON.parse(createRole?.AssumeRolePolicyDocument ?? '{}')).toEqual(
      JSON.parse(smsRoleTrustPolicy('lc-ext')),
    );
    expect(JSON.parse(smsRoleTrustPolicy('lc-ext')).Statement[0]).toMatchObject({
      Principal: { Service: 'cognito-idp.amazonaws.com' },
      Condition: { StringEquals: { 'sts:ExternalId': 'lc-ext' } },
    });
    const policy = iamMock.commandCalls(PutRolePolicyCommand)[0]?.args[0].input;
    expect(policy?.PolicyName).toBe('CognitoSnsPublish');
    expect(JSON.parse(policy?.PolicyDocument ?? '{}').Statement[0]).toMatchObject({
      Action: 'sns:Publish',
      Resource: '*',
    });
    expect(sentUpdate()?.SmsConfiguration?.SnsCallerArn).toBe(ROLE_ARN);
  });

  it('should delete the new role and report the error when the pool update fails', async () => {
    mockPool();
    const failure = Object.assign(new Error('Role does not have a trust relationship'), {
      name: 'InvalidSmsRoleTrustRelationshipException',
    });
    cognitoMock.on(UpdateUserPoolCommand).rejects(failure);
    iamMock.on(CreateRoleCommand).resolves({
      Role: { RoleName: 'r', Arn: ROLE_ARN, Path: '/', RoleId: 'AROA1', CreateDate: new Date() },
    });
    iamMock.on(PutRolePolicyCommand).resolves({});
    iamMock.on(DeleteRolePolicyCommand).resolves({});
    iamMock.on(DeleteRoleCommand).resolves({});

    const save = setSmsConfiguration(context, POOL_ID, {
      role: { type: 'new', name: 'lc-cog-auth-new' },
      externalId: 'lc-ext',
      snsRegion: 'us-east-1',
    });

    await expect(save).rejects.toThrow('Role does not have a trust relationship');
    expect(iamMock.commandCalls(DeleteRoleCommand)[0]?.args[0].input).toEqual({
      RoleName: 'lc-cog-auth-new',
    });
  });
});

describe('setSmsConfiguration with a stored configuration', () => {
  const stored = { SnsCallerArn: ROLE_ARN, ExternalId: 'lc-ext', SnsRegion: 'eu-west-1' };
  const newRole = {
    Role: { RoleName: 'r', Arn: ROLE_ARN, Path: '/', RoleId: 'AROA1', CreateDate: new Date() },
  };

  it('should change the external ID and keep the role and the Region', async () => {
    mockPool({ SmsConfiguration: stored });
    cognitoMock.on(UpdateUserPoolCommand).resolves({});

    await setSmsConfiguration(context, POOL_ID, { externalId: 'other' });

    expect(sentUpdate()?.SmsConfiguration).toEqual({ ...stored, ExternalId: 'other' });
  });

  it('should let a new role trust the stored external ID', async () => {
    mockPool({ SmsConfiguration: stored });
    cognitoMock.on(UpdateUserPoolCommand).resolves({});
    iamMock.on(CreateRoleCommand).resolves(newRole);
    iamMock.on(PutRolePolicyCommand).resolves({});

    await setSmsConfiguration(context, POOL_ID, { role: { type: 'new', name: 'r' } });

    const createRole = iamMock.commandCalls(CreateRoleCommand)[0]?.args[0].input;
    expect(createRole?.AssumeRolePolicyDocument).toBe(smsRoleTrustPolicy('lc-ext'));
    expect(sentUpdate()?.SmsConfiguration).toEqual(stored);
  });

  it('should allow a new role to send with End User Messaging SMS', async () => {
    mockPool({ SmsConfiguration: stored });
    cognitoMock.on(UpdateUserPoolCommand).resolves({});
    iamMock.on(CreateRoleCommand).resolves(newRole);
    iamMock.on(PutRolePolicyCommand).resolves({});

    await setSmsConfiguration(context, POOL_ID, {
      sendingService: 'EUMS_SMS',
      role: { type: 'new', name: 'r' },
    });

    const policy = iamMock.commandCalls(PutRolePolicyCommand)[0]?.args[0].input;
    expect(policy?.PolicyDocument).toContain('sms-voice:SendTextMessage');
    expect(sentUpdate()?.SmsConfiguration).toEqual({
      EumsSms: { CallerArn: ROLE_ARN, ExternalId: 'lc-ext' },
    });
  });

  const opened = {
    sendingService: 'SNS',
    roleArn: ROLE_ARN,
    externalId: 'lc-ext',
    snsRegion: 'eu-west-1',
    originationIdentity: null,
    configurationSet: null,
    indiaEntityId: null,
    indiaTemplateId: null,
  };

  it.each([
    ['another service', { ...opened, sendingService: 'EUMS_SMS' }],
    ['another role', { ...opened, roleArn: `${ROLE_ARN}-2` }],
    ['another external ID', { ...opened, externalId: 'other' }],
    ['no configuration', null],
  ])(
    'should refuse a form that was opened with %s, before it creates a role',
    async (_case, loaded) => {
      mockPool({ SmsConfiguration: stored });

      const save = setSmsConfiguration(
        context,
        POOL_ID,
        { role: { type: 'new', name: 'r' } },
        loaded,
      );

      await expect(save).rejects.toMatchObject({ name: 'ChangedSinceOpened' });
      expect(iamMock.calls()).toHaveLength(0);
      expect(cognitoMock.commandCalls(UpdateUserPoolCommand)).toHaveLength(0);
    },
  );

  it('should save when the configuration is still the one of the form', async () => {
    mockPool({ SmsConfiguration: stored });

    await setSmsConfiguration(context, POOL_ID, { externalId: 'other' }, opened);

    expect(sentUpdate()?.SmsConfiguration).toEqual({ ...stored, ExternalId: 'other' });
  });

  it('should delete the new role when its policy fails', async () => {
    mockPool();
    iamMock.on(CreateRoleCommand).resolves(newRole);
    iamMock.on(PutRolePolicyCommand).rejects(new Error('Policy refused'));
    iamMock.on(DeleteRoleCommand).resolves({});

    const save = setSmsConfiguration(context, POOL_ID, {
      role: { type: 'new', name: 'lc-cog-auth-new' },
      externalId: 'lc-ext',
    });

    await expect(save).rejects.toThrow('Policy refused');
    expect(iamMock.commandCalls(DeleteRoleCommand)[0]?.args[0].input).toEqual({
      RoleName: 'lc-cog-auth-new',
    });
    expect(cognitoMock.commandCalls(UpdateUserPoolCommand)).toHaveLength(0);
  });
});
