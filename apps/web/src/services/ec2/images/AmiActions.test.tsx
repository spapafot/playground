import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import {
  errorBody,
  expectErrorInDialog,
  getRequestBodies,
  mockApi,
  renderApp,
} from '../../../test/test-utils';
import { ec2Paths } from '../ec2-paths';
import { image } from '../volumes/ebs-test-data';
import type { ImageSummary } from './images-types';

const OWN_IMAGE_ID = 'ami-0000001003a3afb20';
const OWN_SNAPSHOT_ID = 'snap-000000000000002d2';
const AMAZON_IMAGE_ID = 'ami-0000000000000004c';
const COPY_ID = 'ami-0000001003a3afb21';
const ORGANIZATION_ARN = 'arn:aws:organizations::111122223333:organization/o-abcdefghij';
const SHARED_ACCOUNT = '111122223333';

type User = ReturnType<typeof userEvent.setup>;

function ownImage(overrides: Partial<ImageSummary> = {}): ImageSummary {
  return image({
    imageId: OWN_IMAGE_ID,
    name: 'web-image',
    nameTag: 'web',
    description: 'Web server',
    ownerId: '000000000000',
    ownerAlias: null,
    imageLocation: '000000000000/web-image',
    public: false,
    creationDate: '2026-12-08T18:06:20.138Z',
    blockDevices: [
      {
        deviceName: '/dev/xvda',
        snapshotId: OWN_SNAPSHOT_ID,
        volumeSizeGiB: 8,
        volumeType: 'gp3',
        deleteOnTermination: true,
        encrypted: false,
        virtualName: null,
      },
    ],
    tags: [{ key: 'Name', value: 'web' }],
    ...overrides,
  });
}

function mockImagesApi(extraRoutes: Parameters<typeof mockApi>[0] = {}) {
  let isDeregistered = false;
  return mockApi({
    '/api/ec2/images?scope=self': () => ({ body: { images: isDeregistered ? [] : [ownImage()] } }),
    '/api/ec2/images?scope=public': { body: { images: [image()] } },
    [`/api/ec2/images/${OWN_IMAGE_ID}`]: { body: { image: ownImage() } },
    [`/api/ec2/images/${AMAZON_IMAGE_ID}`]: { body: { image: image() } },
    [`DELETE /api/ec2/images/${OWN_IMAGE_ID}?deleteSnapshots=true`]: () => {
      isDeregistered = true;
      return {
        body: { deletedSnapshots: [{ snapshotId: OWN_SNAPSHOT_ID, returnCode: 'success' }] },
      };
    },
    [`DELETE /api/ec2/images/${OWN_IMAGE_ID}?deleteSnapshots=false`]: {
      body: { deletedSnapshots: [] },
    },
    [`POST /api/ec2/images/${OWN_IMAGE_ID}/copy`]: { status: 201, body: { imageId: COPY_ID } },
    [`GET /api/ec2/images/${OWN_IMAGE_ID}/launch-permissions`]: {
      body: {
        launchPermissions: {
          public: false,
          accountIds: [SHARED_ACCOUNT],
          organizationArns: [ORGANIZATION_ARN],
        },
      },
    },
    [`PUT /api/ec2/images/${OWN_IMAGE_ID}/launch-permissions`]: { status: 204 },
    [`PUT /api/ec2/images/${OWN_IMAGE_ID}/deprecation`]: { status: 204 },
    ...extraRoutes,
  });
}

async function selectRow(user: User, imageId: string): Promise<void> {
  const row = (await screen.findByRole('link', { name: imageId })).closest('tr') as HTMLElement;
  await user.click(within(row).getByRole('radio'));
}

async function chooseAction(user: User, text: string): Promise<void> {
  await user.click(screen.getByRole('button', { name: 'Actions' }));
  await user.click(screen.getByRole('menuitem', { name: text }));
}

