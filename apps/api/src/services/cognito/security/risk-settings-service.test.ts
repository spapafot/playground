import {
  type AccountTakeoverActionType,
  CognitoIdentityProviderClient,
  DescribeRiskConfigurationCommand,
  type RiskConfigurationType,
  SetRiskConfigurationCommand,
} from '@aws-sdk/client-cognito-identity-provider';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import { getRiskSettings, toRiskSettings, updateRiskSettings } from './risk-settings-service.js';

const POOL_ID = 'us-east-1_abc123';
const SCOPE = { userPoolId: POOL_ID };
const SES_IDENTITY_ARN = 'arn:aws:ses:us-east-1:000000000000:identity/example.com';

const cognitoMock = mockClient(CognitoIdentityProviderClient);
const client = new CognitoIdentityProviderClient({ region: 'us-east-1' });

const RISK: RiskConfigurationType = {
  UserPoolId: POOL_ID,
  CompromisedCredentialsRiskConfiguration: {
    EventFilter: ['SIGN_IN'],
    Actions: { EventAction: 'BLOCK' },
  },
  AccountTakeoverRiskConfiguration: {
    Actions: {
      LowAction: undefined,
      MediumAction: { EventAction: 'MFA_IF_CONFIGURED', Notify: false },
      HighAction: { EventAction: 'BLOCK', Notify: true },
    },
    NotifyConfiguration: {
      SourceArn: SES_IDENTITY_ARN,
      From: 'security@example.com',
      ReplyTo: undefined,
      BlockEmail: { Subject: 'Blocked', HtmlBody: '<b>Blocked</b>', TextBody: undefined },
      MfaEmail: undefined,
      NoActionEmail: undefined,
    },
  },
  RiskExceptionConfiguration: {
    SkippedIPRangeList: ['198.51.100.0/24'],
    BlockedIPRangeList: ['203.0.113.0/24'],
  },
};

function sentInput() {
  return cognitoMock.commandCalls(SetRiskConfigurationCommand)[0]?.args[0].input;
}

beforeEach(() => {
  cognitoMock.reset();
  cognitoMock.on(SetRiskConfigurationCommand).resolves({});
});

describe('toRiskSettings', () => {
  it('should read a configuration without an event filter as one for every event', () => {
    const settings = toRiskSettings({
      CompromisedCredentialsRiskConfiguration: { Actions: { EventAction: 'BLOCK' } },
    });

    expect(settings.compromisedCredentials).toEqual({
      action: 'BLOCK',
      events: ['SIGN_IN', 'SIGN_UP', 'PASSWORD_CHANGE'],
    });
  });
});

describe('getRiskSettings', () => {
  it('should answer null without a configuration', async () => {
    cognitoMock.on(DescribeRiskConfigurationCommand).resolves({});

    expect(await getRiskSettings(client, SCOPE)).toBeNull();
  });
});

describe('updateRiskSettings', () => {
  const LOADED = toRiskSettings(RISK);

  function mockStored(risk: RiskConfigurationType): void {
    cognitoMock.on(DescribeRiskConfigurationCommand).resolves({ RiskConfiguration: risk });
  }

  it('should send the settings that did not change as they are stored', async () => {
    // Parts that toRiskSettings fills in must not become part of the configuration
    const stored: RiskConfigurationType = {
      CompromisedCredentialsRiskConfiguration: { Actions: { EventAction: 'BLOCK' } },
      AccountTakeoverRiskConfiguration: {
        Actions: { HighAction: { EventAction: 'BLOCK' } as AccountTakeoverActionType },
        NotifyConfiguration: { SourceArn: SES_IDENTITY_ARN },
      },
    };
    mockStored(stored);

    await updateRiskSettings(client, SCOPE, { blockedIpRanges: ['192.0.2.0/24'] });

    expect(sentInput()).toEqual({
      UserPoolId: POOL_ID,
      ClientId: undefined,
      ...stored,
      RiskExceptionConfiguration: {
        SkippedIPRangeList: [],
        BlockedIPRangeList: ['192.0.2.0/24'],
      },
    });
  });

  it('should change one risk level and keep the others and the notification', async () => {
    mockStored(RISK);
    const lowRisk = { action: 'NO_ACTION', notify: false } as const;

    await updateRiskSettings(client, SCOPE, { lowRisk }, LOADED);

    expect(sentInput()).toEqual({
      ...RISK,
      ClientId: undefined,
      AccountTakeoverRiskConfiguration: {
        ...RISK.AccountTakeoverRiskConfiguration,
        Actions: {
          ...RISK.AccountTakeoverRiskConfiguration?.Actions,
          LowAction: { EventAction: 'NO_ACTION', Notify: false },
        },
      },
    });
  });

  it('should refuse a risk level whose other half changed elsewhere', async () => {
    mockStored(RISK);
    const loaded = { ...LOADED, highRisk: { action: 'MFA_REQUIRED', notify: true } as const };

    const save = updateRiskSettings(
      client,
      SCOPE,
      { highRisk: { action: 'MFA_REQUIRED', notify: false } },
      loaded,
    );

    await expect(save).rejects.toMatchObject({ name: 'ChangedSinceOpened' });
    expect(cognitoMock.commandCalls(SetRiskConfigurationCommand)).toHaveLength(0);
  });

  it('should refuse a risk level when another part of the responses changed elsewhere', async () => {
    mockStored(RISK);
    const loaded = { ...LOADED, notification: null };

    const save = updateRiskSettings(client, SCOPE, { mediumRisk: null }, loaded);

    await expect(save).rejects.toMatchObject({ name: 'ChangedSinceOpened' });
    expect(cognitoMock.commandCalls(SetRiskConfigurationCommand)).toHaveLength(0);
  });

  it('should save next to a change elsewhere of another unit', async () => {
    mockStored(RISK);
    const loaded = { ...LOADED, compromisedCredentials: null };

    await updateRiskSettings(client, SCOPE, { mediumRisk: null }, loaded);

    expect(sentInput()?.AccountTakeoverRiskConfiguration).toEqual({
      Actions: { ...RISK.AccountTakeoverRiskConfiguration?.Actions, MediumAction: undefined },
      NotifyConfiguration: RISK.AccountTakeoverRiskConfiguration?.NotifyConfiguration,
    });
  });

  it('should keep an IP range that was added elsewhere since the form was opened', async () => {
    mockStored(RISK);

    await updateRiskSettings(
      client,
      SCOPE,
      { blockedIpRanges: ['192.0.2.0/24'] },
      { blockedIpRanges: [] },
    );

    expect(sentInput()?.RiskExceptionConfiguration).toEqual({
      SkippedIPRangeList: ['198.51.100.0/24'],
      BlockedIPRangeList: ['203.0.113.0/24', '192.0.2.0/24'],
    });
  });

  it('should leave out the parts that have no setting any more', async () => {
    mockStored(RISK);

    await updateRiskSettings(client, SCOPE, {
      compromisedCredentials: null,
      lowRisk: null,
      mediumRisk: null,
      highRisk: null,
      notification: null,
      allowedIpRanges: [],
      blockedIpRanges: [],
    });

    expect(sentInput()).toEqual({ UserPoolId: POOL_ID, ClientId: undefined });
  });
});
