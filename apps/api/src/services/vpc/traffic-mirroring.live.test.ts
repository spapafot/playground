import { CreateNetworkInterfaceCommand } from '@aws-sdk/client-ec2';
import { expect, it } from 'vitest';
import { describeLive } from '../../test/live-emulator.js';
import type {
  MirrorRuleSummary,
  TrafficMirrorFilterSummary,
} from './traffic-mirroring/filters-service.js';
import type { TrafficMirrorSessionSummary } from './traffic-mirroring/sessions-service.js';
import type { TrafficMirrorTargetSummary } from './traffic-mirroring/targets-service.js';
import { createLiveVpcContext } from './vpc-live-context.js';

const FIRST_SECOND_OCTET = 100;
const SECOND_OCTET_COUNT = 100;
const WEB_RULE = {
  ruleNumber: 100,
  ruleAction: 'accept',
  protocol: 6,
  destinationPortRange: { from: 443, to: 443 },
  sourceCidrBlock: '0.0.0.0/0',
  destinationCidrBlock: '10.0.0.0/8',
  description: 'web',
};

describeLive('Traffic Mirroring (live)', () => {
  const live = createLiveVpcContext('tm');
  // Two runs at the same time need different VPC blocks
  const secondOctet = FIRST_SECOND_OCTET + (Date.now() % SECOND_OCTET_COUNT);

  /** Creates through the API and deletes at the end. */
  async function create<Body>(area: string, body: unknown, getId: (created: Body) => string) {
    const response = await live.send<Body>(`vpc/${area}`, 'POST', body);
    expect(response.status).toBe(201);
    const path = `vpc/${area}/${getId(response.body)}`;
    live.onCleanup(() => live.send(path, 'DELETE'));
    return { path, id: getId(response.body) };
  }

  async function createInterface(subnetId: string): Promise<string> {
    const { NetworkInterface } = await live
      .client()
      .send(new CreateNetworkInterfaceCommand({ SubnetId: subnetId }));
    const interfaceId = NetworkInterface?.NetworkInterfaceId ?? '';
    live.onCleanup(() => live.send(`ec2/network-interfaces/${interfaceId}`, 'DELETE'));
    return interfaceId;
  }

  async function readFilter(path: string): Promise<TrafficMirrorFilterSummary> {
    return (await live.send<{ trafficMirrorFilter: TrafficMirrorFilterSummary }>(path)).body
      .trafficMirrorFilter;
  }

  async function countFilters(): Promise<number> {
    const { body } = await live.send<{ trafficMirrorFilters: TrafficMirrorFilterSummary[] }>(
      'vpc/traffic-mirror-filters',
    );
    return body.trafficMirrorFilters.length;
  }

  it('should mirror an interface to another one, and change every setting', async () => {
    const vpcId = await live.createVpc(`10.${secondOctet}.0.0/16`);
    const subnetId = await live.createSubnet(vpcId, `10.${secondOctet}.1.0/24`);
    const [sourceId, monitorId] = [
      await createInterface(subnetId),
      await createInterface(subnetId),
    ];
    const target = await create<{ trafficMirrorTarget: TrafficMirrorTargetSummary }>(
      'traffic-mirror-targets',
      { name: live.name(), targetType: 'network-interface', resourceId: monitorId },
      (body) => body.trafficMirrorTarget.trafficMirrorTargetId,
    );
    const filter = await create<{ trafficMirrorFilter: TrafficMirrorFilterSummary }>(
      'traffic-mirror-filters',
      { name: live.name(), mirrorsAmazonDns: true, inboundRules: [WEB_RULE] },
      (body) => body.trafficMirrorFilter.trafficMirrorFilterId,
    );
    const settings = {
      trafficMirrorTargetId: target.id,
      trafficMirrorFilterId: filter.id,
      sessionNumber: 1,
    };
    const ownTarget = { ...settings, networkInterfaceId: monitorId };
    expect((await live.send('vpc/traffic-mirror-sessions', 'POST', ownTarget)).status).toBe(409);
    const session = await create<{ trafficMirrorSession: TrafficMirrorSessionSummary }>(
      'traffic-mirror-sessions',
      { ...settings, name: live.name(), networkInterfaceId: sourceId, packetLength: 100 },
      (body) => body.trafficMirrorSession.trafficMirrorSessionId,
    );

    const change = {
      sessionNumber: 7,
      virtualNetworkId: 0,
      packetLength: null,
      description: 'all',
    };
    expect((await live.send(session.path, 'PATCH', change)).status).toBe(204);
    const { body } = await live.send<{ trafficMirrorSession: TrafficMirrorSessionSummary }>(
      session.path,
    );
    expect(body.trafficMirrorSession).toMatchObject({
      networkInterfaceId: sourceId,
      sessionNumber: 7,
      virtualNetworkId: 0,
      packetLength: null,
      description: 'all',
    });

    // A session holds its target and its filter
    for (const { path } of [target, filter]) {
      expect((await live.send(path, 'DELETE')).status).toBeGreaterThanOrEqual(400);
    }
    for (const { path } of [session, target, filter]) {
      expect((await live.send(path, 'DELETE')).status).toBe(204);
      expect((await live.send(path)).status).toBe(404);
    }
  });

  it('should add, change and delete rules, and drop the network service', async () => {
    const { path } = await create<{ trafficMirrorFilter: TrafficMirrorFilterSummary }>(
      'traffic-mirror-filters',
      { name: live.name(), mirrorsAmazonDns: true },
      (body) => body.trafficMirrorFilter.trafficMirrorFilterId,
    );
    const added = await live.send<{ rule: MirrorRuleSummary }>(`${path}/rules`, 'POST', {
      direction: 'egress',
      rule: WEB_RULE,
    });
    expect(added.status).toBe(201);
    const rulePath = `${path}/rules/${added.body.rule.ruleId}`;

    const plainRule = {
      ruleNumber: 200,
      ruleAction: 'reject',
      protocol: null,
      sourceCidrBlock: '::/0',
      destinationCidrBlock: '::/0',
      description: null,
    };
    expect((await live.send(rulePath, 'PATCH', plainRule)).status).toBe(204);
    // Removing fields that are empty already is accepted
    expect((await live.send(rulePath, 'PATCH', plainRule)).status).toBe(204);
    expect((await live.send(path, 'PATCH', { mirrorsAmazonDns: false })).status).toBe(204);

    expect(await readFilter(path)).toMatchObject({
      mirrorsAmazonDns: false,
      inboundRules: [],
      outboundRules: [{ ...plainRule, sourcePortRange: null, destinationPortRange: null }],
    });
    expect((await live.send(rulePath, 'DELETE')).status).toBe(204);
    expect((await readFilter(path)).outboundRules).toEqual([]);
  });

  it('should leave no filter behind when a rule is refused', async () => {
    const before = await countFilters();

    const response = await live.send('vpc/traffic-mirror-filters', 'POST', {
      name: live.name(),
      inboundRules: [WEB_RULE, WEB_RULE],
    });

    expect(response.status).toBe(400);
    expect(await countFilters()).toBe(before);
  });
});
