import { screen, waitFor, within } from '@testing-library/react';
import userEvent, { type UserEvent } from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { errorBody, getRequestBodies, mockApi, renderApp } from '../../../test/test-utils';
import { expectErrorInDialog } from '../components/ec2-component-test-utils';
import { ec2Paths } from '../ec2-paths';
import { SNAPSHOT_ID, dataProtection, snapshot } from '../volumes/ebs-test-data';
import type { SnapshotLock, SnapshotSummary } from './snapshots-types';

const SNAPSHOT_URL = `/api/ec2/snapshots/${SNAPSHOT_ID}`;
const settingUrl = (setting: string) => `${SNAPSHOT_URL}/${setting}`;
const NOT_SHARED = { permissions: { public: false, accountIds: [] } };
const zone = (zoneName: string) => ({
  zoneName,
  zoneId: null,
  zoneType: 'availability-zone',
  state: 'available',
  regionName: 'us-east-1',
});

function mockDetailApi(
  overrides: Partial<SnapshotSummary> = {},
  extraRoutes: Parameters<typeof mockApi>[0] = {},
) {
  return mockApi({
    [SNAPSHOT_URL]: { body: { snapshot: snapshot(overrides) } },
    [settingUrl('permissions')]: { body: NOT_SHARED },
    [settingUrl('lock')]: { body: { lock: null } },
    [settingUrl('fast-restores')]: {
      body: {
        fastRestores: [
          {
            availabilityZone: 'us-east-1a',
            state: 'enabled',
            stateTransitionReason: null,
            enabledTime: null,
          },
        ],
      },
    },
    '/api/ec2/network/availability-zones': {
      body: { availabilityZones: [zone('us-east-1a'), zone('us-east-1b')] },
    },
    '/api/ec2/settings/data-protection': { body: { dataProtection: dataProtection() } },
    [`PATCH ${settingUrl('permissions')}`]: { status: 204 },
    [`PUT ${settingUrl('lock')}`]: { status: 204 },
    [`DELETE ${settingUrl('lock')}`]: { status: 204 },
    [`PATCH ${settingUrl('fast-restores')}`]: { status: 204 },
    [`POST ${settingUrl('archive')}`]: { status: 204 },
    [`POST ${settingUrl('restore')}`]: { status: 204 },
    ...extraRoutes,
  });
}

async function chooseAction(user: UserEvent, item: string): Promise<void> {
  await user.click(await screen.findByRole('button', { name: 'Actions' }));
  await user.click(screen.getByRole('menuitem', { name: item }));
}

