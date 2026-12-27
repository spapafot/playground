import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { errorBody, getRequestBodies, mockApi, renderApp } from '../../../test/test-utils';
import { ec2Paths } from '../ec2-paths';
import type { InstanceOption } from '../network-interfaces/network-interface-types';
import { createNetworkInterface } from '../network-interfaces/network-interfaces-test-data';
import { changeSeenByListFirst } from '../row-loss-test-utils';
import { elasticIpPaths } from './elastic-ip-paths';
import type { ElasticIpSummary } from './elastic-ip-types';
import { createElasticIp } from './elastic-ips-test-data';

const ELASTIC_IPS_API = '/api/ec2/elastic-ips';
const ALLOCATION_ID = 'eipalloc-0000000000000000a';
const INSTANCE_ID = 'i-0000000000000000a';

function address(overrides: Partial<ElasticIpSummary> = {}): ElasticIpSummary {
  return createElasticIp({
    allocationId: ALLOCATION_ID,
    name: 'web',
    tags: [{ key: 'Name', value: 'web' }],
    ...overrides,
  });
}

const instance: InstanceOption = {
  instanceId: INSTANCE_ID,
  name: 'web server',
  state: 'running',
  instanceType: 't3.micro',
  availabilityZone: 'us-east-1a',
  vpcId: 'vpc-00000000000000001',
  privateIpAddresses: ['172.31.0.5', '172.31.0.6'],
};

