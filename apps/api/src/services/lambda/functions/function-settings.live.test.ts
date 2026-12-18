import { CreateKeyCommand, KMSClient, ScheduleKeyDeletionCommand } from '@aws-sdk/client-kms';
import { afterAll, expect, it } from 'vitest';
import { describeLive } from '../../../test/live-emulator.js';
import type { CodeSigningConfig } from '../code-signing/code-signing-service.js';
import type { ExecutionRole } from '../execution-role/role-document-service.js';
import { createLambdaLiveContext, LIVE_TEST_TIMEOUT_MS } from '../lambda-live-context.js';
import type { FunctionDetail } from './function-mappers.js';

const live = createLambdaLiveContext();
const MIN_KEY_DELETION_DAYS = 7;
const PROFILE_VERSION_ARN =
  'arn:aws:signer:us-east-1:000000000000:/signing-profiles/lc_lam_profile/a1B2c3D4e5';
const LOG_CODE = "export const handler = async () => { console.warn('careful'); return 'ok'; };\n";

afterAll(live.cleanUp, LIVE_TEST_TIMEOUT_MS);

async function saveSettings(
  functionName: string,
  settings: Record<string, unknown>,
): Promise<FunctionDetail> {
  const body = await live.expectOk<{ function: FunctionDetail }>(
    `/lambda/functions/${functionName}/configuration`,
    'PATCH',
    settings,
  );
  return body.function;
}

