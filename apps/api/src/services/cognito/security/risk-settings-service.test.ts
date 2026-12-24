import {
  CognitoIdentityProviderClient,
  DescribeRiskConfigurationCommand,
  type RiskConfigurationType,
  SetRiskConfigurationCommand,
} from '@aws-sdk/client-cognito-identity-provider';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import {
  getRiskSettings,
  toRiskSettings,
  toSetRiskConfigurationInput,
  updateRiskSettings,
} from './risk-settings-service.js';

const POOL_ID = 'us-east-1_abc123';
const SCOPE = { userPoolId: POOL_ID };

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
      SourceArn: 'arn:aws:ses:us-east-1:000000000000:identity/example.com',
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
  it('should keep every setting on the way through', () => {
    const input = toSetRiskConfigurationInput(SCOPE, toRiskSettings(RISK));

    expect(input).toEqual({ ...RISK, ClientId: undefined });
  });

  it('should read a configuration without an event filter as one for every event', () => {
    const settings = toRiskSettings({
      CompromisedCredentialsRiskConfiguration: { Actions: { EventAction: 'BLOCK' } },
    });

    expect(settings.compromisedCredentialsEvents).toEqual([
      'SIGN_IN',
      'SIGN_UP',
      'PASSWORD_CHANGE',
    ]);
  });
});

describe('getRiskSettings', () => {
  it('should answer null without a configuration', async () => {
    cognitoMock.on(DescribeRiskConfigurationCommand).resolves({});

    expect(await getRiskSettings(client, SCOPE)).toBeNull();
  });
});

describe('updateRiskSettings', () => {
  it('should send the parts that did not change along, which Cognito clears otherwise', async () => {
    cognitoMock.on(DescribeRiskConfigurationCommand).resolves({ RiskConfiguration: RISK });

    await updateRiskSettings(client, SCOPE, { lowRisk: { action: 'NO_ACTION', notify: false } });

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

  it('should keep an IP range that was added elsewhere since the form was opened', async () => {
    cognitoMock.on(DescribeRiskConfigurationCommand).resolves({ RiskConfiguration: RISK });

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

  it('should leave out a part without a setting', async () => {
    cognitoMock.on(DescribeRiskConfigurationCommand).resolves({ RiskConfiguration: RISK });

    await updateRiskSettings(client, SCOPE, { allowedIpRanges: [], blockedIpRanges: [] });

    expect(sentInput()?.RiskExceptionConfiguration).toBeUndefined();
  });
});
