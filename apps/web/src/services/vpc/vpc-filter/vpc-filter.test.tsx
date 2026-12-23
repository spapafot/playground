import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { mockApi, renderApp } from '../../../test/test-utils';
import { createVpcSummary, VPCS_API } from '../vpcs/vpc-test-data';
import { VPC_FILTER_KEY } from './vpc-filter-store';

const APP_VPC = createVpcSummary({ vpcId: 'vpc-0a', name: 'app' });
const DATA_VPC = createVpcSummary({ vpcId: 'vpc-0d', name: 'data' });
const VPC_OPTIONS = [APP_VPC, DATA_VPC].map(({ vpcId, name, cidrBlock, isDefault, state }) => ({
  vpcId,
  name,
  cidrBlock,
  isDefault,
  state,
}));

function mockVpcs() {
  mockApi({
    '/api/ec2/network/vpcs': { body: { vpcs: VPC_OPTIONS } },
    [VPCS_API]: { body: { vpcs: [APP_VPC, DATA_VPC] } },
  });
}

afterEach(() => {
  vi.restoreAllMocks();
  window.localStorage.clear();
});

describe('Filter by VPC', () => {
  it('should show the chosen VPC only, and all of them again from the notice', async () => {
    // Arrange
    const user = userEvent.setup();
    mockVpcs();
    renderApp('/vpc/vpcs');
    await screen.findByRole('link', { name: 'vpc-0a' });

    // Act
    await user.click(await screen.findByRole('button', { name: /^Filter by VPC/ }));
    await user.click(await screen.findByRole('option', { name: /vpc-0d/ }));
    await waitFor(() =>
      expect(screen.queryByRole('link', { name: 'vpc-0a' })).not.toBeInTheDocument(),
    );
    const stored = window.localStorage.getItem(VPC_FILTER_KEY);
    const heading = screen.getByRole('heading', { level: 2, name: /Your VPCs/ }).textContent;
    await user.click(screen.getByRole('button', { name: 'Show all VPCs' }));

    // Assert
    expect(stored).toBe('vpc-0d');
    expect(heading).toContain('(1)');
    expect(await screen.findByRole('link', { name: 'vpc-0a' })).toBeInTheDocument();
    expect(window.localStorage.getItem(VPC_FILTER_KEY)).toBeNull();
  });

  it('should ignore a stored VPC that no longer exists', async () => {
    // Arrange
    window.localStorage.setItem(VPC_FILTER_KEY, 'vpc-0123');
    mockVpcs();

    // Act
    renderApp('/vpc/vpcs');

    // Assert
    expect(await screen.findByRole('link', { name: 'vpc-0a' })).toBeInTheDocument();
    expect(screen.queryByText(/Filtered by the VPC/)).not.toBeInTheDocument();
    expect(
      within(await screen.findByRole('button', { name: /^Filter by VPC/ })).getByText(
        'Choose a VPC',
      ),
    ).toBeInTheDocument();
  });

  it('should filter without storage until the page reloads', async () => {
    // Arrange
    const user = userEvent.setup();
    const refuse = () => {
      throw new Error('storage is disabled');
    };
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(refuse);
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(refuse);
    vi.spyOn(Storage.prototype, 'removeItem').mockImplementation(refuse);
    mockVpcs();
    renderApp('/vpc/vpcs');

    // Act
    await user.click(await screen.findByRole('button', { name: /^Filter by VPC/ }));
    await user.click(await screen.findByRole('option', { name: /vpc-0d/ }));

    // Assert
    expect(await screen.findByText(/Filtered by the VPC vpc-0d/)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Show all VPCs' }));
  });
});
