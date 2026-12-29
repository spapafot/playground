import { CloudFrontClient } from '@aws-sdk/client-cloudfront';
import type { ServiceModule } from '../service-module.js';
import { createCloudFrontRoutes } from './routes.js';
import { createCloudFrontService } from './cloudfront-service.js';

export const cloudFrontModule: ServiceModule = {
  id: 'cloudfront',
  name: 'CloudFront',
  resourceLabel: 'Distributions',
  create: ({ clients }) => {
    const service = createCloudFrontService(
      clients.provider('cloudfront', (baseConfig) => new CloudFrontClient(baseConfig)),
    );
    return { routes: createCloudFrontRoutes(service), countResources: service.countDistributions };
  },
};
