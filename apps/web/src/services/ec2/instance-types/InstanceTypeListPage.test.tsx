import { screen, within } from '@testing-library/react';
import userEvent, { type UserEvent } from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { getRequestBodies, mockApi, renderApp } from '../../../test/test-utils';
import { ec2Paths } from '../ec2-paths';
// Loaded up front: the finder test opens this large page, and would wait for it under load
import '../launch/LaunchInstancePage';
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
    expect((await screen.findAllByText(/^1 match/)).length).toBeGreaterThan(0);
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

  describe('Instance type finder', () => {
    const SEARCH = `POST ${instancesApiUrls.instanceTypes}/search`;
    const TYPES = [
      createInstanceType('c5.large', { vcpus: 2, memoryGiB: 4, networkPerformance: '25 Gigabit' }),
      createInstanceType('m5.large', { vcpus: 2, memoryGiB: 8, networkPerformance: '100 Gigabit' }),
      createInstanceType('t3.micro', { vcpus: 2, memoryGiB: 1 }),
      createInstanceType('r6i.large', { currentGeneration: false }),
    ];

    async function openFinder(user: UserEvent, found: string[]) {
      const fetchMock = mockApi({
        [instancesApiUrls.instanceTypes]: { body: instanceTypesBody(TYPES) },
        [SEARCH]: { body: { instanceTypes: found } },
      });
      renderApp(ec2Paths.instanceTypes);
      await screen.findByText('c5.large');
      await user.click(screen.getByRole('button', { name: 'Instance type finder' }));
      const name = 'Get advice on instance type selection';
      const dialog = () => within(screen.getByRole('dialog', { name }));
      const addParameter = async (label: string) => {
        await user.click(dialog().getByRole('button', { name: /^Add parameters/ }));
        await user.click(await screen.findByRole('option', { name: label }));
        await user.click(dialog().getByRole('button', { name: 'Add' }));
      };
      return { fetchMock, dialog, addParameter };
    }

    it('should search with the added parameters and launch the chosen type', async () => {
      // Arrange
      const user = userEvent.setup();
      const { fetchMock, dialog, addParameter } = await openFinder(user, ['m5.large', 'c5.large']);
      await addParameter('Number of vCPUs');
      await addParameter('Memory (GiB)');
      await addParameter('Instance storage (GB)');
      await user.click(dialog().getByRole('button', { name: 'Remove Instance storage (GB)' }));
      await user.click(dialog().getByRole('button', { name: /^CPU manufacturer/ }));
      await user.click(await screen.findByRole('option', { name: 'Intel' }));
      const minimum = dialog().getByRole('spinbutton', { name: 'Number of vCPUs minimum' });
      const maximum = dialog().getByRole('spinbutton', { name: 'Number of vCPUs maximum' });
      const search = () =>
        user.click(dialog().getByRole('button', { name: 'Get instance type advice' }));

      // Act: a range that cannot match is refused first
      await user.type(minimum, '4');
      await user.type(maximum, '2');
      await search();
      expect(dialog().getByText('The minimum is above the maximum.')).toBeInTheDocument();
      await user.clear(minimum);
      await search();

      // Assert: the smallest type comes first
      await dialog().findByRole('table', { name: 'Matching instance types' });
      const names = dialog()
        .getAllByRole('rowheader')
        .map((cell) => cell.textContent);
      expect(names).toEqual(['c5.large', 'm5.large']);
      expect(
        getRequestBodies(fetchMock, 'POST', `${instancesApiUrls.instanceTypes}/search`),
      ).toEqual([{ cpuManufacturer: 'intel', vcpus: { max: 2 } }]);
      const launch = dialog().getByRole('button', { name: 'Launch instance' });
      expect(launch).toBeDisabled();
      await user.click(dialog().getByRole('radio', { name: 'Select m5.large' }));
      await user.click(launch);
      expect(
        await screen.findByRole('heading', { level: 1, name: /Launch an instance/ }),
      ).toBeInTheDocument();
    });

    it('should leave out the previous generation, which the search answers too', async () => {
      // Arrange
      const user = userEvent.setup();
      const { dialog } = await openFinder(user, ['c5.large', 'r6i.large']);

      // Act
      await user.click(dialog().getByRole('button', { name: 'Get instance type advice' }));

      // Assert
      await dialog().findByRole('table', { name: 'Matching instance types' });
      expect(dialog().getByText('(1)')).toBeInTheDocument();
      expect(dialog().queryByText('r6i.large')).not.toBeInTheDocument();
    });

    it('should keep the keyboard in the dialog when a parameter comes or goes', async () => {
      // Arrange
      const user = userEvent.setup();
      const { dialog, addParameter } = await openFinder(user, []);

      // Act and assert
      await addParameter('Memory (GiB)');
      expect(dialog().getByRole('spinbutton', { name: 'Memory (GiB) minimum' })).toHaveFocus();
      await user.click(dialog().getByRole('button', { name: 'Remove Memory (GiB)' }));
      expect(dialog().getByRole('button', { name: /^Add parameters/ })).toHaveFocus();
    });

    it('should say what to change when no type matches, and keep the fields', async () => {
      // Arrange
      const user = userEvent.setup();
      const { dialog, addParameter } = await openFinder(user, []);
      await addParameter('Memory (GiB)');
      await user.type(dialog().getByRole('spinbutton', { name: 'Memory (GiB) minimum' }), '9000');

      // Act
      await user.click(dialog().getByRole('button', { name: 'Get instance type advice' }));

      // Assert
      expect(await dialog().findByText('No matching instance types')).toBeInTheDocument();
      expect(dialog().getByText(/^Choose "Try again", then set wider limits/)).toBeInTheDocument();
      await user.click(dialog().getByRole('button', { name: 'Try again' }));
      expect(dialog().getByRole('spinbutton', { name: 'Memory (GiB) minimum' })).toHaveValue(9000);
    });
  });
});
