import { CloudWatchClient } from '@aws-sdk/client-cloudwatch';
import { CloudWatchLogsClient } from '@aws-sdk/client-cloudwatch-logs';
import { IAMClient } from '@aws-sdk/client-iam';
import { LambdaClient } from '@aws-sdk/client-lambda';
import { EmulatorConnection } from '../../emulator/connection.js';
import type { ServiceModule } from '../service-module.js';
import { createArchiveDownloader } from './archive-download.js';
import { createLambdaService } from './lambda-service.js';
import { createLambdaRoutes } from './routes.js';

export const lambdaModule: ServiceModule = {
  id: 'lambda',
  name: 'Lambda',
  resourceLabel: 'Functions',
  create: ({ clients, config }) => {
    // Own clients under own keys: Lambda creates execution roles and reads its log groups and
    // metrics without depending on the IAM and CloudWatch modules
    const getLambdaClient = clients.provider(
      'lambda',
      (baseConfig) => new LambdaClient(baseConfig),
    );
    const getIamClient = clients.provider('lambda-iam', (baseConfig) => new IAMClient(baseConfig));
    const getLogsClient = clients.provider(
      'lambda-logs',
      (baseConfig) => new CloudWatchLogsClient(baseConfig),
    );
    const getCloudWatchClient = clients.provider(
      'lambda-cloudwatch',
      (baseConfig) => new CloudWatchClient(baseConfig),
    );
    const service = createLambdaService({
      getLambdaClient,
      getIamClient,
      getLogsClient,
      getCloudWatchClient,
      downloadArchive: createArchiveDownloader(config, new EmulatorConnection(config)),
      region: config.region,
    });
    return { routes: createLambdaRoutes(service), countResources: service.countFunctions };
  },
};
