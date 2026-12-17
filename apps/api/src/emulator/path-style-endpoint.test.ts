import { describe, expect, it } from 'vitest';
import { pathStyleEndpointProvider } from './path-style-endpoint.js';

const provideEndpoint = pathStyleEndpointProvider({
  endpoint: 'https://127.0.0.1:9297',
  region: 'us-east-1',
});

describe('pathStyleEndpointProvider', () => {
  it('should keep the emulator host when the request names no bucket', () => {
    const endpoint = provideEndpoint({});

    expect(endpoint.url.href).toBe('https://127.0.0.1:9297/');
    expect(endpoint.properties.authSchemes).toMatchObject([{ signingName: 's3' }]);
  });

  it('should put a bucket in the path without a trailing slash', () => {
    const endpoint = provideEndpoint({ Bucket: 'demo' });

    expect(endpoint.url.href).toBe('https://127.0.0.1:9297/demo');
    expect(endpoint.properties.authSchemes).toMatchObject([{ signingName: 's3' }]);
  });

  it('should sign requests for a directory bucket as S3 Express', () => {
    const endpoint = provideEndpoint({ Bucket: 'demo--use1-az4--x-s3' });

    expect(endpoint.url.href).toBe('https://127.0.0.1:9297/demo--use1-az4--x-s3');
    expect(endpoint.properties.authSchemes).toMatchObject([{ signingName: 's3express' }]);
  });
});
