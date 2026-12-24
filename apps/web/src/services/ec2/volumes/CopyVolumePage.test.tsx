import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { errorBody, getRequestBodies, mockApi, renderApp } from '../../../test/test-utils';
import { expectErrorInDialog } from '../components/ec2-component-test-utils';
import { ec2Paths } from '../ec2-paths';
import { VOLUME_ID, dataProtection, volume } from './ebs-test-data';

const COPY_ID = 'vol-0000000000000000c';
const VOLUME_URL = `/api/ec2/volumes/${VOLUME_ID}`;

function mockCopyApi(extraRoutes: Parameters<typeof mockApi>[0] = {}) {
  return mockApi({
    [VOLUME_URL]: { body: { volume: volume() } },
    [`${VOLUME_URL}/modifications`]: { body: { modifications: [] } },
    [`${VOLUME_URL}/auto-enable-io`]: { body: { autoEnableIo: false } },
    [`PUT ${VOLUME_URL}/auto-enable-io`]: { status: 204 },
    '/api/ec2/settings/data-protection': { body: { dataProtection: dataProtection() } },
    '/api/ec2/volumes': { body: { volumes: [] } },
    '/api/ec2/snapshots?scope=self': { body: { snapshots: [] } },
    [`POST ${VOLUME_URL}/copy`]: {
      status: 201,
      body: { volume: volume({ volumeId: COPY_ID }) },
    },
    ...extraRoutes,
  });
}

describe('CopyVolumePage', () => {
  it('should copy with the settings of the source volume and a larger size', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockCopyApi();
    renderApp(`${ec2Paths.volume(VOLUME_ID)}/copy`);
    const size = await screen.findByRole('spinbutton', { name: 'Size (GiB)' });

    // Act
    await user.clear(size);
    await user.type(size, '40');
    await user.click(screen.getByRole('button', { name: 'Copy volume' }));

    // Assert
    expect(
      await screen.findByText(`Successfully copied volume ${VOLUME_ID} to ${COPY_ID}.`),
    ).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', `${VOLUME_URL}/copy`)).toEqual([
      { volumeType: 'gp3', sizeGiB: 40, iops: 3000, throughput: 125, tags: [] },
    ]);
  });

  it('should refuse a size below the source volume size', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockCopyApi();
    renderApp(`${ec2Paths.volume(VOLUME_ID)}/copy`);
    const size = await screen.findByRole('spinbutton', { name: 'Size (GiB)' });

    // Act
    await user.clear(size);
    await user.type(size, '10');
    await user.click(screen.getByRole('button', { name: 'Copy volume' }));

    // Assert
    expect(
      screen.getByText('The size must be at least the source volume size of 20 GiB.'),
    ).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', `${VOLUME_URL}/copy`)).toEqual([]);
  });

  it('should show the not-found state', async () => {
    // Arrange
    mockApi({ [VOLUME_URL]: { status: 404, body: errorBody('NOT_FOUND', 'No volume') } });

    // Act
    renderApp(`${ec2Paths.volume(VOLUME_ID)}/copy`);

    // Assert
    expect(await screen.findByText('Volume not found')).toBeInTheDocument();
  });
});

describe('Manage auto-enabled I/O', () => {
  it('should turn auto-enabled I/O on', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockCopyApi();
    renderApp(ec2Paths.volume(VOLUME_ID));
    await user.click(await screen.findByRole('button', { name: 'Actions' }));
    await user.click(screen.getByRole('menuitem', { name: 'Manage auto-enabled I/O' }));
    const dialog = within(await screen.findByRole('dialog', { name: 'Manage auto-enabled I/O' }));

    // Act
    expect(await dialog.findByText(/the setting has no effect here/)).toBeInTheDocument();
    await user.click(await dialog.findByRole('checkbox', { name: 'Auto-enable volume I/O' }));
    await user.click(dialog.getByRole('button', { name: 'Save changes' }));

    // Assert
    await waitFor(() =>
      expect(getRequestBodies(fetchMock, 'PUT', `${VOLUME_URL}/auto-enable-io`)).toEqual([
        { autoEnableIo: true },
      ]),
    );
  });

  it('should say in the dialog why the setting was not saved', async () => {
    // Arrange
    const user = userEvent.setup();
    const message = 'The volume is being deleted.';
    mockCopyApi({
      [`PUT ${VOLUME_URL}/auto-enable-io`]: {
        status: 409,
        body: errorBody('IncorrectState', message),
      },
    });
    renderApp(ec2Paths.volume(VOLUME_ID));
    await user.click(await screen.findByRole('button', { name: 'Actions' }));
    await user.click(screen.getByRole('menuitem', { name: 'Manage auto-enabled I/O' }));

    // Act
    await user.click(await screen.findByRole('button', { name: 'Save changes' }));

    // Assert
    await expectErrorInDialog('Manage auto-enabled I/O', {
      header: `Failed to update auto-enabled I/O of volume ${VOLUME_ID}`,
      message,
    });
  });
});
