import { createHash } from 'node:crypto';
import { type FileHandle, open } from 'node:fs/promises';
import {
  BatchCheckLayerAvailabilityCommand,
  CompleteLayerUploadCommand,
  type ECRClient,
  InitiateLayerUploadCommand,
  PutImageCommand,
  UploadLayerPartCommand,
} from '@aws-sdk/client-ecr';
import { InvalidTarArchiveError, readTarEntry, readTarIndex, type TarEntry } from './tar-reader.js';

const OCI_INDEX_FILE = 'index.json';
const DOCKER_MANIFEST_FILE = 'manifest.json';
const MAX_JSON_ENTRY_SIZE = 4 * 1024 * 1024;
/** ECR answers its own part size; this is the fallback and the hashing chunk. */
const DEFAULT_PART_SIZE = 10 * 1024 * 1024;
const LAYER_CHECK_BATCH_SIZE = 100;
const HTTP_BAD_REQUEST = 400;

const OCI_INDEX_MEDIA_TYPE = 'application/vnd.oci.image.index.v1+json';
const DOCKER_MANIFEST_LIST_MEDIA_TYPE = 'application/vnd.docker.distribution.manifest.list.v2+json';
const DOCKER_MANIFEST_MEDIA_TYPE = 'application/vnd.docker.distribution.manifest.v2+json';
const DOCKER_CONFIG_MEDIA_TYPE = 'application/vnd.docker.container.image.v1+json';
// `docker save` before Docker 25 wrote uncompressed layer tars
const DOCKER_UNCOMPRESSED_LAYER_MEDIA_TYPE = 'application/vnd.docker.image.rootfs.diff.tar';
const INDEX_MEDIA_TYPES = new Set([OCI_INDEX_MEDIA_TYPE, DOCKER_MANIFEST_LIST_MEDIA_TYPE]);
/** Build attestations sit in an image index with this platform. */
const ATTESTATION_PLATFORM = 'unknown';
const OCI_REF_NAME_ANNOTATION = 'org.opencontainers.image.ref.name';
const IMAGE_ALREADY_EXISTS = 'ImageAlreadyExistsException';
const IMAGE_TAG_PATTERN = /^[A-Za-z0-9_][A-Za-z0-9_.-]{0,127}$/;

interface Descriptor {
  mediaType?: string;
  digest: string;
  size?: number;
  platform?: { os?: string; architecture?: string };
  annotations?: Record<string, string>;
}

interface ImageManifest {
  mediaType?: string;
  config: Descriptor;
  layers: Descriptor[];
}

interface DockerArchiveManifestEntry {
  Config: string;
  RepoTags?: string[] | null;
  Layers: string[];
}

interface ArchiveBlob {
  digest: string;
  entry: TarEntry;
}

/** The one image an archive holds: its manifest as pushed, and the blobs it needs. */
export interface ArchiveImage {
  manifest: string;
  mediaType: string;
  blobs: ArchiveBlob[];
  /** The tag the archive names the image by, if any. */
  tag: string | undefined;
}

export interface ImportedImage {
  digest: string;
  tag: string | undefined;
  /** False when the repository already held this image under this tag. */
  created: boolean;
}

/** Turns into a 400 with the code InvalidImageArchive through the global error handler. */
export function invalidArchive(message: string): Error {
  return Object.assign(new Error(message), {
    name: 'InvalidImageArchive',
    $metadata: { httpStatusCode: HTTP_BAD_REQUEST },
  });
}

function blobEntryName(digest: string): string {
  const [algorithm, hex] = digest.split(':');
  return `blobs/${algorithm}/${hex}`;
}

async function readJson<T>(file: FileHandle, entry: TarEntry): Promise<T> {
  if (entry.size > MAX_JSON_ENTRY_SIZE) {
    throw invalidArchive(`The archive file ${entry.name} is too large to be image metadata.`);
  }
  try {
    return JSON.parse((await readTarEntry(file, entry)).toString('utf8')) as T;
  } catch {
    throw invalidArchive(`The archive file ${entry.name} is not valid JSON.`);
  }
}

function requireEntry(entries: Map<string, TarEntry>, name: string): TarEntry {
  const entry = entries.get(name);
  if (!entry) throw invalidArchive(`The archive is missing ${name}.`);
  return entry;
}

/** A tag from "name:tag", "registry:5000/name:tag" or a bare tag, or undefined. */
export function tagFromReference(reference: string | undefined): string | undefined {
  if (!reference) return undefined;
  const lastColon = reference.lastIndexOf(':');
  const candidate = lastColon > reference.lastIndexOf('/') ? reference.slice(lastColon + 1) : '';
  const tag = candidate || (reference.includes('/') ? '' : reference);
  return IMAGE_TAG_PATTERN.test(tag) ? tag : undefined;
}

