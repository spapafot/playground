import { Readable } from 'node:stream';
import {
  CreateManagedLoginBrandingCommand,
  ListUserPoolsCommand,
} from '@aws-sdk/client-cognito-identity-provider';
import type { NodeHttpHandler } from '@smithy/node-http-handler';
import { describe, expect, it } from 'vitest';
import type { BaseClientConfig } from '../../emulator/client-factory.js';
import { createCognitoClient, trimOverPreciseEpochs } from './cognito-client.js';

/** A request handler that answers every call with one fixed JSON body. */
function fixedResponseHandler(body: string) {
  return {
    handle: async () => ({
      response: {
        statusCode: 200,
        headers: { 'content-type': 'application/x-amz-json-1.1' },
        body: Readable.from([Buffer.from(body)]),
      },
    }),
    updateHttpClientConfig: () => undefined,
    httpHandlerConfigs: () => ({}),
    destroy: () => undefined,
  } as unknown as NodeHttpHandler;
}

function clientAnswering(body: string) {
  const baseConfig: BaseClientConfig = {
    endpoint: 'https://127.0.0.1:9297',
    region: 'us-east-1',
    credentials: { accessKeyId: 'test', secretAccessKey: 'test' },
    requestHandler: fixedResponseHandler(body),
    disableHostPrefix: true,
    maxAttempts: 1,
  };
  return createCognitoClient(baseConfig);
}

describe('trimOverPreciseEpochs', () => {
  it('should cut date members to milliseconds', () => {
    const json = '{"CreationDate":1795178101.883623123,"LastModifiedDate":1795178101.9}';

    expect(trimOverPreciseEpochs(json)).toBe(
      '{"CreationDate":1795178101.883,"LastModifiedDate":1795178101.9}',
    );
  });

  it('should leave other numbers alone', () => {
    const json = '{"Value":1.123456789,"CreationDate":"2026-11-20T12:00:00.000Z"}';

    expect(trimOverPreciseEpochs(json)).toBe(json);
  });
});

describe('createCognitoClient', () => {
  it('should parse a managed login branding answer with nanosecond timestamps', async () => {
    // Arrange: the emulator's answer, verbatim apart from the ids
    const client = clientAnswering(
      '{"ManagedLoginBranding":{"ManagedLoginBrandingId":"style-1","UserPoolId":"us-east-1_abc",' +
        '"UseCognitoProvidedValues":true,"Assets":[],"CreationDate":1795178101.883623123,' +
        '"LastModifiedDate":1795178101.883623123}}',
    );

    // Act
    const output = await client.send(
      new CreateManagedLoginBrandingCommand({ UserPoolId: 'us-east-1_abc', ClientId: 'client' }),
    );

    // Assert
    expect(output.ManagedLoginBranding?.ManagedLoginBrandingId).toBe('style-1');
    expect(output.ManagedLoginBranding?.CreationDate?.toISOString()).toBe(
      '2026-11-20T12:35:01.883Z',
    );
  });

  it('should leave the answers of other operations untouched', async () => {
    const client = clientAnswering(
      '{"UserPools":[{"Id":"us-east-1_abc","Name":"pool","CreationDate":1795178101.5}]}',
    );

    const output = await client.send(new ListUserPoolsCommand({ MaxResults: 10 }));

    expect(output.UserPools?.[0]?.Name).toBe('pool');
  });
});
