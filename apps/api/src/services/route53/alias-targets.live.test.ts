import {
  CloudFrontClient,
  CreateDistributionCommand,
  DeleteDistributionCommand,
  GetDistributionConfigCommand,
  UpdateDistributionCommand,
} from '@aws-sdk/client-cloudfront';
import {
  CreateVpcEndpointCommand,
  DeleteVpcEndpointsCommand,
  DescribeSubnetsCommand,
  EC2Client,
  type Subnet,
} from '@aws-sdk/client-ec2';
import {
  CreateLoadBalancerCommand,
  DeleteLoadBalancerCommand,
  ElasticLoadBalancingV2Client,
  type LoadBalancerTypeEnum,
} from '@aws-sdk/client-elastic-load-balancing-v2';
import { afterAll, beforeAll, expect, it, vi } from 'vitest';
import { loadConfig } from '../../config.js';
import { ClientFactory } from '../../emulator/client-factory.js';
import { EmulatorConnection } from '../../emulator/connection.js';
import { describeLive, uniqueName } from '../../test/live-emulator.js';
import {
  app,
  expectStatus,
  importTestCertificate,
  sendJson,
} from '../apigateway/apigateway-live-helpers.js';
import type { HostedZoneDetail } from './hosted-zones/hosted-zones-service.js';
import type { AliasKind, AliasTargetOption } from './records/alias-targets-service.js';
import {
  ask,
  createRecords,
  createZone,
  deleteCreatedZones,
  listRecords,
  read,
  record,
  TIMEOUT_MS,
} from './route53-live-zones.js';

const name = uniqueName('r53-al').slice(0, 32).replace(/-$/, '');
/** Managed-CachingDisabled, which every account has. */
const CACHE_POLICY_ID = '4135ea2d-6df8-44a3-9df3-4b5a84be39ad';
const config = loadConfig();
const clients = new ClientFactory(config, new EmulatorConnection(config));
const cloudFront = clients.provider('live-alias-cloudfront', (base) => new CloudFrontClient(base));
const ec2 = clients.provider('live-alias-ec2', (base) => new EC2Client(base));
const loadBalancing = clients.provider(
  'live-alias-elb',
  (base) => new ElasticLoadBalancingV2Client(base),
);

let zone: HostedZoneDetail;
/** What tells the target of the test from the others in the account. */
const resourceNames: Partial<Record<AliasKind, string>> = {};
const cleanups: Array<() => Promise<unknown>> = [];

async function defaultSubnets(): Promise<Subnet[]> {
  const { Subnets = [] } = await ec2().send(
    new DescribeSubnetsCommand({ Filters: [{ Name: 'default-for-az', Values: ['true'] }] }),
  );
  return Subnets.slice(0, 2);
}

async function createLoadBalancer(Type: LoadBalancerTypeEnum, Name: string): Promise<string> {
  const { LoadBalancers } = await loadBalancing().send(
    new CreateLoadBalancerCommand({
      Name,
      Type,
      Subnets: (await defaultSubnets()).map(({ SubnetId }) => SubnetId ?? ''),
    }),
  );
  const LoadBalancerArn = LoadBalancers?.[0]?.LoadBalancerArn;
  cleanups.push(() => loadBalancing().send(new DeleteLoadBalancerCommand({ LoadBalancerArn })));
  return Name;
}

async function createDistribution(): Promise<string> {
  const { Distribution } = await cloudFront().send(
    new CreateDistributionCommand({
      DistributionConfig: {
        CallerReference: name,
        Comment: name,
        Enabled: true,
        Origins: {
          Quantity: 1,
          Items: [
            {
              Id: 'shop',
              DomainName: `${name}.s3.us-east-1.amazonaws.com`,
              S3OriginConfig: { OriginAccessIdentity: '' },
            },
          ],
        },
        DefaultCacheBehavior: {
          TargetOriginId: 'shop',
          ViewerProtocolPolicy: 'allow-all',
          CachePolicyId: CACHE_POLICY_ID,
        },
      },
    }),
  );
  const Id = Distribution?.Id ?? '';
  cleanups.push(() => deleteDistribution(Id));
  return Id;
}

