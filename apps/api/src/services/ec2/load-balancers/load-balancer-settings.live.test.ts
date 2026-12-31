import {
  CreateSubnetCommand,
  CreateVpcCommand,
  DeleteSubnetCommand,
  DeleteVpcCommand,
  DescribeVpcsCommand,
  EC2Client,
} from '@aws-sdk/client-ec2';
import {
  CreateWebACLCommand,
  DeleteWebACLCommand,
  GetWebACLCommand,
  WAFV2Client,
} from '@aws-sdk/client-wafv2';
import { afterAll, beforeAll, expect, it, vi } from 'vitest';
import { loadConfig } from '../../../config.js';
import { ClientFactory } from '../../../emulator/client-factory.js';
import { EmulatorConnection } from '../../../emulator/connection.js';
import { describeLive, liveApp, uniqueName } from '../../../test/live-emulator.js';
import type { MetricSeries } from '../../shared/metric-data.js';
import type { LoadBalancerSummary } from './load-balancers-service.js';
import type { ResourceMap } from './resource-map.js';
import type { WebAclSummary } from './web-acls.js';

const SETUP_TIMEOUT_MS = 30_000;
const WAIT_TIMEOUT_MS = 15_000;
const WAF_SCOPE = 'REGIONAL';
const MINUTE_MS = 60_000;
const VPC_CIDR = '10.91.0.0/16';
const ZONES = ['us-east-1a', 'us-east-1b', 'us-east-1c'];

const app = liveApp();
const config = loadConfig();
const clients = new ClientFactory(config, new EmulatorConnection(config));
const getEc2 = clients.provider('live-lb-settings-ec2', (base) => new EC2Client(base));
const getWaf = clients.provider('live-lb-settings-waf', (base) => new WAFV2Client(base));

const suffix = uniqueName('s').slice(-10);
const albName = `lc-ec2s-${suffix}-alb`;
const groupName = `lc-ec2s-${suffix}-tg`;
const webAclName = `lc-ec2s-${suffix}-acl`;
const ALB = `/load-balancers/elbv2/${albName}`;

let vpcId = '';
const subnetIds: string[] = [];
let webAclArn = '';
let webAclId = '';

