import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { errorBody, getRequestBodies, mockApi, renderApp } from '../../../../test/test-utils';
import { catalogRoutes, testDisk, testInstance } from '../../lightsail-test-data';
import type { DiskSummary } from '../../lightsail-types';
import {
  DISK_SNAPSHOTS_API,
  DISKS_API,
  INSTANCES_API,
  diskApi,
  testDiskSnapshot,
} from '../storage-test-data';

const NAME = 'lc-ls-disk-1';
const PAGE = `/lightsail/storage/disks/${NAME}`;

// Lightsail refuses to delete a disk with automatic snapshots on without the flag
const DELETE_PATH = diskApi(NAME, '?forceDeleteAddOns=true');

const attachedDisk = testDisk({
  state: 'in-use',
  isAttached: true,
  attachedTo: 'lc-ls-web-1',
  path: '/dev/xvdf',
});

function mockDiskPage(disk: DiskSummary = testDisk(), extra: Parameters<typeof mockApi>[0] = {}) {
  return mockApi({
    ...catalogRoutes,
    [diskApi(NAME)]: { body: { disk } },
    [DISKS_API]: { body: { disks: [disk] } },
    [INSTANCES_API]: {
      body: {
        instances: [
          testInstance(),
          testInstance({
            name: 'lc-ls-other-zone',
            location: { regionName: 'us-east-1', availabilityZone: 'us-east-1b' },
          }),
        ],
      },
    },
    [DISK_SNAPSHOTS_API]: { body: { snapshots: [] } },
    [diskApi(NAME, '/auto-snapshots')]: { body: { autoSnapshots: [] } },
    ...extra,
  });
}

async function openTab(label: string) {
  const user = userEvent.setup();
  renderApp(PAGE);
  await screen.findByRole('heading', { level: 1, name: NAME });
  await user.click(await screen.findByRole('tab', { name: label }));
  return user;
}

