import { CloudWatchClient } from '@aws-sdk/client-cloudwatch';
import { KinesisClient } from '@aws-sdk/client-kinesis';
import type { ServiceModule } from '../service-module.js';
import type { KinesisContext } from './kinesis-common.js';
import { createKinesisRoutes } from './routes.js';
import { countDataStreams } from './streams-service.js';

export const kinesisModule: ServiceModule = {
  id: 'kinesis',
  name: 'Kinesis',
  resourceLabel: 'Data streams',
  create: ({ clients }) => {
    const context: KinesisContext = {
      kinesis: clients.provider('kinesis', (base) => new KinesisClient(base)),
      cloudwatch: clients.provider('kinesis-metrics', (base) => new CloudWatchClient(base)),
    };
    return {
      routes: createKinesisRoutes(context),
      countResources: () => countDataStreams(context),
    };
  },
};
