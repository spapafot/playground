import type { ServiceModule } from '../service-module.js';
import { createS3AreaRoutes } from './area-routes.js';
import { createS3Routes } from './routes.js';
import { createS3Service } from './s3-service.js';
import { createS3AreaContext } from './shared/create-area-context.js';

export const s3Module: ServiceModule = {
  id: 's3',
  name: 'S3',
  resourceLabel: 'Buckets',
  create: ({ clients, config }) => {
    const service = createS3Service(clients.s3, config.region);
    return {
      routes: createS3Routes(service).route(
        '/',
        createS3AreaRoutes(createS3AreaContext({ clients, config })),
      ),
      countResources: async () => (await service.listBuckets()).length,
    };
  },
};
