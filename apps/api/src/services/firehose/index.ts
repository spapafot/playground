import { FirehoseClient } from '@aws-sdk/client-firehose';
import type { ServiceModule } from '../service-module.js';
import { createFirehoseRoutes } from './routes.js';
import { createFirehoseService } from './firehose-service.js';

export const firehoseModule: ServiceModule = {
  id: 'firehose',
  name: 'Amazon Data Firehose',
  resourceLabel: 'Firehose streams',
  create: ({ clients }) => {
    const service = createFirehoseService(
      clients.provider('firehose', (baseConfig) => new FirehoseClient(baseConfig)),
    );
    return { routes: createFirehoseRoutes(service), countResources: service.countFirehoseStreams };
  },
};