function distinctByDigest(descriptors: readonly Descriptor[]): Descriptor[] {
  const seen = new Map<string, Descriptor>();
  for (const descriptor of descriptors) {
    if (!seen.has(descriptor.digest)) seen.set(descriptor.digest, descriptor);
  }
  return [...seen.values()];
}

async function pickPlatformManifest(
  file: FileHandle,
  entries: Map<string, TarEntry>,
  index: Descriptor,
): Promise<Descriptor> {
  const nested = await readJson<{ manifests?: Descriptor[] }>(
    file,
    requireEntry(entries, blobEntryName(index.digest)),
  );
  // docker save with the containerd store keeps only the platforms pulled locally
  const candidate = (nested.manifests ?? []).find(
    (descriptor) =>
      descriptor.platform?.os !== ATTESTATION_PLATFORM &&
      !INDEX_MEDIA_TYPES.has(descriptor.mediaType ?? '') &&
      entries.has(blobEntryName(descriptor.digest)),
  );
  if (!candidate) {
    throw invalidArchive('The image index in the archive holds no platform image.');
  }
  return candidate;
}

function blobsOf(entries: Map<string, TarEntry>, manifest: ImageManifest): ArchiveBlob[] {
  const descriptors = distinctByDigest([manifest.config, ...manifest.layers]);
  return descriptors.map((descriptor) => ({
    digest: descriptor.digest,
    entry: requireEntry(entries, blobEntryName(descriptor.digest)),
  }));
}

/** Docker 25 and later: an OCI image layout, so the manifest is pushed byte for byte. */
async function resolveOciLayout(
  file: FileHandle,
  entries: Map<string, TarEntry>,
): Promise<ArchiveImage> {
  const index = await readJson<{ manifests?: Descriptor[] }>(
    file,
    requireEntry(entries, OCI_INDEX_FILE),
  );
  const images = distinctByDigest(index.manifests ?? []);
  if (images.length !== 1) {
    throw invalidArchive(`The archive holds ${images.length} images. Save one image per archive.`);
  }
  const [image] = images as [Descriptor];
  const descriptor = INDEX_MEDIA_TYPES.has(image.mediaType ?? '')
    ? await pickPlatformManifest(file, entries, image)
    : image;
  const manifestEntry = requireEntry(entries, blobEntryName(descriptor.digest));
  const manifestBytes = await readTarEntry(file, manifestEntry);
  let manifest: ImageManifest;
  try {
    manifest = JSON.parse(manifestBytes.toString('utf8')) as ImageManifest;
  } catch {
    throw invalidArchive('The image manifest in the archive is not valid JSON.');
  }
  const annotations = image.annotations ?? {};
  return {
    manifest: manifestBytes.toString('utf8'),
    mediaType: manifest.mediaType ?? descriptor.mediaType ?? DOCKER_MANIFEST_MEDIA_TYPE,
    blobs: blobsOf(entries, manifest),
    tag:
      tagFromReference(annotations[OCI_REF_NAME_ANNOTATION]) ??
      tagFromReference(annotations['io.containerd.image.name']),
  };
}

async function hashEntry(file: FileHandle, entry: TarEntry): Promise<string> {
  const hash = createHash('sha256');
  const chunk = Buffer.alloc(Math.min(DEFAULT_PART_SIZE, Math.max(entry.size, 1)));
  for (let offset = 0; offset < entry.size; offset += chunk.length) {
    const length = Math.min(chunk.length, entry.size - offset);
    await file.read(chunk, 0, length, entry.offset + offset);
    hash.update(chunk.subarray(0, length));
  }
  return `sha256:${hash.digest('hex')}`;
}

/** Docker before 25: manifest.json only, so Playground writes a Docker v2 manifest. */
async function resolveDockerArchive(
  file: FileHandle,
  entries: Map<string, TarEntry>,
): Promise<ArchiveImage> {
  const images = await readJson<DockerArchiveManifestEntry[]>(
    file,
    requireEntry(entries, DOCKER_MANIFEST_FILE),
  );
  if (!Array.isArray(images) || images.length !== 1) {
    throw invalidArchive(
      `The archive holds ${Array.isArray(images) ? images.length : 0} images. Save one image per archive.`,
    );
  }
  const [image] = images as [DockerArchiveManifestEntry];
  const configEntry = requireEntry(entries, image.Config);
  const layerEntries = image.Layers.map((name) => requireEntry(entries, name));
  const config = { entry: configEntry, digest: await hashEntry(file, configEntry) };
  const layers = await Promise.all(
    layerEntries.map(async (entry) => ({ entry, digest: await hashEntry(file, entry) })),
  );
  const manifest = {
    schemaVersion: 2,
    mediaType: DOCKER_MANIFEST_MEDIA_TYPE,
    config: { mediaType: DOCKER_CONFIG_MEDIA_TYPE, size: configEntry.size, digest: config.digest },
    layers: layers.map((layer) => ({
      mediaType: DOCKER_UNCOMPRESSED_LAYER_MEDIA_TYPE,
      size: layer.entry.size,
      digest: layer.digest,
    })),
  };
  const blobs = new Map([config, ...layers].map((blob) => [blob.digest, blob]));
  return {
    manifest: JSON.stringify(manifest),
    mediaType: DOCKER_MANIFEST_MEDIA_TYPE,
    blobs: [...blobs.values()],
    tag: tagFromReference(image.RepoTags?.[0]),
  };
}

