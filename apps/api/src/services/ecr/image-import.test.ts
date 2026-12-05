import {
  BatchCheckLayerAvailabilityCommand,
  CompleteLayerUploadCommand,
  ECRClient,
  ImageAlreadyExistsException,
  InitiateLayerUploadCommand,
  PutImageCommand,
  UploadLayerPartCommand,
} from '@aws-sdk/client-ecr';
import { mockClient } from 'aws-sdk-client-mock';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { importImageArchive, tagFromReference } from './image-import.js';
import {
  ociImageArchive,
  sha256Digest,
  tarArchive,
  writeTemporaryArchive,
  type TarInput,
} from './test-archives.js';

const REPOSITORY = 'lc-ecr-unit';
const ecrMock = mockClient(ECRClient);
const client = new ECRClient({ region: 'us-east-1' });
const cleanUps: Array<() => Promise<void>> = [];

async function importArchive(archive: Buffer, tag?: string) {
  const { archivePath, cleanUp } = await writeTemporaryArchive(archive);
  cleanUps.push(cleanUp);
  return importImageArchive(client, { repositoryName: REPOSITORY, tag, archivePath });
}

function uploadedParts(): Buffer[] {
  return ecrMock
    .commandCalls(UploadLayerPartCommand)
    .map((call) => Buffer.from(call.args[0].input.layerPartBlob ?? new Uint8Array()));
}

function completedDigests(): string[] {
  return ecrMock
    .commandCalls(CompleteLayerUploadCommand)
    .flatMap((call) => call.args[0].input.layerDigests ?? []);
}

beforeEach(() => {
  ecrMock.reset();
  ecrMock.on(BatchCheckLayerAvailabilityCommand).callsFake((input: { layerDigests: string[] }) => ({
    layers: input.layerDigests.map((layerDigest) => ({
      layerDigest,
      layerAvailability: 'UNAVAILABLE',
    })),
  }));
  ecrMock.on(InitiateLayerUploadCommand).resolves({ uploadId: 'upload-1', partSize: 10_485_760 });
  ecrMock.on(UploadLayerPartCommand).resolves({});
  ecrMock.on(CompleteLayerUploadCommand).resolves({});
  ecrMock.on(PutImageCommand).callsFake((input: { imageManifest: string; imageTag?: string }) => ({
    image: {
      imageId: { imageDigest: sha256Digest(input.imageManifest), imageTag: input.imageTag },
    },
  }));
});

afterEach(async () => {
  await Promise.all(cleanUps.splice(0).map((cleanUp) => cleanUp()));
});

