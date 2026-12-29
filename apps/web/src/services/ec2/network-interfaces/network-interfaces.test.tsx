import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { errorBody, getRequestBodies, mockApi, renderApp } from '../../../test/test-utils';
import { ec2Paths } from '../ec2-paths';
import { createElasticIp } from '../elastic-ips/elastic-ips-test-data';
import { changeSeenByListFirst } from '../row-loss-test-utils';
import type { SubnetSummary } from '../shared/ec2-shared-types';
import type { InstanceOption, NetworkInterfaceSummary } from './network-interface-types';
import { createAttachment, createNetworkInterface } from './network-interfaces-test-data';

const API = '/api/ec2/network-interfaces';
const ENI_ID = 'eni-0000000000000000a';
const PRIMARY_ENI_ID = 'eni-0000000000000000b';
const SUBNET_ID = 'subnet-0000000000000000a';
const VPC_ID = 'vpc-00000000000000001';
const GROUP_ID = 'sg-0000000000000000a';

function networkInterface(
  overrides: Partial<NetworkInterfaceSummary> = {},
): NetworkInterfaceSummary {
  return createNetworkInterface({
    networkInterfaceId: ENI_ID,
    description: 'web',
    subnetId: SUBNET_ID,
    groups: [{ groupId: GROUP_ID, groupName: 'default' }],
    privateDnsName: 'ip-172-31-0-5.ec2.internal',
    ...overrides,
  });
}

function subnet(overrides: Partial<SubnetSummary> = {}): SubnetSummary {
  return {
    subnetId: SUBNET_ID,
    name: null,
    vpcId: VPC_ID,
    availabilityZone: 'us-east-1a',
    availabilityZoneId: 'use1-az1',
    cidrBlock: '172.31.0.0/20',
    ipv6CidrBlock: null,
    availableIpAddressCount: 4091,
    defaultForAz: true,
    mapPublicIpOnLaunch: true,
    state: 'available',
    ...overrides,
  };
}

const primaryInterface = networkInterface({
  networkInterfaceId: PRIMARY_ENI_ID,
  description: 'Primary network interface',
  status: 'in-use',
  attachment: createAttachment(),
});

function option(instanceId: string, availabilityZone: string): InstanceOption {
  return {
    instanceId,
    name: null,
    state: 'running',
    instanceType: 't3.micro',
    availabilityZone,
    vpcId: VPC_ID,
    privateIpAddresses: ['172.31.0.9'],
  };
}

async function openAction(user: ReturnType<typeof userEvent.setup>, name: string) {
  await user.click(screen.getByRole('button', { name: 'Actions' }));
  await user.click(screen.getByRole('menuitem', { name }));
}

