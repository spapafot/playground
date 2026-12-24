import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent, { type UserEvent } from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { errorBody, getRequestBodies, mockApi, renderApp } from '../../../test/test-utils';
import { createInstanceType, instanceTypesBody } from '../instances/instances-test-data';
import { changeSeenByListFirst } from '../row-loss-test-utils';
import type { DedicatedHost } from './dedicated-host-types';
import { dedicatedHostPaths } from './dedicated-hosts-paths';
import { createHost, HOST_ID } from './dedicated-hosts-test-data';
// Loaded before the test that opens it, because it can take longer than a query waits under load
import '../launch/LaunchInstancePage';

const API = '/api/ec2/dedicated-hosts';
const DETAIL_API = `${API}/${HOST_ID}`;
const OTHER_ID = 'h-0000000000000000b';

const zonesBody = {
  availabilityZones: [
    { zoneName: 'us-east-1a', zoneId: 'use1-az1', state: 'available' },
    { zoneName: 'us-east-1b', zoneId: 'use1-az2', state: 'available' },
    { zoneName: 'us-east-1c', zoneId: 'use1-az3', state: 'available' },
  ],
};
const m6a = createInstanceType('m6a.large');
const m4 = createInstanceType('m4.large');
const typesBody = instanceTypesBody([
  createInstanceType('m5.large', { availabilityZones: ['us-east-1a'] }),
  createInstanceType('m5.xlarge', { availabilityZones: ['us-east-1b'] }),
  { ...m6a, launchSupport: { ...m6a.launchSupport, amdSevSnp: true } },
  { ...m4, details: { ...m4.details, hypervisor: 'xen' } },
]);

function mockHosts(hosts: DedicatedHost[], overrides: Parameters<typeof mockApi>[0] = {}) {
  return mockApi({
    [API]: { body: { dedicatedHosts: hosts } },
    [DETAIL_API]: { body: { dedicatedHost: hosts[0] } },
    '/api/ec2/instance-types': { body: typesBody },
    '/api/ec2/network/availability-zones': { body: zonesBody },
    ...overrides,
  });
}

async function openAction(user: UserEvent, name: string): Promise<void> {
  await user.click(await screen.findByRole('radio', { name: `Select ${HOST_ID}` }));
  await user.click(screen.getByRole('button', { name: 'Actions' }));
  await user.click(await screen.findByRole('menuitem', { name }));
}

async function choose(user: UserEvent, label: string, option: RegExp): Promise<void> {
  await user.click(screen.getByLabelText(new RegExp(`^${label}`), { selector: 'button' }));
  await user.click(await screen.findByRole('option', { name: option }));
}

/** The "Enable" checkbox of a field, which is named after the field. */
function enableBox(field: string): HTMLElement {
  const group = screen.getByText(field).closest('[class*="root"]');
  return within(group as HTMLElement).getByRole('checkbox', { name: /Enable/ });
}