describe('snapshot settings', () => {
  it('should show the sharing, the fast restore zones and the lock', async () => {
    // Arrange
    mockDetailApi();

    // Act
    renderApp(ec2Paths.snapshot(SNAPSHOT_ID));

    // Assert
    expect(await screen.findByText('Not locked')).toBeInTheDocument();
    expect(await screen.findByText('Private')).toBeInTheDocument();
    expect(await screen.findByText('Enabled')).toBeInTheDocument();
  });

  describe('Manage snapshot lock', () => {
    it('should lock the snapshot in governance mode for some days', async () => {
      // Arrange
      const user = userEvent.setup();
      const fetchMock = mockDetailApi();
      renderApp(ec2Paths.snapshot(SNAPSHOT_ID));
      await chooseAction(user, 'Manage snapshot lock');
      const dialog = within(await screen.findByRole('dialog', { name: 'Manage snapshot lock' }));

      // Act
      await user.click(await dialog.findByRole('button', { name: 'Lock snapshot' }));
      expect(dialog.getByText('Enter a whole number of days from 1 to 36500.')).toBeInTheDocument();
      await user.type(dialog.getByLabelText('Lock duration (days)'), '30');
      await user.click(dialog.getByRole('button', { name: 'Lock snapshot' }));

      // Assert
      expect(await screen.findByText(`Successfully locked ${SNAPSHOT_ID}.`)).toBeInTheDocument();
      expect(getRequestBodies(fetchMock, 'PUT', settingUrl('lock'))).toEqual([
        { mode: 'governance', durationDays: 30 },
      ]);
    });

    it('should ask for a confirmation before a compliance lock', async () => {
      // Arrange
      const user = userEvent.setup();
      const fetchMock = mockDetailApi();
      renderApp(ec2Paths.snapshot(SNAPSHOT_ID));
      await chooseAction(user, 'Manage snapshot lock');
      const dialog = within(await screen.findByRole('dialog', { name: 'Manage snapshot lock' }));
      await user.click(await dialog.findByRole('radio', { name: /Compliance mode/ }));
      await user.type(dialog.getByLabelText('Lock duration (days)'), '1');
      await user.type(dialog.getByLabelText(/Cooling-off period/), '24');

      // Act
      await user.click(dialog.getByRole('button', { name: 'Lock snapshot' }));
      expect(dialog.getByText('Confirm that you understand this.')).toBeInTheDocument();
      expect(getRequestBodies(fetchMock, 'PUT', settingUrl('lock'))).toEqual([]);
      await user.click(dialog.getByRole('checkbox', { name: /I understand/ }));
      await user.click(dialog.getByRole('button', { name: 'Lock snapshot' }));

      // Assert
      await waitFor(() =>
        expect(getRequestBodies(fetchMock, 'PUT', settingUrl('lock'))).toEqual([
          { mode: 'compliance', durationDays: 1, coolOffHours: 24 },
        ]),
      );
    });

    it('should offer no unlock once a compliance lock is final', async () => {
      // Arrange
      const user = userEvent.setup();
      const lock: SnapshotLock = {
        state: 'compliance',
        durationDays: 30,
        coolOffHours: null,
        coolOffExpiresOn: null,
        createdOn: null,
        durationStartTime: null,
        expiresOn: '2027-01-15T10:00:00.000Z',
      };
      mockDetailApi({}, { [settingUrl('lock')]: { body: { lock } } });
      renderApp(ec2Paths.snapshot(SNAPSHOT_ID));

      // Act
      await chooseAction(user, 'Manage snapshot lock');

      // Assert
      const dialog = within(await screen.findByRole('dialog', { name: 'Manage snapshot lock' }));
      expect(await dialog.findByText('Locked in compliance mode')).toBeInTheDocument();
      expect(dialog.queryByRole('button', { name: 'Unlock snapshot' })).not.toBeInTheDocument();
      expect(dialog.getByRole('radio', { name: /Governance mode/ })).toBeDisabled();
    });

    it('should unlock a governance lock', async () => {
      // Arrange
      const user = userEvent.setup();
      const lock = { state: 'governance', durationDays: 30, expiresOn: null };
      const fetchMock = mockDetailApi({}, { [settingUrl('lock')]: { body: { lock } } });
      renderApp(ec2Paths.snapshot(SNAPSHOT_ID));
      await chooseAction(user, 'Manage snapshot lock');
      const dialog = within(await screen.findByRole('dialog', { name: 'Manage snapshot lock' }));

      // Act
      await user.click(await dialog.findByRole('button', { name: 'Unlock snapshot' }));

      // Assert
      expect(await screen.findByText(`Successfully unlocked ${SNAPSHOT_ID}.`)).toBeInTheDocument();
      expect(getRequestBodies(fetchMock, 'DELETE', settingUrl('lock'))).toHaveLength(1);
    });
  });

  it('should save only the changed zones of fast snapshot restore', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockDetailApi();
    renderApp(ec2Paths.snapshot(SNAPSHOT_ID));
    await chooseAction(user, 'Manage fast snapshot restore');
    const dialog = within(
      await screen.findByRole('dialog', { name: 'Manage fast snapshot restore' }),
    );
    expect(await dialog.findByRole('checkbox', { name: /us-east-1a/ })).toBeChecked();

    // Act
    await user.click(dialog.getByRole('checkbox', { name: /us-east-1b/ }));
    await user.click(dialog.getByRole('button', { name: 'Save changes' }));

    // Assert
    await waitFor(() =>
      expect(getRequestBodies(fetchMock, 'PATCH', settingUrl('fast-restores'))).toEqual([
        { enabledZones: ['us-east-1b'], disabledZones: [] },
      ]),
    );
  });

  it.each([
    {
      action: 'Manage snapshot lock',
      route: `PUT ${settingUrl('lock')}`,
      button: 'Save lock settings',
      header: `Failed to lock snapshot ${SNAPSHOT_ID}`,
    },
    {
      action: 'Manage snapshot lock',
      route: `DELETE ${settingUrl('lock')}`,
      button: 'Unlock snapshot',
      header: `Failed to unlock snapshot ${SNAPSHOT_ID}`,
    },
    {
      action: 'Manage fast snapshot restore',
      route: `PATCH ${settingUrl('fast-restores')}`,
      button: 'Save changes',
      header: 'Failed to update fast snapshot restore',
    },
    {
      action: 'Archive snapshot',
      route: `POST ${settingUrl('archive')}`,
      button: 'Archive snapshot',
      header: `Failed to archive snapshot ${SNAPSHOT_ID}`,
    },
    {
      action: 'Restore snapshot from archive',
      storageTier: 'archive',
      route: `POST ${settingUrl('restore')}`,
      button: 'Restore snapshot',
      header: `Failed to restore snapshot ${SNAPSHOT_ID}`,
    },
  ])(
    'should say in the dialog: $header',
    async ({ action, route, button, header, storageTier = 'standard' }) => {
      // Arrange
      const user = userEvent.setup();
      const message = 'The snapshot is locked by somebody else.';
      const lock = { state: 'governance', durationDays: 30, expiresOn: null };
      mockDetailApi(
        { storageTier },
        {
          [settingUrl('lock')]: { body: { lock } },
          [route]: { status: 409, body: errorBody('IncorrectState', message) },
        },
      );
      renderApp(ec2Paths.snapshot(SNAPSHOT_ID));
      await chooseAction(user, action);
      const dialog = within(await screen.findByRole('dialog', { name: action }));

      // Act
      await user.click(await dialog.findByRole('button', { name: button }));

      // Assert
      await expectErrorInDialog(action, { header, message });
    },
  );

  it('should show only the last error of the snapshot lock', async () => {
    // Arrange
    const user = userEvent.setup();
    const lock = { state: 'governance', durationDays: 30, expiresOn: null };
    mockDetailApi(
      {},
      {
        [settingUrl('lock')]: { body: { lock } },
        [`PUT ${settingUrl('lock')}`]: { status: 400, body: errorBody('Invalid', 'Too short.') },
        [`DELETE ${settingUrl('lock')}`]: { status: 409, body: errorBody('State', 'Too late.') },
      },
    );
    renderApp(ec2Paths.snapshot(SNAPSHOT_ID));
    await chooseAction(user, 'Manage snapshot lock');
    const dialog = within(await screen.findByRole('dialog', { name: 'Manage snapshot lock' }));
    await user.click(await dialog.findByRole('button', { name: 'Save lock settings' }));
    await dialog.findByText('Too short.');

    // Act
    await user.click(dialog.getByRole('button', { name: 'Unlock snapshot' }));

    // Assert
    expect(await dialog.findByText('Too late.')).toBeInTheDocument();
    expect(dialog.queryByText('Too short.')).not.toBeInTheDocument();
  });

  describe('Archiving', () => {
    it('should archive a snapshot of the standard tier', async () => {
      // Arrange
      const user = userEvent.setup();
      const fetchMock = mockDetailApi();
      renderApp(ec2Paths.snapshot(SNAPSHOT_ID));
      await chooseAction(user, 'Archive snapshot');

      // Act
      await user.click(
        within(await screen.findByRole('dialog', { name: 'Archive snapshot' })).getByRole(
          'button',
          { name: 'Archive snapshot' },
        ),
      );

      // Assert
      expect(await screen.findByText(`Archiving snapshot ${SNAPSHOT_ID}.`)).toBeInTheDocument();
      expect(getRequestBodies(fetchMock, 'POST', settingUrl('archive'))).toHaveLength(1);
    });

    it('should restore an archived snapshot for the typed number of days', async () => {
      // Arrange
      const user = userEvent.setup();
      const fetchMock = mockDetailApi({ storageTier: 'archive' });
      renderApp(ec2Paths.snapshot(SNAPSHOT_ID));
      await chooseAction(user, 'Restore snapshot from archive');
      const dialog = within(
        await screen.findByRole('dialog', { name: 'Restore snapshot from archive' }),
      );

      // Act
      await user.clear(dialog.getByLabelText('Restore period (days)'));
      await user.type(dialog.getByLabelText('Restore period (days)'), '181');
      await user.click(dialog.getByRole('button', { name: 'Restore snapshot' }));
      expect(dialog.getByText('Enter a whole number of days from 1 to 180.')).toBeInTheDocument();
      await user.clear(dialog.getByLabelText('Restore period (days)'));
      await user.type(dialog.getByLabelText('Restore period (days)'), '7');
      await user.click(dialog.getByRole('button', { name: 'Restore snapshot' }));

      // Assert
      await waitFor(() =>
        expect(getRequestBodies(fetchMock, 'POST', settingUrl('restore'))).toEqual([
          { temporaryDays: 7 },
        ]),
      );
    });

    it('should make a temporary restore permanent', async () => {
      // Arrange: the tier reads standard while the restore lasts
      const user = userEvent.setup();
      const fetchMock = mockDetailApi({
        storageTier: 'standard',
        tiering: {
          status: 'temporary-restore-completed',
          statusDetail: null,
          progress: 100,
          startTime: '2026-01-01T00:00:00.000Z',
          archivalCompleteTime: '2026-01-01T00:00:00.000Z',
          restoreExpiryTime: '2026-01-03T00:00:00.000Z',
        },
      });
      renderApp(ec2Paths.snapshot(SNAPSHOT_ID));
      await chooseAction(user, 'Change restore period');
      const dialog = within(await screen.findByRole('dialog', { name: 'Change restore period' }));

      // Act
      await user.click(dialog.getByRole('radio', { name: /Permanent/ }));
      await user.click(dialog.getByRole('button', { name: 'Change restore period' }));

      // Assert
      await waitFor(() =>
        expect(getRequestBodies(fetchMock, 'POST', settingUrl('restore'))).toEqual([{}]),
      );
    });

    it('should not offer a volume or an AMI from an archived snapshot', async () => {
      // Arrange
      const user = userEvent.setup();
      mockDetailApi({ storageTier: 'archive' });
      renderApp(ec2Paths.snapshot(SNAPSHOT_ID));

      // Act
      await user.click(await screen.findByRole('button', { name: 'Actions' }));

      // Assert
      for (const name of ['Create volume from snapshot', 'Create image from snapshot']) {
        expect(screen.getByRole('menuitem', { name })).toHaveAttribute('aria-disabled', 'true');
      }
    });
  });
});