describe('Elastic IP addresses', () => {
  describe('list', () => {
    it('should show the captured columns and the association of each address', async () => {
      // Arrange
      mockApi({
        [ELASTIC_IPS_API]: {
          body: {
            addresses: [
              address({
                associationId: 'eipassoc-0a',
                instanceId: INSTANCE_ID,
                privateIpAddress: '172.31.0.5',
                networkInterfaceOwnerId: '000000000000',
              }),
            ],
          },
        },
      });

      // Act
      renderApp(ec2Paths.elasticIps);

      // Assert
      const link = await screen.findByRole('link', { name: '54.0.0.10' });
      expect(link).toHaveAttribute('href', `/ec2/elastic-ips/${ALLOCATION_ID}`);
      const row = within(link.closest('tr') as HTMLElement);
      expect(row.getByText('Public IP')).toBeInTheDocument();
      expect(row.getByRole('link', { name: INSTANCE_ID })).toBeInTheDocument();
      expect(row.getByText('eipassoc-0a')).toBeInTheDocument();
      expect(row.getByText('us-east-1')).toBeInTheDocument();
    });

    it('should keep Disassociate disabled for an address that is not associated', async () => {
      // Arrange
      const user = userEvent.setup();
      mockApi({ [ELASTIC_IPS_API]: { body: { addresses: [address()] } } });
      renderApp(ec2Paths.elasticIps);
      await user.click(await screen.findByRole('checkbox', { name: 'Select 54.0.0.10' }));

      // Act
      await user.click(screen.getByRole('button', { name: 'Actions' }));

      // Assert
      expect(
        screen.getByRole('menuitem', { name: 'Disassociate Elastic IP address' }),
      ).toHaveAttribute('aria-disabled', 'true');
      expect(
        screen.getByRole('menuitem', { name: 'Associate Elastic IP address' }),
      ).not.toHaveAttribute('aria-disabled', 'true');
    });

    it('should release the selected address', async () => {
      // Arrange
      const user = userEvent.setup();
      let isReleased = false;
      mockApi({
        [ELASTIC_IPS_API]: () => ({ body: { addresses: isReleased ? [] : [address()] } }),
        [`DELETE ${ELASTIC_IPS_API}/${ALLOCATION_ID}`]: changeSeenByListFirst(() => {
          isReleased = true;
        }),
      });
      renderApp(ec2Paths.elasticIps);
      await user.click(await screen.findByRole('checkbox', { name: 'Select 54.0.0.10' }));
      await user.click(screen.getByRole('button', { name: 'Actions' }));
      await user.click(screen.getByRole('menuitem', { name: 'Release Elastic IP addresses' }));

      // Act
      await user.click(
        within(await screen.findByRole('dialog')).getByRole('button', { name: 'Release' }),
      );

      // Assert
      expect(
        await screen.findByText('Elastic IP address 54.0.0.10 released successfully.'),
      ).toBeInTheDocument();
      expect(
        await screen.findByText('No Elastic IP addresses found in this Region'),
      ).toBeInTheDocument();
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });

    it('should disassociate the selected address', async () => {
      // Arrange
      const user = userEvent.setup();
      const associated = address({ associationId: 'eipassoc-0a', instanceId: INSTANCE_ID });
      let isAssociated = true;
      const fetchMock = mockApi({
        [ELASTIC_IPS_API]: () => ({ body: { addresses: [isAssociated ? associated : address()] } }),
        [`POST ${ELASTIC_IPS_API}/${ALLOCATION_ID}/disassociate`]: changeSeenByListFirst(() => {
          isAssociated = false;
        }),
      });
      renderApp(ec2Paths.elasticIps);
      await user.click(await screen.findByRole('checkbox', { name: 'Select 54.0.0.10' }));
      await user.click(screen.getByRole('button', { name: 'Actions' }));
      await user.click(screen.getByRole('menuitem', { name: 'Disassociate Elastic IP address' }));

      // Act
      await user.click(
        within(await screen.findByRole('dialog')).getByRole('button', { name: 'Disassociate' }),
      );

      // Assert
      expect(
        await screen.findByText('Elastic IP address disassociated successfully.'),
      ).toBeInTheDocument();
      expect(
        getRequestBodies(fetchMock, 'POST', `${ELASTIC_IPS_API}/${ALLOCATION_ID}/disassociate`),
      ).toEqual([{ associationId: 'eipassoc-0a' }]);
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });

    it('should show the captured empty state', async () => {
      // Arrange
      mockApi({ [ELASTIC_IPS_API]: { body: { addresses: [] } } });

      // Act
      renderApp(ec2Paths.elasticIps);

      // Assert
      expect(
        await screen.findByText('No Elastic IP addresses found in this Region'),
      ).toBeInTheDocument();
    });
  });

  describe('allocate', () => {
    it('should allocate from Amazon’s pool in us-east-1 and offer to associate it', async () => {
      // Arrange
      const user = userEvent.setup();
      const fetchMock = mockApi({
        [`POST ${ELASTIC_IPS_API}`]: {
          status: 201,
          body: { address: { allocationId: ALLOCATION_ID, publicIp: '54.0.0.10' } },
        },
        [ELASTIC_IPS_API]: { body: { addresses: [address()] } },
      });
      renderApp(ec2Paths.allocateElasticIp);
      expect(
        await screen.findByRole('radio', { name: "Amazon's pool of IPv4 addresses" }),
      ).toBeChecked();
      expect(screen.getByRole('radio', { name: /BYOIP/ })).toBeDisabled();

      // Act
      await user.click(screen.getByRole('button', { name: 'Allocate' }));

      // Assert
      expect(
        await screen.findByText('Elastic IP address allocated successfully.'),
      ).toBeInTheDocument();
      expect(
        screen.getByRole('button', { name: 'Associate this Elastic IP address' }),
      ).toBeInTheDocument();
      expect(getRequestBodies(fetchMock, 'POST', ELASTIC_IPS_API)).toEqual([
        { networkBorderGroup: 'us-east-1', tags: [] },
      ]);
    });
  });

  describe('associate', () => {
    it('should associate to the chosen instance at the chosen private address', async () => {
      // Arrange
      const user = userEvent.setup();
      const associateApi = `${ELASTIC_IPS_API}/${ALLOCATION_ID}/associate`;
      const fetchMock = mockApi({
        [`${ELASTIC_IPS_API}/${ALLOCATION_ID}`]: { body: { address: address() } },
        '/api/ec2/network-interfaces/instance-options': { body: { instances: [instance] } },
        '/api/ec2/network-interfaces': { body: { networkInterfaces: [] } },
        [`POST ${associateApi}`]: { body: { associationId: 'eipassoc-0a' } },
      });
      renderApp(elasticIpPaths.associate(ALLOCATION_ID));
      expect(
        await screen.findByText(
          'Choose the instance or network interface to associate to this Elastic IP address (54.0.0.10)',
        ),
      ).toBeInTheDocument();
      await user.click(screen.getByRole('button', { name: /Instance/ }));
      await user.click(await screen.findByRole('option', { name: new RegExp(INSTANCE_ID) }));
      await user.click(screen.getByRole('button', { name: /Private IP address/ }));
      await user.click(await screen.findByRole('option', { name: '172.31.0.6' }));
      await user.click(
        screen.getByRole('checkbox', { name: /Allow this Elastic IP address to be reassociated/ }),
      );

      // Act
      await user.click(screen.getByRole('button', { name: 'Associate' }));

      // Assert
      expect(
        await screen.findByText('Elastic IP address associated successfully.'),
      ).toBeInTheDocument();
      expect(getRequestBodies(fetchMock, 'POST', associateApi)).toEqual([
        { instanceId: INSTANCE_ID, privateIpAddress: '172.31.0.6', allowReassociation: true },
      ]);
    });

    it('should not offer the interface of a NAT gateway', async () => {
      // Arrange
      const user = userEvent.setup();
      mockApi({
        [`${ELASTIC_IPS_API}/${ALLOCATION_ID}`]: { body: { address: address() } },
        '/api/ec2/network-interfaces/instance-options': { body: { instances: [] } },
        '/api/ec2/network-interfaces': {
          body: {
            networkInterfaces: [
              createNetworkInterface({ networkInterfaceId: 'eni-0000000000000000a' }),
              createNetworkInterface({
                networkInterfaceId: 'eni-0000000000000000b',
                interfaceType: 'nat_gateway',
                requesterManaged: true,
              }),
            ],
          },
        },
      });
      renderApp(elasticIpPaths.associate(ALLOCATION_ID));
      await user.click(await screen.findByRole('radio', { name: 'Network interface' }));

      // Act
      await user.click(screen.getByRole('button', { name: /^Network interface/ }));

      // Assert
      const options = await screen.findAllByRole('option');
      expect(options).toHaveLength(1);
      expect(options[0]).toHaveTextContent('eni-0000000000000000a');
    });
  });

  describe('detail', () => {
    it('should show the in-use message when an associated address is released', async () => {
      // Arrange
      const user = userEvent.setup();
      mockApi({
        [`${ELASTIC_IPS_API}/${ALLOCATION_ID}`]: {
          body: { address: address({ associationId: 'eipassoc-0a', instanceId: INSTANCE_ID }) },
        },
        [`DELETE ${ELASTIC_IPS_API}/${ALLOCATION_ID}`]: {
          status: 409,
          body: errorBody('InvalidIPAddress.InUse', 'Address 54.0.0.10 is in use.'),
        },
      });
      renderApp(ec2Paths.elasticIp(ALLOCATION_ID));
      await screen.findByRole('heading', { level: 1, name: '54.0.0.10' });
      await user.click(screen.getByRole('button', { name: 'Actions' }));
      await user.click(screen.getByRole('menuitem', { name: 'Release Elastic IP address' }));

      // Act
      await user.click(
        within(await screen.findByRole('dialog')).getByRole('button', { name: 'Release' }),
      );

      // Assert
      expect(
        await screen.findByText('Failed to release Elastic IP address 54.0.0.10'),
      ).toBeInTheDocument();
      expect(screen.getByText('Address 54.0.0.10 is in use.')).toBeInTheDocument();
    });
  });
});
