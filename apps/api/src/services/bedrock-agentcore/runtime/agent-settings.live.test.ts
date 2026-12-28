import {
  CreateBucketCommand,
  DeleteBucketCommand,
  DeleteObjectCommand,
  PutObjectCommand,
} from '@aws-sdk/client-s3';
import { strToU8, zipSync } from 'fflate';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { describeLive, liveApp, uniqueName } from '../../../test/live-emulator.js';
import {
  deleteLiveRole,
  liveS3Client,
  sendLive,
  underscoreName,
  waitFor,
} from '../agentcore-live-helpers.js';
import type { AgentRuntimeDto } from './agent-runtimes-service.js';

const TEST_TIMEOUT_MS = 60_000;
const DISCOVERY_URL = 'https://idp.example.com/.well-known/openid-configuration';
const IMAGE = '000000000000.dkr.ecr.us-east-1.amazonaws.com/lc-ac-settings:v1';
const CODE_KEY = 'agent.zip';

/** A subnet and a security group of the same VPC. */
async function findNetwork(): Promise<{ subnetId: string; securityGroupId: string }> {
  const app = liveApp();
  const read = async (path: string) => (await app.request(`/api/ec2/network/${path}`)).json();
  const { subnets } = (await read('subnets')) as { subnets: { subnetId: string; vpcId: string }[] };
  const { securityGroups } = (await read('security-groups')) as {
    securityGroups: { groupId: string; vpcId: string }[];
  };
  const [subnet] = subnets;
  const group = securityGroups.find(({ vpcId }) => vpcId === subnet?.vpcId);
  return { subnetId: subnet?.subnetId ?? '', securityGroupId: group?.groupId ?? '' };
}

