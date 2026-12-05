import { createHash } from 'node:crypto';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

// Builders for the tar archives `docker save` writes, used by the unit and live tests.

const BLOCK_SIZE = 512;
const OCTAL_RADIX = 8;

export interface TarInput {
  name: string;
  content: Buffer | string;
  /** Tar type flag; "0" is a regular file. */
  type?: string;
}

function header(name: string, size: number, type: string): Buffer {
  const block = Buffer.alloc(BLOCK_SIZE, 0);
  block.write(name.slice(0, 100), 0);
  block.write('0000644\0', 100);
  block.write('0000000\0', 108);
  block.write('0000000\0', 116);
  block.write(`${size.toString(OCTAL_RADIX).padStart(11, '0')}\0`, 124);
  block.write(`${'0'.repeat(11)}\0`, 136);
  block.write(' '.repeat(8), 148);
  block.write(type, 156);
  block.write('ustar\0', 257);
  block.write('00', 263);
  let checksum = 0;
  for (const byte of block) checksum += byte;
  block.write(`${checksum.toString(OCTAL_RADIX).padStart(6, '0')}\0 `, 148);
  return block;
}

export function tarArchive(inputs: readonly TarInput[]): Buffer {
  const parts: Buffer[] = [];
  for (const input of inputs) {
    const content = Buffer.isBuffer(input.content) ? input.content : Buffer.from(input.content);
    parts.push(header(input.name, content.length, input.type ?? '0'));
    parts.push(content, Buffer.alloc((BLOCK_SIZE - (content.length % BLOCK_SIZE)) % BLOCK_SIZE));
  }
  parts.push(Buffer.alloc(BLOCK_SIZE * 2));
  return Buffer.concat(parts);
}

export function sha256Digest(content: Buffer | string): string {
  return `sha256:${createHash('sha256').update(content).digest('hex')}`;
}

function blobName(digest: string): string {
  return `blobs/sha256/${digest.slice('sha256:'.length)}`;
}

export interface OciArchive {
  archive: Buffer;
  manifest: string;
  manifestDigest: string;
  configDigest: string;
  layerDigests: string[];
}

/** An OCI image layout as Docker 25+ `docker save` writes it, with one platform image. */
export function ociImageArchive(options: { refName?: string; layers?: string[] } = {}): OciArchive {
  const layers = (options.layers ?? ['layer one']).map((text) => Buffer.from(text));
  const config = Buffer.from(JSON.stringify({ architecture: 'amd64', os: 'linux' }));
  const configDigest = sha256Digest(config);
  const layerDigests = layers.map((layer) => sha256Digest(layer));
  const manifest = JSON.stringify({
    schemaVersion: 2,
    mediaType: 'application/vnd.oci.image.manifest.v1+json',
    config: {
      mediaType: 'application/vnd.oci.image.config.v1+json',
      digest: configDigest,
      size: config.length,
    },
    layers: layers.map((layer, index) => ({
      mediaType: 'application/vnd.oci.image.layer.v1.tar',
      digest: layerDigests[index],
      size: layer.length,
    })),
  });
  const manifestDigest = sha256Digest(manifest);
  const index = JSON.stringify({
    schemaVersion: 2,
    mediaType: 'application/vnd.oci.image.index.v1+json',
    manifests: [
      {
        mediaType: 'application/vnd.oci.image.manifest.v1+json',
        digest: manifestDigest,
        size: manifest.length,
        annotations: options.refName
          ? { 'org.opencontainers.image.ref.name': options.refName }
          : undefined,
      },
    ],
  });
  const archive = tarArchive([
    { name: 'blobs/', content: '', type: '5' },
    { name: blobName(manifestDigest), content: manifest },
    { name: blobName(configDigest), content: config },
    ...layers.map((layer, i) => ({ name: blobName(layerDigests[i] ?? ''), content: layer })),
    { name: 'index.json', content: index },
    { name: 'oci-layout', content: '{"imageLayoutVersion":"1.0.0"}' },
  ]);
  return { archive, manifest, manifestDigest, configDigest, layerDigests };
}

/** Writes an archive to a temporary file and returns its path and a clean-up function. */
export async function writeTemporaryArchive(
  archive: Buffer,
): Promise<{ archivePath: string; cleanUp: () => Promise<void> }> {
  const directory = await mkdtemp(path.join(os.tmpdir(), 'playground-ecr-test-'));
  const archivePath = path.join(directory, 'image.tar');
  await writeFile(archivePath, archive);
  return { archivePath, cleanUp: () => rm(directory, { recursive: true, force: true }) };
}