describe('AMI actions', () => {
  it('should deregister an own AMI and delete its snapshot when asked', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockImagesApi();
    renderApp(ec2Paths.amis);
    await selectRow(user, OWN_IMAGE_ID);
    await chooseAction(user, 'Deregister AMI');
    const dialog = await screen.findByRole('dialog');

    // Act
    await user.click(within(dialog).getByRole('checkbox', { name: /Delete associated snapshots/ }));
    await user.type(within(dialog).getByPlaceholderText('deregister'), 'deregister');
    await user.click(within(dialog).getByRole('button', { name: 'Deregister AMI' }));

    // Assert
    expect(
      await screen.findByText(
        `Successfully deregistered AMI ${OWN_IMAGE_ID} and deleted snapshot ${OWN_SNAPSHOT_ID}.`,
      ),
    ).toBeInTheDocument();
    expect(
      fetchMock.mock.calls.some(
        ([input, init]) =>
          String(input) === `/api/ec2/images/${OWN_IMAGE_ID}?deleteSnapshots=true` &&
          (init as RequestInit | undefined)?.method === 'DELETE',
      ),
    ).toBe(true);
  });

  it('should show in the dialog why the AMI was not deregistered', async () => {
    // Arrange
    const user = userEvent.setup();
    const message = 'The image is managed by another service.';
    mockImagesApi({
      [`DELETE /api/ec2/images/${OWN_IMAGE_ID}?deleteSnapshots=true`]: {
        status: 400,
        body: errorBody('OperationNotPermitted', message),
      },
    });
    renderApp(ec2Paths.amis);
    await selectRow(user, OWN_IMAGE_ID);
    await chooseAction(user, 'Deregister AMI');
    const dialog = within(await screen.findByRole('dialog', { name: 'Deregister AMI' }));
    await user.click(dialog.getByRole('checkbox', { name: /Delete associated snapshots/ }));
    await user.type(dialog.getByPlaceholderText('deregister'), 'deregister');

    // Act
    await user.click(dialog.getByRole('button', { name: 'Deregister AMI' }));

    // Assert
    await expectErrorInDialog('Deregister AMI', {
      header: `Failed to deregister AMI ${OWN_IMAGE_ID}`,
      message,
    });
    expect(dialog.getByRole('checkbox', { name: /Delete associated snapshots/ })).toBeChecked();
  });

  it('should ask for a time in the future, then deprecate the AMI in UTC', async () => {
    // Arrange
    const user = userEvent.setup();
    const path = `/api/ec2/images/${OWN_IMAGE_ID}/deprecation`;
    const fetchMock = mockImagesApi();
    const nextYear = new Date().getUTCFullYear() + 1;
    renderApp(ec2Paths.amis);
    await selectRow(user, OWN_IMAGE_ID);
    await chooseAction(user, 'Manage AMI deprecation');
    const dialog = within(await screen.findByRole('dialog', { name: 'Manage AMI deprecation' }));
    await user.click(dialog.getByRole('checkbox', { name: /Enable/ }));
    const typeInto = (name: string, value: string) =>
      fireEvent.change(dialog.getByLabelText(name), { target: { value } });
    typeInto('Deprecation date and time: date', '2020/01/08');
    typeInto('Deprecation date and time: time', '10:00:00');
    await user.click(dialog.getByRole('button', { name: 'Save' }));
    expect(dialog.getByText('Enter a date and time in the future.')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'PUT', path)).toEqual([]);

    // Act
    typeInto('Deprecation date and time: date', `${nextYear}/01/08`);
    await user.click(dialog.getByRole('button', { name: 'Save' }));

    // Assert
    expect(
      await screen.findByText(`Successfully set the deprecation time of AMI ${OWN_IMAGE_ID}.`),
    ).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'PUT', path)).toEqual([
      { deprecateAt: `${nextYear}-01-08T10:00:00Z` },
    ]);
  });

  it('should disable the deprecation when Enable is cleared', async () => {
    // Arrange
    const user = userEvent.setup();
    const path = `/api/ec2/images/${OWN_IMAGE_ID}/deprecation`;
    const deprecated = ownImage({ deprecationTime: '2030-01-08T10:00:00Z' });
    const fetchMock = mockApi({
      [`/api/ec2/images/${OWN_IMAGE_ID}`]: { body: { image: deprecated } },
      [`PUT ${path}`]: { status: 204 },
    });
    renderApp(ec2Paths.ami(OWN_IMAGE_ID));
    await screen.findByRole('heading', { level: 1, name: OWN_IMAGE_ID });
    await chooseAction(user, 'Manage AMI deprecation');
    const dialog = within(await screen.findByRole('dialog', { name: 'Manage AMI deprecation' }));
    expect(dialog.getByLabelText('Deprecation date and time: time')).toHaveValue('10:00:00');

    // Act
    await user.click(dialog.getByRole('checkbox', { name: /Enable/ }));
    await user.click(dialog.getByRole('button', { name: 'Save' }));

    // Assert
    expect(
      await screen.findByText(`Successfully disabled the deprecation of AMI ${OWN_IMAGE_ID}.`),
    ).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'PUT', path)).toEqual([{ deprecateAt: null }]);
  });

  it('should disable an own AMI, which then leaves the list of the owned ones', async () => {
    // Arrange
    const user = userEvent.setup();
    const path = `/api/ec2/images/${OWN_IMAGE_ID}/state`;
    let isDisabled = false;
    const fetchMock = mockImagesApi({
      '/api/ec2/images?scope=self': () => ({ body: { images: isDisabled ? [] : [ownImage()] } }),
      '/api/ec2/images?scope=disabled': () => ({
        body: { images: isDisabled ? [ownImage({ state: 'disabled' })] : [] },
      }),
      [`PUT ${path}`]: () => {
        isDisabled = true;
        return { status: 204 };
      },
    });
    renderApp(ec2Paths.amis);
    await selectRow(user, OWN_IMAGE_ID);
    await chooseAction(user, 'Disable AMI');
    const dialog = within(await screen.findByRole('dialog', { name: 'Disable AMI' }));
    expect(
      dialog.getByText(/Accounts that the AMI is shared with lose their access/),
    ).toBeVisible();

    // Act
    await user.click(dialog.getByRole('button', { name: 'Disable AMI' }));

    // Assert
    expect(
      await screen.findByText(`Successfully disabled AMI ${OWN_IMAGE_ID}.`),
    ).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'PUT', path)).toEqual([{ enabled: false }]);
    expect(await screen.findByText("You don't own any AMIs in this Region.")).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /AMI scope/ }));
    await user.click(screen.getByRole('option', { name: 'Disabled images' }));
    const row = (await screen.findByRole('link', { name: OWN_IMAGE_ID })).closest('tr');
    expect(within(row as HTMLElement).getByText('Disabled')).toBeInTheDocument();
  });

  it('should offer a disabled AMI for enabling only, not for a launch or sharing', async () => {
    // Arrange
    const user = userEvent.setup();
    const path = `/api/ec2/images/${OWN_IMAGE_ID}/state`;
    let isDisabled = true;
    const fetchMock = mockApi({
      [`/api/ec2/images/${OWN_IMAGE_ID}`]: () => ({
        body: { image: ownImage({ state: isDisabled ? 'disabled' : 'available' }) },
      }),
      [`PUT ${path}`]: () => {
        isDisabled = false;
        return { status: 204 };
      },
    });
    renderApp(ec2Paths.ami(OWN_IMAGE_ID));
    await screen.findByRole('heading', { level: 1, name: OWN_IMAGE_ID });
    const launch = screen.getByRole('button', { name: 'Launch instance from AMI' });
    expect(launch).toHaveAttribute('aria-disabled', 'true');
    await user.click(screen.getByRole('button', { name: 'Actions' }));
    for (const name of [/Edit AMI permissions/, /Disable AMI/]) {
      expect(screen.getByRole('menuitem', { name })).toHaveAttribute('aria-disabled', 'true');
    }

    // Act
    await user.click(screen.getByRole('menuitem', { name: 'Enable AMI' }));
    const dialog = within(await screen.findByRole('dialog', { name: 'Enable AMI' }));
    await user.click(dialog.getByRole('button', { name: 'Enable AMI' }));

    // Assert
    expect(
      await screen.findByText(`Successfully enabled AMI ${OWN_IMAGE_ID}.`),
    ).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'PUT', path)).toEqual([{ enabled: true }]);
    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Launch instance from AMI' })).toBeEnabled(),
    );
  });

  it('should show in the dialog why the AMI was not disabled', async () => {
    // Arrange
    const user = userEvent.setup();
    const message = 'The image is used by another service.';
    mockImagesApi({
      [`PUT /api/ec2/images/${OWN_IMAGE_ID}/state`]: {
        status: 400,
        body: errorBody('OperationNotPermitted', message),
      },
    });
    renderApp(ec2Paths.amis);
    await selectRow(user, OWN_IMAGE_ID);
    await chooseAction(user, 'Disable AMI');
    const dialog = within(await screen.findByRole('dialog', { name: 'Disable AMI' }));

    // Act
    await user.click(dialog.getByRole('button', { name: 'Disable AMI' }));

    // Assert
    await expectErrorInDialog('Disable AMI', {
      header: `Failed to disable AMI ${OWN_IMAGE_ID}`,
      message,
    });
  });

  it('should keep the Amazon AMIs read-only except for Copy AMI', async () => {
    // Arrange
    const user = userEvent.setup();
    mockImagesApi();
    renderApp(ec2Paths.amis);
    await user.click(await screen.findByRole('button', { name: /AMI scope/ }));
    await user.click(screen.getByRole('option', { name: 'Public images' }));
    await selectRow(user, AMAZON_IMAGE_ID);

    // Act
    await user.click(screen.getByRole('button', { name: 'Actions' }));

    // Assert
    expect(screen.getByRole('menuitem', { name: /Deregister AMI/ })).toHaveAttribute(
      'aria-disabled',
      'true',
    );
    expect(screen.getByRole('menuitem', { name: /Manage tags/ })).toHaveAttribute(
      'aria-disabled',
      'true',
    );
    expect(screen.getByRole('menuitem', { name: 'Copy AMI' })).not.toHaveAttribute(
      'aria-disabled',
      'true',
    );
  });

  it('should save the tags of an own AMI from its detail page', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi({
      [`/api/ec2/images/${OWN_IMAGE_ID}`]: { body: { image: ownImage() } },
      [`PUT /api/ec2/tags/${OWN_IMAGE_ID}`]: { status: 204 },
    });
    renderApp(ec2Paths.ami(OWN_IMAGE_ID));
    await user.click(await screen.findByRole('button', { name: 'Manage tags' }));
    const dialog = await screen.findByRole('dialog');

    // Act
    fireEvent.change(within(dialog).getByDisplayValue('web'), { target: { value: 'api' } });
    await user.click(within(dialog).getByRole('button', { name: 'Save' }));

    // Assert
    await waitFor(() =>
      expect(getRequestBodies(fetchMock, 'PUT', `/api/ec2/tags/${OWN_IMAGE_ID}`)).toEqual([
        {
          loaded: [{ key: 'Name', value: 'web' }],
          tags: [{ key: 'Name', value: 'api' }],
        },
      ]),
    );
  });
});