async function deleteDistribution(Id: string): Promise<void> {
  const { DistributionConfig, ETag } = await cloudFront().send(
    new GetDistributionConfigCommand({ Id }),
  );
  const updated = await cloudFront().send(
    new UpdateDistributionCommand({
      Id,
      IfMatch: ETag,
      DistributionConfig: { ...DistributionConfig!, Enabled: false },
    }),
  );
  await vi.waitFor(
    () => cloudFront().send(new DeleteDistributionCommand({ Id, IfMatch: updated.ETag })),
    { timeout: 15_000, interval: 300 },
  );
}

async function createApiDomainName(): Promise<string> {
  const domainName = `api.${zone.name}`;
  const certificate = await importTestCertificate(domainName);
  cleanups.push(certificate.remove);
  const response = await sendJson('/api/apigateway/domain-names', 'POST', {
    kind: 'rest',
    domainName,
    endpointType: 'REGIONAL',
    certificateArn: certificate.arn,
    securityPolicy: 'TLS_1_2',
    tags: {},
  });
  const body = (await response.clone().json()) as { domainName: { key: string } };
  await expectStatus(response, 201);
  const path = `/api/apigateway/domain-names/rest/${encodeURIComponent(body.domainName.key)}`;
  cleanups.push(async () => app.request(path, { method: 'DELETE' }));
  return domainName;
}

/** Only an endpoint in a subnet has DNS names of its own. */
async function createVpcEndpoint(): Promise<string> {
  const [subnet] = await defaultSubnets();
  const { VpcEndpoint } = await ec2().send(
    new CreateVpcEndpointCommand({
      VpcId: subnet?.VpcId,
      SubnetIds: [subnet?.SubnetId ?? ''],
      ServiceName: `com.amazonaws.${config.region}.sqs`,
      VpcEndpointType: 'Interface',
      PrivateDnsEnabled: false,
    }),
  );
  const id = VpcEndpoint?.VpcEndpointId ?? '';
  cleanups.push(() => ec2().send(new DeleteVpcEndpointsCommand({ VpcEndpointIds: [id] })));
  return id;
}

async function findTarget(kind: AliasKind): Promise<AliasTargetOption | undefined> {
  const { aliasTargets } = await read<{ aliasTargets: AliasTargetOption[] }>(
    `/alias-targets/${kind}`,
  );
  return aliasTargets.find(({ resourceName }) => resourceName === resourceNames[kind]);
}

describeLive('Alias targets of Route 53 against the emulator', () => {
  beforeAll(async () => {
    zone = await createZone();
    resourceNames['application-load-balancer'] = await createLoadBalancer(
      'application',
      `${name.slice(0, 28)}-a`,
    );
    resourceNames['network-load-balancer'] = await createLoadBalancer(
      'network',
      `${name.slice(0, 28)}-n`,
    );
    resourceNames['cloudfront-distribution'] = await createDistribution();
    resourceNames['api-gateway'] = await createApiDomainName();
    resourceNames['vpc-endpoint'] = await createVpcEndpoint();
  }, TIMEOUT_MS);

  afterAll(async () => {
    await deleteCreatedZones();
    for (const cleanup of cleanups.reverse()) await cleanup().catch(() => undefined);
  }, TIMEOUT_MS);

  it.each<{ kind: AliasKind; answers: 'an address' | 'its name' }>([
    { kind: 'application-load-balancer', answers: 'an address' },
    { kind: 'network-load-balancer', answers: 'an address' },
    { kind: 'cloudfront-distribution', answers: 'an address' },
    { kind: 'api-gateway', answers: 'an address' },
    { kind: 'vpc-endpoint', answers: 'its name' },
  ])('should save an alias to a target of $kind, which answers $answers', async (test) => {
    // Arrange
    const target = await vi.waitFor(
      async () => {
        const found = await findTarget(test.kind);
        expect(found).toBeDefined();
        return found!;
      },
      { timeout: 15_000, interval: 300 },
    );
    const { hostedZoneId, dnsName } = target;
    const alias = { hostedZoneId, dnsName, evaluateTargetHealth: false };
    const recordName = `${test.kind}.${zone.name}`;

    // Act
    await createRecords(zone, [record({ name: recordName, ttl: null, values: [], alias })]);

    // Assert
    const stored = (await listRecords(zone)).find((entry) => entry.name === recordName);
    expect(stored?.alias).toEqual(alias);
    expect((await ask(zone, recordName)).values).toEqual([
      test.answers === 'an address' ? '127.0.0.1' : `${dnsName}.`,
    ]);
  });
});
