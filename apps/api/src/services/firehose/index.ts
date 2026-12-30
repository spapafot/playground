import { CloudWatchClient } from '@aws-sdk/client-cloudwatch';
import { FirehoseClient } from '@aws-sdk/client-firehose';
import { IAMClient } from '@aws-sdk/client-iam';
import type { ServiceModule } from '../service-module.js';
import type { FirehoseContext } from './firehose-common.js';
import { createFirehoseRoutes } from './routes.js';
import { countFirehoseStreams } from './streams-service.js';

export const firehoseModule: ServiceModule = {
  id: 'firehose',
  name: 'Amazon Data Firehose',
  resourceLabel: 'Firehose streams',
  create: ({ clients }) => {
    const context: FirehoseContext = {
      firehose: clients.provider('firehose', (base) => new FirehoseClient(base)),
      cloudwatch: clients.provider('firehose-metrics', (base) => new CloudWatchClient(base)),
      iam: clients.provider('firehose-iam', (base) => new IAMClient(base)),
      s3: clients.s3,
    };
    return {
      routes: createFirehoseRoutes(context),
      countResources: () => countFirehoseStreams(context),
    };
  },
};