describeLive('Lambda function settings against the emulator', () => {
  it(
    'should join a VPC and leave it again',
    async () => {
      // Arrange
      const functionName = await live.createFunction();
      const { subnets } = await live.expectOk<{ subnets: { subnetId: string; vpcId: string }[] }>(
        '/ec2/network/subnets',
      );
      const { securityGroups } = await live.expectOk<{
        securityGroups: { groupId: string; vpcId: string }[];
      }>('/ec2/network/security-groups');
      const subnet = subnets[0];
      const group = securityGroups.find((item) => item.vpcId === subnet?.vpcId);

      // Act
      const joined = await saveSettings(functionName, {
        vpc: { subnetIds: [subnet?.subnetId], securityGroupIds: [group?.groupId] },
      });
      const left = await saveSettings(functionName, { vpc: null });

      // Assert
      expect(joined.vpc).toEqual({
        vpcId: subnet?.vpcId,
        subnetIds: [subnet?.subnetId],
        securityGroupIds: [group?.groupId],
      });
      expect(left.vpc).toBeNull();
    },
    LIVE_TEST_TIMEOUT_MS,
  );

  it(
    'should give the role of an existing function access to the VPC it joins',
    async () => {
      // Arrange: a role with only the basic Lambda permissions can't create network interfaces
      const functionName = await live.createFunction({ newRole: true });
      const { subnets } = await live.expectOk<{ subnets: { subnetId: string; vpcId: string }[] }>(
        '/ec2/network/subnets',
      );
      const { securityGroups } = await live.expectOk<{
        securityGroups: { groupId: string; vpcId: string }[];
      }>('/ec2/network/security-groups');
      const subnet = subnets[0];
      const group = securityGroups.find((item) => item.vpcId === subnet?.vpcId);

      // Act
      const joined = await saveSettings(functionName, {
        vpc: { subnetIds: [subnet?.subnetId], securityGroupIds: [group?.groupId] },
      });

      // Assert
      expect(joined.vpc).toMatchObject({ vpcId: subnet?.vpcId, subnetIds: [subnet?.subnetId] });
    },
    LIVE_TEST_TIMEOUT_MS,
  );

  it(
    'should encrypt the environment variables with a customer managed key',
    async () => {
      // Arrange
      const functionName = await live.createFunction();
      const kms = live.client('kms', (config) => new KMSClient(config));
      const { KeyMetadata: key } = await kms.send(
        new CreateKeyCommand({ Description: live.uniqueName() }),
      );
      live.onCleanUp(() =>
        kms.send(
          new ScheduleKeyDeletionCommand({
            KeyId: key?.KeyId,
            PendingWindowInDays: MIN_KEY_DELETION_DAYS,
          }),
        ),
      );

      // Act
      const encrypted = await saveSettings(functionName, {
        environment: { STAGE: 'dev' },
        kmsKeyArn: key?.Arn,
      });
      const defaultKey = await saveSettings(functionName, { kmsKeyArn: null });

      // Assert
      expect(encrypted).toMatchObject({ kmsKeyArn: key?.Arn, environment: { STAGE: 'dev' } });
      expect(defaultKey).toMatchObject({ kmsKeyArn: null, environment: { STAGE: 'dev' } });
    },
    LIVE_TEST_TIMEOUT_MS,
  );

  it(
    'should write JSON logs to a custom log group and turn on tracing',
    async () => {
      // Arrange
      const functionName = await live.createFunction({ code: LOG_CODE });
      const logGroup = `/${live.uniqueName()}/app`;
      live.onCleanUp(() =>
        live.send(`/cloudwatch/log-groups/${encodeURIComponent(logGroup)}`, 'DELETE'),
      );

      // Act
      const saved = await saveSettings(functionName, {
        tracingMode: 'Active',
        logging: {
          logFormat: 'JSON',
          applicationLogLevel: 'WARN',
          systemLogLevel: 'INFO',
          logGroup,
        },
      });

      // Assert
      expect(saved).toMatchObject({
        tracingMode: 'Active',
        logFormat: 'JSON',
        applicationLogLevel: 'WARN',
        systemLogLevel: 'INFO',
        logGroup,
      });
    },
    LIVE_TEST_TIMEOUT_MS,
  );

  it(
    'should replace the tags and describe the execution role',
    async () => {
      // Arrange
      const functionName = await live.createFunction();
      const path = `/lambda/functions/${functionName}`;

      // Act
      await live.expectOk(`${path}/tags`, 'PUT', { tags: { team: 'orders', stage: 'dev' } });
      await live.expectOk(`${path}/tags`, 'PUT', { tags: { stage: 'prod' } });
      const { tags } = await live.expectOk<{ tags: Record<string, string> }>(`${path}/tags`);
      const { executionRole } = await live.expectOk<{ executionRole: ExecutionRole }>(
        `${path}/execution-role`,
      );

      // Assert
      expect(tags).toEqual({ stage: 'prod' });
      expect(executionRole.statements).toContainEqual({
        policyName: 'live-test',
        policyType: 'inline',
        statementIndex: 0,
        effect: 'Allow',
        actions: ['*'],
        resources: ['*'],
      });
      expect(executionRole.trustPolicy).toContain('lambda.amazonaws.com');
    },
    LIVE_TEST_TIMEOUT_MS,
  );

  it(
    'should refuse an unsigned deployment while a configuration enforces signatures',
    async () => {
      // Arrange
      const functionName = await live.createFunction();
      const path = `/lambda/functions/${functionName}`;
      const { codeSigningConfig: config } = await live.expectOk<{
        codeSigningConfig: CodeSigningConfig;
      }>('/lambda/code-signing-configs', 'POST', {
        description: functionName,
        signingProfileVersionArns: [PROFILE_VERSION_ARN],
        untrustedArtifactPolicy: 'Enforce',
      });
      const configPath = `/lambda/code-signing-configs/${encodeURIComponent(config.arn)}`;
      live.onCleanUp(() => live.send(configPath, 'DELETE'));
      await live.expectOk(`${path}/code-signing-config`, 'PUT', {
        codeSigningConfigArn: config.arn,
      });

      // Act
      const deployment = await live.send(`${path}/code`, 'PUT', {
        files: [{ path: 'index.mjs', content: LOG_CODE }],
      });
      const { codeSigningConfig: used } = await live.expectOk<{
        codeSigningConfig: { functionArns: string[] };
      }>(configPath);
      await live.expectOk(`${path}/code-signing-config`, 'PUT', { codeSigningConfigArn: null });

      // Assert
      expect(deployment.status).toBe(400);
      expect(used.functionArns).toHaveLength(1);
      expect(used.functionArns[0]).toContain(functionName);
    },
    LIVE_TEST_TIMEOUT_MS,
  );
});
