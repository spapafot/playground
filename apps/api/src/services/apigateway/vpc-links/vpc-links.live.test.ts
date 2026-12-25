import { afterAll, beforeAll, expect, it } from 'vitest';
import { describeLive, uniqueName } from '../../../test/live-emulator.js';
import { app, LIVE_NAME_PREFIX, readJson, sendJson } from '../apigateway-live-helpers.js';
import type { HttpVpcLink, RestVpcLink, VpcLinkNetwork } from './vpc-links-service.js';

const VPC_LINKS_PATH = '/api/apigateway/vpc-links';
/** Load balancer names allow letters, numbers and hyphens, up to 32 characters. */
const LOAD_BALANCER_NAME_LENGTH = 32;
const SETTLE_POLL_ATTEMPTS = 20;
const SETTLE_POLL_INTERVAL_MS = 250;

function sleep(milliseconds: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, milliseconds));
}

describeLive('VPC links against the emulator', () => {
  let loadBalancerName = '';
  let loadBalancerArn = '';
  let subnetId = '';
  const createdLinks: { kind: 'rest' | 'http'; id: string }[] = [];

  async function listRest(): Promise<RestVpcLink[]> {
    return (
      await readJson<{ vpcLinks: RestVpcLink[] }>(await app.request(`${VPC_LINKS_PATH}/rest`), 200)
    ).vpcLinks;
  }

  beforeAll(async () => {
    const { network } = await readJson<{ network: VpcLinkNetwork }>(
      await app.request(`${VPC_LINKS_PATH}/network`),
      200,
    );
    subnetId = network.subnets[0]?.id ?? '';
    expect(subnetId, 'the emulator has no subnet').not.toBe('');
    loadBalancerName = uniqueName(LIVE_NAME_PREFIX).slice(0, LOAD_BALANCER_NAME_LENGTH);
    const { loadBalancer } = await readJson<{ loadBalancer: { arn: string } }>(
      await sendJson('/api/ec2/load-balancers', 'POST', {
        name: loadBalancerName,
        type: 'network',
        scheme: 'internal',
        subnetIds: [subnetId],
      }),
      201,
    );
    loadBalancerArn = loadBalancer.arn;
  });

  afterAll(async () => {
    for (const link of createdLinks) {
      await app.request(`${VPC_LINKS_PATH}/${link.kind}/${link.id}`, { method: 'DELETE' });
    }
    if (loadBalancerName) {
      await app.request(`/api/ec2/load-balancers/elbv2/${loadBalancerName}`, { method: 'DELETE' });
    }
  });

  it('should create a REST VPC link to the load balancer, rename it and delete it', async () => {
    // Arrange
    const name = uniqueName(LIVE_NAME_PREFIX);
    const { vpcLink } = await readJson<{ vpcLink: RestVpcLink }>(
      await sendJson(`${VPC_LINKS_PATH}/rest`, 'POST', {
        name,
        description: '',
        targetArns: [loadBalancerArn],
        tags: { team: 'live' },
      }),
      201,
    );
    createdLinks.push({ kind: 'rest', id: vpcLink.id });

    // Act
    let listed = (await listRest()).find((link) => link.id === vpcLink.id);
    for (
      let attempt = 0;
      attempt < SETTLE_POLL_ATTEMPTS && listed?.status === 'PENDING';
      attempt++
    ) {
      await sleep(SETTLE_POLL_INTERVAL_MS);
      listed = (await listRest()).find((link) => link.id === vpcLink.id);
    }
    const renamed = await readJson<{ vpcLink: RestVpcLink }>(
      await sendJson(`${VPC_LINKS_PATH}/rest/${vpcLink.id}`, 'PATCH', {
        name: `${name}-renamed`,
        description: 'Reaches the pets service',
      }),
      200,
    );
    await readJson(await sendJson(`${VPC_LINKS_PATH}/rest/${vpcLink.id}`, 'PATCH', { name }), 200);
    const nameOnly = (await listRest()).find((link) => link.id === vpcLink.id);
    const deleted = await app.request(`${VPC_LINKS_PATH}/rest/${vpcLink.id}`, { method: 'DELETE' });

    // Assert
    expect(listed).toMatchObject({ name, targetArns: [loadBalancerArn] });
    expect(listed?.status).not.toBe('FAILED');
    expect(renamed.vpcLink).toMatchObject({
      name: `${name}-renamed`,
      description: 'Reaches the pets service',
    });
    expect(nameOnly).toMatchObject({
      name,
      description: 'Reaches the pets service',
      targetArns: [loadBalancerArn],
    });
    expect(deleted.status).toBe(204);
  });

  it('should create an HTTP VPC link in a subnet and refuse one without subnets', async () => {
    // Arrange
    const name = uniqueName(LIVE_NAME_PREFIX);

    // Act
    const { vpcLink } = await readJson<{ vpcLink: HttpVpcLink }>(
      await sendJson(`${VPC_LINKS_PATH}/http`, 'POST', {
        name,
        subnetIds: [subnetId],
        securityGroupIds: [],
        tags: {},
      }),
      201,
    );
    createdLinks.push({ kind: 'http', id: vpcLink.id });
    const refused = await sendJson(`${VPC_LINKS_PATH}/http`, 'POST', {
      name,
      subnetIds: [],
      securityGroupIds: [],
      tags: {},
    });
    const { vpcLinks } = await readJson<{ vpcLinks: HttpVpcLink[] }>(
      await app.request(`${VPC_LINKS_PATH}/http`),
      200,
    );

    // Assert
    expect(vpcLinks.find((link) => link.id === vpcLink.id)).toMatchObject({
      name,
      subnetIds: [subnetId],
    });
    expect(refused.status).toBe(400);
  });
});
