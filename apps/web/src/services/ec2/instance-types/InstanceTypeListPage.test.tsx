import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';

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

afterEach(() => {
  vi.restoreAllMocks();
  Reflect.deleteProperty(URL, 'createObjectURL');
  Reflect.deleteProperty(URL, 'revokeObjectURL');
});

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

  it('should download the types that match the filter as CSV', async () => {
    // Arrange
    const user = userEvent.setup();
    const createObjectUrl = vi.fn<(blob: Blob) => string>(() => 'blob:types');
    URL.createObjectURL = createObjectUrl as typeof URL.createObjectURL;
    URL.revokeObjectURL = () => undefined;
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
    mockApi({
      [instancesApiUrls.instanceTypes]: {
        body: instanceTypesBody([
          createInstanceType('t3.micro', { vcpus: 2 }),
          createInstanceType('c5a.xlarge', { vcpus: 4 }),
        ]),
      },
    });
    renderApp(ec2Paths.instanceTypes);
    await screen.findByRole('button', { name: 't3.micro' });

    // Act
    await user.type(
      screen.getByRole('combobox', { name: 'Filter instance types by attribute' }),
      'c5a.x',
    );
    await user.click(await screen.findByRole('option', { name: /c5a\.xlarge/ }));
    expect((await screen.findAllByText('1 matches')).length).toBeGreaterThan(0);
    await user.click(screen.getByRole('button', { name: 'Actions' }));
    await user.click(await screen.findByRole('menuitem', { name: 'Download list CSV' }));

    // Assert
    expect(click).toHaveBeenCalledTimes(1);
    const text = await createObjectUrl.mock.calls[0]?.[0].text();
    const lines = text?.split('\r\n') ?? [];
    expect(lines).toHaveLength(2);
    expect(lines[0]).toMatch(/^Instance type,Free tier eligible,vCPUs,/);
    expect(lines[1]).toMatch(/^c5a\.xlarge,false,4,/);
    // A list inside one cell is quoted
    expect(lines[1]).toContain('"us-east-1a, us-east-1b"');
  });

  it('should open the launch page with the one selected type', async () => {
    // Arrange
    const user = userEvent.setup();
    mockApi({
      [instancesApiUrls.instanceTypes]: {
        body: instanceTypesBody([createInstanceType('t3.micro'), createInstanceType('t3.small')]),
      },
    });
    renderApp(ec2Paths.instanceTypes);
    await user.click(await screen.findByRole('checkbox', { name: 'Select t3.small' }));

    // Act
    await user.click(screen.getByRole('button', { name: 'Actions' }));

    // Assert
    expect(await screen.findByRole('menuitem', { name: 'Launch instance' })).toHaveAttribute(
      'href',
      ec2Paths.launchInstance({ instanceType: 't3.small' }),
    );
  });
});