describe('ModifySnapshotPermissionsPage', () => {
  it('should share the snapshot with an account', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockDetailApi();
    renderApp(`${ec2Paths.snapshot(SNAPSHOT_ID)}/permissions`);
    await user.click(await screen.findByRole('button', { name: 'Add account ID' }));
    const accountId = screen.getByRole('textbox', { name: /AWS account ID/ });

    // Act
    await user.type(accountId, '1234');
    await user.click(screen.getByRole('button', { name: 'Modify permissions' }));
    expect(
      screen.getByText('Enter a 12-digit AWS account ID without hyphens.'),
    ).toBeInTheDocument();
    await user.clear(accountId);
    await user.type(accountId, '111122223333');
    await user.click(screen.getByRole('button', { name: 'Modify permissions' }));

    // Assert
    expect(
      await screen.findByText(`Successfully updated the permissions of snapshot ${SNAPSHOT_ID}.`),
    ).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'PATCH', settingUrl('permissions'))).toEqual([
      { addedAccountIds: ['111122223333'], removedAccountIds: [] },
    ]);
  });

  it('should send only the changes to the accounts that the page loaded', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockDetailApi(
      {},
      {
        [settingUrl('permissions')]: {
          body: {
            permissions: { public: false, accountIds: ['111122223333', '444455556666'] },
          },
        },
      },
    );
    renderApp(`${ec2Paths.snapshot(SNAPSHOT_ID)}/permissions`);
    const [first] = await screen.findAllByRole('button', { name: 'Remove' });

    // Act
    await user.click(first as HTMLElement);
    await user.click(screen.getByRole('radio', { name: /Public/ }));
    await user.click(screen.getByRole('button', { name: 'Modify permissions' }));

    // Assert
    await waitFor(() =>
      expect(getRequestBodies(fetchMock, 'PATCH', settingUrl('permissions'))).toEqual([
        { public: true, addedAccountIds: [], removedAccountIds: ['111122223333'] },
      ]),
    );
  });

  it('should not offer to make an encrypted snapshot public', async () => {
    // Arrange
    mockDetailApi({ encrypted: true });

    // Act
    renderApp(`${ec2Paths.snapshot(SNAPSHOT_ID)}/permissions`);

    // Assert
    expect(await screen.findByRole('radio', { name: /Public/ })).toBeDisabled();
    expect(screen.getByText('An encrypted snapshot cannot be public.')).toBeInTheDocument();
  });

  it('should show the not-found state', async () => {
    // Arrange
    mockApi({ [SNAPSHOT_URL]: { status: 404, body: errorBody('NOT_FOUND', 'No snapshot') } });

    // Act
    renderApp(`${ec2Paths.snapshot(SNAPSHOT_ID)}/permissions`);

    // Assert
    expect(await screen.findByText('Snapshot not found')).toBeInTheDocument();
  });
});

