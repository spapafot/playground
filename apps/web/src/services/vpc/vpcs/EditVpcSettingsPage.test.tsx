import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { getRequestBodies, mockApi, renderApp } from '../../../test/test-utils';
import { createDhcpOptionSet } from '../dhcp-option-sets/dhcp-option-set-test-data';
import { vpcPaths } from '../vpc-paths';
import { createResourceMap, createVpcDetail, VPC_ID, vpcApi } from './vpc-test-data';

function mockSettings(settings: Parameters<typeof createVpcDetail>[0]) {
  return mockApi({
    [vpcApi(VPC_ID)]: { body: { vpc: createVpcDetail(settings) } },
    [vpcApi(VPC_ID, '/resource-map')]: { body: { resourceMap: createResourceMap() } },
    '/api/vpc/dhcp-option-sets': {
      body: { dhcpOptionSets: [createDhcpOptionSet({ dhcpOptionsId: 'dopt-0abc' })] },
    },
    [`PATCH ${vpcApi(VPC_ID, '/settings')}`]: { status: 204 },
  });
}

describe('EditVpcSettingsPage', () => {
  it('should send only the settings that changed and return to the VPC', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockSettings({ dnsResolution: true, dnsHostnames: false });
    renderApp(vpcPaths.editVpcSettings(VPC_ID));
    await screen.findByRole('heading', { level: 1, name: 'Edit VPC settings' });

    // Act
    await user.click(screen.getByRole('checkbox', { name: 'Enable DNS hostnames' }));
    await user.click(
      screen.getByRole('checkbox', { name: 'Enable Network Address Usage metrics' }),
    );
    await user.click(screen.getByRole('button', { name: 'Save' }));

    // Assert
    expect(
      await screen.findByText(`You have successfully modified the settings for ${VPC_ID}.`),
    ).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'PATCH', vpcApi(VPC_ID, '/settings'))).toEqual([
      { dnsHostnames: true, networkAddressUsageMetrics: true },
    ]);
    expect(await screen.findByRole('heading', { level: 1, name: VPC_ID })).toBeInTheDocument();
  });

  it('should take the DHCP option set off the VPC', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockSettings({ dhcpOptionsId: 'dopt-0abc' });
    renderApp(vpcPaths.editVpcSettings(VPC_ID));

    // Act
    await user.click(await screen.findByRole('button', { name: /^DHCP option set.*dopt-0abc/ }));
    await user.click(await screen.findByRole('option', { name: 'No DHCP option set' }));
    await user.click(screen.getByRole('button', { name: 'Save' }));

    // Assert
    expect(await screen.findByRole('heading', { level: 1, name: VPC_ID })).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'PATCH', vpcApi(VPC_ID, '/settings'))).toEqual([
      { dhcpOptionsId: 'default' },
    ]);
  });

  it('should turn DNS hostnames off and disable it while DNS resolution is off', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockSettings({ dnsResolution: true, dnsHostnames: true });
    renderApp(vpcPaths.editVpcSettings(VPC_ID));
    const hostnames = await screen.findByRole('checkbox', { name: 'Enable DNS hostnames' });

    // Act
    await user.click(screen.getByRole('checkbox', { name: 'Enable DNS resolution' }));
    await user.click(screen.getByRole('button', { name: 'Save' }));

    // Assert
    expect(hostnames).not.toBeChecked();
    expect(hostnames).toBeDisabled();
    expect(getRequestBodies(fetchMock, 'PATCH', vpcApi(VPC_ID, '/settings'))).toEqual([
      { dnsResolution: false, dnsHostnames: false },
    ]);
  });

  it('should show the VPC ID and the current settings', async () => {
    // Arrange
    mockSettings({ dnsResolution: true, dnsHostnames: false, networkAddressUsageMetrics: true });

    // Act
    renderApp(vpcPaths.editVpcSettings(VPC_ID));

    // Assert
    expect(await screen.findByRole('checkbox', { name: 'Enable DNS resolution' })).toBeChecked();
    expect(screen.getByRole('checkbox', { name: 'Enable DNS hostnames' })).not.toBeChecked();
    expect(
      screen.getByRole('checkbox', { name: 'Enable Network Address Usage metrics' }),
    ).toBeChecked();
    expect(screen.getByText('VPC ID').closest('dt')?.nextElementSibling).toHaveTextContent(VPC_ID);
  });
});
