import { ACMClient } from '@aws-sdk/client-acm';
import { AutoScalingClient } from '@aws-sdk/client-auto-scaling';
import { CloudWatchClient } from '@aws-sdk/client-cloudwatch';
import { EC2Client } from '@aws-sdk/client-ec2';
import { ElasticLoadBalancingClient } from '@aws-sdk/client-elastic-load-balancing';
import { ElasticLoadBalancingV2Client } from '@aws-sdk/client-elastic-load-balancing-v2';
import { ECSClient } from '@aws-sdk/client-ecs';
import { IAMClient } from '@aws-sdk/client-iam';
import { LambdaClient } from '@aws-sdk/client-lambda';
import { RbinClient } from '@aws-sdk/client-rbin';
import { RDSClient } from '@aws-sdk/client-rds';
import { S3Client } from '@aws-sdk/client-s3';
import { SNSClient } from '@aws-sdk/client-sns';
import { WAFV2Client } from '@aws-sdk/client-wafv2';
import type { ServiceModule } from '../service-module.js';
import type { Ec2Context } from './ec2-context.js';
import { countActiveInstances } from './instance-count.js';
import { createEc2Routes } from './routes.js';

// One module for the whole EC2 console, load balancing and Auto Scaling included, because the
// console shows them in one side navigation. The keys differ from the IAM and CloudWatch
// modules' keys, since the client factory refuses a second provider for a key.
export const ec2Module: ServiceModule = {
  id: 'ec2',
  name: 'EC2',
  resourceLabel: 'Instances',
  create: ({ clients, config }) => {
    const context: Ec2Context = {
      ec2: clients.provider('ec2', (baseConfig) => new EC2Client(baseConfig)),
      elbv2: clients.provider(
        'ec2-elbv2',
        (baseConfig) => new ElasticLoadBalancingV2Client(baseConfig),
      ),
      elb: clients.provider('ec2-elb', (baseConfig) => new ElasticLoadBalancingClient(baseConfig)),
      autoScaling: clients.provider(
        'ec2-autoscaling',
        (baseConfig) => new AutoScalingClient(baseConfig),
      ),
      iam: clients.provider('ec2-iam', (baseConfig) => new IAMClient(baseConfig)),
      cloudWatch: clients.provider(
        'ec2-cloudwatch',
        (baseConfig) => new CloudWatchClient(baseConfig),
      ),
      rds: clients.provider('ec2-rds', (baseConfig) => new RDSClient(baseConfig)),
      lambda: clients.provider('ec2-lambda', (baseConfig) => new LambdaClient(baseConfig)),
      ecs: clients.provider('ec2-ecs', (baseConfig) => new ECSClient(baseConfig)),
      acm: clients.provider('ec2-acm', (baseConfig) => new ACMClient(baseConfig)),
      sns: clients.provider('ec2-sns', (baseConfig) => new SNSClient(baseConfig)),
      wafv2: clients.provider('ec2-wafv2', (baseConfig) => new WAFV2Client(baseConfig)),
      s3: clients.provider(
        'ec2-s3',
        (baseConfig) => new S3Client({ ...baseConfig, forcePathStyle: true }),
      ),
      rbin: clients.provider('ec2-rbin', (baseConfig) => new RbinClient(baseConfig)),
      apiHost: config.apiHost,
    };
    return {
      routes: createEc2Routes(context),
      countResources: () => countActiveInstances(context.ec2),
    };
  },
};
