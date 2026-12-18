import type { BaseClientConfig } from './client-factory.js';

/*
 * The SDK's own endpoint rules don't fit an emulator on an IP address, and disableHostPrefix does
 * not change them: S3 Control puts the account ID in front of the host
 * (https://<account>.127.0.0.1), and a directory bucket gets a doubled slash, which the emulator
 * reads as the start of the object key. These providers replace the rules.
 */

const DIRECTORY_BUCKET_SUFFIX = '--x-s3';

type EndpointConfig = Pick<BaseClientConfig, 'endpoint' | 'region'>;

/** What the SDK's endpoint rules return: the URL and how to sign for it. */
interface EmulatorEndpoint {
  url: URL;
  headers: Record<string, string[]>;
  properties: {
    authSchemes: {
      name: 'sigv4';
      signingName: string;
      signingRegion: string;
      properties: Record<string, never>;
    }[];
  };
}

function emulatorEndpoint(url: string, signingName: string, signingRegion: string) {
  const endpoint: EmulatorEndpoint = {
    url: new URL(url),
    headers: {},
    properties: { authSchemes: [{ name: 'sigv4', signingName, signingRegion, properties: {} }] },
  };
  return endpoint;
}

/** S3: the emulator's one host, with the bucket in the path. */
export function s3EndpointProvider({ endpoint, region }: EndpointConfig) {
  return ({ Bucket: bucket }: { Bucket?: string }): EmulatorEndpoint => {
    if (!bucket) return emulatorEndpoint(endpoint, 's3', region);
    const signingName = bucket.endsWith(DIRECTORY_BUCKET_SUFFIX) ? 's3express' : 's3';
    return emulatorEndpoint(`${endpoint}/${encodeURIComponent(bucket)}`, signingName, region);
  };
}

/** S3 Control: always the bare host; the account travels in a header and buckets in the request. */
export function s3ControlEndpointProvider({ endpoint, region }: EndpointConfig) {
  return (): EmulatorEndpoint => emulatorEndpoint(endpoint, 's3', region);
}
