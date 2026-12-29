import { CloudWatchClient } from '@aws-sdk/client-cloudwatch';
import { CloudWatchLogsClient } from '@aws-sdk/client-cloudwatch-logs';
import { IAMClient } from '@aws-sdk/client-iam';
import { SFNClient } from '@aws-sdk/client-sfn';
import { GetCallerIdentityCommand } from '@aws-sdk/client-sts';
import type { ServiceModule } from '../service-module.js';
import { createStepFunctionsRoutes } from './routes.js';
import type { StepFunctionsContext } from './stepfunctions-common.js';
import { countStateMachines } from './stepfunctions-service.js';

export const stepFunctionsModule: ServiceModule = {
  id: 'stepfunctions',
  name: 'Step Functions',
  resourceLabel: 'State machines',
  create: ({ clients, config }) => {
    const context: StepFunctionsContext = {
      sfn: clients.provider('stepfunctions', (base) => new SFNClient(base)),
      iam: clients.provider('stepfunctions-iam', (base) => new IAMClient(base)),
      logs: clients.provider('stepfunctions-logs', (base) => new CloudWatchLogsClient(base)),
      cloudwatch: clients.provider('stepfunctions-metrics', (base) => new CloudWatchClient(base)),
      getAccountId: async () =>
        (await clients.sts().send(new GetCallerIdentityCommand({}))).Account ?? '',
      region: config.region,
    };
    return {
      routes: createStepFunctionsRoutes(context),
      countResources: () => countStateMachines(context),
    };
  },
};
