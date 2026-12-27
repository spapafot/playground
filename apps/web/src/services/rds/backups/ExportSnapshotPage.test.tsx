import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import {
  errorBody,
  getRequestBodies,
  lateRoute,
  mockApi,
  renderApp,
} from '../../../test/test-utils';
import {
  API,
  createExportTask,
  createSnapshot,
  KEY_ARN,
  KMS_KEYS,
  openSelect,
  ROLE_ARN,
} from './backups-test-data';

const PAGE = '/rds/snapshots/instances/lc-snap/export';
const NEW_KEY = {
  id: 'key-new',
  arn: 'arn:aws:kms:us-east-1:000000000000:key/key-new',
  aliases: ['alias/lc-new-key'],
  description: null,
  keyManager: 'CUSTOMER',
  createdAt: null,
};

type User = ReturnType<typeof userEvent.setup>;

function mockExport(
  routes: Parameters<typeof mockApi>[0] = {},
  snapshot = createSnapshot('instance', 'lc-snap'),
) {
  let keys = KMS_KEYS;
  return {
    snapshot,
    fetchMock: mockApi({
      [API.snapshot('instance', 'lc-snap')]: { body: { snapshot } },
      [API.kmsKeys]: () => ({ body: { keys } }),
      [`POST ${API.kmsKeys}`]: () => {
        keys = [...KMS_KEYS, NEW_KEY];
        return { status: 201, body: { key: NEW_KEY } };
      },
      [API.buckets]: { body: { buckets: [{ name: 'lc-bucket', createdAt: null }] } },
      [API.serviceRoles]: {
        body: {
          roles: [
            {
              name: 'lc-rds-backups-role',
              arn: ROLE_ARN,
              servicePrincipals: ['export.rds.amazonaws.com'],
              createdAt: null,
            },
          ],
        },
      },
      [`POST ${API.serviceRoles}`]: {
        status: 201,
        body: {
          role: {
            name: 'lc-new-role',
            arn: 'arn:aws:iam::000000000000:role/lc-new-role',
            servicePrincipals: ['export.rds.amazonaws.com'],
            createdAt: null,
          },
        },
      },
      [`POST ${API.exportTasks}`]: {
        status: 201,
        body: { exportTask: createExportTask('lc-export', { status: 'STARTING' }) },
      },
      [API.exportTasks]: { body: { exportTasks: [] } },
      ...routes,
    }),
  };
}

async function fillIdentifierAndBucket(user: User, uri = 's3://lc-bucket/exports/daily/') {
  await user.type(await screen.findByRole('textbox', { name: 'Export identifier' }), 'lc-export');
  await user.type(screen.getByRole('textbox', { name: 'S3 bucket' }), uri);
}

