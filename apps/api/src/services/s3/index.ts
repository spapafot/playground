import type { ServiceModule } from '../service-module.js';
import { createS3Routes } from './routes.js';
import { createS3Service } from './s3-service.js';

export const s3Module: ServiceModule = {
  id: 's3',
  name: 'S3',
  resourceLabel: 'Buckets',
  create: ({ clients, config }) => {
    const service = createS3Service(clients.s3, config.region);
    return {
      routes: createS3Routes(service),
      countResources: async () => (await service.listBuckets()).length,
    };
  },
};
