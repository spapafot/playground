import { CloudWatchClient } from '@aws-sdk/client-cloudwatch';
import { CloudWatchLogsClient } from '@aws-sdk/client-cloudwatch-logs';
import { IAMClient } from '@aws-sdk/client-iam';
import { LambdaClient } from '@aws-sdk/client-lambda';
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
    // Own clients under own keys: Lambda creates execution roles and reads its log groups and
    // metrics without depending on the IAM and CloudWatch modules
    const context: LambdaContext = {
      lambda: clients.provider('lambda', (baseConfig) => new LambdaClient(baseConfig)),
      iam: clients.provider('lambda-iam', (baseConfig) => new IAMClient(baseConfig)),
      logs: clients.provider('lambda-logs', (baseConfig) => new CloudWatchLogsClient(baseConfig)),
      cloudWatch: clients.provider(
        'lambda-cloudwatch',
        (baseConfig) => new CloudWatchClient(baseConfig),
      ),
      downloadArchive: createArchiveDownloader(config, new EmulatorConnection(config)),
      region: config.region,
    };
    return { routes: createLambdaRoutes(context), countResources: () => countFunctions(context) };
  },
};
