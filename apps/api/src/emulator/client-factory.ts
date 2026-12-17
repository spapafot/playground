import { S3Client } from '@aws-sdk/client-s3';
import { SQSClient } from '@aws-sdk/client-sqs';
import { STSClient } from '@aws-sdk/client-sts';
import { NodeHttpHandler } from '@smithy/node-http-handler';
import type { AppConfig } from '../config.js';
import type { EmulatorConnection, EmulatorCredentials } from './connection.js';
import { pathStyleEndpointProvider } from './path-style-endpoint.js';

// One retry is enough locally and keeps failures fast when the emulator is down
const MAX_ATTEMPTS = 2;

/** The settings every emulator client shares; spread it into the SDK client config. */
export interface BaseClientConfig {
  endpoint: string;
  region: string;
  credentials: EmulatorCredentials;
  requestHandler: NodeHttpHandler;
  disableHostPrefix: boolean;
  maxAttempts: number;
}

interface CachedClient<Client> {
  client: Client;
  sessionVersion: number;
}

export class ClientFactory {
  private readonly cache = new Map<string, CachedClient<unknown>>();
  private readonly providerKeys = new Set<string>();

  constructor(
    private readonly config: AppConfig,
    private readonly connection: EmulatorConnection,
  ) {}

  s3 = (): S3Client =>
    this.getClient('s3', (baseConfig) => {
      const s3Config = {
        ...baseConfig,
        // The emulator only accepts path-style addressing
        forcePathStyle: true,
        endpointProvider: pathStyleEndpointProvider(baseConfig),
        // Directory buckets take the emulator's own credentials, so no CreateSession call first
        disableS3ExpressSessionAuth: true,
        requestChecksumCalculation: 'WHEN_REQUIRED' as const,
        responseChecksumValidation: 'WHEN_REQUIRED' as const,
      };
      return new S3Client(s3Config);
    });

  sqs = (): SQSClient =>
    this.getClient(
      'sqs',
      (baseConfig) =>
        new SQSClient({
          ...baseConfig,
          // The emulator returns queue URLs on the real amazonaws.com host (aws-emulator
          // issue #25). Without this the SDK would send later calls to real AWS.
          useQueueUrlAsEndpoint: false,
        }),
    );

  sts = (): STSClient => this.getClient('sts', (baseConfig) => new STSClient(baseConfig));

  /**
   * Returns a getter for a cached client that is rebuilt after an emulator restart.
   * Use the service id as the key.
   */
  provider<Client>(key: string, create: (baseConfig: BaseClientConfig) => Client): () => Client {
    // The cache is keyed by name, so a second provider with the same key would be handed the
    // first one's client under the wrong type
    if (this.providerKeys.has(key)) {
      throw new Error(`A client provider for "${key}" already exists.`);
    }
    this.providerKeys.add(key);
    return () => this.getClient(key, create);
  }

  private getClient<Client>(key: string, create: (baseConfig: BaseClientConfig) => Client): Client {
    const session = this.connection.getSession();
    const cached = this.cache.get(key) as CachedClient<Client> | undefined;
    if (cached?.sessionVersion === session.version) return cached.client;

    const client = create(this.buildBaseConfig());
    this.cache.set(key, { client, sessionVersion: session.version });
    return client;
  }

  private buildBaseConfig(): BaseClientConfig {
    const session = this.connection.getSession();
    return {
      endpoint: this.config.emulatorEndpoint,
      region: this.config.region,
      credentials: session.credentials,
      requestHandler: new NodeHttpHandler({ httpsAgent: session.httpsAgent }),
      // The emulator serves every service on one host, so host prefixes cannot resolve
      disableHostPrefix: true,
      maxAttempts: MAX_ATTEMPTS,
    };
  }
}
