import https from 'node:https';
import {
  CreateBucketCommand,
  DeleteBucketCommand,
  DeleteObjectCommand,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import {
  CreateWebFunctionRevisionCommand,
  GetWebFunctionRevisionCommand,
} from '@aws-sdk/client-lambda-web';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { loadConfig } from '../../../config.js';
import { EmulatorConnection } from '../../../emulator/connection.js';
import { describeLive } from '../../../test/live-emulator.js';
import { buildArchive } from '../code/code-archive.js';
import { createLambdaLiveContext, LIVE_TEST_TIMEOUT_MS } from '../lambda-live-context.js';
import { createWebClient } from './web-client.js';
import type {
  WebEndpointDetail,
  WebFunctionDetail,
  WebFunctionSummary,
  WebRevisionDetail,
} from './web-mappers.js';

const live = createLambdaLiveContext();
const s3 = live.client(
  'web-functions-s3',
  (config) => new S3Client({ ...config, forcePathStyle: true }),
);
const web = live.client('web', createWebClient);
const connection = new EmulatorConnection(loadConfig());
const bucket = live.uniqueName();
const HTTP_OK = 200;
const HTTP_NO_CONTENT = 204;
const HTTP_CONFLICT = 409;
const HTTP_NOT_FOUND = 404;
const RATE_LIMIT = 100;
const MAX_ENVIRONMENTS = 3;

function serverCode(version: number): string {
  return `import http from 'node:http';
http.createServer((request, response) => response.end('v${version} ' + request.url + ' ' + process.env.GREETING))
  .listen(process.env.PORT || 8080);`;
}

function getText(url: string): Promise<{ status: number; body: string }> {
  return new Promise((resolve, reject) => {
    const request = https.get(url, { agent: connection.getSession().httpsAgent }, (response) => {
      let body = '';
      response.setEncoding('utf8');
      response.on('data', (chunk: string) => (body += chunk));
      response.on('end', () => resolve({ status: response.statusCode ?? 0, body }));
    });
    request.on('error', reject);
  });
}

beforeAll(async () => {
  await s3.send(new CreateBucketCommand({ Bucket: bucket }));
  for (const version of [1, 2]) {
    await s3.send(
      new PutObjectCommand({
        Bucket: bucket,
        Key: `v${version}.zip`,
        Body: buildArchive([{ path: 'index.mjs', content: serverCode(version) }]),
      }),
    );
  }
  live.onCleanUp(async () => {
    for (const version of [1, 2]) {
      await s3.send(new DeleteObjectCommand({ Bucket: bucket, Key: `v${version}.zip` }));
    }
    await s3.send(new DeleteBucketCommand({ Bucket: bucket }));
  });
}, LIVE_TEST_TIMEOUT_MS);

afterAll(live.cleanUp, LIVE_TEST_TIMEOUT_MS);

describeLive('Lambda Web Functions (live)', () => {
  it(
    'should serve a new function, roll out a second revision and keep the timestamps',
    async () => {
      const functionName = live.uniqueName();
      const path = `/lambda/web-functions/${functionName}`;
      live.onCleanUp(() => live.deleteRolesOf(functionName));
      const { webFunction: created } = await live.expectOk<{ webFunction: WebFunctionSummary }>(
        '/lambda/web-functions',
        'POST',
        {
          functionName,
          s3Bucket: bucket,
          s3Key: 'v1.zip',
          runtime: 'nodejs24.x',
          executionRole: { type: 'create' },
          environment: { GREETING: 'hello' },
          endpoint: {
            name: 'live',
            authType: 'ApplicationManaged',
            autoDeploymentMode: 'LatestRevision',
          },
          tags: { team: 'web' },
        },
      );
      live.onCleanUp(() => live.send(path, 'DELETE'));
      expect(created.createdAt).toMatch(/^\d{4}-\d{2}-\d{2}T/);

      const ready = await live.waitFor('the first revision to serve', async () => {
        const { webFunction } = await live.expectOk<{ webFunction: WebFunctionDetail }>(path);
        const endpoint = webFunction.endpoints[0];
        return webFunction.revisions[0]?.state === 'Active' && endpoint?.state === 'Active'
          ? webFunction
          : undefined;
      });
      const url = ready.endpoints[0]?.url ?? '';
      expect(await getText(`${url}/hi`)).toEqual({ status: HTTP_OK, body: 'v1 /hi hello' });

      const firstRevision = ready.revisions[0]?.revisionId ?? '';
      const { revision } = await live.expectOk<{ revision: WebRevisionDetail }>(
        `${path}/revisions/${firstRevision}`,
      );
      expect(revision).toMatchObject({
        s3Bucket: bucket,
        s3Key: 'v1.zip',
        runtime: 'nodejs24.x',
        environment: { GREETING: 'hello' },
      });
      const { tags } = await live.expectOk<{ tags: Record<string, string> }>(
        `/lambda/resource-tags/${encodeURIComponent(ready.arn)}`,
      );
      expect(tags).toEqual({ team: 'web' });

      await live.expectOk(`${path}/revisions`, 'POST', {
        s3Bucket: bucket,
        s3Key: 'v2.zip',
        runtime: 'nodejs22.x',
        executionRoleArn: revision.executionRoleArn,
        environment: { GREETING: 'again' },
      });
      await live.waitFor('the endpoint to serve the second revision', async () => {
        const answer = await getText(`${url}/hi`);
        return answer.body === 'v2 /hi again';
      });

      const inUse = await live.send(`${path}/revisions/${firstRevision}`, 'DELETE');
      // Automatic deployment moved the traffic to the second revision
      expect(inUse.status).toBe(HTTP_NO_CONTENT);
    },
    LIVE_TEST_TIMEOUT_MS,
  );

  it(
    'should add an endpoint with limits, a resource policy, and refuse to delete a served revision',
    async () => {
      const functionName = live.uniqueName();
      const path = `/lambda/web-functions/${functionName}`;
      await live.expectOk('/lambda/web-functions', 'POST', {
        functionName,
        s3Bucket: bucket,
        s3Key: 'v1.zip',
        runtime: 'nodejs24.x',
        executionRole: { type: 'existing', roleArn: await live.createRole('lambda.amazonaws.com') },
        endpoint: null,
      });
      live.onCleanUp(() => live.send(path, 'DELETE'));
      const ready = await live.waitFor('the revision to be active', async () => {
        const { webFunction } = await live.expectOk<{ webFunction: WebFunctionDetail }>(path);
        return webFunction.revisions[0]?.state === 'Active' ? webFunction : undefined;
      });
      expect(ready.endpoints).toEqual([]);
      const revisionId = ready.revisions[0]?.revisionId ?? '';

      await live.expectOk(`${path}/endpoints`, 'POST', {
        name: 'private',
        authType: 'IamAuth',
        autoDeploymentMode: 'Disabled',
        revisionWeights: [{ revisionId, weight: 100 }],
        rateLimit: RATE_LIMIT,
        maxEnvironments: MAX_ENVIRONMENTS,
      });
      const { endpoint } = await live.expectOk<{ endpoint: WebEndpointDetail }>(
        `${path}/endpoints/private`,
      );
      expect(endpoint).toMatchObject({
        authType: 'IamAuth',
        rateLimit: RATE_LIMIT,
        maxEnvironments: MAX_ENVIRONMENTS,
      });
      const readEndpoint = async () =>
        (await live.expectOk<{ endpoint: WebEndpointDetail }>(`${path}/endpoints/private`))
          .endpoint;
      await live.expectOk(`${path}/endpoints/private`, 'PUT', { description: 'Only this' });
      expect(await readEndpoint()).toMatchObject({
        authType: 'IamAuth',
        description: 'Only this',
        rateLimit: RATE_LIMIT,
        maxEnvironments: MAX_ENVIRONMENTS,
        revisionWeights: [{ revisionId, weight: 100 }],
      });
      await live.expectOk(`${path}/endpoints/private`, 'PUT', { description: '' });
      expect((await readEndpoint()).description ?? '').toBe('');
      // A split of the traffic that the page did not show is not replaced
      const weights = [{ revisionId, weight: 100 }];
      const refused = await live.send(`${path}/endpoints/private`, 'PUT', {
        revisionWeights: weights,
        loaded: { revisionWeights: [{ revisionId: 'opened-with-this', weight: 100 }] },
      });
      expect(refused).toMatchObject({
        status: 409,
        body: { error: { code: 'ChangedSinceOpened' } },
      });
      await live.expectOk(`${path}/endpoints/private`, 'PUT', {
        revisionWeights: weights,
        loaded: { revisionWeights: (await readEndpoint()).revisionWeights },
      });
      // Clearing a limit in Edit endpoint removes it
      await live.expectOk(`${path}/endpoints/private`, 'PUT', {
        rateLimit: null,
        maxEnvironments: null,
      });
      const { endpoint: unlimited } = await live.expectOk<{ endpoint: WebEndpointDetail }>(
        `${path}/endpoints/private`,
      );
      expect(unlimited).toMatchObject({ rateLimit: null, maxEnvironments: null });
      const unsigned = await live.waitFor('the endpoint to answer', async () => {
        const answer = await getText(`${endpoint.url ?? ''}/`);
        return answer.status === HTTP_NOT_FOUND ? undefined : answer;
      });
      // IAM endpoints refuse requests without a SigV4 signature
      expect(unsigned.status).toBe(403);

      const served = await live.send(`${path}/revisions/${revisionId}`, 'DELETE');
      expect(served.status).toBe(HTTP_CONFLICT);

      const policy = JSON.stringify({
        Version: '2012-10-17',
        Statement: [
          {
            Sid: 'account',
            Effect: 'Allow',
            Principal: { AWS: 'arn:aws:iam::000000000000:root' },
            Action: 'lambda:InvokeWebFunction',
            Resource: ready.arn,
          },
        ],
      });
      expect((await live.expectOk<{ policy: string | null }>(`${path}/policy`)).policy).toBeNull();
      await live.expectOk(`${path}/policy`, 'PUT', { policy });
      const saved = await live.expectOk<{ policy: string }>(`${path}/policy`);
      expect(JSON.parse(saved.policy)).toEqual(JSON.parse(policy));
      const outdated = await live.send(`${path}/policy`, 'PUT', { policy, loaded: null });
      expect(outdated).toMatchObject({
        status: HTTP_CONFLICT,
        body: { error: { code: 'ChangedSinceOpened' } },
      });
      await live.expectOk(`${path}/policy`, 'DELETE');

      await live.expectOk(`${path}/endpoints/private`, 'DELETE');
      await live.expectOk(path, 'DELETE');
      const { webFunctions } = await live.expectOk<{ webFunctions: WebFunctionSummary[] }>(
        '/lambda/web-functions',
      );
      expect(webFunctions.map((item) => item.name)).not.toContain(functionName);
    },
    LIVE_TEST_TIMEOUT_MS,
  );

  it(
    'should keep the settings of the latest revision that the form does not have',
    async () => {
      // Arrange
      const functionName = live.uniqueName();
      const path = `/lambda/web-functions/${functionName}`;
      const roleArn = await live.createRole('lambda.amazonaws.com');
      await live.expectOk('/lambda/web-functions', 'POST', {
        functionName,
        s3Bucket: bucket,
        s3Key: 'v1.zip',
        runtime: 'nodejs24.x',
        executionRole: { type: 'existing', roleArn },
        endpoint: null,
      });
      live.onCleanUp(() => live.send(path, 'DELETE'));
      const latestActive = () =>
        live.waitFor('the latest revision to be active', async () => {
          const { webFunction } = await live.expectOk<{ webFunction: WebFunctionDetail }>(path);
          const [latest] = webFunction.revisions;
          return latest?.state === 'Active' ? latest.revisionId : undefined;
        });
      const opened = await latestActive();
      const kept = {
        maxConcurrencyPerEnvironment: 5,
        telemetryConfig: { loggingConfig: { logGroup: `/${functionName}/custom` } },
      };
      const { revisionId: madeElsewhere = '' } = await web.send(
        new CreateWebFunctionRevisionCommand({
          functionName,
          buildConfig: {
            codeConfig: { s3Object: { bucket, key: 'v1.zip' } },
            runtimeConfig: { runtime: 'nodejs24.x' },
          },
          serviceConfig: { executionRoleArn: roleArn, timeoutSeconds: 30, ...kept },
        }),
      );
      await live.waitFor('the other revision', async () => (await latestActive()) !== opened);
      const settings = {
        s3Bucket: bucket,
        s3Key: 'v2.zip',
        runtime: 'nodejs24.x',
        executionRoleArn: roleArn,
        environment: {},
      };

      // Act
      const refused = await live.send(`${path}/revisions`, 'POST', {
        ...settings,
        loaded: { latestRevisionId: opened },
      });
      const { revision } = await live.expectOk<{ revision: { revisionId: string } }>(
        `${path}/revisions`,
        'POST',
        { ...settings, loaded: { latestRevisionId: madeElsewhere } },
      );

      // Assert
      const { serviceConfig, buildConfig } = await web.send(
        new GetWebFunctionRevisionCommand({ functionName, revisionId: revision.revisionId }),
      );
      expect(refused).toMatchObject({
        status: HTTP_CONFLICT,
        body: { error: { code: 'ChangedSinceOpened' } },
      });
      expect(serviceConfig).toMatchObject(kept);
      expect(buildConfig?.codeConfig?.s3Object?.key).toBe('v2.zip');
    },
    LIVE_TEST_TIMEOUT_MS,
  );
});
