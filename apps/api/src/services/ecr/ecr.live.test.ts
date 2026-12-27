import { afterAll, expect, it, vi } from 'vitest';
import { describeLive, emulatorHost, liveApp, uniqueName } from '../../test/live-emulator.js';
import type { ImageDetail, ImageSummary, RepositorySummary } from './ecr-service.js';
import type { LifecyclePreview } from './lifecycle/lifecycle-service.js';
import type { ImageScan } from './scanning/scanning-service.js';
import { ociImageArchive } from './test-archives.js';

const NAME_PREFIX = 'lc-ecr';
const RESULT_WAIT = { timeout: 15_000, interval: 250 };

const app = liveApp();
const createdRepositories: string[] = [];

function repositoryPath(name: string, suffix = ''): string {
  return `/api/ecr/repositories/${encodeURIComponent(name)}${suffix}`;
}

function sendJson(path: string, method: string, body: unknown) {
  return app.request(path, {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
}

async function createRepository(body: Record<string, unknown>): Promise<RepositorySummary> {
  const response = await sendJson('/api/ecr/repositories', 'POST', body);
  expect(response.status).toBe(201);
  const { repository } = (await response.json()) as { repository: RepositorySummary };
  createdRepositories.push(repository.name);
  return repository;
}

function importArchive(name: string, archive: Buffer, tag?: string) {
  const query = tag ? `?tag=${tag}` : '';
  return app.request(repositoryPath(name, `/images/import${query}`), {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-tar' },
    body: archive,
  });
}

afterAll(async () => {
  for (const name of createdRepositories) {
    await app.request(repositoryPath(name), { method: 'DELETE' });
  }
});

describeLive('ECR against the emulator', () => {
  it('should store a lifecycle policy and preview the images it would expire', async () => {
    // Arrange
    const name = uniqueName(NAME_PREFIX);
    await createRepository({ name, tagMutability: 'MUTABLE' });
    for (const tag of ['v1', 'v2']) {
      const imported = await importArchive(name, ociImageArchive({ layers: [tag] }).archive, tag);
      expect(imported.status).toBe(201);
    }
    const policyPath = repositoryPath(name, '/lifecycle-policy');
    const policy = JSON.stringify({
      rules: [
        {
          rulePriority: 1,
          selection: { tagStatus: 'any', countType: 'imageCountMoreThan', countNumber: 1 },
          action: { type: 'expire' },
        },
      ],
    });

    // Act
    const put = await sendJson(policyPath, 'PUT', { policy, loaded: null });
    const read = (await (await app.request(policyPath)).json()) as { policy: string };
    const started = await app.request(`${policyPath}/preview`, { method: 'POST' });

    // Assert
    expect(put.status).toBe(204);
    expect(JSON.parse(read.policy)).toEqual(JSON.parse(policy));
    expect(started.status).toBe(204);
    await vi.waitFor(async () => {
      const { preview } = (await (await app.request(`${policyPath}/preview`)).json()) as {
        preview: LifecyclePreview;
      };
      expect(preview.status).toBe('COMPLETE');
      expect(preview.images).toHaveLength(1);
      expect(preview.images[0]).toMatchObject({ tags: ['v1'], rulePriority: 1 });
    }, RESULT_WAIT);

    // A page that was opened before the policy existed must not delete it
    expect((await sendJson(policyPath, 'DELETE', { loaded: null })).status).toBe(409);
    expect((await sendJson(policyPath, 'DELETE', { loaded: policy })).status).toBe(204);
    expect(await (await app.request(policyPath)).json()).toEqual({ policy: null });
  });

  it('should store a rule that archives images as it was written', async () => {
    // Arrange
    const name = uniqueName(NAME_PREFIX);
    await createRepository({ name, tagMutability: 'MUTABLE' });
    const policyPath = repositoryPath(name, '/lifecycle-policy');
    const policy = JSON.stringify({
      rules: [
        {
          rulePriority: 1,
          selection: {
            tagStatus: 'any',
            countType: 'sinceImagePushed',
            countUnit: 'days',
            countNumber: 90,
          },
          action: { type: 'transition', targetStorageClass: 'archive' },
        },
      ],
    });

    // Act
    const put = await sendJson(policyPath, 'PUT', { policy, loaded: null });

    // Assert
    expect(put.status).toBe(204);
    const read = (await (await app.request(policyPath)).json()) as { policy: string };
    expect(JSON.parse(read.policy)).toEqual(JSON.parse(policy));
  });

  it('should scan an image on request and refuse a second scan the same day', async () => {
    // Arrange
    const name = uniqueName(NAME_PREFIX);
    await createRepository({ name, tagMutability: 'MUTABLE' });
    const imported = await importArchive(name, ociImageArchive().archive, 'v1');
    const { image } = (await imported.json()) as { image: ImageSummary };
    const scanPath = repositoryPath(name, `/images/${image.digest}/scan`);
    const before = await (await app.request(scanPath)).json();

    // Act
    const started = await app.request(scanPath, { method: 'POST' });

    // Assert
    expect(before).toEqual({ scan: null });
    expect(started.status).toBe(204);
    await vi.waitFor(async () => {
      const { scan } = (await (await app.request(scanPath)).json()) as { scan: ImageScan };
      // The test image has no operating system, which basic scanning does not support
      expect(scan).toMatchObject({ status: 'FAILED', findings: [] });
      expect(scan.description).toContain('UnsupportedImageError');
    }, RESULT_WAIT);
    const again = await app.request(scanPath, { method: 'POST' });
    expect(again.status).toBe(400);
    expect(await again.json()).toMatchObject({ error: { code: 'LimitExceededException' } });
  });

  it('should store the scan setting and the KMS key of a repository', async () => {
    // Arrange
    const name = uniqueName(NAME_PREFIX);
    const input = { tagMutability: 'MUTABLE', exclusionFilters: [] };
    const readSettings = async () =>
      (await app.request(repositoryPath(name, '/scan-settings'))).json();

    // Act
    const repository = await createRepository({
      ...input,
      name,
      encryptionType: 'KMS',
      kmsKey: 'alias/aws/ecr',
      scanOnPush: true,
    });
    const settingsBefore = await readSettings();
    await sendJson(repositoryPath(name), 'PATCH', { ...input, scanOnPush: false });
    const settingsAfter = await readSettings();

    // Assert
    expect(repository).toMatchObject({ encryptionType: 'KMS', scanOnPush: true });
    expect(repository.kmsKey).toMatch(/^arn:aws:kms:us-east-1:/);
    expect(settingsBefore).toMatchObject({ scanSettings: { scanFrequency: 'SCAN_ON_PUSH' } });
    expect(settingsAfter).toMatchObject({ scanSettings: { scanFrequency: 'MANUAL' } });
  });

  it('should create, read, list, change and delete a namespaced repository', async () => {
    // Arrange
    const name = `${uniqueName(NAME_PREFIX)}/app`;

    // Act
    const created = await createRepository({
      name,
      tagMutability: 'IMMUTABLE',
      exclusionFilters: ['latest'],
    });
    const patch = await sendJson(repositoryPath(name), 'PATCH', {
      tagMutability: 'MUTABLE',
      exclusionFilters: [],
    });
    const read = (await (await app.request(repositoryPath(name))).json()) as {
      repository: RepositorySummary;
    };
    const list = (await (await app.request('/api/ecr/repositories')).json()) as {
      repositories: RepositorySummary[];
    };

    // Assert
    expect(created).toMatchObject({
      name,
      uri: `${emulatorHost}/${name}`,
      tagMutability: 'IMMUTABLE',
      tagMutabilityExclusions: ['latest'],
      encryptionType: 'AES256',
    });
    expect(patch.status).toBe(204);
    expect(read.repository).toMatchObject({
      tagMutability: 'MUTABLE',
      tagMutabilityExclusions: [],
    });
    expect(list.repositories.map((repository) => repository.name)).toContain(name);

    const deleted = await app.request(repositoryPath(name), { method: 'DELETE' });
    expect(deleted.status).toBe(204);
    expect((await app.request(repositoryPath(name))).status).toBe(404);
  });

  it('should answer 409 for a repository name that is taken', async () => {
    // Arrange
    const name = uniqueName(NAME_PREFIX);
    await createRepository({ name, tagMutability: 'MUTABLE' });

    // Act
    const response = await sendJson('/api/ecr/repositories', 'POST', {
      name,
      tagMutability: 'MUTABLE',
    });

    // Assert
    expect(response.status).toBe(409);
    expect(await response.json()).toMatchObject({
      error: { code: 'RepositoryAlreadyExistsException' },
    });
  });

  it('should store, read and delete a repository policy', async () => {
    // Arrange
    const name = uniqueName(NAME_PREFIX);
    await createRepository({ name, tagMutability: 'MUTABLE' });
    const policy = {
      Version: '2012-10-17',
      Statement: [
        {
          Sid: 'AllowPull',
          Effect: 'Allow',
          Principal: { AWS: 'arn:aws:iam::000000000000:root' },
          Action: ['ecr:BatchGetImage'],
        },
      ],
    };

    // Act
    const before = await (await app.request(repositoryPath(name, '/policy'))).json();
    const put = await sendJson(repositoryPath(name, '/policy'), 'PUT', {
      policy: JSON.stringify(policy),
      loaded: null,
    });
    const after = (await (await app.request(repositoryPath(name, '/policy'))).json()) as {
      policy: string;
    };
    const refusedSave = await sendJson(repositoryPath(name, '/policy'), 'PUT', {
      policy: '{}',
      loaded: null,
    });
    const refusedDelete = await sendJson(repositoryPath(name, '/policy'), 'DELETE', {
      loaded: null,
    });
    const removed = await sendJson(repositoryPath(name, '/policy'), 'DELETE', {
      loaded: after.policy,
    });

    // Assert
    expect(before).toEqual({ policy: null });
    expect(put.status).toBe(204);
    // The emulator stores the policy re-formatted and writes a one-item Action list as a string
    expect(JSON.parse(after.policy)).toMatchObject({
      Statement: [{ Sid: 'AllowPull', Effect: 'Allow', Action: 'ecr:BatchGetImage' }],
    });
    expect([refusedSave.status, refusedDelete.status]).toEqual([409, 409]);
    expect(removed.status).toBe(204);
  });

  it('should replace the tag set of a repository', async () => {
    // Arrange
    const name = uniqueName(NAME_PREFIX);
    await createRepository({ name, tagMutability: 'MUTABLE' });
    await sendJson(repositoryPath(name, '/tags'), 'PUT', { tags: { team: 'probe', env: 'dev' } });

    // Act
    const put = await sendJson(repositoryPath(name, '/tags'), 'PUT', { tags: { env: 'prod' } });
    const read = await (await app.request(repositoryPath(name, '/tags'))).json();

    // Assert
    expect(put.status).toBe(204);
    expect(read).toEqual({ tags: { env: 'prod' } });
  });

  it('should import a docker save archive, list, read and delete the image', async () => {
    // Arrange
    const name = uniqueName(NAME_PREFIX);
    await createRepository({ name, tagMutability: 'MUTABLE' });
    const image = ociImageArchive({ refName: 'latest', layers: [`layer ${name}`] });

    // Act
    const imported = await importArchive(name, image.archive);
    const again = await importArchive(name, image.archive);
    const list = (await (await app.request(repositoryPath(name, '/images'))).json()) as {
      images: ImageSummary[];
    };
    const detail = (await (
      await app.request(repositoryPath(name, `/images/${encodeURIComponent(image.manifestDigest)}`))
    ).json()) as { image: ImageDetail };
    const deleted = await sendJson(repositoryPath(name, '/images/batch-delete'), 'POST', {
      digests: [image.manifestDigest],
    });

    // Assert
    expect(imported.status).toBe(201);
    expect(((await imported.json()) as { image: ImageSummary }).image).toMatchObject({
      digest: image.manifestDigest,
      tags: ['latest'],
      type: 'Image',
    });
    expect(again.status).toBe(200);
    expect(list.images.map((listed) => listed.digest)).toEqual([image.manifestDigest]);
    expect(detail.image.manifest).toBe(image.manifest);
    expect(await deleted.json()).toEqual({ deleted: [image.manifestDigest], failures: [] });
  });

  it('should answer 400 for an upload that is not a docker save archive', async () => {
    // Arrange
    const name = uniqueName(NAME_PREFIX);
    await createRepository({ name, tagMutability: 'MUTABLE' });

    // Act
    const response = await importArchive(name, Buffer.alloc(1024, 'x'));

    // Assert
    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({
      error: { code: 'InvalidImageArchive', message: 'The file is not a tar archive.' },
    });
  });

  it('should answer 404 when importing into a repository that does not exist', async () => {
    // Act
    const response = await importArchive(uniqueName(NAME_PREFIX), ociImageArchive().archive);

    // Assert
    expect(response.status).toBe(404);
  });
});
