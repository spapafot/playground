import {
  CognitoIdentityProviderClient,
  DescribeRiskConfigurationCommand,
  DescribeUserPoolCommand,
  GetLogDeliveryConfigurationCommand,
  type LogConfigurationType,
  SetLogDeliveryConfigurationCommand,
  SetRiskConfigurationCommand,
  UpdateUserPoolCommand,
  type UserPoolType,
} from '@aws-sdk/client-cognito-identity-provider';
import {
  AssociateWebACLCommand,
  DisassociateWebACLCommand,
  WAFV2Client,
} from '@aws-sdk/client-wafv2';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import type { CognitoContext } from '../cognito-context.js';
import { createSecurityRoutes } from './routes.js';

const HTTP_NO_CONTENT = 204;
const HTTP_BAD_REQUEST = 400;
const POOL_ID = 'us-east-1_abc123';
const POOL_PATH = `/user-pools/${POOL_ID}`;
const POOL_ARN = `arn:aws:cognito-idp:us-east-1:000000000000:userpool/${POOL_ID}`;
const WEB_ACL_ARN = 'arn:aws:wafv2:us-east-1:000000000000:regional/webacl/lc-cog/1';
const LOG_GROUP_ARN = 'arn:aws:logs:us-east-1:000000000000:log-group:/aws/vendedlogs/lc-cog';

const cognitoMock = mockClient(CognitoIdentityProviderClient);
const wafMock = mockClient(WAFV2Client);
const cognito = new CognitoIdentityProviderClient({ region: 'us-east-1' });
const wafv2 = new WAFV2Client({ region: 'us-east-1' });
const routes = createSecurityRoutes({
  cognito: () => cognito,
  wafv2: () => wafv2,
} as unknown as CognitoContext);

