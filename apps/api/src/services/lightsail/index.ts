import { LightsailClient } from '@aws-sdk/client-lightsail';
import type { ServiceModule } from '../service-module.js';
import { countInstances } from './instances/instances-service.js';
import type { LightsailContext } from './lightsail-context.js';
import { createLightsailRoutes } from './routes.js';

export const lightsailModule: ServiceModule = {
  id: 'lightsail',
  name: 'Lightsail',
  resourceLabel: 'Instances',
  create: ({ clients, config }) => {
    const context: LightsailContext = {
      lightsail: clients.provider('lightsail', (baseConfig) => new LightsailClient(baseConfig)),
      // The shared S3 client (path style, checksums when required) reaches bucket objects
      s3: clients.s3,
      region: config.region,
      emulatorHost: new URL(config.emulatorEndpoint).hostname,
    };
    return {
      routes: createLightsailRoutes(context),
      countResources: () => countInstances(context),
    };
  },
};
