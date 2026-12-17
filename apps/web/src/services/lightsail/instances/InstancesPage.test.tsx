import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { getRequestBodies, mockApi, renderApp } from '../../../test/test-utils';
import { catalogRoutes, testInstance } from '../lightsail-test-data';
import { instanceApi } from './instances-test-data';

const INSTANCES_API = '/api/lightsail/instances';

const web = testInstance({ tags: [{ key: 'team', value: 'web' }] });
const worker = testInstance({
  name: 'lc-ls-worker',
  state: 'stopped',
  blueprintName: 'Amazon Linux 2023',
  location: { regionName: 'us-east-1', availabilityZone: 'us-east-1b' },
  publicIpAddress: null,
  ipv6Addresses: [],
  tags: [],
});

describe('InstancesPage', () => {
  it('should show the captured empty state without instances', async () => {
    // Arrange
    mockApi({ ...catalogRoutes, [INSTANCES_API]: { body: { instances: [] } } });

    // Act
    renderApp('/lightsail/instances');

    // Assert
    expect(await screen.findByText('You have no instances')).toBeInTheDocument();
    expect(screen.getByText('Create an instance to get started with Lightsail')).toBeVisible();
    expect(screen.getByRole('button', { name: 'Create instance' })).toBeEnabled();
    expect(
      screen.getByRole('searchbox', { name: 'Filter by name, location, tag, or type' }),
    ).toBeInTheDocument();
  });

  it('should show a card per instance with its plan, location, state and addresses', async () => {
    // Arrange
    mockApi({ ...catalogRoutes, [INSTANCES_API]: { body: { instances: [web, worker] } } });

    // Act
    renderApp('/lightsail/instances');

    // Assert
    const link = await screen.findByRole('link', { name: web.name });
    expect(link).toHaveAttribute('href', `/lightsail/instances/${web.name}`);
    const card = link.closest('li');
    if (!card) throw new Error('No card');
    expect(within(card).getByText('Ubuntu 24 04')).toBeVisible();
    expect(within(card).getByText('1 GB RAM, 2 vCPUs, 40 GB SSD')).toBeVisible();
    expect(within(card).getByText('Virginia, Zone A (us-east-1a)')).toBeVisible();
    expect(within(card).getByText('Running')).toBeVisible();
    expect(within(card).getByText('Public IPv4: 198.18.0.3')).toBeVisible();
    expect(within(card).getByText('IPv6: 2001:DB8:0:0:0:0:0:3')).toBeVisible();
    expect(screen.getByText('Stopped')).toBeVisible();
  });

  it('should filter the cards by tag and by zone', async () => {
    // Arrange
    const user = userEvent.setup();
    mockApi({ ...catalogRoutes, [INSTANCES_API]: { body: { instances: [web, worker] } } });
    renderApp('/lightsail/instances');
    await screen.findByRole('link', { name: web.name });
    const filter = screen.getByRole('searchbox', {
      name: 'Filter by name, location, tag, or type',
    });

    // Act
    await user.type(filter, 'team: web');

    // Assert
    expect(screen.getByRole('link', { name: web.name })).toBeVisible();
    expect(screen.queryByRole('link', { name: worker.name })).not.toBeInTheDocument();

    // Act
    await user.clear(filter);
    await user.type(filter, 'Zone B');

    // Assert
    expect(screen.getByRole('link', { name: worker.name })).toBeVisible();
    expect(screen.queryByRole('link', { name: web.name })).not.toBeInTheDocument();
  });

  it('should start a stopped instance from its card menu', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi({
      ...catalogRoutes,
      [INSTANCES_API]: { body: { instances: [web, worker] } },
      [`POST ${instanceApi(worker.name, '/start')}`]: { status: 204 },
    });
    renderApp('/lightsail/instances');

    // Act
    await user.click(await screen.findByRole('button', { name: `Actions for ${worker.name}` }));
    await user.click(await screen.findByRole('menuitem', { name: 'Start' }));

    // Assert
    expect(await screen.findByText(`Starting ${worker.name}.`)).toBeVisible();
    expect(getRequestBodies(fetchMock, 'POST', instanceApi(worker.name, '/start'))).toHaveLength(1);
  });

  it('should delete an instance from its card menu after confirming', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi({
      ...catalogRoutes,
      [INSTANCES_API]: { body: { instances: [web] } },
      [`DELETE ${instanceApi(web.name, '?forceDeleteAddOns=true')}`]: { status: 204 },
    });
    renderApp('/lightsail/instances');
    await user.click(await screen.findByRole('button', { name: `Actions for ${web.name}` }));
    await user.click(await screen.findByRole('menuitem', { name: 'Delete' }));
    const dialog = await screen.findByRole('dialog', { name: `Delete ${web.name}?` });

    // Act
    await user.click(within(dialog).getByRole('button', { name: 'Delete' }));

    // Assert
    expect(await screen.findByText(`Deleted the instance ${web.name}.`)).toBeVisible();
    const deleteUrl = instanceApi(web.name, '?forceDeleteAddOns=true');
    expect(getRequestBodies(fetchMock, 'DELETE', deleteUrl)).toHaveLength(1);
  });
});
