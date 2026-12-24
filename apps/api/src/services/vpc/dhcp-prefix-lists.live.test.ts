import { expect, it } from 'vitest';
import { describeLive } from '../../test/live-emulator.js';
import type { DhcpOptionSetSummary } from './dhcp-option-sets/dhcp-option-sets-service.js';
import type { PrefixListContents, PrefixListSummary } from './prefix-lists/prefix-lists-service.js';
import { createLiveVpcContext } from './vpc-live-context.js';

const OPTION_SETS = 'vpc/dhcp-option-sets';
const PREFIX_LISTS = 'vpc/managed-prefix-lists';

describeLive('DHCP option sets and managed prefix lists', () => {
  const live = createLiveVpcContext('dhcp');

  it('should put a DHCP option set on a VPC and take it off again', async () => {
    // Arrange
    const vpcId = await live.createVpc('10.236.0.0/16');
    const created = await live.send<{ dhcpOptionSet: DhcpOptionSetSummary }>(OPTION_SETS, 'POST', {
      name: live.name(),
      domainName: 'live.example.com',
      domainNameServers: ['AmazonProvidedDNS'],
      netbiosNodeType: 2,
      ipv6PreferredLeaseTime: 200,
    });
    const { dhcpOptionsId } = created.body.dhcpOptionSet;
    live.onCleanup(() => live.send(`${OPTION_SETS}/${dhcpOptionsId}`, 'DELETE'));
    const setOptions = (id: string) =>
      live.send(`vpc/vpcs/${vpcId}/settings`, 'PATCH', { dhcpOptionsId: id });

    // Act
    const associated = await setOptions(dhcpOptionsId);
    const vpcWithSet = await live.send(`vpc/vpcs/${vpcId}`);
    const deletedInUse = await live.send(`${OPTION_SETS}/${dhcpOptionsId}`, 'DELETE');
    await setOptions('default');
    const vpcWithoutSet = await live.send(`vpc/vpcs/${vpcId}`);
    const deleted = await live.send(`${OPTION_SETS}/${dhcpOptionsId}`, 'DELETE');
    const readAgain = await live.send(`${OPTION_SETS}/${dhcpOptionsId}`);

    // Assert
    expect(created.body.dhcpOptionSet).toMatchObject({
      domainName: 'live.example.com',
      netbiosNodeType: 2,
      ipv6PreferredLeaseTime: 200,
    });
    expect(associated.status).toBe(204);
    expect(vpcWithSet.body).toMatchObject({ vpc: { dhcpOptionsId } });
    expect(deletedInUse.status).toBe(409);
    expect(vpcWithoutSet.body).toMatchObject({ vpc: { dhcpOptionsId: 'default' } });
    expect([deleted.status, readAgain.status]).toEqual([204, 404]);
  });

  it('should change, resize, restore and delete a prefix list', async () => {
    // Arrange
    const name = live.name();
    const created = await live.send<{ prefixList: PrefixListSummary }>(PREFIX_LISTS, 'POST', {
      name,
      addressFamily: 'IPv4',
      maxEntries: 3,
      entries: [
        { cidr: '10.0.0.0/16', description: 'one' },
        { cidr: '10.1.0.0/16', description: null },
      ],
      tags: [{ key: 'team', value: 'net' }],
    });
    const { prefixListId } = created.body.prefixList;
    const path = `${PREFIX_LISTS}/${prefixListId}`;
    live.onCleanup(() => live.send(path, 'DELETE'));
    const readContents = async (query = '') =>
      (await live.send<PrefixListContents>(`${path}/entries${query}`)).body;

    // Act
    const updated = await live.send(path, 'PATCH', {
      name: `${name}-2`,
      contents: {
        version: 1,
        entries: [
          { cidr: '10.0.0.0/16', description: 'renamed' },
          { cidr: '10.2.0.0/16', description: null },
        ],
      },
    });
    const stale = await live.send(path, 'PATCH', { contents: { version: 1, entries: [] } });
    const resized = await live.send(`${path}/max-entries`, 'PUT', { maxEntries: 5 });
    const contents = await readContents();
    const restored = await live.send(`${path}/restore`, 'POST', {
      version: 1,
      currentVersion: 2,
    });
    const read = await live.send<{ prefixList: PrefixListSummary }>(path);
    const firstContents = await readContents('?version=1');
    const restoredContents = await readContents();
    const deleted = await live.send(path, 'DELETE');

    // Assert
    expect(created).toMatchObject({
      status: 201,
      body: { prefixList: { state: 'create-complete', version: 1 } },
    });
    expect([updated.status, resized.status, restored.status, deleted.status]).toEqual([
      204, 204, 204, 204,
    ]);
    expect(stale).toMatchObject({ status: 409, body: { error: { code: 'CHANGED_SINCE_OPENED' } } });
    expect(contents).toEqual({
      version: 2,
      entries: [
        { cidr: '10.0.0.0/16', description: 'renamed' },
        { cidr: '10.2.0.0/16', description: null },
      ],
    });
    expect(read.body.prefixList).toMatchObject({ name: `${name}-2`, maxEntries: 5, version: 3 });
    expect(firstContents.version).toBe(1);
    expect(restoredContents).toEqual({ version: 3, entries: firstContents.entries });
  });
});