describe('Network interfaces', () => {
  describe('list', () => {
    it('should list the interfaces with the console’s first columns', async () => {
      // Arrange
      mockApi({ [API]: { body: { networkInterfaces: [networkInterface(), primaryInterface] } } });

      // Act
      renderApp(ec2Paths.networkInterfaces);

      // Assert
      const link = await screen.findByRole('link', { name: PRIMARY_ENI_ID });
      const row = within(link.closest('tr') as HTMLElement);
      expect(row.getByRole('link', { name: 'i-0000000000000000a' })).toBeInTheDocument();
      expect(row.getByText('In-use')).toBeInTheDocument();
      expect(row.getByText('default')).toBeInTheDocument();
      expect(screen.queryByRole('columnheader', { name: 'Owner ID' })).not.toBeInTheDocument();
      expect(
        screen.getByRole('columnheader', { name: /Primary private IPv4 address/ }),
      ).toBeVisible();
    });

    it('should link the subnet and VPC IDs to the VPC pages', async () => {
      // Arrange
      mockApi({ [API]: { body: { networkInterfaces: [networkInterface()] } } });

      // Act
      renderApp(ec2Paths.networkInterfaces);

      // Assert
      const link = await screen.findByRole('link', { name: ENI_ID });
      const row = within(link.closest('tr') as HTMLElement);
      expect(row.getByRole('link', { name: SUBNET_ID })).toHaveAttribute(
        'href',
        `/vpc/subnets/${SUBNET_ID}`,
      );
      expect(row.getByRole('link', { name: VPC_ID })).toHaveAttribute(
        'href',
        `/vpc/vpcs/${VPC_ID}`,
      );
    });

    it('should keep Detach disabled for the primary interface of an instance', async () => {
      // Arrange
      const user = userEvent.setup();
      mockApi({ [API]: { body: { networkInterfaces: [primaryInterface] } } });
      renderApp(ec2Paths.networkInterfaces);
      await user.click(await screen.findByRole('checkbox', { name: `Select ${PRIMARY_ENI_ID}` }));

      // Act
      await user.click(screen.getByRole('button', { name: 'Actions' }));

      // Assert
      expect(screen.getByRole('menuitem', { name: /Detach/ })).toHaveAttribute(
        'aria-disabled',
        'true',
      );
      expect(screen.getByRole('menuitem', { name: 'Attach' })).toHaveAttribute(
        'aria-disabled',
        'true',
      );
    });

    it('should offer only tags and flow logs for the interface of a NAT gateway', async () => {
      // Arrange
      const user = userEvent.setup();
      const natInterface = networkInterface({
        interfaceType: 'nat_gateway',
        requesterManaged: true,
        status: 'in-use',
      });
      mockApi({ [API]: { body: { networkInterfaces: [natInterface] } } });
      renderApp(ec2Paths.networkInterfaces);
      await user.click(await screen.findByRole('checkbox', { name: `Select ${ENI_ID}` }));

      // Act
      await user.click(screen.getByRole('button', { name: 'Actions' }));

      // Assert
      const enabled = screen
        .getAllByRole('menuitem')
        .filter((item) => item.getAttribute('aria-disabled') !== 'true')
        .map((item) => item.textContent);
      expect(enabled).toEqual(['Create flow log', 'Manage tags']);
      expect(screen.getByRole('menuitem', { name: /^Delete/ })).toHaveAccessibleDescription(
        /An AWS service manages this network interface/,
      );
    });

    it('should let EC2 choose a new secondary address', async () => {
      // Arrange
      const user = userEvent.setup();
      const fetchMock = mockApi({
        [API]: { body: { networkInterfaces: [networkInterface()] } },
        [`PUT ${API}/${ENI_ID}/ip-addresses`]: { status: 204 },
      });
      renderApp(ec2Paths.networkInterfaces);
      await user.click(await screen.findByRole('checkbox', { name: `Select ${ENI_ID}` }));
      await openAction(user, 'Manage IP addresses');
      const dialog = within(await screen.findByRole('dialog', { name: 'Manage IP addresses' }));

      // Act
      await user.click(dialog.getByRole('button', { name: 'Assign new IPv4 address' }));
      await user.click(dialog.getByRole('button', { name: 'Save' }));

      // Assert
      expect(
        await screen.findByText(`Successfully updated the IP addresses of ${ENI_ID}`),
      ).toBeInTheDocument();
      expect(getRequestBodies(fetchMock, 'PUT', `${API}/${ENI_ID}/ip-addresses`)).toEqual([
        expect.objectContaining({ assignIpv4: [], assignIpv4Count: 1, unassignIpv4: [] }),
      ]);
    });

    it('should read the addresses again when a refused change left some behind', async () => {
      // Arrange
      const user = userEvent.setup();
      let addresses: string[] = [];
      mockApi({
        [API]: () => ({
          body: { networkInterfaces: [networkInterface({ ipv6Addresses: addresses })] },
        }),
        [`PUT ${API}/${ENI_ID}/ip-addresses`]: {
          status: 400,
          body: errorBody('InvalidParameterValue', 'Some of the changes stayed.'),
        },
      });
      renderApp(ec2Paths.networkInterfaces);
      await user.click(await screen.findByRole('checkbox', { name: `Select ${ENI_ID}` }));
      await openAction(user, 'Manage IP addresses');
      const dialog = within(await screen.findByRole('dialog', { name: 'Manage IP addresses' }));
      await user.click(dialog.getByRole('button', { name: 'Assign new IPv4 address' }));
      addresses = ['2001:db8::9'];

      // Act
      await user.click(dialog.getByRole('button', { name: 'Save' }));
      await screen.findByText('Some of the changes stayed.');
      await user.click(dialog.getByRole('button', { name: 'Cancel' }));
      await openAction(user, 'Manage IP addresses');

      // Assert
      const reopened = within(await screen.findByRole('dialog', { name: 'Manage IP addresses' }));
      expect(await reopened.findByText('2001:db8::9')).toBeInTheDocument();
    });

    it('should unassign an IPv6 address', async () => {
      // Arrange
      const user = userEvent.setup();
      const fetchMock = mockApi({
        [API]: {
          body: { networkInterfaces: [networkInterface({ ipv6Addresses: ['2001:db8::4'] })] },
        },
        [`PUT ${API}/${ENI_ID}/ip-addresses`]: { status: 204 },
      });
      renderApp(ec2Paths.networkInterfaces);
      await user.click(await screen.findByRole('checkbox', { name: `Select ${ENI_ID}` }));
      await openAction(user, 'Manage IP addresses');
      const dialog = within(await screen.findByRole('dialog', { name: 'Manage IP addresses' }));

      // Act
      await user.click(dialog.getByRole('button', { name: 'Unassign 2001:db8::4' }));
      expect(dialog.getByText('2001:db8::4 (will be unassigned)')).toBeInTheDocument();
      await user.click(dialog.getByRole('button', { name: 'Save' }));

      // Assert
      expect(
        await screen.findByText(`Successfully updated the IP addresses of ${ENI_ID}`),
      ).toBeInTheDocument();
      expect(getRequestBodies(fetchMock, 'PUT', `${API}/${ENI_ID}/ip-addresses`)).toEqual([
        expect.objectContaining({ unassignIpv4: [], unassignIpv6: ['2001:db8::4'] }),
      ]);
    });

    it('should associate a free Elastic IP address with a chosen private address', async () => {
      // Arrange
      const user = userEvent.setup();
      const free = createElasticIp({ allocationId: 'eipalloc-0a', publicIp: '3.0.0.7' });
      const taken = createElasticIp({
        allocationId: 'eipalloc-0b',
        publicIp: '3.0.0.8',
        associationId: 'eipassoc-0b',
      });
      const fetchMock = mockApi({
        [API]: {
          body: {
            networkInterfaces: [networkInterface({ secondaryPrivateIpAddresses: ['172.31.0.6'] })],
          },
        },
        '/api/ec2/elastic-ips': { body: { addresses: [free, taken] } },
        'POST /api/ec2/elastic-ips/eipalloc-0a/associate': {
          body: { associationId: 'eipassoc-0a' },
        },
      });
      renderApp(ec2Paths.networkInterfaces);
      await user.click(await screen.findByRole('checkbox', { name: `Select ${ENI_ID}` }));
      await openAction(user, 'Associate address');
      const dialog = within(
        await screen.findByRole('dialog', { name: 'Associate Elastic IP address' }),
      );

      // Act
      await dialog.findByRole('button', { name: /3\.0\.0\.7/ });
      await user.click(dialog.getByRole('button', { name: /Private IPv4 address/ }));
      await user.click(await screen.findByRole('option', { name: '172.31.0.6' }));
      await user.click(dialog.getByRole('button', { name: 'Associate' }));

      // Assert
      expect(
        await screen.findByText(
          `Successfully associated the Elastic IP address with network interface ${ENI_ID}`,
        ),
      ).toBeInTheDocument();
      expect(
        getRequestBodies(fetchMock, 'POST', '/api/ec2/elastic-ips/eipalloc-0a/associate'),
      ).toEqual([
        { networkInterfaceId: ENI_ID, privateIpAddress: '172.31.0.6', allowReassociation: false },
      ]);
    });

    it('should disassociate the address of the interface', async () => {
      // Arrange
      const user = userEvent.setup();
      const associated = networkInterface({
        publicIp: '3.0.0.7',
        allocationId: 'eipalloc-0a',
        associationId: 'eipassoc-0a',
      });
      const fetchMock = mockApi({
        [API]: { body: { networkInterfaces: [associated, primaryInterface] } },
        'POST /api/ec2/elastic-ips/eipalloc-0a/disassociate': { status: 204 },
      });
      renderApp(ec2Paths.networkInterfaces);
      await user.click(await screen.findByRole('checkbox', { name: `Select ${ENI_ID}` }));

      // Act
      await openAction(user, 'Disassociate address');
      await user.click(
        within(await screen.findByRole('dialog')).getByRole('button', { name: 'Disassociate' }),
      );

      // Assert
      expect(
        await screen.findByText('Elastic IP address disassociated successfully.'),
      ).toBeInTheDocument();
      expect(
        getRequestBodies(fetchMock, 'POST', '/api/ec2/elastic-ips/eipalloc-0a/disassociate'),
      ).toEqual([{ associationId: 'eipassoc-0a' }]);
    });

    it('should delete the selected interface', async () => {
      // Arrange
      const user = userEvent.setup();
      let isDeleted = false;
      mockApi({
        [API]: () => ({ body: { networkInterfaces: isDeleted ? [] : [networkInterface()] } }),
        [`DELETE ${API}/${ENI_ID}`]: changeSeenByListFirst(() => {
          isDeleted = true;
        }),
      });
      renderApp(ec2Paths.networkInterfaces);
      await user.click(await screen.findByRole('checkbox', { name: `Select ${ENI_ID}` }));
      await openAction(user, 'Delete');

      // Act
      await user.click(
        within(await screen.findByRole('dialog')).getByRole('button', { name: 'Delete' }),
      );

      // Assert
      expect(
        await screen.findByText(`Successfully deleted network interface ${ENI_ID}`),
      ).toBeInTheDocument();
      await waitFor(() =>
        expect(screen.queryByRole('link', { name: ENI_ID })).not.toBeInTheDocument(),
      );
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });

    it('should show the emulator message when an attached interface is deleted', async () => {
      // Arrange
      const user = userEvent.setup();
      mockApi({
        [API]: { body: { networkInterfaces: [primaryInterface] } },
        [`DELETE ${API}/${PRIMARY_ENI_ID}`]: {
          status: 400,
          body: errorBody(
            'InvalidParameterValue',
            `Network interface ${PRIMARY_ENI_ID} is currently in use.`,
          ),
        },
      });
      renderApp(ec2Paths.networkInterfaces);
      await user.click(await screen.findByRole('checkbox', { name: `Select ${PRIMARY_ENI_ID}` }));
      await openAction(user, 'Delete');

      // Act
      await user.click(
        within(await screen.findByRole('dialog')).getByRole('button', { name: 'Delete' }),
      );

      // Assert
      expect(
        await screen.findByText(`Network interface ${PRIMARY_ENI_ID} is currently in use.`),
      ).toBeInTheDocument();
    });
  });

  describe('create', () => {
    it('should create an interface in the subnet with a custom address and a chosen group', async () => {
      // Arrange
      const user = userEvent.setup();
      const fetchMock = mockApi({
        '/api/ec2/network/subnets': {
          body: {
            subnets: [subnet()],
          },
        },
        [`/api/ec2/network/security-groups?vpcId=${VPC_ID}`]: {
          body: {
            securityGroups: [
              { groupId: GROUP_ID, groupName: 'default', description: 'default', vpcId: VPC_ID },
            ],
          },
        },
        [`POST ${API}`]: {
          status: 201,
          body: { networkInterface: { networkInterfaceId: ENI_ID } },
        },
        [`${API}/${ENI_ID}`]: { body: { networkInterface: networkInterface() } },
      });
      renderApp(ec2Paths.createNetworkInterface);
      await user.type(
        await screen.findByPlaceholderText('Description of your network interface'),
        'web',
      );
      await user.click(screen.getByRole('button', { name: /Subnet/ }));
      await user.click(await screen.findByRole('option', { name: new RegExp(SUBNET_ID) }));
      const addressModes = screen.getByRole('radiogroup', { name: 'Private IPv4 address' });
      await user.click(within(addressModes).getByRole('radio', { name: 'Custom' }));
      await user.type(screen.getByPlaceholderText('172.31.0.10'), '172.31.0.20');
      await user.click(await screen.findByRole('checkbox', { name: 'default' }));

      // Act
      await user.click(screen.getByRole('button', { name: 'Create network interface' }));

      // Assert
      expect(
        await screen.findByText(`Successfully created network interface ${ENI_ID}`),
      ).toBeInTheDocument();
      expect(getRequestBodies(fetchMock, 'POST', API)).toEqual([
        {
          subnetId: SUBNET_ID,
          description: 'web',
          interfaceType: 'interface',
          privateIpAddress: '172.31.0.20',
          groupIds: [GROUP_ID],
          tags: [],
        },
      ]);
    });

    it('should send the prefixes and only the idle timeouts that were changed', async () => {
      // Arrange
      const user = userEvent.setup();
      const fetchMock = mockApi({
        '/api/ec2/network/subnets': { body: { subnets: [subnet()] } },
        [`/api/ec2/network/security-groups?vpcId=${VPC_ID}`]: { body: { securityGroups: [] } },
        [`POST ${API}`]: {
          status: 201,
          body: { networkInterface: { networkInterfaceId: ENI_ID } },
        },
        [`${API}/${ENI_ID}`]: { body: { networkInterface: networkInterface() } },
      });
      renderApp(ec2Paths.createNetworkInterface);
      await user.click(await screen.findByRole('button', { name: /^Subnet/ }));
      await user.click(await screen.findByRole('option', { name: new RegExp(SUBNET_ID) }));
      await user.click(screen.getByRole('button', { name: 'Advanced settings' }));
      const prefixes = within(screen.getByRole('radiogroup', { name: 'IPv4 prefix delegation' }));
      expect(
        screen.queryByRole('radiogroup', { name: 'IPv6 prefix delegation' }),
      ).not.toBeInTheDocument();

      // Act
      await user.click(prefixes.getByRole('radio', { name: 'Custom' }));
      const prefix = screen.getByRole('textbox', { name: 'IPv4 prefix 1' });
      await user.type(prefix, '172.31.0.16/24');
      await user.click(screen.getByRole('button', { name: 'Create network interface' }));
      expect(
        await screen.findByText('Enter an IPv4 prefix with a /28 mask, such as 172.31.0.16/28.'),
      ).toBeInTheDocument();
      await user.clear(prefix);
      await user.type(prefix, '172.31.0.16/28');
      const udpTimeout = screen.getByRole('spinbutton', { name: 'UDP timeout' });
      await user.clear(udpTimeout);
      await user.type(udpTimeout, '45');
      await user.click(screen.getByRole('button', { name: 'Create network interface' }));

      // Assert
      expect(
        await screen.findByText(`Successfully created network interface ${ENI_ID}`),
      ).toBeInTheDocument();
      expect(getRequestBodies(fetchMock, 'POST', API)).toEqual([
        {
          subnetId: SUBNET_ID,
          interfaceType: 'interface',
          ipv4Prefixes: { prefixes: ['172.31.0.16/28'] },
          idleTimeouts: { udp: 45 },
          groupIds: [],
          tags: [],
        },
      ]);
    });

    describe('in a subnet with an IPv6 CIDR block', () => {
      async function openForm() {
        const user = userEvent.setup();
        const fetchMock = mockApi({
          '/api/ec2/network/subnets': {
            body: { subnets: [subnet({ ipv6CidrBlock: '2001:db8::/64' })] },
          },
          [`/api/ec2/network/security-groups?vpcId=${VPC_ID}`]: { body: { securityGroups: [] } },
          [`POST ${API}`]: {
            status: 201,
            body: { networkInterface: { networkInterfaceId: ENI_ID } },
          },
          [`${API}/${ENI_ID}`]: { body: { networkInterface: networkInterface() } },
        });
        renderApp(ec2Paths.createNetworkInterface);
        const subnetButton = await screen.findByRole('button', { name: /^Subnet/ });
        expect(screen.queryByRole('radiogroup', { name: 'IPv6 address' })).not.toBeInTheDocument();
        await user.click(subnetButton);
        await user.click(await screen.findByRole('option', { name: new RegExp(SUBNET_ID) }));
        const choose = async (group: string, choice: string) =>
          user.click(
            within(screen.getByRole('radiogroup', { name: group })).getByRole('radio', {
              name: choice,
            }),
          );
        const submit = () =>
          user.click(screen.getByRole('button', { name: 'Create network interface' }));
        const sentAddresses = () =>
          getRequestBodies(fetchMock, 'POST', API).map(
            (body) => (body as { ipv6Addresses?: unknown }).ipv6Addresses,
          );
        return { user, choose, submit, sentAddresses };
      }

      it('should let EC2 choose a number of IPv6 addresses', async () => {
        // Arrange
        const { user, choose, submit, sentAddresses } = await openForm();

        // Act
        await choose('IPv6 address', 'Auto-assign');
        const count = screen.getByRole('spinbutton', { name: 'Number of IPv6 addresses' });
        await user.clear(count);
        await user.type(count, '2');
        await submit();

        // Assert
        await screen.findByText(`Successfully created network interface ${ENI_ID}`);
        expect(sentAddresses()).toEqual([{ count: 2 }]);
      });

      it('should check and send the IPv6 addresses that the user chose', async () => {
        // Arrange
        const { user, choose, submit, sentAddresses } = await openForm();
        await choose('IPv6 address', 'Custom');
        await user.type(screen.getByRole('textbox', { name: 'IPv6 address 1' }), '2001:db8::a');
        await user.click(screen.getByRole('button', { name: 'Add new address' }));

        // Act
        await submit();
        const error = await screen.findByText('Enter an IPv6 address, such as 2001:db8::10.');
        const secondAddress = screen.getByRole('textbox', { name: 'IPv6 address 2' });
        await waitFor(() => expect(secondAddress).toHaveFocus());
        await user.type(secondAddress, '2001:db8::b');
        await submit();

        // Assert
        await screen.findByText(`Successfully created network interface ${ENI_ID}`);
        expect(error).not.toBeInTheDocument();
        expect(sentAddresses()).toEqual([{ addresses: ['2001:db8::a', '2001:db8::b'] }]);
      });

      it.each([
        ['IPv6 address', 'IPv6 prefix delegation'],
        ['IPv6 prefix delegation', 'IPv6 address'],
      ])('should turn off the choices of the other kind once %s is set', async (first, other) => {
        // Arrange
        const { user, choose } = await openForm();
        await user.click(screen.getByRole('button', { name: 'Advanced settings' }));

        // Act
        await choose(first, 'Auto-assign');

        // Assert
        const choices = within(screen.getByRole('radiogroup', { name: other }));
        expect(choices.getByRole('radio', { name: 'Do not assign' })).toBeEnabled();
        expect(choices.getByRole('radio', { name: 'Auto-assign' })).toBeDisabled();
        expect(choices.getByRole('radio', { name: 'Custom' })).toBeDisabled();
        expect(screen.getByText(/takes either IPv6 addresses or IPv6 prefixes/)).toBeVisible();
      });
    });

    it('should show a refusal in the form, next to its button', async () => {
      // Arrange
      const user = userEvent.setup();
      mockApi({
        '/api/ec2/network/subnets': { body: { subnets: [subnet()] } },
        [`/api/ec2/network/security-groups?vpcId=${VPC_ID}`]: { body: { securityGroups: [] } },
        [`POST ${API}`]: {
          status: 400,
          body: errorBody('InsufficientFreeAddressesInSubnet', 'The subnet is full.'),
        },
      });
      renderApp(ec2Paths.createNetworkInterface);
      await user.click(await screen.findByRole('button', { name: /^Subnet/ }));
      await user.click(await screen.findByRole('option', { name: new RegExp(SUBNET_ID) }));

      // Act
      const submit = screen.getByRole('button', { name: 'Create network interface' });
      await user.click(submit);

      // Assert
      expect(submit.closest('form')).toContainElement(
        await screen.findByText('The subnet is full.'),
      );
    });

    it('should ask for a subnet before calling the API', async () => {
      // Arrange
      const user = userEvent.setup();
      const fetchMock = mockApi({ '/api/ec2/network/subnets': { body: { subnets: [] } } });
      renderApp(ec2Paths.createNetworkInterface);

      // Act
      await user.click(await screen.findByRole('button', { name: 'Create network interface' }));

      // Assert
      expect(await screen.findByText('Select a subnet.')).toBeInTheDocument();
      expect(getRequestBodies(fetchMock, 'POST', API)).toEqual([]);
    });
  });

  describe('detail actions', () => {
    it('should offer only instances in the interface’s zone and attach to the chosen one', async () => {
      // Arrange
      const user = userEvent.setup();
      const fetchMock = mockApi({
        [`${API}/${ENI_ID}`]: { body: { networkInterface: networkInterface() } },
        [`${API}/instance-options`]: {
          body: {
            instances: [
              option('i-0000000000000000a', 'us-east-1a'),
              option('i-0000000000000000c', 'us-east-1c'),
            ],
          },
        },
        [`POST ${API}/${ENI_ID}/attach`]: { body: { attachmentId: 'eni-attach-0a' } },
      });
      renderApp(ec2Paths.networkInterface(ENI_ID));
      await screen.findByText('02:00:00:00:00:01');
      await openAction(user, 'Attach');
      const dialog = within(await screen.findByRole('dialog'));
      await user.click(dialog.getByRole('button', { name: /Instance/ }));

      // Act
      expect(screen.queryByRole('option', { name: /i-0000000000000000c/ })).not.toBeInTheDocument();
      await user.click(await screen.findByRole('option', { name: /i-0000000000000000a/ }));
      await user.click(dialog.getByRole('button', { name: 'Attach' }));

      // Assert
      expect(
        await screen.findByText(`Successfully attached network interface ${ENI_ID}`),
      ).toBeInTheDocument();
      expect(getRequestBodies(fetchMock, 'POST', `${API}/${ENI_ID}/attach`)).toEqual([
        { instanceId: 'i-0000000000000000a' },
      ]);
    });

    it('should send only the idle timeout that changed', async () => {
      // Arrange
      const user = userEvent.setup();
      const fetchMock = mockApi({
        [`${API}/${ENI_ID}`]: {
          body: {
            networkInterface: networkInterface({
              idleTimeouts: { tcpEstablished: 600, udpStream: null, udp: null },
            }),
          },
        },
        [`PATCH ${API}/${ENI_ID}`]: { status: 204 },
      });
      renderApp(ec2Paths.networkInterface(ENI_ID));
      expect(await screen.findByText('600 seconds')).toBeInTheDocument();
      await openAction(user, 'Modify idle connection tracking timeout');
      const dialog = within(await screen.findByRole('dialog'));
      const udpStream = dialog.getByRole('spinbutton', { name: 'UDP stream timeout' });

      // Act
      await user.clear(udpStream);
      await user.type(udpStream, '20');
      expect(dialog.getByText('Enter a whole number from 60 to 180.')).toBeInTheDocument();
      expect(dialog.getByRole('button', { name: 'Save' })).toBeDisabled();
      await user.clear(udpStream);
      await user.type(udpStream, '90');
      await user.click(dialog.getByRole('button', { name: 'Save' }));

      // Assert
      expect(
        await screen.findByText(
          `Successfully modified the idle connection tracking timeout of ${ENI_ID}`,
        ),
      ).toBeInTheDocument();
      expect(getRequestBodies(fetchMock, 'PATCH', `${API}/${ENI_ID}`)).toEqual([
        { idleTimeouts: { udpStream: 90 } },
      ]);
    });

    it('should add IPv6 prefixes when the subnet has an IPv6 CIDR block', async () => {
      // Arrange
      const user = userEvent.setup();
      const fetchMock = mockApi({
        [`${API}/${ENI_ID}`]: {
          body: { networkInterface: networkInterface({ ipv4Prefixes: ['172.31.0.16/28'] }) },
        },
        [`/api/ec2/network/subnets?vpcId=${VPC_ID}`]: {
          body: { subnets: [subnet({ ipv6CidrBlock: '2001:db8::/64' })] },
        },
        [`PUT ${API}/${ENI_ID}/ipv6-prefixes`]: { status: 204 },
      });
      renderApp(ec2Paths.networkInterface(ENI_ID));
      await screen.findByText('02:00:00:00:00:01');
      await openAction(user, 'Manage prefixes');
      const dialog = within(await screen.findByRole('dialog'));
      expect(dialog.getByRole('button', { name: 'Save' })).toBeDisabled();

      // Act
      await user.click(await dialog.findByRole('radio', { name: 'Auto-assign' }));
      const count = dialog.getByRole('spinbutton', { name: 'Number of IPv6 prefixes' });
      await user.clear(count);
      await user.type(count, '2');
      await user.click(dialog.getByRole('button', { name: 'Save' }));

      // Assert
      expect(
        await screen.findByText(`Successfully updated the IPv6 prefixes of ${ENI_ID}`),
      ).toBeInTheDocument();
      expect(getRequestBodies(fetchMock, 'PUT', `${API}/${ENI_ID}/ipv6-prefixes`)).toEqual([
        { unassign: [], assign: { count: 2 } },
      ]);
    });

    it('should unassign an IPv6 prefix, and undo that until it is saved', async () => {
      // Arrange
      const user = userEvent.setup();
      const [first, second] = ['2001:db8:0:0:1::/80', '2001:db8:0:0:2::/80'] as const;
      const fetchMock = mockApi({
        [`${API}/${ENI_ID}`]: {
          body: { networkInterface: networkInterface({ ipv6Prefixes: [first, second] }) },
        },
        [`/api/ec2/network/subnets?vpcId=${VPC_ID}`]: {
          body: { subnets: [subnet({ ipv6CidrBlock: '2001:db8::/64' })] },
        },
        [`PUT ${API}/${ENI_ID}/ipv6-prefixes`]: { status: 204 },
      });
      renderApp(ec2Paths.networkInterface(ENI_ID));
      await screen.findByText('02:00:00:00:00:01');
      await openAction(user, 'Manage prefixes');
      const dialog = within(await screen.findByRole('dialog'));

      // Act
      await user.click(dialog.getByRole('button', { name: `Unassign ${first}` }));
      await user.click(dialog.getByRole('button', { name: `Unassign ${second}` }));
      await user.click(dialog.getByRole('button', { name: `Undo unassign ${second}` }));
      await user.click(dialog.getByRole('button', { name: 'Save' }));

      // Assert
      expect(
        await screen.findByText(`Successfully updated the IPv6 prefixes of ${ENI_ID}`),
      ).toBeInTheDocument();
      expect(getRequestBodies(fetchMock, 'PUT', `${API}/${ENI_ID}/ipv6-prefixes`)).toEqual([
        { unassign: [first] },
      ]);
    });

    it('should show the prefixes as they are now after a refused save', async () => {
      // Arrange
      const user = userEvent.setup();
      const [gone, kept] = ['2001:db8:0:0:1::/80', '2001:db8:0:0:2::/80'] as const;
      let ipv6Prefixes: string[] = [gone, kept];
      const fetchMock = mockApi({
        [`${API}/${ENI_ID}`]: () => ({
          body: { networkInterface: networkInterface({ ipv6Prefixes }) },
        }),
        [`PUT ${API}/${ENI_ID}/ipv6-prefixes`]: {
          status: 409,
          body: errorBody('ChangedSinceOpened', 'The IPv6 prefixes changed.'),
        },
      });
      renderApp(ec2Paths.networkInterface(ENI_ID));
      await screen.findByText('02:00:00:00:00:01');
      await openAction(user, 'Manage prefixes');
      const dialog = within(await screen.findByRole('dialog'));
      await user.click(dialog.getByRole('button', { name: `Unassign ${gone}` }));
      await user.click(dialog.getByRole('button', { name: `Unassign ${kept}` }));
      ipv6Prefixes = [kept];

      // Act
      await user.click(dialog.getByRole('button', { name: 'Save' }));
      await dialog.findByText('The IPv6 prefixes changed.');
      expect(dialog.queryByText(new RegExp(gone))).not.toBeInTheDocument();
      await user.click(dialog.getByRole('button', { name: 'Save' }));

      // Assert
      await waitFor(() =>
        expect(getRequestBodies(fetchMock, 'PUT', `${API}/${ENI_ID}/ipv6-prefixes`)).toEqual([
          { unassign: [gone, kept] },
          { unassign: [kept] },
        ]),
      );
    });

    it('should change the description with one PATCH', async () => {
      // Arrange
      const user = userEvent.setup();
      const fetchMock = mockApi({
        [`${API}/${ENI_ID}`]: { body: { networkInterface: networkInterface() } },
        [`PATCH ${API}/${ENI_ID}`]: { status: 204 },
      });
      renderApp(ec2Paths.networkInterface(ENI_ID));
      await screen.findByText('02:00:00:00:00:01');
      await openAction(user, 'Change description');
      const dialog = within(await screen.findByRole('dialog'));
      const input = dialog.getByRole('textbox', { name: 'Description' });

      // Act
      await user.clear(input);
      await user.type(input, 'api tier');
      await user.click(dialog.getByRole('button', { name: 'Save' }));

      // Assert
      expect(
        await screen.findByText(`Successfully changed description of ${ENI_ID}`),
      ).toBeInTheDocument();
      expect(getRequestBodies(fetchMock, 'PATCH', `${API}/${ENI_ID}`)).toEqual([
        { description: 'api tier' },
      ]);
    });
  });
});
