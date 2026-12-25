import {
  GetSMSAttributesCommand,
  GetSMSSandboxAccountStatusCommand,
  SetSMSAttributesCommand,
  SNSClient,
} from '@aws-sdk/client-sns';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import { createTestContext } from '../sns-test-context.js';
import { createSmsRoutes } from './routes.js';

const snsMock = mockClient(SNSClient);
const routes = createSmsRoutes(createTestContext());
const preferences = {
  defaultMessageType: 'Transactional',
  defaultSenderId: 'SHOP',
  monthlySpendLimit: 5,
  deliveryStatusRoleArn: '',
  successSampleRate: 10,
  usageReportBucket: '',
};

function save(body: unknown) {
  return routes.request('/sms-preferences', {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
}

describe('SMS preferences', () => {
  beforeEach(() => {
    snsMock.reset();
  });

  it('should read the preferences with the sandbox status', async () => {
    // Arrange
    snsMock.on(GetSMSAttributesCommand).resolves({ attributes: { MonthlySpendLimit: '1' } });
    snsMock.on(GetSMSSandboxAccountStatusCommand).resolves({ IsInSandbox: true });

    // Act
    const response = await routes.request('/sms-preferences');

    // Assert
    expect(await response.json()).toEqual({
      smsPreferences: {
        isInSandbox: true,
        defaultMessageType: null,
        defaultSenderId: null,
        monthlySpendLimit: '1',
        deliveryStatusRoleArn: null,
        successSampleRate: null,
        usageReportBucket: null,
      },
    });
  });

  it('should send only the preferences of the request, as SNS keeps the others', async () => {
    // Arrange
    snsMock.on(SetSMSAttributesCommand).resolves({});

    // Act
    const response = await save({ monthlySpendLimit: 5, defaultSenderId: '' });

    // Assert
    expect(response.status).toBe(204);
    expect(snsMock.commandCalls(SetSMSAttributesCommand)[0]?.args[0].input.attributes).toEqual({
      MonthlySpendLimit: '5',
      DefaultSenderID: '',
    });
  });

  it('should send every preference, so an empty one is cleared', async () => {
    // Arrange
    snsMock.on(SetSMSAttributesCommand).resolves({});

    // Act
    const response = await save(preferences);

    // Assert
    expect(response.status).toBe(204);
    expect(snsMock.commandCalls(SetSMSAttributesCommand)[0]?.args[0].input.attributes).toEqual({
      DefaultSMSType: 'Transactional',
      DefaultSenderID: 'SHOP',
      MonthlySpendLimit: '5',
      DeliveryStatusIAMRole: '',
      DeliveryStatusSuccessSamplingRate: '10',
      UsageReportS3Bucket: '',
    });
  });

  it.each([
    ['a sender ID of only digits', { ...preferences, defaultSenderId: '12345' }],
    ['a sender ID over 11 characters', { ...preferences, defaultSenderId: 'TOOLONGSENDER' }],
    ['a sample rate over 100', { ...preferences, successSampleRate: 101 }],
    ['a role that is not an ARN', { ...preferences, deliveryStatusRoleArn: 'role' }],
  ])('should refuse %s', async (_case, body) => {
    const response = await save(body);

    expect(response.status).toBe(400);
    expect(snsMock.calls()).toHaveLength(0);
  });
});