async function send(method: string, path: string, body: unknown): Promise<number> {
  const response = await routes.request(`${POOL_PATH}/${path}`, {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  return response.status;
}

function mockPool(pool: Partial<UserPoolType> = {}): void {
  cognitoMock.on(DescribeUserPoolCommand).resolves({
    UserPool: { Id: POOL_ID, Name: 'lc-cog-pool', Arn: POOL_ARN, MfaConfiguration: 'OFF', ...pool },
  });
  cognitoMock.on(UpdateUserPoolCommand).resolves({});
}

beforeEach(() => {
  cognitoMock.reset();
  wafMock.reset();
  wafMock.onAnyCommand().resolves({});
});

describe('PUT /web-acl', () => {
  it('should associate a web ACL with the ARN of the pool, and take it off for null', async () => {
    mockPool();

    const statuses = [
      await send('PUT', 'web-acl', { webAclArn: WEB_ACL_ARN }),
      await send('PUT', 'web-acl', { webAclArn: null }),
    ];

    expect(statuses).toEqual([HTTP_NO_CONTENT, HTTP_NO_CONTENT]);
    expect(wafMock.commandCalls(AssociateWebACLCommand)[0]?.args[0].input).toEqual({
      ResourceArn: POOL_ARN,
      WebACLArn: WEB_ACL_ARN,
    });
    expect(wafMock.commandCalls(DisassociateWebACLCommand)[0]?.args[0].input).toEqual({
      ResourceArn: POOL_ARN,
    });
  });
});

describe('PUT /threat-protection', () => {
  it('should change one mode and keep the other', async () => {
    mockPool({
      UserPoolAddOns: {
        AdvancedSecurityMode: 'AUDIT',
        AdvancedSecurityAdditionalFlows: { CustomAuthMode: 'AUDIT' },
      },
    });

    await send('PUT', 'threat-protection', { standardAuthMode: 'ENFORCED' });

    expect(
      cognitoMock.commandCalls(UpdateUserPoolCommand)[0]?.args[0].input.UserPoolAddOns,
    ).toEqual({
      AdvancedSecurityMode: 'ENFORCED',
      AdvancedSecurityAdditionalFlows: { CustomAuthMode: 'AUDIT' },
    });
  });
});

describe('PUT /encryption', () => {
  it('should send the key only for a customer managed key', async () => {
    mockPool();
    const kmsKeyArn = 'arn:aws:kms:us-east-1:000000000000:key/1234';

    await send('PUT', 'encryption', { keyType: 'CUSTOMER_MANAGED_KEY', kmsKeyArn });
    await send('PUT', 'encryption', { keyType: 'AWS_OWNED_KEY' });

    const sent = cognitoMock.commandCalls(UpdateUserPoolCommand);
    expect(sent.map((call) => call.args[0].input.KeyConfiguration)).toEqual([
      { KeyType: 'CUSTOMER_MANAGED_KEY', KmsKeyArn: kmsKeyArn },
      { KeyType: 'AWS_OWNED_KEY', KmsKeyArn: undefined },
    ]);
  });
});

describe('PUT /user-activity-logs', () => {
  const messageLogs: LogConfigurationType = {
    EventSource: 'userNotification',
    LogLevel: 'ERROR',
    CloudWatchLogsConfiguration: { LogGroupArn: LOG_GROUP_ARN },
  };

  it('should keep the logs about messages, which the console does not show', async () => {
    cognitoMock.on(GetLogDeliveryConfigurationCommand).resolves({
      LogDeliveryConfiguration: {
        UserPoolId: POOL_ID,
        LogConfigurations: [
          messageLogs,
          { ...messageLogs, EventSource: 'userAuthEvents', LogLevel: 'INFO' },
        ],
      },
    });
    cognitoMock.on(SetLogDeliveryConfigurationCommand).resolves({});
    const destination = { type: 'S3_BUCKET', arn: 'arn:aws:s3:::lc-cog-logs' };

    await send('PUT', 'user-activity-logs', { destination });
    await send('PUT', 'user-activity-logs', { destination: null });

    const sent = cognitoMock.commandCalls(SetLogDeliveryConfigurationCommand);
    expect(sent.map((call) => call.args[0].input.LogConfigurations)).toEqual([
      [
        messageLogs,
        {
          EventSource: 'userAuthEvents',
          LogLevel: 'INFO',
          S3Configuration: { BucketArn: destination.arn },
        },
      ],
      [messageLogs],
    ]);
  });
});

describe('PATCH /risk-settings', () => {
  it.each([
    ['a word', ['everywhere']],
    ['an address without a prefix', ['192.0.2.1']],
    ['a prefix that is too long', ['192.0.2.0/33']],
  ])('should refuse %s as an IP range, which the emulator accepts', async (_title, ranges) => {
    expect(await send('PATCH', 'risk-settings', { blockedIpRanges: ranges })).toBe(
      HTTP_BAD_REQUEST,
    );
  });

  it('should keep a stored range that is none', async () => {
    cognitoMock.on(DescribeRiskConfigurationCommand).resolves({});
    const body = {
      blockedIpRanges: ['everywhere', '192.0.2.0/24'],
      loaded: { blockedIpRanges: ['everywhere'] },
    };

    expect(await send('PATCH', 'risk-settings', body)).toBe(HTTP_NO_CONTENT);
  });

  it('should take IPv4 and IPv6 ranges for one app client', async () => {
    cognitoMock.on(DescribeRiskConfigurationCommand).resolves({});
    const blockedIpRanges = ['192.0.2.0/24', '2001:db8::/32'];

    const status = await send('PATCH', 'app-clients/client1/risk-settings', { blockedIpRanges });

    expect(status).toBe(HTTP_NO_CONTENT);
    expect(cognitoMock.commandCalls(SetRiskConfigurationCommand)[0]?.args[0].input).toMatchObject({
      ClientId: 'client1',
      RiskExceptionConfiguration: { BlockedIPRangeList: blockedIpRanges },
    });
  });
});