describe('ExportSnapshotPage', () => {
  it('should create the role for the bucket, then export the chosen tables', async () => {
    // Arrange
    const user = userEvent.setup();
    const { snapshot, fetchMock } = mockExport();
    renderApp(PAGE);
    await fillIdentifierAndBucket(user);
    await user.click(screen.getByRole('radio', { name: /Partial/ }));
    await user.type(
      screen.getByRole('textbox', { name: 'Identifiers' }),
      'postgres  postgres.public.orders',
    );
    const roleName = screen.getByRole('textbox', { name: 'Service role name' });
    await user.clear(roleName);
    await user.type(roleName, 'lc-new-role');
    await user.click(
      (await openSelect(user, /^AWS KMS key/)).getByRole('option', { name: /lc-rds-backups/ }),
    );

    // Act
    await user.click(screen.getByRole('button', { name: 'Export to Amazon S3' }));

    // Assert
    expect(await screen.findByText('Successfully started export task lc-export.')).toBeVisible();
    expect(getRequestBodies(fetchMock, 'POST', API.serviceRoles)).toEqual([
      { roleName: 'lc-new-role', bucketName: 'lc-bucket' },
    ]);
    expect(getRequestBodies(fetchMock, 'POST', API.exportTasks)).toEqual([
      {
        exportTaskId: 'lc-export',
        sourceArn: snapshot.arn,
        s3Bucket: 'lc-bucket',
        s3Prefix: 'exports/daily',
        iamRoleArn: 'arn:aws:iam::000000000000:role/lc-new-role',
        kmsKeyId: KEY_ARN,
        exportOnly: ['postgres', 'postgres.public.orders'],
      },
    ]);
  });

  it('should not name schemas in the partial export of a MySQL snapshot', async () => {
    // Arrange
    const user = userEvent.setup();
    mockExport({}, createSnapshot('instance', 'lc-snap', { engine: 'mysql' }));
    renderApp(PAGE);

    // Act
    await user.click(await screen.findByRole('radio', { name: /Partial/ }));

    // Assert
    expect(screen.getByRole('textbox', { name: 'Identifiers' })).toHaveAccessibleDescription(
      /as database\[\.table\]\./,
    );
    expect(screen.queryByText(/schema/)).toBeNull();
  });

  it('should delete the new role again when the export is refused, and try with it once more', async () => {
    // Arrange
    const user = userEvent.setup();
    const { fetchMock } = mockExport({
      [`POST ${API.exportTasks}`]: { status: 400, body: errorBody('Refused', 'The key is off.') },
      [`DELETE ${API.serviceRoles}/lc-new-role`]: { status: 204 },
    });
    renderApp(PAGE);
    await fillIdentifierAndBucket(user);
    await user.click(
      (await openSelect(user, /^AWS KMS key/)).getByRole('option', { name: /lc-rds-backups/ }),
    );
    const save = screen.getByRole('button', { name: 'Export to Amazon S3' });

    // Act
    await user.click(save);
    await waitFor(() =>
      expect(getRequestBodies(fetchMock, 'DELETE', `${API.serviceRoles}/lc-new-role`)).toHaveLength(
        1,
      ),
    );
    await screen.findByText(/The key is off\./);
    await user.click(save);

    // Assert
    await waitFor(() =>
      expect(getRequestBodies(fetchMock, 'POST', API.serviceRoles)).toHaveLength(2),
    );
    expect(screen.getByRole('radio', { name: 'Create and use a new service role' })).toBeChecked();
  });

  it('should create one key when Enter is pressed twice', async () => {
    // Arrange
    const user = userEvent.setup();
    const { fetchMock } = mockExport({
      [`POST ${API.kmsKeys}`]: lateRoute({ status: 201, body: { key: NEW_KEY } }),
    });
    renderApp(PAGE);
    await user.click(await screen.findByRole('button', { name: 'Create an AWS KMS key' }));
    const dialog = await screen.findByRole('dialog', { name: 'Create an AWS KMS key' });

    // Act
    await user.type(within(dialog).getByRole('textbox', { name: 'Alias' }), '{Enter}{Enter}');

    // Assert
    await waitFor(() => expect(dialog).not.toBeInTheDocument());
    expect(getRequestBodies(fetchMock, 'POST', API.kmsKeys)).toEqual([{}]);
    // Enter in the dialog must not submit the form under it
    expect(screen.queryByText('Enter an export identifier.')).toBeNull();
  });

  it('should create one key when two Enter presses come before the next render', async () => {
    // Arrange
    const user = userEvent.setup();
    const { fetchMock } = mockExport({
      [`POST ${API.kmsKeys}`]: lateRoute({ status: 201, body: { key: NEW_KEY } }),
    });
    renderApp(PAGE);
    await user.click(await screen.findByRole('button', { name: 'Create an AWS KMS key' }));
    const dialog = await screen.findByRole('dialog', { name: 'Create an AWS KMS key' });
    const form = dialog.querySelector('form')!;

    // Act
    act(() => {
      form.requestSubmit();
      form.requestSubmit();
    });

    // Assert
    await waitFor(() => expect(dialog).not.toBeInTheDocument());
    expect(getRequestBodies(fetchMock, 'POST', API.kmsKeys)).toEqual([{}]);
  });

  it('should offer only customer managed keys and create one in place', async () => {
    // Arrange
    const user = userEvent.setup();
    const { fetchMock } = mockExport();
    renderApp(PAGE);
    await fillIdentifierAndBucket(user, 's3://lc-bucket');
    await user.click(screen.getByRole('radio', { name: 'Use an existing service role' }));
    await user.click(
      (await openSelect(user, /^Service role/)).getByRole('option', {
        name: /lc-rds-backups-role/,
      }),
    );
    const keyOptions = await openSelect(user, /^AWS KMS key/);
    expect(keyOptions.queryByRole('option', { name: /aws\/rds/ })).toBeNull();
    await user.keyboard('{Escape}');
    await user.click(screen.getByRole('button', { name: 'Create an AWS KMS key' }));
    const dialog = within(await screen.findByRole('dialog', { name: 'Create an AWS KMS key' }));
    await user.type(dialog.getByRole('textbox', { name: 'Alias' }), 'lc-new-key');
    await user.click(dialog.getByRole('button', { name: 'Create key' }));
    await waitFor(() =>
      expect(screen.getByRole('button', { name: /^AWS KMS key/ })).toHaveTextContent('lc-new-key'),
    );

    // Act
    await user.click(screen.getByRole('button', { name: 'Export to Amazon S3' }));

    // Assert
    await waitFor(() =>
      expect(getRequestBodies(fetchMock, 'POST', API.exportTasks)).toEqual([
        expect.objectContaining({
          s3Bucket: 'lc-bucket',
          iamRoleArn: ROLE_ARN,
          kmsKeyId: NEW_KEY.arn,
        }),
      ]),
    );
    expect(getRequestBodies(fetchMock, 'POST', API.kmsKeys)).toEqual([{ alias: 'lc-new-key' }]);
    expect(getRequestBodies(fetchMock, 'POST', API.serviceRoles)).toHaveLength(0);
    expect(getRequestBodies(fetchMock, 'POST', API.exportTasks)[0]).not.toHaveProperty('s3Prefix');
  });

  it('should refuse an export without an identifier, a bucket or a key', async () => {
    // Arrange
    const user = userEvent.setup();
    const { fetchMock } = mockExport();
    renderApp(PAGE);
    await screen.findByRole('textbox', { name: 'Export identifier' });

    // Act
    await user.click(screen.getByRole('button', { name: 'Export to Amazon S3' }));

    // Assert
    expect(screen.getByText('Enter an export identifier.')).toBeInTheDocument();
    expect(
      screen.getByText('Enter an S3 location such as s3://bucket/prefix/.'),
    ).toBeInTheDocument();
    expect(screen.getByText('Choose an AWS KMS key.')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', API.serviceRoles)).toHaveLength(0);
    expect(getRequestBodies(fetchMock, 'POST', API.exportTasks)).toHaveLength(0);
  });
});