function send(path: string, method = 'GET', body?: unknown) {
  return app.request(`/api/ec2${path}`, {
    method,
    headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

async function readJson<Body>(response: Response, status = 200): Promise<Body> {
  const text = await response.text();
  expect(response.status, text).toBe(status);
  return JSON.parse(text) as Body;
}

async function getLoadBalancer(): Promise<LoadBalancerSummary> {
  return (await readJson<{ loadBalancer: LoadBalancerSummary }>(await send(ALB))).loadBalancer;
}

async function deleteWebAcl(): Promise<void> {
  const { LockToken } = await getWaf().send(
    new GetWebACLCommand({ Name: webAclName, Id: webAclId, Scope: WAF_SCOPE }),
  );
  await getWaf().send(
    new DeleteWebACLCommand({ Name: webAclName, Id: webAclId, Scope: WAF_SCOPE, LockToken }),
  );
}

describeLive('EC2 load balancer settings against the emulator', () => {
  beforeAll(async () => {
    const { Vpc: vpc } = await getEc2().send(
      new CreateVpcCommand({ CidrBlock: VPC_CIDR, AmazonProvidedIpv6CidrBlock: true }),
    );
    vpcId = vpc?.VpcId ?? '';
    const ipv6Block = await vi.waitFor(async () => {
      const { Vpcs } = await getEc2().send(new DescribeVpcsCommand({ VpcIds: [vpcId] }));
      const block = Vpcs?.[0]?.Ipv6CidrBlockAssociationSet?.[0]?.Ipv6CidrBlock;
      expect(block).toBeDefined();
      return block ?? '';
    });
    for (const [index, AvailabilityZone] of ZONES.entries()) {
      const { Subnet: subnet } = await getEc2().send(
        new CreateSubnetCommand({
          VpcId: vpcId,
          AvailabilityZone,
          CidrBlock: `10.91.${index}.0/24`,
          // The VPC gets a /56, so the last two digits number the subnets
          Ipv6CidrBlock: ipv6Block.replace(/00::\/56$/, `0${index}::/64`),
        }),
      );
      subnetIds.push(subnet?.SubnetId ?? '');
    }
    const { Summary: webAcl } = await getWaf().send(
      new CreateWebACLCommand({
        Name: webAclName,
        Scope: WAF_SCOPE,
        // Blocks everything, so a request shows whether the web ACL is on
        DefaultAction: { Block: {} },
        VisibilityConfig: {
          SampledRequestsEnabled: false,
          CloudWatchMetricsEnabled: false,
          MetricName: webAclName,
        },
      }),
    );
    webAclArn = webAcl?.ARN ?? '';
    webAclId = webAcl?.Id ?? '';
  }, SETUP_TIMEOUT_MS);

  afterAll(async () => {
    await send(ALB, 'DELETE');
    await send(`/target-groups/${groupName}`, 'DELETE');
    await deleteWebAcl().catch(() => undefined);
    await vi.waitFor(
      async () => {
        for (const SubnetId of subnetIds.splice(0)) {
          await getEc2().send(new DeleteSubnetCommand({ SubnetId }));
        }
        await getEc2().send(new DeleteVpcCommand({ VpcId: vpcId }));
      },
      { timeout: WAIT_TIMEOUT_MS },
    );
  }, SETUP_TIMEOUT_MS);

  it(
    'should create an internal dualstack load balancer that a web ACL protects',
    async () => {
      const { targetGroup } = await readJson<{ targetGroup: { arn: string } }>(
        await send('/target-groups', 'POST', {
          name: groupName,
          targetType: 'ip',
          protocol: 'HTTP',
          port: 80,
          vpcId,
          targets: [{ id: '10.91.0.200', port: 80 }],
        }),
        201,
      );
      await readJson(
        await send('/load-balancers', 'POST', {
          name: albName,
          type: 'application',
          scheme: 'internal',
          ipAddressType: 'dualstack',
          subnetIds: subnetIds.slice(0, 2),
          webAclArn,
          listeners: [
            {
              protocol: 'HTTP',
              port: 80,
              action: {
                type: 'fixed-response',
                statusCode: '200',
                contentType: 'text/plain',
                messageBody: 'open',
              },
            },
            {
              protocol: 'HTTP',
              port: 8080,
              action: { type: 'forward', targetGroups: [{ arn: targetGroup.arn }] },
            },
          ],
        }),
        201,
      );
      const loadBalancer = await vi.waitFor(
        async () => {
          const current = await getLoadBalancer();
          expect(current.state).toBe('active');
          return current;
        },
        { timeout: WAIT_TIMEOUT_MS },
      );
      const { webAcl } = await readJson<{ webAcl: WebAclSummary | null }>(
        await send(`${ALB}/web-acl`),
      );
      const { webAcls } = await readJson<{ webAcls: WebAclSummary[] }>(
        await app.request('/api/waf/web-acls/options?scope=REGIONAL'),
      );

      expect(loadBalancer.ipAddressType).toBe('dualstack');
      expect(webAcl).toEqual({ name: webAclName, arn: webAclArn, description: null });
      expect(webAcls).toContainEqual(webAcl);
    },
    SETUP_TIMEOUT_MS,
  );

  it('should block requests while the web ACL is on and serve them without it', async () => {
    const { dnsName } = await getLoadBalancer();
    const blocked = await fetch(`http://${dnsName}/`);
    const removed = await send(`${ALB}/web-acl`, 'PUT', { webAclArn: null });

    expect(blocked.status).toBe(403);
    expect(removed.status).toBe(204);
    await vi.waitFor(async () => expect((await fetch(`http://${dnsName}/`)).status).toBe(200), {
      timeout: WAIT_TIMEOUT_MS,
    });
  });

  it('should add a subnet, then change the IP address type', async () => {
    const subnets = await send(`${ALB}/subnets`, 'PATCH', { addedSubnetIds: subnetIds });
    const type = await send(`${ALB}/ip-address-type`, 'PUT', { ipAddressType: 'ipv4' });
    const loadBalancer = await getLoadBalancer();

    expect([subnets.status, type.status]).toEqual([204, 204]);
    expect(loadBalancer.ipAddressType).toBe('ipv4');
    expect(loadBalancer.availabilityZones.map((zone) => zone.subnetId).sort()).toEqual(
      [...subnetIds].sort(),
    );
  });

  it('should count the requests in CloudWatch and map the resources', async () => {
    const now = Date.now();
    const window = `startTime=${now - 10 * MINUTE_MS}&endTime=${now + MINUTE_MS}&period=60`;
    await vi.waitFor(
      async () => {
        const { metrics } = await readJson<{ metrics: MetricSeries[] }>(
          await send(`${ALB}/metrics?${window}`),
        );
        const withData = metrics.filter((metric) => metric.points.length > 0);
        expect(withData.map((metric) => metric.id)).toEqual(
          expect.arrayContaining(['fixedResponses', 'unhealthyHosts0']),
        );
      },
      { timeout: WAIT_TIMEOUT_MS, interval: 500 },
    );
    const { resourceMap } = await readJson<{ resourceMap: ResourceMap }>(
      await send(`${ALB}/resource-map`),
    );

    expect(resourceMap.listeners.map((listener) => [listener.port, listener.rules.length])).toEqual(
      [
        [80, 1],
        [8080, 1],
      ],
    );
    expect(resourceMap.targetGroups).toEqual([
      expect.objectContaining({
        name: groupName,
        targets: [expect.objectContaining({ id: '10.91.0.200', state: 'unhealthy' })],
      }),
    ]);
  });

  it('should delete a protected load balancer so that its web ACL can be deleted', async () => {
    const associated = await send(`${ALB}/web-acl`, 'PUT', { webAclArn });
    const deleted = await send(ALB, 'DELETE');

    expect([associated.status, deleted.status]).toEqual([204, 204]);
    await expect(deleteWebAcl()).resolves.toBeUndefined();
  });
});