describe('CreateImageFromSnapshotPage', () => {
  const PAGE_PATH = `${ec2Paths.snapshot(SNAPSHOT_ID)}/create-image`;

  it('should create an AMI with the snapshot size as the root volume size', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockDetailApi(
      {},
      { [`POST ${settingUrl('image')}`]: { status: 201, body: { imageId: 'ami-0a' } } },
    );
    renderApp(PAGE_PATH);
    await user.type(await screen.findByLabelText('Image name'), 'web-v1');

    // Act
    await user.click(screen.getByRole('button', { name: 'Create image' }));

    // Assert
    expect(
      await screen.findByText(`Successfully created AMI ami-0a from snapshot ${SNAPSHOT_ID}.`),
    ).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', settingUrl('image'))).toEqual([
      {
        name: 'web-v1',
        architecture: 'x86_64',
        rootDeviceName: '/dev/sda1',
        volumeType: 'gp3',
        sizeGiB: 20,
        iops: 3000,
        throughput: 125,
        deleteOnTermination: true,
        tags: [],
      },
    ]);
  });

  it('should show a taken name on the name field', async () => {
    // Arrange
    const user = userEvent.setup();
    mockDetailApi(
      {},
      {
        [`POST ${settingUrl('image')}`]: {
          status: 409,
          body: errorBody('InvalidAMIName.Duplicate', 'AMI name web-v1 is already in use'),
        },
      },
    );
    renderApp(PAGE_PATH);
    await user.type(await screen.findByLabelText('Image name'), 'web-v1');

    // Act
    await user.click(screen.getByRole('button', { name: 'Create image' }));

    // Assert
    expect(await screen.findByText('An AMI with this name already exists.')).toBeInTheDocument();
    await waitFor(() => expect(screen.getByLabelText('Image name')).toHaveFocus());
  });

  it('should refuse a size below the snapshot size and a bad device name', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockDetailApi();
    renderApp(PAGE_PATH);
    await user.type(await screen.findByLabelText('Image name'), 'web-v1');
    await user.clear(screen.getByLabelText('Size (GiB)'));
    await user.type(screen.getByLabelText('Size (GiB)'), '5');
    await user.clear(screen.getByLabelText('Root device name'));
    await user.type(screen.getByLabelText('Root device name'), 'sda');

    // Act
    await user.click(screen.getByRole('button', { name: 'Create image' }));

    // Assert
    expect(
      screen.getByText('The size must be at least the snapshot size of 20 GiB.'),
    ).toBeInTheDocument();
    expect(
      screen.getByText('Enter a device name such as /dev/sda1 or /dev/xvda.'),
    ).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', settingUrl('image'))).toEqual([]);
  });
});
