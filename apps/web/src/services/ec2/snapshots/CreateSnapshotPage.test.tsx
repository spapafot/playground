import { fireEvent, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { getRequestBodies, mockApi, renderApp } from '../../../test/test-utils';
import {
  INSTANCE_ID,
  SNAPSHOT_ID,
  VOLUME_ID,
  instanceOption,
  snapshot,
  volume,
} from '../volumes/ebs-test-data';
import { copySnapshotPath, createSnapshotPath } from './snapshots-routes';

function mockSnapshotApi() {
  return mockApi({
    '/api/ec2/volumes': { body: { volumes: [volume()] } },
    '/api/ec2/volumes/instance-options': { body: { instances: [instanceOption()] } },
    'POST /api/ec2/snapshots': { status: 201, body: { snapshots: [snapshot()] } },
    '/api/ec2/snapshots?scope=self': { body: { snapshots: [] } },
    [`/api/ec2/snapshots/${SNAPSHOT_ID}`]: {
      body: { snapshot: snapshot({ encrypted: true }) },
    },
    [`POST /api/ec2/snapshots/${SNAPSHOT_ID}/copy`]: {
      status: 201,
      body: { snapshotId: 'snap-0000000000000000c' },
    },
  });
}

describe('CreateSnapshotPage', () => {
  it('should snapshot the volume the link preselects', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockSnapshotApi();
    renderApp(createSnapshotPath({ volumeId: VOLUME_ID }));
    await waitFor(() => expect(screen.getByText(`${VOLUME_ID} (data)`)).toBeInTheDocument());
    fireEvent.change(screen.getByRole('textbox', { name: /Description/ }), {
      target: { value: 'nightly' },
    });

    // Act
    await user.click(screen.getByRole('button', { name: 'Create snapshot' }));

    // Assert
    expect(await screen.findByText(`Successfully created snapshot ${SNAPSHOT_ID}.`)).toBeVisible();
    expect(getRequestBodies(fetchMock, 'POST', '/api/ec2/snapshots')).toEqual([
      { resourceType: 'volume', volumeId: VOLUME_ID, description: 'nightly', tags: [] },
    ]);
  });

  it('should snapshot every volume of an instance without its root volume', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockSnapshotApi();
    renderApp(createSnapshotPath());
    await user.click(await screen.findByRole('radio', { name: /Instance/ }));

    // Act
    await user.click(await screen.findByRole('button', { name: /Instance ID/ }));
    await user.click(await screen.findByRole('option', { name: /i-00000000000000001 \(web\)/ }));
    await user.click(screen.getByRole('checkbox', { name: /Exclude root volume/ }));
    await user.click(screen.getByRole('button', { name: 'Create snapshot' }));

    // Assert
    await waitFor(() =>
      expect(getRequestBodies(fetchMock, 'POST', '/api/ec2/snapshots')).toEqual([
        {
          resourceType: 'instance',
          instanceId: INSTANCE_ID,
          excludeRootVolume: true,
          copyTagsFromSource: false,
          tags: [],
        },
      ]),
    );
  });

  it('should ask for a volume', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockSnapshotApi();
    renderApp(createSnapshotPath());

    // Act
    await user.click(await screen.findByRole('button', { name: 'Create snapshot' }));

    // Assert
    expect(screen.getByText('Choose a volume.')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', '/api/ec2/snapshots')).toEqual([]);
  });
});

describe('CopySnapshotPage', () => {
  it('should copy with the console description and keep an encrypted copy', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockSnapshotApi();
    renderApp(copySnapshotPath(SNAPSHOT_ID));
    const description = await screen.findByRole('textbox', { name: 'Description' });
    expect(description).toHaveValue(`[Copied ${SNAPSHOT_ID} from us-east-1] nightly`);
    expect(screen.getByRole('checkbox', { name: /Encrypt this snapshot/ })).toBeDisabled();

    // Act
    await user.click(screen.getByRole('button', { name: 'Copy snapshot' }));

    // Assert
    expect(
      await screen.findByText(
        `Successfully copied snapshot ${SNAPSHOT_ID} to snap-0000000000000000c.`,
      ),
    ).toBeVisible();
    expect(getRequestBodies(fetchMock, 'POST', `/api/ec2/snapshots/${SNAPSHOT_ID}/copy`)).toEqual([
      {
        description: `[Copied ${SNAPSHOT_ID} from us-east-1] nightly`,
        encrypted: true,
        tags: [],
      },
    ]);
  });
});
