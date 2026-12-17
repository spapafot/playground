import { z } from 'zod';
import type { S3Context } from '../s3-context.js';
import type { ObjectRef } from './object-ref.js';

const MIN_EXPIRY_SECONDS = 60;
// The console's own limit: its credentials don't live longer
const MAX_EXPIRY_SECONDS = 12 * 60 * 60;
const MILLISECONDS_PER_SECOND = 1000;

export const presignedUrlSchema = z.object({
  expiresInSeconds: z.number().int().min(MIN_EXPIRY_SECONDS).max(MAX_EXPIRY_SECONDS),
});

export interface PresignedUrl {
  url: string;
  expiresAt: string;
}

interface PresignableRequest {
  method: string;
  protocol: string;
  hostname: string;
  port: number | undefined;
  path: string;
  query: Record<string, string>;
  headers: Record<string, string>;
}

interface Presigner {
  presign: (
    request: PresignableRequest,
    options: { expiresIn: number },
  ) => Promise<{ query?: Record<string, string> }>;
}

/** The client's type leaves open which kind of signer it has; Signature Version 4 can presign. */
function isPresigner(signer: object): signer is Presigner {
  return 'presign' in signer && typeof signer.presign === 'function';
}

/**
 * A link that downloads the object without credentials. Signed with the client's own signer, so
 * it needs no presigner package and points at the emulator.
 */
export async function createPresignedUrl(
  context: S3Context,
  { bucket, key, versionId }: ObjectRef,
  expiresInSeconds: number,
): Promise<PresignedUrl> {
  const { hostname, port, protocol, host } = new URL(context.endpoint);
  const signer = await context.s3().config.signer({
    name: 'sigv4',
    signingName: 's3',
    signingRegion: context.region,
    properties: {},
  });
  if (!isPresigner(signer)) throw new Error('The S3 client can not sign URLs.');
  const path = `/${bucket}/${key.split('/').map(encodeURIComponent).join('/')}`;
  const signed = await signer.presign(
    {
      method: 'GET',
      protocol,
      hostname,
      port: port ? Number(port) : undefined,
      path,
      query: versionId ? { versionId } : {},
      headers: { host, 'x-amz-content-sha256': 'UNSIGNED-PAYLOAD' },
    },
    { expiresIn: expiresInSeconds },
  );
  const query = new URLSearchParams(signed.query);
  return {
    url: `${context.endpoint.replace(/\/$/, '')}${path}?${query}`,
    expiresAt: new Date(Date.now() + expiresInSeconds * MILLISECONDS_PER_SECOND).toISOString(),
  };
}