describe('CopyAmiPage', () => {
  it('should copy the AMI with a free name and the console description', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockImagesApi();
    renderApp(ec2Paths.copyAmi(OWN_IMAGE_ID));
    await screen.findByRole('heading', { level: 1, name: 'Copy AMI' });

    // Act
    await user.click(screen.getByRole('checkbox', { name: /Copy tags from source AMI/ }));
    await user.click(screen.getByRole('button', { name: 'Copy AMI' }));

    // Assert
    expect(
      await screen.findByText(`Successfully started copying AMI ${OWN_IMAGE_ID} to ${COPY_ID}.`),
    ).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', `/api/ec2/images/${OWN_IMAGE_ID}/copy`)).toEqual([
      {
        name: 'web-image-copy',
        description: `[Copied ${OWN_IMAGE_ID} from us-east-1] Web server`,
        copyTags: true,
        tags: [],
      },
    ]);
  });

  it('should refuse a name with characters EC2 does not allow', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockImagesApi();
    renderApp(ec2Paths.copyAmi(OWN_IMAGE_ID));
    const name = await screen.findByRole('textbox', { name: 'AMI copy name' });

    // Act
    fireEvent.change(name, { target: { value: 'web#copy' } });
    await user.click(screen.getByRole('button', { name: 'Copy AMI' }));

    // Assert
    expect(
      screen.getByText(
        "The name can contain only letters, numbers, spaces and ( ) [ ] . / - ' @ _",
      ),
    ).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', `/api/ec2/images/${OWN_IMAGE_ID}/copy`)).toEqual([]);
  });
});

