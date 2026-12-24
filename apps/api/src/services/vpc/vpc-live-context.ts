import {
  CreateSubnetCommand,
  CreateVpcCommand,
  EC2Client,
  type ResourceType,
  type TagSpecification,
} from '@aws-sdk/client-ec2';
import { afterAll, expect } from 'vitest';
import { loadConfig } from '../../config.js';
import { ClientFactory } from '../../emulator/client-factory.js';
import { EmulatorConnection } from '../../emulator/connection.js';
import { liveApp, uniqueName } from '../../test/live-emulator.js';
import type { VpcResourceMap } from './vpcs/resource-map-service.js';

const NAME_PREFIX = 'lc-vpc-live';

export interface LiveResponse<Body> {
  status: number;
  body: Body;
}

/**
 * What the live tests of the VPC areas share: requests through the app, an SDK client for the
 * resources a test only needs as a backdrop, and a cleanup that runs in reverse order.
 */
export function createLiveVpcContext(area: string) {
  const app = liveApp();
  const config = loadConfig();
  const getClient = new ClientFactory(config, new EmulatorConnection(config)).provider(
    `vpc-${area}-live`,
    (baseConfig) => new EC2Client(baseConfig),
  );
  const cleanups: Array<() => Promise<unknown>> = [];

  function onCleanup(cleanup: () => Promise<unknown>): void {
    cleanups.push(cleanup);
  }

  afterAll(async () => {
    for (const cleanup of cleanups.reverse()) {
      // Best effort: the test itself may have removed the resource
      await cleanup().catch(() => undefined);
    }
  });

  async function send<Body = unknown>(
    path: string,
    method = 'GET',
    body?: unknown,
  ): Promise<LiveResponse<Body>> {
    const response = await app.request(`/api/${path}`, {
      method,
      headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const text = await response.text();
    return { status: response.status, body: (text ? JSON.parse(text) : null) as Body };
  }

  function tagged(resourceType: ResourceType): TagSpecification[] {
    return [
      {
        ResourceType: resourceType,
        Tags: [{ Key: 'Name', Value: uniqueName(`${NAME_PREFIX}-${area}`) }],
      },
    ];
  }

  /** A VPC that the API's Delete VPC removes at the end, with everything in it. */
  async function createVpc(cidrBlock: string, options: { ipv6?: boolean } = {}): Promise<string> {
    const { Vpc } = await getClient().send(
      new CreateVpcCommand({
        CidrBlock: cidrBlock,
        AmazonProvidedIpv6CidrBlock: options.ipv6,
        TagSpecifications: tagged('vpc'),
      }),
    );
    const vpcId = Vpc?.VpcId ?? '';
    expect(vpcId).toMatch(/^vpc-/);
    onCleanup(() => send(`vpc/vpcs/${vpcId}`, 'DELETE'));
    return vpcId;
  }

  /**
   * Delete VPC is refused with the blocker, which the dialog names before, and nothing of the
   * VPC is gone: its subnets are the first thing a test can see of a half-done delete.
   */
  async function expectDeleteVpcBlocked(vpcId: string, blocker: string): Promise<void> {
    const readResourceMap = async () =>
      (await send<{ resourceMap: VpcResourceMap }>(`vpc/vpcs/${vpcId}/resource-map`)).body
        .resourceMap;
    const before = await readResourceMap();
    expect(before.deletionBlockers).toContain(blocker);

    const response = await send(`vpc/vpcs/${vpcId}`, 'DELETE');

    expect(response).toMatchObject({
      status: 409,
      body: { error: { message: expect.stringContaining(blocker) } },
    });
    expect(await readResourceMap()).toEqual(before);
  }

  async function createSubnet(
    vpcId: string,
    cidrBlock: string,
    availabilityZone = 'us-east-1a',
  ): Promise<string> {
    const { Subnet } = await getClient().send(
      new CreateSubnetCommand({
        VpcId: vpcId,
        CidrBlock: cidrBlock,
        AvailabilityZone: availabilityZone,
        TagSpecifications: tagged('subnet'),
      }),
    );
    return Subnet?.SubnetId ?? '';
  }

  return {
    client: getClient,
    createSubnet,
    expectDeleteVpcBlocked,
    createVpc,
    name: () => uniqueName(`${NAME_PREFIX}-${area}`),
    onCleanup,
    send,
  };
}
