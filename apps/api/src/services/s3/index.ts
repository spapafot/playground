import type { ServiceModule } from '../service-module.js';
import { listBuckets } from './buckets/buckets-service.js';
import { createS3Routes } from './routes.js';
import type { S3Context } from './s3-context.js';

export const s3Module: ServiceModule = {
  id: 's3',
  name: 'S3',
  resourceLabel: 'Buckets',
  create: ({ clients, config }) => {
    const context: S3Context = { s3: clients.s3, region: config.region };
    return {
      routes: createS3Routes(context),
      countResources: async () => (await listBuckets(context)).length,
    };
  },
};