export async function readArchiveImage(file: FileHandle): Promise<ArchiveImage> {
  let entries: Map<string, TarEntry>;
  try {
    entries = await readTarIndex(file);
  } catch (error) {
    if (error instanceof InvalidTarArchiveError) throw invalidArchive(error.message);
    throw error;
  }
  if (entries.has(OCI_INDEX_FILE)) return resolveOciLayout(file, entries);
  if (entries.has(DOCKER_MANIFEST_FILE)) return resolveDockerArchive(file, entries);
  throw invalidArchive(
    'The archive has no index.json or manifest.json. Create it with docker save.',
  );
}

async function findAvailableDigests(
  client: ECRClient,
  repositoryName: string,
  digests: readonly string[],
): Promise<Set<string>> {
  const available = new Set<string>();
  for (let start = 0; start < digests.length; start += LAYER_CHECK_BATCH_SIZE) {
    const response = await client.send(
      new BatchCheckLayerAvailabilityCommand({
        repositoryName,
        layerDigests: digests.slice(start, start + LAYER_CHECK_BATCH_SIZE),
      }),
    );
    for (const layer of response.layers ?? []) {
      if (layer.layerAvailability === 'AVAILABLE' && layer.layerDigest) {
        available.add(layer.layerDigest);
      }
    }
  }
  return available;
}

async function uploadBlob(
  client: ECRClient,
  repositoryName: string,
  file: FileHandle,
  blob: ArchiveBlob,
): Promise<void> {
  const started = await client.send(new InitiateLayerUploadCommand({ repositoryName }));
  const partSize = started.partSize ?? DEFAULT_PART_SIZE;
  for (let offset = 0; offset < blob.entry.size; offset += partSize) {
    const length = Math.min(partSize, blob.entry.size - offset);
    const part = Buffer.alloc(length);
    await file.read(part, 0, length, blob.entry.offset + offset);
    await client.send(
      new UploadLayerPartCommand({
        repositoryName,
        uploadId: started.uploadId,
        partFirstByte: offset,
        partLastByte: offset + length - 1,
        layerPartBlob: part,
      }),
    );
  }
  await client.send(
    new CompleteLayerUploadCommand({
      repositoryName,
      uploadId: started.uploadId,
      layerDigests: [blob.digest],
    }),
  );
}

/**
 * Pushes the image of a `docker save` archive through the ECR API, the push path the emulator
 * offers: its registry serves `docker pull` but refuses `docker push` uploads.
 */
export async function importImageArchive(
  client: ECRClient,
  input: { repositoryName: string; tag: string | undefined; archivePath: string },
): Promise<ImportedImage> {
  const file = await open(input.archivePath, 'r');
  try {
    const image = await readArchiveImage(file);
    const available = await findAvailableDigests(
      client,
      input.repositoryName,
      image.blobs.map((blob) => blob.digest),
    );
    for (const blob of image.blobs.filter((candidate) => !available.has(candidate.digest))) {
      await uploadBlob(client, input.repositoryName, file, blob);
    }
    const tag = input.tag ?? image.tag;
    const manifestDigest = `sha256:${createHash('sha256').update(image.manifest).digest('hex')}`;
    try {
      const response = await client.send(
        new PutImageCommand({
          repositoryName: input.repositoryName,
          imageManifest: image.manifest,
          imageManifestMediaType: image.mediaType,
          imageTag: tag,
        }),
      );
      return { digest: response.image?.imageId?.imageDigest ?? manifestDigest, tag, created: true };
    } catch (error) {
      // Importing the same image again is what a repeated docker push does: nothing changes
      if (error instanceof Error && error.name === IMAGE_ALREADY_EXISTS) {
        return { digest: manifestDigest, tag, created: false };
      }
      throw error;
    }
  } finally {
    await file.close();
  }
}
