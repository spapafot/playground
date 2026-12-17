import { CloudWatchClient } from '@aws-sdk/client-cloudwatch';
import { CloudWatchLogsClient } from '@aws-sdk/client-cloudwatch-logs';
import { EC2Client } from '@aws-sdk/client-ec2';
import { EventBridgeClient } from '@aws-sdk/client-eventbridge';
import { IAMClient } from '@aws-sdk/client-iam';
import { LambdaClient } from '@aws-sdk/client-lambda';
import { RDSClient } from '@aws-sdk/client-rds';
import { S3Client } from '@aws-sdk/client-s3';
import { SNSClient } from '@aws-sdk/client-sns';
import { SQSClient } from '@aws-sdk/client-sqs';
import { EmulatorConnection } from '../../emulator/connection.js';
import type { ServiceModule } from '../service-module.js';
import { createArchiveDownloader } from './code/archive-download.js';
import { countFunctions } from './functions/functions-service.js';
import type { LambdaContext } from './lambda-context.js';
import { createLambdaRoutes } from './routes.js';

export const lambdaModule: ServiceModule = {
  id: 'lambda',
  name: 'Lambda',
  resourceLabel: 'Functions',
  create: ({ clients, config }) => {
    // Own clients under own keys: Lambda reads and connects other services' resources without
    // depending on their modules
    const context: LambdaContext = {
      lambda: clients.provider('lambda', (baseConfig) => new LambdaClient(baseConfig)),
      iam: clients.provider('lambda-iam', (baseConfig) => new IAMClient(baseConfig)),
      logs: clients.provider('lambda-logs', (baseConfig) => new CloudWatchLogsClient(baseConfig)),
      cloudWatch: clients.provider(
        'lambda-cloudwatch',
        (baseConfig) => new CloudWatchClient(baseConfig),
      ),
      ec2: clients.provider('lambda-ec2', (baseConfig) => new EC2Client(baseConfig)),
      rds: clients.provider('lambda-rds', (baseConfig) => new RDSClient(baseConfig)),
      eventBridge: clients.provider(
        'lambda-eventbridge',
        (baseConfig) => new EventBridgeClient(baseConfig),
      ),
      s3: clients.provider(
        'lambda-s3',
        (baseConfig) =>
          new S3Client({
            ...baseConfig,
            // The emulator only accepts path-style addressing
            forcePathStyle: true,
            requestChecksumCalculation: 'WHEN_REQUIRED',
            responseChecksumValidation: 'WHEN_REQUIRED',
          }),
      ),
      sns: clients.provider('lambda-sns', (baseConfig) => new SNSClient(baseConfig)),
      sqs: clients.provider(
        'lambda-sqs',
        // The emulator returns queue URLs on the real amazonaws.com host
        (baseConfig) => new SQSClient({ ...baseConfig, useQueueUrlAsEndpoint: false }),
      ),
      downloadArchive: createArchiveDownloader(config, new EmulatorConnection(config)),
      region: config.region,
    };
    return { routes: createLambdaRoutes(context), countResources: () => countFunctions(context) };
  },
};