describe('importImageArchive', () => {
  describe('when the archive is an OCI image layout (Docker 25+)', () => {
    it('should upload the config and layers and put the manifest byte for byte', async () => {
      // Arrange
      const image = ociImageArchive({ refName: 'latest', layers: ['first layer', 'second layer'] });

      // Act
      const imported = await importArchive(image.archive);

      // Assert
      expect(completedDigests()).toEqual([image.configDigest, ...image.layerDigests]);
      const put = ecrMock.commandCalls(PutImageCommand)[0]?.args[0].input;
      expect(put).toEqual({
        repositoryName: REPOSITORY,
        imageManifest: image.manifest,
        imageManifestMediaType: 'application/vnd.oci.image.manifest.v1+json',
        imageTag: 'latest',
      });
      expect(imported).toEqual({ digest: image.manifestDigest, tag: 'latest', created: true });
    });

    it('should use the tag it is given over the tag the archive names', async () => {
      // Arrange
      const image = ociImageArchive({ refName: 'latest' });

      // Act
      const imported = await importArchive(image.archive, 'v2');

      // Assert
      expect(ecrMock.commandCalls(PutImageCommand)[0]?.args[0].input.imageTag).toBe('v2');
      expect(imported.tag).toBe('v2');
    });

    it('should skip the layers the repository already has', async () => {
      // Arrange
      const image = ociImageArchive({ layers: ['shared layer'] });
      ecrMock.on(BatchCheckLayerAvailabilityCommand).resolves({
        layers: [
          { layerDigest: image.configDigest, layerAvailability: 'UNAVAILABLE' },
          { layerDigest: image.layerDigests[0], layerAvailability: 'AVAILABLE' },
        ],
      });

      // Act
      await importArchive(image.archive);

      // Assert
      expect(completedDigests()).toEqual([image.configDigest]);
    });

    it('should upload a blob in parts of the size ECR answers', async () => {
      // Arrange
      const image = ociImageArchive({ layers: ['0123456789'] });
      ecrMock.on(InitiateLayerUploadCommand).resolves({ uploadId: 'upload-1', partSize: 4 });

      // Act
      await importArchive(image.archive);

      // Assert
      const layerParts = ecrMock
        .commandCalls(UploadLayerPartCommand)
        .map((call) => call.args[0].input)
        .filter((input) =>
          Buffer.from(input.layerPartBlob ?? [])
            .toString()
            .match(/^\d+$/),
        );
      expect(layerParts.map((part) => [part.partFirstByte, part.partLastByte])).toEqual([
        [0, 3],
        [4, 7],
        [8, 9],
      ]);
      expect(Buffer.concat(uploadedParts()).toString()).toContain('0123456789');
    });

    it('should pick the platform image of an image index and skip attestations', async () => {
      // Arrange
      const platform = ociImageArchive({ layers: ['platform layer'] });
      const attestation = sha256Digest('attestation manifest');
      const nestedIndex = JSON.stringify({
        schemaVersion: 2,
        mediaType: 'application/vnd.oci.image.index.v1+json',
        manifests: [
          {
            mediaType: 'application/vnd.oci.image.manifest.v1+json',
            digest: attestation,
            platform: { os: 'unknown', architecture: 'unknown' },
          },
          {
            mediaType: 'application/vnd.oci.image.manifest.v1+json',
            digest: platform.manifestDigest,
            platform: { os: 'linux', architecture: 'amd64' },
          },
        ],
      });
      const nestedDigest = sha256Digest(nestedIndex);
      const blob = (digest: string, content: string | Buffer): TarInput => ({
        name: `blobs/sha256/${digest.slice(7)}`,
        content,
      });
      const archive = tarArchive([
        blob(nestedDigest, nestedIndex),
        blob(attestation, 'attestation manifest'),
        blob(platform.manifestDigest, platform.manifest),
        blob(platform.configDigest, JSON.stringify({ architecture: 'amd64', os: 'linux' })),
        blob(platform.layerDigests[0] ?? '', 'platform layer'),
        {
          name: 'index.json',
          content: JSON.stringify({
            schemaVersion: 2,
            manifests: [
              {
                mediaType: 'application/vnd.oci.image.index.v1+json',
                digest: nestedDigest,
                annotations: { 'io.containerd.image.name': 'docker.io/library/app:1.0' },
              },
            ],
          }),
        },
      ]);

      // Act
      const imported = await importArchive(archive);

      // Assert
      expect(ecrMock.commandCalls(PutImageCommand)[0]?.args[0].input.imageManifest).toBe(
        platform.manifest,
      );
      expect(imported.tag).toBe('1.0');
    });

    it('should refuse an archive that holds two images', async () => {
      // Arrange
      const first = ociImageArchive({ layers: ['a'] });
      const index = JSON.stringify({
        schemaVersion: 2,
        manifests: [
          { mediaType: 'application/vnd.oci.image.manifest.v1+json', digest: first.manifestDigest },
          { mediaType: 'application/vnd.oci.image.manifest.v1+json', digest: sha256Digest('x') },
        ],
      });
      const archive = tarArchive([{ name: 'index.json', content: index }]);

      // Act
      const result = importArchive(archive);

      // Assert
      await expect(result).rejects.toMatchObject({
        name: 'InvalidImageArchive',
        message: 'The archive holds 2 images. Save one image per archive.',
        $metadata: { httpStatusCode: 400 },
      });
      expect(ecrMock.commandCalls(PutImageCommand)).toHaveLength(0);
    });

    it('should report the image as already there when the repository holds it under the tag', async () => {
      // Arrange
      const image = ociImageArchive({ refName: 'latest' });
      ecrMock
        .on(PutImageCommand)
        .rejects(new ImageAlreadyExistsException({ message: 'exists', $metadata: {} }));

      // Act
      const imported = await importArchive(image.archive);

      // Assert
      expect(imported).toEqual({ digest: image.manifestDigest, tag: 'latest', created: false });
    });
  });

  describe('when the archive is the older docker save layout', () => {
    it('should build a Docker v2 manifest from manifest.json with the blob digests', async () => {
      // Arrange
      const config = '{"os":"linux"}';
      const layer = 'legacy layer tar';
      const archive = tarArchive([
        { name: 'abc/layer.tar', content: layer },
        { name: 'config.json', content: config },
        {
          name: 'manifest.json',
          content: JSON.stringify([
            { Config: 'config.json', RepoTags: ['app:legacy'], Layers: ['abc/layer.tar'] },
          ]),
        },
      ]);

      // Act
      const imported = await importArchive(archive);

      // Assert
      const put = ecrMock.commandCalls(PutImageCommand)[0]?.args[0].input;
      expect(JSON.parse(put?.imageManifest ?? '{}')).toEqual({
        schemaVersion: 2,
        mediaType: 'application/vnd.docker.distribution.manifest.v2+json',
        config: {
          mediaType: 'application/vnd.docker.container.image.v1+json',
          size: config.length,
          digest: sha256Digest(config),
        },
        layers: [
          {
            mediaType: 'application/vnd.docker.image.rootfs.diff.tar',
            size: layer.length,
            digest: sha256Digest(layer),
          },
        ],
      });
      expect(completedDigests()).toEqual([sha256Digest(config), sha256Digest(layer)]);
      expect(imported.tag).toBe('legacy');
    });
  });

  it('should refuse a tar archive that docker save did not write', async () => {
    // Arrange
    const archive = tarArchive([{ name: 'readme.txt', content: 'hello' }]);

    // Act
    const result = importArchive(archive);

    // Assert
    await expect(result).rejects.toMatchObject({
      name: 'InvalidImageArchive',
      message: 'The archive has no index.json or manifest.json. Create it with docker save.',
    });
  });

  it('should refuse a file that is not a tar archive', async () => {
    // Arrange
    const notTar = Buffer.alloc(1024, 'x');

    // Act
    const result = importArchive(notTar);

    // Assert
    await expect(result).rejects.toMatchObject({
      name: 'InvalidImageArchive',
      message: 'The file is not a tar archive.',
    });
  });
});

describe('tagFromReference', () => {
  it.each([
    ['latest', 'latest'],
    ['app:1.0', '1.0'],
    ['docker.io/library/app:latest', 'latest'],
    ['localhost:5000/app', undefined],
    ['docker.io/library/app', undefined],
    [undefined, undefined],
  ])('should read %s as the tag %s', (reference, tag) => {
    expect(tagFromReference(reference)).toBe(tag);
  });
});
