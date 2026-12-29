import { Route53Client } from '@aws-sdk/client-route-53';
import type { ServiceModule } from '../service-module.js';
import { createRoute53Routes } from './routes.js';
import { createRoute53Service } from './route53-service.js';

export const route53Module: ServiceModule = {
  id: 'route53',
  name: 'Route 53',
  resourceLabel: 'Hosted zones',
  create: ({ clients }) => {
    const service = createRoute53Service(
      clients.provider('route53', (baseConfig) => new Route53Client(baseConfig)),
    );
    return { routes: createRoute53Routes(service), countResources: service.countHostedZones };
  },
};
