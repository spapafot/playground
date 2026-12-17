import type { BaseClientConfig } from './client-factory.js';

const DIRECTORY_BUCKET_SUFFIX = '--x-s3';

interface EndpointParameters {
  Bucket?: string;
}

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

/**
 * Sends every S3 and S3 Control request to the emulator's one host, with the bucket in the path.
 *
 * The SDK's own endpoint rules don't fit an emulator on an IP address, and disableHostPrefix does
 * not change them: S3 Control puts the account ID in front of the host
 * (https://<account>.127.0.0.1), and a directory bucket gets a doubled slash, which the emulator
 * reads as the start of the object key.
 */
export function pathStyleEndpointProvider(
  baseConfig: Pick<BaseClientConfig, 'endpoint' | 'region'>,
): (parameters: EndpointParameters) => EmulatorEndpoint {
  return ({ Bucket: bucket }) => ({
    url: new URL(
      bucket ? `${baseConfig.endpoint}/${encodeURIComponent(bucket)}` : baseConfig.endpoint,
    ),
    headers: {},
    properties: {
      authSchemes: [
        {
          name: 'sigv4',
          signingName: bucket?.endsWith(DIRECTORY_BUCKET_SUFFIX) ? 's3express' : 's3',
          signingRegion: baseConfig.region,
          properties: {},
        },
      ],
    },
  });
}
