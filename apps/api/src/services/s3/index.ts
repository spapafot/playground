import { CloudWatchClient } from '@aws-sdk/client-cloudwatch';
import { IAMClient } from '@aws-sdk/client-iam';
import { LambdaClient } from '@aws-sdk/client-lambda';
import { S3ControlClient } from '@aws-sdk/client-s3-control';
import { SNSClient } from '@aws-sdk/client-sns';
import { GetCallerIdentityCommand } from '@aws-sdk/client-sts';
import type { ServiceModule } from '../service-module.js';
import { listBuckets } from './buckets/buckets-service.js';
import { createS3Routes } from './routes.js';
import type { S3Context } from './s3-context.js';

export const s3Module: ServiceModule = {
  id: 's3',
  name: 'S3',
  resourceLabel: 'Buckets',
  create: ({ clients, config }) => {
    const context: S3Context = {
      s3: clients.s3,
      s3Control: clients.provider(
        's3-buckets-control',
        (baseConfig) =>
          new S3ControlClient({
            ...baseConfig,
            // The SDK puts the account ID in front of the host, which an IP address can't take
            endpointProvider: () => ({ url: new URL(baseConfig.endpoint) }),
          }),
      ),
      sqs: clients.sqs,
      // The SNS and Lambda modules own "sns" and "lambda"; these keys keep the clients apart
      sns: clients.provider('s3-sns', (baseConfig) => new SNSClient(baseConfig)),
      lambda: clients.provider('s3-lambda', (baseConfig) => new LambdaClient(baseConfig)),
      iam: clients.provider('s3-buckets-iam', (baseConfig) => new IAMClient(baseConfig)),
      cloudWatch: clients.provider(
        's3-buckets-cloudwatch',
        (baseConfig) => new CloudWatchClient(baseConfig),
      ),
      getAccountId: async () => {
        const identity = await clients.sts().send(new GetCallerIdentityCommand({}));
        return identity.Account ?? '';
      },
      region: config.region,
      endpoint: config.emulatorEndpoint,
    };
    return {
      routes: createS3Routes(context),
      countResources: async () => (await listBuckets(context)).length,
    };
  },
};
