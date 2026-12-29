import { WAFV2Client } from '@aws-sdk/client-wafv2';
import type { ServiceModule } from '../service-module.js';
import { createWafRoutes } from './routes.js';
import { createWafService } from './waf-service.js';

export const wafModule: ServiceModule = {
  id: 'waf',
  name: 'WAF & Shield',
  resourceLabel: 'Web ACLs',
  create: ({ clients }) => {
    const service = createWafService(
      clients.provider('waf', (baseConfig) => new WAFV2Client(baseConfig)),
    );
    return { routes: createWafRoutes(service), countResources: service.countWebAcls };
  },
};
