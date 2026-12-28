import { createHash } from 'node:crypto';
import {
  CompleteLayerUploadCommand,
  type ECRClient,
  InitiateLayerUploadCommand,
  PutImageCommand,
  UploadLayerPartCommand,
} from '@aws-sdk/client-ecr';

// Tiny images for the live tests and the smoke scripts, pushed through the ECR API: they need no
// Docker and no docker login. scripts/smoke/ecr.mjs checks a real `docker push`.

const MANIFEST_TYPE = 'application/vnd.oci.image.manifest.v1+json';
const CONFIG_TYPE = 'application/vnd.oci.image.config.v1+json';
const LAYER_TYPE = 'application/vnd.oci.image.layer.v1.tar';

export interface TestImage {
  manifest: string;
  digest: string;
}

function sha256Digest(content: Buffer | string): string {
  return `sha256:${createHash('sha256').update(content).digest('hex')}`;
}

function describeBlob(mediaType: string, blob: Buffer) {
  return { mediaType, digest: sha256Digest(blob), size: blob.length };
}

async function uploadBlob(client: ECRClient, repositoryName: string, blob: Buffer): Promise<void> {
  const { uploadId } = await client.send(new InitiateLayerUploadCommand({ repositoryName }));
  await client.send(
    new UploadLayerPartCommand({
      repositoryName,
      uploadId,
      partFirstByte: 0,
      partLastByte: blob.length - 1,
      layerPartBlob: blob,
    }),
  );
  await client.send(
    new CompleteLayerUploadCommand({
      repositoryName,
      uploadId,
      layerDigests: [sha256Digest(blob)],
    }),
  );
}

/** `content` is the only layer. Give each image its own: ECR refuses a layer it already has. */
export async function pushTestImage(
  client: ECRClient,
  { repositoryName, tag, content }: { repositoryName: string; tag: string; content: string },
): Promise<TestImage> {
  const layer = Buffer.from(content);
  const config = Buffer.from(JSON.stringify({ architecture: 'amd64', os: 'linux', tag }));
  const manifest = JSON.stringify({
    schemaVersion: 2,
    mediaType: MANIFEST_TYPE,
    config: describeBlob(CONFIG_TYPE, config),
    layers: [describeBlob(LAYER_TYPE, layer)],
  });
  await uploadBlob(client, repositoryName, config);
  await uploadBlob(client, repositoryName, layer);
  await client.send(
    new PutImageCommand({
      repositoryName,
      imageManifest: manifest,
      imageManifestMediaType: MANIFEST_TYPE,
      imageTag: tag,
    }),
  );
  return { manifest, digest: sha256Digest(manifest) };
}