describeLive('AgentCore agent settings (live)', () => {
  const roleName = uniqueName('lc-ac-settings-role');
  const bucket = uniqueName('lc-ac-settings');
  const code = { bucket, key: CODE_KEY, runtime: 'PYTHON_3_13', entryPoint: ['main.py'] };
  const codeSource = { type: 'CODE', ...code };
  let roleArn = '';

  function readReady(id: string): Promise<AgentRuntimeDto> {
    return waitFor(
      async () => (await sendLive(`/agent-runtimes/${id}`)).body?.agentRuntime as AgentRuntimeDto,
      (runtime) => runtime.status === 'READY',
    );
  }

  beforeAll(async () => {
    const role = await sendLive('/service-roles', 'POST', { roleName });
    roleArn = (role.body?.role as { arn: string }).arn;
    await liveS3Client().send(new CreateBucketCommand({ Bucket: bucket }));
    await liveS3Client().send(
      new PutObjectCommand({
        Bucket: bucket,
        Key: CODE_KEY,
        Body: zipSync({ 'main.py': strToU8('print("hello")') }),
      }),
    );
  });

  afterAll(async () => {
    await liveS3Client().send(new DeleteObjectCommand({ Bucket: bucket, Key: CODE_KEY }));
    await liveS3Client().send(new DeleteBucketCommand({ Bucket: bucket }));
    await deleteLiveRole(roleName);
  });

  it(
    'should keep the code, VPC, authorizer, times and tags, and refuse an outdated network',
    async () => {
      // Arrange
      const { subnetId, securityGroupId } = await findNetwork();
      const vpc = { subnetIds: [subnetId], securityGroupIds: [securityGroupId] };
      const created = await sendLive('/agent-runtimes', 'POST', {
        name: underscoreName('lc_ac_settings'),
        roleArn,
        source: codeSource,
        network: { mode: 'VPC', ...vpc },
        authorizer: { type: 'CUSTOM_JWT', discoveryUrl: DISCOVERY_URL, allowedClients: ['app'] },
        idleSessionTimeoutSeconds: 300,
        maxLifetimeSeconds: 3600,
        tags: { team: 'support', stage: 'dev' },
      });
      expect(created.status, JSON.stringify(created.body)).toBe(201);
      const { id, arn } = created.body?.agentRuntime as AgentRuntimeDto;
      const tagsPath = `/tags?arn=${encodeURIComponent(arn)}`;
      const path = `/agent-runtimes/${id}`;
      try {
        const first = await readReady(id);

        // Act
        const saved = await sendLive(path, 'PATCH', {
          idleSessionTimeoutSeconds: 120,
          network: { mode: 'PUBLIC' },
          loaded: { network: { networkMode: first.networkMode, vpc: first.vpc } },
        });
        const second = await readReady(id);
        const outdated = await sendLive(path, 'PATCH', {
          network: { mode: 'VPC', ...vpc },
          loaded: { network: { networkMode: first.networkMode, vpc: first.vpc } },
        });
        const { idleSessionTimeoutSeconds, maxLifetimeSeconds } = first;
        const outdatedTimes = await sendLive(path, 'PATCH', {
          maxLifetimeSeconds: 7200,
          loaded: { sessionTimes: { idleSessionTimeoutSeconds, maxLifetimeSeconds } },
        });
        const toImage = await sendLive(path, 'PATCH', {
          source: { type: 'CONTAINER', containerUri: IMAGE },
          authorizer: { type: 'AWS_IAM' },
          loaded: { source: { containerUri: null, code: second.code }, jwt: second.jwt },
        });
        const third = await readReady(id);

        const loadedTags = (await sendLive(tagsPath)).body?.tags;
        const tagged = await sendLive('/tags', 'PUT', {
          arn,
          tags: { team: 'sales' },
          loaded: loadedTags,
        });

        // Assert
        expect(loadedTags).toEqual({ team: 'support', stage: 'dev' });
        expect(tagged.status, JSON.stringify(tagged.body)).toBe(204);
        expect((await sendLive(tagsPath)).body).toEqual({ tags: { team: 'sales' } });
        const jwt = { discoveryUrl: DISCOVERY_URL, allowedClients: ['app'] };
        expect(first).toMatchObject({
          code,
          containerUri: null,
          networkMode: 'VPC',
          vpc,
          jwt,
          idleSessionTimeoutSeconds: 300,
          maxLifetimeSeconds: 3600,
        });
        expect(saved.status, JSON.stringify(saved.body)).toBe(200);
        expect(second).toMatchObject({
          code,
          networkMode: 'PUBLIC',
          vpc: null,
          jwt,
          idleSessionTimeoutSeconds: 120,
          maxLifetimeSeconds: 3600,
        });
        expect(outdated.status).toBe(409);
        expect(outdated.body?.error).toMatchObject({ code: 'ChangedSinceOpened' });
        expect(outdatedTimes.status).toBe(409);
        expect(toImage.status, JSON.stringify(toImage.body)).toBe(200);
        expect(third).toMatchObject({ version: '3', code: null, containerUri: IMAGE, jwt: null });
      } finally {
        await sendLive(path, 'DELETE');
      }
    },
    TEST_TIMEOUT_MS,
  );

  it(
    'should keep the ports, file systems and token limits when another setting is saved',
    async () => {
      // Arrange
      const customClaims = [
        { name: 'team', valueType: 'STRING_ARRAY', operator: 'CONTAINS_ANY', values: ['a', 'b'] },
      ];
      const fileSystems = [
        { type: 'SESSION_STORAGE', mountPath: '/mnt/session', source: null, prefix: null },
        { type: 'S3_BUCKET', mountPath: '/mnt/data', source: bucket, prefix: 'in/' },
      ];
      const settings = {
        platformVersion: 'V2',
        serverPort: 8090,
        serverPath: '/run',
        allowedPorts: [
          { from: 8090, to: 8090 },
          { from: 9000, to: 9010 },
        ],
        fileSystems,
      };
      const created = await sendLive('/agent-runtimes', 'POST', {
        name: underscoreName('lc_ac_settings'),
        roleArn,
        source: codeSource,
        ...settings,
        authorizer: {
          type: 'CUSTOM_JWT',
          discoveryUrl: DISCOVERY_URL,
          allowedGateways: ['lc-gateway-identity'],
          customClaims,
        },
      });
      expect(created.status, JSON.stringify(created.body)).toBe(201);
      const path = `/agent-runtimes/${(created.body?.agentRuntime as AgentRuntimeDto).id}`;
      try {
        const first = await readReady((created.body?.agentRuntime as AgentRuntimeDto).id);

        // Act
        const described = await sendLive(path, 'PATCH', { description: 'changed' });
        const second = await readReady(first.id);
        const removed = await sendLive(path, 'PATCH', {
          serverPort: null,
          serverPath: null,
          allowedPorts: [],
          fileSystems: [fileSystems[0]],
          loaded: { allowedPorts: second.allowedPorts, fileSystems: second.fileSystems },
        });
        const third = await readReady(first.id);

        // Assert
        const jwt = { allowedGateways: ['lc-gateway-identity'], customClaims };
        expect(first).toMatchObject({ ...settings, jwt });
        expect(described.status, JSON.stringify(described.body)).toBe(200);
        expect(second).toMatchObject({ ...settings, jwt, description: 'changed' });
        expect(removed.status, JSON.stringify(removed.body)).toBe(200);
        expect(third).toMatchObject({
          platformVersion: 'V2',
          serverPort: null,
          serverPath: null,
          allowedPorts: [],
          fileSystems: [fileSystems[0]],
          jwt,
        });
      } finally {
        await sendLive(path, 'DELETE');
      }
    },
    TEST_TIMEOUT_MS,
  );

  it('should answer 400 for code that is not in the bucket and for an unknown subnet', async () => {
    // Arrange
    const agent = { name: underscoreName('lc_ac_settings'), roleArn };

    // Act
    const missingCode = await sendLive('/agent-runtimes', 'POST', {
      ...agent,
      source: { ...codeSource, key: 'missing.zip' },
    });
    const missingSubnet = await sendLive('/agent-runtimes', 'POST', {
      ...agent,
      source: codeSource,
      network: {
        mode: 'VPC',
        subnetIds: ['subnet-0123456789abcdef0'],
        securityGroupIds: ['sg-0123456789abcdef0'],
      },
    });

    // Assert
    expect(missingCode.status).toBe(400);
    expect(missingSubnet.status).toBe(400);
  });
});
