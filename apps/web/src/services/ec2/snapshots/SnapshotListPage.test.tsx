import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { mockApi, renderApp } from '../../../test/test-utils';
import { ec2Paths } from '../ec2-paths';
import { SNAPSHOT_ID, snapshot } from '../volumes/ebs-test-data';

const AMAZON_SNAPSHOT_ID = 'snap-00000000000000011';

describe('SnapshotListPage', () => {
  it('should list the own snapshots with the console progress text', async () => {
    // Arrange
    mockApi({ '/api/ec2/snapshots?scope=self': { body: { snapshots: [snapshot()] } } });

    // Act
    renderApp(ec2Paths.snapshots);

    // Assert
    const link = await screen.findByRole('link', { name: SNAPSHOT_ID });
    const row = link.closest('tr') as HTMLElement;
    expect(within(row).getByText('Available (100%)')).toBeInTheDocument();
    expect(within(row).getByText('Completed')).toBeInTheDocument();
    expect(within(row).getByText('Standard')).toBeInTheDocument();
    expect(within(row).getAllByText('20 GiB')).toHaveLength(2);
  });

  it('should show the console empty state', async () => {
    // Arrange
    mockApi({ '/api/ec2/snapshots?scope=self': { body: { snapshots: [] } } });

    // Act
    renderApp(ec2Paths.snapshots);

    // Assert
    expect(
      await screen.findByText('You currently have no snapshots in this Region.'),
    ).toBeInTheDocument();
  });

  it('should delete the selected snapshot after the typed confirmation', async () => {
    // Arrange
    const user = userEvent.setup();
    let isDeleted = false;
    mockApi({
      '/api/ec2/snapshots?scope=self': () => ({
        body: { snapshots: isDeleted ? [] : [snapshot()] },
      }),
      [`DELETE /api/ec2/snapshots/${SNAPSHOT_ID}`]: () => {
        isDeleted = true;
        return { status: 204 };
      },
    });
    renderApp(ec2Paths.snapshots);
    await user.click(await screen.findByRole('checkbox', { name: SNAPSHOT_ID }));
    await user.click(screen.getByRole('button', { name: 'Actions' }));
    await user.click(screen.getByRole('menuitem', { name: 'Delete snapshot' }));
    const dialog = within(screen.getByRole('dialog', { name: 'Delete snapshot' }));

    // Act
    await user.type(dialog.getByRole('textbox'), 'delete');
    await user.click(dialog.getByRole('button', { name: 'Delete' }));

    // Assert
    expect(await screen.findByText(`Successfully deleted snapshot ${SNAPSHOT_ID}.`)).toBeVisible();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it("should list Amazon's snapshots as public and keep them read-only", async () => {
    // Arrange
    const user = userEvent.setup();
    mockApi({
      '/api/ec2/snapshots?scope=self': { body: { snapshots: [] } },
      '/api/ec2/snapshots?scope=public': {
        body: {
          snapshots: [
            snapshot({
              snapshotId: AMAZON_SNAPSHOT_ID,
              name: null,
              ownerAlias: 'amazon',
              volumeId: 'vol-ffffffff',
            }),
          ],
        },
      },
    });
    renderApp(ec2Paths.snapshots);
    await screen.findByText('You currently have no snapshots in this Region.');

    // Act
    await user.click(screen.getByRole('button', { name: /Snapshot scope/ }));
    await user.click(screen.getByRole('option', { name: 'Public snapshots' }));
    await user.click(await screen.findByRole('checkbox', { name: AMAZON_SNAPSHOT_ID }));
    await user.click(screen.getByRole('button', { name: 'Actions' }));

    // Assert
    expect(screen.getByRole('menuitem', { name: /Delete snapshot/ })).toHaveAttribute(
      'aria-disabled',
      'true',
    );
    await waitFor(() =>
      expect(screen.getByRole('menuitem', { name: 'Copy snapshot' })).not.toHaveAttribute(
        'aria-disabled',
        'true',
      ),
    );
  });
});