describe('Deregister AMI with a snapshot that stays', () => {
  it('should say that another AMI uses the snapshot', async () => {
    // Arrange
    const user = userEvent.setup();
    mockApi({
      '/api/ec2/images?scope=self': { body: { images: [ownImage()] } },
      [`DELETE /api/ec2/images/${OWN_IMAGE_ID}?deleteSnapshots=true`]: {
        body: { deletedSnapshots: [{ snapshotId: OWN_SNAPSHOT_ID, returnCode: 'skipped' }] },
      },
    });
    renderApp(ec2Paths.amis);
    await selectRow(user, OWN_IMAGE_ID);
    await chooseAction(user, 'Deregister AMI');

    // Act
    await user.click(screen.getByRole('checkbox', { name: /Delete associated snapshots/ }));
    await user.type(screen.getByPlaceholderText('deregister'), 'deregister');
    await user.click(screen.getByRole('button', { name: 'Deregister AMI' }));

    // Assert
    expect(
      await screen.findByText(
        `Snapshot ${OWN_SNAPSHOT_ID} was not deleted because another AMI uses it.`,
      ),
    ).toBeInTheDocument();
  });
});

describe('EditAmiPermissionsPage', () => {
  it('should make the AMI public and share it with one more account', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockImagesApi();
    renderApp(ec2Paths.amiPermissions(OWN_IMAGE_ID));
    await screen.findByDisplayValue(SHARED_ACCOUNT);

    // Act
    await user.click(screen.getByRole('radio', { name: /Public/ }));
    await user.click(screen.getByRole('button', { name: 'Add account ID' }));
    const inputs = screen.getAllByPlaceholderText('123456789012');
    fireEvent.change(inputs[1] as HTMLElement, { target: { value: '444455556666' } });
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    // Assert
    expect(
      await screen.findByText(`Successfully updated the permissions of AMI ${OWN_IMAGE_ID}.`),
    ).toBeInTheDocument();
    expect(
      getRequestBodies(fetchMock, 'PUT', `/api/ec2/images/${OWN_IMAGE_ID}/launch-permissions`),
    ).toEqual([
      {
        loaded: { public: false, accountIds: [SHARED_ACCOUNT] },
        public: true,
        accountIds: [SHARED_ACCOUNT, '444455556666'],
      },
    ]);
  });

  it('should tell which organizations can launch the AMI too', async () => {
    // Arrange
    mockImagesApi();

    // Act
    renderApp(ec2Paths.amiPermissions(OWN_IMAGE_ID));

    // Assert
    expect(
      await screen.findByText(
        `Organizations or organizational units can launch instances from this AMI too, and keep their access when you save: ${ORGANIZATION_ARN}`,
      ),
    ).toBeInTheDocument();
  });

  it('should refuse an account ID that is not 12 digits', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockImagesApi();
    renderApp(ec2Paths.amiPermissions(OWN_IMAGE_ID));
    const input = await screen.findByDisplayValue(SHARED_ACCOUNT);

    // Act
    fireEvent.change(input, { target: { value: '1111-2222-3333' } });
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    // Assert
    expect(
      screen.getByText('Enter a 12-digit AWS account ID without hyphens.'),
    ).toBeInTheDocument();
    expect(
      getRequestBodies(fetchMock, 'PUT', `/api/ec2/images/${OWN_IMAGE_ID}/launch-permissions`),
    ).toEqual([]);
  });
});
