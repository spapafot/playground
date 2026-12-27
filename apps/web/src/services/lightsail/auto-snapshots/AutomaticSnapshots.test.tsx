import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { errorBody, getRequestBodies, mockApi, renderApp } from '../../../test/test-utils';
import { instanceApi, testInstanceDetail } from '../instances/instances-test-data';
import { catalogRoutes, testDisk } from '../lightsail-test-data';
import { DISK_SNAPSHOTS_API, diskApi } from '../storage/storage-test-data';
import type { AutoSnapshot, LightsailAddOn } from './auto-snapshots-types';

const INSTANCE = 'lc-ls-web-1';
const DISK = 'lc-ls-disk-1';
const DATE = '2026-12-27';

const snapshot: AutoSnapshot = {
  date: DATE,
  createdAt: '2026-12-27T06:00:00.000Z',
  status: 'Success',
  fromAttachedDisks: [],
};

function addOn(status: 'Enabled' | 'Disabled', snapshotTimeOfDay: string): LightsailAddOn {
  return { name: 'AutoSnapshot', status, snapshotTimeOfDay, nextSnapshotTimeOfDay: null };
}

const cases = [
  {
    kind: 'instance',
    name: INSTANCE,
    page: `/lightsail/instances/${INSTANCE}?tab=snapshots`,
    api: (suffix = '') => instanceApi(INSTANCE, suffix),
    body: (addOns: LightsailAddOn[]) => ({ instance: testInstanceDetail({ addOns }) }),
  },
  {
    kind: 'disk',
    name: DISK,
    page: `/lightsail/storage/disks/${DISK}?tab=snapshots`,
    api: (suffix = '') => diskApi(DISK, suffix),
    body: (addOns: LightsailAddOn[]) => ({ disk: testDisk({ addOns }) }),
  },
];

