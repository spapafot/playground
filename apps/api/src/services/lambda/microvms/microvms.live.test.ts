import https from 'node:https';
import {
  CreateBucketCommand,
  DeleteBucketCommand,
  DeleteObjectCommand,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import {
  CreateMicrovmImageCommand,
  LambdaMicrovmsClient,
  ListMicrovmImageVersionsCommand,
} from '@aws-sdk/client-lambda-microvms';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { loadConfig } from '../../../config.js';
import { EmulatorConnection } from '../../../emulator/connection.js';
import { describeLive } from '../../../test/live-emulator.js';
import { buildArchive } from '../code/code-archive.js';
import { createLambdaLiveContext, LIVE_TEST_TIMEOUT_MS } from '../lambda-live-context.js';
import type { MicrovmImageVersionDetail } from './microvm-images-service.js';
import type {
  BaseImage,
  MicrovmDetail,
  MicrovmImageDetail,
  MicrovmSummary,
} from './microvm-mappers.js';

const live = createLambdaLiveContext();
const s3 = live.client(
  'microvms-s3',
  (config) => new S3Client({ ...config, forcePathStyle: true }),
);
const microvms = live.client('microvms', (config) => new LambdaMicrovmsClient(config));
const connection = new EmulatorConnection(loadConfig());
const bucket = live.uniqueName();
const CODE_KEY = 'server.zip';
const SERVER_PORT = 8080;
const TOKEN_MINUTES = 5;
const HTTP_OK = 200;
const HTTP_FORBIDDEN = 403;
const MEMORY_MIB = 4096;
const DOCKERFILE = `FROM public.ecr.aws/lambda/microvms:al2023-minimal
COPY . .
EXPOSE ${SERVER_PORT}
CMD ["node", "server.js"]
`;
const SERVER = `require('node:http')
  .createServer((request, response) => response.end('hi ' + request.url + ' ' + process.env.GREETING))
  .listen(${SERVER_PORT});`;

function getText(
  url: string,
  headers: Record<string, string> = {},
): Promise<{ status: number; body: string }> {
  return new Promise((resolve, reject) => {
    const request = https.get(
      url,
      { agent: connection.getSession().httpsAgent, headers },
      (response) => {
        let body = '';
        response.setEncoding('utf8');
        response.on('data', (chunk: string) => (body += chunk));
        response.on('end', () => resolve({ status: response.statusCode ?? 0, body }));
      },
    );
    request.on('error', reject);
  });
}

beforeAll(async () => {
  await s3.send(new CreateBucketCommand({ Bucket: bucket }));
  await s3.send(
    new PutObjectCommand({
      Bucket: bucket,
      Key: CODE_KEY,
      Body: buildArchive([
        { path: 'Dockerfile', content: DOCKERFILE },
        { path: 'server.js', content: SERVER },
      ]),
    }),
  );
  live.onCleanUp(async () => {
    await s3.send(new DeleteObjectCommand({ Bucket: bucket, Key: CODE_KEY }));
    await s3.send(new DeleteBucketCommand({ Bucket: bucket }));
  });
}, LIVE_TEST_TIMEOUT_MS);

afterAll(live.cleanUp, LIVE_TEST_TIMEOUT_MS);

describeLive('Lambda MicroVMs (live)', () => {
  it(
    'should build an image, run a MicroVM that answers with a token, and suspend and resume it',
    async () => {
      const { baseImages } = await live.expectOk<{ baseImages: BaseImage[] }>(
        '/lambda/microvm-base-images',
      );
      const [baseImage] = baseImages;
      expect(baseImage?.versions.length).toBeGreaterThan(0);

      const imageName = live.uniqueName();
      const imagePath = `/lambda/microvm-images/${imageName}`;
      live.onCleanUp(() => live.deleteRolesOf(imageName));
      await live.expectOk('/lambda/microvm-images', 'POST', {
        name: imageName,
        description: 'Greeting server',
        baseImageArn: baseImage?.arn,
        codeUri: `s3://${bucket}/${CODE_KEY}`,
        buildRole: { type: 'create' },
        environment: { GREETING: 'there' },
        minimumMemoryInMiB: MEMORY_MIB,
        tags: { team: 'vm' },
      });
      live.onCleanUp(() => live.send(imagePath, 'DELETE'));

      const image = await live.waitFor('the image to build', async () => {
        const { image: detail } = await live.expectOk<{ image: MicrovmImageDetail }>(imagePath);
        return detail.state === 'CREATED' ? detail : undefined;
      });
      const [firstVersion] = image.versions;
      expect(firstVersion).toMatchObject({
        status: 'ACTIVE',
        description: 'Greeting server',
        environment: { GREETING: 'there' },
        minimumMemoryInMiB: MEMORY_MIB,
      });
      const { version } = await live.expectOk<{ version: MicrovmImageVersionDetail }>(
        `${imagePath}/versions/${firstVersion?.version ?? ''}`,
      );
      expect(version.builds.every((build) => build.state === 'SUCCESSFUL')).toBe(true);
      const { tags } = await live.expectOk<{ tags: Record<string, string> }>(
        `/lambda/resource-tags/${encodeURIComponent(image.arn)}`,
      );
      expect(tags).toEqual({ team: 'vm' });

      const { microvm: started } = await live.expectOk<{ microvm: MicrovmDetail }>(
        '/lambda/microvms',
        'POST',
        { imageName, shellAccess: true, maximumDurationInSeconds: 900 },
      );
      const microvmPath = `/lambda/microvms/${started.id}`;
      live.onCleanUp(() => live.send(`${microvmPath}/state`, 'POST', { action: 'terminate' }));
      expect(started.url).toMatch(/^https:\/\/127\.0\.0\.1:\d+$/);
      expect(started.ingressNetworkConnectors.join()).toContain('SHELL_INGRESS');

      const { headers } = await live.expectOk<{ headers: Record<string, string> }>(
        `${microvmPath}/auth-tokens`,
        'POST',
        { expirationInMinutes: TOKEN_MINUTES, port: SERVER_PORT },
      );
      const answer = await live.waitFor('the MicroVM to answer', async () => {
        const response = await getText(`${started.url ?? ''}/hello`, headers);
        return response.status === HTTP_OK ? response : undefined;
      });
      expect(answer.body).toBe('hi /hello there');
      expect((await getText(`${started.url ?? ''}/hello`)).status).toBe(HTTP_FORBIDDEN);
      const shell = await live.expectOk<{ headers: Record<string, string> }>(
        `${microvmPath}/shell-tokens`,
        'POST',
        { expirationInMinutes: TOKEN_MINUTES },
      );
      expect(Object.keys(shell.headers).length).toBeGreaterThan(0);

      await live.expectOk(`${microvmPath}/state`, 'POST', { action: 'suspend' });
      await live.waitFor('the MicroVM to suspend', async () => {
        const { microvm } = await live.expectOk<{ microvm: MicrovmDetail }>(microvmPath);
        return microvm.state === 'SUSPENDED' || undefined;
      });
      await live.expectOk(`${microvmPath}/state`, 'POST', { action: 'resume' });
      await live.waitFor('the MicroVM to run again', async () => {
        const { microvm } = await live.expectOk<{ microvm: MicrovmDetail }>(microvmPath);
        return microvm.state === 'RUNNING' || undefined;
      });

      await live.expectOk(`${microvmPath}/state`, 'POST', { action: 'terminate' });
      const { microvms } = await live.expectOk<{ microvms: MicrovmSummary[] }>(
        `/lambda/microvms?image=${imageName}`,
      );
      expect(microvms.map((microvm) => microvm.id)).toContain(started.id);
    },
    LIVE_TEST_TIMEOUT_MS,
  );

  it(
    'should answer 404 for an image that does not exist',
    async () => {
      // Act
      const imagePath = `/lambda/microvm-images/${live.uniqueName()}`;
      const image = await live.send(imagePath);
      const version = await live.send(`${imagePath}/versions/1.0`);

      // Assert
      expect([image.status, version.status]).toEqual([404, 404]);
    },
    LIVE_TEST_TIMEOUT_MS,
  );

  it(
    'should build a second version, deactivate the first and delete the image',
    async () => {
      const { baseImages } = await live.expectOk<{ baseImages: BaseImage[] }>(
        '/lambda/microvm-base-images',
      );
      const imageName = live.uniqueName();
      const imagePath = `/lambda/microvm-images/${imageName}`;
      const settings = {
        baseImageArn: baseImages[0]?.arn,
        codeUri: `s3://${bucket}/${CODE_KEY}`,
        environment: {},
      };
      // With the settings that the console's form does not have
      const kept = {
        logging: { cloudWatch: { logGroup: `/${imageName}/custom` } },
        hooks: {
          port: SERVER_PORT,
          microvmHooks: { terminate: 'ENABLED' as const, terminateTimeoutInSeconds: 5 },
        },
      };
      await microvms.send(
        new CreateMicrovmImageCommand({
          ...kept,
          name: imageName,
          baseImageArn: settings.baseImageArn,
          codeArtifact: { uri: settings.codeUri },
          buildRoleArn: await live.createRole('lambda.amazonaws.com'),
        }),
      );
      live.onCleanUp(() => live.send(imagePath, 'DELETE'));
      const built = await live.waitFor('the image to build', async () => {
        const { image } = await live.expectOk<{ image: MicrovmImageDetail }>(imagePath);
        return image.state === 'CREATED' ? image : undefined;
      });
      const firstVersion = built.versions[0]?.version ?? '';

      await live.expectOk(imagePath, 'PUT', {
        ...settings,
        description: 'Second',
        allOsCapabilities: true,
        buildRoleArn: built.versions[0]?.buildRoleArn,
        loaded: { latestVersion: firstVersion },
      });
      const updated = await live.waitFor('the second version', async () => {
        const { image } = await live.expectOk<{ image: MicrovmImageDetail }>(imagePath);
        return image.versions.length === 2 && image.versions[0]?.state === 'SUCCESSFUL'
          ? image
          : undefined;
      });
      expect(updated.versions[0]).toMatchObject({ description: 'Second', allOsCapabilities: true });
      expect(updated.versions[1]?.version).toBe(firstVersion);
      const { items = [] } = await microvms.send(
        new ListMicrovmImageVersionsCommand({ imageIdentifier: imageName }),
      );
      const [first, second] = [firstVersion, updated.versions[0]?.version].map((version) =>
        items.find((item) => item.imageVersion === version),
      );
      expect(first).toMatchObject(kept);
      expect(second?.logging).toEqual(first?.logging);
      expect(second?.hooks).toEqual(first?.hooks);
      expect(second?.cpuConfigurations).toEqual(first?.cpuConfigurations);

      const outdated = await live.send(imagePath, 'PUT', {
        ...settings,
        buildRoleArn: built.versions[0]?.buildRoleArn,
        loaded: { latestVersion: firstVersion },
      });
      expect(outdated).toMatchObject({
        status: 409,
        body: { error: { code: 'ChangedSinceOpened' } },
      });

      await live.expectOk(`${imagePath}/versions/${firstVersion}`, 'PUT', { status: 'INACTIVE' });
      const { version } = await live.expectOk<{ version: MicrovmImageVersionDetail }>(
        `${imagePath}/versions/${firstVersion}`,
      );
      expect(version.status).toBe('INACTIVE');
      await live.expectOk(`${imagePath}/versions/${firstVersion}`, 'DELETE');

      await live.expectOk(imagePath, 'DELETE');
      await live.waitFor('the image to go', async () => {
        const { images } = await live.expectOk<{ images: { name: string }[] }>(
          '/lambda/microvm-images',
        );
        return images.every((image) => image.name !== imageName) || undefined;
      });
    },
    LIVE_TEST_TIMEOUT_MS,
  );
});
