import { CloudFormationClient } from '@aws-sdk/client-cloudformation';
import { IAMClient } from '@aws-sdk/client-iam';
import { GetCallerIdentityCommand } from '@aws-sdk/client-sts';
import type { ServiceModule } from '../service-module.js';
import { listServiceRoles } from '../shared/service-role.js';
import { createChangeSetsService } from './change-sets-service.js';
import { createDriftService } from './drift-service.js';
import { createExportsService } from './exports-service.js';
import { createCloudFormationRoutes } from './routes.js';
import { createStacksService } from './stacks-service.js';
import { createTemplateStore } from './template-source.js';
import { createTemplatesService } from './templates-service.js';

export const cloudformationModule: ServiceModule = {
  id: 'cloudformation',
  name: 'CloudFormation',
  resourceLabel: 'Stacks',
  create: ({ clients, config }) => {
    const getClient = clients.provider(
      'cloudformation',
      (baseConfig) => new CloudFormationClient(baseConfig),
    );
    const getIam = clients.provider(
      'cloudformation-iam',
      (baseConfig) => new IAMClient(baseConfig),
    );
    const stacks = createStacksService(getClient);
    const templates = createTemplatesService(getClient);
    return {
      routes: createCloudFormationRoutes({
        stacks,
        templates,
        changeSets: createChangeSetsService({ getClient, stacks, templates }),
        drift: createDriftService({ getClient, stacks, templates }),
        exports: createExportsService(getClient),
        templateStore: createTemplateStore({
          getS3: clients.s3,
          getAccountId: async () => {
            const identity = await clients.sts().send(new GetCallerIdentityCommand({}));
            return identity.Account ?? '';
          },
          region: config.region,
        }),
        listServiceRoles: () => listServiceRoles(getIam()),
      }),
      countResources: stacks.countStacks,
    };
  },
};
