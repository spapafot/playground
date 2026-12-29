import {
  GetServiceSettingCommand,
  SSMClient,
  UpdateServiceSettingCommand,
} from '@aws-sdk/client-ssm';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import { createSettingsService } from './settings-service.js';

const TIER_ID = '/ssm/parameter-store/default-parameter-tier';
const THROUGHPUT_ID = '/ssm/parameter-store/high-throughput-enabled';

const ssmMock = mockClient(SSMClient);
const service = createSettingsService({
  getClient: () => new SSMClient({ region: 'us-east-1' }),
});

beforeEach(() => {
  ssmMock.reset();
});

describe('getSettings', () => {
  it('should read both settings', async () => {
    // Arrange
    ssmMock
      .on(GetServiceSettingCommand, { SettingId: TIER_ID })
      .resolves({ ServiceSetting: { SettingValue: 'Advanced' } })
      .on(GetServiceSettingCommand, { SettingId: THROUGHPUT_ID })
      .resolves({ ServiceSetting: { SettingValue: 'true' } });

    // Act and Assert
    expect(await service.getSettings()).toEqual({ defaultTier: 'Advanced', highThroughput: true });
  });
});

describe('updateSettings', () => {
  it('should write only the given setting', async () => {
    // Arrange
    ssmMock.on(UpdateServiceSettingCommand).resolves({});

    // Act
    await service.updateSettings({ highThroughput: false });

    // Assert
    const calls = ssmMock.commandCalls(UpdateServiceSettingCommand);
    expect(calls.map((call) => call.args[0].input)).toEqual([
      { SettingId: THROUGHPUT_ID, SettingValue: 'false' },
    ]);
  });
});
