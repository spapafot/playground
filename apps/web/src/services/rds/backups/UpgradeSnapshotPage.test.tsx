import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { getRequestBodies, mockApi, renderApp } from '../../../test/test-utils';
import { API, createSnapshot, openSelect } from './backups-test-data';
import type { UpgradeTarget } from './backups-types';

const SNAPSHOT_API = API.snapshot('instance', 'lc-snap');
const PAGE = '/rds/snapshots/instances/lc-snap/upgrade';
const TARGETS: UpgradeTarget[] = [
  { version: '16.13', description: 'PostgreSQL 16.13', isMajorUpgrade: false },
  { version: '17.4', description: 'PostgreSQL 17.4', isMajorUpgrade: true },
];

function mockUpgrade(overrides: Parameters<typeof mockApi>[0] = {}) {
  const snapshot = createSnapshot('instance', 'lc-snap');
  return mockApi({
    [SNAPSHOT_API]: { body: { snapshot } },
    [API.upgradeTargets('lc-snap')]: { body: { upgradeTargets: TARGETS } },
    [`PATCH ${SNAPSHOT_API}`]: { body: { snapshot: { ...snapshot, status: 'upgrading' } } },
    [API.tags(snapshot.arn)]: { body: { tags: [] } },
    [API.instances]: { body: { instances: [] } },
    [API.clusters]: { body: { clusters: [] } },
    ...overrides,
  });
}

describe('UpgradeSnapshotPage', () => {
  it('should upgrade the snapshot to the chosen version', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockUpgrade();
    renderApp(PAGE);
    expect(await screen.findByText('16.4')).toBeInTheDocument();
    const versions = await openSelect(user, /^New engine version/);
    expect(await versions.findByRole('option', { name: /17\.4/ })).toHaveTextContent(
      'Major version upgrade',
    );
    expect(versions.getByRole('option', { name: /16\.13/ })).not.toHaveTextContent('Major');
    await user.click(versions.getByRole('option', { name: /17\.4/ }));

    // Act
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    // Assert
    expect(
      await screen.findByText('Successfully started upgrading lc-snap to 17.4.'),
    ).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'PATCH', SNAPSHOT_API)).toEqual([{ engineVersion: '17.4' }]);
  });

  it('should ask for a version before it sends anything', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockUpgrade();
    renderApp(PAGE);

    // Act
    await user.click(await screen.findByRole('button', { name: 'Save changes' }));

    // Assert
    expect(await screen.findByText('Choose an engine version.')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'PATCH', SNAPSHOT_API)).toEqual([]);
  });

  it('should say that the upgrade cannot be undone and link to the copy page', async () => {
    // Arrange
    mockUpgrade();

    // Act
    renderApp(PAGE);

    // Assert
    expect(await screen.findByRole('link', { name: 'copy it' })).toHaveAttribute(
      'href',
      '/rds/snapshots/instances/lc-snap/copy',
    );
  });

  it('should offer no save when the snapshot has the newest version', async () => {
    // Arrange
    mockUpgrade({ [API.upgradeTargets('lc-snap')]: { body: { upgradeTargets: [] } } });

    // Act
    renderApp(PAGE);

    // Assert
    expect(
      await screen.findByText('There is no newer engine version for this snapshot.'),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Save changes' })).toBeDisabled();
  });

  it('should offer a copy instead for a system snapshot', async () => {
    // Arrange
    const snapshot = createSnapshot('instance', 'lc-snap', { snapshotType: 'automated' });
    mockUpgrade({ [SNAPSHOT_API]: { body: { snapshot } } });

    // Act
    renderApp(PAGE);

    // Assert
    expect(await screen.findByRole('link', { name: 'Copy it' })).toHaveAttribute(
      'href',
      '/rds/snapshots/instances/lc-snap/copy',
    );
    expect(screen.queryByRole('button', { name: 'Save changes' })).toBeNull();
  });

  it('should stay on the page with the reason when RDS refuses the upgrade', async () => {
    // Arrange
    const user = userEvent.setup();
    mockUpgrade({
      [`PATCH ${SNAPSHOT_API}`]: {
        status: 400,
        body: { error: { code: 'InvalidParameterCombination', message: 'Refused for a reason.' } },
      },
    });
    renderApp(PAGE);
    await screen.findByRole('button', { name: /^New engine version/ });
    const versions = await openSelect(user, /^New engine version/);
    await user.click(await versions.findByRole('option', { name: /16\.13/ }));

    // Act
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    // Assert
    expect(await screen.findByText(/Refused for a reason\./)).toBeInTheDocument();
    await waitFor(() =>
      expect(screen.getByRole('heading', { name: 'Upgrade snapshot' })).toBeInTheDocument(),
    );
  });

  it('should show a plain sentence when the snapshot was deleted meanwhile', async () => {
    // Arrange
    mockUpgrade({
      [SNAPSHOT_API]: {
        status: 404,
        body: { error: { code: 'DBSnapshotNotFoundFault', message: 'Not found.' } },
      },
    });

    // Act
    renderApp(PAGE);

    // Assert
    expect(await screen.findByText('The snapshot lc-snap does not exist.')).toBeInTheDocument();
  });
});