describe('Dedicated Hosts', () => {
  describe('list', () => {
    it('should show the state, the use and the type of each host', async () => {
      // Arrange
      mockHosts([
        createHost({ availableVcpus: 48 }),
        createHost({
          hostId: OTHER_ID,
          name: null,
          state: 'released',
          instanceType: null,
          autoPlacement: true,
        }),
      ]);

      // Act
      renderApp(dedicatedHostPaths.list);

      // Assert
      const link = await screen.findByRole('link', { name: HOST_ID });
      const row = within(link.closest('tr') as HTMLElement);
      expect(row.getByText('Available')).toBeInTheDocument();
      expect(row.getByText('48 of 96 (50%)')).toBeInTheDocument();
      expect(row.getByText('m5.large')).toBeInTheDocument();
      const released = within(
        screen.getByRole('link', { name: OTHER_ID }).closest('tr') as HTMLElement,
      );
      expect(released.getByText('Released')).toBeInTheDocument();
    });

    it('should keep the release away from a host with instances', async () => {
      // Arrange
      const user = userEvent.setup();
      mockHosts([createHost({ instances: [{ instanceId: 'i-0a', instanceType: 'm5.large' }] })]);
      renderApp(dedicatedHostPaths.list);

      // Act
      await user.click(await screen.findByRole('radio', { name: `Select ${HOST_ID}` }));
      await user.click(screen.getByRole('button', { name: 'Actions' }));

      // Assert
      expect(await screen.findByRole('menuitem', { name: /Release host/ })).toHaveAttribute(
        'aria-disabled',
        'true',
      );
      expect(screen.getByRole('menuitem', { name: 'Modify host' })).not.toHaveAttribute(
        'aria-disabled',
        'true',
      );
    });

    it('should open the launch form with the host', async () => {
      // Arrange
      const user = userEvent.setup();
      mockHosts([createHost()]);
      renderApp(dedicatedHostPaths.list);

      // Act
      await openAction(user, 'Launch instance(s) onto host');

      // Assert
      expect(await screen.findByRole('heading', { name: /Launch an instance/ })).toBeVisible();
      expect(await screen.findByRole('button', { name: /^Tenancy host ID/ })).toHaveTextContent(
        HOST_ID,
      );
    });

    it('should release a host and keep the message when the list changes first', async () => {
      // Arrange
      const user = userEvent.setup();
      const hosts = [createHost()];
      mockApi({
        [API]: () => ({ body: { dedicatedHosts: hosts } }),
        [`DELETE ${DETAIL_API}`]: changeSeenByListFirst(() => {
          hosts.pop();
        }),
      });
      renderApp(dedicatedHostPaths.list);

      // Act
      await openAction(user, 'Release host');
      await user.click(await screen.findByRole('button', { name: 'Release' }));

      // Assert
      expect(
        await screen.findByText(`Successfully released Dedicated Host ${HOST_ID}`),
      ).toBeInTheDocument();
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });
  });

  describe('modify', () => {
    it('should send only the settings that changed', async () => {
      // Arrange
      const user = userEvent.setup();
      const fetchMock = mockHosts([createHost()], { [`PATCH ${DETAIL_API}`]: { status: 204 } });
      renderApp(dedicatedHostPaths.list);
      await openAction(user, 'Modify host');
      const dialog = within(await screen.findByRole('dialog'));
      const save = dialog.getByRole('button', { name: 'Save' });
      const [autoPlacement, , , multipleTypes] = dialog.getAllByRole('checkbox');

      // Act
      expect(save).toBeDisabled();
      await user.click(autoPlacement as HTMLElement);
      await waitFor(() => expect(multipleTypes).toBeEnabled());
      await user.click(multipleTypes as HTMLElement);
      await user.click(save);

      // Assert
      expect(
        await screen.findByText(`Successfully modified Dedicated Host ${HOST_ID}`),
      ).toBeInTheDocument();
      expect(getRequestBodies(fetchMock, 'PATCH', DETAIL_API)).toEqual([
        { autoPlacement: true, instanceFamily: 'm5' },
      ]);
    });

    it('should keep the dialog open with the message of a failed change', async () => {
      // Arrange
      const user = userEvent.setup();
      mockHosts([createHost()], {
        [`PATCH ${DETAIL_API}`]: {
          status: 400,
          body: errorBody('InvalidParameterValue', 'Not this one'),
        },
      });
      renderApp(dedicatedHostPaths.list);
      await openAction(user, 'Modify host');
      const dialog = within(await screen.findByRole('dialog'));

      // Act
      await user.click(dialog.getAllByRole('checkbox')[0] as HTMLElement);
      await user.click(dialog.getByRole('button', { name: 'Save' }));

      // Assert
      expect(await dialog.findByText('Not this one')).toBeInTheDocument();
    });
  });

  describe('allocate', () => {
    it('should ask for the family, the type and the zone', async () => {
      // Arrange
      const user = userEvent.setup();
      const fetchMock = mockHosts([]);
      renderApp(dedicatedHostPaths.allocate);

      // Act
      await user.click(await screen.findByRole('button', { name: 'Allocate' }));

      // Assert
      expect(screen.getByText('Select an instance family.')).toBeInTheDocument();
      expect(screen.getByText('Select an instance type.')).toBeInTheDocument();
      expect(screen.getByText('Select an Availability Zone.')).toBeInTheDocument();
      expect(getRequestBodies(fetchMock, 'POST', API)).toHaveLength(0);
    });

    it('should allocate hosts for one type in a zone that offers it', async () => {
      // Arrange
      const user = userEvent.setup();
      const fetchMock = mockHosts([], {
        [`POST ${API}`]: { status: 201, body: { hostIds: [HOST_ID, OTHER_ID] } },
      });
      renderApp(dedicatedHostPaths.allocate);
      await screen.findByRole('button', { name: 'Allocate' });
      fireEvent.change(screen.getByLabelText('Name tag'), { target: { value: 'licences' } });

      // Act
      await choose(user, 'Instance family', /^m5$/);
      await choose(user, 'Instance type', /m5\.xlarge/);
      await user.click(screen.getByLabelText(/^Availability Zone/, { selector: 'button' }));
      const zone = await screen.findByRole('option', { name: /us-east-1b/ });
      expect(screen.queryByRole('option', { name: /us-east-1a/ })).not.toBeInTheDocument();
      await user.click(zone);
      fireEvent.change(screen.getByRole('spinbutton'), { target: { value: '2' } });
      await user.click(screen.getByRole('button', { name: 'Allocate' }));

      // Assert
      expect(
        await screen.findByText('Successfully allocated 2 Dedicated Hosts'),
      ).toBeInTheDocument();
      expect(getRequestBodies(fetchMock, 'POST', API)).toEqual([
        {
          instanceType: 'm5.xlarge',
          availabilityZone: 'us-east-1b',
          quantity: 2,
          autoPlacement: false,
          hostRecovery: false,
          hostMaintenance: true,
          amdSevSnp: false,
          tags: [{ key: 'Name', value: 'licences' }],
        },
      ]);
    });

    it('should allocate a host for every type of a family', async () => {
      // Arrange
      const user = userEvent.setup();
      const fetchMock = mockHosts([], {
        [`POST ${API}`]: { status: 201, body: { hostIds: [HOST_ID] } },
      });
      renderApp(dedicatedHostPaths.allocate);
      await screen.findByRole('button', { name: 'Allocate' });

      // Act
      await choose(user, 'Instance family', /^m5$/);
      await user.click(enableBox('Support multiple instance types'));
      expect(screen.queryByText('Select an instance type')).not.toBeInTheDocument();
      await choose(user, 'Availability Zone', /us-east-1a/);
      await user.click(screen.getByRole('button', { name: 'Allocate' }));

      // Assert
      expect(
        await screen.findByText(`Successfully allocated Dedicated Host ${HOST_ID}`),
      ).toBeInTheDocument();
      expect(getRequestBodies(fetchMock, 'POST', API)).toMatchObject([
        { instanceFamily: 'm5', availabilityZone: 'us-east-1a' },
      ]);
    });

    it('should offer several types and AMD SEV-SNP only where they are supported', async () => {
      // Arrange
      const user = userEvent.setup();
      mockHosts([]);
      renderApp(dedicatedHostPaths.allocate);
      await screen.findByRole('button', { name: 'Allocate' });

      // Act
      await choose(user, 'Instance family', /^m4$/);

      // Assert
      expect(screen.getByText('Not supported for the selected instance family.')).toBeVisible();
      expect(enableBox('Support multiple instance types')).toBeDisabled();
      await choose(user, 'Instance type', /m4\.large/);
      expect(enableBox('AMD SEV-SNP')).toBeDisabled();
      await choose(user, 'Instance family', /^m6a$/);
      await choose(user, 'Instance type', /m6a\.large/);
      expect(enableBox('AMD SEV-SNP')).toBeEnabled();
    });
  });

  describe('detail', () => {
    it('should show the capacity and the instances of the host', async () => {
      // Arrange
      mockHosts([
        createHost({
          instanceType: null,
          availableVcpus: 94,
          capacity: [{ instanceType: 'm5.large', available: 47, total: 48 }],
          instances: [{ instanceId: 'i-0a', instanceType: 'm5.large' }],
        }),
      ]);

      // Act
      renderApp(dedicatedHostPaths.detail(HOST_ID));

      // Assert
      expect(await screen.findByText('2 of 96 (2%)')).toBeInTheDocument();
      expect(screen.getByText('Every type of the instance family')).toBeInTheDocument();
      expect(screen.getByRole('link', { name: 'i-0a' })).toHaveAttribute(
        'href',
        '/ec2/instances/i-0a',
      );
      expect(screen.getByRole('cell', { name: '47' })).toBeInTheDocument();
    });

    it('should say that a missing host does not exist', async () => {
      // Arrange
      mockApi({
        [DETAIL_API]: { status: 404, body: errorBody('InvalidHostID.NotFound', 'missing') },
      });

      // Act
      renderApp(dedicatedHostPaths.detail(HOST_ID));

      // Assert
      expect(await screen.findByText('Dedicated Host not found')).toBeInTheDocument();
    });
  });
});
