import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { getRequestBodies, mockApi, renderApp } from '../../../test/test-utils';
import { API, createSnapshot, KEY_ARN, KMS_KEYS, openSelect } from './backups-test-data';

const COPY_API = `${API.snapshot('instance', 'lc-snap')}/copy`;

function mockCopy(source = createSnapshot('instance', 'lc-snap')) {
  return mockApi({
    [API.snapshot('instance', 'lc-snap')]: { body: { snapshot: source } },
    [API.kmsKeys]: { body: { keys: KMS_KEYS } },
    [`POST ${COPY_API}`]: {
      status: 201,
      body: { snapshot: createSnapshot('instance', 'lc-copy', { status: 'copying' }) },
    },
    [API.instanceSnapshots]: { body: { snapshots: [] } },
    [API.clusterSnapshots]: { body: { snapshots: [] } },
    [API.instances]: { body: { instances: [] } },
    [API.clusters]: { body: { clusters: [] } },
  });
}

describe('CopySnapshotPage', () => {
  it('should copy with the tags and the chosen KMS key', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockCopy();
    renderApp('/rds/snapshots/instances/lc-snap/copy');
    await user.type(
      await screen.findByRole('textbox', { name: 'New DB snapshot identifier' }),
      'lc-copy',
    );
    await user.click(screen.getByRole('checkbox', { name: /Copy tags/ }));
    await user.click(screen.getByRole('checkbox', { name: /Enable encryption/ }));
    // aws/rds is the default; choose the customer managed key instead
    await waitFor(() =>
      expect(screen.getByRole('button', { name: /^AWS KMS key/ })).toHaveTextContent(
        '(default) aws/rds',
      ),
    );
    await user.click(
      (await openSelect(user, /^AWS KMS key/)).getByRole('option', { name: /lc-rds-backups/ }),
    );

    // Act
    await user.click(screen.getByRole('button', { name: 'Copy snapshot' }));

    // Assert
    expect(
      await screen.findByText('Successfully started copying lc-snap to lc-copy.'),
    ).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', COPY_API)).toEqual([
      { targetSnapshotId: 'lc-copy', copyTags: true, kmsKeyId: KEY_ARN },
    ]);
  });

  it('should keep an encrypted snapshot encrypted with its own key', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockCopy(
      createSnapshot('instance', 'lc-snap', { encrypted: true, kmsKeyId: 'key-mine' }),
    );
    renderApp('/rds/snapshots/instances/lc-snap/copy');
    await user.type(
      await screen.findByRole('textbox', { name: 'New DB snapshot identifier' }),
      'lc-copy',
    );
    expect(screen.getByRole('checkbox', { name: /Enable encryption/ })).toBeDisabled();
    await waitFor(() =>
      expect(screen.getByRole('button', { name: /^AWS KMS key/ })).toHaveTextContent(
        'lc-rds-backups',
      ),
    );

    // Act
    await user.click(screen.getByRole('button', { name: 'Copy snapshot' }));

    // Assert
    await waitFor(() =>
      expect(getRequestBodies(fetchMock, 'POST', COPY_API)).toEqual([
        { targetSnapshotId: 'lc-copy', copyTags: false, kmsKeyId: KEY_ARN },
      ]),
    );
  });

  it('should say that aws/rds replaces the key of the source until a key is chosen', async () => {
    // Arrange
    const user = userEvent.setup();
    mockCopy(
      createSnapshot('instance', 'lc-snap', { encrypted: true, kmsKeyId: 'key-that-is-disabled' }),
    );
    renderApp('/rds/snapshots/instances/lc-snap/copy');

    // Act and assert
    const warning = await screen.findByText(/^The key of the source snapshot can't be used/);
    expect(screen.getByRole('button', { name: /^AWS KMS key/ })).toHaveTextContent(
      '(default) aws/rds',
    );
    await user.click(
      (await openSelect(user, /^AWS KMS key/)).getByRole('option', { name: /lc-rds-backups/ }),
    );
    expect(warning).not.toBeInTheDocument();
  });

  it('should send no key for an unencrypted copy', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockCopy();
    renderApp('/rds/snapshots/instances/lc-snap/copy');
    await user.type(
      await screen.findByRole('textbox', { name: 'New DB snapshot identifier' }),
      'lc-copy',
    );

    // Act
    await user.click(screen.getByRole('button', { name: 'Copy snapshot' }));

    // Assert
    await waitFor(() =>
      expect(getRequestBodies(fetchMock, 'POST', COPY_API)).toEqual([
        { targetSnapshotId: 'lc-copy', copyTags: false },
      ]),
    );
  });
});
