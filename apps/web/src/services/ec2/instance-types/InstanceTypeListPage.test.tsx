import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { mockApi, renderApp } from '../../../test/test-utils';
import { ec2Paths } from '../ec2-paths';
import {
  createInstanceType,
  instancesApiUrls,
  instanceTypesBody,
} from '../instances/instances-test-data';

function rowOf(instanceType: string): HTMLElement {
  const row = screen.getByText(instanceType).closest('tr');
  if (!row) throw new Error(`No row for ${instanceType}`);
  return row;
}

describe('InstanceTypeListPage', () => {
  it('should list the types with the captured columns and "-" for no storage', async () => {
    // Arrange
    mockApi({
      [instancesApiUrls.instanceTypes]: {
        body: instanceTypesBody([
          createInstanceType('c5a.xlarge', {
            vcpus: 4,
            memoryGiB: 8,
            networkPerformance: 'Up to 10 Gigabit',
            onDemandPricing: {
              linux: '0.174 USD per Hour',
              windows: '0.358 USD per Hour',
              suse: null,
              rhel: null,
              ubuntuPro: null,
            },
          }),
          createInstanceType('a1.large', {
            source: 'emulator',
            storageGb: 0,
            onDemandPricing: {
              linux: null,
              windows: null,
              suse: null,
              rhel: null,
              ubuntuPro: null,
            },
          }),
        ]),
      },
    });

    // Act
    renderApp(ec2Paths.instanceTypes);

    // Assert
    expect(await screen.findByText('c5a.xlarge')).toBeInTheDocument();
    const row = within(rowOf('c5a.xlarge'));
    expect(row.getByText('0.358 USD per Hour')).toBeInTheDocument();
    expect(row.getByText('0.174 USD per Hour')).toBeInTheDocument();
    expect(row.getByText('Up to 10 Gigabit')).toBeInTheDocument();
    expect(row.getByText('false')).toBeInTheDocument();
    // Storage, storage type and both prices
    expect(within(rowOf('a1.large')).getAllByText('-')).toHaveLength(4);
    expect(screen.getByRole('heading', { level: 1, name: /Instance types/ })).toHaveTextContent(
      '(2)',
    );
    expect(screen.getByRole('columnheader', { name: /On-Demand Windows pricing/ })).toBeVisible();
    expect(screen.queryByRole('columnheader', { name: /Hypervisor/ })).not.toBeInTheDocument();
  });

  it('should show the selected type in the split panel', async () => {
    // Arrange
    const user = userEvent.setup();
    mockApi({
      [instancesApiUrls.instanceTypes]: {
        body: instanceTypesBody([createInstanceType('t3.micro', { freeTierEligible: true })]),
      },
    });
    renderApp(ec2Paths.instanceTypes);

    // Act
    await user.click(await screen.findByRole('button', { name: 't3.micro' }));

    // Assert
    expect(await screen.findByText('Compute')).toBeInTheDocument();
    expect(screen.getByText('Pricing')).toBeInTheDocument();
    expect(screen.getByText('us-east-1a, us-east-1b')).toBeInTheDocument();
  });
});
