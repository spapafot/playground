import { describe, expect, it } from 'vitest';
import { s3ControlEndpointProvider, s3EndpointProvider } from './s3-endpoints.js';

const CONFIG = { endpoint: 'https://127.0.0.1:9297', region: 'us-east-1' };

describe('s3EndpointProvider', () => {
  it('should keep the emulator host when the request names no bucket', () => {
    const endpoint = s3EndpointProvider(CONFIG)({});

    expect(endpoint.url.href).toBe('https://127.0.0.1:9297/');
    expect(endpoint.properties.authSchemes).toMatchObject([{ signingName: 's3' }]);
  });

  it('should put a bucket in the path without a trailing slash', () => {
    const endpoint = s3EndpointProvider(CONFIG)({ Bucket: 'demo' });

    expect(endpoint.url.href).toBe('https://127.0.0.1:9297/demo');
    expect(endpoint.properties.authSchemes).toMatchObject([{ signingName: 's3' }]);
  });

  it('should sign requests for a directory bucket as S3 Express', () => {
    const endpoint = s3EndpointProvider(CONFIG)({ Bucket: 'demo--use1-az4--x-s3' });

    expect(endpoint.url.href).toBe('https://127.0.0.1:9297/demo--use1-az4--x-s3');
    expect(endpoint.properties.authSchemes).toMatchObject([{ signingName: 's3express' }]);
  });
});

describe('s3ControlEndpointProvider', () => {
  it('should keep the host free of the account ID', () => {
    const endpoint = s3ControlEndpointProvider(CONFIG)();

    expect(endpoint.url.href).toBe('https://127.0.0.1:9297/');
    expect(endpoint.properties.authSchemes).toMatchObject([
      { signingName: 's3', signingRegion: 'us-east-1' },
    ]);
  });
});
