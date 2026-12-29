import { KinesisClient } from '@aws-sdk/client-kinesis';
import type { ServiceModule } from '../service-module.js';
import { createKinesisRoutes } from './routes.js';
import { createKinesisService } from './kinesis-service.js';

export const kinesisModule: ServiceModule = {
  id: 'kinesis',
  name: 'Kinesis',
  resourceLabel: 'Data streams',
  create: ({ clients }) => {
    const service = createKinesisService(
      clients.provider('kinesis', (baseConfig) => new KinesisClient(baseConfig)),
    );
    return { routes: createKinesisRoutes(service), countResources: service.countDataStreams };
  },
};
