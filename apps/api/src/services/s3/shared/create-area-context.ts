import { AccessAnalyzerClient } from '@aws-sdk/client-accessanalyzer';
import { IAMClient } from '@aws-sdk/client-iam';
import { S3ControlClient } from '@aws-sdk/client-s3-control';
import { S3FilesClient } from '@aws-sdk/client-s3files';
import { S3TablesClient } from '@aws-sdk/client-s3tables';
import { S3VectorsClient } from '@aws-sdk/client-s3vectors';
import { GetCallerIdentityCommand, type STSClient } from '@aws-sdk/client-sts';
import type { ServiceContext } from '../../service-module.js';
import { s3ControlEndpointProvider } from '../../../emulator/s3-endpoints.js';
import type { S3AreaContext } from './s3-area-context.js';

/** Asks STS once per client: the factory hands out a new client after an emulator restart. */
function createAccountIdReader(sts: () => STSClient): () => Promise<string> {
  const accountIds = new WeakMap<STSClient, string>();
  return async () => {
    const client = sts();
    const knownAccountId = accountIds.get(client);
    if (knownAccountId) return knownAccountId;
    const identity = await client.send(new GetCallerIdentityCommand({}));
    const accountId = identity.Account ?? '';
    accountIds.set(client, accountId);
    return accountId;
  };
}

export function createS3AreaContext({ clients, config }: ServiceContext): S3AreaContext {
  return {
    s3: clients.s3,
    s3Control: clients.provider('s3-control', (baseConfig) => {
      const controlConfig = {
        ...baseConfig,
        endpointProvider: s3ControlEndpointProvider(baseConfig),
      };
      return new S3ControlClient(controlConfig);
    }),
    s3Tables: clients.provider('s3-tables', (baseConfig) => new S3TablesClient(baseConfig)),
    s3Vectors: clients.provider('s3-vectors', (baseConfig) => new S3VectorsClient(baseConfig)),
    s3Files: clients.provider('s3-files', (baseConfig) => new S3FilesClient(baseConfig)),
    accessAnalyzer: clients.provider(
      's3-access-analyzer',
      (baseConfig) => new AccessAnalyzerClient(baseConfig),
    ),
    iam: clients.provider('s3-iam', (baseConfig) => new IAMClient(baseConfig)),
    accountId: createAccountIdReader(clients.sts),
    region: config.region,
  };
}
