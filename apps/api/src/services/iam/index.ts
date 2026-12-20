import { AccessAnalyzerClient } from '@aws-sdk/client-accessanalyzer';
import { IAMClient } from '@aws-sdk/client-iam';
import { STSClient } from '@aws-sdk/client-sts';
import type { ServiceModule } from '../service-module.js';
import type { IamContext } from './iam-context.js';
import { createIamService } from './iam-service.js';
import { createIamRoutes } from './routes.js';

export const iamModule: ServiceModule = {
  id: 'iam',
  name: 'Identity and Access Management',
  resourceLabel: 'Roles',
  create: ({ clients }) => {
    const context: IamContext = {
      iam: clients.provider('iam', (baseConfig) => new IAMClient(baseConfig)),
      accessAnalyzer: clients.provider(
        'iam-access-analyzer',
        (baseConfig) => new AccessAnalyzerClient(baseConfig),
      ),
      sts: clients.provider('iam-sts', (baseConfig) => new STSClient(baseConfig)),
    };
    const service = createIamService(context.iam, context.sts);
    return { routes: createIamRoutes(service, context), countResources: service.countRoles };
  },
};