describe.each(cases)('AutomaticSnapshots, $kind page', ({ name, page, api, body }) => {
  function mockPage(
    readAddOns: () => LightsailAddOn[],
    extra: Parameters<typeof mockApi>[0] = {},
    snapshots: () => AutoSnapshot[] = () => [snapshot],
  ) {
    return mockApi({
      ...catalogRoutes,
      [api()]: () => ({ body: body(readAddOns()) }),
      [api('/auto-snapshots')]: () => ({ body: { autoSnapshots: snapshots() } }),
      '/api/lightsail/instance-snapshots': { body: { instanceSnapshots: [] } },
      [DISK_SNAPSHOTS_API]: { body: { snapshots: [] } },
      ...extra,
    });
  }

  it('should turn them on at 06:00 UTC and then change the hour', async () => {
    // Arrange
    const user = userEvent.setup();
    let addOns: LightsailAddOn[] = [];
    const fetchMock = mockPage(() => addOns, {
      [`PUT ${api('/auto-snapshot')}`]: (request: { body: unknown }) => {
        addOns = [
          addOn('Enabled', (request.body as { snapshotTimeOfDay: string }).snapshotTimeOfDay),
        ];
        return { status: 204 };
      },
    });
    renderApp(page);

    // Act
    await user.click(await screen.findByRole('checkbox', { name: 'Automatic snapshots are off' }));
    await screen.findByText(`Automatic snapshots of ${name} run daily at 06:00 UTC.`);
    await user.click(await screen.findByRole('button', { name: /Snapshot time/ }));
    await user.click(await screen.findByRole('option', { name: '23:00 UTC' }));

    // Assert
    await screen.findByText(`Automatic snapshots of ${name} run daily at 23:00 UTC.`);
    expect(getRequestBodies(fetchMock, 'PUT', api('/auto-snapshot'))).toEqual([
      {
        enabled: true,
        snapshotTimeOfDay: '06:00',
        loaded: { enabled: false, snapshotTimeOfDay: null },
      },
      {
        enabled: true,
        snapshotTimeOfDay: '23:00',
        loaded: { enabled: true, snapshotTimeOfDay: '06:00' },
      },
    ]);
  });

  it('should show the first snapshot, which is taken soon after they are turned on', async () => {
    // Arrange
    const user = userEvent.setup();
    let addOns: LightsailAddOn[] = [];
    let readsSinceOn = 0;
    mockPage(
      () => addOns,
      {
        [`PUT ${api('/auto-snapshot')}`]: () => {
          addOns = [addOn('Enabled', '06:00')];
          return { status: 204 };
        },
      },
      () => {
        if (addOns.length > 0) readsSinceOn += 1;
        return readsSinceOn > 1 ? [snapshot] : [];
      },
    );
    renderApp(page);

    // Act
    await user.click(await screen.findByRole('checkbox', { name: 'Automatic snapshots are off' }));

    // Assert
    expect(
      await screen.findByRole('radio', { name: `Select ${DATE}` }, { timeout: 4000 }),
    ).toBeVisible();
  });

  it('should show that they were turned off elsewhere when a new hour is refused', async () => {
    // Arrange
    const user = userEvent.setup();
    let addOns = [addOn('Enabled', '06:00')];
    mockPage(() => addOns, {
      [`PUT ${api('/auto-snapshot')}`]: () => {
        addOns = [addOn('Disabled', '06:00')];
        return {
          status: 409,
          body: errorBody('ChangedSinceOpened', 'The setting changed. Nothing was saved.'),
        };
      },
    });
    renderApp(page);

    // Act
    await user.click(await screen.findByRole('button', { name: /Snapshot time/ }));
    await user.click(await screen.findByRole('option', { name: '23:00 UTC' }));

    // Assert
    expect(await screen.findByText(/Nothing was saved/)).toBeVisible();
    expect(
      await screen.findByRole('checkbox', { name: 'Automatic snapshots are off' }),
    ).not.toBeChecked();
  });

  it('should keep an automatic snapshot as a manual one', async () => {
    // Arrange
    const user = userEvent.setup();
    const keepPath = api(`/auto-snapshots/${DATE}/keep`);
    let isNameTaken = true;
    const fetchMock = mockPage(() => [addOn('Enabled', '06:00')], {
      [`POST ${keepPath}`]: () => {
        if (!isNameTaken) return { status: 204 };
        isNameTaken = false;
        return { status: 400, body: errorBody('InvalidInputException', 'The name is in use') };
      },
    });
    renderApp(page);
    await user.click(await screen.findByRole('radio', { name: `Select ${DATE}` }));
    await user.click(screen.getByRole('button', { name: 'Keep snapshot' }));

    // Act
    const dialog = await screen.findByRole('dialog', { name: 'Keep snapshot' });
    await user.click(within(dialog).getByRole('button', { name: 'Keep snapshot' }));
    await within(dialog).findByText('The name is in use');
    const nameInput = within(dialog).getByRole('textbox', { name: 'Snapshot name' });
    await user.clear(nameInput);
    await user.type(nameInput, 'before-upgrade');
    await user.click(within(dialog).getByRole('button', { name: 'Keep snapshot' }));

    // Assert
    expect(await screen.findByText('Creating the snapshot before-upgrade.')).toBeVisible();
    expect(getRequestBodies(fetchMock, 'POST', keepPath)).toEqual([
      { snapshotName: `${name}-${DATE}` },
      { snapshotName: 'before-upgrade' },
    ]);
  });

  it('should take a snapshot that is gone out of the list when it was to be kept', async () => {
    // Arrange
    const user = userEvent.setup();
    let snapshots = [snapshot];
    mockPage(
      () => [addOn('Enabled', '06:00')],
      {
        [`POST ${api(`/auto-snapshots/${DATE}/keep`)}`]: () => {
          snapshots = [];
          return { status: 409, body: errorBody('OperationFailureException', 'It is gone') };
        },
      },
      () => snapshots,
    );
    renderApp(page);
    await user.click(await screen.findByRole('radio', { name: `Select ${DATE}` }));
    await user.click(screen.getByRole('button', { name: 'Keep snapshot' }));

    // Act
    const dialog = await screen.findByRole('dialog', { name: 'Keep snapshot' });
    await user.click(within(dialog).getByRole('button', { name: 'Keep snapshot' }));

    // Assert
    expect(await within(dialog).findByText('It is gone')).toBeVisible();
    await waitFor(() =>
      expect(screen.queryByRole('radio', { name: `Select ${DATE}` })).not.toBeInTheDocument(),
    );
  });

  it('should delete an automatic snapshot after confirming', async () => {
    // Arrange
    const user = userEvent.setup();
    let isDeleted = false;
    mockPage(
      () => [addOn('Disabled', '06:00')],
      {
        [`DELETE ${api(`/auto-snapshots/${DATE}`)}`]: () => {
          isDeleted = true;
          return { status: 204 };
        },
      },
      () => (isDeleted ? [] : [snapshot]),
    );
    renderApp(page);
    await user.click(await screen.findByRole('radio', { name: `Select ${DATE}` }));

    // Act
    await user.click(screen.getByRole('button', { name: 'Delete snapshot' }));
    const dialog = await screen.findByRole('dialog', {
      name: `Delete the automatic snapshot of ${DATE}?`,
    });
    await user.click(within(dialog).getByRole('button', { name: 'Delete' }));

    // Assert
    expect(await screen.findByText(`Deleted the automatic snapshot of ${DATE}.`)).toBeVisible();
    await waitFor(() => expect(screen.getByText('No automatic snapshots')).toBeVisible());
  });
});

describe('AutomaticSnapshots, Windows instance', () => {
  it('should not offer to turn them on', async () => {
    // Arrange
    mockApi({
      ...catalogRoutes,
      [instanceApi()]: {
        body: { instance: testInstanceDetail({ blueprintId: 'windows_server_2022' }) },
      },
      [instanceApi(INSTANCE, '/auto-snapshots')]: { body: { autoSnapshots: [] } },
      '/api/lightsail/instance-snapshots': { body: { instanceSnapshots: [] } },
    });

    // Act
    renderApp(`/lightsail/instances/${INSTANCE}?tab=snapshots`);

    // Assert
    expect(
      await screen.findByText('Automatic snapshots are not available for Windows instances.'),
    ).toBeVisible();
    expect(screen.getByRole('checkbox', { name: 'Automatic snapshots are off' })).toBeDisabled();
  });
});
