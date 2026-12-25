import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { errorBody, getRequestBodies, mockApi, renderApp } from '../../../../test/test-utils';
import {
  createSubnetGroup,
  networkRoutes,
  openSelect,
  SUBNET_A,
  SUBNET_B,
  SUBNET_C,
} from '../groups-test-data';

const LIST_API = '/api/rds/subnet-groups';

describe('Subnet groups', () => {
  describe('list', () => {
    it('should list the groups with the captured columns and buttons', async () => {
      // Arrange
      mockApi({ [LIST_API]: { body: { subnetGroups: [createSubnetGroup('default')] } } });

      // Act
      renderApp('/rds/subnet-groups');

      // Assert
      expect(await screen.findByRole('link', { name: 'default' })).toBeInTheDocument();
      expect(screen.getByRole('heading', { name: /Subnet groups/ })).toHaveTextContent('(1)');
      for (const header of ['Name', 'Description', 'Status', 'VPC']) {
        expect(screen.getByRole('columnheader', { name: new RegExp(header) })).toBeInTheDocument();
      }
      expect(screen.getByRole('button', { name: 'Edit' })).toBeDisabled();
      expect(screen.getByRole('button', { name: 'Delete' })).toBeDisabled();
      expect(screen.getByPlaceholderText('Filter by subnet group')).toBeInTheDocument();
    });

    it('should show the console empty state', async () => {
      mockApi({ [LIST_API]: { body: { subnetGroups: [] } } });

      renderApp('/rds/subnet-groups');

      expect(await screen.findByText('No db subnet groups')).toBeInTheDocument();
      expect(screen.getByText("You don't have any db subnet groups.")).toBeInTheDocument();
    });

    it('should delete the groups it can and report the one in use', async () => {
      // Arrange
      const user = userEvent.setup();
      const fetchMock = mockApi({
        [LIST_API]: {
          body: { subnetGroups: [createSubnetGroup('lc-busy'), createSubnetGroup('lc-free')] },
        },
        'DELETE /api/rds/subnet-groups/lc-busy': {
          status: 409,
          body: errorBody('InvalidDBSubnetGroupStateFault', 'lc-busy is still in use.'),
        },
        'DELETE /api/rds/subnet-groups/lc-free': { status: 204 },
      });
      renderApp('/rds/subnet-groups');
      await user.click(await screen.findByRole('checkbox', { name: 'Select lc-busy' }));
      await user.click(screen.getByRole('checkbox', { name: 'Select lc-free' }));

      // Act
      await user.click(screen.getByRole('button', { name: 'Delete' }));
      const dialog = screen.getByRole('dialog', { name: 'Delete 2 DB subnet groups?' });
      await user.click(within(dialog).getByRole('button', { name: 'Delete' }));

      // Assert
      expect(await screen.findByText('lc-busy is still in use.')).toBeInTheDocument();
      expect(screen.getByText('Successfully deleted DB subnet group lc-free.')).toBeInTheDocument();
      expect(getRequestBodies(fetchMock, 'DELETE', '/api/rds/subnet-groups/lc-free')).toHaveLength(
        1,
      );
    });
  });

  describe('create', () => {
    it('should refuse subnets in one Availability Zone', async () => {
      // Arrange
      const user = userEvent.setup();
      const fetchMock = mockApi(networkRoutes);
      renderApp('/rds/subnet-groups/create');
      await user.type(await screen.findByRole('textbox', { name: 'Name' }), 'lc-one');
      await user.type(screen.getByRole('textbox', { name: 'Description' }), 'One zone');
      await user.click(
        (await openSelect(user, /^VPC/)).getByText(/vpc-00000000000000001/, { selector: 'span' }),
      );
      await user.click(
        (await openSelect(user, /Availability Zones/)).getByRole('option', { name: /us-east-1a/ }),
      );
      await user.keyboard('{Escape}');
      await user.click(
        (await openSelect(user, /^Subnets/)).getByRole('option', { name: new RegExp(SUBNET_A) }),
      );
      await user.keyboard('{Escape}');

      // Act
      await user.click(screen.getByRole('button', { name: 'Create' }));

      // Assert
      expect(
        await screen.findByText('Select subnets in at least two Availability Zones.'),
      ).toBeInTheDocument();
      expect(getRequestBodies(fetchMock, 'POST', LIST_API)).toHaveLength(0);
    });

    it('should create a group with the chosen subnets and list it', async () => {
      // Arrange
      const user = userEvent.setup();
      const fetchMock = mockApi({
        ...networkRoutes,
        [`POST ${LIST_API}`]: { status: 201, body: { subnetGroup: createSubnetGroup('lc-two') } },
        [LIST_API]: { body: { subnetGroups: [createSubnetGroup('lc-two')] } },
      });
      renderApp('/rds/subnet-groups/create');
      await user.type(await screen.findByRole('textbox', { name: 'Name' }), 'lc-two');
      await user.type(screen.getByRole('textbox', { name: 'Description' }), ' Two zones ');
      await user.click(
        (await openSelect(user, /^VPC/)).getByText(/vpc-00000000000000001/, { selector: 'span' }),
      );
      const zones = await openSelect(user, /Availability Zones/);
      await user.click(zones.getByRole('option', { name: /us-east-1a/ }));
      await user.click(zones.getByRole('option', { name: /us-east-1b/ }));
      await user.keyboard('{Escape}');
      const subnets = await openSelect(user, /^Subnets/);
      await user.click(subnets.getByRole('option', { name: new RegExp(SUBNET_A) }));
      await user.click(subnets.getByRole('option', { name: new RegExp(SUBNET_B) }));
      await user.keyboard('{Escape}');

      // Act
      await user.click(screen.getByRole('button', { name: 'Create' }));

      // Assert
      expect(await screen.findByText(/Successfully created lc-two\./)).toBeInTheDocument();
      expect(getRequestBodies(fetchMock, 'POST', LIST_API)).toEqual([
        { name: 'lc-two', description: 'Two zones', subnetIds: [SUBNET_A, SUBNET_B] },
      ]);
    });
  });

  describe('details and edit', () => {
    it('should show the details with subnet names and CIDR blocks from EC2', async () => {
      mockApi({
        ...networkRoutes,
        [`${LIST_API}/my%20group`]: { body: { subnetGroup: createSubnetGroup('my group') } },
      });

      renderApp('/rds/subnet-groups/my%20group');

      expect(
        await screen.findByRole('heading', { level: 1, name: 'my group' }),
      ).toBeInTheDocument();
      const row = await screen.findByRole('row', { name: /public-a/ });
      expect(within(row).getByText('172.31.0.0/20')).toBeInTheDocument();
      expect(screen.getByText('IPv4')).toBeInTheDocument();
    });

    it('should send the edited description and the added subnet', async () => {
      // Arrange
      const user = userEvent.setup();
      const fetchMock = mockApi({
        ...networkRoutes,
        [`${LIST_API}/lc-edit`]: { body: { subnetGroup: createSubnetGroup('lc-edit') } },
        [`PATCH ${LIST_API}/lc-edit`]: { body: { subnetGroup: createSubnetGroup('lc-edit') } },
      });
      renderApp('/rds/subnet-groups/lc-edit/edit');
      const description = await screen.findByRole('textbox', { name: 'Description' });
      expect(screen.getByRole('textbox', { name: 'Name' })).toBeDisabled();
      await screen.findByRole('cell', { name: SUBNET_B });
      await user.clear(description);
      await user.type(description, 'Changed');
      await user.click(
        (await openSelect(user, /Availability Zones/)).getByRole('option', { name: /us-east-1c/ }),
      );
      await user.keyboard('{Escape}');
      await user.click(
        (await openSelect(user, /^Subnets/)).getByRole('option', { name: new RegExp(SUBNET_C) }),
      );
      await user.keyboard('{Escape}');

      // Act
      await user.click(screen.getByRole('button', { name: 'Save' }));

      // Assert
      await waitFor(() =>
        expect(getRequestBodies(fetchMock, 'PATCH', `${LIST_API}/lc-edit`)).toEqual([
          {
            description: 'Changed',
            subnetIds: [SUBNET_A, SUBNET_B, SUBNET_C],
            loaded: { description: 'lc-edit description', subnetIds: [SUBNET_A, SUBNET_B] },
          },
        ]),
      );
      expect(await screen.findByText('Successfully modified lc-edit.')).toBeInTheDocument();
    });

    it('should keep a subnet that is gone from the VPC, and save nothing without a change', async () => {
      // Arrange
      const user = userEvent.setup();
      const group = createSubnetGroup('lc-edit', [SUBNET_A, SUBNET_B, 'subnet-gone']);
      const fetchMock = mockApi({
        ...networkRoutes,
        [`${LIST_API}/lc-edit`]: { body: { subnetGroup: group } },
      });
      renderApp('/rds/subnet-groups/lc-edit/edit');
      expect(await screen.findByRole('cell', { name: 'subnet-gone' })).toBeInTheDocument();
      await screen.findByRole('cell', { name: SUBNET_B });

      // Act
      await user.click(screen.getByRole('button', { name: 'Save' }));

      // Assert
      expect(await screen.findByRole('heading', { level: 1, name: 'lc-edit' })).toBeInTheDocument();
      expect(getRequestBodies(fetchMock, 'PATCH', `${LIST_API}/lc-edit`)).toEqual([]);
    });

    it('should say when the group does not exist', async () => {
      mockApi({
        [`${LIST_API}/lc-gone`]: {
          status: 404,
          body: errorBody('DBSubnetGroupNotFoundFault', 'Not found.'),
        },
      });

      renderApp('/rds/subnet-groups/lc-gone');

      expect(await screen.findByText('Subnet group not found')).toBeInTheDocument();
    });
  });
});