describe('DiskPage', () => {
  it('should show the size, zone, state and attached instance', async () => {
    // Arrange
    mockDiskPage(attachedDisk);

    // Act
    renderApp(PAGE);

    // Assert
    expect(await screen.findByRole('heading', { level: 1, name: NAME })).toBeInTheDocument();
    expect(await screen.findByText('8 GB · Virginia, Zone A (us-east-1a)')).toBeInTheDocument();
    expect(screen.getAllByText('In-use').length).toBeGreaterThan(0);
    expect(screen.getByText(/at \/dev\/xvdf/)).toBeInTheDocument();
    expect(screen.getAllByRole('link', { name: 'lc-ls-web-1' })[0]).toHaveAttribute(
      'href',
      '/lightsail/instances/lc-ls-web-1',
    );
  });

  it('should show the not-found state for a missing disk', async () => {
    // Arrange
    mockApi({
      ...catalogRoutes,
      [diskApi(NAME)]: { status: 404, body: errorBody('NotFoundException', 'missing') },
    });

    // Act
    renderApp(PAGE);

    // Assert
    expect(await screen.findByText('Disk not found')).toBeInTheDocument();
  });

  describe('Attach tab', () => {
    it('should attach the disk to an instance in its zone at the next free path', async () => {
      // Arrange
      const user = userEvent.setup();
      let isAttached = false;
      // The refetch after the attach swaps the form for the attached instance
      const fetchMock = mockDiskPage(testDisk(), {
        [diskApi(NAME)]: () => ({ body: { disk: isAttached ? attachedDisk : testDisk() } }),
        [`POST ${diskApi(NAME, '/attach')}`]: () => {
          isAttached = true;
          return { status: 204 };
        },
      });
      renderApp(PAGE);
      await screen.findByRole('heading', { name: 'Attach to an instance' });

      // Act
      await user.click(screen.getByRole('button', { name: /Instance/ }));
      expect(screen.queryByRole('option', { name: /lc-ls-other-zone/ })).toBeNull();
      await user.click(await screen.findByRole('option', { name: /lc-ls-web-1/ }));
      await user.click(screen.getByRole('button', { name: 'Attach' }));

      // Assert
      expect(
        await screen.findByText(`Attached ${NAME} to lc-ls-web-1 at /dev/xvdf.`),
      ).toBeInTheDocument();
      expect(screen.getByRole('heading', { name: 'Attached instance' })).toBeInTheDocument();
      expect(getRequestBodies(fetchMock, 'POST', diskApi(NAME, '/attach'))).toEqual([
        { instanceName: 'lc-ls-web-1', diskPath: '/dev/xvdf' },
      ]);
    });

    it('should refuse a device path outside /dev/xvdb to /dev/xvdp', async () => {
      // Arrange
      const user = userEvent.setup();
      const fetchMock = mockDiskPage();
      renderApp(PAGE);
      await screen.findByRole('heading', { name: 'Attach to an instance' });
      await user.click(screen.getByRole('button', { name: /Instance/ }));
      await user.click(await screen.findByRole('option', { name: /lc-ls-web-1/ }));
      const path = screen.getByRole('textbox', { name: 'Disk path' });
      await user.clear(path);
      await user.type(path, '/dev/xvda');

      // Act
      await user.click(screen.getByRole('button', { name: 'Attach' }));

      // Assert
      expect(
        await screen.findByText('Use a device path from /dev/xvdb to /dev/xvdp.'),
      ).toBeInTheDocument();
      expect(getRequestBodies(fetchMock, 'POST', diskApi(NAME, '/attach'))).toHaveLength(0);
    });

    it('should show the emulator message when the instance still runs on detach', async () => {
      // Arrange
      const user = userEvent.setup();
      const message =
        "You can't detach this disk right now. The instance it is attached to must be stopped first.";
      mockDiskPage(attachedDisk, {
        [`POST ${diskApi(NAME, '/detach')}`]: {
          status: 409,
          body: errorBody('OperationFailureException', message),
        },
      });
      renderApp(PAGE);
      await screen.findByRole('heading', { name: 'Attached instance' });

      // Act
      await user.click(screen.getByRole('button', { name: 'Detach' }));

      // Assert
      expect(await screen.findByText(`Failed to detach ${NAME}`)).toBeInTheDocument();
      expect(screen.getByText(message)).toBeInTheDocument();
    });

    it('should detach the disk and poll until it lets go of the instance', async () => {
      // Arrange
      const user = userEvent.setup();
      let isDetached = false;
      mockDiskPage(attachedDisk, {
        [diskApi(NAME)]: () => ({ body: { disk: isDetached ? testDisk() : attachedDisk } }),
        [`POST ${diskApi(NAME, '/detach')}`]: () => {
          isDetached = true;
          return { status: 204 };
        },
      });
      renderApp(PAGE);
      await screen.findByRole('heading', { name: 'Attached instance' });

      // Act
      await user.click(screen.getByRole('button', { name: 'Detach' }));

      // Assert
      expect(await screen.findByText(`Detaching ${NAME} from lc-ls-web-1.`)).toBeInTheDocument();
      expect(
        await screen.findByRole('heading', { name: 'Attach to an instance' }),
      ).toBeInTheDocument();
    });
  });

  describe('Snapshots tab', () => {
    it('should list this disk snapshots and create a new disk from one', async () => {
      // Arrange
      mockDiskPage(testDisk(), {
        [DISK_SNAPSHOTS_API]: {
          body: {
            snapshots: [
              testDiskSnapshot(),
              testDiskSnapshot({ name: 'lc-ls-other-snap', fromDiskName: 'lc-ls-other' }),
            ],
          },
        },
        '/api/lightsail/disk-snapshots/lc-ls-disk-1-snap': {
          body: { snapshot: testDiskSnapshot() },
        },
      });
      const user = await openTab('Snapshots');
      expect(await screen.findByText('lc-ls-disk-1-snap')).toBeInTheDocument();
      expect(screen.queryByText('lc-ls-other-snap')).toBeNull();

      // Act
      await user.click(screen.getByRole('radio', { name: 'Select lc-ls-disk-1-snap' }));
      await user.click(screen.getByRole('button', { name: 'Create new disk' }));

      // Assert
      expect(
        await screen.findByRole('heading', { level: 1, name: 'Create an additional storage disk' }),
      ).toBeInTheDocument();
      expect(await screen.findByRole('heading', { name: 'Disk snapshot' })).toBeInTheDocument();
    });

    it('should delete the selected snapshot after confirming', async () => {
      // Arrange
      const snapshot = testDiskSnapshot();
      const deletePath = `${DISK_SNAPSHOTS_API}/${snapshot.name}`;
      let isDeleted = false;
      const fetchMock = mockDiskPage(testDisk(), {
        [DISK_SNAPSHOTS_API]: () => ({ body: { snapshots: isDeleted ? [] : [snapshot] } }),
        [`DELETE ${deletePath}`]: () => {
          isDeleted = true;
          return { status: 204 };
        },
      });
      const user = await openTab('Snapshots');
      await user.click(await screen.findByRole('radio', { name: `Select ${snapshot.name}` }));

      // Act
      await user.click(screen.getByRole('button', { name: 'Delete' }));
      const dialog = await screen.findByRole('dialog', { name: `Delete ${snapshot.name}?` });
      await user.click(within(dialog).getByRole('button', { name: 'Delete' }));

      // Assert
      expect(await screen.findByText(`Deleted the snapshot ${snapshot.name}.`)).toBeVisible();
      expect(getRequestBodies(fetchMock, 'DELETE', deletePath)).toHaveLength(1);
    });

    it('should create a snapshot of the disk', async () => {
      // Arrange
      const fetchMock = mockDiskPage(testDisk(), {
        [`POST ${diskApi(NAME, '/snapshots')}`]: {
          status: 201,
          body: { snapshot: testDiskSnapshot({ name: 'lc-ls-snap-new', state: 'pending' }) },
        },
      });
      const user = await openTab('Snapshots');
      await user.click(
        within(await screen.findByRole('table', { name: 'Disk snapshots' })).getAllByRole(
          'button',
          { name: 'Create snapshot' },
        )[0] as HTMLElement,
      );
      const dialog = within(await screen.findByRole('dialog', { name: 'Create snapshot' }));
      const input = dialog.getByRole('textbox', { name: 'Snapshot name' });
      expect((input as HTMLInputElement).value).toMatch(new RegExp(`^${NAME}-\\d+$`));
      await user.clear(input);
      await user.type(input, 'lc-ls-snap-new');

      // Act
      await user.click(dialog.getByRole('button', { name: 'Create' }));

      // Assert
      expect(await screen.findByText('Creating the snapshot lc-ls-snap-new.')).toBeInTheDocument();
      expect(getRequestBodies(fetchMock, 'POST', diskApi(NAME, '/snapshots'))).toEqual([
        { snapshotName: 'lc-ls-snap-new' },
      ]);
    });
  });

  describe('Delete tab', () => {
    it('should hint that an attached disk must be detached first', async () => {
      // Arrange
      mockDiskPage(attachedDisk);

      // Act
      await openTab('Delete');

      // Assert
      expect(
        await screen.findByText(/The disk is attached to lc-ls-web-1\. Stop the instance/),
      ).toBeInTheDocument();
    });

    it('should delete the disk and go back to Storage', async () => {
      // Arrange
      const fetchMock = mockDiskPage(testDisk(), {
        [`DELETE ${DELETE_PATH}`]: { status: 204 },
        '/api/lightsail/buckets': { body: { buckets: [] } },
      });
      const user = await openTab('Delete');
      await user.click(await screen.findByRole('button', { name: 'Delete disk' }));
      const dialog = within(await screen.findByRole('dialog', { name: `Delete disk ${NAME}?` }));

      // Act
      await user.click(dialog.getByRole('button', { name: 'Delete' }));

      // Assert
      expect(await screen.findByText(`Deleted the disk ${NAME}.`)).toBeInTheDocument();
      await waitFor(() =>
        expect(getRequestBodies(fetchMock, 'DELETE', DELETE_PATH)).toHaveLength(1),
      );
    });
  });
});
