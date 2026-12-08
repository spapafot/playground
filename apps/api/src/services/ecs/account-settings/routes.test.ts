import {
  DeleteAccountSettingCommand,
  ECSClient,
  ListAccountSettingsCommand,
  PutAccountSettingCommand,
} from '@aws-sdk/client-ecs';
import { GetCallerIdentityCommand, STSClient } from '@aws-sdk/client-sts';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import { callRoute, createTestEcsContext, withApiErrors } from '../ecs-test-context.js';
import { createAccountSettingsRoutes } from './routes.js';

const ecsMock = mockClient(ECSClient);
const stsMock = mockClient(STSClient);
const ROOT = 'arn:aws:iam::000000000000:root';
const CALLER = 'arn:aws:iam::000000000000:user/emulator';

function routes() {
  return withApiErrors(createAccountSettingsRoutes(createTestEcsContext()));
}

beforeEach(() => {
  ecsMock.reset();
  stsMock.reset();
});

describe('ECS account settings routes', () => {
  describe('GET /account-settings', () => {
    it('should answer the caller and every effective setting over all pages', async () => {
      // Arrange
      stsMock.on(GetCallerIdentityCommand).resolves({ Arn: CALLER });
      ecsMock
        .on(ListAccountSettingsCommand)
        .resolvesOnce({
          settings: [
            { name: 'awsvpcTrunking', value: 'disabled', principalArn: ROOT, type: 'user' },
          ],
          nextToken: 'page-2',
        })
        .resolvesOnce({
          settings: [{ name: 'containerInsights', value: 'enhanced', principalArn: CALLER }],
        });

      // Act
      const response = await callRoute(routes(), '/account-settings');

      // Assert
      expect(response.status).toBe(200);
      expect(response.body).toEqual({
        accountSettings: {
          principalArn: CALLER,
          settings: [
            { name: 'awsvpcTrunking', value: 'disabled', principalArn: ROOT, type: 'user' },
            { name: 'containerInsights', value: 'enhanced', principalArn: CALLER, type: null },
          ],
        },
      });
      const calls = ecsMock.commandCalls(ListAccountSettingsCommand);
      expect(calls.map((call) => call.args[0].input)).toEqual([
        { effectiveSettings: true, nextToken: undefined },
        { effectiveSettings: true, nextToken: 'page-2' },
      ]);
    });

    it('should still answer the settings when the caller identity is unavailable', async () => {
      stsMock.on(GetCallerIdentityCommand).rejects(new Error('STS down'));
      ecsMock.on(ListAccountSettingsCommand).resolves({ settings: [] });

      const response = await callRoute(routes(), '/account-settings');

      expect(response.status).toBe(200);
      expect(response.body).toEqual({ accountSettings: { principalArn: null, settings: [] } });
    });
  });

  describe('PUT /account-settings', () => {
    it('should put each changed setting in order and answer 204', async () => {
      ecsMock.on(PutAccountSettingCommand).resolves({});

      const response = await callRoute(routes(), '/account-settings', 'PUT', {
        settings: [
          { name: 'containerInsights', value: 'enhanced' },
          { name: 'fargateTaskRetirementWaitPeriod', value: '14' },
        ],
      });

      expect(response.status).toBe(204);
      expect(
        ecsMock.commandCalls(PutAccountSettingCommand).map((call) => call.args[0].input),
      ).toEqual([
        { name: 'containerInsights', value: 'enhanced' },
        { name: 'fargateTaskRetirementWaitPeriod', value: '14' },
      ]);
    });

    it.each([
      ['no change', { settings: [] }],
      [
        'a value the setting does not take',
        { settings: [{ name: 'awsvpcTrunking', value: 'enhanced' }] },
      ],
      [
        'a wait period of 3 days',
        { settings: [{ name: 'fargateTaskRetirementWaitPeriod', value: '3' }] },
      ],
      [
        'the read-only GuardDuty setting',
        { settings: [{ name: 'guardDutyActivate', value: 'enabled' }] },
      ],
      [
        'a long ARN format setting',
        { settings: [{ name: 'serviceLongArnFormat', value: 'disabled' }] },
      ],
    ])('should refuse %s', async (_label, body) => {
      const response = await callRoute(routes(), '/account-settings', 'PUT', body);

      expect(response.status).toBe(400);
      expect(ecsMock.commandCalls(PutAccountSettingCommand)).toHaveLength(0);
    });
  });

  describe('DELETE /account-settings/:name', () => {
    it('should delete the caller value of the setting and answer 204', async () => {
      ecsMock.on(DeleteAccountSettingCommand).resolves({});

      const response = await callRoute(routes(), '/account-settings/containerInsights', 'DELETE');

      expect(response.status).toBe(204);
      expect(ecsMock.commandCalls(DeleteAccountSettingCommand)[0]?.args[0].input).toEqual({
        name: 'containerInsights',
      });
    });

    it('should refuse a setting the page does not change', async () => {
      const response = await callRoute(routes(), '/account-settings/guardDutyActivate', 'DELETE');

      expect(response.status).toBe(400);
    });
  });
});
