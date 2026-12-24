import { EC2Client } from '@aws-sdk/client-ec2';
import { ElasticLoadBalancingV2Client } from '@aws-sdk/client-elastic-load-balancing-v2';
import { IAMClient } from '@aws-sdk/client-iam';
import type { ServiceModule } from '../service-module.js';
import { countVpcs } from './dashboard/dashboard-service.js';
import { createVpcRoutes } from './routes.js';
import type { VpcContext } from './vpc-context.js';

// VPC calls are EC2 API calls. The module builds its own EC2 client under the key "vpc",
// because the client factory refuses a second provider for EC2's "ec2" key.
export const vpcModule: ServiceModule = {
  id: 'vpc',
  name: 'VPC',
  resourceLabel: 'VPCs',
  create: ({ clients }) => {
    const context: VpcContext = {
      ec2: clients.provider('vpc', (baseConfig) => new EC2Client(baseConfig)),
      iam: clients.provider('vpc-iam', (baseConfig) => new IAMClient(baseConfig)),
      elbv2: clients.provider(
        'vpc-elbv2',
        (baseConfig) => new ElasticLoadBalancingV2Client(baseConfig),
      ),
    };
    return {
      routes: createVpcRoutes(context),
      // async, so a client that cannot be built (emulator down) rejects instead of throwing
      countResources: async () => countVpcs(context.ec2()),
    };
  },
};
