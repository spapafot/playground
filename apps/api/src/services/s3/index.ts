import { CloudWatchClient } from '@aws-sdk/client-cloudwatch';
import { LambdaClient } from '@aws-sdk/client-lambda';
import { SNSClient } from '@aws-sdk/client-sns';
import type { ServiceModule } from '../service-module.js';
import { createS3AreaRoutes } from './area-routes.js';
import { listBuckets } from './buckets/buckets-service.js';
import { createS3Routes } from './routes.js';
import type { S3Context } from './s3-context.js';
import { createS3AreaContext } from './shared/create-area-context.js';

export const s3Module: ServiceModule = {
  id: 's3',
  name: 'S3',
  resourceLabel: 'Buckets',
  create: (serviceContext) => {
    const { clients, config } = serviceContext;
    const areaContext = createS3AreaContext(serviceContext);
    const context: S3Context = {
      s3: clients.s3,
      // One S3 Control client, with the endpoint provider that fits an emulator on an IP address
      s3Control: areaContext.s3Control,
      sqs: clients.sqs,
      // The SNS and Lambda modules own "sns" and "lambda"; these keys keep the clients apart
      sns: clients.provider('s3-sns', (baseConfig) => new SNSClient(baseConfig)),
      lambda: clients.provider('s3-lambda', (baseConfig) => new LambdaClient(baseConfig)),
      iam: areaContext.iam,
      cloudWatch: clients.provider(
        's3-buckets-cloudwatch',
        (baseConfig) => new CloudWatchClient(baseConfig),
      ),
      getAccountId: areaContext.accountId,
      region: config.region,
      endpoint: config.emulatorEndpoint,
    };
    return {
      routes: createS3Routes(context).route('/', createS3AreaRoutes(areaContext)),
      countResources: async () => (await listBuckets(context)).length,
    };
  },
};
