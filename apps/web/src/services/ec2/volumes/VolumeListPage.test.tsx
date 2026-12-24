import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { errorBody, getRequestBodies, mockApi, renderApp } from '../../../test/test-utils';
import { expectErrorInDialog } from '../components/ec2-component-test-utils';
import { ec2Paths } from '../ec2-paths';
import {
  ROOT_VOLUME_ID,
  VOLUME_ID,
  attachment,
  rootVolume,
  snapshot,
  volume,
} from './ebs-test-data';

const VOLUMES_PATH = '/api/ec2/volumes';
const OWN_SNAPSHOTS_PATH = '/api/ec2/snapshots?scope=self';

describe('VolumeListPage', () => {
  it('should list the volumes with their attached resources and status checks', async () => {
    // Arrange
    mockApi({
      [VOLUMES_PATH]: {
        body: {
          volumes: [
            volume({ state: 'in-use', attachments: [attachment()] }),
            rootVolume('terminated'),
          ],
        },
      },
      [OWN_SNAPSHOTS_PATH]: { body: { snapshots: [] } },
    });

    // Act
    renderApp(ec2Paths.volumes);

    // Assert
    expect(await screen.findByRole('link', { name: VOLUME_ID })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: /Volumes/ })).toHaveTextContent('(2)');
    const row = screen.getByRole('link', { name: VOLUME_ID }).closest('tr') as HTMLElement;
    expect(within(row).getByText(/: \/dev\/sdf \(attached\)/)).toHaveTextContent(
      'i-00000000000000001 (web): /dev/sdf (attached)',
    );
    expect(within(row).getByText('Okay')).toBeInTheDocument();
    expect(within(row).getByText('In-use')).toBeInTheDocument();
    expect(screen.getByText('Attached to a terminated instance')).toBeInTheDocument();
  });

  it('should show the console empty state', async () => {
    // Arrange
    mockApi({
      [VOLUMES_PATH]: { body: { volumes: [] } },
      [OWN_SNAPSHOTS_PATH]: { body: { snapshots: [] } },
    });

    // Act
    renderApp(ec2Paths.volumes);

    // Assert
    expect(
      await screen.findByText('You currently have no volumes in this region'),
    ).toBeInTheDocument();
  });

  it('should not offer to detach the root volume of a running instance', async () => {
    // Arrange
    const user = userEvent.setup();
    mockApi({
      [VOLUMES_PATH]: { body: { volumes: [rootVolume('running')] } },
      [OWN_SNAPSHOTS_PATH]: { body: { snapshots: [] } },
    });
    renderApp(ec2Paths.volumes);
    await user.click(await screen.findByRole('checkbox', { name: ROOT_VOLUME_ID }));

    // Act
    await user.click(screen.getByRole('button', { name: 'Actions' }));

    // Assert
    expect(screen.getByRole('menuitem', { name: /Detach volume/ })).toHaveAttribute(
      'aria-disabled',
      'true',
    );
    expect(screen.getByRole('menuitem', { name: /Force detach volume/ })).toHaveAttribute(
      'aria-disabled',
      'true',
    );
  });

  it('should detach the root volume of a terminated instance', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi({
      [VOLUMES_PATH]: { body: { volumes: [rootVolume('terminated')] } },
      [OWN_SNAPSHOTS_PATH]: { body: { snapshots: [] } },
      [`POST ${VOLUMES_PATH}/${ROOT_VOLUME_ID}/detach`]: { status: 204 },
    });
    renderApp(ec2Paths.volumes);
    await user.click(await screen.findByRole('checkbox', { name: ROOT_VOLUME_ID }));
    await user.click(screen.getByRole('button', { name: 'Actions' }));

    // Act
    await user.click(screen.getByRole('menuitem', { name: 'Detach volume' }));
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Detach' }));

    // Assert
    expect(
      await screen.findByText(`Successfully detached volume ${ROOT_VOLUME_ID}.`),
    ).toBeVisible();
    expect(getRequestBodies(fetchMock, 'POST', `${VOLUMES_PATH}/${ROOT_VOLUME_ID}/detach`)).toEqual(
      [{ force: false }],
    );
  });

  it('should say in the dialog why a volume was not detached', async () => {
    // Arrange
    const user = userEvent.setup();
    const message = `Volume ${ROOT_VOLUME_ID} is not attached.`;
    mockApi({
      [VOLUMES_PATH]: { body: { volumes: [rootVolume('terminated')] } },
      [OWN_SNAPSHOTS_PATH]: { body: { snapshots: [] } },
      [`POST ${VOLUMES_PATH}/${ROOT_VOLUME_ID}/detach`]: {
        status: 409,
        body: errorBody('IncorrectState', message),
      },
    });
    renderApp(ec2Paths.volumes);
    await user.click(await screen.findByRole('checkbox', { name: ROOT_VOLUME_ID }));
    await user.click(screen.getByRole('button', { name: 'Actions' }));
    await user.click(screen.getByRole('menuitem', { name: 'Force detach volume' }));

    // Act
    await user.click(
      within(screen.getByRole('dialog')).getByRole('button', { name: 'Force detach' }),
    );

    // Assert
    await expectErrorInDialog('Force detach volume', {
      header: `Failed to detach volume ${ROOT_VOLUME_ID}`,
      message,
    });
  });

  it('should delete the selected volume after the typed confirmation', async () => {
    // Arrange
    const user = userEvent.setup();
    let isDeleted = false;
    const fetchMock = mockApi({
      [VOLUMES_PATH]: () => ({ body: { volumes: isDeleted ? [] : [volume()] } }),
      [OWN_SNAPSHOTS_PATH]: { body: { snapshots: [] } },
      [`DELETE ${VOLUMES_PATH}/${VOLUME_ID}`]: () => {
        isDeleted = true;
        return { status: 204 };
      },
    });
    renderApp(ec2Paths.volumes);
    await user.click(await screen.findByRole('checkbox', { name: VOLUME_ID }));
    await user.click(screen.getByRole('button', { name: 'Actions' }));
    await user.click(screen.getByRole('menuitem', { name: 'Delete volume' }));
    const dialog = screen.getByRole('dialog');

    // Act
    await user.type(within(dialog).getByRole('textbox'), 'delete');
    await user.click(within(dialog).getByRole('button', { name: 'Delete' }));

    // Assert
    expect(await screen.findByText(`Successfully deleted volume ${VOLUME_ID}.`)).toBeVisible();
    expect(fetchMock).toHaveBeenCalledWith(
      `${VOLUMES_PATH}/${VOLUME_ID}`,
      expect.objectContaining({ method: 'DELETE' }),
    );
  });

  it('should report a volume that is still attached', async () => {
    // Arrange
    const user = userEvent.setup();
    mockApi({
      [VOLUMES_PATH]: {
        body: { volumes: [volume({ state: 'in-use', attachments: [attachment()] })] },
      },
      [OWN_SNAPSHOTS_PATH]: { body: { snapshots: [] } },
      [`DELETE ${VOLUMES_PATH}/${VOLUME_ID}`]: {
        status: 409,
        body: {
          error: { code: 'VolumeInUse', message: `Volume ${VOLUME_ID} is currently attached.` },
        },
      },
    });
    renderApp(ec2Paths.volumes);
    await user.click(await screen.findByRole('checkbox', { name: VOLUME_ID }));
    await user.click(screen.getByRole('button', { name: 'Actions' }));
    await user.click(screen.getByRole('menuitem', { name: 'Delete volume' }));
    const dialog = screen.getByRole('dialog');

    // Act
    await user.type(within(dialog).getByRole('textbox'), 'delete');
    await user.click(within(dialog).getByRole('button', { name: 'Delete' }));

    // Assert
    expect(await screen.findByText(`Volume ${VOLUME_ID} is currently attached.`)).toBeVisible();
  });

  it('should count the volumes backed up in the last 24 hours in the split panel', async () => {
    // Arrange
    const user = userEvent.setup();
    mockApi({
      [VOLUMES_PATH]: { body: { volumes: [volume(), rootVolume('running')] } },
      [OWN_SNAPSHOTS_PATH]: { body: { snapshots: [snapshot()] } },
    });
    renderApp(ec2Paths.volumes);
    await screen.findByRole('link', { name: VOLUME_ID });

    // Act
    const [openButton] = screen.getAllByRole('button', { name: 'Open panel', hidden: true });
    await user.click(openButton as HTMLElement);

    // Assert
    expect(
      await screen.findByText('Fault tolerance for all volumes in this Region'),
    ).toBeInTheDocument();
    await waitFor(() => expect(screen.getByText('1 / 2')).toBeInTheDocument());
  });
});
